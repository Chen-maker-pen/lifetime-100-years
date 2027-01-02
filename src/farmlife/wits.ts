import type { T2 } from '../living/missions';
import { forecast, seasonOf, type Season } from '../sky/state';
import { CROPS, dice, type CropId } from './crops';
import type { Row } from './state';

// What a farmer has to know. Every plot has its own soil, every crop its own
// likings, and the sky does as it pleases; each step of the work is decided by
// the player, and what they decided comes back at harvest as more or less in
// the basket. Every reason has a name here, so the harvest can be explained.
// No three.js and no DOM.

export type Soil = 'clay' | 'sand' | 'loam';
export const SOILS: Record<Soil, { icon: string; name: T2; about: T2; start: number }> = {
  clay: { icon: '🧱', name: ['ရွှံ့စေးမြေ', 'Clay'], about: ['မာတယ်၊ ရေကြာကြာ ထိန်းတယ်', 'heavy, and holds water long'], start: 72 },
  sand: { icon: '🏖️', name: ['သဲမြေ', 'Sandy soil'], about: ['ပေါ့တယ်၊ ရေမြန်မြန် စိမ့်တယ်', 'light, and dries out fast'], start: 58 },
  loam: { icon: '🟤', name: ['နုန်းမြေ', 'Silt loam'], about: ['မမာမပေါ့၊ ဘာမဆို ရတယ်', 'neither heavy nor light, suits most things'], start: 80 },
};
const LAY: Soil[] = ['clay', 'sand', 'loam', 'clay', 'sand', 'loam', 'sand'];
export const soilOf = (plot: number) => LAY[plot % LAY.length];

export const SEASON: Record<Season, { icon: string; name: T2 }> = {
  hot: { icon: '☀️', name: ['နွေရာသီ', 'Hot season'] }, rainy: { icon: '🌧️', name: ['မိုးရာသီ', 'Rainy season'] }, snow: { icon: '❄️', name: ['နှင်းရာသီ', 'Snow season'] },
};
export const seasonAt = (minutes: number) => seasonOf(Math.floor(minutes / 1440) + 1);

/** What each crop likes: soil, seasons, and water from 1 to 3. `heavy` ones eat up the soil, `soft` ones lose this share of themselves overnight, `leafy` ones turn bitter when left standing. */
export interface Liking { soil: Soil; seasons: Season[]; water: 1 | 2 | 3; heavy?: boolean; soft?: number; leafy?: boolean; }
export const LIKES: Record<CropId, Liking> = {
  mustard: { soil: 'clay', seasons: ['snow'], water: 3, soft: 0.3, leafy: true },
  onion: { soil: 'sand', seasons: ['snow'], water: 1 },
  corn: { soil: 'clay', seasons: ['rainy'], water: 2, heavy: true },
  rice: { soil: 'clay', seasons: ['rainy'], water: 3 },
  tomato: { soil: 'loam', seasons: ['snow'], water: 2, heavy: true, soft: 0.15 },
  sunflower: { soil: 'loam', seasons: ['hot'], water: 1 },
  chili: { soil: 'loam', seasons: ['rainy', 'hot'], water: 2 },
  peanut: { soil: 'sand', seasons: ['hot'], water: 1 },
  melon: { soil: 'sand', seasons: ['hot'], water: 1, heavy: true },
  eggplant: { soil: 'clay', seasons: ['hot'], water: 2 },
  cabbage: { soil: 'clay', seasons: ['snow'], water: 3, leafy: true },
  roselle: { soil: 'sand', seasons: ['hot', 'rainy'], water: 2, soft: 0.3, leafy: true },
  pumpkin: { soil: 'loam', seasons: ['rainy'], water: 2, heavy: true },
  strawberry: { soil: 'loam', seasons: ['snow'], water: 3, soft: 0.3 },
  pineapple: { soil: 'sand', seasons: ['rainy', 'hot'], water: 1 },
};

