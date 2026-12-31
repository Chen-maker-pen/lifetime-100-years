import * as THREE from 'three';
import { chinthe, MIRRORED, pagoda, pavilion, Pile, pyatthat, type Mats } from './kit';
import { AVENUE, HILL, HILL_RECT, HILL_ROAD, HILL_ROAD_WIDTH, HILL_TOP, hillHeight, LOOKOUT, NEW_ROADS, STAIR, stairHeight, STALLS, SUMMIT, type P2, type Rect, type Stall } from './places';
import { AXIS, TOWN_GATE } from './east';
import { LAKES_END } from './riverside';
import type { Site } from './index';

// Mandalay Hill: the slopes, the winding road with its kerb stones, the
// covered stairway between two great chinthes, and the pagoda on the summit
// with the whole city spread out below.

/** Metres between points of the hill's own ground sheet, finer than the map's. */
const CELL = 2;

/** The slopes of a hill: the finer ground sheet over the rectangle it stands in. */
export function slopes(site: Site, rect: Rect) {
  // greener and earthier than the far mountains; rock only where it is steepest
  const ground = site.terrain('hill', `
    float y = vGWorld.y;
    wEarth = smoothstep(0.3, 0.8, cover.r + (patchy - 0.5) * 0.45) + smoothstep(0.62, 0.86, patchy) * 0.35;
    wRock = smoothstep(0.24, 0.36, slope + (patchy - 0.5) * 0.12);
    wEarth *= 1.0 - wRock;
    wLitter = smoothstep(3.0, 9.0, y + (patchy - 0.5) * 5.0) * 0.42;`);
  const cols = Math.floor((rect.x1 - rect.x0) / CELL);
  const rows = Math.floor((rect.z1 - rect.z0) / CELL);
  const pos = new Float32Array((cols + 1) * (rows + 1) * 3);
  const nor = new Float32Array(pos.length);
  const n = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const x = rect.x0 + i * CELL, z = rect.z0 + j * CELL, k = (j * (cols + 1) + i) * 3;
    pos.set([x, site.level + 0.02 + hillHeight(x, z), z], k);
    n.set(hillHeight(x - 1.5, z) - hillHeight(x + 1.5, z), 3, hillHeight(x, z - 1.5) - hillHeight(x, z + 1.5)).normalize();
    nor.set([n.x, n.y, n.z], k);
  }
  const position = new THREE.BufferAttribute(pos, 3);
  const normal = new THREE.BufferAttribute(nor, 3);
  const side = 30;
  for (let j0 = 0; j0 < rows; j0 += side) for (let i0 = 0; i0 < cols; i0 += side) {
    const index: number[] = [];
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let j = j0; j < Math.min(rows, j0 + side); j++) for (let i = i0; i < Math.min(cols, i0 + side); i++) {
      const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]) < site.level + 0.03) continue;
      index.push(a, c, b, b, c, d);
      for (const k of [a, d]) box.expandByPoint(v.fromBufferAttribute(position, k));
    }
    if (!index.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', position);
    g.setAttribute('normal', normal);
    g.setIndex(index);
    g.boundingBox = box.expandByScalar(1);
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(g, ground);
    mesh.receiveShadow = true;
    mesh.layers.enable(MIRRORED);
    site.scene.add(mesh);
  }
}

