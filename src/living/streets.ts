import * as THREE from 'three';
import type { P2 } from '../open/homefield';
import { WALKS } from '../mandalay/places';
import { STREETS } from '../trip/layout';
import { ALMS, laneLife, marketShoppers, marketTraders, streetLife } from './routines';
import { acting, clock } from '../audio/acting';
import { Crowd, dress, REACH, type Extra } from './crowd';
import { fling, struck, tumble, type Striker } from './tumble';

// The unnamed people: traders and shoppers in the riverside market, folk on
// the pavements and village lanes, planters in the fields, and the monks on
// their alms round. They come and go with the hour, step out of the way, and
// answer back. Only those near the player are simulated or drawn.

export interface Ground { surface(x: number, z: number, feet?: number): number; walkable(x: number, z: number, feet?: number): boolean; }

export interface Passer extends Extra {
  id: number;
  /** The name they speak under, if they have one. */
  who?: string;
  /** Where they belong: decides what they say. */
  where: 'market' | 'trader' | 'town' | 'village' | 'field' | 'donor' | 'keeper';
  path: P2[] | null;
  /** Distance along the path and which way they walk. */
  s: number; dir: 1 | -1; speed: number; pause: number;
  /** Sideways off their line, now and wanted, when making way. */
  off: number; dodge: number; dodgeT: number;
  face: number | null;
  /** Hours a still figure is there: present while level(hour) is above rank. */
  rank: number;
  level: ((h: number) => number) | null;
  gone: boolean;
  quiet: number;
  see: number;
  /** How far a knock has left them from where they should be; they walk it off. */
  slip: P2;
  /** Where a still figure belongs. */
  home?: P2 & { heading: number; sit: boolean };
}

export interface Danger { x: number; z: number; vx: number; vz: number; speed: number; /** Driven by the player: too fast, and not everyone gets out of the way. */ driven?: boolean; }

const SEE = 85;
const MOST_WALKERS = 30;

function lengths(path: P2[]) {
  let L = 0;
  for (let i = 1; i < path.length; i++) L += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return L;
}

function pointOn(path: P2[], s: number) {
  let left = s;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6;
    if (left <= L || i === path.length - 1) {
      const t = Math.max(0, Math.min(1, left / L));
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / L, dz: (b.z - a.z) / L };
    }
    left -= L;
  }
  return { ...path[0], dx: 0, dz: 1 };
}

/** The same line with a point at least every `gap` metres. */
function finer(path: P2[], gap: number) {
  const L = lengths(path);
  const n = Math.ceil(L / gap);
  return Array.from({ length: n + 1 }, (_, i) => { const { x, z } = pointOn(path, L * i / n); return { x, z }; });
}

/** Stalls of the riverside market (see world.ts): six to a row. */
const STALL_ROWS = [-6, -10.6, 15];
export const stallAt = (i: number): P2 => ({ x: 72 + (i % 6) * 3.6, z: STALL_ROWS[Math.floor(i / 6)] });
/** The stall that is for sale. */
export const EMPTY_STALL = 9;

/** Both pavements of every street, cut where something stands in the way. */
function pavements(ground: Ground) {
  const out: P2[][] = [];
  for (const s of STREETS) {
    const L = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z);
    const dx = (s.b.x - s.a.x) / L;
    const dz = (s.b.z - s.a.z) / L;
    for (const side of [-1, 1]) {
      let run: P2[] = [];
      const end = () => { if (run.length > 6) out.push(run); run = []; };
      for (let k = 1; k < L; k += 2) {
        const at = [s.w / 2 + 2.05, s.w / 2 + 1, s.w / 2 + 0.2, s.w / 2 - 0.5]
          .map((o) => ({ x: s.a.x + dx * k - dz * o * side, z: s.a.z + dz * k + dx * o * side }))
          .find((p) => ground.walkable(p.x, p.z, ground.surface(p.x, p.z)));
        if (at) run.push(at); else end();
      }
      end();
    }
  }
  return out;
}

export interface Still { x: number; z: number; heading?: number; sit?: boolean; hat?: boolean; where: Passer['where']; level: (h: number) => number; /** Standing on a floor of its own. */ y?: number; body?: Passer['body']; /** Only drawn this near, in metres. */ see?: number; }

