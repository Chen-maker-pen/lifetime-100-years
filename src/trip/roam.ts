import * as THREE from 'three';
import type { Avatar } from '../thazin/avatar';
import { GREEN, PAGODA, TEA, THAZIN_HOMES, THAZIN_LANES, WELL } from '../open/thazin';
import { label, talk, Townsfolk, type TalkLine, type Townsman } from '../open/people';
import { facing, RESIDENTS } from '../open/residents';
import { FARES } from './deal';
import { along, BUS_ROUTE, dist, F, groundHeight, pathLength, SPOT, VILLAGES, type P2 } from './layout';
import { makePeople } from './people';
import { hhmm, kyat } from './ui';
import { Bus } from './vehicles';
import type { TripWorld } from './world';

// The open world between the story beats: villagers to talk to everywhere,
// bicycles to borrow, and a country bus that stops at every village.

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Vehicles keep to the right: this far from the middle of the road. */
export const LANE = 1.75;

export interface RoamHost {
  scene: THREE.Scene;
  world: TripWorld;
  me: Avatar;
  p: { x: number; z: number; y: number; heading: number; vx: number; vz: number };
}

// ---------------------------------------------------------------------------
// Bicycles

export interface Bicycle { id: string; g: THREE.Group; wheels: THREE.Object3D[]; x: number; z: number; h: number; }
/** Saddle height, less the sitting pose's own drop. */
export const SADDLE = 0.8;

function makeBicycle(color: string) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.4 });
  const black = new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: '#b9bec2', roughness: 0.35, metalness: 0.8 });
  const cane = new THREE.MeshStandardMaterial({ color: '#b08a4e', roughness: 0.9 });
  const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 7), m);
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
    mesh.castShadow = true;
    g.add(mesh);
  };
  const wheels = [-0.53, 0.53].map((z) => {
    const w = new THREE.Group();
    w.position.set(0, 0.34, z);
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 7, 28).rotateY(Math.PI / 2), black);
    tyre.castShadow = true;
    w.add(tyre);
    for (let i = 0; i < 6; i++) w.add(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.62, 3).rotateX(i * Math.PI / 6), steel));
    g.add(w);
    return w;
  });
  const rear = v3(0, 0.34, 0.53);
  const crank = v3(0, 0.3, 0.08);
  const seat = v3(0, 0.84, 0.24);
  const head = v3(0, 0.82, -0.36);
  tube(crank, seat, 0.018, paint);
  tube(crank, head, 0.02, paint);
  tube(v3(0, 0.74, 0.21), head, 0.018, paint);
  tube(rear, crank, 0.012, paint);
  tube(rear, v3(0, 0.74, 0.21), 0.012, paint);
  tube(v3(0, 0.34, -0.53), v3(0, 0.98, -0.31), 0.018, paint);
  tube(v3(-0.27, 1.02, -0.26), v3(0.27, 1.02, -0.26), 0.014, steel);
  tube(v3(-0.14, 0.3, 0.08), v3(0.14, 0.3, 0.08), 0.02, steel);
  const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 6).scale(0.75, 0.4, 1.15), black);
  saddle.position.copy(seat).y += 0.05;
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.2, 10, 1, true), cane);
  (basket.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  basket.position.set(0, 0.86, -0.58);
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.4), steel);
  rack.position.set(0, 0.72, 0.56);
  g.add(saddle, basket, rack);
  return { g, wheels };
}

// ---------------------------------------------------------------------------
// The country bus

export interface Stop { id: string; my: string; en: string; x: number; z: number; /** Distance along the road from Thazin's end. */ s: number; }

const TOTAL = pathLength(BUS_ROUTE);
const BACK = [...BUS_ROUTE].reverse();

function routeAt(x: number, z: number) {
  let best = 0;
  let d = Infinity;
  for (let s = 0; s < TOTAL; s += 2) {
    const a = along(BUS_ROUTE, s);
    const k = Math.hypot(a.x - x, a.z - z);
    if (k < d) { d = k; best = s; }
  }
  return best;
}

