import * as THREE from 'three';
import { pavilion, Pile, type Mats } from './kit';
import { AXIS, MARKETS } from './east';
import { HALFWAY, HIGHWAY_LINE, HIGHWAY_WIDTH, PROMENADES, RING_NORTH, RING_SOUTH, RING_WIDTH, STRAND_LINK, STRAND_SOUTH, strandAt, SUNSET, SUNSET_AT } from './riverside';
import type { Site } from './index';
import type { P2 } from './places';

// Strand Road's promenade, with the terrace over the water where people come
// for the sunset; and what stands beside the road to Pathein Gyi. The roads
// themselves are drawn with all the others (hill.ts).

/** A point beside Strand Road at z: `off` metres towards the river (or, below 0, inland). */
function beside(z: number, off: number) {
  const a = strandAt(z - 1), b = strandAt(z + 1), p = strandAt(z);
  const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
  return { x: p.x - tz * off, z: p.z + tx * off, turn: Math.atan2(tx, tz) };
}

function promenade(site: Site, m: Mats) {
  const y = site.level;
  const pos: number[] = [], uv: number[] = [];
  PROMENADES.forEach(([from, to], part) => {
    const p = new Pile(m);
    const n = Math.round((to - from) / 4), step = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const z = from + (i + 0.5) * step;
      const c = beside(z, 6.1);
      p.box(m.tile, 2.7, 0.22, step + 0.12, c.x, y - 0.1, c.z, c.turn);
      site.floor({ x0: c.x - 1.4, x1: c.x + 1.4, z0: c.z - step / 2, z1: c.z + step / 2, y: y + 0.12 });
      // a white railing on the river side
      const r = beside(z, 7.6);
      p.box(m.white, 0.16, 0.12, step + 0.06, r.x, y + 0.93, r.z, r.turn);
      p.box(m.white, 0.1, 0.08, step + 0.06, r.x, y + 0.52, r.z, r.turn);
      for (const k of [-0.25, 0.25]) { const q = beside(z + k * step, 7.6); p.box(m.white, 0.18, 1.1, 0.18, q.x, y, q.z, q.turn); }
      site.solid({ x0: r.x - 0.22, x1: r.x + 0.22, z0: r.z - step / 2, z1: r.z + step / 2, h: 1 });
      // the embankment: stone laid down the bank into the water
      const a = z - step / 2, b = z + step / 2;
      const down = [7.7, 8.9, 10.1, 11.3, 12.6, 14];
      const at = (zz: number, k: number) => {
        const q = beside(zz, down[k]);
        return [q.x, k ? Math.max(site.ground(q.x, q.z), -1.4) + 0.24 : y + 0.08, q.z];
      };
      for (let k = 0; k < down.length - 1; k++) {
        const A = at(a, k), B = at(b, k), C = at(b, k + 1), D = at(a, k + 1);
        for (const [v, s, t] of [[A, a, k], [D, a, k + 1], [C, b, k + 1], [A, a, k], [C, b, k + 1], [B, b, k]] as [number[], number, number][]) { pos.push(...v); uv.push(s, t * 1.3); }
      }
    }
    // benches that look across the water, some of them taken
    for (let z = from + 20, i = part; z < to - 12; z += 34, i++) {
      const c = beside(z, 5.4);
      p.box(m.wood, 0.5, 0.09, 2.2, c.x, y + 0.54, c.z, c.turn);
      p.box(m.wood, 0.08, 0.4, 2.2, beside(z, 5.14).x, y + 0.72, c.z, c.turn);
      for (const e of [-0.85, 0.85]) p.box(m.stone, 0.45, 0.42, 0.18, c.x, y + 0.12, c.z + e, c.turn);
      if (i % 3) site.sit({ x: c.x, z: c.z + 0.45, heading: Math.PI / 2 + c.turn, y: y + 0.12 });
      if (i % 3 === 2) site.sit({ x: c.x, z: c.z - 0.45, heading: Math.PI / 2 + c.turn, y: y + 0.12 });
    }
    // lamps and shade on the land side, so nothing stands before the view
    for (let z = from + 8; z < to - 4; z += 30) { const l = beside(z, -5.2); site.lamp({ x: l.x, z: l.z, height: 5.2 }); }
    for (let z = from + 22; z < to - 4; z += 30) {
      const t = beside(z, -7);
      if (!MARKETS.some((k) => Math.abs(t.x - k.x) < k.hx + 3 && Math.abs(t.z - k.z) < k.hz + 3) && Math.abs(z - SUNSET_AT.z) > 24 && Math.abs(z - STRAND_LINK.z) > 9 && (z < -26 || z > 30)) site.tree(t.x, t.z, 7 + (Math.abs(z * 7) % 3));
    }
    p.build(site.scene, { name: `strand-${part}`, reach: 700 });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const bank = new THREE.Mesh(g, m.stone);
  bank.receiveShadow = true;
  bank.name = 'embankment';
  site.scene.add(bank);
}

/** The Sunset Terrace, built out over the river. */
function terrace(site: Site, m: Mats) {
  const y = site.level, { x0, x1, z0, z1 } = SUNSET;
  const p = new Pile(m), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  p.box(m.stone, W, 4.4, D, cx, y - 4.35, cz);
  p.box(m.tile, W + 0.5, 0.24, D + 0.5, cx, y - 0.09, cz);
  site.floor({ x0, x1: x1 + 0.3, z0, z1, y: y + 0.15 });
  const f = y + 0.15;
  const rail = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az), along = Math.abs(bx - ax) > 0.1;
    const [w, d] = along ? [L, 0.16] : [0.16, L];
    p.box(m.white, w, 0.13, d, (ax + bx) / 2, f + 0.9, (az + bz) / 2);
    p.box(m.white, w, 0.08, d, (ax + bx) / 2, f + 0.5, (az + bz) / 2);
    for (let i = 0, n = Math.round(L / 2); i <= n; i++) p.box(m.white, 0.2, 1.08, 0.2, ax + (bx - ax) * i / n, f, az + (bz - az) * i / n);
    site.solid({ x0: Math.min(ax, bx) - 0.15, x1: Math.max(ax, bx) + 0.15, z0: Math.min(az, bz) - 0.15, z1: Math.max(az, bz) + 0.15, h: 1 });
  };
  rail(x0 + 0.2, z0 + 0.2, x0 + 0.2, z1 - 0.2);
  rail(x0 + 0.2, z0 + 0.2, x1 - 1, z0 + 0.2);
  rail(x0 + 0.2, z1 - 0.2, x1 - 1, z1 - 0.2);
  // an open hall in the middle, its floor a step up
  p.box(m.tile, 9.4, 0.18, 9.4, 50, f, cz);
  site.floor({ x0: 45.3, x1: 54.7, z0: cz - 4.7, z1: cz + 4.7, y: f + 0.18 });
  pavilion(p, 50, f + 0.18, cz, 9, 9, 5, 3.6);
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const px = 50 + sx * 4.2, pz = cz + sz * 4.2; site.solid({ x0: px - 0.2, x1: px + 0.2, z0: pz - 0.2, z1: pz + 0.2, h: 3 }); }
  for (const dz of [-3, 0, 3]) site.glow({ x: 50, z: cz + dz, y: f + 3.3, power: 0.7, color: '#ffcf8a' });
  // benches along the water
  for (const [i, z] of [z0 + 4, cz - 7, cz - 2.4, cz + 2.4, cz + 7, z1 - 4].entries()) {
    p.box(m.wood, 0.5, 0.09, 2.4, 44.9, f + 0.42, z);
    for (const e of [-0.95, 0.95]) p.box(m.stone, 0.45, 0.42, 0.18, 44.9, f, z + e);
    if (i !== 2) site.sit({ x: 44.9, z: z - 0.5, heading: Math.PI / 2, y: f });
    if (i % 2) site.sit({ x: 44.9, z: z + 0.5, heading: Math.PI / 2, y: f });
  }
  for (const s of [-1, 1]) for (const x of [44.4, 58.4]) site.lamp({ x, z: cz + s * 12.4, height: 4 });
  p.build(site.scene, { name: 'sunset-terrace', reach: 900 });
  site.sign('နေဝင်ချိန်ကြည့်စင်', 'Sunset Terrace', 59.4, cz - 6, Math.PI / 2, 3.6, f);
  // somewhere to leave the car, across the road
  site.scene.add(site.ribbon([{ x: 74.6, z: z0 - 2 }, { x: 74.6, z: z1 + 2 }], 8, 'tarmac', 0.06));
  site.sign('← ကမ်းနားလမ်း · နေဝင်ချိန်ကြည့်စင်', '← Strand Road, along the river', STRAND_SOUTH.x + 8, STRAND_SOUTH.z + 12, 0, 4);
}

