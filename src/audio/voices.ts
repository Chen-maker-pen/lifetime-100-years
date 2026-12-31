import { audio, Voice, type Place } from './index';
import { clock, gestureFor, mime, perform, type Beat, type Sentence } from './acting';
import { castOf, clip, parts, sentences, type Cast } from './speech';

// People speaking aloud. Every line of theirs is recorded sentence by sentence
// in public/voices (made by tools/voices); this plays the ones a line needs, in
// the voice of whoever says it (each recording is reshaped to their own throat, see
// timbre.ts) and lets their body know (acting.ts). A line without a recording is simply not heard.
//
//   voices.say('ဦးဘလှ · U Ba Hla', text);     a conversation: one at a time, at the ear
//   voices.call('woman#12', text, () => at);   a word in passing, heard from where they stand

/** Breath between two sentences, and between the parts of one put together, in seconds. */
const BREATH = 0.28;
const JOIN = 0.02;
/** Decoded recordings kept at hand. */
const KEPT = 60;
const RANGE = 26;
const KEY = 'lifetime-voices';

interface Bit { file: string; after: number; /** The first of a sentence. */ opens: Sentence | null; }
/** A recording in someone's own voice, and how their mouth moves with it. */
interface Clip { buffer: AudioBuffer; lips: Float32Array; }
interface Playing { stop(): void; }

export class Voices {
  on = true;
  /** The name the player gave themselves: it is written in some lines and has no recording. */
  player = () => '';
  private have: Promise<Set<string>> | null = null;
  private kept = new Map<string, Promise<Clip>>();
  private worker: Worker | null = null;
  private shaping = new Map<number, (r: { y: Float32Array<ArrayBuffer>; mouth: Float32Array }) => void>();
  private jobs = 0;
  private still: (() => void) | null = null;
  private talk: Playing | null = null;
  private calls = 0;
  /** Counts conversations' lines, so one that was still loading knows it has been passed over. */
  private turn = 0;
  private busyTurn = 0;
  /** What was last asked for and what of it was missing, for automated checks. */
  readonly debug = { said: [] as { who: string; files: string[] }[], missed: [] as string[] };

  constructor() {
    try { this.on = localStorage.getItem(KEY) !== 'off'; } catch { /* private window */ }
  }

  /** Something said in a conversation is still being heard, or is about to be. */
  get speaking() { return this.busyTurn === this.turn && this.turn > 0; }

  /** Someone nearby is calling out. */
  get calling() { return this.calls > 0; }

  toggle() {
    this.on = !this.on;
    try { localStorage.setItem(KEY, this.on ? 'on' : 'off'); } catch { /* private window */ }
    if (!this.on) this.hush();
    return this.on;
  }

  /** The conversation is over, or has moved on. */
  hush() {
    this.turn++;
    this.talk?.stop();
    this.talk = null;
    this.still?.();
    this.still = null;
    audio.duck(1);
  }

  /** A line of a conversation; whatever was being said before it stops. `under` is how loud the world outside stays. */
  say(who: string, my: string, under = 0.45) {
    this.hush();
    const cast = castOf(who);
    // what the player only thinks or sees is not in speech marks
    if (!cast || (who.startsWith('ကိုယ်တိုင်') && !my.includes('“'))) return;
    const turn = this.turn;
    if (!this.on || audio.muted || !audio.ctx) { this.still = mime(who, sentences(my, this.player())); return; }
    this.busyTurn = turn;
    const over = () => { if (this.busyTurn === turn) this.busyTurn = 0; if (this.turn === turn) { this.talk = null; audio.duck(1); } };
    void this.perform(who, cast, my, null, () => this.turn === turn, over).then((p) => {
      if (!p) return;
      this.talk = p;
      audio.duck(under);
    }, over);
  }

  /** A few words from someone nearby. At most two at once, and none over a conversation. */
  call(who: string, my: string, at: () => Place | null) {
    const cast = castOf(who);
    const from = at();
    if (!cast || !from || this.speaking) return;
    if (!this.on || audio.muted || !audio.ctx || this.calls >= 2 || audio.bearing(from).d > RANGE) { mime(who, sentences(my, this.player())); return; }
    this.calls++;
    const over = () => { this.calls--; };
    // a cry that took long to load has missed its moment
    const asked = performance.now();
    void this.perform(who, cast, `“${my}”`, from, () => this.on && performance.now() - asked < 1500 && !this.speaking, over).catch(over);
  }

