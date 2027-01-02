import { STALLS } from '../mandalay/places';
import * as THREE from 'three';
import type { TalkChoice, TalkLine, Townsman } from '../open/people';
import { TEA, THAZIN_LANES } from '../open/thazin';
import { homeField, F, PADDIES, SPOT, VILLAGES, type P2 } from '../trip/layout';
import { SHAPES, toWorld, frontZ, stairLength } from '../open/homefield';
import type { Shopfront } from '../city/city';
import { createShops } from '../shops';
import { createFestivals } from '../festival';
import { createBoards } from '../board';
import type { Avatar } from '../thazin/avatar';
import type { Way } from '../drive/route';
import { createActivities, type Vehicle } from './activities';
import { gathering, openBox, prologue, strike } from './bell';
import { BOARD, BOARD_Y, createBellScene } from './bellscene';
import { RingGame } from './games';
import { Bubbles, Journal, type JournalRow } from './journal';
import { BARKS, MISSIONS, PASSING, shopTalk, stallHours, type Ctx, type Say, type T2 } from './missions';
import { ALMS, backAt, marketTraders, planFor } from './routines';
import { fresh, loadLiving, openHours, parcelPay, parcelTerms, PRICE, saveLiving, STALL, standing, trade, type LivingState } from './state';
import { between, EMPTY_STALL, StreetPeople, stallAt, type Danger, type Ground, type Passer, type Still } from './streets';
import type { Striker } from './tumble';

// The living city: joins the street people, the villagers' talk, the stories,
// parcel work and the things the player can buy to chapter 3's world.

export interface LivingHost {
  /** Which stories are told: the main one and the rest, only the rest, or none. */
  stories: 'all' | 'side' | 'none';
  /** What the game mood adds to people's talk and to the journal. */
  moodTalk(t: Townsman, say: Say): TalkChoice[];
  moodRows(): JournalRow[];
  scene: THREE.Scene;
  camera: THREE.Camera;
  ground: Ground;
  folk: { all: Townsman[]; talking: Townsman | null; absent: (r: Townsman['r']) => boolean; summon: (r: Townsman['r']) => (P2 & { heading: number }) | null; puppet: (t: Townsman) => boolean; regard: (r: Townsman['r']) => number; onHurt: (t: Townsman) => void };
  p: { x: number; y: number; z: number; heading?: number };
  /** Free to take work and stories (not in the middle of the rice trip). */
  free(): boolean;
  /** Benches where people sit and look about, at the landmarks. */
  seats?: (P2 & { heading: number })[];
  name(): string;
  money(): number;
  setMoney(n: number): void;
  minutes(): number;
  /** Lets time pass behind a fade. */
  pass(minutes: number): void;
  rice(): number;
  takeRice(n: number): void;
  /** False while playing with test sacks: nothing is written down. */
  saving(): boolean;
  persist(): void;
  toast(text: string, good?: boolean): void;
  coins(): void;
  /** The till's bell, for a fare paid. */
  cash?(): void;
  /** Notes and coins from here into the purse on the screen. */
  fly?(from: { x: number; y: number; z: number }): void;
  chime(): void;
  /** Opens a conversation. */
  say(line: TalkLine): void;
  /** Hands a bought motorbike to the player, parked near `at`. Without it, nobody offers one for sale. */
  giveBike: ((at: P2) => void) | null;
  /** What the player is driving, if anything. */
  /** The farm story's veranda floor has been mended. */
  mended?(): boolean;
  vehicle?(): Vehicle | null;
  /** The way there by road. */
  way(from: P2 & { h?: number }, to: P2): Way | null;
  /** Holds the player's body in a pose; null lets go. */
  pose?(work: 'hammer' | 'hand' | 'eat' | 'sit' | null): void;
  /** The shops and carts of the town, and the body that wears what they sell. */
  shops: Shopfront[];
  me: Avatar;
  walkTo(label: string, at: P2, reach: number, then: () => void): void;
  radio(): void;
  /** A conversation or a menu is already open. */
  saying?(): boolean;
  sound?(name: 'gold' | 'kick' | 'tap' | 'splash' | 'bell' | 'bigbell' | 'door', at?: { x: number; y: number; z: number }): void;
}

export interface LivingChoice { my: string; en: string; ok: boolean; reason?: string; go?: () => void; }
export interface LivingThing { id: string; r: number; /** E goes to a person or a job close by before this. */ yields?: true; pos(): THREE.Vector3 | null; name(): string; state(): string; menu(): LivingChoice[]; }

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
const hhmm = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;

/** Where parcels go. */
const DROPS: { id: string; my: string; en: string; at: P2 }[] = [
  { id: 'tea', my: 'လက်ဖက်ရည်ဆိုင်', en: 'the tea shop', at: { x: SPOT.teaShop.x, z: SPOT.teaShop.z - 7.5 } },
  { id: 'station', my: 'မြို့ကားဂိတ်', en: 'the bus station', at: { x: 140, z: 57 } },
  { id: 'palace', my: 'နန်းတော်တံခါး', en: 'the palace gate', at: { x: 238, z: -90 } },
  { id: 'east', my: 'အရှေ့ဘက် ရုံးတန်း', en: 'the offices on the east side', at: { x: 300, z: 54 } },
  { id: 'south', my: 'တောင်ဘက် တိုက်တန်း', en: 'the towers to the south', at: { x: 240, z: 96 } },
  { id: 'rice', my: 'ဆန်ပွဲရုံ', en: 'the rice brokerage', at: { x: 118, z: 1 } },
  ...VILLAGES.filter((v) => v.x > 60).map((v) => ({ id: v.id, my: `${v.my} လက်ဖက်ရည်ဆိုင်`, en: `the tea stall in ${v.en}`, at: { x: v.tea.x, z: v.tea.z } })),
];

