import { roofOf, TOWERS, type Tower } from './towers';

// Ways up onto the roofs of the business quarter: steel stairs that go back and
// forth up the outside of a building, and the roofs they lead to. Plain data
// and the feet that walk on it; src/open/climbmesh.ts draws it.
//
// A stair is laid out along a wall: `u` runs along it, `v` out from it. Two
// lanes lie side by side with a landing across both at each end.

export interface P3 { x: number; y: number; z: number; }
/** Somewhere to stand: level, or sloping from y0 to y1 along `axis`. */
export interface Deck { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; axis: 'x' | 'z' | null; }
export interface Block { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; }
export type Side = 'n' | 's' | 'e' | 'w';
/** A house as the town has built it. */
export interface Roof { x0: number; x1: number; z0: number; z1: number; /** Height above the sea. */ y: number; flat: boolean; }

export interface Climb {
  id: string;
  name: [string, string];
  /** Height of the roof. */
  y: number;
  /** Where one can walk on the roof. */
  roof: { x0: number; x1: number; z0: number; z1: number };
  /** The part of it that is free of stairs, for standing at the edge. */
  open: { x0: number; x1: number; z0: number; z1: number };
  decks: Deck[];
  /** What stands on the roof. */
  blocks: Block[];
  /** The middle of the way up, from the ground (or from the roof of `from`) to the roof. */
  path: P3[];
  /** The roof this one is reached from, when it has no stair of its own from the street. */
  from: Climb | null;
  /** Flights, landings and bridges, for drawing. */
  flights: (Deck & { up: 1 | -1 })[];
  landings: Deck[];
  /** The gap left in the parapet: which side, and from where to where along it. */
  gate: { side: Side; a: number; b: number } | null;
  tower: boolean;
}

const LANE = 1.05;
const LANDING = 1.05;
/** Kept clear of the outer rail. */
const RAIL = 0.13;
const STEP = 0.5;
const HEAD = 1.9;
/** Feet on the pavement are about here above the river bank. */
const PAVED = 0.15;

interface Lay {
  side: Side;
  /** The wall's outer face, and where along it the stair begins and ends. */
  wall: number; a: number; b: number;
  /** Which end it starts from: the low one or the high one along the wall. */
  start: 'a' | 'b';
  /** Room between the wall and the stair, for balconies and ledges. */
  gap: number;
  base: number; top: number;
  /** How far in from the wall the roof begins, and how high its parapet is to be stepped over. */
  inset: number; over: number;
  /** A single flight, for getting from one roof to the next. */
  single?: boolean;
}

