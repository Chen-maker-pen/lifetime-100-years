// Where Mandalay's landmarks stand, as plain data: the palace inside its moat,
// Mandalay Hill to the north with its winding road and its stairway, the
// temples of white shrines at its foot, and U Bein Bridge over Taungthaman
// Lake south of the town. Distances are shorter than the real ones, but
// everything lies the same way round. Metres; +x is east, +z is south.
// No three.js here, so the map, the roads and the ground can all read it.

import { AXIS, eastKept, eastPlain, eastShape, MARKETS, YANKIN_FOOT, YANKIN_ROAD, YANKIN_ROAD_WIDTH, YANKIN_STAIR, yankinHeight } from './east';
import { curve, HALFWAY, HIGHWAY_LINE, HIGHWAY_WIDTH, LAKES_END, LINK_END, RING_NORTH, RING_SOUTH, RING_WIDTH, STRAND_LINES, STRAND_LINK, STRAND_WIDTH, strandAt, SUNSET } from './riverside';

export interface P2 { x: number; z: number; }
export interface Rect { x0: number; x1: number; z0: number; z1: number; }

/** The level ground of the town. */
const BANK = 1.2;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const smooth = (e0: number, e1: number, x: number) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------
// The palace

/** `half` is the middle to the wall; then a strip of grass (`berm`), then the moat. */
export const PALACE = { x: 238, z: -234, half: 84, berm: 6, moat: 26 };
/** The drive round the palace halls, measured from the middle. */
export const COURT = { x: 61, z: 67 };
/** The middle to the moat's inner and outer edge. */
export const MOAT = { inner: PALACE.half + PALACE.berm, outer: PALACE.half + PALACE.berm + PALACE.moat };
/** The still water of the moat and of the lake lie at the same height, so one mirror serves both. */
export const WATER = 0.35;
/** Half the width of the four causeways, one to each gate. */
export const CAUSEWAY = 4.2;
/** How far a point is from the palace's middle, measured square. */
const square = (x: number, z: number) => Math.max(Math.abs(x - PALACE.x), Math.abs(z - PALACE.z));
export const inMoat = (x: number, z: number) => { const d = square(x, z); return d > MOAT.inner && d < MOAT.outer; };
export const onCauseway = (x: number, z: number) => {
  const d = square(x, z);
  return d > PALACE.half - 3 && d < MOAT.outer + 1.5 && Math.min(Math.abs(x - PALACE.x), Math.abs(z - PALACE.z)) < CAUSEWAY;
};

// ---------------------------------------------------------------------------
// Mandalay Hill

export const HILL = { x: 265, z: -672, rx: 150, rz: 172, height: 82, /** Level top, as a share of the radius. */ top: 0.2 };
/** The covered stairway straight up the south side: foot, top, and where its landings are (0 to 1). */
export const STAIR = { x: HILL.x, z0: HILL.z + HILL.rz + 2, z1: HILL.z + HILL.rz * HILL.top - 1, width: 4.6, landings: [0.27, 0.52, 0.77], flat: 5 };
/** The temple's raised terrace on the summit. */
export const SUMMIT = { x: 273, z: -672, half: 17, rise: 1.1 };
/** The platform on the brow, looking south over the palace and the town. */
export const LOOKOUT = { x0: 271, x1: 289, z0: -642.5, z1: -629, rise: 0.3 };

export const HILL_ROAD_WIDTH = 6.4;

/** Height above the plain at a share u of the way from the middle to the foot. */
function slope(u: number) {
  if (u >= 1) return 0;
  const t = clamp((1 - u) / (1 - HILL.top));
  return HILL.height * (0.5 * t + 0.5 * t * t * (3 - 2 * t));
}
/** The share u at which the hill is this high. */
function shareAt(h: number) {
  let a = HILL.top;
  let b = 1;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (slope(m) > h) a = m; else b = m; }
  return (a + b) / 2;
}

/** Where the hill road leaves the road round the moat. */
export const HILL_FOOT: P2 = { x: 110, z: -362 };
/** The car park on the summit's west side. */
export const HILL_TOP: P2 = { x: 243, z: -668 };

