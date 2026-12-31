// One recording, many throats. A recorded sentence is taken apart into single
// beats of the vocal cords and put together again (pitch-synchronous overlap
// and add): closer together for a higher voice, each beat stretched for a
// bigger head and throat, more or fewer of them for a slower or quicker
// tongue. The tones of the words keep their shape, so it is still the same
// sentence. Pure arithmetic, no browser: it runs in a worker (throat.ts).

export interface Timbre {
  /** Height of the voice; 1 as recorded. */
  pitch: number;
  /** Size of the throat, heard as age and build: under 1 bigger and darker, over 1 smaller and brighter. */
  throat: number;
  /** Words to the minute; 1 as recorded. */
  pace: number;
  /** How far the voice rises and falls about its middle; 1 as recorded, less is flat, more is lively. */
  lilt: number;
  /** 0..1: air in the voice. */
  breath: number;
  /** 0..1: the shake and creak of age. */
  age: number;
  /** -1 dull .. 1 sharp. */
  edge: number;
}
export const PLAIN: Timbre = { pitch: 1, throat: 1, pace: 1, lilt: 1, breath: 0, age: 0, edge: 0 };

const HOP = 0.01;
/** Between beats where there are none: s and sh, and the closed lips before a p. */
const HISS = 0.006;

/** The beat length every HOP seconds, in seconds; 0 where the cords are still. */
export function beats(x: Float32Array, sr: number): Float32Array {
  // a coarse copy is enough to find the pitch
  const k = Math.max(1, Math.round(sr / 8000));
  const rate = sr / k;
  const low = new Float32Array(Math.floor(x.length / k));
  for (let i = 0; i < low.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; low[i] = s / k; }
  const W = Math.round(rate * 0.032);
  const from = Math.floor(rate / 420);
  const to = Math.ceil(rate / 70);
  const n = Math.max(1, Math.floor(x.length / sr / HOP));
  const out = new Float32Array(n);
  let loud = 0;
  for (const v of low) loud = Math.max(loud, Math.abs(v));
  const score = new Float32Array(to + 2);
  for (let f = 0; f < n; f++) {
    const at = Math.round(f * HOP * rate - W / 2 - to / 2);
    if (at < 0 || at + W + to + 1 >= low.length) continue;
    let e0 = 0;
    for (let i = 0; i < W; i++) e0 += low[at + i] ** 2;
    if (Math.sqrt(e0 / W) < loud * 0.02) continue;
    let top = 0;
    for (let lag = from; lag <= to; lag++) {
      let c = 0, e = 0;
      for (let i = 0; i < W; i++) { const b = low[at + i + lag]; c += low[at + i] * b; e += b * b; }
      score[lag] = c / Math.sqrt(e0 * e + 1e-12);
      if (score[lag] > top) top = score[lag];
    }
    if (top < 0.55) continue;
    // the first peak nearly as good as the best, or a voice would drop an octave
    for (let lag = from + 1; lag < to; lag++) {
      if (score[lag] > top * 0.88 && score[lag] >= score[lag - 1] && score[lag] >= score[lag + 1]) {
        const a = score[lag - 1], b = score[lag], c = score[lag + 1];
        out[f] = (lag + (a - c) / (2 * (a - 2 * b + c) || 1)) / rate;
        break;
      }
    }
  }
  // lone slips are put right from their neighbours
  const even = out.slice();
  for (let f = 2; f < n - 2; f++) {
    if (!out[f]) continue;
    const near = [out[f - 2], out[f - 1], out[f], out[f + 1], out[f + 2]].filter((v) => v).sort((a, b) => a - b);
    even[f] = near[near.length >> 1];
  }
  return even;
}

