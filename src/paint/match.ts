import * as THREE from 'three';
import { audio } from '../audio';
import type { Ride } from '../drive';
import type { MoodHost } from '../mood/types';
import type { Climb, P3 } from '../open/climbs';
import { Avatar } from '../thazin/avatar';
import type { P2 } from '../trip/layout';
import { BASES, CORNERS, GROUND, JOINED, meets, TEAMS, ZONE, type Arena, type Hit, type Spot, type TeamId } from './arena';
import { hold, HELD, makeGun, MUZZLE, soak, type GunKind, type Mess } from './gear';
import { LEVELS, type Level } from './levels';
import { MATES, type MateId } from './people';

// The match itself: who is still in, every ball in the air, and what the
// friends do about it. One touch of paint and you are out.

export const GUNS: Record<GunKind, { speed: number; drop: number; wait: number; load: number; reload: number; spread: number }> = {
  marker: { speed: 92, drop: 4, wait: 0.15, load: 30, reload: 1.5, spread: 0.011 },
  sniper: { speed: 200, drop: 2.5, wait: 1.45, load: 5, reload: 2.6, spread: 0.0012 },
};
/** Splashes a car stands before nobody inside can see out. */
export const CAR_STANDS = 5;
/** Where the one who never stirs is to be found. */
const STATUE: P2 = { x: 268, z: 28 };
/** Seconds of a match, and of the last chance when it is level. */
export const LENGTH = 300, EXTRA = 60;

export interface Player {
  id: MateId | 'you'; team: TeamId;
  x: number; y: number; z: number; h: number;
  vx: number; vz: number;
  /** Down on one knee, 0..1. */
  low: number;
  out: boolean;
  ride: Ride | null;
  got: number; shots: number;
  /** When it last fired, for ears nearby. */
  loud: number;
}
interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; drop: number; t: number; by: Player; color: THREE.Color; kind: GunKind; whizzed: boolean; bomb?: boolean; }
interface Seen { x: number; y: number; z: number; t: number }

interface Bot extends Player {
  id: MateId;
  body: Avatar; guns: Record<GunKind, THREE.Mesh>; gun: GunKind;
  yaw: number; pitch: number;
  on: Climb | null; goal: Spot | null; way: P3[]; from: P3; stay: number;
  foe: Player | null; watch: number; think: number; burst: number; wait: number; ammo: number;
  strafe: number; turn: number; pop: number; duck: number;
  outFor: number; gone: boolean; mess: THREE.Group[];
  /** On a motorbike: the corner behind, the one ahead, and how long it has gone round. */
  road: { a: number; b: number; t: number; v: number; wait: number } | null;
  /** Seconds of haggling left: nobody shoots while they are at it. Null until it has been tried. */
  deal: number | null;
  want: 'sniper' | 'ride' | null; roofed: number; speed: number;
  /** So that no two of them look about in step. */
  eyeSeed: number;
}

export type How = 'marker' | 'sniper' | 'edge' | 'bomb';
/** Metres from a burst within which nobody in plain view stays clean. */
export const BURST = 3.6;

