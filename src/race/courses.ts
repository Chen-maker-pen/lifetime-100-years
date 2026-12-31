import { HIGHWAY_LINE, RING_NORTH, RING_SOUTH, SUNSET_AT } from '../mandalay/riverside';
import { AXIS } from '../mandalay/east';
import { HILL_FOOT, HILL_TOP } from '../mandalay/places';
import type { P2 } from '../trip/layout';
import type { T2 } from '../living/missions';
import type { RoadNet } from '../drive/roads';
import type { RideKind } from '../drive/handling';
import { findWay } from '../drive/route';

// Where the races are run. A course is a row of places to pass on the way; the
// line between them is found on the drivers' own road net, so new streets need
// nothing here. No three.js.

export type CourseId = 'moat' | 'strand' | 'hill' | 'blocks' | 'highway' | 'king' | 'long';
export interface CourseSpec {
  id: CourseId;
  name: T2;
  kind: RideKind;
  /** Hour of the day it is run at, and the weather. */
  hour: number; weather: 'clear' | 'cloudy' | 'rain';
  /** The start, facing `h`, and the places to pass. */
  from: P2 & { h: number };
  via: P2[];
  /** Times round, for a course that ends where it starts. */
  laps?: number;
}

/** Ko Bo Bo and the rest meet here, on the road along the south side of the moat. */
export const GARAGE: P2 = { x: 209, z: -92.4 };
const START: P2 = { x: 205, z: -108 };
const WEST = Math.PI / 2;
const EAST = -Math.PI / 2;
/** Half way along each of the three wide roads through the fields. */
const [ROAD, NORTH, SOUTH]: P2[] = [HIGHWAY_LINE, RING_NORTH, RING_SOUTH].map((line) => line[line.length >> 1]);

export const COURSES: CourseSpec[] = [
  { id: 'moat', name: ['ကျုံးတစ်ပတ်', 'Once round the moat'], kind: 'moto', hour: 6.7, weather: 'clear', from: { ...START, h: WEST },
    via: [{ x: 110, z: -200 }, { x: 110, z: -320 }, { x: 180, z: -362 }, { x: 300, z: -362 }, { x: 366, z: -300 }, { x: 366, z: -170 }, { x: 330, z: -108 }, { x: 214, z: -108 }] },
  { id: 'strand', name: ['ကမ်းနားလမ်း နေဝင်ချိန်', 'Strand Road at sunset'], kind: 'moto', hour: 17.6, weather: 'clear', from: { ...START, h: WEST },
    via: [{ x: 110, z: -235 }, { x: 58.5, z: -230 }, { x: 66.5, z: 60 }, { x: 65.6, z: SUNSET_AT.z + 6 }] },
  { id: 'hill', name: ['မန္တလေးတောင်တက်', 'Up Mandalay Hill'], kind: 'moto', hour: 7.4, weather: 'cloudy', from: { x: 110, z: -285, h: 0 },
    via: [{ x: HILL_FOOT.x, z: HILL_FOOT.z }, { x: 109, z: -420 }, { x: HILL_TOP.x, z: HILL_TOP.z }] },
  { id: 'blocks', name: ['မြို့ပတ်လမ်း ၂ ပတ်', 'Two laps of the Ring Road'], kind: 'car', hour: 15.5, weather: 'clear', from: { x: 850, z: AXIS, h: EAST }, laps: 2,
    via: [ROAD, NORTH, { x: 900, z: AXIS + 2 }] },
  { id: 'highway', name: ['ပုသိမ်ကြီး အပြေး', 'The run to Pathein Gyi'], kind: 'car', hour: 9, weather: 'rain', from: { x: 400, z: AXIS, h: EAST },
    via: [{ x: 700, z: AXIS + 2 }, SOUTH, ROAD, NORTH, { x: 1510, z: AXIS + 2 }] },
  { id: 'king', name: ['ကျုံးဘုရင် ဖလား', 'The King of the Moat'], kind: 'car', hour: 20.2, weather: 'clear', from: { ...START, h: EAST },
    via: [{ x: 330, z: -108 }, { x: 575, z: -108 }, { x: 610, z: -200 }, { x: 700, z: AXIS + 2 }, ROAD, NORTH, { x: 700, z: AXIS - 2 }, { x: 420, z: AXIS - 2 }, { x: 366, z: -300 }, { x: 300, z: -362 }, { x: 180, z: -362 }, { x: 58.5, z: -230 }, { x: 66, z: -20 }, { x: 160, z: 4 }, { x: 238, z: -40 }, { x: 196, z: -108 }] },
  // from sunset to nearly midnight, and from dry roads into the storm: see night.ts
  { id: 'long', name: ['မိုးညခရီးရှည်', 'The Long Wet Night'], kind: 'car', hour: 17.9, weather: 'rain', from: { ...START, h: WEST },
    via: [{ x: 110, z: -200 }, { x: 110, z: -320 }, { x: 180, z: -362 }, { x: 300, z: -362 }, { x: 366, z: -300 }, { x: 366, z: -170 }, { x: 330, z: -108 }, { x: 214, z: -108 },
      { x: 110, z: -235 }, { x: 58.5, z: -230 }, { x: 66.5, z: 60 }, { x: 65.6, z: 216 }, { x: 68, z: 378 }, { x: 122, z: 390 }, { x: 110, z: 220 }, { x: 238, z: -40 },
      { x: 330, z: -108 }, { x: 575, z: -108 }, { x: 610, z: -200 }, { x: 700, z: AXIS + 2 }, SOUTH, ROAD, NORTH, SOUTH, ROAD, { x: 1470, z: AXIS + 2 }] },
];
export const courseOf = (id: CourseId) => COURSES.find((c) => c.id === id)!;