/**
 * The road up: four long legs across the west and north faces, with a hairpin
 * between each two, always climbing at the same easy grade. The south face is
 * left to the stairway.
 */
export const HILL_ROAD: (P2 & { y: number })[] = (() => {
  const legs = [[2.65, 4.25], [4.25, 2.25], [2.25, 4.1], [4.1, 3.2]];
  const grade = (line: P2[]) => {
    const run = [0];
    for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
    // it starts to climb where it meets the hill, and levels out at the car park
    const foot = run[Math.max(0, line.findIndex((p) => Math.hypot((p.x - HILL.x) / HILL.rx, (p.z - HILL.z) / HILL.rz) < 1.06))];
    const top = run[run.length - 1] - 12;
    return line.map((p, i) => ({ ...p, y: BANK + HILL.height * clamp((run[i] - foot) / (top - foot)) }));
  };
  let heights = (leg: number, t: number) => HILL.height * (0.12 + 0.88 * (leg + t) / legs.length);
  let road: (P2 & { y: number })[] = [];
  for (let round = 0; round < 8; round++) {
    const pts: P2[] = [HILL_FOOT, { x: 109, z: -400 }, { x: 108, z: -450 }, { x: 110, z: -505 }, { x: 119, z: -556 }];
    const mark: { leg: number; t: number; at: P2 }[] = [];
    legs.forEach(([a0, a1], leg) => {
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const a = a0 + (a1 - a0) * t;
        const u0 = shareAt(heights(leg, t));
        const mean = u0 * (HILL.rx + HILL.rz) / 2;
        const along = Math.abs(a1 - a0) * mean;
        // legs draw apart towards a hairpin, to leave room for the bend
        const near = (d: number) => 1 - smooth(8, 52, d);
        const push = (leg < 3 ? near((1 - t) * along) * 9.5 : 0) - (leg > 0 ? near(t * along) * 9.5 : 0) + Math.sin(a * 9 + leg * 2) * 2.6 * smooth(20, 60, Math.min(t, 1 - t) * along);
        const u = u0 + push / ((HILL.rx + HILL.rz) / 2);
        const at = { x: HILL.x + Math.cos(a) * u * HILL.rx, z: HILL.z + Math.sin(a) * u * HILL.rz };
        if (leg === 3 && t > 0.8) continue;
        pts.push(at);
        mark.push({ leg, t, at });
      }
      if (leg < 3) {
        // the outside of the bend
        const e = pts[pts.length - 1], o = pts[pts.length - 2];
        const L = Math.hypot(e.x - o.x, e.z - o.z) || 1;
        const out = { x: (e.x - o.x) / L, z: (e.z - o.z) / L };
        const inward = { x: HILL.x - e.x, z: HILL.z - e.z };
        const I = Math.hypot(inward.x, inward.z);
        pts.push({ x: e.x + out.x * 9.5 + inward.x / I * 9.5, z: e.z + out.z * 9.5 + inward.z / I * 9.5 });
      }
    });
    pts.push(HILL_TOP);
    road = grade(curve(pts, 2));
    const now = road;
    const near = mark.map((m) => ({ ...m, y: now.reduce((best, p) => { const d = Math.hypot(p.x - m.at.x, p.z - m.at.z); return d < best.d ? { d, y: p.y } : best; }, { d: Infinity, y: 0 }).y - BANK }));
    const before = heights;
    heights = (leg, t) => {
      const m = near.find((q) => q.leg === leg && Math.abs(q.t - t) < 1e-6);
      return m ? m.y * 0.7 + before(leg, t) * 0.3 : before(leg, t);
    };
  }
  return road;
})();

/** Height of the stairway above the plain at z, or null off it. */
export function stairHeight(z: number) {
  const { z0, z1, landings, flat } = STAIR;
  if (z > z0 || z < z1) return null;
  const run = z0 - z1;
  const climb = run - landings.length * flat;
  const s = z0 - z;
  let up = s;
  for (const l of landings) up -= Math.max(0, Math.min(flat, s - (l * run - flat / 2)));
  return HILL.height * up / climb;
}

