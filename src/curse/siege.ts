import { audio } from '../audio';
import type { MoodHost } from '../mood/types';
import type { P2 } from '../trip/layout';
import type { Fort } from './fort';
import { FENCE_R, GAPS, grade, omenOf, SIEGE, SITES, type CurseState, type Omen } from './rules';
import { GREEN } from './scene';
import { type Pack, type Turned } from './turned';

// A night of siege. The gong calls them to the pagoda; they come in waves,
// from sides that differ from night to night, and go for the lamps. The night
// is held when the last wave is on the ground, and lost when the lamps go out.

export interface SiegeHost {
  host: MoodHost; pack: Pack; fort: Fort; s: CurseState;
  /** Companions on their feet, who make the waves larger. */
  helpers(): number;
  onWave(n: number, of: number, omen: Omen): void;
  onHeld(): void;
  onLost(): void;
  /** Stepped in a snare. */
  onSnare(z: Turned): void;
  onBreak(i: number): void;
}

const turnTo = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function createSiege(o: SiegeHost) {
  const { host, pack, fort, s } = o;
  const { world } = host;
  let on = false;
  let omen = omenOf(s);
  let wave = 0;
  let rest = 0;
  let lamps = 100;
  let low = 100;
  let t = 0;
  let sent: Turned[] = [];
  let scorch = 0;

  const free = () => pack.list.filter((z) => z.t.village === 'thazin' && z.mode !== 'healing' && z.mode !== 'hold');
  const standing = () => sent.filter((z) => pack.list.includes(z) && z.mode !== 'down' && z.mode !== 'healing');

  function spawn() {
    wave++;
    t = 0;
    const all = free().sort(() => Math.random() - 0.5);
    const n = Math.min(all.length, SIEGE.most, SIEGE.size + omen.more + wave - 1 + Math.floor(s.heldNights / OMEN_GROWS) + Math.round(o.helpers() * 0.75) + (wave > 1 || s.heldNights ? grade(s).wave : 0));
    const first = Math.random() * Math.PI * 2;
    sent = [];
    for (let i = 0; i < n; i++) {
      const side = first + (i % omen.sides) * Math.PI * 2 / omen.sides + (Math.random() - 0.5) * 0.7;
      // some know the ways in, some only walk straight at the light
      const gap = GAPS.reduce((b, g) => (Math.abs(turnTo(g, side)) < Math.abs(turnTo(b, side)) ? g : b), GAPS[0]);
      const wall = SITES.filter((q) => q.kind === 'fence').reduce((b, q) => (Math.abs(turnTo(q.a, side)) < Math.abs(turnTo(b.a, side)) ? q : b));
      const a = i % 2 ? wall.a + (Math.random() - 0.5) * 0.3 : gap + (Math.random() - 0.5) * 0.12;
      // the rest house stands on one side: nobody comes through it
      const by = turnTo(a, SHELTER);
      const q = outside(Math.abs(by) < 0.42 ? SHELTER + (by < 0 ? -0.42 : 0.42) : a);
      if (!q) continue;
      // giants bring one of the others along, so there is always someone quick
      pack.send(all[i], q, a, omen.kind && (omen.kind === 'quick' || i % 3 < 2) ? omen.kind : undefined);
      sent.push(all[i]);
    }
    audio.play('curse.shriek', null, { level: 0.8 });
    o.onWave(wave, omen.waves, omen);
  }
  /** Open ground out in the dark along this bearing. */
  function outside(a: number): P2 | null {
    for (let k = 0; k < 24; k++) {
      const r = 23 + (k % 6) * 1.6 + Math.random() * 3, b = a + (k % 2 ? 1 : -1) * (k >> 1) * 0.05;
      const q = { x: GREEN.x + Math.cos(b) * r, z: GREEN.z + Math.sin(b) * r };
      if (world.walkable(q.x, q.z, world.surface(q.x, q.z))) return q;
    }
    return null;
  }

  function end() {
    on = false;
    sent = [];
    pack.recall();
    fort.disarm();
  }

  return {
    get on() { return on; },
    get omen() { return on ? omen : omenOf(s); },
    get state() { return { wave, waves: omen.waves, left: standing().length, lamps: lamps / 100, rest: on && !standing().length ? rest : 0 }; },
    /** Enough of them are left in the village to come. */
    get able() { return free().length >= 3; },
    /** How long one lies once it is down: until its wave is over. */
    lies: () => (on ? 200 : null),
    start() {
      on = true;
      omen = omenOf(s);
      wave = 0;
      rest = 5;
      lamps = low = 100;
      sent = [];
      fort.fallen.clear();
      fort.arm(omen.fire);
    },
    stop() { if (on) end(); },
    smite() { lamps = Math.max(0, lamps - grade(s).smite); low = Math.min(low, lamps); },
    update(dt: number, frozen: boolean) {
      if (!on || frozen) return;
      t += dt;
      const left = standing();
      if (!left.length) {
        lamps = Math.min(100, lamps + SIEGE.mend * dt);
        rest -= dt;
        if (rest > 0) return;
        if (wave >= omen.waves) { end(); o.onHeld(); return; }
        spawn();
        rest = SIEGE.rest;
        return;
      }
      scorch -= dt;
      const burns = scorch <= 0;
      if (burns) scorch = 1.6;
      for (const z of left) {
        z.slow = 1;
        // they shrink from fire
        const f = fort.fire(z.t.x, z.t.z, 3.6);
        if (f) {
          z.slow = 0.42;
          if (burns && Math.hypot(f.at.x - z.t.x, f.at.z - z.t.z) < 2.9 && z.mode !== 'stagger' && z.mode !== 'hold') {
            const d = Math.hypot(z.t.x - f.at.x, z.t.z - f.at.z) || 1;
            const b = { x: (z.t.x - f.at.x) / d, z: (z.t.z - f.at.z) / d, power: 1.6, y: 1.2 };
            if (pack.strike(z, 1, b)) pack.knock(z, 200, { ...b, power: 2.6 });
          }
        }
        if ((z.mode === 'siege' || z.mode === 'chase') && fort.snare(z.t.x, z.t.z)) { pack.knock(z, 200, { x: 0, z: 0, power: 2, y: 0.3, up: 0.2 }); o.onSnare(z); }
      }
      // one that has lost its way is fetched back, so a wave always ends
      if (t > 70) { t = 40; for (const z of left) if (Math.hypot(z.t.x - GREEN.x, z.t.z - GREEN.z) > FENCE_R + 4 && z.mode === 'siege') { const g = GAPS[Math.floor(Math.random() * 4)]; const q = host.clear({ x: GREEN.x + Math.cos(g) * 16, z: GREEN.z + Math.sin(g) * 16 }); pack.send(z, q, g, z.kind); } }
      if (lamps <= 0) { end(); o.onLost(); }
    },
    /** The least light there was tonight, 0 to 1. */
    get low() { return low / 100; },
    /** For checks. */
    get sent() { return sent; },
  };
}
/** Held nights to one more in every wave. */
const OMEN_GROWS = 3;
/** The bearing of the rest house from the pagoda. */
const SHELTER = -2.62;
export type Siege = ReturnType<typeof createSiege>;
