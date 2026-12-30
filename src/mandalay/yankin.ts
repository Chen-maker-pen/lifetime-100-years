import * as THREE from 'three';
import { AXIS, YANKIN, YANKIN_FOOT, YANKIN_RECT, YANKIN_ROAD, YANKIN_ROAD_WIDTH, YANKIN_STAIR, YANKIN_SUMMIT, YANKIN_TOP, yankinHeight, yankinStair } from './east';
import { kerbStones, slopes } from './hill';
import { chinthe, pagoda, pavilion, Pile, pyatthat, type Mats } from './kit';
import type { Site } from './index';

// Yankin Hill, at the end of the straight road east: a covered stairway up
// from the west, a road for cars round the far side, pagodas along the top,
// the golden fish that people pour water over when they pray for rain, and
// the deer that wander up to be fed.

function stairway(site: Site, m: Mats) {
  const { z, x0, x1, width } = YANKIN_STAIR;
  const y = site.level, L = x1 - x0;
  const n = Math.round(YANKIN.height / 0.165);
  const m4 = new THREE.Matrix4();
  const step = new THREE.BoxGeometry(L / n + 0.12, 0.5, width);
  for (let part = 0; part < 3; part++) {
    const a = Math.floor(n * part / 3), b = Math.floor(n * (part + 1) / 3);
    const mesh = new THREE.InstancedMesh(step, m.tile, b - a);
    for (let i = a; i < b; i++) mesh.setMatrixAt(i - a, m4.makeTranslation(x0 + (i + 0.5) / n * L, y + (i + 0.5) / n * YANKIN.height - 0.22, z));
    mesh.receiveShadow = true;
    site.scene.add(mesh);
  }
  // low walls, posts and a red roof, in bays; every sixth is a resting place under tiers
  const p = new Pile(m);
  const bay = 4.2, bays = Math.floor((L - 6) / bay);
  for (let i = 0; i < bays; i++) {
    const xa = x0 + 4 + i * bay, xb = xa + bay;
    const a = yankinStair(xa)!, b = yankinStair(xb)!;
    const tilt = Math.atan2(b - a, bay), run = Math.hypot(b - a, bay) + 0.12, mid = y + (a + b) / 2, cx = (xa + xb) / 2;
    for (const s of [-1, 1]) {
      const wz = z + s * (width / 2 + 0.16);
      p.add(m.white, new THREE.BoxGeometry(run, 0.9, 0.26).rotateZ(tilt), cx, mid + 0.5, wz);
      p.box(m.white, 0.3, 3.3, 0.3, xa, y + a, wz);
      p.box(m.gold, 0.36, 0.14, 0.36, xa, y + a + 2.9, wz);
      site.solid({ x0: xa, x1: xb, z0: wz - 0.14, z1: wz + 0.14 });
      const roof = new THREE.PlaneGeometry(run + 0.5, 3.1).rotateX(-Math.PI / 2 + s * 0.36).rotateZ(tilt);
      p.add(m.tin, roof, cx, mid + 3.75, z + s * 1.4);
    }
    p.add(m.gold, new THREE.BoxGeometry(run, 0.16, 0.2).rotateZ(tilt), cx, mid + 4.3, z);
    if (i % 6 === 5) pyatthat(p, cx, mid + 4.5, z, 5.4, 6.2, 3);
    if (i % 3 === 0) site.glow({ x: cx, z, y: mid + 3, power: 0.55, color: '#ffd9a0' });
  }
  p.build(site.scene, { mirror: false, name: 'yankin-stairs' });

  // the foot: a tiled court, two lions looking back down the road, and a gate
  const q = new Pile(m);
  q.box(m.tile, 13, 0.16, 17, x0 - 5.6, y - 0.05, z);
  for (const s of [-1, 1]) {
    chinthe(q, x0 - 2.4, y + 0.1, z + s * 6, 7.5, Math.PI / 2);
    site.solid({ x0: x0 - 5.4, x1: x0 + 0.6, z0: z + s * 6 - 2.1, z1: z + s * 6 + 2.1, h: 7 });
    q.box(m.white, 0.9, 4.6, 0.9, x0 + 2.2, y + 0.3, z + s * 3.1);
    site.solid({ x0: x0 + 1.7, x1: x0 + 2.7, z0: z + s * 3.1 - 0.5, z1: z + s * 3.1 + 0.5, h: 4 });
    site.lamp({ x: x0 - 10.6, z: z + s * 8, height: 4 });
  }
  pyatthat(q, x0 + 2.2, y + 4.9, z, 4.4, 9, 4);
  q.build(site.scene, { name: 'yankin-gate' });
  site.sign('ရန်ကင်းတောင်တော် စောင်းတန်း', 'Yankin Hill · covered stairway', x0 - 10.6, z - 10.6, -Math.PI / 2, 3.6);
  site.sign('ရန်ကင်းတောင် ကားလမ်း →', 'Yankin Hill road for cars →', YANKIN_FOOT.x - 9, z + 7.4, -Math.PI / 2, 3.4);
}

