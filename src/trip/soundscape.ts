import { audio, type Engine, type Place } from '../audio';
import type { EngineKind } from '../audio/sounds';
import { sky } from '../sky/state';
import { open, Scape, type ScapePlaces } from '../audio/scape';
import { thazinPlaces } from '../audio/thazin';
import { BANK_Y, F, groundHeight, RIVER, SPOT, VILLAGES } from './layout';

// What the open world sounds like: Thazin, the river, the villages on the
// bus road and Mandalay, with every engine on the move.

const street = open(5, 22.5, 1.5);

function places(): ScapePlaces {
  const thazin = thazinPlaces((x, z) => ({ ...F(x, z), y: BANK_Y }));
  const y = BANK_Y + 1;
  return {
    sources: [
      ...thazin.sources,
      {
        loop: 'river', x: 0, z: 0,
        nearest: (x, z) => ({ x: Math.max(RIVER.cx - RIVER.half, Math.min(RIVER.cx + RIVER.half, x)), z, y: RIVER.water }),
      },
      // the riverside market, on both sides of Merchant Street
      { loop: 'market', x: 81, z: -8, y, hours: open(4.5, 18.5, 1.5) },
      { loop: 'market', x: 81, z: 15, y, level: 0.6, range: 60, hours: open(5, 18.5, 1.5) },
      { loop: 'market', x: SPOT.busStation.x, z: SPOT.busStation.z, y, level: 0.4, range: 55, hours: open(4.5, 21, 1) },
      { loop: 'teaShop', x: SPOT.teaShop.x, z: SPOT.teaShop.z - 5, y, hours: open(5, 22.5) },
      { loop: 'goldBeaters', x: 158, z: -32, y, hours: open(7.5, 17, 0.2) },
      { loop: 'traffic', x: 190, z: 20, y, hours: (h) => 0.25 + 0.75 * street(h) },
      ...VILLAGES.map((v) => ({ loop: 'teaShop' as const, x: v.tea.x, z: v.tea.z, y: groundHeight(v.tea.x, v.tea.z), level: 0.7, hours: open(5, 21) })),
    ],
    pagodas: [
      ...thazin.pagodas,
      ...VILLAGES.map((v) => ({ ...v.pagoda, y: groundHeight(v.pagoda.x, v.pagoda.z) })),
      // the pagoda on Mandalay Hill is heard over the whole town
      { x: 250, z: -430, y: groundHeight(250, -430), size: 2.4 },
    ],
    radios: [
      ...thazin.radios,
      { x: SPOT.teaShop.x, z: SPOT.teaShop.z - 2, y: y + 1, station: 3, hours: open(5.5, 22.5, 0.5) },
      { x: SPOT.busStation.x - 6, z: SPOT.busStation.z, y: y + 1, station: 1, hours: open(6, 20, 0.5) },
      ...VILLAGES.map((v, i) => ({ x: v.tea.x, z: v.tea.z, y: groundHeight(v.tea.x, v.tea.z) + 1.5, station: i % 3, hours: open(5.5, 21, 0.5) })),
    ],
  };
}

/** Something with an engine, as it is this frame. */
export interface Runner extends Place {
  id: string | number;
  kind: EngineKind;
  /** Metres a second. */
  speed: number;
  /** Top speed, for the engine note. */
  top: number;
  /** The player is in it. */
  riding?: boolean;
}

export interface Scene {
  x: number; y: number; z: number; yaw: number;
  hour: number;
  runners: Runner[];
  mill: number;
  /** Afloat on the ferry. */
  boat: boolean;
  /** Indoors, or in a bus: 0..1. */
  sheltered: number;
}

/** Gear changes: the note climbs through each gear and drops into the next. */
function revs(speed: number, top: number) {
  const k = Math.min(1, speed / top);
  if (k < 0.03) return 0;
  const gears = [0, 0.16, 0.34, 0.6, 1.01];
  const g = gears.findIndex((v) => k < v);
  return 0.24 + 0.5 * (k - gears[g - 1]) / (gears[g] - gears[g - 1]) + 0.05 * g;
}

export function createSoundscape() {
  const scape = new Scape(places());
  const road = audio.loop('road', { level: 0 });
  let strikes = sky.strikes;
  const running = new Map<string | number, { engine: Engine; speed: number; load: number; honk: number; seen: boolean }>();

  return {
    update(dt: number, s: Scene) {
      const town = s.x > 60 ? Math.max(0, 1 - Math.hypot(s.x - 170, s.z - 10) / 230) : 0;
      scape.setLevel('mill', s.mill);
      const sheltered = Math.max(s.sheltered, sky.sheltered * 0.8);
      audio.listen(dt, s.x, s.y + 1.5, s.z, s.yaw, sheltered);
      scape.update(dt, { ...s, town: Math.min(1, town * 1.6), water: s.boat, rain: sky.rain, wind: sky.wind, sheltered });
      if (sky.strikes !== strikes) { strikes = sky.strikes; scape.strike(sky.strikeAway); }

      let tyres = 0;
      for (const r of running.values()) r.seen = false;
      for (const v of s.runners) {
        let r = running.get(v.id);
        if (!r) running.set(v.id, r = { engine: audio.engine(v.kind), speed: v.speed, load: 0.3, honk: 6 + Math.random() * 25, seen: true });
        r.seen = true;
        const pull = dt > 0 ? (v.speed - r.speed) / dt : 0;
        r.speed = v.speed;
        r.load += (Math.max(0, Math.min(1, 0.35 + pull * 0.35)) - r.load) * Math.min(1, dt * 5);
        r.engine.set({ x: v.x, y: v.y ?? s.y, z: v.z, rpm: revs(v.speed, v.top), load: r.load });
        if (v.riding) { tyres = Math.min(1, v.speed / 14); continue; }
        // drivers here sound the horn to say "I am coming past", and sooner for someone in the way
        if (v.kind === 'bus' || v.kind === 'boat' || v.speed < 0.5) continue;
        const d = Math.hypot(v.x - s.x, v.z - s.z);
        r.honk -= dt * (d < 14 ? 5 : 1);
        if (r.honk > 0) continue;
        r.honk = 14 + Math.random() * 40;
        if (d < 140) audio.play(v.kind === 'motorbike' ? 'horn.motorbike' : v.kind === 'truck' ? 'horn.truck' : 'horn.car', v);
      }
      for (const [id, r] of running) if (!r.seen) { r.engine.stop(); running.delete(id); }
      road.set({ level: tyres, rate: 0.7 + tyres * 0.5 });
    },
  };
}
