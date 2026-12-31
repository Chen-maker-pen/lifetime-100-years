// The newer half of Mandalay, as plain data: the grid of streets east of the
// moat, Kan Lal Road between its two ponds, Pathein Gyi with its clock tower,
// and Yankin Hill at the end of it all; and the markets west of the moat.
// 19th Street leaves the palace's east gate and everything on the way lies
// straight along it, only closer together than in life: out of the
// city past the lakes, six hundred metres of open rice fields, then the town.
// Metres; +x is east,
// +z is south. No three.js here, and nothing imported from places.ts, which
// reads this file.

export interface P2 { x: number; z: number; }
export interface Rect { x0: number; x1: number; z0: number; z1: number; }

const BANK = 1.2;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (e0: number, e1: number, x: number) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

/** 19th Street, and everything beyond it, runs along this line. */
export const AXIS = -234;
/** Where the road from Mandalay and the ring road come in to Pathein Gyi, a little before its arch. */
export const TOWN_GATE = 1340;

// ---------------------------------------------------------------------------
// Streets

export interface NamedStreet { a: P2; b: P2; w: number; my: string; en: string; }
const S = (ax: number, az: number, bx: number, bz: number, w: number, my: string, en: string): NamedStreet => ({ a: { x: ax, z: az }, b: { x: bx, z: bz }, w, my, en });
export const EAST_STREETS: NamedStreet[] = [
  S(366, AXIS, 640, AXIS, 11, '၁၉ လမ်း', '19th Street'),
  S(366, -300, 610, -300, 8, '၁၅ လမ်း', '15th Street'),
  S(366, -168, 610, -168, 8, '၂၂ လမ်း', '22nd Street'),
  S(352, -108, 610, -108, 9, '၂၆ လမ်း', '26th Street'),
  S(440, 0, 520, 0, 8, '၃၀ လမ်း', '30th Street'),
  S(440, -300, 440, 0, 8, '၆၄ လမ်း', '64th Street'),
  S(520, -300, 520, 0, 9, '၆၂ လမ်း', '62nd Street'),
  S(610, -300, 610, -108, 8, '၅၈ လမ်း', '58th Street'),
  // Pathein Gyi
  S(TOWN_GATE, AXIS, 1530, AXIS, 10, 'ပုသိမ်ကြီး လမ်းမ', 'Pathein Gyi Main Road'),
  S(1440, -288, 1440, -180, 8, 'နာရီစင် လမ်း', 'Clock Tower Road'),
  S(1390, -288, 1490, -288, 6, 'ဘုရား လမ်း', 'Pagoda Road'),
  S(1390, -180, 1490, -180, 6, 'ဈေး လမ်း', 'Market Road'),
  S(1390, -288, 1390, -180, 6, 'ကျောင်း လမ်း', 'School Road'),
  S(1490, -288, 1490, -180, 6, 'တောင်ခြေ လမ်း', 'Foothill Road'),
];

/** Ground between the houses: town blocks, for the yards, the homes behind the shops and the map. */
export const EAST_BLOCKS: Rect[] = [
  { x0: 372, x1: 628, z0: -322, z1: -86 },
  { x0: 372, x1: 545, z0: -86, z1: 18 },
  { x0: 1372, x1: 1508, z0: -306, z1: -162 },
];

// ---------------------------------------------------------------------------
// The two ponds that Kan Lal Road ("between the lakes") passes between

export const PONDS = [{ x: 700, z: AXIS - 55, rx: 50, rz: 37 }, { x: 700, z: AXIS + 55, rx: 50, rz: 37 }];
/** More than 0 in a pond, growing towards its middle. */
export function pondDepth(x: number, z: number) {
  if (x < 630 || x > 770) return -1;
  let best = -1;
  for (const p of PONDS) {
    const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz;
    if (Math.abs(dx) > 1.4 || Math.abs(dz) > 1.4) continue;
    best = Math.max(best, 1 + Math.sin(Math.atan2(dz, dx) * 3 + p.z) * 0.03 - Math.hypot(dx, dz));
  }
  return best;
}

// ---------------------------------------------------------------------------
// Pathein Gyi

/** The clock tower, on its own square at the town's crossroads. */
export const TOWN_CLOCK: P2 = { x: 1457, z: -253 };
export const CLOCK_SQUARE: Rect = { x0: 1447.4, x1: 1468, z0: -264, z1: -242.4 };
export const TOWN_PAGODA = { x: 1417, z: -266, half: 9 };

