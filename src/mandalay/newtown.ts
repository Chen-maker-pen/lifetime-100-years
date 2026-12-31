import * as THREE from 'three';
import { buildClock } from './clock';
import { painted, pagoda, pavilion, Pile, pyatthat, rng, type Mats } from './kit';
import { AXIS, CLOCK_SQUARE, MARKETS, PONDS, pondDepth, TOWN_CLOCK, TOWN_GATE, TOWN_PAGODA, type Market } from './east';
import { WATER } from './places';
import { LAKES_END } from './riverside';
import { BRIDGE } from '../trip/layout';
import { CITY_ROADS, COUNTRY_ROADS } from '../trip/roadnames';
import type { Site } from './index';

// What gives the newer half of Mandalay its character: the market halls west
// of the moat, Kan Lal Road between its two ponds, and the square in Pathein
// Gyi with its clock tower and pagoda. Streets, houses and towers are the
// city's own work (city/city.ts, open/towers.ts).

const STOREY = 4.2;

/** One 4 m bay of an upper floor: two shuttered windows, stained under the sills. */
function upperMap(trim: string) {
  const r = rng(61);
  const t = painted(512, 256, (c) => {
    c.fillStyle = '#f6f2e8';
    c.fillRect(0, 0, 512, 256);
    for (let b = 0; b < 2; b++) {
      const x = b * 256;
      for (const k of [30, 142]) {
        c.fillStyle = '#e2dccb';
        c.fillRect(x + k - 8, 52, 100, 136);
        c.fillStyle = '#3d4a4c';
        c.fillRect(x + k, 60, 84, 120);
        c.fillStyle = trim;
        c.fillRect(x + k, 60, r() < 0.5 ? 26 : 40, 120);
        c.fillRect(x + k + 58, 60, 26, 120);
        c.fillStyle = 'rgba(0,0,0,0.2)';
        for (let y = 66; y < 178; y += 8) { c.fillRect(x + k, y, 40, 2); c.fillRect(x + k + 58, y, 26, 2); }
        c.fillStyle = `rgba(90,80,60,${0.08 + r() * 0.12})`;
        c.fillRect(x + k - 4, 190, 92, 40 + r() * 26);
      }
      c.fillStyle = trim;
      c.fillRect(x, 0, 256, 12);
      c.fillStyle = 'rgba(80,70,55,0.18)';
      c.fillRect(x, 12, 256, 6);
      c.fillRect(x, 236, 256, 20);
    }
  });
  t.repeat.set(1 / 8, 1 / STOREY);
  return t;
}

/** The back of the arcade: shop after shop, crammed to the ceiling. */
function shopMap() {
  const r = rng(83);
  const t = painted(1024, 256, (c) => {
    c.fillStyle = '#3b3026';
    c.fillRect(0, 0, 1024, 256);
    const paint = ['#c4462f', '#2f6aa8', '#e0a43a', '#3d8a5a', '#8a3f8c', '#e8dcc0', '#d86a8a', '#58b0c0', '#f0f0ea', '#7a4a2a'];
    for (let s = 0; s < 8; s++) {
      const x = s * 128;
      const g = c.createLinearGradient(0, 40, 0, 256);
      g.addColorStop(0, '#8a7350');
      g.addColorStop(1, '#4a3a2a');
      c.fillStyle = g;
      c.fillRect(x + 6, 40, 116, 216);
      // shelves of goods, or cloth hung in lengths
      if (s % 3 === 1) for (let k = 0; k < 13; k++) { c.fillStyle = paint[Math.floor(r() * 10)]; c.fillRect(x + 10 + k * 8.4, 50, 7, 110 + r() * 40); }
      else for (let row = 0; row < 5; row++) for (let k = 0; k < 9; k++) { c.fillStyle = paint[Math.floor(r() * 10)]; const h = 12 + r() * 14; c.fillRect(x + 11 + k * 12.2, 84 + row * 34 - h, 10, h); }
      c.fillStyle = '#2a2019';
      for (let row = 0; row < 5; row++) if (s % 3 !== 1) c.fillRect(x + 6, 84 + row * 34, 116, 4);
      // the board over the shop
      c.fillStyle = paint[Math.floor(r() * 5)];
      c.fillRect(x + 8, 10, 112, 28);
      c.fillStyle = '#fff3d0';
      c.fillRect(x + 20, 20, 60 + r() * 26, 7);
      c.fillStyle = '#1f1812';
      c.fillRect(x, 0, 6, 256);
    }
  });
  t.repeat.set(1 / 26, 1 / STOREY);
  return t;
}

