import type { HomeKind } from '../open/homefield';

// The land (ခြံ) that can be bought for a house, and where the stores that sell
// houses stand. Plain data in the world's metres, with no imports of the world,
// so the map, the trees and the ground can keep clear of it.
//
// A plot's own frame is that of a house (src/open/homefield.ts): +z looks at the
// road, where the gate is; the house stands at the back on the left, and the
// right-hand side is left open.

export type T2 = [string, string];
interface Spot { x: number; z: number; r: number; }
export interface Lot extends Spot { id: string; name: T2; about: T2; price: number; }

/** Half the width and half the depth of a plot, m. */
export const HALF = { x: 15, z: 16 };
/** The gate in the front fence: its middle and half its width, wide enough for a car. */
export const GATE = { x: -5.5, half: 2.2 };
/** Where the middle of the house goes. */
export const HOUSE_AT = { x: -5.5, z: -6.5 };
/** Kept free on every plot, whatever house is on it: pens, a garden, or animals. */
export const PASTURE = { x0: 3.5, x1: 14, z0: -14.5, z1: 8 };

export const LOTS: Lot[] = [
  { id: 'paddy', x: -411.3, z: 95.8, r: -2.761, price: 60_000, name: ['လယ်ကွင်းဘေးခြံ', 'Paddy side plot'], about: ['သဇင်ရွာအထွက်၊ လယ်ကွင်းတွေဘေးမှာ', 'Just outside Thazin, beside the rice fields'] },
  { id: 'banyan', x: -469.1, z: 126.1, r: -2.572, price: 90_000, name: ['ညောင်ပင်ခြံ', 'Banyan plot'], about: ['ညောင်ပင်ရွာရဲ့ တစ်ဖက်လမ်းဘေး', 'Across the road from Nyaung Pin Village'] },
  { id: 'country', x: 898, z: -90, r: -3.127, price: 180_000, name: ['တောင်ခြေခြံ', 'Countryside plot'], about: ['မြို့ပြင် လမ်းသစ်ဘေး၊ လေကောင်းလေသန့်', 'Out on the new road east of Mandalay, in the open air'] },
  { id: 'river', x: 90, z: 310, r: -1.571, price: 350_000, name: ['ဧရာဝတီ ကမ်းနားခြံ', 'Riverside plot'], about: ['နေဝင်ချိန်ကို အိမ်ရှေ့က ကြည့်လို့ရတယ်', 'Watch the sun go down over the river from your own steps'] },
  { id: 'hill', x: 131.3, z: -456.8, r: -1.571, price: 500_000, name: ['မန္တလေးတောင်ခြေခြံ', 'Mandalay Hill plot'], about: ['တောင်တက်လမ်းဘေး၊ ဘုရားနဲ့နီး', 'On the road up the hill, close to the pagodas'] },
  { id: 'moat', x: 390, z: -346, r: -1.571, price: 900_000, name: ['ကျုံးဘေးခြံ', 'Moatside plot'], about: ['မန္တလေးမြို့လယ်၊ အကောင်းဆုံးနေရာ', 'In the middle of Mandalay: the best address there is'] },
];

export interface Store extends Spot { id: string; name: T2; }
export const STORE_HALF = { x: 11, z: 9 };
export const STORES: Store[] = [
  { id: 'village', x: -389.7, z: 81.4, r: -3.028, name: ['ရွှေအိမ် အိမ်ဆိုင် (သဇင်)', 'Shwe Ein House Store, Thazin'] },
  { id: 'town', x: 147, z: -379, r: 0, name: ['ရွှေအိမ် အိမ်ဆိုင် (မန္တလေး)', 'Shwe Ein House Store, Mandalay'] },
];

/** World to a spot's own frame and back. */
export function into(s: Spot, x: number, z: number) {
  const c = Math.cos(s.r), n = Math.sin(s.r), dx = x - s.x, dz = z - s.z;
  return { x: dx * c - dz * n, z: dx * n + dz * c };
}
export function outOf(s: Spot, x: number, z: number) {
  const c = Math.cos(s.r), n = Math.sin(s.r);
  return { x: s.x + x * c + z * n, z: s.z - x * n + z * c };
}
const within = (s: Spot, h: { x: number; z: number }, x: number, z: number, pad: number) => {
  if (Math.abs(x - s.x) > 30 || Math.abs(z - s.z) > 30) return false;
  const q = into(s, x, z);
  return Math.abs(q.x) < h.x + pad && Math.abs(q.z) < h.z + pad;
};
export const lotAt = (x: number, z: number, pad = 0) => LOTS.find((l) => within(l, HALF, x, z, pad)) ?? null;
export const storeAt = (x: number, z: number, pad = 0) => STORES.find((s) => within(s, STORE_HALF, x, z, pad)) ?? null;
/** Ground kept for a plot or a store: nothing else may grow here. */
export const reserved = (x: number, z: number, pad = 0) => !!lotAt(x, z, pad) || !!storeAt(x, z, pad);

