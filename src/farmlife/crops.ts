import type { T2 } from '../living/missions';

// What can be grown on your own land. Times are game minutes, which are real
// seconds: a row of mustard is ready in a minute and a half, melons in six.

export const CROP_IDS = ['mustard', 'onion', 'corn', 'rice', 'tomato', 'sunflower', 'chili', 'peanut', 'melon'] as const;
export type CropId = (typeof CROP_IDS)[number];

export interface Crop {
  name: T2;
  icon: string;
  /** Kyat for the seed of one row. */
  seed: number;
  /** Game minutes from watering to ripe. */
  grow: number;
  /** What one row gives, in `unit`s. */
  yield: number;
  unit: T2;
  /** Usual price in the village for one. */
  price: number;
  /** Plants to a line, and lines to a row. */
  gap: number;
  lines: number;
}

export const CROPS: Record<CropId, Crop> = {
  mustard: { name: ['မုန်ညင်း', 'Mustard greens'], icon: '🥬', seed: 300, grow: 90, yield: 12, unit: ['စည်း', 'bunches'], price: 600, gap: 0.62, lines: 3 },
  onion: { name: ['ကြက်သွန်နီ', 'Onions'], icon: '🧅', seed: 1000, grow: 150, yield: 8, unit: ['ပိဿာ', 'viss'], price: 1800, gap: 0.4, lines: 3 },
  corn: { name: ['ပြောင်းဖူး', 'Corn'], icon: '🌽', seed: 800, grow: 160, yield: 40, unit: ['ဖူး', 'cobs'], price: 350, gap: 0.62, lines: 2 },
  rice: { name: ['စပါး', 'Rice'], icon: '🌾', seed: 1000, grow: 180, yield: 1, unit: ['တင်း', 'basket'], price: 0, gap: 0.34, lines: 4 },
  tomato: { name: ['ခရမ်းချဉ်သီး', 'Tomatoes'], icon: '🍅', seed: 1200, grow: 200, yield: 12, unit: ['ပိဿာ', 'viss'], price: 1500, gap: 0.8, lines: 2 },
  sunflower: { name: ['နေကြာ', 'Sunflowers'], icon: '🌻', seed: 1000, grow: 220, yield: 6, unit: ['ပိဿာ', 'viss'], price: 3000, gap: 0.62, lines: 2 },
  chili: { name: ['ငရုတ်သီး', 'Chillies'], icon: '🌶️', seed: 1500, grow: 240, yield: 5, unit: ['ပိဿာ', 'viss'], price: 4500, gap: 0.62, lines: 3 },
  peanut: { name: ['မြေပဲ', 'Groundnuts'], icon: '🥜', seed: 1800, grow: 300, yield: 8, unit: ['ပိဿာ', 'viss'], price: 3500, gap: 0.45, lines: 3 },
  melon: { name: ['ဖရဲသီး', 'Watermelons'], icon: '🍉', seed: 2500, grow: 360, yield: 10, unit: ['လုံး', 'melons'], price: 3600, gap: 1.15, lines: 2 },
};

/** "8 viss of onions", "20 watermelons". */
export const amount = (id: CropId, n: number) => (id === 'melon' ? `${n} watermelons` : `${n} ${CROPS[id].unit[1]} of ${CROPS[id].name[1].toLowerCase()}`);

export type Market = 'village' | 'town';
/** Everything that is sold by itself; rice goes through the mill and the rice traders. */
export const SOLD = CROP_IDS.filter((id) => id !== 'rice');

/** The same number for the same day, always. */
export function dice(day: number, salt: number) {
  let s = Math.imul(day + 1, 374761393) ^ Math.imul(salt + 7, 668265263);
  s = Math.imul(s ^ (s >>> 13), 1274126177);
  return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
}

/** The crop everyone in Mandalay wants that day. */
export const wanted = (day: number): CropId => SOLD[Math.floor(dice(day, 99) * SOLD.length)];

/** Kyat for one, on that day. Town pays about a third more than the village, and half as much again for what it is short of. */
export function priceOf(id: CropId, day: number, at: Market) {
  const c = CROPS[id];
  const swing = 0.82 + dice(day, CROP_IDS.indexOf(id) * 2 + (at === 'town' ? 1 : 0)) * 0.4;
  const hot = at === 'town' && wanted(day) === id ? 1.5 : 1;
  return Math.max(50, Math.round(c.price * swing * (at === 'town' ? 1.35 : 1) * hot / 50) * 50);
}

/** Someone in the village needs something for a feast or a donation, and pays over the odds. */
export interface Order { crop: CropId; n: number; pay: number; who: T2; why: T2; }
const ASKERS: [T2, T2][] = [
  [['ဒေါ်သန်းရီ', 'Daw Than Yi'], ['အလှူအတွက်', 'for a donation feast']],
  [['ဦးဘသိန်း', 'U Ba Thein'], ['သားရှင်ပြုပွဲအတွက်', 'for his son’s shinbyu']],
  [['လက်ဖက်ရည်ဆိုင်', 'The tea shop'], ['မနက်ဖြန် အကြော်အတွက်', 'for tomorrow’s fritters']],
  [['ဘုန်းကြီးကျောင်း', 'The monastery'], ['ဆွမ်းဟင်းအတွက်', 'for the monks’ meal']],
  [['မအေး', 'Ma Aye'], ['မင်္ဂလာဆောင်အတွက်', 'for a wedding']],
];
export function orderOf(day: number): Order {
  const crop = SOLD[Math.floor(dice(day, 51) * SOLD.length)];
  const c = CROPS[crop];
  const n = c.yield * (1 + Math.floor(dice(day, 52) * 2));
  const [who, why] = ASKERS[Math.floor(dice(day, 53) * ASKERS.length)];
  return { crop, n, pay: Math.round(c.price * n * 1.5 / 500) * 500, who, why };
}
