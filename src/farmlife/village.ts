import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { audio } from '../audio';
import type { MoodHost, MoodThing } from '../mood/types';
import type { T2 } from '../living/missions';
import type { Card, Counter } from '../shops/panel';
import { cropPic } from '../shops/pics';
import { Avatar } from '../thazin/avatar';
import { groundHeight } from '../thazin/terrain';
import { signBoard } from '../trip/world';
import { F, type P2 } from '../trip/layout';
import { makePeople } from '../trip/people';
import { kyat, myNum } from '../trip/ui';
import { amount, CROPS, good, orderOf, plentyOf, priceOf, WARES, wanted, type GoodId, type Market } from './crops';
import { COOP, STALL } from './places';
import type { FarmState } from './state';

// Everyday life round the fields: hens in the yard, the buyer at the village
// market, the wholesaler in Mandalay, and the toddy stall in the evening.

const HEN = { price: 8000, most: 6, feed: 500, fedFor: 720, every: 240, egg: { village: 350, town: 500 } };
const TODDY = { from: 15.5, to: 22, cup: 500, nuts: 500 };

const paint = (g: THREE.BufferGeometry, colour: string) => {
  const c = new THREE.Color(colour);
  const out = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < out.length; i += 3) c.toArray(out, i);
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  g.deleteAttribute('uv');
  return g;
};
/** A hen, facing −z: body and tail, and a head that pecks. */
function hen(colour: string, tail: string) {
  const body = mergeGeometries([
    paint(new THREE.SphereGeometry(1, 12, 9).scale(0.12, 0.115, 0.17).translate(0, 0.2, 0), colour),
    paint(new THREE.ConeGeometry(0.075, 0.2, 8).rotateX(1.05).translate(0, 0.29, 0.17), tail),
    ...[-1, 1].map((s) => paint(new THREE.SphereGeometry(1, 8, 6).scale(0.03, 0.07, 0.11).translate(s * 0.112, 0.21, 0.02), tail)),
    ...[-1, 1].map((s) => paint(new THREE.CylinderGeometry(0.009, 0.009, 0.12, 5).translate(s * 0.045, 0.06, 0), '#d89a3a')),
    ...[-1, 1].map((s) => paint(new THREE.BoxGeometry(0.05, 0.01, 0.07).translate(s * 0.045, 0.005, -0.015), '#d89a3a')),
  ])!;
  const head = mergeGeometries([
    paint(new THREE.CylinderGeometry(0.035, 0.065, 0.16, 8).rotateX(-0.25).translate(0, 0.05, -0.02), colour),
    paint(new THREE.SphereGeometry(0.048, 10, 8).translate(0, 0.14, -0.045), colour),
    paint(new THREE.ConeGeometry(0.016, 0.05, 6).rotateX(-Math.PI / 2).translate(0, 0.135, -0.105), '#e0a030'),
    paint(new THREE.BoxGeometry(0.012, 0.04, 0.06).translate(0, 0.195, -0.045), '#c42a1c'),
    paint(new THREE.SphereGeometry(0.017, 6, 5).translate(0, 0.1, -0.085), '#c42a1c'),
  ])!;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const root = new THREE.Group();
  const top = new THREE.Group();
  top.position.set(0, 0.24, -0.12);
  const a = new THREE.Mesh(body, m), b = new THREE.Mesh(head, m);
  a.castShadow = b.castShadow = true;
  top.add(b);
  root.add(a, top);
  return { root, top };
}

