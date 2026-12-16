import { Sound } from '../thazin/audio';

// Chapter 3 sounds on top of the village set: the bus engine and its tyres,
// the bus radio, the ferry's long-tail engine and the water on its hull,
// town traffic, a trishaw bell, a horn and the ghat bell.

export class TripSound extends Sound {
  private bus?: { engine: OscillatorNode; sub: OscillatorNode; gain: GainNode; road: GainNode; filter: BiquadFilterNode };
  private boat?: { gain: GainNode; lfo: OscillatorNode; osc: OscillatorNode; water: GainNode };
  private traffic?: GainNode;
  private radio?: { gain: GainNode; timer: number; step: number };
  private radioOn = false;

  private loop() {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    src.loop = true;
    src.start(0, Math.random());
    return src;
  }

  /** level 0..1 (how close / how loud), rpm 0..1 (idle to pulling). */
  busEngine(level: number, rpm: number, roadSpeed: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.bus) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400;
      const engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      const sub = ctx.createOscillator();
      sub.type = 'square';
      const subGain = ctx.createGain();
      subGain.gain.value = 0.4;
      engine.connect(filter);
      sub.connect(subGain).connect(filter);
      filter.connect(gain).connect(this.master!);
      engine.start();
      sub.start();
      const road = ctx.createGain();
      road.gain.value = 0;
      const rf = ctx.createBiquadFilter();
      rf.type = 'lowpass';
      rf.frequency.value = 700;
      this.loop().connect(rf).connect(road).connect(this.master!);
      this.bus = { engine, sub, gain, road, filter };
    }
    const now = ctx.currentTime;
    const f = 38 + rpm * 46;
    this.bus.engine.frequency.setTargetAtTime(f, now, 0.2);
    this.bus.sub.frequency.setTargetAtTime(f / 2, now, 0.2);
    this.bus.filter.frequency.setTargetAtTime(260 + rpm * 520, now, 0.2);
    this.bus.gain.gain.setTargetAtTime(0.16 * level, now, 0.25);
    this.bus.road.gain.setTargetAtTime(0.06 * level * Math.min(1, roadSpeed / 10), now, 0.3);
  }

  /** The ferry's engine and the water slapping on the hull. */
  ferry(level: number, running: boolean, water: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.boat) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 62;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      const am = ctx.createGain();
      am.gain.value = 0.5;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 9;
      const depth = ctx.createGain();
      depth.gain.value = 0.5;
      lfo.connect(depth).connect(am.gain);
      osc.connect(lp).connect(am).connect(gain).connect(this.master!);
      osc.start();
      lfo.start();
      const water = ctx.createGain();
      water.gain.value = 0;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 500;
      bp.Q.value = 0.8;
      const slap = ctx.createGain();
      slap.gain.value = 0.5;
      const sl = ctx.createOscillator();
      sl.frequency.value = 0.9;
      const sd = ctx.createGain();
      sd.gain.value = 0.5;
      sl.connect(sd).connect(slap.gain);
      sl.start();
      this.loop().connect(bp).connect(slap).connect(water).connect(this.master!);
      this.boat = { gain, lfo, osc, water };
    }
    const now = ctx.currentTime;
    this.boat.gain.gain.setTargetAtTime(running ? 0.12 * level : 0, now, 0.4);
    this.boat.water.gain.setTargetAtTime(0.12 * water, now, 0.5);
  }

  /** Town traffic: a low hum with tyres. */
  town(level: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.traffic) {
      this.traffic = ctx.createGain();
      this.traffic.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 300;
      this.loop().connect(lp).connect(this.traffic).connect(this.master!);
    }
    this.traffic.gain.setTargetAtTime(0.09 * level, ctx.currentTime, 0.6);
  }

  horn(level = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 392, 392, 0.45, 0.06 * level, 'square');
    this.tone(t, 494, 494, 0.45, 0.05 * level, 'square');
  }

  bikeBell(level = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const d of [0, 0.12]) {
      this.tone(t + d, 2350, 2340, 0.35, 0.05 * level, 'sine');
      this.tone(t + d, 3900, 3880, 0.2, 0.015 * level, 'sine');
    }
  }

  /** The bronze bell at the ghat. */
  ghatBell(level = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this.tone(t + i * 0.9, 523, 520, 2.2, 0.09 * level, 'sine');
      this.tone(t + i * 0.9, 1318, 1310, 1.2, 0.03 * level, 'sine');
      this.tone(t + i * 0.9, 785, 780, 1.6, 0.025 * level, 'triangle');
    }
  }

  /** A sack set down on boards. */
  sackDown() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(t, 0.18, 'lowpass', 500, 0.8, 0.3);
    this.tone(t, 90, 60, 0.15, 0.15, 'sine');
  }

  rope() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) this.burst(t + i * 0.18, 0.12, 'bandpass', 1800, 2, 0.06, 900);
  }

  get musicOn() { return this.radioOn; }

  /** The bus radio: a plucked pentatonic tune with a soft drum. */
  music(on: boolean) {
    this.radioOn = on;
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.radio) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 0.5;
      gain.connect(bp).connect(this.master!);
      this.radio = { gain, timer: 0, step: 0 };
    }
    this.radio.gain.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.1);
  }

  private static readonly TUNE = [0, 2, 4, 7, 9, 7, 4, 2, 4, 7, 9, 12, 9, 7, 4, 0, 2, 4, 2, 0, -3, 0, 2, 4];

  /** Advances the radio and the ambience. */
  tick(dt: number) {
    this.update(dt);
    const ctx = this.ctx;
    if (!ctx || !this.radio || !this.radioOn) return;
    this.radio.timer -= dt;
    if (this.radio.timer > 0) return;
    this.radio.timer = 0.24;
    const r = this.radio;
    const n = TripSound.TUNE[r.step % TripSound.TUNE.length];
    const f = 392 * Math.pow(2, n / 12);
    const t = ctx.currentTime;
    const pluck = (freq: number, level: number, len: number) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(r.gain);
      o.start(t);
      o.stop(t + len + 0.05);
    };
    if (r.step % 3 !== 2) pluck(f, 0.05, 0.35);
    if (r.step % 4 === 0) pluck(f / 2, 0.035, 0.6);
    if (r.step % 2 === 0) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g).connect(r.gain);
      o.start(t);
      o.stop(t + 0.2);
    }
    r.step++;
  }
}
