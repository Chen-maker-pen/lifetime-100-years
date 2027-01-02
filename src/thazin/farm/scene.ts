import * as THREE from 'three';
import { bareMaterial } from '../../sky/bare';
import { addObstacle, setObstacle } from '../physics';
import { groundHeight, PLOT_FLOOR } from '../terrain';
import { Avatar } from '../avatar';
import { addBox, addRod, Batch, clumpGeometry, lowestGround, random, swaying, type World } from '../world';
import { GHAT_X, GHAT_Z, HUT, LOT, MARKET, MILL, PLOT, TARGETS, type TargetId } from './layout';
import { rowStage } from './logic';
import type { PlayerState, VillageState } from './state';

// Everything the farming loop adds to the 3D village. It only reads game
// state (see `sync`); it never changes it.

const UP_Y = (x: number, z: number) => groundHeight(x, z);
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function smooth(t: number) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/** Painted sign board text, in Burmese with English under it. */
export function signTexture(my: string, en: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#e9dcbc';
  c.fillRect(0, 0, 512, 192);
  c.strokeStyle = '#7a2a1c';
  c.lineWidth = 10;
  c.strokeRect(8, 8, 496, 176);
  c.fillStyle = '#8b2a1a';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = "600 64px 'Myanmar Sangam MN', 'Noto Sans Myanmar', 'Myanmar Text', 'Padauk', sans-serif";
  c.fillText(my, 256, 82);
  c.fillStyle = '#3c3326';
  c.font = '600 30px Georgia, serif';
  c.fillText(en, 256, 152);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Corrugated zinc sheet as a real wavy surface, so it catches the light. */
function corrugated(width: number, length: number) {
  const g = new THREE.PlaneGeometry(width, length, Math.round(width / 0.038), 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) / 0.076 * Math.PI * 2) * 0.014);
  g.computeVertexNormals();
  g.rotateX(-Math.PI / 2);
  return g;
}

/** A round clay water pot (ရေအိုး), open at the neck. */
export function potGeometry() {
  const pts = [
    [0.0, 0], [0.09, 0.005], [0.15, 0.05], [0.175, 0.13], [0.165, 0.21], [0.12, 0.27], [0.085, 0.3], [0.095, 0.33], [0.085, 0.335],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 18);
}

/** Drooping grain heads for a ripening hill. */
export function panicleGeometry(seed: number) {
  const r = random(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + r() * 0.6;
    const curve = new THREE.QuadraticBezierCurve3(
      v3(Math.cos(a) * 0.03, 0.78, Math.sin(a) * 0.03),
      v3(Math.cos(a) * 0.12, 0.92, Math.sin(a) * 0.12),
      v3(Math.cos(a) * 0.2, 0.74 - r() * 0.06, Math.sin(a) * 0.2),
    );
    parts.push(new THREE.TubeGeometry(curve, 5, 0.014, 4, false));
  }
  const merged = new THREE.BufferGeometry();
  // merge by hand: positions and normals only
  let count = 0;
  for (const p of parts) count += p.index!.count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  let o = 0;
  for (const p of parts) {
    const g = p.toNonIndexed();
    pos.set(g.attributes.position.array as Float32Array, o);
    nor.set(g.attributes.normal.array as Float32Array, o);
    o += g.attributes.position.array.length;
  }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return merged;
}

interface RowVisual {
  hills: THREE.InstancedMesh;
  heads: THREE.InstancedMesh;
  water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  base: THREE.Matrix4[];
  /** Set by the controller while a job animates: 0..1 of hills shown. */
  reveal: number | null;
  waterRise: number | null;
}

export class FarmScene {
  private rows: RowVisual[] = [];
  private pickups: Record<string, THREE.Object3D> = {};
  private posts: THREE.Group[] = [];
  private floor = new THREE.Group();
  private floorBoards: THREE.Mesh[] = [];
  private marker: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private flywheel = new THREE.Group();
  private hullerShake = new THREE.Group();
  private chaff: THREE.Points;
  private props: Record<'pole' | 'post' | 'sack' | 'rice' | 'sickle' | 'bunch', THREE.Object3D>;
  readonly npcs: Avatar[] = [];
  millRunning = 0;
  /** Index of a post being raised, and how far (0..1). */
  raising: { index: number; t: number } | null = null;
  laying: number | null = null;
  private time = 0;
  private lastX = 0;
  private lastZ = 0;
  private color = new THREE.Color();
  private matrix = new THREE.Matrix4();