export const between = (from: number, to: number) => (h: number) => (h >= from && h < to ? 1 : 0);

export class StreetPeople {
  private crowd: Crowd;
  private stills: Passer[] = [];
  /** Figures drawn just as they are given: a passenger, say. */
  extras: Extra[] = [];
  private walkers: Passer[] = [];
  private shoppers: Passer[] = [];
  private round: { path: P2[]; L: number }[];
  private monks: Passer[] = [];
  private donors: Passer[] = [];
  private near: Passer[] = [];
  private next = 1;
  private timer = 0;
  private town: P2[][];
  /** Paths by Taungthaman Lake and over U Bein Bridge. */
  private shore: P2[][];
  private lanes: P2[][];
  private spawnFar = false;
  /** Nobody is out: the streets are left to something else. */
  empty = false;
  /** A passer-by the player is talking with. */
  talking: Passer | null = null;
  onBark = (_who: Passer, _why: 'dodge' | 'bump' | 'horn' | 'hurt') => {};

  constructor(scene: THREE.Object3D, private ground: Ground, stills: Still[], lanes: P2[][], rounds: P2[][]) {
    this.crowd = new Crowd(scene);
    this.town = [...pavements(ground), ...WALKS.map((w) => finer(w, 6))];
    this.shore = this.town.slice(-WALKS.length).filter((w) => w[0].z > 120);
    this.lanes = lanes;
    this.round = rounds.map((path) => ({ path, L: lengths(path) }));
    for (let i = 0; i < 18; i++) {
      const at = stallAt(i);
      if (i === EMPTY_STALL) continue;
      this.stills.push(this.still({ x: at.x + 0.4, z: at.z - 1.3, heading: Math.PI, sit: i % 3 === 0, where: 'trader', level: marketTraders }, (i * 7 % 18) / 18));
    }
    for (const s of stills) this.stills.push(this.still(s, 0.3));
    for (let i = 0; i < 22; i++) {
      const row = i % 3;
      const z = STALL_ROWS[row] + (row === 1 ? 1.75 : 1.55);
      const p = this.make({ where: 'market', heading: 0 });
      p.path = [{ x: 71.4, z }, { x: 93, z }];
      p.s = ((i * 5.3) % 21);
      p.rank = i / 22;
      p.level = marketShoppers;
      p.speed = 0.8 + (i % 5) * 0.08;
      p.pause = (i % 6) * 1.7;
      this.shoppers.push(p);
    }
    for (let i = 0; i < 7; i++) {
      this.monks.push(this.make({ where: 'donor', monk: true, hat: false, body: i % 2 ? 'farmer' : 'man', scale: i > 4 ? 0.78 : 1 }));
    }
  }

  /** More people who keep to one spot. */
  add(list: Still[]) { for (const s of list) this.stills.push(this.still(s, 0.3)); }

  private make(o: Partial<Passer>): Passer {
    const id = this.next++;
    return {
      ...dress(id), id, where: 'town', path: null, s: 0, dir: 1, speed: 1, pause: 0, off: 0, dodge: 0, dodgeT: 0, face: null,
      rank: 0, level: null, gone: false, quiet: 0, see: SEE, slip: { x: 0, z: 0 }, ...o,
    };
  }

  private still(s: Still, rank: number) {
    const p = this.make({ x: s.x, z: s.z, where: s.where, sit: !!s.sit, level: s.level, rank });
    p.heading = s.heading ?? p.id * 2.4;
    if (s.hat !== undefined) p.hat = s.hat;
    p.y = s.y ?? this.ground.surface(s.x, s.z);
    if (s.body) p.body = s.body;
    if (s.see) p.see = s.see;
    return p;
  }