const FRUIT = ['#c4402a', '#e8a22e', '#5f8a3a', '#f0c84a', '#dcd0a8', '#7a2f55', '#8fa84a', '#e06a2a'];

function markets(site: Site, m: Mats) {
  const inside = new THREE.MeshStandardMaterial({ map: shopMap(), roughness: 0.9, emissive: '#ffd9a0', emissiveIntensity: 0.16 });
  inside.emissiveMap = inside.map;
  const cloth = ['#c4462f', '#2f6aa8', '#e0a43a', '#3d8a5a'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide }));
  const heaps: { x: number; y: number; z: number; tint: string }[] = [];
  const baskets: { x: number; y: number; z: number }[] = [];
  const r = rng(419);
  for (const k of MARKETS) hall(site, m, k, inside, cloth, r, heaps, baskets);

  // fruit and vegetables in round baskets, the same few shapes everywhere
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  const heap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), heaps.length);
  heaps.forEach((h, i) => { heap.setMatrixAt(i, m4.makeTranslation(h.x, h.y, h.z)); heap.setColorAt(i, c.set(h.tint).multiplyScalar(0.85 + r() * 0.3)); });
  const basket = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.36, 0.28, 0.26, 10).translate(0, 0.13, 0), new THREE.MeshStandardMaterial({ color: '#a8834e', roughness: 0.95 }), baskets.length);
  baskets.forEach((h, i) => basket.setMatrixAt(i, m4.makeTranslation(h.x, h.y, h.z)));
  for (const i of [heap, basket]) { i.castShadow = i.receiveShadow = true; site.scene.add(i); }
}

