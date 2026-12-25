import { clamp, Filter, filter, hit, mix, noise, pick, reverb, rng, seconds, shape, SR, struck, TAU, toPeak, type Rng } from './dsp';

// The radio's music: new tunes written by the code below and played on
// models of Burmese instruments, so every song belongs to the game. Tunes sit
// on five main notes, move mostly by step, and turn on the small bell and
// the clapper (စည်း၊ ဝါး) that keep time in Burmese music.

export interface Song { id: string; my: string; en: string; }
export interface Station { id: string; my: string; en: string; songs: Song[]; }
type Style = 'harp' | 'drums' | 'bamboo' | 'band';
interface Score extends Song { style: Style; seed: number; beat: number; root: number; mode: number[]; }

/** Five-note modes in semitones. The third and seventh sit a little low and the fourth a little high, as on the harp. */
const HARP = [0, 3.78, 5.16, 7, 10.8];
const BRIGHT = [0, 2, 3.86, 7, 9];
const EVENING = [0, 3, 5, 7, 10];

const BOOK: { id: string; my: string; en: string; songs: Score[] }[] = [
  { id: 'harp', my: 'စောင်းသံသာ ၈၈.၅', en: 'Harp Hour 88.5', songs: [
    { id: 'harp1', my: 'မြစ်ကမ်းမနက်ခင်း', en: 'Morning on the Riverbank', style: 'harp', seed: 1, beat: 0.62, root: 50, mode: HARP },
    { id: 'harp2', my: 'သဇင်ပန်း', en: 'Thazin Flower', style: 'harp', seed: 24, beat: 0.7, root: 48, mode: BRIGHT },
  ] },
  { id: 'drums', my: 'ဇာတ်ပွဲည ၉၂.၀', en: 'Festival Night 92.0', songs: [
    { id: 'drums1', my: 'ဘုရားပွဲ', en: 'Pagoda Festival', style: 'drums', seed: 5, beat: 0.4, root: 50, mode: HARP },
    { id: 'drums2', my: 'လှည်းတန်းကြီး', en: 'The Long Line of Carts', style: 'drums', seed: 16, beat: 0.44, root: 48, mode: BRIGHT },
  ] },
  { id: 'bamboo', my: 'ဝါးသံ ၉၅.၅', en: 'Bamboo Sound 95.5', songs: [
    { id: 'bamboo1', my: 'ထန်းတောလမ်း', en: 'Toddy Palm Road', style: 'bamboo', seed: 7, beat: 0.46, root: 55, mode: BRIGHT },
    { id: 'bamboo2', my: 'မိုးဦးကျ', en: 'First Rain', style: 'bamboo', seed: 38, beat: 0.52, root: 53, mode: HARP },
  ] },
  { id: 'band', my: 'မန္တလေးည ၁၀၁.၅', en: 'Mandalay Nights 101.5', songs: [
    { id: 'band1', my: 'ဆိုင်ကယ်လေးနဲ့', en: 'On My Little Motorbike', style: 'band', seed: 9, beat: 0.5, root: 52, mode: BRIGHT },
    { id: 'band2', my: 'ကျုံးဘေးညနေ', en: 'Evening by the Moat', style: 'band', seed: 10, beat: 0.64, root: 50, mode: EVENING },
  ] },
];
export const STATIONS: Station[] = BOOK.map((s) => ({ ...s, songs: s.songs.map(({ id, my, en }) => ({ id, my, en })) }));

// ---------------------------------------------------------------------------
// Instruments

const hz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

