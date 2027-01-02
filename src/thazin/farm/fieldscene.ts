import * as THREE from 'three';
import { bareMaterial } from '../../sky/bare';
import { addObstacle, setObstacle } from '../physics';
import { groundHeight } from '../terrain';
import { Avatar } from '../avatar';
import { LOOKS } from '../looks';
import { clumpGeometry, swaying, type World } from '../world';
import { LOOSE } from './layout';
import { hillCount, ownStage, rowLine, planted } from './chapter';
import { setFurrows } from '../lawn';
import { OWN } from './rules';
import { Cart, CART, makePlough, makeYoke, Ox, PLOUGH } from './rigs';
import { panicleGeometry, potGeometry } from './scene';
import type { OwnField, PlayerState, VillageState } from './state';

// The 3D side of chapter 2: oxen, cart and plough, the player's own field as
// it is ploughed, planted, watered and cut, things set down on the ground,
// the loose veranda board and the people who talk about it all. Like
// FarmScene it only reads state; the controller tells it about motion.

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const dirX = (h: number) => -Math.sin(h);
const dirZ = (h: number) => -Math.cos(h);

function smooth(t: number) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/** Ridged soil: dark furrow lines along the strip, clods between them. */
function furrowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6a5038';
  g.fillRect(0, 0, 128, 256);
  for (let x = 0; x < 128; x += 32) {
    const grad = g.createLinearGradient(x, 0, x + 32, 0);
    grad.addColorStop(0, 'rgba(40,28,18,0.75)');
    grad.addColorStop(0.35, 'rgba(120,92,64,0.35)');
    grad.addColorStop(0.65, 'rgba(140,108,76,0.4)');
    grad.addColorStop(1, 'rgba(40,28,18,0.75)');
    g.fillStyle = grad;
    g.fillRect(x, 0, 32, 256);
  }
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '35,25,15' : '150,120,90'},${0.15 + Math.random() * 0.25})`;
    const s = 1 + Math.random() * 4;
    g.fillRect(Math.random() * 128, Math.random() * 256, s, s * (0.6 + Math.random()));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A strip laid on the ground from (x0,z0) to (x1,z1), `width` wide. */
function stripGeometry(x0: number, z0: number, x1: number, z1: number, width: number, lift: number) {
  const length = Math.max(0.01, Math.hypot(x1 - x0, z1 - z0));
  const segs = Math.max(1, Math.ceil(length / 0.4));
  const across = 4;
  const dx = (x1 - x0) / length;
  const dz = (z1 - z0) / length;
  const px = -dz;
  const pz = dx;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs * length;
    for (let j = 0; j <= across; j++) {
      const s = (j / across - 0.5) * width;
      const x = x0 + dx * t + px * s;
      const z = z0 + dz * t + pz * s;
      // ridges stand a little proud in the middle of each furrow line
      const ridge = Math.abs(Math.sin((j / across) * Math.PI)) * 0.03;
      positions.push(x, groundHeight(x, z) + lift + ridge, z);
      uvs.push(j / across, t / 2);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j;
      const b = a + across + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export interface ChapterMotion {
  /** Per ox: walking speed and whether its head is down in the grass. */
  oxen: { speed: number; grazing: boolean }[];
  cartRolled: number;
  /** The plough team while yoked to the plough: where the ploughman stands. */
  team: { x: number; z: number; heading: number; lowered: boolean } | null;
  liveFurrow: { x0: number; z0: number; x1: number; z1: number } | null;
  guides: { x0: number; z0: number; x1: number; z1: number }[];
  /** Lead ropes from the hand to each following ox. */
  ropes: boolean[];
  buildGhost: boolean;
  /** 0..1 while the plank is being laid and nailed. */
  laying: number | null;
  /** 0..1 while a pot is lifted and poured, and on which row. */
  pouring: { row: number; t: number } | null;
  /** Rows being cut, 0..1. */
  cutting: { row: number; t: number } | null;
}

export class ChapterScene {
  readonly oxen: Ox[];
  readonly cart: Cart;
  private plough: THREE.Group;
  private ploughYoke: THREE.Group;
  private carriedPlough = new THREE.Group();
  private ropes: THREE.Line[] = [];
  readonly bahla: Avatar;
  readonly neighbour: Avatar;
  private fieldGroup = new THREE.Group();
  private rowMeshes: { soil: THREE.Mesh; wet: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> }[] = [];
  private fieldKey = '';
  private hills: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private stubble: THREE.InstancedMesh;
  private hillsKey = '';
  private live: THREE.Mesh;
  private liveKey = '';
  private guideLines: THREE.Line[] = [];
  private basket: THREE.Group;
  private drops = new Map<string, THREE.Object3D>();
  private soil: THREE.MeshStandardMaterial;
  private wetMaterial: THREE.MeshStandardMaterial;
  private loose: THREE.Group;
  private fixed: THREE.Mesh;
  private ghost: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private plank: THREE.Mesh;
  private hammer: THREE.Group;
  private heldPot: THREE.Group;
  private grain: THREE.Points;
  private rice: THREE.Points;
  private time = 0;
  private matrix = new THREE.Matrix4();
  private color = new THREE.Color();
  private q = new THREE.Quaternion();
  millRunning = 0;
  private makePot: () => THREE.Group;

  constructor(private world: World, private avatar: Avatar) {
    const scene = world.scene;
    const m = world.materials;

    this.oxen = [new Ox(), new Ox('#eecfa6')];
    for (const o of this.oxen) scene.add(o.root);
    this.cart = new Cart(m);
    scene.add(this.cart.root);
    this.plough = makePlough(m);
    scene.add(this.plough);
    this.ploughYoke = makeYoke(m.wood);
    scene.add(this.ploughYoke);
    // carried in both hands, beam pointing ahead, sole by the hip
    const carried = makePlough(m);
    carried.rotation.set(0, 0, Math.PI / 2);
    carried.position.set(0.05, 0.75, -0.3);
    carried.scale.setScalar(0.92);
    this.carriedPlough.add(carried);
    avatar.upper.add(this.carriedPlough);

    const ropeMaterial = new THREE.LineBasicMaterial({ color: '#7d6848' });
    for (let i = 0; i < 2; i++) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0)]), ropeMaterial);
      line.frustumCulled = false;
      scene.add(line);
      this.ropes.push(line);
    }

    // U Ba Hla, older, by his gate; a neighbour who comes to look at the field
    this.bahla = new Avatar(LOOKS.elder);
    this.bahla.who = 'ဦးဘလှ';
    this.neighbour = new Avatar({ outfit: 'longyi', shirt: '#b5654a', longyi: '#2f4a3a' });
    for (const a of [this.bahla, this.neighbour]) {
      a.update(0.1, 0, 0, false);
      scene.add(a.root);
    }
    this.place(this.bahla, OWN.bahla.x, OWN.bahla.z, OWN.bahla.heading);
    addObstacle(OWN.bahla.x - 0.15, OWN.bahla.z - 0.15, OWN.bahla.x + 0.15, OWN.bahla.z + 0.15, { pad: 0.2 });
    this.neighbour.root.visible = false;

    // own field
    // ploughed earth stays brown in the snow
    this.soil = bareMaterial({ map: furrowTexture(), roughness: 0.97 });
    this.wetMaterial = bareMaterial({ color: '#2c2016', roughness: 0.35, transparent: true, opacity: 0, depthWrite: false });
    scene.add(this.fieldGroup);
    const hillMaterial = swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 0.6);
    const capacity = 4000;
    this.hills = new THREE.InstancedMesh(clumpGeometry(9, 0.95, 0.16, '#2e5a1a', '#5d9a35', 811), hillMaterial, capacity);
    this.heads = new THREE.InstancedMesh(panicleGeometry(812), swaying(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), 0.7), capacity);
    this.stubble = new THREE.InstancedMesh(clumpGeometry(8, 0.14, 0.04, '#8c7a48', '#c9b27a', 813), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), capacity);
    for (const im of [this.hills, this.heads, this.stubble]) {
      im.count = 0;
      im.castShadow = true;
      im.frustumCulled = false;
      scene.add(im);
    }
    this.live = new THREE.Mesh(new THREE.BufferGeometry(), this.soil);
    this.live.receiveShadow = true;
    scene.add(this.live);
    const guideMaterial = new THREE.LineDashedMaterial({ color: '#fff3cf', dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.6 });
    for (let i = 0; i < 2; i++) {
      const line = new THREE.Line(new THREE.BufferGeometry(), guideMaterial);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      this.guideLines.push(line);
    }

    // seedling basket set at the head of the rows
    this.basket = new THREE.Group();
    const weave = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.22, 14, 1, true), m.weave);
    weave.position.y = 0.11;
    const base = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14).rotateX(-Math.PI / 2), m.weave);
    base.position.y = 0.01;
    const seedlings = new THREE.Mesh(clumpGeometry(40, 0.38, 0.2, '#3d6a1c', '#9acb4c', 814), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
    seedlings.position.y = 0.06;
    this.basket.add(weave, base, seedlings);
    this.basket.traverse((o) => { o.castShadow = true; });
    this.basket.visible = false;
    scene.add(this.basket);

    // pots and pole set down: the same clay pots as the tutorial
    const pot = potGeometry();
    const potMaterial = new THREE.MeshStandardMaterial({ color: '#a4583a', roughness: 0.7, side: THREE.DoubleSide });
    const potWater = new THREE.MeshStandardMaterial({ color: '#2f4a46', roughness: 0.05, metalness: 0.1 });
    this.makePot = () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(pot, potMaterial));
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.08, 14).rotateX(-Math.PI / 2), potWater);
      water.position.y = 0.315;
      water.name = 'water';
      g.add(water);
      g.traverse((o) => { o.castShadow = true; });
      return g;
    };
    this.heldPot = this.makePot();
    this.heldPot.position.set(0, -0.08, -0.16);
    this.heldPot.rotation.x = -0.4;
    this.heldPot.visible = false;
    avatar.hand.add(this.heldPot);

    // the loose board on the veranda: tipped up at one end over a dark gap
    const yF = LOOSE.y;
    this.loose = new THREE.Group();
    const gap = new THREE.Mesh(new THREE.BoxGeometry(LOOSE.x1 - LOOSE.x0, 0.01, 0.2), new THREE.MeshBasicMaterial({ color: '#15100b' }));
    gap.position.set((LOOSE.x0 + LOOSE.x1) / 2, yF + 0.004, LOOSE.z);
    const board = new THREE.Mesh(new THREE.BoxGeometry(LOOSE.x1 - LOOSE.x0, 0.03, 0.19), m.darkWood);
    board.position.set((LOOSE.x0 + LOOSE.x1) / 2, yF + 0.05, LOOSE.z + 0.02);
    board.rotation.z = 0.07;
    board.rotation.x = 0.05;
    board.castShadow = true;
    this.loose.add(gap, board);
    scene.add(this.loose);
    addObstacle(LOOSE.x0, LOOSE.z - 0.1, LOOSE.x1, LOOSE.z + 0.1, { id: 'loose-floor', minY: 1.0, pad: 0.12 });
    this.fixed = new THREE.Mesh(new THREE.BoxGeometry(LOOSE.x1 - LOOSE.x0 + 0.04, 0.035, 0.2), new THREE.MeshStandardMaterial({ color: '#b48a5a', roughness: 0.75 }));
    this.fixed.position.set((LOOSE.x0 + LOOSE.x1) / 2, yF + 0.018, LOOSE.z);
    this.fixed.castShadow = true;
    this.fixed.receiveShadow = true;
    this.fixed.visible = false;
    scene.add(this.fixed);
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(LOOSE.x1 - LOOSE.x0 + 0.1, 0.06, 0.28),
      new THREE.MeshBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0.4, depthWrite: false }));
    this.ghost.position.set((LOOSE.x0 + LOOSE.x1) / 2, yF + 0.04, LOOSE.z);
    this.ghost.visible = false;
    scene.add(this.ghost);

    // a plank on the shoulder, a hammer in the hand
    this.plank = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 1.3), new THREE.MeshStandardMaterial({ color: '#b48a5a', roughness: 0.75 }));
    this.plank.position.set(0.2, 0.62, 0.1);
    this.plank.rotation.z = 0.15;
    this.plank.castShadow = true;
    this.plank.visible = false;
    avatar.upper.add(this.plank);
    this.hammer = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.3, 6), m.wood);
    handle.rotation.x = Math.PI / 2;
    handle.position.z = -0.1;
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.12), new THREE.MeshStandardMaterial({ color: '#45423d', metalness: 0.6, roughness: 0.4 }));
    headMesh.rotation.y = Math.PI / 2;
    headMesh.position.z = -0.24;
    this.hammer.add(handle, headMesh);
    this.hammer.visible = false;
    avatar.hand.add(this.hammer);

    // milling: yellow paddy pours into the hopper, white rice runs into the bag
    const points = (color: string, n: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.035, sizeAttenuation: true }));
      p.frustumCulled = false;
      p.visible = false;
      scene.add(p);
      return p;
    };
    this.grain = points('#d9b24a', 160);
    this.rice = points('#f6f3ea', 160);
  }

  private place(a: Avatar, x: number, z: number, heading: number, y = groundHeight(x, z)) {
    a.root.position.set(x, y, z);
    a.root.rotation.y = heading;
  }

  /** Builds the soil strips again when the field grows. */
  private buildField(f: OwnField | null) {
    const key = f ? `${f.rows.length}:${f.side}:${f.x.toFixed(2)}:${f.z.toFixed(2)}:${f.length.toFixed(2)}` : '';
    if (key === this.fieldKey) return;
    this.fieldKey = key;
    setFurrows(f ? f.rows.map((_, i) => rowLine(f, i)) : []);
    for (const r of this.rowMeshes) {
      r.soil.geometry.dispose();
      r.wet.geometry.dispose();
    }
    this.fieldGroup.clear();
    this.rowMeshes = [];
    if (!f) return;
    f.rows.forEach((_, i) => {
      const l = rowLine(f, i);
      const soil = new THREE.Mesh(stripGeometry(l.x0, l.z0, l.x1, l.z1, OWN.rowSpacing * 0.92, 0.025), this.soil);
      soil.receiveShadow = true;
      const wet = new THREE.Mesh(stripGeometry(l.x0, l.z0, l.x1, l.z1, OWN.rowSpacing * 0.9, 0.04), this.wetMaterial.clone());
      wet.renderOrder = 1;
      this.fieldGroup.add(soil, wet);
      this.rowMeshes.push({ soil, wet });
    });
  }

  /** Hills on the rows: two clumps each spacing, green, then gold-headed, then stubble. */
  private syncHills(f: OwnField | null, now: number, motion: ChapterMotion) {
    if (!f) {
      this.hills.count = this.heads.count = this.stubble.count = 0;
      return;
    }
    const bucket = Math.floor(now / 20);
    const key = `${this.fieldKey}|${f.rows.map((r) => `${r.hills}/${r.stubble}/${r.wateredAt}`).join(',')}|${bucket}|${motion.cutting?.row ?? -1}:${motion.cutting ? Math.floor(motion.cutting.t * 20) : 0}`;
    if (key === this.hillsKey) return;
    this.hillsKey = key;
    const total = hillCount(f);
    let h = 0;
    let s = 0;
    let hd = 0;
    const scale = v3(1, 1, 1);
    const pos = v3(0, 0, 0);
    f.rows.forEach((row, i) => {
      const l = rowLine(f, i);
      const st = ownStage(f, row, now);
      const grow = 0.3 + 0.7 * smooth(st.growth * 1.15);
      const gold = smooth((st.growth - 0.6) / 0.4);
      const headScale = smooth((st.growth - 0.5) / 0.35);
      const cutUpTo = motion.cutting?.row === i ? motion.cutting.t * total : -1;
      for (let k = 0; k < total; k++) {
        const t = k / Math.max(1, total - 1);
        for (const side of [-0.2, 0.2]) {
          const x = l.x0 + (l.x1 - l.x0) * t - f.dz * side;
          const z = l.z0 + (l.z1 - l.z0) * t + f.dx * side;
          pos.set(x, groundHeight(x, z) + 0.03, z);
          this.q.setFromAxisAngle(v3(0, 1, 0), (k * 2.3 + side * 7) % 6.28);
          const cut = k < cutUpTo;
          if ((row.stubble && row.hills === '') || cut) {
            if (s < this.stubble.instanceMatrix.count) {
              scale.set(1, 1, 1);
              this.stubble.setMatrixAt(s++, this.matrix.compose(pos, this.q, scale));
            }
            continue;
          }
          if (row.hills[k] !== '1') continue;
          if (h >= this.hills.instanceMatrix.count) continue;
          const wobble = 0.92 + ((k * 7 + i * 3) % 5) * 0.04;
          scale.set(grow, grow * wobble, grow);
          this.hills.setMatrixAt(h, this.matrix.compose(pos, this.q, scale));
          this.hills.setColorAt(h, this.color.setRGB(1 + 1.4 * gold, 1 - 0.05 * gold, 1 + 0.2 * gold));
          h++;
          if (headScale > 0.01) {
            scale.set(grow * headScale, grow, grow * headScale);
            this.heads.setMatrixAt(hd, this.matrix.compose(pos, this.q, scale));
            this.heads.setColorAt(hd, this.color.setRGB(0.55 + 0.35 * gold, 0.6 + 0.1 * gold, 0.2 - 0.05 * gold));
            hd++;
          }
        }
      }
    });
    this.hills.count = h;
    this.heads.count = hd;
    this.stubble.count = s;
    for (const im of [this.hills, this.heads, this.stubble]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }

  private syncDrops(v: VillageState) {
    const seen = new Set<string>();
    for (const d of v.drops) {
      seen.add(d.id);
      let obj = this.drops.get(d.id);
      if (!obj) {
        obj = new THREE.Group();
        if (d.kind === 'pole') {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.9, 7), this.world.materials.bamboo);
          pole.rotation.x = Math.PI / 2;
          pole.position.y = 0.03;
          pole.castShadow = true;
          obj.add(pole);
          for (const dz of [-0.82, 0.82]) {
            const p = this.makePot();
            p.position.set(0.25, 0, dz);
            p.name = `pot${dz > 0 ? 1 : 0}`;
            obj.add(p);
          }
        } else {
          const sack = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.36, 4, 10).scale(1, 0.7, 1),
            new THREE.MeshStandardMaterial({ color: d.item === 'rice' ? '#f1ede2' : '#cbb98f', roughness: 0.95 }));
          sack.rotation.x = Math.PI / 2;
          sack.position.y = 0.16;
          sack.castShadow = true;
          obj.add(sack);
        }
        this.world.scene.add(obj);
        this.drops.set(d.id, obj);
      }
      obj.position.set(d.x, groundHeight(d.x, d.z), d.z);
      obj.rotation.y = d.heading;
      if (d.kind === 'pole') {
        // pots: full ones show water; the ones already used lie on their side
        const full = d.full ?? 0;
        const total = full + (d.empty ?? 0);
        obj.children.filter((c) => c.name.startsWith('pot')).forEach((p, i) => {
          p.visible = i < total;
          const has = i < full;
          p.traverse((c) => { if (c.name === 'water') c.visible = has; });
          p.rotation.z = has ? 0 : 1.35;
          p.position.y = has ? 0 : 0.17;
        });
      }
    }
    for (const [id, obj] of this.drops) {
      if (seen.has(id)) continue;
      this.world.scene.remove(obj);
      this.drops.delete(id);
    }
  }

  sync(v: VillageState, p: PlayerState, motion: ChapterMotion, dt: number) {
    this.time += dt;
    const f = v.own.find((x) => x.owner === p.id) ?? null;

    // oxen
    v.oxen.forEach((o, i) => {
      const ox = this.oxen[i];
      const a = motion.oxen[i] ?? { speed: 0, grazing: false };
      ox.root.position.set(o.x, groundHeight(o.x, o.z), o.z);
      ox.root.rotation.y = o.heading;
      ox.update(dt, a.speed, a.grazing);
    });

    // cart
    const c = v.cart;
    this.cart.root.position.set(c.x, groundHeight(c.x, c.z), c.z);
    this.cart.root.rotation.y = c.heading;
    // tip the bed with the ground between wheels and yoke
    const fx = c.x + dirX(c.heading) * 1.5;
    const fz = c.z + dirZ(c.heading) * 1.5;
    this.cart.root.rotation.x = Math.atan2(groundHeight(fx, fz) - groundHeight(c.x, c.z), 1.5) * 0.6;
    const paddy = c.load.paddy ?? 0;
    const rice = c.load.rice ?? 0;
    this.cart.update(motion.cartRolled, !!c.hitched, paddy ? Math.ceil(paddy / OWN.basketsPerSack) : 0, rice ? Math.ceil(rice / OWN.pyiPerBag) : 0);

    // plough: on the ground, carried, on the cart, or behind the oxen
    const pl = v.plough;
    this.carriedPlough.visible = pl.where === 'carried';
    this.plough.visible = pl.where !== 'carried';
    this.ploughYoke.visible = pl.where === 'hitched' && !!motion.team;
    if (pl.where === 'ground') {
      this.world.scene.attach(this.plough);
      this.plough.position.set(pl.x, groundHeight(pl.x, pl.z) + 0.06, pl.z);
      this.plough.rotation.set(0, pl.heading, Math.PI / 2 - 0.12, 'YXZ');
    } else if (pl.where === 'cart') {
      this.cart.ploughSlot.add(this.plough);
      this.plough.position.set(0, 0.05, 0.9);
      this.plough.rotation.set(0, 0, Math.PI / 2 - 0.1, 'YXZ');
      this.plough.scale.setScalar(0.92);
    } else if (pl.where === 'hitched' && motion.team) {
      if (this.plough.parent !== this.world.scene) this.world.scene.add(this.plough);
      this.plough.scale.setScalar(1);
      const t = motion.team;
      const ox = t.x + dirX(t.heading) * PLOUGH.grip;
      const oz = t.z + dirZ(t.heading) * PLOUGH.grip;
      this.plough.position.set(ox, groundHeight(ox, oz) + (t.lowered ? -0.08 : 0.12), oz);
      this.plough.rotation.set(t.lowered ? 0 : -0.06, t.heading, 0, 'YXZ');
      const yx = ox + dirX(t.heading) * PLOUGH.yoke;
      const yz = oz + dirZ(t.heading) * PLOUGH.yoke;
      this.ploughYoke.position.set(yx, groundHeight(yx, yz) + 1.2, yz);
      this.ploughYoke.rotation.y = t.heading;
    }
    if (pl.where !== 'cart' && this.plough.parent !== this.world.scene) this.world.scene.attach(this.plough);
    if (pl.where !== 'cart') this.plough.scale.setScalar(1);

    // lead ropes from the hand to the noses
    const hand = this.world.scene.worldToLocal(this.avatar.hand.getWorldPosition(v3(0, 0, 0)));
    this.ropes.forEach((line, i) => {
      line.visible = !!motion.ropes[i];
      if (!line.visible) return;
      const nose = this.world.scene.worldToLocal(this.oxen[i].nose(v3(0, 0, 0)));
      const mid = hand.clone().lerp(nose, 0.5);
      mid.y -= 0.25;
      line.geometry.setFromPoints([hand, mid, nose]);
    });

    // field
    this.buildField(f);
    if (f) {
      f.rows.forEach((row, i) => {
        const vis = this.rowMeshes[i];
        if (!vis) return;
        const st = ownStage(f, row, v.minutes);
        let wet = row.water > 0 ? 1 - smooth((st.growth - 0.75) / 0.25) : 0;
        if (motion.pouring?.row === i) wet = Math.max(wet, smooth(motion.pouring.t));
        vis.wet.material.opacity = 0.62 * wet;
        vis.wet.visible = wet > 0.01;
      });
      const started = f.rows.some((r) => planted(r) > 0 || r.plantedAt !== null || r.wateredAt !== null);
      this.basket.visible = started && f.rows.some((r) => r.wateredAt === null && !r.stubble);
      const head = rowLine(f, 0, 1);
      const bx = head.x0 - f.dx * 0.7;
      const bz = head.z0 - f.dz * 0.7;
      this.basket.position.set(bx, groundHeight(bx, bz), bz);
    } else {
      this.basket.visible = false;
    }
    this.syncHills(f, v.minutes, motion);

    // the furrow being cut right now
    const lf = motion.liveFurrow;
    const liveKey = lf ? `${lf.x0.toFixed(1)},${lf.z0.toFixed(1)},${lf.x1.toFixed(1)},${lf.z1.toFixed(1)}` : '';
    if (liveKey !== this.liveKey) {
      this.liveKey = liveKey;
      this.live.geometry.dispose();
      this.live.geometry = lf && Math.hypot(lf.x1 - lf.x0, lf.z1 - lf.z0) > 0.05
        ? stripGeometry(lf.x0, lf.z0, lf.x1, lf.z1, OWN.rowSpacing * 0.92, 0.025) : new THREE.BufferGeometry();
    }
    this.guideLines.forEach((line, i) => {
      const g = motion.guides[i];
      line.visible = !!g;
      if (!g) return;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 16; k++) {
        const x = g.x0 + (g.x1 - g.x0) * k / 16;
        const z = g.z0 + (g.z1 - g.z0) * k / 16;
        pts.push(v3(x, groundHeight(x, z) + 0.06, z));
      }
      line.geometry.setFromPoints(pts);
      line.computeLineDistances();
    });

    // drops
    this.syncDrops(v);

    // the veranda board
    const fixed = !!v.familyFloor;
    this.loose.visible = !fixed && motion.laying === null;
    this.fixed.visible = fixed || (motion.laying !== null && motion.laying > 0.25);
    if (motion.laying !== null && motion.laying <= 0.6) this.fixed.position.y = LOOSE.y + 0.018 + (0.6 - motion.laying) * 0.2;
    else this.fixed.position.y = LOOSE.y + 0.018;
    setObstacle('loose-floor', !fixed);
    this.ghost.visible = motion.buildGhost && !fixed;
    this.ghost.material.opacity = 0.25 + 0.2 * Math.sin(this.time * 4);

    // held things
    const work = this.avatar.work;
    this.plank.visible = (p.bag.plank ?? 0) > 0 && (motion.laying === null || motion.laying < 0.25);
    this.hammer.visible = work === 'hammer';
    this.heldPot.visible = work === 'pour' && motion.pouring !== null;

    // neighbour: comes to the field edge in the daytime once there is a field
    const hour = (v.minutes % 1440) / 60;
    if (f && hour > 7 && hour < 17.5) {
      const l = rowLine(f, 0, 1);
      const nx = l.x0 - f.dx * 2.2 + f.dz * 1.5;
      const nz = l.z0 - f.dz * 2.2 - f.dx * 1.5;
      this.place(this.neighbour, nx, nz, Math.atan2(-(l.x1 - nx), -(l.z1 - nz)));
      this.neighbour.root.visible = true;
      this.neighbour.update(dt, 0, 0, false);
    } else {
      this.neighbour.root.visible = false;
    }
    this.bahla.update(dt, 0, 0, false);

    // mill: grain in, rice out
    this.millRunning = Math.max(0, this.millRunning - dt);
    for (const [pts, x0, y0, z0, fall] of [[this.grain, -12.2, 1.9, -31.2, 0.55], [this.rice, -11.35, 0.75, -31.2, 0.45]] as [THREE.Points, number, number, number, number][]) {
      pts.visible = this.millRunning > 0;
      if (!pts.visible) continue;
      const pos = pts.geometry.attributes.position as THREE.BufferAttribute;
      const base = groundHeight(-12.2, -31.2);
      for (let i = 0; i < pos.count; i++) {
        const life = (this.time * 1.3 + i / pos.count) % 1;
        const a = i * 2.39;
        pos.setXYZ(i, x0 + Math.cos(a) * 0.06, base + y0 + 0.4 - life * fall, z0 + Math.sin(a) * 0.06);
      }
      pos.needsUpdate = true;
    }
  }

  /** Where the ploughman, the plough and the oxen stand for a team pose. */
  static teamPoints(x: number, z: number, heading: number) {
    const fx = dirX(heading);
    const fz = dirZ(heading);
    const plough = { x: x + fx * PLOUGH.grip, z: z + fz * PLOUGH.grip };
    const ahead = PLOUGH.grip + PLOUGH.oxen;
    const px = -fz;
    const pz = fx;
    return {
      plough,
      oxen: [-1, 1].map((s) => ({ x: x + fx * ahead + px * 0.45 * s, z: z + fz * ahead + pz * 0.45 * s })),
      nose: { x: x + fx * (ahead + 1.6), z: z + fz * (ahead + 1.6) },
    };
  }

  static cartPoints(x: number, z: number, heading: number) {
    const fx = dirX(heading);
    const fz = dirZ(heading);
    const px = -fz;
    const pz = fx;
    return {
      oxen: [-1, 1].map((s) => ({ x: x + fx * CART.oxen + px * 0.45 * s, z: z + fz * CART.oxen + pz * 0.45 * s })),
      seat: { x: x + fx * -CART.seat.z, z: z + fz * -CART.seat.z },
      rear: { x: x - fx * (CART.rear + 0.5), z: z - fz * (CART.rear + 0.5) },
      front: { x: x + fx * 1.9 + px * 0.9, z: z + fz * 1.9 + pz * 0.9 },
      nose: { x: x + fx * (CART.oxen + 1.6), z: z + fz * (CART.oxen + 1.6) },
      corners: [[-1, 1], [1, 1], [-1, -1.1], [1, -1.1]].map(([s, t]) => ({ x: x + px * 1.0 * s - fx * t * 1.4, z: z + pz * 1.0 * s - fz * t * 1.4 })),
    };
  }
}
