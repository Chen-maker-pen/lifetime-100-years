import type { AudioWorld, Place } from './index';
import { STATIONS } from './music';

// Radio stations go on playing whether or not anyone listens: two sets on
// the same station play the same bar of the same song, and coming back to a
// station finds it further on.

export { STATIONS };

export interface RadioOptions extends Partial<Place> {
  /** Index into STATIONS; null is switched off. */
  station: number | null;
  level?: number;
  range?: number;
}

/** One radio: on a tea shop's shelf, in a bus, or in the player's pocket. */
export class RadioSet {
  at: Place | null;
  station: number | null;
  level: number;
  range: number;
  private out: { gain: GainNode; pan: StereoPannerNode; low: BiquadFilterNode; high: BiquadFilterNode; from: GainNode | null } | null = null;
  constructor(private world: AudioWorld, o: RadioOptions) {
    this.at = o.x !== undefined && o.z !== undefined ? { x: o.x, y: o.y, z: o.z } : null;
    this.station = o.station;
    this.level = o.level ?? 1;
    this.range = o.range ?? 30;
  }
  heard() {
    return this.station === null ? 0 : this.level * this.world.heard(this.at, { level: 0.42, range: this.range, near: this.range / 10 }, this.range);
  }
  tune(from: GainNode | null, g: number) {
    const ctx = this.world.ctx!;
    if (!this.out) {
      if (!from) return;
      // a small speaker: no deep bass, no sparkle
      const high = ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = this.at ? 260 : 130;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = this.at ? 4200 : 7500;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      high.connect(low).connect(gain).connect(pan).connect(this.at ? this.world.outdoors! : this.world.close!);
      this.out = { gain, pan, low, high, from: null };
    }
    if (this.out.from !== from) {
      this.out.from?.disconnect(this.out.high);
      from?.connect(this.out.high);
      this.out.from = from;
    }
    this.out.gain.gain.setTargetAtTime(g, ctx.currentTime, 0.12);
    this.out.pan.pan.setTargetAtTime(this.at ? this.world.bearing(this.at).pan : 0, ctx.currentTime, 0.12);
  }
}

interface Transmitter { out: GainNode; src: AudioBufferSourceNode | null; song: number; from: number; idle: number; }

export class Radio {
  private sets: RadioSet[] = [];
  private on = new Map<number, Transmitter>();
  /** The player's own radio, in whatever they ride. */
  readonly own: RadioSet;
  private last = 0;

  constructor(private world: AudioWorld) {
    this.own = this.set({ station: null });
  }

  set(o: RadioOptions) {
    const s = new RadioSet(this.world, o);
    this.sets.push(s);
    return s;
  }

  /** Turns the player's radio on (to the station it was on) or off. */
  power(on: boolean) {
    if (on === (this.own.station !== null)) return;
    if (!on) this.last = this.own.station!;
    this.own.station = on ? this.last : null;
    if (on) this.world.play('tuning');
  }

  /** Off, each station in turn, off again. */
  next() {
    const s = this.own.station;
    this.own.station = s === null ? 0 : s + 1 < STATIONS.length ? s + 1 : null;
    if (this.own.station !== null) this.world.play('tuning');
    this.last = this.own.station ?? 0;
    return this.now;
  }

  /** What the player's radio is playing. */
  get now() {
    const s = this.own.station;
    if (s === null) return null;
    const station = STATIONS[s];
    const t = this.on.get(s);
    return { station, song: t?.src ? station.songs[t.song] : null };
  }

  get playing() { return [...this.on].filter(([, t]) => t.src).map(([i, t]) => STATIONS[i].songs[t.song].id); }

  tick(dt: number) {
    for (const t of this.on.values()) t.idle += dt;
    for (const s of this.sets) {
      const g = s.heard();
      if (g > 0.003) {
        const t = this.transmitter(s.station!);
        t.idle = 0;
        s.tune(t.out, g);
      } else s.tune(null, 0);
    }
    for (const [i, t] of this.on) {
      if (t.idle > 4) { this.silence(t); this.on.delete(i); this.world.forget(this.name(i, t.song)); }
      else if (!t.src) this.begin(i, t);
    }
  }

  private name(station: number, song: number) { return `song.${STATIONS[station].songs[song].id}`; }

  private transmitter(i: number) {
    let t = this.on.get(i);
    if (!t) {
      // the clock on the wall says how far into its programme a station is
      const minutes = Date.now() / 60000 + i * 0.37;
      const n = STATIONS[i].songs.length;
      t = { out: this.world.ctx!.createGain(), src: null, song: Math.floor(minutes / 1.3) % n, from: (minutes / 1.3) % 1 * 0.8, idle: 0 };
      this.on.set(i, t);
    }
    return t;
  }

  private begin(i: number, t: Transmitter) {
    const buffer = this.world.buffer(this.name(i, t.song));
    if (!buffer) return;
    const src = this.world.ctx!.createBufferSource();
    src.buffer = buffer;
    src.connect(t.out);
    src.onended = () => {
      if (t.src !== src) return;
      t.src = null;
      this.world.forget(this.name(i, t.song));
      t.song = (t.song + 1) % STATIONS[i].songs.length;
      t.from = 0;
    };
    src.start(0, t.from * buffer.duration);
    t.src = src;
  }

  private silence(t: Transmitter) {
    const src = t.src;
    t.src = null;
    src?.stop();
    t.out.disconnect();
  }
}
