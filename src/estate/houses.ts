import * as THREE from 'three';
import { buildHouse, furnish, gable, rails, steps, wall, type Hole, type Mats } from '../open/homes';
import { frontZ, SHAPES, type HomeKind } from '../open/homefield';
import { painted } from '../mandalay/kit';
import { addBox, addRod, Batch } from '../thazin/world';

// The houses the store sells. The three village houses come from
// src/open/homes.ts; the other four are built here, in the same frame and to the
// measures in SHAPES, so that the same code says where one can walk in them.

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

/** Curved clay tiles in rows. */
const tileMap = () => painted(256, 256, (c) => {
  for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
    const k = 0.82 + ((x * 37 + y * 61) % 17) / 17 * 0.3;
    const g = c.createLinearGradient(x * 16, 0, x * 16 + 16, 0);
    g.addColorStop(0, `rgb(${120 * k},${44 * k},${30 * k})`);
    g.addColorStop(0.5, `rgb(${196 * k},${84 * k},${58 * k})`);
    g.addColorStop(1, `rgb(${110 * k},${40 * k},${28 * k})`);
    c.fillStyle = g;
    c.fillRect(x * 16, y * 32, 16, 32);
    c.fillStyle = 'rgba(40,12,8,0.45)';
    c.fillRect(x * 16, y * 32, 16, 4);
  }
});

