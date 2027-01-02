import { keyFor } from '../mood/slot';
import * as THREE from 'three';
import type { Avatar } from '../thazin/avatar';
import { F, SPOT, VILLAGES } from '../trip/layout';
import type { TripWorld } from '../trip/world';
import { isStyle, specOf, type Style } from './cars';
import { Fleet } from './fleet';
import { drive as roll, IDLE, SPECS, type Controls, type RideKind, type Spec } from './handling';
import { DriveHud } from './hud';
import { RoadSense, type Laid } from './lead';
import { RearView } from './rearview';
import { Ride } from './ride';
import { buildRoads } from './roads';
import { Traffic, type Horn, type Obstacle } from './traffic';
import { Tyres } from './tyres';

// Driving: the vehicles the player can take, the traffic round them, and what
// happens when they meet. The rest of the game talks to it through
//   give / owns / owned   a vehicle the player has bought
//   state                 what the player is driving right now
//   engines(n), onHorn    for sounds and for people who jump aside
//   obstacles             anyone else drivers should brake for

export type { Horn, Obstacle, RideKind, Ride };

export interface DriveHost {
  scene: THREE.Scene;
  world: TripWorld;
  me: Avatar;
  p: { x: number; z: number; y: number; heading: number; vx: number; vz: number };
  /** Someone the player must not drive through. */
  someone(x: number, z: number): boolean;
}

export interface Gift { id: string; kind: RideKind; /** For a car, which one. */ style?: Style; color?: string; name?: [string, string]; at?: { x: number; z: number; h?: number }; }
interface Parked { id: string; kind: RideKind; style?: Style; color: string; name: [string, string]; x: number; z: number; h: number; }

const KEY = keyFor('garage.solo');
const NAMES: Record<RideKind, [string, string]> = { moto: ['ဆိုင်ကယ်', 'Motorbike'], trishaw: ['ဆိုက်ကား', 'Trishaw'], car: ['ကား', 'Car'] };
/** A shared, well-used vehicle is slower than one's own. */
const TIRED = 0.9;
/** Seconds of pulling at the same spot before a wedged vehicle is let out. */
const STUCK = 4;

/** Free to borrow from the first day: [id, kind, colour, about where, heading]. */
const SHARED: [string, RideKind, string, { x: number; z: number }, number][] = [
  ['thazin', 'moto', '#8a2f2a', { x: SPOT.cart.x + 3.4, z: SPOT.cart.z - 6 }, 0.5],
  ['thazin-stop', 'moto', '#2a4f6a', { x: SPOT.busStop.x + 5, z: SPOT.busStop.z - 1.2 }, 0.3],
  ['thazin-car', 'car', '#c9ccce', { x: SPOT.busStop.x + 14, z: SPOT.busStop.z - 0.6 }, Math.PI / 2],
  ['thazin-trishaw', 'trishaw', '#2f7a4a', F(-4, -62), Math.PI],
  ...VILLAGES.map((v, i): [string, RideKind, string, { x: number; z: number }, number] => [
    v.id, 'moto', ['#17181a', '#8a1c30', '#1f5a3a', '#1d3f7a', '#c8641e'][i % 5], { x: v.stop.x + v.n.x * 2.4 + v.t.x * 4, z: v.stop.z + v.n.z * 2.4 + v.t.z * 4 }, Math.atan2(v.t.x, v.t.z)]),
  ['ghat', 'moto', '#a8221c', { x: 72, z: 11 }, -Math.PI / 2],
  ['ghat-trishaw', 'trishaw', '#2a5a8a', { x: 88, z: 11 }, -Math.PI / 2],
  ['station', 'moto', '#1d3f7a', { x: 134, z: 47 }, 0],
  ['station-trishaw', 'trishaw', '#a8742a', { x: 128, z: 46 }, 0],
  ['station-car', 'car', '#eceae4', { x: 146, z: 47 }, Math.PI / 2],
  ['market-car', 'car', '#6a1f22', { x: 160, z: 11 }, -Math.PI / 2],
  ['palace-gate', 'moto', '#d8d8d4', { x: 229, z: -92 }, 0],
  ['palace-trishaw', 'trishaw', '#2f7a4a', { x: 251, z: -92.5 }, Math.PI / 2],
  ['hill-foot', 'moto', '#c8641e', { x: 126, z: -372 }, 0.2],
  ['hill-foot-car', 'car', '#e8e6df', { x: 99.5, z: -356 }, 0],
  ['hill-stairs', 'moto', '#1f5a3a', { x: 254.5, z: -474 }, Math.PI / 2],
  ['hill-top', 'moto', '#8a1c30', { x: 241, z: -659.5 }, Math.PI / 2],
  ['ubein', 'moto', '#1d3f7a', { x: 198, z: 184 }, 0],
  ['east-gate-car', 'car', '#f0c23a', { x: 371.4, z: -221 }, 0],
  ['patheingyi', 'moto', '#8a1c30', { x: 1444.6, z: -224 }, 0],
  ['patheingyi-trishaw', 'trishaw', '#2a5a8a', { x: 1445, z: -219 }, 0],
  ['patheingyi-car', 'car', '#c9ccce', { x: 1363, z: -226.8 }, Math.PI / 2],
  ['yankin-foot', 'moto', '#1f5a3a', { x: 1586, z: -228 }, -Math.PI / 2],
  ['yankin-top', 'moto', '#c8641e', { x: 1713, z: -259 }, Math.PI / 2],
];

