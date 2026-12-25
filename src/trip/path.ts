import type { P2 } from './layout';

// A way on foot round parked motorbikes, carts and corners: a search over a
// fine grid between here and there, then pulled straight. For short walks, up
// to a street's width and a bit.

const CELL = 0.4;
const ROOM = 9;
const MOST = 9000;

/** Corners to walk by, ending at `to`; just `to` when it is a straight walk, null when no way was found. */
export function footpath(from: P2, to: P2, open: (x: number, z: number) => boolean): P2[] | null {
  const clear = (a: P2, b: P2) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.15);
    for (let i = 1; i <= n; i++) if (!open(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    return true;
  };
  if (clear(from, to)) return [to];
  const x0 = Math.min(from.x, to.x) - ROOM, z0 = Math.min(from.z, to.z) - ROOM;
  const w = Math.ceil((Math.abs(from.x - to.x) + ROOM * 2) / CELL), h = Math.ceil((Math.abs(from.z - to.z) + ROOM * 2) / CELL);
  const at = (k: number): P2 => ({ x: x0 + (k % w + 0.5) * CELL, z: z0 + (Math.floor(k / w) + 0.5) * CELL });
  const cell = (p: P2) => Math.floor((p.x - x0) / CELL) + Math.floor((p.z - z0) / CELL) * w;
  const goal = cell(to), start = cell(from);
  const cost = new Map<number, number>([[start, 0]]);
  const came = new Map<number, number>();
  const known = new Map<number, boolean>();
  const free = (k: number) => {
    let v = known.get(k);
    if (v === undefined) { const p = at(k); known.set(k, v = k === goal || open(p.x, p.z)); }
    return v;
  };
  // a queue in buckets by estimated length, which is all the order this needs
  const buckets: number[][] = [];
  const push = (k: number, g: number) => {
    const p = at(k);
    (buckets[Math.floor((g + Math.hypot(p.x - to.x, p.z - to.z)) / 0.2)] ??= []).push(k);
  };
  push(start, 0);
  const done = new Set<number>();
  for (let b = 0; b < buckets.length && done.size < MOST; b++) while (buckets[b]?.length && done.size < MOST) {
    const k = buckets[b].pop()!;
    if (done.has(k)) continue;
    done.add(k);
    if (k === goal) {
      const line = [to];
      for (let q = came.get(k); q !== undefined && q !== start; q = came.get(q)) line.unshift(at(q));
      const out: P2[] = [];
      let here = from;
      for (let i = 0; i < line.length;) {
        let far = i;
        for (let j = line.length - 1; j > i; j--) if (clear(here, line[j])) { far = j; break; }
        out.push(here = line[far]);
        i = far + 1;
      }
      return out;
    }
    const i = k % w, j = Math.floor(k / w), g = cost.get(k)!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di, c = j + dj;
      if (a < 0 || c < 0 || a >= w || c >= h) continue;
      const n = a + c * w;
      if (done.has(n) || !free(n) || (di && dj && !(free(i + di + j * w) && free(i + (j + dj) * w)))) continue;
      const len = g + CELL * (di && dj ? Math.SQRT2 : 1);
      if (len < (cost.get(n) ?? Infinity)) { cost.set(n, len); came.set(n, k); push(n, len); }
    }
  }
  return null;
}