// ---------------------------------------------------------------------------
// The houses

export interface Model { kind: HomeKind; name: T2; about: T2; price: number; rooms: number; floors: number; }
export const HOUSES: Model[] = [
  { kind: 'thatch', name: ['ဝါးအိမ် ဓနိမိုး', 'Bamboo cottage'], about: ['အေးအေးမြမြ၊ ပထမဆုံးအိမ်အတွက် အကောင်းဆုံး', 'Cool, light and cheap: a good first home'], price: 50_000, rooms: 1, floors: 1 },
  { kind: 'timber', name: ['သစ်သားအိမ်', 'Timber house'], about: ['သွပ်မိုး၊ ဝရန်တာနဲ့ ခြေတံရှည်အိမ်', 'On stilts under a tin roof, with a veranda'], price: 120_000, rooms: 2, floors: 1 },
  { kind: 'brick', name: ['တိုက်ခံအိမ်', 'Brick and timber house'], about: ['အောက်ထပ်အုတ်၊ အပေါ်ထပ်သစ်သား', 'Brick below, timber above, a balcony in front'], price: 220_000, rooms: 4, floors: 2 },
  { kind: 'bungalow', name: ['ဘန်ဂလို', 'Bungalow'], about: ['အုတ်ကြွပ်မိုးနီနီ၊ ဆင်ဝင်ကျယ်ကျယ်', 'A red tiled roof and a deep shady porch'], price: 340_000, rooms: 3, floors: 1 },
  { kind: 'teak', name: ['ကျွန်းအိမ်ကြီး', 'Grand teak house'], about: ['ရှေးမြန်မာ့လက်ရာ၊ နှစ်ဆင့်မိုး၊ ရွှေရောင်ပန်းပု', 'Old Burmese craft: a tiered roof and gilded carving'], price: 650_000, rooms: 4, floors: 1 },
  { kind: 'villa', name: ['ခေတ်သစ် ဗီလာ', 'Modern villa'], about: ['မှန်ပြတင်းကြီးတွေ၊ အမိုးပြားနဲ့ နှစ်ထပ်', 'Two floors, flat roofs and walls of glass'], price: 1_200_000, rooms: 6, floors: 2 },
  { kind: 'mansion', name: ['စံအိမ်တော်', 'Mansion'], about: ['ကျောက်တိုင်ဖြူတွေနဲ့ ဒီမြို့ရဲ့ အကြီးဆုံးအိမ်', 'White columns, and no larger house for sale anywhere'], price: 2_400_000, rooms: 9, floors: 2 },
];
export const houseOf = (kind: HomeKind) => HOUSES.find((h) => h.kind === kind) ?? HOUSES[0];
/** What the store pays for a house that is taken away again. */
export const resale = (kind: HomeKind) => houseOf(kind).price / 2;

export const PAINTS: { hex: string; name: T2 }[] = [
  { hex: '#f4ead2', name: ['နို့ရောင်', 'Cream'] },
  { hex: '#ffffff', name: ['အဖြူ', 'White'] },
  { hex: '#a9cfc4', name: ['ပင်လယ်စိမ်း', 'Sea green'] },
  { hex: '#a5c2e0', name: ['မိုးပြာ', 'Sky blue'] },
  { hex: '#f0c27a', name: ['အဝါနု', 'Warm yellow'] },
  { hex: '#e8a890', name: ['ပန်းရောင်', 'Rose clay'] },
  { hex: '#b9c98c', name: ['စိမ်းနု', 'Leaf green'] },
  { hex: '#a98563', name: ['အညို', 'Brown'] },
];

// ---------------------------------------------------------------------------
// What the save holds (PlayerState.estate)

export interface Owned { house?: { kind: HomeKind; paint: string; /** Game minute it was put up. */ at: number }; }
/** The plots the player owns, by id. */
export type EstateState = Record<string, Owned>;
