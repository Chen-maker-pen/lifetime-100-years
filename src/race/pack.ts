import * as THREE from 'three';
import { SPECS, type RideKind } from '../drive/handling';
import { Ride } from '../drive/ride';
import type { Driving } from '../drive';
import { Avatar } from '../thazin/avatar';
import type { P2 } from '../trip/layout';
import type { T2 } from '../living/missions';
import { FRIENDS, type FriendId } from './friends';
import { placeOn, type Course } from './courses';

// The others in a race. Each runs along the course as fast as its bends allow
// and their nerve goes, keeps a little nearer to the player than a machine
// would, goes round whoever is in the way, and now and then gets a bend wrong.

export interface Entry {
  id: FriendId;
  /** How near to the vehicle's limits they drive, about 0.7 to 1. */
  skill: number;
  /** How rattled they are: more speed, more mistakes. 0 is calm. */
  heat?: number;
  color?: string;
  /** In a race told as a story they stay within sight of the player, and can be caught before the line. */
  fond?: boolean;
}

export interface Runner {
  id: FriendId; name: T2;
  s: number; v: number; side: number;
  /** Seconds the whole course took, once it is run. */
  time: number | null;
  /** Stopped by the road with a dead engine. */
  broken: boolean;
  ride: Ride; body: Avatar | null;
}

interface Mind extends Runner { fond: boolean; skill: number; heat: number; lane: number; aim: number; slip: number; next: number; wide: number; wander: number; breakAt: number | null; push: number; /** Seconds stopped at the tea house so far, and how long they mean to. */ rest: number; stay: number; /** The water they have not seen coming. */ blind: Pool | null; seen: Pool | null; }

/** How hard they lean on their tyres, and the speed no vehicle here goes beyond in a race. */
const CORNER: Record<RideKind, number> = { moto: 6.2, car: 7.2, trishaw: 2 };
const TOP: Record<RideKind, number> = { moto: 29, car: 35.5, trishaw: 5 };

/** The fastest each metre of the course can be taken, slowing in good time for what is ahead. */
export function paceOf(c: Course): Float32Array {
  const v = new Float32Array(c.marks.length);
  const wet = c.weather === 'rain' ? 0.88 : 1;
  c.marks.forEach((m, i) => { v[i] = Math.min(TOP[c.kind], Math.sqrt(CORNER[c.kind] * wet / Math.max(1e-4, Math.abs(m.k)))); });
  for (let i = v.length - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 6.5 * c.step));
  return v;
}

/** Water standing on the course: slow through it, or round it. */
export interface Pool { s: number; side: number; half: number; long: number; }

export interface Rival { s: number; side: number; v: number; }