/** A plucked string. `soft` 0..1 is the finger: high is round, low is a bright pick. */
function string(f: number, s: number, soft: number, ring: number, r: Rng) {
  const n = SR / f;
  const N = Math.floor(n - 0.5);
  const frac = n - 0.5 - N;
  const buf = new Float32Array(N + 1);
  let lp = 0;
  for (let i = 0; i <= N; i++) { lp += (r() * 2 - 1 - lp) * (1 - soft * 0.85); buf[i] = lp; }
  // plucked away from the end of the string, which hollows the tone
  const from = buf.slice();
  const at = Math.floor(N * 0.18);
  for (let i = 0; i <= N; i++) buf[i] = from[i] - 0.8 * from[(i + at) % (N + 1)];
  const out = seconds(s);
  const loss = Math.pow(0.001, 1 / (f * ring));
  let k = 0;
  let prev = 0;
  for (let i = 0; i < out.length; i++) {
    const a = buf[k];
    const b = buf[(k + 1) % (N + 1)];
    const y = a * frac + b * (1 - frac);
    out[i] = y;
    buf[k] = loss * (0.5 * y + 0.5 * prev);
    prev = y;
    if (++k > N) k = 0;
  }
  const tail = Math.min(out.length, Math.round(0.06 * SR));
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return toPeak(out, 1);
}

/** Burmese harp (စောင်းကောက်): silk strings over a boat-shaped body covered in deer hide. */
function harp(f: number, s: number, r: Rng) {
  const a = string(f, s, 0.62, 2.2, r);
  const body = mix(filter(a.slice(), 'band', 210, 2.5), filter(a.slice(), 'band', 480, 3), 0, 0.7);
  return toPeak(mix(a, body, 0, 0.9), 1);
}
/** Bamboo xylophone (ပတ္တလား). */
function pattala(f: number, r: Rng) {
  const a = struck(0.75, [{ f, a: 1, d: 0.17 }, { f: f * 2.98, a: 0.32, d: 0.05 }, { f: f * 6.1, a: 0.14, d: 0.02 }], r);
  return toPeak(mix(a, hit(0.03, 0.006, 'band', 1500, 1, r), 0, 0.35), 1);
}
/** Tuned drum of the drum circle (ပတ်ဝိုင်း). */
function drum(f: number, r: Rng) {
  const a = struck(0.7, [{ f, a: 1, d: 0.17 }, { f: f * 1.59, a: 0.32, d: 0.07 }, { f: f * 2.14, a: 0.3, d: 0.06 }, { f: f * 2.9, a: 0.14, d: 0.03 }], r, 0.12, 0.02);
  return toPeak(mix(a, hit(0.05, 0.008, 'band', 1800, 0.7, r), 0, 0.45), 1);
}
/** The great hanging drum (ပတ်မကြီး). */
const bigDrum = (r: Rng) => toPeak(mix(struck(1.1, [{ f: 62, a: 1, d: 0.28 }, { f: 99, a: 0.4, d: 0.12 }, { f: 151, a: 0.25, d: 0.06 }], r, 0.5, 0.03), hit(0.08, 0.015, 'low', 900, 0.7, r), 0, 0.6), 1);
/** Tuned bronze gong (မောင်း / ကြေး). */
const gong = (f: number, r: Rng) => toPeak(struck(2.4, [{ f, a: 1, d: 0.75 }, { f: f * 1.004, a: 0.5, d: 0.8 }, { f: f * 2.02, a: 0.4, d: 0.35 }, { f: f * 2.71, a: 0.25, d: 0.2 }, { f: f * 4.3, a: 0.14, d: 0.08 }], r), 1);
const si = (r: Rng) => toPeak(struck(1, [{ f: 3150, a: 1, d: 0.24 }, { f: 3162, a: 0.6, d: 0.26 }, { f: 7900, a: 0.25, d: 0.08 }], r), 1);
const wa = (r: Rng) => toPeak(mix(struck(0.12, [{ f: 980, a: 1, d: 0.016 }, { f: 2150, a: 0.5, d: 0.01 }], r), hit(0.05, 0.007, 'band', 2300, 1, r), 0, 0.8), 1);
const cymbal = (r: Rng) => toPeak(hit(0.5, 0.11, 'high', 4200, 0.7, r), 1);

