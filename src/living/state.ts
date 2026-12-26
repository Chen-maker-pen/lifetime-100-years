// What the player has done, promised and bought outside the farm. Plain data
// and rules (no three.js, no DOM), saved beside the farm save. Money and
// rice stay in the farm save.

import { keyFor } from '../mood/slot';
import type { Slot } from '../shops/goods';

const KEY = keyFor('living.solo');

export interface Parcel { to: string; pay: number; due: number; given: number; }

export interface LivingState {
  version: 1;
  /** Goodwill (စေတနာ): what people have heard about the player. */
  goodwill: number;
  /** Residents already spoken with. */
  met: Record<string, true>;
  /** Missions: the step each one is at, or how it ended. */
  missions: Record<string, { step: string; end?: string }>;
  /** Facts that later talk looks back on. */
  flags: Record<string, number>;
  /** The mission shown on the Activities card. */
  tracked: string | null;
  parcel: Parcel | null;
  parcels: number;
  /** Rice was last given to the monks on this day. */
  almsDay: number;
  /** Things bought in town, by their name in src/shops/goods.ts. Clothes stay here while they are worn. */
  goods: Record<string, number>;
  /** What the player has on, by where it goes. */
  worn: Partial<Record<Slot, string>>;
  hair?: string;
  /** Well fed until this minute. */
  fedTill: number;
  /** The day each person was last given something, and each shop last came down in price. */
  given: Record<string, number>;
  haggled: Record<string, number>;
  owned: { motorbike?: { papers: boolean }; house?: true; stall?: { at: number; till: number; rice: number; keeper: 'fair' | 'cheap'; jam: boolean } };
}

export const fresh = (): LivingState => ({
  version: 1, goodwill: 0, met: {}, missions: {}, flags: {}, tracked: null, parcel: null, parcels: 0, almsDay: -1, goods: { hatBamboo: 1 }, worn: { hat: 'hatBamboo' }, fedTill: 0, given: {}, haggled: {}, owned: {},
});

export function loadLiving(): LivingState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LivingState | null;
    return raw?.version === 1 ? { ...fresh(), ...raw } : fresh();
  } catch {
    return fresh();
  }
}

export function saveLiving(s: LivingState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked */ }
}

// ---------------------------------------------------------------------------
// Prices

export const PRICE = {
  bikeNoPapers: 90000,
  bike: 120000,
  /** From Ko Zaw's own bench, once you have paid the student's bill. */
  bikeFriend: 100000,
  repairBill: 25000,
  settle: 40000,
  house: 420000,
  houseNeighbour: 320000,
  stall: 200000,
  stallFriend: 170000,
  tea: 500,
  almsRice: 500,
  jar: 4000,
  jarBulk: 2500,
  letter: 40000,
};
export const JARS = 6;

export const STALL = {
  open: 6, close: 18,
  /** Small goods sold in an hour, in kyat. */
  hour: 1800,
  /** More each hour with Daw Ohmar's jam on the table. */
  jam: 500,
  ricePerHour: 2,
  ricePrice: 3300,
  /** What the keeper takes, and how much she sells for it. */
  keeper: { fair: { share: 0.3, pace: 1 }, cheap: { share: 0.15, pace: 0.65 } },
  /** Rice that fits under the table, in pyi. */
  room: 48,
};

/** Trading hours between two moments of game time. */
export function openHours(from: number, to: number) {
  let h = 0;
  for (let day = Math.floor(from / 1440); day <= Math.floor(to / 1440); day++) {
    h += Math.max(0, Math.min(to, day * 1440 + STALL.close * 60) - Math.max(from, day * 1440 + STALL.open * 60)) / 60;
  }
  return h;
}

/** Brings the stall's books up to `now`: goods sold, rice sold, the keeper's share taken. */
export function trade(s: LivingState, now: number) {
  const stall = s.owned.stall;
  if (!stall || now <= stall.at) return;
  const k = STALL.keeper[stall.keeper];
  const hours = openHours(stall.at, now);
  const rice = Math.min(stall.rice, hours * STALL.ricePerHour * k.pace);
  stall.till += (hours * (STALL.hour + (stall.jam ? STALL.jam : 0)) * k.pace + rice * STALL.ricePrice) * (1 - k.share);
  stall.rice -= rice;
  stall.at = now;
}

/** Pay for carrying a parcel this far, and the minutes allowed for it. */
export function parcelTerms(distance: number, goodwill: number) {
  const pay = (2000 + distance * 22) * (goodwill >= 20 ? 1.15 : 1);
  return { pay: Math.round(pay / 100) * 100, minutes: Math.round(35 + distance / 2.4) };
}
/** Half pay once it is late. */
export const parcelPay = (p: Parcel, now: number) => (now <= p.due ? p.pay : Math.round(p.pay / 200) * 100);

export function standing(goodwill: number): [string, string] {
  if (goodwill <= -8) return ['လူတွေ မယုံကြတော့ဘူး', 'People do not trust you'];
  if (goodwill < 0) return ['အပြောအဆို ခံနေရတယ်', 'People talk behind your back'];
  if (goodwill < 8) return ['သူစိမ်းလို့ပဲ မြင်ကြတယ်', 'Still a stranger to most'];
  if (goodwill < 20) return ['လူကောင်းတစ်ယောက်လို့ သိကြတယ်', 'Known as a decent person'];
  return ['ကိုယ့်လူလို သဘောထားကြတယ်', 'Treated as one of their own'];
}