/** Painted kerb stones along the drop beside a hill road, and lamps on its inner side. */
export function kerbStones(site: Site, p: Pile, line: (P2 & { y: number })[], width: number) {
  const { m } = p;
  let run = 0;
  for (let i = 2; i < line.length - 3; i++) {
    const a = line[i - 1], b = line[i], c = line[i + 1];
    run += Math.hypot(b.x - a.x, b.z - a.z);
    const L = Math.hypot(c.x - a.x, c.z - a.z) || 1;
    const nx = -(c.z - a.z) / L, nz = (c.x - a.x) / L;
    const off = width / 2 + 0.75;
    // whichever side falls away
    const s = hillHeight(b.x + nx * 14, b.z + nz * 14) < hillHeight(b.x - nx * 14, b.z - nz * 14) ? 1 : -1;
    if (b.y < site.level + 1.5 || run < 3.8) continue;
    run = 0;
    const x = b.x + nx * off * s, z = b.z + nz * off * s;
    const turn = Math.atan2(-(c.z - a.z), c.x - a.x);
    p.box(m.white, 1.5, 0.75, 0.32, x, b.y - 0.15, z, turn);
    p.box(m.road, 0.5, 0.77, 0.34, x, b.y - 0.15, z, turn);
    if (i % 9 < 2) site.lamp({ x: b.x - nx * (off + 0.2) * s, z: b.z - nz * (off + 0.2) * s, height: 4.4 });
  }
}

function roads(site: Site, m: Mats) {
  for (const r of NEW_ROADS) {
    site.scene.add(site.ribbon(r.line, r.w, 'tarmac', 0.075));
    if (r.country) site.scene.add(site.ribbon(r.line, r.w + 2.6, 'shoulder', 0.05));
  }
  // where the wide roads meet, the tarmac opens out so that nobody has to cut a corner over the grass
  for (const x of [LAKES_END + 5, TOWN_GATE]) {
    for (const [r, kind, lift] of [[21, 'tarmac', 0.085], [22.3, 'shoulder', 0.045]] as const) {
      const { material } = site.ribbon([{ x, z: AXIS }, { x: x + 1, z: AXIS }], 1, kind, lift);
      const g = new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2);
      const uv = g.getAttribute('uv'), at = g.getAttribute('position');
      // only the plain part of the road's picture, without its painted lines
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.27 + at.getX(i) / r * 0.16, at.getZ(i) / 14);
      const disc = new THREE.Mesh(g, material);
      disc.position.set(x, site.level + lift, AXIS);
      disc.receiveShadow = true;
      site.scene.add(disc);
    }
  }
  // the boulevard carried on to the main causeway
  site.scene.add(site.ribbon([{ x: 238, z: -97 }, { x: 238, z: -119 }], 10, 'tarmac', 0.07));
  const p = new Pile(m);
  kerbStones(site, p, HILL_ROAD, HILL_ROAD_WIDTH);
  // the car park
  p.add(m.stone, new THREE.CylinderGeometry(9.5, 9.5, 0.3, 30), HILL_TOP.x, site.level + HILL.height - 0.06, HILL_TOP.z);
  p.build(site.scene, { name: 'hill-road' });
  site.sign('မန္တလေးတောင် ကားလမ်း ↑', 'Mandalay Hill road ↑', 116.4, -371, Math.PI * 0.1, 3);
}