/** Posts, trees, lamps and milestones along a road through the fields. */
function verges(site: Site, m: Mats, p: Pile, line: P2[], width: number, stones: boolean) {
  const half = width / 2;
  let run = 0, stone = 100;
  for (let i = 1; i < line.length - 1; i++) {
    const a = line[i - 1], b = line[i], c = line[i + 1];
    run += Math.hypot(b.x - a.x, b.z - a.z);
    const L = Math.hypot(c.x - a.x, c.z - a.z), nx = -(c.z - a.z) / L, nz = (c.x - a.x) / L, turn = Math.atan2(nx, nz);
    const at = (off: number) => ({ x: b.x + nx * off, z: b.z + nz * off });
    const y = site.level;
    // the wide crossings at either end are kept clear
    if ([line[0], line[line.length - 1]].some((e) => Math.hypot(e.x - b.x, e.z - b.z) < 30)) continue;
    const tea = Math.hypot(b.x - HALFWAY.x, b.z - HALFWAY.z) < 34;
    // painted posts, and shade trees in twos and threes with the fields open between them
    if (i % 4 === 0) for (const s of [-1, 1]) {
      const q = at(s * (half + 1.4));
      p.box(m.white, 0.22, 0.75, 0.22, q.x, y, q.z, turn);
      p.box(m.road, 0.24, 0.16, 0.24, q.x, y + 0.5, q.z, turn);
    }
    if (i % 3 === 1) for (const s of [-1, 1]) if ((Math.floor(i / 9) + (s > 0 ? 1 : 0)) % 2 && !(tea && s < 0)) { const q = at(s * (half + 4.9)); site.tree(q.x, q.z, 8 + i % 4); }
    if (i % 10 === 5) { const q = at((i % 20 === 5 ? 1 : -1) * (half + 2.1)); site.lamp({ x: q.x, z: q.z, height: 5.4 }); }
    // milestones
    if (stones && run >= stone) {
      const q = at(half + 2.4);
      p.box(m.white, 0.6, 0.9, 0.24, q.x, y, q.z, turn);
      p.add(m.road, new THREE.CylinderGeometry(0.3, 0.3, 0.24, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), q.x, y + 0.9, q.z, turn);
      stone += 200;
    }
  }
}

