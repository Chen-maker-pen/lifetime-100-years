import * as THREE from 'three';
import { towerBoxes, TOWERS } from '../open/towers';
import type { Block, Climb, P3 } from '../open/climbs';
import type { MoodHost } from '../mood/types';
import { painted } from '../mandalay/kit';
import type { P2 } from '../trip/layout';

// Where the paint match is played: four streets round the business quarter east
// of the market, roped off, with things to hide behind. It knows what stops a
// ball, the way from any place to any other, roofs included, and good places to
// stand.

export const ZONE = { x0: 176, x1: 310, z0: -2.6, z1: 59.6 };
export const GROUND = 1.35;
export type TeamId = 'blue' | 'gold';
export const TEAMS: Record<TeamId, { name: [string, string]; color: string; paint: string; cloth: string }> = {
  blue: { name: ['အပြာအဖွဲ့', 'Blue team'], color: '#4db4ff', paint: '#1583ff', cloth: '#1f6fd0' },
  gold: { name: ['လိမ္မော်အဖွဲ့', 'Orange team'], color: '#ffa040', paint: '#ff6a00', cloth: '#e06a12' },
};
/** Where each team starts, and where its motorbike and car stand. */
export const BASES: Record<TeamId, { at: P2; h: number; moto: P2 & { h: number }; car: P2 & { h: number } }> = {
  blue: { at: { x: 183.6, z: 38 }, h: 0, moto: { x: 181.4, z: 29, h: 0 }, car: { x: 179, z: 34, h: Math.PI } },
  gold: { at: { x: 302.6, z: 32 }, h: 0, moto: { x: 304.4, z: 22, h: 0 }, car: { x: 301.4, z: 38, h: Math.PI } },
};

/** The roads a rider can go round by: corners, and which are joined. */
export const CORNERS: P2[] = [{ x: 180, z: 4 }, { x: 238, z: 4 }, { x: 306, z: 4 }, { x: 306, z: 54 }, { x: 238, z: 54 }, { x: 180, z: 54 }];
export const JOINED: number[][] = [[1, 5], [0, 2, 4], [1, 3], [2, 4], [3, 5, 1], [4, 0]];

type Kind = 'drums' | 'tyres' | 'crate' | 'bags';
/** [kind, x, z, turned a quarter round]. */
const COVER: [Kind, number, number, boolean?][] = [
  // down the middle of the streets
  ['bags', 238, 12, true], ['drums', 238, 21], ['crate', 238, 33], ['tyres', 238, 43], ['bags', 197, 4], ['crate', 213, 4], ['drums', 226, 4], ['bags', 251, 4], ['tyres', 268, 4], ['crate', 288, 4],
  ['drums', 195, 54], ['bags', 211, 54], ['crate', 225, 54], ['crate', 252, 54], ['bags', 270, 54], ['tyres', 290, 54],
  // the lanes behind the buildings
  ['bags', 209, 26.6], ['crate', 211.2, 15], ['drums', 200.6, 27.8], ['tyres', 226.6, 29.2], ['crate', 232, 24, true], ['bags', 233.2, 38, true], ['drums', 231.8, 14],
  ['crate', 247.4, 29.4], ['bags', 268, 27], ['tyres', 271.5, 30.2], ['drums', 297.4, 16], ['crate', 298.6, 29], ['bags', 299.5, 38, true], ['tyres', 187.2, 38.4], ['crate', 186.6, 45], ['bags', 188.5, 32.6],
  // and more of them, so that there is always something within a few steps
  ['crate', 180, 16, true], ['bags', 180, 46, true], ['drums', 189, 4], ['crate', 204, 54], ['drums', 219.5, 4], ['tyres', 219, 54], ['bags', 232.5, 54], ['drums', 244, 4], ['bags', 260, 4], ['tyres', 245, 54], ['drums', 261, 54], ['bags', 279, 4], ['crate', 280, 54],
  ['bags', 306, 12, true], ['crate', 306, 44, true], ['tyres', 238, 27], ['bags', 238, 48.5, true], ['crate', 238, 7.5], ['tyres', 297, 4], ['bags', 298, 54], ['bags', 219, 27.5], ['drums', 257, 28], ['crate', 278, 28], ['tyres', 287, 28],
];
const SIZE: Record<Kind, [number, number, number]> = { drums: [1.7, 1.15, 0.8], tyres: [1.5, 1.2, 0.95], crate: [1.4, 1.35, 1.3], bags: [2.4, 1.05, 0.75] };

