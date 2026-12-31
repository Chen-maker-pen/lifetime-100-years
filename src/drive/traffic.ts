import type { Kind } from './machine';
import { trackAt, type Junction, type Lane, type Point, type RoadNet, type Track, type Turn } from './roads';

// Drivers. Each follows its lane, keeps its distance, slows for bends, takes
// turns at junctions, pulls round slow or parked things when the other lane is
// clear, brakes for whoever is in the way, and leans on the horn if that is
// the player. Only the stretch of road round the player is ever populated.
// No three.js here either.

export interface Obstacle { x: number; z: number; r: number; /** Its velocity, if it moves. */ vx?: number; vz?: number; /** The player, on foot or driving, or something of theirs. */ player?: boolean; /** One of the drivers. */ driver?: boolean; }

export interface Driver {
  id: number;
  kind: Kind; color: string;
  half: number; wide: number;
  track: Track; lane: Lane; s: number; next: Turn;
  /** On a turn: the lane it leads to. */
  turning: Turn | null;
  v: number; want: number; pace: number;
  /** Sideways from the lane, right positive, and where it is heading. */
  side: number; aim: number; home: number;
  at: Point; vx: number; vz: number;
  braking: boolean; think: number;
  /** At a junction, with a clear way through and out of it. */
  ready: boolean;
  /** Seconds since it last got going properly. */
  idle: number;
  /** Seconds stuck, seconds until it may honk again, seconds to sit after a bump. */
  stuck: number; hush: number; stunned: number; ghost: number;
  woman: boolean; pillion: boolean; look: number;
}

export interface Horn { x: number; z: number; kind: Kind; byPlayer: boolean; /** 1 next to the player, 0 out of earshot. */ level: number; }

/** Half length and half width. */
const SIZE: Record<Kind, [number, number]> = { moto: [0.95, 0.36], trishaw: [1.0, 0.75], car: [2.15, 0.88], sedan: [2.36, 0.91], hatch: [2.02, 0.88], suv: [2.31, 0.94], pickup: [2.46, 0.9], van: [2.45, 0.9], truck: [2.8, 0.98] };
const PACE: Record<Kind, number> = { moto: 1.12, trishaw: 0.46, car: 1, sedan: 1, hatch: 1.02, suv: 1.02, pickup: 0.93, van: 0.95, truck: 0.8 };
const TOWN: [Kind, number][] = [['moto', 0.55], ['car', 0.09], ['sedan', 0.07], ['hatch', 0.05], ['suv', 0.04], ['pickup', 0.09], ['van', 0.05], ['truck', 0.02], ['trishaw', 0.09]];
const COUNTRY: [Kind, number][] = [['moto', 0.44], ['pickup', 0.18], ['car', 0.09], ['truck', 0.12], ['van', 0.08], ['sedan', 0.04], ['suv', 0.05], ['hatch', 0.02]];
const COLORS: Record<Kind, string[]> = {
  moto: ['#a8221c', '#1d3f7a', '#17181a', '#8a1c30', '#d8d8d4', '#1f5a3a', '#c8641e'],
  trishaw: ['#2f7a4a', '#2a5a8a', '#8a2f2a', '#a8742a'],
  car: ['#eceae4', '#eceae4', '#c9ccce', '#8f979c', '#3c4044', '#6a1f22'],
  sedan: ['#eceae4', '#26282b', '#b9bdbf', '#5a6a78', '#7a1f22', '#c9b98a'],
  hatch: ['#eceae4', '#a8221c', '#2a5a8a', '#b9bdbf', '#d8b13a', '#3f6a5a'],
  suv: ['#f0efea', '#17191c', '#8f979c', '#2b3a4e', '#5a2024'],
  pickup: ['#2f5f8a', '#e8e4d8', '#5a6a3a', '#8a2a24', '#c9c4b4'],
  van: ['#eceae4', '#c9ccce', '#d9c89a', '#4a5a66'],
  truck: ['#2a5f9a', '#c9a02a', '#3a7a4a', '#b8442a'],
};

