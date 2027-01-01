import type { P2 } from '../trip/layout';
import type { Arena } from './arena';

// Keeping close behind something: where there is a wall, a crate or a parapet
// to press up against, and where to lean out from it.

export interface Hug extends P2 {
  /** Out from the wall, towards the player. */
  nx: number; nz: number;
  /** Low enough to shoot over; otherwise one leans round the end of it. */
  low: boolean;
  /** Where one leans out to, at whichever ends are near. */
  ends: P2[];
}

const ARM = 1.25, CLOSE = 0.44;

/** The nearest thing within arm's reach to hide behind, or null. */
export function findHug(arena: Arena, walkable: (x: number, z: number, y: number) => boolean, x: number, y: number, z: number): Hug | null {
  let best: { t: number; x: number; z: number; nx: number; nz: number } | null = null;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, dx = Math.sin(a) * ARM, dz = Math.cos(a) * ARM;
    const hit = arena.cast(x, y + 0.45, z, dx, 0, dz);
    if (hit && Math.abs(hit.ny) < 0.5 && (!best || hit.t < best.t - 1e-3)) best = { t: hit.t, x: x + dx * hit.t, z: z + dz * hit.t, nx: hit.nx, nz: hit.nz };
  }
  if (!best) return null;
  const { nx, nz } = best;
  let at = { x: best.x + nx * CLOSE, z: best.z + nz * CLOSE };
  if (!walkable(at.x, at.z, y)) at = { x, z };
  const wall = (q: P2, h: number) => !!arena.cast(q.x, y + h, q.z, -nx * 1.15, 0, -nz * 1.15);
  // a post is nothing to hide behind: there has to be wall on at least one side as well
  const tx = -nz, tz = nx;
  if (!wall({ x: at.x + tx * 0.3, z: at.z + tz * 0.3 }, 0.45) && !wall({ x: at.x - tx * 0.3, z: at.z - tz * 0.3 }, 0.45)) return null;
  const low = !wall(at, 1.5), ends: P2[] = [];
  if (!low) for (const s of [1, -1]) for (let d = 0.15; d < 1.8; d += 0.15) {
    const q = { x: at.x + tx * s * d, z: at.z + tz * s * d };
    if (!walkable(q.x, q.z, y)) break;
    if (wall(q, 1.2)) continue;
    const e = { x: q.x + tx * s * 0.35, z: q.z + tz * s * 0.35 };
    ends.push(walkable(e.x, e.z, y) ? e : q);
    break;
  }
  return { ...at, nx, nz, low, ends };
}