export interface Hit { t: number; nx: number; ny: number; nz: number; }

/** Where along a → a+d (0..1) a box is entered, or null. */
export function meets(b: Block, ax: number, ay: number, az: number, dx: number, dy: number, dz: number, out: Hit): boolean {
  let t0 = 0, t1 = 1, axis = -1;
  const lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1], a = [ax, ay, az], d = [dx, dy, dz];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (a[i] < lo[i] || a[i] > hi[i]) return false; continue; }
    let p = (lo[i] - a[i]) / d[i], q = (hi[i] - a[i]) / d[i];
    if (p > q) [p, q] = [q, p];
    if (p > t0) { t0 = p; axis = i; }
    if (q < t1) t1 = q;
    if (t0 > t1) return false;
  }
  if (axis < 0 || t0 >= out.t) return false;
  out.t = t0;
  out.nx = axis === 0 ? -Math.sign(dx) : 0;
  out.ny = axis === 1 ? -Math.sign(dy) : 0;
  out.nz = axis === 2 ? -Math.sign(dz) : 0;
  return true;
}

export interface Spot extends P2 { y: number; on: Climb | null; /** Which way it looks out, on a roof. */ h?: number; }

export function createArena(host: MoodHost) {
  const { world, scene, drive } = host;
  const climbs = world.climbs.climbs;
  const BANK = GROUND - 0.15;

  // ----- What stops a ball
  const walls: Block[] = [];
  const wide = (r: { x0: number; x1: number; z0: number; z1: number }) => r.x1 > ZONE.x0 - 45 && r.x0 < ZONE.x1 + 45 && r.z1 > ZONE.z0 - 45 && r.z0 < ZONE.z1 + 45;
  TOWERS.forEach((t, n) => walls.push(...towerBoxes(t, n).map((b) => ({ ...b, y0: 0, y1: b.y1 + BANK }))));
  for (const r of world.city.roofs) if (wide(r)) {
    walls.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: 0, y1: r.y });
    if (r.flat) for (const [x0, x1, z0, z1] of [[r.x0, r.x1, r.z0, r.z0 + 0.17], [r.x0, r.x1, r.z1 - 0.17, r.z1], [r.x0, r.x0 + 0.17, r.z0, r.z1], [r.x1 - 0.17, r.x1, r.z0, r.z1]]) walls.push({ x0, x1, z0, z1, y0: r.y, y1: r.y + 0.7 });
  }
  for (const c of climbs) {
    walls.push(...c.blocks);
    if (!c.tower) continue;
    const r = { x0: c.roof.x0 - 0.24, x1: c.roof.x1 + 0.24, z0: c.roof.z0 - 0.24, z1: c.roof.z1 + 0.24 }, g = c.gate!;
    const rim = (side: string, a: number, b: number) => {
      const add = (p: number, q: number) => walls.push({ ...(side === 'n' ? { x0: p, x1: q, z0: r.z0, z1: r.z0 + 0.18 } : side === 's' ? { x0: p, x1: q, z0: r.z1 - 0.18, z1: r.z1 } : side === 'w' ? { x0: r.x0, x1: r.x0 + 0.18, z0: p, z1: q } : { x0: r.x1 - 0.18, x1: r.x1, z0: p, z1: q }), y0: c.y, y1: c.y + 0.95 });
      if (side === g.side) { add(a, g.a); add(g.b, b); } else add(a, b);
    };
    rim('n', r.x0, r.x1); rim('s', r.x0, r.x1); rim('w', r.z0, r.z1); rim('e', r.z0, r.z1);
  }
  // parked motorbikes, stalls and posts: low or thin
  for (const c of world.colliders) if (wide(c) && (c.h ?? 0) <= 4.01 && c.x1 - c.x0 < 12) walls.push({ x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, y0: 0, y1: BANK + (c.h ?? 1) });

  // ----- Things to hide behind, only while there is a match
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const cover: (Block & { kind: Kind })[] = [];
  const feet = climbs.filter((c) => !c.from).flatMap((c) => c.path.slice(0, 2));
  for (const [kind, x, z, turned] of COVER) {
    let [w, h, d] = SIZE[kind];
    if (turned) [w, d] = [d, w];
    const b = { kind, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: 0, y1: BANK + 0.1 + h };
    let ok = !feet.some((f) => Math.hypot(f.x - x, f.z - z) < 1.9);
    for (const [px, pz] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1], [x, z]]) ok &&= world.walkable(px, pz, GROUND);
    if (ok) cover.push(b);
  }
  dressCover(root, cover, world);
  const rope = dressEdge(root, world);
  const open = world.walkable;
  world.walkable = (x, z, y = 0) => open(x, z, y) && !(root.visible && y < GROUND + 1.2 && cover.some((c) => x > c.x0 - 0.24 && x < c.x1 + 0.24 && z > c.z0 - 0.24 && z < c.z1 + 0.24));
  const solid: Block[] = [...walls, ...cover];

  // A grid over the ground plan, so that a ball only asks what is near.
  const TILE = 8, OX = ZONE.x0 - 60, OZ = ZONE.z0 - 60, NX = Math.ceil((ZONE.x1 - ZONE.x0 + 120) / TILE), NZ = Math.ceil((ZONE.z1 - ZONE.z0 + 120) / TILE);
  const tiles: Block[][] = Array.from({ length: NX * NZ }, () => []);
  for (const b of solid) for (let i = Math.max(0, Math.floor((b.x0 - OX) / TILE)); i <= Math.min(NX - 1, Math.floor((b.x1 - OX) / TILE)); i++) for (let j = Math.max(0, Math.floor((b.z0 - OZ) / TILE)); j <= Math.min(NZ - 1, Math.floor((b.z1 - OZ) / TILE)); j++) tiles[j * NX + i].push(b);

  /** The first wall, roof or piece of cover from a along d, as a share of d; the ground counts too. */
  function cast(ax: number, ay: number, az: number, dx: number, dy: number, dz: number): Hit | null {
    const hit: Hit = { t: 1, nx: 0, ny: 0, nz: 0 };
    let any = false;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (TILE * 0.5)));
    let seen = -1;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      if (t - 1 / n > hit.t) break;
      const i = Math.floor((ax + dx * t - OX) / TILE), j = Math.floor((az + dz * t - OZ) / TILE);
      if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
      const key = j * NX + i;
      if (key === seen) continue;
      seen = key;
      for (const b of tiles[key]) if (meets(b, ax, ay, az, dx, dy, dz, hit)) any = true;
    }
    // a corner may be cut between two samples; half a tile apart they rarely miss, and then only by a hand's breadth
    const floor = GROUND - 0.12;
    if (dy < 0 && ay + dy * hit.t < floor && ay > floor) { hit.t = (floor - ay) / dy; hit.nx = hit.nz = 0; hit.ny = 1; any = true; }
    return any ? hit : null;
  }
  const sees = (a: P3, b: P3) => !cast(a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z);

  // ----- The way from here to there
  const CELL = 0.6, W = Math.ceil((ZONE.x1 - ZONE.x0) / CELL), H = Math.ceil((ZONE.z1 - ZONE.z0) / CELL);
  const known = new Int8Array(W * H).fill(-1);
  const cx = (i: number) => ZONE.x0 + (i + 0.5) * CELL, cz = (j: number) => ZONE.z0 + (j + 0.5) * CELL;
  const clear = (x: number, z: number) => world.walkable(x, z, GROUND) && !world.climbs.raised(x, z, GROUND + 0.3) && !drive.blocks(x, z, 0.1);
  function free(i: number, j: number) {
    if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) return false;
    const k = j * W + i;
    if (known[k] < 0) { const x = cx(i), z = cz(j); known[k] = clear(x, z) && clear(x - 0.24, z) && clear(x + 0.24, z) && clear(x, z - 0.24) && clear(x, z + 0.24) ? 1 : 0; }
    return known[k] === 1;
  }
  const cost = new Float32Array(W * H), came = new Int32Array(W * H), shut = new Uint8Array(W * H);
  const cellOf = (p: P2): [number, number] => [Math.floor((p.x - ZONE.x0) / CELL), Math.floor((p.z - ZONE.z0) / CELL)];
  /** The free square nearest to a point. */
  function nearest(p: P2): [number, number] | null {
    const [i, j] = cellOf(p);
    for (let r = 0; r < 9; r++) {
      let best: [number, number] | null = null, d = Infinity;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && free(i + a, j + b)) {
        const q = Math.hypot(cx(i + a) - p.x, cz(j + b) - p.z);
        if (q < d) { d = q; best = [i + a, j + b]; }
      }
      if (best) return best;
    }
    return null;
  }
  const straight = (a: P2, b: P2) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL * 0.5));
    for (let k = 1; k < n; k++) { const [i, j] = cellOf({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }); if (!free(i, j)) return false; }
    return true;
  };
  const heap: number[] = [], rank: number[] = [];
  function push(k: number, f: number) {
    let i = heap.length;
    heap.push(k); rank.push(f);
    while (i > 0) { const q = (i - 1) >> 1; if (rank[q] <= rank[i]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; [rank[q], rank[i]] = [rank[i], rank[q]]; i = q; }
  }
  function pop() {
    const top = heap[0], k = heap.pop()!, f = rank.pop()!;
    if (heap.length) {
      heap[0] = k; rank[0] = f;
      for (let i = 0; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && rank[c + 1] < rank[c]) c++; if (rank[i] <= rank[c]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; [rank[c], rank[i]] = [rank[i], rank[c]]; i = c; }
    }
    return top;
  }
  /** Along the ground, pulled straight; null when there is no way. */
  function ground(a: P2, b: P2): P3[] | null {
    const s = nearest(a), g = nearest(b);
    if (!s || !g) return null;
    const goal = g[1] * W + g[0], start = s[1] * W + s[0];
    cost.fill(Infinity); shut.fill(0); heap.length = rank.length = 0;
    cost[start] = 0; came[start] = -1;
    push(start, 0);
    let found = start === goal;
    while (heap.length && !found) {
      const k = pop();
      if (shut[k]) continue;
      shut[k] = 1;
      if (k === goal) { found = true; break; }
      const i = k % W, j = (k / W) | 0;
      for (let a1 = -1; a1 <= 1; a1++) for (let b1 = -1; b1 <= 1; b1++) {
        if (!a1 && !b1 || !free(i + a1, j + b1)) continue;
        if (a1 && b1 && (!free(i + a1, j) || !free(i, j + b1))) continue;
        const n = (j + b1) * W + i + a1, c = cost[k] + (a1 && b1 ? 1.414 : 1);
        if (c >= cost[n]) continue;
        cost[n] = c; came[n] = k;
        push(n, c + Math.hypot(i + a1 - g[0], j + b1 - g[1]));
      }
    }
    if (!found) return null;
    const line: P2[] = [];
    for (let k = goal; k >= 0; k = came[k]) line.unshift({ x: cx(k % W), z: cz((k / W) | 0) });
    const out: P3[] = [];
    for (let i = 0; i < line.length;) {
      out.push({ ...line[i], y: GROUND });
      if (i === line.length - 1) break;
      let far = i + 1;
      for (let j = Math.min(line.length - 1, i + 60); j > i + 1; j -= 3) if (straight(line[i], line[j])) { far = j; break; }
      i = far;
    }
    return out;
  }

  /** The corners of the walk round a roof, clear of what stands in the middle. */
  const ring = (c: Climb): P2[] => { const r = c.open, i = c.tower ? 0.7 : 0.55; return [{ x: r.x0 + i, z: r.z0 + i }, { x: r.x1 - i, z: r.z0 + i }, { x: r.x1 - i, z: r.z1 - i }, { x: r.x0 + i, z: r.z1 - i }]; };
  function across(c: Climb, a: P2, b: P2): P3[] {
    if (!c.blocks.length) return [{ ...b, y: c.y }];
    // round the lift house by whichever corners are the shorter way
    const pts = ring(c), near = (p: P2) => pts.reduce((m, q, i) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(pts[m].x - p.x, pts[m].z - p.z) ? i : m), 0);
    const i = near(a), j = near(b), step = (j - i + 4) % 4 === 3 ? 3 : 1, out: P3[] = [];
    for (let k = i; ; k = (k + step) % 4) { out.push({ ...pts[k], y: c.y }); if (k === j) break; }
    return [...out, { ...b, y: c.y }];
  }
  const chain = (c: Climb | null): Climb[] => (c ? [...chain(c.from), c] : []);
  /** From one place to another, by the stairs where it has to be. */
  function way(from: Spot, to: Spot): P3[] | null {
    const a = chain(from.on), b = chain(to.on);
    let same = 0;
    while (same < a.length && same < b.length && a[same] === b[same]) same++;
    const out: P3[] = [];
    let at: P2 = from;
    for (let i = a.length - 1; i >= same; i--) {
      const down = [...a[i].path].reverse();
      out.push(...across(a[i], at, down[0]), ...down);
      at = down[down.length - 1];
    }
    const next = b[same] ? b[same].path[0] : to;
    if (same) out.push(...across(b[same - 1], at, next));
    else { const g = ground(at, next); if (!g) return null; out.push(...g); }
    for (let i = same; i < b.length; i++) {
      out.push(...b[i].path);
      const last = b[i].path[b[i].path.length - 1];
      out.push(...across(b[i], last, b[i + 1] ? b[i + 1].path[0] : to));
    }
    return out;
  }

  // ----- Good places to stand
  let spots: Spot[] = [];
  function findSpots() {
    spots = [];
    const try_ = (x: number, z: number) => { const c = cellOf({ x, z }); if (free(...c) && !spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.2)) spots.push({ x: cx(c[0]), z: cz(c[1]), y: GROUND, on: null }); };
    for (const b of cover) for (const [x, z] of [[b.x0 - 0.75, (b.z0 + b.z1) / 2], [b.x1 + 0.75, (b.z0 + b.z1) / 2], [(b.x0 + b.x1) / 2, b.z0 - 0.75], [(b.x0 + b.x1) / 2, b.z1 + 0.75]]) try_(x, z);
    for (const b of walls) if (b.y1 > 6 && b.x0 > ZONE.x0 && b.x1 < ZONE.x1 && b.z0 > ZONE.z0 && b.z1 < ZONE.z1) for (const x of [b.x0 - 0.9, b.x1 + 0.9]) for (const z of [b.z0 + 0.6, b.z1 - 0.6]) try_(x, z);
  }
  const roofSpots = (c: Climb): Spot[] => { const m = { x: (c.roof.x0 + c.roof.x1) / 2, z: (c.roof.z0 + c.roof.z1) / 2 }; return ring(c).map((q) => ({ ...q, y: c.y, on: c, h: Math.atan2(-(q.x - m.x), -(q.z - m.z)) })); };

  return {
    climbs, cast, sees, way, ring, roofSpots, cover, clear,
    get spots() { return spots; },
    inside: (x: number, z: number, pad = 0) => x > ZONE.x0 + pad && x < ZONE.x1 - pad && z > ZONE.z0 + pad && z < ZONE.z1 - pad,
    /** Ropes and cover go up, and the ways are looked at afresh: all of them now, or the first runs across the ground would each make a hitch. */
    open() { root.visible = true; known.fill(-1); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) free(i, j); findSpots(); },
    /** Every square that can be walked on. */
    squares(each: (x: number, z: number, size: number) => void) { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (free(i, j)) each(cx(i), cz(j), CELL); },
    close() { root.visible = false; },
    /** The edge glows as the player comes near it. */
    update(dt: number, time: number, x: number, z: number) { if (root.visible) rope.update(dt, time, Math.min(x - ZONE.x0, ZONE.x1 - x, z - ZONE.z0, ZONE.z1 - z)); },
  };
}
export type Arena = ReturnType<typeof createArena>;

