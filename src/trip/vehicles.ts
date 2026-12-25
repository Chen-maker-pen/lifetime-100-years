import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The three rides of the chapter: the country bus, the river ferry and the
// trishaw (ဆိုက်ကား). Each model is built around its own origin on the
// ground, facing -z, with named slots for seats and sacks.

const mat = (color: string, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function box(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, parent: THREE.Object3D) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function rod(material: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, parent: THREE.Object3D) {
  const L = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 6), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function wheel(radius: number, width: number, tyre: THREE.Material, hub: THREE.Material, spokes = 0) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(spokes ? new THREE.TorusGeometry(radius, width / 2, 6, 24) : new THREE.CylinderGeometry(radius, radius, width, 18), tyre);
  if (spokes) t.rotation.y = Math.PI / 2;
  else t.rotation.z = Math.PI / 2;
  t.castShadow = true;
  g.add(t);
  if (spokes) {
    for (let i = 0; i < spokes; i++) {
      const a = i / spokes * Math.PI;
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, radius * 2, 3), hub);
      s.rotation.x = a;
      g.add(s);
    }
  } else {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width + 0.02, 12), hub);
    h.rotation.z = Math.PI / 2;
    g.add(h);
  }
  return g;
}

/** A sack of rice with the owner's name painted on it. */
export function makeSack(label: string, n: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 4, 12).scale(1, 1, 0.72), mat('#f1ede2', 0.92));
  body.rotation.z = Math.PI / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  // stitched top
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 5, 10), mat('#8c6a3a', 0.9));
  tie.position.set(0.47, 0, 0);
  tie.rotation.y = Math.PI / 2;
  g.add(tie);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const c = canvas.getContext('2d')!;
  c.fillStyle = 'rgba(0,0,0,0)';
  c.fillRect(0, 0, 256, 96);
  c.fillStyle = '#1f3d8a';
  c.textAlign = 'center';
  c.font = "700 40px system-ui, 'Myanmar Sangam MN', 'Noto Sans Myanmar', sans-serif";
  c.fillText(label, 128, 44);
  c.font = "600 28px system-ui, 'Myanmar Sangam MN', 'Noto Sans Myanmar', sans-serif";
  c.fillText(`${n === 1 ? '၁' : '၂'} / ၂`, 128, 84);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9 }));
  tag.position.set(0, 0.02, 0.177);
  g.add(tag);
  const back = tag.clone();
  back.position.z = -0.177;
  back.rotation.y = Math.PI;
  g.add(back);
  return g;
}

export class Bus {
  readonly root = new THREE.Group();
  private wheels: THREE.Group[] = [];
  private door: THREE.Mesh;
  /** Local seat positions (where the hips go) and where the camera sits for the window seat. */
  readonly seats: THREE.Vector3[] = [];
  readonly windowSeat = 5;
  readonly cargo = [v3(0.55, 1.22, 4.1), v3(-0.55, 1.22, 4.1)];
  readonly doorStep = v3(1.6, 0, -3.9);
  readonly rearKerb = v3(1.7, 0, 3.6);
  readonly driverSeat = v3(-0.6, 1.4, -4.2);
  private roll = 0;
  doorOpen = 0;

