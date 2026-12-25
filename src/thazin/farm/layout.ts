// Where the five farming places sit in Thazin Village, in metres, using the
// street slice's axes (+x east toward the paddies, -z north up the path).
// Pure data: no three.js here, so game logic and a future server can share it.

/** Tutorial plot: a small bunded rectangle, already puddled and ready to plant. */
export const PLOT = {
  x0: -18, x1: -11, z0: 15, z1: 21,
  /** Each row (တန်း) is a band of three hill lines 25 cm apart. */
  rows: [16.4, 18, 19.6],
  rowX0: -17.3, rowX1: -11.7,
  lines: 3, lineGap: 0.25, hillGap: 0.25,
};

/** Field shelter beside the plot, where the tutorial tools are left. */
export const HUT = { x0: -22.6, x1: -20.4, z0: 16.9, z1: 19.3 };

/** The village bank of the Ayeyarwady: `x + half` is the water's edge; the river runs ~280 m west to Mandalay. */
export const RIVER = { x: -37, amp: 1.6, freq: 0.06, half: 3.4, bank: 3, water: -0.55, bed: -1.35, deep: -3.6, width: 280 };
export function riverCenter(z: number) {
  return RIVER.x + Math.sin(z * RIVER.freq) * RIVER.amp;
}
/** Stone steps down to the water where pots are filled. */
export const GHAT_Z = 18;
export const GHAT_X = riverCenter(GHAT_Z) + RIVER.half + 1.5;

/** Huller shed (ဆန်စက်) beside the path, north of the yard fence. */
export const MILL = { x0: -15.5, x1: -9.5, z0: -34, z1: -28.5 };

/** Village market (ရွာဈေး): stalls facing the path. */
export const MARKET = {
  x0: -14.5, x1: -5.4, z0: -50.5, z1: -37.5,
  rice: { x: -8.2, z: -40.6 },
  supply: { x: -8.2, z: -46 },
  produce: { x: -12.6, z: -48.6 },
};

/** House lot (အိမ်ဆောက်မယ့်ကွက်). Post 0 is the main post, ဦးသျှောင်တိုင်. */
export const LOT = {
  x0: -30.5, x1: -22.5, z0: -14.5, z1: -5.5,
  posts: [[-28.5, -12.5], [-24.5, -12.5], [-28.5, -10], [-24.5, -10], [-28.5, -7.5], [-24.5, -7.5]] as [number, number][],
  floorY: 1.4,
};

/** Sleeping mat in the family stilt house (floor at 1.62 m). */
export const BED = { x: -14, z: -4, y: 1.62 };

export const FARM_START = { x: -8.6, z: 22.5, heading: Math.PI / 2 };

/** Flattened, packed-earth pads under the buildings. */
export const PADS: { x0: number; x1: number; z0: number; z1: number }[] = [HUT, MILL, MARKET, LOT];

export type TargetId =
  | 'pick:seedlings' | 'pick:yoke' | 'pick:sickle'
  | `row:${number}` | 'river' | 'mill' | 'market:rice' | 'market:supply'
  | `post:${number}` | 'floor' | 'bed';

export interface Target {
  id: TargetId;
  x: number; z: number;
  /** Half-length along x for row targets (a segment, not a point). */
  halfX?: number;
  radius: number;
  /** Feet must be above this height (the bed is upstairs). */
  minY?: number;
}

export const TARGETS: Target[] = [
  { id: 'pick:seedlings', x: -18.75, z: 18.2, radius: 1.2 },
  { id: 'pick:yoke', x: -20.1, z: 16.5, radius: 1.2 },
  { id: 'pick:sickle', x: -20.2, z: 19.6, radius: 1.1 },
  ...PLOT.rows.map((z, i) => ({
    id: `row:${i}` as TargetId, x: (PLOT.rowX0 + PLOT.rowX1) / 2, z, halfX: (PLOT.rowX1 - PLOT.rowX0) / 2, radius: 0.85,
  })),
  { id: 'river', x: GHAT_X, z: GHAT_Z, radius: 2.4 },
  { id: 'mill', x: MILL.x1 + 0.9, z: (MILL.z0 + MILL.z1) / 2, radius: 2.4 },
  { id: 'market:rice', x: MARKET.rice.x + 1.6, z: MARKET.rice.z, radius: 2 },
  { id: 'market:supply', x: MARKET.supply.x + 1.6, z: MARKET.supply.z, radius: 2 },
  ...LOT.posts.map(([x, z], i) => ({ id: `post:${i}` as TargetId, x, z, radius: 1.1 })),
  { id: 'floor', x: (LOT.posts[0][0] + LOT.posts[1][0]) / 2, z: -10, radius: 3.2 },
  { id: 'bed', x: BED.x, z: BED.z, radius: 1.6, minY: 1.2 },
];

/** Place names for the HUD, nearest first within each radius. */
export const PLACES = [
  { name: 'ကိုယ့်လယ်ကွက်', en: 'Your plot', x: -16, z: 18, radius: 9 },
  { name: 'မြစ်ကမ်း', en: 'Riverbank', x: GHAT_X - 2, z: GHAT_Z, radius: 9 },
  { name: 'ဆန်စက်', en: 'Rice mill', x: -12.5, z: -31, radius: 9 },
  { name: 'ရွာဈေး', en: 'Village market', x: -9.5, z: -44, radius: 10 },
  { name: 'အိမ်ဆောက်မယ့်ကွက်', en: 'House lot', x: -26.5, z: -10, radius: 8 },
  { name: 'အိမ်', en: 'Family house', x: -13.5, z: -4, radius: 7 },
  { name: 'တောင်ပိုင်း စေတီ', en: 'South quarter pagoda', x: 32, z: 138, radius: 16 },
  { name: 'ကားလမ်းမကြီး ထွက်ပေါက်', en: 'Way out to the main road', x: -6.2, z: -73, radius: 9 },
  { name: 'အရှေ့တန်း', en: 'East row', x: 72, z: -5, radius: 24 },
  { name: 'အရှေ့တန်း', en: 'East row', x: 72, z: 45, radius: 24 },
  { name: 'တောင်ပိုင်း', en: 'South quarter', x: 25, z: 125, radius: 95 },
];

/** The loose board on the family house veranda (floor at 1.62 m), mended in chapter 2. */
export const LOOSE = { x0: -11.3, x1: -10.25, z: -1.9, y: 1.62 };