/** The hill as it is walked and drawn: the natural slope with the road, the stairs and the summit cut into it, on a one-metre grid. */
export const HILL_RECT: Rect = { x0: HILL.x - HILL.rx - 14, x1: HILL.x + HILL.rx + 6, z0: HILL.z - HILL.rz - 6, z1: HILL.z + HILL.rz + 8 };
const COLS = Math.round(HILL_RECT.x1 - HILL_RECT.x0) + 1;
const ROWS = Math.round(HILL_RECT.z1 - HILL_RECT.z0) + 1;
const grid = (() => {
  const CELL = 20;
  const near = new Map<string, (P2 & { y: number })[]>();
  for (const p of HILL_ROAD) {
    const i = Math.floor(p.x / CELL), j = Math.floor(p.z / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const k = `${i + a},${j + b}`;
      const list = near.get(k);
      if (list) list.push(p); else near.set(k, [p]);
    }
  }
  const out = new Float32Array(COLS * ROWS);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const x = HILL_RECT.x0 + i;
    const z = HILL_RECT.z0 + j;
    const u = Math.hypot((x - HILL.x) / HILL.rx, (z - HILL.z) / HILL.rz);
    // gullies and knolls, dying out at the foot and on the summit
    const rough = smooth(1, 0.82, u) * smooth(HILL.top + 0.02, 0.4, u);
    let h = slope(u) + rough * (Math.sin(x * 0.071 + Math.sin(z * 0.05) * 1.7) * 2.2 + Math.sin(z * 0.093 - x * 0.04) * 1.6 + Math.sin(x * 0.23 + z * 0.19) * 0.5);
    let best = Infinity;
    let sum = 0;
    let weight = 0;
    for (const p of near.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < best) best = d;
      const w = 1 / (0.4 + d) ** 6;
      sum += w * (p.y - BANK);
      weight += w;
    }
    if (weight) h += (sum / weight - h) * smooth(17, 6.4, best);
    const s = stairHeight(z);
    if (s !== null) h += (s - h) * smooth(13, 4.2, Math.abs(x - STAIR.x));
    out[j * COLS + i] = Math.max(0, h);
  }
  return out;
})();

/** Height of Mandalay Hill, or of Yankin Hill in the east, above the plain. */
export function hillHeight(x: number, z: number) {
  const u = x - HILL_RECT.x0;
  const v = z - HILL_RECT.z0;
  if (u < 0 || v < 0 || u >= COLS - 1 || v >= ROWS - 1) return yankinHeight(x, z);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = j * COLS + i;
  const fu = u - i;
  const fv = v - j;
  return (grid[a] * (1 - fu) + grid[a + 1] * fu) * (1 - fv) + (grid[a + COLS] * (1 - fu) + grid[a + COLS + 1] * fu) * fv;
}

// ---------------------------------------------------------------------------
// Taungthaman Lake and U Bein Bridge

export const LAKE = { x: 345, z: 210, rx: 126, rz: 72 };
/** More than 0 in the lake, growing towards its middle. */
export function lakeDepth(x: number, z: number) {
  const dx = (x - LAKE.x) / LAKE.rx;
  const dz = (z - LAKE.z) / LAKE.rz;
  if (Math.abs(dx) > 1.3 || Math.abs(dz) > 1.3) return -1;
  const a = Math.atan2(dz, dx);
  return 1 + Math.sin(a * 3 + 0.6) * 0.045 + Math.sin(a * 7 + 2) * 0.025 - Math.hypot(dx, dz);
}

