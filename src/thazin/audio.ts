import { audio } from '../audio';
import { type Around, Scape } from '../audio/scape';
import { thazinPlaces } from '../audio/thazin';
import { sky } from '../sky/state';
import { RIVER, riverCenter } from './farm/layout';
import type { LightName } from './lighting';
import type { Surface } from './terrain';

/**
 * Sounds of the player's own hands and feet, on top of the shared audio
 * system (src/audio). Footsteps fire on the exact frame a foot is planted,
 * the gate creak lasts exactly as long as the swing, and the latch knock
 * plays when the swing ends.
 */
export class Sound {
  private noiseBuffer?: AudioBuffer;
  private scape?: Scape;
  private strikes = 0;
  /** The hour heard outside; the farm sets it from its clock. */
  hour = 17.5;
  /** The rice mill at work, 0..1. */
  mill = 0;

  protected get ctx() { return audio.ctx; }
  protected get master() { return audio.close; }
  protected get noise() {
    if (!this.noiseBuffer) {
      const ctx = audio.ctx!;
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }

  /** Safari only allows audio after a user gesture. */
  unlock() { audio.unlock(); }
  toggleMute() { return audio.toggleMute(); }
  setMode(mode: LightName) { this.hour = mode === 'night' ? 22 : mode === 'sunset' ? 17.5 : 10; }

  /** Thazin Village in its own metres, heard from the player's place. */
  village(dt: number, a: Omit<Around, 'hour' | 'town'>) {
    if (!this.scape) {
      const places = thazinPlaces((x, z) => ({ x, z }));
      places.sources.push({ loop: 'river', x: 0, z: 0, nearest: (x, z) => ({ x: Math.min(x, riverCenter(z) + RIVER.half), z }) });
      this.scape = new Scape(places);
      this.strikes = sky.strikes;
    }
    this.scape.setLevel('mill', this.mill);
    audio.listen(dt, a.x, a.y, a.z, a.yaw, sky.sheltered * 0.8);
    this.scape.update(dt, { ...a, hour: sky.hour, town: 0, rain: sky.rain, wind: sky.wind, sheltered: sky.sheltered });
    if (sky.strikes !== this.strikes) { this.strikes = sky.strikes; this.scape.strike(sky.strikeAway); }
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
  moo() { audio.play('ox', null, { level: 0.8 }); }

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
    src.buffer = this.noise;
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
}
