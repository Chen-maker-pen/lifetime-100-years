import * as THREE from 'three';
import { BOARDS } from '../city/atlas';
import type { Shopfront } from '../city/city';
import type { TalkChoice } from '../open/people';
import type { Avatar } from '../thazin/avatar';
import type { P2 } from '../trip/layout';
import { myNum } from '../trip/ui';
import { EMPTY_STALL, stallAt, type Still } from '../living/streets';
import type { Ctx, Say } from '../living/missions';
import { STALLS as SIGHT_STALLS } from '../mandalay/places';
import { bargain, BETEL, BUYBACK, CARTS, good, GOODS, haggles, SIGHT, SIGHTS, STALLS, stockOf, type Good, type GoodId, type T2 } from './goods';
import { COLD, EATING, HELLO, keeperOf, LATE, PLACES, THANKS, TOPICS, TOWN, type Keeper, type Topic, type Trade } from './keepers';
import { Counter, type Card } from './panel';
import { meal, Wardrobe } from './worn';

// Every shop, cart and market stall in Mandalay, open for business. The town
// says where they stand (Shopfront, from src/city/city.ts), so they go wherever
// the buildings go; this decides who keeps them and what happens at the counter.

export interface ShopsHost {
  scene: THREE.Object3D;
  p: { x: number; y: number; z: number; heading?: number };
  me: Avatar;
  ctx: Ctx;
  shops: Shopfront[];
  free(): boolean;
  minutes(): number;
  /** Walks the player there, then does it. */
  walkTo(label: string, at: P2, reach: number, then: () => void): void;
  /** Steps out from a wall or a parked bike to where a person can stand. */
  clear(at: P2): P2;
  surface(x: number, z: number): number;
  chime(): void;
  radio(): void;
  /** What people in town are talking about: a story nobody has told the player yet. */
  news(): T2 | null;
}

export interface Shop {
  id: string;
  name: T2;
  trade: Trade;
  keeper: Keeper;
  stock: GoodId[];
  at: THREE.Vector3;
  r: number;
  /** Which way it faces; it can only be pointed at from in front. */
  angle: number;
  front: P2;
  stand: P2;
  /** Opening and closing time, for a stall that is packed away at night. */
  hours?: [number, number];
  /** What this one can be asked, when it is not what the whole trade is asked. */
  topics?: Topic[];
}
/** A line in the bag for something bought in town. */
export interface OwnRow { id: string; /** Its picture, if there is one. */ pic?: string; n: string; my: string; en: string; act?: { label: T2; go(): void }; }

