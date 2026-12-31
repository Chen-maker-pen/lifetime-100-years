// Chapter 3 map: Thazin Village on the west bank, the wide river running
// north–south, Mandalay on the east bank and the South Bridge far downstream.
// Metres; +x is east, +z is south (the top of the drawn map is -z).
//
// Thazin Village is the very same village as the farming chapters: its
// ground, houses, mill and market are the farm world itself, placed here
// turned half round (the farm's river side faces east, across to Mandalay).

import { groundHeight as farmGround } from '../thazin/terrain';
import { RIVER as FARM_RIVER } from '../thazin/farm/layout';
import { HomeField, pathGap } from '../open/homefield';
import { GROUND } from '../open/thazin';
import { kept, lakeDepth, MOAT, PALACE, plain, shape } from '../mandalay/places';
import { EAST_STREETS } from '../mandalay/east';
import { LINK_END, STRAND_SOUTH, strandBed } from '../mandalay/riverside';
import { makeVillage, VILLAGE_SPECS, type Village } from '../open/villages';

export interface P2 { x: number; z: number; }
export interface P3 extends P2 { y: number; }

/** The Ayeyarwady: centre line x = cx, about 280 m bank to bank. */
export const RIVER = { cx: -85, half: 140, bank: 7, water: 0 };
export const BANK_Y = 1.2;

/** Where the farm world sits: trip = (x - fx, y + fy, z - fz). The map is its own inverse. */
export const VILLAGE = { x: -258.6, z: -36, y: -FARM_RIVER.water };
/** Farm coordinates to chapter-3 coordinates. */
export const F = (fx: number, fz: number): P2 => ({ x: VILLAGE.x - fx, z: VILLAGE.z - fz });
export const toFarm = (x: number, z: number): P2 => ({ x: VILLAGE.x - x, z: VILLAGE.z - z });
/** The farm world's ground sheet, in chapter-3 coordinates. */
export const FARM_RECT = { x0: VILLAGE.x - GROUND.x1, x1: VILLAGE.x - GROUND.x0, z0: VILLAGE.z - GROUND.z1, z1: VILLAGE.z - GROUND.z0 };
export function farmOutside(x: number, z: number) {
  return Math.max(FARM_RECT.x0 - x, x - FARM_RECT.x1, FARM_RECT.z0 - z, z - FARM_RECT.z1);
}
/** True where the farm world (its houses, fences and physics) is in charge. */
export function inFarm(x: number, z: number) {
  return farmOutside(x, z) < -0.5 && x < -RIVER.half + RIVER.cx + 12;
}

const roadZ = 56;
/** Where things stand. */
export const SPOT = {
  mill: F(-12.5, -31.25),
  /** The two weighed rice sacks wait at the mill's front. */
  sacks: [F(-8.3, -29.6), F(-8.2, -30.6)],
  utun: F(-8.1, -32.7),
  bahla: F(-4.2, -28.4),
  cart: { ...F(-1.4, -31), heading: Math.PI },
  busStop: { x: -251, z: 50.6 },
  busCartPark: { x: -244.5, z: 49, heading: Math.PI },
  busBench: { x: -251, z: 51.0 },
  /** Where the bus stops. */
  busHalt: { x: -255, z: roadZ, heading: Math.PI / 2 },
  villageGhat: F(-28, -36),
  ghatCartPark: { ...F(-24, -36), heading: Math.PI / 2 },
  villageJetty: { x0: -227.5, x1: -211, z: 0, y: 0.8 },
  cityJetty: { x0: 50, x1: 61.4, z: 0, y: 1.25 },
  cityGhatTop: { x: 70, z: 2 },
  ghatTrishaws: [{ x: 76, z: 10, heading: -Math.PI / 2 }, { x: 80, z: 11.5, heading: -Math.PI / 2 }],
  boatman: { x: -214.5, z: 2.2 },
  /** Ferry moored against the jetty ends. */
  ferryVillage: { x: -205.4, z: 0, heading: -Math.PI / 2 },
  ferryCity: { x: 44.4, z: 0, heading: -Math.PI / 2 },
  brokerage: { x: 112, z: -8 },
  scale: { x: 110, z: -1.6 },
  dawmyint: { x: 112.5, z: -1.8 },
  brokerFront: { x: 109, z: 3.5 },
  timber: { x: 104, z: 15 },
  timberFront: { x: 104, z: 9.5 },
  busStation: { x: 152, z: 62 },
  busBay: { x: 148, z: 56, heading: -Math.PI / 2 },
  stationDrop: { x: 142.5, z: 52.5 },
  stationTrishaws: [{ x: 132, z: 50, heading: Math.PI / 2 }, { x: 128, z: 50, heading: Math.PI / 2 }, { x: 124, z: 50, heading: Math.PI / 2 }],
  palace: { x: PALACE.x, z: PALACE.z, half: PALACE.half, outer: MOAT.outer },
  palaceGate: { x: 238, z: -98 },
  teaShop: { x: 128, z: 15 },
};

