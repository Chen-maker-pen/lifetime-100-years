import * as THREE from 'three';
import type { TalkChoice, TalkLine } from '../open/people';
import { BRIDGE, F, RIVER, SPOT, VILLAGES, type P2 } from '../trip/layout';
import { TAXI_PLACES } from '../drive/places';
import type { Way } from '../drive/route';
import { dress, REACH, type Extra } from './crowd';
import type { RingGame } from './games';
import type { JournalRow } from './journal';
import { ks, opt, type Ctx, type Say, type T2 } from './missions';
import type { Ground, Still } from './streets';

// Things to do that belong to no story and can be done again: beating gold
// leaf, keeping a cane ball in the air, fishing, carrying passengers, racing
// Ko Zaw's clock over the bridge, and lighting a lamp at a pagoda.

export interface Vehicle { kind: 'moto' | 'trishaw' | 'car'; speed: number; h: number; }

export interface ActivityHost {
  scene: THREE.Scene;
  ground: Ground;
  p: { x: number; y: number; z: number; heading?: number };
  ctx: Ctx;
  game: RingGame;
  hour(): number;
  day(): number;
  pass(minutes: number): void;
  free(): boolean;
  clear(at: P2): P2;
  vehicle(): Vehicle | null;
  /** The way by road, for someone facing `h`. */
  way(from: P2 & { h?: number }, to: P2): Way | null;
  /** Opens a conversation. */
  say(line: TalkLine): void;
  sound(name: 'gold' | 'kick' | 'splash' | 'bell' | 'door', at?: { x: number; y: number; z: number }): void;
  shout(at: () => { x: number; y: number; z: number } | null, text: T2, who?: string): void;
  /** A festival has the first green, Thazin's, to itself. */
  taken(): boolean;
}

interface Thing { id: string; r: number; pos(): THREE.Vector3 | null; name(): string; state(): string; menu(): { my: string; en: string; ok: boolean; reason?: string; go?: () => void }[]; }

type Id = 'gold' | 'chinlone' | 'fish' | 'fares' | 'run' | 'lamp';

const hm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dist = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);
/** A stranger's voice: they have no name, but the same one keeps the same voice. */
const voiceOf = (w: { body: string; scale: number }) => `${w.body}#${Math.round(w.scale * 1000)}`;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

const HOURS: Partial<Record<Id, [number, number]>> = { gold: [7.5, 17], chinlone: [15, 18.5], lamp: [17.5, 21.5] };
const INFO: Record<Id, { title: T2; where: T2 }> = {
  gold: { title: ['ရွှေဆိုင်းခတ်', 'Beat gold leaf'], where: ['မန္တလေး ရွှေဆိုင်းတန်း', 'gold beaters’ street, Mandalay'] },
  chinlone: { title: ['ခြင်းလုံးခတ်', 'Play chinlone'], where: ['ရွာတိုင်းရဲ့ စေတီရင်ပြင်', 'on every village green'] },
  fish: { title: ['ငါးမျှား', 'Go fishing'], where: ['သဇင်ဆိပ်နဲ့ မြို့ဆိပ်ကမ်း', 'the jetties on both banks'] },
  fares: { title: ['Taxi မောင်း', 'Drive a taxi'], where: ['မန္တလေးမြို့ထဲ ကား၊ ဆိုင်ကယ်၊ ဆိုက်ကားနဲ့ (မောင်းရင်း T နှိပ်ပြီး Taxi ဖွင့်)', 'in Mandalay, by car, motorbike or trishaw (press T at the wheel)'] },
  run: { title: ['တံတားအသွားအပြန်', 'The bridge run'], where: ['ရွာသစ်က ကိုဇော်ဆီမှာ', 'ask Ko Zaw in Ywa Thit'] },
  lamp: { title: ['ဆီမီးပူဇော်', 'Offer a lamp'], where: ['ရွာတိုင်းရဲ့ စေတီ', 'at any village pagoda'] },
};

/** Seconds that beat Ko Zaw's own time over the bridge and back. */
const RUN_TARGET = 85;
const FISH: { name: T2; from: number; to: number; price: number }[] = [
  { name: ['ငါးခုံးမ', 'river barb'], from: 0.2, to: 0.6, price: 2500 },
  { name: ['ငါးခူ', 'walking catfish'], from: 0.4, to: 1.4, price: 2600 },
  { name: ['ငါးရံ့', 'snakehead'], from: 0.5, to: 2.2, price: 3000 },
  { name: ['ငါးမြစ်ချင်း', 'rohu'], from: 1.2, to: 4.8, price: 2800 },
];

