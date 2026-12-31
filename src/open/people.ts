import * as THREE from 'three';
import { Avatar } from '../thazin/avatar';
import type { P2 } from './homefield';
import { fling, struck, tipped, tumble, type Striker, type Tumble } from '../living/tumble';
import { LaneNet, ownGate, placeAt, planFor, type Place } from '../living/routines';
import { facing, standAt, type Places, type Resident, type Standing, type Topic } from './residents';

// Puts the villagers in the world. A figure is only made when the player
// comes near, and only the nearest few are shown, so a map full of people
// costs no more than one small crowd.

const MAKE = 60;
const DROP = 85;
const MOST = 9;

export interface Townsman {
  r: Resident;
  village: string;
  /** Where the person is now. */
  x: number; z: number; y: number; heading: number;
  stand: Standing;
  /** Walkers: distance along the path, and which way. */
  s: number; dir: 1 | -1; pause: number;
  avatar: Avatar | null;
  /** The day's routine: where they should be now, the way there if they are walking it, and whether they are indoors. */
  place: Place;
  route: P2[] | null;
  indoors: boolean;
  /** Drops what they are doing to look at something, for this many seconds. */
  look: { x: number; z: number; t: number } | null;
  /** Seconds before they greet the player again, and before something can startle them again. */
  greeted?: number;
  jumpy?: number;
  /** Knocked off their feet. */
  fall?: Tumble | null;
  /** The place they have to walk back to after it. */
  astray?: P2 | null;
}

interface Village { places: Places; net: LaneNet; }

export class Townsfolk {
  readonly all: Townsman[] = [];
  private timer = 0;
  private length = new Map<P2[], number>();
  /** Someone the player is talking with: stands still and faces them. */
  talking: Townsman | null = null;
  /** Someone who is not in the world at all just now (a shop with no keeper yet). */
  absent = (_r: Resident) => false;
  /** Called away from the day's routine to stand somewhere, or null. */
  summon = (_r: Resident): (P2 & { heading: number }) | null => null;
  /** Moved by something other than the day's routine (a curse at night): left alone here, and not to be spoken with. */
  puppet = (_t: Townsman) => false;
  private villages = new Map<string, Village>();

  /** Someone who was run into has got up again. */
  onHurt = (_t: Townsman) => {};

  /** What someone thinks of the player: 1 glad to see them, 0 polite, -1 would rather not. */
  regard = (_r: Resident) => 0;
  private was: { x: number; z: number; talking: Townsman | null } | null = null;

  constructor(private parent: THREE.Object3D, private ground: (x: number, z: number) => number, private walkable: (x: number, z: number) => boolean = () => true) {}

  /** Everyone the vehicle has run into is thrown clear of it; returns how many. */
  knock(c: Striker) {
    let n = 0;
    for (const t of this.all) {
      if (t.fall || t.indoors || !t.avatar?.root.visible || this.puppet(t)) continue;
      const to = struck(c, t);
      if (!to) continue;
      if (!t.stand.path && !t.route) t.astray ??= { x: t.x, z: t.z };
      t.fall = fling(t, c.vx, c.vz, to.nx, to.nz);
      t.look = null;
      n++;
    }
    return n;
  }

  add(village: string, list: Resident[], places: Places, fixed?: P2[]) {
    this.villages.set(village, { places, net: new LaneNet(fixed ? [] : places.lanes) });
    this.settle(village, list, places, fixed);
  }

  private settle(village: string, list: Resident[], places: Places, fixed?: P2[]) {
    list.forEach((r, i) => {
      const f = fixed?.[i];
      const stand = f ? { x: f.x, z: f.z, heading: 0, sit: false, path: null } : standAt(r.spot, places);
      if (!stand) return;
      this.all.push({ r, village, x: stand.x, z: stand.z, y: this.ground(stand.x, stand.z), heading: stand.heading, stand, s: 6 + i * 9, dir: 1, pause: 0, avatar: null, place: r.spot, route: null, indoors: false, look: null });
    });
  }