export function revoice(x: Float32Array, sr: number, t: Timbre, seed = 1): Float32Array<ArrayBuffer> {
  const beat = beats(x, sr);
  const at = (s: number) => beat[Math.max(0, Math.min(beat.length - 1, Math.round(s / HOP)))];
  const known = [...beat].filter((v) => v).sort((a, b) => a - b);
  const middle = known.length ? known[known.length >> 1] : 0.007;
  const end = x.length / sr;

  // where each beat falls: on the strongest point of every wave
  const marks: number[] = [];
  const spans: number[] = [];
  let up = 0, down = 0;
  for (const v of x) { up = Math.max(up, v); down = Math.max(down, -v); }
  const sign = up >= down ? 1 : -1;
  for (let s = 0; s < end;) {
    const T = at(s);
    if (!T) { marks.push(s); spans.push(0); s += HISS; continue; }
    const fresh = !spans.length || !spans[spans.length - 1];
    const a = Math.max(0, Math.round((s - T * (fresh ? 0.5 : 0.18)) * sr));
    const b = Math.min(x.length - 1, Math.round((s + T * (fresh ? 0.5 : 0.18)) * sr));
    let best = a;
    for (let i = a; i <= b; i++) if (x[i] * sign > x[best] * sign) best = i;
    const m = Math.max(best / sr, marks.length ? marks[marks.length - 1] + 0.001 : 0);
    marks.push(m);
    spans.push(T);
    s = m + T;
  }

  let state = seed >>> 0 || 1;
  const rnd = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const phase = rnd() * 6.28;
  const n = Math.ceil(x.length / t.pace) + Math.round(sr * 0.02);
  const out = new Float32Array(n);
  const weight = new Float32Array(n);
  let j = 0;
  for (let s = 0; s < end / t.pace;) {
    const want = s * t.pace;
    while (j < marks.length - 1 && Math.abs(marks[j + 1] - want) <= Math.abs(marks[j] - want)) j++;
    const T = spans[j];
    let step = HISS;
    let half = HISS * 1.4;
    if (T) {
      const shake = 1 + t.age * (0.035 * Math.sin(s * 33 + phase) + 0.05 * (rnd() - 0.5));
      step = middle * (T / middle) ** t.lilt / t.pitch * shake;
      half = T / t.throat;
    }
    const c = marks[j] * sr;
    const H = half * sr;
    const o = s * sr;
    // each beat a little stronger or weaker with age
    const g = T ? 1 - t.age * 0.25 * rnd() : 1;
    for (let i = Math.max(0, Math.ceil(o - H)); i < Math.min(n, o + H); i++) {
      const u = (i - o) / H;
      const w = 0.5 + 0.5 * Math.cos(Math.PI * u);
      const p = c + (i - o) * t.throat;
      const q = Math.floor(p);
      if (q < 0 || q + 1 >= x.length) continue;
      out[i] += (x[q] + (x[q + 1] - x[q]) * (p - q)) * w * g;
      weight[i] += w;
    }
    s += step;
  }
  for (let i = 0; i < n; i++) out[i] /= Math.max(weight[i], 0.55);

  // edge and air
  let was = 0, slow = 0, hush = 0, dull = 0, loud0 = 0, loud1 = 0;
  const k = 1 - Math.exp(-2 * Math.PI * 1800 / sr);
  const kh = 1 - Math.exp(-2 * Math.PI * 2500 / sr);
  const ke = 1 - Math.exp(-1 / (0.012 * sr));
  for (let i = 0; i < n; i++) {
    loud0 += x[Math.min(x.length - 1, Math.floor(i * t.pace))] ** 2;
    slow += (out[i] - slow) * k;
    const high = out[i] - slow;
    let v = slow * (1 - 0.15 * t.edge) + high * (1 + 0.7 * t.edge);
    was += (Math.abs(v) - was) * ke;
    if (t.breath) {
      dull += ((rnd() * 2 - 1) - dull) * kh;
      hush = (rnd() * 2 - 1) - dull;
      v = v * (1 - t.breath * 0.2) + hush * was * t.breath * 0.55;
    }
    out[i] = v;
    loud1 += v * v;
  }
  // as loud as it was, and never past full
  let gain = Math.sqrt(loud0 / Math.max(loud1, 1e-9));
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  gain = Math.min(gain, 0.97 / Math.max(top, 1e-6));
  for (let i = 0; i < n; i++) out[i] *= gain;
  return out;
}

/** How open the mouth is, 0..1, every LIP seconds. */
export const LIP = 1 / 30;
export function lips(x: Float32Array, sr: number): Float32Array {
  const step = Math.round(sr * LIP);
  const out = new Float32Array(Math.ceil(x.length / step));
  let top = 1e-4;
  for (let f = 0; f < out.length; f++) {
    let s = 0;
    const b = Math.min(x.length, (f + 1) * step);
    for (let i = f * step; i < b; i++) s += x[i] * x[i];
    out[f] = Math.sqrt(s / step);
    top = Math.max(top, out[f]);
  }
  for (let f = 0; f < out.length; f++) out[f] = Math.min(1, Math.max(0, out[f] / top - 0.06) * 1.25);
  return out;
}
