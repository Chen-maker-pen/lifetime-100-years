import * as THREE from 'three';
import type { Walker } from '../trip/chapter';
import { PLOUGH } from '../thazin/farm/rigs';
import { F, toFarm } from '../trip/layout';

// Walking behind a plough: the player leans where they want to go, and the
// oxen come round to it in their own time.

/** Where the plough's handle is in the farm's metres, and which way it looks as the world turns. */
export interface Rig { x: number; z: number; h: number; v: number; }

/**
 * One frame behind the plough. `last` is where the player stood the frame before, `z` the middle of the plot.
 * Gives the point the share is at, how far it went and how much it turned, or null when it stood still.
 */
export function steerTeam(rig: Rig, p: Walker, last: { x: number; z: number }, z: number, dt: number, quick: number) {
  const v = Math.hypot(p.vx, p.vz), want = Math.hypot(p.x - last.x, p.z - last.z);
  let go = 0, turn = 0;
  if (v > 0.25 || want > 0.002) {
    const to = Math.atan2(-p.vx, -p.vz), off = Math.atan2(Math.sin(to - rig.h), Math.cos(to - rig.h));
    turn = Math.sign(off) * Math.min(Math.abs(off), dt * 1.5);
    rig.h += turn;
    go = Math.min(v, 2.1) * dt * Math.max(0.3, Math.cos(off)) * quick;
  }
  // the share stays inside the bunds
  const f = toFarm(last.x, last.z), sx = Math.sin(rig.h), sz = Math.cos(rig.h), g = PLOUGH.grip;
  const nx = THREE.MathUtils.clamp(f.x + sx * go, 7.2, 22.9), nz = THREE.MathUtils.clamp(f.z + sz * go, z - 7.3, z + 7.3);
  const inside = (x: number, k: number) => x > 7.3 && x < 22.9 && Math.abs(k - z) < 7.4;
  const ok = inside(nx + sx * g, nz + sz * g) || !inside(f.x + sx * g, f.z + sz * g);
  const a = ok ? { x: nx, z: nz } : f;
  rig.v = ok ? go / Math.max(dt, 1e-3) : 0;
  rig.x = a.x; rig.z = a.z;
  const q = F(a.x, a.z);
  p.x = q.x; p.z = q.z;
  p.heading = rig.h;
  return rig.v < 0.05 ? null : { x: a.x + sx * g, z: a.z + sz * g, go, turn: Math.abs(turn) };
}
