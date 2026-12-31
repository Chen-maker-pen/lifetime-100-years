import type { Lead, Spec } from './handling';
import type { Lane, Point, RoadNet, Track } from './roads';

// A feel for the road under a fast vehicle: which way it runs on from here,
// and which branch the wheel is being held towards at the next junction. From
// that comes how sharply to turn so as to stay between the edges, and how much
// speed the bends ahead will bear. Slow driving gets no help and needs none.

/** Guided from this speed up, and until it has dropped to this again, m/s. */
const FROM = 9;
const UNTIL = 6;
/** How long the wheel is held one way before it means the next side road and not just another part of this one, s. */
const MEANT = 0.35;

interface Spot { track: Track; lane: Lane | null; /** For a turn, the lane it leads into. */ out: Lane | null; i: number; }

const swing = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** A way laid out beforehand, such as a race's: points two metres apart, with the room to the left (below 0) and right of each. */
export interface Laid { pts: { x: number; z: number; h: number; lo: number; hi: number }[]; /** How many metres along it they have got. */ at(): number; }

export class RoadSense {
  /** Followed instead of the roads while there is one: nobody in a race means to turn off into a side street. */
  laid: Laid | null = null;

  private grid = new Map<string, Spot[]>();
  private on: Spot | null = null;
  private held = 0;
  private was = 0;
  private active = false;

  constructor(net: RoadNet) {
    const put = (track: Track, lane: Lane | null, out: Lane | null) => track.pts.forEach((p, i) => {
      const key = `${Math.floor(p.x / 10)},${Math.floor(p.z / 10)}`;
      const list = this.grid.get(key);
      if (list) list.push({ track, lane, out, i }); else this.grid.set(key, [{ track, lane, out, i }]);
    });
    for (const l of net.lanes) { put(l, l, null); for (const t of l.turns) put(t.track, null, t.out); }
  }

  reset() { this.on = null; this.held = this.was = 0; this.active = false; }

  /** How far (x, z) is to the right of the line at `p`. */
  private side(p: { x: number; z: number; h: number }, x: number, z: number) { return (x - p.x) * Math.cos(p.h) - (z - p.z) * Math.sin(p.h); }