function stairway(site: Site, m: Mats) {
  const { x, z0, z1, width, landings, flat } = STAIR;
  const y = site.level;
  // steps, a mesh to each quarter of the climb
  const total = Math.round(HILL.height / 0.165);
  const step = new THREE.BoxGeometry(width, 0.5, 0.42);
  const m4 = new THREE.Matrix4();
  const at: { z: number; h: number }[] = [];
  let last = -1;
  for (let z = z0; z > z1; z -= 0.02) {
    const n = Math.floor(stairHeight(z)! / HILL.height * total);
    if (n > last) { last = n; at.push({ z, h: (n + 0.5) / total * HILL.height }); }
  }
  for (let part = 0; part < 4; part++) {
    const list = at.slice(Math.floor(at.length * part / 4), Math.floor(at.length * (part + 1) / 4));
    const mesh = new THREE.InstancedMesh(step, m.tile, list.length);
    list.forEach((s, i) => mesh.setMatrixAt(i, m4.makeTranslation(x, y + s.h - 0.22, s.z - 0.2)));
    mesh.receiveShadow = true;
    site.scene.add(mesh);
  }
  const p = new Pile(m);
  const run = z0 - z1;
  const level = (z: number) => landings.some((l) => Math.abs(z0 - z - l * run) < flat / 2 + 0.8);
  // walls with a rail, posts and a red tin roof over each flight
  const bay = 4.4;
  for (let z = z0 - 5; z - bay > z1 + 2; z -= bay) {
    if (level(z) || level(z - bay) || level(z - bay / 2)) continue;
    const a = stairHeight(z)!, b = stairHeight(z - bay)!;
    const tilt = Math.atan2(b - a, bay);
    const L = Math.hypot(b - a, bay) + 0.12;
    const mid = y + (a + b) / 2;
    for (const s of [-1, 1]) {
      p.add(m.white, new THREE.BoxGeometry(0.26, 0.9, L).rotateX(tilt), x + s * (width / 2 + 0.16), mid + 0.5, z - bay / 2);
      p.box(m.white, 0.3, 3.3, 0.3, x + s * (width / 2 + 0.16), y + a, z);
      p.box(m.gold, 0.36, 0.14, 0.36, x + s * (width / 2 + 0.16), y + a + 2.9, z);
      const roof = new THREE.PlaneGeometry(3.3, L + 0.5).rotateX(-Math.PI / 2).rotateZ(-s * 0.36).rotateX(tilt);
      p.add(m.tin, roof, x + s * 1.5, mid + 3.75, z - bay / 2);
      site.solid({ x0: x + s * (width / 2 + 0.16) - 0.14, x1: x + s * (width / 2 + 0.16) + 0.14, z0: z - bay, z1: z });
    }
    p.add(m.gold, new THREE.BoxGeometry(0.2, 0.16, L).rotateX(tilt), x, mid + 4.34, z - bay / 2);
    if (Math.round((z0 - z) / bay) % 3 === 0) site.glow({ x, z: z - bay / 2, y: mid + 3.1, power: 0.55, color: '#ffd9a0' });
  }
  // a resting place with a tiered roof on every landing, open at the sides for the view
  for (const l of landings) {
    const z = z0 - l * run;
    const h = y + stairHeight(z)!;
    p.box(m.tile, width + 5, 0.4, flat + 0.8, x, h - 0.36, z);
    pavilion(p, x, h, z, width + 3.4, flat + 0.6, 3, 3.6);
    for (const s of [-1, 1]) {
      p.box(m.wood, 0.5, 0.1, 3, x + s * 3.3, h + 0.45, z);
      for (const k of [-1.2, 1.2]) p.box(m.stone, 0.4, 0.45, 0.2, x + s * 3.3, h, z + k);
      site.sit({ x: x + s * 3.25, z: z + 0.6 * s, heading: s * Math.PI / 2, y: h });
    }
    site.glow({ x, z, y: h + 3, power: 0.9, color: '#ffcf8a' });
  }
  p.build(site.scene, { mirror: true, name: 'hill-stairs' });

  // the foot: an avenue, a gate with three roofs, and the two great lions
  const q = new Pile(m);
  q.box(m.tile, 9, 0.14, AVENUE[0].z - AVENUE[1].z, x, y - 0.05, (AVENUE[0].z + AVENUE[1].z) / 2);
  q.box(m.tile, 30, 0.16, 26, x, y - 0.05, z0 + 13);
  for (const s of [-1, 1]) {
    chinthe(q, x + s * 7.4, y + 0.1, z0 + 4.5, 10.5, Math.PI);
    site.solid({ x0: x + s * 7.4 - 2.9, x1: x + s * 7.4 + 2.9, z0: z0 + 0.4, z1: z0 + 8.6, h: 9 });
    q.box(m.white, 1.1, 5, 1.1, x + s * 3.6, y, z0 - 2.4);
    q.box(m.gold, 1.3, 0.3, 1.3, x + s * 3.6, y + 4.8, z0 - 2.4);
    site.solid({ x0: x + s * 3.6 - 0.55, x1: x + s * 3.6 + 0.55, z0: z0 - 3, z1: z0 - 1.8, h: 5 });
    for (const dz of [10, 24, 40, 58, 76, 94]) site.lamp({ x: x + s * 5.2, z: z0 + dz, height: 4 });
    for (const dz of [32, 49, 66, 84]) site.tree(x + s * 7.6, z0 + dz, 8.5);
  }
  pyatthat(q, x, y + 5.1, z0 - 2.4, 11, 5, 3);
  q.build(site.scene, { mirror: true, name: 'hill-gate' });
  site.sign('မန္တလေးတောင် စောင်းတန်း', 'Mandalay Hill · covered stairway', x - 13.4, z0 + 12, 0.35, 3.6);
}

