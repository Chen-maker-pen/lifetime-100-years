import { ask, type Answer, type Question } from '../auto/ask';
import type { T2 } from '../living/missions';
import type { MoodHost } from '../mood/types';
import { myNum } from '../trip/ui';
import { CROPS, type CropId } from './crops';
import type { Plot } from './land';
import type { FarmState, Row } from './state';
import { rowsFor, type Task } from './work';
import { cutNow, drain, LIKES, nextRain, SEASON, seasonAt, soilOf, SOILS, sown, stars, sweeten, thirst, tilled, times, treated, TROUBLE, troubleOf, watered, WHY, type Cure, type Dose, type Till, type Why } from './wits';

// What the player has to settle before each step of the work, whoever's hands
// then do it. An answer is written on the rows it is for, so it is asked once a
// crop, and the harvest tells what each of them was worth.

const DUNG = 2500, NEEM = 2000, SCARE = 1000;
const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
const span = (m: number): T2 => {
  if (m < 60) return [`${myNum(Math.round(m))} မိနစ်`, `${Math.round(m)} min`];
  const h = Math.round(m / 30) / 2;
  return [`${myNum(Math.floor(h))} နာရီ${h % 1 ? 'ခွဲ' : ''}`, `${h} h`];
};
export const DROPS = (n: number) => '💧'.repeat(n);

