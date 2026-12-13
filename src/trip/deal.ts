// Chapter 3 numbers and haggling rules. No three.js and no DOM, so a server
// can run the same rules later. Prices are rough 2025–26 Mandalay-region
// figures, scaled to the game's 18-pyi rice bag.

import { OWN, RICE_PRICE } from '../thazin/farm/rules';

export const PYI_PER_SACK = OWN.pyiPerBag; // 18 pyi, about 38 kg
export const SACKS = 2;
export const PYI_TRIP = PYI_PER_SACK * SACKS;
export const KG_PER_PYI = 2.1;

export const FARES = {
  bus: { passenger: 1500, perSack: 1000, minutes: 55, every: 30, first: 6 * 60 + 15 },
  ferry: { passenger: 1000, perSack: 500, minutes: 20, every: 20, first: 6 * 60 },
};
export type Route = keyof typeof FARES;

export const tripFare = (route: Route) => FARES[route].passenger + FARES[route].perSack * SACKS;

/** Next departure at or after `minutes` (game minutes since day 1 00:00). */
export function nextDeparture(route: Route, minutes: number) {
  const f = FARES[route];
  const day = Math.floor(minutes / 1440) * 1440;
  const inDay = minutes - day;
  if (inDay <= f.first) return day + f.first;
  const k = Math.ceil((inDay - f.first) / f.every);
  const t = f.first + k * f.every;
  return t > 18 * 60 ? day + 1440 + f.first : day + t;
}

/** Walk and ride times shown on the route cards, door to brokerage. */
export const ETA = {
  bus: { toStop: 6, ride: FARES.bus.minutes, trishaw: 15 },
  ferry: { toGhat: 5, ride: FARES.ferry.minutes, trishaw: 6, carry: 18 },
};

// ---------------------------------------------------------------------------
// Trishaw fares

export interface Driver {
  id: string;
  my: string;
  en: string;
  /** Opening price for one person and two sacks, bag fee included. */
  ask: number;
  /** Lowest he will take. */
  floor: number;
  /** Counter-offers he will still make before he holds his price. */
  patience: number;
  /** Quoted without the bags, he asks this much more at the door. */
  bagFee: number;
  look: { shirt: string; longyi: string; old?: boolean };
  color: string;
}

export const STATION_DRIVERS: Driver[] = [
  { id: 'koaung', my: 'ကိုအောင်', en: 'Ko Aung', ask: 4000, floor: 3000, patience: 2, bagFee: 1000, look: { shirt: '#e8e2d0', longyi: '#3c4f6a' }, color: '#2f7a4a' },
  { id: 'ubakyaw', my: 'ဦးဘကျော်', en: 'U Ba Kyaw', ask: 3500, floor: 3000, patience: 1, bagFee: 1000, look: { shirt: '#9fb7d0', longyi: '#5a3b2e', old: true }, color: '#8a3a2a' },
  { id: 'kozaw', my: 'ကိုဇော်', en: 'Ko Zaw', ask: 5000, floor: 3200, patience: 2, bagFee: 1500, look: { shirt: '#f0d070', longyi: '#2e4a33' }, color: '#2a4f8a' },
];

export const GHAT_DRIVERS: Driver[] = [
  { id: 'kothein', my: 'ကိုသိန်း', en: 'Ko Thein', ask: 2500, floor: 1500, patience: 2, bagFee: 500, look: { shirt: '#d9e6d0', longyi: '#6a3b3b' }, color: '#7a5a2a' },
  { id: 'uhla', my: 'ဦးလှ', en: 'U Hla', ask: 2000, floor: 1800, patience: 1, bagFee: 500, look: { shirt: '#ece4d4', longyi: '#38475a', old: true }, color: '#2f6a7a' },
];

export interface Haggle {
  driver: Driver;
  /** The price on the table now. */
  price: number;
  /** Whether the two sacks were named before the price. */
  sacksNamed: boolean;
  patience: number;
  final: boolean;
}

const round100 = (n: number) => Math.round(n / 100) * 100;

export function openHaggle(driver: Driver, sacksNamed: boolean): Haggle {
  const price = sacksNamed ? driver.ask : driver.ask - driver.bagFee;
  return { driver, price, sacksNamed, patience: driver.patience, final: false };
}

/** Three counter-offers to pick from: low, middle and near his price. */
export function counterOptions(h: Haggle) {
  const p = h.price;
  return [...new Set([round100(p * 0.6), round100(p * 0.75), round100(p * 0.875)])].filter((x) => x < p && x > 0);
}

export type HaggleReply =
  | { kind: 'accept'; price: number }
  | { kind: 'counter'; price: number }
  | { kind: 'hold'; price: number };

/** The driver's answer to an offer. His floor counts the bag fee only when the bags were named. */
export function offer(h: Haggle, amount: number): HaggleReply {
  const floor = h.sacksNamed ? h.driver.floor : h.driver.floor - h.driver.bagFee;
  if (amount >= floor) {
    h.price = amount;
    h.final = true;
    return { kind: 'accept', price: amount };
  }
  if (h.patience > 0 && !h.final) {
    h.patience--;
    h.price = Math.max(floor, round100((h.price + amount) / 2 + 100));
    if (h.price === floor) h.final = true;
    return { kind: 'counter', price: h.price };
  }
  h.final = true;
  return { kind: 'hold', price: h.price };
}

/** What the driver adds at the brokerage door if the sacks were not named up front. */
export const surpriseFee = (h: Haggle) => (h.sacksNamed ? 0 : h.driver.bagFee);

// ---------------------------------------------------------------------------
// Selling at the brokerage

/** Daw Myint's market price per pyi for clean rice today. */
export const BROKER = { market: 3300, opening: 3100, unseenOpening: 2950, step: 120, unseenStep: 80, finalBonus: 60 };

export interface Sale {
  /** The sample was shown before the price was asked. */
  sampleShown: boolean;
  perPyi: number;
  asks: number;
  final: boolean;
  /** The weigh slip: one weight per sack. */
  kg: number[];
}

export function openSale(sampleShown: boolean): Sale {
  return { sampleShown, perPyi: sampleShown ? BROKER.opening : BROKER.unseenOpening, asks: 0, final: false, kg: [37.6, 38.0] };
}

export type SaleReply = { kind: 'raise'; perPyi: number; lastWord: boolean } | { kind: 'hold'; perPyi: number };

/** Asking for a better price: two raises at most, the second one her last word. */
export function askBetter(s: Sale): SaleReply {
  if (s.final) return { kind: 'hold', perPyi: s.perPyi };
  s.asks++;
  if (s.asks === 1) s.perPyi += s.sampleShown ? BROKER.step : BROKER.unseenStep;
  else {
    s.perPyi += BROKER.finalBonus;
    s.final = true;
  }
  return { kind: 'raise', perPyi: s.perPyi, lastWord: s.final };
}

export const saleTotal = (s: Sale) => s.perPyi * PYI_TRIP;
export const villageValue = () => RICE_PRICE * PYI_TRIP;

export const PLANK_PRICE = 48000;

// ---------------------------------------------------------------------------
// The money slip

export interface Line { my: string; en: string; amount: number; kind: 'sale' | 'fare' | 'trishaw' | 'other'; }

export function netOf(lines: Line[]) {
  return lines.reduce((s, l) => s + l.amount, 0);
}
