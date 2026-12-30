import * as THREE from 'three';
import { floodlit, painted, Pile, pyatthat, type Mats } from './kit';
import { CLOCK, type P2 } from './places';
import type { Site } from './index';

// The red-brick clock tower with its gilded roof, on a kerbed island beside
// the moat at the top of Palace Boulevard, and its white cousin on the square in Pathein
// Gyi. They tell the game's time.

export function buildClock(site: Site, m: Mats, minutes: { value: number }, at: P2 = CLOCK, body: THREE.Material = m.clockBrick, trim: THREE.Material = m.white) {
  const p = new Pile(m);
  const y = site.level + 0.12;
  const { x, z } = at;
  // the island, with a red and white kerb
  p.add(m.tile, new THREE.CylinderGeometry(3.6, 3.6, 0.3, 28), x, y + 0.15, z);
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2;
    p.box(i % 2 ? m.road : m.white, 0.24, 0.36, 0.82, x + Math.cos(a) * 3.62, y, z + Math.sin(a) * 3.62, -a);
  }
  let h = y + 0.3;
  p.box(m.white, 4.6, 0.7, 4.6, x, h, z);
  h += 0.7;
  /** The four faces, each with its quarter turn. */
  const faces = [0, 1, 2, 3].map((k) => ({ r: k * Math.PI / 2, dx: Math.sin(k * Math.PI / 2), dz: Math.cos(k * Math.PI / 2) }));
  let w = 3.7;
  for (const [tall, next] of [[5.2, 3.35], [4.6, 3.05], [4.3, 2.85]]) {
    p.box(body, w, tall, w, x, h, z);
    // a tall arched window with a gilded frame on every side
    for (const f of faces) {
      const o = w / 2;
      p.box(m.gold, 1.12, tall * 0.5, 0.12, x + f.dx * o, h + tall * 0.18, z + f.dz * o, f.r);
      p.box(m.white, 0.84, tall * 0.48, 0.18, x + f.dx * o, h + tall * 0.19, z + f.dz * o, f.r);
      p.box(m.dark, 0.6, tall * 0.42, 0.22, x + f.dx * o, h + tall * 0.21, z + f.dz * o, f.r);
      p.add(m.gold, new THREE.CylinderGeometry(0.56, 0.56, 0.14, 14).rotateX(Math.PI / 2), x + f.dx * o, h + tall * 0.68, z + f.dz * o, f.r);
    }
    h += tall;
    p.box(trim, w + 0.5, 0.34, w + 0.5, x, h, z);
    p.box(m.gold, w + 0.62, 0.1, w + 0.62, x, h + 0.34, z);
    h += 0.44;
    w = next;
  }
  // the clock room
  const room = 3.2;
  p.box(body, w + 0.35, room, w + 0.35, x, h, z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(trim, 0.36, room, 0.36, x + sx * (w / 2 + 0.12), h, z + sz * (w / 2 + 0.12));
  const mid = h + room / 2;
  h += room;
  p.box(m.gold, w + 1, 0.3, w + 1, x, h, z);
  pyatthat(p, x, h + 0.4, z, w + 2, w + 2, 5);
  p.build(site.scene, { mirror: true, name: 'clock-tower' });
  site.solid({ x0: x - 2.4, x1: x + 2.4, z0: z - 2.4, z1: z + 2.4, h: 18 });

  // one dial, shown on all four sides and redrawn each game minute
  const numerals = ['၁၂', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉', '၁၀', '၁၁'];
  const dial = (c: CanvasRenderingContext2D, t: number) => {
    c.setTransform(1, 0, 0, 1, 128, 128);
    c.fillStyle = '#c9962f';
    c.beginPath(); c.arc(0, 0, 127, 0, 7); c.fill();
    c.fillStyle = '#fbf7ea';
    c.beginPath(); c.arc(0, 0, 113, 0, 7); c.fill();
    c.fillStyle = '#1c1712';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = "700 27px 'Myanmar Sangam MN', 'Myanmar MN', 'Noto Sans Myanmar', sans-serif";
    numerals.forEach((n, i) => c.fillText(n, Math.sin(i / 6 * Math.PI) * 88, -Math.cos(i / 6 * Math.PI) * 88));
    for (const [turn, L, thick] of [[(t / 720) % 1, 50, 9], [(t / 60) % 1, 78, 6]]) {
      c.save();
      c.rotate(turn * Math.PI * 2);
      c.fillRect(-thick / 2, -L, thick, L + 14);
      c.restore();
    }
    c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill();
  };
  const map = painted(256, 256, (c) => dial(c, minutes.value), false);
  const face = floodlit(new THREE.MeshStandardMaterial({ map, roughness: 0.4 }), '#ffffff', 0.9);
  for (const f of faces) {
    const o = w / 2 + 0.24;
    const g = new THREE.Mesh(new THREE.CircleGeometry(1.2, 32), face);
    g.position.set(x + f.dx * o, mid, z + f.dz * o);
    g.rotation.y = f.r;
    site.scene.add(g);
  }
  let shown = -1;
  site.tick(at, 260, () => {
    const now = Math.floor(minutes.value);
    if (now === shown) return;
    shown = now;
    dial((map.image as HTMLCanvasElement).getContext('2d')!, now);
    map.needsUpdate = true;
  });
  for (const [dx, dz] of [[2.9, 2.9], [-2.9, 2.9]]) site.glow({ x: x + dx, z: z + dz, y: y + 0.8, power: 0.8, color: '#ffb868' });
}
