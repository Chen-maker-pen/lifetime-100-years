import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Small things on the pavement. Each is one mesh with its colours in the
// vertices; white parts take the colour of the copy (a motorbike's paint, a
// stool's plastic). Fronts face -z like every vehicle in the game.

type G = THREE.BufferGeometry;

function part(g: G, color: string): G {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  const c = new THREE.Color(color);
  const n = out.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
const join = (parts: G[]) => mergeGeometries(parts)!;
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const cyl = (r1: number, r0: number, h: number, x: number, y: number, z: number, color: string, seg = 8, open = false) => part(new THREE.CylinderGeometry(r1, r0, h, seg, 1, open).translate(x, y, z), color);
const ball = (r: number, x: number, y: number, z: number, color: string, sx = 1, sy = 1, sz = 1) => part(new THREE.SphereGeometry(r, 8, 6).scale(sx, sy, sz).translate(x, y, z), color);
function rod(a: [number, number, number], b: [number, number, number], r: number, color: string, seg = 5) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b);
  const d = q.clone().sub(p);
  const g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  p.add(q).multiplyScalar(0.5);
  return part(g.translate(p.x, p.y, p.z), color);
}
/** A side-on outline (z forward is negative, y up) given some thickness. */
function plate(points: [number, number][], width: number, color: string, bevel = 0.02) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 });
  // the shape lies in x,y: turn it so its x runs along the bike
  g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
  return part(g, color);
}

const BLACK = '#17181a', STEEL = '#a9adb0', GREY = '#4a4d50', PAINT = '#ffffff';

function wheel(z: number, r = 0.29) {
  return [
    part(new THREE.TorusGeometry(r - 0.035, 0.04, 6, 18).rotateY(Math.PI / 2).translate(0, r, z), BLACK),
    part(new THREE.TorusGeometry(r - 0.075, 0.012, 4, 16).rotateY(Math.PI / 2).translate(0, r, z), STEEL),
    part(new THREE.CylinderGeometry(0.06, 0.06, 0.11, 8).rotateZ(Math.PI / 2).translate(0, r, z), GREY),
    ...[0, 1, 2].map((i) => part(new THREE.BoxGeometry(0.02, (r - 0.07) * 2, 0.03).rotateX(i * Math.PI / 3).translate(0, r, z), STEEL)),
  ];
}

/** The step-through 110 that half of Mandalay rides. */
function motorbike() {
  const r = 0.29;
  return join([
    ...wheel(-0.62, r), ...wheel(0.6, r),
    // fork, front mudguard, leg shield and the low body sweeping up to the tail
    rod([-0.07, r, -0.62], [-0.07, 0.82, -0.42], 0.022, STEEL), rod([0.07, r, -0.62], [0.07, 0.82, -0.42], 0.022, STEEL),
    part(new THREE.TorusGeometry(r + 0.035, 0.05, 4, 10, Math.PI * 0.75).rotateZ(0.35).scale(1, 1, 1.1).rotateY(Math.PI / 2).translate(0, r, -0.62), PAINT),
    plate([[-0.47, 0.92], [-0.36, 0.95], [-0.2, 0.5], [-0.12, 0.33], [-0.3, 0.3], [-0.42, 0.52]], 0.34, PAINT),
    plate([[-0.42, 0.88], [-0.28, 0.62], [-0.04, 0.46], [0.12, 0.62], [0.7, 0.74], [0.86, 0.8], [0.8, 0.71], [0.42, 0.58], [0.16, 0.42], [-0.02, 0.36], [-0.18, 0.38]], 0.15, PAINT),
    plate([[0.12, 0.44], [0.2, 0.56], [0.62, 0.66], [0.6, 0.6], [0.3, 0.42]], 0.19, STEEL, 0.01),
    plate([[-0.02, 0.28], [0.0, 0.46], [0.22, 0.48], [0.26, 0.24]], 0.2, GREY, 0.01),
    // seat, headset, lamp, bars, mirrors
    plate([[0.02, 0.72], [0.1, 0.79], [0.42, 0.79], [0.74, 0.86], [0.8, 0.82], [0.7, 0.74], [0.1, 0.68]], 0.24, BLACK, 0.03),
    plate([[-0.52, 0.9], [-0.47, 1.04], [-0.3, 1.03], [-0.3, 0.92]], 0.24, PAINT, 0.03),
    box(0.16, 0.09, 0.03, 0, 0.96, -0.535, '#e8eef0'),
    rod([-0.32, 1.0, -0.3], [0.32, 1.0, -0.3], 0.016, STEEL), box(0.09, 0.035, 0.035, -0.31, 1.0, -0.29, BLACK), box(0.09, 0.035, 0.035, 0.31, 1.0, -0.29, BLACK),
    rod([-0.22, 1.0, -0.32], [-0.29, 1.2, -0.3], 0.007, BLACK), rod([0.22, 1.0, -0.32], [0.29, 1.2, -0.3], 0.007, BLACK),
    ball(0.055, -0.3, 1.22, -0.3, BLACK, 1.2, 0.8, 0.25), ball(0.055, 0.3, 1.22, -0.3, BLACK, 1.2, 0.8, 0.25),
    // swing arm, exhaust, stand, tail lamp, plate, rack
    rod([-0.09, r, 0.6], [-0.07, 0.36, 0.14], 0.02, GREY), rod([0.09, r, 0.6], [0.07, 0.36, 0.14], 0.02, GREY),
    rod([-0.1, 0.5, 0.34], [-0.1, r, 0.6], 0.03, STEEL), rod([0.1, 0.5, 0.34], [0.1, r, 0.6], 0.03, STEEL),
    rod([0.13, 0.24, 0.05], [0.15, 0.27, 0.34], 0.02, STEEL), rod([0.15, 0.27, 0.34], [0.16, 0.38, 0.86], 0.045, GREY, 7),
    rod([-0.1, 0.28, 0.12], [-0.24, 0.02, 0.2], 0.012, GREY),
    box(0.13, 0.06, 0.03, 0, 0.74, 0.85, '#b3261c'), box(0.19, 0.13, 0.012, 0, 0.58, 0.83, '#d9d9d2'),
    rod([-0.09, 0.84, 0.86], [0.09, 0.84, 0.86], 0.012, STEEL), box(0.34, 0.025, 0.16, 0, 0.27, 0.0, BLACK),
  ]);
}

