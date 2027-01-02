import { clamp, Filter, filter, gain, hit, mix, noise, pick, reverb, rng, seamless, seconds, shape, SR, struck, TAU, toLoudness, toPeak, type Rng } from './dsp';

// The sounds of the world, made from nothing: no recordings, so nothing to
// license (dogs and roosters are the exception, see public/sounds). Each
// renderer takes a variant number and gives back one mono buffer. Loops join
// end to end.

type Render = (v: number) => Float32Array;

// ---------------------------------------------------------------------------
// Bells

/** A big bronze pagoda bell (ခေါင်းလောင်း): no clapper, struck from outside with a wooden pole. */
function bronze(f: number, s: number, seed: number, wood = 0.5) {
  const r = rng(seed);
  const parts = [[0.5, 0.75, 1], [1, 1, 0.62], [1.19, 0.6, 0.5], [1.5, 0.3, 0.34], [2, 0.5, 0.3], [2.52, 0.2, 0.18], [2.98, 0.22, 0.14], [4.1, 0.12, 0.08], [5.4, 0.07, 0.05]];
  // cast by hand and never quite round: each tone is a close pair that beats
  const a = struck(s, parts.flatMap(([k, amp, d]) => [
    { f: f * k, a: amp * 0.6, d: s * 0.3 * d },
    { f: f * k * (1 + 0.0018 + r() * 0.0025), a: amp * 0.4, d: s * 0.28 * d },
  ]), r);
  mix(a, hit(0.12, 0.022, 'low', 700, 0.8, r), 0, wood * 2);
  return a;
}

/** The flat brass gong (ကြေးစည်) that is hung, struck and spins: its note swims as it turns. */
function kyeezee(v: number) {
  const r = rng(40 + v);
  const s = 5;
  const a = struck(s, [[1, 1, 1], [1.483, 0.55, 0.8], [2.09, 0.6, 0.6], [2.71, 0.35, 0.4], [3.62, 0.25, 0.25], [5.3, 0.14, 0.12]]
    .map(([k, amp, d]) => ({ f: 640 * (1 + v * 0.06) * k, a: amp, d: 1.5 * d })), r);
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const t = i / SR;
    const turn = Math.sin(TAU * (3.4 * t - 0.22 * t * t));
    const at = i - (1 + turn) * 0.00035 * SR;
    const k = Math.max(0, Math.floor(at));
    const f = clamp(at - k);
    out[i] = (a[k] * (1 - f) + a[Math.min(a.length - 1, k + 1)] * f) * (0.72 + 0.28 * turn);
  }
  return toPeak(out);
}

/** The little bells on a pagoda's umbrella (ထီး), stirred by the wind. */
function windBells() {
  const r = rng(77);
  const out = seconds(14);
  const notes = [2093, 2349, 2794, 3136, 3520, 4186, 4699];
  for (let gust = 0; gust < 5; gust++) {
    const at = gust * 2.8 + r() * 1.2;
    const n = 4 + Math.floor(r() * 9);
    for (let i = 0; i < n; i++) {
      const f = pick(r, notes) * (1 + (r() - 0.5) * 0.012);
      const b = struck(1.8, [{ f, a: 1, d: 0.5 }, { f: f * 2.74, a: 0.3, d: 0.16 }, { f: f * 1.003, a: 0.5, d: 0.6 }], r);
      mix(out, b, at + r() * r() * 2.4, 0.15 + r() * 0.35, true);
    }
  }
  return toPeak(out, 0.7);
}

// ---------------------------------------------------------------------------
// People

const VOWELS = [[800, 1250, 2700], [560, 1850, 2500], [320, 2250, 2950], [500, 900, 2500], [350, 800, 2350], [420, 2050, 2700], [620, 1150, 2550]];

/** One person talking: a buzz through three moving mouth resonances, in short falling and level syllables. */
function talk(out: Float32Array, at: number, s: number, f0: number, size: number, level: number, r: Rng, wrap = true) {
  const n = Math.round(s * SR);
  const o = Math.round(at * SR);
  const F = [0, 1, 2].map(() => new Filter('band', 500, 6));
  const now = [...VOWELS[0]];
  let ph = 0;
  let left = 0;
  let len = 1;
  let want = VOWELS[0];
  let tone = 0;
  let loud = 0;
  let fric = 0;
  const hiss = new Filter('band', 3800, 1.2);
  for (let i = 0; i < n; i++) {
    if (left <= 0) {
      len = left = Math.round(SR * (0.11 + r() * 0.13));
      want = pick(r, VOWELS);
      tone = pick(r, [-0.24, -0.08, 0.05, -0.3]);
      loud = r() < 0.16 ? 0 : 0.55 + r() * 0.45;
      fric = r() < 0.35 ? 0.25 : 0;
    }
    const k = 1 - left / len;
    left--;
    if (i % 32 === 0) for (let j = 0; j < 3; j++) {
      now[j] += (want[j] * size - now[j]) * 0.05;
      F[j].set(now[j], 5 + j * 3);
    }
    ph += f0 * (1 + tone * k + 0.12 * Math.sin(i / SR * 1.7 + size * 9)) / SR;
    if (ph >= 1) ph -= 1;
    // glottal pulse: rises, then shuts sharply
    const g = ph < 0.6 ? Math.sin(ph / 0.6 * Math.PI) * ph : 0;
    const x = g - 0.23 + (r() - 0.5) * 0.05;
    const env = loud * Math.min(1, k * 9) * Math.min(1, (1 - k) * 4) * Math.min(1, i / 800, (n - i) / 3000);
    let y = F[0].run(x) + F[1].run(x) * 0.6 + F[2].run(x) * 0.32;
    if (fric && k < 0.3) y += hiss.run(r() - 0.5) * fric * (1 - k / 0.3);
    let q = o + i;
    if (q >= out.length) { if (!wrap) break; q %= out.length; }
    out[q] += y * env * level;
  }
}

