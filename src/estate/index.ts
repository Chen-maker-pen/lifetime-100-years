import * as THREE from 'three';
import type { Game } from '../game';
import type { JournalRow } from '../living/journal';
import type { MoodThing } from '../mood/types';
import { frontZ, HomeField, SHAPES, type Home } from '../open/homefield';
import { Avatar } from '../thazin/avatar';
import { groundHeight, type P2 } from '../trip/layout';
import type { TripWorld } from '../trip/world';
import { BOARD, fenced, layGround, POST } from './ground';
import { dropHouse, makeHouse } from './houses';
import { houseOf, HOUSE_AT, into, lotAt, LOTS, outOf, resale, storeAt, STORES, type Lot, type Store, type T2 } from './lots';
import { HousePanel } from './panel';
import { buildStore, SELLER, TABLE, type Branch } from './store';

// Land and houses of the player's own (ခြံ နဲ့ အိမ်). A plot is bought at its
// board or at the store; a house is chosen at the store, finished and
// furnished, and stands on the plot the moment it is paid for. What is owned is
// in the player's own record (PlayerState.estate), so every mood has it.

export interface EstateHost {
  scene: THREE.Scene;
  world: TripWorld;
  game: Game;
  p: { x: number; y: number; z: number; heading: number };
  name(): string;
  pay(n: number, what: T2): boolean;
  earn(n: number, what: T2): void;
  toast(text: T2, good?: boolean): void;
  chime(): void;
  thud(): void;
  /** The streets are empty: nobody is selling anything. */
  quiet(): boolean;
  walkTo(label: string, at: P2, reach: number, then: () => void): void;
  /** Shows the way there on the map. */
  guide(to: P2 & { my: string; en: string }): void;
  /** Lets so many minutes pass behind a fade. */
  rest(minutes: number): void;
  /** Writes the whole game down now. */
  persist(): void;
}

const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
/** How long the new house is looked at once it is bought, s. */
const LOOK = 5;