/** How busy the roads are by the clock: quiet nights, the morning market and the ride home. */
export function rush(hour: number) {
  const bump = (at: number, w: number) => Math.exp(-(((hour - at) / w) ** 2));
  return Math.min(1, 0.22 + (hour > 5 && hour < 21 ? 0.38 : 0) + 0.45 * bump(7.5, 1.6) + 0.45 * bump(17, 2));
}

/** The room two of them need to pass: two motorbikes slip by where two cars could not. */
const wheels = (a: Driver, b: Driver) => (a.wide < 0.5 && b.wide < 0.5 ? 1.3 : a.wide < 0.5 || b.wide < 0.5 ? 1.8 : 2.3);

export const MOST = 64;
const NEAR = 105;
const FAR = 240;
const DROP = 290;
/** The ring road is this wide, and most of its width is empty: only a few people go the long way round. */
const QUIET = 16;
const BRAKE = 3.6;

export class Traffic {
  readonly drivers: Driver[] = [];
  /** Things in the road besides the drivers themselves, refreshed by the page each frame. */
  obstacles: Obstacle[] = [];
  /** The roads are closed: everyone has gone home. */
  closed = false;
  hour = 12;
  wet = 0;
  onHorn: (h: Horn) => void = () => {};
  private holding = new Map<Junction, Set<Driver>>();
  private spots: { lane: Lane; s: number; x: number; z: number }[] = [];
  private timer = 0;
  private made = 0;
  private fresh = true;
  private probe: Point = { x: 0, z: 0, y: 0, h: 0, pitch: 0, v: 0 };
  private close: Obstacle[] = [];
  private px = 0;
  private pz = 0;

  constructor(readonly net: RoadNet, private rnd: () => number = Math.random) {
    // few cars on the side roads that go nowhere else: up Mandalay Hill, down to the lake
    for (const lane of net.lanes) for (let s = 3; s < lane.len - 6; s += lane.country && lane.limit < 10 ? 30 : 5) {
      const p = trackAt(lane, s, 0, this.probe);
      this.spots.push({ lane, s, x: p.x, z: p.z });
    }
  }

  private pick<T>(list: [T, number][]) {
    let k = this.rnd() * list.reduce((a, [, w]) => a + w, 0);
    for (const [v, w] of list) if ((k -= w) <= 0) return v;
    return list[0][0];
  }

  private choose(lane: Lane, kind: Kind): Turn {
    // pedal trishaws stay in town, and most of the town's traffic does too
    const ways = lane.turns.map((t): [Turn, number] => [t, t.out.country ? (kind === 'trishaw' ? 0 : t.out.width >= QUIET ? 0.15 : 0.5) : t.out.width]);
    return ways.some(([, w]) => w > 0) ? this.pick(ways) : lane.turns[0];
  }