function summit(site: Site, m: Mats) {
  const { x, z, half, rise } = SUMMIT;
  const y = site.level + HILL.height;
  const top = y + rise;
  const p = new Pile(m);
  p.box(m.white, half * 2, rise + 1.5, half * 2, x, y - 1.5, z);
  p.box(m.tile, half * 2 + 0.3, 0.08, half * 2 + 0.3, x, top - 0.06, z);
  site.floor({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, y: top });
  // stairs up from the south and the west; elsewhere a balustrade keeps people on the terrace
  const door = 3;
  const south = { at: x - 8 };
  for (let i = 0; i < 5; i++) {
    p.box(m.tile, door * 2, rise * (5 - i) / 5 - 0.05, 0.42, south.at, y, z + half + 0.2 + i * 0.42);
    p.box(m.tile, 0.42, rise * (5 - i) / 5 - 0.05, door * 2, x - half - 0.2 - i * 0.42, y, z);
    site.floor({ x0: south.at - door, x1: south.at + door, z0: z + half + i * 0.42, z1: z + half + (i + 1) * 0.42, y: y + rise * (5 - i) / 5 - 0.05 });
    site.floor({ x0: x - half - (i + 1) * 0.42, x1: x - half - i * 0.42, z0: z - door, z1: z + door, y: y + rise * (5 - i) / 5 - 0.05 });
  }
  const rail = (ax: number, az: number, bx: number, bz: number, floor = top) => {
    const L = Math.hypot(bx - ax, bz - az);
    const along = Math.abs(bx - ax) > 0.1;
    p.box(m.white, along ? L : 0.2, 0.16, along ? 0.2 : L, (ax + bx) / 2, floor + 0.84, (az + bz) / 2);
    for (let s = 0; s <= L; s += 1) p.box(m.white, 0.14, 0.86, 0.14, ax + (bx - ax) * s / L, floor, az + (bz - az) * s / L);
    for (const [cx, cz] of [[ax, az], [bx, bz]]) { p.box(m.white, 0.42, 1.25, 0.42, cx, floor, cz); p.add(m.gold, new THREE.SphereGeometry(0.2, 8, 6), cx, floor + 1.42, cz); }
    site.solid({ x0: Math.min(ax, bx) - 0.2, x1: Math.max(ax, bx) + 0.2, z0: Math.min(az, bz) - 0.2, z1: Math.max(az, bz) + 0.2, h: 1 });
  };
  const e = half - 0.35;
  rail(x - e, z - e, x + e, z - e);
  rail(x + e, z - e, x + e, z + e);
  rail(x - e, z + e, south.at - door, z + e);
  rail(south.at + door, z + e, x + e, z + e);
  rail(x - e, z - e, x - e, z - door);
  rail(x - e, z + door, x - e, z + e);

  // the golden pagoda, and an arcade of mirrored green columns round it
  pagoda(p, x, top, z, 6.4, 24, 1.5);
  site.solid({ x0: x - 6.5, x1: x + 6.5, z0: z - 6.5, z1: z + 6.5, h: 12 });
  const R = 10.4;
  for (let side = 0; side < 4; side++) {
    const c = Math.cos(side * Math.PI / 2), s = Math.sin(side * Math.PI / 2);
    const at = (a: number, b: number) => ({ x: x + a * c + b * s, z: z - a * s + b * c });
    for (let a = -R; a <= R + 0.01; a += R / 3) for (const b of [R, R + 2.7]) {
      if (b === R && Math.abs(a) > R - 0.1) continue;
      const q = at(a, b);
      p.box(m.green, 0.36, 2.9, 0.36, q.x, top, q.z);
      p.box(m.gold, 0.46, 0.22, 0.46, q.x, top, q.z);
      p.box(m.gold, 0.46, 0.3, 0.46, q.x, top + 2.6, q.z);
      site.solid({ x0: q.x - 0.2, x1: q.x + 0.2, z0: q.z - 0.2, z1: q.z + 0.2 });
    }
    // scalloped golden arches between the columns
    for (let a = -R + R / 6; a < R; a += R / 3) { const q = at(a, R + 2.7); p.add(m.gold, new THREE.TorusGeometry(R / 6 - 0.2, 0.07, 5, 12, Math.PI), q.x, top + 2.15, q.z, side * Math.PI / 2); }
    const mid = at(0, R + 1.35);
    p.box(m.white, side % 2 ? 3.7 : R * 2 + 3.4, 0.3, side % 2 ? R * 2 + 3.4 : 3.7, mid.x, top + 2.9, mid.z);
    p.hip(m.red, side % 2 ? 4.3 : R * 2 + 6, side % 2 ? R * 2 + 6 : 4.3, side % 2 ? 0.4 : R * 2 + 3, side % 2 ? R * 2 + 3 : 0.4, 1.1, mid.x, top + 3.2, mid.z);
    const corner = at(R + 1.35, R + 1.35);
    pyatthat(p, corner.x, top + 3.4, corner.z, 4.6, 4.6, 3);
    site.glow({ ...corner, y: top + 2.6, power: 0.9, color: '#ffc46a' });
    site.glow({ ...at(0, 7.4), y: top + 0.8, power: 1, color: '#ffb548' });
  }
  // benches along the south rail, for the view over the town
  for (const k of [-1, 4, 9]) {
    p.box(m.wood, 2.2, 0.09, 0.5, x + k, top + 0.42, z + half - 1.6);
    for (const s of [-0.9, 0.9]) p.box(m.stone, 0.18, 0.42, 0.45, x + k + s, top, z + half - 1.6);
    site.sit({ x: x + k + 0.4, z: z + half - 1.6, heading: Math.PI, y: top });
  }
  // the lookout: a platform on legs over the brow, nothing in front of it but the town
  {
    const l = LOOKOUT;
    const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2, w = l.x1 - l.x0, d = l.z1 - l.z0;
    const f = y + l.rise;
    p.box(m.white, w, 0.5, d, cx, f - 0.52, cz);
    p.box(m.tile, w - 0.1, 0.05, d - 0.1, cx, f - 0.03, cz);
    for (let a = l.x0 + 1; a <= l.x1; a += 4) for (const b of [l.z1 - 0.8, l.z1 - 6]) { const g = site.level + hillHeight(a, b) - 0.5; p.box(m.white, 0.6, f - g - 0.5, 0.6, a, g, b); }
    site.floor({ ...l, y: f });
    rail(l.x0 + 0.3, l.z1 - 0.3, l.x1 - 0.3, l.z1 - 0.3, f);
    rail(l.x0 + 0.3, l.z0 + 3.4, l.x0 + 0.3, l.z1 - 0.3, f);
    rail(l.x1 - 0.3, l.z0 + 3.4, l.x1 - 0.3, l.z1 - 0.3, f);
    for (const k of [3.2, 9, 14.6]) {
      p.box(m.wood, 2.2, 0.09, 0.5, l.x0 + k, f + 0.42, l.z1 - 2.6);
      for (const s of [-0.9, 0.9]) p.box(m.stone, 0.18, 0.42, 0.45, l.x0 + k + s, f, l.z1 - 2.6);
      if (k !== 9) site.sit({ x: l.x0 + k + 0.4, z: l.z1 - 2.6, heading: Math.PI, y: f });
    }
    for (const a of [l.x0 + 0.8, l.x1 - 0.8]) site.lamp({ x: a, z: l.z0 + 1.6, height: 3.4 });
  }
  p.build(site.scene, { mirror: true, name: 'hilltop' });
  site.sign('မြို့လုံးမြင် ရှုခင်းသာ', 'View over all Mandalay', LOOKOUT.x1 + 2.6, LOOKOUT.z0 - 1, Math.PI, 3.2, y);
  site.sign('ဆုတောင်းပြည့်ဘုရား', 'Su Taung Pyae Pagoda', x - half - 3, z + 5.4, -Math.PI / 2, 3, y);
}

