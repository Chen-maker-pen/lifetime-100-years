import type { P2 } from '../trip/layout';

// The festival field south of Thazin, between the paddies and the river: a
// loop of trodden earth for the bullock carts, and the fairground inside it.
// Plain data in the world's metres, so that the ground, the trees and the
// race all agree. No three.js.

/** Half the width of the track. */
export const HALF = 6.5;

const KNOTS: [number, number][] = [
  [-254, 165], [-254, 200], [-254, 240], [-255, 278], [-263, 303], [-284, 314], [-306, 308], [-320, 288], [-318, 264],
  [-304, 246], [-300, 226], [-314, 208], [-328, 190], [-328, 168], [-314, 150], [-290, 143], [-266, 147],
];
/** From the bus road between the paddies and the river to the field. */
export const FAIR_LANE: P2[] = [{ x: -250, z: 62 }, { x: -248.5, z: 90 }, { x: -248, z: 118 }, { x: -250, z: 142 }, { x: -254, z: 158 }];

/** One metre or so of the track. `k` is how sharply it bends, 1/m, left positive. */
interface Mark { x: number; z: number; h: number; k: number }
const swing = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const gap = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

/** The middle of the track, evenly spaced, from the starting line round to it again. */
export const LINE: Mark[] = [];
{
  const n = KNOTS.length;
  const fine: P2[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => KNOTS[(i + k + n) % n]);
    for (let j = 0; j < 24; j++) {
      const t = j / 24;
      const at = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3);
      fine.push({ x: at(0), z: at(1) });
    }
  }
  // the starting line is a cart's length or two past the second knot
  const from = 28;
  const ring = [...fine.slice(from), ...fine.slice(0, from + 1)];
  let whole = 0;
  for (let i = 1; i < ring.length; i++) whole += gap(ring[i - 1], ring[i]);
  const count = Math.round(whole);
  const step = whole / count;
  let run = 0, i = 1;
  for (let k = 0; k < count; k++) {
    const want = k * step;
    while (run + gap(ring[i - 1], ring[i]) < want) { run += gap(ring[i - 1], ring[i]); i++; }
    const t = (want - run) / gap(ring[i - 1], ring[i]);
    LINE.push({ x: ring[i - 1].x + (ring[i].x - ring[i - 1].x) * t, z: ring[i - 1].z + (ring[i].z - ring[i - 1].z) * t, h: 0, k: 0 });
  }
  const at = (k: number) => LINE[(k + count) % count];
  LINE.forEach((m, k) => { m.h = Math.atan2(at(k - 1).x - at(k + 1).x, at(k - 1).z - at(k + 1).z); });
  LINE.forEach((m, k) => { m.k = swing(at(k - 4).h, at(k + 4).h) / (8 * step); });
}
/** Metres once round. */
export const LAP = LINE.reduce((s, m, i) => s + gap(m, LINE[(i + 1) % LINE.length]), 0);
const STEP = LAP / LINE.length;

/** The place `s` metres on from the starting line (any number of times round), `side` metres to the right of the middle. */
export function placeAt(s: number, side = 0): Mark {
  const f = ((s / STEP) % LINE.length + LINE.length) % LINE.length;
  const i = Math.floor(f) % LINE.length, t = f - Math.floor(f), a = LINE[i], b = LINE[(i + 1) % LINE.length];
  const h = a.h + swing(a.h, b.h) * t;
  return { x: a.x + (b.x - a.x) * t + Math.cos(h) * side, z: a.z + (b.z - a.z) * t - Math.sin(h) * side, h, k: a.k + (b.k - a.k) * t };
}

/** How far round someone at `p` is, looking only near where they were. */
export function findNear(p: P2, near: number): { s: number; side: number } {
  let best = Math.round(near), off = Infinity;
  for (let s = Math.round(near) - 12; s <= near + 16; s++) {
    const d = gap(placeAt(s), p);
    if (d < off) { off = d; best = s; }
  }
  const m = placeAt(best);
  const dx = p.x - m.x, dz = p.z - m.z;
  return { s: best - (dx * Math.sin(m.h) + dz * Math.cos(m.h)), side: dx * Math.cos(m.h) - dz * Math.sin(m.h) };
}

