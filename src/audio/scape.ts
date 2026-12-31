import type { LoopName, OnceName } from './catalog';
import { audio, type Loop, type Place } from './index';
import type { RadioSet } from './radio';

// What a place sounds like through the day: fixed things (a market, a mill,
// pagodas, a tea shop's radio) and the life around the player (birds, dogs,
// insects, frogs, wind, rain and thunder), by the hour and the weather.

export interface Source extends Place {
  loop: LoopName;
  level?: number;
  range?: number;
  /** How busy it is by the hour, 0..1; always 1 if left out. */
  hours?: (hour: number) => number;
  /** For long things such as a river bank: the part of it nearest the player. */
  nearest?: (x: number, z: number) => Place;
}
export interface Pagoda extends Place { /** 1 for a village pagoda; the big ones carry farther. */ size?: number; }
export interface ShopRadio extends Place { station: number; hours: (hour: number) => number; }
export interface ScapePlaces { sources: Source[]; pagodas: Pagoda[]; radios: ShopRadio[]; }

export interface Around {
  x: number; y: number; z: number;
  /** Camera direction, 0 looking along -z. */
  yaw: number;
  hour: number;
  /** 0 open country, 1 the middle of town. */
  town: number;
  /** 0..1 */
  rain?: number;
  wind?: number;
  /** Snow on the ground, 0..1: no insects, frogs or geckos. */
  cold?: number;
  /** The hot season, 0..1: louder cicadas. */
  heat?: number;
  /** Under a roof, 0..1. */
  sheltered?: number;
  /** On the river there are no crickets or dogs. */
  water?: boolean;
}

/** 0..1, rising over the first `ease` hours after `from` and falling over the last before `to`. */
export const open = (from: number, to: number, ease = 1) => (h: number) => Math.max(0, Math.min(1, (h - from) / ease, (to - h) / ease));

const between = (h: number, a: number, b: number) => (a < b ? h >= a && h < b : h >= a || h < b);

/** A call now and then: seconds between them on average, when, and how far off. */
interface Caller { name: OnceName; every: number; when: (a: Around) => number; from: number; to: number; up?: number; }
const CALLERS: Caller[] = [
  { name: 'songbird', every: 4, from: 6, to: 45, up: 5, when: (a) => (between(a.hour, 5.3, 18.5) ? (a.hour < 8.5 ? 1.6 : 0.7) * (1 - a.town * 0.6) : 0) },
  { name: 'koel', every: 42, from: 35, to: 110, up: 10, when: (a) => (between(a.hour, 5, 18.5) ? (a.hour < 9 ? 1.5 : 0.6) : 0) },
  { name: 'crow', every: 26, from: 15, to: 80, up: 8, when: (a) => (between(a.hour, 5.5, 18.6) ? 0.4 + a.town : 0) },
  { name: 'rooster', every: 17, from: 20, to: 140, when: (a) => (between(a.hour, 4, 7.5) ? 1 : between(a.hour, 7.5, 16) ? 0.12 : 0) * (1 - a.town * 0.7) },
  { name: 'dog', every: 40, from: 25, to: 100, when: (a) => (between(a.hour, 18.5, 5) ? 1.2 : 0.5) },
  { name: 'gecko', every: 55, from: 8, to: 40, up: 3, when: (a) => (between(a.hour, 19.3, 4.5) ? 1 - (a.cold ?? 0) : 0) },
  { name: 'hens', every: 34, from: 10, to: 32, when: (a) => (between(a.hour, 6, 17.5) ? 1 - a.town : 0) },
];

export class Scape {
  private loops: { src: Source; loop: Loop }[];
  private windBells: Loop[];
  private pagodas: (Pagoda & { next: number })[];
  private radios: { src: ShopRadio; set: RadioSet }[];
  private wait = CALLERS.map((c) => c.every * Math.random());
  private wind = audio.loop('wind', { level: 0 });
  private crickets = audio.loop('crickets', { level: 0 });
  private cicadas = audio.loop('cicadas', { level: 0 });
  private frogs = audio.loop('frogs', { level: 0 });
  private drizzle = audio.loop('rain.light', { level: 0 });
  private downpour = audio.loop('rain.heavy', { level: 0 });

