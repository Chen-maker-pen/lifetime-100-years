import type { P2 } from '../trip/layout';
import type { Lane, RoadNet, Track } from './roads';

// The way by road from here to there, for the guide line on the map: the
// quickest run of lanes and turns over whatever roads the net holds.

export interface Way {
  /** From the vehicle to the door, along the right-hand lanes. */
  line: P2[];
  /** Metres still to drive. */
  length: number;
  /** Where to pull up: the roadside nearest the place. */
  stop: P2;
  /** The next junction where the way does not go straight on, or facing the wrong way now. */
  turn: { in: number; to: 'left' | 'right' | 'back' } | null;
}

const gap = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);
const swing = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Turning round in the road costs this many metres of driving. */
const TURN_ROUND = 30;

/** The nearest point of every lane that passes close by. */
function lanesBy(net: RoadNet, p: P2) {
  const all = net.lanes.map((lane) => {
    let i = 0;
    let d = Infinity;
    lane.pts.forEach((q, k) => { const g = gap(q, p); if (g < d) { d = g; i = k; } });
    return { lane, i, d };
  });
  const least = Math.min(...all.map((q) => q.d));
  return all.filter((q) => q.d < least + 5);
}

export function findWay(net: RoadNet, from: P2 & { h?: number }, to: P2): Way | null {
  const goals = new Map(lanesBy(net, to).map((g) => [g.lane, g]));
  if (!goals.size) return null;
  interface Step { lane: Lane; at: number; cost: number; back: Step | null; via: Track | null; round: boolean; }
  const open: Step[] = lanesBy(net, from).map(({ lane, i, d }) => {
    const round = from.h !== undefined && Math.abs(swing(from.h, lane.pts[i].h)) > 1.9;
    return { lane, at: i, cost: d + (round ? TURN_ROUND : 0), back: null, via: null, round };
  });
  const done = new Set<Lane>();
  let best: { step: Step; cost: number } | null = null;
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (open[i].cost < open[k].cost) k = i;
    const s = open.splice(k, 1)[0];
    if (best && s.cost >= best.cost) break;
    const g = goals.get(s.lane);
    if (g && g.i >= s.at) {
      const cost = s.cost + (g.i - s.at) * s.lane.step + g.d;
      if (!best || cost < best.cost) best = { step: s, cost };
    }
    // a lane first joined part of the way along may still be needed from its start
    if (s.at === 0) { if (done.has(s.lane)) continue; done.add(s.lane); }
    const end = s.cost + s.lane.len - s.at * s.lane.step;
    for (const t of s.lane.turns) if (!done.has(t.out)) open.push({ lane: t.out, at: 0, cost: end + t.track.len, back: s, via: t.track, round: false });
  }
  if (!best) return null;

  const steps: Step[] = [];
  for (let s: Step | null = best.step; s; s = s.back) steps.unshift(s);
  const goal = goals.get(best.step.lane)!;
  const line: P2[] = [{ x: from.x, z: from.z }];
  let turn: Way['turn'] = steps[0].round ? { in: 0, to: 'back' } : null;
  let length = 0;
  const add = (q: P2) => { length += gap(line[line.length - 1], q); line.push({ x: q.x, z: q.z }); };
  for (const s of steps) {
    if (s.via) {
      const a = s.back!.lane.pts;
      const bend = swing(a[a.length - 1].h, s.lane.pts[0].h);
      if (!turn && Math.abs(bend) > 0.6) turn = { in: length, to: Math.abs(bend) > 2.3 ? 'back' : bend > 0 ? 'left' : 'right' };
      s.via.pts.forEach(add);
    }
    s.lane.pts.slice(s.at, (s === best.step ? goal.i : s.lane.pts.length - 1) + 1).forEach(add);
  }
  const stop = { ...line[line.length - 1] };
  return { line, length, stop, turn };
}
