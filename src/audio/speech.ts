// How a written line becomes spoken words: who speaks in which voice, which
// part of the text is said aloud, and the name of the recording that holds it.
// Pure text, no browser: the game (voices.ts) and the recording tool
// (tools/voices) both read this file, so they always agree.

import { PLAIN, type Timbre } from './timbre';
import type { Sentence } from './acting';

/** The two recorded voices. Everyone starts from one of them and has a throat of their own (timbre.ts). */
export type Sex = 'm' | 'f';
export type Age = 'young' | 'grown' | 'old';
export interface Cast { sex: Sex; timbre: Timbre; seed: number; }

type Tuned = Partial<Timbre>;
/** The people met most, and those known by what they do rather than by a name: tuned one by one. */
const KNOWN: [start: string, sex: Sex, age: Age, own?: Tuned][] = [
  ['ဆရာတော်', 'm', 'old', { pitch: 0.78, throat: 0.88, pace: 0.84, lilt: 0.7, breath: 0.15, age: 0.45, edge: -0.4 }],
  ['စုန်းမကြီး', 'f', 'old', { pitch: 0.74, throat: 0.98, pace: 0.8, lilt: 1.5, breath: 0.45, age: 1, edge: 0.8 }],
  ['မြမှိုင်း', 'f', 'grown', { pitch: 0.9, throat: 0.95, pace: 0.86, lilt: 0.8, breath: 0.6, edge: -0.6 }],
  ['အဖိုးသက်ရှည်', 'm', 'old', { pitch: 1.1, throat: 0.97, pace: 0.96, lilt: 1.55, breath: 0.25, age: 0.95, edge: 0.3 }],
  ['ခင်လေး', 'f', 'old', { pitch: 1.0, throat: 0.99, pace: 0.92, lilt: 1.3, breath: 0.25, age: 0.7, edge: 0.2 }],
  // the four who do not believe a word of his ghost story
  ['ငတိုး', 'm', 'young', { pitch: 1.5, throat: 1.24, pace: 1.1, lilt: 1.5, edge: 0.3 }],
  ['ဖိုးခွား', 'm', 'young', { pitch: 1.42, throat: 1.28, pace: 0.96, lilt: 1.1, breath: 0.15 }],
  ['နီနီ', 'f', 'young', { pitch: 1.34, throat: 1.26, pace: 1.06, lilt: 1.4 }],
  ['မိစု', 'f', 'young', { pitch: 1.22, throat: 1.2, pace: 1.12, lilt: 0.95, edge: 0.4 }],
  ['အဘွား', 'f', 'old', { pitch: 0.86, throat: 0.96, pace: 0.82, lilt: 1.1, breath: 0.3, age: 0.9 }],
  ['ကိုယ်တိုင်', 'm', 'grown', { pitch: 1.08, throat: 1.02, pace: 1.04, lilt: 1.1 }],
  ['ကားဆရာ', 'm', 'grown', { pitch: 0.86, throat: 0.93, pace: 1.02, lilt: 0.85, edge: 0.6 }],
  ['လှေဆရာ', 'm', 'old', { pitch: 0.94, throat: 0.9, pace: 0.9, lilt: 1.2, age: 0.35, edge: 0.2 }],
  ['ဆိုက်ကားဆရာ', 'm', 'grown', { pitch: 1.16, throat: 0.98, pace: 1.1, lilt: 1.3, edge: 0.4 }],
  ['ခရီးသည်', 'm', 'old'], ['ဆန်ကုန်သည်', 'm', 'grown', { pitch: 0.98, throat: 0.83, pace: 1.1, lilt: 1.35, edge: 0.3 }],
  ['ပျဉ်ဆိုင်', 'm', 'grown'], ['သစ်ဆိုင်', 'm', 'old'], ['အိမ်နီးချင်း', 'm', 'old'],
  ['ဘိုဘို', 'm', 'young', { pitch: 1.24, throat: 1.05, pace: 1.13, lilt: 1.5, edge: 0.5 }],
  ['ချောစု', 'f', 'young', { pitch: 0.96, throat: 1.03, pace: 1.08, lilt: 0.8, edge: 0.5 }],
  ['ဖိုးလုံး', 'm', 'grown', { pitch: 0.92, throat: 0.84, pace: 0.92, lilt: 1.35, breath: 0.2, edge: -0.4 }],
  ['သီဟ', 'm', 'grown', { pitch: 1.03, throat: 0.97, pace: 0.94, lilt: 0.7, breath: 0.2, edge: -0.1 }],
  ['ရဲကြီး', 'm', 'grown', { pitch: 0.76, throat: 0.83, pace: 1, lilt: 0.75, edge: 0.3 }],
  ['ဦးစိန်ဝင်း', 'm', 'old', { pitch: 0.88, throat: 0.95, pace: 0.86, lilt: 0.85, breath: 0.25, age: 0.6 }],
  ['ဦးထွန်း', 'm', 'old', { pitch: 0.82, throat: 0.87, pace: 0.95, lilt: 1.1, age: 0.3, edge: 0.2 }],
  ['ဦးဘလှ', 'm', 'old', { pitch: 1.02, throat: 0.98, pace: 0.86, lilt: 1.25, breath: 0.2, age: 0.75 }],
  ['ဒေါ်မြင့်', 'f', 'old', { pitch: 0.88, throat: 0.91, pace: 1.02, lilt: 1.35, age: 0.25, edge: 0.3 }],
  ['ဒေါ်စိန်မြ', 'f', 'old', { pitch: 1.04, throat: 0.93, pace: 1.1, lilt: 1.6, edge: 0.8 }],
  ['ကိုကြီးမောင်', 'm', 'grown', { pitch: 0.84, throat: 0.84, pace: 0.88, lilt: 1.1, breath: 0.15, edge: -0.5 }],
  ['ကိုဖိုးထောင်', 'm', 'grown', { pitch: 1.14, throat: 0.95, pace: 1.08, lilt: 1.55, edge: 0.6 }],
  ['ဦးသာဒင်', 'm', 'old', { pitch: 0.8, throat: 0.93, pace: 0.82, lilt: 0.7, age: 0.55, breath: 0.1 }],
  ['ကိုထက်', 'm', 'grown', { pitch: 0.82, throat: 0.92, pace: 1.04, lilt: 0.8, breath: 0.2, edge: 0.4 }], ['မောင်ဖြိုး', 'm', 'young', { pitch: 1.29, throat: 1.1, pace: 1.06, lilt: 1.4 }],
  ['ဘိုးဘွားများ', 'm', 'old', { pitch: 0.84, throat: 0.92, pace: 0.84, lilt: 0.95, breath: 0.25, age: 0.75 }],
  ['ရွာသူရွာသားများ', 'm', 'grown'], ['ရွာသား', 'm', 'grown'], ['လူငယ်', 'm', 'young'],
];
const BODIES: Record<string, [Sex, Age]> = { man: ['m', 'grown'], farmer: ['m', 'old'], woman: ['f', 'young'], auntie: ['f', 'old'] };