/** Many people: near voices you could almost follow over a wash of far ones. */
function crowd(s: number, voices: number, seed: number) {
  const r = rng(seed);
  const near = seconds(s);
  const far = seconds(s);
  for (let v = 0; v < voices; v++) {
    const woman = r() < 0.6;
    const f0 = woman ? 185 + r() * 75 : 100 + r() * 45;
    const size = woman ? 1.12 + r() * 0.12 : 0.93 + r() * 0.1;
    const close = v < voices * 0.3;
    let t = r() * 2;
    while (t < s) {
      const len = 0.7 + r() * 2.2;
      talk(close ? near : far, t, len, f0 * (0.95 + r() * 0.14), size, close ? 0.5 + r() * 0.6 : 0.5, r);
      t += len + 0.3 + r() * (close ? 2.4 : 1);
    }
  }
  filter(far, 'low', 1700, 0.707, true);
  const out = reverb(mix(near, far, 0, 0.9), 0.35, 1.3, true);
  return filter(out, 'high', 140, 0.707, true);
}

const glass = (r: Rng) => {
  const f = 2300 + r() * 1700;
  return struck(0.35, [{ f, a: 1, d: 0.06 }, { f: f * 1.62, a: 0.6, d: 0.04 }, { f: f * 2.4, a: 0.35, d: 0.025 }], r);
};
const knife = (r: Rng) => mix(hit(0.09, 0.018, 'band', 1500, 1.2, r), struck(0.09, [{ f: 260, a: 0.8, d: 0.02 }], r), 0);

function market() {
  const r = rng(11);
  const out = toLoudness(crowd(13, 20, 12), 0.13);
  // chopping boards, a scale pan, baskets set down
  for (let i = 0; i < 4; i++) {
    const at = r() * 12;
    const n = 4 + Math.floor(r() * 7);
    for (let k = 0; k < n; k++) mix(out, knife(r), at + k * (0.17 + r() * 0.03), 0.16, true);
  }
  for (let i = 0; i < 5; i++) mix(out, glass(r), r() * 13, 0.05, true);
  for (let i = 0; i < 4; i++) mix(out, hit(0.25, 0.05, 'low', 420, 0.8, r), r() * 13, 0.5, true);
  return toLoudness(out);
}

function teaShop() {
  const r = rng(21);
  const out = toLoudness(crowd(12, 7, 22), 0.12);
  // sweet tea stirred in small glasses, saucers, and the pan of tea pulled from a height
  for (let i = 0; i < 6; i++) {
    const at = r() * 12;
    const n = 3 + Math.floor(r() * 8);
    for (let k = 0; k < n; k++) mix(out, glass(r), at + k * 0.16, 0.05 + r() * 0.04, true);
  }
  for (let i = 0; i < 3; i++) {
    const p = filter(noise(1.3, r), 'band', 1300 + r() * 500, 1.6);
    for (let k = 0; k < p.length; k++) p[k] *= Math.sin(k / p.length * Math.PI);
    mix(out, p, r() * 12, 0.16, true);
  }
  return toLoudness(out);
}

/** Goldbeaters of Mandalay (ရွှေဆိုင်း): long hammers falling on gold leaf in turn. */
function goldBeaters() {
  const r = rng(31);
  const beat = 0.42;
  const out = seconds(beat * 24);
  for (let i = 0; i < 24; i++) {
    const h = struck(0.4, [{ f: 92 + (i % 3) * 9, a: 1, d: 0.07 }, { f: 215 + (i % 3) * 24, a: 0.5, d: 0.04 }, { f: 1130, a: 0.1, d: 0.02 }], r, 0.6);
    mix(h, hit(0.1, 0.015, 'band', 900, 0.8, r), 0, 0.7);
    mix(out, h, i * beat + (r() - 0.5) * 0.02, [1, 0.8, 0.9][i % 3] * (0.9 + r() * 0.2), true);
  }
  return toPeak(reverb(out, 0.4, 1, true), 0.85);
}

// ---------------------------------------------------------------------------
// Engines

export type EngineKind = 'motorbike' | 'car' | 'truck' | 'bus' | 'tuktuk' | 'boat';
interface EngineSpec {
  /** Bangs a second at tick-over and flat out. */
  idle: number; top: number;
  /** Exhaust note resonances (Hz), how long a bang rings, how rough and how clattery. */
  pipe: [number, number]; ring: number; rough: number; clatter: number;
  /** Pattern of a full engine cycle: unequal bangs give the lope of a real engine. */
  bangs: number[];
}
export const ENGINES: Record<EngineKind, EngineSpec> = {
  motorbike: { idle: 12, top: 66, pipe: [170, 610], ring: 0.011, rough: 0.16, clatter: 0.22, bangs: [1] },
  car: { idle: 27, top: 150, pipe: [95, 330], ring: 0.012, rough: 0.07, clatter: 0.05, bangs: [1, 0.9, 0.96, 0.88] },
  truck: { idle: 28, top: 92, pipe: [72, 250], ring: 0.017, rough: 0.14, clatter: 0.4, bangs: [1, 0.86, 0.95, 0.8, 0.98, 0.88] },
  bus: { idle: 24, top: 84, pipe: [66, 215], ring: 0.019, rough: 0.12, clatter: 0.3, bangs: [1, 0.86, 0.95, 0.8, 0.98, 0.88] },
  tuktuk: { idle: 11, top: 44, pipe: [130, 420], ring: 0.015, rough: 0.2, clatter: 0.45, bangs: [1] },
  boat: { idle: 9, top: 34, pipe: [105, 360], ring: 0.02, rough: 0.22, clatter: 0.35, bangs: [1] },
};
/** Bangs a second at which the slow and the fast recording of each engine are made. */
export const engineRate = (k: EngineKind, fast: boolean) => (fast ? ENGINES[k].idle + (ENGINES[k].top - ENGINES[k].idle) * 0.55 : ENGINES[k].idle * 1.15);

