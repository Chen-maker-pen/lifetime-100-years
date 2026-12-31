import * as THREE from 'three';
import {
  BANK_Y, BUS_ROUTE, dist, groundHeight, segDistance, SPOT, TRISHAW_FROM_GHAT, TRISHAW_FROM_STATION, WALK_GHAT_TO_SCALE, type P2,
} from '../trip/layout';
import type { Tower } from '../open/towers';
import { BOARDS, BOXES, boxSignUv, createAtlas, glassFor, hasGlassFront, signUv, wallUv } from './atlas';
import { kept, lakeDepth } from '../mandalay/places';
import { buildHouse, type HouseStyle, type Lot, type SheetKind } from './house';
import { at, frame, rgb, rng, Scatter, shade, Sheets, WHITE } from './mesh';
import { LIGHT, loadLight } from '../drive/cars';
import { buildModels, REACH, type PropKind } from './props';

// Mandalay's streets: rows of shophouses, pavements with everything that
// stands on them, power lines, and the yards and lanes behind. Built once at
// start-up from the street plan in trip/layout.ts, which it never changes:
// nothing here stands on a carriageway.

export interface Rect { x0: number; x1: number; z0: number; z1: number; h?: number; }

/** Pavement: how wide, how high, and what each strip of it is for (metres from the kerb). */
export const PAVE = { width: 3.2, height: 0.15, props: 1.5, walk: 2.05 };

/** Several parts of the city, run as one. */
export function joinCities(parts: City[]) {
  return {
    shops: parts.flatMap((c) => c.shops), lamps: parts.flatMap((c) => c.lamps), teaSeats: parts.flatMap((c) => c.teaSeats), trees: parts.flatMap((c) => c.trees), roofs: parts.flatMap((c) => c.roofs),
    kerb(x: number, z: number) {
      for (const c of parts) { const y = c.kerb(x, z); if (y !== null) return y; }
      return null;
    },
    setNight(k: number) { for (const c of parts) c.setNight(k); },
    setWet(k: number) { for (const c of parts) c.setWet(k); },
    update(dt: number, x: number, z: number) { for (const c of parts) c.update(dt, x, z); },
  };
}

/** Somewhere to buy things: a shop on a street, a shop under a tower, or a cart at the kerb. */
export interface Shopfront {
  id: string;
  kind: 'shop' | 'cart' | 'betel';
  /** Which of BOARDS hangs over it; for a cart, which one it is. */
  board: number;
  /** The middle of the front, how high the ground is there, and the way it faces (0 = +z). */
  x: number; y: number; z: number; angle: number;
  /** Half its width, for pointing at. */
  half: number;
  /** Where the keeper stands, facing the customer. */
  keeper: P2 & { y: number };
  /** Where the customer stands. */
  front: P2;
}

/** One part of the city: its streets and how it fills up. */
export interface CityPlan {
  /** The same number always builds the same town. */
  seed: number;
  streets: { a: P2; b: P2; w: number }[];
  /** Tall buildings that let their ground floors out as shops. */
  towers: Tower[];
  /** The old town by the river, where the story's shops and paths are; the rest has only streets and houses. */
  old: boolean;
  /** Blocks to fill with homes behind the shops, and to cover in trodden ground (not for the old town). */
  blocks: Rect[];
  /** Goes before the names of its shops. */
  prefix: string;
  /** Houses that would stand here are left out. */
  cleared: Rect[];
  /** The houses at these points keep their roofs clear, for people to go up on. */
  roofs?: P2[];
}

export interface CityOptions {
  /** Ground already taken: the palace, the market, the towers. */
  taken: Rect[];
  /** Solid things; the town adds its own. */
  colliders: Rect[];
  /** The street surface, reused where two streets meet at a corner. */
  paving: THREE.Material;
}
export type City = ReturnType<typeof buildCity>;

const overlaps = (a: Rect, b: Rect, gap = 0) => a.x1 > b.x0 - gap && a.x0 < b.x1 + gap && a.z1 > b.z0 - gap && a.z0 < b.z1 + gap;

/** One side of a street: t runs along it, `off` out from the kerb. */
export class Strip {
  readonly L: number;
  readonly ux: number;
  readonly uz: number;
  /** Which way a shop here faces. */
  readonly angle: number;
  private used: [number, number][] = [];
  constructor(readonly s: { a: P2; b: P2; w: number }, readonly side: 1 | -1) {
    this.L = dist(s.a, s.b);
    this.ux = (s.b.x - s.a.x) / this.L;
    this.uz = (s.b.z - s.a.z) / this.L;
    this.angle = Math.atan2(this.uz * side, -this.ux * side);
  }
  at(t: number, off: number): P2 {
    const o = (this.s.w / 2 + off) * this.side;
    return { x: this.s.a.x + this.ux * t - this.uz * o, z: this.s.a.z + this.uz * t + this.ux * o };
  }
  rect(t0: number, t1: number, o0: number, o1: number): Rect {
    const p = this.at(t0, o0), q = this.at(t1, o1);
    return { x0: Math.min(p.x, q.x), x1: Math.max(p.x, q.x), z0: Math.min(p.z, q.z), z1: Math.max(p.z, q.z) };
  }
  /** Heading (0 looks along -z) for something pointing `a` round from the street toward the shops. */
  heading(a: number) {
    const fx = this.ux * Math.cos(a) - this.uz * this.side * Math.sin(a);
    const fz = this.uz * Math.cos(a) + this.ux * this.side * Math.sin(a);
    return Math.atan2(-fx, -fz);
  }
  free(t0: number, t1: number) { return this.used.every(([a, b]) => t1 <= a || t0 >= b); }
  take(t0: number, t1: number) { this.used.push([t0, t1]); }
}

let painted: ReturnType<typeof createAtlas> | null = null;

