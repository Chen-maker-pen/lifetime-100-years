import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bare } from '../sky/bare';
import type { Rig } from '../thazin/avatar';

// Paint: the guns that throw it, the balls in the air, and the mess they make.

const painted = (g: THREE.BufferGeometry, color: string) => {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, rx = 0) => painted(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c);
const tube = (r: number, l: number, x: number, y: number, z: number, c: string, r2 = r) => painted(new THREE.CylinderGeometry(r2, r, l, 14).rotateX(-Math.PI / 2).translate(x, y, z), c);
const ball = (r: number, x: number, y: number, z: number, c: string, sx = 1, sy = 1, sz = 1) => painted(new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z), c);

export type GunKind = 'marker' | 'sniper';
/** Muzzle, along -z from the grip. */
export const MUZZLE: Record<GunKind, number> = { marker: -0.5, sniper: -0.86 };
const made = new Map<string, THREE.BufferGeometry>();
/** A gun with its grip at the middle, pointing along -z; the team's colour is on the hopper and the band. */
function gunShape(kind: GunKind, tint: string) {
  const key = kind + tint;
  let g = made.get(key);
  if (g) return g;
  const parts = kind === 'marker' ? [
    box(0.045, 0.075, 0.3, 0, 0.02, -0.06, '#2b2f35'), box(0.052, 0.03, 0.2, 0, 0.03, -0.05, tint), tube(0.013, 0.32, 0, 0.035, -0.34, '#191b1e'), tube(0.017, 0.05, 0, 0.035, -0.48, tint),
    box(0.034, 0.11, 0.045, 0, -0.06, 0.03, '#15171a', 0.25), box(0.03, 0.09, 0.035, 0, -0.055, -0.17, '#15171a'), box(0.01, 0.02, 0.07, 0, -0.035, -0.015, '#40464e'),
    ball(0.075, 0, 0.135, -0.06, tint, 0.78, 0.8, 1.25), box(0.03, 0.05, 0.03, 0, 0.07, -0.08, '#191b1e'), tube(0.042, 0.2, 0, -0.03, 0.19, '#8d9399', 0.042), ball(0.042, 0, -0.03, 0.29, '#8d9399'),
  ] : [
    box(0.045, 0.075, 0.34, 0, 0.01, -0.04, '#39422f'), tube(0.014, 0.62, 0, 0.03, -0.5, '#191b1e'), tube(0.021, 0.1, 0, 0.03, -0.81, '#191b1e'), box(0.05, 0.02, 0.16, 0, 0.005, -0.27, '#2b3324'),
    box(0.036, 0.085, 0.28, 0, -0.03, 0.27, '#39422f', -0.06), box(0.04, 0.13, 0.03, 0, -0.035, 0.42, '#15171a'), box(0.034, 0.1, 0.045, 0, -0.07, 0.06, '#15171a', 0.3),
    tube(0.022, 0.26, 0, 0.1, -0.07, '#111315'), tube(0.031, 0.07, 0, 0.1, -0.22, '#111315'), tube(0.027, 0.05, 0, 0.1, 0.07, '#111315'), tube(0.028, 0.006, 0, 0.1, -0.257, '#7fd0ff'),
    box(0.012, 0.045, 0.02, 0, 0.065, -0.14, '#111315'), box(0.012, 0.045, 0.02, 0, 0.065, 0.02, '#111315'), box(0.052, 0.018, 0.08, 0, 0.03, -0.17, tint), box(0.032, 0.075, 0.06, 0, -0.06, -0.08, tint),
  ];
  g = mergeGeometries(parts)!;
  made.set(key, g);
  return g;
}
const METAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 });
export function makeGun(kind: GunKind, tint: string) {
  const o = new THREE.Mesh(gunShape(kind, tint), METAL);
  o.castShadow = true;
  return o;
}

