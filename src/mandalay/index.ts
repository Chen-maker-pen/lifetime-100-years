import * as THREE from 'three';
import type { Lamp } from '../sky/lamps';
import { buildClock } from './clock';
import { buildHill } from './hill';
import { makeMaterials, setFloodlights } from './kit';
import { Mirror } from './mirror';
import { buildNewTown } from './newtown';
import { buildPalace } from './palace';
import { CAUSEWAY, HILL, inMoat, lakeDepth, MOAT, onCauseway, onUbein, PALACE, type P2 } from './places';
import { buildShowroom, inShowroom } from './showroom';
import { buildStrand } from './strand';
import { buildTemples } from './temples';
import { buildUbein } from './ubein';
import { buildYankin } from './yankin';

// Mandalay's landmarks, put into the world: see places.ts for where they are.

export interface Solid { x0: number; x1: number; z0: number; z1: number; h?: number; }
export interface Floor { x0: number; x1: number; z0: number; z1: number; y: number; }
export interface LampPost extends P2 { height: number; }
/** Somebody sitting still, looking along `heading`. */
export interface Seat extends P2 { heading: number; y: number; }

/** What a landmark is built with, and where it leaves what others must know. */
export interface Site {
  scene: THREE.Object3D;
  /** The level ground of the town. */
  level: number;
  ground(x: number, z: number): number;
  solid(s: Solid): void;
  floor(f: Floor): void;
  /** A lamp post, standing on whatever is there. */
  lamp(p: LampPost): void;
  /** A light with no post: a floodlight or a lantern. */
  glow(l: P2 & { y: number; power: number; color: string }): void;
  tree(x: number, z: number, height: number): void;
  sit(s: Seat): void;
  sign(my: string, en: string, x: number, z: number, turn: number, w: number, y?: number): THREE.Object3D;
  /** A painted board, Burmese over English, to hang wherever. */
  signBoard(my: string, en: string, bg?: string, fg?: string, w?: number, h?: number): THREE.Mesh;
  /** A strip of road or path. */
  ribbon(path: (P2 & { y?: number })[], width: number, kind: 'tarmac' | 'lane' | 'shoulder', lift: number): THREE.Mesh;
  terrain(key: string, weights: string): THREE.Material;
  /** Something to do every frame while the player is within `reach` metres. */
  tick(at: P2, reach: number, fn: (dt: number, time: number, camera: THREE.Vector3) => void, away?: () => void): void;
}

export interface LandmarkHost extends Pick<Site, 'scene' | 'level' | 'ground' | 'ribbon' | 'terrain' | 'signBoard'> {
  ripples: THREE.Texture;
  /** Game minutes, for the clock tower. */
  minutes: { value: number };
}

