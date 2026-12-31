import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bare, bareMaterial } from '../sky/bare';

// What the festivals put on the green. Everything of one festival is merged
// into a few meshes with the colours in the vertices. In here the middle of
// the ground is 0,0 and the stage side is +z.

const FONT = "'Myanmar Sangam MN', 'Noto Sans Myanmar', 'Myanmar Text', 'Padauk', sans-serif";

/** Gathers coloured shapes into one geometry. */
class Pile {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, ry = 0) {
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    this.parts.push(g.index ? g.toNonIndexed() : g);
    return this;
  }
  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry); }
  pole(r: number, h: number, color: string, x: number, y: number, z: number, top = r) { return this.add(new THREE.CylinderGeometry(top, r, h, 9), color, x, y + h / 2, z); }
  ball(r: number, color: string, x: number, y: number, z: number, sy = 1, detail = 1) { return this.add(new THREE.IcosahedronGeometry(r, detail).scale(1, sy, 1), color, x, y, z); }
  mesh(m: THREE.Material) {
    const o = new THREE.Mesh(mergeGeometries(this.parts)!, m);
    o.castShadow = o.receiveShadow = true;
    return o;
  }
}
const chance = (seed: number) => { let s = seed; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
const matt = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });

/** A board with a word on it. */
function board(text: string, small: string, w: number, h: number, ground: string, ink: string) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round(1024 * h / w);
  const g = c.getContext('2d')!;
  g.fillStyle = ground;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = ink;
  g.lineWidth = 14;
  g.strokeRect(20, 20, c.width - 40, c.height - 40);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${c.height * 0.4}px ${FONT}`;
  g.fillText(text, 512, c.height * 0.43);
  g.font = `600 ${c.height * 0.15}px ${FONT}`;
  g.fillText(small, 512, c.height * 0.81);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
}

/** A string of little flags between two points, hanging a bit. */
function bunting(p: Pile, a: THREE.Vector3, b: THREE.Vector3, sag = 0.5) {
  const n = Math.round(a.distanceTo(b) / 0.42), ry = Math.atan2(-(b.z - a.z), b.x - a.x);
  const tints = ['#ffd23f', '#e8447a', '#33a1c9', '#7cc04b', '#f28a2e'];
  for (let i = 0; i <= n; i++) {
    const t = i / n, q = a.clone().lerp(b, t);
    q.y -= sag * 4 * t * (1 - t);
    p.add(new THREE.CircleGeometry(0.17, 3).rotateZ(-Math.PI / 2).scale(1, 1.25, 1), tints[i % 5], q.x, q.y - 0.12, q.z, ry);
    if (i < n) p.add(new THREE.BoxGeometry(0.43, 0.012, 0.012), '#5b4a35', q.x + (b.x - a.x) / n / 2, q.y, q.z + (b.z - a.z) / n / 2, ry);
  }
}

/** Padauk, the yellow flower that opens with the first showers of Thingyan. */
function padauk(p: Pile, x: number, y: number, z: number, size: number, r: () => number) {
  for (let i = 0; i < 7; i++) p.ball(size * (0.32 + r() * 0.14), '#4f7d33', x + (r() - 0.5) * size, y + (r() - 0.5) * size, z + (r() - 0.5) * size, 0.7, 0);
  for (let i = 0; i < 34; i++) {
    const a = r() * 7, e = r() * 2 - 0.7, k = size * 0.72;
    p.ball(size * (0.1 + r() * 0.08), r() < 0.7 ? '#ffc928' : '#ffdf6b', x + Math.cos(a) * Math.cos(e) * k, y + Math.sin(e) * k, z + Math.sin(a) * Math.cos(e) * k, 1, 0);
  }
}

/** The floor of the Thingyan stage, and where its front edge is. */
export const STAGE = { y: 1.05, front: -1.5, back: 1.5, half: 3.6 };
/** Barrels of water round the ground, by where they stand. */
export const BARRELS: [number, number][] = [[-3.4, 5.6], [3.4, 5.6], [-5.6, -5], [5.6, -5]];

/** The pandal, its barrels and its flags. `stage` is how far out it stands. */
export function makeThingyan(stage: number) {
  const g = new THREE.Group();
  const p = new Pile();
  const r = chance(7);
  const { y, half, front, back } = STAGE;
  // bamboo floor on posts
  p.box(half * 2, 0.12, back - front, '#b98d50', 0, y - 0.06, stage);
  for (let i = 0; i < 18; i++) p.box(0.012, 0.01, back - front, '#8d6635', -half + (i + 0.5) * half / 9, y + 0.002, stage);
  for (const x of [-half + 0.15, 0, half - 0.15]) for (const z of [front + 0.12, back - 0.12]) p.pole(0.07, y, '#a8803f', x, 0, stage + z);
  // the skirt round it: bright cloth in stripes
  for (let i = 0; i < 24; i++) p.box(half / 12, 0.75, 0.03, ['#e8447a', '#ffd23f'][i % 2], -half + (i + 0.5) * half / 12, y - 0.44, stage + front - 0.02);
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) p.box(0.03, 0.75, 0.3, ['#ffd23f', '#e8447a'][i % 2], s * (half + 0.02), y - 0.44, stage + front + 0.15 + i * 0.3);
  // posts wound with ribbon, and a roof edge
  for (const x of [-half + 0.1, half - 0.1]) for (const z of [front + 0.1, back - 0.1]) {
    p.pole(0.06, 3, '#c39a54', x, y, stage + z);
    for (let i = 0; i < 9; i++) p.add(new THREE.CylinderGeometry(0.068, 0.068, 0.09, 9), ['#e8447a', '#33a1c9'][i % 2], x, y + 0.3 + i * 0.32, stage + z);
  }
  p.box(half * 2 + 0.5, 0.1, back - front + 0.5, '#d9b468', 0, y + 3.02, stage);
  for (let i = 0; i < 30; i++) p.add(new THREE.CircleGeometry(0.19, 3).rotateZ(-Math.PI / 2), ['#ffd23f', '#7cc04b', '#e8447a'][i % 3], -half + (i + 0.5) * half / 15, y + 2.86, stage + front - 0.28);
  // backdrop
  p.box(half * 2 - 0.1, 2.9, 0.06, '#f6c6d6', 0, y + 1.45, stage + back - 0.05);
  for (let i = 0; i < 7; i++) p.add(new THREE.CircleGeometry(0.5, 20, 0, Math.PI), ['#8fd3e8', '#bfe8f3'][i % 2], -3 + i, y + 0.02, stage + back - 0.1 - (i % 2) * 0.012, Math.PI);
  // the water pot of Thingyan with its flowers, either side
  for (const s of [-1, 1]) {
    p.add(new THREE.SphereGeometry(0.34, 14, 10).scale(1, 0.85, 1), '#b4562f', s * 2.95, y + 0.29, stage + front + 0.5);
    p.add(new THREE.CylinderGeometry(0.2, 0.13, 0.16, 12), '#b4562f', s * 2.95, y + 0.62, stage + front + 0.5);
    padauk(p, s * 2.95, y + 0.98, stage + front + 0.5, 0.42, r);
    padauk(p, s * (half - 0.1), y + 2.95, stage + front - 0.1, 0.6, r);
    padauk(p, s * 1.3, y + 3.12, stage + front - 0.1, 0.45, r);
  }
  padauk(p, 0, y + 3.35, stage + front - 0.05, 0.7, r);
  // steps up at the side
  for (let i = 0; i < 3; i++) p.box(0.34, 0.06, 1, '#a57a3f', half + 1 - i * 0.34, 0.26 + i * 0.27, stage + 0.4);
  // barrels
  for (const [x, z] of BARRELS) {
    p.add(new THREE.CylinderGeometry(0.42, 0.38, 0.92, 18, 1, true), '#2f79b5', x, 0.46, z);
    for (const h of [0.12, 0.46, 0.8]) p.add(new THREE.TorusGeometry(0.425, 0.022, 6, 20).rotateX(Math.PI / 2), '#255f91', x, h, z);
    p.add(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 18), '#24506f', x, 0.02, z);
  }
  // four tall poles and the flags between them and the stage
  const tops = [[-7, 5], [-7, -6], [7, -6], [7, 5]].map(([x, z]) => { p.pole(0.05, 4.2, '#b58c48', x, 0, z, 0.03); padauk(p, x, 4.2, z, 0.32, r); return new THREE.Vector3(x, 4.05, z); });
  bunting(p, tops[0], tops[1], 0.8);
  bunting(p, tops[1], tops[2], 1);
  bunting(p, tops[2], tops[3], 0.8);
  bunting(p, tops[0], new THREE.Vector3(-half, y + 2.95, stage + front));
  bunting(p, new THREE.Vector3(half, y + 2.95, stage + front), tops[3]);
  g.add(p.mesh(matt()));
  const sign = board('သင်္ကြန်', 'ရေကစားမဏ္ဍပ် · THINGYAN', 4, 1.5, '#d6246a', '#ffe27a');
  sign.position.set(0, y + 1.85, stage + back - 0.12);
  sign.rotation.y = Math.PI;
  g.add(sign);
  // water in the barrels, and what has been thrown about already
  const water = new THREE.InstancedMesh(new THREE.CircleGeometry(0.4, 18).rotateX(-Math.PI / 2), bareMaterial({ color: '#8fc9e6', roughness: 0.05, metalness: 0.1 }), BARRELS.length);
  BARRELS.forEach(([x, z], i) => water.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.82, z)));
  g.add(water);
  return g;
}

// ---------------------------------------------------------------------------
// Thadingyut

/** Clusters of oil lamps the player lights, in a ring round the shrine. */
export const CLUSTERS = 8;

const FLAME = new THREE.Color('#ffb24a').multiplyScalar(3);
export function glowMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export interface Lights { group: THREE.Group; clusters: P3[]; light(bits: number, time: number, on: boolean): void; }
export interface P3 { x: number; y: number; z: number; }

/** Rows of lamps and hanging paper lanterns. `shrine` is where the pagoda is on the -z side, `ring` how wide its circle of lamps. */
export function makeLights(shrine: number, ring: number, height: (x: number, z: number) => number, sand: boolean): Lights {
  const group = new THREE.Group();
  const p = new Pile();
  // each cluster lights its own share of the rows, so the whole green fills up as the player goes round
  const at: { x: number; y: number; z: number; k: number }[] = [];
  const clusters: P3[] = [];
  for (let k = 0; k < CLUSTERS; k++) {
    const a = (k + 0.5) / CLUSTERS * Math.PI * 2;
    const x = Math.sin(a) * ring, z = shrine + Math.cos(a) * ring;
    clusters.push({ x, y: height(x, z), z });
    for (let i = -2; i <= 2; i++) { const b = a + i * 0.27 / ring; at.push({ x: Math.sin(b) * ring, y: 0, z: shrine + Math.cos(b) * ring, k }); }
    for (let i = 3; i <= 5; i++) for (const s of i === 5 ? [1] : [-1, 1]) { const b = a + s * i / 9.4 * Math.PI * 2 / CLUSTERS; at.push({ x: Math.sin(b) * (ring + 0.35), y: 0, z: shrine + Math.cos(b) * (ring + 0.35), k }); }
  }
  // two rows down to the stage end, a way for people to come
  for (const s of [-1, 1]) for (let i = 0; i < 24; i++) at.push({ x: s * 3.4, y: 0, z: shrine + ring + 1 + i * 0.62, k: Math.floor(i / 3) });
  for (const q of at) q.y = height(q.x, q.z);
  const m = new THREE.Matrix4();
  const saucers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.095, 0.055, 0.05, 10), new THREE.MeshStandardMaterial({ color: '#9a5a38', roughness: 0.9 }), at.length);
  const flames = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 7, 5).scale(1, 2.2, 1).translate(0, 0.1, 0), new THREE.MeshBasicMaterial({ color: FLAME }), at.length);
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowMap(), color: '#ff9a3a', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }), at.length);
  at.forEach((q, i) => saucers.setMatrixAt(i, m.makeTranslation(q.x, q.y + 0.03, q.z)));
  flames.frustumCulled = pool.frustumCulled = false;
  group.add(saucers, flames, pool);
  // paper lanterns on bamboo
  const poles: [number, number][] = [[-6.6, 5], [-6.6, 0], [-6.6, -5], [6.6, -5], [6.6, 0], [6.6, 5]];
  const paper: { x: number; y: number; z: number; c: string }[] = [];
  const tints = ['#ff5a3c', '#ffb52e', '#ff7fb0', '#7fd06a', '#ffd76a'];
  poles.forEach(([x, z], i) => {
    const y = height(x, z);
    p.pole(0.045, 3.3, '#a8803f', x, y, z, 0.03);
    p.box(1.5, 0.035, 0.035, '#a8803f', x, y + 3.1, z);
    for (const s of [-1, 0, 1]) { paper.push({ x: x + s * 0.65, y: y + (s ? 2.62 : 2.4), z, c: tints[(i * 2 + s + 1) % 5] }); p.box(0.008, s ? 0.3 : 0.5, 0.008, '#3a2c1c', x + s * 0.65, y + (s ? 2.95 : 2.85), z); }
  });
  const lamp = new THREE.IcosahedronGeometry(0.21, 1).scale(1, 1.15, 1);
  const lanterns = new THREE.InstancedMesh(lamp, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.95, 0.95) }), paper.length);
  const tint = new THREE.Color();
  paper.forEach((q, i) => { lanterns.setMatrixAt(i, m.makeTranslation(q.x, q.y, q.z)); lanterns.setColorAt(i, tint.set(q.c)); });
  group.add(lanterns);
  // where there is no pagoda, one of sand is heaped up, as is done on the river bank
  if (sand) {
    const wet = '#cdb07a';
    const y = height(0, shrine);
    [[1.7, 1.55, 0.35], [1.4, 1.25, 0.35], [1.1, 0.95, 0.35]].reduce((h, [a, b, t]) => { p.add(new THREE.CylinderGeometry(b, a, t, 24), wet, 0, y + h + t / 2, shrine); return h + t; }, 0);
    p.add(new THREE.LatheGeometry([[0.86, 0], [0.84, 0.2], [0.68, 0.5], [0.42, 0.85], [0.26, 1.15], [0.14, 1.5], [0.02, 2]].map(([a, b]) => new THREE.Vector2(a, b)), 24), wet, 0, y + 1.05, shrine);
    p.add(new THREE.ConeGeometry(0.12, 0.4, 10), '#e0ad3a', 0, y + 3.1, shrine);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; p.pole(0.012, 0.7, '#8a6a3a', Math.cos(a) * 1.62, y, shrine + Math.sin(a) * 1.62); p.add(new THREE.CircleGeometry(0.12, 3), ['#ffd23f', '#e8447a', '#fff4d8'][i % 3], Math.cos(a) * 1.62, y + 0.7, shrine + Math.sin(a) * 1.62, i); }
  }
  group.add(p.mesh(matt()));

  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const size = new THREE.Vector3();
  const q0 = new THREE.Quaternion();
  const here = new THREE.Vector3();
  return {
    group, clusters,
    light(bits, time, on) {
      at.forEach((q, i) => {
        const lit = on && bits >> q.k & 1;
        flames.setMatrixAt(i, lit ? m.compose(here.set(q.x, q.y + 0.03, q.z), q0, size.set(1, 1 + Math.sin(time * 9 + i * 2.1) * 0.2, 1)) : zero);
        pool.setMatrixAt(i, lit ? m.makeTranslation(q.x, q.y + 0.05, q.z) : zero);
      });
      flames.instanceMatrix.needsUpdate = pool.instanceMatrix.needsUpdate = true;
      lanterns.visible = on;
    },
  };
}

/** The low bamboo bed the elders sit on, with a mat and a tray of offerings. */
export function makeBed() {
  const p = new Pile();
  p.box(2.3, 0.07, 1.1, '#b98d50', 0, 0.42, 0);
  for (const x of [-1, 1]) for (const z of [-0.42, 0.42]) p.pole(0.045, 0.42, '#96703a', x, 0, z);
  p.box(2.1, 0.02, 0.95, '#c8503f', 0, 0.47, 0);
  p.box(1.9, 0.022, 0.75, '#e6c06a', 0, 0.471, 0);
  // bananas and a coconut, as an offering bowl is made up
  p.pole(0.05, 0.12, '#b98a2e', 0, 0.48, 0, 0.17);
  p.add(new THREE.CylinderGeometry(0.22, 0.17, 0.05, 16), '#d9a93a', 0, 0.62, 0);
  p.ball(0.11, '#6f8f3a', 0, 0.74, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; p.ball(0.055, '#f0c62e', Math.cos(a) * 0.14, 0.69, Math.sin(a) * 0.14, 1.5); }
  // the mat in front, for kneeling
  p.box(1.9, 0.12, 1.2, '#b98d50', 0, 0.06, -1.45).box(1.75, 0.02, 1.05, '#d2a95c', 0, 0.13, -1.45);
  return p.mesh(matt());
}

// ---------------------------------------------------------------------------
// The sky lanterns

const CAN = 28;
interface Kite { x: number; y: number; z: number; r: number; t: number; big: number; vx: number; vz: number; mine: boolean; }
/** Paper balloons with a fire under them, going up over the green. */
export function makeBalloons() {
  const group = new THREE.Group();
  const wall = new THREE.LatheGeometry([[0.24, 0], [0.33, 0.18], [0.4, 0.5], [0.38, 0.8], [0.25, 1], [0.01, 1.07]].map(([a, b]) => new THREE.Vector2(a, b)), 14);
  const n = wall.attributes.position.count, c = new Float32Array(n * 3);
  // brightest near the flame
  for (let i = 0; i < n; i++) { const k = 1 - wall.attributes.position.getY(i) / 1.3; c.set([1.5 * (0.35 + k * 0.7), 0.6 * (0.12 + k * 0.85), 0.14 * k * k], i * 3); }
  wall.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const o = new THREE.InstancedMesh(wall, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), CAN);
  o.frustumCulled = false;
  group.add(o);
  let list: Kite[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3();
  return {
    group,
    get count() { return list.length; },
    clear() { list = []; o.count = 0; },
    /** Lets one go from here; it swells before it rises. */
    release(x: number, y: number, z: number, mine = false, t = 0) {
      if (list.length >= CAN) { const i = list.findIndex((k) => !k.mine); list.splice(Math.max(0, i), 1); }
      const a = Math.random() * 7;
      list.push({ x, y, z, r: a, t, big: 0.85 + Math.random() * 0.3, vx: Math.cos(a) * 0.12, vz: Math.sin(a) * 0.12, mine });
    },
    update(dt: number, time: number, wind: number) {
      for (const k of list) {
        k.t += dt;
        const up = Math.min(1, Math.max(0, k.t - 2.2) / 3);
        k.y += up * (0.9 + k.big * 0.3) * dt;
        k.x += (k.vx + wind * 0.55 * up) * up * dt;
        k.z += (k.vz + wind * 0.2) * up * dt;
      }
      list = list.filter((k) => k.t < 85);
      list.forEach((k, i) => {
        const full = Math.min(1, 0.35 + k.t * 0.3) * k.big;
        o.setMatrixAt(i, m.compose(at.set(k.x, k.y, k.z), q.setFromEuler(e.set(Math.sin(time + k.r) * 0.07, k.r, Math.cos(time * 0.8 + k.r) * 0.07)), size.set(full, k.big * Math.min(1, 0.6 + k.t * 0.2), full).multiplyScalar(Math.min(1, (85 - k.t) / 8))));
      });
      o.count = list.length;
      o.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------
// Snow

/** Snow walls to hide behind: middle and half length along x. They stop a ball below TOP. */
export const WALLS: { x: number; z: number; half: number }[] = [{ x: -2.7, z: 3.6, half: 1.1 }, { x: 2.7, z: 3.6, half: 1.1 }, { x: -2.7, z: -3.6, half: 1.1 }, { x: 2.7, z: -3.6, half: 1.1 }];
export const WALL_TOP = 0.85;

const SNOW = '#eef4fb';
export function makeForts() {
  const p = new Pile(), r = chance(23);
  for (const w of WALLS) {
    for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - (row === 2 ? 1 : 0); i++) {
      const x = w.x - w.half + (i + 0.5 + (row === 2 ? 0.5 : 0)) * w.half * 2 / 5;
      p.add(new THREE.SphereGeometry(0.27, 9, 7).scale(1.05, 0.72, 0.95), r() < 0.5 ? SNOW : '#dfe9f4', x + (r() - 0.5) * 0.06, 0.14 + row * 0.27, w.z + (r() - 0.5) * 0.05, r() * 3);
    }
    // a heap of balls made ready behind it
    const s = Math.sign(w.z);
    for (let i = 0; i < 9; i++) p.ball(0.085, '#ffffff', w.x + (i % 3 - 1) * 0.17 + (i > 6 ? 0.08 : 0), 0.08 + (i > 5 ? 0.13 : 0), w.z + s * (0.62 + Math.floor(i % 6 / 3) * 0.17));
  }
  for (const [z, c] of [[6.6, '#c8322b'], [-6.6, '#2c62b8']] as const) for (const s of [-1, 1]) {
    p.pole(0.03, 2.3, '#8a6a42', s * 5, 0, z);
    p.add(new THREE.PlaneGeometry(0.75, 0.48), c, s * 5 + 0.4, 2.02, z);
  }
  return p.mesh(bare(matt()));
}

/** Rolled snow, a little lumpy. */
function lump(radius: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(radius, 4), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i) / radius, y = a.getY(i) / radius, z = a.getZ(i) / radius;
    const k = 1 + 0.035 * Math.sin(x * 5 + seed) * Math.sin(y * 6 + seed * 2) + 0.02 * Math.sin(z * 11 + x * 9 + seed);
    a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
export const snowMaterial = () => bareMaterial({ color: '#f1f6fc', roughness: 0.95 });

/** The three balls of a snowman, from the ground up: radius and the height of the middle. */
export const PARTS: { r: number; y: number }[] = [{ r: 0.56, y: 0.48 }, { r: 0.41, y: 1.24 }, { r: 0.28, y: 1.8 }];
export const DRESSINGS = 3;

export function makeSnowman() {
  const group = new THREE.Group();
  const white = snowMaterial();
  const balls = PARTS.map(({ r, y }, i) => { const o = new THREE.Mesh(lump(r, i * 3 + 1), white); o.position.y = y; o.castShadow = o.receiveShadow = true; group.add(o); return o; });
  // the face looks along -z, as people do
  const face = new Pile();
  for (const s of [-1, 1]) face.ball(0.032, '#1d1a17', s * 0.095, 1.87, -0.255);
  face.add(new THREE.ConeGeometry(0.035, 0.24, 10).rotateX(-Math.PI / 2), '#e8792c', 0, 1.8, -0.37);
  for (let i = -2; i <= 2; i++) face.ball(0.018, '#1d1a17', i * 0.052, 1.7 + Math.abs(i) * 0.014, -0.255 + Math.abs(i) * 0.012);
  for (const y of [1.12, 1.28, 1.42]) face.ball(0.03, '#3b2b20', 0, y, -0.4 + Math.abs(y - 1.24) * 0.25);
  for (const s of [-1, 1]) {
    face.add(new THREE.CylinderGeometry(0.014, 0.024, 0.75, 6).rotateZ(s * -1.05), '#5b4129', s * 0.66, 1.46, 0);
    for (const k of [-0.5, 0.45]) face.add(new THREE.CylinderGeometry(0.007, 0.011, 0.2, 5).rotateZ(s * (-1.05 + k)), '#5b4129', s * 1.02, 1.66 + (k < 0 ? 0.06 : 0), 0);
  }
  // and what it can wear
  const wear = [new Pile(), new Pile(), new Pile()];
  wear[0].add(new THREE.ConeGeometry(0.46, 0.27, 22, 1, true), '#c9a35c', 0, 2.15, 0).add(new THREE.TorusGeometry(0.455, 0.012, 5, 24).rotateX(Math.PI / 2), '#8d6a32', 0, 2.02, 0)
    .add(new THREE.TorusGeometry(0.27, 0.062, 8, 20).rotateX(Math.PI / 2), '#c23a35', 0, 1.57, 0).box(0.12, 0.42, 0.05, '#c23a35', 0.12, 1.36, -0.4).box(0.12, 0.06, 0.052, '#f1d77a', 0.12, 1.2, -0.4);
  // a gaung baung with its wing, and a longyi
  wear[1].add(new THREE.CylinderGeometry(0.235, 0.265, 0.17, 20), '#f0c7cf', 0, 2.02, 0).add(new THREE.SphereGeometry(0.235, 16, 8, 0, 7, 0, 1.6).scale(1, 0.4, 1), '#f0c7cf', 0, 2.1, 0)
    .add(new THREE.SphereGeometry(0.14, 10, 8).scale(1.25, 0.75, 0.3), '#e9b4bf', 0.27, 2.12, 0, 0.3);
  for (let i = 0; i < 28; i++) wear[1].add(new THREE.SphereGeometry(PARTS[0].r * 1.06, 2, 8, i / 28 * Math.PI * 2, Math.PI / 14, 1.05, 1.5), ['#3f6a4c', '#345a40', '#3f6a4c', '#a98d45'][i % 4], 0, PARTS[0].y, 0);
  wear[1].add(new THREE.SphereGeometry(0.1, 10, 8).scale(1.3, 0.8, 0.7), '#345a40', 0, 0.76, -0.5);
  // flowers in the hair and thanaka on the cheeks
  const r = chance(5);
  for (let i = 0; i < 13; i++) { const a = -0.3 + i / 12 * 3.7; wear[2].ball(0.05 + r() * 0.02, ['#ffc928', '#fff3d0', '#ffdf6b'][i % 3], Math.cos(a) * 0.25, 1.98 + Math.sin(i * 1.7) * 0.015, Math.sin(a) * 0.25, 0.8, 0); }
  for (const s of [-1, 1]) wear[2].add(new THREE.SphereGeometry(0.066, 12, 8).scale(1, 1, 0.3), '#e8cf8f', s * 0.15, 1.775, -0.222, s * -0.6);
  wear[2].add(new THREE.TorusGeometry(0.29, 0.05, 8, 22).rotateX(Math.PI / 2), '#d4588a', 0, 1.57, 0);
  const features = face.mesh(bare(matt()));
  const clothes = wear.map((w) => w.mesh(bare(matt())));
  group.add(features, ...clothes);
  return {
    group,
    /** `parts` balls are up; `look` is what it wears, from 1, or 0 for nothing yet; `left` is how much has not melted. */
    set(parts: number, look: number, left: number) {
      group.visible = parts > 0 && left > 0.04;
      balls.forEach((b, i) => { b.visible = i < parts; });
      features.visible = parts >= 3;
      clothes.forEach((c, i) => { c.visible = parts >= 3 && look === i + 1; });
      group.scale.set(0.75 + left * 0.25, 0.15 + left * 0.85, 0.75 + left * 0.25);
    },
  };
}
export const makeRoller = () => { const o = new THREE.Mesh(lump(1, 4), snowMaterial()); o.castShadow = true; return o; };

/** The bowl water is thrown from. */
export function makeBowl() {
  const o = new THREE.Mesh(new THREE.LatheGeometry([[0.01, 0], [0.08, 0.01], [0.13, 0.06], [0.145, 0.12], [0.135, 0.12], [0.11, 0.05], [0.01, 0.025]].map(([a, b]) => new THREE.Vector2(a, b)), 16), bareMaterial({ color: '#cfd6dc', roughness: 0.28, metalness: 0.75, side: THREE.DoubleSide }));
  o.castShadow = true;
  return o;
}
