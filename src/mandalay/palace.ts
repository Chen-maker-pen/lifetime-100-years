import * as THREE from 'three';
import { MIRRORED, Pile, pyatthat, type Mats } from './kit';
import { CAUSEWAY, inGarden, MOAT, PALACE, WATER, type P2 } from './places';
import type { Site } from './index';

// Mandalay Palace: the moat with its stone banks and promenade, the red-brick
// wall with a tiered tower over every gate and bastion, and the halls inside
// under the seven roofs of the great spire.

const WALL = 6.8;
/** Half the width of the way through a gate. */
const WAY = 3;

export function buildPalace(site: Site, m: Mats, still: THREE.Material) {
  const { x: X, z: Z, half } = PALACE;
  const { inner, outer } = MOAT;
  const y = site.level;
  const group = new THREE.Group();
  group.name = 'palace';
  group.position.set(X, y, Z);
  site.scene.add(group);

  // ----- The water: a ring, drawn once
  {
    const ring = new THREE.Shape([[-outer, -outer], [outer, -outer], [outer, outer], [-outer, outer]].map(([a, b]) => new THREE.Vector2(a, b)));
    ring.holes.push(new THREE.Path([[-inner, -inner], [-inner, inner], [inner, inner], [inner, -inner]].map(([a, b]) => new THREE.Vector2(a, b))));
    const g = new THREE.ShapeGeometry(ring).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 400, uv.getY(i) / 13);
    const water = new THREE.Mesh(g, still);
    water.position.y = WATER - y;
    water.receiveShadow = true;
    group.add(water);
  }

  // ----- One side of the square, facing +z; the other three are turned round from it
  const towers: { x: number; z: number; r: number }[] = [];
  for (let side = 0; side < 4; side++) {
    const g = new THREE.Group();
    g.rotation.y = side * Math.PI / 2;
    group.add(g);
    /** Solid ground plan, turned with the side. */
    const solid = (x0: number, x1: number, z0: number, z1: number, h: number) => {
      const c = [[x0, z0], [x1, z1]].map(([a, b]) => side === 0 ? [a, b] : side === 1 ? [b, -a] : side === 2 ? [-a, -b] : [-b, a]);
      site.solid({ x0: X + Math.min(c[0][0], c[1][0]), x1: X + Math.max(c[0][0], c[1][0]), z0: Z + Math.min(c[0][1], c[1][1]), z1: Z + Math.max(c[0][1], c[1][1]), h });
    };
    const at = (a: number, b: number): P2 => { const q = side === 0 ? [a, b] : side === 1 ? [b, -a] : side === 2 ? [-a, -b] : [-b, a]; return { x: X + q[0], z: Z + q[1] }; };

    // what stands above the banks shows in the water
    const p = new Pile(m);
    const gateHalf = 7;
    for (const s of [-1, 1]) {
      const L = half - gateHalf;
      p.box(m.brick, L, WALL, 2, s * (gateHalf + L / 2), 0, half);
      p.box(m.stone, L, 0.5, 2.5, s * (gateHalf + L / 2), 0, half);
      solid(s > 0 ? gateHalf : -half, s > 0 ? half : -gateHalf, half - 1.3, half + 1.3, WALL);
      for (let a = gateHalf + 1.4; a < half - 1; a += 2.35) p.box(m.brick, 1.35, 1.15, 0.8, s * a, WALL, half + 0.6);
    }
    // the main gate: two brick shoulders, a lintel, and five roofs on top
    for (const s of [-1, 1]) {
      p.box(m.brick, gateHalf - WAY, WALL + 1.2, 9, s * (WAY + (gateHalf - WAY) / 2), 0, half + 0.5);
      solid(s > 0 ? WAY : -gateHalf, s > 0 ? gateHalf : -WAY, half - 4, half + 5, WALL + 1);
      p.box(m.white, 0.5, 4.6, 9.3, s * (WAY + 0.2), 0, half + 0.5);
      // the red doors stand open
      p.box(m.lacquer, 0.16, 4.3, 2.7, s * (WAY - 0.12), 0, half - 5.3);
      for (const k of [0.8, 2.1, 3.4]) p.box(m.gold, 0.2, 0.16, 2.7, s * (WAY - 0.12), k, half - 5.3);
    }
    p.box(m.brick, WAY * 2 + 0.6, WALL + 1.2 - 4.6, 9, 0, 4.6, half + 0.5);
    p.box(m.gold, WAY * 2 + 1.6, 0.3, 9.4, 0, 4.6, half + 0.5);
    for (const [px, pz] of [[-6, -3.2], [6, -3.2], [-6, 4.2], [6, 4.2], [-2, 4.2], [2, 4.2], [-2, -3.2], [2, -3.2]]) p.box(m.lacquer, 0.4, 2.6, 0.4, px, WALL + 1.2, half + pz);
    pyatthat(p, 0, WALL + 3.8, half + 0.5, 15.5, 10.5, 5, m.teak);
    towers.push({ ...at(0, half + 6), r: 1 });
    // bastions, with a smaller tower on each, and one on the corner this side begins with
    for (const a of [-half / 2 - 2, half / 2 + 2, half]) {
      const corner = a === half;
      p.box(m.brick, 7, WALL + 0.5, 6.4, a, 0, half + 1.1);
      solid(a - 3.5, a + 3.5, half - 2.1, half + 4.3, WALL + 0.5);
      for (const px of [-2.4, 2.4]) for (const pz of [-1.6, 3.4]) p.box(m.lacquer, 0.26, 1.9, 0.26, a + px, WALL + 0.5, half + pz);
      pyatthat(p, a, WALL + 2.4, half + 0.9, corner ? 7.6 : 6.6, corner ? 7.6 : 6.6, corner ? 5 : 3, m.teak);
      towers.push({ ...at(a, half + 5.4), r: 0.8 });
    }
    // parapets of the causeway
    for (const s of [-1, 1]) {
      p.box(m.white, 0.35, 0.9, MOAT.outer - half - 5, s * (CAUSEWAY + 0.1), 0.1, (half + 5 + outer) / 2);
      for (let b = half + 6; b <= outer; b += 5) { p.box(m.white, 0.55, 1.2, 0.55, s * (CAUSEWAY + 0.1), 0.1, b); p.add(m.gold, new THREE.SphereGeometry(0.2, 8, 6), s * (CAUSEWAY + 0.1), 1.5, b); }
    }
    p.build(g, { mirror: true });

    // banks, promenade and the road over the water
    const q = new Pile(m);
    const deep = -3;
    // the banks stand waist high along the water, and stop either side of the causeway to let traffic in
    const gap = CAUSEWAY + 0.35;
    for (const [r, face] of [[inner, 0.5], [outer, -0.5]]) {
      const foot = deep - 0.06 + (face > 0 ? 0 : 0.08), L = r + 0.5 - gap;
      for (const s of [-1, 1]) q.box(m.stone, L, 1.24 - deep, 0.5, s * (gap + L / 2), foot, r + face * -0.5);
      q.box(m.stone, gap * 2, -foot, 0.5, 0, foot, r + face * -0.5);
    }
    const berm = MOAT.inner - half;
    q.box(m.grass, inner * 2, 0.1, berm, 0, -0.04, half + berm / 2);
    const wide = 6.6;
    for (const s of [-1, 1]) q.box(m.tile, outer + wide - 5.2, 0.24, wide, s * (5.2 + (outer + wide - 5.2) / 2), -0.12, outer + wide / 2);
    // a low white railing with posts along the edge of the water
    for (const s of [-1, 1]) {
      const L = outer - 5.5;
      for (const h of [0.42, 0.78]) q.box(m.white, L, 0.07, 0.07, s * (5.5 + L / 2), h, outer + 0.35);
      for (let a = 5.5; a <= outer; a += 3.4) q.box(m.white, 0.22, 0.95, 0.22, s * a, 0.1, outer + 0.35);
      solid(s > 0 ? 5.5 : -outer, s > 0 ? outer : -5.5, outer + 0.2, outer + 0.5, 0.9);
      // benches looking over the water
      for (let a = 20; a < outer - 6; a += 24) {
        q.box(m.wood, 2, 0.08, 0.5, s * a, 0.52, outer + 2);
        q.box(m.wood, 2, 0.4, 0.07, s * a, 0.72, outer + 2.25);
        for (const k of [-0.8, 0.8]) q.box(m.stone, 0.14, 0.42, 0.45, s * a + k, 0.1, outer + 2);
        site.sit({ ...at(s * a + 0.5, outer + 1.9), heading: side * Math.PI / 2, y: y + 0.12 });
      }
    }
    q.box(m.tile, CAUSEWAY * 2 - 0.2, 0.1, outer - half + 6, 0, 0.05, (half + outer) / 2 - 1.5);
    q.box(m.stone, CAUSEWAY * 2 + 0.4, 1.4, outer - half + 1, 0, -1.28, (half + outer) / 2 + 0.5);
    for (let b = inner + 3; b < outer; b += 5) q.add(m.dark, new THREE.CylinderGeometry(1.1, 1.1, CAUSEWAY * 2 + 0.6, 12).rotateZ(Math.PI / 2), 0, -1.35, b);
    q.build(g, { mirror: false });
    // lamps on the promenade and up the causeway
    for (let a = 12; a < outer; a += 20) for (const s of [-1, 1]) site.lamp({ ...at(s * a, outer + 5.6), height: 4.2 });
    // floodlights at the foot of the wall
    for (let a = -72; a <= 72; a += 18) if (Math.abs(a) > 5) site.glow({ ...at(a, half + 3), y: y + 0.6, power: 0.5, color: '#ffa03a' });
    for (const s of [-1, 1]) site.glow({ ...at(s * 5, half + 6), y: y + 1.2, power: 1, color: '#ffb050' });
  }

  // ----- Inside: raised halls in the old order, the audience hall and its spire to the front
  {
    const p = new Pile(m);
    const block = (dx: number, dz: number, w: number, d: number, h: number) => site.solid({ x0: X + dx - w / 2, x1: X + dx + w / 2, z0: Z + dz - d / 2, z1: Z + dz + d / 2, h });
    // the platform all the halls share
    p.box(m.white, 70, 1, 100, 0, 0, 0);
    p.box(m.tile, 69, 0.06, 99, 0, 1, 0);
    site.floor({ x0: X - 35, x1: X + 35, z0: Z - 50, z1: Z + 50, y: y + 1.06 });
    for (let i = 0; i < 4; i++) p.box(m.stone, 16, 0.25 * (4 - i), 0.45, 0, 0, 50.2 + i * 0.42);
    for (const s of [-1, 1]) for (let a = 9; a < 34; a += 3) { p.box(m.lacquer, 0.2, 0.8, 0.2, s * a, 1.06, 49.6); p.box(m.lacquer, 3, 0.1, 0.1, s * (a + 1.4), 1.72, 49.6); }

    // the audience hall: open columns, the Lion Throne at the back, seven roofs over it
    const hall = (dx: number, dz: number, w: number, d: number, h: number) => {
      const nx = Math.max(2, Math.round(w / 4.4)), nz = Math.max(2, Math.round(d / 4.4));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        if (i > 1 && i < nx - 1 && j > 0 && j < nz) continue;
        if (i === nx / 2 && j === nz) continue; // the way in
        const px = dx + (i / nx - 0.5) * (w - 1), pz = dz + (j / nz - 0.5) * (d - 1);
        p.add(m.lacquer, new THREE.CylinderGeometry(0.26, 0.3, h * 0.35, 10), px, 1.06 + h * 0.175, pz);
        p.add(m.gold, new THREE.CylinderGeometry(0.24, 0.26, h * 0.65, 10), px, 1.06 + h * 0.675, pz);
        block(px - 0, pz, 0.6, 0.6, h);
      }
    };
    hall(0, 34, 34, 22, 6);
    p.hip(m.red, 39, 27, 30, 17, 3.2, 0, 7, 34);
    p.box(m.gold, 39.4, 0.3, 27.4, 0, 6.8, 34);
    p.box(m.lacquer, 29, 1.4, 16, 0, 10, 34);
    p.hip(m.red, 31.5, 18.5, 20, 9, 2.8, 0, 11.4, 34);
    p.box(m.gold, 31.8, 0.24, 18.8, 0, 11.3, 34);
    p.box(m.lacquer, 13, 1.6, 9, 0, 14, 34);
    pyatthat(p, 0, 15.6, 34, 15, 11.5, 7);
    // the throne
    p.box(m.gold, 6, 1.2, 3.4, 0, 1.06, 26);
    p.box(m.gold, 4.6, 0.8, 2.6, 0, 2.26, 26);
    p.box(m.lacquer, 7.2, 4.6, 0.4, 0, 1.06, 23.8);
    for (const s of [-1, 1]) { p.box(m.gold, 0.6, 5.2, 0.7, s * 3.7, 1.06, 24); p.add(m.gold, new THREE.ConeGeometry(0.5, 2, 6), s * 3.7, 7.2, 24); }
    block(0, 25.4, 8, 4.4, 5);

    // closed halls behind: red walls, gilded doors, two or three roofs
    const shut = (dx: number, dz: number, w: number, d: number, tiers: number, spire = false) => {
      p.box(m.lacquer, w - 2.4, 4.2, d - 2.4, dx, 1.06, dz);
      block(dx, dz, w - 2.2, d - 2.2, 6);
      for (let k = -w / 2 + 2.4; k <= w / 2 - 2.2; k += 3) for (const s of [-1, 1]) {
        p.box(m.gold, 1.5, 3, 0.16, dx + k, 1.06, dz + s * (d / 2 - 1.18));
        p.box(m.dark, 1.1, 2.6, 0.2, dx + k, 1.06, dz + s * (d / 2 - 1.18));
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(m.gold, 0.36, 4.2, 0.36, dx + sx * (w / 2 - 0.4), 1.06, dz + sz * (d / 2 - 0.4));
      if (spire) { pyatthat(p, dx, 5.4, dz, w + 1, d + 1, tiers); return; }
      let h = 5.4, a = w + 1.2, b = d + 1.2;
      for (let i = 0; i < tiers; i++) {
        p.box(m.gold, a + 0.2, 0.2, b + 0.2, dx, h - 0.1, dz);
        const last = i === tiers - 1;
        const cut = Math.min(a, b) * (last ? 0.98 : 0.42);
        p.hip(m.red, a, b, Math.max(0.3, a - cut), Math.max(0.3, b - cut), cut * 0.36, dx, h, dz);
        h += cut * 0.36;
        a -= cut; b -= cut;
        if (!last) { p.box(m.lacquer, a, 0.9, b, dx, h, dz); h += 0.9; a += 1.6; b += 1.6; }
        else for (const s of [-1, 1]) p.add(m.gold, new THREE.ConeGeometry(0.24, 1.6, 5), dx + (a > b ? s * a / 2 : 0), h + 0.6, dz + (a > b ? 0 : s * b / 2));
      }
    };
    shut(0, 13, 18, 11, 3);
    shut(0, -2, 14, 12, 4, true);
    shut(0, -18, 20, 11, 2);
    shut(0, -36, 26, 14, 3);
    for (const s of [-1, 1]) {
      shut(s * 24, 12, 13, 10, 2);
      shut(s * 24, -2, 12, 10, 2);
      shut(s * 24, -16, 13, 10, 2);
      shut(s * 26, -31, 11, 9, 2);
      shut(s * 26, -43, 11, 8, 2);
    }
    // the lookout tower: white, round, with a stair winding up the outside
    {
      const tx = -47, tz = 38;
      p.add(m.lacquer, new THREE.CylinderGeometry(2.6, 3.1, 17, 20), tx, 8.5, tz);
      const n = 64;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 5;
        const h = 0.3 + i / n * 16;
        p.box(m.white, 1.5, 0.24, 1.05, tx + Math.cos(a) * 3.6, h, tz + Math.sin(a) * 3.6, -a);
        if (i % 2 === 0) p.box(m.white, 0.12, 1, 0.12, tx + Math.cos(a) * 4.25, h, tz + Math.sin(a) * 4.25);
      }
      p.add(m.white, new THREE.CylinderGeometry(4.4, 4.2, 0.4, 20), tx, 17.1, tz);
      for (let i = 0; i < 8; i++) p.box(m.gold, 0.22, 2.6, 0.22, tx + Math.cos(i / 8 * 6.283) * 3, 17.3, tz + Math.sin(i / 8 * 6.283) * 3);
      pyatthat(p, tx, 19.9, tz, 7.4, 7.4, 5);
      site.solid({ x0: X + tx - 4.2, x1: X + tx + 4.2, z0: Z + tz - 4.2, z1: Z + tz + 4.2, h: 17 });
    }
    // paved ways from the gates
    for (const [w, d, dx, dz] of [[9, half - 51, 0, (half + 51) / 2], [9, half - 50, 0, -(half + 50) / 2], [half - 35, 9, (half + 35) / 2, 0], [half - 35, 9, -(half + 35) / 2, 0]]) p.box(m.tile, w, 0.1, d, dx, -0.04, dz);
    const parts = p.build(group, { name: 'palace-halls' });
    for (const o of parts) o.layers.enable(MIRRORED);
    for (const k of [56, 74, 81]) for (const s of [-1, 1]) site.lamp({ x: X + s * 6, z: Z + k, height: 3.6 });
    for (const [dx, dz] of [[-14, 47], [14, 47], [-30, 20], [30, 20], [0, 5]]) site.glow({ x: X + dx, z: Z + dz, y: y + 3, power: 0.9, color: '#ffb050' });
  }
  site.sign('မန္တလေး နန်းတော်', 'Mandalay Royal Palace', X + 8.6, Z + outer + 2, 0, 3.4);

  // ----- Shade: old rain trees along the promenade, orchards inside the wall
  const e = outer + 4.4;
  for (let a = -outer + 8; a < outer; a += 17) for (let side = 0; side < 4; side++) {
    if (Math.abs(a) < 26 && side === 0) continue;
    const q = side === 0 ? [a, e] : side === 1 ? [e, a] : side === 2 ? [a, -e] : [-e, a];
    if (Math.abs(a) < 10) continue;
    site.tree(X + q[0], Z + q[1], 9 + ((a * 7 + side * 3) % 4 + 4) % 4);
  }
  for (let i = 0; i < 60; i++) {
    const a = i * 2.39996, r = Math.sqrt(i / 60) * 104;
    const px = X + Math.cos(a) * r, pz = Z + Math.sin(a) * r;
    if (inGarden(px, pz, 3) && !(Math.abs(px - X + 47) < 8 && Math.abs(pz - Z - 38) < 8)) site.tree(px, pz, 7 + (i % 5));
  }
}