function hall(site: Site, m: Mats, k: Market, inside: THREE.Material, cloth: THREE.Material[], r: () => number, heaps: { x: number; y: number; z: number; tint: string }[], baskets: { x: number; y: number; z: number }[]) {
  const p = new Pile(m);
  const y = site.level, f = y + 0.15;
  const { x, z, hx, hz, face } = k;
  const wall = new THREE.MeshStandardMaterial({ color: k.wall, roughness: 0.85 });
  const trim = new THREE.MeshStandardMaterial({ color: k.trim, roughness: 0.7 });
  const upper = new THREE.MeshStandardMaterial({ color: k.wall, map: upperMap(k.trim), roughness: 0.85 });
  const deep = 3;
  // a paved floor the whole way under the arcade, and the forecourt in front
  p.box(m.stone, hx * 2 + 0.6, 0.3, hz * 2 + 0.6, x, y - 0.15, z);
  p.box(m.tile, 8, 0.1, hz * 2, x + face * (hx + 4.2), y - 0.04, z);
  site.floor({ x0: x - hx - 0.3, x1: x + hx + 0.3, z0: z - hz - 0.3, z1: z + hz + 0.3, y: f });
  // the shops, set back behind a row of columns on every side
  p.box(inside, (hx - deep) * 2, STOREY, (hz - deep) * 2, x, f, z);
  site.solid({ x0: x - hx + deep - 0.1, x1: x + hx - deep + 0.1, z0: z - hz + deep - 0.1, z1: z + hz - deep + 0.1, h: k.floors * STOREY + 1 });
  const column = (cx: number, cz: number) => {
    p.box(wall, 0.5, STOREY, 0.5, cx, f, cz);
    p.box(trim, 0.62, 0.5, 0.62, cx, f, cz);
    p.box(trim, 0.66, 0.22, 0.66, cx, f + STOREY - 0.5, cz);
    site.solid({ x0: cx - 0.3, x1: cx + 0.3, z0: cz - 0.3, z1: cz + 0.3, h: STOREY });
  };
  const nz = Math.round(hz * 2 / 4), nx = Math.round(hx * 2 / 4), bz = (hz * 2 - 0.5) / nz, bx = (hx * 2 - 0.5) / nx;
  for (let i = 0; i <= nz; i++) for (const s of [-1, 1]) column(x + s * (hx - 0.25), z - hz + 0.25 + i * bz);
  for (let i = 1; i < nx; i++) for (const s of [-1, 1]) column(x - hx + 0.25 + i * bx, z + s * (hz - 0.25));
  // upper floors, with a ledge at each, a parapet and tanks on the roof
  const top = f + STOREY + (k.floors - 1) * STOREY;
  p.box(wall, hx * 2, 0.35, hz * 2, x, f + STOREY - 0.12, z);
  if (k.floors > 1) p.box(upper, hx * 2 - 0.3, (k.floors - 1) * STOREY, hz * 2 - 0.3, x, f + STOREY, z);
  for (let j = 1; j < k.floors; j++) p.box(trim, hx * 2 + 0.9, 0.18, hz * 2 + 0.9, x, f + STOREY * j + 0.12, z);
  if (k.floors === 1) p.hip(m.tin, hx * 2 + 2, hz * 2 + 2, hx * 0.7, hz * 0.7, 3.6, x, f + STOREY + 0.2, z);
  else {
    p.box(wall, hx * 2, 0.95, 0.24, x, top, z - hz + 0.15); p.box(wall, hx * 2, 0.95, 0.24, x, top, z + hz - 0.15);
    p.box(wall, 0.24, 0.95, hz * 2, x - hx + 0.15, top, z); p.box(wall, 0.24, 0.95, hz * 2, x + hx - 0.15, top, z);
    for (const s of [-1, 1]) p.add(m.dark, new THREE.CylinderGeometry(1.1, 1.1, 1.9, 12), x - face * 5, top + 1.1, z + s * (hz - 6));
    // a tiered roof at each corner of the front, and a taller one over the middle
    for (const s of [-1, 1]) { p.box(wall, 4.4, 1.6, 4.4, x + face * (hx - 2.3), top, z + s * (hz - 2.3)); pyatthat(p, x + face * (hx - 2.3), top + 1.7, z + s * (hz - 2.3), 5.4, 5.4, 3); }
    p.box(wall, 6, 3.4, 9, x + face * (hx - 2.6), top, z);
    p.box(trim, 6.4, 0.3, 9.4, x + face * (hx - 2.6), top + 3.3, z);
    pyatthat(p, x + face * (hx - 2.6), top + 3.7, z, 7.2, 10.4, k.floors > 3 ? 5 : 3);
  }
  // awnings over the pavement side
  for (let i = 0; i < nz; i++) {
    if (Math.abs(i + 0.5 - nz / 2) < 0.8) continue; // the way in
    const g = new THREE.PlaneGeometry(bz - 0.3, 2.5).rotateX(-Math.PI / 2 + 0.3).rotateY(face * Math.PI / 2);
    p.add(cloth[(i * 3 + k.floors) % 4], g, x + face * (hx + 1.15), f + 3, z - hz + 0.25 + (i + 0.5) * bz);
  }
  // counters between the columns, heaped with whatever is in season
  const counter = (cx: number, cz: number, along: boolean) => {
    p.box(m.wood, along ? 0.9 : 2.4, 0.75, along ? 2.4 : 0.9, cx, f, cz);
    site.solid({ x0: cx - (along ? 0.5 : 1.25), x1: cx + (along ? 0.5 : 1.25), z0: cz - (along ? 1.25 : 0.5), z1: cz + (along ? 1.25 : 0.5), h: 1 });
    for (let a = -0.8; a < 1; a += 0.8) {
      const tint = FRUIT[Math.floor(r() * FRUIT.length)];
      const at = { x: cx + (along ? 0 : a), z: cz + (along ? a : 0) };
      baskets.push({ ...at, y: f + 0.75 });
      heaps.push({ ...at, y: f + 0.98, tint });
    }
  };
  for (let i = 0; i < nz; i++) if (Math.abs(i + 0.5 - nz / 2) >= 0.8 && i % 2 === 0) counter(x + face * (hx - 0.3), z - hz + 0.25 + (i + 0.5) * bz, true);
  for (let i = 0; i < nx; i++) for (const s of [-1, 1]) if (i % 2) counter(x - hx + 0.25 + (i + 0.5) * bx, z + s * (hz - 0.3), false);
  // sacks and crates set down on the forecourt by the ends
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const at = { x: x + face * (hx + 2.2 + i * 0.9), z: z + s * (hz - 1.2 - (i % 2) * 0.8) };
    baskets.push({ ...at, y: y + 0.06 });
    heaps.push({ ...at, y: y + 0.29, tint: FRUIT[Math.floor(r() * FRUIT.length)] });
  }
  p.build(site.scene, { mirror: false, name: `market-${k.id}`, reach: 900 });
  // the name, where the street reads it
  const big = site.signBoard(k.my, k.en, k.trim, '#fff1cc', 8.6, 2.35);
  big.position.set(x + face * (k.floors > 1 ? hx + 0.46 : hx + 0.5), k.floors > 1 ? top + 1.8 : f + STOREY - 0.4, z);
  big.rotation.y = face * Math.PI / 2;
  site.scene.add(big);
  for (const s of [-1, 0, 1]) site.glow({ x: x + face * (hx + 1), z: z + s * (hz - 5), y: f + 3.4, power: 1, color: '#ffe2ae' });
  for (const s of [-1, 1]) site.lamp({ x: x + face * (hx + 7.6), z: z + s * (hz * 0.55), height: 4.6 });
}

