import * as THREE from 'three';
import { audio } from '../audio';
import type { Bubbles } from '../living/journal';
import type { MoodHost } from '../mood/types';
import type { Townsman } from '../open/people';
import { F, TOWN_STREETS, inFarm, type P2 } from '../trip/layout';
import { at, ease, Jolt, pose, Puppet, Ragdoll, STAND, type Blow, type Key } from './body';
import { FENCE_R, GAPS, FIGHT, grade, menace, type CurseState } from './rules';
import { MUTTER } from './story';

// The villagers at night. They are the same people, in the same bodies: when
// the curse takes them the day's routine lets go (Townsfolk.puppet) and this
// moves them instead, until first light gives them back.

type Mode = 'turning' | 'roam' | 'chase' | 'windup' | 'lunge' | 'hold' | 'down' | 'still' | 'healing' | 'claw' | 'stagger' | 'rise' | 'siege' | 'batter';

const HUNTING = new Set<Mode>(['chase', 'windup', 'lunge', 'hold', 'still', 'claw', 'stagger']);
/** Those and the ones at the fence. */
const THREAT = new Set<Mode>([...HUNTING, 'siege', 'batter', 'rise']);

/** Someone other than the player they may go for. */
export interface Prey extends P2 { readonly y: number; readonly up: boolean; struck(z: Turned): void; }

/** What each of them is like to fight. Decided by who they are, so the same neighbour is always the same trouble. */
export type Kind = 'plain' | 'quick' | 'heavy' | 'old';
const KIND: Record<Kind, { hp: number; speed: number; /** Seconds of warning, against 1. */ warn: number; claw: number; }> = {
  plain: { hp: 3, speed: 1, warn: 1, claw: 0.5 },
  quick: { hp: 2, speed: 1.2, warn: 0.82, claw: 0.75 },
  // the first two blows do not stop it
  heavy: { hp: 5, speed: 0.86, warn: 1.25, claw: 0.6 },
  old: { hp: 2, speed: 0.78, warn: 1.15, claw: 0.25 },
};
function kindOf(t: Townsman): Kind {
  if (t.r.look.old) return 'old';
  let h = 5;
  for (const c of t.r.id) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return h % 10 < 3 ? 'quick' : h % 10 < 5 && t.r.look.model !== 'woman' && t.r.look.model !== 'auntie' ? 'heavy' : 'plain';
}

export interface Turned {
  t: Townsman;
  mode: Mode;
  /** Seconds in this mode, and how long it lasts where it has an end. */
  c: number;
  last: number;
  goal: P2 | null;
  /** Which way round it is trying, when something is in the way. */
  side: number;
  sideT: number;
  groan: number;
  /** 1 while it lies on the ground. */
  over: number;
  kind: Kind;
  hp: number;
  /** Seconds since it was last struck, and until it may attack again. */
  hurt: number;
  cool: number;
  /** It has the word to attack; the rest keep their distance. */
  bold: boolean;
  /** Sliding from a blow, metres a second. */
  vx: number;
  vz: number;
  jolt: Jolt;
  doll: Ragdoll | null;
  /** The blow that threw it down, until the body has begun to fall. */
  thrown: Blow | null;
  /** How it lay when it began to get up. */
  lay: ReturnType<Puppet['snap']> | null;
  puppet: Puppet | null;
  clawed: boolean;
  /** Who it is after, when not the player; and seconds until it looks round again. */
  prey: Prey | null;
  look: number;
  /** Sent against the pagoda, from this bearing. */
  siege: number | null;
  /** How near it has come to where it is going, and for how long it has come no nearer. */
  close: number; stall: number;
  /** What it is beating on: a fence, or -1 for the lamps. */
  wall: number;
  /** Held back by fire, 1 is not at all. */
  slow: number;
}

export interface Ring extends P2 { r: number; }

/** The burnt house, beyond the south end of Thazin. */
export const RUIN = F(-0.6, 207);
export type Cursed = 'thazin' | 'mandalay';
/** Whose people walk here at night: those who drank from Thazin's well, or from her jars in the town. The other villages did neither. */
export function regionOf(x: number, z: number): Cursed | null {
  if (inFarm(x, z) || Math.hypot(x - RUIN.x, z - RUIN.z) < 60) return 'thazin';
  return x > 55 && z < 240 ? 'mandalay' : null;
}

export interface PackHost {
  host: MoodHost;
  s: () => CurseState;
  bubbles: Bubbles;
  /** Lamp-lit ground they cannot enter. */
  rings: () => Ring[];
  /** The toddy hides the player. */
  hidden: () => boolean;
  /** One of them has caught hold. */
  onHold(z: Turned): void;
  /** Themselves again, for good. */
  healed: (t: Townsman) => boolean;
  /** One of them has just come back. */
  onHealed(t: Townsman): void;
  /** Nails across the player, who is over there. */
  onClaw(z: Turned): void;
  /** A body meets the ground this hard. */
  onLand(x: number, y: number, z: number, hard: number): void;
  /** Hands off: already held, or only just free. */
  safe: () => boolean;
  /** The player's companions who are on their feet. */
  mates: () => Prey[];
  /** The stockade, for those sent against it. */
  wall: {
    /** The standing fence right in front of someone coming in, or -1. */
    ahead(x: number, z: number): number;
    /** Whether one stands between two spots, and the way round it. */
    between(a: P2, b: P2): boolean;
    way(a: P2, b: P2): P2;
    /** A blow on a fence, or on the lamps (-1). */
    hit(i: number, z: Turned): void;
    centre: P2; ring: number;
  };
}