  /** More people for a village that is already here, on the same lanes; townspeople stand where they are put. */
  join(village: string, list: Resident[], fixed?: P2[]) { this.settle(village, list, this.villages.get(village)!.places, fixed); }

  /** The lanes of a village, for whoever moves its people about. */
  lanes = (village: string) => this.villages.get(village)?.places.lanes ?? [];

  /** Hands someone back to their routine, from wherever they are. */
  release(t: Townsman) { t.route = null; t.place = 'called'; }

  private along(path: P2[], s: number) {
    let left = s;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      if (left <= L || i === path.length - 1) {
        const t = Math.min(1, left / L);
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: facing(a, b) };
      }
      left -= L;
    }
    return { x: path[0].x, z: path[0].z, h: 0 };
  }

  /** Sends everyone where the hour says they should be: on foot if the player could see it, at once if not. */
  private keepHours(hour: number, px: number, pz: number) {
    for (const t of this.all) {
      if (this.talking === t || this.puppet(t)) continue;
      const away = this.absent(t.r);
      const call = away || t.r.hours ? null : this.summon(t.r);
      const place: Place = call ? 'called' : away ? 'in' : t.r.hours ? (hour >= t.r.hours[0] && hour < t.r.hours[1] ? t.r.spot : 'in') : placeAt(planFor(t.r), hour);
      const seen = !!t.avatar?.root.visible && Math.hypot(t.x - px, t.z - pz) < 60;
      if (place === t.place && !(t.route && !seen)) continue;
      const v = this.villages.get(t.village)!;
      if (t.r.hours || away) {
        // town people keep one spot; they come and go while nobody is looking
        if (seen && place === 'in' && !away) continue;
        t.place = place;
        t.indoors = place === 'in';
        continue;
      }
      t.place = place;
      t.astray = null;
      const to: Standing | null = call ? { ...call, sit: false, path: null } : place === 'called' ? null : standAt(place === 'in' ? ownGate(t.r) : place, v.places);
      if (!to) { t.indoors = true; continue; }
      const start = to.path ? this.nearestOn(to.path, t) : null;
      if (start !== null) t.s = start;
      const goal = to.path ? this.along(to.path, t.s) : to;
      t.stand = to;
      if (t.indoors && place !== 'in' && Math.hypot(t.x - px, t.z - pz) < 60) {
        // out through their own gate
        const gate = standAt(ownGate(t.r), v.places);
        if (gate) { t.x = gate.x; t.z = gate.z; }
        t.indoors = false;
        t.route = v.net.route({ x: t.x, z: t.z }, goal).slice(1);
        continue;
      }
      if (seen && !t.indoors) { t.route = v.net.route({ x: t.x, z: t.z }, goal).slice(1); continue; }
      t.route = null;
      t.indoors = place === 'in';
      t.x = goal.x;
      t.z = goal.z;
      t.heading = to.heading;
      t.y = this.ground(t.x, t.z);
    }
  }

  private nearestOn(path: P2[], at: P2) {
    let best = 0;
    let d = Infinity;
    let L = 0;
    for (let i = 1; i < path.length; i++) L += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    for (let s = 0; s <= L; s += 3) {
      const a = this.along(path, s);
      const k = Math.hypot(a.x - at.x, a.z - at.z);
      if (k < d) { d = k; best = s; }
    }
    return best;
  }

  update(dt: number, px: number, pz: number, hour = 12) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.4;
      this.keepHours(hour, px, pz);
      for (const t of this.all) if (t.indoors && t.avatar) t.avatar.root.visible = false;
      const near = this.all.filter((t) => !t.indoors).map((t) => ({ t, d: Math.hypot(t.x - px, t.z - pz) })).sort((a, b) => a.d - b.d);
      near.forEach(({ t, d }, i) => {
        if (!t.avatar && d < MAKE && i < MOST) {
          t.avatar = new Avatar(t.r.look);
          t.avatar.who = t.r.name[0];
          this.parent.add(t.avatar.root);
        } else if (t.avatar) t.avatar.root.visible = d < DROP && i < MOST + 4;
      });
    }
    const pace = this.was && dt > 0 ? Math.hypot(px - this.was.x, pz - this.was.z) / dt : 0;
    const parted = this.was?.talking !== this.talking ? this.was?.talking : null;
    this.was = { x: px, z: pz, talking: this.talking };
    for (const t of this.all) {
      if (!t.avatar?.root.visible || this.puppet(t)) continue;
      if (!t.fall) this.notice(t, dt, px, pz, pace, parted === t);
      if (t.fall) {
        const on = tumble(t.fall, dt, { walkable: this.walkable }, t.y);
        t.x = t.fall.x;
        t.z = t.fall.z;
        t.y = this.ground(t.x, t.z);
        t.avatar.work = 'none';
        t.avatar.root.position.set(t.x, t.y, t.z);
        t.avatar.root.rotation.set(0, t.heading, 0);
        if (on) tipped(t.fall, 1, t.avatar.root.position, t.avatar.root.quaternion);
        else { t.fall = null; this.onHurt(t); }
        t.avatar.update(dt, 0, 0, false);
        continue;
      }
      const d = Math.hypot(t.x - px, t.z - pz);
      let moved = 0;
      let want = t.stand.heading;
      const path = t.stand.path;
      const heed = d < 2.6 || this.talking === t;
      if (t.look && (t.look.t -= dt) <= 0) t.look = null;
      const seated = t.stand.sit && !t.route && !t.astray;
      if (t.look && !seated) want = facing(t, t.look);
      else if (heed && !seated) want = facing(t, { x: px, z: pz });
      else if (t.astray && !t.route && !path) {
        const left = Math.hypot(t.astray.x - t.x, t.astray.z - t.z);
        moved = Math.min(left, dt * 1.15);
        if (left > 0.05) {
          want = facing(t, t.astray);
          t.x += (t.astray.x - t.x) / left * moved;
          t.z += (t.astray.z - t.z) / left * moved;
        } else t.astray = null;
      }
      else if (t.route) {
        // on the way to the next place of the day
        const to = t.route[0];
        const left = Math.hypot(to.x - t.x, to.z - t.z);
        moved = Math.min(left, dt * 1.15);
        if (left > 0.05) {
          want = facing(t, to);
          t.x += (to.x - t.x) / left * moved;
          t.z += (to.z - t.z) / left * moved;
        }
        if (left - moved < 0.15) t.route.shift();
        if (!t.route.length) {
          t.route = null;
          if (t.place === 'in') { t.indoors = true; t.avatar.root.visible = false; continue; }
        }
      } else if (path) {
        let L = this.length.get(path);
        if (L === undefined) {
          L = 0;
          for (let i = 1; i < path.length; i++) L += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
          this.length.set(path, L);
        }
        if (t.pause > 0) t.pause -= dt;
        else {
          t.s += dt * 0.95 * t.dir;
          if (t.s > L || t.s < 0) { t.s = Math.max(0, Math.min(L, t.s)); t.dir = t.dir > 0 ? -1 : 1; t.pause = 4; }
        }
        const a = this.along(path, t.s);
        want = a.h + (t.dir > 0 ? 0 : Math.PI);
        // keep to one side of the lane
        const x = a.x + Math.cos(want) * 0.7;
        const z = a.z - Math.sin(want) * 0.7;
        moved = Math.min(dt * 1.6, Math.hypot(x - t.x, z - t.z));
        const L2 = Math.hypot(x - t.x, z - t.z) || 1;
        if (L2 > 4) { t.x = x; t.z = z; moved = 0; } else { t.x += (x - t.x) / L2 * moved; t.z += (z - t.z) / L2 * moved; }
      }
      t.heading += Math.atan2(Math.sin(want - t.heading), Math.cos(want - t.heading)) * Math.min(1, dt * 5);
      t.y = this.ground(t.x, t.z) + (seated ? 0.2 : 0);
      t.avatar.work = seated ? 'sit' : 'none';
      t.avatar.lounging = seated;
      t.avatar.root.position.set(t.x, t.y, t.z);
      t.avatar.root.rotation.y = t.heading;
      t.avatar.update(dt, moved, dt > 0 ? moved / dt : 0, false);
    }
  }

  /** What the body says before anyone speaks: a greeting, a start, a goodbye. */
  private notice(t: Townsman, dt: number, px: number, pz: number, pace: number, parted: boolean) {
    const a = t.avatar!;
    const d = Math.hypot(t.x - px, t.z - pz);
    t.greeted = Math.max(0, (t.greeted ?? 0) - dt);
    t.jumpy = Math.max(0, (t.jumpy ?? 0) - dt);
    const mind = this.regard(t.r);
    if (parted && d < 6) { a.react(mind < 0 ? 'away' : 'wave', 2); t.greeted = 60; return; }
    if (this.talking === t) { t.greeted = 60; return; }
    // someone tearing past; a jump across the map is no cause for alarm
    if (pace > 5.5 && pace < 45 && d < 3.6 && !t.jumpy) { a.react('startle', 1.1); t.jumpy = 8; return; }
    if (d < 4.6 && d > 0.5 && pace < 5.5 && !t.greeted) {
      t.greeted = 50 + Math.random() * 30;
      a.react(mind < 0 ? 'away' : t.r.look.old ? 'yes' : mind > 0 ? 'wave' : Math.random() < 0.5 ? 'bow' : 'yes', mind < 0 ? 3 : 2);
    }
  }

  /** Who is close enough to greet. */
  nearest(x: number, z: number, reach = 2.4) {
    let best: Townsman | null = null;
    let d = reach;
    for (const t of this.all) {
      const k = Math.hypot(t.x - x, t.z - z);
      if (t.avatar?.root.visible && !this.puppet(t) && k < d) { d = k; best = t; }
    }
    return best;
  }

  /** Blocks a walker from stepping through someone standing still. */
  blocked(x: number, z: number) {
    return this.all.some((t) => !this.puppet(t) && !t.fall && !t.stand.path && !t.route && t.avatar?.root.visible && Math.hypot(t.x - x, t.z - z) < 0.42);
  }
}