function lay(l: Lay) {
  const out = l.side === 'n' || l.side === 'w' ? -1 : 1;
  const alongX = l.side === 'n' || l.side === 's';
  const deck = (u0: number, u1: number, v0: number, v1: number, y0: number, y1 = y0, slope: 'u' | 'v' | null = null): Deck => {
    const v = [l.wall + v0 * out, l.wall + v1 * out].sort((p, q) => p - q);
    // heights are given at v0 and v1; the lower coordinate may be either
    const [h0, h1] = slope === 'v' && (v1 - v0) * out < 0 ? [y1, y0] : [y0, y1];
    const axis = slope === null ? null : (slope === 'u') === alongX ? 'x' : 'z';
    return alongX ? { x0: u0, x1: u1, z0: v[0], z1: v[1], y0: h0, y1: h1, axis } : { x0: v[0], x1: v[1], z0: u0, z1: u1, y0: h0, y1: h1, axis };
  };
  const at = (u: number, v: number, y: number): P3 => (alongX ? { x: u, y, z: l.wall + v * out } : { x: l.wall + v * out, y, z: u });
  const lanes = l.single ? [l.gap, l.gap] : [l.gap + LANE, l.gap];
  const width = l.single ? LANE : LANE * 2;
  const goal = l.top + l.over;
  const ua = l.a + LANDING, ub = l.b - LANDING;
  const n = l.single ? 1 : Math.ceil((goal - l.base) / ((ub - ua) * 0.68));
  const rise = (goal - l.base) / n;
  const flights: Climb['flights'] = [], landings: Deck[] = [], decks: Deck[] = [], path: P3[] = [];
  let end = l.start;
  path.push(at(end === 'a' ? l.a - 0.1 : l.b + 0.1, lanes[0] + LANE / 2, l.base), at(end === 'a' ? ua : ub, lanes[0] + LANE / 2, l.base));
  for (let i = 0; i < n; i++) {
    const y0 = l.base + rise * i, y1 = y0 + rise, v = lanes[i % 2], up = end === 'a';
    flights.push({ ...deck(ua, ub, v, v + LANE, up ? y0 : y1, up ? y1 : y0, 'u'), up: up ? 1 : -1 });
    decks.push(deck(ua, ub, v + (v === l.gap ? RAIL : 0.03), v + LANE - (v === l.gap && !l.single ? 0.03 : RAIL), up ? y0 : y1, up ? y1 : y0, 'u'));
    path.push(at(up ? ub : ua, v + LANE / 2, y1));
    end = up ? 'b' : 'a';
    const [p, q] = end === 'a' ? [l.a, ua] : [ub, l.b];
    landings.push(deck(p, q, l.gap, l.gap + width, y1));
    decks.push(deck(end === 'a' ? p + RAIL : p, end === 'a' ? q : q - RAIL, l.gap + RAIL, l.gap + width - RAIL, y1));
    const mid = (p + q) / 2;
    if (i < n - 1) path.push(at(mid, v + LANE / 2, y1), at(mid, lanes[(i + 1) % 2] + LANE / 2, y1), at(end === 'a' ? ua : ub, lanes[(i + 1) % 2] + LANE / 2, y1));
    else path.push(at(mid, v + LANE / 2, y1));
  }
  // across to the roof, and over its parapet
  const [p, q] = end === 'a' ? [l.a, ua] : [ub, l.b];
  const mid = (p + q) / 2;
  const reach = l.over ? 0.45 : l.inset + 0.5;
  landings.push(deck(p, q, -reach, l.gap, goal));
  decks.push(deck(p + RAIL, q - RAIL, -reach, l.gap + RAIL + 0.02, goal));
  path.push(at(mid, -reach, goal));
  if (l.over) {
    const run = l.over / 0.62;
    flights.push({ ...deck(p, q, -reach, -reach - run, goal, l.top, 'v'), up: 1 });
    decks.push(deck(p + RAIL, q - RAIL, -reach, -reach - run, goal, l.top, 'v'));
    path.push(at(mid, -reach - run - 0.3, l.top));
  } else path.push(at(mid, -reach - 0.6, l.top));
  return { flights, landings, decks, path, gate: { side: l.side, a: p, b: q } };
}

/** The roof of a tower: a lift house in the middle and two tanks. */
function towerClimb(t: Tower, n: number, base: number, side: Side, a: number, len: number, start: 'a' | 'b'): Climb {
  const r = roofOf(t, n);
  const y = base + r.y;
  const wall = side === 'n' ? t.z - t.d / 2 : side === 's' ? t.z + t.d / 2 : side === 'w' ? t.x - t.w / 2 : t.x + t.w / 2;
  const inset = side === 'n' || side === 's' ? (t.d - r.d) / 2 : side === 'w' ? r.x - r.w / 2 - wall : wall - r.x - r.w / 2;
  const made = lay({ side, wall, a, b: a + len, start, gap: 0.68, base: base + PAVED, top: y, inset, over: 0 });
  const roof = { x0: r.x - r.w / 2 + 0.12, x1: r.x + r.w / 2 - 0.12, z0: t.z - r.d / 2 + 0.12, z1: t.z + r.d / 2 - 0.12 };
  return {
    id: `tower-${n}`, name: [t.my, t.en], y, roof, open: roof, ...made, from: null, tower: true,
    blocks: [
      { x0: r.x - r.w * 0.2, x1: r.x + r.w * 0.2, z0: t.z - r.d * 0.2, z1: t.z + r.d * 0.2, y0: y, y1: y + 2.8 },
      ...[-0.3, 0.3].map((k) => ({ x0: r.x + k * r.w - 0.85, x1: r.x + k * r.w + 0.85, z0: t.z + 0.3 * r.d - 0.85, z1: t.z + 0.3 * r.d + 0.85, y0: y, y1: y + 1.7 })),
    ],
  };
}