// ---------------------------------------------------------------------------
// Markets: three beside the river west of the moat, one in Pathein Gyi

export interface Market { id: string; x: number; z: number; /** Half its width across and along. */ hx: number; hz: number; floors: number; /** The way its front faces, along x. */ face: 1 | -1; wall: string; trim: string; my: string; en: string; }
export const MARKETS: Market[] = [
  { id: 'kaingdan', x: 82, z: -325, hx: 14, hz: 20, floors: 2, face: 1, wall: '#d9b98c', trim: '#7a3b26', my: 'ကိုင်းတန်းဈေး', en: 'Kaing Dan Market' },
  { id: 'yadanarbon', x: 82, z: -274, hx: 14, hz: 23, floors: 3, face: 1, wall: '#dfe5dc', trim: '#2f6b57', my: 'ရတနာပုံဈေး', en: 'Yadanarbon Market' },
  { id: 'zegyo', x: 82, z: -174, hx: 14, hz: 36, floors: 4, face: 1, wall: '#f0e2bd', trim: '#a3312a', my: 'ဈေးချိုတော်', en: 'Zegyo Market' },
  { id: 'patheingyi', x: 1468, z: -206, hx: 13, hz: 12, floors: 1, face: -1, wall: '#e6d3b0', trim: '#355f7a', my: 'ပုသိမ်ကြီးဈေး', en: 'Pathein Gyi Market' },
];

// ---------------------------------------------------------------------------
// Yankin Hill

export const YANKIN = { x: 1730, z: AXIS, r: 118, height: 40, /** Level top, as a share of the radius. */ top: 0.26 };
/** Where the road from Pathein Gyi reaches the hill. */
export const YANKIN_FOOT: P2 = { x: 1590, z: AXIS };
/** The covered stairway straight up the west side: foot and top. */
export const YANKIN_STAIR = { z: AXIS, x0: YANKIN.x - YANKIN.r - 2, x1: YANKIN.x - YANKIN.r * YANKIN.top + 1, width: 4.2 };
export const YANKIN_SUMMIT = { x: 1740, z: AXIS, half: 12, rise: 0.8 };
export const YANKIN_TOP: P2 = { x: 1717, z: AXIS - 20 };
export const YANKIN_ROAD_WIDTH = 6.4;

function slope(u: number) {
  if (u >= 1) return 0;
  const t = clamp((1 - u) / (1 - YANKIN.top));
  return YANKIN.height * (0.5 * t + 0.5 * t * t * (3 - 2 * t));
}
function shareAt(h: number) {
  let a = YANKIN.top, b = 1;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (slope(m) > h) a = m; else b = m; }
  return (a + b) / 2;
}

/** Once round the hill by the south and east, always climbing at one easy grade; the west side is left to the stairway. */
export const YANKIN_ROAD: (P2 & { y: number })[] = (() => {
  const from = 2.5, to = -2.45, n = 90;
  let up = Array.from({ length: n + 1 }, (_, i) => i / n);
  let line: P2[] = [];
  for (let round = 0; round < 8; round++) {
    line = [YANKIN_FOOT, { x: 1594, z: AXIS + 14 }, { x: 1606, z: AXIS + 38 }, { x: 1620, z: AXIS + 58 }];
    const first = line.length;
    for (let i = 0; i <= n; i++) {
      const a = from + (to - from) * i / n;
      const u = shareAt(YANKIN.height * up[i]) + 0.03 * (1 - up[i]);
      line.push({ x: YANKIN.x + Math.cos(a) * u * YANKIN.r, z: YANKIN.z + Math.sin(a) * u * YANKIN.r });
    }
    line.push(YANKIN_TOP);
    const run = [0];
    for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
    const s0 = run[first], s1 = run[first + n];
    up = up.map((_, i) => (run[first + i] - s0) / (s1 - s0));
  }
  // evenly spaced, about every two metres
  const run = [0];
  for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
  const L = run[run.length - 1], s0 = run[4], s1 = run[4 + n];
  const out: (P2 & { y: number })[] = [];
  const m = Math.round(L / 2);
  for (let i = 0, k = 1; i <= m; i++) {
    const s = L * i / m;
    while (k < line.length - 1 && run[k] < s) k++;
    const t = clamp((s - run[k - 1]) / (run[k] - run[k - 1] || 1)), a = line[k - 1], b = line[k];
    out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: BANK + YANKIN.height * clamp((s - s0) / (s1 - s0)) });
  }
  // round off the corners at the foot and the top
  for (let pass = 0; pass < 6; pass++) for (let i = 1; i < out.length - 1; i++) {
    out[i].x = (out[i - 1].x + out[i].x * 2 + out[i + 1].x) / 4;
    out[i].z = (out[i - 1].z + out[i].z * 2 + out[i + 1].z) / 4;
  }
  return out;
})();

