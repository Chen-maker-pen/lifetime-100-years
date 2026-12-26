import type * as THREE from 'three';
import { audio } from '../audio';
import type { Bubbles } from '../living/journal';
import type { MoodHost } from '../mood/types';
import type { Townsman } from '../open/people';
import { F, STREETS, inFarm, type P2 } from '../trip/layout';
import { FIGHT, menace, type CurseState } from './rules';
import { MUTTER } from './story';

// The villagers at night. They are the same people, in the same bodies: when
// the curse takes them the day's routine lets go (Townsfolk.puppet) and this
// moves them instead, until first light gives them back.

type Mode = 'turning' | 'roam' | 'chase' | 'windup' | 'lunge' | 'hold' | 'down' | 'still' | 'healing';

const HUNTING = new Set<Mode>(['chase', 'windup', 'lunge', 'hold', 'still']);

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
  /** How far over it has fallen, 0 to 1. */
  over: number;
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
  /** Hands off: already held, or only just free. */
  safe: () => boolean;
}

export function createPack(o: PackHost) {
  const { host, bubbles } = o;
  const { p, folk, world } = host;
  const list: Turned[] = [];
  const byT = new Map<Townsman, Turned>();
  let night = false;
  let shift = 0;
  /** How many are after the player now. */
  let hunting = 0;
  let mutter = 4;
  /** Nobody moves: the last talk at the ruins. */
  let spell = false;

  /** Taken a second time, on the last night. */
  const fallen = new Set<Townsman>();
  /** Those who stand with the player on the last night. The duel moves them. */
  const allies = new Set<Townsman>();
  // whoever is not in the world at all (a shop with no keeper yet) is not turned
  const taken = (t: Townsman) => (t.village === 'thazin' || t.village === 'mandalay') && !o.healed(t) && !folk.absent(t.r);
  folk.puppet = (t) => night && (fallen.has(t) || taken(t)) || allies.has(t);

  const ok = (x: number, z: number, y: number) => world.walkable(x, z, y) && Math.abs(world.surface(x, z, y) - y) < 0.7;
  const town: P2[] = STREETS.flatMap((s) => {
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

  function place(z: Turned, q: P2) {
    const { t } = z;
    t.x = q.x;
    t.z = q.z;
    t.y = world.surface(q.x, q.z);
    t.indoors = false;
    set(z, 'roam');
    z.goal = null;
  }

  function turn(t: Townsman) {
    let z = byT.get(t);
    if (!z) { z = { t, mode: 'roam', c: 0, last: Infinity, goal: null, side: 1, sideT: 0, groan: Math.random() * 8, over: 0 }; byT.set(t, z); }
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

  function letGo(z: Turned) {
    const { t } = z;
    z.over = 0;
    if (t.avatar) {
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

  function face(t: Townsman, at: P2, dt: number) {
    const h = Math.atan2(-(at.x - t.x), -(at.z - t.z));
    t.heading += Math.atan2(Math.sin(h - t.heading), Math.cos(h - t.heading)) * Math.min(1, dt * 9);
  }

  function think(z: Turned, dt: number, noise: number) {
    const { t } = z;
    const m = menace(o.s());
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    const level = Math.abs(t.y - p.y) < 1.1;
    z.c += dt;
    let moved = 0;
    const sees = !o.hidden() && d < m.sense * noise && !inRing(p.x, p.z);
    if (spell && z.mode !== 'down' && z.mode !== 'healing') set(z, 'still');
    switch (z.mode) {
      case 'turning':
        if (z.c > z.last) { set(z, 'roam'); audio.play('curse.shriek', t, { level: 0.6 }); }
        break;
      case 'roam': {
        if (sees && hunting < m.hunt) { hunting++; set(z, 'chase'); audio.play('curse.groan', { x: t.x, y: t.y + 1.5, z: t.z }, { level: 1.2 }); break; }
        if (!z.goal || Math.hypot(z.goal.x - t.x, z.goal.z - t.z) < 1.5 || z.c > 14) { z.goal = somewhere(t.village, 0, 45) ?? somewhere(t.village, 0, 1e4); z.c = 0; }
        if (z.goal) moved = step(z, z.goal, 0.75, dt);
        break;
      }
      case 'chase':
        if (o.hidden() || inRing(p.x, p.z) || d > m.sense * 2.2) {
          // they stand moaning at the edge of the light for a while
          if (z.c > 3 || o.hidden()) { set(z, 'roam'); z.goal = null; } else if (d > 2.5) moved = step(z, p, m.speed * 0.6, dt);
          break;
        }
        z.c = 0;
        if (d < FIGHT.lunge && level && !o.safe()) { set(z, 'windup', FIGHT.windup); audio.play('curse.groan', { x: t.x, y: t.y + 1.5, z: t.z }, { level: 1.4, rate: 1.25 }); break; }
        if (d > 0.9) moved = step(z, p, m.speed * (d < 6 ? 1.06 : 1), dt); else face(t, p, dt);
        break;
      case 'windup':
        face(t, p, dt);
        if (z.c > z.last) set(z, 'lunge', 0.34);
        break;
      case 'lunge':
        if (d > 0.6) moved = step(z, p, 4.6, dt);
        if (Math.hypot(t.x - p.x, t.z - p.z) < FIGHT.grab && level && !o.safe()) { set(z, 'hold'); o.onHold(z); break; }
        // missed: it stumbles, and there is time to strike or run
        if (z.c > z.last) set(z, 'still', 0.9);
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
        if (z.c > z.last && !spell) set(z, 'roam');
        break;
    }
    return moved;
  }

  function show(z: Turned, dt: number, moved: number) {
    const { t } = z;
    const a = t.avatar!;
    const lying = z.mode === 'down' && (z.c < z.last - 0.9 || spell);
    z.over += ((lying ? 1 : 0) - z.over) * Math.min(1, dt * (lying ? 9 : 3.5));
    a.haunted = z.mode === 'turning' ? z.c / z.last : z.mode === 'healing' ? Math.max(0, 1 - z.c / z.last) : 1;
    a.work = z.mode === 'turning' || z.mode === 'healing' ? 'bend' : z.mode === 'hold' || z.mode === 'windup' || z.mode === 'lunge' || z.mode === 'chase' ? 'reach' : 'lurch';
    a.root.position.set(t.x, t.y + z.over * 0.12, t.z);
    const shake = z.mode === 'turning' ? Math.sin(z.c * 41) * 0.05 * (z.c / z.last) : 0;
    a.root.rotation.set(z.over * 1.5 - (z.mode === 'windup' ? -0.14 : 0), t.heading + shake, shake + Math.sin(z.c * 2.6 + z.groan) * 0.05 * (moved ? 1 : 0.3), 'YXZ');
    a.update(dt, moved, dt > 0 ? moved / dt : 0, false);
  }

  /** Keeps enough of them near: the ones left behind come round by another lane, out of sight. */
  function gather(camera: THREE.Camera) {
    const here = regionOf(p.x, p.z);
    if (!here) return;
    const mine = list.filter((z) => z.t.village === here);
    const d = (z: Turned) => (z.t.indoors ? 1e4 : Math.hypot(z.t.x - p.x, z.t.z - p.z));
    if (mine.filter((z) => d(z) < 48).length >= menace(o.s()).pack) return;
    const far = mine.filter((z) => d(z) > 55 && z.mode !== 'turning' && z.mode !== 'healing' && z.mode !== 'down').sort((a, b) => d(b) - d(a))[0];
    if (!far) return;
    const q = somewhere(here, 27, 44);
    if (!q) return;
    // never in front of the player's eyes
    const e = camera.matrixWorld.elements;
    const ahead = (q.x - p.x) * -e[8] + (q.z - p.z) * -e[10];
    if (ahead > Math.hypot(q.x - p.x, q.z - p.z) * 0.55) return;
    place(far, q);
  }

  return {
    list,
    get night() { return night; },
    set spell(v: boolean) { spell = v; },
    get spell() { return spell; },
    /** The nearest one that is after the player, for the heartbeat. */
    danger() {
      let best = Infinity;
      for (const z of list) if (!z.t.indoors && (z.mode === 'chase' || z.mode === 'windup' || z.mode === 'lunge')) best = Math.min(best, Math.hypot(z.t.x - p.x, z.t.z - p.z));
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
    allies,
    /** Back to themselves: it takes a moment, on their knees. */
    heal(z: Turned) { set(z, 'healing', 1.8); face(z.t, p, 1); },
    /** Someone already healed is taken again, where they stand. */
    retake(t: Townsman) { fallen.add(t); set(turn(t), 'turning', 1.6); },
    /** How many walk in this place tonight. */
    left: (village: string) => list.filter((z) => z.t.village === village && z.mode !== 'healing').length,
    /** Has one of them come round to within this many metres. */
    bring(z: Turned, from: number, to: number) { const q = somewhere(z.t.village, from, to); if (q) place(z, q); },
    find: (id: string) => list.find((z) => z.t.r.id === id) ?? null,
    /** Knocked off its feet, away from the player. */
    knock(z: Turned, seconds: number) {
      set(z, 'down', seconds);
      face(z.t, p, 1);
      const a = Math.atan2(z.t.x - p.x, z.t.z - p.z);
      const x = z.t.x + Math.sin(a) * 0.5;
      const y = z.t.z + Math.cos(a) * 0.5;
      if (ok(x, y, z.t.y)) { z.t.x = x; z.t.z = y; }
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
      hunting = list.filter((z) => !z.t.indoors && HUNTING.has(z.mode)).length;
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
        if (z) bubbles.say(() => (night ? { x: z.t.x, y: z.t.y + 1.9 - z.over * 1.4, z: z.t.z } : null), MUTTER[Math.floor(Math.random() * MUTTER.length)], 3.4);
      }
    },
    /** For tests: puts one of them at a spot, in a mode. */
    put(id: string, x: number, z: number, mode: Mode = 'chase') { const q = list.find((k) => k.t.r.id === id); if (q) { place(q, { x, z }); set(q, mode, mode === 'still' ? 1e9 : Infinity); } return !!q; },
  };
}
export type Pack = ReturnType<typeof createPack>;