  private find(x: number, z: number, course: number): Spot | null {
    let best: Spot | null = null;
    let least = 7;
    const cx = Math.floor(x / 10), cz = Math.floor(z / 10);
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const s of this.grid.get(`${cx + i},${cz + k}`) ?? []) {
      const p = s.track.pts[s.i];
      const bend = Math.abs(swing(p.h, course));
      if (bend > 1) continue;
      const score = Math.hypot(p.x - x, p.z - z) + bend * 4 + (s.lane ? 0 : 0.8);
      if (score < least) { least = score; best = s; }
    }
    return best && { ...best };
  }

  /** Where to go at the end of this lane: the way the wheel is held, or straight on. */
  private next(lane: Lane, turn: number, near: boolean) {
    if (!lane.turns.length) return null;
    const h = lane.pts[lane.pts.length - 1].h;
    const all = lane.turns.map((t) => ({ t, bend: swing(h, t.out.pts[0].h) }));
    if (all.length === 1) return Math.abs(all[0].bend) < 2.3 ? all[0].t : null;
    if (turn && near) {
      const way = all.filter((q) => q.bend * turn > 0.4 && Math.abs(q.bend) < 2.3).sort((a, b) => Math.abs(Math.abs(a.bend) - 1.5) - Math.abs(Math.abs(b.bend) - 1.5))[0];
      if (way) return way.t;
    }
    const on = all.sort((a, b) => Math.abs(a.bend) - Math.abs(b.bend))[0];
    return Math.abs(on.bend) < 0.75 ? on.t : null;
  }

  /** `course` is the way it is moving, which in a drift is not where the nose points. */
  read(b: { x: number; z: number; v: number; drift: number }, course: number, speed: number, turn: number, s: Spec, dt: number): Lead | null {
    this.held = turn && turn === this.was ? this.held + dt : 0;
    this.was = turn;
    if (!s.loose || b.v < (this.active ? UNTIL : FROM)) { this.on = null; this.active = false; return null; }
    if (this.laid) {
      const { pts, at } = this.laid;
      let i = Math.max(0, Math.min(pts.length - 2, Math.round(at() / 2)));
      const gap = (k: number) => Math.hypot(pts[k].x - b.x, pts[k].z - b.z);
      while (i < pts.length - 2 && gap(i + 1) <= gap(i)) i++;
      const p = pts[i], side = this.side(p, b.x, b.z);
      this.active = side > p.lo - 3 && side < p.hi + 3 && gap(i) < Math.abs(side) + 4 && Math.abs(swing(p.h, course)) < 1.25;
      return this.active ? this.steer(b, course, speed, turn, s, pts.slice(i, i + 60), p.lo, p.hi) : null;
    }
    // where on the line it has got to
    let on = this.on;
    if (on) {
      const { pts } = on.track;
      const gap = (i: number) => Math.hypot(pts[i].x - b.x, pts[i].z - b.z);
      let i = on.i;
      while (i < pts.length - 1 && gap(i + 1) <= gap(i)) i++;
      on.i = i;
      const p = pts[i];
      if (gap(i) > 7.5 || Math.abs(swing(p.h, course)) > 1.25) on = null;
      else if (i === pts.length - 1) {
        const go = on.lane ? this.next(on.lane, turn, true) : null;
        on = go ? { track: go.track, lane: null, out: go.out, i: 0 } : on.out ? { track: on.out, lane: on.out, out: null, i: 0 } : null;
      }
    }
    on ??= this.find(b.x, b.z, course);
    this.on = on;
    this.active = !!on;
    if (!on) return null;

    // the line ahead, over the junction and beyond
    const line: Point[] = on.track.pts.slice(on.i);
    const brake = s.brake * 1.1;
    const reach = (speed * speed - 80) / (2 * brake) + speed * 0.25 + 6;
    let lane = on.lane;
    if (on.out) { line.push(...on.out.pts); lane = on.out; }
    for (let k = 0; lane && line.length < 45 && k < 4; k++) {
      const left = line.length * 2;
      // leaning into a bend of this road is not asking for a side road
      const last = lane.pts.length - 1;
      const bending = swing(lane.pts[Math.max(0, last - 5)].h, lane.pts[last].h) * turn > 0.12;
      const go = this.next(lane, turn, k === 0 && lane === on.lane && left < reach && (left < speed * 0.5 || (this.held > MEANT && !bending)));
      if (!go) break;
      line.push(...go.track.pts.slice(1), ...go.out.pts.slice(1));
      lane = go.out;
    }

    const road = on.lane;
    const spare = s.hw + 0.3;
    return this.steer(b, course, speed, turn, s, line, road ? -(road.width / 2 + road.off) + spare : -2.4, road ? road.width / 2 - road.off - spare : 0.4);
  }

  /** How to turn so as to run along `line`, staying between `lo` and `hi` to the side of it. */
  private steer(b: { x: number; z: number; drift: number }, course: number, speed: number, turn: number, s: Spec, line: { x: number; z: number; h: number }[], lo: number, hi: number): Lead | null {
    const brake = s.brake * 1.1;
    // how fast the bends ahead can be taken with the tail out
    const bear = s.corner * 1.5;
    let cap = Infinity;
    for (let i = 0; i + 3 < line.length && i < 42; i++) {
      const run = Math.hypot(line[i + 3].x - line[i].x, line[i + 3].z - line[i].z) || 1;
      const k = Math.abs(swing(line[i].h, line[i + 3].h)) / run;
      if (k > 0.004) cap = Math.min(cap, Math.sqrt(bear / k + 2 * brake * Math.max(0, i * 2 - 2)));
    }

    // between the edges, with room for the tail when it hangs out
    const p = line[0];
    const side = this.side(p, b.x, b.z);
    const tail = b.drift * 0.7;
    // in a bend the wheel is for the bend: only a little of the road's width goes to its inside, or the car would cut the corner over the pavement
    const ahead = line[Math.min(line.length - 1, Math.ceil(speed * 0.45))];
    const inside = swing(p.h, ahead.h) * turn > 0.15 ? 0.3 : 1;
    const right = (hi - tail) * (turn < 0 ? inside : 1);
    const left = (lo + tail) * (turn > 0 ? inside : 1);
    let to = clamp(side, Math.min(left, 0), Math.max(right, 0));
    if (turn) to = turn > 0 ? Math.max(Math.min(left, 0), to - speed * 0.14) : Math.min(Math.max(right, 0), to + speed * 0.14);
    // steer for a place on the line a little way on
    const look = clamp(speed * 0.36, 3.6, 13);
    let i = 1;
    while (i < line.length - 1 && Math.hypot(line[i].x - b.x, line[i].z - b.z) < look) i++;
    const q = line[Math.min(i, line.length - 1)];
    const dx = q.x + Math.cos(q.h) * to - b.x;
    const dz = q.z - Math.sin(q.h) * to - b.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.5) return null;
    const off = swing(course, Math.atan2(-dx, -dz));
    if (Math.abs(off) > 1.5) return null;
    return { k: 2 * Math.sin(off) / d, cap, bend: swing(p.h, q.h) };
  }
}
