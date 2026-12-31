import { ENGINE_INFO, LOOPS, ONCE, type LoopName, type OnceName, type SoundInfo } from './catalog';
import { SR } from './dsp';
import { Radio } from './radio';
import { engineRate, ENGINES, type EngineKind } from './sounds';

// The one audio system behind every page. Anything in the game can use it:
//
//   audio.play('horn.car', { x, y, z });                  once, at a place
//   const s = audio.loop('market', { x, y, z });          until s.stop()
//   const e = audio.engine('motorbike');                  e.set({ x, y, z, rpm, load })
//   const r = audio.radio.set({ x, y, z, station: 0 });   a radio standing somewhere
//
// Leave the place out and the sound is at the player's own ears. Everything
// can be called before the first click: browsers stay silent until then, and
// loops, engines and radios come in once sound is allowed.

declare global {
  interface Window { webkitAudioContext?: typeof AudioContext; }
}

export interface Place { x: number; y?: number; z: number; }
export interface PlayOptions { level?: number; rate?: number; /** Metres it carries. */ range?: number; /** Seconds from now. */ delay?: number; }
export interface LoopOptions extends Partial<Place> { level?: number; rate?: number; range?: number; }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Where a sound sits for the listener: loudness, left or right, and how much the air has dulled it. */
export class Voice {
  readonly input: BiquadFilterNode;
  private gain: GainNode;
  private pan: StereoPannerNode;
  constructor(private world: AudioWorld, out: AudioNode) {
    const ctx = world.ctx!;
    this.input = ctx.createBiquadFilter();
    this.input.type = 'lowpass';
    this.input.frequency.value = 18000;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.pan = ctx.createStereoPanner();
    this.input.connect(this.gain).connect(this.pan).connect(out);
  }
  /** `level` is the loudness at the ear, from AudioWorld.heard. */
  place(at: Place | null, level: number, range: number, ease: number) {
    const now = this.world.ctx!.currentTime;
    const h = at ? this.world.bearing(at) : { d: 0, pan: 0 };
    const cut = 700 + 17300 * Math.exp(-3 * h.d / range);
    if (ease === 0) {
      this.gain.gain.value = level;
      this.pan.pan.value = h.pan;
      this.input.frequency.value = cut;
      return;
    }
    this.gain.gain.setTargetAtTime(level, now, ease);
    this.pan.pan.setTargetAtTime(h.pan, now, ease);
    this.input.frequency.setTargetAtTime(cut, now, ease);
  }
  drop() { this.pan.disconnect(); }
}

/** Something that goes on sounding. It costs nothing while it is out of earshot. */
abstract class Running {
  at: Place | null;
  level: number;
  range: number;
  protected voice: Voice | null = null;
  private quiet = 0;
  private lastD: number | null = null;
  protected doppler = 1;
  stopped = false;
  constructor(protected world: AudioWorld, protected info: SoundInfo, o: LoopOptions) {
    this.at = o.x !== undefined && o.z !== undefined ? { x: o.x, y: o.y, z: o.z } : null;
    this.level = o.level ?? 1;
    this.range = o.range ?? info.range;
  }
  protected move(o: LoopOptions) {
    if (o.x !== undefined && o.z !== undefined) this.at = { x: o.x, y: o.y ?? this.at?.y, z: o.z };
    if (o.level !== undefined) this.level = o.level;
    if (o.range !== undefined) this.range = o.range;
  }
  heard() { return this.stopped ? 0 : this.level * this.world.heard(this.at, this.info, this.range); }
  /** Follows the listener; `allowed` is false for sounds beyond the busiest few. */
  tick(dt: number, allowed = true) {
    const g = allowed ? this.heard() : 0;
    if (g > 0.002 && !this.voice && this.ready()) {
      this.voice = new Voice(this.world, this.world.outdoors!);
      this.start(this.voice.input);
    }
    if (!this.voice) return;
    // pitch rises as something comes and falls as it goes
    const d = this.at ? this.world.bearing(this.at).d : 0;
    const v = this.lastD === null || dt <= 0 ? 0 : (d - this.lastD) / dt;
    this.lastD = d;
    const want = Math.abs(v) > 70 ? 1 : clamp(343 / (343 + v), 0.8, 1.25);
    this.doppler += (want - this.doppler) * Math.min(1, dt * 8);
    this.voice.place(this.at, g, this.range, 0.12);
    this.run();
    this.quiet = g > 0.002 ? 0 : this.quiet + dt;
    if (this.quiet > 0.8) {
      this.end();
      this.voice.drop();
      this.voice = null;
      this.lastD = null;
      this.quiet = 0;
    }
  }
  /** Fades out; the handle is finished with. */
  stop() { this.stopped = true; }
  get idle() { return this.stopped && !this.voice; }
  get sounding() { return !!this.voice; }
  protected abstract ready(): boolean;
  protected abstract start(out: AudioNode): void;
  protected abstract run(): void;
  protected abstract end(): void;
}