// Getting up: from the back it sits first; then hands and knees, one foot under, and up.
const SIT = pose(STAND, { hip: [0, -0.76, 0.1], lean: 0.3, side: 0.15, r: [0.34, 0.12, 0.34], l: [-0.3, 0.5, -0.2], rd: [0.4, -0.6, 0.6], ld: [0, -0.4, -1], fl: [-0.16, 0, -0.62], fr: [0.18, 0, -0.4], look: [-0.2, 0.35] });
export const CROUCH = pose(STAND, { hip: [0, -0.5, 0.12], lean: 1.05, r: [0.24, 0.3, -0.5], l: [-0.26, 0.26, -0.46], rd: [0.3, 0, -1], ld: [-0.3, 0, -1], fl: [-0.14, 0, -0.08], fr: [0.16, 0.06, 0.42], look: [-0.5, 0.2] });
const HALF = pose(STAND, { hip: [0.03, -0.26, 0], lean: 0.75, side: 0.12, r: [0.3, 0.62, -0.34], l: [-0.2, 0.68, -0.34], rd: [0.3, -0.6, -1], ld: [-0.3, -0.6, -1], fl: [-0.15, 0, -0.16], fr: [0.14, 0, 0.22], look: [-0.4, 0.25] });
const SLACK = pose(STAND, { lean: 0.26, side: 0.06, r: [0.28, 0.9, -0.22], l: [-0.24, 0.98, -0.34], rd: [0, -1, -0.4], ld: [0, -1, -0.6], look: [-0.1, 0.3] });
const RISE = 2.1;
const rising: Key[] = [{ t: 0, p: CROUCH }, { t: 1, p: CROUCH }, { t: 1.5, p: HALF }, { t: RISE, p: SLACK }];
const sitting: Key[] = [{ t: 0, p: SIT }, { t: 0.62, p: SIT }, { t: 1.12, p: CROUCH }, { t: 1.55, p: HALF }, { t: RISE, p: SLACK }];
/** One arm drawn back and dragged across, the weight thrown after it. */
const REAR = pose(STAND, { hip: [0.06, -0.06, 0.1], yaw: -0.4, twist: -0.6, lean: -0.05, r: [0.55, 1.58, 0.1], rd: [0.4, 0.6, 0.3], l: [-0.2, 1.2, -0.45], ld: [0, -0.3, -1], fl: [-0.13, 0, -0.24], fr: [0.16, 0, 0.26], look: [-0.15, 0.15] });
const RAKE = pose(STAND, { hip: [0, -0.14, -0.22], yaw: 0.35, twist: 0.55, lean: 0.48, r: [-0.12, 1.22, -0.62], rd: [-0.6, -0.5, -0.8], l: [-0.42, 1.05, 0], ld: [0, -1, -0.3], fl: [-0.14, 0, -0.1], fr: [0.14, 0, -0.38], look: [-0.25, 0] });
const SPENT = pose(RAKE, { hip: [-0.02, -0.18, -0.24], twist: 0.8, lean: 0.62, r: [-0.4, 0.95, -0.38], rd: [-0.8, -0.8, 0] });
/** Seconds into the swipe that the nails arrive. */
const NAILS = 0.56;
const clawing: Key[] = [{ t: 0, p: SLACK }, { t: 0.34, p: REAR }, { t: 0.46, p: REAR }, { t: NAILS, hard: true, p: RAKE }, { t: 0.68, hard: true, p: SPENT }, { t: 1.15, p: SLACK }];