  constructor(livery = '#2f6fb0', stripe = '#c9372c') {
    const r = this.root;
    const paint = mat(livery, 0.45, { metalness: 0.2 });
    const cream = mat('#f1ead8', 0.6);
    const red = mat(stripe, 0.5);
    const dark = mat('#222428', 0.6);
    const floorM = mat('#6b6156', 0.9);
    const seatM = mat('#8a2f2a', 0.7);
    const chrome = mat('#cfd3d6', 0.25, { metalness: 0.8 });
    const glass = mat('#9bb7c4', 0.1, { transparent: true, opacity: 0.35 });
    const W = 2.5;
    const L = 10;
    const floorY = 0.95;
    const sill = 1.75;
    const top = 3.05;
    box(dark, W - 0.2, 0.5, L - 0.6, 0, 0.7, 0, r); // chassis
    box(floorM, W - 0.1, 0.1, L - 0.2, 0, floorY, 0, r);
    for (const side of [-1, 1]) {
      box(paint, 0.08, sill - floorY + 0.25, L, side * W / 2, (sill + floorY - 0.25) / 2, 0, r);
      box(red, 0.09, 0.12, L, side * W / 2, sill - 0.12, 0, r);
      box(cream, 0.08, 0.35, L, side * W / 2, top - 0.17, 0, r);
      // window pillars; the windows stand open
      for (let z = -4.6; z <= 4.8; z += 1.2) box(paint, 0.1, top - sill - 0.35, 0.12, side * W / 2, (sill + top - 0.35) / 2, z, r);
    }
    box(cream, W + 0.06, 0.14, L + 0.06, 0, top, 0, r); // roof
    box(paint, W, 0.12, L, 0, top + 0.1, 0, r);
    // roof rack
    for (const x of [-1.1, 1.1]) rod(chrome, v3(x, top + 0.3, -3), v3(x, top + 0.3, 4.4), 0.025, r);
    // front: windscreen, grille and headlamps; back panel
    box(paint, W, sill - floorY + 0.2, 0.1, 0, (sill + floorY - 0.2) / 2 + 0.05, -L / 2, r);
    const wind = box(glass, W - 0.2, top - sill - 0.3, 0.05, 0, (sill + top - 0.3) / 2, -L / 2 - 0.02, r);
    wind.castShadow = false;
    box(chrome, 1.4, 0.35, 0.06, 0, 1.1, -L / 2 - 0.06, r);
    for (const x of [-0.95, 0.95]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12).rotateX(Math.PI / 2), mat('#fff6d8', 0.2, { emissive: '#665c40' }));
      lamp.position.set(x, 1.1, -L / 2 - 0.06);
      r.add(lamp);
    }
    box(paint, W, top - floorY, 0.1, 0, (top + floorY) / 2, L / 2, r);
    box(mat('#9bb7c4', 0.1, { transparent: true, opacity: 0.4 }), W - 0.5, 0.7, 0.04, 0, 2.3, L / 2 + 0.06, r);
    // destination board
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 48;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#111';
    c.fillRect(0, 0, 256, 48);
    c.fillStyle = '#ffcf4a';
    c.font = "700 30px system-ui, 'Myanmar Sangam MN', 'Noto Sans Myanmar', sans-serif";
    c.textAlign = 'center';
    c.fillText('မန္တလေး · Mandalay', 128, 35);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshBasicMaterial({ map: t }));
    board.position.set(0, top - 0.2, -L / 2 - 0.07);
    board.rotation.y = Math.PI;
    r.add(board);
    // the door on the kerb side, front
    this.door = box(mat('#1f2a33', 0.4), 0.06, 1.9, 0.9, W / 2 + 0.04, floorY + 0.95, -3.9, r);
    box(chrome, 0.5, 0.2, 0.9, W / 2 + 0.2, 0.55, -3.9, r); // step
    // seats: pairs either side of the aisle
    for (let z = -2.6; z <= 3.0; z += 0.95) {
      for (const x of [-0.75, 0.75]) {
        box(seatM, 0.9, 0.12, 0.5, x, floorY + 0.45, z, r);
        box(seatM, 0.9, 0.6, 0.1, x, floorY + 0.8, z + 0.25, r);
        box(chrome, 0.05, 0.45, 0.05, x, floorY + 0.22, z, r);
        this.seats.push(v3(x + (x < 0 ? -0.18 : 0.18), floorY + 0.5, z));
      }
    }
    // driver's seat and wheel (right-hand drive)
    box(seatM, 0.6, 0.12, 0.5, -0.6, floorY + 0.45, -4.2, r);
    const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 18), dark);
    wheelRing.position.set(-0.6, floorY + 1.0, -4.6);
    wheelRing.rotation.x = -0.6;
    r.add(wheelRing);
    // cargo shelf at the rear for sacks
    box(mat('#5b4a3a', 0.9), W - 0.3, 0.08, 1.1, 0, floorY + 0.2, 4.15, r);
    const tyre = mat('#1b1b1b', 0.9);
    const hub = mat('#b9b9b4', 0.4, { metalness: 0.6 });
    for (const z of [-3.2, 3.2]) for (const side of [-1, 1]) {
      const w = wheel(0.5, 0.34, tyre, hub);
      w.position.set(side * (W / 2 - 0.05), 0.5, z);
      r.add(w);
      this.wheels.push(w);
    }
    compact(r, [...this.wheels, this.door]);
  }

  update(rolled: number, dt: number) {
    this.roll += rolled / 0.5;
    for (const w of this.wheels) w.rotation.x = -this.roll;
    this.door.position.z = -3.9 + this.doorOpen * 0.85;
    void dt;
  }
}

