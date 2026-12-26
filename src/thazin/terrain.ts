import * as THREE from 'three';
import { PADS, PLOT, RIVER, riverCenter } from './farm/layout';
import { GREEN, GROUND, PADDY, THAZIN_HOMES, THAZIN_LANES } from '../open/thazin';

// Layout of the Thazin Village street slice, in metres. +x is east (paddies),
// -x is west (house and yard), -z is north along the village path.
export const WATER_Y = -0.2;
export const HOUSE = { x0: -17, x1: -10, z0: -7.5, z1: -0.5, floor: 1.62, wallX: -11.6 };
export const STAIRS = { xTop: -10, xFoot: -7.2, z0: -4.6, z1: -3.4, steps: 8 };
export const FENCE = { x: -5.6, z0: -20, z1: 12, westX: -21 };
export const GATE = { z0: -4.75, z1: -3.25 };
export const PATH_HALF = 1.35;
export const START = { x: 1.6, z: 24, heading: 0 };
export const BOUNDS = { x0: -44, x1: GROUND.x1 - 1.5, z0: GROUND.z0, z1: GROUND.z1 - 1.5 };
export type Surface = 'dirt' | 'grass' | 'wood' | 'water';

const PATH_KNOTS: [number, number][] = [
  [3, 46], [2, 22], [0, 12], [-3, 2], [-3.2, -6], [-1.5, -15], [0.5, -24], [0, -34], [-3, -46], [-6, -66],
];
const curve = new THREE.CatmullRomCurve3(
  PATH_KNOTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
export const pathPoints = curve.getSpacedPoints(320).map((p) => new THREE.Vector2(p.x, p.z));

export function smooth(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function bundX(z: number) {
  return 6.2 + Math.sin(z * 0.1) * 0.4;
}

// Distance from the path centre line, precomputed on a 25 cm grid.
const GRID = { x0: GROUND.x0, z0: GROUND.z0, step: 0.25, nx: (GROUND.x1 - GROUND.x0) * 4, nz: (GROUND.z1 - GROUND.z0) * 4 };
const pathField = new Float32Array(GRID.nx * GRID.nz).fill(99);
/** The old village path and every lane of the new quarters. */
export const LANES: THREE.Vector2[][] = [pathPoints, ...THAZIN_LANES.map((l) => l.map((p) => new THREE.Vector2(p.x, p.z)))];
for (const points of LANES) {
  const a = new THREE.Vector2();
  const ab = new THREE.Vector2();
  const ap = new THREE.Vector2();
  const reach = 6;
  for (let i = 0; i < points.length - 1; i++) {
    a.copy(points[i]);
    ab.subVectors(points[i + 1], a);
    const lengthSq = ab.lengthSq() || 1;
    const minX = Math.min(a.x, points[i + 1].x) - reach;
    const maxX = Math.max(a.x, points[i + 1].x) + reach;
    const minZ = Math.min(a.y, points[i + 1].y) - reach;
    const maxZ = Math.max(a.y, points[i + 1].y) + reach;
    const i0 = Math.max(0, Math.floor((minX - GRID.x0) / GRID.step));
    const i1 = Math.min(GRID.nx - 1, Math.ceil((maxX - GRID.x0) / GRID.step));
    const j0 = Math.max(0, Math.floor((minZ - GRID.z0) / GRID.step));
    const j1 = Math.min(GRID.nz - 1, Math.ceil((maxZ - GRID.z0) / GRID.step));
    for (let j = j0; j <= j1; j++) {
      for (let ii = i0; ii <= i1; ii++) {
        ap.set(GRID.x0 + ii * GRID.step - a.x, GRID.z0 + j * GRID.step - a.y);
        const t = THREE.MathUtils.clamp(ap.dot(ab) / lengthSq, 0, 1);
        const d = Math.hypot(ap.x - ab.x * t, ap.y - ab.y * t);
        const k = j * GRID.nx + ii;
        if (d < pathField[k]) pathField[k] = d;
      }
    }
  }
}

export function pathDistance(x: number, z: number) {
  const gx = (x - GRID.x0) / GRID.step;
  const gz = (z - GRID.z0) / GRID.step;
  if (gx < 0 || gz < 0 || gx >= GRID.nx - 1 || gz >= GRID.nz - 1) return 99;
  const i = Math.floor(gx);
  const j = Math.floor(gz);
  const fx = gx - i;
  const fz = gz - j;
  const k = j * GRID.nx + i;
  const top = pathField[k] * (1 - fx) + pathField[k + 1] * fx;
  const bottom = pathField[k + GRID.nx] * (1 - fx) + pathField[k + GRID.nx + 1] * fx;
  return top * (1 - fz) + bottom * fz;
}

function baseHeight(x: number, z: number) {
  return 0.18 * Math.sin(x * 0.09 + 1.3) * Math.cos(z * 0.07)
    + 0.1 * Math.sin((x + z) * 0.13)
    + 0.04 * Math.sin(x * 0.5) * Math.sin(z * 0.43);
}

/** 1 along the stretch of the village that has paddies east of the path. */
export function paddyZ(z: number) {
  return smooth(PADDY.z0, PADDY.z0 + 1.5, z) * (1 - smooth(PADDY.z1 - 1.5, PADDY.z1, z));
}
const paddyX = (x: number) => 1 - smooth(PADDY.x1 - 1.5, PADDY.x1, x);

/** 0 on dry land, 1 on the flooded paddy floor. */
export function fieldFactor(x: number, z: number) {
  return smooth(0.45, 0.95, x - bundX(z)) * paddyX(x) * paddyZ(z);
}

function innerBund(x: number, z: number) {
  const zz = (((z - 4) % 16) + 16) % 16;
  const across = Math.min(zz, 16 - zz);
  const along = Math.abs(x - 24 - Math.sin(z * 0.07) * 0.3);
  return Math.max(1 - smooth(0.25, 0.55, across), 1 - smooth(0.25, 0.55, along));
}

/** Paddy bays that have been drained and filled with dry soil (the farming mood's own land). */
export const dryBeds: { x0: number; x1: number; z0: number; z1: number }[] = [];
export const BED_Y = -0.1;
/** 0 outside every dry bed, 1 well inside one. */
function dryBed(x: number, z: number) {
  let f = 0;
  for (const b of dryBeds) f = Math.max(f, smooth(0, 0.35, Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z)));
  return f;
}

export function groundHeight(x: number, z: number) {
  let h = baseHeight(x, z);
  h -= 0.06 * (1 - smooth(PATH_HALF - 0.3, PATH_HALF + 0.4, pathDistance(x, z)));
  // A flatter, packed yard around the stilt house.
  const yard = (1 - smooth(0, 2, Math.max(-19 - x, x + 6, 0) + Math.max(-10 - z, z - 2, 0)));
  h = THREE.MathUtils.lerp(h, 0.04 + h * 0.3, yard * 0.75);
  const dx = x - bundX(z);
  const bund = (1 - smooth(0.35, 0.85, Math.abs(dx))) * paddyZ(z);
  h = THREE.MathUtils.lerp(h, Math.max(h, 0.05) + 0.2, bund);
  const field = fieldFactor(x, z);
  if (field > 0) {
    const floor = -0.34 + Math.sin(x * 0.7) * Math.sin(z * 0.6) * 0.015;
    h = THREE.MathUtils.lerp(h, THREE.MathUtils.lerp(floor, -0.04, innerBund(x, z)), field);
  }
  if (dryBeds.length) h = THREE.MathUtils.lerp(h, BED_Y, dryBed(x, z));
  // Packed, levelled pads under the mill, market, field hut and house lot.
  const pad = padFactor(x, z);
  if (pad > 0) h = THREE.MathUtils.lerp(h, 0.04 + h * 0.3, pad * 0.8);
  // Tutorial plot: puddled floor a hand below the yard, inside a low earth bund.
  const o = plotOutside(x, z);
  if (o < 1) {
    h = THREE.MathUtils.lerp(h, PLOT_FLOOR, smooth(0.25, 0.55, -o));
    h = THREE.MathUtils.lerp(h, Math.max(h, PLOT_FLOOR + 0.3), 1 - smooth(0.12, 0.42, Math.abs(o + 0.1)));
  }
  // River: the village bank slopes down to a muddy bed, which deepens out
  // into the wide Ayeyarwady (Mandalay is on the far bank, west of here).
  const d = x - riverCenter(z);
  if (d < RIVER.half + RIVER.bank) {
    const bed = THREE.MathUtils.lerp(RIVER.bed + Math.sin(z * 0.4 + x) * 0.05, RIVER.deep, smooth(RIVER.half - 2, RIVER.half - 30, d));
    h = THREE.MathUtils.lerp(bed, h, smooth(RIVER.half - 1.2, RIVER.half + RIVER.bank, d));
  }
  return h;
}

/** Signed distance outside the tutorial plot rectangle (negative inside). */
export function plotOutside(x: number, z: number) {
  return Math.max(PLOT.x0 - x, x - PLOT.x1, PLOT.z0 - z, z - PLOT.z1);
}
export const PLOT_FLOOR = baseHeight((PLOT.x0 + PLOT.x1) / 2, (PLOT.z0 + PLOT.z1) / 2) - 0.12;

function padFactor(x: number, z: number) {
  let f = 0;
  for (const p of PADS) {
    const out = Math.max(p.x0 - x, x - p.x1, p.z0 - z, z - p.z1, 0);
    f = Math.max(f, 1 - smooth(0, 1.6, out));
  }
  return f;
}

/** True where the river is too deep to wade. */
export function deepWater(x: number, z: number) {
  return x - riverCenter(z) < RIVER.half + 1 && groundHeight(x, z) < RIVER.water - 0.32;
}

export function groundKind(x: number, z: number): Surface {
  if (dryBeds.length && dryBed(x, z) > 0.2) return 'dirt';
  if (fieldFactor(x, z) > 0.5 && groundHeight(x, z) < WATER_Y - 0.02) return 'water';
  if (x - riverCenter(z) < RIVER.half + RIVER.bank && groundHeight(x, z) < RIVER.water + 0.02) return 'water';
  if (plotOutside(x, z) < 0.3 || padFactor(x, z) > 0.6) return 'dirt';
  if (pathDistance(x, z) < PATH_HALF + 0.1 || (Math.abs(x - bundX(z)) < 0.7 && paddyZ(z) > 0.5) || greenFactor(x, z) > 0.6 || yardDirt(x, z) > 0.5) return 'dirt';
  return 'grass';
}

/** Swept earth round the pagoda of the south quarter. */
function greenFactor(x: number, z: number) {
  return 1 - smooth(GREEN.r - 3, GREEN.r, Math.hypot(x - GREEN.x, z - GREEN.z));
}

/** Packed earth between the gate and the stairs. */
export function yardDirt(x: number, z: number) {
  const walk = (1 - smooth(0.6, 1.1, Math.abs(z + 4))) * (1 - smooth(0, 0.6, Math.max(x + 9.2, -5.2 - x, 0)));
  const foot = 1 - smooth(1.2, 2.2, Math.hypot(x + 7.6, z + 4));
  return Math.max(walk, foot);
}

/** RGBA mask for the ground shader: r = dirt, g = wet earth. */
export const MASK = { x0: GROUND.x0, z0: GROUND.z0, width: GROUND.x1 - GROUND.x0, depth: GROUND.z1 - GROUND.z0, cols: 512, rows: 896 };
export function groundMask() {
  const data = new Uint8Array(MASK.cols * MASK.rows * 4);
  for (let j = 0; j < MASK.rows; j++) {
    for (let i = 0; i < MASK.cols; i++) {
      const x = MASK.x0 + (i + 0.5) / MASK.cols * MASK.width;
      const z = MASK.z0 + (j + 0.5) / MASK.rows * MASK.depth;
      const wobble = Math.sin(x * 2.1 + z * 0.7) * 0.12 + Math.sin(z * 3.3 - x) * 0.08;
      const path = 1 - smooth(PATH_HALF - 0.35, PATH_HALF + 0.3, pathDistance(x, z) + wobble);
      const dx = x - bundX(z);
      const bund = (1 - smooth(0.3, 0.6, Math.abs(dx) + wobble * 0.5)) * paddyZ(z);
      const river = 1 - smooth(RIVER.half + 0.6, RIVER.half + RIVER.bank + 0.6, x - riverCenter(z) + wobble);
      const plot = 1 - smooth(-0.1, 0.25, plotOutside(x, z) + wobble * 0.3);
      const pad = smooth(0.35, 0.8, padFactor(x, z) + wobble);
      const dirt = Math.max(path, bund, yardDirt(x, z + wobble) * 0.9, plot, pad * 0.85, river * 0.7, greenFactor(x, z + wobble) * 0.9);
      const wet = Math.max(smooth(0.3, 0.8, dx) * paddyX(x) * paddyZ(z), river * 0.9, (1 - smooth(-0.5, -0.2, plotOutside(x, z))) * 0.6, 0);
      const k = (j * MASK.cols + i) * 4;
      data[k] = Math.round(dirt * 255);
      data[k + 1] = Math.round(wet * 255);
      data[k + 2] = 0;
      data[k + 3] = 255;
    }
  }
  // the ground round each house of the new quarters is trodden bare
  for (const h of THAZIN_HOMES) {
    const reach = 6;
    const i0 = Math.max(0, Math.floor((h.x - reach - MASK.x0) / MASK.width * MASK.cols));
    const i1 = Math.min(MASK.cols - 1, Math.ceil((h.x + reach - MASK.x0) / MASK.width * MASK.cols));
    const j0 = Math.max(0, Math.floor((h.z - reach - MASK.z0) / MASK.depth * MASK.rows));
    const j1 = Math.min(MASK.rows - 1, Math.ceil((h.z + reach - MASK.z0) / MASK.depth * MASK.rows));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = MASK.x0 + (i + 0.5) / MASK.cols * MASK.width;
      const z = MASK.z0 + (j + 0.5) / MASK.rows * MASK.depth;
      const bare = 0.8 * (1 - smooth(3, reach, Math.hypot(x - h.x, z - h.z)));
      const k = (j * MASK.cols + i) * 4;
      data[k] = Math.max(data[k], Math.round(bare * 255));
    }
  }
  const texture = new THREE.DataTexture(data, MASK.cols, MASK.rows);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