export const label = (t: Townsman) => `${t.r.name[0]} · ${t.r.name[1]}`;

export interface TalkLine { who: string; my: string; en: string; choices: TalkChoice[]; /** Whose voice, for someone without a name; null when nothing is said aloud. */ voice?: string | null }
export interface TalkChoice { my: string; en: string; disabled?: boolean; note?: string; pick?: () => TalkLine | null }

/**
 * A conversation as a tree of lines: a greeting, then each topic once, then goodbye.
 * `greeting` replaces their usual hello and `extra` is what else can be said to them now.
 */
export function talk(t: Townsman, greeting?: [string, string] | null, extra: () => TalkChoice[] = () => []): TalkLine {
  const who = `${label(t)} · ${t.r.role[1]}`;
  const bye = { my: 'သွားတော့မယ်နော်။', en: 'Goodbye.', pick: () => null };
  const menu = (my: string, en: string, left: Topic[]): TalkLine => ({
    who, my: `“${my}”`, en: `“${en}”`,
    choices: [...extra(), ...left.map((q) => ({ my: q.ask[0], en: q.ask[1], pick: () => menu(q.say[0], q.say[1], left.filter((x) => x !== q)) })), bye],
  });
  return menu((greeting ?? t.r.hello)[0], (greeting ?? t.r.hello)[1], t.r.topics);
}
