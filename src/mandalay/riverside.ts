// The two long drives out of the middle of Mandalay, as plain data: Strand Road
// along the Ayeyarwady's bank, open to the water and the setting sun, and the
// road through the rice fields to Pathein Gyi. Metres; +x is east, +z is
// south. No three.js here, and nothing imported from places.ts, which reads
// this file.

import { AXIS, TOWN_GATE, type P2, type Rect } from './east';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (e0: number, e1: number, x: number) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

/** A smooth curve through the points, sampled about every `step` metres. */
export function curve(p: P2[], step: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(c.x - b.x, c.z - b.z) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const f = (q: 'x' | 'z') => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      out.push({ x: f('x'), z: f('z') });
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

// ---------------------------------------------------------------------------
// Strand Road

export const STRAND_WIDTH = 8;
/** Where Strand Road crosses the end of Merchant Street, at the ghat. */
export const STRAND_GHAT: P2 = { x: 66, z: 4 };
/** Where the short way across to the bus road leaves it. */
export const STRAND_LINK: P2 = { x: 67, z: 118 };
/** Where it meets the bus road: a corner of BUS_ROUTE, as is the end of the link. */
export const STRAND_SOUTH: P2 = { x: 122, z: 470 };
export const LINK_END: P2 = { x: 100, z: 118 };
/** From the road round the moat, at the foot of Mandalay Hill, behind the markets to the ghat. */
export const STRAND_NORTH_LINE = curve([{ x: 110, z: -362 }, { x: 92, z: -372 }, { x: 70, z: -371 }, { x: 60, z: -352 }, { x: 58.5, z: -320 }, { x: 58.5, z: -230 }, { x: 59, z: -140 }, { x: 62, z: -70 }, { x: 65, z: -30 }, STRAND_GHAT], 4);
export const STRAND_TOWN_LINE = curve([STRAND_GHAT, { x: 66.5, z: 40 }, { x: 67, z: 80 }, STRAND_LINK], 4);
export const STRAND_SOUTH_LINE = curve([STRAND_LINK, { x: 66.5, z: 160 }, { x: 65.5, z: 210 }, { x: 68, z: 262 }, { x: 65.5, z: 320 }, { x: 68, z: 378 }, { x: 78, z: 424 }, { x: 98, z: 454 }, STRAND_SOUTH], 4);
export const STRAND_LINES = [STRAND_NORTH_LINE, STRAND_TOWN_LINE, STRAND_SOUTH_LINE];
const LINK_LINE = [STRAND_LINK, LINK_END];

/** A stone terrace built out into the river for watching the sun go down. */
export const SUNSET: Rect = { x0: 43, x1: 59.6, z0: 196, z1: 224 };
export const SUNSET_AT: P2 = { x: 51.5, z: 210 };

/** Distance to a line, quick to give up when the point is nowhere near. */
function gap(x: number, z: number, line: P2[]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    if (z < Math.min(a.z, b.z) - 16 || z > Math.max(a.z, b.z) + 16 || x < Math.min(a.x, b.x) - 16 || x > Math.max(a.x, b.x) + 16) continue;
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}
/** Metres to the middle of Strand Road (Infinity a good way off). */
export const strandGap = (x: number, z: number) => (x < 36 || x > 140 || z < -390 || z > 490 ? Infinity : Math.min(...STRAND_LINES.map((l) => gap(x, z, l)), gap(x, z, LINK_LINE)));

/** How far the ground here is made up level for the road and the terrace: 0 to 1. */
export function strandBed(x: number, z: number) {
  const d = strandGap(x, z);
  if (d === Infinity) return 0;
  const out = Math.hypot(Math.max(SUNSET.x0 - x, 0, x - SUNSET.x1), Math.max(SUNSET.z0 - z, 0, z - SUNSET.z1));
  return Math.max(smooth(12.5, 7.6, d), smooth(5, 0.6, out));
}

/** The stretches with a promenade along the water: from z0 down to z1. */
export const PROMENADES: [number, number][] = [[-338, -8], [9, 196.2], [223.8, 366]];
/** The middle of Strand Road at z. */
export function strandAt(z: number): P2 {
  for (const line of STRAND_LINES) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    if (b.z > a.z && z >= a.z && z <= b.z) return { x: a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z), z };
  }
  return { x: 66, z };
}

// ---------------------------------------------------------------------------
// The road to Pathein Gyi

/** Where Kan Lal Road comes out from between the lakes, and three wide roads set off. */
export const LAKES_END = 772;
export const HIGHWAY_WIDTH = 14;
/** From the lakes to the town's arch, in two long easy bends between the rice fields. */
export const HIGHWAY_LINE = curve([{ x: LAKES_END, z: AXIS }, { x: 830, z: AXIS }, { x: 930, z: AXIS - 24 }, { x: 1020, z: AXIS - 30 }, { x: 1110, z: AXIS + 2 }, { x: 1200, z: AXIS + 26 }, { x: 1275, z: AXIS + 6 }, { x: 1312, z: AXIS }, { x: TOWN_GATE, z: AXIS }], 5);
/**
 * The ring road, the widest in the city: a northern and a southern half through the rice fields, both from the
 * lakes to the town's arch. With the highway between them there are long wide rounds to drive, and to race.
 */
export const RING_WIDTH = 16;
export const RING_NORTH = curve([{ x: LAKES_END, z: AXIS }, { x: 786, z: AXIS - 40 }, { x: 793, z: AXIS - 92 }, { x: 810, z: AXIS - 146 }, { x: 852, z: AXIS - 184 }, { x: 920, z: AXIS - 192 }, { x: 990, z: AXIS - 172 }, { x: 1056, z: AXIS - 126 }, { x: 1124, z: AXIS - 116 }, { x: 1186, z: AXIS - 154 }, { x: 1240, z: AXIS - 180 }, { x: 1294, z: AXIS - 160 }, { x: 1326, z: AXIS - 108 }, { x: 1337, z: AXIS - 50 }, { x: TOWN_GATE, z: AXIS }], 5);
export const RING_SOUTH = curve([{ x: LAKES_END, z: AXIS }, { x: 784, z: AXIS + 38 }, { x: 806, z: AXIS + 82 }, { x: 850, z: AXIS + 110 }, { x: 930, z: AXIS + 114 }, { x: 1010, z: AXIS + 88 }, { x: 1090, z: AXIS + 78 }, { x: 1170, z: AXIS + 104 }, { x: 1240, z: AXIS + 114 }, { x: 1298, z: AXIS + 96 }, { x: 1329, z: AXIS + 52 }, { x: TOWN_GATE, z: AXIS }], 5);
/** The tea house half way. */
export const HALFWAY: P2 = { x: 1062, z: AXIS - 38 };
