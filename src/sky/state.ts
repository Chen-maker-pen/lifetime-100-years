// The one place that knows what time it is and what the weather is doing.
//
// Every page calls `updateSky(minutes, dt)` once a frame with its own game
// clock; everything else (people, traffic, lamps, sounds, rain) only reads
// `sky`. The weather is worked out from the clock alone, so the farm and
// Mandalay always agree, and a save never has to store it.
//
// No three.js and no DOM in here, so rules and servers can use it too.

import type { LightName } from '../thazin/lighting';

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow';
export type Season = 'hot' | 'rainy' | 'snow';
/** In the order they come round. */
export const SEASONS: Season[] = ['hot', 'rainy', 'snow'];
/** Game days that each season lasts. */
export const SEASON_DAYS = 3;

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
  season: 'hot' as Season,
  /** How hard it is snowing, 0 to 1. */
  snow: 0,
  /** Snow lying on the ground and the roofs, 0 to 1. */
  cover: 0,
  /** How dry and dusty the hot season has made things, 0 to 1. */
  heat: 0,
  /** How green the rains have made things, 0 to 1. */
  lush: 0,
  /** How slippery the roads are, 0 to 1: rain or snow. */
  slip: 0,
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

/** The season the player picked for themselves, or null to let them come round. */
let picked: Season | null = null;
/** When the rains were picked: they begin with a shower, not with a wait for one. */
let pickedAt = -1e9;
export function pickSeason(s: Season | null, now = false) {
  picked = s;
  pickedAt = now && s === 'rainy' ? sky.minutes : -1e9;
}
export const seasonPicked = () => picked;

export function seasonOf(day: number): Season {
  return picked ?? SEASONS[Math.floor(Math.max(0, day - 1) / SEASON_DAYS) % SEASONS.length];
}

/** The evening the rains end: the last day of the season, or any day when the rains were picked. */
export const lastOfRains = (day: number) => seasonOf(day) === 'rainy' && (!!picked || (day - 1) % SEASON_DAYS === SEASON_DAYS - 1);

/** What the season has done to the land by this minute; each takes its first morning to settle in. */
function land(minutes: number) {
  const day = Math.floor(minutes / 1440) + 1;
  const season = seasonOf(day);
  const into = picked ? 99 : minutes / 60 - Math.floor((day - 1) / SEASON_DAYS) * SEASON_DAYS * 24;
  // the first hot season has nothing before it
  const k = day <= SEASON_DAYS ? 1 : ramp(0, 9, into);
  const before = SEASONS[(SEASONS.indexOf(season) + SEASONS.length - 1) % SEASONS.length];
  const share = (s: Season) => (season === s ? k : before === s ? 1 - k : 0);
  return { season, heat: share('hot'), lush: share('rainy'), cover: share('snow') };
}

interface Spell { start: number; end: number; strength: number; storm: boolean; }

/** The showers of one day (of snow in the snow season), in hours since that day began. The first day is always dry. */
export function showers(day: number): Spell[] {
  if (day < 2 && !picked) return [];
  const out: Spell[] = [];
  const season = seasonOf(day);
  if (season === 'snow') {
    if (chance(day, 1) < 0.8) {
      const start = 7 + chance(day, 2) * 7;
      out.push({ start, end: start + 3 + chance(day, 3) * 5, strength: 0.5 + chance(day, 4) * 0.5, storm: false });
    }
    if (chance(day, 6) < 0.6) {
      const start = 18 + chance(day, 7) * 4;
      out.push({ start, end: start + 3 + chance(day, 8) * 5, strength: 0.4 + chance(day, 9) * 0.5, storm: false });
    }
    return out;
  }
  const rains = season === 'rainy';
  // the big afternoon downpour, which may run on into the evening
  if (chance(day, 1) < (rains ? 0.92 : 0.08)) {
    // the sky clears in time for the festival of lights
    const lights = rains && lastOfRains(day);
    const start = 13.5 + chance(day, 2) * (lights ? 0.8 : 5);
    out.push({ start, end: start + 1.8 + chance(day, 3) * (lights ? 0.6 : 2.6), strength: 0.6 + chance(day, 4) * 0.4, storm: chance(day, 5) < 0.45 });
  }
  // a lighter shower around dawn or in the night
  if (chance(day, 6) < (rains ? 0.55 : 0)) {
    const start = 1 + chance(day, 7) * 5;
    out.push({ start, end: start + 1 + chance(day, 8) * 1.5, strength: 0.3 + chance(day, 9) * 0.3, storm: false });
  }
  // and one before noon, only in the rains
  if (rains && chance(day, 10) < 0.6) {
    const start = 8 + chance(day, 11) * 2.5;
    out.push({ start, end: start + 1.2 + chance(day, 12) * 1.8, strength: 0.4 + chance(day, 13) * 0.4, storm: false });
  }
  return out;
}