/** A twist-and-go scooter with a flat floor. */
function scooter() {
  return join([
    ...wheel(-0.6, 0.24), ...wheel(0.55, 0.24),
    rod([0, 0.24, -0.6], [0, 0.95, -0.38], 0.03, STEEL),
    part(new THREE.TorusGeometry(0.27, 0.055, 4, 10, Math.PI * 0.8).rotateZ(0.3).rotateY(Math.PI / 2).translate(0, 0.24, -0.6), PAINT),
    plate([[-0.52, 0.56], [-0.47, 0.96], [-0.4, 0.98], [-0.33, 0.6], [-0.27, 0.32], [-0.36, 0.3], [-0.46, 0.46]], 0.34, PAINT, 0.03),
    plate([[-0.34, 0.24], [-0.34, 0.32], [0.14, 0.32], [0.14, 0.2]], 0.32, GREY),
    plate([[0.1, 0.34], [0.06, 0.66], [0.3, 0.74], [0.86, 0.82], [0.8, 0.72], [0.56, 0.58], [0.32, 0.46]], 0.25, PAINT, 0.03),
    plate([[0.1, 0.2], [0.1, 0.36], [0.3, 0.46], [0.5, 0.36], [0.44, 0.2]], 0.2, GREY, 0.02),
    plate([[0.02, 0.7], [0.08, 0.8], [0.4, 0.78], [0.76, 0.87], [0.8, 0.8], [0.1, 0.68]], 0.27, BLACK, 0.03),
    plate([[-0.5, 0.92], [-0.46, 1.06], [-0.28, 1.05], [-0.3, 0.92]], 0.28, PAINT, 0.03),
    box(0.17, 0.09, 0.03, 0, 0.98, -0.53, '#eaf0f2'), box(0.2, 0.05, 0.03, 0, 0.74, 0.85, '#b3261c'), box(0.19, 0.13, 0.012, 0, 0.56, 0.83, '#d9d9d2'),
    rod([-0.32, 1.02, -0.28], [0.32, 1.02, -0.28], 0.018, BLACK),
    rod([-0.24, 1.02, -0.3], [-0.31, 1.2, -0.3], 0.007, BLACK), rod([0.24, 1.02, -0.3], [0.31, 1.2, -0.3], 0.007, BLACK),
    ball(0.055, -0.32, 1.22, -0.3, BLACK, 1.2, 0.8, 0.25), ball(0.055, 0.32, 1.22, -0.3, BLACK, 1.2, 0.8, 0.25),
    rod([0.15, 0.28, 0.3], [0.17, 0.36, 0.8], 0.045, GREY, 7), rod([-0.1, 0.24, 0.12], [-0.24, 0.02, 0.2], 0.012, GREY),
  ]);
}

