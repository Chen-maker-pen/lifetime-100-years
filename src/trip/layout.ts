// Chapter 3 map: Thazin Village on the west bank, the wide river running
// north–south, Mandalay on the east bank and the South Bridge far downstream.
// Metres; +x is east, +z is south (the top of the drawn map is -z).

export interface P2 { x: number; z: number; }
export interface P3 extends P2 { y: number; }

export const RIVER = { half: 55, bank: 7, water: 0 };
export const BANK_Y = 1.2;

/** Where things stand. */
export const SPOT = {
  mill: { x: -122, z: -6 },
  millDoor: { x: -112, z: -2 },
  /** The two weighed rice sacks wait on the mill platform. */
  sacks: [{ x: -109.2, z: 1.2 }, { x: -108.2, z: 2.0 }],
  utun: { x: -110.5, z: -0.6 },
  bahla: { x: -103.5, z: -2.5 },
  cart: { x: -104, z: 5.5, heading: Math.PI / 2 },
  /** Junction in front of the mill: one lane to the bus stop, one to the ghat. */
  junction: { x: -96, z: 6 },
  busStop: { x: -80, z: 34 },
  busCartPark: { x: -88, z: 37, heading: Math.PI },
  busBench: { x: -81.2, z: 31.6 },
  /** Where the bus stops: the kerb beside its rear rack. */
  busHalt: { x: -74.5, z: 36, heading: Math.PI },
  villageGhat: { x: -66, z: 0 },
  ghatCartPark: { x: -72, z: 5, heading: Math.PI / 2 },
  villageJetty: { x0: -66, x1: -50, z: 0, y: 1.25 },
  cityJetty: { x0: 50, x1: 66, z: 0, y: 1.25 },
  cityGhatTop: { x: 70, z: 2 },
  ghatTrishaws: [{ x: 76, z: 10, heading: -Math.PI / 2 }, { x: 80, z: 11.5, heading: -Math.PI / 2 }],
  boatman: { x: -53.5, z: 2.2 },
  /** Ferry moored against the jetty ends. */
  ferryVillage: { x: -44.4, z: 0, heading: -Math.PI / 2 },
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
  palace: { x: 238, z: -178, half: 62, moat: 14 },
  palaceGate: { x: 238, z: -98 },
  teaShop: { x: 128, z: 15 },
};

/** Village houses (stilts and thatch), placed around the village lanes. */
export const HUTS: (P2 & { r: number; s: number })[] = [
  { x: -140, z: -40, r: 0.2, s: 1 }, { x: -125, z: -48, r: -0.1, s: 0.9 }, { x: -108, z: -38, r: 0.4, s: 1.1 },
  { x: -92, z: -46, r: 0.1, s: 1 }, { x: -150, z: -20, r: 1.5, s: 1.05 }, { x: -158, z: 4, r: 1.6, s: 0.95 },
  { x: -86, z: -24, r: -0.2, s: 0.9 }, { x: -80, z: -10, r: 1.4, s: 0.85 }, { x: -134, z: 22, r: -0.3, s: 1 },
  { x: -118, z: 30, r: 0.2, s: 0.9 }, { x: -100, z: 26, r: -0.15, s: 1 }, { x: -146, z: 38, r: 0.3, s: 1.1 },
  { x: -170, z: -36, r: 0.6, s: 1 }, { x: -76, z: -36, r: 0.3, s: 0.9 }, { x: -165, z: 26, r: 1.2, s: 1 },
  { x: -128, z: -66, r: 0.1, s: 1 }, { x: -100, z: -64, r: -0.2, s: 0.95 },
];

export interface RoadPoint extends P3 {}
const R = (x: number, z: number, y = BANK_Y): RoadPoint => ({ x, z, y });

/** The bus route: village stop, down the riverside road, round the forested hills, over the South Bridge, up into town. */
export const BRIDGE = { z: 232, x0: -78, x1: 78, y: 9.2 };
export const BUS_ROUTE: RoadPoint[] = [
  R(-74.5, -70), R(-74.5, 36), R(-73, 70), R(-71, 110), R(-76, 140), R(-84, 160), R(-86, 182), R(-82, 205), R(-80, 224, 8.8),
  R(-74, 232, BRIDGE.y), R(74, 232, BRIDGE.y), R(80, 224, 8.8), R(88, 205, 7), R(96, 182, 4.5), R(98, 150, 2.2), R(96, 118),
  R(104, 92), R(124, 72), R(140, 60), R(148, 56), R(154, 55),
];
/** The forest halt where the bus picks up a passenger. */
export const FOREST_HALT = 7; // index into BUS_ROUTE (the bus pauses as it passes this point)
export const BUS_STOP_INDEX = 1;