export function createDecisions(host: MoodHost, s: FarmState, o: { now(): number; save(): void; touch(): void; /** Animals of their own that leave manure. */ herd(): boolean }) {
  const G = host.game;
  const strength = (p: Plot) => Math.round(s.soil[p.id] ?? SOILS[soilOf(p.id)].start);
  const feed = (p: Plot, by: number) => { s.soil[p.id] = Math.max(10, Math.min(100, (s.soil[p.id] ?? SOILS[soilOf(p.id)].start) + by)); };
  const dungCost = () => (o.herd() ? 0 : DUNG);

  // ----- What can be seen from the field
  type Sign = NonNullable<Question['signs']>[number];
  const earth = (p: Plot): Sign => { const k = SOILS[soilOf(p.id)]; return { icon: k.icon, text: [`${k.name[0]} · ${k.about[0]}`, `${k.name[1]}: ${k.about[1]}`] }; };
  const power = (p: Plot): Sign => { const n = strength(p); return { icon: '💪', text: [`မြေအား ${myNum(n)}/၁၀၀`, `Strength of the soil ${n}/100`], tone: n < 62 ? 'bad' : n > 78 ? 'good' : undefined }; };
  const season = (): Sign => { const k = SEASON[seasonAt(o.now())]; return { icon: k.icon, text: k.name }; };
  function sky(): Sign {
    const m = nextRain(o.now()), snow = seasonAt(o.now()) === 'snow';
    if (m === null) return { icon: '🌤️', text: ['နောက်နေ့တစ်ဝက် ခြောက်သွေ့မယ်', 'Dry for the next half day'] };
    const what: T2 = snow ? ['နှင်းထူထူ', 'heavy snow'] : ['မိုး', 'rain'];
    if (m < 10) return { icon: snow ? '🌨️' : '🌧️', text: [`${what[0]} ကျနေတယ်`, `There is ${what[1]} now`] };
    const t = span(m);
    return { icon: snow ? '🌨️' : '⛈️', text: [`နောက် ${t[0]}လောက်မှာ ${what[0]}ကျမယ်`, `${what[1][0].toUpperCase()}${what[1].slice(1)} in about ${t[1]}`] };
  }
  const thirsty = (id: CropId): Sign => { const n = LIKES[id].water; return { icon: DROPS(n), text: n === 1 ? ['ရေနည်းနည်းပဲ ကြိုက်တယ်', 'Likes little water'] : n === 2 ? ['ရေအသင့်အတင့် ကြိုက်တယ်', 'Likes some water'] : ['ရေများများ ကြိုက်တယ်', 'Likes a lot of water'] }; };

  /** Rows that one answer is for: all that are ready for this, of one crop. */
  const group = (p: Plot, task: Task, crop?: CropId): Row[] => { const rows = s.land[p.id]; return rowsFor(rows, task, o.now()).map((i) => rows[i]).filter((r) => r.crop === crop || task === 'plough'); };
  const note = (r: Row, why: Why[]) => { r.log = [...(r.log ?? []), ...why]; };
  const settled = (task: Task, r: Row) => (task === 'plough' ? !!r.till : task === 'water' ? r.dose !== undefined : task === 'weed' ? !!r.seen : task === 'harvest' ? !!r.cut : true);

  /** Asks what the next step needs, unless that is settled already; `then` begins the work. */
  function decide(p: Plot, task: Task, crop: CropId | undefined, then: () => void) {
    const rows = group(p, task, crop);
    if (!rows.length || rows.every((r) => settled(task, r))) { then(); return; }
    const done = (f: () => void, go = true) => () => { f(); o.touch(); o.save(); if (go) then(); };
    const pay = (n: number, why: T2) => !n || host.pay(n, why);
    const at = `${p.name[0]} · `, on = `${p.name[1]}: `;
    const c = crop && CROPS[crop];

    if (task === 'plough') {
      const was = rows.find((r) => r.was)?.was;
      const till = (t: Till) => done(() => {
        const why = tilled(t, soilOf(p.id), strength(p));
        if (t === 'dung') feed(p, 35);
        for (const r of rows) { r.till = t; r.log = [...why]; }
      });
      const cost = dungCost();
      ask.show({
        title: [`${at}ဘယ်လို ထွန်မလဲ`, `${on}how will you plough it?`],
        signs: [earth(p), power(p), ...(was ? [{ icon: CROPS[was].icon, text: [`အရင်က ${CROPS[was].name[0]} စိုက်ခဲ့တယ်`, `${CROPS[was].name[1]} grew here last`] as T2 }] : [])],
        answers: [
          { icon: '🪶', text: ['ပေါ့ပေါ့ ထွန်မယ်', 'Light ploughing'], note: ['မြန်တယ်။ မြေရဲ့ ရေငွေ့ ကျန်တယ်', 'Quick, and keeps the soil moist'], go: till('light') },
          { icon: '⛏️', text: ['နက်နက် ထွန်မယ်', 'Deep ploughing'], note: ['ကြာတယ်။ မာတဲ့မြေကို ပွစေတယ်', 'Slow, and breaks up hard ground'], go: till('deep') },
          { icon: '💩', text: ['နွားချေး ထည့်ပြီး ထွန်မယ်', 'Plough in manure'], note: [`မြေအား +၃၅ · ${cost ? ks(cost) : 'အခမဲ့'}`, cost ? 'Strength of the soil +35' : 'Strength +35, from your own animals'], off: G.money < cost, go: () => { if (pay(cost, ['နွားချေး', 'Manure'])) till('dung')(); } },
        ],
      });
      return;
    }
    if (!c || !crop) { then(); return; }
    const name: T2 = [`${c.icon} ${c.name[0]}`, c.name[1].toLowerCase()];

    if (task === 'water') {
      const dose = (d: Dose) => done(() => { const why = watered(d, thirst(crop, soilOf(p.id), o.now())); for (const r of rows) { r.dose = d; note(r, [why]); } if (!d) for (const r of rows) { r.s = 'growing'; r.at = o.now(); delete r.part; } });
      ask.show({
        title: [`${at}${name[0]} ကို ရေဘယ်လောက် လောင်းမလဲ`, `${on}how much water for the ${name[1]}?`],
        signs: [thirsty(crop), earth(p), season(), sky()],
        answers: [
          { icon: '🌦️', text: ['မလောင်းဘူး၊ မိုးကို စောင့်မယ်', 'None, leave it to the rain'], note: ['ဘာမှ မလုပ်ရဘူး', 'No work at all'], go: dose(0) },
          { icon: '💧', text: ['နည်းနည်း လောင်းမယ်', 'A little'], go: dose(1) },
          { icon: '🌊', text: ['များများ လောင်းမယ်', 'Plenty'], note: ['ရေပုံး နှစ်ဆ ကုန်မယ်', 'Takes twice the water'], go: dose(2) },
        ],
      });
      return;
    }

    if (task === 'weed') {
      const t = TROUBLE[troubleOf(rows[0], p.id)];
      const cure = (k: Cure, cost = 0, what: T2 = ['', '']) => () => {
        if (!pay(cost, what)) return;
        done(() => {
          if (k === 'dung') feed(p, 15);
          for (const r of rows) { r.seen = true; if (r.log) r.log = treated(r, p.id, k); }
        })();
        if (t.cure === k) host.toast(['လက္ခဏာကို မှန်အောင် ဖတ်နိုင်တယ်။ အပင်တွေ ပြန်သန်လာပြီ', 'You read the signs right. The plants are picking up']);
        else host.toast(['အပင်တွေ သိပ်မထူးခြားဘူး။ တခြားတစ်ခုခု ဖြစ်နေတာ', 'That changed little. It was something else'], false);
      };
      const d = dungCost();
      const answers: Answer[] = [
        { icon: '🌿', text: ['ပေါင်းပဲ သင်မယ်', 'Only weed it'], note: ['အပင်က နေကောင်းတယ်', 'The plants are well'], go: cure('weed') },
        { icon: '🕳️', text: ['ရေမြောင်း ဖောက်မယ်', 'Dig a drain'], note: ['ရေထုတ်ပစ်မယ်', 'Lets the water out'], go: cure('drain') },
        { icon: '💧', text: ['ရေထပ်လောင်းမယ်', 'Water it again'], go: cure('water') },
        { icon: '💩', text: ['နွားချေး ကျွေးမယ်', 'Feed it manure'], note: [`မြေအား ပြည့်စေတယ် · ${d ? ks(d) : 'အခမဲ့'}`, d ? 'For hungry plants' : 'From your own animals'], off: G.money < d, go: cure('dung', d, ['နွားချေး', 'Manure']) },
        { icon: '🧴', text: ['တမာရည် ဖျန်းမယ်', 'Spray neem water'], note: [`ပိုးနိုင်တယ် · ${ks(NEEM)}`, 'Against insects'], off: G.money < NEEM, go: cure('neem', NEEM, ['တမာရည်', 'Neem water']) },
        { icon: '🧍', text: ['စာခြောက်ရုပ် ထောင်မယ်', 'Put up a scarecrow'], note: [`ငှက်ကြောက်တယ် · ${ks(SCARE)}`, 'Against birds'], off: G.money < SCARE, go: cure('scare', SCARE, ['စာခြောက်ရုပ်', 'A scarecrow']) },
      ];
      ask.show({ title: [`${at}${name[0]} ကို ကြည့်ပြီး ဘာလုပ်ပေးမလဲ`, `${on}look at the ${name[1]}. What does it need?`], says: t.signs, answers });
      return;
    }

    // harvest
    const more = sweeten(crop), t = span(more);
    ask.show({
      title: [`${at}${name[0]} ရင့်ပြီ။ အခု ရိတ်မလား`, `${on}the ${name[1]} is ripe. Cut it now?`],
      signs: [sky(), LIKES[crop].leafy ? { icon: '🥬', text: ['အရွက်စားပင်', 'Grown for its leaves'] } : { icon: c.icon, text: ['အသီးအနှံ', 'Grown for its fruit or grain'] }],
      answers: [
        { icon: '🔪', text: ['အခု ရိတ်မယ်', 'Cut it now'], note: ['သေချာတယ်', 'Nothing can go wrong'], go: done(() => { for (const r of rows) r.cut = true; }) },
        { icon: '⏳', text: [`နောက် ${t[0]} စောင့်မယ်`, `Wait ${t[1]} more`], note: ['ပိုကြီးပိုချိုနိုင်တယ်။ မိုးမိရင် ပျက်မယ်။ အရွက်ဆို ခါးမယ်', 'May grow bigger and sweeter. Rain spoils it, and leaves turn bitter'], go: done(() => { for (const r of rows) { r.cut = true; r.hold = o.now() + more; } }, false) },
      ],
    });
  }

  // ----- What came of it
  let reaped = new Map<CropId, { n: number; usual: number; log: Why[] }>();
  /** One row is in: how much it gives for each basket of the usual. */
  function reap(p: Plot, r: Row, crop: CropId) {
    r.log = [...(r.log ?? []), ...cutNow(r, p.id, o.now())];
    feed(p, drain(crop));
    return times(r.log);
  }
  function tally(crop: CropId, n: number, r: Row) {
    const t = reaped.get(crop) ?? { n: 0, usual: 0, log: [] };
    t.n += n; t.usual += CROPS[crop].yield;
    t.log = r.log ?? [];
    reaped.set(crop, t);
  }
  /** Tells how the harvest went, and why. */
  function report(worth: (id: CropId, n: number) => number) {
    const all = [...reaped];
    reaped = new Map();
    if (!all.length) return false;
    const [crop, t] = all.sort((a, b) => b[1].n - a[1].n)[0];
    const c = CROPS[crop], k = times(t.log), got = stars(k);
    const best = s.stars[crop] ?? 0;
    s.stars[crop] = Math.max(best, got);
    o.save();
    const sum = all.reduce((a, [id, q]) => a + worth(id, q.n), 0);
    ask.show({
      title: [`${'⭐'.repeat(got)} ${c.icon} ${c.name[0]} ${myNum(t.n)} ${c.unit[0]} ရတယ်`, `${t.n} ${c.unit[1]}${c.unit[1] === c.name[1].toLowerCase() ? '' : ` of ${c.name[1].toLowerCase()}`}, where ${t.usual} is usual. All of today’s harvest is worth about ${ks(sum)} here`],
      signs: t.log.filter((w) => WHY[w][0] !== 1).map((w) => { const [f, my, en] = WHY[w], n = Math.round((f - 1) * 100); return { icon: n > 0 ? '✅' : '❌', tone: n > 0 ? 'good' : 'bad', text: [`${my} (${n > 0 ? '+' : '−'}${myNum(Math.abs(n))}%)`, en] }; }),
      answers: [{ icon: '👍', text: got === 3 ? ['ဆရာကြီးပဲ။ ဆက်မယ်', 'Masterly. Go on'] : ['နောက်တစ်ခါ ပိုကောင်းအောင် လုပ်မယ်', 'Better still next time'], go: () => {} }],
    });
    return true;
  }

  return {
    decide, settled, reap, tally, report, strength, sky, earth, power, season,
    /** What planting this here now would bring on, for the row's log. */
    plant(p: Plot, r: Row, crop: CropId) { note(r, sown(crop, { soil: soilOf(p.id), strength: strength(p), season: seasonAt(o.now()), was: r.was })); },
  };
}
