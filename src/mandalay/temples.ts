import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MIRRORED, pagoda, pavilion, Pile, pyatthat, type Mats } from './kit';
import { SHRINES, TEMPLES, type Shrine, type Temple } from './places';
import type { Site } from './index';

// The temples at the foot of Mandalay Hill: Kuthodaw and Sandamuni with their
// two and a half thousand white shrines, and Kyauktawgyi with its Buddha cut
// from one block of marble. The shrines are instanced by 28 m square; only
// the squares close by show the carved ones, the rest a plain likeness.

function tinted(parts: [THREE.BufferGeometry, string][]) {
  const c = new THREE.Color();
  return mergeGeometries(parts.map(([g, tint]) => {
    const f = g.index ? g.toNonIndexed() : g;
    f.deleteAttribute('uv');
    c.set(tint);
    f.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: f.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    return f;
  }))!;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);

/** One shrine, 4.4 m tall, its door looking along +z. */
function shrineNear() {
  const white = '#f3f1ea', shade = '#d9d5c8', dark = '#4a453c', gold = '#d6a23a';
  const parts: [THREE.BufferGeometry, string][] = [
    [box(1.62, 0.22, 1.62, 0, 0, 0), shade], [box(1.4, 1.35, 1.4, 0, 0.22, 0), white],
    [box(1.6, 0.12, 1.6, 0, 1.57, 0), white], [box(1.3, 0.16, 1.3, 0, 1.69, 0), shade], [box(1.06, 0.16, 1.06, 0, 1.85, 0), white], [box(0.84, 0.16, 0.84, 0, 2.01, 0), shade],
    [new THREE.LatheGeometry([[0.36, 0], [0.38, 0.1], [0.32, 0.2], [0.28, 0.5], [0.17, 0.75], [0.19, 0.82], [0.12, 0.92], [0.14, 1.0], [0.07, 1.25], [0.05, 1.4]].map(([r, y]) => new THREE.Vector2(r, y)), 8).translate(0, 2.17, 0), white],
    [new THREE.ConeGeometry(0.13, 0.22, 6).translate(0, 3.62, 0), gold], [new THREE.ConeGeometry(0.04, 0.6, 4).translate(0, 3.95, 0), gold],
  ];
  for (let k = 0; k < 4; k++) {
    // an arched door on each side with a leaf-shaped gable over it
    parts.push([box(0.6, 0.95, 0.04, 0, 0.24, 0.69).rotateY(k * Math.PI / 2), dark]);
    parts.push([new THREE.CircleGeometry(0.3, 8, 0, Math.PI).translate(0, 1.19, 0.712).rotateY(k * Math.PI / 2), dark]);
    parts.push([new THREE.ConeGeometry(0.42, 0.62, 3, 1).rotateY(Math.PI).scale(1, 1, 0.16).translate(0, 1.72, 0.76).rotateY(k * Math.PI / 2), white]);
    parts.push([new THREE.ConeGeometry(0.1, 0.42, 4).translate(0.66, 1.88, 0.66).rotateY(k * Math.PI / 2), white]);
  }
  return tinted(parts);
}
/** The same outline in a few dozen triangles. */
function shrineFar() {
  return tinted([
    [new THREE.CylinderGeometry(1.0, 1.06, 1.65, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.82, 0), '#cfccc3'],
    [new THREE.CylinderGeometry(0.42, 1.06, 0.6, 4, 1, true).rotateY(Math.PI / 4).translate(0, 1.95, 0), '#f3f1ea'],
    [new THREE.CylinderGeometry(0.06, 0.36, 1.4, 5, 1, true).translate(0, 2.9, 0), '#f3f1ea'],
    [new THREE.ConeGeometry(0.08, 0.7, 4, 1, true).translate(0, 3.9, 0), '#d6a23a'],
  ]);
}

const SQUARE = 28;
/** Carved shrines are shown this near the camera. */
const NEAR = 46;

