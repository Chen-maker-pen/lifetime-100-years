import * as THREE from 'three';
import { audio } from '../audio';
import { makeBunch } from '../dreams/ricekit';
import type { T2 } from '../living/missions';
import type { MoodHost, MoodThing } from '../mood/types';
import type { Counter } from '../shops/panel';
import { Avatar, type Work as Pose } from '../thazin/avatar';
import { groundHeight } from '../thazin/terrain';
import { addObstacle } from '../thazin/physics';
import { F, toFarm, VILLAGE } from '../trip/layout';
import { signBoard } from '../trip/world';
import { myNum } from '../trip/ui';
import { makeBeast, type Body } from './beasts';
import { SOLD } from './crops';
import type { Deed } from './keys';
import { PENS, TRADER } from './places';
import type { Beast, BeastKind, FarmState } from './state';

// Animals to raise: cattle that give milk and draw the plough, pigs to fatten,
// a dog and a cat for company. Everything is done by hand: grass is cut with the
// sickle and carried to them, they are brushed, stroked and milked. A hungry
// animal sulks and stops growing, and that is the worst that happens to it.

interface Kind {
  name: T2; icon: string;
  /** Kyat for a young one and for a grown one; no second price where only young ones are sold. */
  price: number; grown?: number;
  /** Game minutes on a full stomach until it is grown. */
  age: number;
  /** How small it is when it comes. */
  small: number;
  walk: number;
  about: T2;
  names: T2[];
}
export const KINDS: Record<BeastKind, Kind> = {
  buffalo: { name: ['ကျွဲ', 'Buffalo'], icon: '🐃', price: 45_000, grown: 85_000, age: 900, small: 0.55, walk: 0.8, about: ['စီးလို့ရတယ်၊ လယ်ထွန်ရင် မြန်တယ်', 'Ride it, and it ploughs faster than oxen'], names: [['ညိုကြီး', 'Nyo Gyi'], ['မိုးမည်း', 'Moe Me'], ['ဗိုလ်ချုပ်', 'The General']] },
  cow: { name: ['နွားမ', 'Cow'], icon: '🐄', price: 38_000, grown: 72_000, age: 720, small: 0.58, walk: 0.8, about: ['ကြီးရင် နို့ညှစ်ရောင်းလို့ရတယ်', 'Gives milk to sell once she is grown'], names: [['ရွှေနီ', 'Shwe Ni'], ['နို့ပြည့်', 'Noh Pyay'], ['စံပယ်', 'Jasmine']] },
  pig: { name: ['ဝက်', 'Pig'], icon: '🐖', price: 12_000, age: 840, small: 0.42, walk: 0.7, about: ['ဝအောင်ကျွေးပြီး ပြန်ရောင်း', 'Fatten it and sell it by weight'], names: [['ဖက်တီး', 'Fatty'], ['ပန်းရောင်', 'Pinky'], ['ဗိုက်ပူ', 'Tubby'], ['အိုဗာ', 'Ova']] },
  dog: { name: ['ခွေး', 'Dog'], icon: '🐕', price: 4_000, age: 600, small: 0.55, walk: 1.5, about: ['နောက်က လိုက်တယ်၊ မြေကြီးထဲက ပစ္စည်း တူးတတ်တယ်', 'Follows you, and digs things up'], names: [['နီလေး', 'Ni Lay'], ['ဖိုးကျား', 'Hpo Kya'], ['ဝက်ဝံ', 'Bear']] },
  cat: { name: ['ကြောင်', 'Cat'], icon: '🐈', price: 3_000, age: 480, small: 0.55, walk: 1.2, about: ['ကြွက်ဖမ်းတော့ သီးနှံ မလျော့ဘူး', 'Catches mice, so more of the harvest is left'], names: [['ရွှေဝါ', 'Shwe Wa'], ['မိညို', 'Mi Nyo'], ['ကော်ဖီ', 'Coffee']] },
};
/** As many as there is room for. */
const MOST = 12;
/** Game minutes a meal lasts, between milkings, and between a dog's finds. */
const MEAL = 600, MILK = 360, FIND = 600;
const SCRAPS = 300, BRAN = 500, VISS = 620;
/** Squeezes to a pail. */
const PAIL = 7;
/** Game minutes until a tuft that was cut has grown again. */
const REGROW = 160;
type Spot = { x: number; z: number };
const TUFTS: Spot[] = [[-20, 41.6], [-22.6, 42.3], [-25.2, 41.4], [-28, 42.2], [-30.4, 44.5], [-30.3, 48.4], [-30.5, 52.6], [-27.5, 57.6], [-23.4, 57.8], [-19.4, 57.3], [-15.2, 57.6], [-11, 55], [-10.8, 50.6], [-19.5, 46.9]].map(([x, z]) => ({ x, z }));

