import * as THREE from 'three';
import { frontZ, SHAPES, type HomeKind } from '../open/homefield';
import type { Mats } from '../open/homes';
import { addBox, addRod, Batch } from '../thazin/world';
import { signBoard } from '../trip/world';
import { lampLit, makeHouse, more } from './houses';
import { into, STORE_HALF, type Store } from './lots';

// A branch of Shwe Ein, the house store: an open hall under a wide roof with a
// small model of a house on a turntable, and four more round it. The building
// and what is solid in it; the prices are in panel.ts.

const HALL = { x: 7, back: -7.5, front: 3.4, high: 4 };
export const TABLE = { x: 0, z: -2.6, r: 2.1, high: 0.85 };
export const SELLER = { x: 3.3, z: 1 };
const PLINTHS: [number, number, HomeKind][] = [[-5, -4.8, 'thatch'], [-5, -0.4, 'bungalow'], [5, -4.8, 'teak'], [5, -1.6, 'mansion']];
/** How small the house on the turntable is. */
const small = (kind: HomeKind) => 3.1 / Math.max(SHAPES[kind].w, SHAPES[kind].d + SHAPES[kind].porch + 2);
const FLOOR = 0.12;

export type Branch = ReturnType<typeof buildStore>;
export function buildStore(scene: THREE.Object3D, s: Store, level: number, M: Mats) {
  const X = more();
  const root = new THREE.Group();
  root.position.set(s.x, level + FLOOR, s.z);
  root.rotation.y = s.r;
  scene.add(root);
  const b = new Batch();
  addBox(b, M.stone, 0, -0.42, 0, STORE_HALF.x * 2, 0.84, STORE_HALF.z * 2, 1.2);
  addBox(b, X.floor, 0, 0.005, (HALL.back + HALL.front) / 2, HALL.x * 2, 0.02, HALL.front - HALL.back);
  // a closed back, half-closed sides, posts in front
  addBox(b, X.stucco, 0, HALL.high / 2, HALL.back, HALL.x * 2, HALL.high, 0.2, 1.3);
  for (const e of [-1, 1]) {
    addBox(b, M.planks, e * HALL.x, HALL.high / 2, HALL.back + 2.6, 0.16, HALL.high, 5.2, 1.3);
    for (const x of [HALL.x, 3.6]) addRod(b, M.darkWood, new THREE.Vector3(e * x, 0, HALL.front), new THREE.Vector3(e * x, HALL.high, HALL.front), 0.15, 0.13, 0.7, 10);
  }
  addBox(b, M.darkWood, 0, HALL.high - 0.1, HALL.front, HALL.x * 2 + 0.3, 0.24, 0.2);
  // the roof, tiled, sloping to front and back
  const mid = (HALL.back + HALL.front) / 2, run = (HALL.front - HALL.back) / 2 + 1.2, rise = 2.1, tilt = Math.atan2(rise, run);
  for (const e of [-1, 1]) addBox(b, X.tile, 0, HALL.high + rise / 2 + 0.02, mid + e * run / 2, HALL.x * 2 + 2, 0.12, Math.hypot(run, rise) + 0.1, 2.2, new THREE.Euler(e * tilt, 0, 0));
  addRod(b, X.tile, new THREE.Vector3(-HALL.x - 1, HALL.high + rise + 0.06, mid), new THREE.Vector3(HALL.x + 1, HALL.high + rise + 0.06, mid), 0.16, 0.16, 1, 8);
  const tri = new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(-run + 1.2, 0).lineTo(run - 1.2, 0).lineTo(0, rise * (run - 1.2) / run).closePath(), { depth: 0.1, bevelEnabled: false }).rotateY(Math.PI / 2);
  for (const e of [-1, 1]) b.add(tri, M.planks, new THREE.Matrix4().makeTranslation(e * HALL.x - 0.05, HALL.high, mid));
  for (const x of [-4.4, 0, 4.4]) addBox(b, X.glow, x, HALL.high - 0.25, -2, 1.2, 0.06, 0.2);
  // the turntable, the plinths and the desk
  b.add(new THREE.CylinderGeometry(TABLE.r, TABLE.r - 0.15, TABLE.high, 40), X.oak, new THREE.Matrix4().makeTranslation(TABLE.x, TABLE.high / 2, TABLE.z));
  b.add(new THREE.CylinderGeometry(TABLE.r - 0.05, TABLE.r - 0.05, 0.04, 40), X.hedge, new THREE.Matrix4().makeTranslation(TABLE.x, TABLE.high + 0.02, TABLE.z));
  for (const [x, z] of PLINTHS) { addBox(b, X.trim, x, 0.45, z, 1.7, 0.9, 1.7); addBox(b, X.hedge, x, 0.92, z, 1.6, 0.04, 1.6); }
  addBox(b, X.oak, 5, 0.5, 1.6, 2.2, 1, 0.7);
  addBox(b, X.slate, 5, 1.03, 1.6, 2.4, 0.06, 0.9);
  for (const e of [-1, 1]) { addBox(b, M.clay, e * 8.6, 0.3, 4.4, 0.7, 0.6, 0.7); b.add(new THREE.SphereGeometry(0.6, 12, 9), X.hedge, new THREE.Matrix4().makeTranslation(e * 8.6, 0.95, 4.4)); }
  for (const m of b.build(root)) if (m.material !== X.tile && m.material !== M.stone) m.material = lampLit(m.material as THREE.Material);
  const name = signBoard('ရွှေအိမ် အိမ်ဆိုင်', 'SHWE EIN · LAND & HOUSES', '#1f5a4a', '#ffe9b0', 7.2, 1.5);
  name.position.set(0, HALL.high + 0.95, HALL.front + 0.75);
  root.add(name);
  const back = signBoard('ဒီနေ့ဝယ်၊ ဒီနေ့နေ', 'Buy it today, live in it today', '#7d2a1e', '#ffe9b0', 5, 1.35);
  back.position.set(0, 3.05, HALL.back + 0.14);
  root.add(back);

  const turn = new THREE.Group();
  turn.position.set(TABLE.x, TABLE.high + 0.04, TABLE.z);
  root.add(turn);
  /** A little house, set down so that it turns about its own middle. */
  function little(kind: HomeKind, paint: string, k: number) {
    const g = makeHouse(kind, M, paint);
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = lampLit(m.material as THREE.Material); });
    const s2 = SHAPES[kind];
    g.scale.setScalar(k);
    g.position.z = -(frontZ(s2) - s2.d / 2) / 2 * k;
    return g;
  }
  let set = false;
  const solids: [number, number, number, number][] = [
    [-HALL.x, HALL.x, HALL.back - 0.1, HALL.back + 0.1], [-HALL.x - 0.1, -HALL.x + 0.1, HALL.back, HALL.back + 5.2], [HALL.x - 0.1, HALL.x + 0.1, HALL.back, HALL.back + 5.2],
    ...PLINTHS.map(([x, z]): [number, number, number, number] => [x - 0.85, x + 0.85, z - 0.85, z + 0.85]), [3.8, 6.2, 1.2, 2],
    ...[-1, 1].flatMap((e): [number, number, number, number][] => [[e * HALL.x - 0.15, e * HALL.x + 0.15, HALL.front - 0.15, HALL.front + 0.15], [e * 3.6 - 0.15, e * 3.6 + 0.15, HALL.front - 0.15, HALL.front + 0.15], [e * 8.6 - 0.4, e * 8.6 + 0.4, 4, 4.8]]),
  ];
  return {
    store: s, root, turn, little, small, floor: level + FLOOR,
    /** The models on the plinths are put out the first time somebody comes near. */
    stock() {
      if (set) return;
      set = true;
      for (const [x, z, kind] of PLINTHS) {
        const g = new THREE.Group();
        g.position.set(x, 0.94, z);
        g.rotation.y = x < 0 ? 0.7 : -0.7;
        g.add(little(kind, kind === 'teak' ? '#a98563' : '#f4ead2', small(kind) * 0.46));
        root.add(g);
      }
    },
    solid(x: number, z: number) {
      const q = into(s, x, z);
      if (Math.hypot(q.x - TABLE.x, q.z - TABLE.z) < TABLE.r + 0.2) return true;
      return solids.some(([x0, x1, z0, z1]) => q.x > x0 - 0.2 && q.x < x1 + 0.2 && q.z > z0 - 0.2 && q.z < z1 + 0.2);
    },
    /** Inside the hall, or in its roof, for the camera. */
    room(x: number, y: number, z: number) {
      const q = into(s, x, z), up = y - level - FLOOR;
      if (Math.abs(q.x) > HALL.x + 0.9 || q.z < HALL.back - 1 || q.z > HALL.front + 1 || up > HALL.high + rise || up < -0.5) return '';
      if (up > HALL.high - 0.05) return up < HALL.high + rise * (1 - Math.abs(q.z - mid) / run) ? 'wall' : '';
      return Math.abs(q.x) < HALL.x && q.z > HALL.back && q.z < HALL.front ? 'storep' : '';
    },
  };
}