/** The road between the lakes. */
function ponds(site: Site, m: Mats, still: THREE.Material) {
  for (const q of PONDS) {
    const g = new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 10);
    const water = new THREE.Mesh(g, still);
    water.scale.set(q.rx * 1.06, 1, q.rz * 1.06);
    water.position.set(q.x, WATER, q.z);
    water.receiveShadow = true;
    site.scene.add(water);
  }
  // lotus, in rafts away from the middle
  const r = rng(77);
  const pads: THREE.Matrix4[] = [], blooms: THREE.Matrix4[] = [];
  const q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 1500; i++) {
    const q = PONDS[i % 2], a = Math.floor(r() * 7) * 0.9 + r() * 0.5 + q.z, d = 0.62 + r() * 0.26;
    const x = q.x + Math.cos(a) * q.rx * d + (r() - 0.5) * 5, z = q.z + Math.sin(a) * q.rz * d + (r() - 0.5) * 4;
    if (pondDepth(x, z) < 0.1) continue;
    const s = 0.35 + r() * 0.4;
    pads.push(new THREE.Matrix4().compose(new THREE.Vector3(x, WATER + 0.02 + r() * 0.02, z), q4.setFromAxisAngle(up, r() * 6.3), new THREE.Vector3(s, 1, s)));
    if (r() < 0.12) blooms.push(new THREE.Matrix4().compose(new THREE.Vector3(x, WATER + 0.16, z), q4, new THREE.Vector3(1, 1, 1)));
  }
  const pad = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 11, 0.25, 5.8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4f7d3c', roughness: 0.6 }), pads.length);
  pads.forEach((e, i) => pad.setMatrixAt(i, e));
  const bloom = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.26, 7, 1, true).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: '#f0a0be', roughness: 0.6, side: THREE.DoubleSide }), blooms.length);
  blooms.forEach((e, i) => bloom.setMatrixAt(i, e));
  site.scene.add(pad, bloom);

  // a footpath each side of the road, and a white railing along the water
  const p = new Pile(m);
  for (const s of [-1, 1]) {
    p.box(m.tile, 116, 0.22, 2.6, 700, site.level - 0.1, AXIS + s * 7);
    site.floor({ x0: 642, x1: 758, z0: AXIS + s * 7 - 1.3, z1: AXIS + s * 7 + 1.3, y: site.level + 0.12 });
    const z = AXIS + s * 8.5;
    for (const [a, b] of [[646, 676], [684, 716], [724, 754]]) {
      p.box(m.white, b - a, 0.14, 0.18, (a + b) / 2, site.level + 0.92, z);
      p.box(m.white, b - a, 0.1, 0.12, (a + b) / 2, site.level + 0.5, z);
      for (let x = a; x <= b + 0.01; x += 2) p.box(m.white, 0.2, 1.1, 0.2, x, site.level, z);
      site.solid({ x0: a - 0.1, x1: b + 0.1, z0: z - 0.15, z1: z + 0.15, h: 1 });
    }
    // rest houses at the water's edge
    for (const x of [680, 720]) {
      const c = AXIS + s * 12.6;
      p.box(m.tile, 6, 0.3, 6, x, site.level - 0.1, c);
      site.floor({ x0: x - 3, x1: x + 3, z0: c - 3, z1: c + 3, y: site.level + 0.2 });
      pavilion(p, x, site.level + 0.2, c, 5.4, 5.4, 3, 3);
      p.box(m.wood, 3.4, 0.1, 0.5, x, site.level + 0.62, c + s * 1.9);
      for (const e of [-1.4, 1.4]) p.box(m.stone, 0.24, 0.42, 0.44, x + e, site.level + 0.2, c + s * 1.9);
      site.sit({ x: x + 0.5, z: c + s * 1.9, heading: s > 0 ? Math.PI : 0, y: site.level + 0.2 });
      site.glow({ x, z: c, y: site.level + 2.9, power: 0.8, color: '#ffcf8a' });
    }
    for (let x = 650; x <= 750; x += 20) site.lamp({ x, z: AXIS + s * 6.2, height: 5 });
    for (let x = 660; x <= 740; x += 20) if (x !== 680 && x !== 720) site.tree(x, AXIS + s * 10.4, 7.5);
    // shade trees on the way to the hill
    for (let x = 1538; x <= 1578; x += 13) site.tree(x, AXIS + s * 8.5, 8);
    for (let x = 1544; x <= 1584; x += 20) site.lamp({ x, z: AXIS + s * 5.6, height: 4.8 });
  }
  p.build(site.scene, { mirror: true, name: 'kanlal', reach: 600 });
  site.sign('ကန်လယ်လမ်း', 'Kan Lal Road · between the lakes', 641.5, AXIS + 8.4, -Math.PI / 2, 3.4);
}

