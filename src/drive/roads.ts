import { BOULEVARD_END, NEW_ROADS, onCauseway } from '../mandalay/places';
import { LINK_END, STRAND_SOUTH } from '../mandalay/riverside';
import { BANK_Y, BRIDGE, BUS_ROUTE, dist, groundHeight, STREETS, type P2, type P3 } from '../trip/layout';

// The road network drivers use, worked out from the town's streets and the
// bus road: junctions where they meet, a lane each way, and a smooth turn
// from every lane into every other. No three.js here.

export interface Point { x: number; z: number; y: number; h: number; pitch: number; /** Fastest comfortable speed here. */ v: number; }

/** A line to drive along: a lane, or a turn across a junction. */
export interface Track {
  pts: Point[]; step: number; len: number;
  lane: Lane | null;
}
export interface Lane extends Track {
  id: number;
  from: Junction; to: Junction;
  /** Speed drivers aim for, and how far from the middle of the road the lane runs. */
  limit: number; off: number; width: number;
  country: boolean;
  turns: Turn[];
}
export interface Turn { track: Track; out: Lane; }
export interface Junction {
  x: number; z: number; r: number;
  ins: Lane[]; outs: Lane[]; roads: number;
}

const STEP = 2;
/** From this width a road has room for long sweeping turns, and its lanes run in the middle of each half. */
const WIDE = 12;

/** Resamples a polyline evenly, with heading, slope and comfortable speed at every point. */
function track(line: P3[], limit: number, lane: Lane | null): Track {
  let L = 0;
  const run = [0];
  for (let i = 1; i < line.length; i++) run.push(L += dist(line[i - 1], line[i]));
  const n = Math.max(2, Math.ceil(L / STEP));
  const step = L / n;
  const pts: Point[] = [];
  let k = 1;
  for (let i = 0; i <= n; i++) {
    const s = Math.min(L, i * step);
    while (k < line.length - 1 && run[k] < s) k++;
    const t = (s - run[k - 1]) / (run[k] - run[k - 1] || 1);
    const a = line[k - 1];
    const b = line[k];
    pts.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, h: 0, pitch: 0, v: limit });
  }
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n, i + 1)];
    p.h = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    p.pitch = Math.atan2(b.y - a.y, dist(a, b) || 1);
  });
  for (let i = 1; i < n; i++) {
    const bend = Math.abs(Math.atan2(Math.sin(pts[i + 1].h - pts[i - 1].h), Math.cos(pts[i + 1].h - pts[i - 1].h))) / (2 * step);
    pts[i].v = Math.min(limit, Math.max(2.6, Math.sqrt(2.4 / Math.max(bend, 1e-4))));
  }
  return { pts, step, len: L, lane };
}

const roadY = (x: number, z: number) => (Math.abs(z - BRIDGE.z) < 5 && x > BRIDGE.x0 && x < BRIDGE.x1 ? BRIDGE.y : onCauseway(x, z) ? BANK_Y + 0.08 : groundHeight(x, z)) + 0.07;

/** The riverside market's stalls stand across this lane: people on foot only. */
const onFoot = (s: { a: P2; b: P2 }) => s.a.x === 86 && s.b.x === 86;
/** Palace Boulevard runs on to the road round the moat. */
const DRIVEN = STREETS.filter((s) => !onFoot(s)).map((s) => (s.a.x === BOULEVARD_END.x && s.b.x === BOULEVARD_END.x && s.b.z < -90 ? { ...s, b: BOULEVARD_END } : s));

export interface RoadNet { lanes: Lane[]; junctions: Junction[]; }

