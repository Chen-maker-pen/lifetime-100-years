// Village houses as plain data: where each one stands, what blocks a walker,
// which floors and steps carry one, and what stops the camera. No three.js,
// so the farm's physics, chapter 3 and tests share it.
//
// A house's own frame: the front faces +z (veranda, then steps down to the
// yard, then the yard fence with a gap), the back wall is at -z.

export interface P2 { x: number; z: number; }
export type HomeKind = 'thatch' | 'timber' | 'brick' | BoughtKind;
/** Houses only the store sells (src/estate); no village has one. */
export type BoughtKind = 'bungalow' | 'teak' | 'villa' | 'mansion';
export interface Home extends P2 { r: number; kind: HomeKind; /** 0..1, picks colours and props. */ v: number; }

export interface HomeShape {
  w: number; d: number; porch: number; floor: number;
  /** Wall top above the floor. */
  wall: number;
  steps: number; tread: number; stairHalf: number; doorHalf: number;
  /** Roof ridge height above the ground. */
  ridge: number;
  /** Height of the closed upper storey, if there is one. */
  upper: number;
  /** Furniture that cannot be walked through, beside the bed: x0, x1, z0, z1. */
  solids?: [number, number, number, number][];
}
export const SHAPES: Record<HomeKind, HomeShape> = {
  thatch: { w: 5.8, d: 4.6, porch: 1.8, floor: 1.4, wall: 2.3, steps: 7, tread: 0.27, stairHalf: 0.62, doorHalf: 0.62, ridge: 5.9, upper: 0 },
  timber: { w: 7.4, d: 5.6, porch: 2, floor: 1.6, wall: 2.6, steps: 8, tread: 0.27, stairHalf: 0.7, doorHalf: 0.66, ridge: 6.6, upper: 0 },
  brick: { w: 8, d: 6.2, porch: 2, floor: 0.36, wall: 2.9, steps: 2, tread: 0.34, stairHalf: 1.1, doorHalf: 0.68, ridge: 7.7, upper: 2.5 },
  bungalow: { w: 9, d: 7, porch: 2.4, floor: 0.45, wall: 3, steps: 2, tread: 0.34, stairHalf: 1.3, doorHalf: 0.75, ridge: 6.2, upper: 0, solids: [[2.9, 4.3, -1.2, 1.4]] },
  teak: { w: 10, d: 7.6, porch: 2.6, floor: 1.7, wall: 3, steps: 8, tread: 0.29, stairHalf: 1.1, doorHalf: 0.78, ridge: 9, upper: 0, solids: [[3.4, 4.8, -1.2, 1.4]] },
  villa: { w: 10.6, d: 8, porch: 2.4, floor: 0.36, wall: 3.1, steps: 2, tread: 0.36, stairHalf: 1.6, doorHalf: 0.85, ridge: 6.9, upper: 3.1, solids: [[3.7, 5.1, -1.2, 1.4]] },
  mansion: { w: 12, d: 9, porch: 3, floor: 0.72, wall: 3.5, steps: 4, tread: 0.34, stairHalf: 1.8, doorHalf: 0.9, ridge: 10.4, upper: 3.2, solids: [[4.4, 5.8, -1.2, 1.4]] },
};
/** Yard fence: distance in front of the last step, half length and the gap for the gate. */
export const YARD = { ahead: 1.1, half: 5.4, gap: 1.25, height: 1.1 };

/** What stands in the front yard, and on which side of the steps. */
export type YardProp = 'jars' | 'hay' | 'banana' | 'laundry';
const PROPS: YardProp[] = ['jars', 'hay', 'banana', 'laundry'];
export function yardProp(h: Home): { prop: YardProp; x: number; z: number; r: number } {
  const prop = PROPS[Math.floor(h.v * 97) % 4];
  const side = Math.floor(h.v * 31) % 2 ? 1 : -1;
  return { prop, x: side * 3.9, z: frontZ(SHAPES[h.kind]) + 1.3, r: prop === 'hay' ? 1 : prop === 'laundry' ? 0 : 0.5 };
}

export const stairLength = (s: HomeShape) => s.steps * s.tread;
export const frontZ = (s: HomeShape) => s.d / 2 + s.porch;
export const fenceZ = (s: HomeShape) => frontZ(s) + stairLength(s) + YARD.ahead;

/** World point to the house's frame. */
export function toLocal(h: Home, x: number, z: number): P2 {
  const c = Math.cos(h.r);
  const s = Math.sin(h.r);
  const dx = x - h.x;
  const dz = z - h.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}
export function toWorld(h: Home, lx: number, lz: number): P2 {
  const c = Math.cos(h.r);
  const s = Math.sin(h.r);
  return { x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c };
}

const STEP = 0.45;
const PAD = 0.26;
const CELL = 24;

export class HomeField {
  private cells = new Map<string, number[]>();
  private bases: number[];

