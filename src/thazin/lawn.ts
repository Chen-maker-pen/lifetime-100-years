import { GROUND, THAZIN_HOMES } from '../open/thazin';
import { frontZ, SHAPES, stairLength, toLocal } from '../open/homefield';
import { bundX, FENCE, groundHeight, groundKind, HOUSE, PATH_HALF, pathDistance, STAIRS } from './terrain';

// Where grass grows on Thazin's own ground, in the farm's metres.

interface Strip { x0: number; z0: number; x1: number; z1: number; }
let furrows: Strip[] = [];
/** Goes up when the lawn has changed and grass must be planted again. */
export const lawnVersion = { n: 0 };

/** Ploughed rows grow no grass. */
export function setFurrows(rows: Strip[]) {
  if (rows.length === furrows.length && rows.every((r, i) => r.x0 === furrows[i].x0 && r.z0 === furrows[i].z0 && r.x1 === furrows[i].x1 && r.z1 === furrows[i].z1)) return;
  furrows = rows;
  lawnVersion.n++;
}

const near = (s: Strip, x: number, z: number) => {
  const dx = s.x1 - s.x0;
  const dz = s.z1 - s.z0;
  const t = Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - s.x0 - dx * t, z - s.z0 - dz * t);
};

/** How bare people have trodden the ground round a house: 1 under it and at its steps, 0 a few metres off. */
export function trodden(home: (typeof THAZIN_HOMES)[number], x: number, z: number) {
  const s = SHAPES[home.kind];
  const l = toLocal(home, x, z);
  const front = frontZ(s) + stairLength(s) + 1.2;
  const out = Math.max(Math.abs(l.x) - s.w / 2, l.z - front, -s.d / 2 - l.z);
  return Math.max(0, Math.min(1, 1 - out / 1.5));
}

export function farmLawn(x: number, z: number) {
  if (x < GROUND.x0 || x > GROUND.x1 || z < GROUND.z0 || z > GROUND.z1) return null;
  const h = groundHeight(x, z);
  if (groundKind(x, z) !== 'grass') return { h, d: 0 };
  // short and thin at the edge of the path, thick on the verge
  let d = Math.min(1, Math.max(0.1, (pathDistance(x, z) - PATH_HALF) / 0.9));
  if (Math.abs(x - bundX(z)) < 1) d = Math.min(d, 0.6);
  if (x > HOUSE.x0 - 0.7 && x < STAIRS.xFoot + 0.6 && z > HOUSE.z0 - 0.7 && z < HOUSE.z1 + 0.7) return { h, d: 0 };
  if (x > FENCE.westX && x < FENCE.x && z > FENCE.z0 && z < FENCE.z1) d *= 0.45;
  for (const home of THAZIN_HOMES) {
    if (Math.abs(home.x - x) > 11 || Math.abs(home.z - z) > 11) continue;
    d *= 1 - trodden(home, x, z);
  }
  for (const f of furrows) if (near(f, x, z) < 0.75) return { h, d: 0 };
  return { h, d };
}
