import { THAZIN_LANES } from '../open/thazin';
import { BRIDGE, BUS_ROUTE, F, TOWN_STREETS, VILLAGE_LANE, VILLAGES, type P2 } from './layout';
import { EAST_STREETS } from '../mandalay/east';
import { MOAT, NEW_ROADS, PALACE } from '../mandalay/places';

// What every road is called: read by the map, the street signs and the plate
// under the map that says where you are driving.

export interface NamedRoad { line: P2[]; w: number; my: string; en: string; }

/** Names of the old town's streets, in the order TOWN_STREETS lists them. */
const TOWN_NAMES: [string, string][] = [
  ['ကုန်သည်လမ်း', 'Merchant Street'],
  ['ကားဂိတ်လမ်း', 'Station Road'],
  ['ကားဂိတ်လမ်း', 'Station Road'],
  ['နန်းတော်လမ်းမ', 'Palace Boulevard'],
  ['ရွှေဆိုင်းတန်းလမ်း', 'Goldbeaters’ Street'],
  ['၂၈ လမ်း', '28th Street'],
  ['ကမ်းနားဈေးလမ်း', 'Riverside Market Lane'],
  ['၇၇ လမ်း', '77th Street'],
  ['၃၅ လမ်း', '35th Street'],
  ['နန်းတော်လမ်းမ', 'Palace Boulevard'],
  ['၃၀ လမ်း', '30th Street'],
  ['၇၁ လမ်း', '71st Street'],
  ['၇၂ လမ်း', '72nd Street'],
  ['၂၈ လမ်း', '28th Street'],
  ['၇၁ လမ်း', '71st Street'],
  ['၇၆ လမ်း', '76th Street'],
  ['၃၈ လမ်း', '38th Street'],
];
const BY_ID: Partial<Record<(typeof NEW_ROADS)[number]['id'], [string, string]>> = {
  hill: ['မန္တလေးတောင် လမ်း', 'Mandalay Hill Road'],
  lake: ['တောင်သမန် လမ်း', 'Taungthaman Lake Road'],
  gate: ['နန်းတော်တံခါး လမ်း', 'Palace Gate Road'],
  court: ['နန်းတွင်း လမ်း', 'Palace Court Drive'],
  kanlal: ['ကန်လယ်လမ်း', 'Kan Lal Road'],
  yankin: ['ရန်ကင်းတောင် လမ်း', 'Yankin Hill Road'],
  strand: ['ကမ်းနားလမ်း', 'Strand Road'],
  link: ['ကမ်းနားလမ်းသွယ်', 'Strand Lane'],
  ring: ['မန္တလေး မြို့ပတ်လမ်း', 'Mandalay Ring Road'],
  highway: ['မန္တလေး–ပုသိမ်ကြီး လမ်း', 'Mandalay–Pathein Gyi Road'],
};
const named = (line: P2[], w: number, [my, en]: [string, string]): NamedRoad => ({ line, w, my, en });
const o = MOAT.outer + 12;
const { x, z } = PALACE;
const bridge = BUS_ROUTE.findIndex((p) => p.y === BRIDGE.y);

/** Every road in the city and out to Yankin Hill. */
export const CITY_ROADS: NamedRoad[] = [
  ...TOWN_STREETS.map((s, i) => named([s.a, s.b], s.w, TOWN_NAMES[i])),
  ...EAST_STREETS.map((s) => named([s.a, s.b], s.w, [s.my, s.en])),
  // the four sides of the moat are numbered streets like the rest
  named([{ x: x - o + 5, z: z + 126 }, { x: x + o - 5, z: z + 126 }], 8, ['၂၆ လမ်း', '26th Street']),
  named([{ x: x - o, z: z + o - 5 }, { x: x - o, z: z - o + 5 }], 8, ['၈၀ လမ်း', '80th Street']),
  named([{ x: x - o + 4, z: z - o }, { x: x + o - 5, z: z - o }], 8, ['၁၂ လမ်း', '12th Street']),
  named([{ x: x + o, z: z - o + 5 }, { x: x + o, z: z + o - 5 }], 8, ['၆၆ လမ်း', '66th Street']),
  ...NEW_ROADS.flatMap((r) => { const n = BY_ID[r.id]; return n ? [named(r.line, r.w, n)] : []; }),
];
/** The bus road, the bridge and the villages' lanes. */
export const COUNTRY_ROADS: NamedRoad[] = [
  named(BUS_ROUTE.slice(0, bridge + 1), 7, ['သဇင်လမ်းမ', 'Thazin Highway']),
  named(BUS_ROUTE.slice(bridge, bridge + 2), 7, ['တောင်တံတား', 'South Bridge']),
  named(BUS_ROUTE.slice(bridge + 1), 7, ['မန္တလေး တောင်ပိုင်း လမ်းမ', 'Mandalay South Road']),
  named(VILLAGE_LANE, 4, ['သဇင်ရွာလမ်း', 'Thazin Village Lane']),
  ...THAZIN_LANES.map((l) => named(l.map((p) => F(p.x, p.z)), 3, ['သဇင်ရွာလမ်း', 'Thazin Village Lane'])),
  ...VILLAGES.flatMap((v) => v.lanes.map((l) => named(l, 3, [`${v.my}လမ်း`, `${v.en.replace(/ Village$/, '')} Lane`]))),
];
export const ROADS: NamedRoad[] = [...CITY_ROADS, ...COUNTRY_ROADS];

const boxes = ROADS.map((r) => ({
  r, x0: Math.min(...r.line.map((p) => p.x)) - 12, x1: Math.max(...r.line.map((p) => p.x)) + 12, z0: Math.min(...r.line.map((p) => p.z)) - 12, z1: Math.max(...r.line.map((p) => p.z)) + 12,
}));

/**
 * The road underfoot, or null off the roads. With a heading, the road that
 * runs that way wins where two cross, so the name holds steady over a junction.
 */
export function roadAt(px: number, pz: number, heading?: number): NamedRoad | null {
  let best: NamedRoad | null = null;
  let least = Infinity;
  for (const b of boxes) {
    if (px < b.x0 || px > b.x1 || pz < b.z0 || pz > b.z1) continue;
    const { line, w } = b.r;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], c = line[i];
      const dx = c.x - a.x, dz = c.z - a.z, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / L2));
      const d = Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
      if (d > w / 2 + 3) continue;
      const across = heading === undefined ? 0 : 1 - Math.abs(dx * Math.sin(heading) + dz * Math.cos(heading)) / Math.sqrt(L2);
      const score = d + across * 9;
      if (score < least) { least = score; best = b.r; }
    }
  }
  return best;
}
