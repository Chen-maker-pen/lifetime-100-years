import { audio } from '../audio';
import type { MoodHost } from '../mood/types';
import type { P2 } from '../trip/layout';
import { at, between, ease, Jolt, pose, Puppet, STAND, type Key, type Pose } from './body';

// How the player fights: a stick in the right hand and the torch in the left.
// Blows chain (across, back across, down), a held one winds up and sweeps all
// round, and a quick step takes the body out of the way. Feet, hips and
// shoulders do the work, and what is struck is what the stick passes through.

/** Guarding: left foot and torch ahead, the stick up between the player and whatever comes. */
export const GUARD = pose(STAND, {
  hip: [0, -0.1, 0.02], yaw: -0.45, lean: 0.16, twist: -0.12, look: [-0.05, 0],
  r: [0.31, 1.2, -0.24], rd: [-0.05, 0.85, -0.55], l: [-0.16, 1.27, -0.45], ld: [-0.1, 1, -0.45],
  fl: [-0.13, 0, -0.27], fr: [0.17, 0, 0.27],
});
const across: Key[] = [
  { t: 0, p: GUARD },
  { t: 0.13, p: pose(GUARD, { hip: [0.05, -0.14, 0.09], yaw: -0.7, twist: -0.62, lean: 0.08, r: [0.44, 1.48, 0.1], rd: [0.65, 0.55, 0.75], l: [-0.1, 1.28, -0.47], fr: [0.18, 0, 0.3] }) },
  { t: 0.2, hard: true, p: pose(GUARD, { hip: [0.01, -0.15, -0.08], yaw: -0.05, twist: -0.12, lean: 0.24, r: [0.45, 1.36, -0.36], rd: [1, 0.12, -0.5], l: [-0.32, 1.2, -0.25], fr: [0.19, 0.05, 0] }) },
  { t: 0.26, hard: true, p: pose(GUARD, { hip: [0, -0.16, -0.18], yaw: 0.35, twist: 0.35, lean: 0.3, r: [0.08, 1.3, -0.62], rd: [0.12, 0, -1], l: [-0.42, 1.14, -0.02], ld: [-0.5, 1, 0], fr: [0.17, 0, -0.3], fl: [-0.14, 0, -0.1] }) },
  { t: 0.35, hard: true, p: pose(GUARD, { hip: [-0.02, -0.16, -0.18], yaw: 0.5, twist: 0.62, lean: 0.28, r: [-0.32, 1.2, -0.42], rd: [-1, -0.1, -0.1], l: [-0.46, 1.08, 0.08], ld: [-0.5, 1, 0.1], fr: [0.17, 0, -0.32], fl: [-0.14, 0, -0.06] }) },
  { t: 0.62, p: GUARD },
];
const back: Key[] = [
  { t: 0, p: across[4].p },
  { t: 0.11, p: pose(GUARD, { hip: [-0.05, -0.15, -0.02], yaw: 0.5, twist: 0.75, lean: 0.14, r: [-0.36, 1.36, -0.24], rd: [-0.75, 0.55, 0.35], l: [-0.42, 1.06, -0.05], fr: [0.15, 0, -0.3], fl: [-0.16, 0, 0.12] }) },
  { t: 0.18, hard: true, p: pose(GUARD, { hip: [0, -0.15, -0.12], yaw: 0.15, twist: 0.35, lean: 0.24, r: [-0.16, 1.36, -0.55], rd: [-0.9, 0.12, -0.6], l: [-0.42, 1.12, -0.12], fr: [0.16, 0, -0.28], fl: [-0.18, 0.05, -0.1] }) },
  { t: 0.24, hard: true, p: pose(GUARD, { hip: [0.02, -0.15, -0.18], yaw: -0.25, twist: -0.1, lean: 0.26, r: [0.2, 1.33, -0.62], rd: [0, 0.02, -1], l: [-0.32, 1.18, -0.3], fr: [0.18, 0, -0.05], fl: [-0.14, 0, -0.34] }) },
  { t: 0.33, hard: true, p: pose(GUARD, { hip: [0.04, -0.14, -0.14], yaw: -0.55, twist: -0.6, lean: 0.18, r: [0.6, 1.26, -0.12], rd: [1, 0, 0.25], l: [-0.2, 1.2, -0.42], fr: [0.18, 0, 0.12], fl: [-0.13, 0, -0.34] }) },
  { t: 0.6, p: GUARD },
];
const down: Key[] = [
  { t: 0, p: back[4].p },
  { t: 0.2, p: pose(GUARD, { hip: [0.02, 0, 0.06], yaw: -0.4, twist: -0.25, lean: -0.2, r: [0.24, 1.86, 0.06], rd: [0.1, 0.45, 0.9], l: [-0.22, 1.42, -0.42], fr: [0.16, 0.04, 0.3], fl: [-0.13, 0.12, -0.3], look: [0.05, 0] }) },
  { t: 0.27, hard: true, p: pose(GUARD, { hip: [0, -0.1, -0.12], yaw: 0, twist: 0, lean: 0.25, r: [0.16, 1.72, -0.42], rd: [0, 0.75, -0.75], l: [-0.36, 1.2, -0.2], fr: [0.17, 0.08, -0.1], fl: [-0.14, 0, -0.35] }) },
  { t: 0.32, hard: true, p: pose(GUARD, { hip: [0, -0.22, -0.22], yaw: 0.2, twist: 0.2, lean: 0.62, r: [0.05, 1.1, -0.66], rd: [0, -0.2, -1], l: [-0.42, 0.98, 0], ld: [-0.5, 1, 0.1], fr: [0.17, 0, -0.48], fl: [-0.14, 0, -0.16] }) },
  { t: 0.42, hard: true, p: pose(GUARD, { hip: [0, -0.28, -0.22], yaw: 0.25, twist: 0.25, lean: 0.78, r: [-0.02, 0.72, -0.55], rd: [-0.1, -0.75, -0.8], l: [-0.46, 0.92, 0.05], ld: [-0.5, 1, 0.1], fr: [0.17, 0, -0.5], fl: [-0.14, 0, -0.12] }) },
  { t: 0.56, p: pose(GUARD, { hip: [0, -0.24, -0.18], yaw: 0.2, twist: 0.2, lean: 0.62, r: [0.02, 0.8, -0.5], rd: [-0.1, -0.6, -0.8], l: [-0.42, 0.98, 0], fr: [0.17, 0, -0.48], fl: [-0.14, 0, -0.12] }) },
  { t: 0.9, p: GUARD },
];
/** Wound up like a spring, held as long as the key is. */
const COIL = pose(GUARD, { hip: [0.07, -0.24, 0.12], yaw: -0.85, twist: -0.85, lean: 0.24, side: 0.08, r: [0.36, 1.2, 0.28], rd: [0.55, 0.1, 1], l: [0.02, 1.2, -0.46], fr: [0.2, 0, 0.36], fl: [-0.16, 0, -0.3] });
const sweep: Key[] = [
  { t: 0, p: COIL },
  { t: 0.1, hard: true, p: pose(GUARD, { hip: [0, -0.22, -0.06], yaw: -0.1, twist: -0.3, lean: 0.3, r: [0.52, 1.18, -0.28], rd: [1, 0, -0.2], l: [-0.36, 1.2, -0.25], fr: [0.2, 0.06, 0.02], fl: [-0.15, 0, -0.22] }) },
  { t: 0.16, hard: true, p: pose(GUARD, { hip: [0, -0.22, -0.2], yaw: 0.5, twist: 0.35, lean: 0.34, r: [0.08, 1.14, -0.63], rd: [0.05, 0.02, -1], l: [-0.5, 1.12, 0.05], ld: [-0.6, 1, 0.2], fr: [0.18, 0, -0.42], fl: [-0.16, 0, -0.04] }) },
  { t: 0.24, hard: true, p: pose(GUARD, { hip: [-0.03, -0.2, -0.2], yaw: 0.95, twist: 0.8, lean: 0.26, r: [-0.44, 1.12, -0.22], rd: [-1, 0, 0.35], l: [-0.46, 1.08, 0.22], ld: [-0.6, 1, 0.4], fr: [0.14, 0, -0.44], fl: [-0.18, 0, 0.06] }) },
  { t: 0.42, p: pose(GUARD, { hip: [-0.02, -0.18, -0.16], yaw: 0.8, twist: 0.7, lean: 0.24, r: [-0.42, 1.1, -0.2], rd: [-1, -0.2, 0.3], l: [-0.44, 1.06, 0.15], fr: [0.15, 0, -0.42], fl: [-0.18, 0, 0.04] }) },
  { t: 0.8, p: GUARD },
];
/** A foot planted in someone's chest. */
const kick: Key[] = [
  { t: 0, p: pose(GUARD, { hip: [0, -0.06, 0.08], lean: -0.05, r: [0.28, 1.25, -0.4], l: [-0.24, 1.25, -0.42] }) },
  { t: 0.12, p: pose(GUARD, { hip: [-0.04, -0.03, 0.06], yaw: 0.1, lean: -0.15, r: [0.4, 1.2, -0.1], l: [-0.42, 1.2, -0.2], fr: [0.1, 0.62, -0.28], fl: [-0.08, 0, 0.02] }) },
  { t: 0.21, hard: true, p: pose(GUARD, { hip: [-0.05, -0.05, -0.1], yaw: 0.25, lean: -0.42, r: [0.5, 1.15, 0.12], l: [-0.48, 1.18, 0], fr: [0.05, 0.86, -0.86], fl: [-0.08, 0, 0.06] }) },
  { t: 0.32, p: pose(GUARD, { hip: [-0.03, -0.06, -0.04], lean: -0.2, r: [0.45, 1.15, 0], fr: [0.1, 0.5, -0.5], fl: [-0.08, 0, 0.05] }) },
  { t: 0.6, p: GUARD },
];

