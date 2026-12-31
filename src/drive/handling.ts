// How the player's own vehicles drive. Plain numbers in, plain numbers out:
// a bicycle model that turns about its back axle, tyres that let go when it is
// thrown into a corner at speed (or with the handbrake on, or in the wet), a
// burst of speed out of a good drift, gears, and hills. No three.js.

export type RideKind = 'moto' | 'trishaw' | 'car';

export interface Spec {
  /** m/s forward, and in reverse. */
  top: number; back: number;
  /** m/s², from a standstill; and braking. */
  pull: number; brake: number;
  /** Axle to axle, m; steepest steering, rad; how hard it can corner, m/s². */
  base: number; lock: number; corner: number;
  /** How fast a sideways slide dies out, per second. */
  grip: number;
  gears: number;
  /** Speed kept off the road, 0..1. */
  rough: number;
  /** Half length and half width, for bumping into things. */
  hl: number; hw: number;
  /** Leans into corners. */
  leans: boolean;
  /** The speed at which a hard turn breaks the back loose, m/s; 0 never does. */
  loose: number;
}

export const SPECS: Record<RideKind, Spec> = {
  moto: { top: 26, back: 1.6, pull: 6.6, brake: 10, base: 1.22, lock: 0.62, corner: 6.8, grip: 7, gears: 4, rough: 0.62, hl: 0.92, hw: 0.3, leans: true, loose: 12 },
  trishaw: { top: 5.6, back: 1, pull: 1.7, brake: 4.5, base: 1.1, lock: 0.7, corner: 2.6, grip: 14, gears: 1, rough: 0.7, hl: 0.95, hw: 0.55, leans: false, loose: 0 },
  car: { top: 33, back: 7, pull: 6.6, brake: 11.5, base: 2.55, lock: 0.6, corner: 8.4, grip: 6.5, gears: 5, rough: 0.5, hl: 2.1, hw: 0.85, leans: false, loose: 10 },
};

export interface Body {
  x: number; z: number; h: number;
  /** Speed along the nose and sideways (to the right), m/s. */
  v: number; slide: number;
  /** Front wheel angle, left positive. */
  steer: number;
  gear: number; rpm: number;
  /** How far the back has let go, 0..1; how long this drift has lasted; and the burst of speed it earned, 0..1. */
  drift: number; held: number; boost: number;
  /** How fast its course is swinging round while the road leads it, rad/s. */
  yaw?: number;
}

export interface Controls {
  /** -1..1: go, or brake and then reverse. */
  go: number;
  /** -1..1, left positive. */
  turn: number;
  handbrake: boolean;
  /** Pedal harder, or put the foot right down. */
  push: boolean;
}

export interface Ground { onRoad: boolean; /** Uphill positive, rad, along the nose. */ slope: number; wet: number; /** At speed on a road: how that runs on. */ lead?: Lead | null; }

/** What the road asks of whoever is on it at speed. */
export interface Lead {
  /** How sharply to turn to stay on it, 1/m, left positive. */
  k: number;
  /** The most speed the bends ahead will bear, m/s. */
  cap: number;
  /** How far the road itself swings round just ahead, rad, left positive. */
  bend: number;
}

export const IDLE: Controls = { go: 0, turn: 0, handbrake: false, push: false };

/** How far the tail hangs out in a full drift, rad. */
const HANG = 0.5;

