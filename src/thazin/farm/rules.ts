// Tunable numbers for the first farming loop. Prices are rough 2025–26
// Myanmar village figures, kept in one place so they are easy to rebalance.

export const MINUTES_PER_DAY = 24 * 60;
/** Real seconds per game minute: one game day lasts 24 real minutes. */
export const REAL_SECONDS_PER_GAME_MINUTE = 1;
/** Rice is ready to cut two game days after the row is watered. */
export let GROW_MINUTES = 2 * MINUTES_PER_DAY;
/** A quicker mood sets this before the game opens. */
export function setGrowth(minutes: number) { GROW_MINUTES = minutes; }
/** The game starts on Day 1 at 06:30. */
export const START_MINUTES = 6 * 60 + 30;
export const START_KYAT = 5000;
/** Time Wallet: a new player starts at 20 with 80 of their 100 years left. */
export const START_YEARS = 80;
export const MINUTES_PER_YEAR = 365.25 * MINUTES_PER_DAY;

export type ItemId =
  | 'seedlings' | 'yoke' | 'pot_empty' | 'pot_full' | 'sickle'
  | 'paddy' | 'rice' | 'post' | 'offering' | 'floor_boards' | 'plough' | 'hammer' | 'plank';

export interface ItemInfo { my: string; en: string; unit: string; tool?: boolean; }
export const ITEMS: Record<ItemId, ItemInfo> = {
  seedlings: { my: 'ပျိုးစည်း', en: 'Seedling bundle', unit: 'စည်း' },
  yoke: { my: 'ထမ်းပိုး', en: 'Carrying pole', unit: 'ချောင်း', tool: true },
  pot_empty: { my: 'ရေအိုး (အလွတ်)', en: 'Water pot, empty', unit: 'လုံး' },
  pot_full: { my: 'ရေအိုး (ရေပြည့်)', en: 'Water pot, full', unit: 'လုံး' },
  sickle: { my: 'တံစဉ်', en: 'Sickle', unit: 'လက်', tool: true },
  paddy: { my: 'စပါး', en: 'Paddy', unit: 'တင်း' },
  rice: { my: 'ဆန်', en: 'Milled rice', unit: 'ပြည်' },
  post: { my: 'သစ်တိုင်', en: 'House post', unit: 'တိုင်' },
  offering: { my: 'ချိုပွဲ (အုန်း၊ ငှက်ပျော)', en: 'Post offering', unit: 'ပွဲ' },
  floor_boards: { my: 'ကြမ်းခင်းပျဉ်', en: 'Floor boards', unit: 'စုံ' },
  plough: { my: 'ထွန်တုံး', en: 'Wooden plough', unit: 'လက်', tool: true },
  hammer: { my: 'တူ', en: 'Hammer', unit: 'လက်', tool: true },
  plank: { my: 'ပျဉ်ပြား', en: 'Floor plank', unit: 'ချပ်' },
};

/** What one tutorial row gives. A real 3-line row yields far less; this is the game scale. */
export const PADDY_PER_ROW = 1; // တင်း (basket, about 21 kg)
/** About 62% milling outturn: one basket of paddy gives about 6 pyi of rice. */
export const RICE_PER_PADDY = 6; // ပြည် (about 2.1 kg)
/** The mill keeps the bran and husk and charges a small fee per basket. */
export const MILL_FEE = 500;
export const RICE_PRICE = 2800; // Kyat per pyi, paid by the market rice trader

export interface ShopItem { item: ItemId; price: number; max?: number; }
/** The supply stall at the market. `max` is how many one person can carry at once. */
export const SHOP: ShopItem[] = [
  { item: 'seedlings', price: 1000, max: 6 },
  { item: 'post', price: 18000, max: 1 },
  { item: 'offering', price: 3000, max: 1 },
  { item: 'floor_boards', price: 60000, max: 1 },
  { item: 'plank', price: 48000, max: 1 },
];

/** Own field (chapter 2). One row is a ploughed strip of three hill lines. */
export const OWN = {
  rowSpacing: 1.0,
  hillGap: 0.25,
  minLength: 3,
  maxLength: 18,
  goalRows: 3,
  /** One pot waters one row. Two pots a trip, so the player decides how to spread them. */
  potsPerRow: 1,
  ploughSpeed: 0.75,
  ploughMinutesPerMetre: 1.5,
  /** A row counts as planted when this share of its hills is in. */
  plantedShare: 0.85,
  /** Baskets of paddy that fill one sack (အိတ်). */
  basketsPerSack: 3,
  /** Pyi of milled rice in one rice bag. */
  pyiPerBag: 18,
  /** Where the oxen graze, the cart waits and the plough leans, at the start of the chapter. */
  oxen: [{ x: -27, z: 4.5, heading: 2.2 }, { x: -28.8, z: 7, heading: 0.6 }],
  cart: { x: -9, z: 25.5, heading: Math.PI / 2 },
  plough: { x: -23.3, z: 18.2, heading: 0 },
  bahla: { x: -4.4, z: -6.6, heading: -Math.PI / 2 },
  /** Shown beside the village price; the trip itself is in src/trip/deal.ts. */
  mandalay: { km: 32, price: 3300 },
};

/** Game minutes each job takes. Walking time passes on the clock too. */
export const WORK_MINUTES = {
  pickup: 2, plant: 40, fill: 10, water: 15, harvest: 45, mill: 30, sell: 10, buy: 5, post: 60, floor: 120,
};
/** Real seconds the character spends on the job on screen. */
export const WORK_SECONDS = {
  pickup: 0.8, plant: 4.5, fill: 2.2, water: 3, harvest: 4.5, mill: 4, sell: 1.5, buy: 1, post: 4.5, floor: 6, sleep: 2.5,
};

export const HOURS = {
  market: { open: 6, close: 18 },
  mill: { open: 7, close: 17 },
  /** Sleep is allowed from this hour, and wakes the player at `wake`. */
  sleepFrom: 19, sleepUntil: 5, wake: 6,
};