/** Every reason a harvest is bigger or smaller: what it does, and how it is told. */
export const WHY = {
  deepClay: [1.12, 'မာတဲ့ ရွှံ့စေးမြေကို နက်နက်ထွန်တာ မှန်တယ်', 'Deep ploughing opened the heavy clay'],
  deepSand: [0.88, 'သဲမြေကို နက်နက်ထွန်လို့ ရေခန်းသွားတယ်', 'Deep ploughing dried out the sand'],
  lightSand: [1.1, 'သဲမြေကို ပေါ့ပေါ့ထွန်လို့ ရေငွေ့ ကျန်တယ်', 'Light ploughing kept the sand moist'],
  lightClay: [0.88, 'ရွှံ့စေးမြေကို ပေါ့ပေါ့ပဲ ထွန်လို့ အမြစ်မဆင်းနိုင်ဘူး', 'The clay stayed hard under light ploughing'],
  overfed: [0.88, 'မြေအားကောင်းပြီးသားကို နွားချေး ထပ်ထည့်လို့ အရွက်ပဲ ထွက်တယ်', 'Manure on rich soil gave leaves, not crop'],
  thin: [0.9, 'မြေအား နည်းလာပြီ', 'The soil was getting tired'],
  poor: [0.72, 'မြေအား ကုန်နေပြီ။ နွားချေး လိုတယ်', 'The soil was worn out and needed manure'],
  soilGood: [1.18, 'ဒီအပင်ကြိုက်တဲ့ မြေမှာ စိုက်ခဲ့တယ်', 'Planted in the soil it likes'],
  soilBad: [0.78, 'ဒီအပင်နဲ့ မြေ မကိုက်ဘူး', 'The soil did not suit it'],
  seasonGood: [1.18, 'ရာသီမှန် စိုက်ခဲ့တယ်', 'Planted in its season'],
  seasonBad: [0.8, 'ရာသီလွဲ စိုက်ခဲ့တယ်', 'Planted out of season'],
  again: [0.82, 'အရင်တစ်ခေါက်က အပင်ကိုပဲ ထပ်စိုက်လို့ အားနည်းတယ်', 'The same crop twice running'],
  afterPeanut: [1.1, 'မြေပဲပြီးမှ စိုက်လို့ မြေက အားရှိတယ်', 'Groundnuts had fed the soil before it'],
  waterGood: [1.12, 'ရေအနေတော် ရတယ်', 'Just enough water'],
  waterDry: [0.86, 'ရေ နည်းသွားတယ်', 'A little too dry'],
  waterParched: [0.66, 'ရေငတ်ခဲ့တယ်', 'It went thirsty'],
  waterWet: [0.86, 'ရေ များသွားတယ်', 'A little too wet'],
  waterDrowned: [0.66, 'ရေလွန်လို့ အမြစ်ပုပ်တယ်', 'Too much water rotted the roots'],
  cured: [1.06, 'ပြဿနာကို မှန်အောင် ရှာတွေ့ပြီး ကုခဲ့တယ်', 'You read the signs and cured it'],
  misread: [0.84, 'လက္ခဏာကို အထင်မှားပြီး ကုခဲ့တယ်', 'The signs were misread'],
  ignored: [0.82, 'အပင်နေမကောင်းတာကို မကြည့်ခဲ့ဘူး', 'Nobody saw that it was ailing'],
  weeded: [1.25, 'ပေါင်းသင်ခဲ့တယ်', 'You weeded it'],
  sweet: [1.18, 'စောင့်ရိတ်လို့ ပိုကြီးပိုချိုတယ်', 'Waiting made it bigger and sweeter'],
  bitter: [0.8, 'အရွက်စားပင်ကို စောင့်လို့ ခါးသွားတယ်', 'Leaves turn bitter when they wait'],
  spoilt: [0.72, 'စောင့်နေတုန်း မိုးနှင်းမိပြီး ပျက်တယ်', 'Rain or snow caught it while you waited'],
} satisfies Record<string, [number, string, string]>;
export type Why = keyof typeof WHY;
export const times = (log: readonly Why[] = []) => log.reduce((k, w) => k * WHY[w][0], 1);
export const stars = (k: number) => (k >= 1.7 ? 3 : k >= 1.1 ? 2 : 1);

// ----- The sky
const falls = (m: number) => { const f = forecast(m); return f.rain > 0.12 || f.snow > 0.38; };
export function rainBetween(a: number, b: number) { for (let m = a; m <= b; m += 10) if (falls(m)) return true; return false; }
/** Minutes until rain (or heavy snow) comes, 0 while it falls, null when the next half day is dry. */
export function nextRain(now: number) { for (let m = 0; m <= 720; m += 10) if (falls(now + m)) return m; return null; }

// ----- The questions, answered
export type Till = 'light' | 'deep' | 'dung';
export function tilled(till: Till, soil: Soil, strength: number): Why[] {
  if (till === 'dung') return strength > 78 ? ['overfed'] : [];
  if (soil === 'clay') return [till === 'deep' ? 'deepClay' : 'lightClay'];
  if (soil === 'sand') return [till === 'deep' ? 'deepSand' : 'lightSand'];
  return [];
}
export function sown(crop: CropId, o: { soil: Soil; strength: number; season: Season; was?: CropId }): Why[] {
  const l = LIKES[crop], out: Why[] = [];
  if (o.strength < 42) out.push('poor'); else if (o.strength < 62) out.push('thin');
  if (l.soil === o.soil) out.push('soilGood'); else if (l.soil !== 'loam' && o.soil !== 'loam') out.push('soilBad');
  out.push(l.seasons.includes(o.season) ? 'seasonGood' : 'seasonBad');
  if (o.was === crop) out.push('again'); else if (o.was === 'peanut') out.push('afterPeanut');
  return out;
}
/** 0 leave it to the sky, 1 a little, 2 plenty. */
export type Dose = 0 | 1 | 2;
export function thirst(crop: CropId, soil: Soil, now: number): Dose {
  const need = LIKES[crop].water + (seasonAt(now) === 'hot' ? 1 : 0) + (soil === 'sand' ? 1 : soil === 'clay' ? -1 : 0) - (rainBetween(now, now + CROPS[crop].grow * 0.8) ? 2 : 0);
  return need <= 1 ? 0 : need <= 3 ? 1 : 2;
}
export function watered(dose: Dose, want: Dose): Why {
  const d = dose - want;
  return d === 0 ? 'waterGood' : d === -1 ? 'waterDry' : d === 1 ? 'waterWet' : d < 0 ? 'waterParched' : 'waterDrowned';
}