  constructor(places: ScapePlaces) {
    this.loops = places.sources.map((src) => ({ src, loop: audio.loop(src.loop, { ...src, level: 0 }) }));
    this.windBells = places.pagodas.map((p) => audio.loop('bell.wind', { ...p, y: (p.y ?? 0) + 8, level: 0, range: 48 * (p.size ?? 1) }));
    this.pagodas = places.pagodas.map((p) => ({ ...p, next: 4 + Math.random() * 30 }));
    this.radios = places.radios.map((src) => ({ src, set: audio.radio.set({ ...src, level: 0 }) }));
  }

  /** Loudness of one fixed source, for things that start and stop (a mill at work). */
  setLevel(name: LoopName, level: number) { for (const l of this.loops) if (l.src.loop === name) l.src.level = level; }

  update(dt: number, a: Around) {
    const { hour } = a;
    const rain = a.rain ?? 0;
    const wind = a.wind ?? 0.35;
    const land = a.water ? 0 : 1;
    for (const { src, loop } of this.loops) loop.set({ ...src.nearest?.(a.x, a.z), level: (src.level ?? 1) * (src.hours?.(hour) ?? 1) });
    for (const { src, set } of this.radios) set.level = src.hours(hour);

    // the air
    this.wind.set({ level: wind * (0.5 + 0.7 * wind) });
    const warm = 1 - (a.cold ?? 0);
    const country = 1 - a.town * 0.75;
    this.crickets.set({ level: land * country * (between(hour, 18.3, 5.6) ? 1 : 0) * (1 - rain * 0.8) * warm });
    this.cicadas.set({ level: land * country * open(9, 17.5, 1.5)(hour) * (1 - rain) * warm * (0.75 + 0.25 * (a.heat ?? 0)) });
    this.frogs.set({ level: land * country * Math.min(1, rain * 1.2 + (between(hour, 19, 4.5) ? 0.3 : 0)) * warm });
    this.drizzle.set({ level: Math.min(1, rain * 2.5) * (1 - rain * 0.6) });
    // on a roof the rain drums lower and nearer
    this.downpour.set({ level: rain * rain * (1 + 0.5 * (a.sheltered ?? 0)), rate: 1 - 0.25 * (a.sheltered ?? 0) });

    // pagodas: visitors strike the bell three times and share the merit
    for (const [i, p] of this.pagodas.entries()) {
      this.windBells[i].set({ level: 0.35 + wind });
      p.next -= dt * (between(hour, 5, 8) || between(hour, 16.5, 20) ? 1.6 : between(hour, 8, 16.5) ? 0.7 : 0);
      if (p.next > 0) continue;
      p.next = 40 + Math.random() * 70;
      const strikes = Math.random() < 0.7 ? 3 : 1;
      for (let k = 0; k < strikes; k++) audio.play('bell.temple', p, { delay: k * 3.4, range: 420 * (p.size ?? 1), level: 0.8 + Math.random() * 0.2 });
    }

    // the living things round about
    if (!land) return;
    CALLERS.forEach((c, i) => {
      this.wait[i] -= dt * Math.max(0, c.when(a)) * (1 - 0.9 * rain);
      if (this.wait[i] > 0) return;
      this.wait[i] = c.every * (0.4 + Math.random() * 1.2);
      const b = Math.random() * Math.PI * 2;
      const d = c.from + Math.random() * (c.to - c.from);
      const at = { x: a.x + Math.cos(b) * d, y: a.y + (c.up ?? 0), z: a.z + Math.sin(b) * d };
      audio.play(c.name, at);
      // one dog sets off another, and one rooster the next
      if ((c.name === 'dog' || c.name === 'rooster') && Math.random() < 0.5) {
        audio.play(c.name, { x: a.x - Math.cos(b) * d * 0.8, y: a.y, z: a.z + Math.sin(b + 1) * d }, { delay: 1.6 + Math.random() * 2, level: 0.8 });
      }
    });
  }

  /** Thunder follows its flash at the speed of sound; `away` in metres. */
  strike(away: number) {
    audio.play('thunder', null, { delay: away / 340, level: Math.max(0.15, 1 - away / 3400), rate: 1.1 - away / 8000 });
  }
}