  /** Keeps the right number of walkers about, turning up and leaving out of sight. */
  private restock(px: number, pz: number, hour: number) {
    this.walkers = this.walkers.filter((w) => Math.hypot(w.x - px, w.z - pz) < 76 || w === this.talking);
    const within = (paths: P2[][]) => paths.filter((q) => q.some((a) => Math.hypot(a.x - px, a.z - pz) < 70));
    const inTown = px > 55 && (pz < 120 || this.shore.some((w) => w.some((a) => Math.hypot(a.x - px, a.z - pz) < 60)));
    const paths = within(inTown ? this.town : this.lanes);
    if (!paths.length) { this.spawnFar = false; return; }
    // a bus ride or a jump to another part of the map starts afresh
    if (!this.walkers.length) this.spawnFar = false;
    const reach = paths.reduce((s, q) => s + lengths(q), 0);
    const want = Math.round(Math.min(inTown ? MOST_WALKERS : 7, reach / (inTown ? 10 : 30)) * (inTown ? streetLife(hour) : laneLife(hour)));
    // the first time round people are already there; later they come from further off
    // most of them on the street the player is in, where they can be seen
    const here = paths.filter((q) => q.some((a) => Math.hypot(a.x - px, a.z - pz) < 16));
    for (let tries = 0; this.walkers.length < want && tries < 60; tries++) {
      const from = here.length && Math.random() < 0.65 ? here : paths;
      const path = from[Math.floor(Math.random() * from.length)];
      const L = lengths(path);
      const s = Math.random() * L;
      const a = pointOn(path, s);
      const d = Math.hypot(a.x - px, a.z - pz);
      if (d > (this.spawnFar ? 72 : 55) || d < (this.spawnFar ? 42 : 5)) continue;
      const w = this.make({ where: inTown ? 'town' : 'village', path, s, dir: Math.random() < 0.5 ? 1 : -1, speed: 0.95 + Math.random() * 0.45, x: a.x, z: a.z });
      this.walkers.push(w);
    }
    if (this.walkers.length > want + 3) {
      const far = this.walkers.findIndex((w) => Math.hypot(w.x - px, w.z - pz) > 45);
      if (far >= 0) this.walkers.splice(far, 1);
    }
    this.spawnFar = true;
  }

  /** Someone fast is coming: step off their line, and say so. */
  private wary(w: Passer, danger: Danger[]) {
    for (const d of danger) {
      const dx = w.x - d.x;
      const dz = w.z - d.z;
      const gap = Math.hypot(dx, dz);
      const reach = 1.4 + d.speed * 1.1;
      if (gap > reach || d.speed < 0.6) continue;
      const ux = d.vx / d.speed;
      const uz = d.vz / d.speed;
      const ahead = dx * ux + dz * uz;
      const side = dx * uz - dz * ux;
      if (ahead < -0.3 || Math.abs(side) > 1.3) continue;
      // too fast to read: they freeze, or call out and stay where they are
      if (d.driven && d.speed > 8 && w.id % 5 > 1) {
        w.pause = Math.max(w.pause, 1);
        if (w.quiet <= 0) { w.quiet = 7; this.onBark(w, 'dodge'); }
        continue;
      }
      if (gap < 0.65 && d.speed > 3 && w.quiet <= 0) { w.quiet = 6; this.onBark(w, 'bump'); }
      this.stepAside(w, uz * Math.sign(side || 1), -ux * Math.sign(side || 1), d.speed > 3.4 ? 2 : 1);
      if (d.speed > 4.5 && w.quiet <= 0) { w.quiet = 7; this.onBark(w, 'dodge'); }
    }
  }

  /** Off the line by a step, towards (ax, az) if there is room there. */
  private stepAside(w: Passer, ax: number, az: number, by: number) {
    if (w.dodgeT > 0.4) return;
    const line = pointOn(w.path!, w.s);
    const right = { x: -line.dz, z: line.dx };
    let k = Math.sign(right.x * ax + right.z * az) || 1;
    const room = (n: number) => this.ground.walkable(w.x + right.x * n, w.z + right.z * n, w.y);
    if (!room(k * by)) k = -k;
    if (!room(k * by)) by *= 0.4;
    w.dodge = k * by;
    w.dodgeT = 1.6;
    w.pause = Math.max(w.pause, 1.2);
  }