function patheingyi(site: Site, m: Mats, minutes: { value: number }) {
  const y = site.level;
  // the square: tiled, with a painted kerb, flower beds, benches and the tower in the middle
  const s = CLOCK_SQUARE, p = new Pile(m);
  const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
  p.box(m.tile, s.x1 - s.x0, 0.2, s.z1 - s.z0, cx, y - 0.05, cz);
  site.floor({ ...s, y: y + 0.15 });
  const blooms = ['#e8b83a', '#d8406a', '#f3efe2'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const bx = cx + sx * 7.4, bz = cz + sz * 7.6;
    p.box(m.white, 3.2, 0.45, 3.2, bx, y + 0.1, bz);
    p.box(m.grass, 2.9, 0.1, 2.9, bx, y + 0.5, bz);
    for (let i = 0; i < 12; i++) p.add(blooms[(i + (sx > 0 ? 1 : 0)) % 3], new THREE.SphereGeometry(0.2, 7, 5), bx - 1.05 + (i % 4) * 0.7, y + 0.72, bz - 0.8 + Math.floor(i / 4) * 0.8);
    site.solid({ x0: bx - 1.7, x1: bx + 1.7, z0: bz - 1.7, z1: bz + 1.7, h: 0.6 });
    site.lamp({ x: cx + sx * 4.6, z: cz + sz * 8.6, height: 4.2 });
    p.box(m.wood, 0.5, 0.09, 2.2, cx + sx * 6.4, y + 0.57, cz + sz * 2.6);
    for (const e of [-0.9, 0.9]) p.box(m.stone, 0.45, 0.42, 0.18, cx + sx * 6.4, y + 0.15, cz + sz * 2.6 + e);
    site.sit({ x: cx + sx * 6.4, z: cz + sz * 2.4, heading: sx * Math.PI / 2, y: y + 0.15 });
  }
  p.build(site.scene, { name: 'clock-square', reach: 350 });
  buildClock(site, m, minutes, TOWN_CLOCK, m.white, m.gold);
  site.sign('ပုသိမ်ကြီး နာရီစင်', 'Pathein Gyi Clock Tower', TOWN_CLOCK.x + 5, s.z1 - 1, 0, 3.4, y + 0.15);

  // the town's pagoda behind a low wall, open to Clock Tower Road
  const t = TOWN_PAGODA, q = new Pile(m), H = t.half;
  q.box(m.tile, H * 2, 0.24, H * 2, t.x, y - 0.05, t.z);
  site.floor({ x0: t.x - H, x1: t.x + H, z0: t.z - H, z1: t.z + H, y: y + 0.19 });
  pagoda(q, t.x, y + 0.19, t.z, 5.2, 17, 1.5);
  site.solid({ x0: t.x - 5.3, x1: t.x + 5.3, z0: t.z - 5.3, z1: t.z + 5.3, h: 12 });
  const wall = (w: number, d: number, wx: number, wz: number) => {
    q.box(m.white, w, 1.1, d, wx, y, wz);
    q.box(m.gold, w + 0.06, 0.1, d + 0.06, wx, y + 1.08, wz);
    site.solid({ x0: wx - w / 2, x1: wx + w / 2, z0: wz - d / 2, z1: wz + d / 2, h: 1.1 });
  };
  wall(H * 2, 0.3, t.x, t.z - H); wall(H * 2, 0.3, t.x, t.z + H); wall(0.3, H * 2, t.x - H, t.z);
  for (const e of [-1, 1]) {
    wall(0.3, H - 2.2, t.x + H, t.z + e * (H + 2.2) / 2);
    q.box(m.white, 0.8, 3.4, 0.8, t.x + H, y, t.z + e * 2.4);
    site.glow({ x: t.x + 6.6, z: t.z + e * 5, y: y + 0.8, power: 0.9, color: '#ffb548' });
  }
  pyatthat(q, t.x + H, y + 3.5, t.z, 3, 7, 3);
  q.build(site.scene, { name: 'town-pagoda', reach: 900 });

  // the arch over the road where the town begins
  const g = new Pile(m);
  for (const e of [-1, 1]) {
    g.box(m.white, 1.3, 6.2, 1.3, 1369, y, AXIS + e * 7.2);
    g.box(m.gold, 1.5, 0.3, 1.5, 1369, y + 5.9, AXIS + e * 7.2);
    site.solid({ x0: 1368.3, x1: 1369.7, z0: AXIS + e * 7.2 - 0.7, z1: AXIS + e * 7.2 + 0.7, h: 6 });
  }
  g.box(m.lacquer, 1, 1.9, 15.6, 1369, y + 6.2, AXIS);
  pyatthat(g, 1369, y + 8.2, AXIS, 3, 8, 3);
  for (const e of [-1, 1]) pyatthat(g, 1369, y + 8.1, AXIS + e * 6.9, 2.4, 2.4, 3);
  g.build(site.scene, { name: 'town-arch', reach: 700 });
  for (const e of [-1, 1]) {
    const b = site.signBoard(e < 0 ? 'ပုသိမ်ကြီးမြို့မှ ကြိုဆိုပါ၏' : 'မန္တလေးသို့', e < 0 ? 'Welcome to Pathein Gyi' : 'To Mandalay', '#6b2417', '#ffe2a0', 6.4, 1.7);
    b.position.set(1369 + e * 0.53, y + 7.15, AXIS);
    b.rotation.y = e * Math.PI / 2;
    site.scene.add(b);
  }
}

