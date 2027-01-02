import * as THREE from 'three';
import { addBox, addRod, Batch, textured } from '../thazin/world';
import type { Textures } from '../thazin/textures';
import { fenceZ, frontZ, SHAPES, stairLength, toWorld, yardProp, YARD, type Home, type HomeKind, type YardProp } from './homefield';

// The village houses you can walk into: a bamboo-and-thatch stilt house, a
// timber house under a tin roof and a brick house with a timber upper floor.
// Each has a real doorway, steps, a veranda and a furnished room. One model
// per kind, instanced per village, in the frame described in homefield.ts.

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function canvasMap(w: number, h: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  let s = 5171;
  draw(canvas.getContext('2d')!, () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296));
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Corrugated iron, rust running down from the ridge and along the laps. */
function tinMap() {
  return canvasMap(256, 256, (c, r) => {
    for (let x = 0; x < 256; x++) {
      const k = 0.5 + 0.5 * Math.cos(x / 256 * Math.PI * 2 * 16);
      const g = 120 + k * 80;
      c.fillStyle = `rgb(${g},${g + 2},${g})`;
      c.fillRect(x, 0, 1, 256);
    }
    for (let i = 0; i < 90; i++) {
      const x = r() * 256;
      const y = r() * 256;
      const l = 20 + r() * 90;
      const g = c.createLinearGradient(0, y, 0, y + l);
      g.addColorStop(0, `rgba(${130 + r() * 40},${65 + r() * 25},30,${0.25 + r() * 0.35})`);
      g.addColorStop(1, 'rgba(130,70,35,0)');
      c.fillStyle = g;
      c.fillRect(x, y, 2 + r() * 12, l);
    }
    c.fillStyle = 'rgba(40,30,24,0.4)';
    for (const y of [0, 128]) c.fillRect(0, y, 256, 3);
  });
}

/** Lime-washed brick: patches of plaster gone and the brick showing. */
function plasterMap() {
  return canvasMap(256, 256, (c, r) => {
    c.fillStyle = '#f2ece0';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) {
      const v = 205 + r() * 50;
      c.fillStyle = `rgba(${v},${v - 6},${v - 18},0.3)`;
      c.fillRect(r() * 256, r() * 256, 2 + r() * 7, 2 + r() * 5);
    }
    for (let k = 0; k < 2; k++) {
      const px = 20 + r() * 190;
      const py = 212 + r() * 14;
      for (let i = 0; i < 9; i++) {
        const bx = Math.floor(r() * 3) * 12;
        const by = Math.floor(r() * 4) * 7;
        c.fillStyle = `rgb(${172 + r() * 25},${126 + r() * 20},${102 + r() * 15})`;
        c.fillRect(px + bx, py + by, 11, 6);
      }
    }
    for (let i = 0; i < 24; i++) {
      c.fillStyle = 'rgba(70,64,50,0.10)';
      c.fillRect(r() * 256, 0, 3 + r() * 8, 60 + r() * 120);
    }
  });
}

export interface Mats {
  wood: THREE.Material; darkWood: THREE.Material; bamboo: THREE.Material; thatch: THREE.Material; stone: THREE.Material;
  weave: THREE.Material; planks: THREE.Material; plaster: THREE.Material; tin: THREE.Material; clay: THREE.Material;
  cloth: THREE.Material; blanket: THREE.Material; gold: THREE.Material; lamp: THREE.Material; leaf: THREE.Material; hay: THREE.Material; mat: THREE.Material;
}

