import type { P2 } from '../open/homefield';
import type { Resident, Spot } from '../open/residents';

// What people do at each hour of the day. Pure rules, no three.js.
//
// Villagers rise with the light and stand at their gates for the monks, work
// or trade through the morning, rest at home in the heat, meet at the tea
// stall towards evening and are indoors by ten.

/** Where someone is: one of the village's places, or 'in' for indoors. */
export type Place = Spot | 'in' | 'called';

type Plan = [from: number, place: Place][];

const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/** The gate of their own house. */
export const ownGate = (r: Resident): Spot => (r.spot.startsWith('yard') ? r.spot : `yard${8 + hash(r.id) % 9}`);

export function planFor(r: Resident): Plan {
  const gate = ownGate(r);
  const lane: Spot = r.spot.startsWith('walk') ? r.spot : `walk${hash(r.id) % 2}`;
  if (r.spot === 'keeper') return [[0, 'in'], [5, 'keeper'], [20.5, 'in']];
  if (r.spot === 'tea' || r.spot === 'tea2') return [[0, 'in'], [5.2, gate], [7, r.spot], [10.5, lane], [12, 'in'], [14, r.spot], [19.5, gate], [21, 'in']];
  if (r.spot === 'well') return [[0, 'in'], [5.2, gate], [6.5, 'well'], [10.5, gate], [12, 'in'], [14.5, 'well'], [18, gate], [20.5, 'in']];
  if (r.spot === 'pagoda') return [[0, 'in'], [5.2, gate], [7, 'pagoda'], [11.5, 'in'], [13.5, 'pagoda'], [19.5, 'in']];
  if (r.spot === 'green') return [[0, 'in'], [5.2, gate], [8, 'green'], [16.5, lane], [18.5, gate], [21, 'in']];
  if (r.spot === 'stop') return [[0, 'in'], [6, 'stop'], [18.5, 'in']];
  if (r.spot.startsWith('walk')) return [[0, 'in'], [5.2, gate], [7, lane], [12, 'tea2'], [13.5, lane], [18.5, gate], [20.5, 'in']];
  return [[0, 'in'], [5.2, gate], [9, lane], [10.5, gate], [12.5, 'in'], [14, gate], [21, 'in']];
}

export function placeAt(plan: Plan, hour: number): Place {
  let at: Place = plan[0][1];
  for (const [from, place] of plan) if (hour >= from) at = place;
  return at;
}

/** When they are next out of doors, as a whole hour. */
export function backAt(plan: Plan, hour: number) {
  for (let h = 0; h < 24; h += 0.5) if (placeAt(plan, (hour + h) % 24) !== 'in') return (hour + h) % 24;
  return hour;
}

/** A value that follows straight lines between [hour, value] points. */
function curve(points: [number, number][], h: number) {
  for (let i = 1; i < points.length; i++) {
    const [h0, v0] = points[i - 1];
    const [h1, v1] = points[i];
    if (h <= h1) return v0 + (v1 - v0) * (h - h0) / (h1 - h0);
  }
  return points[points.length - 1][1];
}

/** How full the riverside market is, 0 to 1. Traders come before light; the crowd peaks after sunrise. */
export const marketTraders = (h: number) => curve([[0, 0], [4, 0], [5.8, 1], [16.5, 1], [18.5, 0], [24, 0]], h);
export const marketShoppers = (h: number) => curve([[0, 0], [5, 0], [6.5, 0.7], [7.5, 1], [9.5, 1], [12, 0.4], [14.5, 0.3], [16, 0.6], [18, 0], [24, 0]], h);
/** People on the pavements in town, and on village lanes. */
export const streetLife = (h: number) => curve([[0, 0.04], [4.5, 0.05], [6, 0.5], [8, 1], [11, 0.75], [13, 0.5], [16, 0.9], [19, 1], [21, 0.5], [23, 0.1], [24, 0.04]], h);
export const laneLife = (h: number) => curve([[0, 0], [5, 0], [6, 0.6], [8, 1], [11, 0.4], [13, 0.2], [16, 0.9], [18, 1], [20, 0.2], [21, 0], [24, 0]], h);

/** The alms round: from first light until the monks turn back to the monastery. */
export const ALMS = { from: 5.2, to: 7.4 };

// ---------------------------------------------------------------------------

/** Footpaths joined into one net, for walking from one place in a village to another. */
export class LaneNet {
  private nodes: P2[] = [];
  private links: [number, number][][] = [];

  constructor(lanes: P2[][]) {
    const join = (a: number, b: number) => {
      const d = Math.hypot(this.nodes[a].x - this.nodes[b].x, this.nodes[a].z - this.nodes[b].z);
      this.links[a].push([b, d]);
      this.links[b].push([a, d]);
    };
    for (const lane of lanes) {
      const first = this.nodes.length;
      for (let i = 1; i < lane.length; i++) {
        const a = lane[i - 1];
        const b = lane[i];
        const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 4));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          const at = this.nodes.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }) - 1;
          this.links.push([]);
          if (at > first) join(at - 1, at);
          for (let j = 0; j < first; j++) if (Math.hypot(this.nodes[j].x - this.nodes[at].x, this.nodes[j].z - this.nodes[at].z) < 4.5) join(j, at);
        }
      }
    }
  }

  private nearest(p: P2) {
    let best = 0;
    this.nodes.forEach((n, i) => { if (Math.hypot(n.x - p.x, n.z - p.z) < Math.hypot(this.nodes[best].x - p.x, this.nodes[best].z - p.z)) best = i; });
    return best;
  }

  /** The way along the lanes from a to b, both ends included. */
  route(a: P2, b: P2): P2[] {
    if (!this.nodes.length || Math.hypot(a.x - b.x, a.z - b.z) < 6) return [a, b];
    const from = this.nearest(a);
    const to = this.nearest(b);
    const cost = this.nodes.map(() => Infinity);
    const back = this.nodes.map(() => -1);
    const open = new Set([from]);
    cost[from] = 0;
    while (open.size) {
      let at = -1;
      for (const i of open) if (at < 0 || cost[i] < cost[at]) at = i;
      open.delete(at);
      if (at === to) break;
      for (const [n, d] of this.links[at]) if (cost[at] + d < cost[n]) { cost[n] = cost[at] + d; back[n] = at; open.add(n); }
    }
    if (cost[to] === Infinity) return [a, b];
    const path: P2[] = [b];
    for (let i = to; i >= 0; i = back[i]) path.unshift(this.nodes[i]);
    path.unshift(a);
    return path;
  }
}
