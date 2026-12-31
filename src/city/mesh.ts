import * as THREE from 'three';

// The town is built from thousands of small walls, ledges, boards and rails.
// Each goes into a sheet: one merged mesh per material and per 64 m square,
// so a street is a few dozen draws and squares out of view cost nothing.

export const CELL = 64;

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** Where a building or prop stands: a spot on the ground and the way it faces. Local x runs along the front, z out of it. */
export interface Frame { x: number; y: number; z: number; c: number; s: number; }
export const frame = (x: number, y: number, z: number, angle: number): Frame => ({ x, y, z, c: Math.cos(angle), s: Math.sin(angle) });
/** The frame's local point in the world. */
export const at = (f: Frame, lx: number, lz: number) => ({ x: f.x + f.c * lx + f.s * lz, z: f.z - f.s * lx + f.c * lz });

export type Rgb = readonly [number, number, number];
const cache = new Map<string, Rgb>();
export function rgb(color: string): Rgb {
  let c = cache.get(color);
  if (!c) { const k = new THREE.Color(color); cache.set(color, c = [k.r, k.g, k.b]); }
  return c;
}
export const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
export const WHITE: Rgb = [1, 1, 1];

/** Texture rectangle: left, bottom, right, top. */
export type Uv = readonly [number, number, number, number];
type V3 = readonly [number, number, number];

