import * as THREE from 'three';
import type { P2 } from '../trip/layout';

// Someone knocked off their feet: thrown through the air, a bounce and a slide,
// a moment on the ground, and up again, shaken but whole. Shared by the crowd
// and the named villagers, who are drawn in quite different ways.

export interface Tumble {
  /** Where they are; `up` is how far the feet are off the ground. */
  x: number; z: number; up: number;
  vx: number; vz: number; vy: number;
  /** The way they fall, and how far they have gone over (0 upright, a quarter turn is flat). */
  dir: number; tip: number; spin: number; flat: number;
  is: 'air' | 'down' | 'rising';
  t: number;
}

/** The player's vehicle, for finding who is under its wheels. */
export interface Striker { x: number; z: number; h: number; hl: number; hw: number; vx: number; vz: number; y: number; }

/** Which way and whether someone at `at` is struck: null, or away from the vehicle. */
export function struck(c: Striker, at: P2): { nx: number; nz: number } | null {
  const dx = at.x - c.x;
  const dz = at.z - c.z;
  const cos = Math.cos(c.h);
  const sin = Math.sin(c.h);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  if (Math.abs(lx) > c.hw + 0.24 || Math.abs(lz) > c.hl + 0.24) return null;
  const side = Math.sign(lx) || 1;
  return { nx: cos * side, nz: -sin * side };
}

interface Floor { walkable(x: number, z: number, feet?: number): boolean; }

/** `vx, vz` is what hit them; (nx, nz) points from it to them. */
export function fling(at: P2, vx: number, vz: number, nx: number, nz: number): Tumble {
  const speed = Math.min(16, Math.hypot(vx, vz));
  const L = Math.hypot(vx, vz) || 1;
  // faster than the vehicle, or it would drive on through them
  const go = 1.6 + speed * 1.02;
  const x = vx / L * go + nx * (1 + speed * 0.24);
  const z = vz / L * go + nz * (1 + speed * 0.24);
  const vy = 2.6 + speed * 0.2;
  // a hard knock turns them right over once
  const flat = Math.PI / 2 + (speed > 8 ? Math.PI * 2 : 0);
  return { x: at.x, z: at.z, up: 0.05, vx: x, vz: z, vy, dir: Math.atan2(x, z), tip: 0, spin: flat / (2 * vy / 9.8), flat, is: 'air', t: 0 };
}

/** One step of it; false once they are on their feet. */
export function tumble(f: Tumble, dt: number, floor: Floor, feet: number): boolean {
  f.t += dt;
  const x = f.x + f.vx * dt;
  const z = f.z + f.vz * dt;
  if (floor.walkable(x, z, feet)) { f.x = x; f.z = z; } else { f.vx *= -0.25; f.vz *= -0.25; }
  if (f.is === 'air') {
    f.vy -= 9.8 * dt;
    f.up += f.vy * dt;
    f.tip = Math.min(f.flat, f.tip + f.spin * dt);
    if (f.up <= 0 && f.vy < 0) {
      f.up = 0;
      f.vx *= 0.55;
      f.vz *= 0.55;
      if (f.vy < -2.2) f.vy *= -0.3;
      else { f.is = 'down'; f.t = 0; f.tip = Math.PI / 2; f.up = 0; }
    }
    return true;
  }
  const drag = Math.exp(-dt * 5);
  f.vx *= drag;
  f.vz *= drag;
  if (f.is === 'down') {
    if (f.t > 1.5) { f.is = 'rising'; f.t = 0; }
    return true;
  }
  const k = Math.min(1, f.t / 0.9);
  f.tip = Math.PI / 2 * (1 - k * k * (3 - 2 * k));
  return k < 1;
}

const axis = new THREE.Vector3();
const over = new THREE.Quaternion();
const waist = new THREE.Vector3();

/** Turns a standing pose (feet at `pos`, turned by `q`) over about the waist. */
export function tipped(f: Tumble, size: number, pos: THREE.Vector3, q: THREE.Quaternion) {
  const mid = 0.92 * size;
  over.setFromAxisAngle(axis.set(Math.cos(f.dir), 0, -Math.sin(f.dir)), f.tip);
  q.premultiply(over);
  waist.set(0, -mid, 0).applyQuaternion(over);
  // lying down, the middle of the body is a hand's breadth off the ground
  pos.y += f.up + 0.17 + (mid - 0.17) * Math.abs(Math.cos(f.tip));
  pos.add(waist);
}