/** One metre and a half or so of a course. */
export interface Mark { x: number; z: number; /** Heading along it. */ h: number; /** How sharply it bends, 1/m, left positive. */ k: number; /** The room there is beside the line for a vehicle's middle: from `lo` on the left, below 0, to `hi` on the right. */ lo: number; hi: number; }
export interface Course extends CourseSpec {
  marks: Mark[]; step: number; len: number;
  /** Bends worth calling out: where each begins. */
  bends: { s: number; left: boolean; sharp: boolean }[];
}

const gap = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);
const swing = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

function resample(line: P2[], step: number): P2[] {
  const out = [line[0]];
  let left = step;
  for (let i = 1; i < line.length; i++) {
    let a = line[i - 1];
    const b = line[i];
    for (let d = gap(a, b); d >= left; d = gap(a, b)) {
      a = { x: a.x + (b.x - a.x) * left / d, z: a.z + (b.z - a.z) * left / d };
      out.push(a);
      left = step;
    }
    left -= gap(a, b);
  }
  return out;
}

/** How far the line may stray from its lane, to the right and to the left, so as to run wide into the bends and cut across their insides. */
const RIGHT = 0.3;
const LEFT = 3;
/** On a road this wide they use all of it, but for this much at each edge. */
const WIDE = 12;
const EDGE = 1.9;
/** The room beside the line in an ordinary street. */
const STREET = { lo: -3, hi: 1.6 };

/** How far to either side of its lane there is road, at each point. */
function roomBy(net: RoadNet, lane: P2[]) {
  const wide = net.lanes.filter((l) => l.width >= WIDE);
  const open = net.junctions.filter((j) => j.roads > 2 && [...j.ins, ...j.outs].some((l) => l.width >= WIDE));
  const raw = lane.map((p) => {
    for (const l of wide) for (const q of l.pts) if (gap(p, q) < 3) return { left: l.width / 2 + l.off - EDGE, right: l.width / 2 - l.off - EDGE };
    // where such roads meet it is all tarmac
    if (open.some((j) => gap(j, p) < j.r + 1)) return { left: 9, right: 2.4 };
    return { left: LEFT, right: RIGHT };
  });
  // it opens out and closes in over a few lengths, not at a stroke
  return raw.map((_, i) => {
    let left = 0, right = 0, n = 0;
    for (let k = Math.max(0, i - 8); k <= Math.min(raw.length - 1, i + 8); k++) { left += raw[k].left; right += raw[k].right; n++; }
    return { left: Math.min(raw[i].left, left / n), right: Math.min(raw[i].right, right / n) };
  });
}