function shrines(site: Site, m: Mats) {
  const near = shrineNear();
  const far = shrineFar();
  const all = [...SHRINES.kuthodaw, ...SHRINES.sandamuni];
  const squares = new Map<string, Shrine[]>();
  for (const s of all) {
    const k = `${Math.floor(s.x / SQUARE)},${Math.floor(s.z / SQUARE)}`;
    const list = squares.get(k);
    if (list) list.push(s); else squares.set(k, [s]);
    site.solid({ x0: s.x - 0.8, x1: s.x + 0.8, z0: s.z - 0.8, z1: s.z + 0.8, h: 3 });
  }
  const m4 = new THREE.Matrix4();
  const cells = [...squares.values()].map((list) => {
    const make = (g: THREE.BufferGeometry) => {
      const mesh = new THREE.InstancedMesh(g, m.shrine, list.length);
      list.forEach((s, i) => mesh.setMatrixAt(i, m4.makeRotationY(s.turn * Math.PI / 2).setPosition(s.x, site.level + 0.06, s.z)));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      site.scene.add(mesh);
      return mesh;
    };
    const cell = { near: make(near), far: make(far) };
    cell.near.visible = false;
    return cell;
  });
  let wait = 0;
  const middle = { x: (TEMPLES.sandamuni.x + TEMPLES.kuthodaw.x) / 2, z: TEMPLES.kuthodaw.z };
  site.tick(middle, 260, (dt, _t, eye) => {
    wait -= dt;
    if (wait > 0) return;
    wait = 0.25;
    for (const c of cells) {
      const s = c.far.boundingSphere!;
      const close = s.center.distanceTo(eye) - s.radius < NEAR * 0.6;
      c.near.visible = close;
      c.far.visible = !close;
    }
  }, () => { for (const c of cells) { c.near.visible = false; c.far.visible = true; } });
}

/** A paved court inside a white wall, with a gate in the middle of each side. */
function court(site: Site, m: Mats, t: Temple) {
  const p = new Pile(m);
  const y = site.level;
  p.box(m.tile, t.hx * 2, 0.14, t.hz * 2, t.x, y - 0.08, t.z);
  const way = 3.2;
  for (let side = 0; side < 4; side++) {
    const across = side % 2 === 0;
    const L = across ? t.hx : t.hz;
    const D = (across ? t.hz : t.hx) * (side < 2 ? 1 : -1);
    const at = (a: number) => (across ? { x: t.x + a, z: t.z + D } : { x: t.x + D, z: t.z + a });
    for (const s of [-1, 1]) {
      const c = at(s * (way + L) / 2);
      const [w, d] = across ? [L - way, 0.4] : [0.4, L - way];
      p.box(m.white, w, 1.7, d, c.x, y, c.z);
      p.box(m.white, w, 0.16, d + 0.24, c.x, y + 1.7, c.z);
      site.solid({ x0: c.x - w / 2 - 0.1, x1: c.x + w / 2 + 0.1, z0: c.z - d / 2 - 0.1, z1: c.z + d / 2 + 0.1, h: 1.8 });
      for (let a = way + 5; a <= L + 0.1; a += (L - way) / 7) { const q = at(s * a); p.box(m.white, 0.6, 2.05, 0.6, q.x, y, q.z); p.add(m.gold, new THREE.ConeGeometry(0.2, 0.7, 6), q.x, y + 2.4, q.z); }
      const g = at(s * (way + 0.3));
      p.box(m.white, 1.3, 4.6, 1.3, g.x, y, g.z);
      p.box(m.gold, 1.45, 0.22, 1.45, g.x, y + 4.3, g.z);
      site.solid({ x0: g.x - 0.75, x1: g.x + 0.75, z0: g.z - 0.75, z1: g.z + 0.75, h: 4 });
    }
    const c = at(0);
    p.box(m.gold, across ? way * 2 + 2 : 1.2, 0.35, across ? 1.2 : way * 2 + 2, c.x, y + 4.6, c.z);
    pyatthat(p, c.x, y + 5, c.z, across ? 9.4 : 4.4, across ? 4.4 : 9.4, 3);
    site.glow({ ...c, y: y + 4, power: 0.9, color: '#ffc87a' });
  }
  site.sign(t.my, t.en, t.x + way + 4.4, t.z + t.hz + 2.2, 0, 3.4);
  return p;
}