/** The breeze that never quite drops on the hilltop: streamers on tall poles, and leaves going by. */
function breeze(site: Site, m: Mats) {
  const { x, z, half, rise } = SUMMIT;
  const top = site.level + HILL.height + rise;
  const cloths: { rest: Float32Array; at: THREE.BufferAttribute; k: number }[] = [];
  const p = new Pile(m);
  const colours = ['#e8b83a', '#c4392c', '#f3efe2', '#2f7a5a'];
  [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([sx, sz], i) => {
    const px = x + sx * (half - 1.4), pz = z + sz * (half - 1.4);
    p.add(m.gold, new THREE.CylinderGeometry(0.07, 0.11, 10, 8), px, top + 5, pz);
    p.add(m.gold, new THREE.ConeGeometry(0.22, 0.9, 8), px, top + 10.4, pz);
    site.solid({ x0: px - 0.15, x1: px + 0.15, z0: pz - 0.15, z1: pz + 0.15 });
    const g = new THREE.PlaneGeometry(4.6, 0.7, 18, 1).translate(2.3, 0, 0);
    const cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: colours[i], roughness: 0.8, side: THREE.DoubleSide }));
    cloth.position.set(px, top + 9.2, pz);
    cloth.rotation.y = -0.5;
    cloth.castShadow = true;
    site.scene.add(cloth);
    cloths.push({ rest: (g.attributes.position.array as Float32Array).slice(), at: g.attributes.position as THREE.BufferAttribute, k: i * 1.7 });
  });
  p.build(site.scene, { name: 'streamers' });
  const N = 46;
  const leaves = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 5).scale(1.7, 0.8, 1), new THREE.MeshStandardMaterial({ color: '#8f9a3a', roughness: 0.8, side: THREE.DoubleSide }), N);
  leaves.frustumCulled = false;
  leaves.visible = false;
  site.scene.add(leaves);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  site.tick(SUMMIT, 60, (_dt, t) => {
    leaves.visible = true;
    const gust = 0.75 + 0.25 * Math.sin(t * 0.7) * Math.sin(t * 0.31);
    for (const c of cloths) {
      for (let i = 0; i < c.at.count; i++) {
        const u = c.rest[i * 3], w = u / 4.6;
        c.at.setXYZ(i, u * (0.96 - 0.05 * gust), c.rest[i * 3 + 1] * (1 - w * 0.6) - w * w * (1.5 - gust) * 1.4 + Math.sin(t * 5 - u * 2 + c.k) * 0.12 * w, Math.sin(t * 6 - u * 2.4 + c.k) * 0.34 * w * gust);
      }
      c.at.needsUpdate = true;
    }
    for (let i = 0; i < N; i++) {
      const k = i * 0.618 % 1, j = i * 0.383 % 1;
      const s = ((t * (0.045 + 0.03 * j) + k) % 1) * 56 - 28;
      at.set(x + s, top + 1 + k * 5 + Math.sin(t * 1.3 + i) * 0.6 - s * 0.03, z + (j - 0.5) * 50 + s * 0.45 + Math.sin(t * 0.9 + i * 2) * 1.2);
      leaves.setMatrixAt(i, m4.compose(at, q.setFromEuler(e.set(t * 2.1 + i, t * 1.4 + i * 2, t * 1.7)), one));
    }
    leaves.instanceMatrix.needsUpdate = true;
  }, () => { leaves.visible = false; });
}

