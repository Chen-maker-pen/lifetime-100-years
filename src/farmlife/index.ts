import * as THREE from 'three';
import type { MoodHost, MoodRun, MoodThing } from '../mood/types';
import type { T2 } from '../living/missions';
import { Counter } from '../shops/panel';
import { cropPic } from '../shops/pics';
import { F, SPOT, toFarm, VILLAGE, type P2 } from '../trip/layout';
import { currentStep } from '../thazin/farm/logic';
import { MARKET, TARGETS } from '../thazin/farm/layout';
import { groundHeight } from '../thazin/terrain';
import { myNum } from '../trip/ui';
import { amount, CROP_IDS, CROPS, dice, orderOf, priceOf, SOLD, wanted, type CropId } from './crops';
import { createLand, growth, isCrop, PLOTS, ripe, rowZ, signAt, type Plot } from './land';
import { createNights, GATE_AT, NIGHT } from './nights';
import { fresh, newLand, type FarmState } from './state';
import { COOP } from './places';
import { createVillage } from './village';
import { audio } from '../audio';
import { tempo } from '../auto/tempo';
import type { AutoJob } from '../auto';
import { createFair } from '../cartrace';
import { createWork, HIRE, rowsFor, TASKS, type Task } from './work';

// Farming life (လယ်သမားဘဝ): the everyday life of a villager with land of
// their own. The first plot of rice is the farm's own lesson (src/thazin/farm);
// this adds land to buy, nine crops that ripen in minutes, buyers in the
// village and in town, hens, a toddy stall, and Mandalay by night.

const WAGE = 3000;
/** Watering, sowing and the rest, in the order a field needs them. */
const ORDER: Task[] = ['harvest', 'water', 'weed', 'sow', 'plough'];

const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
const clock = (minutes: number) => { const m = Math.max(0, Math.ceil(minutes)); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : `0:${String(m).padStart(2, '0')}`; };