export function buildLandmarks(host: LandmarkHost) {
  const root = new THREE.Group();
  root.name = 'landmarks';
  host.scene.add(root);
  const m = makeMaterials();
  const mirror = new Mirror(host.ripples);
  const solids: Solid[] = [];
  const floors: Floor[] = [];
  const posts: LampPost[] = [];
  const glows: Lamp[] = [];
  const trees: { x: number; z: number; height: number }[] = [];
  const seats: Seat[] = [];
  const ticks: { at: P2; reach: number; fn: (dt: number, time: number, camera: THREE.Vector3) => void; away?: () => void; on: boolean }[] = [];

  const site: Site = {
    ...host, scene: root,
    solid: (s) => { solids.push(s); },
    floor: (f) => { floors.push(f); },
    lamp: (p) => { posts.push(p); },
    glow: (l) => { glows.push({ x: l.x, y: l.y, z: l.z, ground: host.ground(l.x, l.z), power: l.power, color: l.color }); },
    tree: (x, z, height) => { trees.push({ x, z, height }); },
    sit: (s) => { seats.push(s); },
    sign(my, en, x, z, turn, w, y) {
      const g = new THREE.Group();
      const base = y ?? host.ground(x, z);
      const board = host.signBoard(my, en, '#6b2417', '#ffe2a0', w, w * 0.28);
      board.position.y = 2 + w * 0.14;
      const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, w * 0.28 + 0.16, 0.08), m.gold);
      back.position.set(0, board.position.y, -0.05);
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1 + w * 0.28, 0.14), m.wood);
        post.position.set(s * (w / 2 - 0.1), (2.1 + w * 0.28) / 2, -0.14);
        post.castShadow = true;
        g.add(post);
      }
      g.add(board, back);
      g.position.set(x, base, z);
      g.rotation.y = turn;
      root.add(g);
      return g;
    },
    tick: (at, reach, fn, away) => { ticks.push({ at, reach, fn, away, on: true }); },
  };

  buildPalace(site, m, mirror.material);
  buildHill(site, m);
  buildTemples(site, m);
  buildUbein(site, m, mirror.material);
  buildClock(site, m, host.minutes);
  buildNewTown(site, m, mirror.material, host.minutes);
  buildYankin(site, m);
  buildStrand(site, m);
  buildShowroom(site, m);

  /** Raised floors by 16 m square. */
  const cells = new Map<string, Floor[]>();
  for (const f of floors) for (let i = Math.floor(f.x0 / 16); i <= Math.floor(f.x1 / 16); i++) for (let j = Math.floor(f.z0 / 16); j <= Math.floor(f.z1 / 16); j++) {
    const list = cells.get(`${i},${j}`);
    if (list) list.push(f); else cells.set(`${i},${j}`, [f]);
  }
  const floorAt = (x: number, z: number) => {
    let best: number | null = null;
    for (const f of cells.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`) ?? []) {
      if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && (best === null || f.y > best)) best = f.y;
    }
    return best;
  };
  const promenade = (x: number, z: number) => {
    const d = Math.max(Math.abs(x - PALACE.x), Math.abs(z - PALACE.z));
    return d >= MOAT.outer && d < MOAT.outer + 6.6 && Math.min(Math.abs(x - PALACE.x), Math.abs(z - PALACE.z)) > 5.2;
  };

  return {
    materials: m, mirror, solids, trees, posts, glows, seats,
    /** Height of a built floor here (a causeway, a terrace, the bridge), or null. */
    surface(x: number, z: number): number | null {
      if (x < 40) return null;
      if (z > 170 && x > 200) return onUbein(x, z, 0.3);
      if (z > -100) return z < 370 && x < 80 || inShowroom(x, z) ? floorAt(x, z) : null;
      if (onCauseway(x, z)) return host.level + 0.12;
      if (promenade(x, z)) return host.level + 0.12;
      return floorAt(x, z);
    },
    /** True or false where the landmarks decide who may stand here; null elsewhere. */
    walkable(x: number, z: number, feet: number): boolean | null {
      if (x < 60) return null;
      if (z > 170 && z < 240) {
        const deck = onUbein(x, z);
        if (deck !== null) return Math.abs(deck - feet) < 0.9 || lakeDepth(x, z) > 0.03;
        // no stepping off the side of the bridge
        const edge = onUbein(x, z, 0.5);
        if (edge !== null && Math.abs(edge - host.ground(x, z)) > 0.5 && Math.abs(feet - edge) < 0.9) return false;
        return null;
      }
      if (z < -100 && inMoat(x, z)) return onCauseway(x, z) && Math.min(Math.abs(x - PALACE.x), Math.abs(z - PALACE.z)) < CAUSEWAY - 0.35;
      return null;
    },
    /** 0..1: how high above the plain, for the wind and the long view. */
    lofty: (y: number) => Math.max(0, Math.min(1, (y - 25) / (HILL.height - 25))),
    setNight(k: number) { setFloodlights(k); },
    update(dt: number, time: number, x: number, z: number, camera: THREE.Vector3) {
      for (const t of ticks) {
        const on = Math.hypot(t.at.x - x, t.at.z - z) < t.reach;
        if (on) t.fn(dt, time, camera);
        else if (t.on) t.away?.();
        t.on = on;
      }
    },
  };
}
export type Landmarks = ReturnType<typeof buildLandmarks>;