/** The bridge's line, bent here and there like the real one, from the town side to the far shore. */
export const UBEIN: P2[] = [{ x: 210, z: 190 }, { x: 262, z: 187 }, { x: 316, z: 200 }, { x: 368, z: 203 }, { x: 424, z: 219 }, { x: 484, z: 223 }];
export const UBEIN_DECK = { y: 4, half: 1.15, /** Length of the slope at each end. */ ramp: 14 };
const UBEIN_RUN = UBEIN.reduce<number[]>((r, p, i) => [...r, i ? r[i - 1] + Math.hypot(p.x - UBEIN[i - 1].x, p.z - UBEIN[i - 1].z) : 0], []);
export const UBEIN_LENGTH = UBEIN_RUN[UBEIN_RUN.length - 1];
/** The point s metres along the bridge, and which way it runs there. */
export function ubeinAt(s: number) {
  let i = 1;
  while (i < UBEIN.length - 1 && UBEIN_RUN[i] < s) i++;
  const a = UBEIN[i - 1], b = UBEIN[i];
  const L = UBEIN_RUN[i] - UBEIN_RUN[i - 1];
  const t = (s - UBEIN_RUN[i - 1]) / L;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, ux: (b.x - a.x) / L, uz: (b.z - a.z) / L };
}
export function ubeinDeck(s: number) {
  const k = smooth(0, UBEIN_DECK.ramp, Math.min(s, UBEIN_LENGTH - s));
  return BANK + 0.1 + (UBEIN_DECK.y - BANK - 0.1) * k;
}
/** Deck height at a point, or null off the bridge. */
export function onUbein(x: number, z: number, wider = 0): number | null {
  if (z < 180 || z > 230 || x < 205 || x > 490) return null;
  for (let i = 1; i < UBEIN.length; i++) {
    const a = UBEIN[i - 1], b = UBEIN[i];
    const L = UBEIN_RUN[i] - UBEIN_RUN[i - 1];
    const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    const t = (x - a.x) * ux + (z - a.z) * uz;
    if (t < -0.6 || t > L + 0.6) continue;
    if (Math.abs((x - a.x) * uz - (z - a.z) * ux) < UBEIN_DECK.half + wider) return ubeinDeck(UBEIN_RUN[i - 1] + Math.max(0, Math.min(L, t)));
  }
  return null;
}

// ---------------------------------------------------------------------------
// Temples at the foot of the hill

/** Each walled court: middle, half width, half depth. */
export const TEMPLES = {
  /** The great marble Buddha, right beside the foot of the stairs. */
  kyauktawgyi: { x: 206, z: -424, hx: 38, hz: 44, my: 'ကျောက်တော်ကြီးဘုရား', en: 'Kyauktawgyi Pagoda' },
  sandamuni: { x: 338, z: -432, hx: 58, hz: 58, my: 'စန္ဒာမုနိဘုရား', en: 'Sandamuni Pagoda' },
  kuthodaw: { x: 464, z: -430, hx: 54, hz: 54, my: 'ကုသိုလ်တော်ဘုရား', en: 'Kuthodaw Pagoda' },
};
export type Temple = typeof TEMPLES.kuthodaw;

/** The white shrines, each over one slab of scripture. */
export interface Shrine extends P2 { /** Quarter turns. */ turn: number; }
export const SHRINES: { kuthodaw: Shrine[]; sandamuni: Shrine[] } = (() => {
  // Kuthodaw: 42 in the inner court, 168 in the middle one, 519 in the outer one,
  // and the 730th, about the pagoda itself, at the inner court's south-east corner
  const kuthodaw: Shrine[] = [];
  const K = TEMPLES.kuthodaw;
  const rows = (radii: number[], total: number) => {
    // every row turns its corners, with a gap in the middle of each side to walk through
    const all = radii.flatMap((r) => {
      const n = Math.round((r - 3) / 2.45);
      const out: Shrine[] = [];
      for (let side = 0; side < 4; side++) for (const half of [-1, 1]) for (let i = 0; i < n; i++) {
        if (half < 0 && i === 0) continue; // the corner belongs to the next side
        const along = half * (r - i * (r - 3) / n);
        const [x, z] = [[along, r], [r, -along], [-along, -r], [-r, along]][side];
        out.push({ x: K.x + x, z: K.z + z, turn: side });
      }
      return out;
    });
    // thin the list evenly down to the true number
    for (let i = 0; i < total; i++) kuthodaw.push(all[Math.floor(i * all.length / total)]);
  };
  rows([15.5], 42);
  rows([24, 28.5], 168);
  rows([37, 41, 45, 49], 519);
  kuthodaw.push({ x: K.x + 12.6, z: K.z + 12.6, turn: 0 });
  // Sandamuni: 1,774, close together in long rows on every side of the golden pagoda
  const sandamuni: Shrine[] = [];
  const S = TEMPLES.sandamuni;
  for (let z = -53.5; z <= 53.6 && sandamuni.length < 1774; z += 2.61) for (let x = -53.6; x <= 53.6 && sandamuni.length < 1774; x += 1.94) {
    if (Math.abs(x) < 3.4 || Math.abs(z) < 3.4 || (Math.abs(x) < 17 && Math.abs(z) < 17)) continue;
    sandamuni.push({ x: S.x + x, z: S.z + z, turn: 0 });
  }
  return { kuthodaw, sandamuni };
})();

