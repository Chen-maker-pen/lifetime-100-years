import type { LightName } from './lighting';
import type { Surface } from './terrain';

type Ctx = AudioContext;
declare global {
  interface Window { webkitAudioContext?: typeof AudioContext; }
}

/**
 * Small synthesised sound set. Footsteps fire on the exact frame a foot
 * is planted, the gate creak lasts exactly as long as the swing, and the
 * latch knock plays when the swing ends.
 */
export class Sound {
  protected ctx?: Ctx;
  protected master?: GainNode;
  protected noise?: AudioBuffer;
  private crickets?: GainNode;
  private wind?: GainNode;
  private birdTimer = 2;
  private mode: LightName = 'sunset';
  muted = false;

  /** Safari only allows audio after a user gesture. */
  unlock() {
    if (!this.ctx) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      const ctx = new Context();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(ctx.destination);
      const length = ctx.sampleRate * 2;
      this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.startAmbience();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  setMode(mode: LightName) {
    this.mode = mode;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.crickets?.gain.setTargetAtTime(mode === 'night' ? 0.035 : mode === 'sunset' ? 0.008 : 0, now, 1.2);
    this.wind?.gain.setTargetAtTime(mode === 'day' ? 0.05 : 0.035, now, 1.2);
  }

  update(dt: number) {
    if (!this.ctx || this.mode === 'night') return;
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 2.5 + Math.random() * 5;
      this.bird();
    }
  }

  step(kind: Surface, stairs: boolean, weight = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const pitch = 0.92 + Math.random() * 0.16;
    if (kind === 'wood') {
      this.tone(t, 92 * pitch, 62 * pitch, 0.13, 0.45 * weight, 'sine');
      this.tone(t, (stairs ? 260 : 210) * pitch, 180 * pitch, 0.08, (stairs ? 0.16 : 0.1) * weight, 'triangle');
      this.burst(t, 0.06, 'bandpass', 420 * pitch, 2, 0.22 * weight);
    } else if (kind === 'dirt') {
      this.burst(t, 0.1, 'bandpass', 1100 * pitch, 0.9, 0.32 * weight);
      this.burst(t + 0.03, 0.07, 'bandpass', 2200 * pitch, 1.2, 0.12 * weight);
    } else if (kind === 'grass') {
      this.burst(t, 0.15, 'highpass', 2600 * pitch, 0.7, 0.13 * weight);
    } else {
      this.burst(t, 0.22, 'lowpass', 1500 * pitch, 1.5, 0.3 * weight, 380);
      this.tone(t + 0.02, 520 * pitch, 1100 * pitch, 0.06, 0.04 * weight, 'sine');
    }
  }

  /** Creak over the whole swing; opening also starts with the latch lifting. */
  gate(duration: number, opening: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    if (opening) this.knock(t, 0.6);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const curve = new Float32Array(24);
    let f = 150;
    for (let i = 0; i < curve.length; i++) {
      f = Math.max(110, Math.min(240, f + (Math.random() - 0.45) * 40));
      curve[i] = f;
    }
    osc.frequency.setValueCurveAtTime(curve, t, duration);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 850;
    band.Q.value = 5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.09, t + duration * 0.15);
    gain.gain.setValueAtTime(0.09, t + duration * 0.75);
    gain.gain.linearRampToValueAtTime(0, t + duration);
    osc.connect(band).connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  /** Hollow bamboo knock when the gate reaches its stop. */
  gateStop() {
    if (this.ctx) this.knock(this.ctx.currentTime, 1);
  }