/** Folding legs, a round of tin, a flask, cups and a plate of fritters. */
function teaTable() {
  const parts = [
    box(0.72, 0.035, 0.72, 0, 0.46, 0, '#3f6f8c'), box(0.76, 0.03, 0.76, 0, 0.445, 0, '#d7dadb'),
    cyl(0.06, 0.07, 0.26, 0.2, 0.61, -0.18, '#c33a2c', 9), cyl(0.045, 0.045, 0.05, 0.2, 0.765, -0.18, '#e9e4d6', 9),
    cyl(0.13, 0.09, 0.03, -0.12, 0.495, -0.05, '#e9ecea', 10), ball(0.05, -0.15, 0.53, -0.05, '#b8742a'), ball(0.05, -0.08, 0.53, -0.02, '#c98a36'),
  ];
  for (const [x, z] of [[-0.25, 0.22], [0.22, 0.2], [0.02, -0.26]]) parts.push(cyl(0.04, 0.03, 0.06, x, 0.51, z, '#f4f1e8', 8), cyl(0.034, 0.034, 0.005, x, 0.54, z, '#a56a34', 8));
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) parts.push(rod([x, 0, z], [x * 0.95, 0.45, z * 0.95], 0.018, '#8b8f92'));
  return join(parts);
}

/** The low plastic stool of every tea shop. */
function stool() {
  const parts = [part(new THREE.CylinderGeometry(0.135, 0.145, 0.04, 4).rotateY(Math.PI / 4).scale(1.15, 1, 1.15).translate(0, 0.28, 0), PAINT)];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(rod([x * 0.15, 0, z * 0.15], [x * 0.105, 0.27, z * 0.105], 0.022, PAINT, 4));
  parts.push(box(0.24, 0.03, 0.015, 0, 0.14, 0.13, PAINT), box(0.24, 0.03, 0.015, 0, 0.14, -0.13, PAINT));
  return join(parts);
}

/** A glass-sided street-food cart under its own little roof. */
function foodCart() {
  const parts = [
    box(1.5, 0.5, 0.75, 0, 0.62, 0, PAINT), box(1.56, 0.04, 0.82, 0, 0.89, 0, '#c9cdcf'), box(1.7, 0.05, 1.05, 0, 2.02, 0, PAINT), box(1.72, 0.16, 0.02, 0, 1.94, 0.53, '#f3e9c8'),
    box(0.9, 0.45, 0.02, 0.25, 1.14, 0.3, '#a9c4c8'), box(0.9, 0.03, 0.6, 0.25, 1.38, 0.02, '#d7dbdc'),
    cyl(0.2, 0.17, 0.26, -0.45, 1.04, 0, '#8d9498', 12), cyl(0.21, 0.21, 0.03, -0.45, 1.18, 0, '#bfc5c8', 12),
  ];
  for (const [x, z] of [[-0.72, -0.34], [0.72, -0.34], [-0.72, 0.34], [0.72, 0.34]]) parts.push(rod([x, 0.88, z], [x, 2.02, z], 0.016, '#7d8387'));
  for (let i = 0; i < 7; i++) parts.push(ball(0.07, -0.1 + (i % 4) * 0.19, 0.98, i < 4 ? 0.12 : -0.1, ['#c4802e', '#d9a640', '#8fae48'][i % 3]));
  for (const x of [-0.55, 0.55]) parts.push(part(new THREE.TorusGeometry(0.24, 0.025, 5, 14).rotateY(Math.PI / 2).translate(x * 1.45, 0.26, 0), BLACK), part(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6).rotateZ(Math.PI / 2).translate(x * 1.45, 0.26, 0), GREY));
  parts.push(rod([-0.6, 0.36, 0], [0.6, 0.36, 0], 0.02, GREY), rod([-0.6, 0, -0.3], [-0.6, 0.4, -0.3], 0.02, GREY), rod([0.6, 0, -0.3], [0.6, 0.4, -0.3], 0.02, GREY));
  return join(parts);
}