/** Mountain ranges and hills: centre, radius, height. */
export const MOUNTAINS: [number, number, number, number][] = [
  [-800, 270, 200, 175], [-720, 90, 150, 115], [-770, 490, 180, 150], [-660, 640, 130, 95], [-860, -80, 180, 120],
  [-440, 300, 88, 52], [-420, 380, 50, 22], [-610, 560, 70, 34], [-330, 680, 120, 60], [-170, 740, 130, 55],
  [320, 470, 140, 75], [240, 680, 150, 60], [525, 380, 85, 45], [760, 130, 150, 62], [-420, -320, 160, 60],
  [-330, -700, 190, 80], [-560, -40, 70, 26], [570, -760, 110, 55],
  // the first of the Shan hills, beyond Pathein Gyi
  [900, -640, 170, 85], [1240, -690, 200, 95], [1500, -640, 170, 110], [1780, -620, 180, 130], [1690, 110, 170, 95], [1320, 260, 190, 85], [900, 420, 190, 100], [1180, 520, 190, 130], [1560, 420, 200, 120], [680, 620, 140, 60],
];
export interface RoadPoint extends P3 {}
const R = (x: number, z: number, y = BANK_Y): RoadPoint => ({ x, z, y });

/** The bus route: the village stop, west through Nyaung Pin and its paddies, over the pass between
 * the hills, past Kyauk Taing and Kan Oo, across the South Bridge, then north up the east bank into town. */
export const BRIDGE = { z: 560, x0: -240, x1: 70, y: 9.2 };
const A = NaN; // height follows the land
export const BUS_ROUTE: RoadPoint[] = [
  R(-229, roadZ, A), R(SPOT.busHalt.x, roadZ, A), R(-330, 58, A), R(-400, 66, A), R(-450, 86, A), R(-500, 118, A),
  R(-545, 170, A), R(-575, 240, A), R(-588, 300, A), R(-574, 362, A), R(-536, 420, A), R(-474, 470, A), R(-400, 510, A),
  R(-318, 538, 3.6), R(-262, 556, 8.4), R(-240, 560, BRIDGE.y), R(70, 560, BRIDGE.y), R(90, 552, 8.4), R(112, 528, 4),
  R(122, 470, A), R(122, 390, A), R(116, 300, A), R(110, 220, A), R(104, 150, A), R(100, 118, A),
  R(104, 92), R(114, 75), R(125, 61), R(137, 55.6), R(154, 55),
];
/** The villages along the bus road, each off to one side of it. */
export const VILLAGES: Village[] = VILLAGE_SPECS.map((v) => makeVillage(v, BUS_ROUTE));

/** Paddy fields beside the road (x, z, width, depth, angle), clear of the road, the villages and Thazin. */
export const PADDIES: [number, number, number, number, number][] = [];
{
  const blocks: [number, number, number, number, number, number][] = [
    // x0, z0, cols, rows, cell w, cell d
    [-372, 78, 6, 3, 18, 15], [-430, 130, 5, 3, 17, 15], [-430, 6, 3, 3, 18, 15], [-505, 480, 5, 3, 16, 14], [-540, 330, 3, 4, 15, 15],
    [-330, 570, 4, 3, 16, 14], [140, 330, 5, 3, 16, 15],
    [150, 160, 5, 3, 16, 15], [140, 496, 5, 3, 17, 15], [-300, 470, 4, 2, 17, 15], [-640, 360, 2, 4, 15, 15],
  ];
  for (const [x0, z0, cols, rows, w, d] of blocks) {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = x0 + i * (w + 1.2) + w / 2;
      const z = z0 + j * (d + 1.2) + d / 2;
      const reach = Math.hypot(w, d) / 2;
      if (pathGap(x, z, BUS_ROUTE) < reach + 6) continue;
      if (VILLAGES.some((v) => Math.hypot(x - v.x, z - v.z) < v.r + 16 + reach)) continue;
      if (farmOutside(x, z) < reach + 2) continue;
      if (x > 60 && (lakeDepth(x, z) > -0.35 || kept(x, z, reach))) continue;
      PADDIES.push([x, z, w, d, 0]);
    }
  }
}