  private async perform(who: string, cast: Cast, my: string, at: Place | null, still: () => boolean, over: () => void): Promise<Playing | null> {
    const have = await (this.have ??= this.index());
    const bits: Bit[] = [];
    const list = sentences(my, this.player());
    for (const sentence of list) {
      const s = sentence.say;
      const whole = clip(cast.sex, s);
      const files = have.has(whole) ? [whole] : parts(s).map((w) => clip(cast.sex, w));
      if (!files.length || !files.every((f) => have.has(f))) { this.debug.missed.push(`${who}: ${s}`); continue; }
      files.forEach((file, i) => bits.push({ file, after: i < files.length - 1 ? JOIN : BREATH, opens: i ? null : sentence }));
    }
    this.debug.said.push({ who, files: bits.map((b) => b.file) });
    if (this.debug.said.length > 200) this.debug.said.shift();
    if (this.debug.missed.length > 200) this.debug.missed.shift();
    const clips = await Promise.all(bits.map((b) => this.load(b.file, cast)));
    if (!bits.length || !still()) {
      if (!bits.length && still()) { const done = mime(who, list); if (!at) this.still = done; }
      over();
      return null;
    }

    const ctx = audio.ctx!;
    const voice = new Voice(audio, at ? audio.outdoors! : audio.close!);
    voice.place(at, at ? audio.heard(at, { level: 0.9, range: RANGE, near: 4 }, RANGE) : 1, RANGE, 0);
    let t = ctx.currentTime + 0.06;
    const beats: Beat[] = [];
    const sources = clips.map(({ buffer, lips }, i) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(voice.input);
      src.start(t);
      const from = clock() + t - ctx.currentTime;
      const opens = bits[i].opens;
      beats.push({ at: from, long: buffer.duration, lips, gesture: opens ? gestureFor(opens) : beats[beats.length - 1].gesture });
      t += buffer.duration + bits[i].after;
      return src;
    });
    const rest = perform(who, beats);
    let ended = false;
    const end = () => { if (ended) return; ended = true; rest(); voice.drop(); over(); };
    sources[sources.length - 1].onended = end;
    return { stop() { if (ended) return; for (const s of sources) s.stop(); end(); } };
  }

  private async index() {
    const r = await fetch(`${import.meta.env.BASE_URL}voices/index.json`);
    if (!r.ok) { this.have = null; throw new Error(`voices ${r.status}`); }
    return new Set(await r.json() as string[]);
  }

  /** A recording in the voice of this person. */
  private load(file: string, cast: Cast) {
    const key = `${file}/${cast.seed}`;
    let b = this.kept.get(key);
    this.kept.delete(key);
    b ??= fetch(`${import.meta.env.BASE_URL}voices/${file}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(`voice ${file}: ${r.status}`); return r.arrayBuffer(); })
      .then((data) => new Promise<AudioBuffer>((ok, no) => { void audio.ctx!.decodeAudioData(data, ok, no); }))
      .then((raw) => this.shape(raw, cast));
    b.catch(() => this.kept.delete(key));
    this.kept.set(key, b);
    if (this.kept.size > KEPT) this.kept.delete(this.kept.keys().next().value!);
    return b;
  }

  private shape(raw: AudioBuffer, cast: Cast): Promise<Clip> {
    if (!this.worker) {
      this.worker = new Worker(new URL('./throat.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ id: number; y: Float32Array<ArrayBuffer>; mouth: Float32Array }>) => {
        this.shaping.get(e.data.id)?.(e.data);
        this.shaping.delete(e.data.id);
      };
    }
    const id = ++this.jobs;
    const x = raw.getChannelData(0).slice();
    return new Promise((ok) => {
      this.shaping.set(id, ({ y, mouth }) => {
        const buffer = audio.ctx!.createBuffer(1, y.length, raw.sampleRate);
        buffer.copyToChannel(y, 0);
        ok({ buffer, lips: mouth });
      });
      this.worker!.postMessage({ id, x, sr: raw.sampleRate, t: cast.timbre, seed: cast.seed }, [x.buffer]);
    });
  }
}

export const voices = new Voices();