/** Wind instruments follow a line of notes in one breath, sliding from each to the next. */
function winds(out: Float32Array, line: { at: number; s: number; f: number }[], kind: 'hne' | 'flute' | 'organ', level: number, r: Rng) {
  if (!line.length) return;
  const o = Math.round(line[0].at * SR);
  const end = line[line.length - 1].at + line[line.length - 1].s;
  const n = Math.min(out.length - o, Math.round((end - line[0].at) * SR));
  const f1 = new Filter('band', kind === 'hne' ? 1150 : 900, 2.2);
  const f2 = new Filter('band', 2700, 2.6);
  const air = new Filter('band', 2400, 0.9);
  let j = 0;
  let f = line[0].f * 0.94;
  let ph = 0;
  let env = 0;
  for (let i = 0; i < n; i++) {
    const t = line[0].at + i / SR;
    while (j < line.length - 1 && t >= line[j + 1].at) j++;
    const on = t < line[j].at + line[j].s - 0.03;
    const since = t - line[j].at;
    // hne players bend into notes and shake the long ones
    const shake = Math.min(1, since * 1.8) * (kind === 'hne' ? 0.013 : 0.007) * Math.sin(TAU * 5.6 * t);
    f += (line[j].f - f) * (kind === 'organ' ? 0.01 : kind === 'hne' ? 0.0009 : 0.0016);
    env += ((on ? 1 : 0) - env) * (on ? 0.0011 : 0.002);
    ph = (ph + f * (1 + shake) / SR) % 1;
    let y: number;
    if (kind === 'hne') {
      const x = Math.exp(-ph * 9) - 0.11 + (r() - 0.5) * 0.05;
      y = f1.run(x) * 1.3 + f2.run(x) * 0.9 + x * 0.1;
    } else if (kind === 'flute') {
      y = Math.sin(TAU * ph) * 0.55 + Math.sin(TAU * ph * 2) * 0.13 + air.run(r() - 0.5) * 0.12;
    } else y = (Math.sin(TAU * ph) + 0.5 * Math.sin(TAU * ph * 2) + 0.3 * Math.sin(TAU * ph * 3) + 0.2 * Math.sin(TAU * ph * 4)) * 0.3;
    out[o + i] += y * env * level;
  }
}

// ---------------------------------------------------------------------------
// Tunes

/** Rhythms for one bar of four beats, in half beats. */
const BARS = [[2, 2, 2, 2], [3, 1, 2, 2], [2, 1, 1, 4], [2, 2, 3, 1], [1, 1, 2, 4], [4, 2, 2], [3, 1, 4]];
const ENDS = [[2, 2, 4], [3, 1, 4], [2, 1, 1, 4]];

interface Note { beat: number; len: number; step: number; }

/** Four bars that wander by step from `from` and come to rest on `to` (steps of the five-note mode). */
function phrase(r: Rng, from: number, to: number, low: number, high: number): Note[] {
  const motif = pick(r, BARS);
  const bars = [motif, r() < 0.5 ? motif : pick(r, BARS), motif, pick(r, ENDS)];
  const notes: Note[] = [];
  let beat = 0;
  for (const b of bars) for (const h of b) { notes.push({ beat, len: h / 2, step: 0 }); beat += h / 2; }
  const n = notes.length;
  const lift = (r() < 0.65 ? 1 : -1) * (2 + Math.floor(r() * 3));
  let at = from;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const aim = from + (to - from) * t + lift * Math.sin(Math.PI * t);
    if (i > 0) {
      const d = aim - at;
      let move = Math.abs(d) < 0.6 ? pick(r, [-1, 1, 0, 1, -1]) : Math.sign(d);
      if (Math.abs(d) > 2.4 && r() < 0.5) move *= 2;
      at = clamp(at + move, low, high);
    }
    notes[i].step = at;
  }
  notes[n - 2].step = to + (r() < 0.5 ? 1 : -1);
  notes[n - 1].step = to;
  return notes;
}

/** The whole tune: two verses of a, a, b, a and a closing line. */
function tune(r: Rng) {
  const home = 5;
  const a1 = phrase(r, home, home + 3, 1, 11);
  const a2 = [...a1.slice(0, Math.ceil(a1.length * 0.55)), ...phrase(r, home + 2, home, 1, 11).filter((q) => q.beat >= a1[Math.ceil(a1.length * 0.55)].beat)];
  const b1 = phrase(r, home + 4, home + 5, 3, 12);
  const b2 = phrase(r, home + 5, home + 2, 2, 12);
  const order = [a1, a2, b1, a2, a1, a2, b2, a2];
  return order.map((notes, i) => notes.map((q) => ({ ...q, beat: q.beat + i * 16 })));
}