/** Between which two values each age's voice lies. */
const SPREAD: Record<Sex, Record<Age, Record<'pitch' | 'throat' | 'pace' | 'age', [number, number]>>> = {
  m: {
    young: { pitch: [1.06, 1.3], throat: [0.98, 1.12], pace: [1, 1.14], age: [0, 0] },
    grown: { pitch: [0.8, 1.2], throat: [0.85, 1.07], pace: [0.93, 1.1], age: [0, 0.12] },
    old: { pitch: [0.76, 1.06], throat: [0.86, 1.01], pace: [0.83, 0.97], age: [0.2, 0.85] },
  },
  f: {
    young: { pitch: [0.94, 1.26], throat: [0.98, 1.13], pace: [0.98, 1.14], age: [0, 0] },
    grown: { pitch: [0.86, 1.14], throat: [0.92, 1.08], pace: [0.93, 1.08], age: [0, 0.12] },
    old: { pitch: [0.76, 1.04], throat: [0.87, 1.0], pace: [0.84, 1.0], age: [0.15, 0.8] },
  },
};

const hash = (s: string) => {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
};

/**
 * The voice of whoever a line is by: a name as the game shows it ("ဦးဘလှ · U
 * Ba Hla"), or a body and a number ("auntie#12") for people without one. The
 * same person always sounds the same. Null for things that do not speak.
 */
export function castOf(who: string): Cast | null {
  const [body, n] = who.split('#');
  if (n !== undefined && BODIES[body]) return someone(who, ...BODIES[body]);
  const name = who.split(' · ')[0].trim();
  const known = KNOWN.find(([start]) => name.startsWith(start));
  if (known) return someone(name, known[1], known[2], known[3]);
  if (/^ဦး/.test(name)) return someone(name, 'm', 'old');
  if (/^မောင်/.test(name)) return someone(name, 'm', 'young');
  if (/^ကို/.test(name)) return someone(name, 'm', 'grown');
  if (/^ဒေါ်/.test(name)) return someone(name, 'f', 'old');
  // "မ" before a name, not a word that only begins with the letter
  if (/^မ[က-အဥဧ]/.test(name) && !/^မ[က-အ][်္]/.test(name)) return someone(name, 'f', 'young');
  return null;
}

/** A throat drawn from the name, within what the age allows. */
function someone(name: string, sex: Sex, age: Age, own?: Tuned): Cast {
  const seed = hash(name) % 2147483647;
  if (own) return { sex, timbre: { ...PLAIN, ...own }, seed };
  const r = (k: number) => (hash(`${name}/${k}`) % 1000) / 999;
  const in2 = ([a, b]: [number, number], k: number) => a + (b - a) * r(k);
  const s = SPREAD[sex][age];
  // half of the people have some air in the voice, half a sharper or duller one
  return { sex, seed, timbre: { pitch: in2(s.pitch, 1), throat: in2(s.throat, 2), pace: in2(s.pace, 3), lilt: in2([0.75, 1.45], 4), breath: Math.max(0, r(5) - 0.5) * 0.7, age: in2(s.age, 6), edge: r(7) * 1.4 - 0.6 } };
}