// ---------------------------------------------------------------------------
// Roads

export interface NewRoad { id: 'moat' | 'hill' | 'lake' | 'gate' | 'court' | 'kanlal' | 'yankin' | 'strand' | 'link' | 'highway' | 'ring'; line: P2[]; w: number; limit: number; /** Out of town: fewer cars, no trishaws. */ country: boolean; }
/** The end of Palace Boulevard is carried on to here. */
export const BOULEVARD_END: P2 = { x: PALACE.x, z: -108 };
const corner = (cx: number, cz: number, r: number, a0: number): P2[] => Array.from({ length: 7 }, (_, i) => ({ x: cx + Math.cos(a0 + i / 6 * Math.PI / 2) * r, z: cz + Math.sin(a0 + i / 6 * Math.PI / 2) * r }));
export const NEW_ROADS: NewRoad[] = [
  // round the moat, in one piece from each side road to the next
  ...[
    [BOULEVARD_END, ...corner(124, -122, 14, Math.PI / 2), { x: 110, z: PALACE.z }], [{ x: 110, z: PALACE.z }, HILL_FOOT],
    [HILL_FOOT, { x: PALACE.x, z: -362 }], [{ x: PALACE.x, z: -362 }, ...corner(352, -348, 14, -Math.PI / 2), { x: 366, z: -300 }],
    [{ x: 366, z: -300 }, { x: 366, z: AXIS }], [{ x: 366, z: AXIS }, { x: 366, z: -168 }],
    [{ x: 366, z: -168 }, ...corner(352, -122, 14, 0)], [{ x: 352, z: -108 }, BOULEVARD_END],
  ].map((line): NewRoad => ({ id: 'moat', w: 8, limit: 9.5, country: false, line })),
  // over the causeways and through the four gates, to a drive round the palace halls
  ...[
    [{ x: 366, z: PALACE.z }, { x: PALACE.x + COURT.x, z: PALACE.z }], [{ x: 110, z: PALACE.z }, { x: PALACE.x - COURT.x, z: PALACE.z }],
    [{ x: PALACE.x, z: -362 }, { x: PALACE.x, z: PALACE.z - COURT.z }], [BOULEVARD_END, { x: PALACE.x, z: PALACE.z + COURT.z }],
  ].map((line): NewRoad => ({ id: 'gate', w: 5.6, limit: 5.5, country: true, line })),
  ...[0, 1, 2, 3].map((k): NewRoad => {
    const sx = k === 0 || k === 3 ? 1 : -1, sz = k < 2 ? 1 : -1, r = 9;
    const bend = corner(PALACE.x + sx * (COURT.x - r), PALACE.z + sz * (COURT.z - r), r, k * Math.PI / 2);
    const side = { x: PALACE.x + sx * COURT.x, z: PALACE.z }, end = { x: PALACE.x, z: PALACE.z + sz * COURT.z };
    return { id: 'court', w: 5.6, limit: 5.5, country: true, line: k % 2 ? [end, ...bend, side] : [side, ...bend, end] };
  }),
  { id: 'kanlal', w: 10, limit: 11, country: false, line: [{ x: 640, z: AXIS }, { x: LAKES_END, z: AXIS }] },
  { id: 'highway', w: HIGHWAY_WIDTH, limit: 16, country: true, line: HIGHWAY_LINE },
  ...[RING_NORTH, RING_SOUTH].map((line): NewRoad => ({ id: 'ring', w: RING_WIDTH, limit: 16, country: true, line })),
  ...STRAND_LINES.map((line, i): NewRoad => ({ id: 'strand', w: STRAND_WIDTH, limit: i === 2 ? 13 : 11, country: i === 2, line })),
  { id: 'link', w: 6.4, limit: 8, country: false, line: [STRAND_LINK, LINK_END] },
  { id: 'yankin', w: 8, limit: 11, country: false, line: [{ x: 1530, z: AXIS }, YANKIN_FOOT] },
  { id: 'yankin', w: YANKIN_ROAD_WIDTH, limit: 8, country: true, line: YANKIN_ROAD },
  { id: 'hill', w: HILL_ROAD_WIDTH, limit: 8.5, country: true, line: HILL_ROAD },
  { id: 'lake', w: 6.4, limit: 8, country: true, line: curve([{ x: 200, z: 96 }, { x: 191, z: 108 }, { x: 180, z: 128 }, { x: 178, z: 152 }, { x: 186, z: 172 }, { x: 196, z: 183 }], 3) },
];
/** The foot avenue from the moat road to the bottom of the stairs. */
export const AVENUE: P2[] = [{ x: STAIR.x, z: -366 }, { x: STAIR.x, z: STAIR.z0 }];

