import * as THREE from 'three';
import { frontZ, SHAPES, stairLength } from '../open/homefield';
import { buildProp, type Mats } from '../open/homes';
import { addBox, addRod, Batch } from '../thazin/world';
import { signBoard } from '../trip/world';
import { more } from './houses';
import { GATE, HALF, HOUSE_AT, outOf, type Lot, type Owned } from './lots';

// What stands on a plot besides the house: four stakes and a board while it is
// for sale; a fence, a gate with the owner's name and a path once it is sold.

/** The board of a plot for sale, in the plot's own frame. */
export const BOARD = { x: 1.6, z: HALF.z - 0.6 };
/** The gate post that carries the owner's business. */
export const POST = { x: GATE.x + GATE.half, z: HALF.z };
const ks = (n: number) => `${n.toLocaleString('en-US')} Ks`;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** In the fence of a plot that has been bought (local coordinates). */
export const fenced = (x: number, z: number) => {
  const ax = Math.abs(x), az = Math.abs(z), t = 0.3;
  if (ax > HALF.x + t || az > HALF.z + t || ax < HALF.x - t && az < HALF.z - t) return false;
  return !(z > 0 && az > HALF.z - t && Math.abs(x - GATE.x) < GATE.half - 0.2);
};

export function layGround(l: Lot, own: Owned | undefined, name: string, ground: (x: number, z: number) => number, M: Mats) {
  const root = new THREE.Group();
  root.position.set(l.x, 0, l.z);
  root.rotation.y = l.r;
  const y = (x: number, z: number) => { const q = outOf(l, x, z); return ground(q.x, q.z); };
  const b = new Batch(), X = more();
  const post = (m: THREE.Material, x: number, z: number, h: number, r: number) => { const g = y(x, z); addRod(b, m, v3(x, g - 0.4, z), v3(x, g + h, z), r, r * 0.9, 0.6, 8); return g; };
  const board = (o: THREE.Mesh, x: number, h: number, z: number) => { o.position.set(x, h, z); root.add(o); };
  if (!own) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const g = post(M.wood, sx * HALF.x, sz * HALF.z, 1.1, 0.06); addRod(b, M.blanket, v3(sx * HALF.x, g + 0.85, sz * HALF.z), v3(sx * HALF.x, g + 1.12, sz * HALF.z), 0.07, 0.07, 1, 8); }
    for (const e of [-1.35, 1.35]) post(M.darkWood, BOARD.x + e, BOARD.z, 2.5, 0.07);
    board(signBoard(`ခြံရောင်းမည် · ${ks(l.price)}`, `LAND FOR SALE · ${l.name[1]}`, '#7d2a1e', '#ffe9b0', 3, 0.95), BOARD.x, y(BOARD.x, BOARD.z) + 1.95, BOARD.z + 0.1);
  } else {
    // three rails between posts, following the ground
    const run = (x0: number, z0: number, x1: number, z1: number) => {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.3));
      let was: THREE.Vector3 | null = null;
      for (let i = 0; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, here = v3(x, post(X.trim, x, z, 1.2, 0.075), z);
        if (was) for (const h of [0.35, 0.7, 1.05]) addRod(b, X.trim, was.clone().setY(was.y + h), here.clone().setY(here.y + h), 0.04, 0.04, 0.6, 6);
        was = here;
      }
    };
    const { x, z } = HALF, a = GATE.x - GATE.half, c = GATE.x + GATE.half;
    run(-x, -z, x, -z); run(-x, -z, -x, z); run(x, -z, x, z); run(-x, z, a, z); run(c, z, x, z);
    const g = Math.max(post(M.darkWood, a, z, 3.7, 0.14), post(M.darkWood, c, z, 3.7, 0.14));
    addBox(b, M.darkWood, GATE.x, g + 3.55, z, GATE.half * 2 + 0.9, 0.2, 0.24, 0.8);
    board(signBoard(`${name}ရဲ့ ခြံ`, `${name}’s place`, '#8a5a2e', '#fff3d4', 3.4, 0.95), GATE.x, g + 2.95, z + 0.08);
    const rear = signBoard(l.name[0], l.name[1], '#8a5a2e', '#fff3d4', 3.4, 0.95);
    rear.rotation.y = Math.PI;
    board(rear, GATE.x, g + 2.95, z - 0.08);
    if (own.house) {
      const s = SHAPES[own.house.kind], foot = HOUSE_AT.z + frontZ(s) + stairLength(s);
      for (let q = foot + 0.5, i = 0; q < z - 0.2; q += 0.95, i++) addBox(b, M.stone, GATE.x + Math.sin(i * 7) * 0.06, y(GATE.x, q) + 0.015, q, 1.7, 0.09, 0.82, 1, new THREE.Euler(0, Math.sin(i * 5) * 0.05, 0));
      // flowers on both sides of the path, and a few things any yard has
      const colours = [M.blanket, M.gold, X.trim];
      for (const e of [-1, 1]) for (let q = foot + 1, i = 0; q < z - 1.2; q += 0.55, i++) {
        const fx = GATE.x + e * (1.35 + 0.12 * Math.sin(i * 3)), fy = y(fx, q);
        b.add(new THREE.SphereGeometry(0.24, 8, 6).scale(1, 0.8, 1), X.hedge, new THREE.Matrix4().makeTranslation(fx, fy + 0.13, q));
        for (let k = 0; k < 3; k++) b.add(new THREE.SphereGeometry(0.065, 6, 5), colours[(i + k) % 3], new THREE.Matrix4().makeTranslation(fx + Math.sin(k * 2.1 + i) * 0.15, fy + 0.33, q + Math.cos(k * 2.1 + i) * 0.15));
      }
      for (const [prop, px, pz, turn] of [['banana', -13.2, 11.5, 0], ['jars', -12.6, 4, 0.4], ['laundry', -12.9, 7.8, 1.4]] as const) {
        const o = new THREE.Group();
        buildProp(prop, M).build(o);
        o.position.set(px, y(px, pz), pz);
        o.rotation.y = turn;
        root.add(o);
      }
    }
  }
  b.build(root);
  return root;
}