export function createVillage(host: MoodHost, s: FarmState, o: { counter: Counter; keep(): void; day(): number }) {
  const G = host.game;
  const yard = host.world.farmyard;
  const { wood, darkWood, bamboo } = host.world.materials;
  const hour = () => (G.minutes % 1440) / 60;
  const ks = (n: number) => `${n.toLocaleString('en-US')} Ks`;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) => {
    const q = new THREE.Mesh(g, m);
    q.position.set(x, y, z);
    q.castShadow = q.receiveShadow = true;
    parent.add(q);
    return q;
  };
  const thatch = new THREE.MeshStandardMaterial({ color: '#a08a58', roughness: 1 });

  // -------------------------------------------------------------------
  // Hens
  const coop = new THREE.Group();
  coop.position.set(COOP.x, groundHeight(COOP.x, COOP.z), COOP.z);
  mesh(new THREE.BoxGeometry(1.3, 0.75, 0.9), bamboo, 0, 0.72, 0, coop);
  mesh(new THREE.BoxGeometry(0.34, 0.42, 0.04), new THREE.MeshStandardMaterial({ color: '#17110b' }), 0.3, 0.6, 0.45, coop);
  for (const x of [-0.6, 0.6]) for (const z of [-0.4, 0.4]) mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.4, 6), darkWood, x, 0.18, z, coop);
  for (const e of [-1, 1]) mesh(new THREE.BoxGeometry(1.6, 0.06, 0.75), thatch, 0, 1.24, e * 0.29, coop).rotation.x = e * 0.55;
  const ramp = mesh(new THREE.BoxGeometry(0.28, 0.03, 0.9), wood, 0.3, 0.2, 0.82, coop);
  ramp.rotation.x = 0.47;
  yard.add(coop);
  const flock: { m: ReturnType<typeof hen>; x: number; z: number; h: number; tx: number; tz: number; wait: number; seed: number }[] = [];
  const COLOURS: [string, string][] = [['#a5522a', '#3a2418'], ['#e9e1cf', '#c9bda4'], ['#5a3a26', '#1d1512'], ['#c98a3e', '#6a3c1e'], ['#2a2522', '#15110f'], ['#d9c19a', '#8a5a2e']];
  function fill() {
    while (flock.length < s.hens) {
      const k = flock.length;
      const m = hen(...COLOURS[k % COLOURS.length]);
      yard.add(m.root);
      flock.push({ m, x: COOP.x + (k % 3 - 1) * 0.7, z: COOP.z + 1.8, h: k, tx: COOP.x, tz: COOP.z + 2.5, wait: k * 0.4, seed: k * 2.1 });
    }
  }
  fill();
  const lay = () => {
    if (!s.hens) return;
    const room = s.hens * 4;
    while (G.minutes - s.laid >= HEN.every) {
      s.laid += HEN.every;
      if (s.eggs < room) s.eggs = Math.min(room, s.eggs + s.hens * (s.laid - s.fed < HEN.fedFor ? 2 : 1));
    }
  };

  // -------------------------------------------------------------------
  // Buyers: Ma Mya at the village market, U Kyaw by the riverside market in town
  const makeBuyer = (name: string, look: ConstructorParameters<typeof Avatar>[0], at: P2, face: number) => {
    const spot = host.clear(at);
    const a = new Avatar(look);
    a.who = name;
    a.root.position.set(spot.x, host.world.surface(spot.x, spot.z), spot.z);
    a.root.rotation.y = face;
    host.scene.add(a.root);
    return { a, face, at: a.root.position };
  };
  const mya = makeBuyer('မမြ', { outfit: 'longyi', model: 'auntie', shirt: '#5f9a6a', longyi: '#6a2a3a', hat: false }, F(-4.2, -47.6), 0);
  const kyaw = makeBuyer('ဦးကျော်', { outfit: 'longyi', model: 'farmer', shirt: '#e6ddc6', longyi: '#2f3f5a', hat: false }, { x: 95.5, z: 9.6 }, 0);
  /** Baskets of what they deal in, on a mat beside them. */
  function display(at: THREE.Vector3, dx: number, dz: number) {
    const g = new THREE.Group();
    g.position.set(at.x + dx, at.y, at.z + dz);
    mesh(new THREE.BoxGeometry(2, 0.02, 1.2), new THREE.MeshStandardMaterial({ color: '#c7a968', roughness: 1 }), 0, 0.01, 0, g);
    const goods: [string, number, number, number][] = [['#c22a1a', 0.055, -0.65, -0.25], ['#8a3350', 0.06, 0, -0.28], ['#d63a22', 0.03, 0.65, -0.25], ['#e8c23a', 0.06, -0.62, 0.3], ['#5f9a3a', 0.09, 0, 0.3], ['#c79a5a', 0.03, 0.64, 0.3]];
    for (const [colour, r, x, z] of goods) {
      mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.24, 14, 1), bamboo, x, 0.13, z, g);
      const heap = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 7, 5), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55 }), 40);
      const m = new THREE.Matrix4();
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4, d = Math.sqrt(i / 40) * 0.23;
        heap.setMatrixAt(i, m.makeTranslation(x + Math.cos(a) * d, 0.25 + (1 - d / 0.23) * 0.12, z + Math.sin(a) * d));
      }
      heap.castShadow = true;
      g.add(heap);
    }
    host.scene.add(g);
  }
  display(mya.at, 0.2, -1.1);
  display(kyaw.at, -1.9, 0.1);

  let word: T2 = ['', ''];
  /** What so many of a thing bring in all. The village can only eat so much of one thing in a day, so each one fetches a little less than the one before. */
  function offer(id: GoodId, k: number, at: Market) {
    const each = priceOf(id, o.day(), at);
    if (at === 'town') return k * each;
    const gone = s.sold.day === o.day() ? s.sold.n[id] ?? 0 : 0, full = plentyOf(id);
    return Math.round(k * each * Math.max(0.5, 1 - 0.5 * Math.min(1, (gone + k / 2) / full)) / 50) * 50;
  }
  function sold(id: GoodId, k: number) {
    if (s.sold.day !== o.day()) s.sold = { day: o.day(), n: {} };
    s.sold.n[id] = (s.sold.n[id] ?? 0) + k;
  }
  function sell(at: Market) {
    const day = o.day();
    const hot = wanted(day);
    const order = orderOf(day);
    const cards: Card[] = WARES.filter((id) => (s.store[id] ?? 0) > 0).map((id) => {
      const c = good(id), n = s.store[id]!, price = priceOf(id, day, at);
      const go = (k: number) => () => {
        s.store[id] = n - k;
        if (!s.store[id]) delete s.store[id];
        const sum = offer(id, k, at);
        if (at === 'village') sold(id, k);
        s.takings += sum;
        host.earn(sum, [`${c.name[0]} ${myNum(k)} ${c.unit[0]}`, amount(id, k)]);
        o.keep();
        sell(at);
      };
      const usual = c.price * (at === 'town' ? 1.35 : 1);
      const glut = at === 'village' && offer(id, n, at) < n * price * 0.8;
      const note: T2 = glut ? ['အများကြီးဆို ဈေးကျမယ်။ တခြားတစ်မျိုးလည်း စိုက်ပါ၊ မြို့မှာလည်း ရောင်းပါ', 'so much of one thing brings the price down'] : at === 'town' && id === hot ? ['ဒီနေ့ လူကြိုက်အများဆုံး', 'everyone wants it today'] : price > usual * 1.07 ? ['ဈေးတက်နေ', 'price is up'] : price < usual * 0.93 ? ['ဈေးကျနေ', 'price is down'] : ['ပုံမှန်ဈေး', 'the usual price'];
      return { pic: cropPic(id), my: `${c.name[0]} × ${myNum(n)} ${c.unit[0]}`, en: `${c.name[1]} · ${n} ${c.unit[1]}`, price: `${ks(price)} each`, note, buttons: [
        ...(n > 5 ? [{ label: ['တစ်ဝက်', `Half · ${ks(offer(id, Math.floor(n / 2), at))}`] as T2, go: go(Math.floor(n / 2)) }] : []),
        { label: ['အကုန်', `All · ${ks(offer(id, n, at))}`] as T2, go: go(n) },
      ] };
    });
    if (s.basket > 0) cards.push({ pic: 'eggs', my: `ကြက်ဥ × ${myNum(s.basket)}`, en: `Eggs · ${s.basket}`, price: `${ks(HEN.egg[at])} each`, buttons: [{ label: ['အကုန်', `All · ${ks(s.basket * HEN.egg[at])}`], go: () => {
      const n = s.basket;
      s.basket = 0;
      host.earn(n * HEN.egg[at], [`ကြက်ဥ ${myNum(n)} လုံး`, `${n} eggs`]);
      o.keep();
      sell(at);
    } }] });
    if (at === 'village' && s.order !== day) {
      const c = CROPS[order.crop], has = s.store[order.crop] ?? 0;
      cards.unshift({ my: `📋 ${order.who[0]} · ${c.name[0]} ${myNum(order.n)} ${c.unit[0]}`, en: `${order.who[1]} wants ${amount(order.crop, order.n)}, ${order.why[1]}`, price: ks(order.pay), note: has >= order.n ? ['ပေးလို့ရပြီ', 'you have enough'] : [`လက်ထဲ ${myNum(has)}`, `you have ${has}`], buttons: [{ label: ['ပေးမယ်', 'Hand it over'], off: has < order.n, go: () => {
        s.store[order.crop] = has - order.n;
        if (!s.store[order.crop]) delete s.store[order.crop];
        s.order = day;
        s.takings += order.pay;
        host.earn(order.pay, [`${order.who[0]} ${order.why[0]}`, `${order.who[1]}, ${order.why[1]}`]);
        host.goodwill(2);
        o.keep();
        sell(at);
      } }] });
    }
    const h = CROPS[hot];
    const fallback: T2 = at === 'village'
      ? [`မန္တလေးမှာ ဒီနေ့ ${h.name[0]} ဈေးကောင်းတယ်တဲ့။ အများကြီးဆို မြို့တက်ရောင်းပါလား။`, `They say ${h.name[1].toLowerCase()} fetch a good price in Mandalay today. With a big load, town pays better.`]
      : [`ဒီနေ့ ${h.name[0]} လိုနေတယ်။ မနက်ဖြန်ဆို ${CROPS[wanted(day + 1)].name[0]} ပေါ့။`, `Today everyone is after ${h.name[1].toLowerCase()}. Tomorrow it will be ${CROPS[wanted(day + 1)].name[1].toLowerCase()}.`];
    if (!cards.length) cards.push({ my: 'ရောင်းစရာ မရှိသေးဘူး', en: 'Nothing to sell yet', price: '', note: ['ကိုယ့်လယ်က ထွက်တာ ယူလာခဲ့', 'bring what you grow on your land'], buttons: [] });
    o.counter.show({
      shop: at === 'village' ? ['ရွာဈေး သီးနှံဝယ်', 'Village crop buyer'] : ['မန္တလေး သီးနှံ ပွဲရုံ', 'Mandalay crop wholesaler'], keeper: at === 'village' ? ['မမြ', 'Ma Mya'] : ['ဦးကျော်', 'U Kyaw'],
      says: word[0] ? word : fallback, money: ks(G.money), cards, asks: at === 'village' ? [{ label: ['ဆန်ရော', 'Where do I sell rice?'], go: () => {
        word = ['ဆန်ကို ဘေးက ဆန်ဆိုင်မှာ ရောင်း။ မြို့မှာဆို ဒေါ်မြင့်က ဈေးပိုပေးတယ်။', 'Rice goes to the rice stall next to me, once it has been milled. In town Daw Myint pays more.'];
        sell(at);
        word = ['', ''];
      } }] : [],
    });
  }

  /** What Ma Mya would give for this share of everything in store. */
  const quote = (share: number) => WARES.reduce((sum, id) => sum + offer(id, Math.ceil((s.store[id] ?? 0) * share), 'village'), 0);
  /** Hands over everything there is to Ma Mya at once, or a share of it, today's order first. */
  function sellAll(share = 1) {
    const day = o.day(), order = orderOf(day);
    let sum = 0, n = 0;
    if (s.order !== day && (s.store[order.crop] ?? 0) >= order.n) {
      s.store[order.crop]! -= order.n;
      s.order = day;
      sum += order.pay;
      host.goodwill(2);
    }
    for (const id of WARES) {
      const k = Math.ceil((s.store[id] ?? 0) * share);
      if (!k) continue;
      sum += offer(id, k, 'village');
      sold(id, k);
      n += k;
      s.store[id]! -= k;
      if (!s.store[id]) delete s.store[id];
    }
    s.takings += sum;
    sum += s.basket * HEN.egg.village;
    s.basket = 0;
    if (!sum) return;
    host.earn(sum, [n ? 'သီးနှံ အကုန်ရောင်း' : 'မှာထားတာ ပေးပြီး', 'Sold to Ma Mya']);
    host.pop(`+ ${ks(sum)}`);
    o.keep();
  }
  function collect() {
    const n = s.eggs;
    s.eggs = 0;
    s.basket += n;
    o.keep();
    host.sound.chime();
    host.toast([`ကြက်ဥ ${myNum(n)} လုံး ရပြီ။ ဈေးမှာ ရောင်းလို့ရတယ်`, `${n} eggs in the basket. Sell them at the market`]);
  }

  // -------------------------------------------------------------------
  // The toddy stall by the path (ထန်းရည်ဆိုင်)
  {
    const g = new THREE.Group();
    g.position.set(STALL.x, groundHeight(STALL.x, STALL.z), STALL.z);
    for (const x of [-1.7, 1.7]) for (const z of [-1.3, 1.3]) mesh(new THREE.CylinderGeometry(0.045, 0.055, z < 0 ? 2.5 : 2.2, 7), bamboo, x, z < 0 ? 1.25 : 1.1, z, g);
    const roof = mesh(new THREE.BoxGeometry(4.2, 0.1, 3.5), thatch, 0, 2.4, 0, g);
    roof.rotation.x = 0.11;
    const board = signBoard('ထန်းရည်ဆိုင်', 'Toddy Stall', '#4c3a1e', '#f4dfa4', 1.9, 0.52);
    board.position.set(2.14, 2.02, 0);
    board.rotation.y = Math.PI / 2;
    g.add(board);
    mesh(new THREE.BoxGeometry(0.6, 0.06, 2), wood, -1.1, 0.82, 0, g);
    for (const z of [-0.9, 0.9]) mesh(new THREE.BoxGeometry(0.5, 0.8, 0.06), darkWood, -1.1, 0.4, z, g);
    const clay = new THREE.MeshStandardMaterial({ color: '#8a4a2c', roughness: 0.8 });
    for (let i = 0; i < 4; i++) mesh(new THREE.SphereGeometry(0.16, 12, 9).scale(1, 1.1, 1), clay, -1.1, 1, -0.7 + i * 0.46, g);
    for (const z of [-0.8, 0.9]) {
      mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16), bamboo, 0.7, 0.5, z, g);
      mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 8), darkWood, 0.7, 0.25, z, g);
      for (const e of [-1, 1]) mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.09, 8), bamboo, 0.7 + e * 0.15, 0.57, z + e * 0.1, g);
    }
    yard.add(g);
  }
  const y0 = groundHeight(STALL.x, STALL.z);
  const regulars = makePeople([[0, -0.8, -1], [1.4, -0.8, 1], [0, 0.9, -1], [0.7, 1.65, 0]].map(([dx, dz, e], i) => ({
    x: STALL.x + dx, y: y0, z: STALL.z + dz, heading: e < 0 ? -Math.PI / 2 : e > 0 ? Math.PI / 2 : 0, sit: true, hat: i === 2,
  })));
  yard.add(regulars);
  const tune = audio.radio.set({ ...F(STALL.x, STALL.z), y: 2, station: null, level: 0.5, range: 18 });
  const YARNS: T2[] = [
    ['ငါ့နွားက မနေ့က ငါ့ထက်အရင် လယ်ရောက်နေတာ။ ဘယ်သူ ပိုအလုပ်ကြိုးစားလဲ မသိတော့ဘူး။', 'My ox got to the field before me yesterday. Now I don’t know which of us is the farmer.'],
    ['ဖရဲသီးတွေ ခိုးတဲ့သူ ဖမ်းမိတယ်။ ငါ့မြေး ဖြစ်နေတယ်။', 'I finally caught my melon thief. It was my own grandson.'],
    ['ပေါင်းသင်ပေးတဲ့ အတန်းက လေးပုံတစ်ပုံ ပိုထွက်တယ်။ ဒါ ငါ့အဖေ သင်ပေးတာ။', 'A row that is weeded gives a quarter more. My father taught me that.'],
    ['ညဘက် မန္တလေးသွားရင် ကျုံးဘေးကို သွား။ မီးရောင်တွေ ရေထဲမှာ လှလိုက်တာ။', 'If you go to Mandalay at night, go to the moat. The lights in the water are a sight.'],
    ['ဒေါ်မြင့်ဆီ ဆန်ယူသွားရင် ရွာဈေးထက် ပြည်တစ်ပြည် ၅၀၀ ပိုရတယ်။', 'Take your rice to Daw Myint in town and you get 500 a pyi more than here.'],
  ];
  let yarn = 0;
  function toddy() {
    const off = (n: number) => G.money < n;
    const tell = (my: string, en: string) => host.say({ who: 'ဦးဖိုးလှ · U Hpo Hla', my: `“${my}”`, en: `“${en}”`, choices: [
      { my: `ထန်းရည်တစ်မြူ (${kyat(TODDY.cup)})`, en: 'A cup of toddy', disabled: off(TODDY.cup) || s.drunk >= 4, note: s.drunk >= 4 ? 'တော်ပြီ · that’s enough for you' : undefined, pick: () => {
        host.pay(TODDY.cup, ['ထန်းရည်', 'Toddy']);
        s.drunk += 0.6;
        s.happy = Math.max(s.happy, G.minutes + 480);
        o.keep();
        tell('ချိုလား၊ ခါးလား။ လတ်လတ်ဆတ်ဆတ် ချထားတာ။', 'Sweet or sour? It came down the tree this afternoon.');
        return null;
      } },
      { my: `မြေပဲပြုတ် (${kyat(TODDY.nuts)})`, en: 'Boiled groundnuts', disabled: off(TODDY.nuts), pick: () => { host.pay(TODDY.nuts, ['မြေပဲပြုတ်', 'Boiled groundnuts']); s.drunk = Math.max(0, s.drunk - 0.5); tell('ပူပူလေး စား။', 'Eat them while they’re hot.'); return null; } },
      { my: 'ဝိုင်းထဲက စကားတွေ နားထောင်', en: 'Listen to the table', pick: () => { const q = YARNS[yarn++ % YARNS.length]; tell(q[0], q[1]); return null; } },
      { my: 'သွားတော့မယ်', en: 'I’ll be off', pick: () => null },
    ] });
    tell('လာ လာ၊ ထိုင်။ တစ်နေ့လုံး မောလာပြီ မဟုတ်လား။', 'Come, sit. It’s been a long day, hasn’t it?');
  }

  // -------------------------------------------------------------------
  const v = (p: P2, up: number) => { const q = F(p.x, p.z); return new THREE.Vector3(q.x, host.world.surface(q.x, q.z) + up, q.z); };
  const coopAt = v(COOP, 0.8), stallAt = v({ x: STALL.x + 1.2, z: STALL.z }, 1);
  const inVillage = () => yard.visible;
  const toddyOpen = () => hour() >= TODDY.from && hour() < TODDY.to;
  const poor = 'ငွေမလောက် · Not enough kyat';
  const things: MoodThing[] = [
    { id: 'coop', r: 0.9, pos: () => (inVillage() ? coopAt : null), name: () => 'ကြက်ခြံ · Hen coop', state: () => (s.hens ? `ကြက်မ ${myNum(s.hens)} ကောင် · ${s.hens} hens · ဥ ${myNum(s.eggs)} · ${s.eggs} eggs${G.minutes - s.fed < HEN.fedFor ? ' · ဝနေပြီ · fed' : ''}` : 'အလွတ် · empty'),
      menu: () => [
        ...(s.eggs ? [{ my: `ဥကောက် (${myNum(s.eggs)})`, en: `Collect ${s.eggs} eggs`, ok: true, go: () => host.walkTo('ကြက်ခြံဆီ / To the coop', F(COOP.x + 0.3, COOP.z + 1.5), 0.6, collect) }] : []),
        ...(s.hens ? [{ my: 'အစာကျွေး', en: `Feed them (${ks(HEN.feed)}): twice the eggs for half a day`, ok: G.money >= HEN.feed && G.minutes - s.fed > 60, reason: G.money < HEN.feed ? poor : 'ဗိုက်ဝနေပြီ · They are full', go: () => { if (host.pay(HEN.feed, ['ကြက်စာ', 'Hen feed'])) { s.fed = G.minutes; for (const f of flock) { f.tx = COOP.x + 0.4 + Math.sin(f.seed) * 0.8; f.tz = COOP.z + 1.9 + Math.cos(f.seed) * 0.6; f.wait = 0; } o.keep(); } } }] : []),
        { my: 'ကြက်မ ဝယ်', en: `Buy a hen (${ks(HEN.price)})`, ok: s.hens < HEN.most && G.money >= HEN.price, reason: s.hens >= HEN.most ? 'ခြံပြည့်ပြီ · The coop is full' : poor, go: () => { if (host.pay(HEN.price, ['ကြက်မတစ်ကောင်', 'A hen'])) { if (!s.hens) s.laid = G.minutes; s.hens++; fill(); o.keep(); } } },
      ] },
    { id: 'mya', r: 0.55, pos: () => (inVillage() ? mya.at.clone().setY(mya.at.y + 1) : null), name: () => 'မမြ · Ma Mya', state: () => 'သီးနှံနဲ့ ကြက်ဥ ဝယ်တယ် · buys crops and eggs', menu: () => [{ my: 'သီးနှံရောင်း', en: 'Sell your crops', ok: true, go: () => visit(mya, 'village') }] },
    { id: 'kyaw', r: 0.55, pos: () => (kyaw.a.root.visible ? kyaw.at.clone().setY(kyaw.at.y + 1) : null), name: () => 'ဦးကျော် · U Kyaw', state: () => 'သီးနှံပွဲစား · wholesaler, pays town prices', menu: () => [{ my: 'သီးနှံရောင်း', en: 'Sell your crops', ok: true, go: () => visit(kyaw, 'town') }] },
    { id: 'toddy', r: 1.3, pos: () => (inVillage() ? stallAt : null), name: () => 'ထန်းရည်ဆိုင် · Toddy stall', state: () => (toddyOpen() ? 'ဖွင့်ထား · open till 22:00' : 'ညနေ ၃:၃၀ မှ ဖွင့် · opens 15:30'), menu: () => [{ my: 'ဝင်ထိုင်', en: 'Sit down with them', ok: toddyOpen(), reason: 'ညနေ ၃:၃၀ မှ ဖွင့် · Opens 15:30', go: () => host.walkTo('ထန်းရည်ဆိုင်ဆီ / To the toddy stall', F(STALL.x + 2.4, STALL.z), 0.7, toddy) }] },
  ];
  function visit(who: typeof mya, at: Market) {
    const d = Math.hypot(host.p.x - who.at.x, host.p.z - who.at.z);
    if (d < 2.6) sell(at); else host.walkTo('ဝယ်သူဆီ / To the buyer', { x: who.at.x, z: who.at.z }, 1.6, () => sell(at));
  }

  return {
    things,
    where: { mya: mya.at, kyaw: kyaw.at },
    toddyOpen, offer, quote,
    update(dt: number) {
      lay();
      const h = hour();
      regulars.visible = toddyOpen();
      tune.station = toddyOpen() ? 1 : null;
      for (const b of [mya, kyaw]) {
        const d = Math.hypot(host.p.x - b.at.x, host.p.z - b.at.z);
        b.a.root.visible = d < 70;
        if (d > 70) continue;
        const want = d < 5 ? Math.atan2(b.at.x - host.p.x, b.at.z - host.p.z) : b.face;
        b.a.root.rotation.y += Math.atan2(Math.sin(want - b.a.root.rotation.y), Math.cos(want - b.a.root.rotation.y)) * Math.min(1, dt * 4);
        b.a.update(dt, 0, 0, false);
      }
      if (!yard.visible) return;
      const asleep = h < 5.5 || h > 18.7;
      for (const f of flock) {
        f.m.root.visible = !asleep;
        if (asleep) continue;
        const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz);
        f.seed += dt;
        if (d > 0.08 && f.wait <= 0) {
          const go = Math.min(d, dt * 0.7);
          f.x += dx / d * go;
          f.z += dz / d * go;
          const want = Math.atan2(-dx, -dz);
          f.h += Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h)) * Math.min(1, dt * 7);
          f.m.top.rotation.x = Math.sin(f.seed * 14) * 0.12;
        } else {
          if (f.wait <= 0) { f.wait = 1.5 + (Math.sin(f.seed * 13) + 1) * 2; }
          f.wait -= dt;
          // peck, peck, look up
          f.m.top.rotation.x = -Math.max(0, Math.sin(f.seed * 5)) * 1.5;
          if (f.wait <= 0) { f.tx = COOP.x + Math.sin(f.seed * 7.1) * 2.6; f.tz = COOP.z + 2.6 + Math.cos(f.seed * 5.3) * 1.6; }
        }
        f.m.root.position.set(f.x, groundHeight(f.x, f.z), f.z);
        f.m.root.rotation.y = f.h;
      }
    },
    sell, sellAll, collect,
  };
}
export type Village = ReturnType<typeof createVillage>;
