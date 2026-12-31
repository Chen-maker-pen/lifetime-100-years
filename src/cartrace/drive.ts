import type { CarterId } from './people';
import { findNear, HALF, inMud, LAP, placeAt } from './track';

// How a cart and its two bullocks go. Bullocks tire: they can be let run,
// urged flat out for a while, or eased to get their wind back, and a call in
// time with their hooves gives them heart. A high cart on two wheels tips if
// it is swung round too fast. No three.js.

export const LAPS = 2;
export const LENGTH = LAP * LAPS;
const EASE = 5.4, RUN = 8.3, FLAT = 10.7, SPENT = 5.6;
/** Sideways pull, m/s², at which a wheel begins to lift. */
const TIP = 4.1;
/** Seconds between calls, and how far off the beat still counts, as a share of it. */
export const BEAT = 1.9;
const NEAR = 0.13;

export interface Cart {
  x: number; z: number; h: number; v: number;
  /** Metres from the starting line, counting laps, and to the right of the middle. */
  s: number; side: number;
  /** -1 to 1; above 0 is left. */
  steer: number;
  /** How far over it leans: 1 is on its side. The sign is the way it leans. */
  tip: number;
}
export interface Team extends Cart {
  /** Wind left, out of `most`. */
  wind: number; most: number;
  /** Run out of breath: no more urging until they have some back. */
  spent: boolean;
  /** Seconds still lost to a spill. */
  down: number;
  /** Where the call's marker is on its way across, 0 to 1; it is right at the middle. */
  beat: number; called: boolean;
  /** In time, one after another. */
  streak: number;
  /** Well fed: a little faster at everything. */
  zest: number;
}
export interface Reins { go: number; turn: number; flat: boolean; }

export const onLine = (s: number, side: number): Cart => { const m = placeAt(s, side); return { x: m.x, z: m.z, h: m.h, v: 0, s, side, steer: 0, tip: 0 }; };
export const team = (s: number, side: number, fed: number): Team => ({ ...onLine(s, side), wind: 100 + fed * 14, most: 100 + fed * 14, spent: false, down: 0, beat: 0, called: false, streak: 0, zest: 1 + fed * 0.012 });

/** Moves the player's cart on. Returns what has just happened, if anything. */
export function pull(t: Team, r: Reins, dt: number): 'spill' | 'spent' | null {
  let news: 'spill' | 'spent' | null = null;
  t.beat += dt / BEAT;
  if (t.beat >= 1) { t.beat -= 1; if (!t.called) t.streak = 0; t.called = false; }
  const flat = r.flat && r.go >= 0 && !t.spent && t.down <= 0;
  let want = r.go < 0 ? 1.8 : flat ? FLAT : r.go > 0 ? RUN : EASE;
  want *= t.zest;
  if (t.spent) want = Math.min(want, SPENT);
  if (inMud(t.s, t.side)) want *= 0.62;
  if (Math.abs(t.side) > HALF) want = Math.min(want, 4.2);
  if (t.down > 0) { t.down -= dt; want = 0.8; }
  t.wind = Math.min(t.most, Math.max(0, t.wind + (flat ? -8.5 : r.go > 0 ? -0.9 : 5.5) * dt));
  if (!t.spent && t.wind <= 0) { t.spent = true; news = 'spent'; } else if (t.spent && t.wind > 22) t.spent = false;
  const rate = want > t.v ? (flat ? 2.9 : 2.2) : r.go < 0 || t.down > 0 ? 7 : 2.6;
  t.v += Math.max(-rate * dt, Math.min(rate * dt, want - t.v));
  t.steer += Math.max(-3.4 * dt, Math.min(3.4 * dt, r.turn - t.steer));
  const spin = t.steer * Math.min(0.62, 0.12 + t.v * 0.075) * Math.min(1, t.v / 2);
  t.h += spin * dt;
  const swing = t.v * spin;
  // it leans out of the bend, and comes down again if they are eased in time
  const over = Math.abs(swing) - TIP;
  if (over > 0 && t.down <= 0) t.tip += -Math.sign(swing) * over * 0.42 * dt; else t.tip -= Math.sign(t.tip) * Math.min(Math.abs(t.tip), 0.9 * dt);
  if (Math.abs(t.tip) >= 1) { t.tip = 0; t.down = 1.5; t.v *= 0.3; t.streak = 0; news = 'spill'; }
  t.x -= Math.sin(t.h) * t.v * dt;
  t.z -= Math.cos(t.h) * t.v * dt;
  fence(t);
  return news;
}
/** Finds where on the track it is, and keeps it inside the ropes. */
function fence(t: Cart) {
  const at = findNear(t, t.s);
  t.s = at.s;
  t.side = at.side;
  const edge = HALF + 1.4;
  if (Math.abs(at.side) > edge) {
    const m = placeAt(at.s, Math.sign(at.side) * edge);
    t.x = m.x;
    t.z = m.z;
    t.side = Math.sign(at.side) * edge;
    // the rope turns them along the track again
    const off = Math.atan2(Math.sin(m.h - t.h), Math.cos(m.h - t.h));
    t.h += Math.sign(off) * Math.min(Math.abs(off), 0.03);
  }
}
/** A call to the bullocks. In time it gives them heart; out of time it only confuses them. */
export function call(t: Team): 'good' | 'bad' | null {
  if (t.called || t.down > 0) return null;
  t.called = true;
  if (Math.abs(t.beat - 0.5) > NEAR) { t.wind = Math.max(0, t.wind - 5); t.v *= 0.94; t.streak = 0; return 'bad'; }
  t.streak++;
  t.wind = Math.min(t.most, t.wind + 5 + Math.min(4, t.streak));
  t.v = Math.min(FLAT + 0.6, t.v + 0.45);
  return 'good';
}