export const STOPS: Stop[] = [
  { id: 'thazin', my: 'သဇင်ရွာ', en: 'Thazin Village', x: SPOT.busStop.x, z: SPOT.busStop.z, s: dist(BUS_ROUTE[0], BUS_ROUTE[1]) },
  ...VILLAGES.map((v) => ({ id: v.id, my: v.my, en: v.en, x: v.stop.x, z: v.stop.z, s: routeAt(v.stop.x, v.stop.z) })),
  { id: 'mandalay', my: 'မန္တလေး ကားဂိတ်', en: 'Mandalay bus station', x: SPOT.busStation.x, z: SPOT.busStation.z, s: TOTAL - 6 },
];
export const stopFare = (a: Stop, b: Stop) => Math.round((300 + Math.abs(a.s - b.s) * 0.5) / 100) * 100;

/** Sets a bus or car on the road at distance s, in its own lane and level with the slope. */
export function setOnRoad(root: THREE.Object3D, path: P2[], s: number, turn: number, lane = LANE, half = 4) {
  const L = pathLength(path);
  const a = along(path, s);
  const side = lane * Math.min(1, Math.max(0, L - s - 4) / 30);
  const x = a.x + Math.cos(a.heading) * side;
  const z = a.z - Math.sin(a.heading) * side;
  const yAt = (q: { x: number; y: number; z: number }) => Math.max(q.y || 0, groundHeight(q.x, q.z));
  root.position.set(x, yAt(a), z);
  const f = along(path, Math.min(L, s + half));
  const b = along(path, Math.max(0, s - half));
  root.rotation.order = 'YXZ';
  const want = Math.atan2(-(f.x - b.x), -(f.z - b.z));
  root.rotation.y += Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)) * turn;
  const pitch = Math.atan2(yAt(f) - yAt(b), Math.max(1, dist(f, b)));
  root.rotation.x += (pitch - root.rotation.x) * Math.max(turn, 0.1);
}