function materials(tex: Textures): Mats {
  const plain = (color: string, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  return {
    wood: textured(tex.wood, { roughness: 0.8, bumpScale: 2, color: '#b9b09c' }),
    darkWood: textured(tex.wood, { roughness: 0.86, bumpScale: 2, color: '#75695a' }),
    bamboo: textured(tex.bamboo, { roughness: 0.5, bumpScale: 2.2 }),
    thatch: textured(tex.thatch, { roughness: 0.96, bumpScale: 5, color: '#cfc6b4' }),
    stone: textured(tex.stone, { roughness: 0.92, bumpScale: 2 }),
    weave: textured(tex.weave, { roughness: 0.75, bumpScale: 3, color: '#ffffff' }),
    planks: textured(tex.wood, { roughness: 0.84, bumpScale: 2.4, color: '#ffffff' }),
    plaster: new THREE.MeshStandardMaterial({ map: plasterMap(), roughness: 0.93 }),
    tin: new THREE.MeshStandardMaterial({ map: tinMap(), roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }),
    clay: textured(tex.dirt, { roughness: 0.7, bumpScale: 1, color: '#d98a5c' }),
    cloth: plain('#ffffff', 0.9, { side: THREE.DoubleSide }),
    blanket: plain('#8a3040', 0.95),
    gold: plain('#d8a93c', 0.4, { metalness: 0.6 }),
    lamp: plain('#ffe0a8', 0.6, { emissive: '#ffb45a', emissiveIntensity: 0.9 }),
    leaf: plain('#587d36', 0.75, { side: THREE.DoubleSide }),
    hay: textured(tex.thatch, { roughness: 1, bumpScale: 4, color: '#f0d890' }),
    mat: textured(tex.weave, { roughness: 0.85, bumpScale: 2, color: '#d8b878' }),
  };
}

export interface Hole { a: number; b: number; y0: number; y1: number; }

/** A wall panel along x or z with openings cut out of it. */
export function wall(b: Batch, m: THREE.Material, axis: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, holes: Hole[], tile = 1.3, thick = 0.08) {
  const put = (a0: number, a1: number, h0: number, h1: number) => {
    if (a1 - a0 < 0.01 || h1 - h0 < 0.01) return;
    if (axis === 'x') addBox(b, m, (a0 + a1) / 2, (h0 + h1) / 2, at, a1 - a0, h1 - h0, thick, tile);
    else addBox(b, m, at, (h0 + h1) / 2, (a0 + a1) / 2, thick, h1 - h0, a1 - a0, tile);
  };
  let a = from;
  for (const h of [...holes].sort((p, q) => p.a - q.a)) {
    put(a, h.a, y0, y1);
    put(h.a, h.b, y0, h.y0);
    put(h.a, h.b, h.y1, y1);
    a = h.b;
  }
  put(a, to, y0, y1);
}

/** Window frame, a sill and two shutters folded back against the wall. */
export function windowTrim(b: Batch, m: THREE.Material, axis: 'x' | 'z', at: number, out: number, h: Hole) {
  const mid = (h.a + h.b) / 2;
  const w = h.b - h.a;
  const H = h.y1 - h.y0;
  const box = (along: number, y: number, off: number, la: number, lh: number, lt: number) => {
    if (axis === 'x') addBox(b, m, along, y, at + off * out, la, lh, lt, 0.8);
    else addBox(b, m, at + off * out, y, along, lt, lh, la, 0.8);
  };
  box(mid, h.y0 - 0.03, 0.03, w + 0.16, 0.07, 0.18);
  box(mid, h.y1 + 0.03, 0.03, w + 0.16, 0.07, 0.14);
  for (const s of [-1, 1]) {
    box(mid + s * w / 2, (h.y0 + h.y1) / 2, 0.02, 0.06, H, 0.13);
    box(mid + s * (w * 0.75 + 0.05), (h.y0 + h.y1) / 2, 0.08, w / 2, H, 0.04);
  }
  for (let k = 1; k < 5; k++) box(h.a + w * k / 5, (h.y0 + h.y1) / 2, 0, 0.025, H, 0.025);
}

/** A gable roof, ridge front to back, with triangles of wall under it. */
export function gable(b: Batch, m: THREE.Material, wallM: THREE.Material, edge: THREE.Material, w: number, z0: number, z1: number, eave: number, ridge: number, thick: number, over: number, walls: number[], tile: number) {
  const run = w / 2 + over;
  const rise = (ridge - eave) * run / (w / 2);
  const low = ridge - rise;
  const slope = Math.atan2(rise, run);
  const length = Math.hypot(run, rise) + 0.12;
  const depth = z1 - z0 + over * 1.6;
  for (const s of [-1, 1]) {
    addBox(b, m, s * run / 2, (ridge + low) / 2 + thick / 2, (z0 + z1) / 2, length, thick, depth, tile, new THREE.Euler(0, 0, -s * slope));
    addBox(b, edge, s * (run - 0.03), low - 0.03, (z0 + z1) / 2, 0.06, 0.14, depth, 0.8, new THREE.Euler(0, 0, -s * slope));
    // rafters seen from below
    for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 4) {
      addRod(b, edge, v3(0, ridge - 0.08, z), v3(s * run, low - 0.08, z), 0.045, 0.045, 0.7, 5);
    }
  }
  addRod(b, m, v3(0, ridge + thick * 0.7, z0 - over * 0.8), v3(0, ridge + thick * 0.7, z1 + over * 0.8), thick * 0.75 + 0.04, thick * 0.75 + 0.04, 1.2, 8);
  const shape = new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(0, ridge - eave - 0.02).closePath();
  const tri = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
  const uv = tri.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.3, uv.getY(i) / 1.3);
  for (const z of walls) b.add(tri, wallM, new THREE.Matrix4().makeTranslation(0, eave, z - 0.03));
}