/**
 * A lofted boat hull: narrow at both ends, a rising sheer toward the bow and
 * stern, a rounded bilge. Length along z (bow at -z), open on top.
 */
export function hullGeometry(L: number, W: number, H: number, sheer = 0.6, n = 24) {
  const pos: number[] = [];
  const idx: number[] = [];
  const ring = [[-1, 1], [-0.92, 0.35], [-0.55, 0.02], [0, -0.06], [0.55, 0.02], [0.92, 0.35], [1, 1]];
  for (let i = 0; i <= n; i++) {
    const t = i / n * 2 - 1; // -1 bow .. 1 stern
    const w = W / 2 * Math.pow(1 - Math.pow(Math.abs(t), t < 0 ? 2.2 : 3.2), 0.7);
    const lift = sheer * Math.pow(Math.abs(t), 3);
    const keel = H * 0.15 * Math.pow(Math.abs(t), 2);
    for (const [u, v] of ring) pos.push(u * w, keel + (v * (H - keel)) + (v > 0.5 ? lift : lift * v), t * L / 2);
    if (i < n) {
      const a = i * ring.length;
      const b = a + ring.length;
      for (let k = 0; k < ring.length - 1; k++) idx.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class Ferry {
  readonly root = new THREE.Group();
  /** Local: middle plank bench for the sacks, passenger seat, boatman at the stern. */
  readonly cargo = [v3(0.42, 0.98, -0.6), v3(-0.42, 0.98, -0.6)];
  readonly seat = v3(0.55, 0.9, 1.6);
  readonly helm = v3(0, 0.75, 4.6);
  readonly stern = v3(0, 0.75, 5.2);
  readonly bowStep = v3(0, 0.75, -5.2);
  private prop: THREE.Mesh;

  constructor() {
    const r = this.root;
    const hullM = mat('#5d3c24', 0.85);
    const paint = mat('#2c6b78', 0.7);
    const plank = mat('#9a7448', 0.85);
    const roofM = mat('#3d5a8a', 0.7, { side: THREE.DoubleSide });
    // hull from a top-view outline, extruded down
    const s = new THREE.Shape();
    s.moveTo(0, -5.8);
    s.quadraticCurveTo(1.35, -3.6, 1.35, -1);
    s.lineTo(1.3, 4.2);
    s.quadraticCurveTo(1.2, 5.6, 0, 5.7);
    s.quadraticCurveTo(-1.2, 5.6, -1.3, 4.2);
    s.lineTo(-1.35, -1);
    s.quadraticCurveTo(-1.35, -3.6, 0, -5.8);
    const hullG = hullGeometry(11.6, 2.8, 1.12, 0.5, 32);
    hullM.side = THREE.DoubleSide;
    const hull = new THREE.Mesh(hullG, hullM);
    hull.castShadow = true;
    r.add(hull);
    // a painted band along the outside of the hull, just under the gunwale
    const band = new THREE.Mesh(hullGeometry(11.66, 2.84, 1.13, 0.5, 32), paint);
    paint.side = THREE.FrontSide;
    band.scale.set(1.01, 1, 1.004);
    band.position.y = 0.01;
    const bandClip = new THREE.Mesh(hullGeometry(11.7, 2.88, 0.9, 0.5, 32), hullM);
    bandClip.scale.set(1.012, 1, 1.005);
    r.add(band, bandClip);
    box(plank, 2.2, 0.05, 9, 0, 0.55, 0, r); // floor boards
    // benches across the boat; the middle one carries the sacks
    for (const z of [-2.8, -0.6, 1.6, 3.4]) box(plank, 2.4, 0.08, 0.45, 0, 0.82, z, r);
    // canopy over the middle
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 4.8, 12, 1, true, -Math.PI / 2.6, Math.PI / 1.3).rotateX(Math.PI / 2), roofM);
    roof.position.set(0, 1.6, 0.6);
    roof.castShadow = true;
    r.add(roof);
    for (const z of [-1.6, 2.8]) for (const x of [-1.15, 1.15]) rod(mat('#3b2a1c'), v3(x, 0.8, z), v3(x * 0.95, 2.45, z), 0.04, r);
    // long-tail engine at the stern
    box(mat('#3a3d40', 0.5, { metalness: 0.4 }), 0.5, 0.45, 0.6, 0, 1.25, 5.0, r);
    rod(mat('#8a8f93', 0.4, { metalness: 0.6 }), v3(0, 1.2, 5.2), v3(0, 0.1, 7.6), 0.04, r);
    this.prop = box(mat('#b8b8b0', 0.3, { metalness: 0.7 }), 0.5, 0.05, 0.08, 0, 0.08, 7.65, r);
    compact(r, [this.prop]);
  }

  update(time: number, running: boolean) {
    this.prop.rotation.z = running ? time * 40 : 0;
  }
}

export class Trishaw {
  readonly root = new THREE.Group();
  private wheels: THREE.Group[] = [];
  /** Local: driver saddle, passenger seat and the rack behind it. */
  readonly saddle = v3(0, 0.95, 0.15);
  readonly seat = v3(0.95, 0.62, 0.1);
  readonly rack = [v3(0.95, 0.72, 0.62), v3(0.95, 1.05, 0.62)];
  private roll = 0;

  constructor(color = '#2f7a4a') {
    const r = this.root;
    const frame = mat(color, 0.5, { metalness: 0.3 });
    const tyre = mat('#1c1c1c', 0.9);
    const spoke = mat('#c9c9c4', 0.3, { metalness: 0.8 });
    const seatM = mat('#7a2a2a', 0.7);
    const front = wheel(0.33, 0.05, tyre, spoke, 8);
    front.position.set(0, 0.33, -0.65);
    const rear = wheel(0.33, 0.05, tyre, spoke, 8);
    rear.position.set(0, 0.33, 0.45);
    const side = wheel(0.28, 0.05, tyre, spoke, 8);
    side.position.set(1.25, 0.28, 0.1);
    r.add(front, rear, side);
    this.wheels.push(front, rear, side);
    rod(frame, v3(0, 0.33, 0.45), v3(0, 0.95, 0.12), 0.025, r);
    rod(frame, v3(0, 0.95, 0.12), v3(0, 0.98, -0.55), 0.025, r);
    rod(frame, v3(0, 0.98, -0.55), v3(0, 0.33, -0.65), 0.025, r);
    rod(frame, v3(0, 0.55, 0.0), v3(0, 0.95, 0.12), 0.02, r);
    rod(frame, v3(-0.25, 1.15, -0.55), v3(0.25, 1.15, -0.55), 0.018, r);
    rod(frame, v3(0, 0.98, -0.55), v3(0, 1.15, -0.55), 0.02, r);
    box(mat('#222', 0.6), 0.14, 0.05, 0.26, 0, 0.98, 0.15, r);
    // sidecar: a boxy seat with a backrest, a little roof and the rack behind
    box(frame, 0.85, 0.08, 1.2, 0.95, 0.42, 0.1, r);
    box(seatM, 0.7, 0.14, 0.45, 0.95, 0.55, -0.05, r);
    box(frame, 0.8, 0.55, 0.06, 0.95, 0.78, 0.25, r);
    box(frame, 0.06, 0.32, 1.2, 1.37, 0.6, 0.1, r);
    box(frame, 0.06, 0.32, 1.2, 0.53, 0.6, 0.1, r);
    rod(frame, v3(0.55, 0.42, -0.1), v3(0, 0.45, -0.1), 0.025, r);
    rod(frame, v3(0.55, 0.42, 0.5), v3(0, 0.45, 0.45), 0.025, r);
    box(mat('#6b4a2a', 0.9), 0.8, 0.05, 0.5, 0.95, 0.5, 0.62, r);
    for (const z of [-0.45, 0.5]) rod(frame, v3(1.35, 0.7, z), v3(1.35, 1.55, z), 0.015, r);
    box(mat('#d9cfb0', 0.8, { side: THREE.DoubleSide }), 0.95, 0.04, 1.1, 0.95, 1.58, 0.02, r);
    compact(r, this.wheels);
  }

  update(rolled: number) {
    this.roll += rolled / 0.33;
    for (const w of this.wheels) w.rotation.x = -this.roll;
  }
}

/** A plain town car for traffic. */
/** Side profile (z along the car, y up) extruded across its width. */
function profile(points: [number, number][], width: number, material: THREE.Material, bevel = 0.04) {
  const sh = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(Math.PI / 2);
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export type CarKind = 'sedan' | 'pickup' | 'van' | 'bike';

/** A car seen in Mandalay: a small sedan, a Mazda-style pickup (a "line car"), a minivan, or a motorbike with its rider. */
export function makeCar(color: string, kind: CarKind = 'sedan') {
  const g = new THREE.Group();
  g.userData.kind = kind;
  const paint = mat(color, 0.3, { metalness: 0.35 });
  const glass = mat('#1f2a33', 0.08, { metalness: 0.4 });
  const dark = mat('#222428', 0.7);
  const chrome = mat('#c9c9c4', 0.3, { metalness: 0.8 });
  const lamp = mat('#fff6d8', 0.3, { emissive: '#fff0c0', emissiveIntensity: 0.25 });
  const tail = mat('#b0201a', 0.4, { emissive: '#801010', emissiveIntensity: 0.2 });
  const tyre = mat('#1b1b1b', 0.9);
  const hub = mat('#b9b9b4', 0.4, { metalness: 0.6 });
  if (kind === 'bike') {
    box(paint, 0.3, 0.35, 1.0, 0, 0.6, 0, g);
    box(dark, 0.28, 0.12, 0.6, 0, 0.82, 0.15, g);
    box(chrome, 0.6, 0.04, 0.04, 0, 1.05, -0.5, g);
    for (const z of [-0.62, 0.62]) { const w = wheel(0.3, 0.09, tyre, hub); w.position.set(0, 0.3, z); g.add(w); }
    // the rider, shirt and longyi, leaning forward a little
    const shirt = mat(['#e7dcc4', '#3a5a8a', '#b8463a', '#f2f2f2'][Math.floor(Math.random() * 4)], 0.85);
    const skin = mat('#9a6440', 0.6);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.55, 10).scale(1, 1, 0.75), shirt);
    body.position.set(0, 1.2, 0.12);
    body.rotation.x = -0.25;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skin);
    head.position.set(0, 1.58, -0.02);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), paint);
    helmet.position.set(0, 1.6, -0.02);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.5), mat('#3e4f3a', 0.8));
    legs.position.set(0, 0.92, -0.05);
    g.add(body, head, helmet, legs);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), skin);
      arm.position.set(s * 0.2, 1.18, -0.25);
      arm.rotation.x = 1.0;
      g.add(arm);
    }
    return g;
  }
  const W = kind === 'van' ? 1.72 : 1.68;
  if (kind === 'sedan') {
    g.add(profile([[-2.15, 0.32], [-2.18, 0.72], [-1.2, 0.9], [1.6, 0.92], [2.15, 0.86], [2.18, 0.34], [1.55, 0.3], [1.5, 0.52], [1.0, 0.52], [0.95, 0.3], [-0.95, 0.3], [-1.0, 0.52], [-1.5, 0.52], [-1.55, 0.3]], W, paint));
    g.add(profile([[-1.12, 0.9], [-0.5, 1.36], [0.72, 1.38], [1.4, 0.92]], W - 0.14, glass, 0.02));
    g.add(profile([[-0.52, 1.34], [0.74, 1.36], [0.7, 1.42], [-0.46, 1.42]], W - 0.1, paint, 0.03));
    for (const z of [-0.5, 0.12, 0.72]) box(paint, W - 0.08, 0.46, 0.08, 0, 1.13, z, g).rotation.x = z < 0 ? 0.5 : z > 0.5 ? -0.6 : 0;
  } else if (kind === 'van') {
    g.add(profile([[-2.2, 0.32], [-2.25, 0.8], [-1.75, 1.0], [2.2, 1.0], [2.22, 0.34], [1.55, 0.3], [1.5, 0.52], [1.0, 0.52], [0.95, 0.3], [-0.95, 0.3], [-1.0, 0.52], [-1.5, 0.52], [-1.55, 0.3]], W, paint));
    g.add(profile([[-1.75, 1.0], [-1.1, 1.62], [2.18, 1.64], [2.2, 1.0]], W - 0.12, glass, 0.02));
    g.add(profile([[-1.1, 1.6], [2.2, 1.62], [2.2, 1.78], [-1.0, 1.78]], W - 0.06, paint, 0.03));
    for (const z of [-0.2, 0.75, 1.6]) box(paint, W - 0.06, 0.6, 0.12, 0, 1.3, z, g);
  } else {
    // pickup: cab in front, an open bed with a canopy frame and benches behind
    g.add(profile([[-2.3, 0.34], [-2.32, 0.76], [-1.55, 0.92], [2.3, 0.92], [2.32, 0.36], [1.65, 0.32], [1.6, 0.54], [1.1, 0.54], [1.05, 0.32], [-1.05, 0.32], [-1.1, 0.54], [-1.6, 0.54], [-1.65, 0.32]], W, paint));
    g.add(profile([[-1.55, 0.92], [-1.05, 1.5], [-0.15, 1.52], [-0.1, 0.92]], W - 0.12, glass, 0.02));
    g.add(profile([[-1.05, 1.48], [-0.15, 1.5], [-0.12, 1.6], [-1.0, 1.6]], W - 0.06, paint, 0.03));
    box(paint, W - 0.06, 0.62, 0.1, 0, 1.2, -0.1, g);
    for (const s of [-1, 1]) box(paint, 0.06, 0.36, 2.3, s * (W / 2 - 0.03), 1.1, 1.15, g);
    box(paint, W, 0.36, 0.06, 0, 1.1, 2.3, g);
    const frame = mat('#3a3a3a', 0.6, { metalness: 0.5 });
    for (const z of [0.2, 1.2, 2.25]) for (const s of [-1, 1]) box(frame, 0.05, 0.9, 0.05, s * (W / 2 - 0.05), 1.65, z, g);
    const canvas = mat('#2e4f7a', 0.9, { side: THREE.DoubleSide });
    box(canvas, W + 0.1, 0.04, 2.3, 0, 2.12, 1.2, g);
    for (const s of [-1, 1]) box(mat('#7a5a3a', 0.8), 0.3, 0.06, 2.0, s * 0.55, 1.12, 1.25, g);
  }
  // bumpers, lamps, mirrors, number plates
  const len = kind === 'pickup' ? 2.32 : kind === 'van' ? 2.24 : 2.18;
  box(dark, W + 0.04, 0.16, 0.12, 0, 0.38, -len, g);
  box(dark, W + 0.04, 0.16, 0.12, 0, 0.38, len, g);
  for (const s of [-1, 1]) {
    box(lamp, 0.32, 0.12, 0.04, s * (W / 2 - 0.25), 0.66, -len - 0.02, g);
    box(tail, 0.26, 0.14, 0.04, s * (W / 2 - 0.2), 0.7, len + 0.02, g);
    box(dark, 0.12, 0.08, 0.06, s * (W / 2 + 0.06), 1.0, kind === 'sedan' ? -0.95 : -1.35, g);
  }
  box(mat('#f2f2ea', 0.5), 0.42, 0.12, 0.02, 0, 0.5, -len - 0.07, g);
  box(mat('#f2f2ea', 0.5), 0.42, 0.12, 0.02, 0, 0.55, len + 0.07, g);
  for (const z of kind === 'pickup' ? [-1.35, 1.35] : [-1.25, 1.25]) for (const s of [-1, 1]) {
    const w = wheel(0.31, 0.21, tyre, hub);
    w.position.set(s * (W / 2 - 0.08), 0.31, z);
    g.add(w);
  }
  compact(g, []);
  return g;
}

/**
 * Merges every still mesh of a model into one mesh per material, keeping the
 * listed moving parts (wheels, doors, props, riders) as they are. Cuts a bus
 * from ~70 draw calls to ~15.
 */
export function compact(root: THREE.Object3D, keep: THREE.Object3D[]) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const kept = (o: THREE.Object3D) => {
    for (let x: THREE.Object3D | null = o; x && x !== root; x = x.parent) if (keep.includes(x)) return true;
    return false;
  };
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const remove: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || kept(m) || Array.isArray(m.material)) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const list = groups.get(m.material) ?? [];
    list.push(g);
    groups.set(m.material, list);
    remove.push(m);
  });
  for (const m of remove) m.parent?.remove(m);
  for (const [material, list] of groups) {
    const merged = mergeGeometries(list);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}