function engine(kind: EngineKind, fast: boolean) {
  const e = ENGINES[kind];
  const r = rng(kind.length * 31 + (fast ? 7 : 0) + kind.charCodeAt(0));
  const rate = engineRate(kind, fast);
  const cycles = Math.round(2.4 * rate / e.bangs.length) * e.bangs.length;
  const out = seconds(cycles / rate);
  const ring = fast ? e.ring * 0.6 : e.ring;
  const len = ring * 9;
  for (let i = 0; i < cycles; i++) {
    const amp = e.bangs[i % e.bangs.length] * (1 + (r() - 0.5) * 2 * e.rough);
    const b = struck(len, [
      { f: e.pipe[0], a: 1, d: ring * 1.6 }, { f: e.pipe[1], a: 0.45, d: ring }, { f: e.pipe[1] * 2.3, a: 0.16, d: ring * 0.6 },
    ], () => 0.02 + r() * 0.02, 0.5, 0.006);
    mix(b, hit(len, ring * 0.8, 'low', fast ? 2600 : 1500, 0.8, r), 0, 0.55);
    mix(out, b, i / rate + (r() - 0.5) * 0.04 / rate, amp, true);
    // valve gear, or a diesel's knock
    mix(out, hit(0.02, 0.003, 'band', 2700 + r() * 900, 1.5, r), (i + 0.32) / rate, e.clatter * (0.6 + r() * 0.5), true);
    mix(out, hit(0.02, 0.003, 'band', 3600, 1.5, r), (i + 0.78) / rate, e.clatter * 0.5 * r(), true);
  }
  return toLoudness(shape(toPeak(out, 1), 1.6), 0.2);
}

// ---------------------------------------------------------------------------
// Horns

function horn(notes: number[], s: number, buzz: number, seed: number, beeps = 1, gap = 0.09) {
  const r = rng(seed);
  const one = seconds(s);
  for (const f of notes) {
    let ph = r();
    for (let i = 0; i < one.length; i++) {
      const t = i / SR;
      ph += f * (1 - 0.03 * Math.exp(-t * 40)) / SR;
      const p = ph % 1;
      // a steel disc hammering: a narrow pulse with many overtones
      const x = Math.exp(-p * buzz) - 1 / buzz;
      one[i] += x * Math.min(1, t * 90, (s - t) * 60);
    }
  }
  filter(one, 'high', 250);
  const body = filter(one.slice(), 'band', 2100, 1.4);
  mix(one, body, 0, 1.6);
  filter(one, 'low', 5200);
  const out = seconds((s + gap) * beeps + 0.25);
  for (let i = 0; i < beeps; i++) mix(out, one, i * (s + gap));
  return toPeak(reverb(out, 0.18));
}

function bikeBell(v: number) {
  const r = rng(60 + v);
  const out = seconds(1.1);
  for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) {
    const f = 2380 + v * 90;
    mix(out, struck(0.5, [{ f, a: 1, d: 0.12 }, { f: f * 1.51, a: 0.35, d: 0.07 }, { f: f * 2.6, a: 0.3, d: 0.04 }], r), k * 0.3 + i * 0.024, 1 - i * 0.09);
  }
  return toPeak(out);
}

function kickStart() {
  const r = rng(91);
  const out = seconds(1.3);
  for (let i = 0; i < 9; i++) mix(out, hit(0.03, 0.005, 'band', 1900, 2, r), 0.05 + i * 0.028, 0.35);
  mix(out, struck(0.2, [{ f: 120, a: 1, d: 0.04 }], r), 0.3, 0.5);
  for (let i = 0; i < 9; i++) {
    const b = struck(0.12, [{ f: 170, a: 1, d: 0.018 }, { f: 610, a: 0.45, d: 0.011 }], r, 0.5, 0.006);
    mix(b, hit(0.1, 0.01, 'low', 1800, 0.8, r), 0, 0.6);
    mix(out, b, 0.4 + i * (0.105 - i * 0.004), 0.5 + i * 0.05);
  }
  return toPeak(out);
}

function skid(v: number) {
  const r = rng(95 + v);
  const a = noise(1, r);
  const f1 = new Filter('band', 1100, 14);
  const f2 = new Filter('band', 1750, 12);
  for (let i = 0; i < a.length; i++) {
    const t = i / a.length;
    if (i % 32 === 0) { f1.set(1150 - 260 * t + r() * 60, 14); f2.set(1800 - 420 * t + r() * 80, 12); }
    a[i] = (f1.run(a[i]) + f2.run(a[i]) * 0.7) * Math.min(1, t * 14) * (1 - t) ** 0.7;
  }
  return toPeak(a);
}

function crash(v: number) {
  const r = rng(99 + v);
  const out = seconds(1.6);
  mix(out, hit(0.5, 0.09, 'low', 500, 0.7, r), 0, 2.2);
  mix(out, hit(0.8, 0.13, 'band', 1700, 0.6, r), 0, 1.4);
  for (let i = 0; i < 12; i++) mix(out, glass(r), 0.05 + r() * r() * 1.1, 0.12);
  mix(out, struck(0.8, [{ f: 310, a: 1, d: 0.12 }, { f: 497, a: 0.7, d: 0.1 }, { f: 843, a: 0.5, d: 0.08 }], r), 0, 0.5);
  return toPeak(shape(out, 1.4));
}