export function createActivities(host: ActivityHost) {
  const { scene, ground, p, ctx, game } = host;
  const f = () => ctx.s.flags;
  const open = (id: Id) => { const o = HOURS[id]; const h = host.hour(); return !o || (h >= o[0] && h < o[1]); };
  const hours = (id: Id) => { const o = HOURS[id]; return o ? `${hm(o[0])}–${hm(o[1])}` : ''; };
  const closed = (id: Id) => `${hours(id)} မှာ လာပါ · Come between ${hours(id)}`;
  const face = (at: P2) => { if (p.heading !== undefined) p.heading = Math.atan2(-(at.x - p.x), -(at.z - p.z)); };
  /** What the player's body is doing while a game is on. */
  let pose: 'hammer' | 'hand' | null = null;
  let stand: P2 | null = null;

  // ----- Gold leaf
  const bench = host.clear({ x: 156.6, z: -28.2 });
  {
    const g = new THREE.Group();
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.5, 10), new THREE.MeshStandardMaterial({ color: '#77716a', roughness: 0.9 }));
    stone.position.y = 0.25;
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.24), new THREE.MeshStandardMaterial({ color: '#b98a4a', roughness: 0.8 }));
    pack.position.y = 0.54;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.012, 0.17), new THREE.MeshStandardMaterial({ color: '#ffcf4a', roughness: 0.25, metalness: 0.9 }));
    leaf.position.y = 0.585;
    for (const m of [stone, pack]) m.castShadow = true;
    g.add(stone, pack, leaf);
    g.position.set(bench.x, ground.surface(bench.x, bench.z), bench.z);
    scene.add(g);
  }
  /** Sixteen blows; `then` gives the score. */
  function beatGold(then: (score: number) => void) {
    pose = 'hammer';
    // on the street side of the stone, clear of the wall
    stand = { x: bench.x - 0.95, z: bench.z };
    p.x = stand.x;
    p.z = stand.z;
    face(bench);
    game.start({
      title: ['ရွှေဆိုင်းခတ်', 'Beating gold leaf'],
      how: ['အဝိုင်း ထပ်သွားချိန် Space နှိပ်ပါ', 'Strike with Space, E or a click as the rings meet'],
      gap: (i) => (i < 16 ? 0.95 - Math.min(8, i) * 0.02 : null), lead: 0.85, window: 0.17,
      onNote: (_i, q) => { if (q) host.sound('gold', { x: bench.x, y: p.y + 0.6, z: bench.z }); },
      onEnd: (r) => { pose = stand = null; then(r.quit ? r.score * r.notes / 16 : r.score); },
    });
  }
  function workGold() {
    beatGold((score) => {
      if (score < 0.05) return;
      const pay = Math.round((1500 + score * 5500) / 100) * 100;
      f().goldBest = Math.max(f().goldBest ?? 0, Math.round(score * 100));
      ctx.earn(pay, ['ရွှေဆိုင်းခတ်ခ', 'An hour at the gold bench']);
      ctx.keep();
      host.pass(60);
    });
  }

  // ----- Chinlone: a ring of players on every green, late in the afternoon
  const greens: P2[] = [F(33, 127), ...VILLAGES.map((v) => ({ x: v.gate.x + v.n.x * (v.r + 12) - v.t.x * 9, z: v.gate.z + v.n.z * (v.r + 12) - v.t.z * 9 }))];
  const stills: Still[] = [];
  const circle = (g: P2, i: number): P2 => ({ x: g.x + Math.cos(i * 1.25 + 0.9) * 2, z: g.z + Math.sin(i * 1.25 + 0.9) * 2 });
  for (const g of greens) for (let i = 0; i < 4; i++) {
    const at = circle(g, i);
    stills.push({ ...at, heading: Math.atan2(-(g.x - at.x), -(g.z - at.z)), hat: false, where: 'village', level: (h) => (!(g === greens[0] && host.taken()) && h >= HOURS.chinlone![0] && h < HOURS.chinlone![1] ? 1 : 0) });
  }
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.065, 1), new THREE.MeshStandardMaterial({ color: '#d9b36a', roughness: 0.8, flatShading: true }));
  ball.castShadow = true;
  ball.visible = false;
  scene.add(ball);
  let green: P2 | null = null;
  let playing = false;
  let idle = 0;
  function chinlone(g: P2) {
    playing = true;
    stand = { x: circle(g, 4).x, z: circle(g, 4).z };
    pose = null;
    game.start({
      title: ['ခြင်းလုံး', 'Chinlone'],
      how: ['ခြင်းလုံး ကျလာချိန် Space နှိပ်ပါ။ ပြိုင်ဘက် မရှိဘူး၊ မကျစေနဲ့ရုံပဲ', 'Kick with Space, E or a click as it comes down. No one wins; just keep it up'],
      gap: (i) => (i < 60 ? Math.max(0.62, 1.5 - i * 0.03) + (i * 7 % 3) * 0.1 : null), lead: 0.8, window: 0.15, misses: 3,
      onNote: (i, q) => {
        if (q) host.sound('kick', { x: p.x, y: p.y + 0.6, z: p.z });
        if (q && i && i % 10 === 0) host.shout(() => ({ x: g.x, y: p.y + 2.4, z: g.z }), ['ဟေး! ကောင်းတယ်ကွ!', 'Hey! Beautiful!'], 'man#7');
      },
      onEnd: (r) => {
        playing = false;
        stand = null;
        const best = f().chinBest ?? 0;
        if (r.hits > best) f().chinBest = r.hits;
        ctx.toast([`${r.hits} ချက်${r.hits > best ? ' · စံချိန်သစ်!' : ''}`, `${r.hits} kicks${r.hits > best ? ', your best yet' : ` (best ${best})`}`]);
        if (r.hits >= 12 && f().chinDay !== host.day()) { f().chinDay = host.day(); ctx.goodwill(2); }
        ctx.keep();
        if (r.notes > 4) host.pass(20);
      },
    });
  }

  // ----- Fishing
  const banks = [
    { at: { x: SPOT.villageJetty.x1 - 2.2, z: SPOT.villageJetty.z - 0.7 }, to: { x: SPOT.villageJetty.x1 - 2.2, z: SPOT.villageJetty.z - 5.5 } },
    { at: { x: SPOT.cityJetty.x0 + 3, z: SPOT.cityJetty.z - 0.7 }, to: { x: SPOT.cityJetty.x0 + 3, z: SPOT.cityJetty.z - 5.5 } },
  ];
  const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.LineBasicMaterial({ color: '#d8c79a' }));
  line.frustumCulled = false;
  line.visible = false;
  const float = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: '#c8361f', roughness: 0.5 }));
  float.visible = false;
  scene.add(line, float);
  let bank: typeof banks[number] | null = null;
  function cast(b: typeof banks[number]) {
    bank = b;
    stand = b.at;
    pose = 'hand';
    face(b.to);
    host.sound('splash', { x: b.to.x, y: RIVER.water, z: b.to.z });
    const wait = 2.5 + Math.random() * 4.5;
    game.start({
      title: ['ငါးမျှား', 'Fishing'],
      how: ['ဖော့ မြုပ်သွားချိန် Space နဲ့ ဆွဲ၊ ပြီးရင် သုံးချက် ထပ်ဆွဲ', 'Pull with Space, E or a click when the float dips, then three times more'],
      gap: (i) => (i === 0 ? wait : i < 4 ? 0.8 + Math.random() * 0.5 : null), lead: 0.55, window: 0.2, misses: 1,
      onNote: () => host.sound('splash', { x: b.to.x, y: RIVER.water, z: b.to.z }),
      onEnd: (r) => {
        bank = null;
        stand = pose = null;
        if (r.quit) return;
        if (r.hits < 4) { ctx.toast(['လွတ်သွားပြီ', 'It got away'], false); return; }
        const kind = FISH[Math.floor(Math.random() * FISH.length)];
        const kg = kind.from + (kind.to - kind.from) * Math.random() ** 1.6 * (0.5 + r.score * 0.5);
        const worth = Math.round(kg * kind.price / 100) * 100;
        f().fish = (f().fish ?? 0) + 1;
        f().fishWorth = (f().fishWorth ?? 0) + worth;
        const grams = Math.round(kg * 1000);
        const best = grams > (f().fishBest ?? 0);
        if (best) f().fishBest = grams;
        ctx.toast([`${kind.name[0]} ${kg.toFixed(1)} ကီလို${best ? ' · အကြီးဆုံး!' : ''}`, `${kind.name[1]}, ${kg.toFixed(1)} kg${best ? ', your biggest' : ''}. ${f().fish} to sell at a tea stall`]);
        ctx.keep();
      },
    });
  }

  // ----- Passengers
  // The place they name, the price, and yes or no; then the way there is drawn
  // on the map until they are set down.
  const corners = TAXI_PLACES.map(({ at, name }) => ({ at: host.clear(at), name }));
  interface Fare {
    who: Extra; from: typeof corners[number]; to: typeof corners[number];
    /** Waiting at the kerb, asking through the window, or aboard. */
    is: 'waiting' | 'asking' | 'aboard';
    pay: number; far: number; t: number; quick: number; still: number; lost: number;
    way: Way | null; look: number;
    /** Seconds since they were told to get in, until they are in; then null. */
    boarding: number | null;
  }
  /** Someone set down: they stand at the door, pay, and walk off to where they were going. */
  interface Leaver { who: Extra; t: number; paid: boolean; pay: number; tip: number; steps: P2[]; }
  let leaver: Leaver | null = null;
  /** Outside the rear door on this side (-1 left, 1 right). */
  const doorAt = (v: Vehicle, side: number): P2 => {
    const lx = side * (v.kind === 'car' ? 1.3 : 0.95);
    const lz = 0.45;
    return { x: p.x + lx * Math.cos(v.h) + lz * Math.sin(v.h), z: p.z - lx * Math.sin(v.h) + lz * Math.cos(v.h) };
  };
  /** The side a place is on, unless there is no room to stand there. */
  function sideOf(v: Vehicle, at: P2) {
    const side = (at.x - p.x) * Math.cos(v.h) - (at.z - p.z) * Math.sin(v.h) >= 0 ? 1 : -1;
    const room = (k: number) => { const q = doorAt(v, k); return ground.walkable(q.x, q.z, p.y); };
    return !room(side) && room(-side) ? -side : side;
  }
  /** On foot towards a point; true once there or if something is in the way. */
  function tread(who: Extra, to: P2, pace: number, dt: number, always = false) {
    const left = dist(to, who);
    if (left < 0.08) { who.stride = 0; return true; }
    const go = Math.min(left, pace * dt);
    const x = who.x + (to.x - who.x) / left * go;
    const z = who.z + (to.z - who.z) / left * go;
    if (!always && !ground.walkable(x, z, who.y)) { who.stride = 0; return true; }
    const want = Math.atan2(-(to.x - who.x), -(to.z - who.z));
    who.heading += Math.atan2(Math.sin(want - who.heading), Math.cos(want - who.heading)) * Math.min(1, dt * 9);
    who.x = x;
    who.z = z;
    who.y = ground.surface(x, z, who.y);
    who.stride = Math.min(1, pace / 1.2);
    who.phase += go * Math.PI / (2 * REACH);
    return false;
  }
  function settleUp(x: Leaver) {
    if (x.paid) return;
    x.paid = true;
    f().fares = (f().fares ?? 0) + 1;
    f().fareSum = (f().fareSum ?? 0) + x.pay + x.tip;
    ctx.earn(x.pay + x.tip, x.tip ? ['ခရီးသည်ခ၊ မြန်လို့ မုန့်ဖိုးပါ', 'Fare, with a tip for a quick ride'] : ['ခရီးသည်ခ', 'Fare'], { x: x.who.x, y: x.who.y + 1.2, z: x.who.z });
    if (f().fares % 5 === 0) ctx.goodwill(1);
    ctx.keep();
  }
  function alight(dt: number) {
    const x = leaver;
    if (!x) return;
    x.t += dt;
    const w = x.who;
    if (w.fall) return;
    if (x.t < 0.6) return;
    if (!x.paid) {
      host.shout(() => ({ x: w.x, y: w.y + 1.9, z: w.z }), x.tip ? [`ကျေးဇူးပဲ! ${ks(x.pay + x.tip)}၊ မုန့်ဖိုးပါတယ်။`, `Thank you! ${ks(x.pay + x.tip)}, with a tip.`] : [`ကျေးဇူးပါ။ ${ks(x.pay)} ပါ။`, `Thank you. Here’s ${ks(x.pay)}.`], voiceOf(x.who));
      settleUp(x);
    }
    if (x.t < 2) return;
    if (x.steps.length) { if (tread(w, x.steps[0], 1.3, dt)) x.steps.shift(); } else w.stride = 0;
    if (dist(w, p) > 40 || (x.t > 14 && dist(w, p) > 18)) leaver = null;
  }
  let fare: Fare | null = null;
  let nextFare = 2;
  /** Nobody asks for a ride until the driver has said they are carrying passengers. */
  let taxi = false;
  const rate = { trishaw: 13, moto: 9, car: 12 };
  const pace = { trishaw: 3, moto: 6, car: 6 };
  const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  const km = (m: number) => (m >= 950 ? [`${(m / 1000).toFixed(1)} ကီလိုမီတာ`, `${(m / 1000).toFixed(1)} km`] : [`${Math.round(m / 10) * 10} မီတာ`, `${Math.round(m / 10) * 10} m`]);
  function hailFare(v: Vehicle) {
    // near by road as well: one just over the wall may be a long way round
    const from = pick(corners.filter((c) => { const d = dist(c.at, p); return d > 18 && d < 130 && (host.way({ x: p.x, z: p.z, h: v.h }, c.at)?.length ?? Infinity) < 260; }));
    if (!from) return;
    // nobody asks to be pedalled up the hill
    const trips = corners.filter((c) => dist(c.at, from.at) > 60).map((to) => ({ to, far: host.way(from.at, to.at)?.length ?? 0 }))
      .filter((q) => q.far > 0 && (v.kind !== 'trishaw' || q.far < 500));
    const trip = pick(trips);
    if (!trip) return;
    const { to, far } = trip;
    const who = dress(Math.floor(Math.random() * 9999), { x: from.at.x, z: from.at.z, y: ground.surface(from.at.x, from.at.z) });
    fare = { who, from, to, is: 'waiting', far, pay: Math.round((900 + far * rate[v.kind]) / 100) * 100, t: 0, quick: 14 + far / pace[v.kind], still: 0, lost: 0, way: null, look: 0, boarding: null };
  }
  function ask(x: Fare) {
    x.is = 'asking';
    const far = km(x.far);
    host.say({
      who: 'ခရီးသည် · A passenger', voice: voiceOf(x.who),
      my: `“${x.to.name[0]}ကို သွားချင်လို့ပါ။ လိုက်ပို့ပေးမလား။”\n${far[0]} · ${ks(x.pay)}`,
      en: `“I’d like to go to ${x.to.name[1]}. Will you take me?”\n${far[1]} · ${ks(x.pay)}, and a tip if you are quick`,
      choices: [
        opt('လက်ခံမယ်။ တက်ပါ။', 'Yes, get in.', () => {
          if (fare !== x) return null;
          x.is = 'aboard';
          x.boarding = 0;
          x.look = 0;
          ctx.toast([`မြေပုံမှာ လမ်းညွှန်မျဉ်းအတိုင်း ${x.to.name[0]}ကို မောင်းပါ (M မြေပုံကြီး)`, `Follow the line on the map to ${x.to.name[1]} (M: big map)`]);
          return null;
        }),
        opt('မအားလို့ပါ။', 'Sorry, not this time.', () => {
          if (fare === x) { fare = null; nextFare = 15; }
          return null;
        }),
      ],
    });
  }
  function fares(dt: number) {
    const v = host.vehicle();
    alight(dt);
    if (!fare) {
      nextFare -= dt;
      if (taxi && v && nextFare <= 0 && host.free() && !run) { nextFare = 6; hailFare(v); }
      return;
    }
    const x = fare;
    if (!v || !host.free()) {
      x.lost += dt;
      if (x.is === 'aboard') { x.boarding = null; if (x.who.y < p.y - 20) x.who.y = p.y - 50; }
      if (x.is === 'aboard' && x.lost > 14) {
        const at = host.clear({ x: x.who.x, z: x.who.z });
        Object.assign(x.who, { ...at, y: ground.surface(at.x, at.z), sit: false });
        leaver = { who: x.who, t: 0.6, paid: true, pay: 0, tip: 0, steps: [x.to.at] };
        host.shout(() => ({ x: x.who.x, y: x.who.y + 1.9, z: x.who.z }), ['ကျွန်တော် လမ်းလျှောက်တော့မယ်။', 'I’ll walk, then.'], voiceOf(x.who)); fare = null; nextFare = 12; }
      else if (x.is !== 'aboard' && x.lost > 4) { fare = null; nextFare = 3; }
      return;
    }
    x.lost = 0;
    const aboard = x.is === 'aboard';
    const goal = aboard ? x.to.at : x.from.at;
    // they give up only once the driver has clearly gone elsewhere
    if (!aboard && dist(goal, p) > 190 && (x.way?.length ?? Infinity) > 380) { fare = null; return; }
    // looked up afresh as they drive, so a missed turn only bends the line
    x.look -= dt;
    if (x.look <= 0) { x.look = 0.5; x.way = host.way({ x: p.x, z: p.z, h: v.h }, goal); }
    if (aboard) {
      x.t += dt;
      if (x.boarding !== null && !x.who.fall) {
        // round to the door and in; whoever drives off at once has them aboard already
        x.boarding += dt;
        const door = doorAt(v, sideOf(v, x.who));
        if (tread(x.who, door, 2.8, dt, true) || Math.abs(v.speed) > 1.2 || x.boarding > 6) {
          x.boarding = null;
          x.who.stride = 0;
          x.who.fall = null;
          host.sound('door', { x: door.x, y: p.y + 0.8, z: door.z });
        }
        return;
      }
      // on the pillion, in the sidecar, or out of sight in the car
      const [ox, oy, oz] = v.kind === 'trishaw' ? [0.95, 0.2, 0.1] : v.kind === 'moto' ? [0, 0.42, 0.62] : [0, -50, 0];
      const c = Math.cos(v.h);
      const n = Math.sin(v.h);
      Object.assign(x.who, { x: p.x + ox * c + oz * n, z: p.z - ox * n + oz * c, y: p.y + oy, heading: v.h, sit: true });
    } else if (!x.who.fall) x.who.heading = Math.atan2(-(p.x - x.who.x), -(p.z - x.who.z));
    if (x.is === 'asking') return;
    // at the door, or on the road as near to it as a road goes
    const d = Math.min(dist(goal, p), x.way ? dist(x.way.stop, p) : Infinity);
    x.still = d < 8.5 && Math.abs(v.speed) < 0.9 ? x.still + dt : 0;
    if (x.still < 0.5) return;
    x.still = 0;
    if (!aboard) { ask(x); return; }
    const tip = x.t < x.quick ? Math.round(x.pay * 0.3 / 100) * 100 : 0;
    // out at the kerb, on the side they are going to
    const side = sideOf(v, x.to.at);
    const door = doorAt(v, side);
    const out = { x: door.x + (door.x - p.x) * 0.9, z: door.z + (door.z - p.z) * 0.9 };
    Object.assign(x.who, { ...door, y: ground.surface(door.x, door.z, p.y), sit: false, stride: 0, heading: v.h + side * Math.PI / 2 });
    if (leaver) settleUp(leaver);
    leaver = { who: x.who, t: 0, paid: false, pay: x.pay, tip, steps: [out, x.to.at] };
    host.sound('door', { x: door.x, y: p.y + 0.8, z: door.z });
    fare = null;
    nextFare = 5;
  }
  const TURNS: Record<NonNullable<Way['turn']>['to'], T2> = { left: ['↰ ဘယ်ကွေ့', 'turn left'], right: ['↱ ညာကွေ့', 'turn right'], back: ['↶ ပြန်လှည့်', 'turn round'] };
  function fareFace(x: Fare) {
    if (x.is !== 'aboard') {
      clockFace(`${Math.round(x.way?.length ?? dist(x.from.at, p))} m`, `${x.from.name[0]}မှာ ခရီးသည် စောင့်နေတယ်`, `A passenger is waiting at ${x.from.name[1]}: pull up beside them`);
      return;
    }
    const left = km(x.way?.length ?? dist(x.to.at, p));
    const turn = x.way?.turn;
    const then = turn ? TURNS[turn.to] : ['↑ တည့်တည့်', 'straight on'];
    const at = turn && turn.in > 5 ? ` ${Math.round(turn.in / 5) * 5} m` : '';
    clockFace(`${then[0]}${at}`, `${x.to.name[0]}ကို · ${left[0]} ကျန် · ${ks(x.pay)}`, `To ${x.to.name[1]}, ${left[1]} left: ${then[1]}${at && ` in${at}`}${x.t < x.quick ? ` · tip if there in ${Math.ceil(x.quick - x.t)} s` : ''}`);
  }

  // ----- The bridge run
  const yt = VILLAGES.find((v) => v.id === 'ywathit')!;
  const ko = VILLAGES.find((v) => v.id === 'kanoo')!;
  const half = { x: (BRIDGE.x0 + BRIDGE.x1) / 2, z: BRIDGE.z };
  const gates: P2[] = [half, ko.gate, half, yt.gate];
  let run: { i: number; t: number; off: number } | null = null;
  function race(dt: number) {
    if (!run) return;
    const v = host.vehicle();
    // the clock starts when they pull away
    if (run.t > 0 || (v && Math.abs(v.speed) > 1)) run.t += dt;
    run.off = v ? 0 : run.off + dt;
    if (run.off > 40 || run.t > 400) { run = null; ctx.toast(['ပြိုင်ပွဲ ရပ်လိုက်ပြီ', 'The run is off'], false); return; }
    if (dist(gates[run.i], p) > 11) return;
    host.sound('bell');
    if (++run.i < gates.length) return;
    const t = run.t;
    run = null;
    const best = f().runBest ?? 0;
    if (!best || t < best) f().runBest = Math.round(t * 10) / 10;
    const won = t <= RUN_TARGET;
    ctx.toast([`${clock(t)}${won ? ' · ကိုဇော်ထက် မြန်တယ်!' : ''}`, `${clock(t)}. ${won ? 'Faster than Ko Zaw!' : `Ko Zaw’s time is ${clock(RUN_TARGET)}`}`], won);
    if (won && !f().runWon) { f().runWon = 1; ctx.earn(15000, ['ကိုဇော်ရဲ့ လောင်းကြေး', 'Ko Zaw pays up']); ctx.goodwill(2); }
    ctx.keep();
  }

  const hud = document.createElement('div');
  hud.className = 'runclock';
  hud.hidden = true;
  hud.innerHTML = '<b></b><span></span><small></small>';
  document.body.append(hud);
  function clockFace(top: string, my: string, en: string) {
    hud.hidden = false;
    [top, my, en].forEach((t, i) => { if (hud.children[i].textContent !== t) hud.children[i].textContent = t; });
  }

  // ----- Lamps at the pagodas
  const shrines: P2[] = [F(32, 135.2), ...VILLAGES.map((v) => ({ x: v.pagoda.x - v.n.x * 4.6, z: v.pagoda.z - v.n.z * 4.6 }))];

  const nearest = <T,>(list: T[], at: (t: T) => P2) => list.reduce((a, b) => (dist(at(b), p) < dist(at(a), p) ? b : a));
  const within = <T,>(list: T[], at: (t: T) => P2, r = 40) => { const n = nearest(list, at); return dist(at(n), p) < r ? n : null; };
  const busy = () => game.on || !host.free();

  const things: Thing[] = [
    { id: 'gold', r: 0.8, pos: () => v3(bench.x, ground.surface(bench.x, bench.z) + 0.7, bench.z), name: () => 'ရွှေဆိုင်းခတ်ခုံ · Gold beater’s stone', state: () => `${hours('gold')} · တစ်နာရီ ${ks(7000)} အထိ · up to ${ks(7000)} an hour`,
      menu: () => (busy() ? [] : [{ my: 'တစ်နာရီ ရွှေခတ်မယ်', en: 'Beat gold for an hour', ok: open('gold'), reason: closed('gold'), go: workGold }]) },
    { id: 'chinlone', r: 1.2, pos: () => { const g = within(greens, (q) => q); return g && open('chinlone') && !playing && !(g === greens[0] && host.taken()) ? v3(g.x, ground.surface(g.x, g.z) + 1, g.z) : null; }, name: () => 'ခြင်းလုံးဝိုင်း · Chinlone circle', state: () => `${hours('chinlone')}${f().chinBest ? ` · စံချိန် · best ${f().chinBest}` : ''}`,
      menu: () => { const g = within(greens, (q) => q); return busy() || !g ? [] : [{ my: 'ဝိုင်းထဲ ဝင်ကစားမယ်', en: 'Join the circle', ok: open('chinlone'), reason: closed('chinlone'), go: () => chinlone(g) }]; } },
    { id: 'fish', r: 0.9, pos: () => { const b = within(banks, (q) => q.at); return b && !game.on ? v3(b.at.x, ground.surface(b.at.x, b.at.z, 1.5) + 0.8, b.at.z) : null; }, name: () => 'ငါးမျှားတံ · Fishing rod', state: () => (f().fish ? `ငါး ${f().fish} ကောင် · ${f().fish} to sell (${ks(f().fishWorth)})` : 'ငါးမျှားလို့ ရတယ် · a good spot to fish'),
      menu: () => { const b = within(banks, (q) => q.at); return busy() || !b ? [] : [{ my: 'ငါးမျှားမယ်', en: 'Cast a line', ok: true, go: () => cast(b) }]; } },
    { id: 'shrine', r: 0.7, pos: () => { const s = within(shrines, (q) => q); return s ? v3(s.x, ground.surface(s.x, s.z) + 0.7, s.z) : null; }, name: () => 'ဆီမီးပူဇော်ရာ · Lamp offerings', state: () => hours('lamp'),
      menu: () => (busy() ? [] : [{ my: `ဆီမီးတစ်တိုင် ပူဇော်မယ် (${ks(200)})`, en: 'Offer a lamp', ok: open('lamp') && f().lampDay !== host.day() && ctx.money() >= 200, reason: f().lampDay === host.day() ? 'ဒီည ပူဇော်ပြီးပြီ · You have offered one tonight' : closed('lamp'), go: () => {
        if (!ctx.pay(200, ['ဆီမီးဖိုး', 'A lamp for the pagoda'])) return;
        f().lampDay = host.day();
        ctx.goodwill(1);
        host.sound('bell');
        ctx.keep();
      } }]) },
  ];

  function talk(who: string, say: Say): TalkChoice[] {
    if (who === 'yt1' && !run) return [opt('တံတားကို ဘယ်လောက်မြန်မြန် ကူးနိုင်လဲ။', 'How fast can the bridge be crossed?', () => say(
      `ဒီကနေ ကန်ဦးဂိတ်အထိ သွား၊ ပြန်လာ။ ငါ့စံချိန် ${clock(RUN_TARGET)}။${f().runBest ? ` မင်းက ${clock(f().runBest)}။` : ''} ကျော်နိုင်ရင် ${ks(15000)} လောင်းတယ်။ လူရှေ့မှာတော့ လျှော့မောင်း။`,
      `From here to Kan Oo’s gate and back. My time is ${clock(RUN_TARGET)}.${f().runBest ? ` Yours is ${clock(f().runBest)}.` : ''} ${f().runWon ? 'I’ve paid you once already.' : `${ks(15000)} says you can’t beat it.`} Slow down for people, mind.`, [
        opt('စမယ်။ (ဆိုင်ကယ် ဒါမှမဟုတ် ကားနဲ့)', 'Start the clock when I pull away.', () => { run = { i: 0, t: 0, off: -60 }; return null; }),
        opt('နောက်မှ။', 'Another time.', () => null)]))];
    if (['aye', 'ko2', 'yt2'].includes(who) && f().fish) return [opt(`ငါး ${f().fish} ကောင် ယူမလား။`, `Would you take my fish? (${f().fish}, ${ks(f().fishWorth)})`, () => {
      ctx.earn(f().fishWorth, ['ငါးဖိုး', 'Fish']);
      f().fish = f().fishWorth = 0;
      ctx.keep();
      return say('လတ်လိုက်တာ။ ညစာ ငါးကြော်တော့ သေချာပြီ။', 'So fresh! That’s fried fish for supper, then.');
    })];
    return [];
  }

  const label = (id: Id): string => ({
    gold: f().goldBest ? `အကောင်းဆုံး · best ${f().goldBest}%` : '', chinlone: f().chinBest ? `စံချိန် · best ${f().chinBest}` : '', fish: f().fishBest ? `အကြီးဆုံး · biggest ${(f().fishBest / 1000).toFixed(1)} kg` : '',
    fares: f().fares ? `${f().fares} ခေါက် · ${f().fares} carried${f().fareSum ? ` · ${ks(f().fareSum)}` : ''}` : '', run: f().runBest ? `စံချိန် · best ${clock(f().runBest)}` : '', lamp: '' })[id];

  /** Where to go for one of these, for the journal and the gold ring. */
  function goal(id: string): { my: string; en: string; at: P2 | null } | null {
    const i = INFO[id as Id];
    if (!i) return null;
    const at = id === 'gold' ? bench : id === 'chinlone' ? nearest(greens, (q) => q) : id === 'fish' ? nearest(banks, (b) => b.at).at : id === 'lamp' ? nearest(shrines, (q) => q) : id === 'run' ? yt.gate : dist(nearest(corners, (c) => c.at).at, p) < 130 ? null : { x: 160, z: 54 };
    const h = hours(id as Id);
    return { my: `${i.title[0]} · ${i.where[0]}${h ? ` · ${h}` : ''}`, en: `${i.title[1]}, ${i.where[1]}${h ? ` · ${h}` : ''}`, at };
  }

  return {
    things, talk, stills, beatGold, goal,
    get pose() { return pose; },
    /** What the player has under way right now: its marker beats everything else's. */
    get target(): { my: string; en: string; at: P2 } | null {
      if (run) return { my: `တံတားအသွားအပြန် · ${run.i + 1}/${gates.length}`, en: `The bridge run: ${['on to the bridge', 'round at Kan Oo’s gate', 'back over the bridge', 'home to Ywa Thit'][run.i]}`, at: gates[run.i] };
      if (fare?.is === 'aboard') return { my: `ခရီးသည်ကို ${fare.to.name[0]}ကို ပို့ပြီး ရပ်ပေးပါ`, en: `Take your passenger to ${fare.to.name[1]} and pull up there`, at: fare.to.at };
      return null;
    },
    /** People this file draws besides the crowd. */
    extras: (): Extra[] => [...(fare ? [fare.who] : []), ...(leaver ? [leaver.who] : [])],
    /** A passenger is aboard; and one has just got out and is paying. */
    get hired() { return fare?.is === 'aboard'; },
    /** Carrying passengers, or driving for oneself. Whoever is already aboard is still taken where they are going. */
    get taxi() { return taxi; },
    set taxi(on: boolean) {
      taxi = on;
      if (on) nextFare = 0.5;
      else if (fare && fare.is !== 'aboard') fare = null;
    },
    get alighting() { return !!leaver && leaver.t < 3.2 && Math.abs(host.vehicle()?.speed ?? 9) < 1; },
    dots: () => (fare && fare.is !== 'aboard' ? [{ x: fare.from.at.x, z: fare.from.at.z, color: '#ff9a4a' }] : []),
    /** The line to draw on the map: to who is waiting, or on to where they want to go. */
    get route() { return fare?.way && host.vehicle() ? { line: fare.way.line, aboard: fare.is === 'aboard', to: fare.is === 'aboard' ? fare.to : fare.from } : null; },
    rows: (track: (id: string) => () => void, tracked: string | null): JournalRow[] => (Object.keys(INFO) as Id[]).map((id) => {
      const g = goal(id)!;
      const l = label(id);
      return { title: INFO[id].title, text: [`${g.my.split(' · ').slice(1).join(' · ')}${l ? ` · ${l}` : ''}`, g.en.slice(INFO[id].title[1].length + 2)], track: track(`do:${id}`), tracked: tracked === `do:${id}` };
    }),
    cancel() { run = null; fare = null; if (leaver) settleUp(leaver); leaver = null; },
    update(dt: number, time: number, hand: THREE.Object3D | null) {
      if (stand && game.on) { p.x += (stand.x - p.x) * Math.min(1, dt * 6); p.z += (stand.z - p.z) * Math.min(1, dt * 6); }
      fares(dt);
      race(dt);
      if (run) clockFace(clock(run.t), `ဂိတ် ${run.i + 1}/${gates.length}`, run.t ? `Ko Zaw: ${clock(RUN_TARGET)}` : 'The clock starts when you pull away');
      else if (fare && host.vehicle()) fareFace(fare);
      else if (taxi && host.vehicle() && host.free()) {
        const inTown = corners.some((c) => dist(c.at, p) < 130);
        clockFace('TAXI', inTown ? 'ခရီးသည် ရှာနေတယ် · T နှိပ်ရင် Taxi ပိတ်မယ်' : 'ခရီးသည်တွေက မန္တလေးမြို့ထဲမှာ ရှိတယ် · T နှိပ်ရင် Taxi ပိတ်မယ်', inTown ? 'Looking for a passenger · T: taxi off' : 'Passengers wait in Mandalay · T: taxi off');
      }
      else hud.hidden = true;

      // the cane ball: idly round the circle, or in time with the game
      green = within(greens, (q) => q, 45);
      ball.visible = !!green && (playing || (open('chinlone') && !(green === greens[0] && host.taken())));
      if (green && ball.visible) {
        const y = ground.surface(green.x, green.z);
        const g = green;
        let a: P2;
        let b: P2;
        let k: number;
        if (playing) {
          const other = circle(g, game.index * 7 % 4);
          face(other);
          k = game.beat * 2;
          a = k < 1 ? p : other;
          b = k < 1 ? other : p;
          k %= 1;
        } else {
          idle += dt / 1.05;
          const n = Math.floor(idle);
          a = circle(g, n * 3 % 4);
          b = circle(g, (n + 1) * 3 % 4);
          k = idle % 1;
        }
        const r = 0.82;
        const from = { x: g.x + (a.x - g.x) * r, z: g.z + (a.z - g.z) * r };
        const to = { x: g.x + (b.x - g.x) * r, z: g.z + (b.z - g.z) * r };
        ball.position.set(from.x + (to.x - from.x) * k, y + 0.62 + 4 * k * (1 - k) * 1.35, from.z + (to.z - from.z) * k);
        ball.rotation.set(time * 5, time * 3, 0);
      }

      line.visible = float.visible = !!bank && !!hand;
      if (bank && hand) {
        const h = hand.getWorldPosition(v3());
        const dir = v3(bank.to.x - h.x, 0, bank.to.z - h.z).normalize();
        const tip = h.clone().addScaledVector(dir, 1.7).add(v3(0, 1.1, 0));
        const bite = game.index > 0 || game.beat > 0.985;
        float.position.set(bank.to.x + (bite ? Math.sin(time * 23) * 0.07 : 0), RIVER.water + (bite ? -0.05 : 0.02 + Math.sin(time * 2) * 0.02), bank.to.z);
        const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
        [h, tip, float.position].forEach((q, i) => pos.setXYZ(i, q.x, q.y, q.z));
        pos.needsUpdate = true;
      }
    },
    debug: { get fare() { return fare; }, get run() { return run; }, gates, greens, banks, bench, corners, shrines },
  };
}