/** The seated Buddha of Kyauktawgyi, one block of pale marble, looking along +z. */
function marbleBuddha(p: Pile, x: number, y: number, z: number, h: number) {
  const { marble, gold, dark } = p.m;
  const k = h / 8;
  const put = (m: THREE.Material, g: THREE.BufferGeometry, px: number, py: number, pz: number) => p.add(m, g.translate(px, py, pz).scale(k, k, k), x, y, z);
  const ball = (r: number, sx: number, sy: number, sz: number, seg = 24) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.66)).scale(sx, sy, sz);
  // crossed legs, knees wide, the soles turned up
  put(marble, ball(1.6, 1.95, 0.42, 1.05), 0, 0.68, 0.5);
  for (const s of [-1, 1]) put(marble, new THREE.CapsuleGeometry(0.58, 2, 6, 14).rotateZ(Math.PI / 2 - s * 0.12).rotateY(-s * 0.42), s * 1.5, 0.66, 0.95);
  // the body, tapering to the waist, and the shoulders
  put(marble, new THREE.LatheGeometry([[1.25, 0], [1.2, 0.5], [1.1, 1.3], [1.28, 2.3], [1.42, 3], [1.2, 3.5], [0.6, 3.78], [0.42, 4], [0.42, 4.4]].map(([r, v]) => new THREE.Vector2(r, v)), 28).scale(1, 1, 0.68), 0, 0.8, 0);
  // right hand to the earth over the knee, left hand in the lap
  put(marble, new THREE.CapsuleGeometry(0.36, 1.6, 6, 12).rotateZ(-0.24), -1.5, 3.1, 0.05);
  put(marble, new THREE.CapsuleGeometry(0.28, 1.7, 6, 12).rotateX(-0.72), -1.72, 1.85, 0.7);
  put(marble, ball(0.3, 0.75, 1.5, 0.4, 12), -1.72, 0.9, 1.55);
  put(marble, new THREE.CapsuleGeometry(0.36, 1.6, 6, 12).rotateZ(0.24), 1.5, 3.1, 0.05);
  put(marble, new THREE.CapsuleGeometry(0.28, 1.5, 6, 12).rotateZ(-1.2).rotateY(-0.7), 1.1, 1.75, 0.75);
  put(marble, ball(0.38, 1.7, 0.4, 0.9, 12), 0.2, 1.3, 1.3);
  // the robe's gilded hem over the left shoulder and round the ankles
  put(gold, new THREE.TorusGeometry(1.36, 0.06, 6, 30, Math.PI * 1.05).scale(1, 1.25, 1).rotateZ(-0.95), 0.05, 3.05, 0.72);
  put(gold, new THREE.TorusGeometry(2.3, 0.07, 6, 30, Math.PI * 0.8).rotateX(Math.PI / 2).scale(1, 1, 0.55).rotateY(-0.32), 0, 0.4, 0.75);
  // the head: long ears, a calm face, close curls and the flame
  put(marble, ball(0.8, 0.9, 1.12, 0.92), 0, 5.75, 0.06);
  for (const s of [-1, 1]) {
    put(marble, ball(0.2, 0.5, 2.6, 0.9, 10), s * 0.74, 5.5, 0);
    // a long brow, and the eye all but closed, looking down
    put(dark, new THREE.TorusGeometry(0.3, 0.013, 4, 14, Math.PI * 0.62).rotateZ(Math.PI * 0.19).scale(1, 0.62, 1), s * 0.29, 5.87, 0.7);
    put(marble, ball(0.15, 1.25, 0.62, 0.42, 12), s * 0.27, 5.84, 0.7);
    put(dark, new THREE.TorusGeometry(0.24, 0.014, 4, 12, Math.PI * 0.5).rotateZ(Math.PI * 1.25).scale(1, 0.6, 1), s * 0.27, 5.9, 0.775);
  }
  put(marble, new THREE.ConeGeometry(0.13, 0.5, 6).rotateX(-0.14), 0, 5.66, 0.8);
  put(p.m.lacquer, ball(0.13, 1.25, 0.2, 0.35, 10), 0, 5.32, 0.73);
  put(dark, new THREE.SphereGeometry(0.84, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(0.92, 1.1, 0.96), 0, 5.83, -0.03);
  put(dark, ball(0.36, 1, 0.9, 1, 14), 0, 6.78, -0.05);
  put(gold, new THREE.ConeGeometry(0.16, 0.7, 8), 0, 7.35, -0.05);
}