export function createFarmLife(host: MoodHost): MoodRun {
  const G = host.game;
  const s = host.load<FarmState>(fresh);
  const keep = () => { host.keep(s); };
  const save = () => { keep(); host.persist(); };
  const now = () => G.minutes;
  const day = () => Math.floor(G.minutes / 1440);
  const hour = () => (G.minutes % 1440) / 60;
  const counter = new Counter();
  const land = createLand(host.world.farmyard, s, now);
  /** Rested and in good spirits after a night out: the work goes faster. */
  const happy = () => s.happy > G.minutes;

  // -------------------------------------------------------------------
  // Work
  const work = createWork(host, s, land, {
    now, fast: happy, strong: () => fair.champion(),
    finished(task, _plot, row, crop, mine) {
      // each row in one go rings a little higher than the last
      if (mine) audio.play('bell.small', null, { level: 0.3, rate: 1 + Math.min(7, work.mine?.done ?? 0) * 0.12 });
      if (task !== 'harvest' || !crop) return;
      const c = CROPS[crop];
      const quick = mine && tempo.brisk;
      const n = Math.round(c.yield * (row.weeded ? 1.25 : 1) * (quick ? 1.15 : 1));
      if (mine) host.pop(`${c.icon} +${n}${quick && c.yield > 3 ? ' ⚡' : ''}`);
      s.picked[crop] = (s.picked[crop] ?? 0) + n;
      // paddy goes to the mill with the rest of the player's own
      if (crop === 'rice') G.player.bag.paddy = (G.player.bag.paddy ?? 0) + n; else s.store[crop] = (s.store[crop] ?? 0) + n;
    },
    over(task, plot, rows, mine, labour) {
      if (labour) {
        s.labour[plot.id] = day();
        host.earn(WAGE, ['နေ့စားခ', 'A day’s wage']);
        save();
        return;
      }
      if (!rows) return;
      if (mine) host.sound.chime();
      const soon = Math.min(...s.land[plot.id].filter((r) => r.s === 'growing').map((r) => CROPS[r.crop!].grow - (now() - r.at!)));
      const text: Record<Task, T2> = {
        plough: ['လယ်ထွန်ပြီးပြီ။ ဘာစိုက်မလဲ', 'Ploughed. What will you plant?'],
        sow: ['စိုက်ပြီးပြီ။ ရေလောင်းရင် ပေါက်လာမယ်', 'Sown. Water it and it starts to grow'],
        water: [`ရေဝပြီ။ ${myNum(clock(soon))} မိနစ်နဲ့ ရင့်မယ်`, `Watered. The first is ripe in ${clock(soon)}`],
        weed: ['ပေါင်းရှင်းပြီ။ လေးပုံတစ်ပုံ ပိုထွက်မယ်', 'Weeded. It will give a quarter more'],
        harvest: ['ရိတ်သိမ်းပြီးပြီ။ ရွာမှာ ဒါမှမဟုတ် မြို့မှာ ရောင်းပါ', 'All in. Sell it in the village or take it to town'],
      };
      host.toast([`${mine ? '' : 'အကူက '}${text[task][0]}`, `${mine ? '' : 'Your helper: '}${text[task][1]}`]);
      save();
    },
  });
  const fair = createFair(host, s, { day, save });
  const village = createVillage(host, s, { counter, keep, day });
  const nights = host.world.nights && createNights(host, s, host.world.nights, {
    counter, keep,
    gossip() {
      const c = CROPS[wanted(day() + 1)], today = CROPS[wanted(day())];
      return dice(day(), Math.floor(now() / 7)) < 0.6
        ? [`မနက်ဖြန် မန္တလေးမှာ ${c.name[0]} ဈေးတက်မယ်တဲ့။ ဦးကျော်ပြောတာ။`, `U Kyaw says ${c.name[1].toLowerCase()} will be the thing to sell tomorrow.`]
        : [`ဒီနေ့ ${today.name[0]} မလောက်ဘူး။ ရှိရင် ယူလာခဲ့ပါလား။`, `The whole town is short of ${today.name[1].toLowerCase()} today.`];
    },
  });

  // -------------------------------------------------------------------
  // Buying land and choosing seed
  function buy(p: Plot) {
    host.walkTo('လယ်ပိုင်ရှင်ဆီ / To the board', F(signAt(p).x - 0.9, signAt(p).z), 0.8, () => {
      if (!host.pay(p.price, [`${p.name[0]} ဝယ်`, p.name[1]])) return;
      s.land[p.id] = newLand();
      land.open(p);
      land.touch();
      host.sound.chime();
      save();
    });
  }

  function seeds(p: Plot, rows: number[], hired: boolean) {
    const plant = (id: CropId, n: number) => () => { counter.close(); if (hired) work.hire(p, 'sow', rows.slice(0, n), id); else work.start(p, 'sow', rows.slice(0, n), id); };
    counter.show({
      shop: ['မျိုးစေ့', 'Seed'], keeper: p.name, says: [`အတန်း ${myNum(rows.length)} တန်း အဆင်သင့်ပဲ။ ဘာစိုက်မလဲ။`, `${rows.length} rows are ready. What will you plant?${hired ? ` Your helper takes ${HIRE} Ks a row on top.` : ''}`], money: ks(G.money),
      cards: CROP_IDS.map((id) => {
        const c = CROPS[id];
        const each = c.seed + (hired ? HIRE : 0);
        const can = Math.min(rows.length, Math.floor(G.money / each));
        const worth = id === 'rice' ? 6 * 2800 - 500 : c.yield * priceOf(id, day(), 'village');
        return {
          pic: cropPic(id), my: c.name[0], en: `${c.name[1]} · ripe in ${clock(c.grow)}`, price: `${ks(c.seed)} a row`,
          note: id === 'rice' ? [`${myNum(1)} တင်း၊ ကြိတ်ပြီးရောင်း`, `1 basket, about ${ks(worth)} once milled`] as T2 : [`တစ်တန်း ${myNum(c.yield)} ${c.unit[0]}`, `${c.yield} ${c.unit[1]}, about ${ks(worth)} today`] as T2,
          buttons: [
            ...(rows.length > 1 ? [{ label: ['၁ တန်း', '1 row'] as T2, off: can < 1, go: plant(id, 1) }] : []),
            { label: [`${myNum(Math.max(1, can))} တန်း`, `${Math.max(1, can)} ${can > 1 ? 'rows' : 'row'}`] as T2, off: can < 1, go: plant(id, can) },
          ],
        };
      }), asks: [],
    });
  }

  // -------------------------------------------------------------------
  // Working by itself (src/auto)

  /** Kyat a row makes for each minute it takes, field work and all. */
  const worth = (id: CropId) => (CROPS[id].yield * priceOf(id, day(), 'village') - CROPS[id].seed) / (CROPS[id].grow + 60);
  const best = () => SOLD.filter((id) => G.money >= CROPS[id].seed).sort((a, b) => worth(b) - worth(a))[0] as CropId | undefined;
  function job(): AutoJob | null {
    const mine = PLOTS.filter((p) => s.land[p.id]);
    const taken = new Set(work.hired.map((h) => `${h.plot.id}${h.task}`));
    for (const t of ORDER) for (const p of mine) {
      let rows = rowsFor(s.land[p.id], t, now());
      if (!rows.length || taken.has(`${p.id}${t}`)) continue;
      let crop: CropId | undefined;
      if (t === 'sow') {
        crop = s.sow && G.money >= CROPS[s.sow].seed ? s.sow : best();
        if (!crop) continue;
        rows = rows.slice(0, Math.floor(G.money / CROPS[crop].seed));
      }
      return { text: [`${p.name[0]} · ${TASKS[t].doing[0]}`, `${TASKS[t].doing[1]} ${p.name[1].toLowerCase()}`], go: () => work.start(p, t, rows, crop) };
    }
    if (s.eggs >= 6) return { text: ['ကြက်ဥ ကောက်နေ', 'Collecting the eggs'], at: F(COOP.x + 0.3, COOP.z + 1.5), go: village.collect };
    if (SOLD.some((id) => s.store[id]) || s.basket >= 12) return { text: ['မမြဆီ ရောင်းနေ', 'Selling to Ma Mya'], at: { x: village.where.mya.x, z: village.where.mya.z }, reach: 1.6, go: village.sellAll };
    let soon: AutoJob | null = null;
    for (const p of mine) for (const r of s.land[p.id]) {
      if (r.s !== 'growing') continue;
      const c = CROPS[r.crop!], g = growth(r, now());
      // weeds are the next thing if they are not up yet
      const left = c.grow * ((!r.weeded && r.crop !== 'rice' && g <= 0.25 ? 0.26 : 1) - g);
      if (!soon || left < soon.wait!) soon = { text: [`${c.icon} ${c.name[0]} ကြီးလာတာ ကြည့်နေ`, `Watching the ${c.name[1].toLowerCase()} grow`], at: F(signAt(p).x - 0.9, signAt(p).z), reach: 1, wait: left };
    }
    return soon;
  }

  const poor = 'ငွေမလောက် · Not enough kyat';
  function menu(p: Plot): ReturnType<MoodThing['menu']> {
    const rows = s.land[p.id];
    if (!rows) return [
      { my: 'ဒီလယ် ဝယ်မယ်', en: `Buy this land (${ks(p.price)})`, ok: G.money >= p.price, reason: poor, go: () => buy(p) },
      { my: 'ပိုင်ရှင်ဆီမှာ နေ့စားလုပ်', en: `Weed the owner’s rice for a day’s wage (${ks(WAGE)})`, ok: s.labour[p.id] !== day() && !work.mine, reason: 'ဒီနေ့ လုပ်ပြီးပြီ · Done for today', go: () => work.start(p, 'weed', [2, 3], undefined, true) },
    ];
    const out: ReturnType<MoodThing['menu']> = [{ my: '▶ အလိုအလျောက် အကုန်လုပ်', en: 'Do all the farm work by itself (O)', ok: true, go: host.auto.start }];
    const jobs = ORDER.map((t) => [t, rowsFor(rows, t, now())] as const).filter(([, r]) => r.length);
    for (const [t, r] of jobs) {
      const [my, en] = TASKS[t].name;
      out.push({ my: `${my} · ${myNum(r.length)} တန်း`, en: `${en} ${r.length} ${r.length > 1 ? 'rows' : 'row'}`, ok: true, go: () => (t === 'sow' ? seeds(p, r, false) : work.start(p, t, r)) });
    }
    if (jobs.length) {
      const [t, r] = jobs[0];
      out.push({ my: `ရွာသား ငှား · ${TASKS[t].name[0]}`, en: `Hire a neighbour to ${TASKS[t].name[1].toLowerCase()} (${ks(HIRE)} a row)`, ok: work.free && G.money >= HIRE, reason: work.free ? poor : 'အားတဲ့သူ မရှိဘူး · Both neighbours are busy', go: () => (t === 'sow' ? seeds(p, r, true) : work.hire(p, t, r)) });
    }
    return out;
  }
  /** One line about how a plot is doing. */
  function report(p: Plot): T2 {
    const rows = s.land[p.id];
    const ready = rows.filter((r) => ripe(r, now())).length;
    if (ready) return [`${myNum(ready)} တန်း ရင့်ပြီ`, `${ready} ${ready > 1 ? 'rows' : 'row'} ready to harvest`];
    const growing = rows.filter((r) => r.s === 'growing');
    if (growing.length) {
      const first = growing.reduce((a, b) => (CROPS[a.crop!].grow - (now() - a.at!) < CROPS[b.crop!].grow - (now() - b.at!) ? a : b));
      const c = CROPS[first.crop!], left = clock(c.grow - (now() - first.at!));
      return [`${c.name[0]} · ${myNum(left)} မှာ ရင့်မယ်`, `${c.name[1]} · ripe in ${left} (${Math.round(growth(first, now()) * 100)}%)`];
    }
    if (rows.some((r) => r.s === 'sown')) return ['ရေလောင်းဖို့ စောင့်နေ', 'sown, waiting for water'];
    if (rows.some((r) => r.s === 'ploughed')) return ['စိုက်ဖို့ အဆင်သင့်', 'ploughed, ready to plant'];
    return ['လယ်ထွန်ဖို့ လိုတယ်', 'needs ploughing'];
  }

  const point = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const things: MoodThing[] = PLOTS.map((p) => {
    const sign = signAt(p);
    const q = F(sign.x, sign.z);
    const at = new THREE.Vector3(q.x, VILLAGE.y + groundHeight(sign.x, sign.z) + 1.1, q.z);
    const here = new THREE.Vector3();
    return {
      id: `plot-${p.id}`, r: 0.9,
      pos: () => {
        if (!host.world.farmyard.visible || work.mine) return null;
        // standing on it is near enough
        const f = toFarm(host.p.x, host.p.z);
        return s.land[p.id] && f.x > p.x0 - 0.6 && f.x < p.x1 && f.z > p.z0 && f.z < p.z1 ? here.set(host.p.x, host.p.y + 0.2, host.p.z) : at;
      },
      hit: (ray) => {
        if (!s.land[p.id] || work.mine || !host.world.farmyard.visible) return null;
        plane.constant = -VILLAGE.y + 0.1;
        if (!ray.intersectPlane(plane, point)) return null;
        const f = toFarm(point.x, point.z);
        return f.x > p.x0 && f.x < p.x1 && f.z > p.z0 && f.z < p.z1 ? point.distanceTo(ray.origin) : null;
      },
      name: () => `${p.name[0]} · ${p.name[1]}`,
      state: () => (s.land[p.id] ? report(p).join(' · ') : `ရောင်းရန် · for sale · ${ks(p.price)}`),
      menu: () => menu(p),
    };
  });
  things.push(...village.things, ...(nights?.things ?? []), ...fair.things);

  // -------------------------------------------------------------------
  // What to do next
  const has = () => SOLD.some((id) => s.store[id]) || s.basket > 0;
  const mid = (p: Plot, i: number) => F(9.5, rowZ(p, i));
  function next(): { my: string; en: string; at?: P2 | null } | null {
    const race = fair.next(true);
    if (race) return race;
    const m = work.mine;
    if (m) return { my: `${TASKS[m.task].doing[0]} · ${myNum(m.done)}/${myNum(m.total)} တန်း · WASD နဲ့ ရပ်`, en: `${TASKS[m.task].doing[1]} · ${m.done}/${m.total} rows · WASD to stop` };
    // the first rice is the farm's own lesson
    if (!G.player.story.tutorialDone) return null;
    const home = host.world.farmyard.visible;
    // rice on the way from the field to somebody's pot
    const rice = currentStep(G.player, G.village);
    if (rice.target === 'market:rice') return home
      ? { my: 'ဆန်ကို ရွာဈေးမှာ ရောင်း၊ ဒါမှမဟုတ် မန္တလေးက ဒေါ်မြင့်ဆီ ယူသွား', en: 'Sell your rice at the village market, or take it to Daw Myint in Mandalay for more', at: F(MARKET.rice.x + 1.6, MARKET.rice.z) }
      : { my: 'ဒေါ်မြင့်ဆီမှာ ဆန်ရောင်းပါ', en: 'Sell your rice to Daw Myint', at: SPOT.dawmyint };
    const spot = rice.target && /^(mill|row:|river|pick:(yoke|sickle))/.test(rice.target) ? TARGETS.find((t) => t.id === rice.target) : null;
    if (spot && home) return { my: rice.my, en: rice.en, at: F(spot.x, spot.z) };
    const mine = PLOTS.filter((p) => s.land[p.id]);
    const cheapest = PLOTS.filter((p) => !s.land[p.id]).sort((a, b) => a.price - b.price)[0];
    if (!mine.length) {
      return G.money >= cheapest.price
        ? { my: `ကိုယ်ပိုင်လယ် ဝယ်ကြမယ်။ ${cheapest.name[0]} ${ks(cheapest.price)}`, en: `Buy land of your own: ${cheapest.name[1].toLowerCase()}, ${ks(cheapest.price)}`, at: F(signAt(cheapest).x, signAt(cheapest).z) }
        : { my: `လယ်ဝယ်ဖို့ ${ks(cheapest.price)} စုပါ။ နေ့စား လုပ်လို့ရတယ်၊ လှည်းပြိုင်ပွဲမှာလည်း ဆုရနိုင်တယ်`, en: `Save ${ks(cheapest.price)} for your first land. Any owner’s board has a day’s work, and there are prizes at the cart races`, at: F(signAt(cheapest).x, signAt(cheapest).z) };
    }
    const taken = new Set(work.hired.map((h) => `${h.plot.id}${h.task}`));
    for (const t of ORDER) for (const p of mine) {
      const rows = rowsFor(s.land[p.id], t, now());
      if (!rows.length || taken.has(`${p.id}${t}`)) continue;
      const say: Record<Task, T2> = {
        harvest: [`${p.name[0]} ရင့်ပြီ။ ရိတ်သိမ်းပါ`, `${p.name[1]} is ripe. Harvest it`],
        water: [`${p.name[0]} ရေလောင်းပါ`, `Water ${p.name[1].toLowerCase()}`],
        weed: [`${p.name[0]} ပေါင်းသင်ရင် ပိုထွက်မယ်`, `Weed ${p.name[1].toLowerCase()} for a quarter more`],
        sow: [`${p.name[0]} ဘာစိုက်မလဲ ရွေးပါ`, `Choose what to plant on ${p.name[1].toLowerCase()}`],
        plough: [`${p.name[0]} လယ်ထွန်ပါ`, `Plough ${p.name[1].toLowerCase()}`],
      };
      return { my: say[t][0], en: `${say[t][1]} (click the field, or E)`, at: mid(p, rows[0]) };
    }
    if (has()) return home
      ? { my: 'မမြဆီမှာ ရောင်း၊ ဒါမှမဟုတ် ဈေးပိုရတဲ့ မန္တလေးကို ယူသွား', en: 'Sell to Ma Mya, or take it to Mandalay for more', at: { x: village.where.mya.x, z: village.where.mya.z } }
      : { my: 'ဦးကျော်ရဲ့ ပွဲရုံမှာ သီးနှံရောင်းပါ', en: 'Sell your crops to U Kyaw by the riverside market', at: { x: village.where.kyaw.x, z: village.where.kyaw.z } };
    if (cheapest && G.money >= cheapest.price * 1.1) return { my: `နောက်လယ်တစ်ကွက် ဝယ်နိုင်ပြီ။ ${cheapest.name[0]}`, en: `You can afford more land: ${cheapest.name[1].toLowerCase()}, ${ks(cheapest.price)}`, at: F(signAt(cheapest).x, signAt(cheapest).z) };
    const p = mine.find((q) => s.land[q.id].some((r) => r.s === 'growing'));
    if (nights?.open() && G.money > 15000 && !happy()) return { my: 'ညဘက်ပဲ။ မန္တလေး ကျုံးဘေးမှာ KTV၊ ဘီယာ၊ အက', en: 'Night has come. Karaoke, beer and dancing by the moat in Mandalay', at: GATE_AT };
    const festival = hour() > 6 && hour() < 17 && home ? fair.next(false) : null;
    if (festival) return festival;
    if (p) { const [my, en] = report(p); return { my, en: `${en}. ${village.toddyOpen() && home ? 'The toddy stall is open meanwhile' : 'Feed the hens or fish while you wait'}`, at: null }; }
    return null;
  }

  // -------------------------------------------------------------------
  let since = 0;
  return {
    things, next, job,
    get working() { return !!work.mine; },
    halt: () => work.stop(true),
    picks: () => (PLOTS.some((p) => s.land[p.id]) ? [
      { id: '', icon: '⭐', name: ['ဈေးအကောင်းဆုံး', 'Whatever pays best'], on: !s.sow },
      ...CROP_IDS.map((id) => ({ id, icon: CROPS[id].icon, name: CROPS[id].name, on: s.sow === id })),
    ] : []),
    pick(id) { s.sow = isCrop(id) ? id : ''; keep(); },
    get pose() { return fair.acting ? 'sit' : work.pose ?? nights?.pose ?? null; },
    get locked() { return fair.busy || counter.isOpen || !!nights?.acting; },
    get sway() { return nights?.sway ?? 0; },
    get pace() { return s.drunk > 3 ? 0.8 : happy() ? 1.08 : 1; },
    get alarm() { return fair.acting; },
    get restless() { return fair.busy; },
    view: fair.view,
    click: fair.click,
    route: fair.route,
    keyUp: fair.keyUp,
    key(code) {
      if (fair.key(code)) return true;
      const walking = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code);
      if (counter.isOpen) {
        if (code === 'Escape' || code === 'KeyE' || walking) counter.close();
        return true;
      }
      if (work.mine && (walking || code === 'Escape')) { work.stop(); return !walking; }
      return false;
    },
    bag: () => [
      ...CROP_IDS.filter((id) => s.store[id]).map((id) => ({ id: `crop-${id}`, pic: cropPic(id), n: `${myNum(s.store[id]!)} ${CROPS[id].unit[0]}`, my: CROPS[id].name[0], en: `${CROPS[id].name[1]} · ${s.store[id]} ${CROPS[id].unit[1]}` })),
      ...(s.basket ? [{ id: 'eggs', pic: 'eggs', n: `${myNum(s.basket)} လုံး`, my: 'ကြက်ဥ', en: 'Eggs' }] : []),
    ],
    journal() {
      const mine = PLOTS.filter((p) => s.land[p.id]);
      const w = CROPS[wanted(day())], order = orderOf(day()), oc = CROPS[order.crop];
      return [
        fair.journal(),
        { title: ['ကိုယ့်လယ်', 'Your land'], text: mine.length ? [`${myNum(mine.length)}/${myNum(PLOTS.length)} ကွက် · သီးနှံရောင်းရငွေ ${ks(s.takings)}`, `${mine.length} of ${PLOTS.length} plots · ${ks(s.takings)} taken for crops. ${mine.map((p) => `${p.name[1]}: ${report(p)[1]}`).join('. ')}`] : [`ပထမဆုံးကွက် ${ks(PLOTS[0].price)}`, `The first plot costs ${ks(PLOTS[0].price)}. Boards stand along the path by the paddies`] },
        { title: ['ဒီနေ့ဈေး', 'Prices today'], text: [`မန္တလေးမှာ ${w.name[0]} ဈေးအကောင်းဆုံး`, `${w.name[1]} are wanted in Mandalay: ${ks(priceOf(wanted(day()), day(), 'town'))} each, ${ks(priceOf(wanted(day()), day(), 'village'))} here`] },
        ...(s.order === day() ? [] : [{ title: [`${order.who[0]} မှာထားတာ`, `Wanted: ${order.who[1]}`] as T2, text: [`${oc.name[0]} ${myNum(order.n)} ${oc.unit[0]} · ${ks(order.pay)}`, `${amount(order.crop, order.n)}, ${order.why[1]}: ${ks(order.pay)}. Give it to Ma Mya at the market`] as T2 }]),
        { title: ['မန္တလေး ည', 'Mandalay by night'], text: [`ကျုံးဘေးမှာ KTV၊ ဘီယာဆိုင်၊ ကကွက်။ ညနေ ၅:၃၀ မှ`, `Karaoke, a beer station and a dance hall by the palace moat, from 17:30${s.best ? `. Best song ${s.best}` : ''}${happy() ? '. You are still cheerful: field work goes a third faster' : ''}`] },
      ];
    },
    dots: () => [
      ...fair.dots(),
      ...PLOTS.filter((p) => s.land[p.id]?.some((r) => ripe(r, now()))).map((p) => ({ ...F(15, p.z), color: '#ffd24a' })),
      ...(hour() >= NIGHT.from || hour() < NIGHT.to ? [{ x: GATE_AT.x, z: GATE_AT.z + 6, color: '#ff6ac8' }] : []),
    ],
    update(dt, time) {
      work.update(dt);
      land.update(dt);
      village.update(dt);
      nights?.update(dt, time);
      fair.update(dt, time);
      since += dt;
      if (since > 10) { since = 0; keep(); }
    },
    debug: { s, work, land, village, nights, fair, buy, seeds, menu: (i: number) => menu(PLOTS[i]) },
  };
}
