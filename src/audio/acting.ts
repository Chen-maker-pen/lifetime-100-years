// What a body does while its owner speaks: when the mouth is open, and which
// gesture belongs to each sentence. The voices (voices.ts) say who is speaking;
// the bodies (thazin/avatar.ts, living/crowd.ts) look themselves up here by
// name. With the voices off people still talk with their hands, in time with
// how long the line would take to say. No browser in here.

/** `bow` is hands together before the chest, as in thanks or a greeting. */
export type Gesture = 'talk' | 'bow' | 'no' | 'yes' | 'beckon' | 'point' | 'ask' | 'laugh' | 'count' | 'spirited' | 'think' | 'sad' | 'self' | 'wave' | 'startle' | 'away' | 'stretch' | 'scratch';

export interface Sentence { say: string; /** How it ended: a question, a cry, or neither. */ mark: '?' | '!' | ''; }

const SIGNS: [RegExp, Gesture][] = [
  [/ဟား\s*ဟား|^ဟား$/, 'laugh'],
  [/မင်္ဂလာ|ကျေးဇူး|သာဓု|အမျှ|ကန်တော့/, 'bow'],
  [/စိတ်မကောင်း|ဝမ်းနည်း|တောင်းပန်|သေဆုံး|လွမ်း|မျက်ရည်/, 'sad'],
  [/^(လာ|ကြွ|ထိုင်|ဝင်|တက်ခဲ့)/, 'beckon'],
  [/(မဟုတ်|မရှိ|မရ)\S*$|^\S*မ\S+(ဘူး|နဲ့|နဲ့နော်)$|(ပါဘူး|တော့ဘူး|သေးဘူး)$/, 'no'],
  [/(လား|လဲ|လဲဟေ့|တုန်း|လားဟေ့)$/, 'ask'],
  [/ဟိုမှာ|ဟိုဘက်|ဒီဘက်|ဘက်က|ဘက်မှာ|အရှေ့|အနောက်|မြောက်|လမ်းမ|တောင်ပေါ်|ရှေ့မှာ/, 'point'],
  [/ကျပ်|Ks|[0-9၀-၉]/, 'count'],
  [/^(ဟုတ်|အေး|ကောင်း|ရတာပေါ့|ရပါတယ်|အင်း)/, 'yes'],
  [/^(ငါ|ကျွန်|ကိုယ်)/, 'self'],
  [/^…|စဉ်းစား|ထင်တယ်|နေဦး/, 'think'],
];
export function gestureFor(s: Sentence): Gesture {
  for (const [re, g] of SIGNS) if (re.test(s.say)) return g;
  return s.mark === '?' ? 'ask' : s.mark === '!' ? 'spirited' : 'talk';
}

/** One sentence as it is acted: from when, for how long, and the mouth if there is a recording. */
export interface Beat { at: number; long: number; gesture: Gesture; lips: Float32Array | null; }
interface Part { beats: Beat[]; end: number; }

/** Frames of the mouth a second (LIP in timbre.ts). */
const FRAMES = 30;
const parts = new Map<string, Part>();
export const clock = () => performance.now() / 1000;
/** The same person whatever follows the name: "ဦးဘလှ · U Ba Hla · farmer" is "ဦးဘလှ". */
export const keyOf = (who: string) => who.split(' · ')[0].trim();

/** Hands someone their part. The returned function takes it away again. */
export function perform(who: string, beats: Beat[]): () => void {
  if (!beats.length) return () => {};
  const key = keyOf(who);
  const last = beats[beats.length - 1];
  const part = { beats, end: last.at + last.long };
  parts.set(key, part);
  return () => { if (parts.get(key) === part) parts.delete(key); };
}
/** Their part without a recording: as long as it would take to say. */
export function mime(who: string, list: Sentence[]): () => void {
  let at = clock() + 0.1;
  return perform(who, list.map((s) => {
    const long = Math.min(6, 0.5 + s.say.length * 0.062);
    const beat: Beat = { at, long, gesture: gestureFor(s), lips: null };
    at += long + 0.3;
    return beat;
  }));
}

export interface Now { /** 0..1 */ open: number; gesture: Gesture; /** Seconds into the sentence, and how long it is. */ t: number; long: number; }
/** What someone is doing with their mouth and hands at this moment; null when they are silent. */
export function acting(key: string): Now | null {
  const part = parts.get(key);
  if (!part) return null;
  const now = clock();
  if (now > part.end + 0.1) { parts.delete(key); return null; }
  let on: Beat | null = null;
  for (const b of part.beats) if (now >= b.at) on = b;
  if (!on) return null;
  const t = now - on.at;
  if (t > on.long) return { open: 0, gesture: on.gesture, t, long: on.long };
  const open = on.lips ? on.lips[Math.min(on.lips.length - 1, Math.floor(t * FRAMES))] ?? 0
    : Math.max(0, Math.sin(t * 17) * 0.45 + Math.sin(t * 7.3 + 1) * 0.35 + 0.15) * Math.min(1, (on.long - t) * 6);
  return { open, gesture: on.gesture, t, long: on.long };
}