function summit(site: Site, m: Mats) {
  const { x, z, half, rise } = YANKIN_SUMMIT;
  const y = site.level + YANKIN.height, top = y + rise;
  const p = new Pile(m);
  // the way from the head of the stairs, and the car park beside it
  p.box(m.tile, x - half - YANKIN_STAIR.x1 + 1, 0.16, 5, (x - half + YANKIN_STAIR.x1) / 2, y - 0.06, z);
  p.add(m.stone, new THREE.CylinderGeometry(8.4, 8.4, 0.3, 28), YANKIN_TOP.x, y - 0.06, YANKIN_TOP.z);
  p.box(m.white, half * 2, rise + 1.5, half * 2, x, y - 1.5, z);
  p.box(m.tile, half * 2 + 0.3, 0.08, half * 2 + 0.3, x, top - 0.06, z);
  site.floor({ x0: x - half, x1: x + half, z0: z - half, z1: z + half, y: top });
  const door = 3;
  for (let i = 0; i < 5; i++) {
    const h = rise * (5 - i) / 5 - 0.05;
    p.box(m.tile, 0.42, h, door * 2, x - half - 0.2 - i * 0.42, y, z);
    site.floor({ x0: x - half - (i + 1) * 0.42, x1: x - half - i * 0.42, z0: z - door, z1: z + door, y: y + h });
  }
  const rail = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az), along = Math.abs(bx - ax) > 0.1;
    p.box(m.white, along ? L : 0.2, 0.16, along ? 0.2 : L, (ax + bx) / 2, top + 0.84, (az + bz) / 2);
    for (let s = 0; s <= L; s += 1) p.box(m.white, 0.14, 0.86, 0.14, ax + (bx - ax) * s / L, top, az + (bz - az) * s / L);
    site.solid({ x0: Math.min(ax, bx) - 0.2, x1: Math.max(ax, bx) + 0.2, z0: Math.min(az, bz) - 0.2, z1: Math.max(az, bz) + 0.2, h: 1 });
  };
  const e = half - 0.35;
  rail(x - e, z - e, x + e, z - e); rail(x + e, z - e, x + e, z + e); rail(x - e, z + e, x + e, z + e);
  rail(x - e, z - e, x - e, z - door); rail(x - e, z + door, x - e, z + e);
  pagoda(p, x + 1.5, top, z, 5.4, 19, 1.5);
  site.solid({ x0: x - 4, x1: x + 7, z0: z - 5.5, z1: z + 5.5, h: 12 });
  // small pagodas and shrines round it
  for (const [dx, dz] of [[-7.6, -8], [-7.6, 8], [9, -8.6], [9, 8.6]]) {
    pagoda(p, x + dx, top, z + dz, 1.5, 5.4, 1);
    site.solid({ x0: x + dx - 1.6, x1: x + dx + 1.6, z0: z + dz - 1.6, z1: z + dz + 1.6, h: 5 });
    site.glow({ x: x + dx, z: z + dz * 0.7, y: top + 0.7, power: 0.9, color: '#ffb548' });
  }
  // rest pavilions either side of the approach, looking back over the town
  for (const s of [-1, 1]) {
    const px = 1707.5, pz = z + s * 7.2;
    p.box(m.tile, 6, 0.24, 5.4, px, y - 0.08, pz);
    site.floor({ x0: px - 3, x1: px + 3, z0: pz - 2.7, z1: pz + 2.7, y: y + 0.16 });
    pavilion(p, px, y + 0.16, pz, 5.4, 4.8, 3, 3);
    p.box(m.wood, 0.5, 0.1, 3.2, px - 1.9, y + 0.58, pz);
    for (const k of [-1.3, 1.3]) p.box(m.stone, 0.42, 0.42, 0.22, px - 1.9, y + 0.16, pz + k);
    site.sit({ x: px - 1.9, z: pz + 0.5, heading: Math.PI / 2, y: y + 0.16 });
    site.glow({ x: px, z: pz, y: y + 2.9, power: 0.9, color: '#ffcf8a' });
    site.lamp({ x: 1718, z: z + s * 3.6, height: 3.8 });
  }

  // the golden fish, two of them in a tiled basin
  {
    const bx = 1720, bz = z + 11;
    p.box(m.white, 7, 0.7, 4.6, bx, y - 0.05, bz);
    p.box(m.green, 6.4, 0.04, 4, bx, y + 0.64, bz);
    site.solid({ x0: bx - 3.6, x1: bx + 3.6, z0: bz - 2.4, z1: bz + 2.4, h: 1.6 });
    for (const s of [-1, 1]) {
      const at = (g: THREE.BufferGeometry, dx: number, dy: number, dz: number, mat: THREE.Material = m.gold) => p.add(mat, g, bx + dx * s, y + 0.7 + dy, bz + s * 0.9 + dz);
      at(new THREE.SphereGeometry(0.62, 16, 10).scale(1.9, 0.95, 0.72), 0.1, 0.62, 0);
      for (let k = 0; k < 4; k++) at(new THREE.TorusGeometry(0.5 - k * 0.06, 0.035, 5, 16).rotateY(Math.PI / 2).scale(1, 1.05, 0.8), 0.45 - k * 0.36, 0.62, 0);
      at(new THREE.ConeGeometry(0.62, 0.95, 4).scale(1, 1, 0.22).rotateZ(s * -Math.PI / 2), -1.5, 0.75, 0);
      at(new THREE.ConeGeometry(0.4, 0.8, 4).scale(1, 1, 0.2), -0.1, 1.35, 0);
      for (const e2 of [-1, 1]) at(new THREE.SphereGeometry(0.09, 8, 6), 0.95, 0.78, e2 * 0.33, m.dark);
    }
    site.sign('ငါးရွှေရုပ် · ရေသွန်းလောင်းရာ', 'The golden fish · pour water for rain', bx - 5.4, bz + 0.4, -Math.PI / 2, 3, y);
  }
  p.build(site.scene, { name: 'yankin-top' });
  site.sign('ရန်ကင်းတောင်တော်', 'Yankin Hill', x - half - 2.6, z - 5.6, -Math.PI / 2, 3.2, y);
}