/** Height of the stairway above the plain at x, or null off its ends. */
export function yankinStair(x: number) {
  const { x0, x1 } = YANKIN_STAIR;
  return x < x0 || x > x1 ? null : YANKIN.height * (x - x0) / (x1 - x0);
}

export const YANKIN_RECT: Rect = { x0: YANKIN.x - YANKIN.r - 12, x1: YANKIN.x + YANKIN.r + 10, z0: YANKIN.z - YANKIN.r - 10, z1: YANKIN.z + YANKIN.r + 10 };
const COLS = YANKIN_RECT.x1 - YANKIN_RECT.x0 + 1;
const ROWS = YANKIN_RECT.z1 - YANKIN_RECT.z0 + 1;
/** The hill as it is walked: the slope with the road and the stairs cut into it, on a one-metre grid. */
const grid = (() => {
  const CELL = 20;
  const near = new Map<string, (P2 & { y: number })[]>();
  for (const p of YANKIN_ROAD) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const k = `${Math.floor(p.x / CELL) + a},${Math.floor(p.z / CELL) + b}`;
    const list = near.get(k);
    if (list) list.push(p); else near.set(k, [p]);
  }
  const out = new Float32Array(COLS * ROWS);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const x = YANKIN_RECT.x0 + i, z = YANKIN_RECT.z0 + j;
    const u = Math.hypot(x - YANKIN.x, z - YANKIN.z) / YANKIN.r;
    const rough = smooth(1, 0.82, u) * smooth(YANKIN.top + 0.03, 0.45, u);
    let h = slope(u) + rough * (Math.sin(x * 0.08 + Math.sin(z * 0.06) * 1.6) * 1.5 + Math.sin(z * 0.11 - x * 0.05) * 1.1 + Math.sin(x * 0.27 + z * 0.21) * 0.4);
    let best = Infinity, sum = 0, weight = 0;
    for (const p of near.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const d = Math.hypot(p.x - x, p.z - z);
      best = Math.min(best, d);
      const w = 1 / (0.4 + d) ** 6;
      sum += w * (p.y - BANK);
      weight += w;
    }
    if (weight) h += (sum / weight - h) * smooth(15, 5.6, best);
    const s = yankinStair(x);
    if (s !== null) h += (s - h) * smooth(11, 3.8, Math.abs(z - YANKIN_STAIR.z));
    out[j * COLS + i] = Math.max(0, h);
  }
  return out;
})();

/** Height of Yankin Hill above the plain. */
export function yankinHeight(x: number, z: number) {
  const u = x - YANKIN_RECT.x0, v = z - YANKIN_RECT.z0;
  if (u < 0 || v < 0 || u >= COLS - 1 || v >= ROWS - 1) return 0;
  const i = Math.floor(u), j = Math.floor(v), a = j * COLS + i, fu = u - i, fv = v - j;
  return (grid[a] * (1 - fu) + grid[a + 1] * fu) * (1 - fv) + (grid[a + COLS] * (1 - fu) + grid[a + COLS + 1] * fu) * fv;
}

// ---------------------------------------------------------------------------
// The ground

/** Level land of the eastern town and the fields round Pathein Gyi: 0 (as it was) to 1 (flat). */
export const eastPlain = (x: number, z: number) => Math.max(
  smooth(500, 520, x) * smooth(1875, 1855, x) * smooth(-500, -460, z) * smooth(-70, -96, z),
  smooth(360, 385, x) * smooth(680, 650, x) * smooth(50, 22, z) * smooth(-130, -100, z),
);