export class Loop extends Running {
  private src: AudioBufferSourceNode | null = null;
  private rate: number;
  constructor(world: AudioWorld, readonly name: LoopName, o: LoopOptions) {
    super(world, LOOPS[name], o);
    this.rate = o.rate ?? 1;
  }
  set(o: LoopOptions) { this.move(o); if (o.rate !== undefined) this.rate = o.rate; return this; }
  protected ready() { return !!this.world.buffer(this.name); }
  protected start(out: AudioNode) { this.src = this.world.looped(this.world.buffer(this.name)!, out); }
  protected run() { this.src!.playbackRate.setTargetAtTime(this.rate * this.doppler, this.world.ctx!.currentTime, 0.1); }
  protected end() { this.src!.stop(); this.src = null; }
}

export interface EngineState extends LoopOptions {
  /** 0 ticking over, 1 flat out. */
  rpm?: number;
  /** 0 coasting, 1 pulling hard. */
  load?: number;
}
export class Engine extends Running {
  private rpm = 0;
  private load = 0.3;
  private parts: { src: AudioBufferSourceNode; gain: GainNode }[] = [];
  private tone: BiquadFilterNode | null = null;
  constructor(world: AudioWorld, readonly kind: EngineKind, o: EngineState) {
    super(world, ENGINE_INFO[kind], o);
    this.set(o);
  }
  set(o: EngineState) {
    this.move(o);
    if (o.rpm !== undefined) this.rpm = clamp(o.rpm, 0, 1.1);
    if (o.load !== undefined) this.load = clamp(o.load, 0, 1);
    return this;
  }
  protected ready() {
    const slow = this.world.buffer(`engine.${this.kind}.slow`);
    return !!this.world.buffer(`engine.${this.kind}.fast`) && !!slow;
  }
  protected start(out: AudioNode) {
    const ctx = this.world.ctx!;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 2000;
    this.tone.connect(out);
    this.parts = ['slow', 'fast'].map((k) => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.tone!);
      return { src: this.world.looped(this.world.buffer(`engine.${this.kind}.${k}`)!, gain), gain };
    });
  }
  protected run() {
    const now = this.world.ctx!.currentTime;
    const e = ENGINES[this.kind];
    const bangs = (e.idle + (e.top - e.idle) * this.rpm) * this.doppler;
    // two recordings, blended so neither is ever stretched far
    const k = clamp((this.rpm - 0.12) / 0.3, 0, 1);
    const loud = 0.5 + 0.28 * this.rpm + 0.35 * this.load;
    this.parts.forEach((p, i) => {
      p.src.playbackRate.setTargetAtTime(bangs / engineRate(this.kind, i === 1), now, 0.05);
      p.gain.gain.setTargetAtTime(loud * Math.cos((i ? 1 - k : k) * Math.PI / 2), now, 0.06);
    });
    this.tone!.frequency.setTargetAtTime(900 + 3200 * this.load + 2600 * this.rpm, now, 0.08);
  }
  protected end() { for (const p of this.parts) p.src.stop(); this.parts = []; this.tone = null; }
}

/** Made ahead of time, so the first horn or bell is not late. */
const FIRST: string[] = ['engine.motorbike.slow', 'engine.motorbike.fast', 'horn.motorbike', 'horn.car', 'bell.temple', 'bell.bicycle', 'dog', 'tuning'];
const MOST_ENGINES = 7;