export function buildRoads(): RoadNet {
  const junctions: Junction[] = [];
  const lanes: Lane[] = [];
  const at = (p: P2) => {
    let j = junctions.find((q) => dist(q, p) < 3);
    if (!j) junctions.push(j = { x: p.x, z: p.z, r: 0, ins: [], outs: [], roads: 0 });
    return j;
  };
  // the bus road joins the station road just short of the bus station
  const join = { x: 142, z: 54 };
  const country = [...BUS_ROUTE.slice(0, -1), join];

  // cut every street wherever another one ends on it or crosses it
  const roads: { line: P2[]; w: number; limit: number; country: boolean }[] = [];
  const ends = [...DRIVEN.flatMap((s) => [s.a, s.b]), join];
  for (const s of DRIVEN) {
    const L = dist(s.a, s.b);
    const ux = (s.b.x - s.a.x) / L;
    const uz = (s.b.z - s.a.z) / L;
    const cuts = [0, L];
    for (const e of ends) {
      const t = (e.x - s.a.x) * ux + (e.z - s.a.z) * uz;
      if (t > 3 && t < L - 3 && Math.abs((e.x - s.a.x) * uz - (e.z - s.a.z) * ux) < 1.5) cuts.push(t);
    }
    for (const o of DRIVEN) {
      const vx = o.b.x - o.a.x;
      const vz = o.b.z - o.a.z;
      const D = ux * vz - uz * vx;
      if (o === s || Math.abs(D) < 1e-6) continue;
      const t = ((o.a.x - s.a.x) * vz - (o.a.z - s.a.z) * vx) / D;
      const u = ((o.a.x - s.a.x) * uz - (o.a.z - s.a.z) * ux) / D;
      if (t > 3 && t < L - 3 && u > 0 && u < 1) cuts.push(t);
    }
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      if (cuts[i] - cuts[i - 1] < 3) { cuts.splice(i--, 1); continue; }
      const p = (t: number) => ({ x: s.a.x + ux * t, z: s.a.z + uz * t });
      roads.push({ line: [p(cuts[i - 1]), p(cuts[i])], w: s.w, limit: s.w >= 9 ? 9.5 : 7.5, country: false });
    }
  }
  // cut where Strand Road and the way across to it come in
  for (let i = 1, from = 0; i < country.length; i++) {
    const p = country[i];
    if (i < country.length - 1 && ![STRAND_SOUTH, LINK_END].some((q) => q.x === p.x && q.z === p.z)) continue;
    roads.push({ line: country.slice(from, i + 1), w: 7, limit: 15, country: true });
    from = i;
  }
  roads.push(...NEW_ROADS);

  for (const r of roads) for (const p of [r.line[0], r.line[r.line.length - 1]]) {
    const j = at(p);
    j.roads++;
    j.r = Math.max(j.r, r.w / 2 + (r.w >= WIDE ? 6 : 2.2));
  }
  for (const j of junctions) {
    if (j.roads === 1) j.r = 4.5;
    if (dist(j, join) < 3) j.r = 11; // the bus road comes in at a shallow angle
  }

  for (const r of roads) {
    // smooth the corners of the bus road, so that nobody steers in jerks
    let line = r.line;
    if (r.country) for (let k = 0; k < 2; k++) line = line.flatMap((p, i) => {
      const a = line[i - 1];
      const b = line[i + 1];
      if (!a || !b) return [p];
      const cut = (q: P2) => { const t = Math.min(0.25, 14 / dist(p, q)); return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }; };
      return [cut(a), cut(b)];
    });
    const off = r.w >= WIDE ? r.w / 4 : Math.min(1.8, r.w * 0.25);
    for (const dir of [1, -1]) {
      const pts = dir > 0 ? line : [...line].reverse();
      const from = at(pts[0]);
      const to = at(pts[pts.length - 1]);
      const mid = track(pts.map((p) => ({ ...p, y: 0 })), r.limit, null);
      // a short street keeps some lane of its own beside a wide crossing
      const back = (j: Junction) => Math.ceil(Math.min(j.r, Math.max(11, mid.len * 0.4)) / mid.step);
      const a = back(from);
      const b = mid.pts.length - 1 - back(to);
      if (b - a < 2) continue;
      const side = mid.pts.slice(a, b + 1).map((p) => {
        const x = p.x + Math.cos(p.h) * off;
        const z = p.z - Math.sin(p.h) * off;
        return { x, z, y: roadY(x, z) };
      });
      const lane = { ...track(side, r.limit, null), id: lanes.length, from, to, limit: r.limit, off, width: r.w, country: r.country, turns: [] } as Lane;
      lane.lane = lane;
      lanes.push(lane);
      from.outs.push(lane);
      to.ins.push(lane);
    }
  }

  for (const j of junctions) for (const i of j.ins) {
    const a = i.pts[i.pts.length - 1];
    const all = j.outs.map((o) => {
      const b = o.pts[0];
      return { o, b, turn: Math.abs(Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h))) };
    });
    // straight back only where there is no other way
    const ahead = all.filter((q) => q.turn < 2.3);
    for (const { o, b, turn } of ahead.length ? ahead : all) {
      const d = dist(a, b);
      const k = turn > 2.3 ? Math.max(5.2, d) : d * (turn > 0.5 ? 0.5 : 0.36);
      const line: P3[] = [];
      for (let n = 0; n <= 14; n++) {
        const t = n / 14;
        const u = 1 - t;
        const [c0, c1, c2, c3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        const x = c0 * a.x + c1 * (a.x - Math.sin(a.h) * k) + c2 * (b.x + Math.sin(b.h) * k) + c3 * b.x;
        const z = c0 * a.z + c1 * (a.z - Math.cos(a.h) * k) + c2 * (b.z + Math.cos(b.h) * k) + c3 * b.z;
        line.push({ x, z, y: roadY(x, z) });
      }
      i.turns.push({ out: o, track: track(line, Math.min(i.limit, o.limit, turn > 0.5 && !(i.width >= WIDE && o.width >= WIDE) ? 5 : 9), null) });
    }
  }
  return { lanes, junctions };
}

/** Position on a track at distance s, shifted to the right by `side`. */
export function trackAt(t: Track, s: number, side: number, out: Point) {
  const f = Math.max(0, Math.min(t.pts.length - 1.0001, s / t.step));
  const i = Math.floor(f);
  const k = f - i;
  const a = t.pts[i];
  const b = t.pts[i + 1];
  out.h = a.h + Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)) * k;
  out.x = a.x + (b.x - a.x) * k + Math.cos(out.h) * side;
  out.z = a.z + (b.z - a.z) * k - Math.sin(out.h) * side;
  out.y = a.y + (b.y - a.y) * k;
  out.pitch = a.pitch + (b.pitch - a.pitch) * k;
  out.v = Math.min(a.v, b.v);
  return out;
}