export type MoveName = 'across' | 'back' | 'down' | 'sweep' | 'kick';
interface Move {
  keys: Key[];
  /** Seconds the stick is dangerous, and the bearings it passes through meanwhile (left is positive). */
  from: number; to: number; a: number; b: number;
  /** From here the next blow may begin. */
  chain: number;
  cost: number; dmg: number; power: number; y: number; step: number;
  /** Metres a second to the left the stick is going as it lands, against 1 of straight ahead. */
  drive: number; up: number;
}
export const MOVES: Record<MoveName, Move> = {
  across: { keys: across, from: 0.17, to: 0.31, a: -1.2, b: 1, chain: 0.33, cost: 0.1, dmg: 1, power: 2.6, y: 1.35, step: 0.55, drive: 1.1, up: 0.1 },
  back: { keys: back, from: 0.15, to: 0.29, a: 1, b: -1.2, chain: 0.32, cost: 0.1, dmg: 1, power: 2.6, y: 1.35, step: 0.45, drive: -1.1, up: 0.1 },
  down: { keys: down, from: 0.27, to: 0.35, a: -0.5, b: 0.5, chain: 0.62, cost: 0.14, dmg: 2, power: 3.6, y: 1.5, step: 0.65, drive: 0, up: -0.1 },
  sweep: { keys: sweep, from: 0.05, to: 0.25, a: -1.6, b: 1.9, chain: 0.5, cost: 0.24, dmg: 4, power: 5.6, y: 1.15, step: 0.75, drive: 0.8, up: 0.3 },
  kick: { keys: kick, from: 0.17, to: 0.24, a: -0.5, b: 0.5, chain: 0.4, cost: 0, dmg: 9, power: 4.4, y: 1.2, step: 0, drive: 0, up: 0.05 },
};
/** Seconds of holding before the wound-up blow is worth its name. */
const WIND = 0.38;
const DODGE = { last: 0.36, far: 1.9, cost: 0.14, clear: 0.3 };