function houseClimb(id: string, name: [string, string], h: Roof, side: Side, a: number, len: number, start: 'a' | 'b', o: { base: number; gap?: number; wall?: number; from?: Climb } ): Climb {
  const wall = o.wall ?? (side === 'n' ? h.z0 : side === 's' ? h.z1 : side === 'w' ? h.x0 : h.x1);
  const made = lay({ side, wall, a, b: a + len, start, gap: o.gap ?? 0.12, base: o.base, top: h.y, inset: 0, over: 0.74, single: !!o.from });
  const roof = { x0: h.x0 + 0.32, x1: h.x1 - 0.32, z0: h.z0 + 0.32, z1: h.z1 - 0.32 };
  const open = { ...roof };
  // the steps over the parapet take up this side
  if (side === 'n') open.z0 += 1.5; else if (side === 's') open.z1 -= 1.5; else if (side === 'w') open.x0 += 1.5; else open.x1 -= 1.5;
  return { id, name, y: h.y, roof, open, ...made, from: o.from ?? null, tower: false, blocks: [] };
}

/** Which walls of the towers have a stair, so that no balcony is built through it: [tower, side, start along the wall, length, end it starts from]. */
export const TOWER_STAIRS: [number, Side, number, number, 'a' | 'b'][] = [
  [0, 's', 257, 7.6, 'b'], [1, 's', 284, 7.6, 'b'], [2, 'n', 248, 7.6, 'a'], [3, 'n', 275, 7.6, 'a'], [4, 'n', 217.4, 7.6, 'b'], [5, 'n', 197, 7.6, 'b'], [6, 's', 214.4, 7.6, 'a'],
];
/** Points on the houses whose roofs can be reached. The town leaves these roofs clear of sheds and tanks. */
export const ROOFS_USED = [{ x: 203.4, z: 17 }, { x: 196.3, z: 17 }, { x: 189.3, z: 17 }, { x: 190.5, z: 28 }, { x: 209.8, z: 40 }, { x: 269.5, z: 40 }, { x: 268.8, z: 17 }];

/** All the ways up. `roofs` are the houses as built, so a stair is only put against a house that is really there. */
export function layClimbs(base: number, roofs: Roof[]): Climb[] {
  const out = TOWER_STAIRS.map(([n, side, a, len, start]) => towerClimb(TOWERS[n], n, base, side, a, len, start));
  const [corner, middle, west, brick, shop, tall, low] = ROOFS_USED.map((p) => roofs.find((r) => r.flat && p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1));
  const street = base + PAVED;
  const add = (c: Climb) => { out.push(c); return c; };
  if (corner) {
    const c = add(houseClimb('corner', ['ထောင့်ဆိုင်ခန်း', 'Corner shophouse'], corner, 'e', corner.z0 + 1.6, 7.2, 'b', { base: street }));
    if (middle && middle.y > corner.y) {
      const m = add(houseClimb('middle', ['အလယ်ဆိုင်ခန်း', 'Middle shophouse'], middle, 'e', corner.z0 + 1.2, 7.8, 'b', { base: corner.y, gap: 0.45, from: c }));
      c.open.x0 += 1.6;
      if (west && west.y < middle.y) {
        // down onto the lower roof on the far side: the same stair, walked the other way
        const w = houseClimb('west', ['အနောက်ဆိုင်ခန်း', 'West shophouse'], middle, 'w', middle.z0 + 1.2, 7.8, 'b', { base: west.y, gap: 0.45, from: m });
        const roof = { x0: west.x0 + 0.32, x1: west.x1 - 0.32, z0: west.z0 + 0.32, z1: west.z1 - 0.32 };
        add({ ...w, y: west.y, roof, open: { ...roof, x1: roof.x1 - 1.6 }, path: [...w.path].reverse() });
        m.open.x0 += 1.5;
      }
    }
  }
  if (brick) add(houseClimb('brick', ['အုတ်တိုက်', 'Brick house'], brick, 'e', brick.z0 + 0.1, brick.z1 - brick.z0 - 0.3, 'a', { base: street }));
  for (const [h, id, name, side] of [[shop, 'shop', ['၃၅ လမ်း တိုက်ခန်း', '35th Street house'], 'n'], [tall, 'tall', ['လေးထပ်တိုက်', 'Four-storey house'], 'n'], [low, 'low', ['ကုန်သည်လမ်း တိုက်ပု', 'Merchant Street house'], 's']] as const) {
    if (h) add(houseClimb(id, [name[0], name[1]], h, side, h.x0 + 0.02, h.x1 - h.x0 - 0.04, 'a', { base: street }));
  }
  return out;
}