// the rice fields round Pathein Gyi and on to Yankin Hill
for (const [x0, z0, cols, rows, w, d] of [[1536, -322, 3, 5, 16, 15], [1536, -224, 3, 5, 16, 15], [640, -372, 7, 2, 17, 15], [640, -130, 3, 2, 17, 14], [1370, -384, 8, 4, 17, 15], [1370, -152, 8, 3, 17, 15]] as const) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) PADDIES.push([x0 + i * (w + 1.2) + w / 2, z0 + j * (d + 1.2) + d / 2, w, d, 0]);
}

// and on either side of the road there; here and there a plot is left to trees
for (let i = 0; i < 21; i++) for (let j = 0; j < 15; j++) {
  const x = 787 + i * 27.2, z = -404 + j * 21.2;
  if (x > 1352 || Math.sin(i * 12.9898 + j * 78.233) * 43758.5453 % 1 > 0.72 || kept(x, z, 15.5)) continue;
  PADDIES.push([x, z, 26, 20, 0]);
}

/** The hill-pass halt where the bus picks up a passenger. */
export const FOREST_HALT = 7; // index into BUS_ROUTE (the bus pauses as it passes this point)
export const BUS_STOP_INDEX = 1;

/** Lanes the ox cart follows from the mill. */
export const CART_TO_BUS: P2[] = [SPOT.cart, F(-1.2, -40), F(-2.2, -50), F(-4.4, -62), F(-6, -72), { x: -251.5, z: 42 }, SPOT.busCartPark];
export const CART_TO_GHAT: P2[] = [SPOT.cart, F(-1.4, -35.8), F(-10, -35.8), F(-17, -35.8), SPOT.ghatCartPark];
/** The village lane from the end of the farm path to the bus road. */
export const VILLAGE_LANE: P2[] = [F(-6, -66), F(-6.2, -74), { x: -251.5, z: 44 }, { x: -251, z: 53 }];

/** The old town's streets, between the river and the market quarter. */
export const TOWN_STREETS: { a: P2; b: P2; w: number }[] = [
  { a: { x: 66, z: 4 }, b: { x: 238, z: 4 }, w: 9 }, // Merchant Street (ghat road)
  { a: { x: 118, z: 4 }, b: { x: 118, z: 54 }, w: 7 }, // bus station road
  { a: { x: 118, z: 54 }, b: { x: 160, z: 54 }, w: 7 },
  { a: { x: 238, z: 4 }, b: { x: 238, z: -98 }, w: 10 }, // palace boulevard
  { a: { x: 150, z: 4 }, b: { x: 150, z: -60 }, w: 6 },
  { a: { x: 150, z: -60 }, b: { x: 238, z: -60 }, w: 6 },
  { a: { x: 86, z: 4 }, b: { x: 86, z: -50 }, w: 5 },
  { a: { x: 180, z: 4 }, b: { x: 180, z: 54 }, w: 5 },
  // the new business quarter east and south-east of the market
  { a: { x: 160, z: 54 }, b: { x: 306, z: 54 }, w: 9 },
  { a: { x: 238, z: 4 }, b: { x: 238, z: 96 }, w: 10 },
  { a: { x: 238, z: 4 }, b: { x: 306, z: 4 }, w: 9 },
  { a: { x: 306, z: 4 }, b: { x: 306, z: 96 }, w: 7 },
  { a: { x: 272, z: 4 }, b: { x: 272, z: -60 }, w: 6 },
  { a: { x: 238, z: -60 }, b: { x: 306, z: -60 }, w: 6 },
  { a: { x: 306, z: 4 }, b: { x: 306, z: -60 }, w: 6 },
  { a: { x: 200, z: 54 }, b: { x: 200, z: 96 }, w: 6 },
  { a: { x: 200, z: 96 }, b: { x: 306, z: 96 }, w: 7 },
];
/** Every town street, the new ones east of the moat included. */
export const STREETS: { a: P2; b: P2; w: number }[] = [...TOWN_STREETS, ...EAST_STREETS];