export type Trouble = 'rot' | 'thirst' | 'hungry' | 'bugs' | 'birds' | 'weeds';
export type Cure = 'drain' | 'water' | 'dung' | 'neem' | 'scare' | 'weed';
export const TROUBLE: Record<Trouble, { cure: Cure; signs: T2 }> = {
  rot: { cure: 'drain', signs: ['အရွက်တွေ ဝါနေတယ်။ မြေက စိုအိပြီး အမြစ်နားက အနံ့ဆိုး ထွက်တယ်။', 'The leaves are yellow. The ground is soggy and smells sour at the roots.'] },
  thirst: { cure: 'water', signs: ['အရွက်တွေ ညှိုးကျနေတယ်။ မြေက အက်ကွဲကြောင်းတွေနဲ့ ခြောက်နေတယ်။', 'The leaves hang limp, and the earth is dry and cracked.'] },
  hungry: { cure: 'dung', signs: ['အပင်က ပိန်ပိန်သေးသေး၊ အောက်ရွက်တွေ ဖျော့နေတယ်။ မြေကတော့ မစိုမခြောက်ပဲ။', 'The plants are small and thin, and the lower leaves are pale. The ground is neither wet nor dry.'] },
  bugs: { cure: 'neem', signs: ['အရွက်တွေမှာ အပေါက်လေးတွေ။ အရွက်အောက်ဘက်မှာ အမည်းစက်လေးတွေ တွေ့တယ်။', 'Little holes in the leaves, and tiny black specks underneath.'] },
  birds: { cure: 'scare', signs: ['အညွန့်နုလေးတွေ ပြတ်နေတယ်။ မြေပေါ်မှာ ခြေချောင်းသုံးချောင်းနဲ့ ခြေရာတွေ။', 'The young tips are nipped off. There are three-toed prints on the ground.'] },
  weeds: { cure: 'weed', signs: ['အပင်တွေက စိမ်းစိုပြီး သန်တယ်။ ကြားထဲမှာ မြက်တွေ ထိုးထွက်နေတယ်။', 'The plants are green and strong. Grass is coming up between them.'] },
};
/** What earlier mistakes each trouble comes from; curing it in time takes them back. */
const FROM: Partial<Record<Trouble, Why[]>> = { rot: ['waterWet', 'waterDrowned'], thirst: ['waterDry', 'waterParched'], hungry: ['thin', 'poor'] };
export function troubleOf(row: Row, plot: number): Trouble {
  const log = row.log ?? [];
  for (const t of ['rot', 'thirst', 'hungry'] as const) if (FROM[t]!.some((w) => log.includes(w))) return t;
  const d = dice(Math.floor((row.at ?? 0) / 90), plot * 7 + 300 + row.crop!.length);
  return d < (log.includes('again') ? 0.7 : 0.32) ? 'bugs' : d > 0.75 ? 'birds' : 'weeds';
}
export function treated(row: Row, plot: number, cure: Cure): Why[] {
  const t = troubleOf(row, plot), log = row.log ?? [];
  if (TROUBLE[t].cure !== cure) return [...log, 'misread'];
  return [...log.filter((w) => !FROM[t]?.includes(w)), 'cured'];
}

/** How long ripe crops are left when they are to sweeten. */
export const sweeten = (crop: CropId) => Math.round(CROPS[crop].grow * 0.25);
/** What the harvest itself adds, when the row is cut. */
export function cutNow(row: Row, plot: number, now: number): Why[] {
  const out: Why[] = [];
  if (row.weeded) out.push('weeded');
  // a crop that has been looked after by nobody since it was planted
  if (row.log && !row.seen && row.crop !== 'rice' && troubleOf(row, plot) !== 'weeds') out.push('ignored');
  if (row.hold) {
    const from = row.hold - sweeten(row.crop!);
    if (rainBetween(from, Math.min(now, row.hold))) out.push('spoilt');
    else if (now >= row.hold) out.push(LIKES[row.crop!].leafy ? 'bitter' : 'sweet');
  }
  return out;
}
/** What one row takes out of the soil, or puts back. */
export const drain = (crop: CropId) => (crop === 'peanut' ? 4 : LIKES[crop].heavy ? -4 : -2.5);
