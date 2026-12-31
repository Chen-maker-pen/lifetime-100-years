// The one place that knows what time it is and what the weather is doing.
//
// Every page calls `updateSky(minutes, dt)` once a frame with its own game
// clock; everything else (people, traffic, lamps, sounds, rain) only reads
// `sky`. The weather is worked out from the clock alone, so the farm and
// Mandalay always agree, and a save never has to store it.
//
// No three.js and no DOM in here, so rules and servers can use it too.

import type { LightName } from '../thazin/lighting';

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm';

export const sky = {
  /** Game minutes since day 1, 00:00. */
  minutes: 0,
  /** Clock hour, 0 to 24, with fractions: 18.5 is half past six in the evening. */
  hour: 12,
  /** Day number, from 1. */
  day: 1,
  /** The rough part of the day. */
  light: 'day' as LightName,
  /** 0 by day, 1 at night, sliding through dusk and dawn. */
  night: 0,
  /** Street lamps, shop lights and headlights: 0 off, 1 on. They also come on in a dark storm. */
  lamps: 0,
  weather: 'clear' as Weather,
  /** Cloud cover, 0 to 1. */
  cloud: 0,
  /** How hard it is raining, 0 (dry) to 1 (monsoon downpour). */
  rain: 0,
  /** How wet the ground is, 0 to 1. Stays up for a while after the rain stops. */
  wet: 0,
  /** Wind, 0.2 (still) to 1 (gusts of a storm). */
  wind: 0.3,
  /** Lightning brightness right now, 0 to 1. */
  flash: 0,
  /** Goes up by one at every lightning strike; thunder follows `strikeAway` metres / 340 seconds later. */
  strikes: 0,
  strikeAway: 0,
  /** 1 while the player is under a roof or in a bus, for muffling the rain. Set by the page. */
  sheltered: 0,
  /** 0 to 1: a thick, sickly mist over everything. Set by a game mood. */
  gloom: 0,
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ramp = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function chance(day: number, salt: number) {
  let h = Math.imul(day + 1013, 374761393) ^ Math.imul(salt + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Spell { start: number; end: number; strength: number; storm: boolean; }

/** The showers of one day, in hours since that day began. The first day is always dry. */
export function showers(day: number): Spell[] {
  if (day < 2) return [];
  const out: Spell[] = [];
  // the big afternoon downpour, which may run on into the evening
  if (chance(day, 1) < 0.45) {
    const start = 13.5 + chance(day, 2) * 5;
    out.push({ start, end: start + 1.8 + chance(day, 3) * 2.6, strength: 0.6 + chance(day, 4) * 0.4, storm: chance(day, 5) < 0.45 });
  }
  // a lighter shower around dawn or in the night
  if (chance(day, 6) < 0.25) {
    const start = 1 + chance(day, 7) * 5;
    out.push({ start, end: start + 1 + chance(day, 8) * 1.5, strength: 0.3 + chance(day, 9) * 0.3, storm: false });
  }
  return out;
}

/** Cloud, rain and wetness at any game minute, past or future. */
export function forecast(minutes: number) {
  const hours = minutes / 60;
  const today = Math.floor(hours / 24);
  // fair-weather cloud drifts from day to day
  let cloud = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(hours * 0.37)) * (0.5 + 0.5 * Math.sin(hours * 0.083 + 2));
  let rain = 0;
  let wet = 0;
  let storm = false;
  for (let d = today - 1; d <= today + 1; d++) {
    for (const s of showers(d + 1)) {
      const a = d * 24 + s.start;
      const b = d * 24 + s.end;
      if (hours < a - 1.5 || hours > b + 4) continue;
      cloud = Math.max(cloud, ramp(a - 1.5, a, hours) * (1 - ramp(b, b + 1.6, hours)) * (0.7 + s.strength * 0.3));
      const gusts = 0.82 + 0.18 * Math.sin(hours * 21) * Math.sin(hours * 8.3);
      const now = s.strength * gusts * ramp(a, a + 0.4, hours) * (1 - ramp(b - 0.4, b, hours));
      if (now > rain) { rain = now; storm = s.storm; }
      wet = Math.max(wet, Math.min(1, 0.45 + s.strength) * ramp(a, a + 0.6, hours) * (1 - ramp(b, b + 3.5, hours)));
    }
  }
  return { cloud, rain, wet, storm };
}

const SET_WEATHER: Record<Weather, { cloud: number; rain: number; wet: number; storm: boolean }> = {
  clear: { cloud: 0.15, rain: 0, wet: 0, storm: false },
  cloudy: { cloud: 0.8, rain: 0, wet: 0, storm: false },
  rain: { cloud: 0.92, rain: 0.65, wet: 0.9, storm: false },
  storm: { cloud: 1, rain: 1, wet: 1, storm: true },
};
/** Looks only: a fixed hour or weather for pictures and testing. The game clock is not touched. */
export const override: { hour: number | null; weather: Weather | null; /** Weather part of the way from one kind to another; it wins over `weather`. */ mix: { cloud: number; rain: number; wet: number; storm: boolean } | null } = { hour: null, weather: null, mix: null };

/** Reads `?hour=18.2` and `?weather=clear|cloudy|rain|storm` from a page address. */
export function overrideFrom(params: URLSearchParams) {
  const hour = Number.parseFloat(params.get('hour') ?? '');
  if (Number.isFinite(hour)) override.hour = ((hour % 24) + 24) % 24;
  const w = params.get('weather');
  if (w && w in SET_WEATHER) override.weather = w as Weather;
}

const WEATHERS: Weather[] = ['clear', 'cloudy', 'rain', 'storm'];
/** Steps through the weathers, then back to the forecast. */
export function nextWeather() {
  const i = override.weather ? WEATHERS.indexOf(override.weather) + 1 : 0;
  override.weather = WEATHERS[i] ?? null;
  return override.weather;
}

/** The light for a clock hour, the same in every chapter. */
export function lightFor(hour: number): LightName {
  if (hour >= 19.3 || hour < 5.2) return 'night';
  if (hour >= 17.2 || hour < 6.6) return 'sunset';
  return 'day';
}

let nextStrike = 6;
let glow = 0;

export function updateSky(minutes: number, dt: number) {
  sky.minutes = minutes;
  sky.day = Math.floor(minutes / 1440) + 1;
  sky.hour = override.hour ?? (minutes % 1440) / 60;
  const h = sky.hour;
  sky.light = lightFor(h);
  sky.night = h < 12 ? 1 - ramp(4.9, 6.1, h) : ramp(18.1, 19.4, h);
  const f = override.mix ? override.mix : override.weather ? SET_WEATHER[override.weather] : forecast(minutes);
  sky.cloud = f.cloud;
  sky.rain = f.rain;
  sky.wet = f.wet;
  sky.wind = 0.25 + f.cloud * 0.2 + f.rain * (f.storm ? 0.55 : 0.25);
  sky.weather = f.rain > 0.08 ? (f.storm ? 'storm' : 'rain') : f.cloud > 0.6 ? 'cloudy' : 'clear';
  sky.lamps = Math.max(h < 12 ? 1 - ramp(5.6, 5.9, h) : ramp(17.9, 18.3, h), ramp(0.75, 0.95, f.rain));

  // lightning: two or three quick flickers, then dark again
  if (sky.weather === 'storm') {
    nextStrike -= dt;
    if (nextStrike <= 0) {
      nextStrike = 7 + Math.random() * 16;
      sky.strikeAway = 300 + Math.random() * 2600;
      sky.strikes++;
      glow = 1;
    }
  }
  glow = Math.max(0, glow - dt * 1.7);
  const flicker = glow > 0.82 || (glow > 0.45 && glow < 0.66) ? 1 : 0.35;
  sky.flash = glow * glow * flicker * (1 - Math.min(0.75, sky.strikeAway / 3800));
  return sky;
}