export class Sheet {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];

  /** Four corners, anticlockwise from the bottom left as seen from the front. `low` colours the first two. */
  quad(f: Frame, a: V3, b: V3, c: V3, d: V3, uv: Uv, color: Rgb = WHITE, low: Rgb = color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1;
    nx /= L; ny /= L; nz /= L;
    const n0 = this.pos.length / 3;
    const wx = f.c * nx + f.s * nz;
    const wz = -f.s * nx + f.c * nz;
    let k = 0;
    for (const p of [a, b, c, d]) {
      this.pos.push(f.x + f.c * p[0] + f.s * p[2], f.y + p[1], f.z - f.s * p[0] + f.c * p[2]);
      this.nor.push(wx, ny, wz);
      const tone = k < 2 ? low : color;
      this.col.push(tone[0], tone[1], tone[2]);
      k++;
    }
    this.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    this.idx.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
  }

  /** An upright panel facing out of the frame, its lower left corner at x, y. */
  panel(f: Frame, x: number, y: number, z: number, w: number, h: number, uv: Uv, color: Rgb = WHITE, low: Rgb = color) {
    this.quad(f, [x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], uv, color, low);
  }

  /**
   * A box standing on y, centred on x and z, textured in metres. `skip`
   * leaves out faces nobody sees: b(ack), d(own), u(p), l(eft), r(ight), f(ront).
   */
  box(f: Frame, x: number, y: number, z: number, w: number, h: number, d: number, color: Rgb = WHITE, skip = '', per = 0.4, low: Rgb = color) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    const u = (x * 0.37 + z * 0.21 + f.x * 0.13) % 1;
    const W = u + w * per, D = u + d * per, H = y * per + h * per, Y = y * per;
    if (!skip.includes('f')) this.quad(f, [x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], [u, Y, W, H], color, low);
    if (!skip.includes('b')) this.quad(f, [x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], [u, Y, W, H], color, low);
    if (!skip.includes('r')) this.quad(f, [x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], [u, Y, D, H], color, low);
    if (!skip.includes('l')) this.quad(f, [x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], [u, Y, D, H], color, low);
    if (!skip.includes('u')) this.quad(f, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [u, 0, W, d * per], color);
    if (!skip.includes('d')) this.quad(f, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [u, 0, W, d * per], low);
  }

  /** An upright round thing: a pole, a tank, a pipe. */
  tube(f: Frame, x: number, y: number, z: number, r0: number, r1: number, h: number, color: Rgb = WHITE, sides = 6, cap = false) {
    const n0 = this.pos.length / 3;
    for (let i = 0; i <= sides; i++) {
      const a = i / sides * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      for (const [r, yy] of [[r0, y], [r1, y + h]]) {
        const lx = x + cx * r, lz = z + cz * r;
        this.pos.push(f.x + f.c * lx + f.s * lz, f.y + yy, f.z - f.s * lx + f.c * lz);
        this.nor.push(f.c * cx + f.s * cz, 0, -f.s * cx + f.c * cz);
        this.uv.push(i / sides * 0.5, yy * 0.4);
        this.col.push(color[0], color[1], color[2]);
      }
      if (i < sides) { const k = n0 + i * 2; this.idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
    if (!cap) return;
    const top = this.pos.length / 3;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      const lx = x + Math.cos(a) * r1, lz = z + Math.sin(a) * r1;
      this.pos.push(f.x + f.c * lx + f.s * lz, f.y + y + h, f.z - f.s * lx + f.c * lz);
      this.nor.push(0, 1, 0);
      this.uv.push(0.1, 0.1);
      this.col.push(color[0], color[1], color[2]);
      if (i > 1) this.idx.push(top, top + i, top + i - 1);
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

/** Sheets by material and town square. */
export class Sheets<K extends string> {
  private map = new Map<string, { kind: K; sheet: Sheet }>();

  get(kind: K, x: number, z: number) {
    const key = `${kind}/${Math.floor(x / CELL)}/${Math.floor(z / CELL)}`;
    let e = this.map.get(key);
    if (!e) this.map.set(key, e = { kind, sheet: new Sheet() });
    return e.sheet;
  }

  build(parent: THREE.Object3D, materials: Record<K, THREE.Material>, noShadow: K[] = []) {
    for (const { kind, sheet } of this.map.values()) {
      if (!sheet.idx.length) continue;
      const m = new THREE.Mesh(sheet.geometry(), materials[kind]);
      m.name = `city-${kind}`;
      m.castShadow = !noShadow.includes(kind);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      parent.add(m);
    }
    this.map.clear();
  }
}

/** Many copies of small things, kept by town square so distant ones can be switched off. */
export class Scatter {
  private lists = new Map<string, { kind: string; x: number; z: number; m: THREE.Matrix4[]; c: THREE.Color[] }>();
  private groups: { kind: string; mesh: THREE.InstancedMesh; x: number; z: number; reach: number }[] = [];
  private better = new Map<string, { near: THREE.BufferGeometry; far: THREE.BufferGeometry; within: number }>();
  private static q = new THREE.Quaternion();
  private static up = new THREE.Vector3(0, 1, 0);

  constructor(private cell = 32) {}

  add(kind: string, x: number, y: number, z: number, angle: number, color = '#ffffff', scale = 1, lean = 0) {
    const i = Math.floor(x / this.cell), j = Math.floor(z / this.cell);
    const key = `${kind}/${i}/${j}`;
    let e = this.lists.get(key);
    if (!e) this.lists.set(key, e = { kind, x: (i + 0.5) * this.cell, z: (j + 0.5) * this.cell, m: [], c: [] });
    const q = Scatter.q.setFromAxisAngle(Scatter.up, angle);
    if (lean) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), lean));
    e.m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(scale, scale, scale)));
    e.c.push(new THREE.Color(color));
  }

  build(parent: THREE.Object3D, models: Record<string, THREE.BufferGeometry>, material: THREE.Material, reach: (kind: string) => number) {
    for (const e of this.lists.values()) {
      const g = models[e.kind];
      if (!g) throw new Error(`no model for ${e.kind}`);
      const mesh = new THREE.InstancedMesh(g, material, e.m.length);
      e.m.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, e.c[i]); });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = `city-${e.kind}`;
      mesh.computeBoundingSphere();
      parent.add(mesh);
      this.groups.push({ kind: e.kind, mesh, x: e.x, z: e.z, reach: reach(e.kind) + this.cell * 0.7 });
    }
    this.lists.clear();
  }

  /** Gives one kind another model once it has arrived: a good one within so many metres, a plain one beyond. */
  remodel(kind: string, near: THREE.BufferGeometry, far: THREE.BufferGeometry, material: THREE.Material, within: number) {
    this.better.set(kind, { near, far, within: within + this.cell * 0.7 });
    for (const g of this.groups) if (g.kind === kind) { g.mesh.geometry = far; g.mesh.material = material; }
  }

  /** Shows only what is near enough to make out. */
  show(x: number, z: number) {
    for (const g of this.groups) {
      const d = Math.hypot(g.x - x, g.z - z);
      g.mesh.visible = d < g.reach;
      const b = g.mesh.visible && this.better.get(g.kind);
      if (b) g.mesh.geometry = d < b.within ? b.near : b.far;
    }
  }
}