/** Cuts the ponds in and raises Yankin Hill. */
export function eastShape(x: number, z: number, h: number) {
  if (x < 630 || z > -80) return h;
  const d = pondDepth(x, z);
  if (d > -0.05) h += (-1.9 - h) * smooth(-0.05, 0.16, d);
  return h + yankinHeight(x, z);
}

/** True where nothing wild may grow or be built. */
export function eastKept(x: number, z: number, pad = 0) {
  if (x < 60 || z < -400 || z > 30) return false;
  if (x < 104 && MARKETS.some((m) => Math.abs(x - m.x) < m.hx + 9 + pad && Math.abs(z - m.z) < m.hz + 2 + pad)) return true;
  if (x < 360) return false;
  if (pondDepth(x, z) > -0.1) return true;
  if (Math.abs(z - YANKIN_STAIR.z) < 5 + pad && x > YANKIN_STAIR.x0 - 16 && x < YANKIN_STAIR.x1 + 4) return true;
  return Math.hypot(x - YANKIN_SUMMIT.x, z - YANKIN_SUMMIT.z) < 22 + pad || Math.hypot(x - YANKIN_TOP.x, z - YANKIN_TOP.z) < 12 + pad;
}

// ---------------------------------------------------------------------------
// Where a taxi can be asked to go

/** Kerbside points beside a road, with the name of the place there. */
export const CITY_PLACES: { at: P2; name: [string, string] }[] = [
  { at: { x: 1443.5, z: -243 }, name: ['ပုသိမ်ကြီး နာရီစင်', 'the Pathein Gyi clock tower'] },
  { at: { x: 1444.5, z: -206 }, name: ['ပုသိမ်ကြီးဈေး', 'Pathein Gyi Market'] },
  { at: { x: 1584, z: AXIS + 4 }, name: ['ရန်ကင်းတောင် စောင်းတန်း', 'the Yankin Hill stairway'] },
  { at: { x: YANKIN_TOP.x, z: YANKIN_TOP.z }, name: ['ရန်ကင်းတောင်တော်', 'the top of Yankin Hill'] },
  { at: { x: 700, z: AXIS + 4 }, name: ['ကန်လယ်လမ်း', 'Kan Lal Road'] },
  { at: { x: 61.5, z: 210 }, name: ['နေဝင်ချိန်ကြည့်စင်', 'the Sunset Terrace on the river'] },
  { at: { x: 62.5, z: -250 }, name: ['ကမ်းနားလမ်း၊ ဈေးနောက်ဘက်', 'Strand Road, behind the markets'] },
  { at: { x: 1062, z: AXIS - 26 }, name: ['လမ်းလယ် လက်ဖက်ရည်ဆိုင်', 'the halfway tea house'] },
  { at: { x: 107, z: -174 }, name: ['ဈေးချိုတော်', 'Zegyo Market'] },
  { at: { x: 107, z: -274 }, name: ['ရတနာပုံဈေး', 'Yadanarbon Market'] },
  { at: { x: 107, z: -325 }, name: ['ကိုင်းတန်းဈေး', 'Kaing Dan Market'] },
  { at: { x: 238, z: -171 }, name: ['နန်းတော်', 'the Royal Palace'] },
  { at: { x: 404, z: -104.5 }, name: ['ဟီလ်တန် မန္တလေး', 'the Hilton Mandalay'] },
  { at: { x: 480, z: -111.5 }, name: ['မန္တလေး ဆွမ်း ဟိုတယ်', 'the Mandalay Swan Hotel'] },
  { at: { x: 113, z: -400 }, name: ['မန္တလေးဟေးလ် ရီဆော့', 'Mandalay Hill Resort'] },
  { at: { x: 480, z: -239 }, name: ['ရွှေမြို့တော် ဟိုတယ်', 'Golden City Hotel'] },
  { at: { x: 443.5, z: -56 }, name: ['မင်္ဂလာမန္တလေး ကွန်ဒို', 'Mingalar Mandalay condos'] },
  { at: { x: 402, z: -229 }, name: ['နန်းရှေ့ ကွန်ဒို', 'Palace East Condo'] },
  { at: { x: 480, z: -229 }, name: ['ကန်တော်မြင် ကွန်ဒို', 'Lakeview Condo'] },
  { at: { x: 566, z: -229 }, name: ['ရန်ကင်းမြင် ကွန်ဒို', 'Yankin View Condo'] },
];