/** Both hands on a gun held out at `pitch`; `low` sinks onto one knee, 0..1. */
export function hold(pitch: () => number, low: () => number, up: () => boolean) {
  return ({ body, upper, head, arms, legs }: Rig) => {
    const [left, right] = arms[0].side < 0 ? [arms[0], arms[1]] : [arms[1], arms[0]];
    const k = low();
    if (k > 0.01) {
      body.position.y -= 0.42 * k;
      legs.forEach((l, i) => { const s = i ? 1 : -1; l.hip.rotation.x += (i ? 1.45 : 0.25) * k; l.knee.rotation.x -= (i ? 1.5 : 1.6) * k; l.ankle.rotation.x += (s > 0 ? 0.05 : 0.5) * k; });
      upper.rotation.x -= 0.1 * k;
    }
    if (up()) {
      // out: both hands in the air
      for (const a of [left, right]) { a.shoulder.rotation.set(2.75, 0, a.side * 0.35); a.elbow.rotation.x = 0.25; }
      return;
    }
    const p = pitch();
    upper.rotation.y = -0.12;
    head.rotation.set(-upper.rotation.x * 0.6 + p * 0.7, 0.12, 0);
    right.shoulder.rotation.set(0.95 + p, 0, -0.12);
    right.elbow.rotation.x = 0.95;
    left.shoulder.rotation.set(1.22 + p, 0, 0.42);
    left.elbow.rotation.x = 0.42;
  };
}
/** Where a held gun is, in the body's own metres. */
export const HELD = new THREE.Vector3(0.09, 1.33, -0.42);

// ---------------------------------------------------------------------------

/** A splash with fingers and drops, white on nothing; four of them in one picture. */
function splashes() {
  const n = 512, el = document.createElement('canvas');
  el.width = el.height = n;
  const c = el.getContext('2d')!;
  let s = 41;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  c.fillStyle = '#fff';
  for (let q = 0; q < 4; q++) {
    const x = (q % 2 + 0.5) * n / 2, y = ((q >> 1) + 0.5) * n / 2, R = 50 + r() * 12;
    c.beginPath();
    const f = 22;
    for (let i = 0; i <= f * 2; i++) {
      const a = i / (f * 2) * Math.PI * 2, k = i % 2 ? R * (0.78 + r() * 0.2) : R * (1.05 + r() * r() * 0.85);
      const px = x + Math.cos(a) * k, py = y + Math.sin(a) * k;
      if (!i) c.moveTo(px, py); else c.quadraticCurveTo(x + Math.cos(a - 0.07) * R * 0.86, y + Math.sin(a - 0.07) * R * 0.86, px, py);
    }
    c.fill();
    for (let i = 0; i < 20; i++) { const a = r() * 7, k = R * (1.2 + r() * 0.95); c.beginPath(); c.arc(x + Math.cos(a) * k, y + Math.sin(a) * k, 2 + r() * 7, 0, 7); c.fill(); }
  }
  const t = new THREE.CanvasTexture(el);
  t.anisotropy = 4;
  return t;
}

const MOST = 320, DROPS = 220, BALLS = 90;