  /** Everyone the vehicle has run into is thrown clear of it; returns how many. Monks are always missed. */
  knock(c: Striker): number {
    let n = 0;
    const hit = (e: Extra) => {
      if (e.fall || e.monk || Math.abs(e.y - c.y) > 1.2) return false;
      const to = struck(c, e);
      if (!to) return false;
      e.fall = fling(e, c.vx, c.vz, to.nx, to.nz);
      n++;
      return true;
    };
    for (const w of this.near) {
      if (w.gone) continue;
      const was = { x: w.x, z: w.z, heading: w.heading, sit: w.sit };
      if (hit(w)) { if (!w.path) w.home ??= was; w.sit = false; w.quiet = 0; }
    }
    for (const e of this.extras) hit(e);
    return n;
  }

  /** Carries a fall on; true while it lasts. */
  private falling(e: Extra, dt: number) {
    if (!e.fall) return false;
    const on = tumble(e.fall, dt, this.ground, e.y);
    e.x = e.fall.x;
    e.z = e.fall.z;
    e.y = this.ground.surface(e.x, e.z, e.y);
    e.stride = 0;
    if (!on) e.fall = null;
    return true;
  }

  /** A still figure knocked away gets up and goes back to where they were. */
  private back(w: Passer, dt: number) {
    if (this.falling(w, dt)) { if (!w.fall) this.onBark(w, 'hurt'); return; }
    const to = w.home!;
    const left = Math.hypot(to.x - w.x, to.z - w.z);
    const go = Math.min(left, dt * 1.2);
    if (left < 0.06) { Object.assign(w, to, { y: w.y }); w.home = undefined; w.stride = 0; return; }
    w.x += (to.x - w.x) / left * go;
    w.z += (to.z - w.z) / left * go;
    w.y = this.ground.surface(w.x, w.z, w.y);
    w.heading = Math.atan2(-(to.x - w.x), -(to.z - w.z));
    w.stride = 1;
    w.phase += go * Math.PI / (2 * REACH);
  }

  /** A horn: heads turn, and whoever is in the way moves. */
  startle(x: number, z: number) {
    let said = false;
    for (const w of [...this.walkers, ...this.shoppers]) {
      if (w.gone || Math.hypot(w.x - x, w.z - z) > 14) continue;
      w.face = Math.atan2(-(x - w.x), -(z - w.z));
      w.pause = Math.max(w.pause, 1.4);
      if (!said && w.quiet <= 0) { said = true; w.quiet = 9; this.onBark(w, 'horn'); }
    }
  }

  private walk(w: Passer, dt: number, px: number, pz: number) {
    w.quiet -= dt;
    if (w.fall) {
      this.falling(w, dt);
      if (!w.fall) {
        const a = pointOn(w.path!, w.s);
        w.slip = { x: w.x - (a.x + a.dz * -w.off), z: w.z - (a.z + a.dx * w.off) };
        w.pause = 0.8;
        this.onBark(w, 'hurt');
      }
      return;
    }
    w.dodgeT -= dt;
    if (w.dodgeT <= 0) w.dodge = 0;
    const path = w.path!;
    const L = lengths(path);
    const old = { x: w.x, z: w.z };
    if (w === this.talking) { w.pause = 1; w.face = Math.atan2(-(px - w.x), -(pz - w.z)); }
    let going = 0;
    if (w.pause > 0) w.pause -= dt;
    else {
      w.face = null;
      going = w.speed;
      w.s += going * dt * w.dir;
      if (w.s <= 0 || w.s >= L) {
        w.s = Math.max(0, Math.min(L, w.s));
        w.dir = w.dir > 0 ? -1 : 1;
        w.pause = 1 + (w.id % 4);
      } else if (w.where === 'market' ? Math.random() < dt * 0.28 : Math.random() < dt * 0.012) {
        w.pause = 3 + Math.random() * 7;
        if (w.where === 'market') w.face = 0; // to the stall
      }
    }
    const a = pointOn(path, w.s);
    w.off += Math.max(-dt * 2.6, Math.min(dt * 2.6, w.dodge + (w.where === 'market' || w.dodge ? 0 : w.dir * 0.35) - w.off));
    const h = Math.atan2(-a.dx * w.dir, -a.dz * w.dir);
    const far = Math.hypot(w.slip.x, w.slip.z);
    const keep = far > 0 && w.pause <= 0 ? Math.max(0, 1 - dt * 1.3 / far) : 1;
    w.slip.x *= keep;
    w.slip.z *= keep;
    w.x = a.x + a.dz * -w.off + w.slip.x;
    w.z = a.z + a.dx * w.off + w.slip.z;
    w.y = this.ground.surface(w.x, w.z, w.y);
    const moved = Math.hypot(w.x - old.x, w.z - old.z);
    const v = moved > 0.5 ? 0 : moved / Math.max(dt, 1e-3);
    const want = w.face ?? (v > 0.3 ? Math.atan2(-(w.x - old.x), -(w.z - old.z)) : going ? h : w.heading);
    w.heading += Math.atan2(Math.sin(want - w.heading), Math.cos(want - w.heading)) * Math.min(1, dt * 6);
    w.stride += (Math.min(1, v / 0.9) - w.stride) * Math.min(1, dt * 8);
    w.phase += v * dt * Math.PI / (2 * REACH);
  }

