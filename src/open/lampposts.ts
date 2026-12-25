import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Lamp } from '../sky/lamps';
import { frontZ, SHAPES, toWorld, type Home, type P2 } from './homefield';
import { PAGODA, TEA, THAZIN_HOMES, THAZIN_LANES, WELL } from './thazin';

// Where lamps burn after dark: a bulb over the steps of every house, a few
// wooden lamp posts along the village lanes, and steel ones on town streets.

/** A post at x,z whose arm reaches `reach` metres toward dx,dz. */
export interface Post extends P2 { dx: number; dz: number; height: number; reach: number; ground: number; steel: boolean; }

const head = (p: Post): Lamp => ({ x: p.x + p.dx * p.reach, y: p.ground + p.height - 0.12, z: p.z + p.dz * p.reach, ground: p.ground, power: p.steel ? 1 : 0.75 });

/** Bulbs over the steps of a group of houses. */
export function porchBulbs(homes: Home[], ground: (x: number, z: number) => number): Lamp[] {
  return homes.map((h) => {
    const s = SHAPES[h.kind];
    const at = toWorld(h, s.w * 0.28, frontZ(s) - 0.2);
    const g = ground(h.x, h.z);
    return { x: at.x, y: g + s.floor + 1.95, z: at.z, ground: ground(at.x, at.z), power: 0.25 };
  });
}

/** Posts beside a path, every `gap` metres, `side` metres off its middle. */
export function postsAlong(path: P2[], gap: number, side: number, ground: (x: number, z: number) => number, steel: boolean, ok: (x: number, z: number) => boolean = () => true): Post[] {
  const out: Post[] = [];
  let left = gap * 0.35;
  let flip = 1;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / (L || 1);
    const uz = (b.z - a.z) / (L || 1);
    for (; left < L; left += gap) {
      const x = a.x + ux * left - uz * side * flip;
      const z = a.z + uz * left + ux * side * flip;
      if (ok(x, z)) out.push({ x, z, dx: uz * flip, dz: -ux * flip, ground: ground(x, z), height: steel ? 6.4 : 4.1, reach: steel ? 1.5 : 0.6, steel });
      flip = -flip;
    }
    left -= L;
  }
  return out;
}

/** Thazin's lamps in the farm's own metres. */
export function thazinLamps(ground: (x: number, z: number) => number, free: (x: number, z: number) => boolean) {
  const posts = THAZIN_LANES.flatMap((lane) => postsAlong(lane, 34, 2.3, ground, false, free));
  for (const p of [{ x: 2.6, z: 9 }, { x: -1.2, z: -20.5 }, { x: 1.9, z: -40 }]) {
    if (free(p.x, p.z)) posts.push({ ...p, dx: -1, dz: 0, ground: ground(p.x, p.z), height: 4.1, reach: 0.6, steel: false });
  }
  const lamps = [...posts.map(head), ...porchBulbs(THAZIN_HOMES, ground), ...greenLamps(PAGODA, WELL, TEA, ground)];
  return { posts, lamps };
}

/** Light on the pagoda from its foot, and a bulb each at the well and the tea stall. */
export function greenLamps(pagoda: P2, well: P2, tea: P2, ground: (x: number, z: number) => number): Lamp[] {
  const at = (p: P2, y: number, power: number, color?: string): Lamp => ({ x: p.x, z: p.z, y: ground(p.x, p.z) + y, ground: ground(p.x, p.z), power, color });
  return [at({ x: pagoda.x + 3.4, z: pagoda.z + 3.4 }, 1.1, 0.6, '#ffd890'), at({ x: pagoda.x - 3.4, z: pagoda.z - 3.4 }, 1.1, 0.6, '#ffd890'), at(well, 2.1, 0.2), at(tea, 2.2, 0.45, '#fff0cf')];
}

/** Draws the posts as one mesh, with heads that glow through `glow`. */
export function drawPosts(posts: Post[], glow: THREE.Material) {
  const group = new THREE.Group();
  const make = (list: Post[], material: THREE.Material) => {
    if (!list.length) return;
    const parts: THREE.BufferGeometry[] = [];
    for (const p of list) {
      const turn = Math.atan2(-p.dz, p.dx);
      const r = p.steel ? 0.06 : 0.075;
      parts.push(new THREE.CylinderGeometry(r, r * 1.4, p.height + 0.4, 7).translate(p.x, p.ground + p.height / 2 - 0.2, p.z));
      parts.push(new THREE.CylinderGeometry(0.03, 0.035, p.reach, 5).rotateZ(Math.PI / 2).translate(p.reach / 2, p.height - 0.04, 0).rotateY(turn).translate(p.x, p.ground, p.z));
      parts.push(new THREE.CylinderGeometry(0.05, 0.19, 0.12, 10).translate(p.reach, p.height, 0).rotateY(turn).translate(p.x, p.ground, p.z));
    }
    const m = new THREE.Mesh(mergeGeometries(parts)!, material);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  make(posts.filter((p) => p.steel), new THREE.MeshStandardMaterial({ color: '#7f8688', roughness: 0.5, metalness: 0.6 }));
  make(posts.filter((p) => !p.steel), new THREE.MeshStandardMaterial({ color: '#5a4634', roughness: 0.9 }));
  if (posts.length) {
    const bulbs = mergeGeometries(posts.map((p) => new THREE.SphereGeometry(0.1, 8, 6).translate(p.x + p.dx * p.reach, p.ground + p.height - 0.1, p.z + p.dz * p.reach)))!;
    group.add(new THREE.Mesh(bulbs, glow));
  }
  return group;
}
export { head as postLamp };