/** `radius` is the radius of one ball; `clean` is for what snow must not settle on. */
export function createMess(scene: THREE.Object3D, radius = 0.055, clean = false) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const picture = splashes();
  const wet = new THREE.MeshStandardMaterial({ alphaMap: picture, transparent: true, alphaTest: 0.35, roughness: 0.18, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, side: THREE.DoubleSide });
  // each of the four splashes is its own mesh, so that they can be drawn many at a time
  const quads = [0, 1, 2, 3].map((k) => {
    const g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) / 2 + (k % 2) / 2, uv.getY(i) / 2 + (k >> 1) / 2);
    const o = new THREE.InstancedMesh(g, wet, MOST / 4);
    o.count = 0;
    o.frustumCulled = false;
    o.receiveShadow = true;
    o.renderOrder = 1;
    o.setColorAt(0, new THREE.Color()); // with colours from the start, or the first splash would have to wait for a new shader
    root.add(o);
    return { o, next: 0 };
  });
  const shiny = new THREE.MeshStandardMaterial({ roughness: 0.2 });
  if (clean) bare(shiny);
  const cloud = (n: number, r: number) => { const o = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 8, 6), shiny, n); o.frustumCulled = false; o.setColorAt(0, new THREE.Color()); o.count = 0; root.add(o); return o; };
  const flying = cloud(BALLS, radius), drops = cloud(DROPS, 0.03);
  const list: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; c: THREE.Color; s: number }[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), n = new THREE.Vector3(), out = new THREE.Vector3(0, 0, 1), turn = new THREE.Quaternion();
  let which = 0;

  function splash(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: THREE.Color, big = 1) {
    const k = quads[which = (which + 1) % 4], i = k.next;
    k.next = (i + 1) % (MOST / 4);
    n.set(nx, ny, nz);
    q.setFromUnitVectors(out, n).multiply(turn.setFromAxisAngle(out, Math.random() * 7));
    const s = (0.7 + Math.random() * 0.5) * big;
    k.o.setMatrixAt(i, m.compose(at.set(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03), q, size.set(s, s, 1)));
    k.o.setColorAt(i, color);
    k.o.count = Math.max(k.o.count, i + 1);
    k.o.instanceMatrix.needsUpdate = true;
    k.o.instanceColor!.needsUpdate = true;
  }
  function spray(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: THREE.Color, count = 9) {
    for (let i = 0; i < count; i++) {
      if (list.length >= DROPS) list.shift();
      const v = 1 + Math.random() * 3;
      list.push({ x, y, z, vx: nx * v + (Math.random() - 0.5) * 3.4, vy: ny * v + Math.random() * 2.6, vz: nz * v + (Math.random() - 0.5) * 3.4, t: 0.5 + Math.random() * 0.4, c: color, s: 0.5 + Math.random() });
    }
  }
  return {
    splash, spray,
    show(on: boolean) { root.visible = on; if (!on) { for (const k of quads) { k.o.count = 0; k.next = 0; } list.length = 0; flying.count = drops.count = 0; } },
    /** Draws what is in the air. */
    update(dt: number, balls: { x: number; y: number; z: number; vx: number; vy: number; vz: number; color: THREE.Color; bomb?: boolean }[]) {
      for (let i = list.length - 1; i >= 0; i--) { const d = list[i]; d.t -= dt; if (d.t <= 0) { list.splice(i, 1); continue; } d.vy -= 12 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; }
      q.identity();
      list.forEach((d, i) => { drops.setMatrixAt(i, m.compose(at.set(d.x, d.y, d.z), q, size.setScalar(d.s * Math.min(1, d.t * 4)))); drops.setColorAt(i, d.c); });
      drops.count = list.length;
      flying.count = Math.min(BALLS, balls.length);
      for (let i = 0; i < flying.count; i++) {
        const b = balls[i];
        n.set(b.vx, b.vy, b.vz);
        const v = n.length();
        q.setFromUnitVectors(out, n.normalize());
        flying.setMatrixAt(i, m.compose(at.set(b.x, b.y, b.z), q, b.bomb ? size.setScalar(3.4) : size.set(1, 1, 1 + v * 0.045)));
        flying.setColorAt(i, b.color);
      }
      for (const o of [drops, flying]) if (o.count) { o.instanceMatrix.needsUpdate = true; o.instanceColor!.needsUpdate = true; }
    },
  };
}
export type Mess = ReturnType<typeof createMess>;

const BLOB = new THREE.SphereGeometry(1, 12, 8);
/** Paint on someone's clothes: a wet patch and a few drips, on the side it came from. */
export function soak(upper: THREE.Object3D, side: number, height: number, color: string) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color, roughness: 0.15 });
  const put = (a: number, y: number, r: number, tall = 1) => { const o = new THREE.Mesh(BLOB, mat); o.position.set(Math.sin(a) * 0.165, y, -Math.cos(a) * 0.115); o.rotation.y = -a; o.scale.set(r, r * tall, 0.03); g.add(o); };
  const y = Math.min(0.5, Math.max(0.1, height - 0.9));
  put(side, y, 0.11);
  for (let i = 0; i < 7; i++) put(side + (Math.random() - 0.5) * 1.2, y + (Math.random() - 0.6) * 0.3, 0.025 + Math.random() * 0.04, 1 + Math.random() * 1.6);
  upper.add(g);
  return g;
}