/** Market stalls at the landmarks: a counter with goods under a striped awning. */
function stalls(site: Site, m: Mats) {
  const cloths = ['#c4462f', '#2f6aa8', '#e0a43a', '#3d8a5a'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide }));
  const goods = new THREE.MeshStandardMaterial({ roughness: 0.7, vertexColors: true });
  const TINTS: Record<Stall['sells'], string[]> = {
    snacks: ['#d99a3a', '#b8702a', '#e8c878', '#8a4a20'], drinks: ['#9fd06a', '#e86a3a', '#f2d23a', '#3a9ad0'], flowers: ['#f4f0e0', '#f2c21a', '#d83a6a', '#8a3aa0'],
    souvenirs: ['#c9962f', '#8f3324', '#2e8f7c', '#3a4a8a'], fruit: ['#e8452a', '#f2c23a', '#6aa83c', '#f08a30'], tea: ['#8a5a2a', '#e8e2d0', '#c9a06a', '#5a3a20'],
  };
  const c = new THREE.Color();
  STALLS.forEach((s, n) => {
    const p = new Pile(m);
    const y = site.ground(s.x, s.z);
    const heap = (g: THREE.BufferGeometry, tint: string, x: number, h: number, z: number) => {
      const f = g.toNonIndexed();
      c.set(tint);
      f.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: f.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
      p.add(goods, f, x, h, z);
    };
    for (const sx of [-1.4, 1.4]) { p.box(m.wood, 0.09, 2.5, 0.09, sx, 0, -0.9); p.box(m.wood, 0.09, 2.8, 0.09, sx, 0, 0.9); }
    p.box(m.wood, 2.9, 0.9, 0.9, 0, 0, -0.5);
    p.add(cloths[n % 4], new THREE.PlaneGeometry(3.5, 2.7).rotateX(-Math.PI / 2 + 0.13), 0, 2.7, -0.1);
    p.add(cloths[n % 4], new THREE.PlaneGeometry(3.5, 0.4), 0, 2.36, -1.44);
    for (let i = 0; i < 12; i++) {
      const tint = TINTS[s.sells][i % 4];
      const gx = -1.2 + (i % 6) * 0.48, gz = -0.72 + Math.floor(i / 6) * 0.4;
      if (s.sells === 'drinks' || s.sells === 'tea') heap(new THREE.CylinderGeometry(0.07, 0.08, 0.32, 8), tint, gx, 1.06, gz);
      else if (s.sells === 'souvenirs') heap(i % 3 ? new THREE.BoxGeometry(0.22, 0.26, 0.16) : new THREE.ConeGeometry(0.12, 0.42, 8), tint, gx, 1.06, gz);
      else heap(new THREE.SphereGeometry(0.17, 8, 5, 0, 6.3, 0, 1.6), tint, gx, 0.9, gz);
    }
    const g = new THREE.Group();
    p.build(g, { name: 'landmark-stall', reach: 220 });
    g.position.set(s.x, y, s.z);
    g.rotation.y = s.heading;
    site.scene.add(g);
    const turned = Math.abs(Math.sin(s.heading)) > 0.7;
    const [w, d] = turned ? [0.6, 1.5] : [1.5, 0.6];
    const back = { x: -Math.sin(s.heading) * 0.5, z: -Math.cos(s.heading) * 0.5 };
    site.solid({ x0: s.x + back.x - w, x1: s.x + back.x + w, z0: s.z + back.z - d, z1: s.z + back.z + d });
    site.glow({ x: s.x, z: s.z, y: y + 2.3, power: 0.5, color: '#fff0cf' });
  });
}

export function buildHill(site: Site, m: Mats) {
  slopes(site, HILL_RECT);
  roads(site, m);
  stairway(site, m);
  summit(site, m);
  breeze(site, m);
  stalls(site, m);
}