  /** With `yards` off a house stands by itself, without the village fence and what is kept in front of it. */
  constructor(readonly homes: Home[], private ground: (x: number, z: number) => number, private yards = true) {
    this.bases = homes.map(() => NaN);
    homes.forEach((h, i) => {
      for (let cx = Math.floor((h.x - 11) / CELL); cx <= Math.floor((h.x + 11) / CELL); cx++) {
        for (let cz = Math.floor((h.z - 11) / CELL); cz <= Math.floor((h.z + 11) / CELL); cz++) {
          const k = `${cx},${cz}`;
          const list = this.cells.get(k);
          if (list) list.push(i); else this.cells.set(k, [i]);
        }
      }
    });
  }

  /** Ground level the house is built on. */
  base(i: number) {
    if (Number.isNaN(this.bases[i])) this.bases[i] = this.ground(this.homes[i].x, this.homes[i].z);
    return this.bases[i];
  }

  private near(x: number, z: number) {
    return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
  }

  /** The step under a point of the stairs (above the base), or null off the stairs. */
  private step(s: HomeShape, lx: number, lz: number) {
    if (Math.abs(lx) > s.stairHalf) return null;
    const out = lz - frontZ(s);
    if (out < 0 || out > stairLength(s)) return null;
    return s.floor * (1 - (Math.floor(out / s.tread) + 1) / (s.steps + 1));
  }

  blocked(x: number, z: number, feet: number) {
    const list = this.near(x, z);
    if (!list) return false;
    for (const i of list) {
      const h = this.homes[i];
      const s = SHAPES[h.kind];
      const p = toLocal(h, x, z);
      const ax = Math.abs(p.x);
      if (ax > (this.yards ? YARD.half : s.w / 2) + PAD || p.z < -s.d / 2 - PAD || p.z > fenceZ(s) + PAD) continue;
      const y = feet - this.base(i);
      if (y > s.floor + s.wall) continue;
      // the yard fence, open at the gate
      if (this.yards && Math.abs(p.z - fenceZ(s)) < PAD && ax > YARD.gap && y < YARD.height) return true;
      const prop = yardProp(h);
      if (this.yards && prop.r && y < 1.2 && Math.hypot(p.x - prop.x, p.z - prop.z) < prop.r + PAD) return true;
      const st = this.step(s, p.x, p.z);
      if (st !== null) {
        if (st > y + STEP) return true;
        continue;
      }
      const inside = ax < s.w / 2 + PAD && p.z < frontZ(s) + PAD;
      if (!inside) continue;
      if (y < s.floor - STEP) return true; // the posts and stores under the floor
      // walls
      if (p.z < s.d / 2 + PAD) {
        if (ax > s.w / 2 - PAD || p.z < -s.d / 2 + PAD) return true;
        if (p.z > s.d / 2 - PAD && ax > s.doorHalf - 0.16) return true;
        // the bed along the back wall
        if (p.z < -s.d / 2 + 1.5 && p.x < -s.w / 2 + 2.3) return true;
        if (s.solids?.some(([x0, x1, z0, z1]) => p.x > x0 - PAD && p.x < x1 + PAD && p.z > z0 - PAD && p.z < z1 + PAD)) return true;
      } else if (s.floor > 0.6) {
        // veranda rails, open at the stairs
        if (ax > s.w / 2 - 0.2) return true;
        if (p.z > frontZ(s) - 0.2 && ax > s.stairHalf - 0.1) return true;
      }
    }
    return false;
  }

  /** The highest floor or step that feet at this height can stand on, or -Infinity. */
  surface(x: number, z: number, feet: number) {
    let top = -Infinity;
    const list = this.near(x, z);
    if (!list) return top;
    for (const i of list) {
      const h = this.homes[i];
      const s = SHAPES[h.kind];
      const p = toLocal(h, x, z);
      const b = this.base(i);
      const st = this.step(s, p.x, p.z);
      if (st !== null && b + st <= feet + STEP) top = Math.max(top, b + st);
      if (Math.abs(p.x) < s.w / 2 && p.z > -s.d / 2 && p.z <= frontZ(s) && b + s.floor <= feet + STEP) top = Math.max(top, b + s.floor);
    }
    return top;
  }

  /** Which room a point is in: a key per house and part, or '' in the open air. */
  room(x: number, y: number, z: number) {
    const list = this.near(x, z);
    if (!list) return '';
    for (const i of list) {
      const h = this.homes[i];
      const s = SHAPES[h.kind];
      const p = toLocal(h, x, z);
      const up = y - this.base(i);
      if (Math.abs(p.x) > s.w / 2 + 0.3 || p.z < -s.d / 2 - 0.3 || p.z > frontZ(s) + 0.3 || up < -0.5 || up > s.ridge) continue;
      const roof = up > s.floor + s.wall - 0.05;
      if (roof) {
        // below the slope of a gable roof running across the front
        const eave = s.floor + s.wall + s.upper;
        const k = Math.abs(p.x) / (s.w / 2 + 0.6);
        if (up < s.ridge - (s.ridge - eave) * k) return `${i}r`;
        continue;
      }
      if (up < s.floor - 0.1) return `${i}u`;
      if (Math.abs(p.x) < s.w / 2 && Math.abs(p.z) < s.d / 2) return `${i}in`;
      if (p.z >= s.d / 2) return `${i}p`;
      return `${i}w`;
    }
    return '';
  }