/** Bed, mat, low table with a teapot, a water stand, a chest and a shrine shelf. */
export function furnish(b: Batch, M: Mats, w: number, d: number, porch: number, floor: number) {
  const back = -d / 2;
  const left = -w / 2;
  // the sleeping platform along the back wall
  addBox(b, M.wood, left + 1.15, floor + 0.2, back + 0.72, 2.1, 0.08, 1.2, 0.8);
  for (const x of [0.2, 2.1]) for (const z of [0.2, 1.24]) addBox(b, M.darkWood, left + x, floor + 0.1, back + z, 0.09, 0.2, 0.09, 0.6);
  addBox(b, M.mat, left + 1.15, floor + 0.255, back + 0.72, 2.0, 0.03, 1.1, 0.6);
  addBox(b, M.cloth, left + 0.4, floor + 0.33, back + 0.72, 0.34, 0.12, 0.7, 1);
  addBox(b, M.blanket, left + 1.8, floor + 0.34, back + 0.72, 0.5, 0.15, 0.8, 1);
  // a mat and a low round table
  const tx = w * 0.18;
  addBox(b, M.mat, tx, floor + 0.015, 0.1, 2.0, 0.02, 1.7, 0.5);
  b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 18), M.wood, new THREE.Matrix4().makeTranslation(tx, floor + 0.3, 0.1));
  b.add(new THREE.CylinderGeometry(0.2, 0.28, 0.27, 10), M.darkWood, new THREE.Matrix4().makeTranslation(tx, floor + 0.14, 0.1));
  b.add(new THREE.SphereGeometry(0.1, 10, 8).scale(1, 0.85, 1), M.clay, new THREE.Matrix4().makeTranslation(tx - 0.1, floor + 0.4, 0.05));
  for (const [x, z] of [[0.15, 0.1], [0.05, -0.2], [0.2, -0.1]]) b.add(new THREE.CylinderGeometry(0.035, 0.028, 0.06, 8), M.cloth, new THREE.Matrix4().makeTranslation(tx + x, floor + 0.355, 0.1 + z));
  // clothes chest
  addBox(b, M.darkWood, w / 2 - 0.45, floor + 0.25, back + 0.5, 0.6, 0.5, 0.75, 0.7);
  addBox(b, M.gold, w / 2 - 0.76, floor + 0.32, back + 0.5, 0.02, 0.08, 0.1);
  // the shrine shelf, high on the back wall
  addBox(b, M.wood, w * 0.16, floor + 1.55, back + 0.22, 0.95, 0.05, 0.36, 0.7);
  addBox(b, M.gold, w * 0.16, floor + 1.74, back + 0.16, 0.3, 0.34, 0.14);
  b.add(new THREE.ConeGeometry(0.13, 0.2, 8), M.gold, new THREE.Matrix4().makeTranslation(w * 0.16, floor + 2.0, back + 0.16));
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 8), M.clay, new THREE.Matrix4().makeTranslation(w * 0.16 + s * 0.32, floor + 1.63, back + 0.24));
    b.add(new THREE.SphereGeometry(0.075, 7, 5), M.leaf, new THREE.Matrix4().makeTranslation(w * 0.16 + s * 0.32, floor + 1.75, back + 0.24));
  }
  // drinking water on the veranda
  const px = w / 2 - 0.55;
  const pz = d / 2 + 0.4;
  addBox(b, M.darkWood, px, floor + 0.3, pz, 0.7, 0.06, 0.4, 0.6);
  for (const s of [-1, 1]) {
    addBox(b, M.darkWood, px + s * 0.28, floor + 0.14, pz, 0.05, 0.28, 0.34, 0.6);
    b.add(new THREE.SphereGeometry(0.15, 12, 9), M.clay, new THREE.Matrix4().makeTranslation(px + s * 0.17, floor + 0.47, pz));
  }
  // a hanging lamp
  addRod(b, M.darkWood, v3(0, floor + 2.0, 0.2), v3(0, floor + 2.7, 0.2), 0.006, 0.006, 1, 4);
  b.add(new THREE.CylinderGeometry(0.07, 0.09, 0.17, 10), M.lamp, new THREE.Matrix4().makeTranslation(0, floor + 1.95, 0.2));
  void porch;
}