/** Tyres on tar. Played faster as the wheels turn faster. */
const road = () => toLoudness(seamless(mix(filter(noise(4.5, rng(5)), 'low', 620, 0.7), filter(noise(4.5, rng(6)), 'band', 1300, 0.8), 0, 0.25), 0.5));

/** A town's traffic heard from a few streets off. */
function traffic() {
  const r = rng(17);
  const out = gain(filter(noise(14, r), 'low', 240, 0.707, true), 1.4);
  for (let i = 0; i < 5; i++) {
    const kind = pick(r, ['motorbike', 'motorbike', 'car', 'truck'] as EngineKind[]);
    const e = engine(kind, true);
    const s = 4 + r() * 2;
    const pass = seconds(s);
    let at = r() * e.length;
    for (let k = 0; k < pass.length; k++) {
      const t = k / pass.length * 2 - 1;
      at += 0.8 + r() * 0.0001 - t * 0.05;
      pass[k] = e[Math.floor(at) % e.length] * Math.exp(-t * t * 7);
    }
    mix(out, filter(pass, 'low', 900), i * 2.8 + r(), 0.42, true);
  }
  const h = filter(horn([410, 520], 0.22, 14, 18, 2), 'low', 1400);
  mix(out, h, 3.3, 0.05, true);
  mix(out, h, 10.4, 0.035, true);
  return toLoudness(reverb(out, 0.4, 1.5, true));
}

/** A village rice mill: a one-cylinder diesel, its belt and the huller's rattle. */
function mill() {
  const r = rng(51);
  const rate = 7;
  const s = 6;
  const out = filter(noise(s, r), 'band', 2600, 1.2, true);
  for (let i = 0; i < out.length; i++) out[i] *= 0.16 * (0.75 + 0.25 * Math.sin(TAU * 3.5 * i / SR));
  for (let i = 0; i < s * rate; i++) {
    const b = struck(0.22, [{ f: 78, a: 1, d: 0.045 }, { f: 187, a: 0.5, d: 0.03 }, { f: 420, a: 0.25, d: 0.016 }], r, 0.5, 0.01);
    mix(b, hit(0.15, 0.02, 'low', 1300, 0.8, r), 0, 0.7);
    mix(out, b, i / rate, 0.85 + r() * 0.3, true);
    mix(out, hit(0.03, 0.006, 'band', 3100, 2, r), (i + 0.5) / rate, 0.2 + r() * 0.15, true);
  }
  return toLoudness(out, 0.2);
}

// ---------------------------------------------------------------------------
// Animals and insects

/** A whistled call: [start s, from Hz, to Hz, length s, level] for each note. */
function whistle(s: number, notes: number[][], second = 0.12, breath = 0) {
  const r = rng(3);
  const out = seconds(s);
  for (const [at, f0, f1, len, lev = 1] of notes) {
    const a = seconds(len);
    let ph = 0;
    for (let i = 0; i < a.length; i++) {
      const t = i / a.length;
      ph += TAU * f0 * Math.pow(f1 / f0, t) / SR;
      a[i] = (Math.sin(ph) + second * Math.sin(ph * 2) + breath * (r() - 0.5)) * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.7 * lev;
    }
    mix(out, a, at);
  }
  return toPeak(reverb(out, 0.3, 1.4), 0.7);
}

/** The koel (ဥဩ): "ko-EL", over and over, each time a little higher. */
const koel = (v: number) => whistle(5.4, [0, 1, 2, 3, 4].flatMap((i) => {
  const k = 1 + i * 0.045 + v * 0.03;
  const at = i * (0.98 - i * 0.03);
  return [[at, 760 * k, 850 * k, 0.17, 0.55 + i * 0.08], [at + 0.22, 1020 * k, 1290 * k, 0.4, 0.7 + i * 0.08]];
}), 0.18);

function songbird(v: number) {
  const r = rng(200 + v);
  const base = 2100 + r() * 1700;
  const notes: number[][] = [];
  let t = 0;
  const n = 3 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const len = 0.05 + r() * 0.11;
    const f = base * pick(r, [1, 1.12, 1.25, 1.33, 0.9]);
    notes.push([t, f, f * pick(r, [1.25, 0.8, 1.1, 0.93]), len, 0.5 + r() * 0.5]);
    t += len + 0.03 + r() * 0.07;
  }
  return whistle(t + 0.4, notes, 0.05);
}