  chime() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 880, 880, 0.6, 0.08, 'sine');
    this.tone(t + 0.09, 1320, 1320, 0.7, 0.06, 'sine');
  }

  /** Seedlings pushed into wet mud. */
  squelch() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(t, 0.12, 'lowpass', 900, 2, 0.2, 260);
    this.tone(t + 0.02, 180, 90, 0.08, 0.05, 'sine');
  }

  /** Water poured from a pot: a long hiss that drops in pitch. */
  pour(duration: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < Math.round(duration / 0.25); i++) {
      this.burst(t + i * 0.25, 0.3, 'bandpass', 1400 - i * 60, 1.2, 0.16, 700);
    }
  }

  /** Filling a pot under the water: a hollow gulp. */
  gulp() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) this.tone(t + i * 0.22, 240 + i * 50, 420 + i * 60, 0.12, 0.06, 'sine');
    this.burst(t, 0.6, 'lowpass', 700, 1, 0.12, 300);
  }

  /** A sickle cutting through a handful of stalks. */
  swish() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(t, 0.14, 'highpass', 3200, 0.8, 0.16);
    this.burst(t + 0.05, 0.06, 'bandpass', 1800, 3, 0.1);
  }

  /** Single-cylinder diesel and huller running for a few seconds. */
  engine(duration: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const beats = Math.round(duration * 7);
    for (let i = 0; i < beats; i++) {
      const fade = Math.max(0.1, Math.min(1, i / 6, (beats - i) / 6));
      this.tone(t + i / 7, 70, 48, 0.11, 0.28 * fade, 'triangle');
      this.burst(t + i / 7, 0.08, 'lowpass', 500, 1, 0.12 * fade);
    }
    this.burst(t + 0.3, duration - 0.5, 'bandpass', 2600, 2, 0.05);
  }

  /** Kyat notes counted out. */
  coins() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 5; i++) this.burst(t + i * 0.09, 0.05, 'highpass', 3800, 0.7, 0.07);
    this.tone(t + 0.5, 988, 988, 0.4, 0.05, 'sine');
  }

  /** A heavy timber knock: a post set into its hole, or a board laid. */
  thud(weight = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 110, 60, 0.25, 0.45 * weight, 'sine');
    this.burst(t, 0.12, 'lowpass', 700, 1, 0.25 * weight);
  }

  // ---------------------------------------------------------------------
  // Chapter 2: village sounds

  private loops?: { river: GainNode; mill: GainNode; market: GainNode };

  /** 0..1 closeness to the river, the running mill and the market. */
  places(river: number, mill: number, market: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.loops) this.loops = this.startPlaceLoops();
    const now = ctx.currentTime;
    this.loops.river.gain.setTargetAtTime(0.11 * river * river, now, 0.4);
    this.loops.mill.gain.setTargetAtTime(0.3 * mill * mill, now, 0.3);
    this.loops.market.gain.setTargetAtTime(0.07 * market * market, now, 0.5);
  }

  private startPlaceLoops() {
    const ctx = this.ctx!;
    const noise = () => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise!;
      src.loop = true;
      src.start(0, Math.random());
      return src;
    };
    // river: broad hiss with a slow gurgle
    const river = ctx.createGain();
    river.gain.value = 0;
    const rf = ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.value = 650;
    rf.Q.value = 0.6;
    const gurgle = ctx.createOscillator();
    gurgle.frequency.value = 0.35;
    const gurgleDepth = ctx.createGain();
    gurgleDepth.gain.value = 260;
    gurgle.connect(gurgleDepth).connect(rf.frequency);
    gurgle.start();
    noise().connect(rf).connect(river).connect(this.master!);
    // mill: single-cylinder thump and the huller's rattle
    const mill = ctx.createGain();
    mill.gain.value = 0;
    const thump = ctx.createOscillator();
    thump.type = 'sawtooth';
    thump.frequency.value = 52;
    const tl = ctx.createBiquadFilter();
    tl.type = 'lowpass';
    tl.frequency.value = 260;
    const beat = ctx.createGain();
    beat.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 7;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.5;
    lfo.connect(lfoDepth).connect(beat.gain);
    thump.connect(tl).connect(beat).connect(mill);
    const rattle = ctx.createBiquadFilter();
    rattle.type = 'bandpass';
    rattle.frequency.value = 2600;
    rattle.Q.value = 1.5;
    const rattleGain = ctx.createGain();
    rattleGain.gain.value = 0.35;
    noise().connect(rattle).connect(rattleGain).connect(mill);
    mill.connect(this.master!);
    thump.start();
    lfo.start();
    // market: many voices far off, rising and falling
    const market = ctx.createGain();
    market.gain.value = 0;
    const voices = ctx.createBiquadFilter();
    voices.type = 'bandpass';
    voices.frequency.value = 900;
    voices.Q.value = 2.2;
    const am = ctx.createGain();
    am.gain.value = 0.6;
    for (const f of [2.7, 4.3, 6.1]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const d = ctx.createGain();
      d.gain.value = 0.18;
      o.connect(d).connect(am.gain);
      o.start();
    }
    noise().connect(voices).connect(am).connect(market).connect(this.master!);
    return { river, mill, market };
  }

  /** Rooster at first light. */
  rooster() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const parts: [number, number, number, number][] = [[0, 520, 700, 0.18], [0.2, 700, 880, 0.22], [0.45, 880, 620, 0.55]];
    for (const [d, f0, f1, len] of parts) {
      this.tone(t + d, f0, f1, len, 0.06, 'sawtooth');
      this.tone(t + d, f0 * 2, f1 * 2, len, 0.02, 'square');
    }
  }

  /** Brass neck bell of an ox; `level` falls off with distance. */
  bell(level = 1) {
    const ctx = this.ctx;
    if (!ctx || level < 0.02) return;
    const t = ctx.currentTime;
    const f = 1250 + Math.random() * 120;
    this.tone(t, f, f * 0.99, 0.5, 0.05 * level, 'sine');
    this.tone(t, f * 2.76, f * 2.7, 0.25, 0.018 * level, 'sine');
  }

  /** Wooden wheel on its axle: a dry, uneven creak. */
  creak(level = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const f = 170 + Math.random() * 60;
    this.tone(t, f, f * 1.35, 0.22, 0.05 * level, 'sawtooth');
    this.burst(t, 0.18, 'bandpass', 900, 6, 0.06 * level);
  }

  /** A low ox call. */
  moo() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 120, 150, 0.35, 0.12, 'sawtooth');
    this.tone(t + 0.3, 150, 105, 0.7, 0.1, 'sawtooth');
  }

  /** A nail driven into teak. */
  hammer() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 1400, 900, 0.06, 0.12, 'triangle');
    this.burst(t, 0.05, 'bandpass', 2600, 3, 0.15);
    this.tone(t, 160, 90, 0.1, 0.2, 'sine');
  }

  private knock(t: number, weight: number) {
    this.tone(t, 780, 640, 0.07, 0.22 * weight, 'triangle');
    this.tone(t + 0.055, 820, 700, 0.06, 0.15 * weight, 'triangle');
    this.burst(t, 0.03, 'bandpass', 1800, 2, 0.15 * weight);
  }

  private bird() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = 2200 + Math.random() * 1200;
    for (let i = 0; i < notes; i++) {
      this.tone(t + i * 0.13, base, base * 1.35, 0.08, 0.025, 'sine');
    }
  }

  protected tone(t: number, f0: number, f1: number, duration: number, level: number, type: OscillatorType) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master!);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  protected burst(t: number, duration: number, type: BiquadFilterType, frequency: number, q: number, level: number, sweepTo?: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, t);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + duration);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(t, Math.random() * 1.5);
    src.stop(t + duration + 0.02);
  }

  private startAmbience() {
    const ctx = this.ctx!;
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise!;
    wind.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 420;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    wind.connect(low).connect(this.wind).connect(this.master!);
    wind.start();

    const chirp = ctx.createOscillator();
    chirp.frequency.value = 4300;
    const pulse = ctx.createOscillator();
    pulse.type = 'square';
    pulse.frequency.value = 26;
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.value = 0.5;
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.9;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 0.5;
    const am = ctx.createGain();
    am.gain.value = 0.5;
    pulse.connect(pulseDepth).connect(am.gain);
    swell.connect(swellDepth).connect(am.gain);
    this.crickets = ctx.createGain();
    this.crickets.gain.value = 0;
    chirp.connect(am).connect(this.crickets).connect(this.master!);
    chirp.start();
    pulse.start();
    swell.start();
    this.setMode(this.mode);
  }
}