export function rails(b: Batch, m: THREE.Material, w: number, z0: number, z1: number, floor: number, gap: number) {
  const run = (a: THREE.Vector3, c: THREE.Vector3) => {
    const L = a.distanceTo(c);
    for (const y of [0.45, 0.88]) addRod(b, m, a.clone().setY(floor + y), c.clone().setY(floor + y), 0.03, 0.03, 0.4, 6);
    for (let t = 0.15; t < L; t += 0.3) {
      const p = a.clone().lerp(c, t / L);
      addRod(b, m, p.clone().setY(floor), p.clone().setY(floor + 0.88), 0.018, 0.018, 0.4, 5);
    }
  };
  const x = w / 2 - 0.06;
  run(v3(-x, 0, z0), v3(-x, 0, z1));
  run(v3(x, 0, z0), v3(x, 0, z1));
  run(v3(-x, 0, z1), v3(-gap, 0, z1));
  run(v3(gap, 0, z1), v3(x, 0, z1));
}

export function steps(b: Batch, kind: HomeKind, tread: THREE.Material, side: THREE.Material) {
  const s = SHAPES[kind];
  const z0 = frontZ(s);
  for (let k = 0; k < s.steps; k++) {
    const y = s.floor * (1 - (k + 1) / (s.steps + 1));
    if (s.floor < 1) addBox(b, tread, 0, y / 2 - 0.15, z0 + (k + 0.5) * s.tread, s.stairHalf * 2, y + 0.3, s.tread, 0.8);
    else addBox(b, tread, 0, y - 0.025, z0 + (k + 0.5) * s.tread, s.stairHalf * 2, 0.05, s.tread + 0.03, 0.8);
  }
  if (s.floor < 1) return;
  const L = stairLength(s);
  for (const e of [-1, 1]) {
    const x = e * (s.stairHalf + 0.04);
    addBox(b, side, x, s.floor / 2 - 0.02, z0 + L / 2, 0.07, 0.2, Math.hypot(L, s.floor) + 0.1, 0.8, new THREE.Euler(Math.atan2(s.floor, L), 0, 0));
    addRod(b, side, v3(x, -0.5, z0 + L), v3(x, 1.0, z0 + L), 0.04, 0.035, 0.5, 6);
    addRod(b, side, v3(x, 0.95, z0 + L), v3(x, s.floor + 0.88, z0), 0.028, 0.028, 0.5, 6);
  }
}

/** A bamboo yard fence in front, open at the gate. */
function yardFence(b: Batch, kind: HomeKind, M: Mats) {
  const z = fenceZ(SHAPES[kind]);
  const post = kind === 'brick' ? M.wood : M.bamboo;
  for (const s of [-1, 1]) {
    for (let x = YARD.gap; x <= YARD.half + 0.01; x += 0.41) {
      const end = x === YARD.gap || x > YARD.half - 0.3;
      addRod(b, post, v3(s * x, -0.6, z), v3(s * x, end ? 1.3 : 1.0 + 0.05 * Math.sin(x * 9), z), end ? 0.06 : 0.026, end ? 0.055 : 0.022, 0.4, 5);
    }
    for (const y of [0.35, 0.8]) addRod(b, post, v3(s * YARD.gap, y, z - 0.05), v3(s * YARD.half, y, z - 0.05), 0.03, 0.03, 0.4, 5);
  }
}