/** Buzzing, hoarse voices: a pulse train through resonances. */
function hoarse(s: number, f0: (t: number) => number, env: (t: number) => number, formants: [number, number, number][], rough: number, r: Rng) {
  const a = seconds(s);
  const F = formants.map(([f, q]) => new Filter('band', f, q));
  let ph = 0;
  let jitter = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / a.length;
    ph += f0(t) * (1 + jitter) / SR;
    if (ph >= 1) { ph -= 1; jitter = (r() - 0.5) * rough; }
    const x = Math.exp(-ph * 7) - 0.14 + (r() - 0.5) * rough * 0.8;
    let y = 0;
    for (let k = 0; k < F.length; k++) y += F[k].run(x) * formants[k][2];
    a[i] = y * env(t);
  }
  return a;
}
function crow(v: number) {
  const r = rng(300 + v);
  const out = seconds(1.9);
  for (let i = 0; i < 2 + v % 2; i++) mix(out, hoarse(0.34, (t) => 540 - 120 * t, (t) => Math.min(1, t * 12) * (1 - t) ** 0.6, [[1250, 3, 1], [1750, 4, 0.8], [2900, 4, 0.35]], 0.28, r), i * 0.52, 1 - i * 0.12);
  return toPeak(reverb(out, 0.25, 1.4));
}
/** The tokay gecko (တောက်တဲ့): a rattle, then "tauk-te", slower and slower. */
function gecko(v: number) {
  const r = rng(320 + v);
  const out = seconds(8);
  for (let i = 0; i < 9; i++) mix(out, hit(0.05, 0.012, 'band', 700, 3, r), i * 0.055, 0.25 + i * 0.03);
  let t = 0.8;
  for (let i = 0; i < 6; i++) {
    mix(out, hoarse(0.16, (k) => 330 + 210 * k, (k) => Math.min(1, k * 10) * (1 - k) ** 0.5, [[820, 4, 1], [1500, 5, 0.5]], 0.12, r), t, 1 - i * 0.1);
    mix(out, hoarse(0.26, (k) => 300 - 130 * k, (k) => Math.min(1, k * 14) * (1 - k), [[560, 4, 1], [1150, 5, 0.4]], 0.15, r), t + 0.27, 1.1 - i * 0.11);
    t += 0.95 + i * 0.09;
  }
  return toPeak(out);
}
function ox(v: number) {
  const r = rng(340 + v);
  return toPeak(reverb(hoarse(1.9, (t) => 92 + 42 * Math.sin(Math.PI * Math.min(1, t * 1.3)) - 12 * t, (t) => Math.min(1, t * 6) * Math.min(1, (1 - t) * 3), [[260, 3, 1], [620, 4, 0.6], [1500, 4, 0.15]], 0.06, r), 0.2));
}
function pig(v: number) {
  const r = rng(380 + v);
  const out = seconds(0.9);
  for (let i = 0, t = 0; i < 2 + v % 2; i++, t += 0.22 + r() * 0.08) mix(out, hoarse(0.17, (k) => 105 + 70 * Math.sin(k * 9) + 25 * r(), (k) => Math.min(1, k * 14) * (1 - k), [[420, 3, 1], [1150, 4, 0.7], [2300, 5, 0.25]], 0.5, r), t, 1);
  return toPeak(out);
}
function cat(v: number) {
  const r = rng(395 + v);
  return toPeak(hoarse(0.62 + v * 0.08, (t) => 480 + 260 * Math.sin(Math.PI * Math.min(1, t * 1.25)) - 90 * t, (t) => Math.min(1, t * 7) * Math.min(1, (1 - t) * 2.4), [[900, 4, 1], [1900, 5, 0.6], [3200, 5, 0.2]], 0.04, r));
}
function hens(v: number) {
  const r = rng(360 + v);
  const out = seconds(2.6);
  let t = 0;
  while (t < 2.2) {
    const last = t > 1.4;
    mix(out, hoarse(last ? 0.4 : 0.09, (k) => (last ? 520 + 260 * Math.sin(k * 3) : 420 + 90 * r()), (k) => Math.min(1, k * 10) * (1 - k), [[950, 3, 1], [2100, 4, 0.5]], 0.1, r), t, last ? 1 : 0.6);
    if (last) break;
    t += 0.18 + r() * 0.16;
  }
  return toPeak(out);
}

function crickets() {
  const r = rng(400);
  const out = seconds(10);
  for (let c = 0; c < 9; c++) {
    const f = 3700 + r() * 1500;
    const rate = pick(r, [2, 2.5, 3, 1.6]);
    const pulses = 3 + Math.floor(r() * 2);
    const level = 0.15 + r() * r();
    const one = seconds(pulses * 0.021);
    for (let i = 0; i < one.length; i++) one[i] = Math.sin(TAU * f * i / SR) * Math.max(0, Math.sin(TAU * i / SR / 0.021)) ** 1.5;
    const n = Math.round(10 * rate);
    const off = r();
    for (let i = 0; i < n; i++) if (r() > 0.06) mix(out, one, (i + off) / rate + r() * 0.008, level * (0.8 + r() * 0.3), true);
  }
  return toLoudness(out, 0.1);
}
/** Cicadas in the heat of the day: a dry buzz that swells and sinks. */
function cicadas() {
  const s = 12;
  const r = rng(410);
  const a = noise(s, r);
  const f1 = new Filter('band', 4600, 9);
  const f2 = new Filter('band', 6300, 8);
  for (let i = 0; i < a.length; i++) {
    const t = i / SR;
    const swell = 0.35 + 0.65 * Math.sin(Math.PI * t / s * 2) ** 2;
    a[i] = (f1.run(a[i]) + f2.run(a[i]) * 0.6) * (0.4 + 0.6 * Math.max(0, Math.sin(TAU * 92 * t))) * swell;
  }
  return toLoudness(a, 0.09);
}
/** Paddy frogs after rain. */
function frogs() {
  const r = rng(420);
  const out = seconds(11);
  for (let c = 0; c < 10; c++) {
    const deep = c < 3;
    const f = deep ? 190 + r() * 60 : 620 + r() * 700;
    const one = deep
      ? hoarse(0.3, () => 62, (t) => Math.sin(Math.PI * t), [[f, 5, 1], [f * 3, 5, 0.4]], 0.1, r)
      : hoarse(0.09, () => 95, (t) => Math.sin(Math.PI * t), [[f, 7, 1], [f * 2.1, 7, 0.5]], 0.1, r);
    toPeak(one);
    const level = 0.15 + r() * 0.5;
    let t = r();
    while (t < 11) {
      const n = deep ? 1 : 3 + Math.floor(r() * 9);
      for (let i = 0; i < n; i++) mix(out, one, t + i * 0.17, level, true);
      t += n * 0.17 + 0.5 + r() * 2.2;
    }
  }
  return toLoudness(reverb(out, 0.3, 1.4, true), 0.12);
}