/** Bends worth calling out: how far round each begins. */
export const BENDS: { s: number; left: boolean; sharp: boolean }[] = [];
for (let i = 0; i < LINE.length; i++) {
  if (Math.abs(LINE[i].k) < 0.024) continue;
  let j = i, turn = 0, most = 0;
  while (j < LINE.length && LINE[j].k * LINE[i].k > 0 && Math.abs(LINE[j].k) > 0.014) { turn += LINE[j].k * STEP; most = Math.max(most, Math.abs(LINE[j].k)); j++; }
  if (Math.abs(turn) > 0.45) BENDS.push({ s: i * STEP, left: turn > 0, sharp: most > 0.052 });
  i = Math.max(i, j);
}

/** Wet ground: from, to, and between which sides. Heavy going, though it may be the short way round. */
export const MUD: { s0: number; s1: number; lo: number; hi: number }[] = [
  { s0: LAP * 0.3, s1: LAP * 0.3 + 17, lo: -1, hi: 6 },
  { s0: LAP * 0.52, s1: LAP * 0.52 + 15, lo: -6, hi: 0.5 },
  { s0: LAP * 0.83, s1: LAP * 0.83 + 18, lo: -6, hi: -0.5 },
];
export const inMud = (s: number, side: number) => { const r = ((s % LAP) + LAP) % LAP; return MUD.some((m) => r > m.s0 && r < m.s1 && side > m.lo && side < m.hi); };

// ----- The fairground inside the loop

/** Where things stand; `h` is the way they face. */
export const FAIR = {
  stage: { x: -266, z: 192, h: -Math.PI / 2 },
  wheel: { x: -285, z: 178 },
  stalls: [{ x: -276, z: 208 }, { x: -276, z: 214 }, { x: -276, z: 220 }],
  daw: { x: -263.4, z: 197.4, h: -Math.PI / 2 },
  /** Where people arrive. */
  arrive: { x: -264.6, z: 202, h: 0.6 },
  /** The carts wait here, side by side. */
  paddock: [0, 1, 2, 3, 4].map((i) => ({ x: -269 - (i % 2) * 0.6, z: 232 + i * 5.2, h: -Math.PI / 2 })),
  tree: [{ x: -290, z: 262, r: 12 }, { x: -287, z: 236, r: 10 }, { x: -278, z: 286, r: 11 }, { x: -309, z: 176, r: 11 }],
};
const box = (x: number, z: number, w: number, d: number) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
/** What cannot be walked through. */
export const FAIR_SOLIDS = [
  box(FAIR.stage.x - 3.4, FAIR.stage.z, 5, 8), box(FAIR.wheel.x, FAIR.wheel.z, 2.6, 5),
  ...FAIR.stalls.map((s) => box(s.x, s.z, 1.8, 3)), ...FAIR.tree.map((t) => box(t.x, t.z, 1.1, 1.1)),
];

const BOX = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
for (const m of LINE) { BOX.x0 = Math.min(BOX.x0, m.x); BOX.x1 = Math.max(BOX.x1, m.x); BOX.z0 = Math.min(BOX.z0, m.z); BOX.z1 = Math.max(BOX.z1, m.z); }
/** No wild tree grows on the field, on its lane, or where the crowd stands. */
export const onField = (x: number, z: number) => (x > BOX.x0 - 11 && x < BOX.x1 + 14 && z > BOX.z0 - 11 && z < BOX.z1 + 11)
  || FAIR_LANE.some((p, i) => i > 0 && z > FAIR_LANE[i - 1].z - 2 && z < p.z + 2 && Math.abs(x - p.x) < 5);