const LETTER = /[က-ဪဿ]/;
/** Without the marks that are seen and not heard. */
const tidy = (s: string) => s.replace(/[“”‘’"·×+=≈—–/]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([၊…])/g, '$1').replace(/^[\s၊…]+|[\s၊…]+$/g, '');

/**
 * The sentences of a line that are said aloud. Where a line has speech marks
 * only what stands inside them is speech; the rest tells what is seen, as do
 * brackets. The player's own name has no recording and is passed over.
 */
export const spoken = (my: string, player = '') => sentences(my, player).map((s) => s.say);
export function sentences(my: string, player = ''): Sentence[] {
  let text = my;
  if (player) {
    const at = player.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`(^|[\\s“])${at}(?=[\\s။၊!…”]|$)`, 'g'), '$1');
  }
  if (text.includes('“')) {
    let depth = 0;
    let said = '';
    for (const ch of text) {
      if (ch === '“') depth++;
      else if (ch === '”') { depth = Math.max(0, depth - 1); if (!depth) said += '\n'; }
      else if (depth) said += ch;
    }
    text = said;
  }
  const bits = text.replace(/\([^)]*\)/g, ' ').split(/([။?!\n]+)/);
  const out: Sentence[] = [];
  for (let i = 0; i < bits.length; i += 2) {
    const say = tidy(bits[i]);
    const end = bits[i + 1] ?? '';
    if (LETTER.test(say)) out.push({ say, mark: end.includes('?') ? '?' : end.includes('!') ? '!' : '' });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Numbers. A price can be anything, so it is put together from its parts.

const DIGITS = ['', 'တစ်', 'နှစ်', 'သုံး', 'လေး', 'ငါး', 'ခြောက်', 'ခုနစ်', 'ရှစ်', 'ကိုး'];
const UNITS: [size: number, end: string, link: string][] = [
  [1e6, 'သန်း', 'သန်း'], [1e5, 'သိန်း', 'သိန်း'], [1e4, 'သောင်း', 'သောင်း'], [1e3, 'ထောင်', 'ထောင့်'], [100, 'ရာ', 'ရာ့'], [10, 'ဆယ်', 'ဆယ့်'],
];
const KYAT = 'ကျပ်';

export function numberWords(n: number, money = false): string[] {
  const out: string[] = [];
  let left = Math.round(n);
  if (left <= 0 || left >= 1e7) return left === 0 ? [`သုည${money ? KYAT : ''}`] : [];
  for (const [size, end, link] of UNITS) {
    const d = Math.floor(left / size);
    if (!d) continue;
    left -= d * size;
    out.push((size === 10 && d === 1 && left ? '' : DIGITS[d]) + (left ? link : end));
  }
  if (left) out.push(DIGITS[left]);
  if (money) out[out.length - 1] += KYAT;
  return out;
}
/** Every part a number can be made of, for the recording tool. */
export function numberParts(): string[] {
  const all = new Set<string>([`သုည`, `သုည${KYAT}`, 'နာရီ', 'မိနစ်']);
  for (const [size] of [...UNITS, [1] as const]) for (let d = 1; d < 10; d++) for (const rest of size > 1 ? [0, 1] : [0]) for (const money of [false, true]) {
    for (const w of numberWords(d * size + rest, money)) all.add(w);
  }
  return [...all];
}

const arabic = (s: string) => s.replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 0x1040));
const NUMBER = /([0-9၀-၉]{1,2}:[0-9၀-၉]{2}|[0-9၀-၉][0-9၀-၉,]*)(\s*(?:Ks|ကျပ်))?/;

/** A sentence that has no recording of its own, as the parts that do: words and numbers. */
export function parts(sentence: string): string[] {
  const out: string[] = [];
  let rest = sentence;
  for (let m = NUMBER.exec(rest); m; m = NUMBER.exec(rest)) {
    out.push(tidy(rest.slice(0, m.index)));
    const n = arabic(m[1]);
    if (n.includes(':')) {
      const [h, min] = n.split(':').map(Number);
      out.push(...numberWords(h), 'နာရီ', ...(min ? [...numberWords(min), 'မိနစ်'] : []));
    } else out.push(...numberWords(Number(n.replace(/,/g, '')), !!m[2]));
    rest = rest.slice(m.index + m[0].length);
  }
  out.push(tidy(rest));
  return out.filter((s) => LETTER.test(s));
}

/** The name of a recording. */
export const clip = (sex: Sex, words: string) => sex + hash(words).toString(36).padStart(11, '0');