export function createPack(scene: THREE.Object3D, drive: Driving, course: Course, entries: Entry[], grid: (i: number) => { s: number; side: number }) {
  const pace = paceOf(course);
  const spec = SPECS[course.kind];
  const saddle = new THREE.Vector3();
  const all: Mind[] = entries.map((e, i) => {
    const f = FRIENDS[e.id];
    const { s, side } = grid(i);
    const at = placeOn(course, s, side);
    const ride = new Ride(`race-${e.id}`, course.kind, e.color ?? f.color, [f.name[0], f.name[1]], false, at.x, at.z, at.h, f.car);
    scene.add(ride.root);
    drive.guests.push(ride);
    let body: Avatar | null = null;
    if (course.kind === 'moto') { body = new Avatar(f.look); body.work = 'sit'; body.who = f.name[0]; scene.add(body.root); }
    return { id: e.id, name: f.name, s, v: 0, side, time: null, broken: false, ride, body, fond: !!e.fond, skill: e.skill, heat: e.heat ?? 0, lane: side, aim: side, slip: 0, next: 5 + Math.random() * 6, wide: 0, wander: Math.random() * 6, breakAt: null, push: 1, rest: 0, stay: 4.2 + Math.random() * 1.6, blind: null, seen: null };
  });

  const settle = (r: Mind, dt: number, moved: number) => {
    drive.carry(r.ride, dt, moved);
    if (!r.body) return;
    r.ride.root.updateMatrixWorld();
    r.body.root.position.copy(r.ride.root.localToWorld(saddle.copy(r.ride.saddle())));
    r.body.root.quaternion.copy(r.ride.root.quaternion);
    r.body.update(dt, 0, 0, false);
  };
  for (const r of all) settle(r, 0, 0);

  /** Where everybody has to stop, and the water on the road. */
  let pit: number | null = null;
  let pools: Pool[] = [];

  /** Nobody can run into this one any more. */
  function leave(r: Mind) { const i = drive.guests.indexOf(r.ride); if (i >= 0) drive.guests.splice(i, 1); }

  function step(r: Mind, dt: number, clock: number, me: Rival, onSlip: (id: FriendId) => void) {
    const b = r.ride.body;
    const i = Math.min(pace.length - 1, Math.max(0, Math.round(r.s / course.step)));
    const over = r.s >= course.len;
    // a race is no fun strung out over half a town: they press on when behind and ease when far ahead
    const lead = r.s - me.s;
    const elastic = lead > 0 ? 1 - Math.min(0.18, lead / 420) : 1 + Math.min(0.24, -lead / 260);
    let want = pace[i] * (r.skill + r.heat * 0.02) * elastic * r.push;
    if (r.fond) {
      // in front for most of the way, and within reach over the last third
      const due = Math.max(-7, Math.min(20, (0.84 - me.s / course.len) * 75)) - all.indexOf(r) * 3;
      want = Math.min(want, Math.max(3.5, me.v + (due - lead) * 0.3));
    }
    // a mistake: too fast into a bend, the back goes, and the time is lost gathering it up
    r.next -= dt * (1 + r.heat);
    if (r.next <= 0 && !over && !r.broken && Math.abs(course.marks[i].k) > 0.02 && r.v > 7) {
      r.slip = 1.3;
      r.next = 11 + Math.random() * 12;
      onSlip(r.id);
    }
    if (r.slip > 0) { r.slip -= dt; want *= 0.62; }
    if (r.breakAt !== null && r.s > r.breakAt) { r.broken = true; }
    if (r.broken) want = 0;
    // over the line they roll on, out of the way of whoever is still to come
    if (over) want = r.s < course.len + 14 + all.indexOf(r) * 7 ? Math.max(9, r.v * 0.98) : 0;
    // whoever is just ahead: round them if there is room, and behind them if not
    r.wander += dt;
    const { lo, hi } = course.marks[i];
    // the wider the road, the further apart they run
    let aim = r.broken ? hi + 1.7 : r.lane * (0.55 + Math.min(1.6, Math.max(0, hi - lo - 5) * 0.2)) + Math.sin(r.wander * 0.31) * 0.5;
    if (Math.abs(course.marks[i].k) > 0.03) aim *= 0.4;
    // water: most of it is seen in time, and gone round
    for (const w of pools) {
      const ahead = w.s - r.s;
      if (ahead > 12 + r.v * 1.7 || ahead < -w.long) continue;
      if (r.seen !== w) { r.seen = w; r.blind = Math.random() < 0.14 + r.heat * 0.1 ? w : null; }
      const need = w.half + spec.hw + 0.35;
      if (r.blind !== w && Math.abs(aim - w.side) < need) aim = w.side - need < lo ? w.side + need : w.side + need > hi || Math.abs(r.side - w.side + need) < Math.abs(r.side - w.side - need) ? w.side - need : w.side + need;
      if (Math.abs(ahead) < w.long / 2 && Math.abs(r.side - w.side) < w.half + 0.4 && r.v > 15) {
        r.v -= 20 * dt;
        if (r.slip <= 0) { r.slip = 1; onSlip(r.id); }
      }
    }
    const others: Rival[] = [me, ...all.filter((o) => o !== r)];
    const need = spec.hw * 2 + 0.35;
    for (const o of others) {
      const ahead = o.s - r.s;
      if (ahead > -spec.hl * 2 && ahead < 5 + Math.max(0, r.v - o.v) * 1.6 && Math.abs(o.side - aim) < need) {
        const left = o.side - need, right = o.side + need;
        aim = left < lo + 0.1 ? right : right > hi - 0.1 ? left : Math.abs(left - r.side) < Math.abs(right - r.side) ? left : right;
      }
      if (ahead > 0 && ahead < spec.hl * 2 + 1.2 + Math.max(0, r.v - o.v) * 0.5 && Math.abs(o.side - r.side) < spec.hw * 2) want = Math.min(want, o.v * 0.97);
    }
    // the tea house: in to the side, each behind the one before, and off again
    const stop = pit === null ? 0 : pit - all.indexOf(r) * 7.5 - r.s;
    const resting = pit !== null && r.rest < r.stay && stop > -9 && stop < 120;
    if (resting) {
      want = Math.min(want, stop < 0.8 ? 0 : Math.sqrt(2 * 5 * Math.max(0, stop - 0.4)) + 0.4);
      if (stop < 45) aim = hi;
      if (r.v < 0.6 && stop < 1.4) r.rest += dt;
    }
    r.aim = r.broken ? hi + 1.7 : Math.max(lo, Math.min(hi, aim)); // with a dead engine, right off the road
    const across = Math.max(-1, Math.min(1, (r.aim - r.side) * 1.4)) * Math.min(3.2, r.v * 0.22);
    r.side += across * dt;
    // the edge may come in faster than they move across
    if (!r.broken) r.side = Math.max(lo - 0.2, Math.min(hi + 0.2, r.side));
    const grip = spec.pull * 1.12 * Math.max(0.16, 1 - (r.v / (TOP[course.kind] * 1.12)) ** 1.8);
    r.v = Math.max(0, r.v + Math.max(-9.5 * dt, Math.min(grip * dt, want - r.v)));
    const moved = r.v * dt;
    r.s += moved;
    if (r.time === null && r.s >= course.len) { r.time = clock; leave(r); }
    const at = placeOn(course, r.s, r.side);
    if (r.s > course.len) { const past = r.s - course.len; at.x -= Math.sin(at.h) * past; at.z -= Math.cos(at.h) * past; }
    b.x = at.x;
    b.z = at.z;
    b.v = r.v;
    // cars hang their tails out where it is tight
    const hang = r.v < 7 ? 0 : (course.kind === 'car' ? Math.max(0, Math.abs(at.k) - 0.03) * 5 : 0) + (r.slip > 0 ? Math.sin(Math.min(1, r.slip) * Math.PI) * 0.8 : 0);
    r.wide += (Math.min(0.85, hang) - r.wide) * Math.min(1, dt * 5);
    const turn = Math.sign(at.k || 1);
    b.drift = r.wide;
    b.slide = turn * r.wide * 5;
    b.steer = Math.atan(spec.base * at.k);
    b.h = at.h + turn * r.wide * 0.42 - (r.v > 1 ? across / r.v * 0.7 : 0);
    if (r.ride.kind === 'moto') r.ride.lean += (Math.max(-0.75, Math.min(0.75, r.v * r.v * at.k / 9.8)) - r.ride.lean) * Math.min(1, dt * 6);
    settle(r, dt, moved);
  }

  return {
    runners: all as Runner[],
    pace,
    /** Moves everyone on. `go` is false on the starting grid. */
    update(dt: number, clock: number, me: Rival, go: boolean, onSlip: (id: FriendId) => void) {
      if (go) for (const r of all) step(r, dt, clock, me, onSlip);
      else for (const r of all) settle(r, dt, 0);
    },
    /** Has them all stop at `s` metres, and minds them of the water. */
    trail(s: number, water: Pool[]) { pit = s; pools = water; },
    /** This one's engine will give out at `s` metres. */
    fail(id: FriendId, s: number) { const r = all.find((q) => q.id === id); if (r) r.breakAt = s; },
    /** Drives this much harder than usual. */
    press(id: FriendId, k: number) { const r = all.find((q) => q.id === id); if (r) r.push = k; },
    /** Pushed by the player's vehicle. */
    nudge(at: P2, dt: number) {
      for (const r of all) {
        const b = r.ride.body;
        const dx = b.x - at.x, dz = b.z - at.z;
        if (Math.hypot(dx, dz) > spec.hw * 2 + 0.25) continue;
        const c = Math.cos(b.h), n = Math.sin(b.h);
        const { lo, hi } = placeOn(course, r.s);
        r.side = Math.max(lo - 0.2, Math.min(hi + (r.broken ? 1.9 : 0.2), r.side + Math.sign(dx * c - dz * n || 1) * dt * 2.4));
      }
    },
    clear() {
      for (const r of all) {
        leave(r);
        r.ride.root.removeFromParent();
        r.body?.root.removeFromParent();
      }
      all.length = 0;
    },
  };
}
export type Pack = ReturnType<typeof createPack>;