export function drive(b: Body, s: Spec, c: Controls, g: Ground, dt: number) {
  // the handbrake on a straight is for spinning round, so then the road lets go
  const lead = g.lead && b.v > 0 && !(c.handbrake && Math.abs(g.lead.bend) < 0.12) ? g.lead : null;
  const grip = s.corner * (1 - 0.2 * g.wet);
  // turning in, the vehicle takes the bend with its tail out; left to itself it only holds what its tyres hold
  const hold = grip * (c.turn ? 1.9 : 0.8);
  const swung = lead ? Math.max(-hold, Math.min(hold, lead.k * b.v * b.v)) / Math.max(1, b.v) : 0;
  // steering eases in, and less of it is allowed the faster you go
  const v0 = Math.abs(b.v);
  const lock = Math.min(s.lock, Math.atan(s.corner * (1 - 0.3 * g.wet) * s.base / Math.max(1, v0 * v0)));
  // held into a corner at speed, the back steps out; a tap of the wheel does not do it, the handbrake does it at once
  const turned = Math.min(1, Math.abs(b.steer) / Math.max(1e-3, lock));
  const from = s.loose * (c.handbrake ? 0.55 : 1) * (1 - 0.2 * g.wet);
  const fling = lead ? (c.turn * swung > 0 ? Math.min(1, Math.max(0, (Math.abs(swung) * v0 / grip - (c.handbrake ? 0.1 : 0.4)) / 0.6)) : 0) : s.loose && b.v > 0 ? Math.min(1, Math.max(0, (v0 - from) / (s.loose * 0.45))) * (c.turn * b.steer > 0 ? turned ** 3 : 0) * (c.go > 0 || c.handbrake ? 1 : 0.35) : 0;
  b.drift += (fling - b.drift) * (1 - Math.exp(-dt * (fling > b.drift ? (c.handbrake ? 7 : lead ? 5 : 2.6) : 3.2)));
  if (b.drift > 0.45) b.held += dt;
  else if (b.drift < 0.25) {
    // caught cleanly, a long drift throws the vehicle forward
    if (b.held > 0.6 && c.go > 0) b.boost = Math.min(1, 0.45 + b.held * 0.3);
    b.held = 0;
  }
  b.boost = Math.max(0, b.boost - dt * 0.8);
  const want = lead ? Math.max(-s.lock, Math.min(s.lock, Math.atan(s.base * swung / Math.max(1, v0)) * (1 + b.drift))) : c.turn * lock;
  const quick = (Math.abs(want) < Math.abs(b.steer) || want * b.steer < 0 ? 9 : 5.5) * dt;
  b.steer += Math.max(-quick * s.lock, Math.min(quick * s.lock, want - b.steer));

  const push = s.gears > 1 && c.push && c.go > 0;
  const top = (s.gears === 1 && !c.push ? s.top * 0.72 : s.top * (push ? 1.18 : 1)) * (g.onRoad ? 1 : s.rough);
  let a = 0;
  if (c.go > 0) {
    if (b.v < -0.2) a = s.brake;
    else if (b.v < top) a = c.go * s.pull * (push ? 1.4 : 1) * Math.max(0.12, 1 - Math.pow(Math.max(0, b.v) / top, 1.7)) + b.boost * 5;
  } else if (c.go < 0) {
    if (b.v > 0.3) a = c.go * s.brake * (1 - 0.35 * g.wet);
    else if (b.v > -s.back) a = c.go * s.pull * 0.5;
  }
  // too fast for what is coming: the tyres scrub it off, whatever the foot is doing
  const over = lead && c.turn ? v0 - lead.cap : 0;
  if (over > 0) a = Math.min(a, 0) - Math.min(s.brake * 1.5, 2 + over * 8);
  // rolling, air and rough ground slow it; hills pull
  const drag = 0.25 + 0.012 * v0 + (v0 > top ? 3.5 * (v0 - top) / top + 1.2 : 0) + (c.go === 0 ? 0.9 : 0) + (c.handbrake ? (6.5 - 4 * b.drift) * (1 - 0.35 * g.wet) : 0) + Math.abs(b.slide) * 0.22 * b.drift;
  const hill = -9.8 * Math.sin(g.slope) * 0.45;
  const parked = c.go === 0 && v0 < 0.4 && Math.abs(hill) < 3;
  b.v += (a + (parked ? 0 : hill)) * dt;
  const slow = (parked ? 4 : drag) * dt;
  b.v = Math.abs(b.v) <= slow ? 0 : b.v - Math.sign(b.v) * slow;

  if (lead) {
    // the road turns the course, and the nose points further into the bend than that
    const speed = Math.hypot(b.v, b.slide);
    const hang = Math.atan2(b.slide, b.v);
    b.yaw = (b.yaw ?? 0) + (swung - (b.yaw ?? 0)) * (1 - Math.exp(-dt * 14));
    const course = b.h - hang + b.yaw * dt;
    const out = hang + (Math.sign(swung) * b.drift * HANG * (s.leans ? 0.7 : 1) - hang) * (1 - Math.exp(-dt * 6));
    const h0 = b.h;
    b.h = course + out;
    b.v = speed * Math.cos(out);
    b.slide = speed * Math.sin(out);
    engine(b, s, c, v0, dt);
    return { x: b.x - Math.sin(course) * speed * dt, z: b.z - Math.cos(course) * speed * dt, yaw: (b.h - h0) / Math.max(dt, 1e-3) };
  }

  // turn about the back axle
  const yaw = b.v / s.base * Math.tan(b.steer) * (1 + 0.6 * b.drift + (c.handbrake && v0 > 5 ? 0.3 : 0));
  b.yaw = yaw;
  const h0 = b.h;
  b.h += yaw * dt;
  // what was forward motion is partly sideways now; the tyres scrub it off
  const loose = (c.handbrake ? 0.5 : 1) * (1 - 0.74 * b.drift) * (1 - 0.4 * g.wet);
  b.slide += b.v * Math.sin(b.h - h0) * (0.55 + 0.35 * b.drift);
  b.slide *= Math.exp(-dt * s.grip * loose);
  const half = s.base / 2;
  const x = b.x + Math.sin(h0) * half - Math.sin(b.h) * (b.v * dt + half) + Math.cos(b.h) * b.slide * dt;
  const z = b.z + Math.cos(h0) * half - Math.cos(b.h) * (b.v * dt + half) - Math.sin(b.h) * b.slide * dt;
  engine(b, s, c, v0, dt);
  return { x, z, yaw };
}

/** Gears, for the engine's note. */
function engine(b: Body, s: Spec, c: Controls, v0: number, dt: number) {
  const share = Math.min(1, v0 / s.top);
  const edge = (n: number) => Math.pow(n / s.gears, 1.25);
  if (share > edge(b.gear) * 0.96 && b.gear < s.gears) b.gear++;
  else if (b.gear > 1 && share < edge(b.gear - 1) * 0.72) b.gear--;
  const revs = Math.min(1, 0.12 + 0.88 * share / edge(b.gear)) * (c.go > 0 ? 1 : 0.8) + (c.go > 0 && v0 < 1 ? 0.25 : 0);
  b.rpm += (Math.min(1, Math.max(0.1, revs)) - b.rpm) * Math.min(1, dt * 7);
}