/** A betel-quid stand: a box on legs, leaves stacked up, tins of lime. */
function betelStand() {
  const parts = [
    box(0.9, 0.5, 0.55, 0, 0.78, 0, PAINT), box(0.96, 0.03, 0.6, 0, 1.045, 0, '#d9c9a0'), box(1.1, 0.03, 0.9, 0, 2.0, 0.05, '#c23a2c'), box(1.1, 0.14, 0.02, 0, 1.93, 0.5, '#f2e6c2'),
    box(0.86, 0.4, 0.02, 0, 1.28, -0.26, '#8a6a44'),
  ];
  for (let i = 0; i < 5; i++) parts.push(cyl(0.05, 0.05, 0.12, -0.34 + i * 0.13, 1.12, -0.12, ['#d8d8d2', '#c43c2e', '#3a7ab0', '#d9b43a', '#4c9a56'][i], 8));
  parts.push(cyl(0.13, 0.13, 0.1, 0.24, 1.1, 0.12, '#3f7a34', 9), cyl(0.12, 0.12, 0.08, -0.05, 1.09, 0.13, '#4f8c3e', 9));
  for (const [x, z] of [[-0.42, -0.25], [0.42, -0.25], [-0.42, 0.25], [0.42, 0.25]]) parts.push(rod([x, 0, z], [x, 2.0, z], 0.018, '#6a4a30'));
  return join(parts);
}

/** The roadside water stand: clay pots under a tiled roof, free for anyone thirsty. */
function waterPots() {
  const parts = [box(1.3, 0.08, 0.5, 0, 0.78, 0, '#8a6844'), box(1.5, 0.04, 0.5, 0, 1.78, 0.16, '#93402c'), box(1.5, 0.04, 0.5, 0, 1.78, -0.16, '#93402c')];
  parts[1].rotateX(0.5).translate(0, 0.42, 0.72);
  parts[2].rotateX(-0.5).translate(0, 0.42, -0.72);
  for (const x of [-0.42, 0, 0.42]) parts.push(ball(0.19, x, 1.0, 0, '#a85b36', 1, 0.95, 1), cyl(0.1, 0.09, 0.07, x, 1.19, 0, '#9a5230', 9), cyl(0.13, 0.13, 0.02, x, 1.235, 0, '#c9c4b4', 9), cyl(0.04, 0.035, 0.07, x, 1.28, 0, '#c0c6c8', 7));
  for (const [x, z] of [[-0.62, -0.22], [0.62, -0.22], [-0.62, 0.22], [0.62, 0.22]]) parts.push(rod([x, 0, z], [x, 1.8, z], 0.03, '#6b4a2e'));
  return join(parts);
}