/** Lanes the ox cart follows from the mill. */
export const CART_TO_BUS: P2[] = [SPOT.cart, SPOT.junction, { x: -92, z: 20 }, { x: -88, z: 32 }, SPOT.busCartPark];
export const CART_TO_GHAT: P2[] = [SPOT.cart, SPOT.junction, { x: -84, z: 5 }, SPOT.ghatCartPark];

/** Town streets. */
export const STREETS: { a: P2; b: P2; w: number }[] = [
  { a: { x: 66, z: 4 }, b: { x: 238, z: 4 }, w: 9 }, // Merchant Street (ghat road)
  { a: { x: 118, z: 4 }, b: { x: 118, z: 54 }, w: 7 }, // bus station road
  { a: { x: 118, z: 54 }, b: { x: 160, z: 54 }, w: 7 },
  { a: { x: 238, z: 4 }, b: { x: 238, z: -98 }, w: 10 }, // palace boulevard
  { a: { x: 150, z: 4 }, b: { x: 150, z: -60 }, w: 6 },
  { a: { x: 150, z: -60 }, b: { x: 238, z: -60 }, w: 6 },
  { a: { x: 86, z: 4 }, b: { x: 86, z: -50 }, w: 5 },
  { a: { x: 180, z: 4 }, b: { x: 180, z: 54 }, w: 5 },
];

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

function mound(x: number, z: number, cx: number, cz: number, r: number, h: number) {
  const d2 = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r);
  return h * Math.exp(-d2);
}

/** Hills before the road and river are cut into them. */
function hills(x: number, z: number) {
  let h = 0;
  // the southern hills either side of the bridge
  h += mound(x, z, -150, 230, 70, 26) + mound(x, z, -95, 280, 60, 22) + mound(x, z, -120, 175, 40, 12);
  h += mound(x, z, 150, 240, 70, 24) + mound(x, z, 100, 290, 60, 20) + mound(x, z, 170, 180, 45, 10);
  h += mound(x, z, -210, -120, 90, 18) + mound(x, z, -250, 60, 80, 14);
  h += mound(x, z, -70, 255, 30, 9) + mound(x, z, 70, 255, 30, 9);
  // gentle roll everywhere
  h += Math.sin(x * 0.031 + z * 0.017) * 0.35 + Math.sin(z * 0.043 - x * 0.012) * 0.3;
  return h;
}

/** River bed and banks. */
function riverShape(x: number, h: number) {
  const ax = Math.abs(x);
  if (ax >= RIVER.half + RIVER.bank) return h;
  if (ax <= RIVER.half - 4) return -3;
  const t = smooth(RIVER.half - 4, RIVER.half + RIVER.bank, ax);
  return -3 + (h + 3) * t;
}

const roadSegments: { a: RoadPoint; b: RoadPoint; w: number }[] = [];
for (let i = 1; i < BUS_ROUTE.length; i++) {
  const a = BUS_ROUTE[i - 1];
  const b = BUS_ROUTE[i];
  if (a.y === BRIDGE.y && b.y === BRIDGE.y) continue; // the bridge itself
  roadSegments.push({ a, b, w: 5 });
}

/** Terrain height, before anything is built on it. */
export function groundHeight(x: number, z: number) {
  let h = BANK_Y + hills(x, z);
  // keep the village and town flat
  const flatVillage = smooth(150, 110, Math.hypot(x + 112, z - 0));
  const flatTown = (x > 60 && x < 280 && z < 120 && z > -260) ? 1 : 0;
  const flat = Math.max(flatVillage, flatTown * smooth(140, 100, z) * smooth(-260, -240, z));
  h = h * (1 - flat) + BANK_Y * flat;
  // road beds
  for (const s of roadSegments) {
    const { d, t } = segDistance({ x, z }, s.a, s.b);
    if (d > 14) continue;
    const y = s.a.y + (s.b.y - s.a.y) * t;
    const k = smooth(14, s.w, d);
    h = h * (1 - k) + y * k;
  }
  // bridge abutments: the hills meet the deck
  const nearBridge = smooth(30, 8, Math.abs(z - BRIDGE.z));
  if (Math.abs(x) > RIVER.half + 4 && Math.abs(x) < 95) {
    const ramp = smooth(RIVER.half + 4, 80, Math.abs(x));
    h = Math.max(h, (BRIDGE.y - 0.3) * nearBridge * (1 - ramp * 0.2) - 0.5);
  }
  return riverShape(x, h);
}

/** Map bounds of the walkable, drawn world. */
export const WORLD = { x0: -330, x1: 360, z0: -330, z1: 360 };
