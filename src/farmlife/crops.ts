import type { T2 } from '../living/missions';

// What can be grown on your own land. Times are game minutes, which are real
// seconds: a row of mustard is ready in a minute and a half, melons in six.

export const CROP_IDS = ['mustard', 'onion', 'corn', 'rice', 'tomato', 'sunflower', 'chili', 'peanut', 'melon', 'eggplant', 'cabbage', 'roselle', 'pumpkin', 'strawberry', 'pineapple'] as const;
export type CropId = (typeof CROP_IDS)[number];
/** What is picked from a tree that stays (orchard.ts). */
export const FRUIT_IDS = ['banana', 'papaya', 'guava', 'lime', 'mango', 'coconut'] as const;
export type FruitId = (typeof FRUIT_IDS)[number];
/** Everything that goes into the store and is sold over a counter by name. */
export type GoodId = CropId | FruitId | 'milk';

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
  eggplant: { name: ['ခရမ်းသီး', 'Aubergines'], icon: '🍆', seed: 700, grow: 130, yield: 24, unit: ['လုံး', 'fruits'], price: 450, gap: 0.8, lines: 2 },
  cabbage: { name: ['ဂေါ်ဖီထုပ်', 'Cabbages'], icon: '🥬', seed: 600, grow: 120, yield: 14, unit: ['ထုပ်', 'heads'], price: 700, gap: 0.72, lines: 2 },
  roselle: { name: ['ချဉ်ပေါင်', 'Roselle leaves'], icon: '🌿', seed: 250, grow: 70, yield: 14, unit: ['စည်း', 'bunches'], price: 450, gap: 0.5, lines: 3 },
  pumpkin: { name: ['ရွှေဖရုံသီး', 'Pumpkins'], icon: '🎃', seed: 1200, grow: 260, yield: 7, unit: ['လုံး', 'pumpkins'], price: 3200, gap: 1.5, lines: 1 },
  strawberry: { name: ['စတော်ဘယ်ရီ', 'Strawberries'], icon: '🍓', seed: 1800, grow: 200, yield: 30, unit: ['ခွက်', 'punnets'], price: 800, gap: 0.45, lines: 3 },
  pineapple: { name: ['နာနတ်သီး', 'Pineapples'], icon: '🍍', seed: 1600, grow: 300, yield: 16, unit: ['လုံး', 'pineapples'], price: 1700, gap: 0.8, lines: 2 },
};

/** "8 viss of onions", "20 watermelons". */
export const amount = (id: GoodId, n: number) => { const c = good(id), unit = c.unit[1], name = c.name[1].toLowerCase(); return id === 'melon' ? `${n} watermelons` : unit === name ? `${n} ${name}` : `${n} ${unit} of ${name}`; };

export interface Good { name: T2; icon: string; unit: T2; price: number; }
export interface Fruit extends Good {
  /** Kyat for a sapling. */
  seed: number;
  /** Game minutes from the first watering to the first fruit, and from one picking to the next. */
  grow: number; again: number;
  /** How many hang on it at a time. */
  bears: number;
}
export const FRUITS: Record<FruitId, Fruit> = {
  banana: { name: ['ငှက်ပျောသီး', 'Bananas'], icon: '🍌', unit: ['ဖီး', 'hands'], price: 1500, seed: 1500, grow: 240, again: 220, bears: 4 },
  papaya: { name: ['သင်္ဘောသီး', 'Papayas'], icon: '🥭', unit: ['လုံး', 'papayas'], price: 1300, seed: 2000, grow: 280, again: 240, bears: 5 },
  guava: { name: ['မာလကာသီး', 'Guavas'], icon: '🍐', unit: ['လုံး', 'guavas'], price: 500, seed: 2500, grow: 340, again: 200, bears: 12 },
  lime: { name: ['သံပရာသီး', 'Limes'], icon: '🍋', unit: ['လုံး', 'limes'], price: 250, seed: 2000, grow: 320, again: 180, bears: 20 },
  mango: { name: ['သရက်သီး', 'Mangoes'], icon: '🥭', unit: ['လုံး', 'mangoes'], price: 900, seed: 4500, grow: 480, again: 300, bears: 14 },
  coconut: { name: ['အုန်းသီး', 'Coconuts'], icon: '🥥', unit: ['လုံး', 'coconuts'], price: 1400, seed: 5000, grow: 560, again: 320, bears: 8 },
};
const MILK: Good = { name: ['နွားနို့', 'Fresh milk'], icon: '🥛', unit: ['ပုလင်း', 'bottles'], price: 1800 };
export const good = (id: GoodId): Good => (id === 'milk' ? MILK : FRUITS[id as FruitId] ?? CROPS[id as CropId]);

export type Market = 'village' | 'town';
/** Everything that is sold by itself; rice goes through the mill and the rice traders. */
export const SOLD = CROP_IDS.filter((id) => id !== 'rice');
/** The same, with fruit and milk. */
export const WARES: GoodId[] = [...SOLD, ...FRUIT_IDS, 'milk'];

/** The same number for the same day, always. */
export function dice(day: number, salt: number) {
  let s = Math.imul(day + 1, 374761393) ^ Math.imul(salt + 7, 668265263);
  s = Math.imul(s ^ (s >>> 13), 1274126177);
  return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
}

/** The crop everyone in Mandalay wants that day. */
export const wanted = (day: number): CropId => SOLD[Math.floor(dice(day, 99) * SOLD.length)];

/** Kyat for one, on that day. Town pays about a third more than the village, and half as much again for what it is short of. */
export function priceOf(id: GoodId, day: number, at: Market) {
  const c = good(id);
  const swing = 0.82 + dice(day, (CROP_IDS.includes(id as CropId) ? CROP_IDS.indexOf(id as CropId) : 200 + WARES.indexOf(id)) * 2 + (at === 'town' ? 1 : 0)) * 0.4;
  const hot = at === 'town' && wanted(day) === id ? 1.5 : 1;
  return Math.max(50, Math.round(c.price * swing * (at === 'town' ? 1.35 : 1) * hot / 50) * 50);
}

/** As much of one thing as Thazin can use in a day; by then it fetches half. */
export const plentyOf = (id: GoodId) => (CROPS[id as CropId]?.yield ?? (FRUITS[id as FruitId]?.bears ?? 3) / 2) * 12;
/** What they say tomorrow will bring: right four times in five. */
export const rumour = (id: GoodId, day: number) => { const up = priceOf(id, day + 1, 'village') >= priceOf(id, day, 'village'); return dice(day, 700 + good(id).price) < 0.8 ? up : !up; };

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