const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
const round = (n: number) => Math.round(n / 100) * 100;
const hm = (m: number) => `${String(Math.floor(m % 1440 / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
/** Further off than this, a shopfront is scenery. */
const NEAR = 24;
/** A well-fed walker's pace. */
const FED = 1.18;
const SOUP: GoodId[] = ['mohinga', 'mohingaEgg', 'meeshay', 'montti', 'tofuNoodle', 'shan', 'shanDry', 'curryChicken', 'curryPork', 'curryFish', 'curryBean', 'teaSalad'];

export function createShops(host: ShopsHost) {
  const { p, ctx, me } = host;
  const counter = new Counter();
  const wardrobe = new Wardrobe(me);
  const s = () => ctx.s;
  const day = () => Math.floor(host.minutes() / 1440);
  const hour = () => (host.minutes() % 1440) / 60;

  // -----------------------------------------------------------------------
  // Who sells what, where
  const shops: Shop[] = host.shops.map((f, n) => {
    const base = { id: f.id, at: new THREE.Vector3(f.x, f.y + (f.kind === 'shop' ? 1.7 : 1.2), f.z), angle: f.angle, front: f.front, stand: f.keeper };
    if (f.kind === 'shop') {
      const b = BOARDS[f.board];
      return { ...base, name: [b.my, b.en], trade: b.shop, keeper: keeperOf(n, b.en), stock: stockOf(b), r: Math.min(2, f.half) };
    }
    const c = f.kind === 'betel' ? BETEL : CARTS[f.board % CARTS.length];
    return { ...base, name: c.name, trade: f.kind, keeper: keeperOf(n), stock: c.stock, r: 0.95 };
  });
  /** The keepers, to stand in their shops; market traders are already there. */
  const stills: Still[] = host.shops.map((f, n) => ({
    ...f.keeper, heading: f.angle + Math.PI, hat: f.kind !== 'shop' && n % 2 === 0, body: shops[n].keeper.body, where: 'keeper', level: () => 1, see: 48,
  }));
  for (let i = 0; i < 18; i++) {
    if (i === EMPTY_STALL) continue;
    const at = stallAt(i), kind = STALLS[i % STALLS.length];
    shops.push({ id: `stall-${i}`, name: kind.name, trade: 'stall', keeper: keeperOf(i + 5), stock: kind.stock, at: new THREE.Vector3(at.x, 2.6, at.z), r: 1.25, angle: 0, front: { x: at.x, z: at.z + 1.6 }, stand: at, hours: [5, 18] });
  }
  // the stalls at the landmarks, whose traders stand behind them already
  SIGHT_STALLS.forEach((q, n) => {
    const fx = -Math.sin(q.heading), fz = -Math.cos(q.heading);
    shops.push({ id: q.id, name: [q.my, q.en], trade: 'stall', keeper: keeperOf(n + 40), stock: SIGHT[q.id] ?? SIGHTS[q.sells], at: new THREE.Vector3(q.x, host.surface(q.x, q.z) + 1.3, q.z), r: 1.4, angle: q.heading + Math.PI, front: { x: q.x + fx * 1.9, z: q.z + fz * 1.9 }, stand: q, hours: [6, 20], topics: PLACES[q.id.split('-')[0]] });
  });
  for (const shop of shops) shop.front = host.clear(shop.front);

  // -----------------------------------------------------------------------
  // At the counter
  let here: Shop | null = null;
  let says: T2 = ['', ''];
  let asked = new Set<string>();
  /** What has been picked out and not yet paid for. */
  const basket = new Map<GoodId, number>();
  const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  const have = (id: string) => s().goods[id] ?? 0;
  const label = (g: Good): T2 => [g.my, g.en];

  function add(id: string, n: number) {
    const left = have(id) + n;
    if (left > 0) s().goods[id] = left; else delete s().goods[id];
  }
  function price(shop: Shop, g: Good) {
    return haggles(g) && s().haggled[shop.id] === day() ? round(g.price * (1 - bargain(s().goodwill))) : g.price;
  }
  function pay(shop: Shop, g: Good) { return ctx.pay(price(shop, g), label(g)); }

  function open(shop: Shop) {
    here = shop;
    asked = new Set();
    basket.clear();
    says = s().goodwill <= -8 ? COLD : hour() >= 22 || hour() < 5 ? LATE : HELLO[shop.trade];
    if (p.heading !== undefined) p.heading = Math.atan2(-(shop.stand.x - p.x), -(shop.stand.z - p.z));
    show();
  }
  counter.onClose = () => { here = null; };

  const sum = (shop: Shop) => [...basket].reduce((t, [id, n]) => t + price(shop, GOODS[id]) * n, 0);
  function put(id: GoodId, n: number) {
    const left = (basket.get(id) ?? 0) + n;
    if (left > 0) basket.set(id, left); else basket.delete(id);
    show();
  }
  /** All of it at once; what is worn goes straight on. */
  function checkout(shop: Shop) {
    const list = [...basket];
    if (!list.length || !ctx.pay(sum(shop), list.length === 1 ? label(GOODS[list[0][0]]) : ['ဈေးဝယ်', 'Shopping'])) return;
    basket.clear();
    for (const [id, n] of list) { add(id, n); if ((GOODS[id] as Good).wear) wearIt(id); }
    says = any(THANKS);
    ctx.keep();
    show();
  }
  function wearIt(id: string, on = true) {
    const slot = good(id)!.wear!;
    if (on) s().worn[slot] = id; else delete s().worn[slot];
    wardrobe.put(s().worn, s().hair);
    ctx.keep();
  }

  // eating: something in the hand for a few seconds, and a lighter step for some hours
  const turn = new THREE.Quaternion();
  let bite: { mesh: THREE.Object3D; t: number } | null = null;
  function eat(id: string) {
    const g = good(id)!;
    s().fedTill = Math.max(s().fedTill, Math.min(host.minutes() + 14 * 60, Math.max(s().fedTill, host.minutes()) + (g.eat ?? g.drink ?? 0) * 60));
    if (bite) bite.mesh.removeFromParent();
    const m = meal(!g.eat, SOUP.includes(id as GoodId));
    (m.userData.right ? me.hand : me.leftHand).add(m);
    bite = { mesh: m, t: 4.5 };
    ctx.toast([`${g.my} ${g.eat ? 'စား' : 'သောက်'}ပြီးပြီ။ ${hm(s().fedTill)} ထိ အားပြည့်`, `${g.en}. You walk faster until ${hm(s().fedTill)}`]);
    ctx.keep();
  }

  function card(shop: Shop, id: GoodId): Card {
    const g = GOODS[id] as Good;
    const cost = price(shop, g);
    const poor = ctx.money() < cost;
    const base = { my: g.my, en: g.en, price: ks(cost), pic: id as string };
    if (g.service) {
      const noBike = !!g.bike && !s().owned.motorbike;
      return { ...base, note: noBike ? ['ကိုယ်ပိုင်ဆိုင်ကယ် မရှိသေး', 'You have no motorbike yet'] : undefined, buttons: [{ label: ['လုပ်မယ်', 'Have it done'], off: poor || noBike, go: () => {
        if (!pay(shop, g)) return;
        if (g.hair !== undefined) { s().hair = g.hair || undefined; wardrobe.put(s().worn, s().hair); }
        says = g.service!;
        ctx.keep();
        show();
      } }] };
    }
    if (g.wear) {
      const on = s().worn[g.wear] === id;
      if (have(id)) return { ...base, price: 'ရှိပြီးသား · Yours', note: on ? ['ဝတ်ထားတယ်', 'You have it on'] : undefined, buttons: [{ label: on ? ['ချွတ်', 'Take off'] : ['ဝတ်', 'Put on'], go: () => { wearIt(id, !on); show(); } }, ...sell(id)] };
      return { ...base, note: ['ဝယ်ပြီးတာနဲ့ ဝတ်မယ်', 'You put it on when you pay'], add: basket.has(id) ? undefined : () => put(id, 1), buttons: [] };
    }
    const n = have(id);
    const note: T2 | undefined = n ? [`အိတ်ထဲ ${myNum(n)} ခု`, `${n} in your bag`] : g.offer && !g.gift ? ['ဆွမ်းခံချိန်မှာ လှူနိုင်', 'To offer the monks at dawn'] : undefined;
    if (g.eat || g.drink) return { ...base, note, add: () => put(id, 1), buttons: [
      { label: g.eat ? ['စားမယ်', 'Eat here'] : ['သောက်မယ်', 'Drink here'], off: poor, go: () => { if (!pay(shop, g)) return; eat(id); says = any(EATING); show(); } },
    ] };
    return { ...base, note, add: () => put(id, 1), buttons: sell(id) };
  }

  /** A gold shop takes its own kind back. */
  function sell(id: string): Card['buttons'] {
    const g = good(id)!;
    if (!g.gold || !have(id)) return [];
    return [{ label: ['ပြန်ရောင်း', `Sell · ${ks(round(g.price * BUYBACK))}`], go: () => {
      if (g.wear && s().worn[g.wear] === id) wearIt(id, false);
      add(id, -1);
      ctx.earn(round(g.price * BUYBACK), label(g));
      ctx.keep();
      show();
    } }];
  }

  function show() {
    const shop = here;
    if (!shop) return;
    const asks = [...(shop.topics ?? TOPICS[shop.trade]), TOWN[shops.indexOf(shop) % TOWN.length]].filter((t) => !asked.has(t.ask[1]))
      .map((t) => ({ label: t.ask, go: () => { asked.add(t.ask[1]); says = t.say; show(); } }));
    const news = host.news();
    if (news && !asked.has('news')) asks.push({ label: ['ဘာသတင်း ထူးလဲ။', 'Any news?'], go: () => { asked.add('news'); says = news; show(); } });
    if (shop.stock.some((id) => haggles(GOODS[id])) && s().haggled[shop.id] !== day() && !asked.has('price')) asks.unshift({ label: ['ဈေးလျှော့ပါဦး။', 'Can you come down a little?'], go: () => {
      asked.add('price');
      const off = bargain(s().goodwill);
      if (off) s().haggled[shop.id] = day();
      says = off ? [`မင်းမို့လို့နော်။ ဒီနေ့ ${myNum(off * 100)} ရာခိုင်နှုန်း လျှော့ပေးမယ်။`, `Only because it’s you. ${off * 100} percent off today.`] : ['မရဘူး။ မင်းအကြောင်း ကြားပြီးပြီ။', 'No. I’ve heard about you.'];
      ctx.keep();
      show();
    } });
    const total = sum(shop);
    counter.show({
      shop: shop.name, keeper: shop.keeper.name, says, money: ks(ctx.money()), cards: shop.stock.map((id) => card(shop, id)), asks,
      basket: shop.stock.every((id) => (GOODS[id] as Good).service) ? undefined : {
        lines: [...basket].map(([id, n]) => ({ id, my: GOODS[id].my, en: GOODS[id].en, n, sum: ks(price(shop, GOODS[id]) * n), more: (GOODS[id] as Good).wear ? undefined : () => put(id, 1), less: () => put(id, -1) })),
        total: ks(total), short: total > ctx.money() ? ['ငွေမလောက်ဘူး', 'Not enough kyat'] : undefined, pay: () => checkout(shop),
      },
    });
  }

  // -----------------------------------------------------------------------
  // In the street
  const inFront = (shop: Shop) => !shop.id.startsWith('shop') || (p.x - shop.at.x) * Math.sin(shop.angle) + (p.z - shop.at.z) * Math.cos(shop.angle) > 0.2;
  /** Stalls pack up in the evening; the town never quite does. */
  const shut = ({ hours }: Shop) => !!hours && (hour() < hours[0] || hour() >= hours[1]);
  const clock = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const visit = (shop: Shop) => host.walkTo(`${shop.name[0]} / To ${shop.name[1]}`, shop.front, 0.8, () => open(shop));
  const things = shops.map((shop) => ({
    id: shop.id, r: shop.r, yields: true as const,
    pos: () => (Math.hypot(shop.at.x - p.x, shop.at.z - p.z) < NEAR && inFront(shop) ? shop.at : null),
    name: () => `${shop.name[0]} · ${shop.name[1]}`,
    state: () => `${shop.keeper.name[0]} · ${shop.keeper.name[1]}`,
    menu: () => {
      const reason = 'လက်ရှိအလုပ် အရင်ပြီးအောင်လုပ် · Finish what you are doing first';
      const eats = shop.stock.some((id) => { const g = GOODS[id] as Good; return g.eat || g.drink; });
      return [{ my: eats ? 'ဝယ်မယ်၊ စားမယ်၊ စကားပြောမယ်' : 'ဝယ်မယ်၊ စကားပြောမယ်', en: eats ? 'Buy, eat and talk' : 'Buy and talk', ok: host.free() && !shut(shop), reason: shut(shop) ? `ဈေးသိမ်းသွားပြီ။ ${myNum(shop.hours![0])} နာရီမှ ${myNum(shop.hours![1])} နာရီထိ · Packed away for the night. Open ${clock(shop.hours![0])}–${clock(shop.hours![1])}` : reason, go: () => visit(shop) }];
    },
  }));

  // -----------------------------------------------------------------------
  // What has been bought

  function rows(): OwnRow[] {
    const out: OwnRow[] = [];
    if (s().fedTill > host.minutes()) out.push({ id: 'fed', n: hm(s().fedTill), my: 'အားပြည့်နေတယ်', en: 'Well fed: you walk faster until then' });
    for (const [id, n] of Object.entries(s().goods)) {
      const g = good(id);
      if (!g) continue;
      const row: OwnRow = { id, pic: id, n: `${myNum(n)} ခု`, my: g.my, en: g.en };
      if (g.wear) {
        const on = s().worn[g.wear] === id;
        row.act = { label: on ? ['ချွတ်', 'Off'] : ['ဝတ်', 'Wear'], go: () => wearIt(id, !on) };
      } else if (g.eat || g.drink) row.act = { label: g.eat ? ['စား', 'Eat'] : ['သောက်', 'Drink'], go: () => { add(id, -1); eat(id); } };
      else if (g.radio) row.act = { label: ['ဖွင့်', 'Play'], go: () => host.radio() };
      else if (g.look) row.act = { label: ['သုံး', 'Use'], go: () => ctx.toast(any(g.look!)) };
      out.push(row);
    }
    return out;
  }

  /** Things in the bag that could be given to this person, once a day. */
  function gifts(who: string, say: Say): TalkChoice[] {
    const list = Object.keys(s().goods).filter((id) => good(id)?.gift && !(good(id)!.wear && s().worn[good(id)!.wear!] === id));
    if (!list.length || s().given[who] === day()) return [];
    const give = (id: string): TalkChoice => {
      const g = good(id)!;
      return { my: g.my, en: g.en, pick: () => {
        add(id, -1);
        s().given[who] = day();
        ctx.goodwill(g.gift!);
        host.chime();
        ctx.keep();
        return g.gift! >= 5 ? say('ဟာ… ဒါ ဈေးကြီးတယ်နော်။ ဘယ်တော့မှ မမေ့ဘူး။', 'Oh… but this is far too much. I’ll never forget it.') : say('ငါ့အတွက်လား။ ကျေးဇူးတင်လိုက်တာ။', 'For me? How kind of you.');
      } };
    };
    // the best present first, and never more than fit on the screen
    list.sort((a, b) => good(b)!.gift! - good(a)!.gift!);
    return [{ my: 'လက်ဆောင် ပေးချင်လို့ပါ။', en: 'I have something for you.', pick: () => say('ဘာများလဲ။', 'What is it?', [...list.slice(0, 6).map(give), { my: 'နောက်မှပါ', en: 'Another time', pick: () => null }]) }];
  }

  /** What there is to offer the monks, best first. */
  const offerings = () => Object.keys(s().goods).filter((id) => good(id)?.offer).sort((a, b) => good(b)!.offer! - good(a)!.offer!).slice(0, 4)
    .map((id) => ({ label: label(good(id)!), merit: good(id)!.offer!, take: () => add(id, -1) }));

  wardrobe.put(s().worn, s().hair);

  return {
    shops, stills, things, rows, gifts, offerings,
    /** The trader's own stall, for someone who speaks to them. */
    stallNear: (at: P2) => shops.filter((q) => q.trade === 'stall').sort((a, b) => Math.hypot(a.at.x - at.x, a.at.z - at.z) - Math.hypot(b.at.x - at.x, b.at.z - at.z))[0],
    open, shut,
    get isOpen() { return counter.isOpen; },
    get pace() { return s().fedTill > host.minutes() ? FED : 1; },
    key(code: string) {
      if (!counter.isOpen) return false;
      if (code === 'Escape' || code === 'KeyE') { counter.close(); return true; }
      // walking off ends it
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) { counter.close(); return false; }
      return code !== 'KeyB';
    },
    /** One ride on the country bus, already paid for. */
    get hasTicket() { return have('ticket') > 0; },
    useTicket() { add('ticket', -1); ctx.keep(); },
    get eating() { return !!bite; },
    update(dt: number) {
      if (!bite) return;
      bite.t -= dt;
      // held level, whatever the wrist is doing
      bite.mesh.quaternion.copy(bite.mesh.parent!.getWorldQuaternion(turn)).invert();
      if (bite.t > 0) return;
      bite.mesh.removeFromParent();
      bite = null;
    },
  };
}
export type Shops = ReturnType<typeof createShops>;