/** How each of the neighbours drives, by the share of the race already run. */
export interface Manner { pace(way: number): number; /** How fast they dare take a bend. */ nerve: number; /** Leans on whoever is beside. */ rough?: boolean; }
export const MANNERS: Record<CarterId, Manner> = {
  // off like a rocket, and nothing left at the end
  htaung: { pace: (w) => (w < 0.3 ? 1.12 : w < 0.62 ? 1 : 0.9), nerve: 1.05 },
  // slow to get going, hard to get past
  maung: { pace: (w) => 0.93 + w * 0.09, nerve: 0.92, rough: true },
  // never hurries, never makes a mistake
  thandar: { pace: () => 1, nerve: 1.14 },
  // waits, watches, and goes when it matters
  thardin: { pace: (w) => (w < 0.6 ? 0.965 : 1.085), nerve: 1.1 },
};
export interface Entry { id: CarterId; skill: number; }
export interface Rival extends Cart, Entry {
  /** Seconds the whole race took, once it is run. */
  time: number | null;
  lane: number; wander: number;
  /** Seconds of trouble left, and until the next. */
  slip: number; next: number;
}
export const rival = (e: Entry, s: number, side: number, chance = Math.random): Rival => ({ ...onLine(s, side), ...e, time: null, lane: side * 0.7, wander: chance() * 6, slip: 0, next: 9 + chance() * 12 });

/** How long and how wide a cart with its bullocks is. */
const LONG = 5.3, BROAD = 2.15;
const CRUISE = 9.15;

