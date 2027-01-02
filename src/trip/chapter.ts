import { MARKETS, TOWN_CLOCK, YANKIN_STAIR, YANKIN_SUMMIT } from '../mandalay/east';
import { CLOCK, hillHeight, lakeDepth, onUbein, STAIR, SUMMIT, TEMPLES, UBEIN } from '../mandalay/places';
import * as THREE from 'three';
import { Avatar, type Look } from '../thazin/avatar';
import { makePeople } from './people';
import { Cart, CART, Ox } from '../thazin/farm/rigs';
import type { Game } from '../game';
import { createFarm, type Whereabouts } from '../thazin/farm';
import type { FarmHost } from '../thazin/farm/host';
import { BED } from '../thazin/farm/layout';
import { HOURS, OWN } from '../thazin/farm/rules';
import { START } from '../thazin/terrain';
import { cartText, FarmUI } from '../thazin/farm/ui';
import { createGate } from '../thazin/gate';
import { audio } from '../audio';
import type { TripSound } from './audio';
import { createSoundscape, type Runner } from './soundscape';
import {
  FARES, GHAT_DRIVERS, ETA, PLANK_PRICE, PYI_PER_SACK, PYI_TRIP, STATION_DRIVERS, KG_PER_PYI,
  askBetter, counterOptions, netOf, nextDeparture, offer, openHaggle, openSale, saleTotal, surpriseFee, tripFare, villageValue,
  type Driver, type Haggle, type Line, type Route, type Sale,
} from './deal';
import {
  along, BRIDGE, BUS_ROUTE, CART_TO_BUS, CART_TO_GHAT, dist, FOREST_HALT, groundHeight, pathLength, SPOT, TRISHAW_FROM_GHAT,
  F, inFarm, toFarm, VILLAGE, TRISHAW_FROM_STATION, VILLAGES, WALK_GHAT_TO_SCALE, type P2,
} from './layout';
import { Atlas, farText, type Place } from './atlas';
import { drawMap } from './mapdraw';
import { roadAt } from './roadnames';
import { SUNSET } from '../mandalay/riverside';
import { hhmm, kyat, myNum, type DialogChoice, type MenuItem, type TripUI } from './ui';
import { Bus, Ferry, makeSack, Trishaw } from './vehicles';
import { voices } from '../audio/voices';
import { createRoam, SADDLE, setOnRoad, stopFare, STOPS, talk, label, type Stop, type TalkLine, type Townsman } from './roam';
import { createDriving, type Ride as Vehicle } from '../drive';
import { findWay } from '../drive/route';
import { createLiving } from '../living';
import { footpath } from './path';
import { sky } from '../sky/state';
import type { TripWorld } from './world';
import { keyFor } from '../mood/slot';
import { playing } from '../mood/moods';
import { createShowroom } from '../showroom';
import { createEstate } from '../estate';
import type { MoodHost, MoodRun } from '../mood/types';
import { createAuto, type AutoJob } from '../auto';
import { ask } from '../auto/ask';
import { createDust } from '../auto/dust';
import { tempo } from '../auto/tempo';

// The whole country: who and what the player can meet, ride and use, and the
// one key and click that reaches all of it, the farm's own things included
// (src/thazin/farm). It also tells one story of its own:
//
// "Two Sacks to Mandalay" (မြို့တက်တဲ့ ဆန်နှစ်အိတ်). The player's own two
// sacks of rice go from the village mill by ox cart to the bus stop or the
// ghat, by bus over the South Bridge or by ferry straight across, by trishaw
// or on the shoulder to Daw Myint's brokerage, where the player haggles and
// sells. Every step is click-to-act: hover names a thing and its state, a
// click lists what can be done now, and the character goes and does it.

export interface Walker { x: number; z: number; y: number; heading: number; vx: number; vz: number; }

export interface ChapterEnv {
  game: Game;
  /** The world as the farm sees it. */
  farm: Omit<FarmHost, 'goToMandalay'>;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  world: TripWorld;
  sound: TripSound;
  ui: TripUI;
  me: Avatar;
  player: Walker;
  dev: boolean;
  params: URLSearchParams;
  setPose(x: number, z: number, heading: number, feet?: number): void;
}

/** The driver, on the right, looks a little towards the middle of the car, which brings the far door mirror into view; rad. */
const INWARD = 0.12;

export type CameraMode =
  | { kind: 'still'; pos: THREE.Vector3; at: THREE.Vector3 }
  | { kind: 'follow'; lift?: number; distance?: number }
  | { kind: 'eye'; pos: THREE.Vector3; yaw: number; pitch: number };

type SackAt =
  | { on: 'mill' } | { on: 'carried' } | { on: 'cart' } | { on: 'bus' } | { on: 'boat' } | { on: 'trishaw' }
  | { on: 'ground'; x: number; z: number; h: number } | { on: 'scale' } | { on: 'sold' };

interface Sack { n: number; at: SackAt; mesh: THREE.Group; }

interface Step {
  label: string;
  at?: () => P2 | null;
  reach?: number;
  /** Hold here until this is true. */
  wait?: () => boolean;
  run?: () => Step[] | void;
}

interface Choice extends MenuItem { go?: () => void; }

interface Thing {
  id: string;
  pos(): THREE.Vector3 | null;
  r: number;
  /** E goes to a person or a job close by before this. */
  yields?: true;
  /** Pointing at something wide and flat; see MoodThing. */
  hit?(ray: THREE.Ray): number | null;
  shy?(): number;
  tap?(at: { x: number; z: number }): boolean;
  name(): string;
  state(): string;
  menu(): Choice[];
}

interface Beat {
  who: string;
  my: string;
  en: string;
  choices?: (DialogChoice & { then?: (input?: string) => void })[];
  input?: string;
  voice?: string | null;
}

type Phase =
  | 'roam' | 'intro' | 'load' | 'route' | 'lead'
  | 'busWait' | 'busLoad' | 'busBoard' | 'busPay' | 'busSeat' | 'busRide' | 'busArrived' | 'busUnload'
  | 'ghat' | 'boatLoad' | 'boatBoard' | 'boatWait' | 'crossing' | 'boatUnload' | 'cityGhat'
  | 'trishawAsk' | 'trishawLoad' | 'trishawSit' | 'trishawRide' | 'toScale' | 'broker' | 'sold' | 'free' | 'end';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const fwd = (h: number) => ({ x: -Math.sin(h), z: -Math.cos(h) });
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

const NAME_KEY = keyFor('trip.name');
const TRIP_KEY = keyFor('trip.solo');

function readName() {
  try { return localStorage.getItem(NAME_KEY) || 'ချစ်'; } catch { return 'ချစ်'; }
}