export function createAnimals(host: MoodHost, s: FarmState, o: { counter: Counter; now(): number; save(): void }) {
  const { p, game: G } = host;
  const yard = host.world.farmyard;
  const now = o.now;
  const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
  const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
  const me = () => toFarm(p.x, p.z);

  // -------------------------------------------------------------------
  // The pens
  const { wood, darkWood, bamboo } = host.world.materials;
  const thatch = new THREE.MeshStandardMaterial({ color: '#a08a58', roughness: 1 });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = yard) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; parent.add(q); return q; };
  function rail(x0: number, z0: number, x1: number, z1: number) {
    const long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(long / 2)), turn = Math.atan2(x1 - x0, z1 - z0);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 7), darkWood, n + 1);
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, groundHeight(x, z) + 0.5, z)); }
    posts.castShadow = true;
    posts.computeBoundingSphere();
    yard.add(posts);
    const y = groundHeight((x0 + x1) / 2, (z0 + z1) / 2);
    for (const up of [0.42, 0.85]) mesh(new THREE.CylinderGeometry(0.032, 0.032, long, 6).rotateX(Math.PI / 2), bamboo, (x0 + x1) / 2, y + up, (z0 + z1) / 2).rotation.y = turn;
    addObstacle(x0, z0, x1, z1, { maxY: 1.2, pad: 0.18 });
  }
  /** A fence with a gap to walk in by, on the side towards the path or the orchard. */
  function pen(r: { x0: number; x1: number; z0: number; z1: number }, gate: number) {
    rail(r.x0, r.z0, r.x0, r.z1);
    rail(r.x0, r.z1, r.x1, r.z1);
    rail(r.x1, r.z0, r.x1, r.z1);
    rail(r.x0, r.z0, gate - 1, r.z0);
    rail(gate + 1, r.z0, r.x1, r.z0);
  }
  function shed(x: number, z: number, w: number, d: number) {
    const y = groundHeight(x, z), g = new THREE.Group();
    g.position.set(x, y, z);
    for (const a of [-1, 1]) for (const b of [-1, 1]) mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.3, 7), darkWood, a * (w / 2 - 0.2), 1.1, b * (d / 2 - 0.2), g);
    for (const b of [-1, 1]) { const roof = mesh(new THREE.BoxGeometry(w + 0.5, 0.1, d / 2 + 0.55), thatch, 0, 2.5, b * (d / 4 + 0.05), g); roof.rotation.x = b * 0.42; host.world.farm.occluders.push(roof); }
    yard.add(g);
  }
  function trough(x: number, z: number) {
    const y = groundHeight(x, z);
    mesh(new THREE.BoxGeometry(1.7, 0.28, 0.5), wood, x, y + 0.2, z);
    mesh(new THREE.BoxGeometry(1.55, 0.02, 0.36), new THREE.MeshStandardMaterial({ color: '#5d8ba0', roughness: 0.1 }), x, y + 0.33, z);
  }
  const C = PENS.cattle, P = PENS.pigs;
  const gates = { cattle: { x: C.x1 - 2, z: C.z0 }, pigs: { x: P.x0 + 2.2, z: P.z0 } };
  pen(C, gates.cattle.x);
  pen(P, gates.pigs.x);
  shed(C.x0 + 2.4, C.z1 - 2.2, 4.2, 3.4);
  shed(P.x1 - 1.6, P.z1 - 1.6, 2.8, 2.6);
  trough(C.x0 + 2.2, C.z0 + 1.2);
  trough(P.x1 - 1.4, P.z0 + 1);
  const mud = mesh(new THREE.CircleGeometry(1.3, 22).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4d3a29', roughness: 0.45 }), P.x0 + 1.8, groundHeight(P.x0 + 1.8, P.z1 - 2) + 0.03, P.z1 - 2);
  mud.castShadow = false;
  const sign = signBoard('မွေးမြူရေးခြံ', 'The animals', '#33543a', '#f2e6bd', 1.7, 0.52);
  sign.position.set(-11.2, groundHeight(-11.2, 47) + 1.5, 47);
  sign.rotation.y = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.8, 7), darkWood, -11.25, groundHeight(-11.2, 47) + 0.8, 47);
  yard.add(sign);

  // Grass to cut for them
  const tufts = TUFTS.map((q, i) => { const t = makeBunch(); t.scale.set(2.8, 2.6, 2.8); t.position.set(q.x, groundHeight(q.x, q.z), q.z); t.rotation.y = i * 1.7; yard.add(t); return { ...q, t, back: -1e9 }; });

  // The man who deals in them
  const trader = new Avatar({ outfit: 'longyi', model: 'elder', old: true, shirt: '#d7c7a0', longyi: '#4a2f55', hat: true });
  trader.who = 'ဦးဖိုးထောင်';
  { const q = F(TRADER.x, TRADER.z); trader.root.position.set(q.x, host.world.surface(q.x, q.z), q.z); trader.root.rotation.y = Math.PI / 2; host.scene.add(trader.root); }

  // -------------------------------------------------------------------
  // The animals themselves
  interface Live { b: Beast; body: Body; x: number; z: number; h: number; to: Spot; wait: number; seed: number; at: THREE.Vector3; icon: THREE.Sprite; mood: string; }
  const live: Live[] = [];
  const icons = new Map<string, THREE.Texture>();
  function picture(e: string) {
    let t = icons.get(e);
    if (!t) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff8e8e6'; g.beginPath(); g.arc(32, 32, 29, 0, 7); g.fill();
      g.font = '34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 32, 35);
      icons.set(e, t = new THREE.CanvasTexture(c));
      t.colorSpace = THREE.SRGBColorSpace;
    }
    return t;
  }
  const home = (b: Beast) => (b.kind === 'pig' ? PENS.pigs : b.kind === 'dog' || b.kind === 'cat' ? PENS.yard : PENS.cattle);
  const size = (b: Beast) => { const k = KINDS[b.kind]; return k.small + (1 - k.small) * Math.min(1, b.grown / k.age); };
  const adult = (b: Beast) => b.grown >= KINDS[b.kind].age;
  const full = (b: Beast) => now() - b.fed < MEAL;
  const dirty = (b: Beast) => now() - b.clean > 900;
  const milky = (b: Beast) => b.kind === 'cow' && adult(b) && full(b) && now() - b.gave >= MILK;
  const found = (b: Beast) => b.kind === 'dog' && full(b) && b.love >= 25 && now() - b.gave >= FIND;
  const weight = (b: Beast) => Math.round(6 + 74 * Math.min(1, b.grown / KINDS.pig.age));
  const worth = (b: Beast) => (b.kind === 'pig' ? weight(b) * VISS : Math.round(KINDS[b.kind].price * 0.8 + (KINDS[b.kind].grown! * 0.85 - KINDS[b.kind].price * 0.8) * Math.min(1, b.grown / KINDS[b.kind].age)));
  function spot(r: { x0: number; x1: number; z0: number; z1: number }): Spot { return { x: r.x0 + 1 + Math.random() * (r.x1 - r.x0 - 2), z: r.z0 + 1 + Math.random() * (r.z1 - r.z0 - 2) }; }
  function bring(b: Beast, at?: Spot) {
    const body = makeBeast(b.kind), q = at ?? spot(home(b));
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, transparent: true, fog: false, toneMapped: false }));
    icon.scale.setScalar(0.34);
    icon.visible = false;
    yard.add(body.root, icon);
    live.push({ b, body, ...q, h: Math.random() * 6, to: q, wait: Math.random() * 4, seed: Math.random() * 9, at: new THREE.Vector3(), icon, mood: '' });
  }
  for (const b of s.beasts) bring(b);
  const fresh = (kind: BeastKind, grown: boolean): Beast => {
    const k = KINDS[kind], used = s.beasts.filter((b) => b.kind === kind).length;
    return { kind, name: k.names[used % k.names.length].join(' · ') + (used >= k.names.length ? ` ${used + 1}` : ''), born: now(), fed: now() - MEAL + 120, clean: now(), stroked: -1e9, gave: now() - MILK + 30, grown: grown ? k.age : 0, love: 10, along: kind === 'dog' };
  };
  function add(kind: BeastKind, grown: boolean, at?: Spot) { const b = fresh(kind, grown); s.beasts.push(b); bring(b, at); o.save(); return b; }

  // A puppy without a home, for whoever has no animals yet
  const stray = s.told.puppy ? null : { body: makeBeast('dog'), x: -11.5, z: 41.5 };
  if (stray) { stray.body.root.scale.setScalar(0.55); stray.body.root.position.set(stray.x, groundHeight(stray.x, stray.z), stray.z); stray.body.root.rotation.y = -Math.PI / 2; yard.add(stray.body.root); }
  function adopt() {
    if (!stray || s.told.puppy) return;
    s.told.puppy = true;
    stray.body.root.removeFromParent();
    const b = add('dog', false, { x: stray.x, z: stray.z });
    b.love = 30;
    audio.play('dog', null, { level: 0.3, rate: 1.5 });
    host.pop('🐶 ❤️');
    host.toast([`${b.name.split(' · ')[0]} က မင်းရဲ့ခွေး ဖြစ်သွားပြီ။ နောက်က လိုက်လာလိမ့်မယ်`, `${b.name.split(' · ')[1]} is yours now, and will follow you about`]);
  }

  // -------------------------------------------------------------------
  // What is done for them
  let act: { pose: Pose; left: number } | null = null;
  const busy = (pose: Pose, left: number) => { act = { pose, left }; };
  /** Game minute of the last frame. */
  let grew = now();
  let riding: Live | null = null;
  let hitched: Live | null = null;
  /** Milking, or brushing: how far along. */
  let task: { q: Live; what: 'milk' | 'brush'; n: number } | null = null;
  const call = (b: Beast) => { const v = b.kind; if (v === 'dog') audio.play('dog', null, { level: 0.25 }); else if (v === 'cow' || v === 'buffalo') audio.play('ox', null, { level: 0.35, rate: v === 'buffalo' ? 0.85 : 1.05 }); else audio.play(v, null); };
  const love = (b: Beast, n: number) => { b.love = Math.min(100, b.love + n); };

  /** What there is to give it, and what that costs. */
  function meal(b: Beast): { text: T2; take(): boolean } | null {
    if (b.kind === 'dog' || b.kind === 'cat') return G.money >= SCRAPS ? { text: [`ထမင်းနဲ့ငါး ကျွေးမယ် (${ks(SCRAPS)})`, 'Feed it rice and fish'], take: () => host.pay(SCRAPS, ['အစာ', 'A meal of rice and fish']) } : null;
    if (s.grass > 0) return { text: [`မြက်ကျွေးမယ် (${myNum(s.grass)} စည်း ရှိ)`, `Feed it grass, ${s.grass} left`], take: () => { s.grass--; return true; } };
    if (b.kind !== 'pig') return null;
    // whatever is cheapest of the harvest
    const veg = SOLD.filter((id) => (s.store[id] ?? 0) >= 3)[0];
    if (G.money >= BRAN) return { text: [`ဖွဲနုကျွေးမယ် (${ks(BRAN)})`, 'Feed it rice bran'], take: () => host.pay(BRAN, ['ဖွဲနု', 'Rice bran']) };
    return veg ? { text: ['ဟင်းရွက်ကျွေးမယ်', 'Feed it vegetables'], take: () => { s.store[veg]! -= 3; if (!s.store[veg]) delete s.store[veg]; return true; } } : null;
  }
  function feed(q: Live) {
    const m = meal(q.b);
    if (!m || full(q.b) || !m.take()) return;
    q.b.fed = now();
    love(q.b, 6);
    busy('bend', 0.8);
    q.to = { x: q.x, z: q.z };
    q.wait = 6;
    call(q.b);
    host.pop(`${KINDS[q.b.kind].icon} ❤️`);
    o.save();
  }
  function stroke(q: Live) {
    busy('hand', 0.8);
    q.wait = Math.max(q.wait, 2.5);
    if (found(q.b)) {
      q.b.gave = now();
      const n = 500 + Math.floor(Math.random() * 5) * 500;
      host.earn(n, [`${q.b.name.split(' · ')[0]} တူးတွေ့တာ`, `${q.b.name.split(' · ')[1]} dug something up`]);
    }
    if (now() - q.b.stroked > 30) { love(q.b, 3); q.b.stroked = now(); }
    call(q.b);
    host.pop('❤️');
  }
  function brush(q: Live) {
    if (task?.q !== q || task.what !== 'brush') task = { q, what: 'brush', n: 0 };
    busy('hand', 0.45);
    host.sound.swish();
    q.wait = 3;
    if (++task.n < 4) return;
    task = null;
    q.b.clean = now();
    love(q.b, 5);
    host.pop('✨ ❤️');
  }
  function milk(q: Live) {
    if (task?.q !== q || task.what !== 'milk') task = { q, what: 'milk', n: 0 };
    busy('bend', 0.34);
    audio.play('fest.water', null, { level: 0.12, rate: 1.8 + (task.n % 2) * 0.25 });
    q.wait = 3;
    if (++task.n < PAIL) return;
    task = null;
    q.b.gave = now();
    const n = 3 + Math.floor(q.b.love / 30);
    s.store.milk = (s.store.milk ?? 0) + n;
    s.picked.milk = (s.picked.milk ?? 0) + n;
    love(q.b, 2);
    host.pop(`🥛 +${n}`);
    o.save();
  }
  function mount(q: Live) {
    riding = q;
    task = null;
    const at = F(q.x, q.z);
    host.setPose(at.x, at.z, q.h + Math.PI);
    call(q.b);
  }
  function dismount() {
    const q = riding;
    if (!q) return;
    riding = null;
    q.to = { x: q.x, z: q.z };
    q.wait = 3;
    const f = me(), h = p.heading;
    const at = F(f.x + Math.cos(h) * 1.1, f.z - Math.sin(h) * 1.1);
    const to = host.world.walkable(at.x, at.z, p.y) ? at : { x: p.x, z: p.z };
    host.setPose(to.x, to.z, h);
  }
  function sell(q: Live) {
    const n = worth(q.b), name = q.b.name.split(' · ');
    s.beasts = s.beasts.filter((b) => b !== q.b);
    live.splice(live.indexOf(q), 1);
    q.body.root.removeFromParent();
    q.icon.removeFromParent();
    host.earn(n, [`${name[0]} ရောင်းရငွေ`, `${name[1]} sold`]);
    o.save();
  }

  // -------------------------------------------------------------------
  // Buying one
  let said: T2 = ['ကျွဲ၊ နွား၊ ဝက်၊ ခွေး၊ ကြောင် အကုန်ရှိတယ်။ ဘယ်ကောင် ကြိုက်လဲ။', 'Buffalo, cow, pig, dog or cat. Which one takes your fancy?'];
  function shop() {
    const room = s.beasts.length < MOST;
    const buy = (kind: BeastKind, grown: boolean, price: number) => () => {
      if (!host.pay(price, KINDS[kind].name)) return;
      const q = add(kind, grown);
      call(q);
      said = [`${q.name.split(' · ')[0]} လို့ ခေါ်တယ်။ ခြံထဲ ပို့ထားပြီ။ နေ့တိုင်း အစာကျွေးနော်။`, `This one is called ${q.name.split(' · ')[1]}. It is in the yard already. Feed it every day.`];
      shop();
    };
    o.counter.show({
      shop: ['တိရစ္ဆာန် ရောင်းဝယ်ရေး', 'Animals for sale'], keeper: ['ဦးဖိုးထောင်', 'U Hpo Htaung'], says: room ? said : ['ခြံပြည့်နေပြီ။ တစ်ကောင်ကောင် ရောင်းပြီးမှ လာခဲ့။', 'Your yard is full. Sell one first.'], money: ks(G.money),
      cards: (Object.keys(KINDS) as BeastKind[]).map((kind) => {
        const k = KINDS[kind];
        return {
          pic: `beast-${kind}`, my: k.name[0], en: k.name[1], price: ks(k.price), note: k.about,
          buttons: [
            { label: ['အငယ်', k.grown ? `Young · ${ks(k.price)}` : 'Young'] as T2, off: !room || G.money < k.price, go: buy(kind, false, k.price) },
            ...(k.grown ? [{ label: ['အကြီး', `Grown · ${ks(k.grown)}`] as T2, off: !room || G.money < k.grown, go: buy(kind, true, k.grown) }] : []),
          ],
        };
      }), asks: [],
    });
  }

  // -------------------------------------------------------------------
  // To point at, and to click
  function state(q: Live): string {
    const b = q.b, k = KINDS[b.kind], out: string[] = [];
    out.push(b.kind === 'pig' ? `${myNum(weight(b))} ပိဿာ · ${weight(b)} viss` : adult(b) ? 'ကြီးပြီ · grown' : `${myNum(Math.floor(b.grown / k.age * 100))}% ကြီး · ${Math.floor(b.grown / k.age * 100)}% grown`);
    out.push(full(b) ? 'ဗိုက်ဝနေ · full' : 'ဗိုက်ဆာနေ · hungry');
    if (milky(b)) out.push('နို့ညှစ်လို့ရပြီ · ready to milk');
    out.push(`❤️ ${Math.round(b.love)}`);
    return out.join(' · ');
  }
  const approach = (q: Live, then: () => void) => () => { const f = me(); if (gap(f, q) < 2.3) { face(q); then(); } else { q.wait = 12; q.to = { x: q.x, z: q.z }; host.walkTo(`${q.b.name.split(' · ')[0]}ဆီ / To ${q.b.name.split(' · ')[1]}`, F(q.x, q.z), 1.5, () => { face(q); then(); }); } };
  const face = (q: Spot) => { const f = me(); p.heading = Math.atan2(q.x - f.x, q.z - f.z); };
  function menu(q: Live): ReturnType<MoodThing['menu']> {
    const b = q.b, m = meal(b), pet = b.kind === 'dog' || b.kind === 'cat';
    if (riding === q) return [{ my: 'ဆင်းမယ်', en: 'Get down', ok: true, go: dismount }];
    return [
      ...(milky(b) ? [{ my: 'နို့ညှစ်မယ်', en: 'Milk her: Space, again and again', ok: true, go: approach(q, () => milk(q)) }] : []),
      { my: m ? m.text[0] : pet ? 'အစာကျွေးမယ်' : 'မြက်ကျွေးမယ်', en: m ? m.text[1] : 'Feed it', ok: !full(b) && !!m, reason: full(b) ? 'ဗိုက်ဝနေတယ် · It is full' : pet ? 'ငွေမလောက် · Not enough kyat' : 'မြက်အရင်ရိတ်ပါ။ ခြံနားမှာ ပေါက်တယ် · Cut some grass by the pens first', go: approach(q, () => feed(q)) },
      { my: 'ပွတ်ပေးမယ်', en: 'Stroke it', ok: true, go: approach(q, () => stroke(q)) },
      ...(b.kind === 'buffalo' ? [{ my: 'စီးမယ်', en: 'Ride it', ok: adult(b), reason: 'ငယ်သေးတယ် · Too young yet', go: approach(q, () => mount(q)) }] : []),
      ...(b.kind !== 'pig' ? [b.along ? { my: 'ဒီမှာ နေခဲ့', en: 'Stay here', ok: true, go: () => { b.along = false; o.save(); } } : { my: 'နောက်က လိုက်ခဲ့', en: 'Come with me', ok: true, go: () => { b.along = true; call(b); o.save(); } }] : []),
      ...(pet ? [] : [{ my: `ဦးဖိုးထောင်ကို ရောင်းမယ်`, en: `Sell it to U Hpo Htaung (${ks(worth(b))})`, ok: true, go: () => host.say({ who: 'ဦးဖိုးထောင် · U Hpo Htaung', my: `“${b.name.split(' · ')[0]} ကို ${ks(worth(b))} ပေးမယ်။ တကယ် ရောင်းမှာလား။”`, en: `“${ks(worth(b))} for ${b.name.split(' · ')[1]}. Are you sure?”`, choices: [{ my: 'ရောင်းမယ်', en: 'Sell', pick: () => { if (live.includes(q)) sell(q); return null; } }, { my: 'မရောင်းတော့ဘူး', en: 'I will keep it', pick: () => null }] }) }]),
    ];
  }
  const traderAt = trader.root.position;
  const things: MoodThing[] = [
    ...Array.from({ length: MOST }, (_, i): MoodThing => ({
      id: `beast-${i}`, r: 0.6, shy: () => (live[i]?.b.along ? 1.3 : 0),
      pos: () => { const q = live[i]; return q && yard.visible && q !== hitched && q !== riding ? q.at : null; },
      name: () => live[i]?.b.name ?? '', state: () => (live[i] ? state(live[i]) : ''), menu: () => (live[i] ? menu(live[i]) : []),
    })),
    { id: 'beast-trader', r: 0.6, pos: () => (yard.visible ? traderAt.clone().setY(traderAt.y + 1) : null), name: () => 'ဦးဖိုးထောင် · U Hpo Htaung', state: () => 'ကျွဲ၊ နွား၊ ဝက်၊ ခွေး၊ ကြောင် ရောင်း · sells animals', menu: () => [{ my: 'တိရစ္ဆာန် ကြည့်မယ်', en: 'See what he has', ok: true, go: () => { if (Math.hypot(p.x - traderAt.x, p.z - traderAt.z) < 2.6) shop(); else host.walkTo('ဦးဖိုးထောင်ဆီ / To U Hpo Htaung', { x: traderAt.x, z: traderAt.z }, 1.6, shop); } }] },
    { id: 'beast-stray', r: 0.6, pos: () => (stray && !s.told.puppy && yard.visible ? new THREE.Vector3(F(stray.x, 0).x, VILLAGE.y + groundHeight(stray.x, stray.z) + 0.3, F(0, stray.z).z) : null), name: () => 'ခွေးပေါက်လေး · A puppy', state: () => 'ပိုင်ရှင်မရှိဘူး · nobody’s', menu: () => [{ my: 'အိမ်ခေါ်မယ်', en: 'Take it home', ok: true, go: () => host.walkTo('ခွေးပေါက်လေးဆီ / To the puppy', F(stray!.x, stray!.z), 1.2, adopt) }] },
  ];

  // -------------------------------------------------------------------
  /** Space beside an animal, or at a tuft of grass. */
  function deed(): Deed | null {
    if (riding || host.auto.on || !host.afoot()) return null;
    const f = me(), q = live.filter((k) => k !== hitched).reduce<Live | null>((b, k) => (!b || gap(k, f) < gap(b, f) ? k : b), null);
    if (q && gap(q, f) < (q.b.kind === 'buffalo' || q.b.kind === 'cow' ? 2 : 1.5)) {
      const b = q.b, name = b.name.split(' · '), at = (go: () => void) => () => { face(q); go(); };
      if (task?.q === q && task.what === 'milk') return { text: [`နို့ညှစ်မယ် ${myNum(task.n)}/${myNum(PAIL)}`, 'Squeeze'], what: 'milk', go: at(() => milk(q)) };
      const m = full(b) ? null : meal(b);
      if (m) return { text: m.text, go: at(() => feed(q)) };
      if (milky(b)) return { text: ['နို့ညှစ်မယ်', `Milk ${name[1]}`], what: 'milk', go: at(() => milk(q)) };
      if (found(b)) return { text: [`${name[0]} တစ်ခုခု တွေ့ထားတယ်။ ကြည့်မယ်`, `See what ${name[1]} found`], go: at(() => stroke(q)) };
      if (dirty(b)) return { text: [`${name[0]} ကို ဖြီးပေးမယ်`, `Brush ${name[1]}`], go: at(() => brush(q)) };
      // somebody following at one's heels is not in the way of the work
      if (!b.along || gap(q, f) < 1) return { text: [`${name[0]} ကို ပွတ်ပေးမယ်`, `Stroke ${name[1]}`], go: at(() => stroke(q)) };
    }
    const t = tufts.find((k) => k.t.visible && gap(k, f) < 1.5);
    if (t) return { text: ['မြက်ရိတ်မယ်', 'Cut the grass'], go: () => { face(t); busy('cut', 0.5); host.sound.swish(); t.back = now() + REGROW; t.t.visible = false; s.grass++; host.pop(`🌿 +1`); } };
    return null;
  }
  const reach = (): Deed | null => (riding ? { text: ['ကျွဲပေါ်က ဆင်းမယ်', 'Get down'], go: dismount } : null);

  function move(q: Live, dt: number) {
    const b = q.b, k = KINDS[b.kind], f = me(), follow = b.along && !host.auto.on && gap(f, { x: -10, z: 30 }) < 120;
    const keep = b.kind === 'buffalo' || b.kind === 'cow' ? 2.6 : 1.5;
    let pace = k.walk;
    if (follow) {
      const d = gap(q, f);
      if (d > 45) { q.x = f.x - 3; q.z = f.z + 2; }
      if (d > keep + 0.5) { q.to = { x: f.x + (q.x - f.x) / d * keep, z: f.z + (q.z - f.z) / d * keep }; q.wait = 0; pace = Math.min(5.5, Math.max(k.walk, (d - keep) * 1.5)); } else if (gap(q.to, f) < keep * 0.6) q.to = { x: q.x, z: q.z };
    } else if (q.wait <= 0 && gap(q, q.to) < 0.15) {
      q.wait = 2 + Math.random() * 6;
      const r = home(b), inside = q.x > r.x0 && q.x < r.x1 && q.z > r.z0 && q.z < r.z1;
      // back in by the gate, not through the rails
      const g = b.kind === 'pig' ? gates.pigs : gates.cattle;
      q.to = inside || r === PENS.yard ? spot(r) : gap(q, { x: g.x, z: g.z - 1.2 }) > 1.2 && q.z < g.z ? { x: g.x, z: g.z - 1.2 } : { x: g.x, z: g.z + 1.5 };
      if (!inside) q.wait = 0;
    }
    q.wait -= dt;
    const dx = q.to.x - q.x, dz = q.to.z - q.z, d = Math.hypot(dx, dz);
    let v = 0;
    if (d > 0.12 && (q.wait <= 0 || follow)) {
      const go = Math.min(d, pace * dt);
      q.x += dx / d * go;
      q.z += dz / d * go;
      v = go / Math.max(dt, 1e-3);
      const to = Math.atan2(-dx, -dz);
      q.h += Math.atan2(Math.sin(to - q.h), Math.cos(to - q.h)) * Math.min(1, dt * 6);
    }
    return v;
  }

  return {
    things, deed, reach, shop,
    get act() { return !!act; },
    get pose(): Pose | null { return riding ? 'sit' : act?.pose ?? null; },
    get riding() { return !!riding; },
    get pace() { return riding ? 1.35 : act ? 0.15 : 1; },
    dismount,
    /** Mice are kept off what has been brought in. */
    get mouser() { return s.beasts.some((b) => b.kind === 'cat' && full(b)); },
    /** A grown buffalo that has come along to the field goes before the plough. */
    hitch() {
      const f = me();
      const q = live.find((k) => k.b.kind === 'buffalo' && adult(k.b) && (k === riding || gap(k, f) < (k.b.along ? 14 : 5)));
      if (!q) return null;
      if (riding) dismount();
      hitched = q;
      q.body.root.visible = false;
      return makeBeast('buffalo');
    },
    unhitch(at: Spot) { if (!hitched) return; hitched.x = at.x; hitched.z = at.z - 1; hitched.to = { x: at.x, z: at.z - 1 }; hitched.body.root.visible = true; hitched = null; },
    /** Somebody who wants looking after, and what for. */
    needy(): { my: string; en: string; at: Spot } | null {
      const q = live.find((k) => milky(k.b)) ?? live.find((k) => !full(k.b));
      if (!q) return null;
      const n = q.b.name.split(' · ');
      if (milky(q.b)) return { my: `${n[0]} ကို နို့ညှစ်ပါ`, en: `Milk ${n[1]}`, at: q };
      if (meal(q.b)) return { my: `${n[0]} ဗိုက်ဆာနေတယ်။ အစာကျွေးပါ`, en: `${n[1]} is hungry. Feed it`, at: q };
      const t = tufts.find((k) => k.t.visible);
      return t && q.b.kind !== 'dog' && q.b.kind !== 'cat' ? { my: `${n[0]} အတွက် မြက်ရိတ်ပါ`, en: `Cut grass for ${n[1]}`, at: t } : null;
    },
    get stray() { return stray && !s.told.puppy ? { x: stray.x, z: stray.z } : null; },
    live,
    update(dt: number, time: number) {
      if (act && (act.left -= dt) <= 0) act = null;
      const t = now(), step = Math.max(0, t - grew);
      grew = t;
      for (const b of s.beasts) { b.grown += Math.max(0, Math.min(t, b.fed + MEAL) - Math.max(t - step, b.fed)); if (!full(b)) b.love = Math.max(0, b.love - step * 0.008); }
      if (task && (gap(task.q, me()) > 2.6 || !live.includes(task.q))) task = null;
      const near = Math.hypot(p.x - traderAt.x, p.z - traderAt.z);
      trader.root.visible = near < 70;
      if (near < 70) trader.update(dt, 0, 0, false);
      if (!yard.visible) { if (riding) dismount(); return; }
      stray?.body.update(dt, 0, false, gap(me(), stray) < 6);
      for (const q of tufts) if (!q.t.visible && t > q.back) q.t.visible = true;
      for (const q of live) {
        if (q === hitched) continue;
        const b = q.b, k = size(b);
        let v = 0;
        if (q === riding) {
          const f = me();
          v = Math.hypot(f.x - q.x, f.z - q.z) / Math.max(dt, 1e-3);
          q.x = f.x; q.z = f.z;
          q.h = p.heading + Math.PI;
          if (!host.afoot()) dismount();
        } else v = move(q, dt);
        const y = groundHeight(q.x, q.z);
        q.body.root.position.set(q.x, y, q.z);
        q.body.root.rotation.y = q.h;
        q.body.root.scale.setScalar(k);
        q.body.update(dt, v / k, v < 0.05 && q.wait > 1 && Math.sin(time * 0.35 + q.seed) > -0.2, b.along === true || full(b));
        const w = F(q.x, q.z);
        q.at.set(w.x, VILLAGE.y + y + q.body.back * k * 0.8, w.z);
        const want = q === riding ? '' : milky(b) ? '🥛' : found(b) ? '🎁' : !full(b) ? (b.kind === 'dog' || b.kind === 'cat' ? '🍚' : '🌿') : dirty(b) ? '🧽' : '';
        if (want !== q.mood) { q.mood = want; if (want) { (q.icon.material as THREE.SpriteMaterial).map = picture(want); (q.icon.material as THREE.SpriteMaterial).needsUpdate = true; } }
        q.icon.visible = !!want && gap(q, me()) < 26;
        q.icon.position.set(q.x, y + q.body.back * k + 0.55 + Math.sin(time * 2 + q.seed) * 0.05, q.z);
      }
      // up on its back
      if (riding) p.y = host.world.surface(p.x, p.z) + riding.body.back * size(riding.b) - SEAT;
    },
  };
}
/** How far the seat of someone sitting is above their feet. */
const SEAT = 0.42;
export type Animals = ReturnType<typeof createAnimals>;