/** Moves one of the others on. True when they have just made a mistake. */
export function go(r: Rival, others: Cart[], me: Cart, clock: number, dt: number, chance = Math.random): boolean {
  const how = MANNERS[r.id];
  const way = Math.max(0, r.s / LENGTH);
  const over = r.s >= LENGTH;
  // a race is no fun strung out over the whole field
  const lead = r.s - me.s;
  const elastic = lead > 0 ? 1 - Math.min(0.09, lead / 420) : 1 + Math.min(0.1, -lead / 320);
  let bend = 0;
  for (let a = 0; a < 12; a += 3) bend = Math.max(bend, Math.abs(placeAt(r.s + a).k));
  let want = Math.min(CRUISE * r.skill * how.pace(way) * elastic, Math.sqrt(TIP * how.nerve * (0.75 + r.skill * 0.25) / Math.max(1e-3, bend)));
  let slipped = false;
  r.next -= dt;
  if (r.next <= 0 && !over && bend > 0.02) { r.slip = 1.4; r.next = 16 + chance() * 16; slipped = true; }
  if (r.slip > 0) { r.slip -= dt; want *= 0.6; }
  if (inMud(r.s, r.side)) want *= 0.68;
  if (over) want = r.s < LENGTH + 34 + r.lane * 2 ? 5 : 0;
  r.wander += dt;
  // the inside of the bends, and round the mud
  const k = placeAt(r.s + 8).k;
  let aim = r.lane + Math.sin(r.wander * 0.4) * 0.6;
  if (Math.abs(k) > 0.02) aim = -Math.sign(k) * 3.4 + r.lane * 0.35;
  for (const side of [aim, 4.6, -4.6]) if (![6, 14, 22].some((a) => inMud(r.s + a, side))) { aim = side; break; }
  if (how.rough && Math.abs(me.s - r.s) < LONG && way > 0.03 && !over) aim = me.side;
  for (const o of others) {
    if (o === r) continue;
    const ahead = o.s - r.s;
    if (ahead > -LONG && ahead < LONG + 4 + Math.max(0, r.v - o.v) * 1.5 && Math.abs(o.side - aim) < BROAD + 0.35 && !(how.rough && o === me && Math.abs(ahead) < LONG)) {
      const left = o.side - BROAD - 0.4, right = o.side + BROAD + 0.4;
      aim = left < -HALF + 1 ? right : right > HALF - 1 ? left : Math.abs(left - r.side) < Math.abs(right - r.side) ? left : right;
    }
    if (ahead > 0 && ahead < LONG + 1.2 && Math.abs(o.side - r.side) < BROAD) want = Math.min(want, o.v * 0.95);
  }
  aim = Math.max(-HALF + 1, Math.min(HALF - 1, aim));
  const across = Math.max(-1, Math.min(1, aim - r.side)) * Math.min(1.7, r.v * 0.2);
  r.side += across * dt;
  r.v = Math.max(0, r.v + Math.max(-5 * dt, Math.min(2.3 * dt, want - r.v)));
  // the inside is the shorter way round
  r.s += r.v * dt / Math.max(0.6, 1 + placeAt(r.s).k * r.side);
  if (r.time === null && r.s >= LENGTH) r.time = clock;
  const m = placeAt(r.s, r.side);
  r.steer = Math.max(-1, Math.min(1, m.k * 14));
  r.tip = Math.max(-0.45, Math.min(0.45, -m.k * r.v * r.v * 0.05)) + (r.slip > 0 ? Math.sin(r.slip * 9) * 0.25 : 0);
  Object.assign(r, { x: m.x, z: m.z, h: m.h - (r.v > 0.5 ? Math.atan2(across, r.v) : 0) });
  return slipped;
}

/** Wheel against wheel: both are pushed aside, and whoever is behind is held up. How hard, or 0. */
export function knock(t: Team, r: Rival, dt: number): number {
  const ds = r.s - t.s, d = r.side - t.side;
  if (Math.abs(ds) > LONG || Math.abs(d) > BROAD) return 0;
  const push = Math.sign(d || 1) * (BROAD - Math.abs(d));
  if (Math.abs(ds) > LONG - 1.1) {
    // nose to tail
    if (ds > 0) { t.v = Math.min(t.v, r.v * 0.92); } else r.v = Math.min(r.v, t.v * 0.92);
    return Math.abs(t.v - r.v) > 2 ? 0.5 : 0;
  }
  r.side = Math.max(-HALF, Math.min(HALF, r.side + push * 0.55));
  const m = placeAt(t.s, t.side - push * 0.55);
  t.x = m.x;
  t.z = m.z;
  t.side -= push * 0.55;
  fence(t);
  t.v *= 1 - 0.35 * dt;
  r.v *= 1 - 0.5 * dt;
  return Math.min(1, Math.abs(push) * 2.5);
}

/** The rein that keeps to the middle of the track, for a cart left to itself. */
export function homeward(t: Cart, side = 0): number {
  const m = placeAt(t.s + 5 + t.v * 0.5, side);
  const want = Math.atan2(t.x - m.x, t.z - m.z);
  return Math.max(-1, Math.min(1, Math.atan2(Math.sin(want - t.h), Math.cos(want - t.h)) * 3));
}