export function buildTemples(site: Site, m: Mats) {
  shrines(site, m);
  const y = site.level;

  // Kuthodaw: the tall gold pagoda, on terraces, alone in the inner court
  {
    const t = TEMPLES.kuthodaw;
    const p = court(site, m, t);
    pagoda(p, t.x, y, t.z, 9.6, 34, 1.5);
    site.solid({ x0: t.x - 9.8, x1: t.x + 9.8, z0: t.z - 9.8, z1: t.z + 9.8, h: 20 });
    // low walls part the three enclosures
    for (const r of [19.8, 32.8]) for (let side = 0; side < 4; side++) for (const s of [-1, 1]) {
      const L = r - 2.6, c = s * (2.6 + L / 2), across = side % 2 === 0, D = side < 2 ? r : -r;
      const [cx, cz, w, d] = across ? [t.x + c, t.z + D, L, 0.3] : [t.x + D, t.z + c, 0.3, L];
      p.box(m.white, w, 0.9, d, cx, y, cz);
      site.solid({ x0: cx - w / 2 - 0.1, x1: cx + w / 2 + 0.1, z0: cz - d / 2 - 0.1, z1: cz + d / 2 + 0.1, h: 0.9 });
    }
    pavilion(p, t.x, y, t.z + 26, 4.4, 9, 3, 3.6);
    for (const o of p.build(site.scene, { name: 'kuthodaw' })) o.layers.enable(MIRRORED);
    for (const s of [-1, 1]) for (const k of [24, 36, 48]) { site.lamp({ x: t.x + s * 2.3, z: t.z + k, height: 3.4 }); site.lamp({ x: t.x + s * 2.3, z: t.z - k, height: 3.4 }); }
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { site.glow({ x: t.x + a * 11, z: t.z + b * 11, y: y + 0.8, power: 1, color: '#ffb548' }); site.tree(t.x + a * 34.8, t.z + b * 34.8, 7); }
  }
  // Sandamuni: a golden pagoda on striped terraces in a sea of white spires
  {
    const t = TEMPLES.sandamuni;
    const p = court(site, m, t);
    for (let i = 0; i < 5; i++) {
      p.box(m.white, 23 - i * 2.2, 0.42, 23 - i * 2.2, t.x, y + i * 0.5, t.z);
      p.box(m.lacquer, 23 - i * 2.2 - 0.5, 0.1, 23 - i * 2.2 - 0.5, t.x, y + i * 0.5 + 0.42, t.z);
    }
    pagoda(p, t.x, y + 2.4, t.z, 6.4, 23, 2);
    for (const s of [-1, 1]) pagoda(p, t.x + s * 8.6, y + 1.4, t.z - 8.6, 1.5, 7, 2);
    site.solid({ x0: t.x - 11.5, x1: t.x + 11.5, z0: t.z - 11.5, z1: t.z + 11.5, h: 14 });
    for (const [dx, dz] of [[0, 14], [0, -14], [14, 0], [-14, 0]]) pavilion(p, t.x + dx, y, t.z + dz, 4, 4, 3, 3.2);
    for (const o of p.build(site.scene, { name: 'sandamuni' })) o.layers.enable(MIRRORED);
    for (const s of [-1, 1]) for (const k of [22, 34, 46]) for (const e of [-1, 1]) { site.lamp({ x: t.x + s * 2.6, z: t.z + k * e, height: 3.4 }); }
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) site.glow({ x: t.x + a * 12.4, z: t.z + b * 12.4, y: y + 0.8, power: 1, color: '#ffb548' });
  }
  // Kyauktawgyi: a white hall under tiered roofs, open to the south, with the marble Buddha inside
  {
    const t = TEMPLES.kyauktawgyi;
    const p = court(site, m, t);
    const zc = t.z - 8;
    const W = 22, D = 20, H = 11;
    p.box(m.white, W + 6, 0.8, D + 6, t.x, y, zc);
    p.box(m.tile, W + 5.6, 0.06, D + 5.6, t.x, y + 0.8, zc);
    site.floor({ x0: t.x - W / 2 - 3, x1: t.x + W / 2 + 3, z0: zc - D / 2 - 3, z1: zc + D / 2 + 3, y: y + 0.86 });
    for (let i = 0; i < 3; i++) p.box(m.tile, 9, 0.27 * (3 - i), 0.5, t.x, y, zc + D / 2 + 3.2 + i * 0.48);
    const f = y + 0.86;
    const wall = (dx: number, dz: number, w: number, d: number) => { p.box(m.white, w, H, d, t.x + dx, f, zc + dz); site.solid({ x0: t.x + dx - w / 2 - 0.1, x1: t.x + dx + w / 2 + 0.1, z0: zc + dz - d / 2 - 0.1, z1: zc + dz + d / 2 + 0.1, h: H }); };
    wall(0, -D / 2 + 0.5, W, 1);
    for (const s of [-1, 1]) {
      wall(s * (W / 2 - 0.5), 0, 1, D);
      wall(s * (W / 2 - 2.6), D / 2 - 0.5, 5.2, 1);
      for (const k of [-1, 1]) p.add(m.gold, new THREE.CylinderGeometry(0.42, 0.48, H, 14), t.x + s * (k > 0 ? 5.4 : 9.6), f + H / 2, zc + D / 2 + 1.2);
      for (let k = -1; k <= 1; k++) { p.box(m.gold, 0.14, 3.4, 2, t.x + s * (W / 2 + 0.02), f + 2.4, zc + k * 6); p.box(m.dark, 0.18, 2.9, 1.5, t.x + s * (W / 2 + 0.02), f + 2.6, zc + k * 6); }
    }
    p.box(m.gold, W + 0.4, 0.5, 3, t.x, f + H - 0.4, zc + D / 2 + 0.6);
    p.hip(m.red, W + 5, D + 5, W - 3, D - 3, 3, t.x, f + H, zc);
    p.box(m.gold, W + 5.3, 0.26, D + 5.3, t.x, f + H - 0.12, zc);
    p.box(m.lacquer, W - 4, 1.4, D - 4, t.x, f + H + 3, zc);
    pyatthat(p, t.x, f + H + 4.4, zc, W - 3, D - 3, 7);
    // the throne and the image
    p.box(m.gold, 8.6, 0.8, 5.6, t.x, f, zc - 4.6);
    p.box(m.lacquer, 7.8, 0.7, 5, t.x, f + 0.8, zc - 4.6);
    p.box(m.gold, 8.2, 0.3, 5.3, t.x, f + 1.5, zc - 4.6);
    marbleBuddha(p, t.x, f + 1.8, zc - 5, 7.4);
    site.solid({ x0: t.x - 4.4, x1: t.x + 4.4, z0: zc - 7.6, z1: zc - 1.7, h: 7 });
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { p.add(m.gold, new THREE.CylinderGeometry(0.16, 0.12, 0.36, 8), t.x + s * (1 + k * 0.75), f + 0.98, zc - 1.5); p.add(m.road, new THREE.SphereGeometry(0.2, 7, 5), t.x + s * (1 + k * 0.75), f + 1.26, zc - 1.5); }
    // little shrines of the disciples down both sides of the court
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
      const x = t.x + s * (t.hx - 5), z = t.z - 34 + k * 13;
      p.box(m.white, 3, 3, 3, x, y, z);
      p.box(m.dark, 1.3, 2, 0.1, x - s * 1.5, y + 0.3, z, Math.PI / 2);
      pyatthat(p, x, y + 3.1, z, 3.8, 3.8, 3);
      site.solid({ x0: x - 1.6, x1: x + 1.6, z0: z - 1.6, z1: z + 1.6, h: 4 });
    }
    for (const o of p.build(site.scene, { name: 'kyauktawgyi' })) o.layers.enable(MIRRORED);
    for (const s of [-1, 1]) for (const k of [16, 28, 40]) site.lamp({ x: t.x + s * 4.4, z: t.z + k, height: 3.6 });
    for (const s of [-1, 1]) { site.glow({ x: t.x + s * 5.6, z: zc - 1, y: f + 5, power: 1, color: '#ffe2b4' }); site.tree(t.x + s * 21, t.z + 28, 9); }
  }
}