export function createEstate(host: EstateHost) {
  const { scene, world, game, p } = host;
  const M = world.homeMats;
  const own = () => game.player.estate ??= {};
  const panel = new HousePanel(() => game.money, own);

  // -------------------------------------------------------------------
  // What stands on the plots
  const grounds = new Map<string, THREE.Object3D>();
  const houses = new Map<string, THREE.Group>();
  let field = new HomeField([], groundHeight, false);
  let named = '';
  const homeOn = (l: Lot): Home => ({ ...outOf(l, HOUSE_AT.x, HOUSE_AT.z), r: l.r, kind: own()[l.id].house!.kind, v: 0 });

  function dress(l: Lot) {
    const was = grounds.get(l.id);
    if (was) { was.removeFromParent(); was.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); if (m.geometry?.type === 'PlaneGeometry') { const s = m.material as THREE.MeshStandardMaterial; s.map?.dispose(); s.dispose(); } }); }
    const g = layGround(l, own()[l.id], host.name(), groundHeight, M);
    scene.add(g);
    grounds.set(l.id, g);
  }
  function raise(l: Lot) {
    const was = houses.get(l.id);
    if (was) { dropHouse(was); houses.delete(l.id); }
    const h = own()[l.id]?.house;
    if (h) {
      const at = homeOn(l), g = makeHouse(h.kind, M, h.paint);
      g.position.set(at.x, groundHeight(at.x, at.z), at.z);
      g.rotation.y = at.r;
      scene.add(g);
      houses.set(l.id, g);
    }
    field = new HomeField(LOTS.filter((q) => own()[q.id]?.house).map(homeOn), groundHeight, false);
  }
  function lay() { named = host.name(); for (const l of LOTS) dress(l); }
  lay();
  for (const l of LOTS) if (own()[l.id]?.house) raise(l);

  // -------------------------------------------------------------------
  // The stores
  const branches: Branch[] = STORES.map((s) => buildStore(scene, s, groundHeight(s.x, s.z), M));
  let here: Branch = branches[0];
  let star: THREE.Group | null = null;
  let shown = '';
  const sellers = branches.map((b, i) => {
    const a = new Avatar(i ? { outfit: 'longyi', model: 'woman', shirt: '#f2f0ea', longyi: '#1f5a4a', hat: false, skin: '#b9835c' } : { outfit: 'longyi', shirt: '#f1ede2', longyi: '#1f5a4a', hat: false });
    a.who = i ? 'ဒေါ်ခင်ခင်' : 'ကိုရွှေ';
    a.root.visible = false;
    scene.add(a.root);
    return { a, b, name: (i ? ['ဒေါ်ခင်ခင်', 'Daw Khin Khin'] : ['ကိုရွှေ', 'Ko Shwe']) as T2, at: outOf(b.store, SELLER.x, SELLER.z), h: b.store.r + Math.PI };
  });
  /** Puts the chosen house on the turntable. */
  function show() {
    const key = `${here.store.id} ${panel.model.kind} ${panel.paint}`;
    if (key === shown) return;
    shown = key;
    if (star) dropHouse(star);
    star = here.little(panel.model.kind, panel.paint, here.small(panel.model.kind));
    here.turn.add(star);
  }
  panel.onPick = show;
  // one lamp for whichever room or store the player is in; always there, for a new light would rebuild every material
  const lamp = new THREE.PointLight('#ffe2b8', 0, 16, 1.3);
  scene.add(lamp);

  // -------------------------------------------------------------------
  // Buying
  function takeLand(l: Lot) {
    own()[l.id] = {};
    dress(l);
  }
  function buyLand(l: Lot) {
    const at = outOf(l, BOARD.x, BOARD.z + 1.3);
    host.walkTo('ခြံရောင်းတဲ့ ဆိုင်းဘုတ် / To the board', at, 0.9, () => {
      if (own()[l.id] || !host.pay(l.price, l.name)) return;
      takeLand(l);
      host.chime();
      host.persist();
      host.toast([`${l.name[0]} ကိုယ်ပိုင်ဖြစ်ပြီ! အိမ်ဆိုင်မှာ အိမ်ရွေးပါ`, `${l.name[1]} is yours! Now choose a house at the store`], true);
    });
  }
  /** The moment the house comes up on its plot, watched from in front of it. */
  let reveal: { l: Lot; t: number; eye: THREE.Vector3; at: THREE.Vector3; dust: THREE.Mesh[] } | null = null;
  const puff = new THREE.MeshBasicMaterial({ color: '#cdb58c', transparent: true, depthWrite: false });
  const ball = new THREE.SphereGeometry(1, 10, 7);
  function begin(l: Lot) {
    const e = outOf(l, 9.5, 14), c = outOf(l, HOUSE_AT.x + 1, HOUSE_AT.z + 1), y = groundHeight(c.x, c.z);
    const dust = Array.from({ length: 18 }, (_, i) => {
      const a = i / 18 * Math.PI * 2, q = outOf(l, HOUSE_AT.x + Math.cos(a) * 6.2, HOUSE_AT.z + 1.5 + Math.sin(a) * 6.6), m = new THREE.Mesh(ball, puff);
      m.position.set(q.x, groundHeight(q.x, q.z) + 0.3, q.z);
      m.scale.setScalar(0.01);
      scene.add(m);
      return m;
    });
    reveal = { l, t: 0, eye: new THREE.Vector3(e.x, y + 5.6, e.z), at: new THREE.Vector3(c.x, y + 3, c.z), dust };
    houses.get(l.id)?.scale.set(1, 0.001, 1);
  }
  function endReveal() {
    if (!reveal) return;
    for (const d of reveal.dust) d.removeFromParent();
    houses.get(reveal.l.id)?.scale.set(1, 1, 1);
    reveal = null;
  }
  panel.onBuy = () => {
    const { model: m, lot: l } = panel, { total } = panel.bill;
    if (total > 0) { if (!host.pay(total, m.name)) return; } else if (total < 0) host.earn(-total, ['အိမ်လဲလို့ ပြန်ရငွေ', 'Back from the exchange']);
    const put = () => {
      own()[l.id] = { house: { kind: m.kind, paint: panel.paint, at: game.minutes } };
      dress(l);
      raise(l);
      // nobody is left standing inside a wall
      if (lotAt(p.x, p.z) === l) { const q = outOf(l, 0, 12); p.x = q.x; p.z = q.z; p.y = groundHeight(q.x, q.z); }
    };
    put();
    host.persist();
    panel.close();
    begin(l);
    host.toast([`${m.name[0]} ရပြီ! ${l.name[0]}မှာ အဆင်သင့် ရပ်နေပြီ`, `Your ${m.name[1].toLowerCase()} is standing on the ${l.name[1].toLowerCase()}, ready to live in`], true);
    const gate = outOf(l, -5.5, 18);
    host.guide({ ...gate, my: 'ကိုယ့်အိမ်', en: 'Your house' });
  };
  let sure = { id: '', until: 0 };
  function sell(l: Lot) {
    const h = own()[l.id]?.house;
    if (!h) return;
    if (sure.id !== l.id || performance.now() > sure.until) {
      sure = { id: l.id, until: performance.now() + 12_000 };
      host.toast([`အိမ်ကို ${ks(resale(h.kind))} နဲ့ ရောင်းမှာ သေချာရင် နောက်တစ်ခါ ထပ်ရွေးပါ`, `The house goes for ${ks(resale(h.kind))}. Choose it once more if you are sure`], false);
      return;
    }
    sure.id = '';
    host.earn(resale(h.kind), ['အိမ်ရောင်းရငွေ', 'For the house']);
    own()[l.id] = {};
    dress(l);
    raise(l);
    host.persist();
  }
  /** Until six in the morning. */
  const rest = () => { const m = game.minutes % 1440; host.rest((m < 360 ? 360 : 1800) - m); };
  const nearest = (): Store => [...STORES].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  const toStore = () => { const s = nearest(), q = outOf(s, 0, 6); host.guide({ ...q, my: s.name[0], en: s.name[1] }); host.toast(['မြေပုံမှာ အိမ်ဆိုင်ကို လမ်းပြထားတယ်', 'The way to the house store is on the map']); };

  // -------------------------------------------------------------------
  // Solid things, floors and rooms
  const open = world.walkable, top = world.surface, room = world.room;
  world.walkable = (x, z, feet = 0) => {
    if (!open(x, z, feet)) return false;
    const l = lotAt(x, z, 1);
    if (l) {
      const q = into(l, x, z), mine = own()[l.id];
      if (mine ? fenced(q.x, q.z) : Math.abs(Math.abs(q.x - BOARD.x) - 1.35) < 0.25 && Math.abs(q.z - BOARD.z) < 0.25) return false;
      return !mine?.house || !field.blocked(x, z, feet);
    }
    const s = storeAt(x, z);
    return !s || !branches[STORES.indexOf(s)].solid(x, z);
  };
  world.surface = (x, z, feet = 0) => {
    const y = top(x, z, feet);
    if (lotAt(x, z)) return Math.max(y, field.surface(x, z, feet));
    const s = storeAt(x, z);
    return s ? Math.max(y, branches[STORES.indexOf(s)].floor) : y;
  };
  world.room = (x, y, z) => {
    if (lotAt(x, z)) { const r = field.room(x, y, z); return r ? `own${r}` : room(x, y, z); }
    const s = storeAt(x, z);
    return (s && branches[STORES.indexOf(s)].room(x, y, z)) || room(x, y, z);
  };

  // -------------------------------------------------------------------
  // Things to click
  const poor = 'ငွေမလောက် · Not enough kyat';
  const near = (q: P2, d: number) => Math.hypot(p.x - q.x, p.z - q.z) < d;
  const v = new THREE.Vector3();
  const spot = (q: P2, up: number) => v.clone().set(q.x, groundHeight(q.x, q.z) + up, q.z);
  const restable = { my: 'မနက်ထိ အနားယူမယ်', en: 'Rest here until morning', ok: true, go: rest };
  const things: MoodThing[] = [];
  for (const l of LOTS) {
    const board = spot(outOf(l, BOARD.x, BOARD.z), 1.5), post = spot(outOf(l, POST.x, POST.z), 1.5);
    things.push({
      id: `lot-${l.id}`, r: 1.3, pos: () => (own()[l.id] ? post : board),
      name: () => `${l.name[0]} · ${l.name[1]}`,
      state: () => { const o = own()[l.id]; return !o ? `ရောင်းရန် · for sale · ${ks(l.price)}` : o.house ? `ကိုယ်ပိုင် · yours · ${houseOf(o.house.kind).name[1]}` : 'ကိုယ်ပိုင်ခြံ၊ အိမ်မရှိသေး · yours, no house yet'; },
      menu: () => {
        const o = own()[l.id];
        if (host.quiet()) return [];
        if (!o) return [
          { my: `ဒီခြံ ဝယ်မယ် (${ks(l.price)})`, en: 'Buy this plot', ok: game.money >= l.price, reason: poor, go: () => buyLand(l) },
          { my: 'အိမ်ဆိုင် လမ်းပြပါ', en: 'Show me the way to the house store', ok: true, go: toStore },
        ];
        if (!o.house) return [{ my: 'အိမ်ဆိုင်မှာ အိမ်သွားရွေးမယ်', en: 'Choose a house: show me the way to the store', ok: true, go: toStore }];
        return [
          { my: 'တခြားအိမ်နဲ့ လဲမယ်', en: 'Change the house: show me the way to the store', ok: true, go: toStore },
          { my: `အိမ်ကို ပြန်ရောင်းမယ် (+${ks(resale(o.house.kind))})`, en: 'Sell the house back for half; the land stays yours', ok: field.at(p.x, p.z, p.y) < 0, go: () => sell(l) },
        ];
      },
    });
    things.push({
      id: `home-${l.id}`, r: 0.9,
      pos: () => {
        const h = own()[l.id]?.house;
        if (!h) return null;
        const s = SHAPES[h.kind], q = outOf(l, HOUSE_AT.x, HOUSE_AT.z + s.d / 2), base = outOf(l, HOUSE_AT.x, HOUSE_AT.z);
        return v.clone().set(q.x, groundHeight(base.x, base.z) + s.floor + 1.1, q.z);
      },
      name: () => { const h = own()[l.id]?.house; return h ? houseOf(h.kind).name.join(' · ') : ''; },
      state: () => 'ကိုယ့်အိမ် · your own home',
      menu: () => [
        { my: 'အိမ်ထဲ ဝင်မယ်', en: 'Go in', ok: field.at(p.x, p.z, p.y) < 0, reason: 'အိမ်ထဲမှာပါ · You are inside', go: () => host.walkTo('အိမ်ထဲ / Into the house', outOf(l, HOUSE_AT.x, HOUSE_AT.z + 1.6), 0.5, () => {}) },
        restable,
      ],
    });
  }
  const browse = (b: Branch) => host.walkTo('အိမ်တွေကြည့် / See the houses', outOf(b.store, 1.4, 1.4), 0.9, () => {
    here = b;
    const t = outOf(b.store, TABLE.x, TABLE.z);
    p.heading = Math.atan2(p.x - t.x, p.z - t.z);
    b.stock();
    panel.open();
  });
  for (const s of sellers) {
    const menu = () => [{ my: 'ခြံနဲ့ အိမ်တွေ ကြည့်မယ်', en: 'See the land and the houses', ok: !host.quiet(), reason: 'အခု ပိတ်ထားတယ် · Closed just now', go: () => browse(s.b) }];
    const table = outOf(s.b.store, TABLE.x, TABLE.z);
    things.push(
      { id: `estate-seller-${s.b.store.id}`, r: 0.6, pos: () => (s.a.root.visible ? v.clone().set(s.at.x, s.b.floor + 1.2, s.at.z) : null), name: () => s.name.join(' · '), state: () => 'ခြံနဲ့အိမ် အရောင်း · sells land and houses', menu },
      { id: `estate-table-${s.b.store.id}`, r: 2.1, pos: () => (near(table, 60) ? v.clone().set(table.x, s.b.floor + 1.4, table.z) : null), name: () => 'အိမ်ပုံစံငယ် · Model house', state: () => 'အိမ် ၇ မျိုး ရွေးလို့ရ · seven houses to choose from', menu },
    );
  }

  // nothing else is pointed at while the card is open or the new house comes up
  for (const t of things) { const where = t.pos; t.pos = () => (panel.isOpen || reveal ? null : where()); }

  const still = (pos: THREE.Vector3, at: THREE.Vector3) => ({ kind: 'still' as const, pos, at });
  return {
    things,
    get isOpen() { return panel.isOpen || !!reveal; },
    camera() {
      if (reveal) return still(reveal.eye, reveal.at);
      if (!panel.isOpen) return null;
      const e = outOf(here.store, 0.6, 3.3), a = outOf(here.store, 1.25, TABLE.z);
      return still(new THREE.Vector3(e.x, here.floor + 2.9, e.z), new THREE.Vector3(a.x, here.floor + 1.35, a.z));
    },
    key(code: string) {
      if (reveal) { if (['Escape', 'KeyE', 'Enter', 'Space'].includes(code)) endReveal(); return true; }
      if (!panel.isOpen) return false;
      if (code === 'Escape') panel.close();
      return true;
    },
    /** Green dots on the maps: the plots that are the player's. */
    dots: () => LOTS.filter((l) => own()[l.id]).map((l) => ({ x: l.x, z: l.z, color: '#6fe09a' })),
    journal(): JournalRow[] {
      const mine = LOTS.filter((l) => own()[l.id]), built = mine.filter((l) => own()[l.id].house);
      const text: T2 = mine.length
        ? [`ခြံ ${mine.length} ကွက် · အိမ် ${built.length} လုံး`, mine.map((l) => { const h = own()[l.id].house; return `${l.name[1]}: ${h ? houseOf(h.kind).name[1].toLowerCase() : 'no house yet'}`; }).join('. ')]
        : [`ခြံတစ်ကွက် ${ks(LOTS[0].price)} က စတယ်။ အိမ်ကို ရွှေအိမ်ဆိုင်မှာ ရွေးပါ`, `A plot costs ${ks(LOTS[0].price)} or more. Choose a finished house at the Shwe Ein store; it is on your land at once`];
      return [{ title: ['ကိုယ့်ခြံနဲ့ အိမ်', 'Your land and houses'], text, track: mine.length && built.length ? undefined : toStore }];
    },
    update(dt: number) {
      if (host.name() !== named) lay();
      if (reveal) {
        const r = reveal;
        const before = r.t;
        r.t += dt;
        // up it comes, a little too far, and settles
        const k = Math.min(1, Math.max(0, (r.t - 0.7) / 0.9)), grown = k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
        houses.get(r.l.id)?.scale.set(1, Math.max(0.001, grown), 1);
        if (before < 1.5 && r.t >= 1.5) { host.thud(); host.chime(); }
        const d = Math.max(0, r.t - 1);
        puff.opacity = 0.55 * Math.max(0, 1 - d / 1.6);
        r.dust.forEach((m, i) => { m.scale.setScalar(d > 0 && d < 1.6 ? 0.5 + d * (0.9 + i % 3 * 0.25) : 0.01); });
        if (r.t > LOOK) endReveal();
      }
      for (const s of sellers) {
        const close = near(s.b.store, 70);
        s.a.root.visible = close && !host.quiet();
        if (close) s.b.stock();
        if (!s.a.root.visible) continue;
        const want = near(s.at, 6) ? Math.atan2(s.at.x - p.x, s.at.z - p.z) : s.b.store.r + Math.PI;
        s.h += Math.atan2(Math.sin(want - s.h), Math.cos(want - s.h)) * Math.min(1, dt * 4);
        s.a.root.position.set(s.at.x, s.b.floor, s.at.z);
        s.a.root.rotation.y = s.h;
        s.a.update(dt, 0, 0, false);
        if (!star) { here = s.b; show(); }
      }
      const n = field.at(p.x, p.z, p.y);
      let glow = 0;
      if (n >= 0) {
        const h = field.homes[n];
        lamp.position.set(h.x, field.base(n) + SHAPES[h.kind].floor + 2.5, h.z);
        glow = 11;
      } else if (near(here.store, 30)) {
        const q = outOf(here.store, 1.5, 2.2);
        lamp.position.set(q.x, here.floor + 3.5, q.z);
        glow = 9;
      }
      lamp.intensity += (glow - lamp.intensity) * Math.min(1, dt * 5);
      if (star) here.turn.rotation.y += dt * (panel.isOpen ? 0.35 : 0.16);
    },
    debug: { panel, own, field: () => field, buyLand, sell, browse: (i: number) => browse(branches[i]), LOTS, STORES, outOf },
  };
}