  /** The house whose room or veranda the walker is in. */
  at(x: number, z: number, feet: number) {
    for (const i of this.near(x, z) ?? []) {
      const s = SHAPES[this.homes[i].kind];
      const p = toLocal(this.homes[i], x, z);
      if (Math.abs(p.x) < s.w / 2 && Math.abs(p.z) < s.d / 2 && feet > this.base(i) + s.floor - 0.3) return i;
    }
    return -1;
  }
}

/** How far the camera may pull back from its pivot before a wall or roof gets in the way. */
export function cameraReach(field: { room(x: number, y: number, z: number): string }, from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, wanted: number) {
  const start = field.room(from.x, from.y, from.z);
  for (let t = 0.2; t < wanted + 0.25; t += 0.15) {
    const r = field.room(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
    // out over the veranda rail is fine; through a wall or a roof is not
    if (r === start || (r === '' && (start === '' || start.endsWith('p')))) continue;
    if (start === '' && r.endsWith('p')) continue;
    return Math.max(0.35, t - 0.25);
  }
  return wanted;
}

// ---------------------------------------------------------------------------
// Laying houses along lanes

export function segmentDistance(x: number, z: number, a: P2, b: P2) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}
export function pathGap(x: number, z: number, path: P2[]) {
  let d = Infinity;
  for (let i = 1; i < path.length; i++) d = Math.min(d, segmentDistance(x, z, path[i - 1], path[i]));
  return d;
}
/** Corners and edges of everything a house stands on: walls, steps and yard fence. */
export function footprint(h: Home): P2[] {
  const s = SHAPES[h.kind];
  const f = fenceZ(s);
  const w = s.w / 2 + 0.7;
  const pts: [number, number][] = [
    [-w, -s.d / 2 - 0.7], [0, -s.d / 2 - 0.7], [w, -s.d / 2 - 0.7], [-w, 0], [w, 0], [-w, frontZ(s)], [w, frontZ(s)],
    [-YARD.half, f], [YARD.half, f], [0, f], [-YARD.half / 2, f], [YARD.half / 2, f],
  ];
  return pts.map(([x, z]) => toWorld(h, x, z));
}

export interface LayOptions {
  seed: number;
  /** Closest two houses may stand. */
  apart?: number;
  /** Share of thatch, timber and brick houses. */
  mix?: [number, number, number];
  max?: number;
  accept?(h: Home): boolean;
  existing?: Home[];
}

/** Houses facing both sides of each lane, clear of every lane and of each other. */
export function layHomes(lanes: P2[][], o: LayOptions): Home[] {
  let seed = o.seed >>> 0;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const [thatch, timber] = o.mix ?? [0.45, 0.4, 0.15];
  const apart = o.apart ?? 13.4;
  const out: Home[] = [];
  const all = () => [...(o.existing ?? []), ...out];
  for (const lane of lanes) {
    let next = 7;
    let run = 0;
    for (let i = 1; i < lane.length; i++) {
      const a = lane[i - 1];
      const b = lane[i];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const ux = (b.x - a.x) / L;
      const uz = (b.z - a.z) / L;
      for (; next < run + L; next += 2.5) {
        for (const side of [-1, 1]) {
          const k = rnd();
          const kind: HomeKind = k < thatch ? 'thatch' : k < thatch + timber ? 'timber' : 'brick';
          const nx = -uz * side;
          const nz = ux * side;
          const back = fenceZ(SHAPES[kind]) + 2.7 + rnd() * 1.1;
          const slide = (rnd() - 0.5) * 2;
          const h: Home = {
            x: a.x + ux * (next - run + slide) + nx * back, z: a.z + uz * (next - run + slide) + nz * back,
            r: Math.atan2(-nx, -nz) + (rnd() - 0.5) * 0.12, kind, v: rnd(),
          };
          if (out.length >= (o.max ?? Infinity)) return out;
          const feet = footprint(h);
          if (lanes.some((l) => feet.some((p) => pathGap(p.x, p.z, l) < 2))) continue;
          if (all().some((q) => Math.hypot(q.x - h.x, q.z - h.z) < apart || footprint(q).some((p) => {
            const l = toLocal(h, p.x, p.z);
            const s = SHAPES[h.kind];
            return Math.abs(l.x) < YARD.half + 0.4 && l.z > -s.d / 2 - 1.2 && l.z < fenceZ(s) + 0.6;
          }))) continue;
          if (o.accept && !o.accept(h)) continue;
          out.push(h);
        }
      }
      run += L;
    }
  }
  return out;
}