// ---------------------------------------------------------------------------

function dressCover(root: THREE.Group, cover: (Block & { kind: Kind })[], world: MoodHost['world']) {
  const mat = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
  const drum = [mat('#1f6fd0', 0.5), mat('#e06a12', 0.5), mat('#d8c23a', 0.5)], rubber = mat('#1a1b1d', 0.95), sack = mat('#b39a68', 1);
  const wood = new THREE.MeshStandardMaterial({ roughness: 0.9, map: painted(128, 128, (c) => {
    c.fillStyle = '#a47a4a'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(60,36,16,${0.12 + (i % 2) * 0.12})`; c.fillRect(0, i * 26, 128, 24); c.fillStyle = '#3a2614'; c.fillRect(0, i * 26 + 24, 128, 2); }
    c.fillStyle = '#7d5a34'; c.fillRect(0, 0, 14, 128); c.fillRect(114, 0, 14, 128);
  }, false) });
  const can = new THREE.CylinderGeometry(0.38, 0.38, 1.12, 16), tyre = new THREE.TorusGeometry(0.34, 0.13, 6, 14).rotateX(Math.PI / 2), bag = new THREE.SphereGeometry(0.5, 9, 5).scale(0.72, 0.24, 0.42);
  // everything of one kind is drawn in one go
  const lots = new Map<string, { g: THREE.BufferGeometry; m: THREE.Material; at: THREE.Matrix4[] }>();
  const turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0, w = 1, d = 1) => {
    const key = g.uuid + m.uuid;
    let l = lots.get(key);
    if (!l) lots.set(key, l = { g, m, at: [] });
    l.at.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn.setFromAxisAngle(up, ry), new THREE.Vector3(w, 1, d)));
  };
  const chest = new THREE.BoxGeometry(1, SIZE.crate[1], 1);
  cover.forEach((b, n) => {
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, y = world.surface(x, z, GROUND), w = b.x1 - b.x0, d = b.z1 - b.z0, long = w > d;
    if (b.kind === 'drums') for (const k of [-0.42, 0.42]) add(can, drum[(n + (k > 0 ? 1 : 0)) % 3], x + (long ? k : 0), y + 0.56, z + (long ? 0 : k));
    else if (b.kind === 'tyres') for (const k of [-0.4, 0.4]) for (let i = 0; i < 5; i++) add(tyre, rubber, x + (long ? k : 0) + Math.sin(i * 3 + n) * 0.03, y + 0.12 + i * 0.235, z + (long ? 0 : k));
    else if (b.kind === 'crate') add(chest, wood, x, y + SIZE.crate[1] / 2, z, 0, w, d);
    else for (let row = 0; row < 5; row++) for (let i = 0; i < 4 - row % 2; i++) { const k = (i - (3 - row % 2) / 2) * 0.62; add(bag, sack, x + (long ? k : 0), y + 0.12 + row * 0.205, z + (long ? 0 : k), long ? 0 : Math.PI / 2); }
  });
  for (const { g, m, at } of lots.values()) { const o = new THREE.InstancedMesh(g, m, at.length); at.forEach((q, i) => o.setMatrixAt(i, q)); o.castShadow = o.receiveShadow = true; root.add(o); }
}

/** Posts, bunting and a curtain of light round the edge. */
function dressEdge(root: THREE.Group, world: MoodHost['world']) {
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.05, 1.5, 7).translate(0, 0.75, 0), new THREE.MeshStandardMaterial({ color: '#e8e2d2', roughness: 0.7 }), 160);
  const flag = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), 900);
  flag.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.14, 0, 0, 0.14, 0, 0, 0, -0.32, 0], 3));
  flag.geometry.computeVertexNormals();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3();
  const tints = ['#4db4ff', '#ffa040', '#fff3d2'].map((c) => new THREE.Color(c));
  let posts = 0, flags = 0;
  const line: number[] = [];
  const { x0, x1, z0, z1 } = ZONE;
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 5);
    q.setFromAxisAngle(up, Math.abs(bx - ax) > 1 ? 0 : Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const p = (k: number) => { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; return { x, z, y: world.surface(x, z, GROUND) }; };
      const a = p(i), b = p(i + 1);
      if (posts < 160) post.setMatrixAt(posts++, m.compose(at.set(a.x, a.y, a.z), q, one));
      for (let k = 0; k < 7 && flags < 900; k++) {
        const t = (k + 0.5) / 7, y = a.y + (b.y - a.y) * t + 1.46 - Math.sin(t * Math.PI) * 0.22;
        flag.setMatrixAt(flags, m.compose(at.set(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t), q, one));
        flag.setColorAt(flags++, tints[(i * 7 + k) % 3]);
        const u = k / 7, v = (k + 1) / 7;
        for (const s of [u, v]) line.push(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s + 1.46 - Math.sin(s * Math.PI) * 0.22, a.z + (b.z - a.z) * s);
      }
    }
  }
  post.count = posts; flag.count = flags;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
  root.add(post, flag, new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#f4ecd8' })));
  const veil = new THREE.MeshBasicMaterial({ color: '#ff5a3c', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, map: painted(32, 128, (c) => {
    const k = c.createLinearGradient(0, 0, 0, 128); k.addColorStop(0, 'rgba(255,255,255,0)'); k.addColorStop(1, 'rgba(255,255,255,1)'); c.fillStyle = k; c.fillRect(0, 0, 32, 128);
  }, false) });
  const curtain = new THREE.Group();
  for (const [x, z, w, r] of [[(x0 + x1) / 2, z0, x1 - x0, 0], [(x0 + x1) / 2, z1, x1 - x0, 0], [x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2], [x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2]]) {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, 5), veil);
    o.position.set(x, GROUND + 2.3, z);
    o.rotation.y = r;
    curtain.add(o);
  }
  root.add(curtain);
  return {
    update(dt: number, time: number, room: number) {
      const want = room < 14 ? Math.min(0.42, (14 - room) / 14 * 0.42) * (0.85 + Math.sin(time * 4) * 0.15) : 0;
      veil.opacity += (want - veil.opacity) * Math.min(1, dt * 5);
      curtain.visible = veil.opacity > 0.01;
    },
  };
}
