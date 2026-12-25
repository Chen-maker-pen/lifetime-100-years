// The five villages along the bus road, laid out from the road itself: each
// one has its own lane off the tarmac, a green with a pagoda, a well and a
// tea stall, and cross lanes with houses. Every house, step and yard fence
// stays well clear of the carriageway. Plain data, in chapter 3's metres.

import { footprint, layHomes, pathGap, type Home, type P2 } from './homefield';

export interface VillageSpec {
  id: string; my: string; en: string;
  /** About where its lane meets the road. */
  near: P2;
  /** A point on the side of the road the village lies. */
  toward: P2;
  R: number;
  seed: number;
  mix: [number, number, number];
}

export interface Village {
  id: string; my: string; en: string;
  /** Centre of the green, and the radius of the village. */
  x: number; z: number; r: number;
  /** Where the lane meets the road, out of the road (n) and along it (t). */
  gate: P2; n: P2; t: P2;
  lanes: P2[][];
  homes: Home[];
  pagoda: P2; well: P2;
  tea: P2 & { r: number };
  /** The bus stop post beside the road. */
  stop: P2;
}

export const VILLAGE_SPECS: VillageSpec[] = [
  { id: 'nyaungpin', my: 'ညောင်ပင်ရွာ', en: 'Nyaung Pin Village', near: { x: -478, z: 104 }, toward: { x: -515, z: 45 }, R: 56, seed: 71, mix: [0.5, 0.38, 0.12] },
  { id: 'kyauktaing', my: 'ကျောက်တိုင်ရွာ', en: 'Kyauk Taing Village', near: { x: -508, z: 443 }, toward: { x: -555, z: 497 }, R: 52, seed: 1312, mix: [0.4, 0.4, 0.2] },
  { id: 'kanoo', my: 'ကန်ဦးရွာ', en: 'Kan Oo Village', near: { x: -372, z: 520 }, toward: { x: -392, z: 583 }, R: 48, seed: 233, mix: [0.6, 0.32, 0.08] },
  { id: 'ywathit', my: 'ရွာသစ်', en: 'Ywa Thit', near: { x: 122, z: 436 }, toward: { x: 180, z: 436 }, R: 50, seed: 58, mix: [0.2, 0.48, 0.32] },
  { id: 'zeekone', my: 'ဇီးကုန်းရွာ', en: 'Zee Kone Village', near: { x: 114.5, z: 272 }, toward: { x: 176, z: 270 }, R: 50, seed: 905, mix: [0.3, 0.45, 0.25] },
];

/** Closest any part of a village house may come to the middle of the bus road. */
export const ROAD_CLEAR = 12;

export function makeVillage(s: VillageSpec, road: P2[]): Village {
  // snap the gate onto the road
  let gate = road[0];
  let t: P2 = { x: 1, z: 0 };
  let best = Infinity;
  for (let i = 1; i < road.length; i++) {
    const a = road[i - 1];
    const b = road[i];
    const L2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1;
    const k = Math.max(0, Math.min(1, ((s.near.x - a.x) * (b.x - a.x) + (s.near.z - a.z) * (b.z - a.z)) / L2));
    const p = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    const d = Math.hypot(p.x - s.near.x, p.z - s.near.z);
    if (d < best) {
      best = d;
      gate = p;
      const L = Math.sqrt(L2);
      t = { x: (b.x - a.x) / L, z: (b.z - a.z) / L };
    }
  }
  let n: P2 = { x: -t.z, z: t.x };
  if (n.x * (s.toward.x - gate.x) + n.z * (s.toward.z - gate.z) < 0) n = { x: -n.x, z: -n.z };
  const at = (out: number, along: number): P2 => ({ x: gate.x + n.x * out + t.x * along, z: gate.z + n.z * out + t.z * along });
  const R = s.R;
  const mid = R + 10;
  const lanes: P2[][] = [
    [at(4.5, 0), at(18, 1), at(mid * 0.62, -2), at(mid - 14, -3), at(mid, -14), at(mid + 14, -4), at(mid * 1.38, 1), at(mid + R * 0.86, 3)],
    [at(mid * 0.6, -R * 0.95), at(mid * 0.64, -R * 0.45), at(mid * 0.62, -2), at(mid * 0.59, R * 0.45), at(mid * 0.63, R * 0.95)],
    [at(mid * 1.4, -R * 0.86), at(mid * 1.36, -R * 0.4), at(mid * 1.38, 1), at(mid * 1.42, R * 0.45), at(mid * 1.37, R * 0.86)],
    [at(mid * 0.61, R * 0.66), at(mid, R * 0.72), at(mid * 1.4, R * 0.62)],
    [at(mid * 0.625, -R * 0.68), at(mid, -R * 0.76), at(mid * 1.385, -R * 0.64)],
  ];
  const green = at(mid, 0);
  const homes = layHomes(lanes, {
    seed: s.seed, mix: s.mix, apart: 13,
    accept: (h) => Math.hypot(h.x - green.x, h.z - green.z) > 19.5
      && footprint(h).every((p) => pathGap(p.x, p.z, road) > ROAD_CLEAR),
  });
  return {
    id: s.id, my: s.my, en: s.en, x: green.x, z: green.z, r: R, gate, n, t, lanes, homes,
    pagoda: at(mid + 1, 1), well: at(mid - 8, 9.5),
    tea: { ...at(mid + 8, 11), r: Math.atan2(n.x, n.z) },
    stop: at(6.4, 8),
  };
}
