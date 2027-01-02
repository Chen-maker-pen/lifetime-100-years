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
import { amount, CROP_IDS, CROPS, dice, good, orderOf, priceOf, rumour, wanted, WARES, type CropId } from './crops';
import { createLand, growth, isCrop, PLOTS, ripe, rowZ, signAt, type Plot } from './land';
import { createNights, GATE_AT, NIGHT } from './nights';
import { fresh, newLand, type FarmState } from './state';
import { COOP } from './places';
import { createVillage } from './village';
import { audio } from '../audio';
import { tempo } from '../auto/tempo';
import type { AutoJob } from '../auto';
import { createFair } from '../cartrace';
import { ask } from '../auto/ask';
import { createAnimals } from './animals';
import { createDecisions, DROPS } from './decide';
import { createHands } from './hands';
import { createKeys, type Deed } from './keys';
import { createOrchard } from './orchard';
import { LIKES, SEASON, seasonAt, soilOf, SOILS } from './wits';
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
  // the family's own field beyond the path is there from the first day
  if (!PLOTS.some((p) => s.land[p.id])) s.land[PLOTS[0].id] = newLand();
  const land = createLand(host.world.farmyard, s, now);
  /** Rested and in good spirits after a night out: the work goes faster. */
  const happy = () => s.happy > G.minutes;

  // -------------------------------------------------------------------
  // Work
  const work = createWork(host, s, land, {
    now, fast: happy, strong: () => fair.champion(),
    finished(task, plot, row, crop, mine) {
      if (task === 'sow' && row.crop) wits.plant(plot, row, row.crop);
      // each row in one go rings a little higher than the last
      if (mine) audio.play('bell.small', null, { level: 0.3, rate: 1 + Math.min(7, work.mine?.done ?? 0) * 0.12 });
      if (task !== 'harvest' || !crop) return;
      const c = CROPS[crop];
      // what is done with one's own hands comes to a little more
      const quick = mine && (!host.auto.on || tempo.brisk);
      const n = Math.max(1, Math.round(c.yield * wits.reap(plot, row, crop) * (quick ? 1.15 : 1) * (animals.mouser ? 1.08 : 1)));
      if (mine) wits.tally(crop, n, row);
      if (mine) host.pop(`${c.icon} +${n}`);
      s.picked[crop] = (s.picked[crop] ?? 0) + n;
      // paddy goes to the mill with the rest of the player's own
      if (crop === 'rice') G.player.bag.paddy = (G.player.bag.paddy ?? 0) + n; else s.store[crop] = (s.store[crop] ?? 0) + n;
    },
    over(task, plot, rows, mine, labour) {
      if (labour) { wage(plot); return; }
      if (!rows) return;
      if (mine) host.sound.chime();
      if (mine && task === 'harvest') { account(); save(); return; }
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
  const wits = createDecisions(host, s, { now, save, touch: land.touch, herd: () => s.beasts.some((b) => b.kind === 'cow' || b.kind === 'buffalo' || b.kind === 'pig') });
  /** The harvest just brought in, and what made it so. */
  const account = () => wits.report((id, n) => (id === 'rice' ? n * (6 * 2800 - 500) : village.offer(id, n, 'village')));
  const animals = createAnimals(host, s, { counter, now, save });
  const hands = createHands(host, s, land, work, {
    now, save, fast: happy, strong: () => fair.champion(), hitch: animals.hitch, unhitch: animals.unhitch,
    choose: (p, then) => choose(p, then),
    settled: (task, p, i) => wits.settled(task, s.land[p.id][i]),
    decide: (p, task, i, then) => wits.decide(p, task, s.land[p.id][i]?.crop, then),
    over: (task, plot, rows, labour) => { if (labour) wage(plot); else { const say = TOLD[task]; host.sound.chime(); if (task === 'harvest') account(); else if (say) host.toast(say); save(); void rows; } },
  });
  const orchard = createOrchard(host, s, { counter, now, save, water: hands.spend, wet: () => s.can >= 4 });
  const keys = createKeys();
  const TOLD: Partial<Record<Task, T2>> = {
    plough: ['တစ်ကွက်လုံး ထွန်ပြီးပြီ', 'The whole plot is ploughed'], water: ['တစ်ကွက်လုံး ရေဝပြီ', 'The whole plot is watered'],
  };
  /** What the player's hands would do at each key. */
  const space = () => (animals.riding || hands.ploughing ? null : orchard.deed() ?? animals.deed()) ?? (animals.riding ? null : hands.deed());
  const hold = () => hands.ploughing ? hands.reach() : animals.reach() ?? hands.reach();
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

  function wage(plot: Plot) {
    s.labour[plot.id] = day();
    host.earn(WAGE, ['နေ့စားခ', 'A day’s wage']);
    save();
  }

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

  /** Picks the seed the player's own hands sow, or what a neighbour is to plant in these rows. */
  const choose = (p: Plot, then?: () => void) => seeds(p, rowsFor(s.land[p.id], 'sow', now()), false, then);
  function seeds(p: Plot, rows: number[], hired: boolean, then?: () => void, set?: (id: CropId, n: number) => void) {
    const was = rows.map((i) => s.land[p.id][i].was).find(Boolean), signs = [wits.earth(p), wits.power(p), wits.season(), wits.sky()];
    const counted = hired || !!set;
    const plant = (id: CropId, n: number) => () => { counter.close(); if (set) set(id, n); else if (hired) work.hire(p, 'sow', rows.slice(0, n), id); else { s.seed = id; keep(); host.toast([`${CROPS[id].name[0]} မျိုးစေ့ ယူပြီးပြီ။ Space ဖိပြီး စိုက်ပါ`, `You have the seed in hand. Hold Space to sow ${CROPS[id].name[1].toLowerCase()}`]); then?.(); } };
    counter.show({
      shop: [`${p.name[0]} · အတန်း ${myNum(rows.length)} တန်းမှာ ဘာစိုက်မလဲ`, `What will you plant in these ${rows.length} rows?`], keeper: p.name,
      says: [`${signs.map((q) => `${q.icon} ${q.text[0]}`).join('။ ')}။${was ? ` အရင်က ${CROPS[was].name[0]} စိုက်ခဲ့တယ်။` : ''}`, `${signs.map((q) => q.text[1]).join('. ')}.${was ? ` ${CROPS[was].name[1]} grew here last.` : ''}${hired ? ` Your helper takes ${HIRE} Ks a row on top.` : ''}`], money: ks(G.money),
      cards: CROP_IDS.map((id) => {
        const c = CROPS[id];
        const each = c.seed + (hired ? HIRE : 0);
        const can = Math.min(rows.length, Math.floor(G.money / each));
        const worth = id === 'rice' ? 6 * 2800 - 500 : c.yield * priceOf(id, day(), 'village');
        return {
          pic: cropPic(id), my: c.name[0], en: `${c.name[1]} · ripe in ${clock(c.grow)}`, price: `${ks(c.seed)} a row`,
          note: [`${SOILS[LIKES[id].soil].icon}${LIKES[id].seasons.map((q) => SEASON[q].icon).join('')}${DROPS(LIKES[id].water)} ${SOILS[LIKES[id].soil].name[0]}၊ ${LIKES[id].seasons.map((q) => SEASON[q].name[0]).join('နဲ့ ')} ကြိုက်တယ်${s.stars[id] ? ` ${'⭐'.repeat(s.stars[id]!)}` : ''}`, `likes ${SOILS[LIKES[id].soil].name[1].toLowerCase()}, ${LIKES[id].seasons.map((q) => SEASON[q].name[1].toLowerCase()).join(' and ')}. A usual row sells for ${ks(worth)}`] as T2,
          buttons: !counted ? [{ label: ['ဒါစိုက်မယ်', 'Take this seed'] as T2, off: G.money < c.seed, go: plant(id, 0) }] : [
            ...(rows.length > 1 ? [{ label: [`${myNum(Math.ceil(rows.length / 2))} တန်း`, `${Math.ceil(rows.length / 2)} ${rows.length > 2 ? 'rows' : 'row'}`] as T2, off: can < Math.ceil(rows.length / 2), go: plant(id, Math.ceil(rows.length / 2)) }] : []),
            { label: [`${myNum(Math.max(1, can))} တန်း`, `${Math.max(1, can)} ${can > 1 ? 'rows' : 'row'}`] as T2, off: can < 1, go: plant(id, can) },
          ],
        };
      }), asks: [],
    });
  }

  // -------------------------------------------------------------------
  // The long work of each step, done by itself once it is decided (src/auto)

  /** Seed picked for the next rows, and how many of them; and how much of the store is to be sold now. */
  let sowing: { plot: number; crop: CropId; n: number } | null = null;
  let selling = 0;
  const stock = () => WARES.reduce((n, id) => n + (s.store[id] ?? 0), 0);
  const keeping = () => s.kept?.day === day() && stock() <= s.kept.n;
  /** Sell, and how much of it, or keep it for a better day. */
  function market() {
    const held = WARES.filter((id) => s.store[id]).sort((a, b) => s.store[b]! * good(b).price - s.store[a]! * good(a).price);
    const later = (go?: () => void) => () => { s.kept = { day: day(), n: stock() }; save(); go?.(); };
    ask.show({
      title: ['သီးနှံတွေ အခု ရောင်းမလား', 'Will you sell what is in store?'],
      signs: held.slice(0, 4).map((id) => {
        const g = good(id), now = priceOf(id, day(), 'village'), up = now > g.price * 1.05, low = now < g.price * 0.95, soft = LIKES[id as CropId]?.soft;
        return { icon: g.icon, tone: up ? 'good' : low ? 'bad' : undefined, text: [`${g.name[0]} ${myNum(s.store[id]!)} ${g.unit[0]} · ဒီနေ့ဈေး ${up ? 'ကောင်းတယ်' : low ? 'ကျနေတယ်' : 'ပုံမှန်'}။ မနက်ဖြန် ${rumour(id, day()) ? 'တက်မယ်' : 'ကျမယ်'} ပြောကြတယ်${soft ? '။ ကြာကြာမခံဘူး' : ''}`, `${g.name[1]}: ${ks(now)} each, usually ${ks(g.price)}. They say tomorrow will be ${rumour(id, day()) ? 'dearer' : 'cheaper'}${soft ? '. It does not keep' : ''}`] as T2 };
      }),
      says: ['တစ်မျိုးတည်း အများကြီး ရောင်းရင် ရွာမှာ ဈေးကျတယ်။ မန္တလေးမှာတော့ မကျဘူး။', 'So much of one thing brings the village price down. Mandalay can take it all.'],
      answers: [
        { icon: '💰', text: ['အကုန် ရောင်းမယ်', 'Sell it all'], note: [ks(village.quote(1)), 'to Ma Mya, now'], go: () => { selling = 1; } },
        ...(stock() > 5 ? [{ icon: '⚖️', text: ['တစ်ဝက်ပဲ ရောင်းမယ်', 'Sell half'] as T2, note: [ks(village.quote(0.5)), 'and keep the rest for today'] as T2, go: () => { selling = 0.5; } }] : []),
        { icon: '🧺', text: ['ဒီနေ့ မရောင်းသေးဘူး', 'Keep it for now'], note: ['မနက်ဖြန်ဈေး စောင့်မယ်', 'And see what tomorrow brings'], go: later() },
        { icon: '🚗', text: ['မန္တလေးကို ကိုယ်တိုင် သွားရောင်းမယ်', 'Take it to Mandalay'], note: ['ဈေးပိုကောင်းတယ်', 'Better prices, a long way'], go: later(() => { host.auto.stop(); host.toast(['ဦးကျော်ရဲ့ ပွဲရုံကို သွားပါ။ ဆိုင်ကယ်၊ ကား၊ ဘတ်စ် ကြိုက်တာနဲ့', 'Take it to U Kyaw by the riverside market, by any vehicle or the bus']); }) },
      ],
    });
  }
  function job(): AutoJob | null {
    const mine = PLOTS.filter((p) => s.land[p.id]);
    const taken = new Set(work.hired.map((h) => `${h.plot.id}${h.task}`));
    const rest = () => stock() > 0 && !keeping();
    for (const t of ORDER) {
      // what has come in is dealt with before new work begins
      if (t === 'sow' && selling) return { text: ['မမြဆီ ရောင်းနေ', 'Selling to Ma Mya'], at: { x: village.where.mya.x, z: village.where.mya.z }, reach: 1.6, go: () => { village.sellAll(selling); selling = 0; if (stock()) s.kept = { day: day(), n: stock() }; } };
      if (t === 'sow' && rest()) return { text: ['ရောင်းမလား ဆုံးဖြတ်ပါ', 'To sell or to keep'], ask: 'sell', go: market };
      for (const p of mine) {
        let rows = rowsFor(s.land[p.id], t, now());
        if (!rows.length || taken.has(`${p.id}${t}`)) continue;
        // one crop at a time, as one answer is for one crop
        const first = s.land[p.id][rows[0]];
        if (t !== 'plough' && t !== 'sow') rows = rows.filter((i) => s.land[p.id][i].crop === first.crop);
        const question = (go: () => void): AutoJob => ({ text: [`${p.name[0]} · ဆုံးဖြတ်ပါ`, `${p.name[1]}: your decision`], ask: `${p.id}${t}${first.crop ?? ''}`, go });
        let crop: CropId | undefined;
        if (t === 'sow') {
          const begun = rows.find((i) => s.land[p.id][i].part);
          if (begun !== undefined) rows = [begun];
          else if (sowing?.plot !== p.id) return question(() => seeds(p, rows, false, undefined, (id, n) => { sowing = { plot: p.id, crop: id, n }; }));
          else { crop = sowing.crop; rows = rows.slice(0, sowing.n); }
        } else if (rows.some((i) => !wits.settled(t, s.land[p.id][i]))) return question(() => wits.decide(p, t, first.crop, () => {}));
        return { text: [`${p.name[0]} · ${TASKS[t].doing[0]}`, `${TASKS[t].doing[1]} ${p.name[1].toLowerCase()}`], go: () => { sowing = null; work.start(p, t, rows, crop); } };
      }
    }
    if (s.eggs >= 6) return { text: ['ကြက်ဥ ကောက်နေ', 'Collecting the eggs'], at: F(COOP.x + 0.3, COOP.z + 1.5), go: village.collect };
    let soon: AutoJob | null = null;
    for (const p of mine) for (const r of s.land[p.id]) {
      if (r.s !== 'growing') continue;
      const c = CROPS[r.crop!], g = growth(r, now());
      // weeds are the next thing if they are not up yet
      const left = r.hold && g >= 1 ? Math.max(1, r.hold - now()) : c.grow * ((!r.weeded && r.crop !== 'rice' && g <= 0.25 ? 0.26 : 1) - g);
      if (!soon || left < soon.wait!) soon = { text: [`${c.icon} ${c.name[0]} ကြီးလာတာ ကြည့်နေ`, `Watching the ${c.name[1].toLowerCase()} grow`], at: F(signAt(p).x - 0.9, signAt(p).z), reach: 1, wait: left };
    }
    return soon;
  }

  const poor = 'ငွေမလောက် · Not enough kyat';
  function menu(p: Plot): ReturnType<MoodThing['menu']> {
    const rows = s.land[p.id];
    if (!rows) return [
      { my: 'ဒီလယ် ဝယ်မယ်', en: `Buy this land (${ks(p.price)})`, ok: G.money >= p.price, reason: poor, go: () => buy(p) },
      { my: 'ပိုင်ရှင်ဆီမှာ နေ့စားလုပ်', en: `Weed the owner’s rice for a day’s wage (${ks(WAGE)})`, ok: s.labour[p.id] !== day() && !work.mine && !hands.labour, reason: 'ဒီနေ့ လုပ်ပြီးပြီ · Done for today', go: () => hands.hireOut(p) },
    ];
    const jobs = ORDER.map((t) => [t, rowsFor(rows, t, now())] as const).filter(([, r]) => r.length);
    const out: ReturnType<MoodThing['menu']> = [{ my: s.seed ? `မျိုးစေ့ ပြောင်းမယ် (အခု ${CROPS[s.seed].icon})` : 'မျိုးစေ့ ရွေးမယ်', en: s.seed ? `Another seed, now ${CROPS[s.seed].name[1].toLowerCase()}` : 'Choose a seed', ok: true, go: () => choose(p) }];
    if (jobs.length) {
      const [t, r] = jobs[0];
      out.push({ my: `ရွာသား ငှား · ${TASKS[t].name[0]}`, en: `Hire a neighbour to ${TASKS[t].name[1].toLowerCase()} (${ks(HIRE)} a row)`, ok: work.free && G.money >= HIRE, reason: work.free ? poor : 'အားတဲ့သူ မရှိဘူး · Both neighbours are busy', go: () => (t === 'sow' ? seeds(p, r, true) : wits.decide(p, t, rows[r[0]].crop, () => { const now2 = rowsFor(rows, t, now()).filter((i) => wits.settled(t, rows[i])); if (now2.length) work.hire(p, t, now2); })) });
    }
    if (rows.some((r) => r.hold && !r.early && now() < r.hold)) out.push({ my: 'မစောင့်တော့ဘူး၊ အခုပဲ ရိတ်မယ်', en: 'Wait no longer, cut it now', ok: true, go: () => { for (const r of rows) if (r.hold) r.early = true; land.touch(); save(); } });
    out.push({ my: 'လက်ရှိအဆင့်ကို အကုန် လုပ်မယ် (ဆုံးဖြတ်တာ မင်း)', en: 'Work through it: you decide each step (O)', ok: true, go: host.auto.start });
    return out;
  }
  /** One line about how a plot is doing. */
  function report(p: Plot): T2 {
    const rows = s.land[p.id];
    const held = rows.filter((r) => r.hold && !r.early && now() < r.hold);
    if (held.length) { const left = clock(held[0].hold! - now()); return [`ပိုချိုအောင် စောင့်နေ · ${myNum(left)}`, `left to sweeten for ${left}`]; }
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
      shy: () => (s.land[p.id] ? 0.3 : 0),
      tap(q) {
        if (!s.land[p.id]) return false;
        const f = toFarm(q.x, q.z);
        if (f.x < p.x0 || f.x > p.x1 || f.z < p.z0 || f.z > p.z1) return false;
        if (hands.tap(f.x, f.z)) return true;
        const g = toFarm(host.p.x, host.p.z);
        if (Math.hypot(f.x - g.x, f.z - g.z) < 2.8) return false;
        host.walkTo('လယ်ထဲ / Into the field', F(f.x, f.z), 0.5, () => {});
        return true;
      },
      name: () => `${p.name[0]} · ${p.name[1]}`,
      state: () => (s.land[p.id] ? report(p).join(' · ') : `ရောင်းရန် · for sale · ${ks(p.price)}`),
      menu: () => menu(p),
    };
  });
  things.push(...orchard.things, ...animals.things, ...village.things, ...(nights?.things ?? []), ...fair.things);

  // -------------------------------------------------------------------
  // What to do next
  const has = () => WARES.some((id) => s.store[id]) || s.basket > 0;
  const mid = (p: Plot, i: number) => F(9.5, rowZ(p, i));
  function next(): { my: string; en: string; at?: P2 | null } | null {
    const race = fair.next(true);
    if (race) return race;
    const m = work.mine;
    if (m) return { my: `${TASKS[m.task].doing[0]} · ${myNum(m.done)}/${myNum(m.total)} တန်း · WASD နဲ့ ရပ်`, en: `${TASKS[m.task].doing[1]} · ${m.done}/${m.total} rows · WASD to stop` };
    const home = host.world.farmyard.visible;
    if (hands.labour) return { my: `ပေါင်းနုတ်ပါ။ ${myNum(hands.labour.left)} ပင် ကျန်`, en: `Pull the weeds by hand, ${hands.labour.left} left`, at: hands.labour.at && F(hands.labour.at.x, hands.labour.at.z) };
    if (hands.ploughing) return { my: 'WASD နဲ့ နွားကို မောင်းပါ။ E နဲ့ ထွန်ကို ထားခဲ့', en: 'Steer with WASD, E lets go of the plough' };
    // the first rice is the farm's own lesson
    if (!G.player.story.tutorialDone) return null;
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
        sow: [`${p.name[0]}မှာ ကြိုက်တာ စိုက်ပါ`, `Plant what you like on ${p.name[1].toLowerCase()}`],
        plough: [`${p.name[0]} လယ်ထွန်ပါ`, `Plough ${p.name[1].toLowerCase()}`],
      };
      // the plough and the jar are fetched first
      const rig = hands.team(), jar = hands.jarAt(p);
      const fill = t === 'water' && s.can < 2;
      const at = t === 'plough' && !s.land[p.id].some((r) => r.part) ? F(rig.x, rig.z) : fill ? F(jar.x, jar.z) : mid(p, rows[0]);
      return { my: fill ? 'ရေအိုးမှာ ရေပုံး ဖြည့်ပါ' : say[t][0], en: fill ? 'Fill the can at the jar' : `${say[t][1]} (${t === 'plough' ? 'E takes the plough, or dig with Space' : 'hold Space'})`, at };
    }
    if (home) {
      const q = animals.needy() ?? orchard.next();
      if (q) return { my: q.my, en: q.en, at: F(q.at.x, q.at.z) };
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
  /** Space is being held. */
  let down = false;
  /** What it was pressed for: holding it never goes over to something else. */
  let doing = '';
  const kind = (d: Deed) => d.what ?? d.text[1];
  /** E does something for the hands here. */
  let mineE = false;
  const working = () => hands.ploughing ? false : !!hands.pose || animals.act || orchard.act;
  return {
    things, next, job,
    get working() { return !!work.mine; },
    halt: () => { work.stop(true); if (hands.ploughing) hands.drop(); },
    get dusty() { return !animals.riding && (hands.ploughing || !!hands.pose || orchard.pose === 'pour'); },
    get lifted() { return animals.riding; },
    reaches: () => mineE,
    get pose() { return fair.acting ? 'sit' : work.pose ?? animals.pose ?? orchard.pose ?? hands.pose ?? nights?.pose ?? null; },
    get locked() { return fair.busy || counter.isOpen || !!nights?.acting; },
    get sway() { return nights?.sway ?? 0; },
    get pace() { return (s.drunk > 3 ? 0.8 : happy() ? 1.08 : 1) * hands.pace * animals.pace * orchard.pace; },
    get alarm() { return fair.acting; },
    get restless() { return fair.busy; },
    view: fair.view,
    click: fair.click,
    route: fair.route,
    keyUp(code) { fair.keyUp(code); if (code === 'Space') down = false; },
    key(code) {
      if (fair.key(code)) return true;
      const walking = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code);
      if (counter.isOpen) {
        if (code === 'Escape' || code === 'KeyE' || walking) counter.close();
        return true;
      }
      if (work.mine && (walking || code === 'Escape')) { work.stop(); return !walking; }
      if (fair.busy || host.held?.() || !host.world.farmyard.visible) return false;
      if (code === 'Space') { const d = space(); down = !!d?.go; doing = d ? kind(d) : ''; if (!working()) d?.go?.(); return !!d; }
      if (code === 'KeyE') { const d = hold(); d?.go?.(); return !!d?.go; }
      if (code === 'KeyQ') { const d = hands.other(); d?.go?.(); return !!d; }
      if (code === 'Escape' && hands.ploughing) { hands.drop(); return true; }
      return false;
    },
    bag: () => [
      ...WARES.filter((id) => s.store[id]).map((id) => ({ id: `crop-${id}`, pic: cropPic(id), n: `${myNum(s.store[id]!)} ${good(id).unit[0]}`, my: good(id).name[0], en: `${good(id).name[1]} · ${s.store[id]} ${good(id).unit[1]}` })),
      ...(s.grass ? [{ id: 'grass', pic: 'grass', n: `${myNum(s.grass)} စည်း`, my: 'မြက်', en: `Cut grass · ${s.grass}` }] : []),
      ...(s.basket ? [{ id: 'eggs', pic: 'eggs', n: `${myNum(s.basket)} လုံး`, my: 'ကြက်ဥ', en: 'Eggs' }] : []),
    ],
    journal() {
      const mine = PLOTS.filter((p) => s.land[p.id]);
      const w = CROPS[wanted(day())], order = orderOf(day()), oc = CROPS[order.crop];
      return [
        fair.journal(),
        { title: ['ကိုယ့်လယ်', 'Your land'], text: mine.length ? [`${myNum(mine.length)}/${myNum(PLOTS.length)} ကွက် · သီးနှံရောင်းရငွေ ${ks(s.takings)}`, `${mine.length} of ${PLOTS.length} plots · ${ks(s.takings)} taken for crops. ${mine.map((p) => `${p.name[1]}: ${report(p)[1]}`).join('. ')}`] : [`ပထမဆုံးကွက် ${ks(PLOTS[0].price)}`, `The first plot costs ${ks(PLOTS[0].price)}. Boards stand along the path by the paddies`] },
        ...(mine.length ? [{ title: ['မြေနဲ့ မိုးလေဝသ', 'Soil and sky'] as T2, text: [`${SEASON[seasonAt(now())].name[0]}၊ ${wits.sky().text[0]}။ ${mine.map((p) => `${p.name[0]} · ${SOILS[soilOf(p.id)].name[0]} · မြေအား ${myNum(wits.strength(p))}`).join('။ ')}`, `${SEASON[seasonAt(now())].name[1]}. ${wits.sky().text[1]}. ${mine.map((p) => `${p.name[1]}: ${SOILS[soilOf(p.id)].name[1].toLowerCase()}, strength ${wits.strength(p)}`).join('. ')}`] as T2 }] : []),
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
      // soft things do not last in the store
      if (s.aged !== day()) {
        const nights = s.aged === undefined ? 0 : Math.min(9, day() - s.aged);
        s.aged = day();
        let lost = 0;
        for (const id of CROP_IDS) { const soft = LIKES[id].soft, n = s.store[id]; if (!soft || !n || nights < 1) continue; const left = Math.floor(n * (1 - soft) ** nights); lost += n - left; if (left) s.store[id] = left; else delete s.store[id]; }
        if (lost) host.toast([`သိမ်းထားတဲ့ အရွက်၊ အသီးနုတွေ တချို့ ပုပ်သွားတယ် (${myNum(lost)})`, `Some of the soft crops in store have gone off (${lost})`], false);
      }
      work.update(dt);
      const clear = !host.held?.() && host.world.farmyard.visible && !host.reading() && !counter.isOpen && !fair.busy && !host.auto.on && !work.mine;
      if (!clear) down = false;
      hands.update(dt);
      animals.update(dt, time);
      orchard.update(dt);
      // held down, it goes on with whatever is in front
      if (down && !hands.ploughing && !working()) { const d = space(); if (d && kind(d) === doing) d.go?.(); }
      // among the rows, the plot's own list is a line with the others instead of a board over the player's back
      const e: Deed | null = clear ? hold() ?? (hands.inside || orchard.deed() ? { text: hands.inside ? ['ဒီကွက်အတွက် ရွေးစရာများ', 'More for this plot'] : ['ဒီအပင်အတွက် ရွေးစရာများ', 'More for this tree'] } : null) : null;
      mineE = !!e;
      keys.show(clear ? { Space: space()?.text, E: e?.text, Q: hands.other()?.text } : {}, clear && hands.water !== null ? hands.water : null);
      land.update(dt);
      village.update(dt);
      nights?.update(dt, time);
      fair.update(dt, time);
      since += dt;
      if (since > 10) { since = 0; keep(); }
    },
    debug: { wits, ask, job, s, plots: PLOTS, hands, animals, orchard, work, land, village, nights, fair, buy, seeds, menu: (i: number) => menu(PLOTS[i]) },
  };
}
