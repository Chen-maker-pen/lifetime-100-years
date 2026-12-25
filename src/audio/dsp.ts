// Small signal-processing kit shared by the sound and music renderers.
// Plain arithmetic on Float32Arrays: no Web Audio, so it runs in a worker
// (or in Node, to write previews).

export const SR = 32000;
export const TAU = Math.PI * 2;

export type Rng = () => number;
export function rng(seed: number): Rng {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const seconds = (s: number) => new Float32Array(Math.max(1, Math.round(s * SR)));
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const pick = <T>(r: Rng, list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(r() * list.length))];

/** Mixes `src` into `out` from second `at`; `wrap` carries the tail round to the start, for loops. */
export function mix(out: Float32Array, src: Float32Array, at: number, gain = 1, wrap = false) {
  const o = Math.round(at * SR);
  const n = out.length;
  for (let i = 0; i < src.length; i++) {
    let k = o + i;
    if (wrap) k = ((k % n) + n) % n;
    else if (k >= n) break;
    if (k >= 0) out[k] += src[i] * gain;
  }
  return out;
}

export function peak(a: Float32Array) {
  let p = 0;
  for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > p) p = v; }
  return p;
}
export function rms(a: Float32Array) {
  let e = 0;
  for (let i = 0; i < a.length; i++) e += a[i] * a[i];
  return Math.sqrt(e / a.length);
}
export function gain(a: Float32Array, k: number) { for (let i = 0; i < a.length; i++) a[i] *= k; return a; }
export const toPeak = (a: Float32Array, p = 0.9) => gain(a, p / Math.max(1e-6, peak(a)));
/** Steady sounds are matched by loudness, then kept clear of clipping. */
export function toLoudness(a: Float32Array, level = 0.16) {
  gain(a, level / Math.max(1e-6, rms(a)));
  const p = peak(a);
  return p > 0.98 ? shape(a, 1) : a;
}
/** Soft clipping: loud peaks round off instead of cracking. */
export function shape(a: Float32Array, drive = 1.5) {
  const k = 1 / Math.tanh(Math.max(1, drive));
  for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * drive) * k * 0.95;
  return a;
}

export type FilterKind = 'low' | 'high' | 'band';
/** Second-order filter whose settings can move while it runs. */
export class Filter {
  private b0 = 0; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(private kind: FilterKind, f: number, q = 0.707) { this.set(f, q); }
  set(f: number, q = 0.707) {
    const w = TAU * clamp(f, 10, SR * 0.47) / SR;
    const c = Math.cos(w);
    const al = Math.sin(w) / (2 * q);
    const a0 = 1 + al;
    if (this.kind === 'band') { this.b0 = al / a0; this.b1 = 0; this.b2 = -al / a0; }
    else if (this.kind === 'low') { this.b1 = (1 - c) / a0; this.b0 = this.b2 = this.b1 / 2; }
    else { this.b1 = -(1 + c) / a0; this.b0 = this.b2 = -this.b1 / 2; }
    this.a1 = -2 * c / a0;
    this.a2 = (1 - al) / a0;
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x;
    this.y2 = this.y1; this.y1 = y;
    return y;
  }
}
/** `loop` runs the end of the sound through first, so a loop still joins up. */
export function filter(a: Float32Array, kind: FilterKind, f: number, q = 0.707, loop = false) {
  const k = new Filter(kind, f, q);
  if (loop) for (let i = Math.max(0, a.length - SR); i < a.length; i++) k.run(a[i]);
  for (let i = 0; i < a.length; i++) a[i] = k.run(a[i]);
  return a;
}

/** Makes a texture loop without a seam: its last `fade` seconds are blended over its start. */
export function seamless(a: Float32Array, fade = 0.5) {
  const f = Math.min(Math.round(fade * SR), a.length >> 1);
  const out = a.slice(0, a.length - f);
  for (let i = 0; i < f; i++) {
    const t = i / f * Math.PI / 2;
    out[i] = a[i] * Math.sin(t) + a[out.length + i] * Math.cos(t);
  }
  return out;
}

export function noise(s: number, r: Rng) {
  const a = seconds(s);
  for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1;
  return a;
}

/** Noise struck and dying away. */
export function hit(s: number, decay: number, kind: FilterKind, f: number, q: number, r: Rng) {
  const a = filter(noise(s, r), kind, f, q);
  const attack = 0.0015 * SR;
  for (let i = 0; i < a.length; i++) a[i] *= Math.min(1, i / attack) * Math.exp(-i / SR / decay);
  return a;
}

export interface Partial { f: number; a: number; d: number; }
/** Struck metal, wood or skin: a sum of dying partials. `bend` starts the pitch higher, falling in `bendT` s. */
export function struck(s: number, partials: Partial[], r: Rng, bend = 0, bendT = 0.03) {
  const a = seconds(s);
  for (const p of partials) {
    if (p.f > SR * 0.45) continue;
    let ph = r() * TAU;
    const w = TAU * p.f / SR;
    const k = Math.exp(-1 / (p.d * SR));
    const kb = Math.exp(-1 / (bendT * SR));
    let env = p.a;
    let b = bend;
    for (let i = 0; i < a.length && env > 1e-5; i++) {
      ph += w * (1 + b);
      a[i] += Math.sin(ph) * env;
      env *= k;
      b *= kb;
    }
  }
  const attack = Math.round(0.001 * SR);
  for (let i = 0; i < attack; i++) a[i] *= i / attack;
  const tail = Math.min(a.length, Math.round(0.02 * SR));
  for (let i = 0; i < tail; i++) a[a.length - 1 - i] *= i / tail;
  return a;
}

/** A small room or courtyard around a sound, `wet` 0..1. */
export function reverb(a: Float32Array, wet: number, size = 1, wrap = false) {
  const combs = [0.0297, 0.0371, 0.0411, 0.0437].map((t) => ({ buf: new Float32Array(Math.round(t * size * SR)), i: 0, low: 0 }));
  const alls = [0.005, 0.0017].map((t) => ({ buf: new Float32Array(Math.round(t * SR)), i: 0 }));
  const fb = 0.8;
  const passes = wrap ? 2 : 1;
  const out = new Float32Array(a.length);
  for (let p = 0; p < passes; p++) {
    for (let n = 0; n < a.length; n++) {
      let s = 0;
      for (const c of combs) {
        const y = c.buf[c.i];
        c.low += (y - c.low) * 0.55;
        c.buf[c.i] = a[n] + c.low * fb;
        if (++c.i === c.buf.length) c.i = 0;
        s += y;
      }
      for (const c of alls) {
        const y = c.buf[c.i];
        const v = s + y * 0.6;
        c.buf[c.i] = v;
        if (++c.i === c.buf.length) c.i = 0;
        s = y - v * 0.6;
      }
      out[n] = a[n] + s * wet * 0.3;
    }
  }
  return out;
}
