import * as THREE from 'three';
import { Avatar } from '../thazin/avatar';
import type { P2 } from './homefield';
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
}

export class Townsfolk {
  readonly all: Townsman[] = [];
  private timer = 0;
  private length = new Map<P2[], number>();
  /** Someone the player is talking with: stands still and faces them. */
  talking: Townsman | null = null;

  constructor(private parent: THREE.Object3D, private ground: (x: number, z: number) => number) {}

  add(village: string, list: Resident[], places: Places, fixed?: P2[]) {
    list.forEach((r, i) => {
      const f = fixed?.[i];
      const stand = f ? { x: f.x, z: f.z, heading: 0, sit: false, path: null } : standAt(r.spot, places);
      if (!stand) return;
      this.all.push({ r, village, x: stand.x, z: stand.z, y: this.ground(stand.x, stand.z), heading: stand.heading, stand, s: 6 + i * 9, dir: 1, pause: 0, avatar: null });
    });
  }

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

  update(dt: number, px: number, pz: number) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.4;
      const near = this.all.map((t) => ({ t, d: Math.hypot(t.x - px, t.z - pz) })).sort((a, b) => a.d - b.d);
      near.forEach(({ t, d }, i) => {
        if (!t.avatar && d < MAKE && i < MOST) {
          t.avatar = new Avatar(t.r.look);
          this.parent.add(t.avatar.root);
        } else if (t.avatar) t.avatar.root.visible = d < DROP && i < MOST + 4;
      });
    }
    for (const t of this.all) {
      if (!t.avatar?.root.visible) continue;
      const d = Math.hypot(t.x - px, t.z - pz);
      let moved = 0;
      let want = t.stand.heading;
      const path = t.stand.path;
      const heed = d < 2.6 || this.talking === t;
      if (heed && !t.stand.sit) want = facing(t, { x: px, z: pz });
      else if (path) {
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
      t.y = this.ground(t.x, t.z) + (t.stand.sit ? 0.2 : 0);
      t.avatar.work = t.stand.sit ? 'sit' : 'none';
      t.avatar.root.position.set(t.x, t.y, t.z);
      t.avatar.root.rotation.y = t.heading;
      t.avatar.update(dt, moved, dt > 0 ? moved / dt : 0, false);
    }
  }

  /** Who is close enough to greet. */
  nearest(x: number, z: number, reach = 2.4) {
    let best: Townsman | null = null;
    let d = reach;
    for (const t of this.all) {
      const k = Math.hypot(t.x - x, t.z - z);
      if (t.avatar?.root.visible && k < d) { d = k; best = t; }
    }
    return best;
  }

  /** Blocks a walker from stepping through someone standing still. */
  blocked(x: number, z: number) {
    return this.all.some((t) => !t.stand.path && t.avatar?.root.visible && Math.hypot(t.x - x, t.z - z) < 0.42);
  }
}

export const label = (t: Townsman) => `${t.r.name[0]} · ${t.r.name[1]}`;

export interface TalkLine { who: string; my: string; en: string; choices: { my: string; en: string; pick?: () => TalkLine | null }[] }

/** A conversation as a tree of lines: a greeting, then each topic once, then goodbye. */
export function talk(t: Townsman): TalkLine {
  const who = `${label(t)} · ${t.r.role[1]}`;
  const bye = { my: 'သွားတော့မယ်နော်။', en: 'Goodbye.', pick: () => null };
  const menu = (my: string, en: string, left: Topic[]): TalkLine => ({
    who, my: `“${my}”`, en: `“${en}”`,
    choices: [...left.map((q) => ({ my: q.ask[0], en: q.ask[1], pick: () => menu(q.say[0], q.say[1], left.filter((x) => x !== q)) })), bye],
  });
  return menu(t.r.hello[0], t.r.hello[1], t.r.topics);
}