export function renderSong(id: string): Float32Array {
  const song = BOOK.flatMap((s) => s.songs).find((s) => s.id === id)!;
  const r = rng(song.seed);
  const { beat, root, mode, style } = song;
  const lines = tune(r);
  const intro = 4;
  const beats = intro + lines.length * 16 + 6;
  const out = seconds(beats * beat + 2.5);
  const T = (b: number) => (intro + b) * beat;
  const freq = (step: number, oct = 0) => hz(root + 12 * (Math.floor(step / 5) + oct) + mode[((step % 5) + 5) % 5]);
  const cache = new Map<string, Float32Array>();
  const once = (key: string, make: () => Float32Array) => {
    let b = cache.get(key);
    if (!b) cache.set(key, b = make());
    return b;
  };
  const hum = () => (r() - 0.5) * 0.014;
  const play = (b: Float32Array, at: number, level: number) => mix(out, b, Math.max(0, T(at) + hum()), level * (0.88 + r() * 0.24));
  const H = (step: number, at: number, level: number) => play(once(`h${step}`, () => harp(freq(step), 2.6, r)), at, level);
  const P = (step: number, at: number, level: number) => play(once(`p${step}`, () => pattala(freq(step), r)), at, level);
  const D = (step: number, at: number, level: number) => play(once(`d${step}`, () => drum(freq(step, -1), r)), at, level);
  const G = (step: number, at: number, level: number) => play(once(`g${step}`, () => gong(freq(step), r)), at, level);
  const total = lines.length * 16;
  const bell = once('si', () => si(r));
  const clap = once('wa', () => wa(r));

  // the timekeeper: bell, bell, clap, rest at a walk; bell, clap when it hurries
  if (style !== 'band') for (let b = -intro; b < total; b++) {
    const k = ((b % 4) + 4) % 4;
    if (style === 'harp') { if (k < 2) play(bell, b, 0.07); else if (k === 2) play(clap, b, 0.13); }
    else play(k % 2 ? clap : bell, b, k % 2 ? 0.14 : 0.075);
  }

  lines.forEach((notes, li) => {
    const second = li >= 4;
    if (style === 'harp') {
      for (const q of notes) {
        H(q.step, q.beat, 0.5);
        // thumb answers an octave below between the tune's notes
        if (q.len >= 1) H(q.step - 5, q.beat + 0.5, 0.26);
        if (q.len >= 2) { H(q.step + 1, q.beat + 1, 0.2); H(q.step, q.beat + 1.25, 0.24); H(q.step - 3, q.beat + 1.5, 0.22); }
      }
      for (let b = 0; b < 16; b += 4) H(b % 8 ? 2 : 0, li * 16 + b, 0.34);
      if (second) winds(out, notes.map((q) => ({ at: T(q.beat), s: q.len * beat, f: freq(q.step, 1) })), 'flute', 0.1, r);
    } else if (style === 'bamboo') {
      const flute = second || li % 2 === 1;
      if (flute) winds(out, notes.map((q) => ({ at: T(q.beat), s: q.len * beat, f: freq(q.step) })), 'flute', 0.24, r);
      for (const q of notes) {
        const lev = flute ? 0.2 : 0.42;
        P(q.step, q.beat, lev);
        P(q.step - 5, q.beat, lev * 0.6);
        // long notes are rolled between two hammers
        for (let h = 0.5; h < q.len; h += 0.5) P(q.step + ((h * 2) % 2 ? -5 : pick(r, [0, 1, -1])), q.beat + h, lev * 0.6);
      }
      for (let b = 0; b < 16; b += 2) D(b % 4 ? 3 : 0, li * 16 + b, 0.26);
    } else if (style === 'drums') {
      // the hne leads and the drums chase it, thickest at the ends of lines
      winds(out, notes.map((q) => ({ at: T(q.beat), s: q.len * beat, f: freq(q.step) })), 'hne', 0.34, r);
      for (const q of notes) {
        D(q.step, q.beat, 0.4);
        for (let h = 0.5; h < q.len; h += 0.5) D(q.step + pick(r, [-1, -2, 1, 0]), q.beat + h, 0.24);
      }
      for (let b = 0; b < 16; b++) {
        const at = li * 16 + b;
        if (b % 4 === 0) G(b % 8 ? 3 : 0, at, 0.22);
        if (b % 2 === 1) play(once('cy', () => cymbal(r)), at, 0.07);
        if (b === 0 || b === 8 || b === 11 || b === 14) play(once('big', () => bigDrum(r)), at, 0.5);
        if (b >= 14) for (let h = 0; h < 4; h++) D(8 - h - (b - 14) * 3, at + h / 4, 0.26);
      }
    } else {
      // a town band from a cassette: guitar tune, organ, bass and a small kit
      const chords = [0, 3, 1, 0];
      for (const q of notes) play(once(`e${q.step}`, () => shape(string(freq(q.step, 1), 1.6, 0.3, 1.5, r), 1.4)), q.beat, second ? 0.2 : 0.3);
      if (second) winds(out, notes.map((q) => ({ at: T(q.beat), s: q.len * beat, f: freq(q.step, 1) })), 'organ', 0.17, r);
      for (let bar = 0; bar < 4; bar++) {
        const c = chords[(bar + (li % 4 === 2 ? 1 : 0)) % 4];
        const at = li * 16 + bar * 4;
        const bass = (step: number, b: number) => play(once(`b${step}`, () => filter(string(freq(step, -1), 1, 0.8, 1.2, r), 'low', 700)), at + b, 0.5);
        bass(c, 0); bass(c, 1.5); bass(c + 3, 2); bass(c + 2, 3.5);
        for (const b of [0.5, 1, 1.5, 2.5, 3, 3.5]) [0, 2, 4].forEach((s, i) => play(once(`s${c + s}`, () => string(freq(c + s), 0.5, 0.2, 0.5, r)), at + b + i * 0.02, 0.1));
        for (let h = 0; h < 8; h++) play(once('hat', () => toPeak(hit(0.09, 0.02, 'high', 6500, 0.8, r), 1)), at + h / 2, h % 2 ? 0.08 : 0.05);
        for (const b of [0, 2.5]) play(once('kick', () => toPeak(struck(0.3, [{ f: 55, a: 1, d: 0.09 }], r, 1.6, 0.025), 1)), at + b, 0.5);
        for (const b of [1, 3]) play(once('snare', () => toPeak(mix(hit(0.2, 0.05, 'high', 1500, 0.7, r), struck(0.15, [{ f: 190, a: 1, d: 0.04 }], r), 0, 0.6), 1)), at + b, 0.22);
      }
    }
  });

  // pick-up run in, and the last chord rolled out
  const lead = style === 'harp' ? H : style === 'drums' ? D : P;
  [0, 2, 3, 5, 7, 8].forEach((s, i) => lead(s, -2 + i / 3, 0.3));
  [0, 2, 3, 5, 7, 10].forEach((s, i) => lead(s, total + i * 0.18, 0.34));
  if (style === 'drums') { play(once('big', () => bigDrum(r)), total, 0.6); G(0, total, 0.4); }

  const wet = reverb(out, style === 'band' ? 0.12 : 0.22, 1.2);
  return toPeak(shape(toPeak(wet, 1), 1.5), 0.85);
}

/** Tuning past the stations: a second of hiss and whistle. */
export function renderTuning(): Float32Array {
  const r = rng(808);
  const a = filter(noise(0.55, r), 'band', 1900, 0.7);
  let ph = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / a.length;
    ph += TAU * (600 + 2600 * Math.abs(Math.sin(t * 5))) / SR;
    a[i] = (a[i] + Math.sin(ph) * 0.1) * Math.sin(Math.PI * t);
  }
  return toPeak(a, 0.6);
}