  /** Moves the crowd of traffic along with the player. */
  private populate(x: number, z: number) {
    for (let i = this.drivers.length - 1; i >= 0; i--) {
      const d = this.drivers[i];
      const k = Math.hypot(d.at.x - x, d.at.z - z);
      if (k > DROP || (d.idle > 40 && k > 60)) { this.release(d); this.drivers.splice(i, 1); }
    }
    if (this.closed) {
      for (const d of this.drivers.splice(0)) this.release(d);
      this.fresh = true;
      return;
    }
    const near = this.fresh ? 25 : NEAR;
    let road = 0;
    const open: typeof this.spots = [];
    for (const s of this.spots) {
      const k = Math.hypot(s.x - x, s.z - z);
      if (k > FAR) continue;
      road += s.lane.width >= QUIET ? 0.8 : s.lane.country ? 5 * 0.55 : 5;
      if (k > near && (s.lane.width < QUIET || this.rnd() < 0.3)) open.push(s);
    }
    const want = Math.min(MOST, Math.round(road / 30 * rush(this.hour)));
    // tides: at quiet hours cars far away simply are not replaced
    let tries = this.fresh ? want * 6 : 6;
    while (open.length && tries-- > 0 && this.drivers.length < want) {
      const s = open[Math.floor(this.rnd() * open.length)];
      const kind = this.pick(s.lane.country ? COUNTRY : TOWN);
      if (this.drivers.some((d) => Math.hypot(d.at.x - s.x, d.at.z - s.z) < 16)) continue;
      if (this.obstacles.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 14)) continue;
      this.drivers.push(this.make(kind, s.lane, s.s));
    }
    this.fresh = false;
  }

  make(kind: Kind, lane: Lane, s: number): Driver {
    const [half, wide] = SIZE[kind];
    // two wheels keep to the edge, where there is room
    const home = kind === 'moto' || kind === 'trishaw' ? Math.max(0, Math.min(1.35, lane.width / 2 - lane.off - wide - 0.35)) : 0;
    const d: Driver = {
      id: ++this.made, kind, color: COLORS[kind][Math.floor(this.rnd() * COLORS[kind].length)], half, wide, track: lane, lane, s, next: this.choose(lane, kind), turning: null,
      v: lane.limit * PACE[kind] * 0.7, want: 5, pace: PACE[kind] * (0.88 + this.rnd() * 0.24), side: home, aim: home, home,
      at: { x: 0, z: 0, y: 0, h: 0, pitch: 0, v: 0 }, vx: 0, vz: 0, braking: false, ready: false, think: this.rnd() * 0.1, idle: 0, stuck: 0, hush: 1 + this.rnd() * 2, stunned: 0, ghost: 0,
      woman: this.rnd() < 0.4, pillion: this.rnd() < 0.3, look: Math.floor(this.rnd() * 1000),
    };
    trackAt(lane, s, d.side, d.at);
    return d;
  }

  private release(d: Driver) { for (const set of this.holding.values()) set.delete(d); }

  /** The point `ahead` metres further along where this driver is going. */
  private look(d: Driver, ahead: number, side: number) {
    let s = d.s + ahead;
    if (s <= d.track.len) return trackAt(d.track, s, side, this.probe);
    s -= d.track.len;
    if (d.turning) return trackAt(d.turning.out, s, side, this.probe);
    if (s <= d.next.track.len) return trackAt(d.next.track, s, side, this.probe);
    return trackAt(d.next.out, s - d.next.track.len, side, this.probe);
  }

  /** Free road ahead at this sideways position, and whatever ends it. */
  private clear(d: Driver, reach: number, side: number) {
    for (let a = d.half * 0.6; a < reach + d.half; a += 1.3) {
      const p = this.look(d, a, side);
      for (const o of this.close) {
        const need = d.wide + o.r + 0.28;
        const dx = o.x - p.x;
        const dz = o.z - p.z;
        if (dx * dx + dz * dz < need * need) return { gap: Math.max(0, a - d.half - 0.2), o, along: Math.max(0, -(o.vx ?? 0) * Math.sin(p.h) - (o.vz ?? 0) * Math.cos(p.h)) };
      }
    }
    return { gap: reach, o: null, along: 0 };
  }

  private decide(d: Driver, dt: number) {
    const brake = BRAKE * (1 - 0.3 * this.wet);
    const reach = 7 + d.v * 1.5 + d.v * d.v / (2 * brake);
    this.close.length = 0;
    const range = Math.max(reach, 52) + 6;
    for (const o of this.drivers) {
      if (o === d || (d.ghost > 0)) continue;
      const dx = o.at.x - d.at.x;
      const dz = o.at.z - d.at.z;
      if (dx * dx + dz * dz > range * range) continue;
      const n = o.half > 1.2 ? 1 : 0;
      for (let k = -n; k <= n; k++) this.close.push({ x: o.at.x - Math.sin(o.at.h) * k * (o.half - o.wide), z: o.at.z - Math.cos(o.at.h) * k * (o.half - o.wide), r: o.wide, vx: o.vx, vz: o.vz, driver: true });
    }
    for (const o of this.obstacles) {
      // held up for long by something parked: past it at last
      if (d.ghost > 0 && o.r > 0.5 && this.still(o)) continue;
      if (Math.hypot(o.x - d.at.x, o.z - d.at.z) < range) this.close.push(o);
    }
    // what is already alongside is somebody else's to mind
    const fx = -Math.sin(d.at.h);
    const fz = -Math.cos(d.at.h);
    this.close = this.close.filter((o) => (o.x - d.at.x) * fx + (o.z - d.at.z) * fz > d.half * 0.45);

    const cruise = (d.turning ? d.track.pts[0].v : d.lane.limit) * d.pace * (1 - 0.2 * this.wet);
    let want = cruise;
    // bends
    for (let a = 0; a < reach; a += 4) {
      const v = this.look(d, a, 0).v * (d.kind === 'trishaw' ? 0.6 : 1);
      want = Math.min(want, Math.sqrt(v * v + 2 * 1.8 * a));
    }
    // whoever is in the way; go round them if there is room
    let c = this.clear(d, reach, d.aim);
    const safe = (k: { gap: number; along: number }) => Math.sqrt(k.along * k.along * 0.9 + 2 * brake * Math.max(0, k.gap - 1.6));
    const left = d.track.len - d.s;
    const free = !d.turning && left > 24 && d.kind !== 'truck';
    if (free && d.aim > d.home - 0.5 && c.o && c.along < cruise * 0.62 && c.gap > 2.2) {
      const out = -Math.min(2.7, d.lane.off * 1.55);
      const far = Math.min(46, left - 6);
      const other = this.clear(d, far, out);
      if (!other.o && far > c.gap + 12) { d.aim = out; c = this.clear(d, reach, out); }
    } else if (d.aim < d.home - 0.5) {
      const back = this.clear(d, 9, d.home);
      const behind = this.close.some((o) => Math.hypot(o.x - (d.at.x + Math.cos(d.at.h) * (d.home - d.side)), o.z - (d.at.z - Math.sin(d.at.h) * (d.home - d.side))) < d.half + o.r + 0.5);
      if ((!back.o && !behind) || !free) d.aim = d.home;
    }
    if (c.o && c.gap < 14 && this.still(c.o)) { const side = this.around(d, reach, c); if (side !== null) { d.aim = side; c = this.clear(d, reach, side); } }
    want = Math.min(want, safe(c));
    // still moving across: mind what is in front of the bumper now, too
    if (Math.abs(d.side - d.aim) > 0.35) {
      const now = this.clear(d, reach, d.side);
      // edging round something that stands there needs less room than changing lanes
      if (now.o && now.gap < (this.still(now.o) && d.aim > -1.4 ? 0.25 : 1.3)) { d.aim = d.home; want = 0; c = now; }
      else want = Math.min(want, Math.max(now.gap > 2.4 ? 2.2 : 0.8, safe(now)));
    }

    // ended up side by side in one track: whoever is behind drops back
    for (const o of this.drivers) {
      if (o === d || o.v < 0.5) continue;
      const dx = o.at.x - d.at.x;
      const dz = o.at.z - d.at.z;
      if (dx * dx + dz * dz > 25) continue;
      const ahead = dx * fx + dz * fz;
      if (Math.abs(dx * fz - dz * fx) < d.wide + o.wide && fx * o.vx + fz * o.vz > 0 && ahead < d.half + o.half && (ahead > 0.05 || (ahead > -0.05 && d.id > o.id))) want = Math.min(want, o.v * 0.6);
    }

    // one stream at a time through a junction
    const junction = d.lane.to;
    d.ready = false;
    if (!d.turning && junction.roads > 1 && left < 16) {
      let set = this.holding.get(junction);
      if (!set) this.holding.set(junction, set = new Set());
      if (!set.has(d)) {
        const clash = [...set].some((o) => {
          const way = o.turning ?? o.next;
          // whoever is past the place where the two ways meet is in nobody's way
          if (o.lane !== d.lane) return !(o.turning && o.s - o.half > this.meet(way, d.next)) && !this.apart(way, d.next, wheels(o, d));
          // side by side out of one lane, but going different ways
          return way !== d.next && (!o.turning || o.s < o.half + d.half + 1);
        });
        // only with room to get right out of it again, so that nobody blocks the crossing
        const room = left + d.next.track.len + d.half * 2 + 1.5;
        let exit = this.clear(d, room, d.aim);
        if (exit.o && this.still(exit.o)) { const side = this.around(d, room, exit); if (side !== null) { d.aim = side; exit = this.clear(d, room, side); } }
        d.ready = left < 5 + d.v * 1.4 && (!exit.o || exit.along > 2.5);
        // whoever has waited longest at the line goes first
        const after = this.drivers.some((o) => o !== d && o.ready && !o.turning && o.lane.to === junction && o.lane !== d.lane && o.lane.len - o.s < 3 && o.idle > 4 && o.idle > d.idle
          && !set.has(o) && !this.apart(o.next, d.next, wheels(o, d)));
        if (!clash && !after && d.ready) set.add(d);
      }
      else if (d.stuck > 1.2 && left > 1.5) set.delete(d); // give the place up while held back
      if (!set.has(d)) want = Math.min(want, Math.sqrt(2 * brake * Math.max(0, left - 0.6)));
    }

    // horns
    const mine = c.o?.player && c.gap < 10 && want < cruise * 0.5;
    const held = want < 0.6 && d.v < 0.8;
    d.stuck = held ? d.stuck + dt : 0;
    d.idle = d.v > 2 ? 0 : d.idle + dt;
    if (d.hush <= 0) {
      const closing = c.o?.player && c.gap < d.v * 1.1 && d.v > 4;
      if (closing || (mine && d.stuck > 0.7)) { this.honk(d); d.hush = closing ? 2.6 : 2 + this.rnd() * 3; }
      else if (held && c.o && !c.o.player && d.stuck > 5 && this.rnd() < 0.02) { this.honk(d); d.hush = 6; }
      // a light pip while overtaking, as everyone does here
      else if (d.aim < d.home - 0.5 && c.gap > 5 && this.rnd() < 0.06) { this.honk(d); d.hush = 9; }
    }
    // two drivers each waiting for the other: one squeezes past
    // (in a plain queue everybody just waits)
    if (d.stuck > 8 && !c.o?.player && (d.turning || left < 3 || c.gap < 0.5 || d.side < -1.4)) {
      if (!d.turning && d.side < -1.4) d.aim = d.home; // face to face with someone while passing: back in
      d.ghost = 1.6;
      d.stuck = 0;
    }
    d.want = Math.max(0, want);
  }

  /** Something parked, or somebody standing about: not a driver, and not the player. */
  private still(o: Obstacle) { return !o.driver && !o.player && Math.abs(o.vx ?? 0) + Math.abs(o.vz ?? 0) < 0.1; }

  /** A line past something that stands in the way, without leaving the lane; null if there is none. */
  private around(d: Driver, reach: number, c: { gap: number }) {
    let best: number | null = null;
    let far = c.gap + 3;
    for (const side of [0, -0.7, -1.3]) {
      if (Math.abs(side - d.aim) < 0.2) continue;
      const k = this.clear(d, reach, side);
      if (!k.o) return side;
      if (k.gap > far) { far = k.gap; best = side; }
    }
    return best;
  }

  /** How far along turn `a` the way of turn `b` is behind it for good. */
  private meet(a: Turn, b: Turn) {
    const key = a.track as Track & { meets?: Map<Track, number> };
    key.meets ??= new Map();
    let s = key.meets.get(b.track);
    if (s === undefined) {
      s = 0;
      a.track.pts.forEach((p, i) => { if (b.track.pts.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2.3)) s = (i + 1) * a.track.step; });
      key.meets.set(b.track, s);
    }
    return s;
  }

  /** Whether two ways through a junction leave room for both. `room` is how wide the two of them are: see `wheels`. */
  private apart(a: Turn, b: Turn, room: number) {
    const key = a.track as Track & { free?: Map<Track, number> };
    key.free ??= new Map();
    let gap = key.free.get(b.track);
    if (gap === undefined) {
      gap = Infinity;
      for (const p of a.track.pts) for (const q of b.track.pts) gap = Math.min(gap, Math.hypot(p.x - q.x, p.z - q.z));
      key.free.set(b.track, gap);
    }
    return gap >= room;
  }

  private honk(d: Driver) {
    const level = Math.max(0, 1 - Math.hypot(d.at.x - this.px, d.at.z - this.pz) / 90);
    if (level > 0) this.onHorn({ x: d.at.x, z: d.at.z, kind: d.kind, byPlayer: false, level });
  }

  update(dt: number, px: number, pz: number) {
    // carried a long way at once (a load, a jump): start afresh there
    if (Math.hypot(px - this.px, pz - this.pz) > 120) this.fresh = true;
    this.px = px;
    this.pz = pz;
    this.timer -= dt;
    if (this.timer <= 0 || this.fresh) { this.timer = 0.3; this.populate(px, pz); }
    for (const d of this.drivers) {
      d.hush -= dt;
      d.ghost -= dt;
      d.think -= dt;
      if (d.think <= 0) { this.decide(d, 0.1 - d.think); d.think = 0.1; }
      let want = d.want;
      if (d.stunned > 0) { d.stunned -= dt; want = 0; }
      const dv = want - d.v;
      d.braking = dv < -0.6 || (d.v < 0.3 && want < 0.3);
      d.v = Math.max(0, d.v + Math.max(-8.5 * dt, Math.min((d.kind === 'moto' ? 3 : d.kind === 'trishaw' ? 1 : 2.1) * dt, dv)));
      d.s += d.v * dt;
      d.side += (d.aim - d.side) * Math.min(1, dt * Math.min(1.8, d.v * 0.35));
      if (d.s > d.track.len) {
        d.s -= d.track.len;
        if (d.turning) {
          d.lane = d.turning.out;
          d.track = d.lane;
          d.turning = null;
          d.next = this.choose(d.lane, d.kind);
          d.home = d.kind === 'moto' || d.kind === 'trishaw' ? Math.max(0, Math.min(1.35, d.lane.width / 2 - d.lane.off - d.wide - 0.35)) : 0;
          d.aim = d.home;
          this.release(d);
        } else {
          d.turning = d.next;
          d.track = d.next.track;
        }
      }
      const h0 = d.at.h;
      trackAt(d.track, d.s, d.side, d.at);
      const swing = Math.max(-0.22, Math.min(0.22, (d.side - d.aim) * 0.12 * Math.min(1, d.v / 5)));
      const goal = d.at.h + swing;
      d.at.h = h0 + Math.atan2(Math.sin(goal - h0), Math.cos(goal - h0)) * Math.min(1, dt * 7);
      d.vx = -Math.sin(d.at.h) * d.v;
      d.vz = -Math.cos(d.at.h) * d.v;
    }
  }

  /** The driver whose vehicle covers this circle, if any. */
  hit(x: number, z: number, r: number): { d: Driver; nx: number; nz: number; deep: number } | null {
    for (const d of this.drivers) {
      const dx = x - d.at.x;
      const dz = z - d.at.z;
      if (dx * dx + dz * dz > 25) continue;
      const c = Math.cos(d.at.h);
      const s = Math.sin(d.at.h);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const ox = d.wide - Math.abs(lx) + r;
      const oz = d.half - Math.abs(lz) + r;
      if (ox <= 0 || oz <= 0) continue;
      // out through the nearer side
      const [ax, az, deep] = ox < oz ? [Math.sign(lx) || 1, 0, ox] : [0, Math.sign(lz) || 1, oz];
      return { d, nx: ax * c + az * s, nz: -ax * s + az * c, deep };
    }
    return null;
  }

  /** How far a bus can go before it is on top of someone. */
  gap(x: number, z: number, h: number, reach: number) {
    let gap = reach;
    for (const d of this.drivers) {
      const dx = d.at.x - x;
      const dz = d.at.z - z;
      const ahead = -dx * Math.sin(h) - dz * Math.cos(h);
      if (ahead > 0 && ahead < gap && Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) < 1.3 + d.wide) gap = ahead - d.half;
    }
    return Math.max(0, gap);
  }
}