export class AudioWorld {
  ctx?: AudioContext;
  /** Sounds at the player's hands and feet, and of the interface. */
  close?: GainNode;
  /** The world around, dulled while the player is under a roof. */
  outdoors?: BiquadFilterNode;
  private master?: GainNode;
  /** The world outside again, turned down while someone is talking to the player. */
  private under?: GainNode;
  private loops: Loop[] = [];
  private engines: Engine[] = [];
  private shots: { voice: Voice; at: Place; info: SoundInfo; level: number; range: number }[] = [];
  private buffers = new Map<string, AudioBuffer>();
  private asked = new Map<string, ((b: AudioBuffer) => void)[]>();
  private worker: Worker | null = null;
  private ear = { x: 0, y: 0, z: 0, yaw: 0 };
  private roof = 0;
  readonly radio = new Radio(this);
  muted = false;

  /** Browsers only allow sound after a click, tap or key press. */
  unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      const ctx = this.ctx = new Context();
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -12;
      limit.ratio.value = 6;
      limit.attack.value = 0.004;
      limit.release.value = 0.2;
      limit.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(limit);
      this.close = ctx.createGain();
      this.close.connect(this.master);
      this.outdoors = ctx.createBiquadFilter();
      this.outdoors.type = 'lowpass';
      this.outdoors.frequency.value = 20000;
      this.under = ctx.createGain();
      this.outdoors.connect(this.under).connect(this.master);
      for (const n of FIRST) this.buffer(n);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  /** Turns the world outside down to this share, so that a conversation can be heard over the street. */
  duck(to: number) { this.under?.gain.setTargetAtTime(to, this.ctx!.currentTime, to < 1 ? 0.12 : 0.5); }

  /** Once a frame: where the player's ears are, which way the camera looks (0 is -z), and how far indoors (0..1). */
  listen(dt: number, x: number, y: number, z: number, yaw: number, roof = 0) {
    this.ear.x = x; this.ear.y = y; this.ear.z = z; this.ear.yaw = yaw;
    if (!this.ctx) {
      this.loops = this.loops.filter((l) => !l.stopped);
      this.engines = this.engines.filter((e) => !e.stopped);
      return;
    }
    this.roof += (roof - this.roof) * Math.min(1, dt * 4);
    this.outdoors!.frequency.setTargetAtTime(20000 * Math.pow(0.075, this.roof), this.ctx.currentTime, 0.1);
    for (const l of this.loops) l.tick(dt);
    this.loops = this.loops.filter((l) => !l.idle);
    const loud = this.engines.map((e) => [e, e.heard()] as const).sort((a, b) => b[1] - a[1]);
    loud.forEach(([e], i) => e.tick(dt, i < MOST_ENGINES));
    this.engines = this.engines.filter((e) => !e.idle);
    for (const s of this.shots) s.voice.place(s.at, s.level * this.heard(s.at, s.info, s.range), s.range, 0.1);
    this.radio.tick(dt);
  }

  play(name: OnceName, at: Place | null = null, o: PlayOptions = {}) {
    if (!this.ctx) return;
    const info: SoundInfo = ONCE[name];
    const range = o.range ?? info.range;
    const level = info.level * (o.level ?? 1);
    if (at && this.bearing(at).d >= range) return;
    const due = this.ctx.currentTime + (o.delay ?? 0);
    const take = Math.floor(Math.random() * (info.takes ?? 1));
    this.fetch(this.key(name, take), (buffer) => {
      const ctx = this.ctx!;
      // a sound that took too long to make has missed its moment
      if (ctx.currentTime > due + 0.6) return;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = (o.rate ?? 1) * (0.97 + Math.random() * 0.06);
      const voice = new Voice(this, at ? this.outdoors! : this.close!);
      const near = { ...info, level: 1 };
      voice.place(at, level * this.heard(at, near, range), range, 0);
      src.connect(voice.input);
      const shot = at ? { voice, at: { ...at }, info: near, level, range } : null;
      if (shot) this.shots.push(shot);
      src.onended = () => { voice.drop(); if (shot) this.shots.splice(this.shots.indexOf(shot), 1); };
      src.start(Math.max(ctx.currentTime, due));
    });
  }