/** The cars among them that are not the plain wagon. */
const LENT: Record<string, Style> = { 'thazin-car': 'hatch', 'market-car': 'sedan', 'hill-foot-car': 'mpv', 'patheingyi-car': 'suv' };

export function createDriving(host: DriveHost) {
  const { scene, world, me, p } = host;
  const net = buildRoads();
  const sense = new RoadSense(net);
  const rear = new RearView();
  const traffic = new Traffic(net);
  const fleet = new Fleet();
  scene.add(fleet.root);
  const hud = new DriveHud();
  const tyres = new Tyres(scene);
  // the one real headlamp, the player's own; it only exists after dark, so it costs nothing by day
  const beam = new THREE.SpotLight('#ffe6b8', 0, 60, 0.5, 0.8, 1);
  beam.visible = false;
  scene.add(beam, beam.target);
  const rides: Ride[] = [];
  /** Vehicles that someone else is driving in earnest, such as the others in a race (src/race). They are moved by whoever put them here. */
  const guests: Ride[] = [];
  const listeners: ((h: Horn) => void)[] = [];
  const obstacles: (() => Obstacle[])[] = [];
  let now: Ride | null = null;
  let last: Ride | null = null;
  let controls: Controls = IDLE;
  let view: 'chase' | 'inside' = 'chase';
  let blast = 0;
  let saveIn = 5;
  let wasX = p.x;
  let wasZ = p.z;
  let onNew: (r: Ride) => void = () => {};

  const tell = (h: Horn) => { for (const fn of listeners) fn(h); };
  traffic.onHorn = tell;

  // ----- Where the road is
  const paved = new Map<string, boolean>();
  function onRoad(x: number, z: number) {
    const key = `${Math.round(x / 2)},${Math.round(z / 2)}`;
    let on = paved.get(key);
    if (on === undefined) {
      on = net.lanes.some((l) => l.pts.some((q) => Math.hypot(q.x - x, q.z - z) < 3.4)) || net.junctions.some((j) => j.roads > 1 && Math.hypot(j.x - x, j.z - z) < j.r);
      paved.set(key, on);
    }
    return on;
  }

  // ----- Room to stand and to move
  const corners = (s: Spec): [number, number][] => (s.hw < 0.4 ? [[0, -s.hl], [0, s.hl], [0, 0]]
    : [[-s.hw, -s.hl], [s.hw, -s.hl], [-s.hw, s.hl], [s.hw, s.hl], [-s.hw, 0], [s.hw, 0], [0, -s.hl], [0, s.hl]]);
  function fits(s: Spec, x: number, z: number, h: number, y: number, step = 0.32) {
    if (Math.abs(world.surface(x, z, y) - y) > step || world.climbs.raised(x, z, y)) return false;
    const c = Math.cos(h);
    const n = Math.sin(h);
    return corners(s).every(([lx, lz]) => {
      const qx = x + lx * c + lz * n;
      const qz = z - lx * n + lz * c;
      return world.walkable(qx, qz, y) && Math.abs(world.surface(qx, qz, y) - y) < step + Math.hypot(lx, lz) * 0.42;
    });
  }
  /** The outline of a vehicle, closely enough that no lamp post or parked bicycle slips between two points of it. */
  const rims = new Map<Spec, [number, number][]>();
  function rim(s: Spec) {
    let list = rims.get(s);
    if (!list) {
      list = [];
      const nx = Math.max(1, Math.ceil(s.hw * 2 / 0.4));
      const nz = Math.ceil(s.hl * 2 / 0.4);
      for (let i = 0; i <= nx; i++) for (const e of [-1, 1]) list.push([(i / nx * 2 - 1) * s.hw, e * s.hl]);
      if (s.hw > 0.4) for (let i = 1; i < nz; i++) for (const e of [-1, 1]) list.push([e * s.hw, (i / nz * 2 - 1) * s.hl]);
      rims.set(s, list);
    }
    return list;
  }
  /** How much of the outline is in something solid, and on which side of the vehicle: -1 left to 1 right. */
  function touching(s: Spec, x: number, z: number, h: number, y: number) {
    const c = Math.cos(h);
    const n = Math.sin(h);
    let hits = 0;
    let side = 0;
    for (const [lx, lz] of rim(s)) if (!world.walkable(x + lx * c + lz * n, z - lx * n + lz * c, y)) { hits++; side += lx / s.hw; }
    return { hits, side: hits ? side / hits : 0 };
  }
  /** A clear parking place as near as can be, off the carriageway. */
  function place(s: Spec, x: number, z: number, h: number) {
    // two-wheelers keep to the edge of the lane, so clear of them too; failing that, just clear of the cars
    for (const clear of [2, 1.25]) for (let r = 0; r < 22; r += 0.8) for (let i = 0; i < (r ? 14 : 1); i++) {
      const a = i / 14 * Math.PI * 2;
      const qx = x + Math.cos(a) * r;
      const qz = z + Math.sin(a) * r;
      if (net.lanes.some((l) => l.pts.some((q) => Math.hypot(q.x - qx, q.z - qz) < s.hw + clear))) continue;
      if (rides.some((o) => o !== now && Math.hypot(o.body.x - qx, o.body.z - qz) < s.hl + o.spec.hl * 0.6)) continue;
      for (const turn of [h, h + Math.PI / 2]) if (fits(s, qx, qz, turn, world.surface(qx, qz, world.surface(qx, qz)), 0.2) && !touching(s, qx, qz, turn, world.surface(qx, qz)).hits) return { x: qx, z: qz, h: turn };
    }
    return { x, z, h };
  }

  function settle(r: Ride) {
    const b = r.body;
    const s = r.spec;
    r.y = world.surface(b.x, b.z, r.y || p.y);
    tilt(r, s, 1);
    r.lean = r.kind === 'moto' ? 0.13 : 0;
    r.pose(0);
  }
  /** Follows the lie of the ground under the wheels. */
  function tilt(r: Ride, s: Spec, k: number) {
    const b = r.body;
    const n = Math.sin(b.h);
    const c = Math.cos(b.h);
    // the ground under the middle; a wheel over a ledge or a doorstep does not count
    const base = world.surface(b.x, b.z, r.y);
    const y = (lx: number, lz: number) => {
      const v = world.surface(b.x + lx * c + lz * n, b.z - lx * n + lz * c, r.y);
      return Math.abs(v - base) > 0.9 ? base : v;
    };
    const half = s.base / 2;
    const f = y(0, -half);
    const a = y(0, half);
    r.pitch += (Math.atan2(f - a, s.base) - r.pitch) * k;
    if (s.hw > 0.4) r.roll += (Math.atan2(y(s.hw, 0) - y(-s.hw, 0), s.hw * 2) - r.roll) * k;
    r.y += ((f + a) / 2 - r.y) * k;
  }

  function add(r: Ride) {
    rides.push(r);
    scene.add(r.root);
    settle(r);
    onNew(r);
    return r;
  }

  // ----- What the player owns, kept in the browser
  function save() {
    const list: Parked[] = rides.filter((r) => r.owned).map((r) => ({ id: r.id, kind: r.kind, ...(r.kind === 'car' ? { style: r.style } : {}), color: r.color, name: r.name, x: r.body.x, z: r.body.z, h: r.body.h }));
    if (!list.length) return;
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage blocked */ }
  }
  let kept: Parked[] = [];
  try { kept = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Parked[]; } catch { /* unreadable: start without */ }
  if (Array.isArray(kept)) for (const k of kept) {
    if (k && k.kind in SPECS && Number.isFinite(k.x) && Number.isFinite(k.z)) add(new Ride(k.id, k.kind, k.color, k.name ?? NAMES[k.kind], true, k.x, k.z, k.h || 0, isStyle(k.style) ? k.style : 'wagon'));
  }
  for (const [id, kind, color, at, h] of SHARED) {
    const style = LENT[id] ?? 'wagon';
    const s = place(kind === 'car' ? specOf(style) : SPECS[kind], at.x, at.z, h);
    add(new Ride(`shared-${id}`, kind, color, NAMES[kind], false, s.x, s.z, s.h, style));
  }
  window.addEventListener('beforeunload', save);

  // ----- Getting on and off
  function mount(r: Ride) {
    now = last = r;
    r.seen(0);
    const b = r.body;
    b.v = b.slide = b.steer = b.drift = b.held = b.boost = 0;
    b.gear = 1;
    sense.reset();
    r.dive = 0;
    r.lean = 0;
    p.vx = p.vz = 0;
    controls = IDLE;
    pin();
  }
  function dismount() {
    if (!now) return;
    const r = now;
    const b = r.body;
    const s = r.spec;
    now = null;
    b.v = b.slide = b.drift = b.held = b.boost = 0;
    r.dive = 0;
    r.live(0, { wet: 0, light: 1 - lamps, driven: false });
    me.work = 'none';
    me.pedal = null;
    me.bars = false;
    r.inside(false);
    r.lamps(0, false, false);
    settle(r);
    // step out on the driver's side, or wherever there is room
    const side = s.hw + 0.55;
    p.x = b.x;
    p.z = b.z;
    p.y = r.y;
    p.heading = b.h;
    for (const [lx, lz] of [[r.kind === 'car' ? side : -side, 0], [r.kind === 'car' ? -side : side, 0], [0, s.hl + 0.6], [0, -s.hl - 0.6]]) {
      const x = b.x + lx * Math.cos(b.h) + lz * Math.sin(b.h);
      const z = b.z - lx * Math.sin(b.h) + lz * Math.cos(b.h);
      if (world.walkable(x, z, p.y) && !traffic.hit(x, z, 0.3)) { p.x = x; p.z = z; break; }
    }
    save();
  }
  /** The player goes wherever the vehicle goes. */
  function pin() {
    if (!now) return;
    p.x = now.body.x;
    p.z = now.body.z;
    p.y = now.y;
    p.heading = now.body.h;
    p.vx = p.vz = 0;
  }

  function horn() {
    if (!now || blast > 0) return;
    blast = 0.35;
    tell({ x: now.body.x, z: now.body.z, kind: now.kind, byPlayer: true, level: 1 });
  }

  // ----- Driving
  const circles = (r: Ride): Obstacle[] => {
    const s = r.spec;
    const n = s.hl > 1.5 ? [-1, 0, 1] : [0];
    const vx = -Math.sin(r.body.h) * r.body.v;
    const vz = -Math.cos(r.body.h) * r.body.v;
    return n.map((k) => ({ x: r.body.x - Math.sin(r.body.h) * k * (s.hl - s.hw), z: r.body.z - Math.cos(r.body.h) * k * (s.hl - s.hw), r: n.length > 1 ? s.hw : Math.max(0.45, s.hw), vx, vz, player: r === now || r === last }));
  };

  function step(r: Ride, dt: number, others: Obstacle[]) {
    const b = r.body;
    const own = r.spec;
    const s = r.tune ? { ...own, top: own.top * r.tune.top, pull: own.pull * r.tune.pull, corner: own.corner * r.tune.corner } : r.owned ? own : { ...own, top: own.top * TIRED, pull: own.pull * 0.9 };
    const from = { ...b };
    const lead = sense.read(b, b.h - Math.atan2(b.slide, Math.max(0.1, b.v)), Math.hypot(b.v, b.slide), controls.turn, own, dt);
    const next = roll(b, s, controls, { onRoad: onRoad(b.x, b.z), slope: r.pitch, wet: traffic.wet, lead }, dt);
    // something it is already up against does not hold it, so long as it gets no deeper in
    const pressed = touching(own, from.x, from.z, from.h, r.y).hits;
    const free = (x: number, z: number, h: number) => fits(own, x, z, h, r.y) && touching(own, x, z, h, r.y).hits <= pressed && !host.someone(x - Math.sin(h) * own.hl * 0.8, z - Math.cos(h) * own.hl * 0.8);
    const caught = !fits(own, from.x, from.z, from.h, r.y);
    let crash = 0;
    // wedged between things with no room to turn: it may brush past them, but only back towards the road
    const squeezed = () => {
      if (jammed < STUCK) return false;
      const kerb = (x: number, z: number) => { let d = Infinity; for (const l of net.lanes) for (const q of l.pts) d = Math.min(d, (q.x - x) ** 2 + (q.z - z) ** 2); return Math.sqrt(d); };
      if (Math.abs(world.surface(next.x, next.z, r.y) - r.y) > 0.32) return false;
      const d = kerb(next.x, next.z);
      return d < kerb(from.x, from.z) || (d < 1.6 && world.walkable(next.x, next.z, r.y));
    };
    // caught by a corner of the nose or tail on a post: eased round it
    const ease = () => {
      const { hits, side } = touching(own, next.x, next.z, b.h, r.y);
      if (!hits || Math.abs(side) < 0.45) return false;
      const k = -Math.sign(side) * Math.min(0.14, 0.05 + Math.abs(b.v) * dt * 0.5);
      const x = next.x + Math.cos(b.h) * k;
      const z = next.z - Math.sin(b.h) * k;
      if (!free(x, z, b.h)) return false;
      b.x = x;
      b.z = z;
      b.v *= Math.exp(-dt * 4);
      return true;
    };
    if (free(next.x, next.z, b.h) || (caught && world.walkable(next.x, next.z, r.y) && touching(own, next.x, next.z, b.h, r.y).hits <= pressed) || squeezed()) { b.x = next.x; b.z = next.z; }
    else if (ease()) { /* round it */ }
    else if (free(next.x, next.z, from.h)) { b.x = next.x; b.z = next.z; b.h = from.h; }
    else {
      // scrape along the wall, or stop dead against it
      const slideX = free(next.x, from.z, from.h);
      const slideZ = !slideX && free(from.x, next.z, from.h);
      b.h = from.h;
      if ((slideX && Math.abs(Math.sin(b.h)) > 0.55) || (slideZ && Math.abs(Math.cos(b.h)) > 0.55)) {
        if (slideX) b.x = next.x; else b.z = next.z;
        b.v *= Math.exp(-dt * 2.5);
        // the wall turns the nose along itself
        const along = slideX ? (Math.sin(b.h) > 0 ? Math.PI / 2 : -Math.PI / 2) : (Math.cos(b.h) > 0 ? 0 : Math.PI);
        const turn = Math.atan2(Math.sin(along - b.h), Math.cos(along - b.h)) * Math.min(1, dt * 3);
        if (free(b.x, b.z, b.h + turn)) b.h += turn;
      } else {
        crash = Math.abs(b.v);
        b.v *= -0.22;
        b.slide = 0;
      }
    }
    // bumping into traffic, parked things and buses
    const shove = (nx: number, nz: number, deep: number, vx: number, vz: number) => {
      const push = Math.min(deep, 0.35);
      if (fits(own, b.x + nx * push, b.z + nz * push, b.h, r.y)) { b.x += nx * push; b.z += nz * push; }
      const closing = -((-Math.sin(b.h) * b.v - vx) * nx + (-Math.cos(b.h) * b.v - vz) * nz);
      if (closing <= 0) return 0;
      const into = Math.abs(Math.sin(b.h) * nx + Math.cos(b.h) * nz);
      b.v -= Math.sign(b.v) * Math.min(Math.abs(b.v) * 1.15, closing * (into > 0.6 ? 1.1 : 0.12));
      return closing * into;
    };
    for (const c of circles(r)) {
      const hit = traffic.hit(c.x, c.z, c.r);
      if (hit) {
        const k = shove(hit.nx, hit.nz, hit.deep, hit.d.vx, hit.d.vz);
        hit.d.v *= 0.4;
        if (k > 0.8) {
          hit.d.stunned = Math.max(hit.d.stunned, 1 + Math.min(2.5, k * 0.3));
          hit.d.hush = Math.min(hit.d.hush, 0.4);
          crash = Math.max(crash, k);
        }
      }
      for (const o of others) {
        const dx = c.x - o.x;
        const dz = c.z - o.z;
        const deep = c.r + o.r - Math.hypot(dx, dz);
        if (deep <= 0) continue;
        const L = Math.hypot(dx, dz) || 1;
        crash = Math.max(crash, shove(dx / L, dz / L, deep, o.vx ?? 0, o.vz ?? 0));
      }
    }
    // pulling, or rocking to and fro, without getting anywhere
    if (Math.hypot(b.x - anchor.x, b.z - anchor.z) > 3.5) {
      if (jammed < STUCK || !touching(own, b.x, b.z, b.h, r.y).hits) { jammed = 0; anchor = { x: b.x, z: b.z }; }
    } else if (controls.go) jammed += dt;
    const moved = Math.hypot(b.x - from.x, b.z - from.z) * (b.v < 0 ? -1 : 1);
    // up and down with the slope at once; the springs only smooth out what is left
    r.y += moved * Math.sin(r.pitch);
    tilt(r, own, Math.min(1, dt * 11));
    const yaw = Math.atan2(Math.sin(b.h - from.h), Math.cos(b.h - from.h)) / Math.max(dt, 1e-3);
    const lean = own.leans ? (Math.abs(b.v) < 0.5 ? 0.05 : Math.max(-0.75, Math.min(0.75, b.v * yaw / 9.8))) : -Math.max(-0.065, Math.min(0.065, b.v * yaw * 0.007));
    r.lean += (lean - r.lean) * Math.min(1, dt * 6);
    if (r.kind !== 'trishaw') r.dive += (Math.max(-0.02, Math.min(0.02, (b.v - from.v) / Math.max(dt, 1e-3) * 0.0022)) - r.dive) * Math.min(1, dt * 5);
    tyres.roll(r, own, traffic.wet, onRoad(b.x, b.z));
    if (crash > 2.5 && blast <= 0) { bump = Math.min(1, crash / 12); jolt = Math.max(jolt, bump); }
    r.pose(moved);
  }
  let bump = 0;
  /** Seconds the engine has pulled without getting anywhere, and where that began. */
  let jammed = 0;
  let anchor = { x: 0, z: 0 };
  /** A shake of the view after a knock, dying away. */
  let jolt = 0;
  /** How dark it was last time: lamps are on at 1. */
  let lamps = 0;
  /** A passenger has taken the car: the sign on the roof is lit. */
  let hired = false;

  const saddle = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), size: 1, roof: false };
  const eye = new THREE.Vector3();
  let far = 0;

  return {
    rides, guests, traffic, net, obstacles, hud,
    /** Has the player's vehicle led along this way, not by the roads, when it is at speed; null for the roads again. */
    follow(way: Laid | null) { sense.laid = way; },
    /** Sets a guest down on the road where its body now is, `moved` metres on from last time. */
    carry(r: Ride, dt: number, moved: number) {
      if (dt > 0) tilt(r, r.spec, Math.min(1, dt * 11)); else settle(r);
      tyres.roll(r, r.spec, traffic.wet, true);
      r.pose(moved);
      r.lamps(lamps, true, false);
      r.seen(Math.hypot(r.body.x - p.x, r.body.z - p.z));
    },
    /** Called with each vehicle as it joins the world (and for all there are now). */
    set onRide(fn: (r: Ride) => void) { onNew = fn; rides.forEach(fn); },
    get riding() { return now; },
    get inside() { return view === 'inside'; },
    mount, dismount, horn, place, save,
    toggleView() { view = view === 'chase' ? 'inside' : 'chase'; },

    /** Hands the player a vehicle of their own. */
    give(g: Gift) {
      const old = rides.find((r) => r.id === g.id);
      if (old) {
        if (g.style && old.kind === 'car' && old.style !== g.style) { old.dress(g.style); settle(old); }
        return old;
      }
      const style = g.style ?? 'wagon';
      const near = g.at ?? { x: p.x + 2, z: p.z + 2, h: p.heading };
      const at = place(g.kind === 'car' ? specOf(style) : SPECS[g.kind], near.x, near.z, near.h ?? 0);
      const r = add(new Ride(g.id, g.kind, g.color ?? '#a8221c', g.name ?? NAMES[g.kind], true, at.x, at.z, at.h, style));
      save();
      return r;
    },
    /** Parks a vehicle at another place, or as near to it as there is room. */
    move(r: Ride, x: number, z: number, h: number) {
      const at = place(r.spec, x, z, h);
      Object.assign(r.body, at, { v: 0, slide: 0, drift: 0, held: 0, boost: 0 });
      r.y = world.surface(at.x, at.z);
      settle(r);
      save();
    },
    owns: (id: string) => rides.some((r) => r.id === id && r.owned),
    owned: () => rides.filter((r) => r.owned).map((r) => ({ id: r.id, kind: r.kind, name: r.name, x: r.body.x, z: r.body.z })),
    onHorn(fn: (h: Horn) => void) { listeners.push(fn); },
    get state() {
      if (!now) return null;
      const b = now.body;
      return { id: now.id, kind: now.kind, speed: b.v, slide: b.slide, drift: b.drift, boost: b.boost, top: now.spec.top, rpm: b.rpm, throttle: controls.go, x: b.x, z: b.z, h: b.h };
    },
    /** The nearest running engines in traffic. */
    engines(n = 3) {
      return traffic.drivers.map((d) => ({ id: d.id, kind: d.kind === 'sedan' || d.kind === 'hatch' || d.kind === 'suv' ? 'car' as const : d.kind === 'pickup' ? 'truck' as const : d.kind, x: d.at.x, z: d.at.z, speed: d.v, d: Math.hypot(d.at.x - p.x, d.at.z - p.z) }))
        .filter((d) => d.kind !== 'trishaw').sort((a, b) => a.d - b.d).slice(0, n);
    },
    /** What anyone in the way would be run into by, or null when it is too slow to knock a person down. */
    get striker() {
      if (!now) return null;
      const b = now.body;
      if (Math.abs(b.v) < (now.kind === 'trishaw' ? 4.4 : 3)) return null;
      const s = now.spec;
      const n = Math.sin(b.h);
      const c = Math.cos(b.h);
      return { x: b.x, z: b.z, y: now.y, h: b.h, hl: s.hl, hw: s.hw, vx: -n * b.v + c * b.slide, vz: -c * b.v - n * b.slide };
    },
    get jolt() { return now ? jolt : 0; },
    jar(k: number) { jolt = Math.max(jolt, k); },
    /** Draws what is behind for the car's mirrors, when the driver can see them. Before the picture itself. */
    reflect(renderer: THREE.WebGLRenderer, slow: boolean) { if (now?.kind === 'car' && view === 'inside') rear.render(renderer, scene, now, slow); },
    set hired(v: boolean) { hired = v; },
    /** How hard the last knock was, 0..1, once. */
    knock() { const k = bump; bump = 0; return k; },

    /** This frame's hands and feet. */
    steer(c: Controls) { controls = c; },

    update(dt: number, sky: { hour: number; lamps: number; wet: number; slip: number }, buses: THREE.Object3D[], camera: THREE.Vector3, onFoot: boolean) {
      traffic.hour = sky.hour;
      traffic.wet = sky.slip;
      blast -= dt;
      jolt *= Math.exp(-dt * 5);
      lamps = sky.lamps;
      tyres.update(dt);
      const list: Obstacle[] = [];
      for (const b of buses) if (b.visible) for (const k of [-3.6, -1.2, 1.2, 3.6]) list.push({ x: b.position.x - Math.sin(b.rotation.y) * k, z: b.position.z - Math.cos(b.rotation.y) * k, r: 1.3 });
      for (const r of rides) if (r !== now && Math.hypot(r.body.x - p.x, r.body.z - p.z) < 300) list.push(...circles(r));
      for (const r of guests) list.push(...circles(r));
      const people = obstacles.flatMap((fn) => fn());
      if (now) step(now, dt, list);
      pin();
      if (now) list.push(...circles(now));
      else if (onFoot) list.push({ x: p.x, z: p.z, r: 0.4, player: true, vx: (p.x - wasX) / Math.max(dt, 1e-3), vz: (p.z - wasZ) / Math.max(dt, 1e-3) });
      wasX = p.x;
      wasZ = p.z;
      traffic.obstacles = [...list, ...people];
      traffic.update(dt, p.x, p.z);
      // brushed by a car on foot: pushed aside, and the driver stops
      if (!now && onFoot) {
        const hit = traffic.hit(p.x, p.z, 0.26);
        if (hit) {
          const x = p.x + hit.nx * hit.deep;
          const z = p.z + hit.nz * hit.deep;
          if (world.walkable(x, z, p.y)) { p.x = x; p.z = z; }
          hit.d.v = Math.min(hit.d.v, 0.5);
          hit.d.stunned = Math.max(hit.d.stunned, 0.8);
        }
      }
      fleet.draw(traffic.drivers, dt, sky.lamps, camera);
      if (now) {
        now.lamps(sky.lamps, true, controls.handbrake || (controls.go < 0 && now.body.v > 0.3));
        now.inside(view === 'inside', rear.material);
        now.live(dt, { wet: sky.wet, light: 1 - sky.lamps, driven: true, hired });
        me.work = 'sit';
        me.pedal = now.kind === 'trishaw' ? now.crank : null;
        me.bars = now.kind !== 'car';
      }
      beam.visible = sky.lamps > 0.05;
      beam.intensity = 0;
      if (beam.visible && now && now.kind !== 'trishaw') {
        beam.intensity = 26 * sky.lamps;
        now.root.updateMatrixWorld();
        const nose = -now.spec.hl - 0.1;
        now.root.localToWorld(beam.position.set(0, now.kind === 'car' ? now.shape.head[1] : 1, nose));
        now.root.localToWorld(beam.target.position.set(0, 0.1, nose - 14));
      }
      far -= dt;
      if (far <= 0) {
        far = 0.4;
        for (const r of rides) {
          const d = Math.hypot(r.body.x - camera.x, r.body.z - camera.z);
          r.root.visible = r === now || d < 150;
          if (r.root.visible) r.seen(r === now ? 0 : d);
          if (r.root.visible && r !== now) r.live(0.4, { wet: 0, light: 1 - sky.lamps, driven: false });
        }
      }
      saveIn -= dt;
      if (saveIn <= 0) { saveIn = 10; if (now?.owned) save(); }
      hud.show(now ? now.body.v : null, now?.kind === 'car', now?.kind === 'car' && view === 'inside');
    },

    /** Something solid that a walker or cyclist would step into. */
    blocks(x: number, z: number, r = 0.28) {
      if (traffic.hit(x, z, r)) return true;
      return rides.some((o) => {
        if (o === now) return false;
        const s = o.spec;
        const dx = x - o.body.x;
        const dz = z - o.body.z;
        const c = Math.cos(o.body.h);
        const n = Math.sin(o.body.h);
        return Math.abs(dx * c - dz * n) < s.hw + r && Math.abs(dx * n + dz * c) < s.hl + r;
      });
    },

    /** Where the rider's body sits and how large, or null on foot. */
    get saddle() {
      if (!now) return null;
      now.root.updateMatrixWorld();
      now.root.localToWorld(saddle.pos.copy(now.saddle()));
      saddle.quat.copy(now.root.quaternion);
      saddle.size = now.room;
      saddle.roof = now.kind === 'car';
      return saddle;
    },
    get eye() {
      if (!now) return null;
      now.root.updateMatrixWorld();
      return now.root.localToWorld(eye.copy(now.eye()));
    },
  };
}

export type Driving = ReturnType<typeof createDriving>;