export const heightOn = (d: Deck, x: number, z: number) => (d.axis === null ? d.y0 : d.y0 + (d.y1 - d.y0) * (d.axis === 'x' ? (x - d.x0) / (d.x1 - d.x0) : (z - d.z0) / (d.z1 - d.z0)));
const on = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

/** Feet on the stairs and roofs. */
export class ClimbField {
  private near: { x0: number; x1: number; z0: number; z1: number; c: Climb }[];
  private bounds = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  constructor(readonly climbs: Climb[], private ground: number) {
    this.near = climbs.map((c) => {
      const all = [...c.decks, c.roof];
      const b = { x0: Math.min(...all.map((d) => d.x0)) - 1, x1: Math.max(...all.map((d) => d.x1)) + 1, z0: Math.min(...all.map((d) => d.z0)) - 1, z1: Math.max(...all.map((d) => d.z1)) + 1 };
      this.bounds = { x0: Math.min(this.bounds.x0, b.x0), x1: Math.max(this.bounds.x1, b.x1), z0: Math.min(this.bounds.z0, b.z0), z1: Math.max(this.bounds.z1, b.z1) };
      return { ...b, c };
    });
  }

  /** The highest floor here that feet at this height can stand on, or -Infinity. */
  surface(x: number, z: number, feet: number) {
    let top = -Infinity;
    if (!on(this.bounds, x, z)) return top;
    const from = Math.max(feet, this.ground + PAVED);
    for (const b of this.near) if (on(b, x, z)) {
      if (on(b.c.roof, x, z) && b.c.y <= from + STEP) top = Math.max(top, b.c.y);
      for (const d of b.c.decks) if (on(d, x, z)) { const h = heightOn(d, x, z); if (h <= from + STEP) top = Math.max(top, h); }
    }
    return top;
  }

  /** Whether feet at this height may be here: null where the stairs have nothing to say. */
  walkable(x: number, z: number, feet: number): boolean | null {
    if (!on(this.bounds, x, z)) return null;
    const from = Math.max(feet, this.ground + PAVED);
    let level = false;
    let low = false;
    for (const b of this.near) if (on(b, x, z)) {
      if (Math.abs(b.c.y - from) <= STEP && on(b.c.roof, x, z)) {
        if (b.c.blocks.some((k) => on(k, x, z, 0.28))) return false;
        level = true;
      }
      for (const d of b.c.decks) if (on(d, x, z, 0.02)) {
        const h = heightOn(d, x, z);
        if (Math.abs(h - from) <= STEP) level = true;
        else if (h > from && h < from + HEAD) low = true;
      }
    }
    if (level) return true;
    if (low) return false;
    // up in the air there is nothing but the stairs to walk on
    return from > this.ground + 0.75 ? false : null;
  }

  /** Feet on a stair, a landing or a roof rather than on the ground. */
  raised(x: number, z: number, feet: number) {
    return on(this.bounds, x, z) && this.near.some((b) => on(b, x, z) && ((on(b.c.roof, x, z) && Math.abs(b.c.y - feet) < STEP) || b.c.decks.some((d) => on(d, x, z) && Math.abs(heightOn(d, x, z) - feet) < STEP)));
  }
  /** On a slope of it. */
  stairs(x: number, z: number, feet: number) {
    return on(this.bounds, x, z) && this.near.some((b) => on(b, x, z) && b.c.decks.some((d) => d.axis && on(d, x, z) && Math.abs(heightOn(d, x, z) - feet) < STEP));
  }
}