/** Blue street-name plates at both ends of every road, and the way out to the hill. */
function names(site: Site, m: Mats) {
  const p = new Pile(m);
  const boards = new Map<string, THREE.Mesh>();
  const put: { x: number; z: number; my: string }[] = [];
  const lanes = new Set<string>();
  const country = COUNTRY_ROADS.filter((r) => r.w > 3 || !r.en.startsWith('Thazin') && !lanes.has(r.en) && !!lanes.add(r.en));
  for (const s of [...CITY_ROADS, ...country]) for (const line of [s.line, [...s.line].reverse()]) {
    // nine metres in (or clear of the widest crossings), on the left, facing whoever turns in
    let left = [LAKES_END, TOWN_GATE].some((x) => Math.hypot(line[0].x - x, line[0].z - AXIS) < 3) ? 27 : 9.3, i = 1;
    while (i < line.length - 1 && left > Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z)) { left -= Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z); i++; }
    const a = line[i - 1], b = line[i], L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    // on Strand Road the left may be the water's edge: the plate stands between the kerb and the promenade
    const out = s.w / 2 + 0.55;
    const x = a.x + ux * left + uz * out, z = a.z + uz * left - ux * out;
    if (put.some((q) => q.my === s.my && Math.hypot(q.x - x, q.z - z) < 34) || Math.abs(z - BRIDGE.z) < 14 && x < BRIDGE.x1 + 8) continue;
    put.push({ x, z, my: s.my });
    const y = Math.max(site.level, site.ground(x, z)), turn = Math.atan2(-ux, -uz);
    let first = boards.get(s.my);
    if (!first) boards.set(s.my, first = site.signBoard(s.my, s.en, '#1d4f9a', '#ffffff', 2.1, 0.58));
    const plate = new THREE.Mesh(first.geometry, first.material);
    plate.position.set(x, y + 2.75, z);
    plate.rotation.y = turn;
    plate.userData.reach = 110; // nobody can read it from further
    site.scene.add(plate);
    p.box(m.white, 2.16, 0.64, 0.04, x + ux * 0.04, y + 2.43, z + uz * 0.04, turn);
    p.add(m.dark, new THREE.CylinderGeometry(0.045, 0.045, 3.1, 7), x + ux * 0.09, y + 1.55, z + uz * 0.09);
    site.solid({ x0: x - 0.1, x1: x + 0.1, z0: z - 0.1, z1: z + 0.1 });
  }
  p.build(site.scene, { name: 'street-names' });
  site.sign('ပုသိမ်ကြီး · ရန်ကင်းတောင် ↑', 'Pathein Gyi · Yankin Hill ↑', 372.6, AXIS - 11.6, -Math.PI / 2, 3.4);
}

export function buildNewTown(site: Site, m: Mats, still: THREE.Material, minutes: { value: number }) {
  markets(site, m);
  ponds(site, m, still);
  patheingyi(site, m, minutes);
  names(site, m);
}