export function createRoam(host: RoamHost) {
  const { scene, world, me, p } = host;

  // ----- Villagers
  const folk = new Townsfolk(scene, (x, z) => world.surface(x, z, groundHeight(x, z)), (x, z) => world.walkable(x, z, world.surface(x, z, groundHeight(x, z))));
  const turn = (h: { x: number; z: number; r: number }) => ({ ...h, ...F(h.x, h.z), r: h.r + Math.PI });
  folk.add('thazin', RESIDENTS.thazin, {
    lanes: THAZIN_LANES.map((l) => l.map((q) => F(q.x, q.z))),
    homes: THAZIN_HOMES.map((h) => ({ ...h, ...turn(h) })),
    pagoda: F(PAGODA.x, PAGODA.z), well: F(WELL.x, WELL.z), green: F(GREEN.x, GREEN.z), tea: turn(TEA),
  });
  for (const v of VILLAGES) folk.add(v.id, RESIDENTS[v.id], { ...v, green: { x: v.x, z: v.z } });
  folk.add('mandalay', RESIDENTS.mandalay, { lanes: [[]], homes: [], pagoda: SPOT.palace, well: SPOT.palace, tea: { ...SPOT.teaShop, r: 0 }, green: SPOT.palace },
    [{ x: 170, z: -1.6 }, { x: 97, z: 9.8 }, { x: 247, z: 48.6 },
      // the riverside market: the porters' corner, then the stall that is for sale
      { x: 95.5, z: -3.4 }, { x: 84.2, z: -8.6 }, { x: 84.2, z: -8.6 }, { x: 84.2, z: -8.6 },
      // the gold beaters' street, and the curio shop on the palace road
      { x: 155.2, z: -31 }, { x: 230.8, z: -38 }]);

  // ----- Bicycles
  const colors = ['#2f6a4a', '#8a2f2a', '#2a4f8a', '#3a3a3a', '#a8742a'];
  const spots: [string, P2, number][] = [
    ['gate', F(-3.4, -66), 0.4], ['mill', F(-5.2, -34.5), 1.2], ['green', F(22, 126), 0.6],
    ...VILLAGES.map((v): [string, P2, number] => [v.id, { x: v.stop.x + v.n.x * 1.6 - v.t.x * 2.2, z: v.stop.z + v.n.z * 1.6 - v.t.z * 2.2 }, Math.atan2(v.t.x, v.t.z)]),
    ['ghat', { x: 71, z: 8.6 }, 0.3], ['station', { x: 138.6, z: 50.4 }, 1.4],
  ];
  const bikes: Bicycle[] = spots.map(([id, at, h], i) => {
    const b = makeBicycle(colors[i % colors.length]);
    scene.add(b.g);
    return { id, ...b, x: at.x, z: at.z, h };
  });
  let bike: Bicycle | null = null;

  function mount(b: Bicycle) {
    bike = b;
    p.x = b.x;
    p.z = b.z;
    p.heading = b.h;
    p.vx = p.vz = 0;
  }
  function dismount() {
    if (!bike) return;
    const b = bike;
    bike = null;
    b.x = p.x;
    b.z = p.z;
    b.h = p.heading;
    me.work = 'none';
    // step off to the left, or to the right if a wall is there
    for (const k of [-0.8, 0.8, 0]) {
      const x = p.x + Math.cos(p.heading) * k;
      const z = p.z - Math.sin(p.heading) * k;
      if (world.walkable(x, z, p.y)) { p.x = x; p.z = z; break; }
    }
  }

  // ----- Country bus
  const coach = new Bus('#2f6f9f', '#f3ead2');
  coach.root.visible = false;
  coach.root.add(makePeople([1, 4, 8, 11].map((n, i) => {
    const seat = coach.seats[Math.min(n, coach.seats.length - 1)];
    return { x: seat.x, y: seat.y - 0.47, z: seat.z, heading: 0, sit: true, woman: i % 2 === 0 };
  }).concat([{ x: coach.driverSeat.x, y: coach.driverSeat.y - 0.47, z: coach.driverSeat.z, heading: 0, sit: true, woman: false }])));
  scene.add(coach.root);
  const run = { mode: 'off' as 'off' | 'coming' | 'waiting' | 'riding' | 'leaving', back: false, s: 0, v: 0, to: 0, from: null as Stop | null, dest: null as Stop | null, t: 0, pull: false };
  const path = () => (run.back ? BACK : BUS_ROUTE);
  const onPath = (s: number) => (run.back ? TOTAL - s : s);

  function call(from: Stop, dest: Stop) {
    run.back = dest.s < from.s;
    run.from = from;
    run.dest = dest;
    run.to = Math.max(1, Math.min(TOTAL - 6, onPath(from.s)));
    run.s = Math.max(0, run.to - 110);
    run.v = run.to - run.s > 40 ? 12 : 5;
    run.mode = 'coming';
    run.pull = false;
    run.t = 0;
    setOnRoad(coach.root, path(), run.s, 1);
    coach.root.visible = true;
  }

  /** The player is in a seat: off to the stop they asked for. */
  function depart() {
    run.mode = 'riding';
    run.t = 1.2;
    run.to = Math.max(1, Math.min(TOTAL - 6, onPath(run.dest!.s)));
  }

  /** Runs the bus; says 'here' when it pulls in to collect the player and 'there' when it sets them down. */
  function drive(dt: number, most: number): 'here' | 'there' | null {
    if (run.mode === 'off') return null;
    let out: 'here' | 'there' | null = null;
    if (run.mode === 'waiting') {
      coach.doorOpen = 1;
      run.t += dt;
      if (Math.hypot(coach.root.position.x - p.x, coach.root.position.z - p.z) > 45 || run.t > 90) { run.mode = 'leaving'; run.to = Math.min(TOTAL - 6, run.s + 160); }
    } else if (run.t > 0 && run.mode === 'riding') {
      run.t -= dt;
      coach.doorOpen = Math.max(0, run.t);
    } else {
      coach.doorOpen = Math.max(0, coach.doorOpen - dt * 2);
      if (run.pull) { run.pull = false; run.to = Math.min(run.to, run.s + 6 + run.v * run.v / 4.4); }
      const left = run.to - run.s;
      // slower on the bends and through the town
      const bend = Math.abs(Math.sin((along(path(), run.s + 26).heading - along(path(), run.s).heading) / 2));
      const top = Math.min(20 - bend * 22, onPath(run.s) > TOTAL - 160 ? 10 : 20);
      const want = Math.min(Math.max(8, top), Math.sqrt(Math.max(0, 2 * 2.2 * left)) + 0.05, most);
      run.v += Math.max(-4 * dt, Math.min(2.4 * dt, want - run.v));
      run.s = Math.min(run.to, run.s + run.v * dt);
      if (left < 0.3) {
        run.v = 0;
        if (run.mode === 'coming') { run.mode = 'waiting'; run.t = 0; out = 'here'; }
        else if (run.mode === 'riding') { run.mode = 'leaving'; run.t = 0; run.to = Math.min(TOTAL - 6, run.s + 160); out = 'there'; }
        else if (coach.root.position.distanceTo(v3(p.x, p.y, p.z)) > 60) { run.mode = 'off'; coach.root.visible = false; }
      }
    }
    const before = coach.root.position.clone();
    setOnRoad(coach.root, path(), run.s, Math.min(1, dt * 4));
    const rolled = before.distanceTo(coach.root.position);
    coach.update(rolled < 5 ? rolled : 0, dt);
    return out;
  }

  /** Where to walk to reach the door, round the front if the bus is in between. */
  function doorPath(): P2[] {
    const l = coach.root.worldToLocal(v3(p.x, p.y, p.z));
    const w = (x: number, z: number) => { const q = coach.root.localToWorld(v3(x, 0, z)); return { x: q.x, z: q.z }; };
    const door = w(coach.doorStep.x + 0.6, coach.doorStep.z);
    return l.x < 1.3 ? [w(-2.2, -7.2), w(2.2, -7.2), door] : [door];
  }

  let shown = 0;
  let wheel = 0;
  return {
    folk, bikes, coach, run, call, depart, doorPath, mount, dismount,
    get bike() { return bike; },
    /** hour: the time of day; most: the speed the traffic in front of the bus allows. */
    update(dt: number, hour: number, most = Infinity) {
      folk.update(dt, p.x, p.z, hour);
      const from = { x: p.x, z: p.z };
      shown -= dt;
      for (const b of bikes) {
        if (b === bike) {
          const moved = Math.hypot(from.x - b.x, from.z - b.z);
          b.x = p.x;
          b.z = p.z;
          b.h = p.heading;
          wheel -= moved / 0.34;
          for (const w of b.wheels) w.rotation.x = wheel;
        }
        if (b === bike || shown <= 0) {
          b.g.position.set(b.x, b === bike ? p.y : world.surface(b.x, b.z, groundHeight(b.x, b.z)), b.z);
          b.g.rotation.set(0, b.h, b === bike ? 0 : 0.14);
          b.g.visible = b === bike || Math.hypot(b.x - p.x, b.z - p.z) < 90;
        }
      }
      if (shown <= 0) shown = 0.5;
      return drive(dt, most);
    },
    get speed() { return run.v; },
    fareNote: (a: Stop, b: Stop) => `${kyat(stopFare(a, b))}`,
    /** Game minutes the ride takes. */
    rideMinutes: (a: Stop, b: Stop) => FARES.bus.minutes * Math.abs(a.s - b.s) / TOTAL,
  };
}

export type Roam = ReturnType<typeof createRoam>;
export { facing, hhmm, label, talk, type TalkLine, type Townsman };