// ---------------------------------------------------------------------------
// Water and weather

function river() {
  const r = rng(500);
  const s = 11;
  const a = noise(s, r);
  const low = new Filter('band', 420, 0.6);
  const top = new Filter('band', 1500, 1);
  let g = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / SR;
    if (i % 64 === 0) {
      g += (r() - 0.5) * 0.25 - g * 0.02;
      low.set(420 + g * 130, 0.6);
    }
    const lap = 0.55 + 0.45 * Math.sin(TAU * 0.43 * t + Math.sin(t * 0.9) * 1.6);
    a[i] = low.run(a[i]) + top.run(a[i]) * 0.28 * lap * lap;
  }
  // small wavelets slapping the bank
  for (let i = 0; i < 26; i++) {
    const f = 380 + r() * 700;
    mix(a, struck(0.12, [{ f, a: 1, d: 0.03 }], r, -0.35, 0.05), r() * (s - 0.2), 0.02 + r() * 0.05);
  }
  return toLoudness(seamless(a, 1));
}

function rain(heavy: boolean) {
  const r = rng(heavy ? 520 : 521);
  const s = 9;
  const a = filter(noise(s, r), 'high', heavy ? 700 : 1800, 0.6);
  gain(a, heavy ? 0.4 : 0.16);
  if (heavy) mix(a, filter(noise(s, r), 'low', 420), 0, 0.5);
  const drops = heavy ? 2600 : 900;
  for (let i = 0; i < drops; i++) {
    const f = 900 + r() * r() * 5200;
    mix(a, struck(0.03, [{ f, a: 1, d: 0.004 + r() * 0.006 }], r, 0.3, 0.004), r() * (s - 0.05), 0.08 + r() * r() * 0.4);
  }
  return toLoudness(seamless(a, 0.8), 0.15);
}

function thunder(v: number) {
  const r = rng(540 + v);
  const s = 7;
  const a = noise(s, r);
  const lp = new Filter('low', 300, 0.6);
  let rumble = 0;
  let want = 1;
  for (let i = 0; i < a.length; i++) {
    const t = i / SR;
    if (i % 3200 === 0) want = 0.25 + r();
    rumble += (want - rumble) * 0.0004;
    if (i % 64 === 0) lp.set(60 + (v === 0 ? 900 : 260) * Math.exp(-t * 1.6), 0.6);
    a[i] = lp.run(a[i]) * rumble * Math.min(1, t * (v === 0 ? 60 : 3)) * Math.exp(-t * 0.55) * Math.min(1, (s - t) * 2);
  }
  if (v === 0) for (let i = 0; i < 14; i++) mix(a, hit(0.2, 0.03, 'band', 900 + r() * 1200, 0.6, r), r() * 0.35, 0.5 * r());
  return toPeak(shape(toPeak(a, 1), 1.8));
}