function extras() {
  const plain = (color: string, roughness = 0.8, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  return {
    tile: new THREE.MeshStandardMaterial({ map: tileMap(), roughness: 0.75, side: THREE.DoubleSide }),
    stucco: plain('#ffffff', 0.9),
    trim: plain('#fbf8f0', 0.7),
    floor: plain('#c8a27c', 0.45),
    slate: plain('#3a3d42', 0.6),
    oak: plain('#9a6b43', 0.6),
    glass: new THREE.MeshStandardMaterial({ color: '#a8cbd6', roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.38, depthWrite: false }),
    sofa: plain('#4f7a72', 0.95),
    screen: plain('#15181c', 0.25),
    glow: plain('#fff0cf', 0.6, { emissive: '#ffc876', emissiveIntensity: 0.8 }),
    hedge: plain('#4f7d36', 0.95),
  };
}
type Extras = ReturnType<typeof extras>;
let kept: Extras | null = null;
export const more = () => kept ??= extras();

/** A roof sloping down on all four sides from a ridge that runs across the front. */
function hip(b: Batch, m: THREE.Material, edge: THREE.Material, w: number, z0: number, z1: number, eave: number, ridge: number, over: number) {
  const x = w / 2 + over, a = z0 - over, c = z1 + over, mid = (a + c) / 2, run = (c - a) / 2;
  const top = Math.max(0.01, x - run);
  const pos: number[] = [], uv: number[] = [];
  const slope = Math.hypot(run, ridge - eave);
  const quad = (p: number[][], q: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); uv.push(q[i][0] / 2.2, q[i][1] / 2.2); } };
  quad([[-x, eave, c], [x, eave, c], [top, ridge, mid], [-top, ridge, mid]], [[-x, 0], [x, 0], [top, slope], [-top, slope]]);
  quad([[x, eave, a], [-x, eave, a], [-top, ridge, mid], [top, ridge, mid]], [[-x, 0], [x, 0], [top, slope], [-top, slope]]);
  for (const s of [-1, 1]) quad([[s * x, eave, s > 0 ? c : a], [s * x, eave, s > 0 ? a : c], [s * top, ridge, mid], [s * top, ridge, mid]], [[-run, 0], [run, 0], [0, slope], [0, slope]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  b.add(g, m, new THREE.Matrix4());
  addBox(b, edge, 0, eave - 0.06, mid, x * 2, 0.1, c - a, 1);
  for (const s of [-1, 1]) for (const e of [a, c]) addRod(b, m, v3(s * top, ridge + 0.03, mid), v3(s * x, eave + 0.03, e), 0.1, 0.1, 1, 6);
  addRod(b, m, v3(-top, ridge + 0.03, mid), v3(top, ridge + 0.03, mid), 0.12, 0.12, 1, 6);
}

/** A framed pane of glass in a hole of a wall, with a mullion every metre or so. */
function pane(b: Batch, frame: THREE.Material, glass: THREE.Material, axis: 'x' | 'z', where: number, h: Hole) {
  const w = h.b - h.a, H = h.y1 - h.y0, mid = (h.a + h.b) / 2, my = (h.y0 + h.y1) / 2;
  const box = (m: THREE.Material, along: number, y: number, la: number, lh: number, t: number) => (axis === 'x' ? addBox(b, m, along, y, where, la, lh, t, 1) : addBox(b, m, where, y, along, t, lh, la, 1));
  box(glass, mid, my, w, H, 0.02);
  for (const y of [h.y0, h.y1]) box(frame, mid, y, w + 0.12, 0.09, 0.16);
  const n = Math.max(1, Math.round(w / 1.1));
  for (let i = 0; i <= n; i++) box(frame, h.a + w * i / n, my, 0.07, H, 0.14);
}

/** A settee, a low table, a television and a shelf: what a larger front room has besides. */
function parlour(b: Batch, X: Extras, M: Mats, kind: HomeKind) {
  const s = SHAPES[kind], f = s.floor, x = s.solids![0][1] - 0.45;
  addBox(b, X.sofa, x, f + 0.22, 0.1, 0.85, 0.44, 2.4);
  addBox(b, X.sofa, x + 0.34, f + 0.6, 0.1, 0.2, 0.5, 2.4);
  for (const e of [-1, 1]) addBox(b, X.sofa, x, f + 0.34, 0.1 + e * 1.12, 0.85, 0.62, 0.2);
  addBox(b, X.oak, x - 0.72, f + 0.36, 0.1, 0.4, 0.05, 1.1);
  for (const e of [-1, 1]) addBox(b, X.oak, x - 0.72, f + 0.18, 0.1 + e * 0.48, 0.3, 0.34, 0.06);
  addBox(b, X.screen, -s.w / 2 + 0.12, f + 1.4, 0.9, 0.06, 0.8, 1.4);
  addBox(b, M.blanket, x - 1.1, f + 0.012, 0.1, 2.2, 0.02, 2.8);
}

function bungalow(b: Batch, M: Mats, X: Extras, paint: THREE.Material) {
  const s = SHAPES.bungalow, { w, d, floor: f } = s, x1 = w / 2, zf = d / 2, zb = -zf, zp = frontZ(s), top = f + s.wall;
  addBox(b, M.stone, 0, f / 2 - 0.45, s.porch / 2, w + 0.3, f + 0.8, d + s.porch + 0.3, 0.9);
  addBox(b, X.floor, 0, f - 0.02, s.porch / 2, w + 0.2, 0.05, d + s.porch + 0.2);
  const win = (m: number, half: number): Hole => ({ a: m - half, b: m + half, y0: f + 0.85, y1: f + 2.2 });
  const door: Hole = { a: -s.doorHalf, b: s.doorHalf, y0: f, y1: f + 2.2 };
  const front = [door, win(-2.9, 0.8), win(2.9, 0.8)], sides = [win(-1.6, 0.7), win(1.7, 0.7)];
  wall(b, paint, 'x', zf, -x1, x1, f, top, front, 1.3, 0.16);
  wall(b, paint, 'x', zb, -x1, x1, f, top, [win(2.6, 0.7)], 1.3, 0.16);
  for (const e of [-1, 1]) wall(b, paint, 'z', e * x1, zb, zf, f, top, sides, 1.3, 0.16);
  for (const h of front.slice(1)) pane(b, X.trim, X.glass, 'x', zf, h);
  pane(b, X.trim, X.glass, 'x', zb, win(2.6, 0.7));
  for (const e of [-1, 1]) for (const h of sides) pane(b, X.trim, X.glass, 'z', e * x1, h);
  doorway(b, X, s.doorHalf, f, zf);
  for (const x of [-x1 + 0.15, -1.6, 1.6, x1 - 0.15]) {
    addBox(b, X.trim, x, (f + top) / 2, zp - 0.2, 0.24, s.wall, 0.24);
    addBox(b, M.stone, x, f + 0.4, zp - 0.2, 0.46, 0.8, 0.46, 0.9);
  }
  hip(b, X.tile, X.trim, w, zb, zp, top, s.ridge, 0.75);
  steps(b, 'bungalow', M.stone, M.stone);
  addBox(b, X.glow, 0, top - 0.2, zf + 1, 0.3, 0.14, 0.3);
}

/** Two leaves of a door, folded back against the wall inside. */
function leaves(b: Batch, X: Extras, half: number, f: number, z: number, high: number) {
  for (const e of [-1, 1]) addBox(b, X.oak, e * half * 1.5, f + high / 2, z - 0.17, half * 0.96, high, 0.06);
}

/** A frame, and the door standing open. */
function doorway(b: Batch, X: Extras, half: number, f: number, z: number) {
  for (const e of [-1, 1]) addBox(b, X.trim, e * half, f + 1.1, z, 0.12, 2.2, 0.24);
  addBox(b, X.trim, 0, f + 2.24, z, half * 2 + 0.24, 0.12, 0.26);
  leaves(b, X, half, f, z, 2.12);
}

function teak(b: Batch, M: Mats, X: Extras, paint: THREE.Material) {
  const s = SHAPES.teak, { w, d, floor: f } = s, x1 = w / 2, zf = d / 2, zb = -zf, zp = frontZ(s), top = f + s.wall;
  for (const x of [-x1 + 0.1, -x1 / 3, x1 / 3, x1 - 0.1]) for (const z of [zb + 0.1, 0, zf - 0.1, zp - 0.1]) {
    addRod(b, M.darkWood, v3(x, -1, z), v3(x, z > zf ? top : f, z), 0.17, 0.15, 0.7, 10);
    addRod(b, M.stone, v3(x, -0.6, z), v3(x, 0.16, z), 0.34, 0.28, 0.6, 10);
    if (z > zf) addRod(b, M.gold, v3(x, top - 0.34, z), v3(x, top - 0.2, z), 0.19, 0.19, 1, 10);
  }
  addBox(b, M.darkWood, 0, f - 0.18, s.porch / 2, w + 0.3, 0.22, d + s.porch + 0.3, 0.9);
  addBox(b, M.wood, 0, f - 0.03, s.porch / 2, w + 0.2, 0.07, d + s.porch + 0.2, 0.9);
  const win = (m: number): Hole => ({ a: m - 0.55, b: m + 0.55, y0: f + 0.7, y1: f + 2.1 });
  const door: Hole = { a: -s.doorHalf, b: s.doorHalf, y0: f, y1: f + 2.25 };
  const front = [door, win(-3.2), win(3.2)], sides = [win(-1.9), win(1.9)];
  wall(b, paint, 'x', zf, -x1, x1, f, top, front);
  wall(b, paint, 'x', zb, -x1, x1, f, top, [win(3)]);
  for (const e of [-1, 1]) wall(b, paint, 'z', e * x1, zb, zf, f, top, sides);
  const carved = (axis: 'x' | 'z', where: number, out: number, h: Hole) => {
    const mid = (h.a + h.b) / 2, put = (m: THREE.Material, a: number, y: number, la: number, lh: number, t: number) => (axis === 'x' ? addBox(b, m, a, y, where + out * 0.05, la, lh, t, 0.8) : addBox(b, m, where + out * 0.05, y, a, t, lh, la, 0.8));
    for (const e of [-1, 1]) { put(M.darkWood, mid + e * 0.58, h.y0 + 0.7, 0.1, 1.5, 0.16); put(M.darkWood, mid + e * 0.9, h.y0 + 0.7, 0.5, 1.4, 0.05); }
    put(M.darkWood, mid, h.y0 - 0.05, 1.4, 0.1, 0.22);
    put(M.gold, mid, h.y1 + 0.12, 1.3, 0.1, 0.12);
    const g = new THREE.ConeGeometry(0.36, 0.42, 4).scale(1.5, 1, 0.25);
    b.add(axis === 'x' ? g : g.rotateY(Math.PI / 2), M.gold, axis === 'x' ? at(mid, h.y1 + 0.36, where + out * 0.07) : at(where + out * 0.07, h.y1 + 0.36, mid));
  };
  for (const h of front.slice(1)) carved('x', zf, 1, h);
  carved('x', zb, -1, win(3));
  for (const e of [-1, 1]) for (const h of sides) carved('z', e * x1, e, h);
  for (const e of [-1, 1]) addBox(b, M.gold, e * s.doorHalf, f + 1.12, zf, 0.12, 2.25, 0.2);
  addBox(b, M.gold, 0, f + 2.3, zf, s.doorHalf * 2 + 0.3, 0.14, 0.22);
  // two roofs, one above the other, with a band of wall between
  const low = top + 1.5, mid = top + 1.75;
  gable(b, M.tin, paint, M.darkWood, w, zb, zp, top, low + 0.9, 0.08, 0.8, [zb, zf], 2.2);
  addBox(b, paint, 0, mid, s.porch / 2, w * 0.56, 1.3, d + s.porch - 1.6, 1.3);
  gable(b, M.tin, paint, M.darkWood, w * 0.56, zb + 0.9, zp - 0.9, mid + 0.6, s.ridge - 0.5, 0.08, 0.6, [zb + 0.9, zp - 0.9], 2.2);
  // flame finials at the gable ends and along the lower eaves
  for (const z of [zb - 0.55, zp + 0.55]) b.add(new THREE.ConeGeometry(0.13, 1.2, 6), M.gold, at(0, s.ridge - 0.2, z + (z > 0 ? -0.9 : 0.9)));
  for (const e of [-1, 1]) for (const z of [zb - 0.5, zp + 0.5]) b.add(new THREE.ConeGeometry(0.11, 0.8, 6), M.gold, at(e * (x1 + 0.6), top + 0.05, z));
  rails(b, M.wood, w, zf, zp, f, s.stairHalf);
  steps(b, 'teak', M.wood, M.darkWood);
  for (const e of [-1, 1]) b.add(new THREE.SphereGeometry(0.17, 12, 9), M.gold, at(e * (s.stairHalf + 0.06), 1.08, zp + s.steps * s.tread));
}

function villa(b: Batch, M: Mats, X: Extras, paint: THREE.Material) {
  const s = SHAPES.villa, { w, d, floor: f } = s, x1 = w / 2, zf = d / 2, zb = -zf, zp = frontZ(s), top = f + s.wall, up = top + s.upper;
  addBox(b, M.stone, 0, f / 2 - 0.45, s.porch / 2, w + 0.3, f + 0.8, d + s.porch + 0.3, 0.9);
  addBox(b, X.floor, 0, f - 0.02, s.porch / 2, w + 0.2, 0.05, d + s.porch + 0.2);
  const door: Hole = { a: -s.doorHalf, b: s.doorHalf, y0: f, y1: f + 2.4 };
  const big = (a: number, c: number, y = f): Hole => ({ a, b: c, y0: y + 0.25, y1: y + 2.55 });
  const front = [door, big(-4.7, -1.5), big(1.5, 4.7)], side = [big(-2.6, 0.6)];
  wall(b, paint, 'x', zf, -x1, x1, f, top, front, 1.3, 0.18);
  wall(b, paint, 'x', zb, -x1, x1, f, top, [big(1.6, 4)], 1.3, 0.18);
  for (const e of [-1, 1]) wall(b, paint, 'z', e * x1, zb, zf, f, top, side, 1.3, 0.18);
  for (const h of front.slice(1)) pane(b, X.slate, X.glass, 'x', zf, h);
  pane(b, X.slate, X.glass, 'x', zb, big(1.6, 4));
  for (const e of [-1, 1]) for (const h of side) pane(b, X.slate, X.glass, 'z', e * x1, h);
  for (const e of [-1, 1]) addBox(b, X.slate, e * s.doorHalf, f + 1.2, zf, 0.1, 2.4, 0.26);
  addBox(b, X.slate, 0, f + 2.44, zf, s.doorHalf * 2 + 0.2, 0.1, 0.26);
  leaves(b, X, s.doorHalf, f, zf, 2.3);
  // the floor above: one half comes forward over the porch, faced in timber; the other is a terrace
  addBox(b, X.trim, 0, top + 0.1, s.porch / 2, w + 0.9, 0.24, d + s.porch + 0.7);
  const y = top + 0.22, xm = 0.6, z2 = zp - 0.25;
  wall(b, X.oak, 'x', z2, -x1, xm, y, up, [big(-4.4, -0.4, y)], 1, 0.16);
  wall(b, paint, 'z', -x1, zb, z2, y, up, [big(-2, 1, y)], 1.3, 0.16);
  wall(b, paint, 'z', xm, zf, z2, y, up, [], 1.3, 0.16);
  wall(b, paint, 'x', zf, xm, x1, y, up, [big(1.5, 4.4, y)], 1.3, 0.16);
  wall(b, paint, 'z', x1, zb, zf, y, up, [big(-2, 1, y)], 1.3, 0.16);
  wall(b, paint, 'x', zb, -x1, x1, y, up, [big(-3.6, -1.4, y), big(1.4, 3.6, y)], 1.3, 0.16);
  pane(b, X.slate, X.glass, 'x', z2, big(-4.4, -0.4, y));
  pane(b, X.slate, X.glass, 'x', zf, big(1.5, 4.4, y));
  for (const e of [-1, 1]) { pane(b, X.slate, X.glass, 'z', e * x1, big(-2, 1, y)); pane(b, X.slate, X.glass, 'x', zb, e < 0 ? big(-3.6, -1.4, y) : big(1.4, 3.6, y)); }
  addBox(b, X.glass, (xm + x1) / 2 + 0.1, y + 0.5, z2, x1 - xm, 0.95, 0.03);
  addBox(b, X.slate, (xm + x1) / 2 + 0.1, y + 1, z2, x1 - xm, 0.05, 0.06);
  addBox(b, X.glass, x1 + 0.1, y + 0.5, (zf + z2) / 2, 0.03, 0.95, z2 - zf);
  addBox(b, X.slate, x1 + 0.1, y + 1, (zf + z2) / 2, 0.06, 0.05, z2 - zf);
  // flat roofs at two heights, and slim posts under the overhang
  addBox(b, X.trim, (-x1 + xm) / 2 - 0.1, up + 0.14, s.porch / 2, x1 + xm + 1, 0.3, d + s.porch + 0.9);
  addBox(b, X.slate, (xm + x1) / 2 + 0.2, up - 0.02, 0, x1 - xm + 0.8, 0.24, d + 0.9);
  for (const x of [-x1 + 0.15, x1 - 0.15]) addBox(b, X.slate, x, (f + top) / 2, zp - 0.15, 0.14, s.wall, 0.14);
  for (const x of [-3.2, 0, 3.2]) addBox(b, X.glow, x, top - 0.05, zf + 1.2, 0.5, 0.05, 0.12);
  for (const e of [-1, 1]) { addBox(b, X.slate, e * 4, f + 0.25, zp - 0.5, 1.5, 0.5, 0.5); addBox(b, X.hedge, e * 4, f + 0.68, zp - 0.5, 1.4, 0.45, 0.45); }
  steps(b, 'villa', M.stone, M.stone);
}

function mansion(b: Batch, M: Mats, X: Extras, paint: THREE.Material) {
  const s = SHAPES.mansion, { w, d, floor: f } = s, x1 = w / 2, zf = d / 2, zb = -zf, zp = frontZ(s), top = f + s.wall, up = top + s.upper;
  addBox(b, M.stone, 0, f / 2 - 0.45, s.porch / 2, w + 0.4, f + 0.8, d + s.porch + 0.4, 0.9);
  addBox(b, X.floor, 0, f - 0.02, s.porch / 2, w + 0.3, 0.05, d + s.porch + 0.3);
  const win = (m: number, y: number): Hole => ({ a: m - 0.65, b: m + 0.65, y0: y + 0.6, y1: y + 2.5 });
  const door: Hole = { a: -s.doorHalf, b: s.doorHalf, y0: f, y1: f + 2.5 };
  const y = top + 0.25;
  for (const [y0, y1, g] of [[f, top, f], [y, up, y - 0.1]] as const) {
    const front = y0 === f ? [door, win(-4.3, g), win(-2.2, g), win(2.2, g), win(4.3, g)] : [-4.3, -2.2, 0, 2.2, 4.3].map((m) => win(m, g));
    const sides = [-2.8, 0, 2.8].map((m) => win(m, g)), rear = [-1, 1.8, 4.2].map((m) => win(m, g));
    wall(b, paint, 'x', zf, -x1, x1, y0, y1, front, 1.3, 0.2);
    wall(b, paint, 'x', zb, -x1, x1, y0, y1, rear, 1.3, 0.2);
    for (const e of [-1, 1]) wall(b, paint, 'z', e * x1, zb, zf, y0, y1, sides, 1.3, 0.2);
    const dressed = (axis: 'x' | 'z', where: number, out: number, h: Hole) => {
      pane(b, X.trim, X.glass, axis, where, h);
      const mid = (h.a + h.b) / 2, put = (yy: number, la: number, lh: number) => (axis === 'x' ? addBox(b, X.trim, mid, yy, where + out * 0.12, la, lh, 0.24) : addBox(b, X.trim, where + out * 0.12, yy, mid, 0.24, lh, la));
      put(h.y1 + 0.16, 1.7, 0.16);
      put(h.y0 - 0.08, 1.6, 0.12);
    };
    for (const h of front) if (h !== door) dressed('x', zf, 1, h);
    for (const h of rear) dressed('x', zb, -1, h);
    for (const e of [-1, 1]) for (const h of sides) dressed('z', e * x1, e, h);
  }
  doorway(b, X, s.doorHalf, f, zf);
  // bands at each floor, and the corners dressed in stone
  for (const yy of [top + 0.1, up + 0.05]) addBox(b, X.trim, 0, yy, 0, w + 0.5, 0.3, d + 0.5);
  for (const e of [-1, 1]) for (const z of [zb, zf]) addBox(b, X.trim, e * x1, (f + up) / 2, z, 0.5, up - f, 0.5);
  // the portico: six columns the height of the house, carrying a pediment
  for (const x of [-5.6, -4.2, -2.2, 2.2, 4.2, 5.6]) {
    b.add(new THREE.CylinderGeometry(0.25, 0.31, up - f - 0.5, 18), X.trim, at(x, (f + up) / 2, zp - 0.45));
    addBox(b, X.trim, x, f + 0.14, zp - 0.45, 0.78, 0.28, 0.78);
    addBox(b, X.trim, x, up - 0.16, zp - 0.45, 0.74, 0.22, 0.74);
  }
  addBox(b, X.trim, 0, top + 0.1, zf + 0.95, w, 0.22, 1.9);
  for (let x = -x1 + 0.2; x < x1; x += 0.3) addRod(b, X.trim, v3(x, top + 0.2, zf + 1.8), v3(x, top + 1, zf + 1.8), 0.05, 0.05, 1, 6);
  addBox(b, X.trim, 0, top + 1.03, zf + 1.8, w, 0.1, 0.16);
  addBox(b, X.trim, 0, up + 0.25, s.porch / 2, w + 0.9, 0.5, d + s.porch + 0.5);
  hip(b, X.tile, X.trim, w, zb, zp, up + 0.56, s.ridge, 0.5);
  const tri = new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(-4.9, 0).lineTo(4.9, 0).lineTo(0, 2).closePath(), { depth: 1.4, bevelEnabled: false });
  b.add(tri, X.trim, at(0, up + 0.5, zp - 0.75));
  b.add(new THREE.CylinderGeometry(0.52, 0.52, 0.1, 24).rotateX(Math.PI / 2), M.gold, at(0, up + 1.15, zp + 0.68));
  // a balustrade round the porch, open at the steps
  for (const e of [-1, 1]) {
    const x = e * (x1 - 0.1);
    addBox(b, X.trim, x, f + 0.86, (zf + zp) / 2, 0.18, 0.1, s.porch);
    for (let z = zf + 0.2; z < zp; z += 0.3) addRod(b, X.trim, v3(x, f, z), v3(x, f + 0.82, z), 0.05, 0.05, 1, 6);
    const a = s.stairHalf, L = x1 - a;
    addBox(b, X.trim, e * (a + L / 2), f + 0.86, zp - 0.1, L, 0.1, 0.18);
    for (let q = a + 0.1; q < x1; q += 0.3) addRod(b, X.trim, v3(e * q, f, zp - 0.1), v3(e * q, f + 0.82, zp - 0.1), 0.05, 0.05, 1, 6);
    addBox(b, X.trim, e * (a + 0.2), f / 2 + 0.2, zp + s.steps * s.tread / 2, 0.36, f + 0.5, s.steps * s.tread);
    b.add(new THREE.SphereGeometry(0.3, 14, 10), X.hedge, at(e * (a + 0.2), f + 0.72, zp + s.steps * s.tread - 0.35));
  }
  addBox(b, X.glow, 0, top - 0.3, zf + 1, 0.5, 0.35, 0.5);
  steps(b, 'mansion', M.stone, M.stone);
}