export function layCourse(spec: CourseSpec, net: RoadNet): Course {
  const step = 2;
  let at: P2 & { h?: number } = spec.from;
  const raw: P2[] = [];
  for (let lap = 0; lap < (spec.laps ?? 1); lap++) for (const to of spec.via) {
    const way = findWay(net, at, to);
    if (!way) continue;
    // the first point is wherever they set off from; the lane is what counts
    const run = way.line.slice(1);
    raw.push(...run);
    const n = run.length;
    if (n > 1) at = { ...run[n - 1], h: Math.atan2(run[n - 2].x - run[n - 1].x, run[n - 2].z - run[n - 1].z) };
  }
  const lane = resample(raw.filter((p, i) => !i || gap(p, raw[i - 1]) > 0.05), step);
  const n = lane.length;
  const side = lane.map((_, i) => {
    const a = lane[Math.max(0, i - 1)], b = lane[Math.min(n - 1, i + 1)], L = gap(a, b) || 1;
    // to the right of the way it runs
    return { x: -(b.z - a.z) / L, z: (b.x - a.x) / L };
  });
  // a thread pulled tight inside the road is the line a racer takes
  const room = roomBy(net, lane);
  const off = lane.map(() => 0);
  const p = lane.map((q) => ({ ...q }));
  for (let round = 0; round < 260; round++) for (let i = 1; i < n - 1; i++) {
    const w = Math.min(6, i, n - 1 - i);
    const mx = (p[i - w].x + p[i + w].x) / 2 - p[i].x, mz = (p[i - w].z + p[i + w].z) / 2 - p[i].z;
    off[i] = Math.max(-room[i].left, Math.min(room[i].right, off[i] + (mx * side[i].x + mz * side[i].z) * 0.35));
    p[i].x = lane[i].x + side[i].x * off[i];
    p[i].z = lane[i].z + side[i].z * off[i];
  }
  // where there is width to use, a springy strip and not a thread: from the outside in, and out again
  const broad = lane.map((_, i) => i).filter((i) => i > 1 && i < n - 2 && room[i].left > LEFT + 0.5);
  if (broad.length) for (const [w, rounds] of [[12, 500], [6, 500], [3, 400]]) {
    const at = (i: number) => p[Math.max(0, Math.min(n - 1, i))];
    const dx = lane.map(() => 0), dz = lane.map(() => 0);
    const put = (d: number[], i: number) => d[Math.max(0, Math.min(n - 1, i))];
    for (let round = 0; round < rounds; round++) {
      for (let i = 0; i < n; i++) { dx[i] = at(i - w).x + at(i + w).x - 2 * p[i].x; dz[i] = at(i - w).z + at(i + w).z - 2 * p[i].z; }
      for (const i of broad) {
        const gx = put(dx, i - w) + put(dx, i + w) - 2 * dx[i], gz = put(dz, i - w) + put(dz, i + w) - 2 * dz[i];
        off[i] = Math.max(-room[i].left, Math.min(room[i].right, off[i] - (gx * side[i].x + gz * side[i].z) * 0.11));
        p[i].x = lane[i].x + side[i].x * off[i];
        p[i].z = lane[i].z + side[i].z * off[i];
      }
    }
  }
  // take out what kinks are left
  for (let round = 0; round < 6; round++) for (let i = 1; i < n - 1; i++) { p[i].x = (p[i - 1].x + p[i].x * 2 + p[i + 1].x) / 4; p[i].z = (p[i - 1].z + p[i].z * 2 + p[i + 1].z) / 4; }
  const line = resample(p, step);
  // the line is a little shorter than the lane, so the two are matched up as they go
  let near = 0;
  const beside = line.map((q) => {
    for (let i = near; i < Math.min(n, near + 12); i++) if (gap(p[i], q) < gap(p[near], q)) near = i;
    const { left, right } = room[near];
    return left > LEFT ? { lo: Math.min(-0.6, -left - off[near]), hi: Math.max(0.6, right - off[near]) } : STREET;
  });
  const marks: Mark[] = line.map((q, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]; return { ...q, h: Math.atan2(a.x - b.x, a.z - b.z), k: 0, ...beside[i] }; });
  marks.forEach((m, i) => { const a = marks[Math.max(0, i - 2)], b = marks[Math.min(marks.length - 1, i + 2)]; m.k = swing(a.h, b.h) / (4 * step); });
  const bends: Course['bends'] = [];
  for (let i = 0; i < marks.length; i++) {
    if (Math.abs(marks[i].k) < 0.022) continue;
    let j = i, turn = 0, most = 0;
    while (j < marks.length && marks[j].k * marks[i].k > 0 && Math.abs(marks[j].k) > 0.012) { turn += marks[j].k * step; most = Math.max(most, Math.abs(marks[j].k)); j++; }
    if (Math.abs(turn) > 0.5) bends.push({ s: i * step, left: turn > 0, sharp: Math.abs(turn) > 1.9 || most > 0.09 });
    i = Math.max(i, j);
  }
  return { ...spec, marks, step, len: (marks.length - 1) * step, bends };
}

/** The place `s` metres along, `side` metres to the right of the line. */
export function placeOn(c: Course, s: number, side = 0): Mark {
  const f = Math.max(0, Math.min(c.marks.length - 1.001, s / c.step));
  const i = Math.floor(f), t = f - i, a = c.marks[i], b = c.marks[i + 1];
  const h = a.h + swing(a.h, b.h) * t;
  return { x: a.x + (b.x - a.x) * t + Math.cos(h) * side, z: a.z + (b.z - a.z) * t - Math.sin(h) * side, h, k: a.k + (b.k - a.k) * t, lo: a.lo + (b.lo - a.lo) * t, hi: a.hi + (b.hi - a.hi) * t };
}

/** How far along someone at `p` is, looking only near where they were, and how far off the line. */
export function findOn(c: Course, p: P2, near: number, back = 24, ahead = 60): { s: number; off: number; side: number } {
  near = Math.min(near, c.len);
  let best = Math.max(0, Math.round(near / c.step)), off = Infinity;
  for (let i = Math.max(0, Math.floor((near - back) / c.step)); i <= Math.min(c.marks.length - 1, Math.ceil((near + ahead) / c.step)); i++) {
    const d = gap(c.marks[i], p);
    if (d < off) { off = d; best = i; }
  }
  const m = c.marks[best];
  const dx = p.x - m.x, dz = p.z - m.z;
  return { s: best * c.step - (dx * Math.sin(m.h) + dz * Math.cos(m.h)), off, side: dx * Math.cos(m.h) - dz * Math.sin(m.h) };
}