/** Distance from a point to a line. */
export function lineGap(x: number, z: number, line: P2[]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}
/** The red-brick clock tower, on its round island where the boulevard meets the moat. */
export const CLOCK: P2 = { x: 222, z: -114.6 };

/** True where nothing wild may grow or be built: roads, water, courts, stairs, the bridge. */
export function kept(x: number, z: number, pad = 0) {
  if (z < -95) {
    if (square(x, z) < MOAT.outer + 6 + pad) return square(x, z) > PALACE.half - 1 || !inGarden(x, z, pad);
    for (const t of Object.values(TEMPLES)) if (Math.abs(x - t.x) < t.hx + 2 + pad && Math.abs(z - t.z) < t.hz + 2 + pad) return true;
    if (Math.abs(x - STAIR.x) < 5.5 + pad && z > STAIR.z1 - 2) return true;
    if (Math.abs(x - SUMMIT.x) < SUMMIT.half + 3 + pad && Math.abs(z - SUMMIT.z) < SUMMIT.half + 3 + pad) return true;
    if (Math.hypot(x - HILL_TOP.x, z - HILL_TOP.z) < 14 + pad) return true;
  } else if (z > 95) {
    if (lakeDepth(x, z) > -0.05 || onUbein(x, z, 3 + pad) !== null) return true;
    if (Math.hypot(x - 202, z - 190) < 15 + pad) return true;
  }
  if (x < 79 + pad && z > SUNSET.z0 - 1 - pad && z < SUNSET.z1 + 1 + pad) return true;
  if (Math.hypot(x - HALFWAY.x, z - HALFWAY.z) < 17 + pad) return true;
  return eastKept(x, z, pad) || NEW_ROADS.some((r) => lineGap(x, z, r.line) < r.w / 2 + 1.6 + pad);
}
/** The palace's gardens, between the halls and the wall. */
export function inGarden(x: number, z: number, pad = 0) {
  const dx = Math.abs(x - PALACE.x), dz = Math.abs(z - PALACE.z);
  if (Math.max(dx, dz) > PALACE.half - 5 - pad) return false;
  if (Math.abs(dx - COURT.x) < 4 + pad && dz < COURT.z + 4 + pad || Math.abs(dz - COURT.z) < 4 + pad && dx < COURT.x + 4 + pad) return false;
  return dx > 6 + pad && dz > 6 + pad && !(dx < 36 + pad && dz < 52 + pad);
}

// ---------------------------------------------------------------------------
// People and stalls