const OWN: Partial<Record<HomeKind, typeof villa>> = { bungalow, teak, villa, mansion };

/** A finished house as a group, its walls in `paint`. */
export function makeHouse(kind: HomeKind, M: Mats, paint: string) {
  const s = SHAPES[kind];
  const base = kind === 'thatch' ? M.weave : kind === 'timber' || kind === 'teak' ? M.planks : kind === 'brick' ? M.plaster : more().stucco;
  const coat = (base as THREE.MeshStandardMaterial).clone();
  coat.color.set(paint);
  const own = OWN[kind];
  let b: Batch;
  if (own) {
    b = new Batch();
    own(b, M, more(), coat);
    furnish(b, M, s.w, s.d, s.porch, s.floor);
    parlour(b, more(), M, kind);
  } else b = buildHouse(kind, { ...M, [kind === 'thatch' ? 'weave' : kind === 'timber' ? 'planks' : 'plaster']: coat }, false);
  const g = new THREE.Group();
  b.build(g);
  g.userData.coat = coat;
  return g;
}
const bright = new Map<THREE.Material, THREE.Material>();
/** The same stuff as if under a lamp: what stands in the shade of the store's roof shines a little by itself. */
export function lampLit(m: THREE.Material, k = 0.34) {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || s.emissiveIntensity > 0 && s.emissive.getHex() || s.transparent) return m;
  let c = bright.get(m) as THREE.MeshStandardMaterial | undefined;
  if (!c) {
    bright.set(m, c = s.clone());
    c.emissive.copy(s.color);
    c.emissiveMap = s.map;
    c.emissiveIntensity = k;
  }
  return c;
}

/** Lets go of a house that has been taken away. */
export function dropHouse(g: THREE.Object3D) {
  g.removeFromParent();
  g.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
  const coat = g.userData.coat as THREE.Material | undefined;
  if (coat) { bright.get(coat)?.dispose(); bright.delete(coat); coat.dispose(); }
}