export function createLiving(host: LivingHost) {
  const { scene, camera, ground, folk, p } = host;
  let s: LivingState = loadLiving();
  const bubbles = new Bubbles();
  const journal = new Journal();
  const hour = () => (host.minutes() % 1440) / 60;
  const day = () => Math.floor(host.minutes() / 1440);

  /** The nearest spot to this where a person can stand. */
  function clear(at: P2): P2 {
    for (let d = 0; d < 9; d += 0.7) for (let a = 0; a < 8; a++) {
      const q = { x: at.x + Math.cos(a * Math.PI / 4) * d, z: at.z + Math.sin(a * Math.PI / 4) * d };
      if (ground.walkable(q.x, q.z, ground.surface(q.x, q.z))) return q;
    }
    return at;
  }
  // town people may find a new shopfront or pavement prop where they stood
  for (const t of folk.all) if (t.r.hours) { const q = clear(t); t.x = q.x; t.z = q.z; t.y = ground.surface(q.x, q.z); }

  // -----------------------------------------------------------------------
  // Unnamed people
  const stills: Still[] = [];
  for (let i = 0; i < 6; i++) stills.push({ x: SPOT.teaShop.x - 3 + (i % 3) * 3 + 0.7, z: SPOT.teaShop.z - 5 + Math.floor(i / 3) * 1.5, sit: true, where: 'town', level: between(5.5 + (i % 3) * 0.5, 21.5 - (i % 4) * 0.5) });
  for (let i = 0; i < 7; i++) stills.push({ x: SPOT.busStation.x - 10 + i * 3.2, z: SPOT.busStation.z + 1.5, where: 'town', level: between(5 + (i % 4) * 0.6, 19 - (i % 3)) });
  stills.push(
    { x: SPOT.brokerage.x - 5, z: SPOT.brokerage.z + 4, where: 'town', level: between(6.5, 17.5) }, { x: SPOT.brokerage.x + 4, z: SPOT.brokerage.z + 3.5, where: 'town', level: between(7, 17) },
    { x: 236, z: -86, where: 'town', level: between(7, 20) }, { x: 241, z: -88, where: 'town', level: between(15, 20.5) },
  );
  // planters stand bent in the water, hats on, and rest through the midday heat
  const planting = (h: number) => ((h >= 6 && h < 11.5) || (h >= 14 && h < 17.8) ? 1 : 0);
  for (const [x, z, w] of PADDIES.filter((_, i) => i % 4 === 0)) for (let k = 0; k < 3; k++) stills.push({ x: x - w * 0.3 + k * 1.4, z: z + (k - 1) * 0.8, hat: true, heading: 0, where: 'field', level: planting });
  const thazinLanes = THAZIN_LANES.map((l) => l.map((q) => F(q.x, q.z)));
  const rounds: P2[][] = [
    // Merchant Street from the ghat to the palace boulevard, along the kerb
    [{ x: 68, z: 7.9 }, { x: 234, z: 7.9 }],
    ...[...thazinLanes].sort((a, b) => span(b) - span(a)).slice(0, 1),
    ...VILLAGES.map((v) => v.lanes[0]),
  ];
  const bell = createBellScene(scene, ground, () => s);
  const game = new RingGame();
  const sound: NonNullable<LivingHost['sound']> = (name, at) => host.sound?.(name, at);
  // filled in below, once there is a ctx to hand over
  let doing: ReturnType<typeof createActivities>;
  stills.push(...bell.stills);
  const people = new StreetPeople(scene, ground, stills, [...thazinLanes, ...VILLAGES.flatMap((v) => v.lanes)], rounds);
  let barkRest = 0;
  const over = (w: { x: number; y: number; z: number; gone?: boolean }, up = 1.85) => () => (w.gone ? null : { x: w.x, y: w.y + up, z: w.z });
  const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  people.onBark = (who, why) => {
    if (why === 'bump') goodwill(-1);
    if (why === 'hurt') goodwill(-2);
    if (barkRest > 0) return;
    barkRest = 1.2;
    bubbles.say(over(who), any(BARKS[why]), undefined, who.who ?? `${who.body}#${who.id}`);
  };

  // -----------------------------------------------------------------------
  // Money, goodwill and the record
  function keep() {
    if (!host.saving()) return;
    saveLiving(s);
    host.persist();
  }
  function goodwill(n: number) {
    s.goodwill = Math.max(-40, Math.min(100, s.goodwill + n));
    if (n >= 2) host.toast(`စေတနာ +${n} · Goodwill`, true);
    else if (n <= -2) host.toast(`စေတနာ −${-n} · Goodwill`, false);
  }
  function pay(n: number, what: T2) {
    if (host.money() < n) { host.toast('ငွေမလောက် · Not enough kyat', false); return false; }
    host.setMoney(host.money() - n);
    host.coins();
    host.toast(`−${ks(n)} · ${what[0]} · ${what[1]}`, true);
    return true;
  }
  function earn(n: number, what: T2, from?: { x: number; y: number; z: number }) {
    host.setMoney(host.money() + n);
    if (from && host.fly) { host.fly(from); (host.cash ?? host.coins)(); } else host.coins();
    host.toast(`+${ks(n)} · ${what[0]} · ${what[1]}`, true);
  }
  /** The stories that can be played: no bike is sold until there is one to ride. */
  const stories = () => MISSIONS.filter((m) => host.stories !== 'none' && (host.stories === 'all' || !m.main || s.missions[m.id]) && (m.id !== 'bike' || host.giveBike));
  const mission = (id: string) => MISSIONS.find((m) => m.id === id)!;
  /** Puts the bought motorbike beside Ko Zaw. One that is already in the world stays where it is. */
  function parkBike() {
    const zaw = folk.all.find((t) => t.r.id === 'yt1');
    host.giveBike?.(clear({ x: (zaw?.x ?? p.x) + 2, z: (zaw?.z ?? p.z) + 1 }));
  }
  if (s.owned.motorbike) parkBike();
  const ctx: Ctx = {
    get s() { return s; },
    name: host.name, money: host.money, pay, earn, goodwill,
    toast: (t, good = true) => host.toast(`${t[0]} · ${t[1]}`, good),
    start(id, step) {
      s.missions[id] = { step };
      s.tracked = id;
      host.chime();
      host.toast(`${mission(id).title[0]} · ${mission(id).title[1]} (J)`, true);
      keep();
    },
    go(id, step) { s.missions[id].step = step; s.tracked = id; host.chime(); keep(); },
    end(id, how) {
      s.missions[id] = { step: 'end', end: how };
      if (s.tracked === id) s.tracked = Object.keys(s.missions).find((k) => !s.missions[k].end) ?? null;
      host.chime();
      host.toast(`ပြီးပြီ · Done: ${mission(id).title[0]} · ${mission(id).title[1]}`, true);
      keep();
    },
    buyBike(papers) {
      s.owned.motorbike = { papers };
      parkBike();
      keep();
    },
    keep, mended: () => !!host.mended?.(),
    play(_game, then) {
      doing.beatGold(() => { const line = then(); if (line) host.say(line); keep(); });
    },
    buyHouse() { s.owned.house = true; host.chime(); keep(); },
    buyStall(keeper) { s.owned.stall = { at: host.minutes(), till: 0, rice: 0, keeper, jam: !!s.flags.jamSupply }; host.chime(); keep(); },
  };

  doing = createActivities({
    scene, ground, p, ctx, game, hour, day, clear, sound,
    pass: host.pass, free: host.free, vehicle: () => host.vehicle?.() ?? null, way: host.way, say: host.say,
    shout: (at, text, who) => bubbles.say(at, text, undefined, who),
    taken: () => fest.green,
  });
  const fest = createFestivals({
    scene, camera, ground, p, me: host.me, ctx, held: host.stories !== 'none', free: () => host.free() && !game.on, vehicle: () => !!host.vehicle?.(), clear, say: host.say,
    saying: () => !!host.saying?.(), shout: (at, text, who) => bubbles.say(at, text, undefined, who), taken: () => bell.gathered(hour()),
  });
  const boards = createBoards({
    scene, ground, p, ctx, day, free: () => host.free() && !game.on, saving: host.saving, walkTo: host.walkTo,
    knock: (hard) => sound(hard ? 'kick' : 'tap'),
  });
  people.add(doing.stills);
  people.add(fest.stills);
  folk.regard = (r) => (s.goodwill <= -8 ? -1 : s.goodwill >= 8 || s.met[r.id] ? 1 : 0);
  folk.onHurt = (t) => { goodwill(-2); bubbles.say(() => ({ x: t.x, y: t.y + 1.85, z: t.z }), any(BARKS.hurt), undefined, t.r.name[0]); };
  const shops = createShops({
    scene, p, me: host.me, ctx, shops: host.shops, free: host.free, minutes: host.minutes, walkTo: host.walkTo, clear, surface: ground.surface, chime: host.chime, radio: host.radio,
    news: () => { const m = offers()[0]; return m ? m.teaser : null; },
  });
  people.add(shops.stills);
  people.add((host.seats ?? []).map((s, i): Still => ({ x: s.x, z: s.z, heading: s.heading, sit: true, where: 'town', level: between(5.5 + (i * 5) % 9, 18 + (i % 4)) })));
  // a trader behind every stall at the landmarks
  people.add(STALLS.map((s, i): Still => ({ x: s.x + Math.sin(s.heading) * 0.35, z: s.z + Math.cos(s.heading) * 0.35, heading: s.heading, where: 'trader', level: between(5.5 + (i % 3) * 0.5, 20 + (i % 3) * 0.5) })));
  for (const q of shops.shops) people.name(q.stand, q.keeper.name[0], q.keeper.body);

  // -----------------------------------------------------------------------
  // The house for sale: a quiet one at the far end of Zee Kone's lane
  const zeekone = VILLAGES.find((v) => v.id === 'zeekone')!;
  const house = zeekone.homes.filter((h) => h.kind !== 'thatch').sort((a, b) => Math.hypot(b.x - zeekone.gate.x, b.z - zeekone.gate.z) - Math.hypot(a.x - zeekone.gate.x, a.z - zeekone.gate.z))[0] ?? zeekone.homes[0];
  const houseShape = SHAPES[house.kind];
  const step = toWorld(house, 0, frontZ(houseShape) + stairLength(houseShape) + 0.7);
  const bed = toWorld(house, 0, 0);
  void homeField;

  // -----------------------------------------------------------------------
  // The stall
  const stallSpot = stallAt(EMPTY_STALL);
  const stallFront = clear({ x: stallSpot.x, z: stallSpot.z + 1.7 });
  folk.absent = (r) => (r.id === 'md5' ? !!s.owned.stall && s.missions.jam?.step !== 'sell' : r.id === 'md6' ? s.owned.stall?.keeper !== 'fair' : r.id === 'md7' ? s.owned.stall?.keeper !== 'cheap' : r.id === 'nl2' ? !s.flags.nlHome : r.id === 'md8' ? !!s.flags.nlHome : false);
  folk.summon = (r) => bell.place(r.id);

  function stallTalk(say: Say): TalkChoice[] {
    const again = () => [...stallTalk(say), { my: 'ပြီးပါပြီ။', en: 'That’s all.', pick: () => null }];
    const st = s.owned.stall;
    if (!st) return [];
    trade(s, host.minutes());
    const till = Math.floor(st.till / 100) * 100;
    const room = Math.min(STALL.room - Math.ceil(st.rice), host.rice(), 12);
    return [
      { my: `ရောင်းရငွေ ယူမယ် (${ks(till)})။`, en: `Collect the takings (${ks(till)}).`, disabled: till < 100, note: till < 100 ? 'ခဏနေမှ · nothing yet' : undefined, pick: () => {
        st.till -= till;
        earn(till, ['ဆိုင်ခန်း ရောင်းရငွေ', 'Takings from your stall']);
        keep();
        return say('စာရင်းအတိအကျပါ။', 'It’s all in the book.', again());
      } },
      { my: `ဆန် ${Math.max(0, room)} ပြည် ထားခဲ့မယ် (အခု ${Math.floor(st.rice)} ပြည်ရှိ)။`, en: `Leave ${Math.max(0, room)} pyi of my rice to sell (${Math.floor(st.rice)} here now, ${STALL.ricePrice} Ks a pyi).`, disabled: room < 1, note: room < 1 ? 'ဆန်မရှိ ဒါမှမဟုတ် နေရာပြည့် · no rice with you, or no room' : undefined, pick: () => {
        host.takeRice(room);
        st.rice += room;
        keep();
        return say('မြို့ကလူတွေ ရွာဆန်ကို ကြိုက်တယ်။', 'Town people like village rice.', again());
      } },
      ...(s.flags.jamSupply && !st.jam ? [{ my: 'ဒေါ်ဥမ္မာ့ ဇီးယိုပါ တင်ရောင်းမယ်။', en: 'Put Daw Ohmar’s plum jam on the table too.', pick: () => { st.jam = true; keep(); return say('ဒီဇီးယိုက ပုလင်းတောင် မကျန်ဘူး။', 'That jam never lasts till noon.', again()); } }] : []),
    ];
  }

  // -----------------------------------------------------------------------
  // Parcels
  const parcelMesh = new THREE.Group();
  {
    const cloth = new THREE.MeshStandardMaterial({ color: '#b5562f', roughness: 0.9 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.2), cloth);
    box.position.y = -0.2;
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.1, 6).rotateX(Math.PI), cloth);
    knot.position.y = -0.06;
    box.castShadow = true;
    parcelMesh.add(box, knot);
    parcelMesh.visible = false;
  }
  const drop = () => DROPS.find((d) => d.id === s.parcel?.to) ?? null;
  const dropAt = new Map(DROPS.map((d) => [d.id, clear(d.at)]));

  function parcelTalk(say: Say, from: P2): TalkChoice[] {
    if (s.parcel) return [{ my: 'အထုပ်ကို ပြန်ပေးမယ်။', en: 'I can’t take this parcel after all.', pick: () => { s.parcel = null; keep(); return say('ရပါတယ်။ နောက်တစ်ယောက် ရှာလိုက်မယ်။', 'Never mind. I’ll find someone else.'); } }];
    const offer = (d: typeof DROPS[number]): TalkChoice => {
      const to = dropAt.get(d.id)!;
      const t = parcelTerms(Math.hypot(to.x - from.x, to.z - from.z), s.goodwill);
      return { my: `${d.my} — ${ks(t.pay)}၊ ${t.minutes} မိနစ်`, en: `To ${d.en}: ${ks(t.pay)}, within ${t.minutes} minutes`, pick: () => {
        const now = host.minutes();
        s.parcel = { to: d.id, pay: t.pay, due: now + t.minutes, given: now };
        s.tracked = 'parcel';
        host.chime();
        keep();
        return null;
      } };
    };
    // two in town and one further out, different each time
    const near = DROPS.slice(0, 6);
    const far = DROPS.slice(6);
    const k = s.parcels + day();
    return [{ my: 'ပို့စရာအထုပ် ရှိလား။', en: 'Any parcels to deliver?', pick: () => say('ရွေးသာယူ။ နောက်ကျရင် တစ်ဝက်ပဲ ပေးမယ်နော်။', 'Take your pick. Late means half pay, mind.', [offer(near[k % 6]), offer(near[(k * 2 + 3) % 6 === k % 6 ? (k + 1) % 6 : (k * 2 + 3) % 6]), ...(far.length ? [offer(far[k % far.length])] : []), { my: 'နောက်မှ', en: 'Later', pick: () => null }]) }];
  }

  function deliver() {
    if (!s.parcel) return;
    const now = host.minutes();
    const late = now > s.parcel.due;
    earn(parcelPay(s.parcel, now), late ? ['အထုပ်ပို့ခ (နောက်ကျ)', 'Parcel, late: half pay'] : ['အထုပ်ပို့ခ', 'Parcel delivered on time']);
    s.parcels++;
    if (!late && s.parcels % 3 === 0) goodwill(2);
    s.parcel = null;
    if (s.tracked === 'parcel') s.tracked = Object.keys(s.missions).find((k) => !s.missions[k].end) ?? null;
    keep();
  }

  // -----------------------------------------------------------------------
  // Talk

  /** How someone who knows the player greets them; null leaves their own hello. */
  function greeting(t: Townsman): T2 | null {
    const h = hour();
    if (!s.met[t.r.id]) { s.met[t.r.id] = true; return null; }
    if (s.goodwill <= -8) return ['ဟင်း… မင်းအကြောင်း ကြားပြီးပြီ။ ဘာလိုချင်လို့လဲ။', 'Hm. I’ve heard about you. What do you want?'];
    if (s.parcel) return ['အထုပ်ကြီးနဲ့ပါလား။ ဘယ်ပို့မလို့လဲ။', 'That’s a parcel you have there. Where is it going?'];
    const who = host.name();
    if (h < 7.5) return s.goodwill >= 8 ? [`စောလှချည်လား ${who}။ ဆွမ်းလောင်းမလို့လား။`, `You’re up early, ${who}. Going to offer rice?`] : ['မနက်စောစောပဲ။ ကိုယ်တော်တွေ ကြွတော့မယ်။', 'Early, aren’t you? The monks will be along soon.'];
    if (h >= 19) return [`မှောင်နေပြီ ${who}။ ဂရုစိုက်ပြန်နော်။`, `It’s dark, ${who}. Mind how you go.`];
    if (s.goodwill >= 20) return [`လာ ${who}၊ ထိုင်ပါဦး။ မင်းအတွက်ဆို အမြဲ နေရာရှိတယ်။`, `Come, ${who}, sit. There’s always room for you.`];
    if (h > 11 && h < 14) return ['နေပူထဲ ဘယ်သွားမလို့လဲ။ ထမင်းစားပြီးပြီလား။', 'Where are you off to in this heat? Have you had lunch?'];
    return null;
  }

  function teaTalk(say: Say): TalkChoice[] {
    const until = (h: number) => ((h * 60 - host.minutes() % 1440) + 1440) % 1440 || 1440;
    const sit = (my: string, en: string, m: number): TalkChoice => ({ my, en, disabled: host.money() < PRICE.tea, pick: () => {
      if (pay(PRICE.tea, ['လက်ဖက်ရည်ဖိုး', 'Tea'])) host.pass(m);
      return null;
    } });
    return [{ my: `လက်ဖက်ရည်တစ်ခွက် (${ks(PRICE.tea)})`, en: 'A cup of tea, and sit a while', pick: () => say('ဘယ်လောက်ကြာကြာ ထိုင်ထိုင်။ ရေနွေးကြမ်းက အလကား။', 'Sit as long as you like. The green tea is free.', [
      sit('တစ်နာရီလောက် ထိုင်မယ်', 'Sit for an hour', 60),
      sit('ညနေစောင်းထိ (၁၇:၀၀)', 'Until late afternoon (17:00)', until(17)),
      sit('မနက်ဆွမ်းခံချိန်ထိ (၀၅:၀၀)', 'Until the monks’ round (05:00)', until(5)),
      { my: 'သွားတော့မယ်', en: 'Never mind', pick: () => null }]) }];
  }

  /** Everything else that can be said to this person now: stories, work, buying. */
  function extra(t: Townsman): TalkChoice[] {
    if (!host.free()) return [];
    const label = `${t.r.name[0]} · ${t.r.name[1]} · ${t.r.role[1]}`;
    const say: Say = (my, en, choices) => ({ who: label, my: `“${my}”`, en: `“${en}”`, choices: choices ?? [{ my: 'ကောင်းပါပြီ။', en: 'All right.', pick: () => null }] });
    return [
      ...host.moodTalk(t, say),
      ...stories().filter((m) => !s.missions[m.id]?.end || m.id === 'bike').flatMap((m) => m.talk(ctx, t.r.id, say)),
      ...shopTalk(ctx, t.r.id, say),
      ...doing.talk(t.r.id, say),
      ...shops.gifts(t.r.id, say),
      ...(t.r.id === 'md6' || t.r.id === 'md7' ? stallTalk(say) : []),
      ...(t.r.id === 'md4' ? parcelTalk(say, t) : []),
      ...(t.r.spot === 'keeper' ? teaTalk(say) : []),
    ];
  }

  function passerTalk(w: Passer) {
    people.talking = w;
    const who = ({ market: 'ဈေးဝယ် · A shopper', trader: 'ဈေးသည် · A trader', town: 'လမ်းသွားလမ်းလာ · A passer-by', village: 'ရွာသူရွာသား · A villager', field: 'ကောက်စိုက်သမ · A planter', donor: 'အလှူရှင် · A giver', keeper: 'ဆိုင်ရှင် · A shopkeeper' } as const)[w.where];
    const voice = w.who ?? `${w.body}#${w.id}`;
    const [my, en] = s.goodwill <= -8 ? ['…', '(They look away.)'] : PASSING[w.where][w.id % PASSING[w.where].length];
    const bye: TalkChoice = { my: 'ကောင်းပါပြီ။', en: 'Goodbye.', pick: () => { people.talking = null; return null; } };
    const jar: TalkChoice[] = s.missions.jam?.step === 'sell' && s.flags.jars > 0 && (w.where === 'town' || w.where === 'market') && !asked.has(w.id) ? [{
      my: `ဇီးယို တစ်ပုလင်း ${ks(PRICE.jar)}`, en: `Plum jam from Zee Kone, ${ks(PRICE.jar)} a jar?`, pick: () => {
        asked.add(w.id);
        if (w.id % 10 < 3) return { who, voice, my: '“မလိုသေးပါဘူး။”', en: '“Not today, thanks.”', choices: [bye] };
        s.flags.jars--;
        s.flags.jamCash += PRICE.jar;
        host.coins();
        if (s.flags.jars === 0) ctx.go('jam', 'home'); else keep();
        return { who, voice, my: `“အနံ့လေးက ငယ်ငယ်ကလိုပဲ။ တစ်ပုလင်းပေး။” (ကျန် ${s.flags.jars})`, en: `“Smells just like when I was small. One, please.” (${s.flags.jars} left)`, choices: [bye] };
      } }] : [];
    const stall = w.where === 'trader' ? shops.stallNear(w) : null;
    const wares: TalkChoice[] = stall && host.free() && !shops.shut(stall) ? [{ my: 'ဘာတွေ ရောင်းလဲ။', en: 'What are you selling?', pick: () => { people.talking = null; shops.open(stall); return null; } }] : [];
    host.say({ who, voice, my: `“${my}”`, en: `“${en}”`, choices: [...jar, ...wares, bye] });
  }
  const asked = new Set<number>();

  // -----------------------------------------------------------------------
  // The next step and the marker that shows it

  const resident = (id: string) => folk.all.find((t) => t.r.id === id) ?? null;
  function whereIs(id: string): { at: P2 | null; note: T2 | null } {
    if (id === '@monks') return { at: people.lead, note: null };
    if (id === '@board') return { at: BOARD, note: null };
    if (id === '@frame') return { at: bell.frame, note: null };
    if (id === '@lamps') return { at: bell.lampAt(p)?.at ?? bell.frame, note: null };
    const t = resident(id);
    if (!t) return { at: null, note: null };
    if (!t.indoors) return { at: t, note: null };
    const back = t.r.hours ? t.r.hours[0] : backAt(planFor(t.r), hour());
    return { at: t, note: [`${t.r.name[0]} အိမ်ထဲမှာ။ ${hhmm(back)} မှ ထွက်မယ်`, `${t.r.name[1]} is indoors until ${hhmm(back)}`] };
  }

  const stepAt = (at: string | ((c: Ctx) => string)) => (typeof at === 'string' ? at : at(ctx));
  const stepText = (t: T2 | ((c: Ctx) => T2)) => (typeof t === 'function' ? t(ctx) : t);

  function next(): { my: string; en: string; at?: P2 | null } | null {
    if (!host.free()) return null;
    if (doing.target) return doing.target;
    if (s.tracked === 'fest') { const g = fest.goal(); if (g) return g; }
    if (s.tracked === 'board') { const g = boards.goal(); if (g) return g; }
    if (s.tracked?.startsWith('do:')) { const g = doing.goal(s.tracked.slice(3)); if (g) return g; }
    if (s.parcel && (s.tracked === 'parcel' || !s.tracked)) {
      const d = drop()!;
      const left = Math.ceil(s.parcel.due - host.minutes());
      return { my: `အထုပ်ကို ${d.my}ကို ပို့ပါ · ${left > 0 ? `${left} မိနစ်ကျန်` : 'နောက်ကျနေပြီ (တစ်ဝက်ရမယ်)'}`, en: `Take the parcel to ${d.en} · ${left > 0 ? `${left} min left` : 'late, half pay'}`, at: dropAt.get(d.id) };
    }
    const m = s.tracked ? MISSIONS.find((q) => q.id === s.tracked) : null;
    const st = m && s.missions[m.id] && !s.missions[m.id].end ? m.steps[s.missions[m.id].step] : null;
    if (st) {
      const w = whereIs(stepAt(st.at));
      const text = stepText(st.text);
      return { my: w.note ? `${text[0]} (${w.note[0]})` : text[0], en: w.note ? `${text[1]} (${w.note[1]})` : text[1], at: w.at };
    }
    const open = offers().length;
    return { my: `လွတ်လွတ်လပ်လပ် လျှောက်လည်ပါ။ စကားပြောစရာရှိသူ ${open} ယောက် · J မှတ်စုစာအုပ်`, en: `Go anywhere you like. ${open} ${open === 1 ? 'person has' : 'people have'} something to ask you · J opens the journal` };
  }

  /** Stories nobody has told the player yet, with who tells them. */
  const offers = () => stories().filter((m) => !s.missions[m.id]);

  function view() {
    trade(s, host.minutes());
    const track = (id: string) => () => { s.tracked = id; keep(); view(); };
    const place = (id: string): T2 => {
      const t = resident(id)!;
      const v = VILLAGES.find((q) => q.id === t.village);
      return [t.village === 'thazin' ? 'သဇင်ရွာ' : v?.my ?? 'မန္တလေး', t.village === 'thazin' ? 'Thazin' : v?.en ?? 'Mandalay'];
    };
    const open: JournalRow[] = MISSIONS.filter((m) => s.missions[m.id] && !s.missions[m.id].end).map((m) => ({
      title: m.title, main: m.main, text: stepText(m.steps[s.missions[m.id].step].text), track: track(m.id), tracked: s.tracked === m.id }));
    if (s.parcel) open.unshift({ title: ['ပို့ရမယ့်အထုပ်', 'A parcel to deliver'], text: [`${drop()!.my}ကို · ${ks(s.parcel.pay)}`, `To ${drop()!.en} · ${ks(s.parcel.pay)}`], track: track('parcel'), tracked: s.tracked === 'parcel' });
    open.push({ title: ['ကိုယ့်လယ်', 'Your farm'], text: ['လယ်အလုပ်ရဲ့ နောက်တစ်ဆင့်ကို ပြမယ်', 'Show the next job on the farm'], track: () => { s.tracked = null; keep(); view(); }, tracked: !s.tracked });
    const owned: JournalRow[] = [];
    if (s.owned.motorbike) owned.push({ title: ['ဆိုင်ကယ်', 'Motorbike'], text: s.owned.motorbike.papers ? ['စာရွက်စာတမ်း အပြည့်အစုံ', 'With its papers'] : ['စာရွက်စာတမ်း မပါ', 'Without papers'] });
    if (s.owned.house) owned.push({ title: ['ဇီးကုန်းက အိမ်', 'House in Zee Kone'], text: ['အိမ်ရှေ့မှာ E နှိပ်ပြီး အိပ်လို့ရတယ်', 'Press E at the steps to sleep there'] });
    if (s.owned.stall) owned.push({ title: ['ကမ်းနားဈေး ဆိုင်ခန်း', 'Market stall'], text: [`ရောင်းရငွေ ${ks(s.owned.stall.till)} · ဆန် ${Math.floor(s.owned.stall.rice)} ပြည်`, `Takings waiting: ${ks(s.owned.stall.till)} · ${Math.floor(s.owned.stall.rice)} pyi of rice · open ${stallHours}`] });
    const sale: JournalRow[] = [];
    if (!s.owned.house) sale.push({ title: ['အိမ်', 'A house'], text: ['ဇီးကုန်းက ကိုမင်းမှာ သော့ရှိတယ်', `Ko Min in Zee Kone holds the key (${ks(s.flags.neighbour ? PRICE.houseNeighbour : PRICE.house)})`] });
    if (!s.owned.stall) sale.push({ title: ['ဆိုင်ခန်း', 'A market stall'], text: ['ကမ်းနားဈေးက ဒေါ်သန်း နားတော့မယ်', `Daw Than at the riverside market is retiring (${ks(s.goodwill >= 15 ? PRICE.stallFriend : PRICE.stall)})`] });
    sale.push({ title: ['အထုပ်ပို့အလုပ်', 'Parcel work'], text: ['ကမ်းနားဈေးက ကိုသူရဆီမှာ အမြဲရှိတယ်', 'Ko Thura at the riverside market always has some'] });
    journal.show({
      standing: standing(s.goodwill), goodwill: s.goodwill, mood: [...host.moodRows(), ...fest.row(track('fest'), s.tracked === 'fest')], open,
      offers: [...offers().map((m) => ({ title: m.main ? m.title : place(m.giver), text: m.teaser, main: m.main })), ...sale], owned,
      doing: [...boards.row(track('board'), s.tracked === 'board'), ...doing.rows(track, s.tracked)],
      done: MISSIONS.filter((m) => s.missions[m.id]?.end).map((m) => ({ title: m.title, text: m.ends[s.missions[m.id].end!] })),
    });
  }

  // a gold ring on the ground and a turning marker over the next person or place
  const gold = new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 40).rotateX(-Math.PI / 2), gold);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13).scale(1, 1.6, 1), gold);
  scene.add(ring, gem, parcelMesh);
  // small marks over people with a story to tell
  const marks = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.08).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: '#8fe3c8', fog: false })); m.visible = false; scene.add(m); return m; });

  // -----------------------------------------------------------------------
  // Things to point at

  const bellHere = () => { const m = s.missions.bell; return !!m && (!!m.end || ['lamps', 'tell', 'strike'].includes(m.step)); };

  const things: LivingThing[] = [
    {
      id: 'passer', r: 0.55, pos: () => { const w = people.talking ?? people.closest(p.x, p.z); return w ? v3(w.x, w.y + 1.2, w.z) : null; },
      name: () => ({ trader: 'ဈေးသည် · A trader', field: 'ကောက်စိုက်သမ · A planter', donor: 'အလှူရှင် · A giver', market: 'ဈေးဝယ် · A shopper', town: 'လမ်းသွားလမ်းလာ · A passer-by', village: 'ရွာသူရွာသား · A villager', keeper: 'ဆိုင်ရှင် · A shopkeeper' } as const)[people.closest(p.x, p.z)?.where ?? 'town'],
      state: () => '', menu: () => {
        const w = people.closest(p.x, p.z);
        return w ? [{ my: 'စကားပြော', en: 'Talk', ok: true, go: () => passerTalk(w) }] : [];
      },
    },
    {
      id: 'monks', r: 1.2, pos: () => (people.lead ? v3(people.lead.x, people.lead.y + 1.2, people.lead.z) : null),
      name: () => 'ဆွမ်းခံကြွလာတဲ့ ကိုယ်တော်များ · Monks on their alms round', state: () => `${hhmm(ALMS.from)}–${hhmm(ALMS.to)}`,
      menu: () => {
        const done = s.almsDay === day();
        const reason = done ? 'ဒီနေ့ လောင်းပြီးပြီ · You have given today' : 'ဆန်လည်းမရှိ၊ ငွေလည်းမရှိ · No rice and no money for any';
        const give = () => {
          s.almsDay = day();
          goodwill(2);
          host.chime();
          bubbles.say(() => ({ x: p.x, y: p.y + 1.9, z: p.z }), ['သာဓု သာဓု သာဓု', 'Well done, well done, well done'], 4, 'man#3');
          if (s.missions.alms?.step === 'dawn') ctx.go('alms', 'told'); else keep();
        };
        return [
          ...shops.offerings().map((o) => ({ my: `${o.label[0]} လှူမယ်`, en: `Offer: ${o.label[1]}`, ok: !done, reason, go: () => { o.take(); goodwill(Math.max(0, o.merit - 2)); give(); } })),
          ...(host.rice() >= 1 ? [{ my: 'ကိုယ့်လယ်က ဆန် တစ်ပြည် လှူမယ်', en: 'Offer a measure of rice from your own field', ok: !done, reason, go: () => { host.takeRice(1); give(); } }] : []),
          { my: `ဆွမ်းတစ်ထုပ် ဝယ်ပြီး လောင်းမယ် (${ks(PRICE.almsRice)})`, en: 'Buy a parcel of cooked rice and offer it', ok: !done && host.money() >= PRICE.almsRice, reason, go: () => { if (pay(PRICE.almsRice, ['ဆွမ်းဖိုး', 'Rice to offer'])) give(); } },
        ];
      },
    },
    {
      id: 'drop', r: 1.1, pos: () => { const d = s.parcel && dropAt.get(s.parcel.to); return d ? v3(d.x, ground.surface(d.x, d.z) + 1, d.z) : null; },
      name: () => `အထုပ်ပို့ရမယ့်နေရာ · Deliver here`, state: () => drop()?.en ?? '',
      menu: () => {
        const d = s.parcel && dropAt.get(s.parcel.to);
        return d ? [{ my: 'အထုပ် ပေးမယ်', en: 'Hand over the parcel', ok: Math.hypot(d.x - p.x, d.z - p.z) < 5, reason: 'နီးနီးသွားပါ · Go closer', go: deliver }] : [];
      },
    },
    {
      id: 'house', r: 1.2, pos: () => v3(step.x, ground.surface(step.x, step.z) + 1.4, step.z),
      name: () => (s.owned.house ? 'ကိုယ့်အိမ် · Your house' : 'ရောင်းရန်အိမ် · House for sale'),
      state: () => (s.owned.house ? 'ဇီးကုန်း · Zee Kone' : `သော့ ကိုမင်းဆီမှာ · Ko Min has the key · ${ks(s.flags.neighbour ? PRICE.houseNeighbour : PRICE.house)}`),
      menu: () => (s.owned.house ? [
        { my: 'မိုးလင်းထိ အိပ်မယ် (၀၅:၀၀)', en: 'Sleep until first light (05:00)', ok: true, go: () => host.pass(((300 - host.minutes() % 1440) + 1440) % 1440 || 1440) },
        { my: 'တစ်နာရီ နားမယ်', en: 'Rest for an hour', ok: true, go: () => host.pass(60) },
      ] : []),
    },
    {
      id: 'board', r: 0.8, pos: () => (s.missions.bell?.step === 'board' && !s.missions.bell.end ? v3(BOARD.x, BOARD_Y + 0.1, BOARD.z) : null),
      name: () => (host.mended?.() ? 'ဝရန်တာက ပျဉ် · The board you nailed down' : 'ချောင်နေတဲ့ ပျဉ် · The loose board'), state: () => 'အောက်မှာ တစ်ခုခု ရှိတယ် · something is under it',
      menu: () => (host.free() ? [{ my: 'ပျဉ်ကို လှန်ကြည့်မယ်', en: 'Lift the board', ok: p.y > BOARD_Y - 0.6, reason: 'လှေကားက ဝရန်တာပေါ် တက်ပါ · Climb the stairs to the veranda', go: () => host.say(openBox(ctx)) }] : []),
    },
    {
      id: 'frame', r: 1, pos: () => bell.frameAt(),
      name: () => (bellHere() ? 'သဇင်ခေါင်းလောင်း · The bell of Thazin' : 'ခေါင်းလောင်းတိုင် · An empty bell frame'),
      state: () => (bellHere() ? '' : 'ဆယ်နှစ် တိတ်နေခဲ့ပြီ · silent these ten years'),
      menu: () => {
        const m = s.missions.bell;
        if (!host.free() || !m) return [];
        const ringIt = () => { bell.swing(); sound('bigbell', bell.frameAt()); };
        if (m.end) return [{ my: 'ခေါင်းလောင်း ထိုးမယ်', en: 'Strike the bell', ok: true, go: ringIt }];
        if (m.step === 'carry') return [{ my: 'လျှာပြန်တပ်ပြီး ခေါင်းလောင်း ချိတ်မယ်', en: 'Put back its tongue and hang the bell', ok: true, go: () => {
          s.flags.bellLamps = 0;
          ctx.go('bell', 'lamps');
          host.toast('သတင်းက တစ်ရွာလုံး ပြန့်သွားပြီ။ ဒီည ဆီမီးထွန်းကြမယ် · Word runs through the village: tonight, the lamps', true);
        } }];
        const wait = { my: 'ညနေစောင်းထိ သစ်ပင်အောက်မှာ စောင့်မယ်', en: 'Wait under the trees till dusk', ok: true, go: () => host.pass((((18 * 60 - host.minutes() % 1440) + 1440) % 1440) || 1440) };
        if (!['lamps', 'tell', 'strike'].includes(m.step)) return [];
        if (!bell.gathered(hour())) return [wait];
        if (m.step === 'tell') return [{ my: 'ဦးဖိုးသာနဲ့ စကားပြောမယ်', en: 'Speak with U Phoe Thar', ok: true, go: () => host.say(gathering(ctx)) }];
        if (m.step === 'strike') return [{ my: 'ခေါင်းလောင်း ထိုးပြီး အမျှဝေမယ်', en: 'Strike the bell and share the merit', ok: true, go: () => {
          ringIt();
          bubbles.say(() => ({ x: p.x, y: p.y + 2.1, z: p.z }), ['အမျှ… အမျှ… အမျှ…', 'Share in this merit…'], 3, 'man#1');
          const line = strike(ctx);
          if (line) setTimeout(() => host.say(line), 1800);
        } }];
        return [];
      },
    },
    {
      id: 'lampwick', r: 0.7, pos: () => { const l = s.missions.bell?.step === 'lamps' && !s.missions.bell.end && bell.gathered(hour()) ? bell.lampAt(p) : null; return l ? v3(l.at.x, l.at.y + 0.3, l.at.z) : null; },
      name: () => 'ဆီမီးခွက် · An oil lamp', state: () => '',
      menu: () => (host.free() ? [{ my: 'ဆီမီး ထွန်းမယ်', en: 'Light the lamp', ok: true, go: () => {
        const l = bell.lampAt(p);
        if (!l) return;
        s.flags.bellLamps = (s.flags.bellLamps ?? 0) | 1 << l.i;
        sound('bell', l.at);
        if (bell.lampAt(p)) keep(); else ctx.go('bell', 'tell');
      } }] : []),
    },
    ...doing.things,
    ...boards.things,
    ...fest.things,
    ...shops.things,
    {
      id: 'stall', r: 1.1, pos: () => v3(stallSpot.x, ground.surface(stallFront.x, stallFront.z) + 1.9, stallSpot.z),
      name: () => (s.owned.stall ? 'ကိုယ့်ဆိုင်ခန်း · Your stall' : 'ဒေါ်သန်းရဲ့ ဆိုင်ခန်း · Daw Than’s stall'),
      state: () => { if (s.owned.stall) { trade(s, host.minutes()); return `ရောင်းရငွေ · takings ${ks(s.owned.stall.till)} · ${stallHours}`; } return `ရောင်းမည် · for sale · ${ks(s.goodwill >= 15 ? PRICE.stallFriend : PRICE.stall)}`; },
      menu: () => [],
    },
  ];

  // -----------------------------------------------------------------------

  let lastX = p.x;
  let lastZ = p.z;
  let vx = 0;
  let vz = 0;
  let turn = 0;
  let hail = 4;
  const hailed = new Map<string, number>();
  let told = false;
  let settled = 0;
  let mapDots: { x: number; z: number; color: string }[] = [];
  let slow = 0;

  /** Someone the player knows calls out as they go by. */
  function hails(dt: number) {
    hail -= dt;
    if (hail > 0 || !host.free()) return;
    hail = 1;
    for (const t of folk.all) {
      if (t.indoors || !t.avatar?.root.visible || folk.talking === t || folk.puppet(t)) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d > 7 || d < 2.5 || host.minutes() - (hailed.get(t.r.id) ?? -999) < 240) continue;
      hailed.set(t.r.id, host.minutes());
      hail = 7;
      t.look = { x: p.x, z: p.z, t: 2.5 };
      const who = host.name();
      const line: T2 = !s.met[t.r.id] ? ['မင်္ဂလာပါ။', 'Mingalaba.'] : s.goodwill <= -8 ? ['…သူပဲ။', '…That’s the one.'] : s.goodwill >= 8 ? [`ဟေ့ ${who}! နေကောင်းလား။`, `Hey, ${who}! How are you?`] : ['ဘယ်သွားမလို့လဲ။', 'Where are you off to?'];
      bubbles.say(() => (t.indoors ? null : { x: t.x, y: t.y + (t.stand.sit && !t.route ? 1.45 : 1.85), z: t.z }), line, undefined, t.r.name[0]);
      return;
    }
  }

  return {
    things, ctx, clear,
    /** The timing game, for whoever needs one. */
    ring: game,
    greeting, extra, next,
    /** A story, a parcel, a race or a passenger is being followed; otherwise the farm says what comes next. */
    get tracking() { return s.tracked !== null || !!doing.target || fest.playing; },
    journalOpen: () => journal.isOpen,
    /** A game of timing, a shop's counter or a board has the screen. */
    get busy() { return game.on || shops.isOpen || boards.isOpen; },
    shops, boards,
    /** Where to look from while a board is being played; null otherwise. */
    camera: () => boards.camera(),
    /** Gives up the fare, the race or whatever else is under way. */
    stopJobs() { doing.cancel(); fest.cancel(); },
    /** A click on the view, -1 to 1 each way: a throw, while there is something to throw. */
    tap: (x: number, y: number) => fest.tap(x, y),
    key(code: string) {
      if (game.key(code) || boards.key(code) || shops.key(code) || fest.key(code)) return true;
      if (shops.isOpen) return false;
      if (code === 'KeyJ') { if (journal.isOpen) journal.close(); else view(); return true; }
      if (code === 'Escape' && journal.isOpen) { journal.close(); return true; }
      return false;
    },
    /** Dots for the corner map: people with something to ask. */
    dots: () => [...mapDots, ...doing.dots(), ...fest.dots()],
    /** The guide line for the map, while there is a passenger. */
    get route() { return doing.route; },
    /** Pedestrians, for drivers to brake for. */
    walkers: () => [...people.walking(), ...doing.extras().filter((e) => e.y > p.y - 20 && !e.sit).map((e) => ({ x: e.x, z: e.z }))],
    /** The leading monk while a round is near the player, or null. */
    monks: () => (people.lead ? { x: people.lead.x, y: people.lead.y, z: people.lead.z } : null),
    /** Clears the streets of the unnamed, or lets them come back. */
    set deserted(v: boolean) { people.empty = v; },
    startle: (x: number, z: number) => people.startle(x, z),
    /** The player's vehicle has run into someone: they are thrown clear. How many. */
    knock: (c: Striker) => people.knock(c),
    /** A passenger is aboard; and one has just got out. */
    get hired() { return doing.hired; },
    /** Whether passengers may ask the player for a ride. */
    get taxi() { return doing.taxi; },
    set taxi(on: boolean) { doing.taxi = on; },
    get alighting() { return doing.alighting; },
    /** The bell on the pagoda green, for a mood that tells more about it. */
    bell: { frame: bell.frame, turn: bell.turn, ring() { bell.swing(); sound('bigbell', bell.frameAt()); }, stay(on: boolean) { bell.stay(on); } },
    endTalk() { people.talking = null; },
    /** `hand` is where a parcel is carried, null when it is out of sight; `vehicles` are other fast things on the road; `rain` is 0 to 1. */
    update(dt: number, time: number, hand: THREE.Object3D | null, vehicles: Danger[] = [], rain = 0) {
      const k = Math.min(1, dt * 8);
      const jump = Math.hypot(p.x - lastX, p.z - lastZ) > 5;
      if (dt > 0 && !jump) { vx += ((p.x - lastX) / dt - vx) * k; vz += ((p.z - lastZ) / dt - vz) * k; } else { vx = vz = 0; }
      lastX = p.x;
      lastZ = p.z;
      barkRest -= dt;
      people.update(dt, p.x, p.z, host.minutes(), [{ x: p.x, z: p.z, vx, vz, speed: Math.hypot(vx, vz), driven: !!host.vehicle?.() }, ...vehicles], rain);
      hails(dt);
      // a new life begins with a word about how things stand
      if (!told && host.free()) {
        settled += dt;
        if (settled > 2.5 && host.saying?.() !== true) { told = true; if (host.stories === 'all' && !s.missions.bell && !s.flags.prologue) host.say(prologue(ctx)); }
      }
      game.update(dt);
      shops.update(dt);
      host.pose?.(game.on ? doing.pose : shops.eating ? 'eat' : boards.isOpen ? 'sit' : null);
      doing.update(dt, time, hand);
      people.extras = doing.extras();
      bell.update(dt, time, hour(), p, hand);
      fest.update(dt, time, people.empty);
      boards.update(dt, people.empty);
      bubbles.update(dt, camera);
      parcelMesh.visible = !!s.parcel && !!hand && host.free();
      if (parcelMesh.visible) { hand!.getWorldPosition(parcelMesh.position); }
      // markers
      turn += dt * 1.8;
      const target = next()?.at ?? null;
      const far = target ? Math.hypot(target.x - p.x, target.z - p.z) : Infinity;
      ring.visible = gem.visible = far < 140;
      if (target && ring.visible) {
        const y = ground.surface(target.x, target.z);
        ring.position.set(target.x, y + 0.05, target.z);
        ring.scale.setScalar(1 + Math.sin(time * 2.4) * 0.06);
        gem.position.set(target.x, y + 2.25 + Math.sin(time * 2) * 0.06, target.z);
        gem.rotation.y = turn;
        gem.scale.setScalar(Math.max(1, far / 22));
      }
      slow -= dt;
      if (slow <= 0) {
        slow = 0.5;
        const givers = host.free() ? offers().map((m) => resident(m.giver)).filter((t): t is Townsman => !!t && !t.indoors) : [];
        mapDots = givers.map((t) => ({ x: t.x, z: t.z, color: '#8fe3c8' }));
        givers.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
        marks.forEach((m, i) => { const t = givers[i]; m.userData.t = t && Math.hypot(t.x - p.x, t.z - p.z) < 60 ? t : null; });
      }
      for (const m of marks) {
        const t = m.userData.t as Townsman | null;
        m.visible = !!t && t !== target;
        if (t) { m.position.set(t.x, t.y + (t.stand.sit && !t.route ? 1.75 : 2.1), t.z); m.rotation.y = turn; }
      }
    },
    save: () => { if (host.saving()) saveLiving(s); },
    /** Where the player's own bed is, for tests. */
    debug: { doing: () => doing, fest, bell, game, get state() { return s; }, set state(v: LivingState) { s = v; }, reset() { s = fresh(); }, ctx, host, people, house, step, bed, stallFront, dropAt, deliver, openHours, marketTraders },
  };
}

function span(path: P2[]) {
  let L = 0;
  for (let i = 1; i < path.length; i++) L += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return L;
}

export type Living = ReturnType<typeof createLiving>;