const crate = () => join([
  ...[0.05, 0.16, 0.27].flatMap((y) => [box(0.56, 0.08, 0.02, 0, y, 0.19, PAINT), box(0.56, 0.08, 0.02, 0, y, -0.19, PAINT), box(0.02, 0.08, 0.38, 0.28, y, 0, PAINT), box(0.02, 0.08, 0.38, -0.28, y, 0, PAINT)]),
  box(0.52, 0.02, 0.36, 0, 0.02, 0, '#7a5a3a'),
  ...Array.from({ length: 10 }, (_, i) => ball(0.07, -0.2 + (i % 5) * 0.1, 0.27, i < 5 ? -0.08 : 0.08, ['#d9782a', '#c43a2a', '#8fae3a', '#e2b83a'][(i * 3) % 4])),
]);
const jug = () => join([cyl(0.135, 0.135, 0.34, 0, 0.17, 0, PAINT, 10), cyl(0.04, 0.13, 0.08, 0, 0.38, 0, PAINT, 10), cyl(0.035, 0.035, 0.05, 0, 0.44, 0, '#1d58a8', 8)]);
const gas = () => join([cyl(0.16, 0.16, 0.48, 0, 0.3, 0, PAINT, 12), ball(0.16, 0, 0.53, 0, PAINT, 1, 0.5, 1), cyl(0.12, 0.13, 0.06, 0, 0.03, 0, GREY, 10), cyl(0.09, 0.09, 0.12, 0, 0.66, 0, GREY, 8, true), cyl(0.03, 0.03, 0.08, 0, 0.64, 0, '#c0a24a', 6)]);
const sack = () => join([part(new THREE.CapsuleGeometry(0.2, 0.36, 3, 8).scale(1, 1, 0.72).translate(0, 0.36, 0), PAINT), cyl(0.09, 0.05, 0.1, 0, 0.77, 0, PAINT, 7), box(0.2, 0.2, 0.01, 0, 0.38, 0.146, '#3d7a4c')]);
const tyres = () => join([0, 1, 2, 3].map((i) => part(new THREE.TorusGeometry(0.24, 0.075, 6, 14).rotateX(Math.PI / 2).translate((i % 2) * 0.03, 0.08 + i * 0.14, 0), BLACK)));
const pot = () => join([
  cyl(0.19, 0.13, 0.26, 0, 0.13, 0, PAINT, 9), cyl(0.17, 0.17, 0.02, 0, 0.25, 0, '#3f2f22', 9),
  ...Array.from({ length: 9 }, (_, i) => part(new THREE.PlaneGeometry(0.13, 0.5).translate(0, 0.25, 0).rotateX(0.35 + (i % 3) * 0.24).rotateY(i * 2.4).translate(0, 0.25, 0), ['#3f7a34', '#5b9440', '#2f6330'][i % 3])),
  ...Array.from({ length: 9 }, (_, i) => part(new THREE.PlaneGeometry(0.13, 0.5).rotateY(Math.PI).translate(0, 0.25, 0).rotateX(0.35 + (i % 3) * 0.24).rotateY(i * 2.4).translate(0, 0.25, 0), ['#38702e', '#518a3a', '#2a5a2b'][i % 3])),
]);
const bin = () => join([cyl(0.24, 0.19, 0.6, 0, 0.3, 0, PAINT, 10), ball(0.2, 0.02, 0.62, 0, '#22262a', 1, 0.6, 1), ball(0.17, 0.36, 0.13, 0.1, '#2a2e33', 1, 0.8, 1), ball(0.15, 0.3, 0.12, -0.2, '#d8d4c8', 1, 0.8, 1)]);
const basket = () => join([cyl(0.3, 0.22, 0.24, 0, 0.12, 0, '#a27c48', 11, true), cyl(0.27, 0.27, 0.02, 0, 0.18, 0, '#6b4e2c', 11), part(new THREE.SphereGeometry(0.27, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).translate(0, 0.19, 0), PAINT)]);
/** Shirts and longyi on a rail outside a clothes shop. */
const rack = () => join([
  rod([-0.7, 0, 0], [-0.7, 1.55, 0], 0.018, STEEL), rod([0.7, 0, 0], [0.7, 1.55, 0], 0.018, STEEL), rod([-0.7, 1.55, 0], [0.7, 1.55, 0], 0.016, STEEL), box(0.03, 0.03, 0.46, -0.7, 0.02, 0, STEEL), box(0.03, 0.03, 0.46, 0.7, 0.02, 0, STEEL),
  ...Array.from({ length: 11 }, (_, i) => box(0.05, 0.72 + (i % 3) * 0.12, 0.38, -0.6 + i * 0.12, 1.14 - (i % 3) * 0.06, 0, ['#b8323a', '#2f5f9a', '#e2b440', '#3f7f58', '#efe9dc', '#7a3f86', '#d97a3a', '#1f3350'][i % 8])),
]);
/** Strips of snack packets and a hand of bananas, hung from the awning. */
const hanging = () => join([
  ...Array.from({ length: 5 }, (_, i) => box(0.13, 0.85 - (i % 2) * 0.2, 0.03, -0.5 + i * 0.2, -0.45 + (i % 2) * 0.1, 0, ['#d6402c', '#e8b92f', '#2f80b8', '#4c9a4a', '#d86aa0'][i])),
  ...Array.from({ length: 7 }, (_, i) => rod([0.62, -0.1, 0], [0.62 + Math.cos(i * 0.9) * 0.13, -0.34 - (i % 2) * 0.05, Math.sin(i * 0.9) * 0.13], 0.024, '#d9bf3a', 4)),
]);
/** A street dog asleep. */
const dog = () => {
  const tan = '#ffffff';
  return join([ball(0.17, 0, 0.13, 0.02, tan, 0.8, 0.72, 1.7), ball(0.12, 0.02, 0.13, -0.28, tan, 0.9, 0.85, 1), ball(0.085, 0.05, 0.08, -0.42, tan, 0.85, 0.75, 1.2), ball(0.03, 0.07, 0.08, -0.52, BLACK),
    box(0.02, 0.07, 0.05, -0.05, 0.22, -0.4, '#6b4a30'), box(0.02, 0.07, 0.05, 0.1, 0.2, -0.4, '#6b4a30'),
    rod([0.08, 0.05, -0.16], [0.34, 0.03, -0.24], 0.032, tan), rod([0.1, 0.05, -0.08], [0.36, 0.03, -0.1], 0.03, tan), rod([0.1, 0.05, 0.22], [0.36, 0.03, 0.14], 0.036, tan), rod([0, 0.08, 0.3], [0.2, 0.03, 0.48], 0.02, tan)]);
};
const umbrella = () => join([
  part(new THREE.ConeGeometry(1.35, 0.42, 10, 1, true).translate(0, 2.35, 0), PAINT), part(new THREE.ConeGeometry(1.34, 0.41, 10, 1, true).scale(1, 1, -1).translate(0, 2.34, 0), '#b8b2a4'),
  cyl(0.022, 0.022, 2.4, 0, 1.2, 0, STEEL, 6), cyl(0.2, 0.24, 0.1, 0, 0.05, 0, '#8e8a80', 10),
]);
/** A spirit-house on a post, with its offering of flowers. */
const shrine = () => join([
  rod([0, 0, 0], [0, 1.2, 0], 0.05, '#7a2a1e', 6), box(0.6, 0.05, 0.5, 0, 1.22, 0, '#b8862f'), box(0.42, 0.36, 0.32, 0, 1.43, -0.04, '#8f2a1e'), box(0.3, 0.26, 0.02, 0, 1.42, 0.125, '#2a1712'),
  part(new THREE.CylinderGeometry(0.02, 0.42, 0.24, 4).rotateY(Math.PI / 4).translate(0, 1.74, -0.02), '#d1a640'), part(new THREE.CylinderGeometry(0.01, 0.2, 0.28, 4).rotateY(Math.PI / 4).translate(0, 1.95, -0.02), '#c23a2a'), rod([0, 2.05, -0.02], [0, 2.3, -0.02], 0.012, '#e2b84a'),
  cyl(0.04, 0.03, 0.1, -0.2, 1.3, 0.18, '#d8dcdc', 7), ball(0.06, -0.2, 1.4, 0.18, '#e2572f'), cyl(0.04, 0.03, 0.1, 0.2, 1.3, 0.18, '#d8dcdc', 7), ball(0.06, 0.2, 1.4, 0.18, '#f0c93a'),
]);
const tank = () => join([cyl(0.55, 0.55, 1.05, 0, 0.8, 0, PAINT, 14), cyl(0.2, 0.5, 0.2, 0, 1.42, 0, PAINT, 14), cyl(0.2, 0.2, 0.06, 0, 1.55, 0, PAINT, 10), box(1.1, 0.08, 1.1, 0, 0.24, 0, '#77716a'), box(0.1, 0.24, 1, -0.4, 0.12, 0, '#8d867c'), box(0.1, 0.24, 1, 0.4, 0.12, 0, '#8d867c')]);
const dish = () => join([
  part(new THREE.SphereGeometry(0.62, 12, 4, 0, Math.PI * 2, 0, 0.75).scale(1, -1, 1).rotateX(0.9).scale(1, 1, -1).translate(0, 1.2, -0.1), PAINT),
  part(new THREE.SphereGeometry(0.63, 12, 4, 0, Math.PI * 2, 0, 0.75).rotateX(-0.9 + Math.PI).translate(0, 1.2, -0.1), '#b8bcbc'),
  rod([0, 0, 0], [0, 0.85, 0], 0.035, GREY), rod([0, 0.75, -0.1], [0, 1.15, -0.6], 0.014, GREY),
]);

export const MODELS = {
  motorbike, scooter, teaTable, stool, foodCart, betelStand, waterPots, crate, jug, gas, sack, tyres, pot, bin, basket, rack, hanging, dog, umbrella, shrine, tank, dish,
} as const;
export type PropKind = keyof typeof MODELS;
/** How far off each thing is still worth drawing. */
export const REACH: Record<PropKind, number> = {
  motorbike: 80, scooter: 80, teaTable: 60, stool: 55, foodCart: 90, betelStand: 80, waterPots: 80, crate: 50, jug: 45, gas: 45, sack: 50, tyres: 50, pot: 55, bin: 50,
  basket: 50, rack: 65, hanging: 55, dog: 45, umbrella: 110, shrine: 80, tank: 220, dish: 130,
};
export const buildModels = () => Object.fromEntries(Object.entries(MODELS).map(([k, f]) => [k, f()])) as Record<PropKind, G>;
