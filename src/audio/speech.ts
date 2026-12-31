// How a written line becomes spoken words: who speaks in which voice, which
// part of the text is said aloud, and the name of the recording that holds it.
// Pure text, no browser: the game (voices.ts) and the recording tool
// (tools/voices) both read this file, so they always agree.

/** The two recorded voices. Everyone is one of them, a little slower and deeper or quicker and lighter. */
export type Sex = 'm' | 'f';
export interface Cast { sex: Sex; rate: number; }

/** People known by what they do rather than by a name. */
const ROLES: [start: string, sex: Sex, rate: number][] = [
  ['ဆရာတော်', 'm', 0.86], ['စုန်းမကြီး', 'f', 0.8], ['မြမှိုင်း', 'f', 0.9], ['အဘွား', 'f', 0.85],
  ['ကိုယ်တိုင်', 'm', 1.05], ['ကားဆရာ', 'm', 0.95], ['လှေဆရာ', 'm', 0.92], ['ဆိုက်ကားဆရာ', 'm', 1.02], ['ခရီးသည်', 'm', 1],
  ['ဆန်ကုန်သည်', 'm', 0.96], ['ပျဉ်ဆိုင်', 'm', 0.98], ['သစ်ဆိုင်', 'm', 0.94], ['အိမ်နီးချင်း', 'm', 0.93],
  ['ဘိုဘို', 'm', 1.08], ['ချောစု', 'f', 1.04], ['ဖိုးလုံး', 'm', 0.98], ['သီဟ', 'm', 1.02], ['ရဲကြီး', 'm', 0.92],
  ['ရွာသူရွာသားများ', 'm', 0.95], ['ရွာသား', 'm', 1], ['လူငယ်', 'm', 1.08],
];
const BODIES: Record<string, [Sex, number]> = { man: ['m', 1.03], farmer: ['m', 0.95], woman: ['f', 1.03], auntie: ['f', 0.92] };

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
  if (n !== undefined && BODIES[body]) return { sex: BODIES[body][0], rate: BODIES[body][1] + (hash(who) % 9 - 4) / 100 };
  const name = who.split(' · ')[0].trim();
  const role = ROLES.find(([start]) => name.startsWith(start));
  if (role) return { sex: role[1], rate: role[2] };
  const own = (hash(name) % 7 - 3) / 100;
  if (/^ဦး/.test(name)) return { sex: 'm', rate: 0.93 + own };
  if (/^(ကို|မောင်)/.test(name)) return { sex: 'm', rate: 1.03 + own };
  if (/^ဒေါ်/.test(name)) return { sex: 'f', rate: 0.93 + own };
  // "မ" before a name, not a word that only begins with the letter
  if (/^မ[က-အဥဧ]/.test(name) && !/^မ[က-အ][်္]/.test(name)) return { sex: 'f', rate: 1.03 + own };
  return null;
}

const LETTER = /[က-ဪဿ]/;
/** Without the marks that are seen and not heard. */
const tidy = (s: string) => s.replace(/[“”‘’"·×+=≈—–/]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([၊…])/g, '$1').replace(/^[\s၊…]+|[\s၊…]+$/g, '');

/**
 * The sentences of a line that are said aloud. Where a line has speech marks
 * only what stands inside them is speech; the rest tells what is seen, as do
 * brackets. The player's own name has no recording and is passed over.
 */
export function spoken(my: string, player = ''): string[] {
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
  return text.replace(/\([^)]*\)/g, ' ').split(/[။?!\n]+/).map(tidy).filter((s) => LETTER.test(s));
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