/** One of the three village houses, with its yard fence unless it goes on a plot of the player's own. */
export function buildHouse(kind: HomeKind, M: Mats, fenced = true) {
  const b = new Batch();
  const s = SHAPES[kind];
  const { w, d, floor } = s;
  const x1 = w / 2;
  const zb = -d / 2;
  const zf = d / 2;
  const zp = frontZ(s);
  const top = floor + s.wall;
  const wallM = kind === 'thatch' ? M.weave : kind === 'timber' ? M.planks : M.plaster;
  const trim = kind === 'thatch' ? M.bamboo : M.darkWood;
  const win = (mid: number, half = 0.55, y = floor + 0.95, h = 0.95): Hole => ({ a: mid - half, b: mid + half, y0: y, y1: y + h });
  // posts
  if (kind === 'brick') {
    addBox(b, M.stone, 0, floor / 2 - 0.4, s.porch / 2, w + 0.24, floor + 0.76, d + s.porch + 0.24, 0.9);
  } else {
    for (const x of [-x1 + 0.08, 0, x1 - 0.08]) for (const z of [zb + 0.08, 0, zf - 0.08, zp - 0.08]) {
      if (x === 0 && z > zf) continue;
      const up = z > zf ? top : floor;
      addRod(b, M.darkWood, v3(x, -1, z), v3(x, up, z), 0.12, 0.1, 0.7, 7);
      addRod(b, M.stone, v3(x, -0.6, z), v3(x, 0.12, z), 0.27, 0.22, 0.6, 7);
    }
    for (const x of [-x1 + 0.08, 0, x1 - 0.08]) addBox(b, M.darkWood, x, floor - 0.2, s.porch / 2, 0.14, 0.2, d + s.porch, 0.8);
    // stores under the floor: firewood, a loom frame, baskets
    for (let i = 0; i < 9; i++) addRod(b, M.wood, v3(-1.9, 0.1 + Math.floor(i / 3) * 0.13, -1.4 + (i % 3) * 0.14), v3(-0.5, 0.1 + Math.floor(i / 3) * 0.13, -1.4 + (i % 3) * 0.14), 0.06, 0.055, 0.5, 6);
    b.add(new THREE.CylinderGeometry(0.42, 0.32, 0.5, 12), M.mat, new THREE.Matrix4().makeTranslation(1.4, 0.25, 0.5));
    b.add(new THREE.CylinderGeometry(0.3, 0.24, 0.6, 12), M.mat, new THREE.Matrix4().makeTranslation(0.7, 0.3, 0.9));
  }
  addBox(b, M.wood, 0, floor - 0.05, s.porch / 2, w + 0.1, 0.1, d + s.porch + 0.1, 0.9);
  // walls, a doorway and windows
  const door: Hole = { a: -s.doorHalf, b: s.doorHalf, y0: floor, y1: floor + 2.05 };
  const front = [door, win(-w * 0.34, 0.42), win(w * 0.34, 0.42)];
  const sides = [win(-d * 0.2), win(d * 0.24)];
  wall(b, wallM, 'x', zf, -x1, x1, floor, top, front);
  wall(b, wallM, 'x', zb, -x1, x1, floor, top, [win(w * 0.36, 0.4)]);
  for (const e of [-1, 1]) wall(b, wallM, 'z', e * x1, zb, zf, floor, top, sides);
  for (const h of front.slice(1)) windowTrim(b, trim, 'x', zf, 1, h);
  windowTrim(b, trim, 'x', zb, -1, win(w * 0.36, 0.4));
  for (const e of [-1, 1]) for (const h of sides) windowTrim(b, trim, 'z', e * x1, e, h);
  for (const e of [-1, 1]) addBox(b, M.darkWood, e * s.doorHalf, floor + 1.02, zf, 0.09, 2.05, 0.16, 0.7);
  addBox(b, M.darkWood, 0, floor + 2.09, zf, s.doorHalf * 2 + 0.2, 0.09, 0.18, 0.7);
  // the door leaf, standing open against the inside wall
  addBox(b, M.wood, -s.doorHalf - 0.06, floor + 1.0, zf - s.doorHalf - 0.1, 0.05, 1.95, s.doorHalf * 1.9, 0.8);
  for (const x of [-x1, x1]) for (const z of [zb, zf]) addBox(b, M.darkWood, x, (floor + top) / 2, z, 0.13, s.wall, 0.13, 0.7);
  furnish(b, M, w, d, s.porch, floor);
  if (kind === 'thatch') {
    gable(b, M.thatch, M.weave, M.bamboo, w, zb, zp, top, s.ridge, 0.24, 0.65, [zb, zf], 2);
    rails(b, M.bamboo, w, zf, zp, floor, s.stairHalf);
    steps(b, kind, M.wood, M.bamboo);
  } else if (kind === 'timber') {
    gable(b, M.tin, M.planks, M.darkWood, w, zb, zp, top, s.ridge, 0.05, 0.6, [zb, zf], 2.2);
    rails(b, M.wood, w, zf, zp, floor, s.stairHalf);
    steps(b, kind, M.wood, M.darkWood);
  } else {
    // porch pillars, the upper storey in timber and its balcony
    for (const x of [-x1 + 0.15, -1.5, 1.5, x1 - 0.15]) addBox(b, M.plaster, x, (floor + top) / 2, zp - 0.15, 0.26, s.wall, 0.26, 1.2);
    addBox(b, M.wood, 0, top + 0.06, s.porch / 2, w + 0.3, 0.14, d + s.porch + 0.3, 0.9);
    const up = top + s.upper;
    const y = top + 0.85;
    const upperFront = [win(-w * 0.32, 0.5, y), win(0, 0.5, y), win(w * 0.32, 0.5, y)];
    wall(b, M.planks, 'x', zf, -x1, x1, top + 0.12, up, upperFront);
    wall(b, M.planks, 'x', zb, -x1, x1, top + 0.12, up, []);
    for (const e of [-1, 1]) wall(b, M.planks, 'z', e * x1, zb, zf, top + 0.12, up, [win(0, 0.55, y)]);
    for (const h of upperFront) windowTrim(b, M.darkWood, 'x', zf, 1, h);
    for (const e of [-1, 1]) windowTrim(b, M.darkWood, 'z', e * x1, e, win(0, 0.55, y));
    for (const x of [-x1 + 0.12, x1 - 0.12]) addBox(b, M.darkWood, x, (top + up) / 2, zp - 0.12, 0.12, s.upper, 0.12, 0.7);
    rails(b, M.wood, w, zf, zp, top + 0.12, 0);
    gable(b, M.tin, M.planks, M.darkWood, w, zb, zp, up, s.ridge, 0.05, 0.6, [zb, zf], 2.2);
    steps(b, kind, M.stone, M.stone);
  }
  if (fenced) yardFence(b, kind, M);
  return b;
}

