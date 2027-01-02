// What can be heard, how loud it is and how far it carries.

export interface SoundInfo {
  /** Loudness beside it. */
  level: number;
  /** Metres at which it has faded to nothing. */
  range: number;
  /** Metres within which it is at full loudness. */
  near?: number;
  /** How many different takes there are; one is picked at random. */
  takes?: number;
  /** A recording in public/sounds instead of a generated sound. */
  file?: boolean;
}

const info = <K extends string>(list: Record<K, SoundInfo>) => list;

/** Sounds that play once: `audio.play(name, at)`. */
export const ONCE = info({
  'bell.temple': { level: 0.8, range: 420, near: 14, takes: 3 },
  'bell.small': { level: 0.5, range: 160, near: 6, takes: 3 },
  'bell.gong': { level: 0.55, range: 160, near: 5, takes: 2 },
  'bell.bicycle': { level: 0.4, range: 60, takes: 2 },
  'horn.motorbike': { level: 0.4, range: 130, near: 5, takes: 3 },
  'horn.car': { level: 0.5, range: 170, near: 6, takes: 3 },
  'horn.truck': { level: 0.6, range: 240, near: 8, takes: 2 },
  'bike.start': { level: 0.5, range: 50 },
  skid: { level: 0.5, range: 90, takes: 2 },
  crash: { level: 0.7, range: 140, takes: 2 },
  thunder: { level: 1, range: 6000, near: 500, takes: 3 },
  koel: { level: 0.2, range: 150, near: 12, takes: 3 },
  songbird: { level: 0.16, range: 70, near: 6, takes: 8 },
  crow: { level: 0.24, range: 110, near: 8, takes: 4 },
  gecko: { level: 0.3, range: 80, near: 5, takes: 2 },
  ox: { level: 0.5, range: 90, near: 4, takes: 2 },
  pig: { level: 0.3, range: 50, near: 4, takes: 3 },
  cat: { level: 0.28, range: 40, near: 3, takes: 3 },
  hens: { level: 0.22, range: 45, takes: 3 },
  dog: { level: 0.4, range: 120, near: 6, takes: 3, file: true },
  rooster: { level: 0.4, range: 200, near: 8, takes: 3, file: true },
  'curse.groan': { level: 0.6, range: 38, near: 2.5, takes: 5 },
  'curse.shriek': { level: 0.7, range: 90, near: 5, takes: 2 },
  'curse.laugh': { level: 0.7, range: 200, near: 20 },
  'curse.heart': { level: 0.8, range: 20 },
  'curse.hit': { level: 0.75, range: 40, takes: 4 },
  'curse.crack': { level: 0.9, range: 60, takes: 3 },
  'curse.whoosh': { level: 0.32, range: 25, takes: 3 },
  'curse.fall': { level: 0.6, range: 35, takes: 3 },
  'curse.hurt': { level: 0.55, range: 30, takes: 3 },
  'curse.claw': { level: 0.5, range: 30, takes: 2 },
  'curse.fire': { level: 0.5, range: 40 },
  'paint.shot': { level: 0.42, range: 70, near: 3, takes: 3 },
  'paint.long': { level: 0.7, range: 170, near: 8, takes: 2 },
  'paint.splat': { level: 0.5, range: 45, near: 2, takes: 4 },
  'paint.whizz': { level: 0.4, range: 20, takes: 2 },
  'fest.water': { level: 0.5, range: 40, near: 2, takes: 3 },
  'fest.snow': { level: 0.5, range: 40, near: 2, takes: 3 },
  'fest.drum': { level: 0.4, range: 80, near: 4 },
  'paint.load': { level: 0.35, range: 15 },
  tuning: { level: 0.25, range: 20 },
});
export type OnceName = keyof typeof ONCE;

/** Sounds that go on: `audio.loop(name, { x, y, z })`. */
export const LOOPS = info({
  market: { level: 0.8, range: 85, near: 9 },
  teaShop: { level: 0.55, range: 32, near: 4 },
  goldBeaters: { level: 0.5, range: 60, near: 4 },
  'bell.wind': { level: 0.22, range: 48, near: 6 },
  mill: { level: 0.7, range: 75, near: 5 },
  river: { level: 0.42, range: 60, near: 5 },
  traffic: { level: 0.4, range: 400, near: 60 },
  road: { level: 0.5, range: 60 },
  wind: { level: 0.4, range: 100 },
  crickets: { level: 0.3, range: 100 },
  cicadas: { level: 0.22, range: 100 },
  frogs: { level: 0.4, range: 90, near: 15 },
  'rain.light': { level: 0.5, range: 100 },
  'rain.heavy': { level: 0.9, range: 100 },
});
export type LoopName = keyof typeof LOOPS;

export const ENGINE_INFO = {
  motorbike: { level: 0.42, range: 110, near: 3 },
  car: { level: 0.3, range: 80, near: 4 },
  truck: { level: 0.6, range: 140, near: 6 },
  bus: { level: 0.55, range: 130, near: 6 },
  tuktuk: { level: 0.5, range: 110, near: 4 },
  boat: { level: 0.6, range: 200, near: 6 },
} satisfies Record<string, SoundInfo>;