export function createChapter(env: ChapterEnv) {
  const { game: G, scene, camera, world, sound, ui, me, player: p } = env;
  const tmp = v3();

  // -----------------------------------------------------------------------
  // The rice comes from the farm, and the money goes into the same pocket.
  const millYard = { x: SPOT.cart.x - 3, z: SPOT.cart.z - 3 };
  const pyiHeld = () => (G.player.bag.rice ?? 0) + (G.village.cart.load.rice ?? 0);
  let timeScale = 1;
  let name = readName();
  voices.player = () => name;

  // -----------------------------------------------------------------------
  // People
  const people: Avatar[] = [];
  function person(look: Look, x: number, z: number, heading: number, female = false) {
    const a = new Avatar(female ? { ...look, model: 'auntie' } : look);
    a.root.position.set(x, world.surface(x, z), z);
    a.root.rotation.y = heading;
    if (female) {
      // the rigged woman wears her hair in a bun; a flower goes in it
      const flower = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 1), new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.7 }));
      flower.position.set(0.045, 0.115, 0.13);
      a.head.add(flower);
    }
    scene.add(a.root);
    people.push(a);
    return a;
  }
  const utun = person({ outfit: 'longyi', old: true, shirt: '#efe6d2', longyi: '#5a4632' }, SPOT.utun.x, SPOT.utun.z, -Math.PI / 2 - 0.4);
  const bahla = person({ outfit: 'longyi', old: true, hat: true, shirt: '#d8cdb4', longyi: '#3e4f3a' }, SPOT.bahla.x, SPOT.bahla.z, Math.PI * 0.85);
  const busDriver = person({ outfit: 'longyi', shirt: '#f4f4f0', longyi: '#2a3a5a' }, 0, 0, 0);
  const passenger = person({ outfit: 'longyi', shirt: '#a8c0d8', longyi: '#6a4a3a', old: true }, 0, 0, 0);
  const boatman = person({ outfit: 'longyi', hat: true, shirt: '#c9d2c0', longyi: '#4a3a5a' }, SPOT.boatman.x, SPOT.boatman.z, Math.PI / 2);
  const dawMyint = person({ outfit: 'longyi', shirt: '#f3e2ea', longyi: '#7a2a4a', skin: '#9a6440' }, SPOT.dawmyint.x, SPOT.dawmyint.z, Math.PI * 0.75, true);
  for (const [a, who] of [[utun, 'ဦးထွန်း'], [bahla, 'ဦးဘလှ'], [busDriver, 'ကားဆရာ'], [passenger, 'ခရီးသည်'], [boatman, 'လှေဆရာ'], [dawMyint, 'ဒေါ်မြင့်']] as const) a.who = who;
  busDriver.work = 'sit';
  passenger.work = 'sit';

  // -----------------------------------------------------------------------
  // Cart and oxen
  const cart = new Cart(world.materials);
  scene.add(cart.root);
  const oxen = [new Ox(), new Ox('#efe0c4')];
  for (const o of oxen) scene.add(o.root);
  const cartHome = { x: SPOT.cart.x, z: SPOT.cart.z, heading: along(CART_TO_BUS, 0.1).heading, path: null as P2[] | null, s: 0, speed: 0 };
  const cartState = { ...cartHome };
  const cartSlots = [v3(-0.25, 1.24, 0.35), v3(0.25, 1.24, 0.35)];

  function cartPoints() {
    const f = fwd(cartState.heading);
    const px = -f.z;
    const pz = f.x;
    const c = cartState;
    return {
      rear: { x: c.x - f.x * (CART.rear + 0.6), z: c.z - f.z * (CART.rear + 0.6) },
      oxen: [-1, 1].map((s) => ({ x: c.x + f.x * CART.oxen + px * 0.45 * s, z: c.z + f.z * CART.oxen + pz * 0.45 * s })),
      lead: { x: c.x + f.x * (CART.oxen + 0.4) + px * 1.25, z: c.z + f.z * (CART.oxen + 0.4) + pz * 1.25 },
    };
  }

  // -----------------------------------------------------------------------
  // Vehicles
  const bus = new Bus();
  scene.add(bus.root);
  const parkedBus = new Bus('#c9372c', '#f1c232');
  parkedBus.root.position.set(SPOT.busStation.x + 7, groundHeight(SPOT.busStation.x, SPOT.busStation.z), SPOT.busStation.z + 1.5);
  parkedBus.root.rotation.y = -Math.PI / 2;
  scene.add(parkedBus.root);
  // seated passengers (the Blender villagers' still sitting copies) and the driver
  bus.root.add(makePeople([0, 3, 9, 10].map((n, i) => {
    const seat = bus.seats[n];
    return { x: seat.x, y: seat.y - 0.47, z: seat.z, heading: 0, sit: true, woman: i % 2 === 1 };
  })));
  bus.root.add(busDriver.root);
  busDriver.root.position.copy(bus.driverSeat).setY(bus.driverSeat.y - 0.08);
  busDriver.root.rotation.y = 0;
  const PASSENGER_SEAT = 5;
  bus.root.add(passenger.root);
  passenger.root.position.copy(bus.seats[PASSENGER_SEAT]).setY(bus.seats[PASSENGER_SEAT].y - 0.05);

  const routeLen: number[] = [0];
  for (let i = 1; i < BUS_ROUTE.length; i++) routeLen.push(routeLen[i - 1] + dist(BUS_ROUTE[i - 1], BUS_ROUTE[i]));
  const ROUTE_TOTAL = routeLen[routeLen.length - 1];
  const STOP_S = routeLen[1];
  const HALT_S = routeLen[FOREST_HALT];
  const END_S = ROUTE_TOTAL - 6;
  const BRIDGE_S0 = routeLen[BUS_ROUTE.findIndex((q) => q.y === BRIDGE.y)];
  const busAway = {
    s: -1, v: 0, mode: 'away' as 'away' | 'arriving' | 'stopped' | 'driving' | 'halt' | 'terminal',
    due: 0, halted: 0, leaveAt: 0, stopTimer: 0,
  };
  const busState = { ...busAway };

  const ferry = new Ferry();
  scene.add(ferry.root);
  ferry.root.add(boatman.root);
  boatman.root.position.copy(ferry.helm);
  boatman.root.rotation.y = 0;
  const ferryState = { x: SPOT.ferryVillage.x, v: 0, side: 'village' as 'village' | 'city', mode: 'moored' as 'moored' | 'crossing', due: 0, idleTimer: 8, mine: false };
  const FERRY_X = { village: SPOT.ferryVillage.x, city: SPOT.ferryCity.x };
  // two villagers riding the ferry, sitting on the benches
  ferry.root.add(makePeople([
    { x: -0.5, y: 0.43, z: -2.6, heading: 0, sit: true, woman: true },
    { x: 0.5, y: 0.43, z: 3.6, heading: 0, sit: true, hat: true },
  ]));

  interface Rickshaw { driver: Driver; t: Trishaw; who: Avatar; home: { x: number; z: number; heading: number }; refused: boolean; }
  const rickshaws: Rickshaw[] = [];
  const addRickshaw = (d: Driver, home: { x: number; z: number; heading: number }) => {
    const t = new Trishaw(d.color);
    t.root.position.set(home.x, groundHeight(home.x, home.z), home.z);
    t.root.rotation.y = home.heading;
    scene.add(t.root);
    const who = person({ outfit: 'longyi', ...d.look }, 0, 0, 0);
    t.root.add(who.root);
    who.root.position.copy(t.saddle).setY(t.saddle.y - 0.12);
    who.work = 'sit';
    rickshaws.push({ driver: d, t, who, home, refused: false });
  };
  STATION_DRIVERS.forEach((d, i) => addRickshaw(d, SPOT.stationTrishaws[i]));
  GHAT_DRIVERS.forEach((d, i) => addRickshaw(d, SPOT.ghatTrishaws[i]));
  let hired: Rickshaw | null = null;
  const tState = { path: null as P2[] | null, s: 0, v: 0 };

  // -----------------------------------------------------------------------
  // Open world: villagers, bicycles and the country bus
  const roam = createRoam({ scene, world, me, p });
  /** Vehicles to drive, and the traffic (src/drive). */
  const drive = createDriving({ scene, world, me, p, someone: (x, z) => !drive.striker && roam.folk.blocked(x, z) });
  const offVehicle = () => { roam.dismount(); drive.dismount(); };
  /** Free to go anywhere and take any ride. */
  const free = () => phase === 'roam' || phase === 'free';

  // -----------------------------------------------------------------------
  // The farm, in the same ground
  const farmUI = new FarmUI(ui);
  const farm = createFarm({
    ctx: { ...env.farm, goToMandalay: () => toTown() },
    ui: farmUI, auto: () => auto.start(), scene: world.farmScene, chapterScene: world.chapterScene,
    persist: () => persist(),
    quiet: () => !asleep && !beats.length && !ui.routeOpen && !ui.slipOpen && !living.journalOpen() && !busy(),
    onPlan: () => cancelPlan(false),
    path(to) {
      const ok = (x: number, z: number) => world.walkable(x, z, p.y);
      const wide = (x: number, z: number) => ok(x, z) && ok(x + 0.2, z) && ok(x - 0.2, z) && ok(x, z + 0.2) && ok(x, z - 0.2);
      const at = F(to.x, to.z);
      return (footpath(p, at, wide) ?? footpath(p, at, ok))?.map((q) => toFarm(q.x, q.z)) ?? null;
    },
  });
  const gate = createGate(world.farm.gatePivot, sound);
  const atGate = () => { const f = env.farm.player; return where() === 'farm' && !farm.riding && gate.near(f.x, f.z, f.y); };
  /** Who moves the body: the farm on its own land, and otherwise the open country or a vehicle. */
  const where = (): Whereabouts => (asleep || ride || roam.bike || drive.riding || !free() ? 'away' : inFarm(p.x, p.z) ? 'farm' : 'out');
  const LADEN = 'ပခုံးပေါ်က အရင်ချ (G) · Put down what you carry first (G)';

  // -----------------------------------------------------------------------
  // The living city: street life, stories, parcel work and things to buy
  let posed = false;
  /** On foot to a place by the way a person would take, then something to do there. */
  function walkTo(label: string, at: P2, reach: number, then: () => void) {
    offVehicle();
    // an elbow's room to either side, so that corners are not caught
    const ok = (x: number, z: number) => world.walkable(x, z, p.y);
    const wide = (x: number, z: number) => ok(x, z) && ok(x + 0.2, z) && ok(x - 0.2, z) && ok(x, z + 0.2) && ok(x, z - 0.2);
    const round = (x: number, z: number) => wide(x, z) && !drive.traffic.hit(x, z, 0.35);
    const steps = (way: P2[]) => way.map((q, i) => (i < way.length - 1 ? go(label, () => q, 0.25) : go(label, () => q, reach, then)));
    startPlan(label, steps(footpath(p, at, round) ?? footpath(p, at, wide) ?? footpath(p, at, ok) ?? [at]), () => {
      const way = footpath(p, at, round) ?? footpath(p, at, ok);
      return way && steps(way);
    });
  }
  let run: MoodRun = {};
  /** Set further down, once there are things to click. */
  let showroom: ReturnType<typeof createShowroom> | null = null;
  let estate: ReturnType<typeof createEstate> | null = null;
  /** At a shop's counter, choosing a car, or in the middle of a game with the rings. */
  const busy = () => ask.isOpen || living.busy || !!showroom?.isOpen || !!estate?.isOpen;
  const living = createLiving({
    stories: playing.stories, moodTalk: (t, say) => run.talk?.(t, say) ?? [], moodRows: () => [...run.journal?.() ?? [], ...(playing.stories === 'none' ? [] : estate?.journal() ?? [])],
    scene, camera, ground: world, folk: roam.folk, p, seats: world.landmarks.seats,
    // nobody hails a cab from someone in the middle of a race or a fight
    free: () => free() && !ride && !run.alarm && !run.scene,
    name: () => name,
    money: () => G.money, setMoney: (n) => { G.money = n; },
    minutes: () => G.minutes,
    pass: (m) => sleepThrough(m),
    rice: () => G.player.bag.rice ?? 0,
    takeRice(n) { G.player.bag.rice = (G.player.bag.rice ?? 0) - n; if (G.player.bag.rice <= 0) delete G.player.bag.rice; },
    saving: () => !G.frozen, persist: () => persist(),
    toast: (text, good) => ui.toast(text, good), coins: () => sound.coins(), cash: () => sound.cash(),
    fly(from) {
      const at = tmp.set(from.x, from.y, from.z).project(camera);
      // someone out of sight hands it in from the edge of the view
      const seen = at.z < 1 && Math.abs(at.x) < 0.95 && Math.abs(at.y) < 0.9;
      ui.fly(seen ? { x: (at.x + 1) / 2 * window.innerWidth, y: (1 - at.y) / 2 * window.innerHeight } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.7 }, (n) => sound.clink(n));
    },
    chime: () => sound.chime(),
    say: (line) => say(lineBeat(line, () => living.endTalk())),
    mended: () => !!G.village.familyFloor,
    // in a scene of a mood's own nobody hails the driver, nor when someone is in the seat already
    vehicle: () => (run.scene || run.full ? null : drive.state),
    way: (from, to) => findWay(drive.net, from, to),
    saying: () => paused || beats.length > 0 || !!menuChoices || farm.busy || farm.talking,
    shops: world.city.shops, me,
    walkTo,
    radio: () => tuneRadio(),
    pose: (work) => { if (work) me.work = work; else if (posed) me.work = 'none'; posed = !!work; },
    sound: (name, at) => {
      if (name === 'bigbell') audio.play('bell.temple', at ?? null, { range: 1500 });
      else if (name === 'bell') audio.play('bell.small', at ?? null);
      else if (name === 'gold') audio.play('bell.small', at ?? null, { level: 0.35, rate: 2.4 });
      else if (name === 'door') sound.door();
      else sound.thud(name === 'kick' ? 0.35 : name === 'tap' ? 0.12 : 0.2);
    },
    giveBike: (at) => { drive.give({ id: 'my-moto', kind: 'moto', at }); },
  });
  // drivers brake for people crossing, and people look round at a horn
  drive.obstacles.push(() => living.walkers().map((w) => ({ ...w, r: 0.4 })));
  drive.onHorn((h) => living.startle(h.x, h.z));
  /** Traffic close enough for people on foot to step away from. */
  const passing = () => drive.traffic.drivers.filter((d) => d.v > 0.6 && Math.hypot(d.at.x - p.x, d.at.z - p.z) < 90)
    .map((d) => ({ x: d.at.x, z: d.at.z, vx: d.vx, vz: d.vz, speed: d.v }));

  // -----------------------------------------------------------------------
  // The two sacks
  const sacks: Sack[] = [0, 1].map((n) => {
    const mesh = makeSack(name, n + 1);
    scene.add(mesh);
    return { n, at: { on: 'sold' } as SackAt, mesh };
  });
  function relabel() {
    sacks.forEach((s) => {
      const m = makeSack(name, s.n + 1);
      scene.remove(s.mesh);
      scene.add(m);
      s.mesh = m;
    });
  }
  const carried = () => sacks.find((s) => s.at.on === 'carried') ?? null;
  const count = (on: SackAt['on']) => sacks.filter((s) => s.at.on === on).length;
  const sampleCup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.08, 12), new THREE.MeshStandardMaterial({ color: '#e8e0cc', roughness: 0.5 }));
  sampleCup.visible = false;
  me.leftHand.add(sampleCup);
  const purse = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8).scale(1, 0.8, 0.6), new THREE.MeshStandardMaterial({ color: '#7a4a2a', roughness: 0.8 }));
  purse.visible = false;
  me.hand.add(purse);

  function placeSacks() {
    sacks.forEach((s, i) => {
      const m = s.mesh;
      m.visible = s.at.on !== 'sold';
      const a = s.at;
      switch (a.on) {
        case 'mill': m.position.set(SPOT.sacks[i].x, world.surface(SPOT.sacks[i].x, SPOT.sacks[i].z) + 0.2, SPOT.sacks[i].z); m.rotation.set(0, 0.3 + i * 0.4, 0); break;
        case 'carried': me.root.localToWorld(m.position.set(0.2, 1.62, 0.02)); m.rotation.set(0, me.root.rotation.y + Math.PI / 2, 0); break;
        case 'cart': cart.root.localToWorld(m.position.copy(cartSlots[i])); m.rotation.set(0, cartState.heading + Math.PI / 2, 0); break;
        case 'bus': bus.root.localToWorld(m.position.copy(bus.cargo[i])); m.rotation.set(0, bus.root.rotation.y, 0); break;
        case 'boat': ferry.root.localToWorld(m.position.copy(ferry.cargo[i])); m.rotation.set(0, ferry.root.rotation.y, 0); break;
        case 'trishaw': if (hired) { hired.t.root.localToWorld(m.position.copy(hired.t.rack[i])); m.rotation.set(0, hired.t.root.rotation.y, 0); } break;
        case 'ground': m.position.set(a.x, world.surface(a.x, a.z) + 0.2, a.z); m.rotation.set(0, a.h, 0); break;
        case 'scale': m.position.set(SPOT.scale.x + (i ? 0.25 : -0.25), world.surface(SPOT.scale.x, SPOT.scale.z) + 0.38 + i * 0.05, SPOT.scale.z); m.rotation.set(0, 0.2 * i, 0); break;
        case 'sold': break;
      }
    });
  }

  // -----------------------------------------------------------------------
  // Story state
  let phase: Phase = 'roam';
  let route: Route | null = null;
  let ledger: Line[] = [];
  let haggle: Haggle | null = null;
  let sale: Sale | null = null;
  let sampleShown = false;
  let boughtPlank = false;
  let plan: Step[] = [];
  /** The rest of a walk from where the player stands now, for when a car has pushed them off the line. */
  let reroute: (() => Step[] | null) | null = null;
  let reroutes = 0;
  /** Seconds for which the new way, which goes round the cars too, is walked as it is. */
  let onWay = 0;
  let planLabel = '';
  let stuck = 0;
  let lastD = Infinity;
  let nudge = 0;
  /** Which way round a car, 0 when none is near, and seconds until that is forgotten. */
  let skirt = 0;
  let clearOf = 0;
  /** Times stepped aside for whatever is in the way; each goes further, so a parked car is passed too. */
  let detours = 0;
  /** The rest of the last carry, to take up again after stopping on the way. */
  let carryOn: (() => void) | null = null;
  let side = 1;
  type Ride = { kind: 'bus' | 'coach' | 'boat' | 'trishaw' | 'cart'; local: THREE.Vector3; sit: boolean; yaw: number };
  let ride: Ride | null = null;
  let getOff = false;
  let beats: Beat[] = [];
  let subs: { who: string; my: string; en: string; t: number }[] = [];
  let subT = 0;
  const said = new Set<string>();
  let lookYaw = 0;
  let lookPitch = 0;
  /** Gone to bed by Sleep mode, from the press of the button until awake again. */
  let asleep = false;
  /** On the mat, once the screen has gone dark. */
  let inBed = false;
  /** Fades to black under way. */
  let fading = 0;

  const pay = (amount: number, line: Omit<Line, 'amount'>) => {
    G.money -= amount;
    ledger.push({ ...line, amount: -amount });
    sound.coins();
    ui.toast(`−${kyat(amount)} · ${line.my}`, true);
  };

  // -----------------------------------------------------------------------
  // Dialogs and subtitles

  function say(...list: Beat[]) {
    beats.push(...list);
    showBeat();
  }

  function sayNow(...list: Beat[]) {
    beats.unshift(...list);
    showBeat();
  }

  function showBeat() {
    const b = beats[0];
    if (!b) { ui.dialog(null, speaker); return; }
    ui.dialog({
      who: b.who, my: b.my, en: b.en, input: b.input, voice: b.voice,
      choices: b.choices ?? [{ my: 'ဆက်ရန်', en: 'Continue' }],
    }, speaker);
  }

  function choose(i: number, input?: string) {
    const b = beats[0];
    if (!b) return;
    const c = b.choices?.[i];
    if (b.choices && !c) return;
    if (c?.disabled) return;
    beats.shift();
    c?.then?.(input);
    showBeat();
  }
  const speaker = { choose };

  function sub(who: string, my: string, en: string, t = 5) {
    subs.push({ who, my, en, t });
  }

  // -----------------------------------------------------------------------
  // Plans: the character walks and does each step

  const go = (label: string, at: () => P2 | null, reach = 0.6, run?: Step['run']): Step => ({ label, at, reach, run });
  /** Onto the village jetty from the bank first, so nobody walks into the river. */
  const viaJetty = (): Step[] => (p.x < SPOT.villageJetty.x0 + 0.5 || Math.abs(p.z) > 1.4 ? [go('ဆိပ်ခံဆီ / To the jetty', () => ({ x: SPOT.villageJetty.x0 - 1, z: 0.2 }), 0.6), go('ဆိပ်ခံ', () => ({ x: SPOT.villageJetty.x0 + 1, z: 0.2 }), 0.6)] : []);
  const pos = () => ({ x: p.x, z: p.z });

  function startPlan(label: string, steps: Step[], again: (() => Step[] | null) | null = null) {
    drive.dismount();
    farm.cancel();
    plan = steps;
    reroute = again;
    reroutes = 0;
    onWay = 0;
    planLabel = label;
    stuck = 0;
    nudge = 0;
    detours = 0;
    lastD = Infinity;
  }

  function cancelPlan(note = true) {
    if (!plan.length) return;
    plan = [];
    if (note) ui.toast('ရပ်လိုက်ပြီ · Stopped', true);
  }

  function face(t: P2) {
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    if (Math.hypot(dx, dz) > 0.1) p.heading = Math.atan2(-dx, -dz);
  }

  function pickSack(s: Sack) {
    if (carried()) return;
    s.at = { on: 'carried' };
    me.hold = 'shoulder';
    sound.thud(0.4);
  }

  function putSack(s: Sack, at: SackAt) {
    s.at = at;
    me.hold = 'none';
    sound.sackDown();
  }

  /** Walk to a sack, lift it, carry it somewhere and set it down. */
  function carryPlan(s: Sack, from: () => P2 | null, to: () => P2 | null, put: () => SackAt, label: string, via: P2[] = []): Step[] {
    const onward = () => [
      ...via.map((v) => go(label, () => v, 1.2)),
      go(label, to, 0.7, () => { if (s.at.on === 'carried') { const at = to(); if (at) face(at); putSack(s, put()); } }),
    ];
    carryOn = () => startPlan(label, onward());
    return [go('အိတ်ဆီ / To the sack', from, 0.9, () => { if (!carried()) pickSack(s); }), ...onward()];
  }

  function sackSpot(s: Sack): P2 | null {
    const m = s.mesh.position;
    if (s.at.on === 'cart') return cartPoints().rear;
    if (s.at.on === 'bus') return bus.root.localToWorld(tmp.copy(bus.rearKerb));
    if (s.at.on === 'boat') return { x: ferryState.side === 'village' ? SPOT.villageJetty.x1 - 0.5 : SPOT.cityJetty.x0 + 0.5, z: 0.6 };
    if (s.at.on === 'trishaw' && hired) return hired.t.root.localToWorld(tmp.set(0.95, 0, 1.4));
    return { x: m.x, z: m.z + 0.4 };
  }

  function updatePlan(dt: number) {
    if (!plan.length || beats.length || ride) return false;
    const step = plan[0];
    const at = step.at?.() ?? null;
    if (at && dist(at, pos()) > (step.reach ?? 0.6)) {
      // walk
      const d = dist(at, pos());
      const speed = (carried() ? 1.7 : 2.2) * timeWalk() * (auto.on ? tempo.value : 1);
      let dx = (at.x - p.x) / d;
      let dz = (at.z - p.z) / d;
      // round a car standing in the way, keeping to the same side of it
      onWay -= dt;
      const car = onWay > 0 ? null : drive.traffic.hit(p.x + dx * 0.4, p.z + dz * 0.4, 0.3) ?? drive.traffic.hit(p.x, p.z, 0.3);
      if ((car || stuck > 0.7) && reroute && reroutes < 12) {
        const rest = reroute();
        reroutes++;
        onWay = 1.5;
        if (rest) { plan = rest; stuck = 0; nudge = 0; skirt = 0; lastD = Infinity; return true; }
      }
      if (car) {
        if (!skirt) skirt = car.nx * dz - car.nz * dx >= 0 ? 1 : -1;
        clearOf = 0.5;
        // along its side, and a little outwards if already against it
        dx = -car.nz * skirt + car.nx * 0.25;
        dz = car.nx * skirt + car.nz * 0.25;
      } else if ((clearOf -= dt) <= 0) skirt = 0;
      if (nudge > 0) { nudge -= dt; if (!car) [dx, dz] = [-dz * side, dx * side]; }
      const len = Math.min(d, speed * dt);
      const nx = p.x + dx * len;
      const nz = p.z + dz * len;
      // standing somewhere blocked (a door step, a jetty edge): step out freely
      const free = !world.walkable(p.x, p.z, p.y);
      if (free || world.walkable(nx, p.z, p.y)) p.x = nx;
      if (free || world.walkable(p.x, nz, p.y)) p.z = nz;
      p.vx = dx * speed;
      p.vz = dz * speed;
      const want = Math.atan2(-dx, -dz);
      p.heading = lerpAngle(p.heading, want, Math.min(1, dt * 10));
      const after = dist(at, pos());
      if (after > lastD - speed * dt * 0.25) stuck += dt; else stuck = Math.max(0, stuck - dt);
      lastD = after;
      if (stuck > 0.7 && nudge <= 0 && !skirt) { nudge = Math.min(4, 0.6 * 1.7 ** detours++); side = -side; }
      if (stuck === 0) detours = 0;
      if (stuck > 15) { cancelPlan(false); ui.toast('လမ်းပိတ်နေတယ် · Can’t get there. Walk closer and try again', false); }
      return true;
    }
    if (step.wait && !step.wait()) return false;
    plan.shift();
    stuck = 0;
    nudge = 0;
    detours = 0;
    lastD = Infinity;
    p.vx = p.vz = 0;
    const more = step.run?.();
    if (more && more.length) plan.unshift(...more);
    return false;
  }
  const timeWalk = () => living.shops.pace;

  // -----------------------------------------------------------------------
  // Sitting on and leaving vehicles

  function board(kind: Ride['kind'], local: THREE.Vector3, sit: boolean, yaw = 0) {
    ride = { kind, local: local.clone(), sit, yaw };
    me.work = sit ? 'sit' : 'none';
    me.hold = 'none';
    lookYaw = 0;
    lookPitch = 0;
  }

  function leave(x: number, z: number, heading: number) {
    ride = null;
    me.work = 'none';
    env.setPose(x, z, heading);
  }

  function rideRoot() {
    if (!ride) return null;
    return ride.kind === 'bus' ? bus.root : ride.kind === 'coach' ? roam.coach.root : ride.kind === 'boat' ? ferry.root : ride.kind === 'trishaw' ? hired?.t.root ?? null : cart.root;
  }

  // -----------------------------------------------------------------------
  // The beats of the chapter

  function intro() {
    phase = 'intro';
    say(
      { who: 'ဦးထွန်း · U Tun, the miller', my: 'ဆန်ဖြူ နှစ်အိတ် ချိန်ပြီးပြီ။ တစ်အိတ်ကို ၁၈ ပြည်စီ။ အိတ်ပေါ်မှာ နာမည် ရေးပေးမယ်။ ဘယ်လို ရေးမလဲ။',
        en: 'Two bags of white rice, weighed: 18 pyi each. I’ll write your name on them. What name?', input: name,
        choices: [{ my: 'ဒီနာမည် ရေးပါ', en: 'Write this name', then: (v) => {
          const clean = (v ?? '').trim().slice(0, 16);
          if (clean) { name = clean; try { localStorage.setItem(NAME_KEY, name); } catch { /* blocked */ } relabel(); }
        } }] },
      { who: 'ဦးထွန်း · U Tun', my: '“ဒီနှစ်အိတ်လုံး မင်းလယ်ကပဲ။ မြို့ရောက်ရင် အိတ်ဖွင့်ပြီး ဆန်ကို အရင်ပြ။ ဈေးပြောတာနဲ့ ခေါင်းမညိတ်လိုက်နဲ့ဦး။”',
        en: '“Both sacks are from your own field. In town, open a sack and show the rice first. Don’t nod at the first price.”' },
      { who: 'ဦးထွန်း · U Tun', my: 'ဆန်နမူနာ လက်တစ်ဆုပ်ကို ခွက်သေးသေးထဲ ထည့်ပေးတယ်။\n“ဒါလေးလည်း ယူသွား။ ပွဲရုံရောက်တော့ အိတ်ကြီးကို ပြန်ဖြည်နေရအုံးမယ်။”',
        en: 'He pours a handful of rice into a small cup.\n“Take this too. Otherwise you’ll be untying the big sack again at the brokerage.”',
        choices: [{ my: 'ဆန်နမူနာခွက် ယူ', en: 'Take the sample cup', then: () => { sampleCup.visible = true; sound.chime(); } }] },
      { who: 'ကိုယ်တိုင် · You', my: '“ရွာဈေးမှာပဲ ရောင်းရင် ပိုလွယ်မှာနော်။”', en: '“It would be easier to sell at the village market.”' },
      { who: 'ဦးထွန်း · U Tun', my: '“လွယ်တာပေါ့။ ဒါပေမဲ့ မြို့က ပထမဆုံးအခေါက်ကို မင်းမှတ်မိနေမှာ။”', en: '“Easier, sure. But you’ll remember your first time in town.”' },
      { who: 'ဦးဘလှ · U Ba Hla', my: '“ကားနဲ့သွားရင် တံတားပတ်ရမယ်။ ကူးတို့က မြစ်ကို တည့်တည့်ကူးတာ။ ဘယ်လမ်းသွားသွား ဆန်နှစ်အိတ်လုံး မင်းနဲ့အတူ ရောက်ဖို့ပဲ အရေးကြီးတယ်။”',
        en: '“By bus you go round by the bridge. The ferry goes straight across. Whichever way, what matters is both sacks arrive with you.”',
        choices: [{ my: 'ဆန်အိတ်တွေ လှည်းပေါ်တင်မယ်', en: 'Load the sacks onto the cart', then: () => { phase = 'load'; } }] },
    );
  }

  function openRoute() {
    phase = 'route';
    const bus0 = nextDeparture('bus', G.minutes + ETA.bus.toStop);
    const fer0 = nextDeparture('ferry', G.minutes + ETA.ferry.toGhat);
    const canvas = document.createElement('canvas');
    canvas.width = 820;
    canvas.height = 380;
    drawMap(canvas, { highlight: null, player: { x: p.x, z: p.z, heading: p.heading } });
    const busTotal = tripFare('bus');
    const ferTotal = tripFare('ferry');
    ui.route([
      { key: 'bus', my: 'ဘတ်စ်ကားနဲ့ သွား', en: 'Take the Bus · round by the South Bridge', ok: G.money >= busTotal, reason: `ငွေမလောက် · Not enough kyat (${kyat(busTotal)})`, rows: [
        { my: 'နောက်ကား ရောက်ချိန်', en: 'Next bus at the village stop', value: hhmm(bus0) },
        { my: 'ကားခ', en: 'Fare, one person', value: kyat(FARES.bus.passenger) },
        { my: 'ဆန်အိတ်တင်ခ ×၂', en: 'Sack fee ×2', value: kyat(FARES.bus.perSack * 2) },
        { my: 'မြို့ကားဂိတ် ရောက်ချိန် (ခန့်မှန်း)', en: 'At the town bus station, about', value: hhmm(bus0 + FARES.bus.minutes) },
      ] },
      { key: 'ferry', my: 'ကူးတို့နဲ့ သွား', en: 'Take the Ferry · straight across', ok: G.money >= ferTotal, reason: `ငွေမလောက် · Not enough kyat (${kyat(ferTotal)})`, rows: [
        { my: 'နောက်လှေ ထွက်ချိန်', en: 'Next ferry leaves the ghat', value: hhmm(fer0) },
        { my: 'လှေခ', en: 'Fare, one person', value: kyat(FARES.ferry.passenger) },
        { my: 'ဆန်အိတ်တင်ခ ×၂', en: 'Sack fee ×2', value: kyat(FARES.ferry.perSack * 2) },
        { my: 'မြို့ကူးတို့ဆိပ် ရောက်ချိန် (ခန့်မှန်း)', en: 'At the town ghat, about', value: hhmm(fer0 + FARES.ferry.minutes) },
      ] },
    ], { my: `မြို့ရောက်ရင် ဆိုက်ကားခအတွက်ပါ ငွေချန်ထားပါ (ကားဂိတ်ကဆို ၃,၀၀၀–၅,၀၀၀၊ ကူးတို့ဆိပ်ကဆို ၁,၅၀၀–၂,၅၀၀)။ လက်ထဲမှာ ${kyat(G.money)} ရှိတယ်။`, en: `Keep some kyat for a trishaw in town (3,000–5,000 from the bus station, 1,500–2,500 from the ghat). You have ${kyat(G.money)}.` }, canvas);
    ui.onRoute = (key) => chooseRoute(key as Route);
  }

  function chooseRoute(r: Route) {
    if (G.money < tripFare(r)) return;
    ui.route(null);
    route = r;
    phase = 'lead';
    cartState.path = r === 'bus' ? CART_TO_BUS : CART_TO_GHAT;
    cartState.s = 0;
    ui.toast(r === 'bus' ? 'ရွာကားဂိတ်ဆီ နွားလှည်းနဲ့ · Leading the cart to the bus stop' : 'ကူးတို့ဆိပ်ဆီ နွားလှည်းနဲ့ · Leading the cart to the ghat', true);
    sound.moo();
  }

  function arrivedWithCart() {
    if (route === 'bus') {
      phase = 'busWait';
      busState.due = nextDeparture('bus', G.minutes);
      busState.mode = 'away';
      ui.toast('နွားလှည်းကို ဂိတ်မှာ ထားခဲ့မယ် · The cart waits here for the trip home', true);
    } else {
      phase = 'ghat';
      ferryState.mine = true;
      ferryState.due = nextDeparture('ferry', G.minutes);
      ui.toast('နွားလှည်းကို ဆိပ်မှာ ထားခဲ့မယ် · The cart waits at the ghat', true);
    }
  }

  // ----- Bus

  function busArrived() {
    busState.mode = 'stopped';
    sound.horn(0.8);
    if (phase === 'busWait') {
      phase = 'busLoad';
      timeScale = 1;
      say({ who: 'ကားဆရာ · The driver', my: '“မြို့ကားဂိတ်အထိလား။ ဆန်အိတ်တွေ နောက်ဘက်မှာ တင်ထား။ အတက်လှေကားကိုတော့ ချန်ထားပေးနော်။”', en: '“To the town bus station? Put the sacks in the back. Keep the steps clear, mind.”' });
    }
  }

  function payBus() {
    phase = 'busPay';
    const f = FARES.bus;
    say({ who: 'ကားဆရာ · The driver', my: `ခရီးသည်ခ ${kyat(f.passenger)} နဲ့ ဆန်အိတ်တင်ခ ${myNum(2)} အိတ် × ${kyat(f.perSack)}။ စုစုပေါင်း ${kyat(tripFare('bus'))}။`,
      en: `Fare ${kyat(f.passenger)} and the sack fee, 2 × ${kyat(f.perSack)}. ${kyat(tripFare('bus'))} together.`,
      choices: [{ my: `${kyat(tripFare('bus'))} ပေး`, en: 'Pay the driver', disabled: G.money < tripFare('bus'), then: () => {
        pay(f.passenger, { my: 'ဘတ်စ်ကားခ', en: 'Bus fare', kind: 'fare' });
        pay(f.perSack * 2, { my: 'ဘတ်စ်ကား ဆန်အိတ်တင်ခ ×၂', en: 'Bus sack fee ×2', kind: 'fare' });
        phase = 'busSeat';
        ui.toast('ခုံရွေးထိုင်ပါ · Pick a seat: the Sit button, or click a seat', true);
      } }] });
  }

  /** Turns the radio of whatever the player rides to the next station, then off. */
  function tuneRadio() {
    const on = audio.radio.next();
    ui.toast(on ? `ရေဒီယို · ${on.station.my} · ${on.station.en}` : 'ရေဒီယို ပိတ်ပြီ · Radio off', true);
  }

  function busPress(b: string) {
    if (b === 'music' && ride) { tuneRadio(); return; }
    if (ride?.kind === 'coach') {
      if (b === 'off') { roam.run.pull = true; ui.toast('ကားဆရာက ဘေးကပ်ရပ်ပေးမယ် · The driver pulls over for you', true); }
      else ui.toast('“ဆင်း” ကို နှိပ်ရင် ကြိုက်တဲ့နေရာမှာ ရပ်ပေးမယ် · “Get Off” stops the bus anywhere', true);
      return;
    }
    if (!ride || ride.kind !== 'bus') return;
    const moving = busState.v > 0.3;
    if (b === 'sit') {
      if (phase === 'busPay') { ui.toast('ကားခ အရင်ပေးပါ · Pay the driver first', false); return; }
      if (ride.sit) { ui.toast('ထိုင်နေသည် · Already seated', true); return; }
      ride.local.copy(bus.seats[bus.windowSeat]).setY(bus.seats[bus.windowSeat].y - 0.05);
      ride.sit = true;
      me.work = 'sit';
      ui.toast('ပြတင်းပေါက်ဘေးခုံမှာ ထိုင်ပြီ · Seated by the window', true);
      if (phase === 'busSeat') { phase = 'busRide'; busState.leaveAt = 2.5; }
      return;
    }
    if (b === 'stand') {
      if (moving) { ui.toast('ကားရပ်နားမှ ထနိုင်မယ် · Stand when the bus stops', false); return; }
      if (!ride.sit) return;
      ride.sit = false;
      me.work = 'none';
      ride.local.set(0, 0.95, bus.seats[bus.windowSeat].z);
      return;
    }
    if (b === 'off') {
      if (moving || busState.mode === 'driving') {
        getOff = !getOff;
        ui.toast(getOff ? 'နောက်မှတ်တိုင်တွင် ဆင်းမည် · Getting off at the next stop' : 'ဆင်းမည့်မှတ်ချက် ဖျက်ပြီ · Staying on', true);
        return;
      }
      if (busState.mode === 'halt') {
        sub('ကားဆရာ · The driver', '“ဒါ သစ်တောမှတ်တိုင်ပဲ ရှိသေးတယ်။ မင်းအိတ်တွေက မြို့ကားဂိတ်ထိ သွားမှာ။”', '“This is only the forest halt. Your sacks are going to the town station.”');
        return;
      }
      if (busState.mode === 'terminal') { stepOffBus(); return; }
      if (busState.mode === 'stopped' && (phase === 'busPay' || phase === 'busSeat')) {
        ui.toast('ကားမထွက်ခင် ဆင်းလို့မရ — ကားခ ပေးပြီးပြီ · You’ve paid; ride to town', false);
      }
    }
  }
  ui.onRide = busPress;

  function stepOffBus() {
    getOff = false;
    const out = bus.root.localToWorld(v3(bus.doorStep.x + 0.6, 0, bus.doorStep.z));
    leave(out.x, out.z, bus.root.rotation.y - Math.PI / 2);
    bus.doorOpen = 1;
    phase = 'busUnload';
    ui.toast('ဆင်းပြီ · Off the bus. Now unload both sacks', true);
  }

  // ----- Ferry

  function askBoatman() {
    const f = FARES.ferry;
    say(
      { who: 'လှေဆရာ · The boatman', my: '“ဆန်အိတ်နှစ်အိတ်လား။ လှေခမှာ အိတ်ခပါပြီးသား။ လှေအလယ်က ပျဉ်ခုံပေါ် တင်ပေး၊ အောက်ခြေက ရေနည်းနည်း စိုတယ်။”',
        en: '“Two sacks? The sack fee is in the fare. Put them on the plank bench in the middle; the bottom is a bit wet.”' },
      { who: 'လှေဆရာ · The boatman', my: `လှေခ ${kyat(f.passenger)} + အိတ်ခ ${myNum(2)} × ${kyat(f.perSack)} = ${kyat(tripFare('ferry'))}။ နောက်လှေ ${hhmm(ferryState.due)} ထွက်မယ်။`,
        en: `Fare ${kyat(f.passenger)} + sacks 2 × ${kyat(f.perSack)} = ${kyat(tripFare('ferry'))}. Next boat leaves at ${hhmm(ferryState.due)}.`,
        choices: [
          { my: `လှေခ ${kyat(tripFare('ferry'))} ပေး`, en: 'Pay the boatman', disabled: G.money < tripFare('ferry'), then: () => {
            pay(f.passenger, { my: 'ကူးတို့ လှေခ', en: 'Ferry fare', kind: 'fare' });
            pay(f.perSack * 2, { my: 'ကူးတို့ ဆန်အိတ်ခ ×၂', en: 'Ferry sack fee ×2', kind: 'fare' });
            phase = 'boatLoad';
          } },
          { my: 'ခဏနေဦး', en: 'Not yet' },
        ] },
    );
  }

  function sitInBoat() {
    board('boat', v3(ferry.seat.x, ferry.seat.y - 0.08, ferry.seat.z), true, Math.PI);
    phase = 'boatWait';
    ui.toast(`လှေ ${hhmm(ferryState.due)} ထွက်မယ် · The ferry leaves at ${hhmm(ferryState.due)}`, true);
  }

  function ferryLanded() {
    ferryState.mode = 'moored';
    ferryState.side = 'city';
    ferryState.v = 0;
    phase = 'boatUnload';
    const out = { x: SPOT.cityJetty.x0 + 1.2, z: -0.6 };
    leave(out.x, out.z, -Math.PI / 2);
    ui.toast('မြို့ကူးတို့ဆိပ် ရောက်ပြီ · Town ghat. Lift both sacks off', true);
  }

  // ----- Trishaw

  function trishawTalk(r: Rickshaw) {
    if (hired) return;
    if (r.refused) { ui.toast(`${r.driver.my} က ပြန်မခေါ်တော့ဘူး · ${r.driver.en} has turned away`, false); return; }
    phase = 'trishawAsk';
    say({ who: `ဆိုက်ကားဆရာ ${r.driver.my} · ${r.driver.en}`, my: '“ဘယ်နားလဲ။”', en: '“Where to?”', choices: [
      { my: '“ဆန်ပွဲရုံ။ ကျွန်တော်နဲ့ ဆန်နှစ်အိတ်။ အိတ်ခပါပြီး ဘယ်လောက်လဲ။”', en: '“The rice brokerage. Me and two sacks. How much, sack fee included?”', then: () => quote(r, true) },
      { my: '“ဆန်ပွဲရုံ။ ဘယ်လောက်လဲ။”', en: '“The rice brokerage. How much?”', then: () => quote(r, false) },
    ] });
  }

  function quote(r: Rickshaw, named: boolean) {
    haggle = openHaggle(r.driver, named);
    const h = haggle;
    const line = named
      ? { my: `“နှစ်အိတ်ဆို ${kyat(h.price)} နဲ့ လိုက်ပို့ပေးမယ်။ မင်းအိတ်ကို လမ်းဘေးမှာ တစ်ခါထပ်ချစရာ မလိုဘူး။ ပွဲရုံရှေ့ထိ ပို့မယ်။”`, en: `“Two sacks, ${kyat(h.price)}. You won’t have to set them down by the road again. Right to the brokerage door.”` }
      : { my: `“${kyat(h.price)} ပေး။ တက်။”`, en: `“${kyat(h.price)}. Hop in.”` };
    sayNow({ who: `${r.driver.my} · ${r.driver.en}`, ...line, choices: haggleChoices(r) });
  }

  function haggleChoices(r: Rickshaw): Beat['choices'] {
    const h = haggle!;
    return [
      { my: `ဈေးလက်ခံ — ${kyat(h.price)}`, en: 'Accept the price', disabled: G.money < h.price, note: G.money < h.price ? 'ငွေမလောက်' : undefined, then: () => hire(r) },
      { my: 'တန်ပြန်ဈေးပေး', en: 'Make a counter-offer', disabled: h.final, note: h.final ? 'ဒါ နောက်ဆုံးဈေး · his last price' : undefined, then: () => counter(r) },
      { my: 'တခြားဆိုက်ကား မေးမယ်', en: 'Ask another trishaw', then: () => { haggle = null; phase = route === 'bus' ? 'busUnload' : 'cityGhat'; ui.toast('တခြားဆိုက်ကားဆရာကို click လုပ်ပါ · Click another driver', true); } },
    ];
  }

  function counter(r: Rickshaw) {
    const h = haggle!;
    const opts = counterOptions(h);
    sayNow({ who: 'ကိုယ်တိုင် · You', my: 'ဘယ်လောက် ပြန်ပြောမလဲ။', en: 'What do you offer?', choices: [
      ...opts.map((o) => ({ my: `${kyat(o)} ဆို ရမလား`, en: `Offer ${kyat(o)}`, then: () => reply(r, o) })),
      { my: 'နောက်သို့', en: 'Back', then: () => sayNow({ who: `${r.driver.my} · ${r.driver.en}`, my: `“${kyat(h.price)}။”`, en: `“${kyat(h.price)}.”`, choices: haggleChoices(r) }) },
    ] });
  }

  function reply(r: Rickshaw, amount: number) {
    const h = haggle!;
    const ans = offer(h, amount);
    const who = `${r.driver.my} · ${r.driver.en}`;
    if (ans.kind === 'accept') {
      sayNow({ who, my: `“ကဲ ${kyat(ans.price)}။ တက်။”`, en: `“All right, ${kyat(ans.price)}. Get in.”`, choices: [
        { my: `${kyat(ans.price)} နဲ့ သဘောတူ`, en: 'Deal', disabled: G.money < ans.price, then: () => hire(r) },
      ] });
    } else if (ans.kind === 'counter') {
      sayNow({ who, my: `“အဲဒီဈေးနဲ့တော့ မရဘူး။ ${kyat(ans.price)} ဆို လိုက်မယ်။”`, en: `“Not for that. ${kyat(ans.price)} and I’ll go.”`, choices: haggleChoices(r) });
    } else {
      sayNow({ who, my: `“ဒီဈေးနဲ့ မရဘူး။ ${kyat(ans.price)} ပဲ။ မကြိုက်ရင် တခြားဆိုက်ကား ခေါ်။”`, en: `“Can’t do it. ${kyat(ans.price)}, that’s it. Don’t like it, try someone else.”`, choices: haggleChoices(r) });
    }
  }

  function hire(r: Rickshaw) {
    const h = haggle!;
    hired = r;
    pay(h.price, { my: `ဆိုက်ကားခ (${r.driver.my})`, en: `Trishaw (${r.driver.en})`, kind: 'trishaw' });
    phase = 'trishawLoad';
    sound.bikeBell();
    ui.toast('ဆိုက်ကားပေါ် ဆန်အိတ်တင်ပါ · Load the sacks behind the seat', true);
  }

  function trishawArrived() {
    tState.path = null;
    const t = hired!.t.root;
    const out = t.localToWorld(v3(1.9, 0, 0.1));
    leave(out.x, out.z, t.rotation.y);
    phase = 'toScale';
    const fee = haggle ? surpriseFee(haggle) : 0;
    if (fee > 0 && hired) {
      const r = hired;
      say({ who: `${r.driver.my} · ${r.driver.en}`, my: `“ဆန်အိတ်နှစ်အိတ်ပါတော့ အိတ်ခ ${kyat(fee)} ထပ်ပေးရမယ်။ အစကတည်းက လူတစ်ယောက်ဈေးပဲ ပြောခဲ့တာ။”`,
        en: `“With two sacks it’s ${kyat(fee)} more for the bags. I quoted for one person.”`, choices: [
          { my: `${kyat(fee)} ထပ်ပေး`, en: 'Pay the extra', then: () => pay(fee, { my: 'ဆိုက်ကား အိတ်ခ (ရောက်မှ ထပ်တောင်း)', en: 'Trishaw sack fee, asked at the door', kind: 'trishaw' }) },
          { my: '“အစကတည်းက ပြောခဲ့ရမှာပေါ့”', en: '“You should have said so”', then: () => sayNow({ who: `${r.driver.my} · ${r.driver.en}`, my: '“မင်းလည်း အိတ်နှစ်အိတ်လို့ မပြောခဲ့ဘူးလေ။”', en: '“You didn’t say two sacks either.”', choices: [
            { my: `${kyat(fee)} ပေးလိုက်`, en: 'Pay it', then: () => pay(fee, { my: 'ဆိုက်ကား အိတ်ခ (ရောက်မှ ထပ်တောင်း)', en: 'Trishaw sack fee, asked at the door', kind: 'trishaw' }) },
          ] }) },
        ] });
    }
    ui.toast('ဆန်အိတ်ကို ချိန်ခွင်ဘေး သယ်ပါ · Carry each sack to the scale', true);
  }

  // ----- Brokerage

  function brokerGreet() {
    phase = 'broker';
    say({ who: 'ဒေါ်မြင့် · Daw Myint', my: '“သဇင်ရွာကလား။ အရင်က ဒီနာမည်နဲ့ ဆန်မဝယ်ဖူးဘူး။”', en: '“From Thazin village? I’ve never bought rice under this name.”', choices: [
      { my: '“ဒီအိတ်နှစ်အိတ်က ကျွန်တော် ကိုယ်တိုင်စိုက်တာပါ။ နမူနာလေး ကြည့်ပါဦး။”', en: '“I grew these two sacks myself. Please look at the sample.”', disabled: !sampleCup.visible, note: sampleCup.visible ? undefined : 'နမူနာခွက် မပါ', then: () => {
        sampleShown = true;
        sampleCup.visible = false;
        dawMyint.work = 'hand';
        sayNow({ who: 'ဒေါ်မြင့် · Daw Myint', my: 'ဒေါ်မြင့်က နမူနာခွက်ထဲက ဆန်ကို လက်ဖဝါးပေါ် ဖြန့်ကြည့်တယ်။\n“အင်း၊ ဆန်က သန့်တယ်။ နှစ်အိတ်လုံးချိန်မယ်။ ဈေးက ဒီလောက်ပေးမယ်။”',
          en: 'Daw Myint spreads the sample on her palm.\n“Hm, clean rice. I’ll weigh both sacks. This is what I’ll pay.”', choices: [{ my: 'ချိန်ခွင်ကို ကြည့်', en: 'Watch the scale', then: () => weigh() }] });
      } },
      { my: '“တစ်ပြည် ဘယ်လောက်ပေးမလဲ။”', en: '“How much a pyi?”', then: () => {
        sampleShown = false;
        sayNow({ who: 'ဒေါ်မြင့် · Daw Myint', my: '“နမူနာ မပါဘူးလား။ အိတ်ဖွင့်ပြီး ကြည့်ရဦးမယ်။ မမြင်ရသေးတဲ့ ဆန်ကို ဈေးကောင်းကောင်း မပေးနိုင်ဘူး။”',
          en: '“No sample? Then I have to open a sack. I can’t pay well for rice I haven’t seen.”', choices: [{ my: 'ချိန်ခွင်ကို ကြည့်', en: 'Watch the scale', then: () => weigh() }] });
      } },
    ] });
  }

  function weigh() {
    sale = openSale(sampleShown);
    const kg = sale.kg;
    sound.thud(0.6);
    sayNow({ who: 'ချိန်ခွင် · The scale', my: `ပထမအိတ် ${kg[0]} ကီလို၊ ဒုတိယအိတ် ${kg[1]} ကီလို။ စုစုပေါင်း ${(kg[0] + kg[1]).toFixed(1)} ကီလို ≈ ${myNum(PYI_TRIP)} ပြည်။`,
      en: `Sack 1: ${kg[0]} kg. Sack 2: ${kg[1]} kg. ${(kg[0] + kg[1]).toFixed(1)} kg together, about ${PYI_TRIP} pyi (${KG_PER_PYI} kg a pyi).`, choices: [{ my: 'ဆက်ရန်', en: 'Continue', then: () => saleOffer() }] });
  }

  function saleOffer(line?: { my: string; en: string }) {
    const s = sale!;
    const total = saleTotal(s);
    sayNow({ who: 'ဒေါ်မြင့် · Daw Myint', my: line?.my ?? `“တစ်ပြည် ${kyat(s.perPyi)}။ ${myNum(PYI_TRIP)} ပြည်ဆို ${kyat(total)} ပေးမယ်။”`,
      en: line?.en ?? `“${kyat(s.perPyi)} a pyi. For ${PYI_TRIP} pyi, ${kyat(total)}.”`, choices: [
        { my: `လက်ခံမယ် — ${kyat(total)}`, en: 'Accept', then: () => sell() },
        { my: 'ပိုကောင်းတဲ့ဈေး တောင်းမယ်', en: 'Ask for a better price', then: () => better() },
        { my: 'မရောင်းသေးဘူး', en: 'Not selling yet', then: () => {
          dawMyint.work = 'none';
          sayNow({ who: 'ဒေါ်မြင့် · Daw Myint', my: '“ရတယ်။ အိတ်တွေ ယူထားလိုက်။ စိတ်ပြောင်းရင် ပြန်လာခဲ့။”', en: '“That’s fine. Keep your sacks. Come back if you change your mind.”' });
        } },
      ] });
  }

  function better() {
    const s = sale!;
    const r = askBetter(s);
    if (r.kind === 'hold') {
      saleOffer({ my: `“ဒီထက်တော့ မရတော့ဘူး ကလေးရေ။ တစ်ပြည် ${kyat(s.perPyi)} ပဲ။”`, en: `“No higher than this, child. ${kyat(s.perPyi)} a pyi.”` });
      return;
    }
    if (!r.lastWord) {
      saleOffer(s.sampleShown
        ? { my: `နမူနာကို ထပ်ကြည့်၊ အိတ်ကို လက်နဲ့ ဖိကြည့်တယ်။\n“ဆန်စေ့ ညီတယ်။ တစ်ပြည် ${kyat(s.perPyi)} ထားမယ်။ ${myNum(PYI_TRIP)} ပြည်ဆို ${kyat(saleTotal(s))}။”`, en: `She looks at the sample again and presses the sack.\n“Even grains. ${kyat(s.perPyi)} a pyi, ${kyat(saleTotal(s))} for ${PYI_TRIP} pyi.”` }
        : { my: `အိတ်ကို ဖြည်ပြီး ဆန်ကို ကြည့်တယ်။\n“အင်း… တစ်ပြည် ${kyat(s.perPyi)}။ ${kyat(saleTotal(s))}။”`, en: `She unties a sack and looks.\n“Hm… ${kyat(s.perPyi)} a pyi. ${kyat(saleTotal(s))}.”` });
    } else {
      saleOffer({ my: `“${kyat(s.perPyi)}။ ${kyat(saleTotal(s))}။ ဒါ နောက်ဆုံးပဲ။”`, en: `“${kyat(s.perPyi)}. ${kyat(saleTotal(s))}. That’s my last word.”` });
    }
  }

  function sell() {
    const s = sale!;
    const total = saleTotal(s);
    G.money += total;
    ledger.unshift({ my: `ဆန်ဖိုး (${myNum(PYI_TRIP)} ပြည် × ${kyat(s.perPyi)})`, en: `Rice, ${PYI_TRIP} pyi × ${kyat(s.perPyi)}`, amount: total, kind: 'sale' });
    for (const k of sacks) k.at = { on: 'sold' };
    purse.visible = true;
    sound.coins();
    phase = 'sold';
    G.player.story.flags.mandalaySold = true;
    dawMyint.work = 'hand';
    delete G.player.sacksOut;
    record();
    sayNow({ who: 'ဒေါ်မြင့် · Daw Myint', my: `“ဒီအိတ်မှာ မင်းနာမည် ရေးထားတာလား။ ${name}… နောက်တစ်ခါလာရင် ဒီနာမည်နဲ့ပဲ ပြော။ ငါမှတ်ထားမယ်။”`,
      en: `“Is that your name on the sack? ${name}… Next time, come with this name. I’ll remember it.”`, choices: [{ my: 'ငွေ လက်ခံ', en: 'Take the money', then: () => { dawMyint.work = 'none'; showSlip(); } }] });
  }

  /** Rice brought to town in the player's own hands, at the day's price and no haggling. */
  function sellCarried() {
    const pyi = G.player.bag.rice ?? 0;
    if (!pyi) return;
    face(dawMyint.root.position);
    delete G.player.bag.rice;
    G.money += pyi * OWN.mandalay.price;
    G.player.story.flags.mandalaySold = true;
    sound.coins();
    persist();
    say({ who: 'ဒေါ်မြင့် · Daw Myint', my: `“${myNum(pyi)} ပြည်၊ တစ်ပြည် ${kyat(OWN.mandalay.price)}။ ${kyat(pyi * OWN.mandalay.price)} ရော့။ နှစ်အိတ်ပြည့်ရင် ဈေးညှိလို့ရတယ်။”`,
      en: `“${pyi} pyi at ${kyat(OWN.mandalay.price)}: here’s ${kyat(pyi * OWN.mandalay.price)}. Bring two full sacks and we can talk about the price.”` });
  }

  function slipHtml(title: string, extra = '') {
    const net = netOf(ledger);
    const rows = ledger.map((l) => `<tr><td>${l.my}<small>${l.en}</small></td><td class="n ${l.amount < 0 ? 'neg' : ''}">${l.amount < 0 ? '−' : '+'}${kyat(Math.abs(l.amount))}</td></tr>`).join('');
    const hadTrishaw = ledger.some((l) => l.kind === 'trishaw');
    const carriedRow = hadTrishaw ? '' : '<tr><td>ဆိုက်ကားခ — ကိုယ်တိုင်သယ်<small>Trishaw — carried by hand</small></td><td class="n">0 Ks</td></tr>';
    const vv = villageValue();
    const diff = net - vv;
    return `<h2>${title}</h2>
      <p class="stamp">ဆန်နှစ်အိတ်ရောင်းပြီး ✓ · ကျပ်ငွေ လက်ခံရရှိ</p>
      <table>${rows}${carriedRow}<tr class="total"><td>အသားတင်ကျန်ငွေ<small>Net, after fares</small></td><td class="n">${kyat(net)}</td></tr></table>
      <p class="cmp">ရွာဈေးမှာ ရောင်းရင် ${kyat(vv)} (ခရီးစရိတ် မရှိ)။ မြို့ကို ${route === 'bus' ? 'ဘတ်စ်ကား' : 'ကူးတို့'}နဲ့ လာတော့ ${diff >= 0 ? `${kyat(diff)} ပိုရတယ်` : `${kyat(-diff)} လျော့တယ်`}။<br><small>At the village market the same rice brings ${kyat(vv)} with no fares. This trip by ${route} netted ${diff >= 0 ? `${kyat(diff)} more` : `${kyat(-diff)} less`}.${sampleShown ? '' : ' Showing the sample first would have opened a higher price.'}</small></p>${extra}`;
  }

  function showSlip() {
    ui.slip(slipHtml('ဆန်ပွဲရုံ ငွေစာရင်း · Brokerage slip'), [
      { key: 'plank', my: `သစ်ဆိုင်မှာ ပျဉ်ပြားဝယ်မယ် (${kyat(PLANK_PRICE)})`, en: 'Buy a floor plank at the timber shop across the street' },
      { key: 'walk', my: 'မြို့ကို ဆက်လည်မယ်', en: 'Walk around town (the palace moat is up the street)' },
      { key: 'home', my: `လာခဲ့တဲ့လမ်းနဲ့ မတူတဲ့လမ်းကနေ ရွာပြန်မယ် (${route === 'bus' ? 'ကူးတို့' : 'ဘတ်စ်ကား'})`, en: `Go home the other way (${route === 'bus' ? 'ferry' : 'bus'})` },
    ]);
    ui.onSlip = (k) => {
      ui.slip(null);
      phase = 'free';
      if (k === 'plank') startPlan('ပျဉ်ပြားဝယ် / Buy a plank', buyPlankPlan());
      if (k === 'walk') ui.toast('နန်းတော်ကျုံးဘက် လမ်းလျှောက်နိုင် · The palace is up Merchant Street and north', true);
      if (k === 'home') goHome();
    };
  }

  function buyPlankPlan(): Step[] {
    return [go('သစ်ဆိုင်ဆီ / To the timber shop', () => SPOT.timberFront, 0.8, () => {
      face(SPOT.timber);
      if (G.player.bag.plank) { ui.toast('ပျဉ်ပြား တစ်ချပ် ပါပြီးသား · You have a plank already', true); return; }
      if (G.money < PLANK_PRICE) { ui.toast(`ငွေမလောက် · Not enough kyat (${kyat(PLANK_PRICE)})`, false); return; }
      say({ who: 'သစ်ဆိုင် · Timber seller', my: `“ကျွန်းပျဉ်ပြား တစ်ချပ် ${kyat(PLANK_PRICE)}။ အိမ်ကြမ်းခင်းအတွက်လား။”`, en: `“One teak plank, ${kyat(PLANK_PRICE)}. For a floor?”`, choices: [
        { my: `ဝယ်မယ် — ${kyat(PLANK_PRICE)}`, en: 'Buy it', then: () => {
          G.money -= PLANK_PRICE;
          boughtPlank = true;
          G.player.bag.plank = (G.player.bag.plank ?? 0) + 1;
          sound.coins();
          ui.toast(`ပျဉ်ပြား ဝယ်ပြီး · Plank bought (−${kyat(PLANK_PRICE)})`, true);
          persist();
        } },
        { my: 'နောက်မှ', en: 'Later' },
      ] });
    })];
  }

  function goHome() {
    const other: Route = route === 'bus' ? 'ferry' : 'bus';
    const fare = FARES[other].passenger;
    if (G.money < fare) { ui.toast(`ပြန်ကားခ မလောက် · Not enough for the ${other} home`, false); return; }
    G.money -= fare;
    const back = { my: other === 'bus' ? 'ပြန်ကားခ (ဘတ်စ်ကား)' : 'ပြန်လှေခ (ကူးတို့)', en: other === 'bus' ? 'Bus home' : 'Ferry home' };
    const html = slipHtml('ရွာပြန်ရောက်ပြီ · Home in Thazin', `<p class="cmp">${back.my}: −${kyat(fare)} · ${back.en}<br>${boughtPlank ? 'ပျဉ်ပြားတစ်ချပ် ပါလာတယ် · A plank for the floor came home with you.<br>' : ''}နွားလှည်းကို ဦးဘလှ ပြန်ယူသွားပြီ · U Ba Hla has taken the cart home.</p>
        <p class="cmp"><b>နောက်တစ်ပိုင်း · Next:</b> «နောက်ဆုံးကူးတို့» — ညနေ ခေါင်းလောင်းသံကို မှတ်ထား။ <small>“The Last Ferry”: remember the evening bell.</small></p>`);
    phase = 'end';
    offVehicle();
    behindFade(() => {
      G.minutes += other === 'bus' ? FARES.bus.minutes + 25 : FARES.ferry.minutes + 15;
      G.player.story.flags.mandalayHome = true;
      if (other === 'bus') env.setPose(SPOT.busStop.x - 2, SPOT.busStop.z - 2, 0);
      else env.setPose(SPOT.villageJetty.x1 - 1.2, -0.6, Math.PI / 2);
      ui.slip(html, [{ key: 'farm', my: 'ရွာထဲ ဆက်သွားမယ်', en: 'Carry on in the village' }]);
      ui.onSlip = () => ui.slip(null);
      endTrip();
    });
  }

  /** Something that happens out of sight, in the dark of a fade. */
  function behindFade(then: () => void) {
    ui.fade(true);
    fading++;
    setTimeout(() => { fading--; then(); ui.fade(false); }, 1100);
  }

  function sleepThrough(m: number) {
    behindFade(() => { G.minutes += m; persist(); ui.toast(hhmm(G.minutes), true); });
  }

  // ----- Sleep mode: home and into bed at once, from anywhere

  /** Lying on the mat in the family house, on the back, on the door's side of the post that stands in it. */
  const mat = F(BED.x, BED.z);
  const bed = {
    pos: v3(mat.x + 0.85, VILLAGE.y + BED.y + 0.14, mat.z - 0.48),
    quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, -Math.PI / 2, 0, 'YXZ')),
  };
  const bedside = (() => {
    const eye = F(-12.4, -1.5);
    return { kind: 'still' as const, pos: v3(eye.x, VILLAGE.y + BED.y + 1.75, eye.z), at: v3(mat.x, VILLAGE.y + BED.y - 0.35, mat.z - 0.3) };
  })();

  /** Why the player cannot drop everything and sleep now, or null. */
  function sleepless(): string | null {
    if (run.restless) return 'အန္တရာယ်ရှိနေတုန်း အိပ်လို့ မရဘူး · You can’t sleep while you are in danger';
    if (beats.length || ui.routeOpen || ui.slipOpen || busy() || living.journalOpen() || farm.busy || farm.talking || run.locked || phase === 'end') return 'လက်ရှိလုပ်နေတာ အရင်ပြီးအောင်လုပ်ပါ · Finish what you are doing first';
    return null;
  }

  function travel(to: { x: number; z: number; h: number }): boolean {
    const why = asleep || fading || paused || !free() || ride ? 'လက်ရှိလုပ်နေတာ အရင်ပြီးအောင်လုပ်ပါ · Finish what you are doing first' : farm.laden ? LADEN : sleepless();
    if (why) { ui.toast(why, false); return false; }
    closeMenu();
    cancelPlan(false);
    behindFade(() => {
      living.stopJobs();
      farm.leaveOff();
      offVehicle();
      const at = living.clear(to);
      env.setPose(at.x, at.z, to.h);
      persist();
    });
    return true;
  }

  let actBefore: Avatar['act'] = null;
  /** The hat comes off for the night. */
  let hats: THREE.Object3D[] = [];
  function sleep() {
    if (asleep || fading || paused) return;
    const why = sleepless();
    if (why) { ui.toast(why, false); return; }
    asleep = true;
    closeMenu();
    cancelPlan(false);
    behindFade(() => {
      // off whatever they are on; their own vehicle comes home too, a borrowed one stays
      const own = drive.riding?.owned ? drive.riding : null;
      living.stopJobs();
      farm.leaveOff();
      offVehicle();
      if (own) { const lane = F(START.x, START.z); drive.move(own, lane.x, lane.z, START.heading + Math.PI); }
      ride = null;
      crossTo = null;
      getOff = false;
      subs = [];
      ui.subtitle(null);
      if (G.player.sacksOut) callOff();
      else if (tripOn()) endTrip();
      me.work = 'none';
      me.asleep = true;
      hats = [];
      me.root.traverse((o) => { if (/^(Hat|Brimmed|Kit)/.test(o.name) && o.visible) hats.push(o); });
      for (const o of hats) o.visible = false;
      actBefore = me.act;
      me.act = ({ head, arms, legs }) => {
        head.rotation.set(0, 0.25, 0);
        for (const a of arms) { a.shoulder.rotation.set(0.1, 0, a.side * 0.12); a.elbow.rotation.x = 0.2; }
        for (const l of legs) { l.hip.rotation.x = l.knee.rotation.x = l.ankle.rotation.x = 0; }
      };
      env.setPose(mat.x, mat.z, Math.PI / 2, VILLAGE.y + BED.y);
      inBed = true;
      G.minutes += (HOURS.wake * 60 - G.minutes % 1440 + 1440) % 1440 || 1440;
      persist();
      ui.sleeping(true, !G.frozen);
    });
  }

  function wake() {
    if (!inBed || fading) return;
    behindFade(() => {
      inBed = asleep = me.asleep = false;
      me.act = actBefore;
      for (const o of hats) o.visible = true;
      ui.sleeping(false);
      env.setPose(mat.x, mat.z, Math.PI, VILLAGE.y + BED.y);
      persist();
      ui.toast('မနက် ၆ နာရီ ရောက်ပါပြီ · Morning, 06:00', true);
    });
  }

  /** The trip is over, or called off: everything it brought along is put away. */
  function endTrip() {
    phase = 'roam';
    route = null;
    ledger = [];
    haggle = null;
    sale = null;
    sampleShown = boughtPlank = getOff = false;
    sampleCup.visible = purse.visible = false;
    carryOn = null;
    timeScale = 1;
    said.clear();
    for (const s of sacks) s.at = { on: 'sold' };
    me.hold = 'none';
    Object.assign(cartState, cartHome);
    Object.assign(busState, busAway);
    ferryState.mine = false;
    if (hired) {
      const { t, home } = hired;
      t.root.position.set(home.x, groundHeight(home.x, home.z), home.z);
      t.root.rotation.y = home.heading;
    }
    hired = null;
    tState.path = null;
    for (const r of rickshaws) r.refused = false;
    persist();
  }

  /** Not today: both sacks go home by themselves, and the player stays where they are. */
  function callOff() {
    cancelPlan(false);
    G.village.cart.load.rice = (G.village.cart.load.rice ?? 0) + (G.player.sacksOut ?? 0);
    delete G.player.sacksOut;
    endTrip();
    ui.toast('ဆန်နှစ်အိတ် အိမ်ကလှည်းပေါ် ပြန်ရောက်ပြီ · Both sacks are sent back to your cart in the village', true);
  }
  const callOffChoice = (): Choice => ({ my: 'ဒီနေ့ မသွားတော့ဘူး', en: 'Give up the trip and send the sacks home', ok: true, go: callOff });

  /** Keeps the slip of the last sale. */
  function record() {
    if (!G.frozen) try { localStorage.setItem(TRIP_KEY, JSON.stringify({ route, ledger, net: netOf(ledger), name, at: G.minutes })); } catch { /* blocked */ }
    persist();
  }

  // -----------------------------------------------------------------------
  // Open world: talking, cycling, riding the country bus and the ferry

  function lineBeat(line: TalkLine, done: () => void): Beat {
    return { who: line.who, my: line.my, en: line.en, voice: line.voice, choices: line.choices.map((c) => ({ my: c.my, en: c.en, disabled: c.disabled, note: c.note, then: () => {
      const next = c.pick?.() ?? null;
      if (next) sayNow(lineBeat(next, done));
      else done();
    } })) };
  }

  function talkTo(t: Townsman) {
    const to = `${t.r.name[0]} / To ${t.r.name[1]}`;
    // round the houses first, then up to wherever they have got to by then
    walkTo(to, { x: t.x, z: t.z }, 2.5, () => startPlan(to, [go(t.r.name[0], () => ({ x: t.x, z: t.z }), 1.7, () => {
      face({ x: t.x, z: t.z });
      roam.folk.talking = t;
      say(lineBeat(talk(t, run.greet?.(t) ?? living.greeting(t), () => living.extra(t)), () => { roam.folk.talking = null; }));
    })]));
  }

  const canCycle = () => !carried() && !ride && !farm.laden && !farm.riding && !farm.busy && !['intro', 'lead', 'end'].includes(phase);
  const noRide = (other: string) => (carried() ? 'အိတ် အရင်ချ · Put the sack down first' : farm.laden ? LADEN : other);

  function busChoices(from: Stop): Choice[] {
    if (!free() || ride) return [];
    return STOPS.filter((s) => s !== from).map((dest) => {
      const fare = living.shops.hasTicket ? 0 : stopFare(from, dest);
      return {
        my: `${dest.my}သို့ — ${fare ? kyat(fare) : 'လက်မှတ် ရှိပြီး'}`, en: `Bus to ${dest.en}`,
        ok: !farm.laden && G.money >= fare && ['off', 'leaving'].includes(roam.run.mode), reason: farm.laden ? LADEN : G.money < fare ? 'ငွေမလောက် · Not enough kyat' : 'ကား လာနေပြီ · The bus is already coming',
        go: () => { offVehicle(); roam.call(from, dest); sound.horn(0.4); ui.toast('ကား လာနေပြီ။ ခဏစောင့် · The bus is on its way', true); },
      };
    });
  }

  function boardCoach() {
    const { from, dest } = roam.run;
    if (!from || !dest) return;
    startPlan('ကားပေါ်တက် / Board the bus', roam.doorPath().map((at, i, all) => go('တံခါးဆီ / To the door', () => at, 0.6, i < all.length - 1 ? undefined : () => {
      if (roam.run.mode !== 'waiting') return;
      const seat = roam.coach.seats[roam.coach.windowSeat];
      board('coach', v3(seat.x, seat.y - 0.12, seat.z), true);
      if (living.shops.hasTicket) {
        living.shops.useTicket();
        ui.toast(`ကားလက်မှတ် ပေးလိုက်ပြီ · ${dest.my} · Ticket handed over, to ${dest.en}`, true);
      } else {
        G.money -= stopFare(from, dest);
        sound.coins();
        ui.toast(`−${kyat(stopFare(from, dest))} · ${dest.my} · to ${dest.en}`, true);
      }
      roam.depart();
    })));
  }

  function leaveCoach() {
    const d = roam.coach.doorStep;
    const out = roam.coach.root.localToWorld(v3(d.x + 0.8, 0, d.z));
    leave(out.x, out.z, roam.coach.root.rotation.y - Math.PI / 2);
    const pl = placeName();
    ui.toast(`${pl.my} ရောက်ပြီ · ${pl.en}`, true);
    persist();
  }

  let crossTo: 'village' | 'city' | null = null;
  /** Across the river for the fare, no sacks, whenever the boat is in. */
  function ferryChoices(): Choice[] {
    if (!free() || ride) return [];
    const here: 'village' | 'city' = p.x < 0 ? 'village' : 'city';
    const f = ferryState;
    const fare = FARES.ferry.passenger;
    if (f.mode !== 'moored' || f.side !== here) return [{ my: 'မြစ်ကူး', en: 'Cross the river', ok: false, reason: 'လှေ ပြန်လာနေပြီ၊ ခဏစောင့် · The ferry is on its way back, wait a moment' }];
    return [{ my: `မြစ်ကူး — ${kyat(fare)}`, en: 'Cross the river', ok: !farm.laden && G.money >= fare, reason: farm.laden ? LADEN : 'ငွေမလောက် · Not enough kyat', go: () => {
      offVehicle();
      f.idleTimer = 40;
      const on = () => {
        if (f.mode !== 'moored' || f.side !== here) return;
        G.money -= fare;
        sound.coins();
        board('boat', v3(ferry.seat.x, ferry.seat.y - 0.08, ferry.seat.z), true, Math.PI);
        f.idleTimer = 1.5;
        crossTo = here === 'village' ? 'city' : 'village';
      };
      startPlan('လှေပေါ်တက် / Board the ferry', here === 'village'
        ? [...viaJetty(), go('ဆိပ်ခံ', () => ({ x: SPOT.villageJetty.x1 - 0.4, z: 0.3 }), 0.6, on)]
        : [go('ဆိပ်ခံဆီ / To the jetty', () => ({ x: SPOT.cityJetty.x1 + 1, z: 0.2 }), 0.8), go('ဆိပ်ခံ', () => ({ x: SPOT.cityJetty.x0 + 0.6, z: 0.3 }), 0.6, on)]);
    } }];
  }

  /**
   * Writes the game down. The player is found again where they stand; during
   * the rice trip at the mill with both sacks, and on a bus or a boat where
   * they got on.
   */
  function persist() {
    if (G.frozen) return;
    living.save();
    if (!ride) {
      const q = free() ? p : { ...millYard, y: world.surface(millYard.x, millYard.z), heading: p.heading };
      const f = toFarm(q.x, q.z);
      G.player.pose = { x: f.x, z: f.z, y: q.y - VILLAGE.y, heading: lerpAngle(0, q.heading + Math.PI, 1) };
    }
    ui.saved(G.save());
  }
  window.addEventListener('beforeunload', persist);
  document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
  let saveTimer = 0;

  // -----------------------------------------------------------------------
  // Things in the world: hover names them, a click lists what can be done.

  const at = (x: number, y: number, z: number) => v3(x, y, z);
  const sackName = (s: Sack) => `ဆန်အိတ် ${myNum(s.n + 1)} · Rice sack ${s.n + 1} (${name})`;
  function sackState(s: Sack) {
    const kg = (sale?.kg ?? [37.6, 38.0])[s.n];
    const where: Record<SackAt['on'], string> = {
      mill: 'ဆန်စက်မှာ · at the mill', carried: 'ပခုံးပေါ် · on your shoulder', cart: 'လှည်းပေါ် · on the cart', bus: 'ကားနောက်ဘက် · in the back of the bus',
      boat: 'လှေအလယ် ပျဉ်ခုံပေါ် · on the boat’s middle bench', trishaw: 'ဆိုက်ကားနောက် · tied behind the trishaw seat', ground: 'မြေပေါ် · on the ground',
      scale: 'ချိန်ခွင်ဘေး · by the scale', sold: 'ရောင်းပြီး · sold',
    };
    return `${where[s.at.on]} · ${myNum(PYI_PER_SACK)} ပြည် · ~${kg} kg`;
  }

  /** With less than this the sacks may be carried all the way from the bus station. */
  const CHEAPEST_TRISHAW = Math.min(...STATION_DRIVERS.map((d) => d.ask));

  function sackMenu(s: Sack): Choice[] {
    const out: Choice[] = [];
    const busy = !!carried() && s.at.on !== 'carried';
    const busy2 = { ok: !busy, reason: 'တစ်အိတ်ချင်းပဲ · One sack at a time' };
    if (s.at.on === 'mill' && (phase === 'load' || phase === 'intro')) {
      out.push({ my: 'လှည်းပေါ်တင်', en: 'Load onto Cart', ...busy2, ...(phase === 'intro' ? { ok: false, reason: 'ဦးထွန်းနဲ့ အရင်စကားပြော · Talk to U Tun first' } : {}),
        go: () => startPlan('လှည်းပေါ်တင် / Load onto Cart', carryPlan(s, () => sackSpot(s), () => cartPoints().rear, () => ({ on: 'cart' }), 'လှည်းဆီ / To the cart')) });
    }
    if (s.at.on === 'cart' && ['busLoad', 'busWait', 'busBoard'].includes(phase)) {
      const ready = busState.mode === 'stopped';
      out.push({ my: 'ကားပေါ်တင်', en: 'Load onto the bus (rear)', ok: ready && !busy, reason: ready ? busy2.reason : 'ကားမရောက်သေး · The bus isn’t here yet',
        go: () => startPlan('ကားပေါ် ဆန်အိတ်တင် / Load onto the bus', carryPlan(s, () => sackSpot(s), () => bus.root.localToWorld(v3().copy(bus.rearKerb)), () => ({ on: 'bus' }), 'ကားနောက်ဘက် / To the back of the bus')) });
    }
    if (s.at.on === 'cart' && ['ghat', 'boatLoad', 'boatBoard'].includes(phase)) {
      const paid = phase !== 'ghat';
      const here = ferryState.mode === 'moored' && ferryState.side === 'village';
      out.push({ my: 'လှေပေါ်တင်', en: 'Load onto the ferry (middle bench)', ok: paid && here && !busy, reason: !paid ? 'လှေခ အရင်ပေး · Pay the boatman first' : !here ? 'လှေ ပြန်ကပ်လာနေ · The ferry is still coming in' : busy2.reason,
        go: () => startPlan('လှေပေါ် ဆန်အိတ်တင် / Load onto the ferry', carryPlan(s, () => sackSpot(s), () => ({ x: SPOT.villageJetty.x1 - 0.5, z: 0.6 }), () => ({ on: 'boat' }), 'ဆိပ်ခံ / Along the jetty', [{ x: SPOT.villageJetty.x0 - 1, z: 0.3 }, { x: SPOT.villageJetty.x0 + 1, z: 0.3 }])) });
    }
    if (s.at.on === 'bus' && phase === 'busUnload') {
      const n = sacks.filter((k) => k.at.on === 'ground').length;
      out.push({ my: 'ကားပေါ်က ချယူ', en: 'Unload to the kerb', ...busy2,
        go: () => startPlan('ဆန်အိတ် ချယူ / Unload', carryPlan(s, () => sackSpot(s), () => ({ x: SPOT.stationDrop.x, z: SPOT.stationDrop.z + n * 0.8 }), () => ({ on: 'ground', x: SPOT.stationDrop.x - 0.6, z: SPOT.stationDrop.z + s.n * 0.8, h: 0.2 }), 'ကုန်ချနေရာ / To the drop-off')) });
    }
    if (s.at.on === 'boat' && phase === 'boatUnload') {
      out.push({ my: 'လှေပေါ်က ချယူ', en: 'Lift off onto the ghat', ...busy2,
        go: () => startPlan('ဆန်အိတ် ချယူ / Unload', carryPlan(s, () => sackSpot(s), () => ({ x: SPOT.cityGhatTop.x + 0.5, z: SPOT.cityGhatTop.z + s.n * 0.8 }), () => ({ on: 'ground', x: SPOT.cityGhatTop.x + 1.2, z: SPOT.cityGhatTop.z + s.n * 0.8, h: 1.2 }), 'ဆိပ်အပေါ် / Up the ghat', [{ x: SPOT.cityJetty.x0 + 2, z: 0.4 }, { x: SPOT.cityJetty.x1 - 0.5, z: 0.4 }])) });
    }
    if (s.at.on === 'ground' && (phase === 'cityGhat' || phase === 'toScale' || phase === 'trishawAsk')) {
      out.push({ my: 'ပွဲရုံအထိ ကိုယ်တိုင်သယ်', en: 'Carry it to the brokerage yourself (no fare)', ...busy2, ...(route === 'bus' && G.money >= CHEAPEST_TRISHAW && dist(sackSpot(s) ?? p, SPOT.scale) > 45 ? { ok: false, reason: 'ကားဂိတ်က ဝေးတယ် · Too far from the bus station' } : {}),
        go: () => { if (phase === 'cityGhat') phase = 'toScale'; startPlan('ပွဲရုံအထိ သယ် / Carry to the brokerage', carryPlan(s, () => sackSpot(s), () => SPOT.scale, () => ({ on: 'scale' }), 'ဆန်ပွဲရုံ / To the brokerage', (route === 'bus' ? TRISHAW_FROM_STATION : WALK_GHAT_TO_SCALE).slice(1, -1))); } });
    }
    if (s.at.on === 'ground' && phase === 'trishawLoad' && hired) {
      out.push({ my: 'ဆိုက်ကားပေါ်တင်', en: 'Load behind the trishaw seat', ...busy2,
        go: () => startPlan('ဆိုက်ကားပေါ်တင် / Load the trishaw', carryPlan(s, () => sackSpot(s), () => hired!.t.root.localToWorld(v3(0.95, 0, 1.4)), () => ({ on: 'trishaw' }), 'ဆိုက်ကားဆီ / To the trishaw')) });
    }
    if (s.at.on === 'trishaw' && phase === 'toScale' && !tState.path) {
      out.push({ my: 'ချိန်ခွင်ဘေး သယ်', en: 'Carry it to the scale', ...busy2,
        go: () => startPlan('ချိန်ခွင်ဆီ / To the scale', carryPlan(s, () => sackSpot(s), () => SPOT.scale, () => ({ on: 'scale' }), 'ချိန်ခွင် / To the scale')) });
    }
    if (s.at.on === 'carried' && carryOn && !plan.length) out.push({ my: 'ဆက်သယ်', en: 'Carry on', ok: true, go: carryOn });
    if (s.at.on === 'carried') out.push({ my: 'ဒီမှာ ချထား', en: 'Put it down here', ok: true, go: () => { cancelPlan(false); putSack(s, { on: 'ground', x: p.x - Math.sin(p.heading) * 0.7, z: p.z - Math.cos(p.heading) * 0.7, h: p.heading }); } });
    if (s.at.on === 'ground' && !['cityGhat', 'toScale', 'trishawLoad', 'trishawAsk'].includes(phase)) {
      out.push({ my: 'ပြန်ထမ်း', en: 'Shoulder it again', ...busy2, go: () => startPlan('ပြန်ထမ်း / Pick up', [go('အိတ်ဆီ', () => sackSpot(s), 0.9, () => pickSack(s))]) });
    }
    if (s.at.on === 'scale' && phase === 'broker' && !beats.length) out.push({ my: 'ဒေါ်မြင့်ကို ပြန်ပြ', en: 'Offer the rice to Daw Myint again', ok: true, go: () => sale ? saleOffer() : brokerGreet() });
    return out;
  }

  /** U Tun's cart and U Ba Hla beside it are there only while a trip is on. */
  const tripOn = () => phase !== 'roam';
  const things: Thing[] = [
    // get off first: nobody buys, gives or sleeps from the saddle
    ...living.things.map((t) => ({ ...t, menu: () => t.menu().map((c) => ({ ...c, go: c.go && (() => { offVehicle(); c.go!(); }) })) })),
    ...sacks.map((s): Thing => ({
      id: `sack${s.n}`, r: 0.5, pos: () => (s.at.on === 'sold' ? null : s.mesh.position.clone()),
      name: () => sackName(s), state: () => sackState(s), menu: () => sackMenu(s),
    })),
    {
      id: 'cart', r: 1.6, pos: () => !tripOn() ? null : cart.root.position.clone().setY(cart.root.position.y + 1.1),
      name: () => 'နွားလှည်း · Ox cart', state: () => `ဆန်အိတ် ${myNum(count('cart'))}/${myNum(2)} တင်ထား · ${count('cart')}/2 sacks aboard`,
      menu: () => {
        const out: Choice[] = [];
        if (phase === 'route' || (phase === 'load' && count('cart') === 2)) out.push({ my: 'ခရီးလမ်း ရွေး', en: 'Choose the way to town', ok: true, go: () => openRoute() });
        const loose = sacks.find((s) => s.at.on === 'mill');
        if (loose && phase === 'load') out.push(...sackMenu(loose));
        const onCart = sacks.find((s) => s.at.on === 'cart');
        if (onCart && (phase === 'busLoad' || phase === 'boatLoad')) out.push(...sackMenu(onCart));
        if (phase === 'lead') out.push({ my: 'နွားလှည်း ဆွဲနေ', en: 'You are leading the cart', ok: false, reason: '' });
        if (['load', 'route', 'busWait', 'busLoad', 'ghat', 'boatLoad'].includes(phase)) out.push(callOffChoice());
        return out;
      },
    },
    {
      id: 'utun', r: 0.6, pos: () => utun.root.position.clone().setY(utun.root.position.y + 1.2),
      name: () => 'ဦးထွန်း · U Tun', state: () => 'ရွာဆန်စက်ပိုင်ရှင် · owner of the village mill',
      menu: () => [{ my: 'စကားပြော', en: 'Talk', ok: true, go: () => {
        if (phase === 'roam') {
          const have = pyiHeld();
          if (have >= PYI_TRIP) say({ who: 'ဦးထွန်း · U Tun', my: '“ဆန်နှစ်အိတ် ပြည့်ပြီပဲ။ မြို့ သွားရောင်းမလား။”', en: '“You have your two sacks. Will you take them to town?”', choices: [
            { my: 'သွားမယ်', en: 'Yes, let’s go', then: () => toTown() }, { my: 'နောက်မှ', en: 'Later' }] });
          else say({ who: 'ဦးထွန်း · U Tun', my: `“မြို့ကို သယ်ဖို့ ကိုယ်ပိုင်လယ်က ဆန် ${myNum(PYI_TRIP)} ပြည် (နှစ်အိတ်) လိုတယ်။ အခု ${myNum(have)} ပြည်ပဲ ရှိသေးတယ်။”`,
            en: `“For the town you need ${PYI_TRIP} pyi of rice from your own field, two sacks. You have ${have} so far.”` });
        } else if (phase === 'intro' && !beats.length) intro();
        else say({ who: 'ဦးထွန်း · U Tun', my: '“ဈေးပြောတာနဲ့ ခေါင်းမညိတ်လိုက်နဲ့ဦး။ ဆန်ကို အရင်ပြ။”', en: '“Don’t nod at the first price. Show the rice first.”' });
      } }],
    },
    {
      id: 'bahla', r: 0.6, pos: () => !tripOn() ? null : bahla.root.position.clone().setY(bahla.root.position.y + 1.2),
      name: () => 'ဦးဘလှ · U Ba Hla', state: () => 'နွားလှည်းနဲ့ နွားနှစ်ကောင် ငှားထားတဲ့သူ · lent you the cart and oxen',
      menu: () => [{ my: 'စကားပြော', en: 'Talk', ok: true, go: () => say({ who: 'ဦးဘလှ · U Ba Hla', my: '“ဘယ်လမ်းသွားသွား ဆန်နှစ်အိတ်လုံး မင်းနဲ့အတူ ရောက်ဖို့ပဲ အရေးကြီးတယ်။”', en: '“Whichever way, both sacks must arrive with you.”' }) }],
    },
    {
      id: 'bus', r: 2.6, pos: () => (busState.mode === 'away' ? null : bus.root.position.clone().setY(bus.root.position.y + 1.8)),
      name: () => 'ဘတ်စ်ကား · Bus to Mandalay',
      state: () => {
        if (busState.mode === 'arriving') return 'ဂိတ်ထဲ ဝင်လာနေ · pulling in';
        if (busState.mode === 'stopped') return `ရပ်ထား · stopped · ဆန်အိတ် ${myNum(count('bus'))}/${myNum(2)}`;
        if (busState.mode === 'terminal') return 'မြို့ကားဂိတ် ရောက်ပြီ · at the town bus station';
        return `${Math.round(busState.v * 3.6)} km/h`;
      },
      menu: () => {
        const out: Choice[] = [];
        const onCart = sacks.find((s) => s.at.on === 'cart');
        if (onCart && phase === 'busLoad') out.push(...sackMenu(onCart));
        if (phase === 'busBoard' || (phase === 'busLoad' && count('bus') === 2)) {
          out.push({ my: 'ကားပေါ်တက်', en: 'Board the bus', ok: true, go: () => startPlan('ကားပေါ်တက် / Board', [go('တံခါးဆီ / To the door', () => bus.root.localToWorld(v3(bus.doorStep.x + 0.6, 0, bus.doorStep.z)), 0.7, () => {
            board('bus', v3(0.3, 0.95, -3.2), false);
            payBus();
          })]) });
        } else if (phase === 'busLoad') out.push({ my: 'ကားပေါ်တက်', en: 'Board the bus', ok: false, reason: 'ဆန်အိတ် ၂/၂ အရင်တင် · Load both sacks first' });
        if (ride?.kind === 'bus' && !ride.sit && phase !== 'busPay') out.push({ my: 'ပြတင်းပေါက်ဘေးခုံမှာ ထိုင်', en: 'Sit by the window', ok: true, go: () => busPress('sit') });
        const back = sacks.find((s) => s.at.on === 'bus');
        if (back && phase === 'busUnload') out.push(...sackMenu(back));
        return out;
      },
    },
    {
      id: 'stop', r: 1.6, pos: () => at(SPOT.busStop.x, 2.4, SPOT.busStop.z),
      name: () => 'ရွာကားဂိတ် · Village bus stop',
      state: () => `နောက်ကား ${hhmm(phase === 'busWait' ? busState.due : nextDeparture('bus', G.minutes))} · next bus`,
      menu: () => (phase === 'busWait' && busState.mode === 'away' ? [{ my: 'ခုံတန်းမှာ ထိုင်စောင့်', en: `Sit on the bench and wait (bus at ${hhmm(busState.due)})`, ok: true,
        go: () => startPlan('ကားစောင့် / Wait for the bus', [go('ခုံတန်းဆီ', () => SPOT.busBench, 0.5, () => { me.work = 'sit'; timeScale = 12; ui.toast('စောင့်နေသည် · Waiting… (time runs faster)', true); })]) }] : busChoices(STOPS[0])),
    },
    {
      id: 'ferry', r: 3, pos: () => ferry.root.position.clone().setY(1.4),
      name: () => 'ကူးတို့လှေ · Ferry',
      state: () => (ferryState.mode === 'crossing' ? 'မြစ်ကူးနေ · crossing' : `${ferryState.side === 'village' ? 'ရွာဆိပ်' : 'မြို့ဆိပ်'}မှာ ဆိုက်ထား · moored · နောက်ထွက်ချိန် ${hhmm(nextDeparture('ferry', G.minutes))}`),
      menu: () => {
        const out: Choice[] = ferryChoices();
        if (phase === 'ghat') out.push({ my: 'မြို့ဘက်ကမ်းသွား', en: 'Ask for Town Crossing', ok: true, go: () => startPlan('လှေဆရာဆီ / To the boatman', [...viaJetty(), go('ဆိပ်ခံ', () => ({ x: SPOT.villageJetty.x1 - 1.2, z: 0.2 }), 0.8, () => askBoatman())]) });
        const onCart = sacks.find((s) => s.at.on === 'cart');
        if (onCart && phase === 'boatLoad') out.push(...sackMenu(onCart));
        if (phase === 'boatLoad' && count('boat') === 2) phase = 'boatBoard';
        if (phase === 'boatBoard') out.push({ my: 'လှေပေါ်တက်ပြီး ထိုင်', en: 'Step aboard and sit', ok: ferryState.mode === 'moored', reason: 'လှေ ကပ်လာနေ · The ferry is coming in', go: () => startPlan('လှေပေါ်တက် / Board', [...viaJetty(), go('ဆိပ်ခံအဆုံး', () => ({ x: SPOT.villageJetty.x1 - 0.4, z: 0.3 }), 0.6, () => sitInBoat())]) });
        if (phase === 'boatLoad') out.push({ my: 'လှေပေါ်တက်', en: 'Board', ok: false, reason: 'ဆန်အိတ် ၂/၂ အရင်တင် · Load both sacks first' });
        if (phase === 'boatWait') out.push({ my: 'လှေထွက်ချိန်ထိ စောင့်', en: `Wait for ${hhmm(ferryState.due)}`, ok: true, go: () => { timeScale = 12; } });
        const back = sacks.find((s) => s.at.on === 'boat');
        if (back && phase === 'boatUnload') out.push(...sackMenu(back));
        return out;
      },
    },
    {
      id: 'boatman', r: 0.6, pos: () => boatman.root.getWorldPosition(v3()).setY(boatman.root.getWorldPosition(v3()).y + 1.2),
      name: () => 'လှေဆရာ · The boatman', state: () => (ferryState.mode === 'crossing' ? 'လှေမောင်းနေ · steering' : 'လှေနားမှာ · by his boat'),
      menu: () => (phase === 'ghat' ? [{ my: 'မြို့ဘက်ကမ်းသွား', en: 'Ask for Town Crossing', ok: true, go: () => startPlan('လှေဆရာဆီ / To the boatman', [...viaJetty(), go('ဆိပ်ခံ', () => ({ x: SPOT.villageJetty.x1 - 1.2, z: 0.2 }), 0.8, () => askBoatman())]) }] : []),
    },
    ...rickshaws.map((r): Thing => ({
      id: `tri-${r.driver.id}`, r: 1.1, pos: () => r.t.root.position.clone().setY(r.t.root.position.y + 1.1),
      name: () => `ဆိုက်ကား · Trishaw — ${r.driver.my} (${r.driver.en})`,
      state: () => (hired === r ? 'ငှားထား · hired by you' : r.refused ? 'မလိုက်တော့ · turned you down' : 'ခရီးသည် စောင့်နေ · waiting for a fare'),
      menu: () => {
        const out: Choice[] = [];
        const fromHere = (route === 'bus' && STATION_DRIVERS.includes(r.driver)) || (route === 'ferry' && GHAT_DRIVERS.includes(r.driver));
        const ready = phase === 'busUnload' ? count('ground') === 2 : phase === 'cityGhat' || phase === 'trishawAsk';
        if (!hired && fromHere && (phase === 'busUnload' || phase === 'cityGhat' || phase === 'trishawAsk')) {
          out.push({ my: 'ဆိုက်ကားဆရာကို ခေါ်ပြီး ဈေးမေး', en: 'Call the driver and ask the fare', ok: ready, reason: 'ဆန်အိတ် ၂/၂ အရင်ချယူ · Unload both sacks first',
            go: () => startPlan('ဆိုက်ကားဈေးမေး / Ask the fare', [go('ဆိုက်ကားဆီ', () => r.t.root.localToWorld(v3(-0.9, 0, -0.4)), 0.8, () => { face(r.t.root.position); trishawTalk(r); })]) });
        }
        if (hired === r && phase === 'trishawLoad') {
          const loose = sacks.find((s) => s.at.on === 'ground');
          if (loose) out.push(...sackMenu(loose));
        }
        if (hired === r && phase === 'trishawSit') out.push({ my: 'ဆိုက်ကားပေါ် ထိုင်', en: 'Sit in the trishaw', ok: true, go: () => startPlan('ထိုင် / Sit', [go('ဆိုက်ကားဆီ', () => r.t.root.localToWorld(v3(1.9, 0, 0.1)), 0.7, () => { board('trishaw', v3(r.t.seat.x, r.t.seat.y - 0.12, r.t.seat.z), true); phase = 'trishawRide'; tState.path = route === 'bus' ? TRISHAW_FROM_STATION : TRISHAW_FROM_GHAT; tState.s = 0; sound.bikeBell(); })]) });
        const back = sacks.find((s) => s.at.on === 'trishaw');
        if (hired === r && back && phase === 'toScale') out.push(...sackMenu(back));
        return out;
      },
    })),
    {
      id: 'dawmyint', r: 0.6, pos: () => dawMyint.root.position.clone().setY(dawMyint.root.position.y + 1.2),
      name: () => 'ဒေါ်မြင့် · Daw Myint', state: () => (phase === 'sold' || phase === 'free' ? 'ဆန်ဝယ်ပြီး · bought your rice' : 'ဆန်ပွဲရုံပိုင်ရှင် · owner of the rice brokerage'),
      menu: () => {
        if (phase === 'broker' || (phase === 'toScale' && count('scale') === 2)) {
          return [{ my: sale ? 'ဆန်ဈေး ပြန်ညှိ' : 'ဆန်ပြပြီး ဈေးညှိ', en: sale ? 'Talk about the price again' : 'Show the rice and ask her price', ok: true,
            go: () => startPlan('ဒေါ်မြင့်ဆီ / To Daw Myint', [go('ချိန်ခွင်ဘေး', () => ({ x: SPOT.scale.x + 0.9, z: SPOT.scale.z + 0.9 }), 0.7, () => { face(dawMyint.root.position); if (sale) saleOffer(); else brokerGreet(); })]) }];
        }
        if (phase === 'toScale') return [{ my: 'ဆန်ပြ', en: 'Show the rice', ok: false, reason: 'ဆန်အိတ် ၂/၂ ချိန်ခွင်ဘေး အရင်ချ · Both sacks to the scale first' }];
        const pyi = G.player.bag.rice ?? 0;
        if (free() && pyi) return [{ my: `ဆန် ${myNum(pyi)} ပြည် ရောင်း — ${kyat(pyi * OWN.mandalay.price)}`, en: `Sell the ${pyi} pyi you carry`, ok: true, go: () => startPlan('ဒေါ်မြင့်ဆီ / To Daw Myint', [go('ချိန်ခွင်ဘေး', () => ({ x: SPOT.scale.x + 0.9, z: SPOT.scale.z + 0.9 }), 0.9, () => sellCarried())]) }];
        if (tripOn() ? phase === 'sold' || phase === 'free' : G.player.story.flags.mandalaySold) return [{ my: 'စကားပြော', en: 'Talk', ok: true, go: () => say({ who: 'ဒေါ်မြင့် · Daw Myint', my: `“နောက်တစ်ခါလည်း ${name} နာမည်နဲ့ပဲ လာခဲ့။”`, en: `“Come again under ${name}.”` }) }];
        return [];
      },
    },
    {
      id: 'scale', r: 0.7, pos: () => at(SPOT.scale.x, 2.0, SPOT.scale.z),
      name: () => 'ချိန်ခွင် · Platform scale', state: () => `ဆန်အိတ် ${myNum(count('scale'))}/${myNum(2)}`, menu: () => [],
    },
    {
      id: 'timber', r: 3, pos: () => at(SPOT.timber.x, 3.2, SPOT.timber.z - 2),
      name: () => 'သစ်ဆိုင် · Timber shop', state: () => `ကျွန်းပျဉ်ပြား တစ်ချပ် ${kyat(PLANK_PRICE)} · teak plank`,
      menu: () => (free() || phase === 'sold' ? [{ my: 'ပျဉ်ပြားဝယ်', en: 'Buy a floor plank', ok: !G.player.bag.plank && G.money >= PLANK_PRICE, reason: G.player.bag.plank ? 'ပါပြီးသား · You have one' : 'ငွေမလောက် · Not enough kyat', go: () => startPlan('ပျဉ်ပြားဝယ် / Buy a plank', buyPlankPlan()) }]
        : [{ my: 'ပျဉ်ပြားဝယ်', en: 'Buy a floor plank', ok: false, reason: 'ဆန်အရင်ရောင်း · Sell your rice first' }]),
    },
    {
      id: 'palace', r: 8, pos: () => at(SPOT.palaceGate.x, 9, SPOT.palaceGate.z - 2),
      name: () => 'နန်းတော် ပင်မတံခါး · Palace, main gate', state: () => 'ကျုံး၊ မြို့ရိုးနဲ့ ပြာသာဒ် · moat, walls and the spire', menu: () => [],
    },
    // what there is to see round Mandalay
    ...([
      ['hilltop', SUMMIT.x, 8, SUMMIT.z + 11, 12, 'ဆုတောင်းပြည့်ဘုရား · Su Taung Pyae Pagoda', 'တောင်ထိပ်က မြို့တစ်မြို့လုံးကို မြင်ရတယ် · the whole city lies below'],
      ['hillstairs', STAIR.x, 6, STAIR.z0 + 1, 8, 'မန္တလေးတောင် စောင်းတန်း · Stairway up Mandalay Hill', 'ခြေလျင်တက်လမ်း · on foot, barefoot, all the way up'],
      ['kuthodaw', TEMPLES.kuthodaw.x, 7, TEMPLES.kuthodaw.z + 11, 12, `${TEMPLES.kuthodaw.my} · ${TEMPLES.kuthodaw.en}`, 'ကျောက်စာတိုက် ၇၃၀၊ ကမ္ဘာ့အကြီးဆုံးစာအုပ် · 730 shrines, the world’s largest book'],
      ['sandamuni', TEMPLES.sandamuni.x, 7, TEMPLES.sandamuni.z + 13, 12, `${TEMPLES.sandamuni.my} · ${TEMPLES.sandamuni.en}`, 'ကျောက်စာတိုက် ၁၇၇၄ · 1,774 white shrines'],
      ['kyauktawgyi', TEMPLES.kyauktawgyi.x, 5, TEMPLES.kyauktawgyi.z - 11, 9, `${TEMPLES.kyauktawgyi.my} · ${TEMPLES.kyauktawgyi.en}`, 'ကျောက်တစ်တုံးတည်း ထုလုပ်ထားတဲ့ ဆင်းတုတော် · a Buddha from one block of marble'],
      ['ubein', UBEIN[0].x, 4, UBEIN[0].z, 6, 'ဦးပိန်တံတား · U Bein Bridge', 'ကျွန်းသားတံတားရှည် · the long teak footbridge'],
      ['clock', CLOCK.x, 5, CLOCK.z, 6, 'နာရီစင် · Clock tower', 'အချိန်မှန်ပြတယ် · it keeps the right time'],
      ['patheingyi-clock', TOWN_CLOCK.x, 5, TOWN_CLOCK.z, 6, 'ပုသိမ်ကြီး နာရီစင် · Pathein Gyi Clock Tower', 'မြို့လယ်က နာရီစင် · the middle of the town'],
      ['yankin', YANKIN_SUMMIT.x, 7, YANKIN_SUMMIT.z, 12, 'ရန်ကင်းတောင်တော် · Yankin Hill', 'သမင်တွေ၊ ငါးရွှေရုပ်နဲ့ မြို့ရှုခင်း · deer, golden fish and the view back over the city'],
      ['yankin-stairs', YANKIN_STAIR.x0 + 2, 4, YANKIN_STAIR.z, 7, 'ရန်ကင်းတောင် စောင်းတန်း · Stairway up Yankin Hill', 'ခြေလျင်တက်လမ်း။ ကားလမ်းက တောင်ဘက်ကပတ် · on foot; the car road goes round by the south'],
      ...MARKETS.map((m) => [`market-${m.id}`, m.x + m.face * m.hx, 5, m.z, 7, `${m.my} · ${m.en}`, 'အောက်ထပ်မှာ ဆိုင်တန်းတွေ၊ ရှေ့မှာ ဈေးသည်တွေ · shops under the arcade, stalls in front'] as const),
    ] as const).map(([id, x, y, z, r, name, state]): Thing => ({ id: `see-${id}`, r, pos: () => v3(x, world.surface(x, z) + y, z), name: () => name, state: () => state, menu: () => [] })),
    {
      id: 'station', r: 5, pos: () => at(SPOT.busStation.x, 5, SPOT.busStation.z),
      name: () => 'မြို့ကားဂိတ် · Town bus station', state: () => `ရွာပြန်ကား ${hhmm(nextDeparture('bus', G.minutes))} · bus to Thazin`,
      menu: () => (phase === 'free' && route === 'ferry' ? [{ my: 'ဘတ်စ်ကားနဲ့ ရွာပြန်', en: `Bus home (${kyat(FARES.bus.passenger)})`, ok: true, go: () => goHome() }] : phase === 'roam' ? busChoices(STOPS[STOPS.length - 1]) : []),
    },
    {
      id: 'cityghat', r: 4, pos: () => at(SPOT.cityJetty.x0 + 6, 2.2, 0),
      name: () => 'မြို့ကူးတို့ဆိပ် · Town ghat', state: () => `ရွာပြန်လှေ ${hhmm(nextDeparture('ferry', G.minutes))} · ferry to Thazin`,
      menu: () => (phase === 'free' && route === 'bus' ? [{ my: 'ကူးတို့နဲ့ ရွာပြန်', en: `Ferry home (${kyat(FARES.ferry.passenger)})`, ok: true, go: () => goHome() }] : phase === 'roam' ? ferryChoices() : []),
    },
    {
      id: 'self', r: 0.5, pos: () => (carried() || (tripOn() && !ride) ? v3(p.x, p.y + 1.1, p.z) : null),
      name: () => 'ကိုယ်တိုင် · You', state: () => (carried() ? 'ဆန်အိတ် ထမ်းထား · carrying a sack' : `ငွေအိတ် · purse ${kyat(G.money)}`),
      menu: () => {
        const c = carried();
        const out: Choice[] = c ? sackMenu(c) : [];
        if (phase === 'free') out.push({ my: 'ရွာပြန်', en: 'Go home the other way', ok: true, go: () => goHome() });
        else if (tripOn() && !['sold', 'end', 'lead'].includes(phase)) out.push(callOffChoice());
        return out;
      },
    },
    ...roam.folk.all.map((t): Thing => ({
      id: `folk-${t.r.id}`, r: 0.6, pos: () => (t.avatar?.root.visible ? v3(t.x, t.y + 1.2, t.z) : null),
      name: () => label(t), state: () => `${t.r.role[0]} · ${t.r.role[1]}`,
      menu: () => (ride ? [] : [{ my: 'စကားပြော', en: 'Talk', ok: true, go: () => talkTo(t) }]),
    })),
    ...roam.bikes.map((b): Thing => ({
      id: `bike-${b.id}`, r: 0.7, pos: () => (b.g.visible && b !== roam.bike ? v3(b.x, b.g.position.y + 0.6, b.z) : null),
      name: () => 'စက်ဘီး · Bicycle', state: () => 'ရွာသုံး — ယူစီးလို့ရ · shared, take it anywhere',
      menu: () => [{ my: 'စက်ဘီးစီး', en: 'Ride it', ok: canCycle(), reason: noRide('အခု စီးလို့မရ · Not right now'),
        go: () => startPlan('စက်ဘီးဆီ / To the bicycle', [go('စက်ဘီးဆီ', () => ({ x: b.x, z: b.z }), 1, () => { roam.mount(b); sound.bikeBell(); ui.toast('E နဲ့ ဆင်း · Shift နဲ့ မြန်မြန် · E gets off, Shift goes faster', true); })]) }],
    })),
    ...STOPS.slice(1, -1).map((s): Thing => ({
      id: `stop-${s.id}`, r: 1.3, pos: () => v3(s.x, groundHeight(s.x, s.z) + 2, s.z),
      name: () => `${s.my} ကားမှတ်တိုင် · ${s.en} bus stop`, state: () => 'ရွာစဉ်ကား · the country bus stops here',
      menu: () => (free() ? busChoices(s) : [{ my: 'ကားစီး', en: 'Take the bus', ok: false, reason: 'ဆန်အိတ်ကိစ္စ အရင်ပြီးအောင်လုပ် · Finish the rice trip first' }]),
    })),
    {
      id: 'coach', r: 2.4, pos: () => (roam.run.mode === 'waiting' ? roam.coach.root.position.clone().setY(roam.coach.root.position.y + 1.8) : null),
      name: () => 'ရွာစဉ်ကား · Country bus', state: () => (roam.run.dest ? `${roam.run.dest.my}သို့ · to ${roam.run.dest.en}` : ''),
      menu: () => (ride ? [] : [{ my: 'ကားပေါ်တက်', en: 'Get on', ok: true, go: boardCoach }]),
    },
  ];

  // -----------------------------------------------------------------------
  // The game mood being played (src/mood) adds its own things and goals.

  const MOOD_KEY = keyFor('mood.solo');
  const moodHost: MoodHost = {
    scene, camera, world, game: G, me, p, folk: roam.folk, drive, ui, sound, ring: living.ring,
    name: () => name,
    free: () => free() && !ride,
    afoot: () => free() && !ride && !roam.bike && !drive.riding && !farm.riding && !farm.busy && !farm.modal && !beats.length && !busy(),
    pay: living.ctx.pay, earn: living.ctx.earn, goodwill: living.ctx.goodwill, toast: living.ctx.toast,
    say: (line) => say(lineBeat(line, () => {})),
    reading: () => beats.length > 0 || !!menuChoices || living.journalOpen() || busy() || ui.routeOpen || ui.slipOpen || farm.talking,
    dismount: offVehicle,
    walkTo, pass: sleepThrough, behindFade, setPose: env.setPose, travel, clear: living.clear,
    load: <T extends object>(fresh: () => T): T => {
      try { return { ...fresh(), ...JSON.parse(localStorage.getItem(MOOD_KEY) ?? '{}') as Partial<T> }; } catch { return fresh(); }
    },
    keep(state) { if (!G.frozen) try { localStorage.setItem(MOOD_KEY, JSON.stringify(state)); } catch { /* storage blocked */ } },
    persist, restart: () => G.restart(),
    tale: { ctx: living.ctx, bell: living.bell },
    auto: { get on() { return auto.on; }, start: () => auto.start(), stop: () => auto.halt() },
    boardGame: () => living.boards.goal(),
    pop: (text) => farmUI.floatKs(text),
  };
  run = playing.create?.(moodHost) ?? {};
  showroom = createShowroom({
    scene, world, drive, p, money: () => G.money, pay: living.ctx.pay, toast: living.ctx.toast, hour: () => (G.minutes % 1440) / 60,
    quiet: () => !!run.alarm, walkTo, persist: () => persist(),
  });
  estate = createEstate({
    scene, world, game: G, p, name: () => name, pay: living.ctx.pay, earn: living.ctx.earn, toast: living.ctx.toast, chime: () => sound.chime(), thud: () => sound.thud(0.5),
    quiet: () => !!run.alarm, walkTo, guide: (to) => guideTo(to), rest: sleepThrough, persist: () => persist(),
  });
  things.push(...[...showroom.things, ...estate.things].map((t): Thing => ({ ...t, menu: () => (free() && !ride ? t.menu().map((c) => ({ ...c, go: c.go && (() => { offVehicle(); c.go!(); }) })) : []) })));
  // The work of the farm, a step at a time: the mood's own land first, then the family's rice.
  const dust = createDust(scene);
  /** Which part of the family's rice the player has said yes to, and until when they would rather leave it. */
  let agreed = '', later = 0;
  const HOME: Record<string, { ask: [string, string]; yes: [string, string]; no: [string, string]; note?: [string, string] }> = {
    cut: { ask: ['မိသားစုရဲ့ စပါး ရင့်ပြီ။ အခု ရိတ်မလား', 'The family’s rice is ripe. Cut it now?'], yes: ['ရိတ်မယ်', 'Cut it'], no: ['နောက်မှ', 'Later'] },
    plant: { ask: ['မိသားစုလယ်မှာ ပျိုးစိုက်မလား', 'Plant rice in the family’s field?'], yes: ['စိုက်မယ်', 'Plant it'], no: ['ကိုယ့်သီးနှံကို အရင်လုပ်မယ်', 'My own crops first'] },
    water: { ask: ['ပျိုးပင်တွေ ရေလိုနေတယ်။ အခု ရေထမ်းမလား', 'The seedlings need water. Carry it now?'], yes: ['ရေထမ်းမယ်', 'Carry water'], no: ['နောက်မှ', 'Later'] },
    mill: { ask: ['စပါးတွေ ကြိတ်မလား', 'Take the paddy to the mill?'], yes: ['ကြိတ်မယ်', 'Mill it'], no: ['သိမ်းထားမယ်', 'Keep it as it is'] },
    sell: { ask: ['ဆန်ကို ဘယ်မှာ ရောင်းမလဲ', 'Where will you sell the rice?'], yes: ['ရွာဈေးမှာ အခုရောင်းမယ်', 'At the village market, now'], no: ['သိမ်းထားပြီး မန္တလေးက ဒေါ်မြင့်ဆီ ယူသွားမယ်', 'Keep it for Daw Myint in Mandalay'], note: ['ဈေးပိုရတယ်၊ လမ်းတော့ ဝေးတယ်', 'She pays more, but it is a long way'] },
    buy: { ask: ['နောက်တစ်ခေါက်အတွက် ပျိုးစည်း ဝယ်မလား', 'Buy seedlings for the next rice?'], yes: ['ဝယ်မယ်', 'Buy them'], no: ['ငွေကို တခြားသီးနှံမှာ သုံးမယ်', 'Spend it on other crops'] },
    field: { ask: ['ဦးဘလှကို လယ်တစ်ကွက် ထွန်ခိုင်းမလား', 'Ask U Ba Hla to plough a rice field for you?'], yes: ['ခိုင်းမယ်', 'Ask him'], no: ['မလိုသေးဘူး', 'Not yet'] },
  };
  const stepOf = ({ do: d, en }: NonNullable<ReturnType<typeof farm.job>>) => {
    if (!d) return '';
    if (d.by === 'seedlings') return 'buy';
    if (d.by === 'field') return 'field';
    if (d.by === 'assist') return d.job === 'cutOwn' ? 'cut' : d.job === 'plantOwn' ? 'plant' : 'water';
    if (d.id === 'mill') return 'mill';
    if (d.id === 'market:rice') return 'sell';
    return d.id === 'pick:sickle' || en.startsWith('Cutting') ? 'cut' : d.id === 'pick:yoke' ? 'water' : 'plant';
  };
  const homeWork = (): AutoJob | null => {
    if (G.minutes < later) return null;
    const j = farm.job();
    const step = j && stepOf(j);
    if (step && step !== agreed) {
      const q = HOME[step];
      return { text: q.ask, ask: step, go: () => ask.show({ title: q.ask, answers: [
        { icon: '🌾', text: q.yes, go: () => { agreed = step; } },
        { icon: '⏳', text: q.no, note: q.note, go: () => { agreed = ''; later = G.minutes + 360; } },
      ] }) };
    }
    return j && { text: [j.my, j.en], at: j.at && F(j.at.x, j.at.z), reach: j.reach, wait: j.wait, go: j.do && (() => farm.doJob(j.do!)) };
  };
  const onFoot = () => free() && !ride && !roam.bike && !drive.riding && !farm.riding && !run.alarm && !asleep && !carried();
  const auto = createAuto({
    offered: () => playing.stories !== 'none' && onFoot() && where() === 'farm' && !beats.length && !farm.talking && !busy() && !run.locked,
    able: () => playing.stories !== 'none' && onFoot() && where() !== 'away' && G.village.plough.where !== 'carried',
    held: () => paused || beats.length > 0 || !!menuChoices || farm.modal || farm.talking || busy() || living.journalOpen() || ui.routeOpen || ui.slipOpen || !!run.locked,
    working: () => farm.busy || farm.auto || !!run.working,
    walking: () => plan.length > 0,
    next() {
      const mine = run.job?.() ?? null;
      if (mine && mine.wait === undefined) return mine;
      const home = homeWork();
      return !mine || !home ? mine ?? home : home.wait === undefined || home.wait < mine.wait! ? home : mine;
    },
    walkTo: (job, then) => walkTo(`${job.text[0]} / ${job.text[1]}`, job.at!, job.reach ?? 0.6, then),
    near: (at, reach) => dist(at, p) < reach,
    halt() { cancelPlan(false); farm.cancel(); run.halt?.(); },
    toast: living.ctx.toast,
    tapped: () => sound.step('grass', false, 0.7),
    mayHurry: () => !living.tracking,
  });
  const moodThings = new Set((run.things ?? []).map((t) => t.id));
  /** In danger only the mood's own things and vehicles can be reached. */
  const shunned = (t: Thing) => !!run.alarm && !moodThings.has(t.id) && !t.id.startsWith('drive-') && !t.id.startsWith('bike-');
  things.push(...(run.things ?? []).map((t) => ({ ...t, menu: () => t.menu().map((c) => ({ ...c, go: c.go && (() => { offVehicle(); c.go!(); }) })) })));

  // a vehicle to drive: click it for what can be done, walk over and get in
  const DRIVE = { moto: { my: 'ဆိုင်ကယ်စီး', en: 'Ride it' }, trishaw: { my: 'ဆိုက်ကားနင်း', en: 'Pedal it' }, car: { my: 'ကားမောင်း', en: 'Drive it' } };
  const vehicleThing = (v: Vehicle): Thing => ({
    id: `drive-${v.id}`, r: v.kind === 'car' ? 1.7 : 0.95, pos: () => (v.root.visible && !(v === drive.riding && drive.inside) ? v3(v.body.x, v.y + 0.7, v.body.z) : null),
    name: () => `${v.name[0]} · ${v.name[1]}`, state: () => (v.owned ? 'ကိုယ်ပိုင် · yours' : 'အများသုံး၊ ယူစီးလို့ရ · shared, free to borrow'),
    menu: () => {
      if (v === drive.riding) return [
        { my: 'ဆင်း', en: 'Get off (E)', ok: true, go: () => drive.dismount() },
        { my: 'ဟွန်းတီး', en: 'Horn (H)', ok: true, go: () => drive.horn() },
        { my: 'မြင်ကွင်းပြောင်း', en: 'Change view (V)', ok: true, go: () => drive.toggleView() },
      ];
      if (ride) return [];
      return [{ ...DRIVE[v.kind], ok: canCycle(), reason: noRide('အခု မောင်းလို့မရ · Not right now'), go: () => {
        roam.dismount();
        startPlan(`${v.name[0]}ဆီ / To the ${v.name[1].toLowerCase()}`, [go(v.name[0], () => ({ x: v.body.x, z: v.body.z }), v.kind === 'car' ? 2.7 : 1.4, () => {
          drive.mount(v);
          if (v.kind === 'moto') audio.play('bike.start', { x: p.x, y: p.y + 0.5, z: p.z });
          ui.toast('W သွား · S ဘရိတ် · A D ကွေ့ · Shift အရှိန်တင် · ကွေ့ရင်း Space နှိပ် drift · E ဆင်း — W go, S brake, A D steer, Shift faster, Space in a turn to drift, E get off', true);
        })]);
      } }];
    },
  });
  function flipTaxi() {
    if (run.scene || run.full || run.alarm) return;
    living.taxi = !living.taxi;
    miniTimer = 0;
    if (living.taxi) ui.toast('Taxi ဖွင့်ပြီ။ ခရီးသည်တွေ ခေါ်လိမ့်မယ် · Taxi on: passengers will ask for a ride', true);
    else ui.toast(living.hired ? 'Taxi ပိတ်ပြီ။ ဒီခရီးသည်ကိုတော့ ပို့ပေးပါ · Taxi off, after this passenger' : 'Taxi ပိတ်ပြီ။ ခရီးသည် မခေါ်တော့ဘူး · Taxi off: nobody will ask for a ride', true);
  }
  drive.onRide = (v) => things.push(vehicleThing(v));
  drive.hud.onPress = (b) => { if (b === 'off') drive.dismount(); else if (b === 'horn') drive.horn(); else if (b === 'radio') tuneRadio(); else if (b === 'taxi') flipTaxi(); else drive.toggleView(); };
  drive.onHorn((h) => {
    const name = h.kind === 'trishaw' ? 'bell.bicycle' : h.kind === 'moto' ? 'horn.motorbike' : h.kind === 'truck' ? 'horn.truck' : 'horn.car';
    audio.play(name, { x: h.x, y: p.y + 1, z: h.z });
  });

  // -----------------------------------------------------------------------
  // Picking

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let menuChoices: Choice[] | null = null;

  function pick(x: number, y: number): { t: Thing; d: number } | null {
    ndc.set(x, y);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin;
    const d = ray.ray.direction;
    let best: { t: Thing; d: number } | null = null;
    for (const t of things) {
      if (shunned(t)) continue;
      const c = t.pos();
      if (!c) continue;
      const flat = t.hit?.(ray.ray);
      if (flat && flat < 160 && (!best || flat < best.d)) best = { t, d: flat };
      tmp.copy(c).sub(o);
      const along = tmp.dot(d);
      if (along < 0.3 || along > 160) continue;
      const miss = tmp.addScaledVector(d, -along).length();
      const r = t.r * (1 + along / 120);
      if (miss > r) continue;
      if (!best || along < best.d) best = { t, d: along };
    }
    return best;
  }

  /** What is under the pointer, of the farm's things and everyone else's: its name, its state and what a click does. */
  function look(x: number, y: number): { name: string; state: string; open(): void } | null {
    if (farm.riding || farm.busy || farm.talking) return null;
    const hit = pick(x, y);
    const own = where() === 'farm' && !run.alarm ? farm.look(x, y) : null;
    if (own && (!hit || own.distance < hit.d)) return { name: own.title, state: own.state, open: own.open };
    return hit && { name: hit.t.name(), state: hit.t.state(), open: () => { if (!hit.t.tap?.(ray.ray.at(hit.d, tmp))) menuFor(hit.t, x, y); } };
  }

  /** Where the story that is being followed wants the player to go next. */
  const wanted = (): P2 | null => (phase === 'roam' && living.tracking ? living.next()?.at ?? null : null);
  const isGoal = (at: P2, goal: P2 | null) => !!goal && Math.hypot(at.x - goal.x, at.z - goal.z) < 0.7;

  /** The nearest thing within arm's reach that something can be done with. */
  function reachable(): Thing | null {
    if (ride || roam.bike || drive.riding || farm.riding || farm.busy || farm.modal || beats.length || plan.length || phase === 'lead' || phase === 'end') return null;
    const goal = wanted();
    let best: Thing | null = null;
    let d = Infinity;
    for (const t of things) {
      if (t.id === 'self' || shunned(t)) continue;
      const c = t.pos();
      if (!c || Math.abs(c.y - p.y) > 4.5) continue;
      const k = Math.hypot(c.x - p.x, c.z - p.z) - t.r + (t.yields ? 1.2 : 0) + (t.shy?.() ?? 0) - (run.before?.(t.id) ? 0.8 : 0);
      // whoever the story sends the player to comes before the people standing by
      const sought = isGoal(c, goal);
      if (k >= (sought ? 2.3 : 1.7)) continue;
      const rank = k - (sought ? 5 : 0);
      if (rank < d && t.menu().some((m) => m.ok)) { d = rank; best = t; }
    }
    return best;
  }

  /** On the farm its own jobs come first, but one that cannot be done yet, or stands in the way of the main story, gives way. */
  const givesWay = (near: Thing | null) => !!run.alarm || !!near && (farm.refuses || isGoal(near.pos() ?? { x: Infinity, z: 0 }, wanted()) || !!run.before?.(near.id) || near.id === 'board' || near.id === 'lampwick' || near.id === 'frame');

  /** E: whatever is nearest at hand. */
  function use() {
    if (roam.bike) { roam.dismount(); return true; }
    if (drive.riding) { drive.dismount(); return true; }
    if (where() === 'farm') {
      if (!givesWay(reachable()) && farm.interact()) return true;
      if (atGate() && !farm.modal) { gate.toggle(env.farm.player.x, env.farm.player.z); return true; }
    }
    const t = reachable();
    if (!t) return false;
    const items = t.menu();
    if (items.length === 1) items[0].go?.();
    else menuFor(t, 0, 0.2);
    return true;
  }

  const menuOwner = { choose: chooseMenu, close: closeMenu };

  function menuFor(t: Thing, x: number, y: number) {
    const items = t.menu();
    if (!items.length) {
      ui.toast(`${t.name()} — ${t.state()}`, true);
      return;
    }
    ui.menu({ x: (x + 1) / 2 * window.innerWidth, y: (1 - y) / 2 * window.innerHeight, title: `${t.name()} · ${t.state()}`, items }, menuOwner);
    menuChoices = items;
  }

  function closeMenu() {
    menuChoices = null;
    ui.menu(null, menuOwner);
  }

  function chooseMenu(i: number) {
    const c = menuChoices?.[i];
    if (!c) return;
    if (!c.ok) { if (c.reason) ui.toast(c.reason, false); return; }
    closeMenu();
    c.go?.();
  }

  // -----------------------------------------------------------------------
  // Next step: one line, the single thing to do now

  interface Todo { my: string; en: string; at?: P2 | null; who?: [string, string] }
  function nextStep(): Todo {
    if (mark && phase === 'roam' && !auto.on) return { my: `${mark.my} ကို သွားမယ်`, en: `On the way to ${mark.en}`, at: mark };
    return storyStep();
  }
  function storyStep(): Todo {
    if (auto.on) return { my: auto.line[0], en: auto.line[1] };
    const n = (k: SackAt['on']) => count(k);
    switch (phase) {
      case 'roam': {
        // a story or a parcel being followed (J) comes first, then the farm
        const story = living.tracking ? living.next() : null;
        if (story) return story;
        const own = run.next?.();
        if (own) return own;
        const f = farm.step();
        return { my: f.my, en: f.en, at: f.at && F(f.at.x, f.at.z) };
      }
      case 'intro': return { my: 'ဦးထွန်းနဲ့ စကားပြောပါ', en: 'Talk to U Tun at the mill', at: SPOT.utun };
      case 'load': return { my: `ဆန်အိတ်ကို လှည်းပေါ်တင်ပါ · ${myNum(n('cart'))}/${myNum(2)}`, en: `Load the rice onto the cart · ${n('cart')}/2`, at: SPOT.sacks[0] };
      case 'route': return { my: 'ခရီးလမ်း ရွေးပါ (လှည်းကို click)', en: 'Choose the way to town (click the cart)', at: cartState };
      case 'lead': return { my: route === 'bus' ? 'ရွာကားဂိတ်ဆီ နွားလှည်းဆွဲသွားနေ' : 'ကူးတို့ဆိပ်ဆီ နွားလှည်းဆွဲသွားနေ', en: route === 'bus' ? 'Leading the cart to the bus stop' : 'Leading the cart to the ghat' };
      case 'busWait': {
        const left = Math.max(0, Math.ceil(busState.due - G.minutes));
        return { my: `ကားရောက်ရန် ${myNum(left)} မိနစ် · ကားဂိတ်ကို click လုပ်ပြီး စောင့်နိုင်`, en: `Bus due in ${left} min (${hhmm(busState.due)}) · click the stop to wait on the bench`, at: SPOT.busStop };
      }
      case 'busLoad': return { my: `ကားပေါ် ဆန်အိတ်တင်ပါ · ${myNum(n('bus'))}/${myNum(2)}`, en: `Load the sacks onto the bus · ${n('bus')}/2`, at: bus.root.localToWorld(v3().copy(bus.rearKerb)) };
      case 'busBoard': return { my: 'ကားပေါ်တက်ပါ', en: 'Board the bus (click it)', at: bus.root.localToWorld(v3().copy(bus.doorStep)) };
      case 'busPay': return { my: 'ယာဉ်မောင်းကို ကားခပေးပါ', en: 'Pay the driver' };
      case 'busSeat': return { my: 'ခုံရွေးထိုင်ပါ', en: 'Choose a seat and sit' };
      case 'busRide': return busState.mode === 'stopped' ? { my: 'ကားထွက်တော့မယ်', en: 'The bus is about to leave' } : { my: `မြို့ကားဂိတ်ဆီ · ${hhmm(busState.due + FARES.bus.minutes)} ခန့်ရောက်`, en: `To the town bus station · arriving about ${hhmm(busState.due + FARES.bus.minutes)}` };
      case 'busArrived': return { my: 'ဆင်းပါ (ဆင်း ခလုတ်)', en: 'Get off (the Get Off button)' };
      case 'busUnload': return n('ground') < 2 ? { my: `ဆန်အိတ် ${myNum(n('ground'))}/${myNum(2)} ချယူပါ`, en: `Unload the sacks · ${n('ground')}/2`, at: bus.root.localToWorld(v3().copy(bus.rearKerb)) }
        : { my: 'ဂိတ်အပြင်က ဆိုက်ကားဆရာကို ခေါ်ပြီး ဈေးညှိပါ', en: 'Call a trishaw driver outside the station and agree a fare', at: SPOT.stationTrishaws[0] };
      case 'trishawAsk': return { my: 'ဆိုက်ကားခ ဈေးညှိပါ', en: 'Agree the trishaw fare' };
      case 'trishawLoad': return { my: `ဆိုက်ကားပေါ် ဆန်အိတ်တင်ပါ · ${myNum(n('trishaw'))}/${myNum(2)}`, en: `Load the trishaw · ${n('trishaw')}/2`, at: hired?.t.root.position };
      case 'trishawSit': return { my: 'ဆိုက်ကားပေါ် ထိုင်ပါ', en: 'Sit in the trishaw', at: hired?.t.root.position };
      case 'trishawRide': return { my: 'ဆန်ပွဲရုံဆီ', en: 'To the rice brokerage' };
      case 'ghat': return { my: 'လှေဆရာကို click လုပ်ပြီး မြို့ဘက်ကမ်းသွား မေးပါ', en: 'Click the boatman and ask for the town crossing', at: { x: SPOT.villageJetty.x1, z: 0 } };
      case 'boatLoad': return { my: `လှေပေါ် ဆန်အိတ်တင်ပါ · ${myNum(n('boat'))}/${myNum(2)}`, en: `Load the sacks onto the ferry · ${n('boat')}/2`, at: { x: SPOT.villageJetty.x1, z: 0 } };
      case 'boatBoard': return { my: 'လှေပေါ်တက်ပြီး ထိုင်ပါ', en: 'Step aboard and sit (click the ferry)', at: { x: SPOT.villageJetty.x1, z: 0 } };
      case 'boatWait': return { my: `လှေ ${hhmm(ferryState.due)} ထွက်မယ် · အိတ် ${myNum(n('boat'))}/${myNum(2)} လှေထဲမှာ`, en: `The ferry leaves at ${hhmm(ferryState.due)} · both sacks aboard · click the ferry to wait` };
      case 'crossing': return { my: 'မြစ်ကူးနေသည်', en: 'Crossing the river' };
      case 'boatUnload': return { my: `ဆန်အိတ် ${myNum(n('ground'))}/${myNum(2)} ချယူပါ`, en: `Lift the sacks off · ${n('ground')}/2`, at: { x: SPOT.cityJetty.x0, z: 0 } };
      case 'cityGhat': return { my: 'ဆိုက်ကားငှား ဈေးညှိ သို့မဟုတ် တစ်အိတ်စီ ကိုယ်တိုင်သယ်', en: 'Haggle for a trishaw, or carry the sacks yourself one at a time', at: SPOT.ghatTrishaws[0] };
      case 'toScale': return { my: `ဆန်အိတ်ကို ချိန်ခွင်ဘေး သယ်ပါ · ${myNum(n('scale'))}/${myNum(2)}`, en: `Carry the sacks to the scale · ${n('scale')}/2`, at: SPOT.scale };
      case 'broker': return { my: sale ? 'ဒေါ်မြင့်နဲ့ ဈေးညှိပါ' : 'ဒေါ်မြင့်ကို ဆန်နမူနာ ပြပါ', en: sale ? 'Settle the price with Daw Myint' : 'Show Daw Myint the sample', at: SPOT.dawmyint };
      case 'sold': return { my: 'ငွေစာရင်း ကြည့်ပါ', en: 'Read the slip' };
      case 'free': return { my: boughtPlank ? 'မြို့လည်ပြီးရင် လာခဲ့တဲ့လမ်းနဲ့မတူတဲ့လမ်းက ရွာပြန်' : 'သစ်ဆိုင်၊ နန်းတော်ကျုံး၊ သို့မဟုတ် ရွာပြန် (ကားဂိတ်/ကူးတို့ဆိပ်ကို click)', en: 'Timber shop, the palace moat, or home the other way (click the station or the ghat)', at: route === 'bus' ? { x: SPOT.cityJetty.x0 + 6, z: 0 } : SPOT.busStation };
      case 'end': return { my: 'ရွာပြန်ရောက်ပြီ', en: 'Home' };
    }
  }

  // -----------------------------------------------------------------------
  // Motion of the cart, bus, ferry and trishaw

  function updateCart(dt: number) {
    const c = cartState;
    let rolled = 0;
    if (phase === 'lead' && c.path) {
      const L = pathLength(c.path);
      c.speed += (1.5 - c.speed) * Math.min(1, dt * 2);
      c.s = Math.min(L, c.s + c.speed * dt);
      const a = along(c.path, c.s);
      rolled = Math.hypot(a.x - c.x, a.z - c.z);
      c.x = a.x;
      c.z = a.z;
      c.heading = lerpAngle(c.heading, a.heading, Math.min(1, dt * 3));
      // the player leads the near ox by the rope
      const lead = cartPoints().lead;
      const moved = Math.hypot(lead.x - p.x, lead.z - p.z);
      p.x = lead.x;
      p.z = lead.z;
      p.heading = c.heading;
      p.vx = p.vz = moved / Math.max(dt, 1e-3) * 0.7;
      me.work = 'lead';
      if (c.s >= L - 0.01) {
        c.path = null;
        c.speed = 0;
        me.work = 'none';
        p.vx = p.vz = 0;
        arrivedWithCart();
      }
    }
    cart.root.position.set(c.x, groundHeight(c.x, c.z), c.z);
    cart.root.rotation.y = c.heading;
    cart.update(rolled, true, 0, 0);
    const pts = cartPoints();
    oxen.forEach((o, i) => {
      o.root.position.set(pts.oxen[i].x, groundHeight(pts.oxen[i].x, pts.oxen[i].z), pts.oxen[i].z);
      o.root.rotation.y = c.heading;
      o.update(dt, c.path ? c.speed : 0, false);
    });
    if (rolled > 0 && Math.random() < dt * 0.8) sound.creak(0.7);
    if (Math.random() < dt * 0.05) sound.bell(0.5);
    return rolled;
  }

  /** Seconds each bus has been held up, then below zero while it squeezes past. */
  const heldUp = new Map<THREE.Object3D, number>();
  /**
   * As fast as a bus may go without running into the traffic in front of it.
   * At a corner a bus and the cars can end up waiting for each other, so after
   * a while it creeps through, as the other drivers do.
   */
  function behind(root: THREE.Object3D, dt: number) {
    const gap = drive.traffic.gap(root.position.x, root.position.z, root.rotation.y, 40);
    const most = gap >= 40 ? Infinity : Math.sqrt(Math.max(0, 2 * 3 * (gap - 7)));
    let held = heldUp.get(root) ?? 0;
    if (held < 0) held = Math.min(0, held + dt);
    else held = most < 0.3 ? held + dt : 0;
    if (held > 7) held = -4;
    heldUp.set(root, held);
    return held < 0 ? Math.max(2.2, most) : most;
  }

  function updateBus(dt: number) {
    const b = busState;
    if (b.mode === 'away') {
      if ((phase === 'busWait' || phase === 'busLoad') && G.minutes >= b.due - 0.4) {
        b.mode = 'arriving';
        b.s = 0;
        b.v = 11;
        timeScale = 1;
        me.work = me.work === 'sit' && !ride ? 'none' : me.work;
        sound.horn(0.5);
      }
    }
    let target = -1;
    if (b.mode === 'arriving') target = STOP_S;
    else if (b.mode === 'driving') target = b.halted ? END_S : HALT_S;
    let vmax = 17;
    if (b.s > BRIDGE_S0 - 30 && b.s < BRIDGE_S0 + 330) vmax = 11;
    if (b.s < STOP_S + 60 || b.s > END_S - 160) vmax = 10;
    if (target >= 0) {
      const left = target - b.s;
      const want = Math.min(vmax, Math.sqrt(Math.max(0, 2 * 2.2 * left)), behind(bus.root, dt));
      b.v += Math.max(-4 * dt, Math.min(2 * dt, want - b.v));
      if (b.v < 0.05 && left < 0.6) b.v = 0;
      b.s = Math.min(target, b.s + b.v * dt);
      if (left < 0.3 && b.v < 0.3) {
        b.v = 0;
        if (b.mode === 'arriving') busArrived();
        else if (!b.halted) { b.mode = 'halt'; b.stopTimer = 4.5; sub('ကားဆရာ · The driver', '“သစ်တောမှတ်တိုင်။ ခဏရပ်မယ်။”', '“Forest halt. A short stop.”', 3.5); sound.horn(0.4); }
        else {
          b.mode = 'terminal';
          bus.doorOpen = 1;
          sound.horn(0.6);
          sub('ကားဆရာ · The driver', '“မန္တလေး ကားဂိတ်။ ဆင်းကြ။”', '“Mandalay bus station. Everybody off.”', 4);
          if (getOff) setTimeout(() => { if (ride?.kind === 'bus') stepOffBus(); }, 1200);
          else phase = 'busArrived';
        }
      }
    }
    if (b.mode === 'halt') {
      b.stopTimer -= dt;
      if (b.stopTimer <= 0) { b.halted = 1; b.mode = 'driving'; }
    }
    if (b.mode === 'stopped' && phase === 'busRide') {
      b.leaveAt -= dt;
      bus.doorOpen = Math.max(0, Math.min(1, b.leaveAt));
      if (b.leaveAt <= 0) { b.mode = 'driving'; bus.doorOpen = 0; sound.horn(0.4); }
    } else if (b.mode === 'stopped') bus.doorOpen = 1;
    if (b.mode === 'driving' && phase === 'busRide') {
      // the clock runs with the distance covered
      const k = (b.s - STOP_S) / (END_S - STOP_S);
      G.minutes = Math.max(G.minutes, b.due + FARES.bus.minutes * k);
      rideTalk(k);
    }
    const visible = b.mode !== 'away';
    bus.root.visible = visible;
    if (!visible) return;
    const prev = bus.root.position.clone();
    setOnRoad(bus.root, BUS_ROUTE, Math.max(0, b.s), b.s < 1 ? 1 : Math.min(1, dt * 4));
    const rolled = prev.distanceTo(bus.root.position);
    bus.update(rolled < 5 ? rolled : 0, dt);
  }

  /** Lines spoken during the ride, keyed to where the bus is. */
  function rideTalk(k: number) {
    const once = (id: string, f: () => void) => { if (!said.has(id)) { said.add(id); f(); } };
    if (k > 0.03) once('fields', () => sub('', 'သဇင်ရွာရဲ့ လယ်ကွင်းတွေ ပြတင်းပေါက်ဘေးကနေ ဖြတ်သွားတယ်။', 'Thazin’s own paddies slide past the window.', 4));
    if (k > 0.11) once('nyaungpin', () => sub('', 'ညောင်ပင်ရွာ။ အိမ်ရှေ့မှာ ကလေးတွေ လက်ပြနေတယ်။ စေတီလေးက နေရောင်မှာ ဝင်းနေတယ်။', 'Nyaung Pin village. Children wave from the houses; the little stupa shines in the sun.', 4.5));
    if (k > 0.22) once('forest', () => sub('', 'တောင်ခြေကို ကပ်ပြီး ကားလမ်းက တက်သွားတယ်။ ဘယ်ဘက်မှာ တောင်တန်းကြီး။', 'The road climbs along the foot of the hills. A long range of mountains on the left.', 4.5));
    if (k > 0.36) once('pass', () => sub('', 'တောင်ကြားလမ်းကနေ အောက်ဘက်က လယ်ကွင်းစိမ်းစိမ်းတွေ၊ မြစ်ကို အဝေးက မြင်ရတယ်။', 'From the pass: green paddies below, and the river far off.', 4.5));
    if (k > 0.5) once('kyauktaing', () => sub('', 'ကျောက်တိုင်ရွာ၊ ကန်ဦးရွာ။ လယ်ထဲမှာ ကောက်စိုက်သမတွေ ကုန်းကုန်းလေး။', 'Kyauk Taing, then Kan Oo. Planters bent over in the paddies.', 4.5));
    const s = busState.s;
    if (s > BRIDGE_S0 + 10) once('bridge', () => {
      sub('', 'တံတားပေါ်ကနေ မြစ်ကျယ်ကြီးကို အပေါ်က မြင်ရတယ်။ အဝေးမှာ ကူးတို့လှေလေး။', 'From the bridge the wide river opens below. Far off, the little ferry.', 4);
      sub('ခရီးသည် · A passenger', '“နန်းတော်ကို ပထမဆုံးမြင်ဖူးတာလား။”', '“First time seeing the palace?”', 4.5);
      sub('ကိုယ်တိုင် · You', '“ဟုတ်တယ်။ ဒါပေမဲ့ အရင်ဆုံး ဆန်အိတ်နှစ်အိတ်ကို ဘယ်လိုသယ်ရမလဲ တွေးနေတာ။”', '“Yes. But first I’m thinking how to carry two sacks.”', 5);
      sub('ခရီးသည် · A passenger', '“ဂိတ်အပြင်မှာ ဆိုက်ကားတန်း ရှိတယ်။ အိတ်နှစ်အိတ်လို့ အရင်ပြော။ ရောက်မှ အိတ်ခ ထပ်ပြောရင် ရှုပ်တယ်။”', '“There’s a trishaw line outside the station. Say two sacks first. If he asks a bag fee on arrival, it gets messy.”', 6);
    });
    if (k > 0.8) once('ywathit', () => sub('', 'အရှေ့ကမ်းဘက် ရွာသစ်။ မြို့နီးလာပြီ။ ဆိုင်ကယ်တွေ၊ ကားတွေ များလာတယ်။', 'Ywa Thit on the east bank. Town is near: more motorbikes and cars.', 4));
    if (k > 0.92) once('palace', () => sub('', 'မြို့အဝင်လမ်းက နန်းတော် ပြာသာဒ်ကို တစ်ချက် လှမ်းမြင်ရတယ်။', 'From the town road, a glimpse of the palace spire.', 4));
  }

  function updateFerry(dt: number, time: number) {
    const f = ferryState;
    const prevX = f.x;
    const atVillage = f.mode === 'moored' && f.side === 'village';
    if (f.mine && !atVillage && ['ghat', 'boatLoad', 'boatBoard', 'boatWait'].includes(phase)) {
      // the ferry comes back across to fetch the player
      const left = f.x - FERRY_X.village;
      const want = Math.min(7, Math.sqrt(Math.max(0, 2 * 0.9 * Math.abs(left))));
      f.v += Math.max(-1.8 * dt, Math.min(1.4 * dt, want - f.v));
      f.x -= Math.min(Math.abs(left), f.v * dt);
      f.mode = 'crossing';
      f.side = 'city';
      if (Math.abs(left) < 0.05) { f.mode = 'moored'; f.side = 'village'; f.v = 0; }
    } else if (f.mine) {
      if (f.mode === 'moored' && f.side === 'village' && phase === 'boatWait' && G.minutes >= f.due) {
        f.mode = 'crossing';
        phase = 'crossing';
        timeScale = 1;
        sound.ghatBell(0.6);
        sub('', 'လှေထွက်တာနဲ့ ရွာကလူသံ တဖြည်းဖြည်း ဝေးသွားတယ်။', 'As the boat pulls out, the village voices fade.', 4);
      }
      if (f.mode === 'crossing') {
        const target = FERRY_X.city;
        const left = target - f.x;
        const want = Math.min(7, Math.sqrt(Math.max(0, 2 * 0.9 * left)));
        f.v += Math.max(-1.8 * dt, Math.min(1.4 * dt, want - f.v));
        f.x = Math.min(target, f.x + f.v * dt);
        const k = (f.x - FERRY_X.village) / (FERRY_X.city - FERRY_X.village);
        G.minutes = Math.max(G.minutes, f.due + FARES.ferry.minutes * k);
        const once = (id: string, fn: () => void) => { if (!said.has(id)) { said.add(id); fn(); } };
        if (k > 0.3) once('mid', () => sub('', 'မြစ်လယ်မှာ ရေခွဲသံ၊ လှေအောက်ကို လှိုင်းပုတ်သံ။ အဝေးမှာ ဘတ်စ်ကားဖြတ်တဲ့ တံတား။', 'Mid-river: water parting at the bow, waves slapping the hull. Far downstream, the bridge the buses cross.', 5));
        if (k > 0.55) once('bell', () => {
          sub('လှေဆရာ · The boatman', '“အပြန်လည်း ဒီဆိပ်ကပဲ။ ညနေ ကူးတို့နောက်ဆုံးအခေါက် ထွက်ခါနီးရင် ခေါင်းလောင်းတီးမယ်။”', '“Coming back, it’s this ghat too. Before the last ferry of the evening, I ring the bell.”', 6);
        });
        if (k > 0.8) once('town', () => sub('', 'မြို့ဆိပ်နီးလာတော့ ကုန်သည်တွေ အိတ်ချနေတဲ့အသံ၊ မြို့လမ်းပေါ်က ကားသံ။', 'Near the town ghat: traders dropping sacks, traffic on the street above.', 4));
        if (left < 0.05 && f.v < 0.1) ferryLanded();
      }
    } else {
      // the ferry shuttles on its own while the player is busy elsewhere
      if (f.mode === 'moored') {
        f.idleTimer -= dt;
        if (f.idleTimer <= 0) { f.mode = 'crossing'; f.v = 0; }
      } else {
        const target = f.side === 'village' ? FERRY_X.city : FERRY_X.village;
        const dir = Math.sign(target - f.x);
        const left = Math.abs(target - f.x);
        const want = Math.min(7, Math.sqrt(Math.max(0, 2 * 0.9 * left)));
        f.v += Math.max(-1.8 * dt, Math.min(1.4 * dt, want - f.v));
        f.x += dir * Math.min(left, f.v * dt);
        if (left < 0.05) { f.mode = 'moored'; f.side = f.side === 'village' ? 'city' : 'village'; f.idleTimer = 14; f.v = 0; }
      }
    }
    const flip = f.side === 'city' && f.mode === 'crossing' && (!f.mine || ['ghat', 'boatLoad', 'boatBoard', 'boatWait'].includes(phase)) ? Math.PI : 0;
    const headingGoal = -Math.PI / 2 + flip + (f.mode === 'moored' && f.side === 'city' && !f.mine ? Math.PI : 0);
    ferry.root.rotation.y = lerpAngle(ferry.root.rotation.y, headingGoal, Math.min(1, dt * 0.8));
    const bob = Math.sin(time * 1.3) * 0.05;
    ferry.root.position.set(f.x, -0.35 + bob, 0);
    ferry.root.rotation.z = Math.sin(time * 0.9) * 0.02;
    ferry.update(time, f.mode === 'crossing');
    // the boatman stands on the jetty while the boat waits at the village
    const ashore = f.mine && f.mode === 'moored' && f.side === 'village' && (phase === 'ghat' || phase === 'boatLoad' || phase === 'boatBoard');
    if (ashore && boatman.root.parent !== scene) {
      scene.add(boatman.root);
      boatman.root.position.set(SPOT.boatman.x, world.surface(SPOT.boatman.x, SPOT.boatman.z), SPOT.boatman.z);
      boatman.root.rotation.y = Math.PI / 2;
    } else if (!ashore && boatman.root.parent !== ferry.root) {
      ferry.root.add(boatman.root);
      boatman.root.position.copy(ferry.helm);
      boatman.root.rotation.y = 0;
    }
    void prevX;
  }

  function updateTrishaw(dt: number) {
    for (const r of rickshaws) r.t.seen(Math.hypot(r.t.root.position.x - p.x, r.t.root.position.z - p.z));
    if (!hired) return;
    const t = hired.t;
    if (tState.path && phase === 'trishawRide') {
      const L = pathLength(tState.path);
      tState.v += (3.6 - tState.v) * Math.min(1, dt * 1.5);
      const prev = t.root.position.clone();
      tState.s = Math.min(L, tState.s + tState.v * dt);
      const a = along(tState.path, tState.s);
      t.root.position.set(a.x, groundHeight(a.x, a.z), a.z);
      t.root.rotation.y = lerpAngle(t.root.rotation.y, a.heading, Math.min(1, dt * 4));
      t.update(prev.distanceTo(t.root.position));
      G.minutes += dt * 0.25;
      if (tState.s >= L - 0.01) { tState.v = 0; sound.bikeBell(); trishawArrived(); }
    }
  }

  function updateTraffic(dt: number) {
    const hour = (G.minutes % 1440) / 60;
    drive.update(dt, { hour, lamps: sky.lamps, wet: sky.wet, slip: sky.slip }, [bus.root, roam.coach.root], camera.position, !ride);
    const knock = drive.knock();
    if (knock > 0.35) audio.play('crash', { x: p.x, y: p.y + 0.5, z: p.z });
    else if (knock > 0) sound.thud(knock);
    // whoever did not get out of the way is thrown clear; the vehicle hardly slows
    drive.hired = living.hired;
    drive.hud.taxi(run.scene || run.full || run.alarm ? null : living.taxi);
    const c = drive.striker;
    if (c && phase !== 'end') {
      const n = living.knock(c) + roam.folk.knock(c);
      if (n) {
        sound.thud(1);
        audio.play('curse.fall', { x: c.x, y: p.y + 0.8, z: c.z });
        drive.jar(Math.min(0.6, 0.2 + Math.hypot(c.vx, c.vz) * 0.03));
        drive.riding!.body.v *= 0.86;
      }
    }
  }

  // -----------------------------------------------------------------------
  // Phase checks that follow from where the sacks are

  function settle() {
    if (phase === 'load' && count('cart') === 2 && !carried() && !plan.length && !beats.length) {
      ui.toast('ဆန်အိတ် ၂/၂ တင်ပြီး · Both sacks on the cart', true);
      openRoute();
    }
    if (phase === 'busLoad' && count('bus') === 2 && !carried()) phase = 'busBoard';
    if (phase === 'boatLoad' && count('boat') === 2 && !carried()) phase = 'boatBoard';
    if (phase === 'boatUnload' && count('ground') === 2 && !carried()) {
      phase = 'cityGhat';
      ferryState.mine = false;
      ferryState.idleTimer = 10;
    }
    if (phase === 'trishawLoad' && count('trishaw') === 2 && !carried() && !plan.length && !beats.length) {
      phase = 'trishawSit';
      sound.rope();
      ui.toast('ဆိုက်ကားဆရာက ကြိုးချည်ပေးပြီ · The driver ties the sacks down', true);
    }
    if (phase === 'toScale' && count('scale') === 2 && !carried() && !plan.length && !beats.length) {
      brokerGreet();
    }
  }

  // -----------------------------------------------------------------------
  // Corner map

  const mini = document.querySelector<HTMLCanvasElement>('#minimap')!;
  mini.width = 400;
  mini.height = 400;
  const needle = document.querySelector<HTMLElement>('#mapring i')!;
  /** A place picked on the big map, and the way there by road. */
  let mark: Place | null = null;
  let markWay: P2[] | null = null;
  let markTimer = 0;
  function followMark(dt: number) {
    if (!mark) return;
    const d = dist(p, mark);
    if (d < (mark.r ?? 12)) { ui.toast(`${mark.my} ရောက်ပြီ · You have reached ${mark.en}`, true); mark = markWay = null; return; }
    markTimer -= dt;
    if (markTimer > 0) return;
    markTimer = 1;
    // close by it is straight there; farther off by road
    const way = d > 70 ? findWay(drive.net, p, mark) : null;
    markWay = [{ x: p.x, z: p.z }, ...(way?.line ?? []), { x: mark.x, z: mark.z }];
  }
  /** The way by road to the next step, while it is a good walk or drive off and the player has not asked for another place. */
  let lead: { to: P2; line: P2[] } | null = null;
  let leadFrom: P2 = { x: 0, z: 0 };
  let leadTimer = 0;
  function followGoal(dt: number) {
    if ((leadTimer -= dt) > 0) return;
    leadTimer = 0.5;
    const to = phase === 'roam' && !mark && !auto.on ? storyStep().at : null;
    // close by there is no need of a line
    if (!to || dist(p, to) < (drive.riding ? 25 : 70)) { lead = null; return; }
    if (lead && dist(lead.to, to) < 2 && dist(leadFrom, p) < 4) return;
    leadFrom = { x: p.x, z: p.z };
    const way = findWay(drive.net, { ...leadFrom, ...(drive.riding ? { h: p.heading } : {}) }, to);
    lead = way && { to: { x: to.x, z: to.z }, line: [...way.line, { x: to.x, z: to.z }] };
  }
  /** What both maps draw. A passenger waiting at the kerb never takes the line from a place the player asked for. */
  function mapped() {
    const own = run.route?.() ?? null;
    const way = living.route;
    const s = storyStep();
    const ride = way && { line: way.line, name: way.to.name, sure: way.aboard };
    const led = !own && !way && !mark && !!lead;
    const route = own ?? (way?.aboard ? ride : mark && markWay ? { line: markWay, name: [mark.my, mark.en] as [string, string], sure: true } : ride || (lead && led ? { line: lead.line, name: s.who ?? [s.my, s.en] as [string, string], sure: true } : null));
    // someone the player is being led to has the map to themselves
    const alone = !!s.who && !way && !mark;
    return { s, led, route, near: !!way, dots: [...(alone ? [] : living.dots()), ...run.dots?.() ?? [], ...estate?.dots() ?? []], garage: alone ? [] : drive.owned() };
  }
  const atlas = new Atlas({
    view() {
      const { s, led, route: way, dots, garage } = mapped();
      return {
        player: { x: p.x, z: p.z, heading: p.heading }, goal: s.at ? { x: s.at.x, z: s.at.z, my: s.who?.[0] ?? s.my, en: s.who?.[1] ?? s.en, ...(s.who ? { about: [s.my, s.en] as [string, string] } : {}) } : null, mark, led,
        route: way?.line ?? null, dots, garage,
      };
    },
    guide: guideTo,
    close: () => { atlas.close(); miniTimer = 0; },
  });
  /** Shows the way to a place, or stops. */
  function guideTo(to: Place | null) {
    // the next step is led to anyway, once nothing else is asked for
    const goal = storyStep().at;
    mark = to && goal && phase === 'roam' && !auto.on && dist(to, goal) < 1 ? null : to;
    markWay = null;
    markTimer = leadTimer = 0;
    followMark(0);
    followGoal(0);
  }
  let miniTimer = 0;
  function drawMini(dt: number) {
    followMark(dt);
    followGoal(dt);
    miniTimer -= dt;
    if (miniTimer > 0) return;
    miniTimer = 0.25;
    const road = roadAt(p.x, p.z, p.heading);
    ui.road(road ? [road.my, road.en] : null);
    const step = nextStep();
    const { route: way, near, dots, garage } = mapped();
    drawMap(mini, { player: { x: p.x, z: p.z, heading: p.heading }, marker: step.at ?? null, dots, garage, zoom: near ? 2.4 : 3.2, route: way });
    // the gold pointer on the rim, towards what there is to do
    const d = step.at ? dist(p, step.at) : 0;
    needle.hidden = d < 6;
    if (step.at) needle.style.rotate = `${Math.atan2(step.at.x - p.x, p.z - step.at.z)}rad`;
  }

  // -----------------------------------------------------------------------
  // Start

  /** Off to Mandalay with two sacks, if the hour allows. */
  function toTown() {
    if (!free() || ride || farm.riding || farm.busy) return;
    if (pyiHeld() < PYI_TRIP) { ui.toast(`ဆန် ${myNum(PYI_TRIP)} ပြည် လိုတယ် · You need ${PYI_TRIP} pyi, two sacks`, false); return; }
    const hour = (G.minutes % 1440) / 60;
    if (hour >= 6.5 && hour <= 14) { begin(); return; }
    const wait = ((7.5 - hour + 24) % 24) * 60;
    say({ who: 'ဦးထွန်း · U Tun', my: '“ဒီအချိန် ထွက်ရင် ပွဲရုံပိတ်ချိန်မှ ရောက်မယ်။ မနက် ခုနစ်နာရီခွဲ ထွက်ကြမလား။”', en: '“Leave now and the brokerage will be shut. Shall we start at half past seven in the morning?”', choices: [
      { my: 'မနက်အထိ စောင့်မယ်', en: 'Wait until 07:30', then: () => begin(wait) }, { my: 'နောက်မှ', en: 'Later' }] });
  }

  /** U Tun weighs out two sacks of the player's rice at the mill, and the trip starts. */
  function begin(wait = 0) {
    offVehicle();
    phase = 'end';
    behindFade(() => {
      G.minutes += wait;
      const { bag } = G.player;
      const { load } = G.village.cart;
      const fromBag = Math.min(bag.rice ?? 0, PYI_TRIP);
      bag.rice = (bag.rice ?? 0) - fromBag;
      load.rice = (load.rice ?? 0) - (PYI_TRIP - fromBag);
      if (!bag.rice) delete bag.rice;
      if (!load.rice) delete load.rice;
      G.player.sacksOut = PYI_TRIP;
      for (const s of sacks) s.at = { on: 'mill' };
      env.setPose(millYard.x, millYard.z, -Math.PI / 2);
      intro();
      persist();
    });
  }

  /** Dev: a point in the trip with test sacks. Nothing is saved from here on. */
  function devJump(at: string) {
    if (phase !== 'roam') endTrip();
    G.freeze();
    G.money = Math.max(G.money, 12000);
    beats = [];
    showBeat();
    sampleCup.visible = true;
    if (at === 'bus' || at === 'ferry') {
      for (const s of sacks) s.at = { on: 'cart' };
      phase = 'load';
      chooseRoute(at);
      cartState.s = pathLength(cartState.path!) - 0.5;
    } else if (at === 'broker') {
      route = 'ferry';
      ledger = [{ my: 'ကူးတို့ လှေခ', en: 'Ferry fare', amount: -FARES.ferry.passenger, kind: 'fare' }, { my: 'ကူးတို့ ဆန်အိတ်ခ ×၂', en: 'Ferry sack fee ×2', amount: -FARES.ferry.perSack * 2, kind: 'fare' }];
      G.money -= tripFare('ferry');
      for (const s of sacks) s.at = { on: 'scale' };
      ride = null;
      env.setPose(SPOT.scale.x + 1, SPOT.scale.z + 1.4, Math.PI);
      G.minutes += 50;
      phase = 'toScale';
      cartState.x = SPOT.ghatCartPark.x;
      cartState.z = SPOT.ghatCartPark.z;
    }
  }

  // -----------------------------------------------------------------------

  const placeName = (): { my: string; en: string } => {
    const v = VILLAGES.find((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r + 22);
    if (v) return { my: v.my, en: v.en };
    if (p.x < -40 && !inFarm(p.x, p.z) && Math.hypot(p.x - SPOT.busStop.x, p.z - SPOT.busStop.z) > 40) {
      return groundHeight(p.x, p.z) > 14 ? { my: 'တောင်တန်း', en: 'The Hills' } : { my: 'ရွာစဉ်လမ်း', en: 'The Country Road' };
    }
    if (p.x < -40) return { my: 'သဇင်ရွာ', en: 'Thazin Village' };
    if (p.x > SUNSET.x0 && p.x < SUNSET.x1 && p.z > SUNSET.z0 && p.z < SUNSET.z1) return { my: 'နေဝင်ချိန်ကြည့်စင်', en: 'Sunset Terrace' };
    if (p.x < 45) return { my: 'မြစ်ကျယ်ကြီး', en: 'The Wide River' };
    if (p.x > 1540) return { my: 'ရန်ကင်းတောင်', en: 'Yankin Hill' };
    if (p.x > 1355) return { my: 'ပုသိမ်ကြီး', en: 'Pathein Gyi' };
    if (p.x > 770) return { my: 'ပုသိမ်ကြီး လယ်ကွင်းများ', en: 'The Rice Fields' };
    if (onUbein(p.x, p.z, 1) !== null) return { my: 'ဦးပိန်တံတား', en: 'U Bein Bridge' };
    if (lakeDepth(p.x, p.z) > -0.45) return { my: 'တောင်သမန်အင်း', en: 'Taungthaman Lake' };
    for (const t of Object.values(TEMPLES)) if (Math.abs(p.x - t.x) < t.hx + 6 && Math.abs(p.z - t.z) < t.hz + 6) return { my: t.my, en: t.en };
    if (p.x > 60 && hillHeight(p.x, p.z) > 0.3) return { my: 'မန္တလေးတောင်', en: 'Mandalay Hill' };
    if (p.x > 60 && p.z > 116) return { my: 'အရှေ့ဘက်ကမ်း', en: 'The East Bank' };
    if (p.z > 160) return { my: 'တောင်ဘက်တံတား', en: 'South Bridge' };
    if (Math.max(Math.abs(p.x - SPOT.palace.x), Math.abs(p.z - SPOT.palace.z)) < SPOT.palace.half + 3) return { my: 'နန်းတော်', en: 'Mandalay Palace' };
    if (Math.max(Math.abs(p.x - SPOT.palace.x), Math.abs(p.z - SPOT.palace.z)) < SPOT.palace.outer + 8) return { my: 'နန်းတော်ကျုံး', en: 'The Palace Moat' };
    return { my: 'မန္တလေး', en: 'Mandalay' };
  };

  /** The line under the crosshair: what E would do here. */
  const hintFor = (t: Thing | null) => {
    if (!t) return null;
    const m = t.menu();
    return m.length === 1 ? `E · ${m[0].my} · ${m[0].en} (${t.name()})` : `E · ${t.name()}`;
  };

  const radioName = () => { const on = audio.radio.now; return on && (on.song ? `${on.station.en} · ${on.song.en}` : on.station.en); };

  const soundscape = createSoundscape();
  let gong = 2;
  const facing = v3();
  /** Everything that can be heard from where the player is. */
  const ENGINE_OF: Partial<Record<string, Runner['kind']>> = { moto: 'motorbike', truck: 'truck' };
  let skidWait = 0;
  function hear(dt: number) {
    const aboard = ride?.kind === 'bus' || ride?.kind === 'coach' || drive.riding?.kind === 'car';
    const runners: Runner[] = [];
    const add = (id: string, kind: Runner['kind'], root: THREE.Object3D, speed: number, top: number, riding = false) => {
      if (root.visible) runners.push({ id, kind, x: root.position.x, y: root.position.y + 1, z: root.position.z, speed, top, riding });
    };
    if (busState.mode !== 'away' && busState.mode !== 'terminal') add('bus', 'bus', bus.root, busState.v, 16, ride?.kind === 'bus');
    add('coach', 'bus', roam.coach.root, roam.run.v, 20, ride?.kind === 'coach');
    if (ferryState.mode === 'crossing') add('ferry', 'boat', ferry.root, 5, 9, ride?.kind === 'boat');
    for (const e of drive.engines(6)) runners.push({ id: `car${e.id}`, kind: ENGINE_OF[e.kind] ?? 'car', x: e.x, z: e.z, speed: e.speed, top: 16 });
    for (const r of drive.guests) if (r.kind !== 'trishaw') runners.push({ id: r.id, kind: ENGINE_OF[r.kind] ?? 'car', x: r.body.x, z: r.body.z, speed: Math.abs(r.body.v), top: 28 });
    const own = drive.state;
    if (own && own.kind !== 'trishaw') runners.push({ id: own.id, kind: ENGINE_OF[own.kind] ?? 'car', x: own.x, y: p.y + 0.5, z: own.z, speed: Math.abs(own.speed), top: own.top, riding: true });
    // tyres cry out as the vehicle starts to slide
    const sliding = !!own && own.kind !== 'trishaw' && Math.abs(own.slide) > 1;
    skidWait -= dt;
    if (sliding && skidWait <= 0) { audio.play('skid', { x: own.x, y: p.y, z: own.z }); skidWait = 1.2; }
    if (!aboard) audio.radio.power(false);
    camera.getWorldDirection(facing);
    soundscape.update(dt, {
      x: p.x, y: p.y, z: p.z, yaw: Math.atan2(-facing.x, -facing.z), hour: G.minutes % 1440 / 60, runners,
      mill: phase === 'intro' || phase === 'load' ? 1 : sound.mill,
      boat: ride?.kind === 'boat',
    });
  }

  /** The mood menu is open: the world waits. */
  let paused = false;
  /** Dev: the clock at eight times its speed. */
  let fast = false;
  let uiTimer = 0;
  let hoverAt: { x: number; y: number; cx: number; cy: number } | null = null;
  let hovering = false;

  /** The line at the foot of the screen: what is carried, and what E does here. */
  function prompt(): string | null {
    promptOn = null;
    const c = carried();
    if (c) return `ဆန်အိတ် ${myNum(c.n + 1)} ထမ်းထား · Carrying sack ${c.n + 1}`;
    if (auto.on || run.reaches?.()) return null;
    if (plan.length) return `→ ${planLabel} · WASD ရပ်`;
    if (roam.bike) return 'E · စက်ဘီးပေါ်က ဆင်း · Get off the bicycle';
    if (drive.riding) return null;
    const near = reachable();
    if (where() === 'farm') {
      const own = givesWay(near) ? null : farm.prompt();
      if (own) return farm.driving && cartText(G.village) ? `${own} · ${cartText(G.village)}` : own;
      if (atGate() && !farm.modal && !farm.busy) return gate.open ? 'E · တံခါးပိတ်ရန် / Close gate' : 'E · ဝါးတံခါးဖွင့်ရန် / Open gate';
    }
    promptOn = near;
    return hintFor(near);
  }
  /** What the line is about, when it can hang over it. */
  let promptOn: Thing | null = null;
  function hangPrompt() {
    const c = promptOn?.pos();
    if (!c) { ui.cargoAt(null); return; }
    const q = tmp.set(c.x, c.y + 0.5, c.z).project(camera);
    const x = (q.x + 1) / 2 * window.innerWidth, y = (1 - q.y) / 2 * window.innerHeight;
    // never over the tracker and the bag at the right
    const side = x > window.innerWidth - 520;
    ui.cargoAt(q.z < 1 && x > 170 && x < window.innerWidth - 170 && !(side && ui.bagOpen) ? { x, y: Math.max(side ? 270 : 190, Math.min(window.innerHeight - 150, y)) } : null);
  }

  return {
    get phase() { return phase; },
    get locked() { return asleep || paused || !!run.locked || !!ride || beats.length > 0 || ui.routeOpen || ui.slipOpen || living.journalOpen() || busy() || farm.busy || farm.talking || phase === 'lead' || phase === 'end'; },
    get auto() { return plan.length > 0 || farm.auto; },

    update(dt: number, time: number) {
      // on the move, the clock follows the distance covered (see updateBus / updateFerry)
      const riding = (phase === 'busRide' && busState.mode === 'driving') || phase === 'crossing';
      if (!riding && !farm.holdsClock && !paused) G.pass(dt * timeScale * auto.hurry);
      if (timeScale > 1 && !fast && phase !== 'busWait' && phase !== 'boatWait') timeScale = 1;
      updateCart(dt);
      updateBus(dt);
      updateFerry(dt, time);
      updateTrishaw(dt);
      updateTraffic(dt);
      const news = roam.update(dt, (G.minutes % 1440) / 60, behind(roam.coach.root, dt));
      showroom?.update(dt);
      estate?.update(dt);
      living.update(dt, time, drive.riding?.kind === 'car' ? null : me.leftHand, passing(), sky.rain);
      if (!paused) { run.update?.(dt, time); auto.update(dt); }
      living.deserted = !!run.alarm;
      // the brass gong that goes ahead of the monks
      const monk = living.monks();
      gong = monk ? gong - dt : 2;
      if (monk && gong <= 0) { gong = 12; audio.play('bell.gong', monk); }
      if (news === 'here' && !ride && !asleep) {
        sound.horn(0.6);
        if (roam.coach.root.position.distanceTo(tmp.set(p.x, p.y, p.z)) < 25) boardCoach();
      }
      if (ride?.kind === 'coach') {
        const { from, dest } = roam.run;
        if (from && dest) G.minutes += roam.rideMinutes(from, dest) * roam.run.v * dt / Math.max(1, Math.abs(from.s - dest.s));
        if (news === 'there') leaveCoach();
      }
      if (crossTo && ride?.kind === 'boat' && ferryState.mode === 'moored' && ferryState.side === crossTo) {
        if (crossTo === 'city') leave(SPOT.cityJetty.x0 + 1.2, -0.6, -Math.PI / 2);
        else leave(SPOT.villageJetty.x1 - 1.2, -0.6, Math.PI / 2);
        crossTo = null;
        persist();
      }
      const walked = updatePlan(dt);
      // ride: pinned to the vehicle
      const root = rideRoot();
      if (ride && root) {
        root.updateMatrixWorld();
        const w = root.localToWorld(tmp.copy(ride.local));
        p.x = w.x;
        p.z = w.z;
        p.y = w.y;
        p.heading = root.rotation.y + ride.yaw;
        p.vx = p.vz = 0;
      } else if (phase !== 'lead' && !drive.riding && !farm.driving && !run.lifted) {
        p.y = world.surface(p.x, p.z, p.y);
      }
      if (ride?.sit || roam.bike) me.work = 'sit';
      if (phase === 'free' && inFarm(p.x, p.z)) endTrip(); // walked or drove home
      settle();
      gate.update(dt);
      const yard = Math.hypot(p.x - VILLAGE.x, p.z - VILLAGE.z) < 260;
      world.farmyard.visible = yard;
      farm.update(dt, where(), !yard);
      if (run.pose) me.work = run.pose;
      dust.update(dt, p, run.working || run.dusty || farm.busy ? me.work : 'none', tempo.value);
      if (carried()) me.hold = 'shoulder';
      if (run.hold) me.hold = run.hold;
      // one cart, one pair of oxen and one U Ba Hla: the farm's own, or the trip's
      const trip = tripOn();
      cart.root.visible = trip;
      for (const o of oxen) o.root.visible = trip;
      for (const o of [world.chapterScene.cart, world.chapterScene.bahla, ...world.chapterScene.oxen]) o.root.visible = !trip;
      if (run.alarm) world.chapterScene.bahla.root.visible = false;
      for (const a of world.farmScene.npcs) a.root.visible = !run.alarm;
      placeSacks();
      // far things are hidden: people, parked rides
      for (const r of rickshaws) r.t.root.visible = r.t.root.position.distanceTo(camera.position) < 160;
      parkedBus.root.visible = parkedBus.root.position.distanceTo(camera.position) < 200;
      // NPCs idle
      for (const a of people) {
        a.root.getWorldPosition(tmp);
        const far = tmp.distanceTo(camera.position) > 110;
        a.root.visible = !far && !run.alarm && (a !== bahla || trip);
        if (!far) a.update(dt, 0, 0, false);
      }
      utun.root.rotation.y = lerpAngle(utun.root.rotation.y, Math.atan2(-(p.x - utun.root.position.x), -(p.z - utun.root.position.z)), Math.min(1, dt * 2));
      // subtitles
      if (subs.length) {
        subT += dt;
        ui.subtitle(subs[0]);
        if (subT > subs[0].t && (!voices.speaking || subT > 20)) { subs.shift(); subT = 0; if (!subs.length) ui.subtitle(null); }
      }
      // sound
      hear(dt);
      // HUD
      uiTimer -= dt;
      if (uiTimer <= 0) {
        uiTimer = 0.15;
        const s = nextStep();
        ui.next(s.my, s.en, s.at && dist(p, s.at) > 6 ? farText(dist(p, s.at)) : null);
        ui.top(G.money, G.minutes, G.player.timeWallet);
        ui.bag(G.player.bag, [...run.bag?.() ?? [], ...living.shops.rows()]);
        const pl = placeName();
        ui.place(pl.my, pl.en);
        ui.cargo(prompt());
        ui.ride(ride?.kind === 'coach' ? { sitting: true, moving: roam.run.v > 0.3, getOff: false, radio: radioName() } : ride?.kind === 'bus' ? { sitting: ride.sit, moving: busState.v > 0.3, getOff, radio: radioName() } : null);
        // hover tag follows the mouse
        const t = hoverAt && !ui.menuOpen && !beats.length ? look(hoverAt.x, hoverAt.y) : null;
        hovering = !!t;
        if (t && hoverAt) {
          ui.hover({ x: hoverAt.cx, y: hoverAt.cy, name: t.name, state: t.state });
        } else ui.hover(null);
      }
      hangPrompt();
      drawMini(dt);
      saveTimer += dt;
      if (saveTimer > 10) { saveTimer = 0; persist(); }
      return walked;
    },

    pointer(x: number, y: number, kind: 'down' | 'move', cx = 0, cy = 0) {
      if (kind === 'move') {
        hoverAt = { x, y, cx, cy };
        return hovering;
      }
      if (paused || run.locked || beats.length || ui.routeOpen || ui.slipOpen || busy()) return false;
      if (menuChoices) closeMenu();
      // at work, a click is a push
      if (!farm.modal && !farm.talking && auto.tap()) return true;
      if (!farm.modal && !farm.talking && living.tap(x, y)) return true;
      const t = look(x, y);
      if (!t && run.click?.()) return true;
      t?.open();
      return !!t;
    },

    key(code: string): boolean {
      if (ask.key(code) || showroom?.key(code) || estate?.key(code)) return true;
      if (asleep) {
        if (['KeyK', 'KeyE', 'Enter', 'Space', 'Escape'].includes(code)) wake();
        return true;
      }
      if (farm.talking && ui.speaker !== speaker) {
        if (code === 'KeyE' || code === 'Enter' || code === 'Space') { farm.interact(); return true; }
        return farm.key(code);
      }
      if (!beats.length && !ui.routeOpen && !ui.slipOpen && !busy() && !living.journalOpen() && !farm.modal && !run.locked) {
        if (code === 'KeyO' && (auto.on || (playing.stories !== 'none' && onFoot() && !run.scene && where() === 'farm'))) { if (auto.on) auto.halt(); else auto.start(); return true; }
        if (code === 'Space' && auto.tap()) return true;
        if (auto.on && (code === 'Escape' || /^(Key[WASD]|Arrow(Up|Down))$/.test(code))) { auto.halt(); return code === 'Escape'; }
      }
      if (!beats.length && !ui.routeOpen && !ui.slipOpen && !busy() && !living.journalOpen() && run.key?.(code)) return true;
      if (!beats.length && !ui.routeOpen && !ui.slipOpen && !farm.modal && living.key(code)) return true;
      if (beats.length) {
        const n = Number(code.replace('Digit', ''));
        if (code.startsWith('Digit') && n >= 1) { choose(n - 1, ui.dialogInput); return true; }
        if (code === 'Enter' || code === 'Space') { choose(0, ui.dialogInput); return true; }
        return false;
      }
      if (ui.routeOpen) {
        if (code === 'Digit1') { chooseRoute('bus'); return true; }
        if (code === 'Digit2') { chooseRoute('ferry'); return true; }
        if (code === 'Escape') { ui.route(null); return true; }
        return false;
      }
      if (menuChoices) {
        const n = Number(code.replace('Digit', ''));
        if (code.startsWith('Digit') && n >= 1) { chooseMenu(n - 1); return true; }
        if (code === 'Escape') { closeMenu(); return true; }
      }
      if (where() === 'farm' && !living.journalOpen() && farm.key(code)) return true;
      if (code === 'KeyE') return use();
      if (code === 'KeyK') { sleep(); return true; }
      if (drive.riding && code === 'KeyT') { flipTaxi(); return true; }
      if (drive.riding && code === 'KeyH') { drive.horn(); return true; }
      if (drive.riding && code === 'KeyV') { drive.toggleView(); return true; }
      if (drive.riding?.kind === 'car' && code === 'Digit4') { tuneRadio(); return true; }
      if (ride?.kind === 'bus' || ride?.kind === 'coach') {
        const map: Record<string, string> = { Digit1: 'sit', Digit2: 'stand', Digit3: 'off', Digit4: 'music' };
        if (map[code]) { busPress(map[code]); return true; }
      }
      if (code === 'KeyM' || (atlas.isOpen && code === 'Escape')) {
        if (atlas.isOpen) atlas.close(); else atlas.open();
        miniTimer = 0;
        return true;
      }
      if (plan.length && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape'].includes(code)) { cancelPlan(); return code === 'Escape'; }
      if (me.work === 'sit' && !ride && !drive.riding && !farm.driving && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) { me.work = 'none'; timeScale = 1; }
      return false;
    },

    keyUp(code: string) { farm.keyUp(code); run.keyUp?.(code); },

    /** The farm walks or drives the body itself this frame: to a job, on the ox cart, behind the plough. */
    move(dt: number, input: { forward: number; strafe: number; run: boolean }) {
      if (where() !== 'farm' || beats.length || ui.routeOpen || ui.slipOpen || living.journalOpen()) return false;
      return farm.move(dt, farm.busy || farm.talking ? { forward: 0, strafe: 0, run: false } : input);
    },
    /** Loads slow a walker down. */
    get pace() { return where() === 'away' ? 1 : farm.speedFactor() * living.shops.pace * (run.pace ?? 1); },

    camera(): CameraMode {
      if (inBed) return bedside;
      const looking = showroom?.camera() ?? estate?.camera() ?? living.camera();
      if (looking) return looking;
      if (ride?.kind === 'bus' || ride?.kind === 'coach') {
        me.head.getWorldPosition(tmp);
        const h = rideRoot()!.rotation.y;
        return { kind: 'eye', pos: tmp.clone().add(v3(0, 0.08, 0)), yaw: h + (ride.sit ? 1.15 : 0.2), pitch: ride.sit ? -0.06 : -0.1 };
      }
      if (ride?.kind === 'boat') return { kind: 'follow', lift: 0.5, distance: 7 };
      if (ride?.kind === 'trishaw') return { kind: 'follow', lift: 0.3, distance: 5.5 };
      if (roam.bike) return { kind: 'follow', lift: 0.25, distance: 5.6 };
      if (drive.riding) {
        const v = drive.riding;
        // the driver looks round as the passenger gets out
        if (drive.inside && !living.alighting) return { kind: 'eye', pos: drive.eye!, yaw: v.body.h + (v.kind === 'car' ? INWARD : 0), pitch: v.pitch - 0.07 };
        const fast = Math.min(1, Math.abs(v.body.v) / 20);
        return { kind: 'follow', lift: v.kind === 'car' ? 0.45 : 0.25, distance: (v.kind === 'car' ? 6.6 : 4.8) + fast * 1.8 };
      }
      if (phase === 'lead') return { kind: 'follow', lift: 0.4, distance: 7.5 };
      // stand back and watch the crop come up
      if (auto.hurry > 1) return { kind: 'follow', lift: 1.4, distance: 9.5 };
      const over = where() === 'farm' ? farm.cameraLift() : 0;
      if (over > 0) return { kind: 'follow', lift: over * 2, distance: 4.2 + over * 9 };
      if (farm.driving) return { kind: 'follow', lift: 0.4, distance: 7 };
      return { kind: 'follow' };
    },

    setLook(yaw: number, pitch: number) { lookYaw = yaw; lookPitch = pitch; },
    get look() { return { yaw: lookYaw, pitch: lookPitch }; },
    get rideKind() { return ride?.kind ?? (roam.bike ? 'bike' as const : drive.riding ? 'drive' as const : farm.driving ? 'oxcart' as const : null); },
    /** Pinned to a bus, a boat, a trishaw or the cart. */
    get riding() { return !!ride; },
    get cycling() { return !!roam.bike; },
    /** The vehicle the player is driving, if any, and the rest of src/drive. */
    drive,
    /** How far above the floor the body's root sits: on a saddle or a bench. */
    get seat() { return roam.bike ? SADDLE : me.work === 'sit' && !ride && !farm.driving ? 0.4 : 0; },
    /** Someone is standing there (never traps a player already too close). */
    inTheWay: (x: number, z: number) => (roam.folk.blocked(x, z) && !roam.folk.blocked(p.x, p.z)) || (drive.blocks(x, z) && !drive.blocks(p.x, p.z)),
    /** What the new player's guide (src/guide) watches. */
    get seen() {
      const talking = beats.length > 0 || farm.talking;
      return {
        goal: nextStep(), mapOpen: atlas.isOpen, journalOpen: living.journalOpen(),
        engaged: talking || farm.busy || farm.modal || !!run.working || !!menuChoices || plan.length > 0 || farm.auto,
        away: !talking && (asleep || !!run.alarm || !!run.scene || !!run.locked || !!ride || busy() || ui.routeOpen || ui.slipOpen || auto.on),
      };
    },
    /** The way there on foot, round houses and fences; null when it is too far to say. */
    wayTo: (at: P2) => footpath(p, at, (x, z) => world.walkable(x, z, p.y) && world.walkable(x + 0.3, z, p.y) && world.walkable(x - 0.3, z, p.y)),
    persist,
    sleep,
    wake,
    get asleep() { return asleep; },
    /** How the body lies while in bed, or null. */
    get bed() { return inBed ? bed : null; },
    get farm() { return farm; },
    get sway() { return run.sway ?? 0; },
    get lite() { return !!run.lite; },
    get shooter() { return paused ? null : run.shooter ?? null; },
    view: (c: THREE.PerspectiveCamera) => run.view?.(c),
    /** Holds the clock, the mood and the player still. */
    pause(on: boolean) { paused = on || asleep; },
    devJump,
    setFast(on: boolean) { fast = on; timeScale = on ? 8 : 1; },

    debug: {
      get phase() { return phase; },
      get sacks() { return sacks.map((s) => s.at.on); },
      get money() { return G.money; },
      get minutes() { return G.minutes; },
      get bus() { return { ...busState }; },
      get ferry() { return { ...ferryState }; },
      get ledger() { return ledger; },
      get plan() { return plan.map((s) => s.label); },
      get beats() { return beats.map((b) => b.my); },
      get menu() { return menuChoices?.map((c) => c.my) ?? null; },
      get where() { return where(); },
      farm: farm.debug,
      gate,
      toTown,
      things: () => things.map((t) => ({ id: t.id, pos: t.pos(), name: t.name(), state: t.state(), menu: t.menu().map((m) => `${m.ok ? '' : '✗'}${m.my}`) })),
      act(id: string, i = 0) { const t = things.find((x) => x.id === id); const m = t?.menu() ?? []; const c = m[i]; if (c?.ok) c.go?.(); return m.map((x) => x.my); },
      choose,
      get choices() { return beats[0]?.choices?.map((c) => `${c.disabled ? '✗' : ''}${c.en}`) ?? []; },
      skip(m: number) { G.pass(m); },
      get living() { return living; },
      get mood() { return run.debug; },
      get showroom() { return showroom; },
      get estate() { return estate; },
      auto,
      get roam() { return roam; },
      drive,
      get prompt() { return prompt(); },
      get step() { return nextStep(); },
      get mapped() { return mapped(); },
      use,
      ride: () => ride && { kind: ride.kind, sit: ride.sit },
      busPress,
      openRoute,
      chooseRoute,
    },
  };
}

export type Chapter = ReturnType<typeof createChapter>;