/** Trishaw lanes to the brokerage. */
export const TRISHAW_FROM_STATION: P2[] = [{ x: 132, z: 50 }, { x: 119, z: 52 }, { x: 117, z: 30 }, { x: 116, z: 8 }, { x: 112, z: 5.5 }, { x: 109, z: 5.5 }];
export const TRISHAW_FROM_GHAT: P2[] = [{ x: 76, z: 10 }, { x: 84, z: 6 }, { x: 100, z: 5.5 }, { x: 109, z: 5.5 }];
/** Walking with a sack from the ghat steps to the scale. */
export const WALK_GHAT_TO_SCALE: P2[] = [SPOT.cityGhatTop, { x: 84, z: 3 }, { x: 104, z: 3 }, SPOT.scale];

export const dist = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

export function pathLength(path: P2[]) {
  let s = 0;
  for (let i = 1; i < path.length; i++) s += dist(path[i - 1], path[i]);
  return s;
}

/** Point and heading at distance s along a polyline. */
export function along<T extends P2>(path: T[], s: number): { x: number; z: number; y: number; heading: number; i: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const L = dist(a, b);
    if (left <= L || i === path.length - 1) {
      const t = L > 0 ? Math.min(1, left / L) : 1;
      const ay = (a as unknown as P3).y ?? 0;
      const by = (b as unknown as P3).y ?? 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: ay + (by - ay) * t, heading: Math.atan2(-(b.x - a.x), -(b.z - a.z)), i };
    }
    left -= L;
  }
  const last = path[path.length - 1];
  return { x: last.x, z: last.z, y: 0, heading: 0, i: path.length - 1 };
}

/** Distance from p to the segment ab, and the 0..1 position along it. */
export function segDistance(p: P2, a: P2, b: P2) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
  return { d: Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t)), t };
}

// ---------------------------------------------------------------------------
// Ground height

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Hills before the road and river are cut into them. */
function hills(x: number, z: number) {
  let h = 0;
  for (const [cx, cz, r, mh] of MOUNTAINS) {
    const dx = x - cx;
    const dz = z - cz;
    if (Math.abs(dx) > r || Math.abs(dz) > r) continue;
    const d = Math.hypot(dx, dz) / r;
    if (d >= 1) continue;
    const t = 1 - d;
    const ridge = 0.82 + 0.18 * Math.sin(x * 0.045 + Math.sin(z * 0.03) * 2) * Math.cos(z * 0.05 - x * 0.012);
    h += mh * t * t * (3 - 2 * t) * ridge + mh * 0.06 * t * Math.sin(x * 0.13 + z * 0.07) * Math.sin(z * 0.11);
  }
  // gentle roll everywhere
  h += Math.sin(x * 0.031 + z * 0.017) * 0.35 + Math.sin(z * 0.043 - x * 0.012) * 0.3;
  return h;
}

/** River bed and banks. */
function riverShape(x: number, h: number) {
  const ax = Math.abs(x - RIVER.cx);
  if (ax >= RIVER.half + RIVER.bank) return h;
  if (ax <= RIVER.half - 6) return -3.6;
  const t = smooth(RIVER.half - 6, RIVER.half + RIVER.bank, ax);
  return -3.6 + (h + 3.6) * t;
}

/** The land before roads: hills, the flat town, the levelled villages, the river, and the farm world around Thazin. */
function land(x: number, z: number, pads = true) {
  let h = BANK_Y + hills(x, z);
  const flat = smooth(56, 64, x) * smooth(350, 318, x) * smooth(150, 116, z) * smooth(-285, -262, z);
  h = h * (1 - flat) + BANK_Y * flat;
  h += (BANK_Y - h) * plain(x, z);
  if (pads) for (const v of VILLAGES) {
    const d = Math.hypot(x - v.x, z - v.z);
    if (d > v.r + 60) continue;
    const roll = Math.sin(x * 0.09 + z * 0.05) * 0.14 + Math.sin(z * 0.11 - x * 0.04) * 0.12;
    const level = padLevel(v) + roll;
    h = level + (h - level) * smooth(v.r + 8, v.r + 58, d);
  }
  h = riverShape(x, h);
  h = shape(x, z, h);
  const out = farmOutside(x, z);
  if (out < 60) {
    const f = toFarm(x, z);
    const fh = farmGround(f.x, f.z) + VILLAGE.y;
    h = fh + (h - fh) * smooth(4, 60, out);
  }
  return h;
}

