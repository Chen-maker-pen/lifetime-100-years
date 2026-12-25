// The wider Thazin Village, in the farm's own metres (+x east, -z north):
// a south quarter below the family house, a row of houses beyond the
// paddies and a few by the main road. The farm page and chapter 3 both draw
// this one village. Nothing here touches the ground the farming chapters use.

import { layHomes, SHAPES, fenceZ, type Home, type P2 } from './homefield';

/** The whole village ground sheet. */
export const GROUND = { x0: -60, x1: 100, z0: -80, z1: 200 };
/** Where the paddies between the old village and the east row start and stop. */
export const PADDY = { z0: -61, z1: 58, x1: 61 };

export const THAZIN_LANES: P2[][] = [
  // south from the end of the old village path
  [{ x: 2.4, z: 40 }, { x: 3.4, z: 48 }, { x: 4, z: 60 }, { x: 2, z: 76 }, { x: -2, z: 94 }, { x: 0, z: 114 }, { x: 4, z: 136 }, { x: 2, z: 158 }, { x: -2, z: 178 }, { x: -1, z: 192 }],
  // three lanes east from it
  [{ x: 2, z: 76 }, { x: 30, z: 73 }, { x: 67, z: 76 }, { x: 92, z: 73 }],
  [{ x: 0, z: 114 }, { x: 32, z: 117 }, { x: 64, z: 113 }, { x: 92, z: 117 }],
  [{ x: 2, z: 158 }, { x: 34, z: 157 }, { x: 64, z: 161 }, { x: 92, z: 158 }],
  // west to the river bank
  [{ x: -2, z: 94 }, { x: -16, z: 93 }, { x: -27, z: 92 }],
  [{ x: 2, z: 150 }, { x: -14, z: 149 }, { x: -27, z: 150 }],
  // the east row beyond the paddies, joining them all, and back along the north edge of the fields
  [{ x: 64, z: 161 }, { x: 66, z: 137 }, { x: 64, z: 113 }, { x: 65, z: 95 }, { x: 67, z: 76 }, { x: 67, z: 40 }, { x: 66, z: 4 }, { x: 67, z: -36 }, { x: 65, z: -63 }],
  [{ x: -5.4, z: -63 }, { x: 14, z: -64 }, { x: 40, z: -63.5 }, { x: 65, z: -63 }],
];

/** The pagoda green in the middle of the south quarter. */
export const GREEN = { x: 32, z: 138, r: 14 };
export const PAGODA: P2 = { x: 32, z: 140 };
export const WELL: P2 = { x: 23.5, z: 131.5 };
export const TEA: P2 & { r: number } = { x: 42.5, z: 130, r: Math.PI };

/** River bank edge on the village side, a little generous. */
const BANK_X = -28;
/** The old village's own ground: farmers may have ploughed their field anywhere here. */
const OLD = { x1: 6.5, z0: -64, z1: 44 };

export const THAZIN_HOMES: Home[] = layHomes(THAZIN_LANES, {
  seed: 4417,
  mix: [0.42, 0.42, 0.16],
  accept(h) {
    const reach = fenceZ(SHAPES[h.kind]);
    if (h.x < BANK_X + 5.5 || h.x > GROUND.x1 - 6 || h.z < GROUND.z0 + 4.2 || h.z > GROUND.z1 - 8) return false;
    if (h.x < OLD.x1 + 4 && h.z > OLD.z0 - 9 && h.z < OLD.z1 + 9) return false;
    // inside the paddies
    if (h.x < PADDY.x1 + 5 && h.z > PADDY.z0 - 4 && h.z < PADDY.z1 + 5) return false;
    if (Math.hypot(h.x - GREEN.x, h.z - GREEN.z) < GREEN.r + 6) return false;
    // the cart track to the bus stop
    if (h.x < 5 && h.z < -60) return false;
    return reach > 0;
  },
});

/** Yard and wayside trees of the new quarters. */
export const THAZIN_TREES: { x: number; z: number; s: number; palm: boolean }[] = [];
{
  let seed = 991;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  THAZIN_HOMES.forEach((h, i) => {
    if (i % 2) return;
    // behind the house, to one side
    const side = rnd() < 0.5 ? -1 : 1;
    const back = SHAPES[h.kind].d / 2 + 1.8;
    const c = Math.cos(h.r);
    const s = Math.sin(h.r);
    const lx = side * 4.6;
    const x = h.x + lx * c - back * s;
    const z = h.z - lx * s - back * c;
    if (x < BANK_X || x > GROUND.x1 - 3 || z > GROUND.z1 - 3 || z < GROUND.z0 + 3) return;
    if (x < PADDY.x1 + 2 && z > PADDY.z0 && z < PADDY.z1 + 2) return;
    if (THAZIN_LANES.some((l) => l.some((p, k) => k > 0 && dist(x, z, l[k - 1], p) < 2.6))) return;
    if (THAZIN_HOMES.some((q) => Math.hypot(q.x - x, q.z - z) < 4.9)) return;
    THAZIN_TREES.push({ x, z, s: 0.9 + rnd() * 0.5, palm: rnd() < 0.55 });
  });
}
function dist(x: number, z: number, a: P2, b: P2) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}

/** Where the lane leaves the village for the bus road. */
export const NORTH_GATE = { x: -6.2, z: -74 };