  constructor(private world: World, private avatar: Avatar) {
    const scene = world.scene;
    const m = world.materials;
    const r = random(901);
    const statics = new Batch();

    /** A roof the camera may not pass through; the drawn one is joined with other things. */
    const cameraRoof = (x: number, y: number, z: number, w: number, d: number, tilt: number) => {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d));
      roof.position.set(x, y, z);
      roof.rotation.z = tilt;
      roof.visible = false;
      scene.add(roof);
      world.occluders.push(roof);
    };

    // -------------------------------------------------------------------
    // Field hut (တဲ): bamboo platform under a thatch lean-to roof.
    const H = HUT;
    const deck = 0.62;
    for (const [x, z] of [[H.x0, H.z0], [H.x1, H.z0], [H.x0, H.z1], [H.x1, H.z1]]) {
      const low = lowestGround(x, z, 0.08);
      const top = (x === H.x1 ? 2.25 : 1.85) + UP_Y(x, z);
      addRod(statics, m.bamboo, v3(x, low - 0.3, z), v3(x, top, z), 0.055, 0.05, 0.4, 8);
    }
    for (let x = H.x0 + 0.05; x < H.x1; x += 0.11) {
      addRod(statics, m.bamboo, v3(x, UP_Y(x, H.z0) + deck, H.z0 + 0.05), v3(x, UP_Y(x, H.z1) + deck, H.z1 - 0.05), 0.04, 0.04, 0.4, 6);
    }
    for (const z of [H.z0 + 0.05, H.z1 - 0.05]) {
      addRod(statics, m.bamboo, v3(H.x0, UP_Y(H.x0, z) + deck - 0.06, z), v3(H.x1, UP_Y(H.x1, z) + deck - 0.06, z), 0.045, 0.045, 0.4, 7);
    }
    {
      const gy = UP_Y((H.x0 + H.x1) / 2, (H.z0 + H.z1) / 2);
      const run = H.x1 - H.x0 + 0.8;
      const angle = Math.atan2(0.4, run);
      addBox(statics, m.thatch, (H.x0 + H.x1) / 2, gy + 2.12, (H.z0 + H.z1) / 2, run + 0.1, 0.16, H.z1 - H.z0 + 0.8, 2,
        new THREE.Euler(0, 0, angle));
      cameraRoof((H.x0 + H.x1) / 2, gy + 2.12, (H.z0 + H.z1) / 2, run + 0.1, H.z1 - H.z0 + 0.8, angle);
    }
    addObstacle(H.x0, H.z0, H.x1, H.z1, { pad: 0.2 });

    // Tutorial pickups: seedling bundles on the bund, the pole and pots, the sickle.
    const bundles = new THREE.Group();
    const seedlingMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    const rootMaterial = new THREE.MeshStandardMaterial({ color: '#4a3a28', roughness: 1 });
    const tieMaterial = new THREE.MeshStandardMaterial({ color: '#b59a62', roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Group();
      const blades = new THREE.Mesh(clumpGeometry(30, 0.42, 0.12, '#3d6a1c', '#9acb4c', 300 + i), seedlingMaterial);
      blades.rotation.z = Math.PI / 2 - 0.25;
      const roots = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), rootMaterial);
      roots.scale.set(1.3, 0.8, 1);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 5, 10), tieMaterial);
      tie.rotation.y = Math.PI / 2;
      tie.position.x = -0.1;
      b.add(blades, roots, tie);
      b.position.set(-18.75 + (i - 1) * 0.05, UP_Y(-18.75, 18.2 + (i - 1) * 0.22) + 0.06, 18.2 + (i - 1) * 0.24);
      b.rotation.y = Math.PI + (r() - 0.5) * 0.4;
      bundles.add(b);
    }
    bundles.traverse((o) => { o.castShadow = true; });
    scene.add(bundles);
    this.pickups['pick:seedlings'] = bundles;

    const potMaterial = new THREE.MeshStandardMaterial({ color: '#a4583a', roughness: 0.7, side: THREE.DoubleSide });
    const potWater = bareMaterial({ color: '#2f4a46', roughness: 0.05, metalness: 0.1 });
    const rope = new THREE.MeshStandardMaterial({ color: '#8a7650', roughness: 0.95 });
    const pot = potGeometry();
    const makePole = () => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.9, 7), m.bamboo);
      pole.rotation.x = Math.PI / 2;
      g.add(pole);
      return g;
    };
    {
      // the pole leans on the hut post, the two pots stand on the ground beside it
      const both = new THREE.Group();
      const pole = makePole();
      pole.position.set(-20.25, UP_Y(-20.25, 16.95) + 0.85, 16.95);
      pole.rotation.set(Math.PI / 2 - 0.5, 0, 0);
      both.add(pole);
      for (const dz of [-0.35, 0.15]) {
        const p = new THREE.Mesh(pot, potMaterial);
        p.position.set(-19.95 + dz * 0.3, UP_Y(-19.95, 16.3 + dz) - 0.01, 16.3 + dz);
        both.add(p);
      }
      both.traverse((o) => { o.castShadow = true; });
      scene.add(both);
      this.pickups['pick:yoke'] = both;
    }
    const steel = new THREE.MeshStandardMaterial({ color: '#8f9396', metalness: 0.85, roughness: 0.35 });
    const makeSickle = () => {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 7), m.darkWood);
      const blade = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.008, 4, 18, Math.PI * 1.1), steel);
      blade.scale.set(1, 1, 2.2);
      blade.position.set(0.11, 0.12, 0);
      blade.rotation.z = -0.4;
      handle.position.y = -0.02;
      g.add(handle, blade);
      return g;
    };
    {
      const s = makeSickle();
      s.position.set(-20.75, UP_Y(-20.75, 19.0) + deck + 0.03, 19.0);
      s.rotation.set(Math.PI / 2, 0, 0.6);
      s.traverse((o) => { o.castShadow = true; });
      scene.add(s);
      this.pickups['pick:sickle'] = s;
    }

    // -------------------------------------------------------------------
    // Rows of the tutorial plot.
    const hillMaterial = swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 0.7);
    const headMaterial = swaying(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), 0.7);
    const hillGeometry = clumpGeometry(7, 0.92, 0.32, '#2f5a16', '#8cc43c', 401);
    const headGeometry = panicleGeometry(402);
    const plotWater = bareMaterial({
      color: '#4a5a52', roughness: 0.06, transparent: true, opacity: 0.75, depthWrite: false,
      normalMap: world.waterMaterial.normalMap, normalScale: new THREE.Vector2(0.15, 0.15),
    });
    // The plot is puddled and ready: a film of muddy water over the whole floor.
    {
      const film = new THREE.Mesh(new THREE.PlaneGeometry(PLOT.x1 - PLOT.x0 - 0.5, PLOT.z1 - PLOT.z0 - 0.5).rotateX(-Math.PI / 2),
        plotWater.clone());
      film.material.color.set('#3b2f22');
      film.material.roughness = 0.3;
      film.material.opacity = 0.72;
      film.position.set((PLOT.x0 + PLOT.x1) / 2, PLOT_FLOOR + 0.025, (PLOT.z0 + PLOT.z1) / 2);
      film.receiveShadow = true;
      scene.add(film);
    }
    PLOT.rows.forEach((rowZ, i) => {
      const base: THREE.Matrix4[] = [];
      const rr = random(500 + i);
      for (let x = PLOT.rowX1; x >= PLOT.rowX0 - 0.01; x -= PLOT.hillGap) {
        for (let l = 0; l < PLOT.lines; l++) {
          const z = rowZ + (l - (PLOT.lines - 1) / 2) * PLOT.lineGap + (rr() - 0.5) * 0.04;
          const px = x + (rr() - 0.5) * 0.04;
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rr() * Math.PI * 2, 0));
          base.push(new THREE.Matrix4().compose(v3(px, groundHeight(px, z) - 0.02, z), q, v3(1, 1, 1)));
        }
      }
      const hills = new THREE.InstancedMesh(hillGeometry, hillMaterial, base.length);
      const heads = new THREE.InstancedMesh(headGeometry, headMaterial, base.length);
      for (const mesh of [hills, heads]) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.count = 0;
        mesh.frustumCulled = false;
        for (let k = 0; k < base.length; k++) mesh.setColorAt(k, this.color.set('#ffffff'));
        scene.add(mesh);
      }
      const water = new THREE.Mesh(new THREE.PlaneGeometry(PLOT.rowX1 - PLOT.rowX0 + 0.5, 1.2).rotateX(-Math.PI / 2), plotWater.clone());
      water.position.set((PLOT.rowX0 + PLOT.rowX1) / 2, PLOT_FLOOR + 0.05, rowZ);
      water.visible = false;
      water.receiveShadow = true;
      scene.add(water);
      this.rows.push({ hills, heads, water, base, reveal: null, waterRise: null });
    });

    // -------------------------------------------------------------------
    // River steps: flat stones down the bank and a bamboo post to hold on to.
    for (let k = 0; k < 5; k++) {
      const x = GHAT_X + 1.6 - k * 0.6;
      const z = GHAT_Z + (r() - 0.5) * 0.2;
      const y = Math.max(groundHeight(x, z), -0.62) + 0.04;
      const stone = new THREE.CylinderGeometry(0.42, 0.46, 0.16, 9);
      this.matrix.compose(v3(x, y - 0.04, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r(), 0)), v3(1, 1, 0.8 + r() * 0.3));
      statics.add(stone, m.stone, this.matrix);
    }
    addRod(statics, m.bamboo, v3(GHAT_X + 0.6, groundHeight(GHAT_X + 0.6, GHAT_Z + 0.9) - 0.4, GHAT_Z + 0.9),
      v3(GHAT_X + 0.6, groundHeight(GHAT_X + 0.6, GHAT_Z + 0.9) + 1.2, GHAT_Z + 0.9), 0.05, 0.045, 0.4, 8);

    // -------------------------------------------------------------------
    // Rice mill (ဆန်စက်): timber shed, zinc roof, huller and diesel engine.
    const M = MILL;
    const millY = UP_Y((M.x0 + M.x1) / 2, (M.z0 + M.z1) / 2);
    const eave = millY + 2.7;
    const ridge = millY + 3.6;
    const midX = (M.x0 + M.x1) / 2;
    for (const x of [M.x0, midX, M.x1]) {
      for (const z of [M.z0, M.z1]) {
        addRod(statics, m.wood, v3(x, lowestGround(x, z, 0.1) - 0.3, z), v3(x, eave, z), 0.08, 0.075, 0.6, 8);
        addObstacle(x - 0.1, z - 0.1, x + 0.1, z + 0.1, { pad: 0.18 });
      }
      addRod(statics, m.wood, v3(x, eave, (M.z0 + M.z1) / 2), v3(x, ridge, (M.z0 + M.z1) / 2), 0.07, 0.07, 0.6, 8);
    }
    for (const z of [M.z0, M.z1]) addBox(statics, m.wood, midX, eave, z, M.x1 - M.x0 + 0.3, 0.14, 0.12, 0.7);
    addBox(statics, m.wood, midX, ridge, (M.z0 + M.z1) / 2, M.x1 - M.x0 + 0.5, 0.14, 0.12, 0.7);
    const zinc = new THREE.MeshStandardMaterial({ color: '#a6aaa8', metalness: 0.55, roughness: 0.48, side: THREE.DoubleSide });
    const rust = new THREE.MeshStandardMaterial({ color: '#8b6a4f', metalness: 0.3, roughness: 0.7, side: THREE.DoubleSide });
    {
      const halfDepth = (M.z1 - M.z0) / 2;
      const run = halfDepth + 0.55;
      const slope = Math.atan2(ridge - eave, halfDepth);
      const length = run / Math.cos(slope) + 0.05;
      for (const side of [-1, 1]) {
        // channels run down the slope, the way zinc sheets are laid
        const sheet = new THREE.Mesh(corrugated(M.x1 - M.x0 + 0.9, length), side > 0 ? zinc : rust);
        sheet.position.set(midX, ridge + 0.08 - Math.tan(slope) * run / 2, (M.z0 + M.z1) / 2 + side * run / 2);
        sheet.rotation.x = side * slope;
        sheet.castShadow = true;
        sheet.receiveShadow = true;
        scene.add(sheet);
        world.occluders.push(sheet);
      }
    }
    // back wall of woven bamboo on the west side, to keep the rain off the machine
    addBox(statics, m.weave, M.x0 - 0.02, millY + 1.2, (M.z0 + M.z1) / 2, 0.05, 2.4, M.z1 - M.z0, 1.2);
    addObstacle(M.x0, M.z0, M.x0, M.z1, { pad: 0.2 });
    // concrete floor slab
    const concrete = new THREE.MeshStandardMaterial({ color: '#9b958a', roughness: 0.95 });
    addBox(statics, concrete, midX, millY + 0.03, (M.z0 + M.z1) / 2, M.x1 - M.x0 + 0.2, 0.14, M.z1 - M.z0 + 0.2, 1);
    // huller: green steel body, hopper on top, outlet chute toward the front
    const paint = new THREE.MeshStandardMaterial({ color: '#3d6550', metalness: 0.4, roughness: 0.55 });
    const huller = this.hullerShake;
    huller.position.set(-12.2, millY + 0.1, -31.2);
    {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 0.85), paint);
      body.position.y = 0.48;
      const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.14, 0.6, 4, 1, true), paint);
      hopper.rotation.y = Math.PI / 4;
      hopper.position.y = 1.25;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.5, 0.05, 4, 1, true), steel);
      rim.rotation.y = Math.PI / 4;
      rim.position.y = 1.56;
      const chute = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.28), steel);
      chute.position.set(0.75, 0.38, 0);
      chute.rotation.z = -0.35;
      const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16), steel);
      pulley.rotation.x = Math.PI / 2;
      pulley.position.set(-0.35, 0.65, -0.48);
      huller.add(body, hopper, rim, chute, pulley);
      huller.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      scene.add(huller);
      addObstacle(-12.75, -31.65, -11.65, -30.75, { pad: 0.25 });
    }
    // diesel engine with a big flywheel and a flat belt to the huller
    const red = new THREE.MeshStandardMaterial({ color: '#7d2b22', metalness: 0.35, roughness: 0.6 });
    {
      const engine = new THREE.Group();
      engine.position.set(-14.3, millY + 0.1, -32.4);
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.45), red);
      block.position.y = 0.35;
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), red);
      tank.position.set(0.05, 0.72, 0);
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), steel);
      exhaust.position.set(-0.25, 0.9, 0);
      const skid = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.6), m.darkWood);
      skid.position.y = 0.05;
      engine.add(block, tank, exhaust, skid);
      this.flywheel.position.set(0.25, 0.42, 0.33);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 24), steel);
      wheel.rotation.x = Math.PI / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.05), red);
      spoke.position.z = 0.04;
      this.flywheel.add(wheel, spoke);
      engine.add(this.flywheel);
      engine.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      scene.add(engine);
      addObstacle(-14.85, -32.75, -13.75, -32.05, { pad: 0.25 });
      // belt: two straight runs from the flywheel to the huller pulley
      const beltMaterial = new THREE.MeshStandardMaterial({ color: '#1e1c1a', roughness: 0.8 });
      const a = v3(-14.05, millY + 0.52, -32.07);
      const b = v3(-12.55, millY + 0.75, -31.68);
      for (const dy of [-0.37, 0.37]) {
        const p0 = a.clone().setY(a.y + dy);
        const p1 = b.clone().setY(b.y + dy * 0.4);
        const belt = new THREE.Mesh(new THREE.BoxGeometry(p0.distanceTo(p1), 0.01, 0.08), beltMaterial);
        belt.position.copy(p0).lerp(p1, 0.5);
        belt.lookAt(p1);
        belt.rotateY(Math.PI / 2);
        scene.add(belt);
      }
    }
    // sacks of paddy and rice, and the husk pile behind the shed
    const sackMaterial = new THREE.MeshStandardMaterial({ color: '#e4ddc8', roughness: 0.95 });
    const sackGeometry = new THREE.CapsuleGeometry(0.22, 0.35, 4, 10);
    sackGeometry.rotateZ(Math.PI / 2);
    sackGeometry.scale(1, 0.75, 0.9);
    for (let k = 0; k < 7; k++) {
      const layer = k < 4 ? 0 : 1;
      const i = layer ? k - 4 : k;
      this.matrix.compose(v3(-10.6 - i * 0.05, millY + 0.25 + layer * 0.3, -33.5 + 0.48 * i + layer * 0.24),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 + (r() - 0.5) * 0.2, 0)), v3(1, 1, 1));
      statics.add(sackGeometry, sackMaterial, this.matrix);
    }
    addObstacle(-10.9, -33.8, -10.3, -31.3, { pad: 0.2 });
    {
      const husk = new THREE.ConeGeometry(1.6, 1.0, 18, 3);
      const p = husk.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 4) * Math.cos(p.getZ(i) * 3) * 0.04);
      husk.computeVertexNormals();
      const huskMaterial = new THREE.MeshStandardMaterial({ color: '#b39257', roughness: 1 });
      this.matrix.compose(v3(-17.4, UP_Y(-17.4, -30) + 0.38, -30), new THREE.Quaternion(), v3(1, 1, 1));
      statics.add(husk, huskMaterial, this.matrix);
      addObstacle(-18.4, -31, -16.4, -29, { pad: 0.1 });
    }
    // chaff dust that puffs out of the chute while milling
    {
      const count = 160;
      const positions = new Float32Array(count * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.chaff = new THREE.Points(g, new THREE.PointsMaterial({ color: '#d8c08a', size: 0.035, transparent: true, opacity: 0.8, depthWrite: false }));
      this.chaff.frustumCulled = false;
      this.chaff.visible = false;
      scene.add(this.chaff);
    }
    this.sign(M.x1 + 0.6, (M.z0 + M.z1) / 2 + 2.2, 'ဆန်စက်', 'RICE MILL', Math.PI / 2);
    this.npc({ shirt: '#5b6f84', longyi: '#3a3630' }, -12.9, -30.2, Math.PI / 2 + 0.5);

    // -------------------------------------------------------------------
    // Village market (ရွာဈေး): three stalls facing the path.
    const tarp = new THREE.MeshStandardMaterial({ color: '#2f5f8a', roughness: 0.85, side: THREE.DoubleSide });
    const stall = (cx: number, cz: number, depth: number, roof: THREE.Material) => {
      const y = UP_Y(cx, cz);
      const x0 = cx - 1.1;
      const x1 = cx + 0.9;
      const z0 = cz - depth / 2;
      const z1 = cz + depth / 2;
      for (const x of [x0, x1]) {
        for (const z of [z0, z1]) addRod(statics, m.bamboo, v3(x, lowestGround(x, z, 0.06) - 0.3, z), v3(x, y + (x === x1 ? 2.35 : 2.0), z), 0.045, 0.04, 0.4, 8);
      }
      const angle = Math.atan2(0.35, x1 - x0);
      addBox(statics, roof, cx - 0.1, y + 2.22, cz, x1 - x0 + 0.7, 0.05, depth + 0.5, 2, new THREE.Euler(0, 0, angle));
      cameraRoof(cx - 0.1, y + 2.22, cz, x1 - x0 + 0.7, depth + 0.5, angle);
      // table of planks on bamboo legs
      for (const z of [z0 + 0.2, z1 - 0.2]) {
        for (const x of [cx + 0.2, cx + 0.8]) addRod(statics, m.bamboo, v3(x, y - 0.1, z), v3(x, y + 0.75, z), 0.03, 0.03, 0.4, 6);
      }
      addBox(statics, m.wood, cx + 0.5, y + 0.78, cz, 0.85, 0.05, depth - 0.2, 0.8);
      addObstacle(cx + 0.05, z0 + 0.1, cx + 0.95, z1 - 0.1, { pad: 0.2 });
      addObstacle(x0 - 0.05, z0 - 0.05, x0 + 0.05, z1 + 0.05, { pad: 0.2 });
      return y + 0.81;
    };
    const R = MARKET.rice;
    const tableRice = stall(R.x, R.z, 2.6, m.thatch);
    {
      // open sacks of rice rolled down at the top, and a hanging balance
      const riceGrain = new THREE.MeshStandardMaterial({ color: '#efe9da', roughness: 0.9 });
      for (let k = 0; k < 3; k++) {
        const z = R.z - 0.8 + k * 0.8;
        const sack = new THREE.CylinderGeometry(0.24, 0.27, 0.45, 14, 1, true);
        this.matrix.compose(v3(R.x + 0.45, tableRice + 0.22, z), new THREE.Quaternion(), v3(1, 1, 1));
        statics.add(sack, sackMaterial, this.matrix);
        const roll = new THREE.TorusGeometry(0.245, 0.04, 6, 16).rotateX(Math.PI / 2);
        this.matrix.compose(v3(R.x + 0.45, tableRice + 0.44, z), new THREE.Quaternion(), v3(1, 1, 1));
        statics.add(roll, sackMaterial, this.matrix);
        const top = new THREE.SphereGeometry(0.235, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1);
        this.matrix.compose(v3(R.x + 0.45, tableRice + 0.4, z), new THREE.Quaternion(), v3(1, 1, 1));
        statics.add(top, riceGrain, this.matrix);
      }
      addRod(statics, m.darkWood, v3(R.x + 0.8, tableRice + 0.02, R.z + 1.05), v3(R.x + 0.8, tableRice + 0.55, R.z + 1.05), 0.012, 0.012, 0.5, 5);
      addRod(statics, m.darkWood, v3(R.x + 0.8, tableRice + 0.55, R.z + 0.82), v3(R.x + 0.8, tableRice + 0.55, R.z + 1.28), 0.01, 0.01, 0.5, 5);
      for (const dz of [-0.23, 0.23]) {
        const pan = new THREE.CylinderGeometry(0.1, 0.07, 0.03, 14);
        this.matrix.compose(v3(R.x + 0.8, tableRice + 0.3, R.z + 1.05 + dz), new THREE.Quaternion(), v3(1, 1, 1));
        statics.add(pan, steel, this.matrix);
      }
    }
    this.npc({ shirt: '#c9b48a', longyi: '#6b2d3a' }, R.x - 0.4, R.z, -Math.PI / 2);
    this.sign(R.x + 1.5, R.z - 1.6, 'ဆန်ဝယ်သည်', 'RICE BOUGHT HERE', Math.PI / 2);

    const S = MARKET.supply;
    const tableSupply = stall(S.x, S.z, 3.0, tarp);
    {
      // offering bunches: green coconuts and bananas
      const coconut = new THREE.MeshStandardMaterial({ color: '#5e7a2e', roughness: 0.6 });
      const banana = new THREE.MeshStandardMaterial({ color: '#c9b13c', roughness: 0.6 });
      for (let k = 0; k < 3; k++) {
        this.matrix.compose(v3(S.x + 0.4, tableSupply + 0.11, S.z - 1.1 + k * 0.24), new THREE.Quaternion(), v3(1, 1.1, 1));
        statics.add(new THREE.SphereGeometry(0.11, 12, 8), coconut, this.matrix);
      }
      for (let k = 0; k < 6; k++) {
        const bz = S.z - 0.3 + k * 0.06;
        const g = new THREE.CapsuleGeometry(0.022, 0.15, 3, 6).rotateZ(Math.PI / 2 - 0.3);
        this.matrix.compose(v3(S.x + 0.6, tableSupply + 0.04, bz), new THREE.Quaternion(), v3(1, 1, 1));
        statics.add(g, banana, this.matrix);
      }
      // seedling bundles in a basin of water
      const basin = new THREE.CylinderGeometry(0.28, 0.22, 0.14, 16);
      this.matrix.compose(v3(S.x + 0.5, tableSupply + 0.07, S.z + 0.5), new THREE.Quaternion(), v3(1, 1, 1));
      statics.add(basin, steel, this.matrix);
      const sb = new THREE.Mesh(clumpGeometry(24, 0.4, 0.15, '#3d6a1c', '#9acb4c', 777), seedlingMaterial);
      sb.position.set(S.x + 0.5, tableSupply + 0.08, S.z + 0.5);
      scene.add(sb);
      // timber: house posts and boards stacked beside the stall
      for (let k = 0; k < 5; k++) {
        const x = S.x - 1.4 - (k % 3) * 0.24;
        const y = UP_Y(x, S.z) + 0.12 + Math.floor(k / 3) * 0.21;
        addRod(statics, m.wood, v3(x - (k > 2 ? 0.12 : 0), y, S.z - 1.8), v3(x - (k > 2 ? 0.12 : 0), y, S.z + 1.9), 0.11, 0.1, 0.8, 9);
      }
      for (let k = 0; k < 6; k++) {
        addBox(statics, m.wood, S.x + 0.5, UP_Y(S.x, S.z + 2.2) + 0.05 + k * 0.035, S.z + 2.3, 0.3, 0.03, 2.6, 0.8,
          new THREE.Euler(0, Math.PI / 2, 0));
      }
      addObstacle(S.x - 2, S.z - 1.9, S.x - 1.2, S.z + 1.95, { pad: 0.15 });
    }
    this.npc({ shirt: '#8a4b3a', longyi: '#2d3b52' }, S.x - 0.4, S.z + 0.2, -Math.PI / 2);
    this.sign(S.x + 1.5, S.z + 1.9, 'သစ်၊ ပျိုး၊ ချိုပွဲ', 'POSTS · SEEDLINGS · OFFERINGS', Math.PI / 2);

    const P = MARKET.produce;
    const tableProduce = stall(P.x, P.z, 2.4, tarp);
    {
      const basket = new THREE.CylinderGeometry(0.2, 0.15, 0.12, 14, 1, true);
      const goods = ['#b8361f', '#7a2e3d', '#c95c1d', '#4e6b22'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
      for (let k = 0; k < 4; k++) {
        const z = P.z - 0.8 + k * 0.52;
        this.matrix.compose(v3(P.x + 0.5, tableProduce + 0.06, z), new THREE.Quaternion(), v3(1, 1, 1));
        statics.add(basket, m.weave, this.matrix);
        for (let j = 0; j < 7; j++) {
          const a = j / 7 * Math.PI * 2;
          this.matrix.compose(v3(P.x + 0.5 + Math.cos(a) * 0.09, tableProduce + 0.1 + (j % 2) * 0.03, z + Math.sin(a) * 0.09), new THREE.Quaternion(), v3(1, 1, 1));
          statics.add(new THREE.SphereGeometry(0.045, 8, 6), goods[k], this.matrix);
        }
      }
    }
    this.npc({ shirt: '#d8a2a2', longyi: '#5a3b6b' }, P.x - 0.4, P.z, -Math.PI / 2);
    this.sign(-5.9, -37.2, 'ရွာဈေး', 'VILLAGE MARKET', Math.PI / 2);

    // -------------------------------------------------------------------
    // House lot: corner stakes, a string line and marked post holes.
    const L = LOT;
    const xs = [L.posts[0][0], L.posts[1][0]];
    const zs = [L.posts[0][1], L.posts[5][1]];
    const string = new THREE.MeshBasicMaterial({ color: '#efe6cf' });
    const corners = [[xs[0] - 0.6, zs[0] - 0.6], [xs[1] + 0.6, zs[0] - 0.6], [xs[1] + 0.6, zs[1] + 0.6], [xs[0] - 0.6, zs[1] + 0.6]];
    corners.forEach(([x, z], i) => {
      addRod(statics, m.bamboo, v3(x, UP_Y(x, z) - 0.2, z), v3(x, UP_Y(x, z) + 0.45, z), 0.02, 0.018, 0.4, 6);
      const [nx, nz] = corners[(i + 1) % 4];
      const a = v3(x, UP_Y(x, z) + 0.35, z);
      const b = v3(nx, UP_Y(nx, nz) + 0.35, nz);
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, a.distanceTo(b), 3), string);
      line.position.copy(a).lerp(b, 0.5);
      line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      scene.add(line);
    });
    const holeMaterial = new THREE.MeshStandardMaterial({ color: '#2e2418', roughness: 1 });
    const offeringCloth = [new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.8 })];
    const coconutMaterial = new THREE.MeshStandardMaterial({ color: '#5e7a2e', roughness: 0.6 });
    const bananaMaterial = new THREE.MeshStandardMaterial({ color: '#c9b13c', roughness: 0.6 });
    L.posts.forEach(([x, z], i) => {
      const g = UP_Y(x, z);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.24, 16).rotateX(-Math.PI / 2), holeMaterial);
      hole.position.set(x, g + 0.015, z);
      hole.name = 'hole';
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 5, 16).rotateX(Math.PI / 2), world.materials.clay);
      ring.material = new THREE.MeshStandardMaterial({ color: '#6b5236', roughness: 1 });
      ring.position.set(x, g + 0.02, z);
      ring.scale.y = 0.4;
      ring.name = 'hole';
      scene.add(hole, ring);
      // the post, pivoting at its foot so it can be raised
      const pivot = new THREE.Group();
      pivot.position.set(x, g, z);
      const height = L.floorY + 2.9;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, height + 0.6, 12), world.materials.wood);
      post.position.y = height / 2 - 0.3;
      post.castShadow = true;
      post.receiveShadow = true;
      pivot.add(post);
      if (i === 0) {
        // ဦးသျှောင်တိုင်: red and white cloth tied round it, a green coconut and a bunch of bananas hung from it
        for (let k = 0; k < 2; k++) {
          const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.09, 14), offeringCloth[k]);
          band.position.y = 2.6 + k * 0.09;
          pivot.add(band);
        }
        const coconut = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), coconutMaterial);
        coconut.scale.y = 1.15;
        coconut.position.set(0, 2.32, -0.2);
        pivot.add(coconut);
        for (let k = 0; k < 7; k++) {
          const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.16, 3, 6), bananaMaterial);
          const a = k / 7 * Math.PI - Math.PI / 2;
          b.position.set(Math.sin(a) * 0.1 + 0.18, 2.3 + Math.cos(a) * 0.04, -0.12 + Math.cos(a) * 0.05);
          b.rotation.z = 0.5 + a * 0.3;
          pivot.add(b);
        }
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.25, 5), rope);
        stem.position.set(0.18, 2.44, -0.12);
        pivot.add(stem);
      }
      pivot.visible = false;
      scene.add(pivot);
      this.posts.push(pivot);
      const o = addObstacle(x - 0.1, z - 0.1, x + 0.1, z + 0.1, { id: `lot-post-${i}`, pad: 0.22 });
      o.enabled = false;
    });
    // floor frame: beams across each pair of posts, joists, then boards
    {
      const fy = UP_Y(xs[0], (zs[0] + zs[1]) / 2) + L.floorY;
      const beams = new Batch();
      for (const [, z] of L.posts.filter((_, i) => i % 2 === 0)) addBox(beams, m.wood, (xs[0] + xs[1]) / 2, fy - 0.18, z, xs[1] - xs[0] + 0.5, 0.2, 0.14, 0.7);
      for (let x = xs[0]; x <= xs[1] + 0.01; x += (xs[1] - xs[0]) / 4) addBox(beams, m.darkWood, x, fy - 0.05, (zs[0] + zs[1]) / 2, 0.08, 0.08, zs[1] - zs[0] + 0.4, 0.7);
      beams.build(this.floor);
      const boardGeometry = new THREE.BoxGeometry(xs[1] - xs[0] + 0.6, 0.035, 0.19);
      for (let z = zs[0] - 0.2; z <= zs[1] + 0.2; z += 0.2) {
        const board = new THREE.Mesh(boardGeometry, (Math.round(z * 5) % 3) ? m.wood : m.darkWood);
        board.position.set((xs[0] + xs[1]) / 2, fy + 0.012, z);
        board.castShadow = true;
        board.receiveShadow = true;
        this.floor.add(board);
        this.floorBoards.push(board);
      }
      this.floor.visible = false;
      scene.add(this.floor);
    }

    statics.build(scene);

    // -------------------------------------------------------------------
    // Next-step marker: a thin ring on the ground.
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0.5, depthWrite: false }));
    this.marker.visible = false;
    scene.add(this.marker);

    // -------------------------------------------------------------------
    // Things the character carries, parented to the torso.
    const u = avatar.upper;
    const pole = makePole();
    pole.position.set(0.2, 0.58, 0.05);
    pole.rotation.x = 0.06;
    for (const dz of [-0.82, 0.82]) {
      const hang = new THREE.Group();
      hang.position.set(0, 0, dz);
      for (const dx of [-0.07, 0.07]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.52, 3), rope);
        cord.position.set(dx, -0.26, 0);
        cord.rotation.z = -dx * 0.9;
        hang.add(cord);
      }
      const p = new THREE.Mesh(pot, potMaterial);
      p.position.y = -0.86;
      hang.add(p);
      const surface = new THREE.Mesh(new THREE.CircleGeometry(0.08, 14).rotateX(-Math.PI / 2), potWater);
      surface.position.y = -0.86 + 0.315;
      surface.name = 'water';
      hang.add(surface);
      pole.add(hang);
    }
    const carriedPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 4.2, 10), world.materials.wood);
    carriedPost.rotation.x = Math.PI / 2 - 0.12;
    carriedPost.position.set(0.2, 0.62, 0.4);
    const sack = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.32, 4, 10).scale(1, 0.75, 1), sackMaterial);
    sack.rotation.x = Math.PI / 2;
    sack.position.set(0.29, 0.64, 0.06);
    const riceSack = sack.clone();
    riceSack.material = new THREE.MeshStandardMaterial({ color: '#f1ede2', roughness: 0.9 });
    const heldSickle = makeSickle();
    heldSickle.rotation.set(Math.PI / 2, 0, 0);
    heldSickle.position.set(0, -0.02, -0.06);
    avatar.hand.add(heldSickle);
    const bunch = new THREE.Mesh(clumpGeometry(14, 0.3, 0.1, '#3d6a1c', '#9acb4c', 778), seedlingMaterial);
    bunch.rotation.x = Math.PI;
    bunch.position.set(-0.24, 0.02, -0.1);
    u.add(pole, carriedPost, sack, riceSack, bunch);
    for (const o of [pole, carriedPost, sack, riceSack, heldSickle, bunch]) o.traverse((c) => { c.castShadow = true; });
    this.props = { pole, post: carriedPost, sack, rice: riceSack, sickle: heldSickle, bunch };
  }

  private sign(x: number, z: number, my: string, en: string, heading: number) {
    const y = UP_Y(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = heading;
    for (const dx of [-0.55, 0.55]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.1, 7), this.world.materials.darkWood);
      post.position.set(dx, 0.75, -0.03);
      post.castShadow = true;
      group.add(post);
    }
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), new THREE.MeshStandardMaterial({ map: signTexture(my, en), roughness: 0.85 }));
    board.position.y = 1.55;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.58, 0.04), this.world.materials.darkWood);
    back.position.set(0, 1.55, -0.03);
    back.castShadow = true;
    group.add(board, back);
    this.world.scene.add(group);
    addObstacle(x - 0.1, z - 0.1, x + 0.1, z + 0.1, { pad: 0.6 });
  }

  private npc(colors: { shirt: string; longyi: string }, x: number, z: number, heading: number) {
    const a = new Avatar({ outfit: 'longyi', ...colors });
    a.root.position.set(x, UP_Y(x, z), z);
    a.root.rotation.y = heading;
    a.update(0.1, 0, 0, false);
    this.world.scene.add(a.root);
    this.npcs.push(a);
    addObstacle(x - 0.15, z - 0.15, x + 0.15, z + 0.15, { pad: 0.2 });
  }

  rowOverride(row: number, reveal: number | null, water: number | null = null) {
    this.rows[row].reveal = reveal;
    this.rows[row].waterRise = water;
  }

  /** Shows the village and the player's load as the state says. */
  sync(v: VillageState, p: PlayerState, target: TargetId | null, playerX: number, playerZ: number, dt: number, at: { x: number; z: number; y?: number } | null = null) {
    this.time += dt;
    for (const [id, obj] of Object.entries(this.pickups)) obj.visible = !v.taken[id];

    const now = v.minutes;
    v.fields[0].rows.forEach((row, i) => {
      const vis = this.rows[i];
      const s = rowStage(row, now);
      const n = vis.base.length;
      let shown = s.stage === 'empty' ? 0 : n;
      if (vis.reveal !== null) shown = Math.round(n * vis.reveal);
      // hills grow from a 25 cm seedling to about a metre, and turn gold in the last third
      const scale = 0.3 + 0.7 * smooth(s.growth * 1.15);
      const gold = smooth((s.growth - 0.6) / 0.4);
      const tint = this.color.setRGB(1 + 1.4 * gold, 1 - 0.05 * gold, 1 + 0.2 * gold);
      const headScale = smooth((s.growth - 0.5) / 0.35);
      vis.hills.count = shown;
      vis.heads.count = headScale > 0.01 ? shown : 0;
      for (let k = 0; k < shown; k++) {
        this.matrix.copy(vis.base[k]);
        this.matrix.scale(v3(scale, scale * (0.95 + (k % 5) * 0.025), scale));
        vis.hills.setMatrixAt(k, this.matrix);
        vis.hills.setColorAt(k, tint);
        if (vis.heads.count) {
          this.matrix.copy(vis.base[k]);
          this.matrix.scale(v3(scale * headScale, scale, scale * headScale));
          vis.heads.setMatrixAt(k, this.matrix);
          vis.heads.setColorAt(k, this.color.setRGB(0.55 + 0.35 * gold, 0.6 + 0.1 * gold, 0.2 - 0.05 * gold));
        }
      }
      vis.hills.instanceMatrix.needsUpdate = true;
      if (vis.hills.instanceColor) vis.hills.instanceColor.needsUpdate = true;
      vis.heads.instanceMatrix.needsUpdate = true;
      if (vis.heads.instanceColor) vis.heads.instanceColor.needsUpdate = true;
      // standing water after watering; drained in the last days before harvest
      let level = s.stage === 'growing' || s.stage === 'ripe' ? 1 - smooth((s.growth - 0.8) / 0.18) : 0;
      if (vis.waterRise !== null) level = vis.waterRise;
      vis.water.visible = level > 0.01;
      vis.water.material.opacity = 0.75 * level;
      vis.water.position.y = PLOT_FLOOR + 0.02 + 0.06 * level;
    });

    // House posts and floor
    const house = v.houses[0];
    house.posts.forEach((post, i) => {
      const pivot = this.posts[i];
      const raising = this.raising?.index === i;
      pivot.visible = !!post || raising;
      pivot.rotation.x = raising ? (1 - smooth(this.raising!.t)) * -1.35 : 0;
      setObstacle(`lot-post-${i}`, !!post);
    });
    this.floor.visible = !!house.floor || this.laying !== null;
    if (this.floor.visible) {
      const shown = this.laying === null ? this.floorBoards.length : Math.round(this.floorBoards.length * this.laying);
      this.floorBoards.forEach((b, i) => { b.visible = i < shown; });
    }

    // Mill machinery
    if (this.millRunning > 0) {
      this.millRunning = Math.max(0, this.millRunning - dt);
      this.flywheel.rotation.z -= dt * 18;
      this.hullerShake.position.x = -12.2 + Math.sin(this.time * 60) * 0.004;
      const pos = this.chaff.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const life = ((this.time * 0.9 + i / pos.count) % 1);
        const a = i * 2.39;
        pos.setXYZ(i, -11.2 + life * 1.2 + Math.cos(a) * life * 0.4, groundHeight(-11.5, -31.2) + 0.45 + life * 0.5 - life * life * 0.6, -31.2 + Math.sin(a) * life * 0.5);
      }
      pos.needsUpdate = true;
      this.chaff.visible = true;
    } else {
      this.chaff.visible = false;
    }

    // Marker on the next activity's place
    const t = at ? { id: 'at', x: at.x, z: at.z, radius: 1.2, halfX: 0, minY: at.y } : TARGETS.find((x) => x.id === target);
    if (t) {
      const y = t.minY ? 1.64 : groundHeight(t.x, t.z);
      const level = t.id.startsWith('row:') ? PLOT_FLOOR + 0.1 : y + 0.04;
      this.marker.position.set(t.x, level, t.z);
      const near = Math.hypot(playerX - t.x, playerZ - t.z) < (t.halfX ?? 0) + t.radius + 1.5;
      this.marker.scale.setScalar(t.halfX ? 1.6 : 1);
      this.marker.material.opacity = (near ? 0.25 : 0.55) * (0.75 + 0.25 * Math.sin(this.time * 3));
      this.marker.visible = true;
    } else {
      this.marker.visible = false;
    }

    // What the character carries
    const bag = p.bag;
    const busy = this.avatar.work;
    const carryingPost = (bag.post ?? 0) > 0 && this.raising === null;
    const carryingSack = !carryingPost && (bag.paddy ?? 0) > 0;
    const carryingRice = !carryingPost && !carryingSack && (bag.rice ?? 0) > 0;
    const poleOn = !carryingPost && !carryingSack && !carryingRice && (bag.yoke ?? 0) > 0 && (bag.pot_full ?? 0) + (bag.pot_empty ?? 0) > 0;
    this.props.post.visible = carryingPost;
    this.props.sack.visible = carryingSack;
    this.props.rice.visible = carryingRice;
    this.props.pole.visible = poleOn && busy !== 'pour';
    this.props.pole.traverse((o) => { if (o.name === 'water') o.visible = (bag.pot_full ?? 0) > 0; });
    // the pots swing a little on their cords as you walk
    const stride = Math.min(1, Math.hypot(playerX - this.lastX, playerZ - this.lastZ) / Math.max(dt, 1e-3) / 1.5);
    this.lastX = playerX;
    this.lastZ = playerZ;
    this.props.pole.children.forEach((hang, i) => {
      if (i === 0) return;
      hang.rotation.x = Math.sin(this.time * 5.2 + i * 1.7) * 0.09 * stride + Math.sin(this.time * 1.3 + i) * 0.015;
      hang.rotation.z = Math.sin(this.time * 2.6 + i) * 0.05 * stride;
    });
    this.props.sickle.visible = busy === 'cut';
    this.props.bunch.visible = busy === 'bend';
    this.avatar.hold = carryingPost || carryingSack || carryingRice ? 'shoulder' : poleOn ? 'pole' : 'none';
  }

  /** Weight of the load slows the walk. */
  speedFactor(p: PlayerState) {
    if ((p.bag.post ?? 0) > 0) return 0.72;
    if ((p.bag.pot_full ?? 0) > 0) return 0.8;
    if ((p.bag.paddy ?? 0) > 0 || (p.bag.rice ?? 0) > 0) return 0.85;
    return 1;
  }

  /** Puts the mill to work for a few seconds. */
  runMill(seconds: number) {
    this.millRunning = seconds;
  }
}