/** Cloud, rain and wetness at any game minute, past or future. */
export function forecast(minutes: number) {
  const hours = minutes / 60;
  const today = Math.floor(hours / 24);
  // fair-weather cloud drifts from day to day
  let cloud = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(hours * 0.37)) * (0.5 + 0.5 * Math.sin(hours * 0.083 + 2));
  const season = seasonOf(today + 1);
  if (season === 'rainy') cloud = 0.3 + cloud;
  if (season === 'snow') cloud = 0.4 + cloud * 0.6;
  let rain = 0;
  // a few flakes are always in the air in the snow season
  let snow = season === 'snow' ? 0.3 : 0;
  let wet = 0;
  let storm = false;
  for (let d = today - 1; d <= today + 1; d++) {
    const spells = showers(d + 1);
    if (d === today && pickedAt >= 0) spells.push({ start: pickedAt / 60 - d * 24 - 0.3, end: pickedAt / 60 - d * 24 + 2.5, strength: 0.75, storm: false });
    const flakes = seasonOf(d + 1) === 'snow';
    for (const s of spells) {
      const a = d * 24 + s.start;
      const b = d * 24 + s.end;
      if (hours < a - 1.5 || hours > b + 4) continue;
      cloud = Math.max(cloud, ramp(a - 1.5, a, hours) * (1 - ramp(b, b + 1.6, hours)) * (0.7 + s.strength * 0.3));
      const gusts = 0.82 + 0.18 * Math.sin(hours * 21) * Math.sin(hours * 8.3);
      const now = s.strength * gusts * ramp(a, a + 0.4, hours) * (1 - ramp(b - 0.4, b, hours));
      if (flakes) { snow = Math.max(snow, now); continue; }
      if (now > rain) { rain = now; storm = s.storm; }
      wet = Math.max(wet, Math.min(1, 0.45 + s.strength) * ramp(a, a + 0.6, hours) * (1 - ramp(b, b + 3.5, hours)));
    }
  }
  return { cloud, rain, wet, storm, snow };
}

const SET_WEATHER: Record<Weather, { cloud: number; rain: number; wet: number; storm: boolean; snow: number }> = {
  clear: { cloud: 0.15, rain: 0, wet: 0, storm: false, snow: 0 },
  cloudy: { cloud: 0.8, rain: 0, wet: 0, storm: false, snow: 0 },
  rain: { cloud: 0.92, rain: 0.65, wet: 0.9, storm: false, snow: 0 },
  storm: { cloud: 1, rain: 1, wet: 1, storm: true, snow: 0 },
  snow: { cloud: 0.9, rain: 0, wet: 0, storm: false, snow: 0.8 },
};
/** Looks only: a fixed hour or weather for pictures and testing. The game clock is not touched. */
export const override: { hour: number | null; weather: Weather | null; /** Weather part of the way from one kind to another; it wins over `weather`. */ mix: { cloud: number; rain: number; snow: number; wet: number; storm: boolean } | null } = { hour: null, weather: null, mix: null };

/** Reads `?hour=18.2` and `?weather=clear|cloudy|rain|storm|snow` and `?season=hot|rainy|snow` from a page address. */
export function overrideFrom(params: URLSearchParams) {
  const hour = Number.parseFloat(params.get('hour') ?? '');
  if (Number.isFinite(hour)) override.hour = ((hour % 24) + 24) % 24;
  const w = params.get('weather');
  if (w && w in SET_WEATHER) override.weather = w as Weather;
  const s = params.get('season') as Season | null;
  if (s && SEASONS.includes(s)) pickSeason(s);
}

const WEATHERS: Weather[] = ['clear', 'cloudy', 'rain', 'storm', 'snow'];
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
let settled = false;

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
  sky.snow = f.snow;
  const l = land(minutes);
  sky.season = l.season;
  // rain washes most of the snow away; snow called for by itself lies whatever the season
  if (override.weather === 'snow') { l.cover = 1; l.heat = l.lush = 0; } else if (f.rain > 0.02) l.cover *= 0.3;
  // a season picked from the menu comes over the land in a few seconds
  const step = settled ? dt / 4 : 1;
  settled = true;
  for (const k of ['cover', 'heat', 'lush'] as const) sky[k] += Math.max(-step, Math.min(step, l[k] - sky[k]));
  // a race is set in its own weather, and its road is the one its drivers know
  sky.slip = override.weather && override.weather !== 'snow' ? f.wet : Math.max(f.wet, sky.cover * 0.7);
  sky.wind = 0.25 + f.cloud * 0.2 + f.rain * (f.storm ? 0.55 : 0.25);
  sky.weather = f.rain > 0.08 ? (f.storm ? 'storm' : 'rain') : f.snow > 0.08 ? 'snow' : f.cloud > 0.6 ? 'cloudy' : 'clear';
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