export function createPack(o: PackHost) {
  const { host, bubbles } = o;
  const { p, folk, world } = host;
  const list: Turned[] = [];
  const byT = new Map<Townsman, Turned>();
  let night = false;
  let shift = 0;
  /** How many are after the player now. */
  let hunting = 0;
  /** How many have the word to attack. */
  let bold = 0;
  let mutter = 4;
  /** Nobody moves: the last talk at the ruins. */
  let spell = false;

  /** Taken a second time, on the last night. */
  const fallen = new Set<Townsman>();
  /** Those who stand with the player on the last night. The duel moves them. */
  const allies = new Set<Townsman>();
  // whoever is not in the world at all (a shop with no keeper yet) is not turned
  /** The player's companions, moved by band.ts. */
  const mates = new Set<Townsman>();
  const taken = (t: Townsman) => (t.village === 'thazin' || t.village === 'mandalay') && !o.healed(t) && !folk.absent(t.r);
  folk.puppet = (t) => night && (fallen.has(t) || taken(t)) || allies.has(t) || mates.has(t);

  const ok = (x: number, z: number, y: number) => world.walkable(x, z, y) && Math.abs(world.surface(x, z, y) - y) < 0.7;
  const town: P2[] = TOWN_STREETS.flatMap((s) => {
    const L = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z);
    return Array.from({ length: Math.floor(L / 6) }, (_, i) => ({ x: s.a.x + (s.b.x - s.a.x) * i * 6 / L, z: s.a.z + (s.b.z - s.a.z) * i * 6 / L }));
  });
  const paths = new Map<string, P2[]>();
  /** Open ground along a village's lanes, or the town's streets. */
  function ground(village: string) {
    let g = paths.get(village);
    if (!g) {
      g = village === 'mandalay' ? town : folk.lanes(village).flatMap((l) => l.slice(1).flatMap((b, i) => {
        const a = l[i];
        const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 5));
        return Array.from({ length: n }, (_, k) => ({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }));
      }));
      paths.set(village, g);
    }
    return g;
  }
  const inRing = (x: number, z: number, more = 0) => o.rings().some((r) => Math.hypot(x - r.x, z - r.z) < r.r + more);

  /** A spot on the lanes this far from the player, out of the lamplight. */
  function somewhere(village: string, from: number, to: number): P2 | null {
    const g = ground(village);
    for (let i = 0; i < 40; i++) {
      const q = g[Math.floor(Math.random() * g.length)];
      if (!q) return null;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d >= from && d <= to && !inRing(q.x, q.z, 2) && world.walkable(q.x, q.z, world.surface(q.x, q.z))) return q;
    }
    return null;
  }

  function set(z: Turned, mode: Mode, last = Infinity) { z.mode = mode; z.c = 0; z.last = last; }

  /** Nothing left of the last fight on it. */
  function whole(z: Turned) { z.hp = KIND[z.kind].hp; z.hurt = 9; z.vx = z.vz = 0; z.doll = null; z.thrown = null; z.lay = null; z.bold = false; z.over = 0; }

  function place(z: Turned, q: P2) {
    const { t } = z;
    t.x = q.x;
    t.z = q.z;
    t.y = world.surface(q.x, q.z);
    t.indoors = false;
    whole(z);
    set(z, 'roam');
    z.goal = null;
  }

  function turn(t: Townsman) {
    let z = byT.get(t);
    if (!z) { z = { t, mode: 'roam', c: 0, last: Infinity, goal: null, side: 1, sideT: 0, groan: Math.random() * 8, over: 0, kind: kindOf(t), hp: 1, hurt: 9, cool: 0, bold: false, vx: 0, vz: 0, jolt: new Jolt(), doll: null, thrown: null, lay: null, puppet: null, clawed: false, prey: null, look: 0, siege: null, close: 99, stall: 0, wall: -1, slow: 1 }; byT.set(t, z); }
    whole(z);
    t.route = null;
    t.look = null;
    set(z, 'roam');
    list.push(z);
    return z;
  }

  function fall() {
    night = true;
    const here = regionOf(p.x, p.z);
    for (const t of folk.all) {
      if (!taken(t)) continue;
      const z = turn(t);
      // whoever is in sight turns where they stand; the rest come out of the dark
      if (!t.indoors && t.avatar?.root.visible && Math.hypot(t.x - p.x, t.z - p.z) < 60) set(z, 'turning', 2.4 + Math.random() * 1.4);
      else if (t.village === here) { const q = somewhere(t.village, 26, 200); if (q) place(z, q); else t.indoors = true; } else t.indoors = true;
    }
  }

  /** What it goes back to when it has lost whoever it was after. */
  const idle = (z: Turned) => { z.prey = null; z.goal = null; set(z, z.siege === null ? 'roam' : 'siege'); };

  function letGo(z: Turned) {
    const { t } = z;
    whole(z);
    z.siege = z.prey = null;
    z.slow = 1;
    z.kind = kindOf(t);
    if (t.avatar) {
      t.avatar.act = null;
      t.avatar.haunted = 0;
      t.avatar.work = 'none';
      t.avatar.root.rotation.set(0, t.heading, 0);
    }
    if (!allies.has(t)) folk.release(t);
  }

  function dawn() {
    night = false;
    spell = false;
    fallen.clear();
    for (const z of list) letGo(z);
    list.length = 0;
  }

  /** Walks towards a point, round what is in the way. Returns how far it got. */
  function step(z: Turned, to: P2, speed: number, dt: number) {
    const { t } = z;
    const want = Math.atan2(-(to.x - t.x), -(to.z - t.z));
    z.sideT -= dt;
    const d = Math.min(speed * dt, Math.hypot(to.x - t.x, to.z - t.z));
    const near = list.filter((q) => q !== z && q.mode !== 'down' && Math.hypot(q.t.x - t.x, q.t.z - t.z) < 0.75);
    for (const turn of z.sideT > 0 ? [0.8, 1.4, 0, 2.1] : [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const h = want + turn * z.side;
      const x = t.x - Math.sin(h) * d;
      const y = t.z - Math.cos(h) * d;
      if (!ok(x, y, t.y) || (inRing(x, y) && !inRing(t.x, t.z))) continue;
      if (near.some((q) => Math.hypot(q.t.x - x, q.t.z - y) < Math.hypot(q.t.x - t.x, q.t.z - t.z))) continue;
      if (turn && z.sideT <= 0) { z.side = turn > 0 ? z.side : -z.side; z.sideT = 0.9; }
      t.x = x;
      t.z = y;
      t.y = world.surface(x, y, t.y);
      t.heading += Math.atan2(Math.sin(h - t.heading), Math.cos(h - t.heading)) * Math.min(1, dt * 7);
      return d;
    }
    return 0;
  }

  /** Lets another have a turn. */
  function rest(z: Turned, s: number) { z.cool = s; if (z.bold) { z.bold = false; if (!z.prey) bold--; } }

  /** Looks round for whoever is nearest, the player or a companion. */
  function choose(z: Turned, sees: boolean, hunt: number) {
    const { t } = z;
    let best: Prey | null = null, k = z.siege === null ? 9 : 4.2;
    for (const m of o.mates()) { const d = Math.hypot(m.x - t.x, m.z - t.z); if (m.up && d < k && !inRing(m.x, m.z) && !(z.siege !== null && o.wall.between(t, m))) { k = d; best = m; } }
    const me = Math.hypot(p.x - t.x, p.z - t.z);
    const mine = z.mode === 'chase' && !z.prey;
    if (sees && (!best || me < k * 1.25 + (mine ? 2 : 0)) && (mine || hunting < hunt)) return p;
    return best;
  }

  function face(t: Townsman, at: P2, dt: number) {
    const h = Math.atan2(-(at.x - t.x), -(at.z - t.z));
    t.heading += Math.atan2(Math.sin(h - t.heading), Math.cos(h - t.heading)) * Math.min(1, dt * 9);
  }

  function think(z: Turned, dt: number, noise: number) {
    const { t } = z;
    const m = menace(o.s());
    if (z.prey && (!z.prey.up || Math.hypot(t.x - z.prey.x, t.z - z.prey.z) > 13)) { const busy = z.mode === 'chase'; z.prey = null; if (busy) idle(z); }
    const prey = z.prey;
    /** Whoever it is after: the player, unless a companion is nearer. */
    const q: Prey | typeof p = prey ?? p;
    const d = Math.hypot(t.x - q.x, t.z - q.z);
    const level = Math.abs(t.y - q.y) < 1.25;
    const safe = () => !prey && o.safe();
    z.c += dt;
    z.hurt += dt;
    z.cool = Math.max(0, z.cool - dt);
    if (z.hurt > 7 && z.mode !== 'down' && z.mode !== 'rise') z.hp = KIND[z.kind].hp;
    let moved = 0;
    if (Math.abs(z.vx) + Math.abs(z.vz) > 0.05) {
      // carried back by the blow, feet scrabbling
      const x = t.x + z.vx * dt, y = t.z + z.vz * dt;
      if (ok(x, y, t.y)) { t.x = x; t.z = y; t.y = world.surface(x, y, t.y); moved = Math.hypot(z.vx, z.vz) * dt * 0.7; } else z.vx = z.vz = 0;
      const k = Math.exp(-dt * 6);
      z.vx *= k;
      z.vz *= k;
    }
    const sees = !o.hidden() && Math.hypot(t.x - p.x, t.z - p.z) < (z.siege === null ? m.sense * noise : 5) && !inRing(p.x, p.z) && !(z.siege !== null && o.wall.between(t, p));
    if ((z.look -= dt) <= 0) {
      z.look = 0.6 + Math.random() * 0.4;
      if ((z.mode === 'chase' && !z.bold) || z.mode === 'roam' || z.mode === 'siege') {
        const who = choose(z, sees, m.hunt);
        if (who && who !== p) { z.prey = who as Prey; if (z.mode !== 'chase') set(z, 'chase'); } else if (who) {
          if (z.prey || z.mode !== 'chase') hunting++;
          z.prey = null;
          if (z.mode !== 'chase') { set(z, 'chase'); audio.play('curse.groan', { x: t.x, y: t.y + 1.5, z: t.z }, { level: 1.2 }); }
        }
        // who it is after has just changed: think again next frame
        if (z.prey !== prey) return moved;
      }
    }
    if (spell && z.mode !== 'down' && z.mode !== 'healing' && z.mode !== 'rise') set(z, 'still');
    switch (z.mode) {
      case 'turning':
        if (z.c > z.last) { set(z, 'roam'); audio.play('curse.shriek', t, { level: 0.6 }); }
        break;
      case 'roam': {
        if (!z.goal || Math.hypot(z.goal.x - t.x, z.goal.z - t.z) < 1.5 || z.c > 14) { z.goal = somewhere(t.village, 0, 45) ?? somewhere(t.village, 0, 1e4); z.c = 0; }
        if (z.goal) moved = step(z, z.goal, 0.75, dt);
        break;
      }
      case 'chase': {
        if (prey ? inRing(q.x, q.z) : o.hidden() || inRing(p.x, p.z) || d > m.sense * (z.siege === null ? 2.2 : 0.8)) {
          // they stand moaning at the edge of the light for a while
          z.bold = false;
          if (z.c > 3 || o.hidden() || prey || z.siege !== null) idle(z); else if (d > 2.5) moved = step(z, q, m.speed * 0.6, dt);
          break;
        }
        // with a fence in between: at the fence, if it came for the lamps, or else round it
        const cut = o.wall.between(t, q);
        if (cut && z.siege !== null) { z.bold = false; idle(z); break; }
        if (cut) { moved = step(z, o.wall.way(t, q), m.speed * KIND[z.kind].speed, dt); break; }
        z.c = 0;
        const v = m.speed * KIND[z.kind].speed * z.slow;
        // a few come on at once; the others close round and wait for an opening
        if (!z.bold && d < 4.5 && z.cool <= 0 && !safe() && (prey || bold < m.bold)) { z.bold = true; if (!prey) bold++; }
        if (!z.bold) {
          if (d > 3.3) moved = step(z, q, v * (d < 6 ? 0.8 : 1), dt);
          else {
            const a = Math.atan2(t.x - q.x, t.z - q.z) + (z.side || 1) * 0.5;
            const w = 2.7 + Math.sin(z.groan) * 0.4;
            moved = step(z, { x: q.x + Math.sin(a) * w, z: q.z + Math.cos(a) * w }, d < 2 ? 1.5 : 0.8, dt);
            face(t, q, dt * 2);
          }
          break;
        }
        if (d < FIGHT.lunge && level && !safe()) {
          const warn = KIND[z.kind].warn;
          if (prey || Math.random() < KIND[z.kind].claw) { z.clawed = false; set(z, 'claw', 1.15); } else set(z, 'windup', FIGHT.windup * warn * grade(o.s()).warn);
          audio.play('curse.groan', { x: t.x, y: t.y + 1.5, z: t.z }, { level: 1.4, rate: z.kind === 'heavy' ? 0.9 : 1.25 });
          break;
        }
        if (d > 0.9) moved = step(z, q, v * (d < 6 ? 1.06 : 1), dt); else face(t, q, dt);
        break;
      }
      case 'siege': {
        // in from its own side: along the bearing it was given, then straight for the lamps
        const { centre: g, ring } = o.wall;
        const r = Math.hypot(t.x - g.x, t.z - g.z);
        const w = r < ring + 1.15 ? -1 : o.wall.ahead(t.x, t.z);
        if (w >= 0 || r < ring + 1.15) {
          z.wall = w;
          z.clawed = false;
          if (z.cool > 0) { face(t, g, dt); break; }
          set(z, 'batter', 1.15);
          break;
        }
        const a = z.siege ?? 0;
        const off = Math.abs(Math.atan2(Math.sin(Math.atan2(t.z - g.z, t.x - g.x) - a), Math.cos(Math.atan2(t.z - g.z, t.x - g.x) - a)));
        const far = r > FENCE_R + 4 || off > 0.35 && r > FENCE_R + 1;
        const to = far ? { x: g.x + Math.cos(a) * (FENCE_R + 3), z: g.z + Math.sin(a) * (FENCE_R + 3) } : g;
        // something is in the way on this side: round by one of the ways in
        const left = Math.hypot(to.x - t.x, to.z - t.z) + (far ? 20 : 0);
        if (left < z.close - 0.4) { z.close = left; z.stall = 0; } else if ((z.stall += dt) > 2.6) {
          const here = Math.atan2(t.z - g.z, t.x - g.x);
          const ways = GAPS.filter((q) => q !== z.siege).sort((q, w) => Math.abs(Math.atan2(Math.sin(q - here), Math.cos(q - here))) - Math.abs(Math.atan2(Math.sin(w - here), Math.cos(w - here))));
          z.siege = ways[Math.random() < 0.75 ? 0 : 1];
          z.close = 99;
          z.stall = 0;
          // and keeps to one hand for a while, to get clear of a corner
          z.side = Math.random() < 0.5 ? 1 : -1;
          z.sideT = 1 + Math.random() * 2;
        }
        moved = step(z, to, m.speed * KIND[z.kind].speed * z.slow, dt);
        break;
      }
      case 'batter':
        face(t, o.wall.centre, dt);
        if (!z.clawed && z.c >= NAILS) { z.clawed = true; o.wall.hit(z.wall, z); }
        if (z.c > z.last) { set(z, 'siege'); z.cool = 0.25 + Math.random() * 0.5; }
        break;
      case 'windup':
        face(t, p, dt);
        if (z.c > z.last) set(z, 'lunge', 0.34);
        break;
      case 'lunge':
        if (d > 0.6) moved = step(z, p, 4.6, dt);
        if (Math.hypot(t.x - p.x, t.z - p.z) < FIGHT.grab && level && !o.safe()) { set(z, 'hold'); o.onHold(z); break; }
        // missed: it stumbles, and there is time to strike or run
        if (z.c > z.last) { set(z, 'still', 0.9); rest(z, 1.5); z.jolt.push(4, 0, 0.8); }
        break;
      case 'claw':
        if (z.c < 0.42) face(t, q, dt);
        else if (z.c < NAILS + 0.05 && d > 0.75) moved = step(z, { x: t.x - Math.sin(t.heading), z: t.z - Math.cos(t.heading) }, 3.4, dt);
        if (!z.clawed && z.c >= NAILS) {
          z.clawed = true;
          const a = Math.atan2(-(q.x - t.x), -(q.z - t.z)) - t.heading;
          if (d < 1.45 && Math.cos(a) > 0.4 && level && !safe()) { if (prey) prey.struck(z); else o.onClaw(z); }
        }
        if (z.c > z.last) { set(z, 'chase'); rest(z, (1.2 + Math.random()) * (prey ? 1 : grade(o.s()).rest)); }
        break;
      case 'stagger':
        if (z.c > z.last) { set(z, 'chase'); z.cool = Math.max(z.cool, grade(o.s()).daze); }
        break;
      case 'hold':
        face(t, p, dt);
        break;
      case 'healing':
        break;
      case 'still':
        if (!spell && z.c > z.last) set(z, 'chase');
        break;
      case 'down':
        if (z.c > z.last - RISE && !spell) set(z, 'rise', RISE);
        break;
      case 'rise':
        if (z.c > z.last) { whole(z); if (z.siege === null) set(z, 'chase'); else idle(z); z.cool = 0.6; }
        break;
    }
    return moved;
  }

  const hand = new THREE.Vector3();
  const points = new THREE.Vector3();
  /** The body of one of them, over the walk. */
  function act(z: Turned, dt: number) {
    const { t } = z;
    const a = t.avatar!;
    return (rig: Parameters<NonNullable<typeof a.act>>[0]) => {
      const q = z.puppet?.rig.root === rig.root ? z.puppet : (z.puppet = new Puppet(rig));
      if (z.thrown && !z.doll) { z.jolt.x = [0, 0, 0]; z.doll = new Ragdoll(rig, world, z.vx * 0.5, z.vz * 0.5, z.thrown); z.vx = z.vz = 0; }
      if (z.doll && z.mode === 'down' || z.doll && z.mode === 'healing' && z.c < z.last - RISE) {
        const doll = z.doll;
        if (!doll.lies) doll.update(dt);
        if (doll.thud) { o.onLand(doll.middle.x, t.y, doll.middle.z, doll.thud); doll.thud = 0; }
        // the one that lies there is where the body is
        const m = doll.middle;
        if (ok(m.x, m.z, t.y)) { t.x = m.x; t.z = m.z; }
        a.root.position.set(t.x, t.y, t.z);
        doll.to(rig);
        z.lay = null;
        return;
      }
      const base = q.snap();
      if (z.mode === 'rise' || (z.mode === 'healing' && z.doll)) {
        const c = z.mode === 'rise' ? z.c : z.c - (z.last - RISE);
        if (!z.doll) { q.set(at(rising, c)); q.blend(base, ease((c - 1.7) / (RISE - 1.7))); return; }
        if (!z.lay) { a.root.updateMatrixWorld(true); z.doll.to(rig); z.lay = q.snap(); }
        q.set(at(z.doll.faceUp ? sitting : rising, c));
        q.blend(z.lay, 1 - ease(c / 0.6));
        q.blend(base, ease((c - 1.7) / (RISE - 1.7)));
        return;
      }
      const sway = Math.sin(z.groan * 2 + z.c * 1.7);
      if (z.mode === 'claw' || z.mode === 'batter') {
        q.set(at(clawing, z.c));
        q.blend(base, 1 - ease(Math.min(z.c / 0.15, (z.last - z.c) / 0.3)));
      } else if (z.mode === 'windup' || z.mode === 'lunge' || z.mode === 'hold' || z.mode === 'chase') {
        // hands go to the throat they are after
        const who = z.prey ?? p;
        const d = Math.hypot(t.x - who.x, t.z - who.z);
        const k = z.mode === 'chase' ? ease((5.5 - d) / 3) * (z.bold ? 1 : 0.55) : 1;
        if (z.mode === 'windup') {
          const w = ease(z.c / z.last);
          q.trunk(0, -0.04 - 0.1 * w, 0.1 * w, sway * 0.05, 0.12 - 0.34 * w, 0, 0);
          q.foot(0, -0.13, 0, -0.2);
          q.foot(1, 0.14, 0, 0.24);
          rig.head.rotation.set(-0.35 * w, 0, Math.sin(z.c * 37) * 0.1 * w);
        } else if (z.mode === 'lunge') {
          q.trunk(0, -0.12, -0.2, 0, 0.62, 0, 0);
          q.foot(0, -0.12, 0, -0.42);
          q.foot(1, 0.13, 0.1, 0.42);
          rig.head.rotation.set(0.35, 0, 0);
        } else if (z.mode === 'hold') {
          const s = Math.sin(z.c * 9) * 0.05;
          const bite = Math.max(0, Math.sin(z.c * 3.4));
          q.trunk(s, -0.1, -0.05 - bite * 0.06, s, 0.34 + bite * 0.2, s * 2, s * 2);
          q.foot(0, -0.15, 0, -0.26);
          q.foot(1, 0.16, 0, 0.36);
          rig.head.rotation.set(0.1 - bite * 0.45, s * 4, s * 3 + 0.2);
        } else q.settle();
        const reach = z.mode === 'windup' ? 0.3 + 0.12 * Math.sin(z.c * 8) : Math.min(0.62, d * 0.8);
        for (const i of [0, 1] as const) {
          const side = i ? 1 : -1;
          const wave = z.mode === 'hold' ? 0 : Math.sin(z.c * (5 + i) + z.groan + i * 2) * 0.07;
          hand.set(side * (z.mode === 'hold' ? 0.17 : 0.14 + 0.05 * z.side), (z.mode === 'windup' ? 1.5 : 1.38) + wave - i * 0.05, -reach - (z.mode === 'lunge' ? 0.15 : 0));
          points.set(side * 0.2, z.mode === 'hold' ? -0.5 : 0.5, -1);
          q.hand(i, hand, points, 0.8);
        }
        q.blend(base, 1 - k, z.mode === 'chase' ? 1 : 1 - ease(z.c / 0.12));
      }
      if (!z.jolt.still) z.jolt.apply(rig);
    };
  }

  function show(z: Turned, dt: number, moved: number) {
    const { t } = z;
    const a = t.avatar!;
    const { mode } = z;
    z.over = mode === 'down' ? 1 : 0;
    z.jolt.update(dt);
    a.haunted = mode === 'turning' ? z.c / z.last : mode === 'healing' ? Math.max(0, 1 - z.c / (z.last - 0.6)) : 1;
    a.work = mode === 'turning' || (mode === 'healing' && !z.doll) ? 'bend' : mode === 'hold' || mode === 'windup' || mode === 'lunge' || mode === 'claw' || mode === 'batter' ? 'reach' : 'lurch';
    a.root.position.set(t.x, t.y, t.z);
    const shake = mode === 'turning' ? Math.sin(z.c * 41) * 0.05 * (z.c / z.last) : 0;
    const loose = z.doll ? 0 : 1;
    a.root.rotation.set(0, t.heading + shake * loose, (shake + Math.sin(z.c * 2.6 + z.groan) * 0.05 * (moved ? 1 : 0.3)) * loose, 'YXZ');
    a.act = act(z, dt);
    a.update(dt, moved, dt > 0 ? moved / dt : 0, false);
  }

  /** Keeps enough of them near: the ones left behind come round by another lane, out of sight. */
  function gather(camera: THREE.Camera) {
    const here = regionOf(p.x, p.z);
    if (!here) return;
    // on a night of siege nobody is moved about
    if (list.some((z) => z.siege !== null)) return;
    const mine = list.filter((z) => z.t.village === here);
    const d = (z: Turned) => (z.t.indoors ? 1e4 : Math.hypot(z.t.x - p.x, z.t.z - p.z));
    if (mine.filter((z) => d(z) < 48).length >= menace(o.s()).pack) return;
    const far = mine.filter((z) => d(z) > 55 && z.mode !== 'turning' && z.mode !== 'healing' && z.mode !== 'down' && z.mode !== 'rise').sort((a, b) => d(b) - d(a))[0];
    if (!far) return;
    const q = somewhere(here, 27, 44);
    if (!q) return;
    // never in front of the player's eyes
    const e = camera.matrixWorld.elements;
    const ahead = (q.x - p.x) * -e[8] + (q.z - p.z) * -e[10];
    if (ahead > Math.hypot(q.x - p.x, q.z - p.z) * 0.55) return;
    place(far, q);
  }

  const away = (z: Turned, power: number): Blow => { const d = Math.hypot(z.t.x - p.x, z.t.z - p.z) || 1; return { x: (z.t.x - p.x) / d, z: (z.t.z - p.z) / d, power, y: 1.2 }; };
  function throwDown(z: Turned, b: Blow) {
    if (z.doll && (z.mode === 'down' || z.mode === 'healing')) { z.doll.kick(b); return; }
    z.doll = null;
    z.lay = null;
    z.thrown = b;
  }

  return {
    list,
    get night() { return night; },
    set spell(v: boolean) { spell = v; },
    get spell() { return spell; },
    /** The nearest one that is after the player, for the heartbeat. */
    danger() {
      let best = Infinity;
      for (const z of list) if (!z.t.indoors && THREAT.has(z.mode)) best = Math.min(best, Math.hypot(z.t.x - p.x, z.t.z - p.z));
      return best;
    },
    /** Whoever is after the player and closest. */
    nearest(): P2 | null {
      let best: P2 | null = null, k = 9;
      for (const z of list) if (!z.t.indoors && THREAT.has(z.mode)) { const d = Math.hypot(z.t.x - p.x, z.t.z - p.z); if (d < k) { k = d; best = z.t; } }
      return best;
    },
    /** Every one this near hears it and comes. */
    alert(at: P2, r: number) { for (const z of list) if ((z.mode === 'roam' || z.mode === 'still') && Math.hypot(z.t.x - at.x, z.t.z - at.z) < r) set(z, 'chase'); },
    /** Puts this many round a point, whoever of the village can come. */
    call(at: P2, n: number, r: number) {
      const here = regionOf(at.x, at.z);
      const free = list.filter((z) => z.t.village === here && z.mode !== 'hold' && z.mode !== 'healing').sort((a, b) => Math.hypot(b.t.x - at.x, b.t.z - at.z) - Math.hypot(a.t.x - at.x, a.t.z - at.z));
      for (let i = 0, k = 0; i < 60 && k < n && free[k]; i++) {
        const a = i * 2.4;
        const q = { x: at.x + Math.cos(a) * (r + i % 5), z: at.z + Math.sin(a) * (r + i % 5) };
        if (!world.walkable(q.x, q.z, world.surface(q.x, q.z))) continue;
        place(free[k], q);
        set(free[k++], 'chase');
      }
    },
    allies, mates,
    /** Sends one of them against the pagoda from a spot, along a bearing, as another kind than it is if the night wants that. */
    send(z: Turned, q: P2, a: number, kind?: Kind) {
      place(z, q);
      z.kind = kind ?? kindOf(z.t);
      z.siege = a;
      z.close = 99;
      z.stall = 0;
      z.prey = null;
      z.cool = 0;
      whole(z);
      set(z, 'siege');
    },
    /** The siege is over. They wander again, or lie a moment longer. */
    recall() { for (const z of list) { if (z.siege === null) continue; z.siege = null; z.slow = 1; if (z.mode === 'siege' || z.mode === 'batter') set(z, 'roam'); else if (z.mode === 'down') z.last = Math.min(z.last, z.c + 6); } },
    /** Back to themselves: it takes a moment, on the ground and then on their knees. */
    heal(z: Turned, b?: Blow) { throwDown(z, b ?? away(z, 1.5)); rest(z, 0); set(z, 'healing', 3.4); },
    /** Someone already healed is taken again, where they stand. */
    retake(t: Townsman) { fallen.add(t); set(turn(t), 'turning', 1.6); },
    /** How many walk in this place tonight. */
    left: (village: string) => list.filter((z) => z.t.village === village && z.mode !== 'healing').length,
    /** Has one of them come round to within this many metres. */
    bring(z: Turned, from: number, to: number) { const q = somewhere(z.t.village, from, to); if (q) place(z, q); },
    find: (id: string) => list.find((z) => z.t.r.id === id) ?? null,
    /** Knocked off its feet, away from the player unless the blow says otherwise. */
    knock(z: Turned, seconds: number, b?: Blow) { throwDown(z, b ?? away(z, 4)); rest(z, 0); set(z, 'down', Math.max(seconds, RISE + 1)); },
    /** Struck. True when it was enough to bring it down: the caller says for how long. */
    strike(z: Turned, dmg: number, b: Blow) {
      const was = z.hp;
      z.hp -= dmg;
      z.hurt = 0;
      if (z.hp <= 0 || z.mode === 'rise') { z.hp = 0; return true; }
      // in its own terms: which way it is bent, and turned
      const s = Math.sin(z.t.heading), c = Math.cos(z.t.heading);
      const ahead = -(b.x * s + b.z * c), right = b.x * c - b.z * s;
      const k = b.power * (z.kind === 'heavy' ? 1.5 : 2.6);
      z.jolt.push(ahead * k, right * k * 1.1, -right * k * 1.3);
      const give = z.kind === 'heavy' ? 0.45 : 1;
      z.vx = b.x * b.power * give;
      z.vz = b.z * b.power * give;
      // the big ones come on through a light blow, until they have had enough
      if (z.kind === 'heavy' && was > 3 && dmg < 2) return false;
      // one already swinging may come on through a light blow: step aside, or hit it harder
      if (!z.prey && dmg < 2 && (z.mode === 'claw' ? z.c > 0.22 && !z.clawed : z.mode === 'windup' && z.c > z.last * 0.4) && Math.random() < grade(o.s()).grit) { z.vx *= 0.3; z.vz *= 0.3; return false; }
      rest(z, 0.2);
      if (z.mode !== 'hold' && z.mode !== 'turning') set(z, 'stagger', 0.5 + dmg * 0.12);
      return false;
    },
    /** `on` is whether the curse has them now; `frozen` while someone is speaking. */
    update(dt: number, on: boolean, frozen: boolean, speed: number) {
      if (on && !night) fall();
      if (!on && night) dawn();
      if (!night) return;
      const noise = speed > 2.8 ? 1.5 : speed < 0.3 ? 0.8 : 1;
      shift -= dt;
      if (shift <= 0 && !frozen && !spell) { shift = 1.5; gather(host.camera); }
      const back: Turned[] = [];
      bold = list.filter((z) => z.bold && !z.prey && !z.t.indoors).length;
      hunting = list.filter((z) => !z.t.indoors && !z.prey && HUNTING.has(z.mode)).length;
      for (const z of list) {
        const { t } = z;
        if (t.indoors) continue;
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        const moved = frozen || d > 90 ? 0 : think(z, dt, noise);
        if (z.mode === 'healing' && z.c > z.last) back.push(z);
        if (t.avatar?.root.visible) show(z, frozen ? 0 : dt, moved);
        z.groan -= dt;
        if (z.groan <= 0 && d < 34 && !frozen && z.mode !== 'down') {
          z.groan = 6 + Math.random() * 10;
          audio.play('curse.groan', { x: t.x, y: t.y + 1.5, z: t.z }, { rate: 0.85 + Math.random() * 0.3 });
        }
      }
      for (const z of back) {
        list.splice(list.indexOf(z), 1);
        fallen.delete(z.t);
        o.onHealed(z.t);
        letGo(z);
      }
      mutter -= dt;
      if (mutter <= 0 && !frozen && !spell) {
        mutter = 5 + Math.random() * 6;
        const near = list.filter((z) => !z.t.indoors && z.t.avatar?.root.visible && Math.hypot(z.t.x - p.x, z.t.z - p.z) < 20);
        const z = near[Math.floor(Math.random() * near.length)];
        if (z) bubbles.say(() => (night ? { x: z.t.x, y: z.t.y + 1.9 - z.over * 1.4, z: z.t.z } : null), MUTTER[Math.floor(Math.random() * MUTTER.length)], 3.4, z.t.r.name[0]);
      }
    },
    /** For tests: puts one of them at a spot, in a mode. */
    put(id: string, x: number, z: number, mode: Mode = 'chase') { const q = list.find((k) => k.t.r.id === id); if (q) { place(q, { x, z }); set(q, mode, mode === 'still' ? 1e9 : Infinity); } return !!q; },
  };
}
export type Pack = ReturnType<typeof createPack>;