/** Paths people stroll along, besides the town's pavements. */
export const WALKS: P2[][] = (() => {
  const { x, z } = PALACE;
  const m = MOAT.outer + 3.4;
  return [
    [{ x: x - m, z: z + m }, { x: x - 22, z: z + m }], [{ x: x + 8, z: z + m }, { x: x + m, z: z + m }],
    [{ x: x - m, z: z + m }, { x: x - m, z: z - m }], [{ x: x + m, z: z + m }, { x: x + m, z: z - m }], [{ x: x - m, z: z - m }, { x: x + m, z: z - m }],
    [{ x: x + 2, z: z + m }, { x: x + 2, z: z + 58 }],
    [{ x: STAIR.x - 1, z: -372 }, { x: STAIR.x - 1, z: STAIR.z0 }, { x: STAIR.x - 1, z: STAIR.z1 + 1 }],
    [{ x: STAIR.x + 1, z: STAIR.z1 + 1 }, { x: STAIR.x + 1, z: STAIR.z0 }],
    [{ x: SUMMIT.x - 14.5, z: SUMMIT.z + 14.5 }, { x: SUMMIT.x + 14.5, z: SUMMIT.z + 14.5 }, { x: SUMMIT.x + 14.5, z: SUMMIT.z - 14.5 }, { x: SUMMIT.x - 14.5, z: SUMMIT.z - 14.5 }],
    [{ x: TEMPLES.sandamuni.x, z: TEMPLES.sandamuni.z + 60 }, { x: TEMPLES.sandamuni.x, z: TEMPLES.sandamuni.z + 18 }],
    [{ x: TEMPLES.kuthodaw.x, z: TEMPLES.kuthodaw.z + 58 }, { x: TEMPLES.kuthodaw.x, z: TEMPLES.kuthodaw.z + 13 }],
    // the markets' forecourts, the lakes, and up Yankin Hill
    [{ x: 104.2, z: -345 }, { x: 104.2, z: -252 }], [{ x: 104.2, z: -210 }, { x: 104.2, z: -138 }], [{ x: 98.4, z: -138 }, { x: 98.4, z: -210 }], [{ x: 98.4, z: -252 }, { x: 98.4, z: -345 }],
    [{ x: 642, z: AXIS - 7 }, { x: 758, z: AXIS - 7 }], [{ x: 758, z: AXIS + 7 }, { x: 642, z: AXIS + 7 }],
    [{ x: 1532, z: AXIS - 6 }, { x: YANKIN_STAIR.x0 - 10, z: AXIS - 6 }, { x: YANKIN_STAIR.x0 - 6, z: AXIS - 1 }, { x: 1724, z: AXIS - 1 }], [{ x: 1724, z: AXIS + 1 }, { x: YANKIN_STAIR.x0 - 7, z: AXIS + 1 }],
    // the promenade by the river
    ...[[-330, -180], [-180, -14], [12, 110], [118, 190], [118, 206], [360, 232]].map(([a, b]) => Array.from({ length: 13 }, (_, i) => { const p = strandAt(a + (b - a) * i / 12); return { x: p.x - 6, z: p.z }; })),
    UBEIN, UBEIN.slice(0, 4), UBEIN.slice(2),
  ];
})();