function highway(site: Site, m: Mats) {
  const p = new Pile(m);
  verges(site, m, p, HIGHWAY_LINE, HIGHWAY_WIDTH, true);
  for (const [i, line] of [RING_NORTH, RING_SOUTH].entries()) {
    const q = new Pile(m);
    verges(site, m, q, line, RING_WIDTH, false);
    q.build(site.scene, { name: `ring-${i}`, reach: 1200 });
  }
  // the tea house half way: a tin roof on posts, low tables, a kitchen at the back
  const { x, z } = HALFWAY, y = site.level;
  p.box(m.tile, 15, 0.2, 9, x, y - 0.06, z - 3);
  site.floor({ x0: x - 7.5, x1: x + 7.5, z0: z - 7.5, z1: z + 1.5, y: y + 0.14 });
  for (const px of [-7, -2.4, 2.4, 7]) for (const pz of [-7, 1]) { p.box(m.wood, 0.2, 3, 0.2, x + px, y, z + pz); site.solid({ x0: x + px - 0.15, x1: x + px + 0.15, z0: z + pz - 0.15, z1: z + pz + 0.15, h: 3 }); }
  p.hip(m.tin, 17, 11, 11, 1.2, 2.4, x, y + 3, z - 3);
  p.box(m.planks, 14, 2.9, 0.16, x, y, z - 7.2);
  p.box(m.wood, 5, 0.95, 0.8, x, y + 0.14, z - 5.8);
  site.solid({ x0: x - 7, x1: x + 7, z0: z - 7.4, z1: z - 7, h: 3 });
  site.solid({ x0: x - 2.5, x1: x + 2.5, z0: z - 6.2, z1: z - 5.4, h: 1 });
  for (const [i, tx] of [-5, -1.7, 1.7, 5].entries()) {
    p.box(m.wood, 1.1, 0.08, 0.8, x + tx, y + 0.72, z - 2);
    p.box(m.wood, 0.12, 0.6, 0.12, x + tx, y + 0.14, z - 2);
    site.solid({ x0: x + tx - 0.55, x1: x + tx + 0.55, z0: z - 2.4, z1: z - 1.6, h: 0.8 });
    for (const s of [-1, 1]) {
      p.box(m.lacquer, 0.4, 0.36, 0.4, x + tx + s * 0.95, y + 0.14, z - 2);
      if ((i + (s > 0 ? 1 : 0)) % 2) site.sit({ x: x + tx + s * 0.95, z: z - 2, heading: s * Math.PI / 2, y: y + 0.14 });
    }
    site.glow({ x: x + tx, z: z - 2, y: y + 2.7, power: 0.7, color: '#ffe2ae' });
  }
  site.scene.add(site.ribbon([{ x: x - 15, z: z + 9.5 }, { x: x + 15, z: z + 9.5 }], 7, 'shoulder', 0.05));
  p.build(site.scene, { name: 'highway', reach: 1200 });
  site.sign('လမ်းလယ် လက်ဖက်ရည်ဆိုင်', 'Halfway Tea House', x + 12.6, z - 1, 0, 4);
  site.sign('ပုသိမ်ကြီး · ရန်ကင်းတောင် ↑', 'Pathein Gyi · Yankin Hill ↑', 806, AXIS + 13, -Math.PI / 2, 3.6);
  site.sign('မြို့ပတ်လမ်း ↑', 'Ring Road ↑', 757, AXIS - 10.6, -Math.PI / 2, 3);
  site.sign('မန္တလေး ↑', 'Mandalay ↑', 1318, AXIS - 25, Math.PI / 2, 3.2);
}

export function buildStrand(site: Site, m: Mats) {
  promenade(site, m);
  terrace(site, m);
  highway(site, m);
}