export function buildCity(scene: THREE.Object3D, o: CityOptions, plan: CityPlan) {
  const { streets: STREETS, towers: TOWERS, old } = plan;
  const r = rng(plan.seed);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  const root = new THREE.Group();
  root.name = 'city';
  scene.add(root);
  const sheets = new Sheets<SheetKind>();
  const scatter = new Scatter();
  const prop = (kind: PropKind, p: P2, y: number, angle: number, color?: string, scale?: number, lean?: number) => scatter.add(kind, p.x, y, p.z, angle, color, scale, lean);
  const lamps: { x: number; y: number; z: number }[] = [];
  const teaSeats: { x: number; z: number; heading: number }[] = [];
  const trees: { x: number; z: number; height: number }[] = [];
  const wires: number[] = [];

  // -------------------------------------------------------------------
  // What has to stay open: carriageways, the bus road, the ways the story walks and rides
  const ways: { x: number; z: number; w: number }[] = [];
  const way = (a: P2, b: P2, w: number) => {
    const n = Math.ceil(dist(a, b) / 1.5);
    for (let i = 0; i <= n; i++) ways.push({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n, w });
  };
  for (const s of STREETS) way(s.a, s.b, s.w / 2 + PAVE.width - 0.15);
  if (old) for (let i = 1; i < BUS_ROUTE.length; i++) if (BUS_ROUTE[i].z < 200 && BUS_ROUTE[i].x > 60) way(BUS_ROUTE[i - 1], BUS_ROUTE[i], 6.5);
  const paths = !old ? [] : [TRISHAW_FROM_STATION, TRISHAW_FROM_GHAT, WALK_GHAT_TO_SCALE];
  for (const path of paths) for (let i = 1; i < path.length; i++) way(path[i - 1], path[i], 1.8);
  const clearOfRoads = (rr: Rect) => ways.every((p) => Math.hypot(Math.max(rr.x0 - p.x, 0, p.x - rr.x1), Math.max(rr.z0 - p.z, 0, p.z - rr.z1)) > p.w);
  /** Where people and vehicles of the story stand. */
  const keep: P2[] = !old ? [] : [
    ...SPOT.ghatTrishaws, ...SPOT.stationTrishaws, SPOT.brokerFront, SPOT.dawmyint, SPOT.scale, SPOT.timberFront, SPOT.busBay, SPOT.stationDrop, SPOT.palaceGate, SPOT.cityGhatTop,
    { x: 170, z: -1.6 }, { x: 97, z: 9.8 }, { x: 247, z: 48.6 }, { x: 138.6, z: 50.4 }, { x: 71, z: 8.6 },
  ];

  // -------------------------------------------------------------------
  // Pavements, with a kerb, wherever a street has room for one
  const strips = STREETS.flatMap((s) => [new Strip(s, -1), new Strip(s, 1)]);
  const pavements: Rect[] = [];
  {
    /** A street that ends on another one runs on to its far edge. */
    const reach = (p: P2, own: typeof STREETS[number]) => Math.max(0, ...STREETS.filter((s) => s !== own && segDistance(p, s.a, s.b).d < 0.5).map((s) => s.w / 2));
    const roads: Rect[] = STREETS.map((s) => {
      const e0 = reach(s.a, s), e1 = reach(s.b, s), h = s.w / 2, along = Math.abs(s.b.x - s.a.x) > 1;
      const [lo, hi, l0, h0] = (along ? s.a.x < s.b.x : s.a.z < s.b.z) ? [s.a, s.b, e0, e1] : [s.b, s.a, e1, e0];
      return along ? { x0: lo.x - l0, x1: hi.x + h0, z0: lo.z - h, z1: lo.z + h } : { x0: lo.x - h, x1: lo.x + h, z0: lo.z - l0, z1: hi.z + h0 };
    });
    const inside = (p: P2, q: Rect, pad = 0) => p.x > q.x0 - pad && p.x < q.x1 + pad && p.z > q.z0 - pad && p.z < q.z1 + pad;
    const nearBus = (p: P2) => BUS_ROUTE.some((q, i) => i > 0 && q.z < 200 && q.x > 60 && segDistance(p, BUS_ROUTE[i - 1], q).d < 4);
    const nearPath = (p: P2) => paths.some((path) => path.some((q, i) => i > 0 && segDistance(p, path[i - 1], q).d < 1.4));
    const parked = [...SPOT.ghatTrishaws, ...SPOT.stationTrishaws, { x: 138.6, z: 50.4 }];
    const roomFor = (p: P2) => !roads.some((q) => inside(p, q, 0.02)) && !nearBus(p) && !nearPath(p) && !parked.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2.4)
      && !o.taken.some((q) => inside(p, q)) && p.x > 68;
    const step = 0.1;
    for (const st of strips) {
      const ends = PAVE.width + 5;
      let from: number | null = null;
      for (let t = -ends; t <= st.L + ends; t += step) {
        const c = st.at(t + step / 2, PAVE.width / 2);
        const beyond = t < 0 || t >= st.L;
        const ok = [0.15, 1.6, 3.05].every((off) => roomFor(st.at(t + step / 2, off)))
          && (!beyond || roads.some((q, i) => Math.abs(STREETS[i].a.x - STREETS[i].b.x) > 1 !== Math.abs(st.ux) > 0.5 && inside(c, q, PAVE.width)));
        if (ok && from === null) from = t;
        if ((!ok || t + step > st.L + ends) && from !== null) {
          if (t - from > 1.5) lay(st, from, t);
          from = null;
        }
      }
    }
    // the outer corner where two streets only meet, not cross
    const corners = new Map<string, { p: P2; wx: number; wz: number; n: number }>();
    for (const s of STREETS) for (const p of [s.a, s.b]) {
      const k = `${p.x},${p.z}`;
      const c = corners.get(k) ?? { p, wx: 0, wz: 0, n: 0 };
      if (Math.abs(s.b.x - s.a.x) > 1) c.wz = Math.max(c.wz, s.w); else c.wx = Math.max(c.wx, s.w);
      c.n++;
      corners.set(k, c);
    }
    for (const { p, wx, wz, n } of corners.values()) {
      if (n !== 2 || !wx || !wz) continue;
      const g = new THREE.PlaneGeometry(wx, wz).rotateX(-Math.PI / 2).translate(p.x, BANK_Y + 0.055, p.z);
      const m = new THREE.Mesh(g, o.paving);
      m.receiveShadow = true;
      root.add(m);
    }
  }
  function lay(st: Strip, t0: number, t1: number) {
    const q = st.rect(t0, t1, 0, PAVE.width);
    pavements.push(q);
    const y = BANK_Y + PAVE.height;
    const flat = frame(0, 0, 0, 0);
    // in squares, so a long street is still cut to what is in view
    for (let t = t0; t < t1; t += 32) {
      const c = st.rect(t, Math.min(t1, t + 32), 0, PAVE.width);
      const sh = sheets.get('pave', (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2);
      sh.quad(flat, [c.x0, y, c.z1], [c.x1, y, c.z1], [c.x1, y, c.z0], [c.x0, y, c.z0], [c.x0 / 3, -c.z1 / 3, c.x1 / 3, -c.z0 / 3]);
    }
    // the kerb stones: cement along the street, painted near the corners
    const mid = st.at((t0 + t1) / 2, 0);
    const f = frame(mid.x, BANK_Y, mid.z, st.angle);
    const half = (t1 - t0) / 2;
    const sh = sheets.get('plain', mid.x, mid.z);
    const paint = r() < 0.6;
    for (let x = -half; x < half - 0.01;) {
      const near = paint && (x + half < 7 || half - x < 8);
      const w = Math.min(near ? 1 : 6, half - x);
      const c = near ? (Math.round(x + half) % 2 ? rgb('#b23327') : rgb('#e9e4d4')) : rgb('#a8a294');
      sh.box(f, x + w / 2, -0.1, -0.09, w, PAVE.height + 0.105, 0.2, c, 'bdlr', 0.4, shade(c, 0.7));
      x += w;
    }
    for (const e of [-1, 1]) sh.box(f, e * (half - 0.05), -0.1, -PAVE.width / 2, 0.12, PAVE.height + 0.1, PAVE.width, rgb('#9d9789'), 'bdu');
    sh.box(f, 0, -0.1, -PAVE.width + 0.05, half * 2, PAVE.height + 0.1, 0.1, rgb('#8f897c'), 'fdlru');
  }
  const paveCells = new Map<string, Rect[]>();
  for (const q of pavements) for (let i = Math.floor(q.x0 / 16); i <= Math.floor(q.x1 / 16); i++) for (let j = Math.floor(q.z0 / 16); j <= Math.floor(q.z1 / 16); j++) {
    const k = `${i},${j}`;
    paveCells.set(k, [...(paveCells.get(k) ?? []), q]);
  }
  /** Height of the pavement here, or null off it. */
  const kerb = (x: number, z: number) => (paveCells.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`)?.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) ? BANK_Y + PAVE.height : null);
  const TOP = BANK_Y + PAVE.height;

  // -------------------------------------------------------------------
  // Lots
  const lots: Lot[] = [];
  const built: Rect[] = [];
  const lotRect = (x: number, z: number, angle: number, w: number, d: number): Rect => {
    const f = frame(x, 0, z, angle);
    const a = at(f, -w / 2, 0), b = at(f, w / 2, -d);
    return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
  };
  const vacant = (q: Rect, gap: number) => q.x0 > 64 && !o.taken.some((s) => overlaps(q, s)) && !built.some((s) => overlaps(q, s, gap)) && clearOfRoads(q);
  const put = (lot: Lot, q: Rect) => {
    lots.push(lot);
    built.push(q);
  };
  const palettes: Record<HouseStyle, string[]> = {
    modern: ['#f2e8cf', '#cfe3d8', '#e8cfae', '#bcd4e2', '#ecdcae', '#e6b9a0', '#a9cfc0', '#f0d3d6', '#dcdcd2', '#c9d8a8'],
    colonial: ['#e8c26a', '#e2a878', '#9fc4b4', '#eadcb8', '#d99a86', '#b5c9dc'],
    glass: ['#eef0ee', '#dfe3e4', '#f0e6d4'],
    tile: ['#f6efe2', '#e6ecec', '#f2dccb'],
    timber: ['#ffffff', '#d8c8b4', '#c4b09a', '#e6dccb'],
    raw: ['#ffffff', '#e8e0d4', '#d9d2c6'],
  };
  const lot = (x: number, z: number, angle: number, w: number, d: number, k: number, style: HouseStyle, boards: number[]): Lot => ({
    x, y: BANK_Y, z, angle, w, d, k, style, color: pick(palettes[style]), boards, front: boards.length > 0, strip: null, t: 0, units: [],
  });
  // the shops the story names, where they always stood
  if (old) for (const [x, z, a, board, k] of [[SPOT.teaShop.x, SPOT.teaShop.z - 3, Math.PI, 0, 2], [142, -3, 0, 1, 2], [132, -3, 0, 2, 3]] as const) {
    const l = lot(x, z, a, 8, 9, k, board === 0 ? 'colonial' : 'modern', [board]);
    l.strip = strips.find((s) => s.s === STREETS[0] && Math.abs(Math.cos(s.angle - a)) > 0.9 && Math.cos(s.angle - a) > 0) ?? null;
    l.t = x - STREETS[0].a.x;
    put(l, lotRect(x, z, a, 8, 9));
  }
  let board = 3;
  for (const st of strips) {
    let t = 3;
    while (t < st.L - 3) {
      // shophouses are narrow and deep: two bays, sometimes three or four
      const u = r();
      const bays = u < 0.5 ? 2 : u < 0.85 ? 3 : 4;
      const w = bays * 2.65 + 0.35;
      const d = 9.5 + r() * 4;
      const p = st.at(t + w / 2, PAVE.width);
      const tall = !old ? (p.x < 650 ? 0.6 : 0) : p.z < -50 ? 0 : Math.max(0, Math.min(1, (p.x - 90) / 130));
      const q = lotRect(p.x, p.z, st.angle, w, d);
      if (vacant(q, 0.02)) {
        const v = r();
        let style: HouseStyle = v < 0.4 ? 'modern' : v < 0.4 + 0.24 * (1.3 - tall) ? 'colonial' : v < 0.72 ? 'glass' : v < 0.86 ? 'tile' : v < 0.95 - tall * 0.05 ? 'timber' : 'raw';
        let k = Math.min(6, 2 + Math.floor(r() * (2.2 + tall * 2.8)));
        if (style === 'timber') k = 2;
        if (style === 'colonial') k = Math.min(3, k);
        if (style === 'raw' && k < 3) style = 'modern';
        const units = bays === 4 ? 2 : 1;
        const l = lot(p.x, p.z, st.angle, w, d, k, style, Array.from({ length: units }, () => (board = 3 + (board - 3 + 7) % (BOARDS.length - 3))));
        l.strip = st;
        l.t = t + w / 2;
        put(l, q);
        t += w + 0.05;
      } else t += 1;
    }
  }
  const fronts = lots.length;
  // homes and workshops behind the shops, with lanes left between them
  const homes = (x: number, z: number, aged: boolean) => {
    const angle = Math.floor(r() * 4) * Math.PI / 2;
    const w = (2 + Math.floor(r() * 3)) * 2.65 + 0.35;
    const d = 6.5 + r() * 4.5;
    const q = lotRect(x, z, angle, w, d);
    if (!vacant(q, 1.7)) return;
    const v = r();
    const style: HouseStyle = v < (aged ? 0.45 : 0.18) ? 'timber' : v < 0.85 ? 'modern' : 'raw';
    const k = style === 'timber' ? 1 + Math.floor(r() * 2) : 1 + Math.floor(r() * (aged ? 2.4 : 4));
    put(lot(x, z, angle, w, d, k, style, []), q);
  };
  for (const b of plan.blocks) for (let i = 0, n = (b.x1 - b.x0) * (b.z1 - b.z0) / 60; i < n; i++) homes(b.x0 + r() * (b.x1 - b.x0), b.z0 + r() * (b.z1 - b.z0), b.x0 > 650);
  if (old) for (let i = 0; i < 1500; i++) {
    const x = 66 + r() * 250;
    const z = -256 + r() * 366;
    if (z < -150 && r() < 0.4) continue;
    homes(x, z, z < -60 || x < 130);
  }
  // the edge of town: low houses thinning out into the fields
  if (old) for (let i = 0; i < 900 && lots.length < fronts + 260; i++) {
    const south = r() < 0.55;
    const x = south ? 66 + r() * 280 : 318 + r() * 40;
    const z = south ? 108 + Math.pow(r(), 1.5) * 52 : -70 + r() * 200;
    const angle = Math.floor(r() * 4) * Math.PI / 2;
    const w = (2 + Math.floor(r() * 2)) * 2.65 + 0.35;
    const d = 6 + r() * 3;
    const q = lotRect(x, z, angle, w, d);
    if (!vacant(q, 3) || lakeDepth(x, z) > -0.17 || kept(x, z, 7)) continue;
    const l = lot(x, z, angle, w, d, 1 + Math.floor(r() * 1.7), r() < 0.7 ? 'timber' : 'modern', []);
    const hs = [[q.x0, q.z0], [q.x1, q.z0], [q.x0, q.z1], [q.x1, q.z1]].map(([a, b]) => groundHeight(a, b));
    if (Math.max(...hs) - Math.min(...hs) > 1.4) continue;
    l.y = Math.max(...hs) + 0.05;
    put(l, q);
  }

  // a house on ground wanted for something else is built out of sight, so that
  // clearing it changes nothing about the rest of the town
  const nowhere = new Sheets<SheetKind>();
  const gone = built.map((q) => plan.cleared.some((s) => overlaps(q, s)));
  lots.forEach((l, i) => { const q = built[i]; l.bare = plan.roofs?.some((p) => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1); });
  const tops = lots.map((l, i) => (gone[i] ? buildHouse(l, nowhere, () => {}, r) : buildHouse(l, sheets, prop, r)));
  const shops: Shopfront[] = [];
  const shopAt = (f: ReturnType<typeof frame>, angle: number, u: Lot['units'][number]) => {
    const k = at(f, u.keeper.x, u.keeper.z), c = at(f, u.x, 0);
    // close to whoever serves, but out on the pavement
    const front = at(f, u.keeper.x + (u.open ? 0 : 0.35), 1.2);
    shops.push({ id: `${plan.prefix}shop-${shops.length}`, kind: 'shop', board: u.board, x: c.x, y: f.y, z: c.z, angle, half: u.w / 2, keeper: { ...k, y: f.y + u.keeper.y }, front });
  };
  lots.forEach((l, i) => { if (!gone[i]) for (const u of l.units) shopAt(frame(l.x, l.y, l.z, l.angle), l.angle, u); });
  lots.forEach((_, i) => {
    if (gone[i]) return;
    const q = built[i];
    o.colliders.push({ x0: q.x0 - 0.2, x1: q.x1 + 0.2, z0: q.z0 - 0.2, z1: q.z1 + 0.2, h: tops[i] });
  });

  // -------------------------------------------------------------------
  // The kerb side: poles and wires, trees, motorbikes, stalls, tea tables
  const clear = (p: P2, d: number) => keep.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > d);
  /** On the footpath of a street that crosses this one. */
  const crossed = (st: Strip, p: P2) => STREETS.some((s) => {
    if (s === st.s || Math.abs(s.a.x - s.b.x) > 1 === Math.abs(st.ux) > 0.5) return false;
    const { d } = segDistance(p, s.a, s.b);
    return d > s.w / 2 + 1.2 && d < s.w / 2 + 2.9;
  });
  const room = (st: Strip, t0: number, t1: number, d = 2.2) => {
    if (!st.free(t0, t1) || crossed(st, st.at(t0, 0.75)) || crossed(st, st.at((t0 + t1) / 2, 0.75)) || crossed(st, st.at(t1, 0.75))) return false;
    for (let t = t0; ; t = Math.min(t1, t + 0.8)) {
      const p = st.at(t, 0.75);
      if (kerb(p.x, p.z) === null || kerb(st.at(t, 0.1).x, st.at(t, 0.1).z) === null || !clear(p, d)) return false;
      if (t >= t1) return true;
    }
  };
  const solid = (st: Strip, t0: number, t1: number, o0: number, o1: number, h: number) => o.colliders.push({ ...st.rect(t0, t1, o0, o1), h });

  const span = (a: THREE.Vector3, b: THREE.Vector3, sag: number, n = 7) => {
    for (let i = 0; i < n; i++) for (const t of [i / n, (i + 1) / n]) wires.push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t);
  };
  /** A fat bundle of telephone and television cable, hung low. */
  const bundle = (a: THREE.Vector3, b: THREE.Vector3, sag: number, thick: number) => {
    const sh = sheets.get('cloth', (a.x + b.x) / 2, (a.z + b.z) / 2);
    const f = frame(0, 0, 0, 0);
    const n = 8;
    const p = (t: number): [number, number, number] => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t];
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const sx = -(b.z - a.z) / L * thick, sz = (b.x - a.x) / L * thick;
    const dark = rgb('#1b1c1e');
    for (let i = 0; i < n; i++) {
      const [x0, y0, z0] = p(i / n), [x1, y1, z1] = p((i + 1) / n);
      sh.quad(f, [x0, y0 - thick, z0], [x1, y1 - thick, z1], [x1, y1 + thick, z1], [x0, y0 + thick, z0], [0, 0, 0.1, 0.1], dark);
      sh.quad(f, [x0 - sx, y0, z0 - sz], [x1 - sx, y1, z1 - sz], [x1 + sx, y1, z1 + sz], [x0 + sx, y0, z0 + sz], [0, 0, 0.1, 0.1], dark);
    }
  };
  let poleCount = 0;
  strips.forEach((st, n) => {
    if (n % 2 === (n >> 1) % 2) return; // one side of each street, changing sides
    let prev: { p: P2; t: number } | null = null;
    const H = 8.6;
    for (let t = 4; t < st.L - 2; t += 25) {
      const spot = [0, 1.5, -1.5, 3, -3, 5].map((d) => t + d).find((q) => q > 0.5 && q < st.L && room(st, q - 0.5, q + 0.5, 1.8));
      if (spot === undefined) continue;
      const p = st.at(spot, 0.45);
      st.take(spot - 0.6, spot + 0.6);
      solid(st, spot - 0.2, spot + 0.2, 0.25, 0.65, H);
      const f = frame(p.x, TOP, p.z, st.angle);
      const sh = sheets.get('plain', p.x, p.z);
      const cement = rgb(pick(['#a5a094', '#b3ada0', '#96907f']));
      sh.tube(f, 0, 0, 0, 0.17, 0.1, H, cement, 7);
      for (const [y, w] of [[H - 0.35, 1.9], [H - 1.15, 1.5]]) sh.box(f, 0, y, 0, w, 0.09, 0.09, rgb('#5d6063'), 'd');
      const offs = [-0.85, -0.45, 0.45, 0.85];
      for (const x of offs) sh.tube(f, x, H - 0.26, 0, 0.045, 0.03, 0.16, rgb('#7a3a24'), 5, true);
      // warning band, numbers, bills pasted round it
      sh.tube(f, 0, 1.3, 0, 0.162, 0.158, 0.35, rgb(pick(['#e8d43a', '#e9e5d8', '#c8372b'])), 7);
      if (poleCount % 4 === 1) {
        // a transformer in its bracket
        sh.box(f, 0.62, H - 2.9, 0, 0.72, 0.95, 0.6, rgb('#6f7c78'), '');
        for (let k = 0; k < 5; k++) sh.box(f, 0.4 + k * 0.11, H - 2.8, 0.34, 0.03, 0.7, 0.1, rgb('#59645f'), 'b');
        for (let k = 0; k < 3; k++) sh.tube(f, 0.42 + k * 0.2, H - 1.95, 0, 0.05, 0.03, 0.26, rgb('#7a3a24'), 5, true);
        sh.box(f, 0.4, H - 3.02, 0, 1.3, 0.1, 0.12, rgb('#5d6063'), '');
        sh.box(f, 0.02, 1.9, 0.22, 0.42, 0.62, 0.24, rgb('#8e9694'), 'b');
      } else if (r() < 0.6) sh.box(f, 0, 2.6 + r(), 0.2, 0.34, 0.44, 0.18, rgb('#9aa09e'), 'b');
      // spare cable, coiled and hung up out of the way
      for (let k = 0; k < 2; k++) if (r() < 0.6) coil(p, TOP + 5 + k * 0.7, st.angle + r());
      // street lamp over the carriageway
      if (poleCount % 2 === 0) {
        sh.box(f, 0, H - 1.75, 0.9, 0.06, 0.06, 1.8, rgb('#7b8084'), '');
        const head = sheets.get('lamp', p.x, p.z);
        sh.box(f, 0, H - 1.72, 1.95, 0.24, 0.1, 0.6, rgb('#8b9094'), 'd');
        head.box(f, 0, H - 1.77, 1.95, 0.2, 0.05, 0.52, WHITE, 'u');
        const l = at(f, 0, 1.95);
        lamps.push({ x: l.x, y: TOP + H - 1.8, z: l.z });
      }
      if (prev) {
        const a = frame(prev.p.x, TOP, prev.p.z, st.angle);
        for (const x of offs) {
          // cross-arms run along the street face, so shift the lines out sideways
          const pa = at(a, x * 0.12, x), pb = at(f, x * 0.12, x);
          span(new THREE.Vector3(pa.x, TOP + H - 0.1, pa.z), new THREE.Vector3(pb.x, TOP + H - 0.1, pb.z), 0.55);
        }
        for (let k = 0; k < 4; k++) {
          const y = TOP + 6.9 - k * 0.28 + r() * 0.15;
          span(new THREE.Vector3(prev.p.x, y, prev.p.z), new THREE.Vector3(p.x, y + (r() - 0.5) * 0.2, p.z), 0.5 + r() * 0.9);
        }
        bundle(new THREE.Vector3(prev.p.x, TOP + 5.9, prev.p.z), new THREE.Vector3(p.x, TOP + 5.9, p.z), 0.75, 0.045);
        if (r() < 0.6) bundle(new THREE.Vector3(prev.p.x, TOP + 5.5, prev.p.z), new THREE.Vector3(p.x, TOP + 5.6, p.z), 0.95, 0.028);
      }
      // service lines to the houses round about
      let drops = 0;
      for (let i = 0; i < fronts && drops < 6; i++) {
        const l = lots[i];
        const lf = frame(l.x, BANK_Y, l.z, l.angle);
        const w = at(lf, (r() - 0.5) * l.w * 0.8, 0.1);
        if (Math.hypot(w.x - p.x, w.z - p.z) > 17) continue;
        span(new THREE.Vector3(p.x, TOP + 6.2 + r() * 0.8, p.z), new THREE.Vector3(w.x, BANK_Y + 4.1 + r() * Math.min(2.5, tops[i] - 4.2), w.z), 0.3 + r() * 0.5, 5);
        drops++;
      }
      prev = { p, t: spot };
      poleCount++;
    }
  });
  function coil(p: P2, y: number, a: number) {
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 12; i++) for (const k of [i, i + 1]) {
      const q = k / 12 * Math.PI * 2, R = 0.24 + ring * 0.025;
      wires.push(p.x + Math.cos(a) * (0.2 + Math.cos(q) * R), y + Math.sin(q) * R, p.z + Math.sin(a) * (0.2 + Math.cos(q) * R));
    }
  }

  // shade trees in the pavement, with their pits
  for (const st of strips) for (let t = 9 + r() * 12; t < st.L - 5; t += 21 + r() * 20) {
    if (st.s.w < 6 || !room(st, t - 0.6, t + 0.6, 2.5)) continue;
    const p = st.at(t, 0.7);
    st.take(t - 0.7, t + 0.7);
    trees.push({ x: p.x, z: p.z, height: 5.2 + r() * 2.2 });
    solid(st, t - 0.25, t + 0.25, 0.45, 0.95, 4);
    const f = frame(p.x, TOP, p.z, st.angle);
    const sh = sheets.get('plain', p.x, p.z);
    sh.box(f, 0, 0, 0, 1.1, 0.02, 1.1, rgb('#4b3a2a'), 'dfblr');
    for (const [x, z, w, d] of [[0, 0.55, 1.2, 0.1], [0, -0.55, 1.2, 0.1], [0.55, 0, 0.1, 1.2], [-0.55, 0, 0.1, 1.2]]) sh.box(f, x, 0, z, w, 0.12, d, rgb('#aaa496'), 'd');
    if (r() < 0.3) { const q = at(f, 0, -0.45); prop('shrine', q, TOP, st.angle + Math.PI, '#ffffff', 0.8); }
  }

  const paints = ['#b51f22', '#1b1c20', '#1f4a9a', '#e8e8e6', '#2a2b2f', '#c9282a', '#5a6670', '#0f6a5a', '#d88a1a', '#8b1e4a'];
  const plastics = ['#c8322a', '#2b62b0', '#2f8a52', '#e0b52e', '#d9d9d4'];
  const bikes = (st: Strip, t0: number, t1: number) => {
    const a = (0.62 + r() * 0.28) * (r() < 0.5 ? 1 : 1);
    let first = Infinity, last = -Infinity;
    for (let t = t0 + 0.7; t < t1 - 0.6; t += 0.72 + r() * 0.14) {
      if (r() < 0.1) continue;
      if (!room(st, t - 0.75, t + 0.75)) continue;
      const p = st.at(t, 0.83 + (r() - 0.5) * 0.1);
      prop(r() < 0.68 ? 'motorbike' : 'scooter', p, TOP, st.heading(a + (r() - 0.5) * 0.14), pick(paints), 0.98, 0.1);
      first = Math.min(first, t);
      last = Math.max(last, t);
    }
    if (last >= first) { st.take(first - 0.8, last + 0.8); solid(st, first - 0.7, last + 0.7, 0.15, 1.5, 1); }
  };
  /** A cart that is a business of its own, with its seller beside it. */
  const cart = (st: Strip, kind: 'foodCart' | 'betelStand', t: number, half: number, off: number, color: string, depth?: number) => {
    if (!single(st, kind, t, half, off, color, Math.PI, depth)) return false;
    const c = st.at(t, off), k = st.at(t + half + 0.22, off + 0.1), front = st.at(t, 2);
    const n = shops.length;
    shops.push({ id: `${plan.prefix}cart-${n}`, kind: kind === 'foodCart' ? 'cart' : 'betel', board: n, x: c.x, y: TOP, z: c.z, angle: st.angle + Math.PI, half: 0.9, keeper: { ...k, y: TOP }, front });
    return true;
  };
  const teaCorner = (st: Strip, t0: number, t1: number) => {
    for (let t = t0 + 1; t < t1 - 0.8; t += 1.95) {
      if (!room(st, t - 0.9, t + 0.9)) continue;
      st.take(t - 0.95, t + 0.95);
      const p = st.at(t, 0.8);
      prop('teaTable', p, TOP, st.angle + (r() - 0.5) * 0.3);
      solid(st, t - 0.4, t + 0.4, 0.42, 1.18, 0.5);
      const c = pick(plastics);
      for (const [dt, off] of [[-0.68, 0.8], [0.68, 0.8], [0.05, 1.42], [-0.05, 0.22]]) {
        if (r() < 0.12) continue;
        const q = st.at(t + dt, off);
        prop('stool', q, TOP, r() * 6, c);
        if (off > 0.5) teaSeats.push({ x: q.x, z: q.z, heading: Math.atan2(-(p.x - q.x), -(p.z - q.z)) });
      }
      if (r() < 0.35) prop('umbrella', st.at(t + 0.9, 0.35), TOP, 0, pick(plastics));
    }
  };
  const single = (st: Strip, kind: PropKind, t: number, half: number, off: number, color: string, turn = 0, depth = 0.4) => {
    if (!room(st, t - half, t + half)) return false;
    st.take(t - half - 0.1, t + half + 0.1);
    prop(kind, st.at(t, off), TOP, st.angle + turn, color);
    solid(st, t - half + 0.1, t + half - 0.1, off - depth, off + depth, 1);
    return true;
  };
  for (const l of lots.slice(0, fronts)) {
    const st = l.strip;
    if (!st) continue;
    const t0 = l.t - l.w / 2 + 0.3, t1 = l.t + l.w / 2 - 0.3;
    const shop = BOARDS[l.boards[0]].shop;
    if (shop === 'tea') { teaCorner(st, t0, t1); continue; }
    if (shop === 'food') {
      // the kitchen is a cart at the kerb; its stools stand beside it
      single(st, 'foodCart', t0 + 1.1, 0.95, 0.72, pick(['#c23a2e', '#2f6aa8', '#e0a63a', '#3f8a5a']), Math.PI, 0.5);
      teaCorner(st, t0 + 2.4, t1);
      continue;
    }
    const v = r();
    if (v < 0.1) cart(st, 'betelStand', l.t + (r() - 0.5) * 2, 0.6, 0.8, pick(['#2f7a4c', '#b8322a', '#d8a63a']));
    else if (v < 0.16) single(st, 'waterPots', l.t, 0.8, 0.7, '#ffffff', Math.PI);
    else if (v < 0.24 && cart(st, 'foodCart', t0 + 1.2, 0.95, 0.72, pick(['#c23a2e', '#2f6aa8', '#e0a63a']), 0.5)) prop('umbrella', st.at(t0 + 2.4, 0.5), TOP, 0, pick(plastics));
    if (r() < 0.12) single(st, 'bin', t1 - 0.3, 0.35, 0.5, pick(['#2f7a4c', '#3a6a9a', '#7a7d7f']));
    if (v > 0.16) bikes(st, t0 + r() * 0.8, v > 0.45 ? t1 : l.t + r() * l.w * 0.3);
    if (r() < 0.035) prop('dog', st.at(l.t, 2.5), TOP, r() * 6, pick(['#b98a5a', '#d8c4a0', '#7a5a3c', '#e8e0d0']), 1);
  }

  // whatever kerb is still empty, outside the towers mostly: bikes, pots, a cart here and there
  for (const st of strips) for (let t = 4; t < st.L - 6; t += 7 + r() * 9) {
    const v = r();
    if (v < 0.5) bikes(st, t, t + 3 + r() * 4);
    else if (v < 0.66) cart(st, 'foodCart', t, 0.95, 0.72, pick(['#c23a2e', '#2f6aa8', '#e0a63a', '#3f8a5a']), 0.5);
    else if (v < 0.76) cart(st, 'betelStand', t, 0.6, 0.8, pick(['#2f7a4c', '#b8322a', '#d8a63a']));
    else for (let k = 0; k < 3; k++) single(st, 'pot', t + k * 0.9, 0.3, 0.5, pick(['#b05a36', '#e9e4d8', '#8a8f8a']), r(), 0.25);
  }

  // The rice brokerage and the timber shop are old sheds: panelled walls on the sides that had none
  if (old) for (const [x, z, w, h, d, floors, open, tint] of [[SPOT.brokerage.x, SPOT.brokerage.z - 1, 16, 6, 10, 2, 0, '#d8c6a0'], [SPOT.timber.x, SPOT.timber.z + 2, 12, 4.5, 8, 1, 2, '#bfa27a']] as const) {
    for (let side = 0; side < 4; side++) {
      if (side === open) continue;
      const a = side * Math.PI / 2;
      const across = side % 2 ? d : w, out = (side % 2 ? w : d) / 2 + 0.02;
      const f = frame(x + Math.sin(a) * out, BANK_Y, z + Math.cos(a) * out, a);
      const n = Math.round(across / 2.8);
      for (let j = 0; j < floors; j++) for (let i = 0; i < n; i++) {
        const kind = r() < 0.55 ? 'arch' : 'blank';
        sheets.get('wall', x, z).panel(f, -across / 2 + across * i / n, h * j / floors, 0, across / n, h / floors, wallUv(kind, Math.floor(r() * 6)), rgb(tint), shade(rgb(tint), j ? 1 : 0.62));
      }
    }
  }

  // -------------------------------------------------------------------
  // Signs hung over the pavement on some shops
  lots.slice(0, fronts).forEach((l) => {
    if (r() > 0.42 || !l.strip) return;
    const f = frame(l.x, BANK_Y, l.z, l.angle);
    const x = (r() < 0.5 ? -1 : 1) * (l.w / 2 - 0.25);
    const y = 4.55, s = 0.95;
    const plain = sheets.get('plain', l.x, l.z);
    const sh = sheets.get('sign', l.x, l.z);
    const shop = BOARDS[l.boards[0]].shop;
    const same: Partial<Record<typeof shop, number>> = { pharmacy: 0, tea: 1, gold: 2, phone: 3, food: 4, salon: 5 };
    const uv = boxSignUv(same[shop] ?? 6 + Math.floor(r() * (BOXES - 6)));
    const z0 = 1.02;
    plain.box(f, x, y, z0 + s / 2, 0.16, s, s, rgb('#d8d8d2'), 'lr');
    plain.box(f, x, y + s * 0.8, z0 / 2, 0.05, 0.05, z0, rgb('#55595c'), 'fb');
    plain.box(f, x, y + s * 0.15, z0 / 2, 0.05, 0.05, z0, rgb('#55595c'), 'fb');
    sh.quad(f, [x + 0.082, y, z0 + s], [x + 0.082, y, z0], [x + 0.082, y + s, z0], [x + 0.082, y + s, z0 + s], uv);
    sh.quad(f, [x - 0.082, y, z0], [x - 0.082, y, z0 + s], [x - 0.082, y + s, z0 + s], [x - 0.082, y + s, z0], uv);
  });

  // -------------------------------------------------------------------
  // The tall buildings let their ground floors out as shops
  const glazed = BOARDS.map((_, i) => i).filter((i) => i > 2 && hasGlassFront(BOARDS[i].shop));
  for (const t of TOWERS) for (let side = 0; side < 4; side++) {
    const a = side * Math.PI / 2;
    const across = side % 2 ? t.d : t.w, out = (side % 2 ? t.w : t.d) / 2 + 0.03;
    const ahead = { x: t.x + Math.sin(a) * (out + 7), z: t.z + Math.cos(a) * (out + 7) };
    if (!STREETS.some((s) => segDistance(ahead, s.a, s.b).d < s.w / 2 + 4)) continue;
    const f = frame(t.x + Math.sin(a) * out, BANK_Y, t.z + Math.cos(a) * out, a);
    const n = Math.floor((across - 0.6) / 4.7), uw = (across - 0.6) / n;
    for (let i = 0; i < n; i++) {
      const x = -across / 2 + 0.3 + uw * (i + 0.5);
      if (side === t.face && Math.abs(x) < uw * 0.6) continue; // the lobby door
      const b = pick(glazed);
      sheets.get('shop', f.x, f.z).panel(f, x - uw / 2 + 0.1, 0.27, 0, uw - 0.2, 2.85, glassFor(BOARDS[b].shop));
      shopAt(f, a, { board: b, x, w: uw - 0.2, open: false, keeper: { x: x - uw / 2 + 0.9, z: 0.55, y: 0.15 } });
      const bh = Math.min(1, (uw - 0.3) / 4.67);
      sheets.get('plain', f.x, f.z).box(f, x, 3.2, 0.06, bh * 4.67, bh, 0.14, rgb('#6c7073'), 'b');
      sheets.get('sign', f.x, f.z).panel(f, x - bh * 2.335, 3.2, 0.135, bh * 4.67, bh, signUv(b));
    }
  }

  // -------------------------------------------------------------------
  // Trodden ground between the houses, fading out where the fields begin
  const atlas = painted ??= createAtlas();
  const yard = new THREE.MeshStandardMaterial({ map: atlas.yard, vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 });
  for (const { x0, x1, z0, z1 } of old ? [{ x0: 62, x1: 322, z0: -262, z1: 118 }] : plan.blocks) {
    const step = 4;
    const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
    const pos: number[] = [], uv: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [];
    const P = SPOT.palace, out = P.outer;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      pos.push(x, BANK_Y + 0.03, z);
      nor.push(0, 1, 0);
      uv.push(x / 9, -z / 9);
      const n = Math.sin(x * 0.07 + Math.sin(z * 0.05) * 2) * Math.cos(z * 0.061 + x * 0.02);
      const k = 0.88 + n * 0.12 + r() * 0.05;
      const edge = Math.min((x - x0) / 10, (x1 - x) / 14, (z - z0) / 24, (z1 - z) / 14);
      // greener and thinner away from the shops
      const quiet = old ? Math.max(0, Math.min(1, (-70 - z) / 60)) : 0;
      col.push(k, k * (0.98 + quiet * 0.03), k * (0.95 - quiet * 0.08), Math.max(0, Math.min(1, edge)) * (1 - quiet * (0.35 + n * 0.3)));
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      if (x + step > P.x - out && x < P.x + out && z + step > P.z - out && z < P.z + out) continue;
      const a = j * (nx + 1) + i;
      idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, yard);
    m.receiveShadow = true;
    m.renderOrder = -1;
    m.name = 'city-yard';
    root.add(m);
    // streets win over the yard at any distance
    o.paving.polygonOffset = true;
    o.paving.polygonOffsetUnits = -8;
  }

  // -------------------------------------------------------------------
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
  const spill = new THREE.MeshBasicMaterial({ map: atlas.spill, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -14 });
  const mats: Record<Exclude<SheetKind, 'spill'>, THREE.MeshStandardMaterial> = {
    wall: std({ map: atlas.wall, bumpMap: atlas.wallBump, bumpScale: 2.2, roughness: 0.88, emissiveMap: atlas.wallGlow, emissive: '#ffffff', emissiveIntensity: 0 }),
    shop: std({ map: atlas.shop, roughness: 0.75, emissiveMap: atlas.shopGlow, emissive: '#fff2dc', emissiveIntensity: 0.22 }),
    sign: std({ map: atlas.sign, roughness: 0.55, emissiveMap: atlas.sign, emissive: '#ffffff', emissiveIntensity: 0 }),
    plain: std({ map: atlas.grime, roughness: 0.9 }),
    cloth: std({ map: atlas.grime, roughness: 0.95, side: THREE.DoubleSide }),
    iron: std({ map: atlas.iron, roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide }),
    rail: std({ map: atlas.rail, alphaTest: 0.45, roughness: 0.6, side: THREE.DoubleSide }),
    pave: std({ map: atlas.pave, roughness: 0.95 }),
    lamp: std({ color: '#f3f1e6', emissive: '#ffe2ae', emissiveIntensity: 0, roughness: 0.4 }),
  };
  sheets.build(root, { ...mats, spill }, ['pave', 'lamp', 'shop', 'spill']);
  // from the hills and across the river only walls and roofs still tell; the rest is finer than a pixel
  const far: Partial<Record<SheetKind, number>> = { iron: 280, rail: 280, cloth: 300, sign: 340, lamp: 340, shop: 340, spill: 340, pave: 420, plain: 520 };
  for (const m of root.children) { const k = far[m.name.slice(5) as SheetKind]; if (k) m.userData.reach = k; }
  const pools = root.children.filter((m) => m.name === 'city-spill');
  for (const m of pools) m.receiveShadow = m.visible = false;
  const props = std({ roughness: 0.42, metalness: 0.08 });
  scatter.build(root, buildModels(), props, (k) => REACH[k as PropKind]);
  // the motorbikes at the kerb are the same two that ride past
  for (const [kind, model] of [['motorbike', 'moto'], ['scooter', 'scooter']] as const) Promise.all([loadLight(model), loadLight(model, 'row')]).then(([near, far]) => {
    if (near && far) scatter.remodel(kind, near, far, LIGHT, 10);
  });
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#17181a' }));
    m.name = 'city-wires';
    root.add(m);
  }

  const dry = { pave: mats.pave.color.clone(), yard: yard.color.clone() };
  let shown = 0;
  return {
    /** Everywhere in town that sells something. */
    shops,
    /** Pavement height at a point, or null off the pavement. */
    kerb,
    /** Street lamp heads, over the carriageway. */
    lamps,
    /** Stools at the tea and noodle shops. */
    teaSeats,
    /** Shade trees along the kerbs, for whoever plants the trees. */
    trees,
    /** Every house: where its walls stand and how high its roof is. */
    roofs: lots.flatMap((l, i) => (gone[i] ? [] : [{ ...built[i], y: l.y + tops[i], flat: !!l.flat }])),
    materials: { ...mats, yard },
    /** 0 by day, 1 after dark: shop interiors, signs, windows and lamp heads. */
    setNight(k: number) {
      mats.shop.emissiveIntensity = 0.22 + k * 0.75;
      mats.sign.emissiveIntensity = k * 0.6;
      mats.wall.emissiveIntensity = k * 0.8;
      mats.lamp.emissiveIntensity = k * 4;
      spill.opacity = k * 0.5;
      for (const m of pools) m.visible = k > 0.02;
    },
    /** 0 dry, 1 soaked. */
    setWet(k: number) {
      for (const [m, c, low] of [[mats.pave, dry.pave, 0.22], [yard, dry.yard, 0.35]] as const) {
        m.color.copy(c).multiplyScalar(1 - k * 0.42);
        m.roughness = 0.97 + (low - 0.97) * k;
      }
    },
    /** Switches small things on and off round the player. */
    update(dt: number, x: number, z: number) {
      shown -= dt;
      if (shown > 0) return;
      shown = 0.3;
      scatter.show(x, z);
    },
  };
}