export interface Stall extends P2 { id: string; /** Which way the counter faces (0 looks along -z). */ heading: number; sells: 'snacks' | 'drinks' | 'flowers' | 'souvenirs' | 'fruit' | 'tea'; my: string; en: string; }
/** Food and keepsake stalls at the landmarks. */
export const STALLS: Stall[] = [
  { id: 'hill-flowers', x: 256, z: -486, heading: -Math.PI / 2, sells: 'flowers', my: 'ဘုရားပန်း', en: 'Temple flowers' },
  { id: 'hill-snacks', x: 256, z: -478, heading: -Math.PI / 2, sells: 'snacks', my: 'မုန့်မျိုးစုံ', en: 'Snacks' },
  { id: 'hill-drinks', x: 274, z: -486, heading: Math.PI / 2, sells: 'drinks', my: 'ကြံရည်နဲ့ အအေး', en: 'Sugar-cane juice and cold drinks' },
  { id: 'hill-souvenirs', x: 274, z: -478, heading: Math.PI / 2, sells: 'souvenirs', my: 'အမှတ်တရ ပစ္စည်း', en: 'Souvenirs' },
  { id: 'top-tea', x: 246, z: -655, heading: Math.PI, sells: 'tea', my: 'တောင်ပေါ် လက်ဖက်ရည်', en: 'Hilltop tea' },
  { id: 'top-souvenirs', x: 252, z: -688, heading: 0, sells: 'souvenirs', my: 'တောင်ပေါ် အမှတ်တရ', en: 'Hilltop souvenirs' },
  { id: 'ubein-snacks', x: 205, z: 200, heading: 0, sells: 'snacks', my: 'ငါးကြော်နဲ့ ဘူးသီးကြော်', en: 'Fried fish and gourd fritters' },
  { id: 'ubein-tea', x: 197, z: 201, heading: 0, sells: 'tea', my: 'တံတားထိပ် လက်ဖက်ရည်', en: 'Bridge-end tea' },
  { id: 'ubein-souvenirs', x: 213, z: 201, heading: 0, sells: 'souvenirs', my: 'ဦးပိန် အမှတ်တရ', en: 'U Bein souvenirs' },
  { id: 'ubein-fruit', x: 487, z: 214, heading: Math.PI, sells: 'fruit', my: 'သစ်သီး', en: 'Fruit' },
  { id: 'sunset-tea', x: 57, z: 199, heading: Math.PI, sells: 'tea', my: 'မြစ်ကမ်း လက်ဖက်ရည်', en: 'Riverside tea' },
  { id: 'sunset-snacks', x: 57, z: 221, heading: 0, sells: 'snacks', my: 'ငါးကြော်နဲ့ အကြော်စုံ', en: 'Fried fish and fritters' },
  { id: 'halfway-fruit', x: HALFWAY.x - 9, z: HALFWAY.z + 5, heading: Math.PI, sells: 'fruit', my: 'ဖရဲသီးနဲ့ သစ်သီး', en: 'Watermelons and fruit' },
  { id: 'halfway-tea', x: HALFWAY.x + 9, z: HALFWAY.z + 5, heading: Math.PI, sells: 'tea', my: 'လမ်းလယ် လက်ဖက်ရည်', en: 'Halfway tea' },
  ...MARKETS.flatMap((m): Stall[] => ([
    ['fruit', 'သစ်သီးဆိုင်', 'Fruit'], ['snacks', 'မုန့်ဆိုင်', 'Snacks'], ['flowers', 'ပန်းဆိုင်', 'Flowers'], ['tea', 'လက်ဖက်ရည်', 'Tea'], ['souvenirs', 'အသုံးအဆောင်', 'Goods and gifts'],
  ] as [Stall['sells'], string, string][]).slice(0, m.hz > 18 ? 5 : 3).map(([sells, my, en], i, all) => ({
    id: `${m.id}-${sells}`, x: m.x + m.face * (m.hx + 5.2), z: m.z + (i - (all.length - 1) / 2) * (m.hz * 2 - 6) / all.length, heading: -m.face * Math.PI / 2, sells, my, en: `${en}, ${m.en}`,
  }))),
];

// ---------------------------------------------------------------------------
// The ground

/** The plain north of the town, level from the river bank to the eastern hills. */
export const plain = (x: number, z: number) => Math.max(smooth(56, 64, x) * smooth(548, 526, x) * smooth(-70, -96, z), eastPlain(x, z));

/** Cuts the moat, the lake and the hill into the land. */
export function shape(x: number, z: number, h: number) {
  if (x < 60) return h;
  if (z < -80) {
    if (inMoat(x, z)) return -2.6;
    return x > 600 ? eastShape(x, z, h) : h + hillHeight(x, z);
  }
  if (z > 100) {
    // the shore round the lake is low and level, the bed falls away gently
    const d = lakeDepth(x, z);
    if (d > -0.3) h += (BANK - 0.1 - h) * smooth(-0.3, -0.05, d);
    if (d > -0.06) h += (-2.4 - h) * smooth(-0.06, 0.16, d);
    for (const end of [UBEIN[0], UBEIN[UBEIN.length - 1]]) {
      const k = Math.hypot(x - end.x, z - end.z);
      if (k < 34) h += (BANK - h) * smooth(34, 12, k) * (d > 0.02 ? 0 : 1);
    }
  }
  return h;
}