/** Tame deer that wait about for something to eat. */
function deer(site: Site) {
  const hide = new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.95 });
  const pale = new THREE.MeshStandardMaterial({ color: '#d8c4a4', roughness: 0.95 });
  const horn = new THREE.MeshStandardMaterial({ color: '#4a3826', roughness: 0.8 });
  const herd: [number, number, number, boolean, boolean][] = [
    [1711, AXIS - 13, 0.6, true, false], [1706, AXIS + 13.4, 2.2, false, true], [1712, AXIS + 16.6, -0.8, true, true], [1700.5, AXIS - 9.6, 1.9, false, false], [1726, AXIS + 19, 3, false, true],
  ];
  const heads: { g: THREE.Group; k: number; low: boolean }[] = [];
  for (const [x, z, turn, stag, low] of herd) {
    const s = stag ? 1 : 0.86;
    const g = new THREE.Group();
    const part = (m: THREE.Material, geo: THREE.BufferGeometry, to: THREE.Object3D = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; to.add(o); };
    part(hide, new THREE.CapsuleGeometry(0.25, 0.72, 5, 12).rotateX(Math.PI / 2).scale(0.9, 1.1, 1).translate(0, 0.92, 0));
    part(pale, new THREE.SphereGeometry(0.17, 8, 6).translate(0, 0.98, 0.56));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(hide, new THREE.CylinderGeometry(0.06, 0.035, 0.8, 6).translate(sx * 0.15, 0.4, sz * 0.4));
    const head = new THREE.Group();
    head.position.set(0, 1.05, -0.5);
    part(hide, new THREE.CylinderGeometry(0.1, 0.16, 0.62, 8).rotateX(-0.55).translate(0, 0.26, -0.14), head);
    part(hide, new THREE.SphereGeometry(0.14, 10, 8).scale(0.85, 0.9, 1.7).translate(0, 0.56, -0.42), head);
    part(horn, new THREE.SphereGeometry(0.05, 6, 5).translate(0, 0.52, -0.66), head);
    for (const sx of [-1, 1]) {
      part(pale, new THREE.ConeGeometry(0.06, 0.2, 6).rotateZ(-sx * 1.1).translate(sx * 0.18, 0.66, -0.28), head);
      if (stag) {
        part(horn, new THREE.CylinderGeometry(0.018, 0.028, 0.62, 5).rotateZ(-sx * 0.45).translate(sx * 0.2, 0.96, -0.28), head);
        part(horn, new THREE.CylinderGeometry(0.012, 0.02, 0.3, 5).rotateX(-0.8).translate(sx * 0.2, 0.92, -0.4), head);
        part(horn, new THREE.CylinderGeometry(0.012, 0.018, 0.28, 5).rotateX(0.7).translate(sx * 0.3, 1.16, -0.2), head);
      }
    }
    g.add(head);
    g.position.set(x, site.level + yankinHeight(x, z), z);
    g.rotation.y = turn;
    g.scale.setScalar(s);
    site.scene.add(g);
    heads.push({ g: head, k: x, low });
    site.solid({ x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45 });
  }
  site.tick({ x: 1712, z: AXIS }, 60, (_dt, t) => {
    for (const h of heads) {
      const down = h.low ? Math.max(0, Math.sin(t * 0.35 + h.k)) : 0;
      h.g.rotation.set(-down * 1.7 + Math.sin(t * 0.8 + h.k) * 0.05, Math.sin(t * 0.4 + h.k * 2) * 0.35 * (1 - down), 0);
    }
  });
}

export function buildYankin(site: Site, m: Mats) {
  slopes(site, YANKIN_RECT);
  const p = new Pile(m);
  kerbStones(site, p, YANKIN_ROAD, YANKIN_ROAD_WIDTH);
  p.build(site.scene, { name: 'yankin-road', reach: 500 });
  stairway(site, m);
  summit(site, m);
  deer(site);
}