  /** The alms round nearest the player: monks in file, eldest first, and people waiting at the roadside with rice. */
  private alms(dt: number, px: number, pz: number, minutes: number, list: Passer[]) {
    this.lead = null;
    const hour = (minutes % 1440) / 60;
    if (hour < ALMS.from || hour > ALMS.to) return;
    const r = this.round.map((q) => ({ q, d: Math.min(...q.path.map((a) => Math.hypot(a.x - px, a.z - pz))) })).sort((a, b) => a.d - b.d)[0];
    if (!r || r.d > 130) return;
    const { path, L } = r.q;
    const gone = (hour - ALMS.from) * 60 * 0.95;
    this.monks.forEach((m, i) => {
      const s = gone - i * 1.9;
      m.gone = s < 0 || s > L;
      if (m.gone) return;
      const a = pointOn(path, s);
      m.x = a.x;
      m.z = a.z;
      m.y = this.ground.surface(a.x, a.z);
      const want = Math.atan2(-a.dx, -a.dz);
      m.heading += Math.atan2(Math.sin(want - m.heading), Math.cos(want - m.heading)) * Math.min(1, dt * 3);
      m.stride = 0.75;
      m.phase = s * Math.PI / (2 * REACH * 0.75);
      list.push(m);
      if (!this.lead) this.lead = m;
    });
    // givers stand beside the way, facing it
    if (this.donorPath !== path) {
      this.donorPath = path;
      this.donors = [];
      for (let s = 9; s < L - 4; s += 13) {
        const a = pointOn(path, s);
        for (let k = 0; k < 1 + (Math.round(s) % 2); k++) for (const side of [1, -1]) {
          const at = { x: a.x - a.dz * 1.7 * side + a.dx * k * 0.8, z: a.z + a.dx * 1.7 * side + a.dz * k * 0.8 };
          if (!this.ground.walkable(at.x, at.z, this.ground.surface(at.x, at.z))) continue;
          const d = this.still({ ...at, hat: false, where: 'donor', level: () => 1 }, 0);
          d.heading = Math.atan2(-(a.x - at.x), -(a.z - at.z));
          d.s = s;
          this.donors.push(d);
          break;
        }
      }
    }
    // they come out as the monks draw near and go in once the file has passed
    for (const d of this.donors) if (d.s > gone - 22 && d.s < gone + 45) list.push(d);
  }
  private donorPath: P2[] | null = null;
  /** The monk at the head of the file, if a round is near. */
  lead: Passer | null = null;