/** Someone or something the stick can meet. */
export interface Mark { at: P2; /** Struck once a blow. */ id: unknown; }
export interface Landed { move: MoveName; dmg: number; power: number; y: number; up: number; /** The way it drives, over the ground. */ x: number; z: number; }

export interface FighterHost {
  host: MoodHost;
  /** Whoever can be struck now, the nearest first. */
  marks(): Mark[];
  /** Metres the stick reaches. */
  reach(): number;
  /** Spends this much breath, or says there is not enough. */
  breathe(n: number): boolean;
  hit(m: Mark, l: Landed): void;
  /** Just got out of the way: true when something was coming. */
  dodged(): void;
  /** In someone's hands: where their chest is, from the player, and how the fight goes, 0 to 1. */
  held(): { v: number; ahead: number } | null;
}

export function createFighter(o: FighterHost) {
  const { host } = o;
  const { me, p, world } = host;
  let move: { name: MoveName; t: number; done: Set<unknown>; heading: number; left: number; swung: boolean } | null = null;
  /** Asked for while the last one was still going. */
  let next = false;
  let last: MoveName | null = null;
  let lastT = 0;
  /** The key is down: seconds so far. */
  let wind: number | null = null;
  let dodge: { x: number; z: number; t: number } | null = null;
  let clear = 0;
  let ready = 0;
  let pull = 0;
  let gait = 0;
  let clock = 0;
  let nightly = false;
  let sinceHit = 9;
  const jolt = new Jolt();
  let puppet: Puppet | null = null;
  /** The pose that is being left, so nothing jumps. */
  let shown: Pose = STAND;
  let was: Pose = STAND;
  let turnT = 1;

  const from = (q: P2) => Math.hypot(q.x - p.x, q.z - p.z);
  const bearing = (q: P2, h: number) => { const a = Math.atan2(-(q.x - p.x), -(q.z - p.z)) - h; return Math.atan2(Math.sin(a), Math.cos(a)); };
  const go = (x: number, z: number) => {
    if (world.walkable(p.x + x, p.z, p.y)) p.x += x;
    if (world.walkable(p.x, p.z + z, p.y)) p.z += z;
  };

  function start(name: MoveName, free = false) {
    const m = MOVES[name];
    if (!free && !o.breathe(m.cost)) return false;
    // it goes for whoever is nearest, most of all ahead
    const best = o.marks().filter((q) => from(q.at) < 3.4).sort((a, b) => from(a.at) + Math.abs(bearing(a.at, p.heading)) * 0.6 - from(b.at) - Math.abs(bearing(b.at, p.heading)) * 0.6)[0];
    const heading = best ? p.heading + bearing(best.at, p.heading) : p.heading;
    // the step closes the distance to where the stick is worth most
    const left = best ? Math.max(-0.25, Math.min(m.step + 0.35, from(best.at) - 1.15)) : m.step;
    was = shown;
    turnT = 0;
    move = { name, t: 0, done: new Set(), heading, left, swung: false };
    last = name;
    lastT = 0;
    next = false;
    return true;
  }
  const follow = (): MoveName => (lastT < 0.75 && last === 'across' ? 'back' : lastT < 0.75 && last === 'back' ? 'down' : 'across');

  me.act = (rig, dt) => {
    if (!nightly && pull < 0.01) return;
    puppet = puppet?.rig.root === rig.root ? puppet : new Puppet(rig);
    const base = puppet.snap();
    const h = o.held();
    if (h) {
      // chest to chest: arms braced, hips back, giving and winning ground
      const s = Math.sin(clock * 13) * 0.03 + Math.sin(clock * 7.3) * 0.025;
      const k = h.v;
      puppet.set(pose(GUARD, {
        hip: [s, -0.16 + k * 0.05, 0.16 - k * 0.2], yaw: s * 2, lean: -0.22 + k * 0.42, twist: s * 4, side: Math.sin(clock * 5) * 0.09, look: [0.25 - k * 0.2, 0.35 - k * 0.3],
        r: [0.13, 1.28 + s, -h.ahead + 0.14], rd: [-1, 0.35, -0.1], l: [-0.15, 1.3 - s, -h.ahead + 0.14], ld: [-0.7, 0.9, 0.3],
        fl: [-0.17, 0, -0.18], fr: [0.17, 0, 0.42],
      }));
      puppet.blend(base, 0);
      return;
    }
    const legs = move || dodge ? 1 : ready * (1 - gait);
    let want: Pose;
    if (move) want = at(MOVES[move.name].keys, move.t);
    else if (wind !== null && wind > 0.12) want = between(GUARD, COIL, ease((wind - 0.12) / (WIND - 0.12)));
    else want = between(STAND, GUARD, ease(ready));
    if (turnT < 1) { turnT = Math.min(1, turnT + dt / 0.09); want = between(was, want, ease(turnT)); }
    if (!move) {
      // breath, and the hands riding the steps
      const b = Math.sin(clock * (2 + ready * 2)) * 0.012;
      want = pose(want, { r: [want.r[0], want.r[1] + b + Math.sin(gait * clock * 9) * 0.02, want.r[2]], l: [want.l[0], want.l[1] - b, want.l[2]] });
      if (ready > 0.5 && gait < 0.3) want = pose(want, { hip: [want.hip[0] + Math.sin(clock * 2.6) * 0.02, want.hip[1] + Math.abs(Math.sin(clock * 2.6)) * 0.015, want.hip[2]] });
    }
    if (dodge) {
      // dropped low and thrown to one side, the trailing leg reaching
      const k = Math.sin(Math.PI * Math.min(1, dodge.t / DODGE.last));
      const c = Math.cos(p.heading), s = Math.sin(p.heading);
      const x = dodge.x * c - dodge.z * s, z = dodge.x * s + dodge.z * c;
      want = pose(want, {
        hip: [x * 0.12 * k, -0.1 - 0.24 * k, z * 0.12 * k], side: x * 0.45 * k, lean: 0.18 + 0.3 * k - z * 0.25 * k,
        fl: [-0.14 - (x > 0 ? 0.3 : 0.12) * k, x < 0 ? 0.1 * k : 0, -0.2 - z * 0.25 * k], fr: [0.16 + (x < 0 ? 0.3 : 0.12) * k, x > 0 ? 0.1 * k : 0, 0.2 - z * 0.25 * k],
      });
    }
    shown = want;
    puppet.set(want, legs > 0.5);
    puppet.blend(base, 1 - pull, 1 - legs * pull);
    if (!jolt.still) jolt.apply(rig);
  };

  return {
    get move() { return move?.name ?? null; },
    get busy() { return !!move || !!dodge; },
    /** Nothing can take hold of a body that is not there. */
    get clear() { return clear > 0; },
    /** Wound up enough, for the glow and the sound of it. */
    get wound() { return wind !== null ? Math.min(1, wind / WIND) : 0; },
    get swinging() { return !!move && move.t > MOVES[move.name].from - 0.05 && move.t < MOVES[move.name].to + 0.08 && move.name !== 'kick'; },
    /** How fast the legs may go. */
    get pace() { return move ? 0.12 : wind !== null && wind > 0.12 ? 0.45 : 1; },
    press() {
      if (move || dodge) { next = true; wind = 0; return; }
      wind = 0;
    },
    release() {
      if (wind === null) return;
      const w = wind;
      wind = null;
      if (move || dodge) return;
      if (w >= WIND) { if (start('sweep')) { was = shown; turnT = 1; } } else start(follow());
    },
    drop() { wind = null; next = false; },
    /** Out of the way: along the way the feet were going, or straight back. */
    slip() {
      if (dodge || (move && move.t < MOVES[move.name].to)) return false;
      if (!o.breathe(DODGE.cost)) return false;
      const v = Math.hypot(p.vx, p.vz);
      dodge = v > 0.6 ? { x: p.vx / v, z: p.vz / v, t: 0 } : { x: Math.sin(p.heading), z: Math.cos(p.heading), t: 0 };
      move = null;
      wind = null;
      clear = DODGE.clear;
      was = shown;
      turnT = 0.3;
      audio.play('curse.whoosh', null, { level: 0.6, rate: 0.75 });
      o.dodged();
      return true;
    },
    kick() { move = null; dodge = null; start('kick', true); },
    /** Struck, from this direction over the ground. */
    hurt(x: number, z: number, power: number) {
      const s = Math.sin(p.heading), c = Math.cos(p.heading);
      const ahead = -(x * s + z * c), right = x * c - z * s;
      jolt.push(ahead * power * 2.4, right * power * 2.4, -right * power * 2 + power);
      go(x * power * 0.09, z * power * 0.09);
      if (move && move.t < MOVES[move.name].from) move = null;
      wind = null;
    },
    /** `dt` runs slower than the world's in the instant of a blow. `near` is the closest threat. */
    update(dt: number, on: boolean, near: P2 | null, speed: number) {
      clock += dt;
      nightly = on;
      lastT += dt;
      sinceHit += dt;
      clear = Math.max(0, clear - dt);
      const d = near ? from(near) : Infinity;
      const k = 1 - Math.exp(-dt * 7);
      pull += ((on ? speed > 5 ? 0 : 1 : 0) - pull) * k;
      gait += ((speed > 0.4 ? 1 : 0) - gait) * k;
      ready += ((d < 6 || move || wind !== null || sinceHit < 2 ? (speed > 2.9 && !move ? 0.35 : 1) : 0) - ready) * k;
      jolt.update(dt);
      if (!on || o.held()) { if (!move || move.name !== 'kick') move = null; dodge = null; if (!on) return; }
      if (wind !== null) {
        const before = wind;
        wind += dt;
        if (before < WIND && wind >= WIND && !move) audio.play('curse.whoosh', null, { level: 0.35, rate: 0.6 });
      }
      if (dodge) {
        const v = DODGE.far / DODGE.last * 1.5 * (1 - dodge.t / DODGE.last) * dt;
        go(dodge.x * v, dodge.z * v);
        dodge.t += dt;
        if (dodge.t >= DODGE.last) { dodge = null; was = shown; turnT = 0; if (next && wind === null) start(follow()); }
      }
      if (move) {
        const m = MOVES[move.name];
        const before = move.t;
        move.t += dt;
        const turn = move.heading - p.heading;
        p.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 22);
        if (move.t < m.to) { const s = move.left * dt / m.to; go(-Math.sin(move.heading) * s, -Math.cos(move.heading) * s); }
        if (!move.swung && move.t > m.from - 0.05) { move.swung = true; audio.play('curse.whoosh', null, { level: move.name === 'sweep' ? 1.4 : 1, rate: move.name === 'sweep' ? 0.75 : 0.95 + Math.random() * 0.2 }); }
        // whatever the stick passed through since the last frame
        if (move.t >= m.from && before <= m.to) {
          const upto = m.a + (m.b - m.a) * Math.min(1, (move.t - m.from) / (m.to - m.from));
          const dir = Math.sign(m.b - m.a);
          for (const q of o.marks()) {
            const r = from(q.at);
            if (move.done.has(q.id) || r > o.reach()) continue;
            const b = r < 0.5 ? 0 : bearing(q.at, move.heading);
            if ((b - m.a) * dir < -0.25 || (b - upto) * dir > 0) continue;
            move.done.add(q.id);
            const hx = q.at.x - p.x, hz = q.at.z - p.z, L = Math.hypot(hx, hz) || 1;
            // out along the arm, and on the way the stick was going
            const x = hx / L + hz / L * m.drive, z = hz / L - hx / L * m.drive, n = Math.hypot(x, z);
            sinceHit = 0;
            o.hit(q, { move: move.name, dmg: m.dmg, power: m.power, y: m.y, up: m.up, x: x / n, z: z / n });
          }
        }
        if (move && next && wind === null && move.t >= m.chain) start(follow());
        // the key kept down through a blow winds the next one up
        else if (move && wind !== null && wind > 0.2 && move.t >= m.chain) { move = null; was = shown; turnT = 0; next = false; }
        if (move && move.t >= m.keys[m.keys.length - 1].t) move = null;
      } else if (!dodge && near && d < 4 && speed < 2.9) {
        // eyes on whoever is closest
        const b = bearing(near, p.heading);
        p.heading += b * Math.min(1, dt * 6);
      }
      if (sinceHit > 9) sinceHit = 9;
    },
    jolt,
    /** Ends the night's hold on the body. */
    stop() { move = dodge = null; wind = null; },
  };
}
export type Fighter = ReturnType<typeof createFighter>;