function wind() {
  const r = rng(560);
  const s = 13;
  const a = noise(s, r);
  const f = new Filter('band', 300, 0.8);
  for (let i = 0; i < a.length; i++) {
    const t = i / SR;
    const g = 0.5 + 0.3 * Math.sin(TAU * t / 6.1) + 0.2 * Math.sin(TAU * t / 2.7 + 1);
    if (i % 64 === 0) f.set(220 + 330 * g, 0.8);
    a[i] = f.run(a[i]) * (0.35 + 0.65 * g);
  }
  return toLoudness(seamless(a, 1.5), 0.12);
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// The cursed village (src/curse)

/** Breath dragged through a throat that has forgotten how to speak. */
function groan(v: number) {
  const r = rng(700 + v);
  const s = 1.5 + r() * 1.1;
  const f = 74 + r() * 34;
  const a = hoarse(s, (t) => f * (1 + 0.16 * Math.sin(t * 5 + v) - 0.22 * t), (t) => Math.min(1, t * 5) * Math.min(1, (1 - t) * 2.5) * (0.75 + 0.25 * Math.sin(t * 38)), [[330 + r() * 160, 3, 1], [760 + r() * 200, 4, 0.5], [2100, 3, 0.16]], 0.5, r);
  return toPeak(reverb(a, 0.22));
}
function shriek(v: number) {
  const r = rng(720 + v);
  return toPeak(reverb(hoarse(1.7, (t) => 250 + 420 * Math.sin(Math.PI * Math.min(1, t * 1.5)) * (1 - t * 0.4), (t) => Math.min(1, t * 9) * (1 - t) ** 0.7, [[900, 2, 1], [1900, 3, 0.8], [3200, 3, 0.4]], 0.6, r), 0.45, 1.5));
}
/** The witch's laugh: short breaths falling in pitch, far off and close at once. */
function laugh() {
  const r = rng(733);
  const out = seconds(4.6);
  for (let i = 0; i < 9; i++) mix(out, hoarse(0.24, (t) => (395 - i * 17) * (1 - 0.25 * t), (t) => Math.min(1, t * 14) * (1 - t), [[620, 3, 1], [1250, 4, 0.7], [2700, 4, 0.3]], 0.22, r), 0.15 + i * 0.26 + i * i * 0.012, 1 - i * 0.06);
  return toPeak(reverb(out, 0.6, 1.8));
}
function heart() {
  const r = rng(741);
  const out = seconds(0.6);
  mix(out, struck(0.3, [{ f: 52, a: 1, d: 0.07 }, { f: 88, a: 0.4, d: 0.04 }], r, 0.5, 0.02), 0);
  mix(out, struck(0.3, [{ f: 46, a: 0.8, d: 0.08 }, { f: 80, a: 0.25, d: 0.04 }], r, 0.4, 0.02), 0.2);
  return toPeak(out);
}
/** Wood on a clothed body: the knock of the stick over the thud of the flesh, and the cloth slapped. */
function blow(v: number) {
  const r = rng(750 + v);
  const a = struck(0.4, [{ f: 78 + v * 9, a: 1, d: 0.06 }, { f: 143 + v * 14, a: 0.5, d: 0.035 }, { f: 520 + v * 70, a: 0.3, d: 0.014 }, { f: 1180 + v * 90, a: 0.12, d: 0.008 }], r, 0.8, 0.02);
  mix(a, hit(0.14, 0.022, 'low', 1300, 0.8, r), 0, 1.5);
  mix(a, hit(0.05, 0.006, 'band', 2600, 0.7, r), 0.001, 0.7);
  return toPeak(shape(toPeak(a, 1), 2));
}
/** A blow with the whole body behind it. */
function crack(v: number) {
  const r = rng(770 + v);
  const a = struck(0.7, [{ f: 54 + v * 6, a: 1.2, d: 0.11 }, { f: 118, a: 0.6, d: 0.05 }, { f: 410 + v * 60, a: 0.4, d: 0.02 }], r, 1, 0.03);
  mix(a, hit(0.22, 0.035, 'low', 1000, 0.8, r), 0, 1.6);
  for (let i = 0; i < 4; i++) mix(a, hit(0.03, 0.004, 'band', 1900 + r() * 1800, 1.2, r), 0.004 + i * 0.009 + r() * 0.005, 1 - i * 0.18);
  return toPeak(reverb(shape(toPeak(a, 1), 2.4), 0.12));
}
/** A stick through the air. */
function whoosh(v: number) {
  const r = rng(780 + v);
  const s = 0.3 + v * 0.05;
  const a = noise(s, r);
  const f = new Filter('band', 400, 1.4);
  for (let i = 0; i < a.length; i++) {
    const k = Math.sin(Math.PI * Math.min(1, i / a.length));
    if (i % 32 === 0) f.set(300 + (900 + v * 160) * k * k, 1.4);
    a[i] = f.run(a[i]) * k ** 3;
  }
  return toPeak(a);
}
/** A body meeting the ground: hips, then shoulder, then an arm. */
function fallen(v: number) {
  const r = rng(790 + v);
  const a = seconds(0.75);
  [0, 0.09 + r() * 0.05, 0.22 + r() * 0.08].forEach((at, i) => {
    mix(a, struck(0.3, [{ f: 62 + i * 17, a: 1, d: 0.07 }, { f: 130 + i * 20, a: 0.3, d: 0.03 }], r, 0.6), at, 1 - i * 0.3);
    mix(a, hit(0.2, 0.04, 'low', 700, 0.7, r), at, 1 - i * 0.25);
  });
  mix(a, hit(0.5, 0.12, 'band', 1500, 0.5, r), 0.02, 0.25);
  return toPeak(a);
}
/** The wind knocked out of someone. */
function hurt(v: number) {
  const r = rng(800 + v);
  const f = 150 + v * 14;
  return toPeak(hoarse(0.34, (t) => f * (1.25 - 0.5 * t), (t) => Math.min(1, t * 16) * (1 - t) ** 1.6, [[560, 3, 1], [1080, 4, 0.5], [2400, 3, 0.2]], 0.45, r));
}
/** Nails through cloth. */
function claw(v: number) {
  const r = rng(810 + v);
  const a = seconds(0.4);
  for (let i = 0; i < 4; i++) mix(a, hit(0.16, 0.03, 'band', 1700 + i * 420, 1.6, r), i * 0.018, 0.8);
  mix(a, struck(0.2, [{ f: 90, a: 1, d: 0.05 }], r, 0.5), 0.01, 0.9);
  return toPeak(a);
}
/** Straw or a wick catching. */
function flare() {
  const r = rng(760);
  const a = filter(noise(1.4, r), 'band', 700, 0.6);
  for (let i = 0; i < a.length; i++) { const t = i / a.length; a[i] *= Math.min(1, t * 7) * (1 - t) ** 1.6; }
  for (let i = 0; i < 26; i++) mix(a, hit(0.03, 0.004, 'high', 2400, 0.8, r), r() * 1.1, 0.5 * r());
  return toPeak(a);
}

// ---------------------------------------------------------------------------
// The paint match

/** Compressed air letting a ball go: a flat pop and the hiss after it. */
function airShot(v: number, long: boolean) {
  const r = rng((long ? 850 : 840) + v);
  const a = struck(long ? 0.6 : 0.22, [{ f: (long ? 120 : 210) + v * 16, a: 1, d: long ? 0.05 : 0.018 }, { f: (long ? 260 : 460) + v * 30, a: 0.5, d: 0.012 }], r, 1, 0.02);
  mix(a, hit(long ? 0.4 : 0.12, long ? 0.07 : 0.02, 'band', long ? 900 : 1700, 0.7, r), 0, 1.5);
  mix(a, hit(0.18, 0.05, 'high', 3200, 0.7, r), 0.006, 0.3);
  return toPeak(long ? reverb(a, 0.25) : a);
}
/** A ball of paint bursting: a slap, then drops. */
function splat(v: number) {
  const r = rng(860 + v);
  const a = seconds(0.45);
  mix(a, hit(0.12, 0.016, 'low', 1500 + v * 160, 0.9, r), 0, 1.6);
  mix(a, hit(0.16, 0.03, 'band', 900 + v * 120, 1.4, r), 0.008, 1);
  for (let i = 0; i < 6; i++) mix(a, hit(0.03, 0.006, 'band', 1500 + r() * 2200, 3, r), 0.05 + r() * 0.3, 0.35 * r());
  return toPeak(a);
}
/** A bowl of water landing on someone: a slap, a rush and a patter of drops. */
function douse(v: number) {
  const r = rng(890 + v);
  const a = seconds(0.9);
  mix(a, hit(0.2, 0.03, 'low', 900 + v * 120, 0.8, r), 0, 1.1);
  mix(a, hit(0.5, 0.11, 'band', 2300 + v * 300, 0.7, r), 0.01, 1);
  for (let i = 0; i < 14; i++) mix(a, struck(0.05, [{ f: 900 + r() * 1500, a: 1, d: 0.012 }], r, 1.5, 0.02), 0.12 + r() * 0.6, 0.22 * r());
  return toPeak(a);
}
/** A snowball bursting: soft and dry, with a crunch. */
function flump(v: number) {
  const r = rng(895 + v);
  const a = seconds(0.35);
  mix(a, hit(0.16, 0.03, 'low', 420 + v * 60, 0.8, r), 0, 1.5);
  for (let i = 0; i < 12; i++) mix(a, hit(0.03, 0.008, 'band', 2600 + r() * 2400, 1.2, r), 0.004 + r() * 0.12, 0.35 * r());
  return toPeak(a);
}
/** The long drum of a village procession, open-handed. Played faster it is the smaller drums beside it. */
function longDrum() {
  const r = rng(899);
  const a = seconds(0.6);
  mix(a, struck(0.6, [{ f: 98, a: 1, d: 0.18 }, { f: 157, a: 0.4, d: 0.07 }, { f: 235, a: 0.2, d: 0.04 }], r, 1.35, 0.03), 0, 1);
  mix(a, hit(0.05, 0.008, 'band', 1200, 1, r), 0, 0.35);
  return toPeak(a);
}
/** One going by the ear. */
function whizz(v: number) {
  const r = rng(870 + v);
  const a = noise(0.22, r);
  const f = new Filter('band', 2600, 5);
  for (let i = 0; i < a.length; i++) {
    const t = i / a.length;
    if (i % 16 === 0) f.set(3100 - 1900 * t + v * 200, 5);
    a[i] = f.run(a[i]) * Math.sin(Math.PI * t) ** 2;
  }
  return toPeak(a);
}
/** Balls poured into the hopper, and its lid. */
function reload() {
  const r = rng(880);
  const a = seconds(1.1);
  for (let i = 0; i < 22; i++) mix(a, hit(0.03, 0.005, 'band', 1300 + r() * 1500, 3, r), 0.12 + i * 0.028 + r() * 0.02, 0.4 + r() * 0.5);
  mix(a, struck(0.1, [{ f: 640, a: 1, d: 0.012 }, { f: 1500, a: 0.5, d: 0.008 }], r), 0.02, 0.8);
  mix(a, struck(0.1, [{ f: 480, a: 1, d: 0.014 }, { f: 1250, a: 0.5, d: 0.008 }], r), 0.9, 1);
  return toPeak(a);
}

const eng = (k: EngineKind): Record<string, Render> => ({ [`engine.${k}.slow`]: () => engine(k, false), [`engine.${k}.fast`]: () => engine(k, true) });

export const RENDER: Record<string, Render> = {
  'curse.groan': groan, 'curse.shriek': shriek, 'curse.laugh': laugh, 'curse.heart': heart, 'curse.hit': blow, 'curse.crack': crack, 'curse.whoosh': whoosh, 'curse.fall': fallen, 'curse.hurt': hurt, 'curse.claw': claw, 'curse.fire': flare,
  'paint.shot': (v) => airShot(v, false), 'paint.long': (v) => airShot(v, true), 'paint.splat': splat, 'paint.whizz': whizz, 'paint.load': reload,
  'fest.water': douse, 'fest.snow': flump, 'fest.drum': longDrum,
  'bell.temple': (v) => toPeak(bronze([220, 185, 247][v % 3], 9, 1 + v)),
  'bell.small': (v) => toPeak(bronze([523, 587, 659][v % 3], 3.4, 9 + v, 0.2)),
  'bell.gong': kyeezee,
  'bell.wind': windBells,
  'bell.bicycle': bikeBell,
  'horn.motorbike': (v) => horn([[455], [500], [420]][v % 3], [0.16, 0.12, 0.3][v % 3], 18, 70 + v, [2, 3, 1][v % 3]),
  'horn.car': (v) => horn([[415, 520], [392, 494], [440, 554]][v % 3], [0.28, 0.5, 0.16][v % 3], 12, 73 + v, [1, 1, 2][v % 3]),
  'horn.truck': (v) => horn([[233, 294, 349], [208, 262, 311]][v % 2], [0.8, 0.45][v % 2], 9, 76 + v, [1, 2][v % 2]),
  'bike.start': kickStart,
  skid, crash, market, teaShop, goldBeaters, road, traffic, mill, river, wind, crickets, cicadas, frogs, thunder, koel, songbird, crow, gecko, ox, hens, pig, cat,
  'rain.light': () => rain(false),
  'rain.heavy': () => rain(true),
  ...eng('motorbike'), ...eng('car'), ...eng('truck'), ...eng('bus'), ...eng('tuktuk'), ...eng('boat'),
};