  update(dt: number, px: number, pz: number, minutes: number, danger: Danger[], rain = 0) {
    if (this.empty) {
      this.walkers = [];
      this.near = [];
      this.lead = null;
      this.crowd.draw(this.extras, px, pz);
      return;
    }
    const hour = (minutes % 1440) / 60;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.6;
      // a shower clears the pavements
      const h = rain > 0.3 ? 4.5 : hour;
      this.restock(px, pz, h);
      // traders set up and pack away while the player is a few steps off
      for (const s of this.stills) {
        const here = s.level!(hour) > s.rank;
        if (here === s.gone && (Math.hypot(s.x - px, s.z - pz) > 14 || !this.near.length)) s.gone = !here;
      }
      for (const s of this.shoppers) {
        const here = s.level!(rain > 0.3 ? 13 : hour) > s.rank;
        // nobody vanishes in front of the player
        if (here !== !s.gone && (Math.hypot(s.x - px, s.z - pz) > 25 || !s.x || Math.random() < 0.06)) s.gone = !here;
      }
    }
    const list: Passer[] = [];
    this.eyes = { x: px, z: pz };
    for (const s of this.stills) {
      if (Math.hypot(s.x - px, s.z - pz) > s.see || s.gone) continue;
      if (s.home) this.back(s, dt); else s.stride = 0;
      list.push(s);
    }
    const market = Math.hypot(82 - px, -2 - pz) < SEE + 12;
    for (const w of [...this.walkers, ...(market ? this.shoppers.filter((q) => !q.gone) : [])]) {
      this.wary(w, danger);
      this.walk(w, dt, px, pz);
      list.push(w);
    }
    this.alms(dt, px, pz, minutes, list);
    for (const e of this.extras) this.falling(e, dt);
    for (const w of list) this.lively(w, dt);
    this.near = list;
    this.crowd.draw(this.extras.length ? [...list, ...this.extras] : list, px, pz);
  }

  private eyes: P2 = { x: 0, z: 0 };
  /** Heads turn to the player going by, and hands go with what is said. */
  private lively(w: Passer, dt: number) {
    const dx = this.eyes.x - w.x, dz = this.eyes.z - w.z;
    const d = Math.hypot(dx, dz);
    let turn = 0, nod = 0, arm = 0, hand = 0;
    if (d < 14 && !w.fall && !w.monk) {
      const now = acting(w.who ?? `${w.body}#${w.id}`);
      const t = clock() + w.id * 1.7;
      const yaw = Math.atan2(-dx, -dz) - w.heading;
      const to = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      // a look, and back to their own business
      if (d < 7 && d > 0.3 && Math.abs(to) < 1.9 && (now || w === this.talking || t * 0.13 % 1 < 0.5)) turn = Math.max(-1.1, Math.min(1.1, to));
      if (now) {
        const g = now.gesture;
        nod = now.open * -0.12 + (g === 'yes' ? -0.12 * Math.max(0, Math.sin(now.t * 8)) : 0);
        if (g === 'no') turn += Math.sin(now.t * 7) * 0.25;
        if (!w.sit && now.t < now.long) {
          const up = g === 'point' || g === 'spirited' ? 1 : g === 'bow' ? 0.55 : 0.4;
          arm = up + Math.sin(now.t * 2.6) * 0.12;
          hand = (g === 'point' ? 0.25 : g === 'bow' ? 1.6 : 1.05) + now.open * 0.35;
        }
      }
    }
    const e = Math.min(1, dt * 7);
    w.turn = (w.turn ?? 0) + (turn - (w.turn ?? 0)) * e;
    w.nod = (w.nod ?? 0) + (nod - (w.nod ?? 0)) * Math.min(1, dt * 16);
    w.arm = (w.arm ?? 0) + (arm - (w.arm ?? 0)) * e;
    w.hand = (w.hand ?? 0) + (hand - (w.hand ?? 0)) * e;
  }

  /** The trader standing here has a name, and looks the part. */
  name(at: P2, who: string, body: Passer['body']) {
    const p = this.stills.filter((s) => s.where === 'trader' || s.where === 'keeper').map((s) => ({ s, d: Math.hypot(s.x - at.x, s.z - at.z) })).sort((a, b) => a.d - b.d)[0];
    if (p && p.d < 2.2) { p.s.who = who; p.s.body = body; }
  }

  /** The closest unnamed person within reach, not a monk and not behind a counter. */
  closest(x: number, z: number, reach = 4): Passer | null {
    let best: Passer | null = null;
    let d = reach;
    for (const p of this.near) {
      if (p.monk || p.where === 'keeper' || p.fall) continue;
      const k = Math.hypot(p.x - x, p.z - z);
      if (k < d) { d = k; best = p; }
    }
    return best;
  }

  /** Everyone on foot in or near a road, for drivers to look out for. */
  walking() { return this.walkers.map((w) => ({ x: w.x, z: w.z })); }
  get count() { return this.near.length; }
}