const padLevels = new Map<string, number>();
/** A village stands level with the land where its lane meets the road. */
function padLevel(v: Village) {
  let y = padLevels.get(v.id);
  if (y === undefined) {
    y = 0;
    for (const k of [-24, -12, 0, 12, 24]) y += land(v.gate.x + v.t.x * k, v.gate.z + v.t.z * k, false) / 5;
    y = Math.max(BANK_Y * 0.8, y);
    padLevels.set(v.id, y);
  }
  return y;
}

for (const p of BUS_ROUTE) {
  if (!Number.isNaN(p.y)) continue;
  let sum = 0;
  for (const [dx, dz] of [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10], [20, 0], [-20, 0], [0, 20], [0, -20]]) sum += land(p.x + dx, p.z + dz);
  p.y = Math.max(BANK_Y * 0.6, sum / 9 + 0.15);
}

const roadSegments: { a: RoadPoint; b: RoadPoint; w: number }[] = [];
for (let i = 1; i < BUS_ROUTE.length; i++) {
  const a = BUS_ROUTE[i - 1];
  const b = BUS_ROUTE[i];
  if (a.y === BRIDGE.y && b.y === BRIDGE.y) continue; // the bridge itself
  roadSegments.push({ a, b, w: 5 });
}

/** How much higher than the bank the road is, near where Strand Road or its link meets the bus road. */
const rise = (p: P2, x: number, z: number, reach: number) => ((BUS_ROUTE.find((q) => q.x === p.x && q.z === p.z)?.y ?? BANK_Y) - BANK_Y) * smooth(reach, 8, Math.hypot(x - p.x, z - p.z));

/** Terrain height, before anything is built on it. */
export function groundHeight(x: number, z: number) {
  let h = land(x, z);
  if (inFarm(x, z) && farmOutside(x, z) < -4) return h;
  // Strand Road's embankment, rising to the bus road where they meet
  if (x > 36) {
    const k = strandBed(x, z);
    if (k > 0) h += (BANK_Y + Math.max(rise(STRAND_SOUTH, x, z, 60), rise(LINK_END, x, z, 26)) - h) * k;
  }
  // road beds: the stretch that is nearest decides, so that the ground under a bend or the foot
  // of a ramp is level with the road drawn there and not dragged down by the next stretch
  let bed = 0;
  let sum = 0;
  let most = 0;
  for (const s of roadSegments) {
    if (x < Math.min(s.a.x, s.b.x) - 16 || x > Math.max(s.a.x, s.b.x) + 16 || z < Math.min(s.a.z, s.b.z) - 16 || z > Math.max(s.a.z, s.b.z) + 16) continue;
    const { d, t } = segDistance({ x, z }, s.a, s.b);
    if (d > 16) continue;
    const y = s.a.y + (s.b.y - s.a.y) * t;
    const k = smooth(16, s.w, d);
    const near = k / (d + 0.3) ** 3;
    bed += y * near;
    sum += near;
    most = Math.max(most, k);
  }
  if (sum > 0) h += (bed / sum - h) * most;
  // bridge abutments: the banks meet the deck
  const ax = Math.abs(x - RIVER.cx);
  if (ax > RIVER.half + 4 && Math.abs(z - BRIDGE.z) < 30 && x > BRIDGE.x0 - 30 && x < BRIDGE.x1 + 30) {
    const near = smooth(30, 8, Math.abs(z - BRIDGE.z));
    const ramp = smooth(RIVER.half + 4, RIVER.half + 30, ax);
    h = Math.max(h, (BRIDGE.y - 0.3) * near * (1 - ramp * 0.25) - 0.5);
  }
  return h;
}

/** Every roadside house: walls, floors, steps and yard fences. */
export const homeField = new HomeField(VILLAGES.flatMap((v) => v.homes), groundHeight);

/** Map bounds of the walkable, drawn world. */
export const WORLD = { x0: -980, x1: 1890, z0: -880, z1: 860 };
/** How far east the map went before the town grew past the moat. */
export const OLD_EAST = 560;