export function buildProp(prop: YardProp, M: Mats) {
  const b = new Batch();
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => b.add(g, m, new THREE.Matrix4().makeTranslation(x, y, z));
  if (prop === 'jars') {
    for (const [x, z, s] of [[0, 0, 1], [0.55, 0.15, 0.8], [0.15, -0.5, 0.7]]) {
      const pts = [[0.001, 0], [0.24, 0], [0.38, 0.28], [0.36, 0.5], [0.22, 0.68], [0.25, 0.74], [0.2, 0.74]].map(([r, y]) => new THREE.Vector2(r * s, y * s));
      put(new THREE.LatheGeometry(pts, 14), M.clay, x, -0.05, z);
      put(new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.04, 12), M.wood, x, 0.71 * s, z);
    }
  } else if (prop === 'hay') {
    const pts = [[0.001, 2.5], [0.12, 2.4], [0.5, 1.9], [0.95, 1.1], [1.05, 0.6], [0.95, -0.1]].reverse().map(([r, y]) => new THREE.Vector2(r, y));
    put(new THREE.LatheGeometry(pts, 14), M.hay, 0, 0, 0);
    addRod(b, M.wood, v3(0, 0, 0), v3(0, 2.9, 0), 0.05, 0.04, 0.6, 6);
  } else if (prop === 'banana') {
    for (const [x, z, h] of [[0, 0, 2.2], [0.5, 0.3, 1.7], [-0.4, 0.35, 1.4]]) {
      addRod(b, M.leaf, v3(x, -0.2, z), v3(x, h, z), 0.13, 0.08, 1, 8);
      for (let i = 0; i < 7; i++) {
        const leaf = new THREE.PlaneGeometry(0.42, 1.7, 2, 6).translate(0, 0.85, 0);
        const p = leaf.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < p.count; k++) {
          const t = p.getY(k) / 1.7;
          p.setXYZ(k, p.getX(k) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) * 1.1, p.getY(k) * 0.75 - t * t * 0.75, t * 1.2 - Math.abs(p.getX(k)) * 0.3);
        }
        leaf.computeVertexNormals();
        b.add(leaf, M.leaf, new THREE.Matrix4().makeRotationY(i / 7 * Math.PI * 2 + x).setPosition(x, h - 0.05, z));
      }
    }
  } else {
    for (const s of [-1, 1]) addRod(b, M.bamboo, v3(s * 1.2, -0.4, 0), v3(s * 1.2, 1.75, 0), 0.04, 0.035, 0.5, 6);
    addRod(b, M.bamboo, v3(-1.25, 1.65, 0), v3(1.25, 1.65, 0), 0.02, 0.02, 0.5, 5);
    addBox(b, M.blanket, -0.65, 1.15, 0, 0.75, 1.0, 0.02);
    addBox(b, M.cloth, 0.15, 1.3, 0, 0.6, 0.7, 0.02);
    addBox(b, M.mat, 0.8, 1.2, 0, 0.5, 0.9, 0.02);
  }
  return b;
}