export interface MatchEvents {
  out(who: Player, by: Player | null, how: How): void;
  /** The player's shield took it. */
  shielded(): void;
  burst(at: P3): void;
  /** A ball went close by the player. */
  whizz(): void;
  /** The player's own ball found someone. */
  touched(): void;
  shot(who: Player): void;
  soaked(ride: Ride, left: number): void;
  sniper(who: Player | null): void;
  spotted(who: Bot): void;
  rode(who: Bot): void;
  /** Has pulled up at a stop, or has something to sell. */
  says(who: Bot, what: 'stop' | 'deal' | 'sold'): void;
}

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function createMatch(host: MoodHost, arena: Arena, mess: Mess, on: MatchEvents) {
  const { p, world, drive, scene } = host;
  const colors = { blue: new THREE.Color(TEAMS.blue.paint), gold: new THREE.Color(TEAMS.gold.paint) };
  const you: Player = { id: 'you', team: 'blue', x: p.x, y: p.y, z: p.z, h: 0, vx: 0, vz: 0, low: 0, out: false, ride: null, got: 0, shots: 0, loud: -9 };
  const bodies = new Map<MateId, Avatar>();
  let bots: Bot[] = [];
  let all: Player[] = [];
  let balls: Ball[] = [];
  let rides: Ride[] = [];
  const soaked = new Map<Ride, { n: number; marks: THREE.Object3D[] }>();
  /** What each team has seen of the other lately. */
  let known: Record<TeamId, Map<Player, Seen>> = { blue: new Map(), gold: new Map() };
  let level: Level = LEVELS[0];
  /** The player has a splash to spare. */
  let shield = false;
  let time = 0, live = false, seeker: Bot | null = null, seekAt = 0;
  /** Nobody else goes for a sniper gun already in someone's hands. */
  let sniper: { at: P3; on: Climb | null; by: Player | null; found: boolean } = { at: { x: 0, y: 0, z: 0 }, on: null, by: null, found: false };
  const sniperMesh = makeGun('sniper', '#ffe08a');
  sniperMesh.visible = false;
  sniperMesh.rotation.set(0, 0.7, Math.PI / 2 - 0.1);
  scene.add(sniperMesh);

  const bodyOf = (id: MateId) => { let b = bodies.get(id); if (!b) { b = new Avatar(MATES[id].look); b.who = MATES[id].name[0]; b.root.visible = false; scene.add(b.root); bodies.set(id, b); } return b; };
  const dist = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);
  const far = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const eyes = (c: Player): P3 => ({ x: c.x, y: c.y + (c.ride ? 1.3 : 1.55 - c.low * 0.5), z: c.z });
  const chest = (c: Player): P3 => ({ x: c.x, y: c.y + (c.ride ? 1 : 1.18 - c.low * 0.42), z: c.z });
  const alive = (t: TeamId) => all.filter((c) => c.team === t && !c.out);
  /** The player has done a share of it: painted someone, or at least tried. */
  const joined = () => you.got > 0 || you.shots >= 5;
  /**
   * The friends leave somebody for the player. Until the player has painted one, their own paint
   * goes wide of the last of the others, so that a match is not won by looking on.
   */
  const leaves = () => you.got === 0 && !(you.out && joined()) && alive('gold').length <= (level.n < 4 ? Math.ceil(level.gold / 2) : 1);
  let huntIn = 0;
  const other = (t: TeamId): TeamId => (t === 'blue' ? 'gold' : 'blue');

  // ----- Paint in the air
  function fire(by: Player, from: P3, dx: number, dy: number, dz: number, kind: GunKind, spread: number) {
    const g = GUNS[kind], L = Math.hypot(dx, dy, dz) || 1;
    const s = () => (Math.random() + Math.random() + Math.random() - 1.5) * spread * 1.35;
    balls.push({ ...from, vx: (dx / L + s()) * g.speed, vy: (dy / L + s()) * g.speed, vz: (dz / L + s()) * g.speed, drop: g.drop, t: 0, by, color: colors[by.team], kind, whizzed: false });
    by.shots++;
    by.loud = time;
    audio.play(kind === 'sniper' ? 'paint.long' : 'paint.shot', by === you ? null : from, { rate: 0.94 + Math.random() * 0.12, level: by === you ? 0.8 : 1 });
    on.shot(by);
  }

  /** Whether this step of a ball's way meets someone standing or sitting there: a cylinder, and closer in at the head. */
  function meetsBody(c: Player, b: Ball, dx: number, dy: number, dz: number): number | null {
    // the player's own paint is not so particular
    const r = b.by === you ? level.body : 0.3, more = b.by === you ? (r - 0.3) * 0.5 : 0;
    const y0 = c.y + (c.ride ? 0.3 : 0) - more, y1 = c.y + (c.ride ? 1.62 : 1.72 - c.low * 0.52) + more;
    const ox = b.x - c.x, oz = b.z - c.z, A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r;
    if (A < 1e-9) return null;
    const D = B * B - A * C;
    if (D < 0) return null;
    const t = Math.max(0, (-B - Math.sqrt(D)) / A);
    if (t > 1 || (C > 0 && B > 0)) return null;
    const y = b.y + dy * t;
    return y > y0 && y < y1 ? t : null;
  }
  const local = new THREE.Vector3();
  function flyBalls(dt: number) {
    const cars = drive.rides.filter((r) => r.kind === 'car' && arena.inside(r.body.x, r.body.z, -6));
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      b.t += dt;
      b.vy -= b.drop * dt;
      const dx = b.vx * dt, dy = b.vy * dt, dz = b.vz * dt;
      let t = 1, wall: Hit | null = arena.cast(b.x, b.y, b.z, dx, dy, dz), who: Player | null = null, car: Ride | null = null;
      if (wall) t = wall.t;
      for (const r of cars) {
        const c = Math.cos(r.body.h), s = Math.sin(r.body.h), ox = b.x - r.body.x, oz = b.z - r.body.z;
        const hit: Hit = { t, nx: 0, ny: 0, nz: 0 };
        // the driver's own shots go out through the window
        if (b.by.ride === r && b.t < 0.12) continue;
        if (meets({ x0: -r.spec.hw, x1: r.spec.hw, z0: -r.spec.hl, z1: r.spec.hl, y0: r.y + 0.15, y1: r.y + 1.4 }, ox * c - oz * s, b.y, ox * s + oz * c, dx * c - dz * s, dy, dx * s + dz * c, hit)) { t = hit.t; car = r; wall = { t, nx: hit.nx * c + hit.nz * s, ny: hit.ny, nz: -hit.nx * s + hit.nz * c }; }
      }
      for (const c of all) {
        // paint of one's own colour does no harm
        if (c.out || c.team === b.by.team || (c.ride && c.ride.kind === 'car') || (b.by !== you && c.team === 'gold' && leaves())) continue;
        const k = meetsBody(c, b, dx, dy, dz);
        if (k !== null && k < t) { t = k; who = c; car = null; }
      }
      if (!who && !b.whizzed && !you.out && b.by.team !== you.team) {
        const e = eyes(you), k = Math.max(0, Math.min(1, ((e.x - b.x) * dx + (e.y - b.y) * dy + (e.z - b.z) * dz) / (dx * dx + dy * dy + dz * dz || 1)));
        if (Math.hypot(b.x + dx * k - e.x, b.y + dy * k - e.y, b.z + dz * k - e.z) < 1.7) { b.whizzed = true; on.whizz(); }
      }
      // somebody nearly hit looks round
      for (const c of bots) if (!c.out && c.team !== b.by.team && dist(c, b) < 3.2 && Math.abs(c.y + 1 - b.y) < 2.5) { hear(c, b.by); c.duck = Math.max(c.duck, rnd(0.3, 0.8)); }
      const x = b.x + dx * t, y = b.y + dy * t, z = b.z + dz * t;
      if (b.bomb && (who || t < 1 || wall)) {
        balls.splice(i, 1);
        burst(b, x, y, z, who || !wall ? { x: 0, y: 1, z: 0 } : { x: wall.nx, y: wall.ny, z: wall.nz });
        continue;
      }
      if (who) {
        balls.splice(i, 1);
        mess.spray(x, y, z, -b.vx / 90, 0.2, -b.vz / 90, b.color, 16);
        audio.play('paint.splat', { x, y, z });
        strike(who, b, y);
        continue;
      }
      if (t < 1 || wall) {
        balls.splice(i, 1);
        const n = wall!;
        mess.spray(x, y, z, n.nx, n.ny, n.nz, b.color);
        audio.play('paint.splat', { x, y, z }, { level: 0.6, rate: 0.9 + Math.random() * 0.3 });
        if (car) stain(car, b, x, y, z, n); else mess.splash(x, y, z, n.nx, n.ny, n.nz, b.color, b.kind === 'sniper' ? 1.3 : 1);
        continue;
      }
      b.x = x; b.y = y; b.z = z;
      if (b.t > 3) balls.splice(i, 1);
    }
  }
  const PATCH = new THREE.SphereGeometry(1, 10, 6);
  function stain(r: Ride, b: Ball, x: number, y: number, z: number, n: Hit) {
    let s = soaked.get(r);
    if (!s) soaked.set(r, s = { n: 0, marks: [] });
    const o = new THREE.Mesh(PATCH, new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.15 }));
    r.root.updateMatrixWorld();
    o.position.copy(r.root.worldToLocal(local.set(x, y, z)));
    const flat = 0.05, size = rnd(0.16, 0.3);
    if (Math.abs(n.ny) > 0.5) o.scale.set(size, flat, size); else { o.scale.set(size, size, flat); o.rotation.y = Math.atan2(n.nx, n.nz) - r.body.h; }
    r.root.add(o);
    s.marks.push(o);
    if (you.ride !== r || b.by.team === you.team) return;
    s.n++;
    on.soaked(r, CAR_STANDS - s.n);
  }

  /** A paint bomb: everyone of the other side near it who is not behind something. */
  function burst(b: Ball, x: number, y: number, z: number, n: P3) {
    const o = { x: x + n.x * 0.25, y: y + n.y * 0.25 + 0.15, z: z + n.z * 0.25 };
    mess.spray(o.x, o.y, o.z, n.x, n.y + 0.6, n.z, b.color, 70);
    mess.splash(x, y, z, n.x, n.y, n.z, b.color, 3.4);
    // and on the walls and the ground round about
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, dx = Math.cos(a) * BURST, dz = Math.sin(a) * BURST, dy = i % 2 ? -1.6 : 1.2, h = arena.cast(o.x, o.y, o.z, dx, dy, dz);
      if (h) mess.splash(o.x + dx * h.t, o.y + dy * h.t, o.z + dz * h.t, h.nx, h.ny, h.nz, b.color, 1.5);
    }
    audio.play('paint.splat', o, { level: 2, rate: 0.6 });
    on.burst(o);
    for (const c of alive(other(b.by.team))) if (far(chest(c), o) < BURST && c.ride?.kind !== 'car' && (arena.sees(o, chest(c)) || arena.sees(o, eyes(c)))) strike(c, { ...b, vx: c.x - x, vz: c.z - z }, c.y + 1.2);
  }
  function strike(who: Player, b: Ball, y: number) {
    if (who === you && shield) { putOut(who, b.by, b.kind); return; }
    b.by.got++;
    if (b.by === you) on.touched();
    if (who !== you) {
      const c = who as Bot;
      const side = angle(Math.atan2(b.vx, b.vz) - c.h);
      c.mess.push(soak(c.body.upper, side, y - c.y, `#${b.color.getHexString()}`));
    }
    putOut(who, b.by, b.bomb ? 'bomb' : b.kind);
  }
  function putOut(who: Player, by: Player | null, how: How) {
    if (who.out) return;
    if (who === you && shield && how !== 'edge') { shield = false; on.shielded(); return; }
    who.out = true;
    if (sniper.by === who) dropSniper(who);
    for (const k of Object.values(known)) k.delete(who);
    if (who !== you) {
      const c = who as Bot;
      if (c.ride) offBike(c);
      c.outFor = 0;
      c.foe = null;
      c.way = [];
      c.low = 0;
      if (seeker === c) seeker = null;
    }
    on.out(who, by, how);
  }

  // ----- The sniper gun
  function dropSniper(c: Player) {
    sniper.by = null;
    const onRoof = c === you ? (world.climbs.climbs.find((q) => Math.abs(q.y - p.y) < 0.6 && p.x > q.roof.x0 && p.x < q.roof.x1 && p.z > q.roof.z0 && p.z < q.roof.z1) ?? null) : (c as Bot).on;
    sniper.at = { x: c.x, y: c.y, z: c.z };
    sniper.on = onRoof;
    sniper.found = true;
    layGun();
    on.sniper(null);
  }
  function layGun() { sniperMesh.visible = !sniper.by; sniperMesh.position.set(sniper.at.x, sniper.at.y + 0.1, sniper.at.z); }
  function takeSniper(c: Player) {
    if (sniper.by || c.out) return false;
    sniper.by = c;
    sniper.found = true;
    layGun();
    if (c !== you) arm(c as Bot, 'sniper');
    if (seeker) { seeker.want = null; seeker = null; }
    on.sniper(c);
    return true;
  }
  function arm(c: Bot, kind: GunKind) { c.gun = kind; c.ammo = GUNS[kind].load; c.wait = 1; c.guns.marker.visible = kind === 'marker'; c.guns.sniper.visible = kind === 'sniper'; }

  // ----- What the friends see and hear
  function hear(c: Player, foe: Player) { if (!foe.out) known[c.team].set(foe, { x: foe.x + rnd(-3, 3), y: foe.y, z: foe.z + rnd(-3, 3), t: time }); }
  function look(c: Bot) {
    const from = eyes(c), reach = c.gun === 'sniper' ? 130 : Math.min(MATES[c.id].near ?? Infinity, c.team === 'gold' ? level.sight : 52);
    let best: Player | null = null, score = Infinity;
    for (const f of alive(other(c.team))) {
      const d = far(c, f);
      if (d > reach) continue;
      const off = Math.abs(angle(Math.atan2(-(f.x - c.x), -(f.z - c.z)) - c.yaw));
      const loud = time - f.loud < 0.6 && d < 40;
      if (loud && !known[c.team].has(f)) hear(c, f);
      // those far below or above are easily missed
      const steep = Math.abs(f.y - c.y) > 7 && !loud ? 0.55 : 1;
      if (off > (c.foe === f ? 2 : 1.15) * steep && d > 5) continue;
      if (!arena.sees(from, chest(f)) && !arena.sees(from, eyes(f))) continue;
      const s = d + off * 8 + (c.foe === f ? -10 : 0);
      if (s < score) { score = s; best = f; }
    }
    if (best) {
      if (c.foe !== best) { c.watch = 0; if (!known[c.team].has(best) || time - known[c.team].get(best)!.t > 9) on.spotted(c); }
      known[c.team].set(best, { x: best.x, y: best.y, z: best.z, t: time });
    }
    c.foe = best;
  }
  const lately = (c: Bot, within: number) => [...known[c.team]].filter(([f, s]) => !f.out && time - s.t < within).sort((a, b) => dist(a[1], c) - dist(b[1], c))[0]?.[1] ?? null;

  // ----- Where they go next
  function plan(c: Bot) {
    c.stay = rnd(2.5, 6.5) * (MATES[c.id].habit === 'wait' ? 1.6 : 1);
    c.goal = null;
    if (MATES[c.id].habit === 'still') { c.stay = Infinity; return; }
    const here: Spot = { x: c.x, z: c.z, y: c.y, on: c.on };
    const go = (to: Spot) => { const w = arena.way(here, to); if (!w || !w.length) return false; c.way = w; c.goal = to; c.from = { x: c.x, y: c.y, z: c.z }; return true; };
    if (c === seeker && !sniper.by) { c.want = 'sniper'; if (go({ ...sniper.at, on: sniper.on })) return; }
    c.want = null;
    const foes = alive(other(c.team)), mates = alive(c.team);
    // a motorbike, for those who love one and for anyone left alone
    const lonely = mates.length === 1 && foes.length > 1;
    if (!c.on && (MATES[c.id].habit === 'ride' || lonely) && time > (c.team === you.team ? 14 : 2) && Math.random() < 0.8) {
      const r = rides.filter((q) => q.kind === 'moto' && taken(q) === null && dist(q.body, c) < (lonely ? 60 : 34)).sort((a, b) => dist(a.body, c) - dist(b.body, c))[0];
      if (r) { const side = { x: r.body.x + Math.cos(r.body.h) * 0.9, z: r.body.z - Math.sin(r.body.h) * 0.9 }; if (go({ ...side, y: GROUND, on: null })) { c.want = 'ride'; return; } }
    }
    // up on a roof there is no hurry to come down
    const late = time > 150;
    if (c.on && c.roofed < (late ? 1 : 4)) {
      c.roofed++;
      const seen = lately(c, 15), towards = seen ?? BASES[other(c.team)].at;
      const s = arena.roofSpots(c.on).sort((a, b) => dist(a, towards) - dist(b, towards));
      if (go(s[Math.random() < 0.7 ? 0 : 1])) return;
    }
    if (!c.on && MATES[c.id].habit === 'roof' && c.roofed === 0 && !late) {
      const used = new Set(bots.filter((b) => b !== c && b.team === c.team && !b.out).map((b) => b.goal?.on ?? b.on));
      const list = arena.climbs.filter((q) => !used.has(q)).map((q) => ({ q, d: dist(q.path[0], c) + (q.y - GROUND) * 1.4 + Math.random() * 40 })).sort((a, b) => a.d - b.d);
      if (list[0]) { const s = arena.roofSpots(list[0].q); if (go(s[Math.floor(Math.random() * s.length)])) return; }
    }
    c.roofed = c.on ? c.roofed : Math.max(0, c.roofed - 1);
    // on the ground: from cover to cover, towards where the others are thought to be
    let to: P2 | null = lately(c, 14);
    if (!to && foes.length) {
      const f = foes[Math.floor(Math.random() * foes.length)], vague = Math.max(3, 34 - time * 0.13);
      to = { x: f.x + rnd(-vague, vague), z: f.z + rnd(-vague, vague) };
    }
    to ??= BASES[other(c.team)].at;
    const near = MATES[c.id].habit === 'rush' || late ? 9 : 20;
    let best: Spot | null = null, score = Infinity;
    for (let i = 0; i < 26; i++) {
      const s = arena.spots[Math.floor(Math.random() * arena.spots.length)];
      if (!s) break;
      const step = dist(s, c), d = dist(s, to);
      if (step < 3) continue;
      const crowd = bots.some((b) => b !== c && !b.out && b.goal && dist(b.goal, s) < 2) ? 20 : 0;
      const v = Math.abs(d - near) * 1.1 + Math.abs(step - 15) * 0.7 + crowd + Math.random() * 9;
      if (v < score) { score = v; best = s; }
    }
    if (best) go(best);
  }
  const taken = (r: Ride): Player | null => (drive.riding === r ? you : bots.find((b) => b.ride === r) ?? null);

  // ----- On a motorbike
  function onBike(c: Bot, r: Ride) {
    c.ride = r;
    c.way = [];
    c.goal = null;
    c.want = null;
    const d = CORNERS.map((q, i) => ({ i, d: dist(q, c) })).sort((a, b) => a.d - b.d);
    // away along whichever of the roads from here leads from the most trouble
    const seen = lately(c, 20);
    const next = JOINED[d[0].i].slice().sort((a, b) => (seen ? dist(CORNERS[b], seen) - dist(CORNERS[a], seen) : Math.random() - 0.5))[0];
    // already on the road between the two nearest corners: go to the one that leaves less turning to do
    const between = JOINED[d[0].i].includes(d[1].i);
    c.road = between ? { a: d[1].i, b: d[0].i, t: 0, v: 0, wait: 0 } : { a: d[0].i, b: next, t: 0, v: 0, wait: 0 };
    c.body.work = 'sit';
    audio.play('bike.start', { x: c.x, y: c.y, z: c.z });
    on.rode(c);
  }
  function offBike(c: Bot) {
    const r = c.ride;
    if (!r) return;
    c.ride = null;
    c.road = null;
    r.body.v = 0;
    c.body.work = 'none';
    for (const s of [1, -1, 2, -2]) { const x = r.body.x + Math.cos(r.body.h) * 0.8 * s, z = r.body.z - Math.sin(r.body.h) * 0.8 * s; if (arena.inside(x, z) && world.walkable(x, z, GROUND)) { c.x = x; c.z = z; break; } }
    c.y = world.surface(c.x, c.z, GROUND);
    c.on = null;
    r.lamps(0, false, false);
    drive.carry(r, 0, 0);
  }
  function rideOn(c: Bot, dt: number) {
    const r = c.ride!, road = c.road!, b = r.body;
    road.t += dt;
    const A = CORNERS[road.a], B = CORNERS[road.b], L = dist(A, B), ux = (B.x - A.x) / L, uz = (B.z - A.z) / L;
    // to the right of the middle
    const off = A.x === 180 && B.x === 180 ? 1.2 : 2.5;
    const s = (b.x - A.x) * ux + (b.z - A.z) * uz;
    const scared = !!c.foe && far(c, c.foe) < 22 || c.duck > 0;
    const bus = MATES[c.id].bus;
    let want = bus ? (scared ? 9 : 7) : scared ? 15 : 9.5;
    if ((road.wait -= dt) > 0) want = 0;
    if (L - s < 14) want = Math.min(want, 6);
    if (L - s < 5.5) {
      const seen = lately(c, 8);
      const next = JOINED[road.b].filter((k) => k !== road.a).sort((p1, q1) => (seen && scared ? dist(CORNERS[q1], seen) - dist(CORNERS[p1], seen) : Math.random() - 0.5))[0];
      road.a = road.b;
      road.b = next;
      if (bus) { road.wait = 2.8; on.says(c, 'stop'); }
    }
    const ahead = Math.min(L, s + 5 + b.v * 0.35);
    const tx = A.x + ux * ahead - uz * off, tz = A.z + uz * ahead + ux * off;
    // whatever is in the way is gone round, or waited for
    for (const o of [...drive.rides.filter((q) => q !== r), ...(you.ride || you.out ? [] : [{ body: { x: you.x, z: you.z } }])]) {
      const ox = o.body.x - b.x, oz = o.body.z - b.z, f = -Math.sin(b.h) * ox - Math.cos(b.h) * oz, side = Math.cos(b.h) * ox - Math.sin(b.h) * oz;
      if (f > 0.5 && f < 6 && Math.abs(side) < 1.5) want = Math.min(want, 2.2);
    }
    const turn = angle(Math.atan2(-(tx - b.x), -(tz - b.z)) - b.h), rate = Math.min(2.6, 1.2 + b.v * 0.28);
    const t = Math.max(-rate * dt, Math.min(rate * dt, turn * Math.min(1, dt * 6)));
    b.h += t;
    b.v += Math.max(-9 * dt, Math.min(5 * dt, want - b.v));
    b.x -= Math.sin(b.h) * b.v * dt;
    b.z -= Math.cos(b.h) * b.v * dt;
    r.lean += (Math.max(-0.5, Math.min(0.5, b.v * t / Math.max(dt, 1e-3) / 9.8)) - r.lean) * Math.min(1, dt * 6);
    drive.carry(r, dt, b.v * dt);
    c.vx = -Math.sin(b.h) * b.v;
    c.vz = -Math.cos(b.h) * b.v;
    c.x = b.x;
    c.z = b.z;
    c.y = r.y + 0.1;
    c.h = b.h;
    // round and round is no way to win: off again after a while
    if (!bus && road.t > (alive(c.team).length === 1 ? 45 : 32) && !scared && b.v < 7) { offBike(c); c.stay = 0; c.want = null; }
  }

  // ----- One of the friends, one frame
  function step(c: Bot, dt: number) {
    c.wait -= dt;
    c.duck -= dt;
    c.think -= dt;
    if (c.deal !== null && c.deal > 0 && (c.deal -= dt) <= 0) on.says(c, 'sold');
    if (c.think <= 0) { c.think = 0.2 + Math.random() * 0.1; look(c); }
    if (c.ride && taken(c.ride) === you) offBike(c); // the player has jumped on
    const engaged = !!c.foe && !c.foe.out;
    if (c.foe?.out) c.foe = null;
    let speed = 0;
    if (c.ride) rideOn(c, dt);
    else {
      const x = c.x, z = c.z;
      const climbing = c.y > GROUND + 0.45 && (!c.on || (c.way.length > 0 && c.goal?.on !== c.on));
      // a rusher keeps coming; the rest stop where they are to shoot
      const pushing = MATES[c.id].habit === 'rush' && c.foe && far(c, c.foe) > 11;
      if (c.deal !== null && c.deal > 0) c.h = c.yaw;
      else if (c.way.length && (!engaged || pushing || climbing || c.want)) walk(c, dt, (engaged ? 2.4 : c.speed) * (c.team === 'gold' ? level.run : 1));
      else if (engaged) dodge(c, dt);
      else {
        c.stay -= dt;
        if (c.stay <= 0) plan(c);
      }
      c.vx = (c.x - x) / Math.max(dt, 1e-3);
      c.vz = (c.z - z) / Math.max(dt, 1e-3);
      speed = Math.hypot(c.vx, c.vz);
      if (!sniper.by && !c.out && (c === seeker || sniper.found) && far(c, sniper.at) < 1.6) takeSniper(c);
      if (c.want === 'ride' && !c.way.length) { const r = rides.find((q) => q.kind === 'moto' && !taken(q) && dist(q.body, c) < 2.4); c.want = null; if (r) onBike(c, r); }
    }
    aim(c, dt, speed);
    // behind cover they keep low, and look over it now and then
    c.pop -= dt;
    if (c.pop < -1.6) c.pop = rnd(1, 2.2);
    const still = speed < 0.4 && !c.ride;
    const down = still && !c.on && MATES[c.id].habit !== 'still' && !((c.deal ?? 0) > 0) && (c.duck > 0 || (engaged ? c.burst <= 0 && c.wait > 0.35 : c.pop > 0));
    c.low += ((down ? 1 : 0) - c.low) * Math.min(1, dt * 9);
  }
  function walk(c: Bot, dt: number, pace: number) {
    let left = pace * dt * (c.way[0].y !== c.from.y ? 0.78 : 1);
    while (left > 0 && c.way.length) {
      const to = c.way[0], d = dist(to, c);
      const move = Math.min(d, left);
      if (d > 1e-4) { c.x += (to.x - c.x) / d * move; c.z += (to.z - c.z) / d * move; }
      left -= move;
      const whole = dist(to, c.from), k = whole > 0.01 ? 1 - (d - move) / whole : 1;
      c.y = to.y > GROUND + 0.05 || c.from.y > GROUND + 0.05 ? c.from.y + (to.y - c.from.y) * k : world.surface(c.x, c.z, GROUND);
      if (d - move < 0.02) { c.from = c.way.shift()!; if (!c.way.length) { c.on = c.goal?.on ?? null; c.roofed = c.on ? Math.max(1, c.roofed) : c.roofed; break; } } else break;
    }
    const next = c.way[0];
    if (next && !c.foe) c.h += angle(Math.atan2(-(next.x - c.x), -(next.z - c.z)) - c.h) * Math.min(1, dt * 9);
    // down off the roof it came from
    if (c.on && c.y < c.on.y - 1 && c.goal?.on !== c.on) c.on = null;
  }
  /** A step to either side, to be harder to hit. */
  function dodge(c: Bot, dt: number) {
    if (MATES[c.id].habit === 'still') return;
    c.turn -= dt;
    if (c.turn <= 0) { c.turn = rnd(0.5, 1.4); c.strafe = Math.random() < 0.3 || c.gun === 'sniper' ? 0 : Math.random() < 0.5 ? -1 : 1; }
    if (!c.strafe || c.low > 0.4 || c.way.length && c.y > GROUND + 0.45) return;
    const x = c.x + Math.cos(c.yaw) * c.strafe * 1.7 * dt, z = c.z - Math.sin(c.yaw) * c.strafe * 1.7 * dt;
    const ok = c.on ? x > c.on.open.x0 && x < c.on.open.x1 && z > c.on.open.z0 && z < c.on.open.z1 && !c.on.blocks.some((b) => x > b.x0 - 0.4 && x < b.x1 + 0.4 && z > b.z0 - 0.4 && z < b.z1 + 0.4)
      : arena.inside(x, z, 0.5) && arena.clear(x, z);
    if (!ok) { c.strafe = -c.strafe; return; }
    c.x = x;
    c.z = z;
    if (!c.on) { c.y = world.surface(x, z, GROUND); c.way = []; }
  }
  function aim(c: Bot, dt: number, speed: number) {
    const f = c.foe, g = GUNS[c.gun], eye = MATES[c.id].eye;
    if (!f) {
      const roof = c.on && !c.way.length ? c.goal?.h : undefined, seen = !c.way.length ? lately(c, 9) : null;
      const want = seen ? Math.atan2(-(seen.x - c.x), -(seen.z - c.z)) : roof !== undefined ? roof + Math.sin(time * 0.5 + c.eyeSeed) * 0.7 : c.way.length || c.ride ? c.h : c.h + Math.sin(time * 0.7 + c.eyeSeed) * 0.02;
      c.yaw += angle(want - c.yaw) * Math.min(1, dt * 5);
      const down = c.on && !c.way.length ? -Math.atan2(c.y - GROUND, 24) : 0;
      c.pitch += (down - c.pitch) * Math.min(1, dt * 3);
      if (!c.ride) c.h = c.way.length ? c.h : c.yaw;
      return;
    }
    c.watch += dt;
    const at = chest(f), from = gunAt(c), d = Math.max(1, far(from, at)), t = d / g.speed;
    // they lead a runner, though never quite enough
    const x = at.x + f.vx * t * (0.6 + eye * 0.35) - from.x, z = at.z + f.vz * t * (0.6 + eye * 0.35) - from.z, y = at.y + 0.5 * g.drop * t * t - from.y;
    const yaw = Math.atan2(-x, -z), pitch = Math.atan2(y, Math.hypot(x, z));
    const quick = Math.min(1, dt * (5 + eye * 5));
    c.yaw += angle(yaw - c.yaw) * quick;
    c.pitch += (pitch - c.pitch) * quick;
    if (!c.ride) c.h = c.yaw;
    // early on the friends hang back a little, and leave some for the player
    const gold = c.team === 'gold';
    const react = (gold ? level.slow : level.n < 4 ? 0.9 : 0) + (c.gun === 'sniper' ? 1.5 : 0.65) + (1 - eye) * 0.7 + d * 0.014;
    if ((c.deal ?? 0) > 0 || c.watch < react || c.wait > 0 || !live || Math.abs(angle(yaw - c.yaw)) > 0.09 || c.low > 0.5) return;
    if (c.burst <= 0) c.burst = c.gun === 'sniper' ? 1 : Math.floor(rnd(2, 6));
    if (!arena.sees(from, at)) { if (!arena.sees(from, eyes(f))) return; }
    // unsteady at first and on the move, steadier the longer they look
    const settle = Math.max(0.6, 2.4 - (c.watch - react) * 0.36);
    const spread = (c.gun === 'sniper' ? 0.009 : 0.039 + (1 - eye) * 0.03) * settle * (gold ? level.wild : 1) * (speed > 1 || c.ride ? 1.6 : 1) * (Math.hypot(f.vx, f.vz) > 3 ? 1.35 : 1);
    const cp = Math.cos(c.pitch);
    // keeping them busy, a good metre off to one side
    const wideOf = !gold && leaves() ? Math.atan(1.2 / d) * (c.eyeSeed % 4 < 2 ? 1 : -1) : 0;
    fire(c, from, -Math.sin(c.yaw + wideOf) * cp, Math.sin(c.pitch), -Math.cos(c.yaw + wideOf) * cp, c.gun, spread);
    c.ammo--;
    c.burst--;
    c.wait = c.ammo <= 0 ? g.reload : c.burst > 0 ? rnd(0.17, 0.27) : (c.gun === 'sniper' ? rnd(2.2, 3.4) : rnd(0.5, 1.3)) * (gold ? level.rest : 1);
    if (c.ammo <= 0) c.ammo = g.load;
  }
  const gunAt = (c: Bot): P3 => { const f = 0.42 - MUZZLE[c.gun]; return { x: c.x - Math.sin(c.yaw) * f + Math.cos(c.yaw) * 0.09, y: c.y + (c.ride ? 1.12 : 1.33 - c.low * 0.42) + Math.sin(c.pitch) * f, z: c.z - Math.cos(c.yaw) * f - Math.sin(c.yaw) * 0.09 }; };

  /** Out: hands up, then off the ground by the nearest side. */
  function leave(c: Bot, dt: number) {
    c.outFor += dt;
    if (c.gone) return;
    if (c.outFor > 3 && !c.way.length && !c.goal && !c.on && c.y < GROUND + 0.5) {
      const side = [{ x: c.x, z: ZONE.z0 + 1.5 }, { x: c.x, z: ZONE.z1 - 1.5 }, { x: ZONE.x0 + 1.5, z: c.z }, { x: ZONE.x1 - 1.5, z: c.z }].sort((a, b) => dist(a, c) - dist(b, c))[0];
      c.goal = { ...side, y: GROUND, on: null };
      c.way = arena.way({ x: c.x, z: c.z, y: c.y, on: null }, c.goal) ?? [];
      c.from = { x: c.x, y: c.y, z: c.z };
    }
    if (c.way.length) walk(c, dt, 2.6);
    c.yaw = c.h;
    if ((c.goal && !c.way.length && c.outFor > 3.2) || c.outFor > 14) { c.gone = true; c.body.root.visible = false; }
  }

  const seat = new THREE.Vector3();
  function draw(c: Bot, dt: number, x: number, z: number) {
    if (c.gone) return;
    const b = c.body, moved = c.ride ? 0 : Math.hypot(c.x - x, c.z - z);
    b.root.visible = true;
    if (c.ride) {
      b.work = 'sit';
      c.ride.root.updateMatrixWorld();
      b.root.position.copy(c.ride.root.localToWorld(seat.copy(c.ride.saddle())));
      b.root.quaternion.copy(c.ride.root.quaternion);
    } else {
      b.work = 'none';
      b.root.position.set(c.x, c.y, c.z);
      b.root.rotation.set(0, c.h, 0);
    }
    b.update(dt, moved, Math.min(8, moved / Math.max(dt, 1e-3)), c.way.length > 0 && c.way[0].y !== c.from.y);
    for (const g of Object.values(c.guns)) { g.rotation.x = c.pitch - b.upper.rotation.x; }
  }

  return {
    you, bodyOf, sniperMesh,
    get bots() { return bots; },
    get joined() { return joined(); },
    get leaves() { return leaves(); },
    get all() { return all; },
    get balls() { return balls.length; },
    get rides() { return rides; },
    get time() { return time; },
    get sniper() { return sniper; },
    alive, taken, fire, takeSniper, eyes, soaked,
    get level() { return level; },
    get shield() { return shield; },
    set shield(v: boolean) { shield = v; },
    lob(from: P3, dir: P3) {
      let v = { x: dir.x * 19 + you.vx * 0.5, y: dir.y * 19 + 3.6, z: dir.z * 19 + you.vz * 0.5 }, off = 0.965;
      // thrown at someone, it comes down on them rather than sailing over
      for (const f of alive('gold')) {
        const d = dist(f, from), k = ((f.x - from.x) * dir.x + (f.z - from.z) * dir.z) / (d * Math.hypot(dir.x, dir.z) || 1);
        if (d > 26 || d < 2 || k < off || Math.abs(f.y - you.y) > 6 || !arena.sees(from, eyes(f))) continue;
        off = k;
        const t = d / 17;
        v = { x: (f.x - from.x) / t + f.vx * 0.7, y: (f.y + 0.9 - from.y) / t + 7 * t, z: (f.z - from.z) / t + f.vz * 0.7 };
      }
      balls.push({ ...from, vx: v.x, vy: v.y, vz: v.z, drop: 14, t: 0, by: you, color: colors.blue, kind: 'marker', whizzed: true, bomb: true });
      you.loud = time;
      audio.play('paint.whizz', null, { rate: 0.6 });
    },
    /** Whether anyone of the other side has the player in plain view. */
    exposed() { const a = chest(you), b = eyes(you); return bots.some((f) => f.team === 'gold' && !f.out && far(f, you) < (f.gun === 'sniper' ? 130 : level.sight) && (arena.sees(eyes(f), a) || arena.sees(eyes(f), b))); },
    /**
     * The one of the others that is nearly in the sights and in plain view: the way to shoot
     * to hit them, allowing for how they run and how the ball drops.
     */
    target(from: P3, dir: P3, kind: GunKind): { who: Player; dx: number; dy: number; dz: number } | null {
      let best: ReturnType<Match['target']> = null, off = Math.cos(level.pull * Math.PI / 180);
      const g = GUNS[kind];
      for (const f of alive('gold')) {
        if (f.ride?.kind === 'car') continue;
        const at = chest(f), d = far(from, at), t = d / g.speed;
        if (d > (kind === 'sniper' ? 150 : 60)) continue;
        const x = at.x - from.x, y = at.y - from.y, z = at.z - from.z;
        // nearer than a few metres a whole body is wider than the cone
        const k = (x * dir.x + y * dir.y + z * dir.z) / (d || 1), wide = Math.min(1, d / 6);
        if (1 - (1 - k) * wide < off) continue;
        if (!arena.sees(from, at) && !arena.sees(from, eyes(f))) continue;
        off = k;
        best = { who: f, dx: x + f.vx * t, dy: y + 0.5 * g.drop * t * t, dz: z + f.vz * t };
      }
      return best;
    },
    /** Those of the other side the player's team knows of. */
    foes() {
      const out: { x: number; y: number; z: number; age: number; now: boolean }[] = [];
      for (const f of alive('gold')) {
        const s = known.blue.get(f), age = s ? (time - s.t) / level.shown : Infinity;
        if (level.shown === Infinity) out.push({ x: f.x, y: f.y, z: f.z, age: 0, now: !!s && time - s.t < 2.5 });
        // while somebody is looking at them the dot is where they are
        else if (s && age < 1) { const at = time - s.t < 0.5 ? f : s; out.push({ x: at.x, y: at.y, z: at.z, age, now: time - s.t < 2.5 }); }
      }
      return out;
    },
    /** The nearest place to hide from everyone of the other side that is known of. */
    hide(): Spot | null {
      const from = [...known.blue].filter(([f, s]) => !f.out && time - s.t < 8).map(([, s]) => ({ x: s.x, y: s.y + 1.5, z: s.z }));
      if (!from.length || you.out || you.y > GROUND + 1.5) return null;
      const near = arena.spots.map((s) => ({ s, d: dist(s, you) })).filter((q) => q.d < 22).sort((a, b) => a.d - b.d).slice(0, 24);
      return near.find(({ s }) => from.every((f) => !arena.sees(f, { x: s.x, y: s.y + 0.75, z: s.z })))?.s ?? null;
    },
    /** What the player sees for themselves counts as known to the team. */
    spot(f: Player) {
      known.blue.set(f, { x: f.x, y: f.y, z: f.z, t: time });
      const c = f as Bot;
      if (f !== you && MATES[c.id].haggles && c.deal === null && far(f, you) < 20) { c.deal = 4.5; c.way = []; c.goal = null; c.stay = 1; c.foe = you; on.says(c, 'deal'); }
    },
    put(who: Player, how: 'edge') { putOut(who, null, how); },
    /** Everyone to their places. */
    set(teams: Record<TeamId, MateId[]>, own: Ride[], next: Level) {
      this.clear();
      level = next;
      shield = false;
      rides = own;
      time = 0;
      seekAt = rnd(50, 80);
      huntIn = 12;
      known = { blue: new Map(), gold: new Map() };
      Object.assign(you, { out: false, ride: null, got: 0, shots: 0, low: 0, loud: -9 });
      for (const team of ['blue', 'gold'] as const) teams[team].forEach((id, i) => {
        const base = BASES[team], body = bodyOf(id), look = MATES[id].look;
        const k = i + (team === 'blue' ? 1 : 0);
        const at = host.clear({ x: base.at.x + (team === 'blue' ? -1 : 1) * (k % 2) * 1.4, z: base.at.z + (k - 1) * 1.5 });
        body.wear({ shirt: MATES[id].cloth ?? TEAMS[team].cloth, longyi: look.longyi ?? '#41513f', hat: false });
        const guns = { marker: makeGun('marker', TEAMS[team].color), sniper: makeGun('sniper', TEAMS[team].color) };
        for (const g of Object.values(guns)) { g.position.copy(HELD).setY(HELD.y - 0.9); body.upper.add(g); }
        guns.sniper.visible = false;
        const c: Bot = {
          id, team, x: at.x, y: world.surface(at.x, at.z, GROUND), z: at.z, h: base.h, vx: 0, vz: 0, low: 0, out: false, ride: null, got: 0, shots: 0, loud: -9,
          body, guns, gun: 'marker', yaw: base.h, pitch: 0, on: null, goal: null, way: [], from: { ...at, y: GROUND }, stay: rnd(0, 0.8), foe: null, watch: 0, think: Math.random() * 0.3, burst: 0, wait: 0, ammo: 30,
          strafe: 0, turn: 0, pop: 0, duck: 0, outFor: 0, gone: false, mess: [], road: null, want: null, roofed: 0, speed: MATES[id].legs ?? (MATES[id].habit === 'rush' ? 4 : 3.4), deal: null, eyeSeed: i * 2.1,
        };
        const pose = hold(() => c.pitch, () => c.low, () => c.out || (c.deal ?? 0) > 0);
        body.act = (rig, dt) => { pose(rig); if (c.ride && !c.out) rig.upper.rotation.y = Math.max(-1.5, Math.min(1.5, angle(c.yaw - c.ride.body.h))); };
        bots.push(c);
        draw(c, 0, c.x, c.z);
      });
      all = [you, ...bots];
      for (const c of bots) {
        const m = MATES[c.id];
        if (m.bus) { const r = rides.filter((q) => q.kind === 'moto').sort((a, b) => dist(a.body, c) - dist(b.body, c))[0]; if (r) onBike(c, r); }
        // somewhere out in the open, where a statue might well stand
        if (m.habit === 'still') { const s = arena.spots.filter((q) => Math.abs(q.x - STATUE.x) < 14 && Math.abs(q.z - STATUE.z) < 12).sort((a, b) => dist(a, STATUE) - dist(b, STATUE))[0]; if (s) { c.x = s.x; c.z = s.z; c.y = world.surface(s.x, s.z, GROUND); c.h = c.yaw = Math.PI / 2; } c.stay = Infinity; draw(c, 0, c.x, c.z); }
      }
      // somewhere up high, a longer gun than the rest
      const roofs = arena.climbs.filter((q) => q.id !== 'tower-1');
      const roof = roofs[Math.floor(Math.random() * roofs.length)], spots = arena.roofSpots(roof), s = spots[Math.floor(Math.random() * spots.length)];
      sniper = { at: { x: s.x, y: s.y, z: s.z }, on: roof, by: null, found: false };
      layGun();
      mess.show(true);
    },
    clear() {
      for (const c of bots) {
        if (c.ride) offBike(c);
        for (const m of c.mess) m.removeFromParent();
        for (const g of Object.values(c.guns)) g.removeFromParent();
        c.body.act = null;
        c.body.root.visible = false;
        const look = MATES[c.id].look;
        c.body.wear({ shirt: look.shirt!, longyi: look.longyi!, hat: false });
      }
      for (const s of soaked.values()) for (const m of s.marks) m.removeFromParent();
      soaked.clear();
      bots = [];
      all = [];
      balls = [];
      sniperMesh.visible = false;
      mess.show(false);
    },
    update(dt: number, running: boolean) {
      live = running;
      if (running) time += dt;
      if (!you.out) {
        const r = drive.riding;
        const k = 1 / Math.max(dt, 1e-3);
        if (r) { you.vx = -Math.sin(r.body.h) * r.body.v; you.vz = -Math.cos(r.body.h) * r.body.v; } else { you.vx += ((p.x - you.x) * k - you.vx) * 0.4; you.vz += ((p.z - you.z) * k - you.vz) * 0.4; }
        you.x = p.x; you.y = p.y; you.z = p.z; you.h = p.heading; you.ride = r;
      }
      if (running && !sniper.by && time > seekAt && !seeker) {
        // one of them has heard about it too
        const can = bots.filter((c) => !c.out && !c.ride);
        seeker = can[Math.floor(Math.random() * can.length)] ?? null;
        if (seeker && !seeker.way.length) seeker.stay = 0;
      }
      // and those who are left come looking for a player who keeps out of it
      if (running && !you.out && leaves() && (huntIn -= dt) <= 0) { huntIn = 7; for (const c of bots) if (c.team === 'gold' && !c.out) hear(c, you); }
      for (const c of bots) {
        const x = c.x, z = c.z;
        if (c.out) leave(c, dt); else if (running) step(c, dt);
        // not through a moving car
        const s = drive.striker;
        if (s && !c.ride && !c.gone && Math.abs(c.y - s.y) < 1) { const ox = c.x - s.x, oz = c.z - s.z, f = ox * Math.sin(s.h) + oz * Math.cos(s.h), w = ox * Math.cos(s.h) - oz * Math.sin(s.h); if (Math.abs(f) < s.hl + 1.6 && Math.abs(w) < s.hw + 0.5) { const e = w < 0 ? -1 : 1, nx = c.x + Math.cos(s.h) * e * dt * 6, nz = c.z - Math.sin(s.h) * e * dt * 6; if (arena.clear(nx, nz)) { c.x = nx; c.z = nz; c.way = []; c.stay = 0.3; } } }
        draw(c, dt, x, z);
      }
      flyBalls(dt);
      mess.update(dt, balls);
      if (sniperMesh.visible) sniperMesh.position.y = sniper.at.y + 0.1;
    },
  };
}
export type Match = ReturnType<typeof createMatch>;