  loop(name: LoopName, o: LoopOptions = {}) {
    const l = new Loop(this, name, o);
    this.loops.push(l);
    return l;
  }

  engine(kind: EngineKind, o: EngineState = {}) {
    const e = new Engine(this, kind, o);
    this.engines.push(e);
    return e;
  }

  // -----------------------------------------------------------------------

  /** How far off a place is, and how far to the left (-1) or right (1). */
  bearing(at: Place) {
    const dx = at.x - this.ear.x;
    const dz = at.z - this.ear.z;
    const d = Math.hypot(dx, (at.y ?? this.ear.y) - this.ear.y, dz);
    const side = dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw);
    return { d, pan: side / Math.max(d, 4) * 0.8 };
  }

  /** Loudness at the ear, 0 beyond its range. */
  heard(at: Place | null, info: SoundInfo, range: number) {
    if (!at) return info.level;
    const d = this.bearing(at).d;
    if (d >= range) return 0;
    // what carries farther is also louder close by
    const near = (info.near ?? 4) * range / info.range;
    return info.level * near / (near + Math.max(0, d - near)) * clamp((range - d) / (range * 0.35), 0, 1);
  }

  looped(buffer: AudioBuffer, out: AudioNode) {
    const src = this.ctx!.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(out);
    src.start(0, Math.random() * buffer.duration);
    return src;
  }

  /** The finished sound, or null while it is still being made. */
  buffer(name: string): AudioBuffer | null {
    const key = this.key(name, 0);
    const b = this.buffers.get(key);
    if (!b && this.ctx && !this.asked.has(key)) this.fetch(key, () => {});
    return b ?? null;
  }
  forget(name: string) { this.buffers.delete(this.key(name, 0)); }

  private key(name: string, take: number) { return `${name}#${take}`; }

  private fetch(key: string, then: (b: AudioBuffer) => void) {
    const b = this.buffers.get(key);
    if (b) { then(b); return; }
    const waiting = this.asked.get(key);
    if (waiting) { waiting.push(then); return; }
    this.asked.set(key, [then]);
    const [name, take] = key.split('#');
    if ((ONCE as Record<string, SoundInfo>)[name]?.file) {
      fetch(`${import.meta.env.BASE_URL}sounds/${name}-${take}.mp3`)
        .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
        .then((data) => new Promise<AudioBuffer>((ok, no) => { void this.ctx!.decodeAudioData(data, ok, no); }))
        .then((made) => this.arrived(key, made))
        .catch((err) => console.warn(`Sound ${key} could not be loaded`, err));
      return;
    }
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ key: string; data: Float32Array<ArrayBuffer> }>) => {
        const made = this.ctx!.createBuffer(1, e.data.data.length, SR);
        made.copyToChannel(e.data.data, 0);
        this.arrived(e.data.key, made);
      };
      this.worker.onerror = (e) => console.warn('A sound could not be made', e.message);
    }
    this.worker.postMessage({ key, name, v: Number(take) });
  }

  private arrived(key: string, b: AudioBuffer) {
    this.buffers.set(key, b);
    const waiting = this.asked.get(key) ?? [];
    this.asked.delete(key);
    for (const f of waiting) f(b);
  }

  /** For automated checks. */
  get debug() {
    return {
      state: this.ctx?.state ?? 'locked',
      made: [...this.buffers.keys()], pending: [...this.asked.keys()],
      loops: this.loops.filter((l) => l.sounding).map((l) => ({ name: l.name, heard: l.heard() })),
      engines: this.engines.filter((e) => e.sounding).map((e) => ({ kind: e.kind, heard: e.heard() })),
      shots: this.shots.length, radio: this.radio.playing,
    };
  }
  /** Loudness of everything together, measured now: attach once, read often. */
  meter() {
    const a = this.ctx!.createAnalyser();
    a.fftSize = 8192;
    this.master!.connect(a);
    const d = new Float32Array(a.fftSize);
    return () => { a.getFloatTimeDomainData(d); return { rms: Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), peak: d.reduce((m, v) => Math.max(m, Math.abs(v)), 0) }; };
  }
}

export const audio = new AudioWorld();