const WEAVE_TINT = ['#e8d3a4', '#d9c08c', '#c9ae7c', '#efe0bd'];
const PLANK_TINT = ['#b8ab8e', '#8f8c7c', '#7fa89c', '#8aa6bc', '#a3957a', '#a09a88'];
const PLASTER_TINT = ['#f0e2c4', '#cfe2d8', '#ecc9a6', '#c9d8ea', '#f0bfa6', '#f2ead6'];

type Part = { geometry: THREE.BufferGeometry; material: THREE.Material };
const parts = (b: Batch): Part[] => b.build(new THREE.Group()).map((m) => ({ geometry: m.geometry as THREE.BufferGeometry, material: m.material as THREE.Material }));

export class HomeBuilder {
  readonly mats: Mats;
  private houses = new Map<HomeKind, Part[]>();
  private props = new Map<YardProp, Part[]>();

  constructor(tex: Textures) { this.mats = materials(tex); }

  /** Draws the houses, in blocks about 80 m wide so those out of view are skipped. */
  place(parent: THREE.Object3D, homes: Home[], ground: (x: number, z: number) => number) {
    const blocks = new Map<string, Home[]>();
    for (const h of homes) {
      const k = `${Math.floor(h.x / 80)},${Math.floor(h.z / 80)},${h.kind}`;
      blocks.set(k, [...(blocks.get(k) ?? []), h]);
    }
    const q = new THREE.Quaternion();
    const up = v3(0, 1, 0);
    const one = v3(1, 1, 1);
    const add = (list: Part[], places: THREE.Matrix4[], tint: (m: THREE.Material, i: number) => string | null) => {
      for (const p of list) {
        const mesh = new THREE.InstancedMesh(p.geometry, p.material, places.length);
        places.forEach((m, i) => {
          mesh.setMatrixAt(i, m);
          const c = tint(p.material, i);
          if (c) mesh.setColorAt(i, new THREE.Color(c));
        });
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        parent.add(mesh);
      }
    };
    const M = this.mats;
    for (const list of blocks.values()) {
      const kind = list[0].kind;
      let model = this.houses.get(kind);
      if (!model) this.houses.set(kind, model = parts(buildHouse(kind, M)));
      const at = list.map((h) => new THREE.Matrix4().compose(v3(h.x, ground(h.x, h.z), h.z), q.setFromAxisAngle(up, h.r), one));
      add(model, at, (m, i) => {
        const v = Math.floor(list[i].v * 997);
        if (m === M.weave) return WEAVE_TINT[v % WEAVE_TINT.length];
        if (m === M.planks) return PLANK_TINT[v % PLANK_TINT.length];
        if (m === M.plaster) return PLASTER_TINT[v % PLASTER_TINT.length];
        return null;
      });
    }
    const yards = new Map<string, { m: THREE.Matrix4; prop: YardProp }[]>();
    for (const h of homes) {
      const p = yardProp(h);
      const w = toWorld(h, p.x, p.z);
      const k = `${Math.floor(h.x / 120)},${Math.floor(h.z / 120)},${p.prop}`;
      yards.set(k, [...(yards.get(k) ?? []), { prop: p.prop, m: new THREE.Matrix4().compose(v3(w.x, ground(w.x, w.z), w.z), q.setFromAxisAngle(up, h.r + (p.prop === 'laundry' ? 0.5 : h.v * 6)), one) }]);
    }
    for (const list of yards.values()) {
      let model = this.props.get(list[0].prop);
      if (!model) this.props.set(list[0].prop, model = parts(buildProp(list[0].prop, M)));
      add(model, list.map((x) => x.m), () => null);
    }
  }
}
