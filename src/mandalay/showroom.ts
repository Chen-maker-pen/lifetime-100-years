import * as THREE from 'three';
import { painted, Pile, type Mats } from './kit';
import type { Site } from './index';
import type { P2 } from '../trip/layout';

// Thiha Motors, the car showroom on 26th Street, across the road from the
// moat: a glass front under a deep white eave, a polished floor, and a
// turntable in the middle for whichever car is being looked at. The building
// only; the cars, the prices and Ma Wai Wai are in src/showroom.

/** The middle of the building; it looks north, over the road to the palace wall. */
export const SHOWROOM = { x: 280, z: -88, hx: 15, hz: 7, high: 4.9 };
const FRONT = SHOWROOM.z - SHOWROOM.hz;
const BACK = SHOWROOM.z + SHOWROOM.hz;
/** Ground kept for it, forecourt and all. */
export const SHOWROOM_LOT = { x0: 262, x1: 298, z0: -103.2, z1: -79.8 };
/** The step up from the street. */
export const SHOWROOM_FLOOR = 0.15;
export const TURNTABLE = { x: 280, z: -87.4, r: 3.5, high: 0.16 };
/** Where the others stand: middle and heading. */
export const STANDS: (P2 & { h: number })[] = [{ x: 268.2, z: -88.6, h: -0.28 }, { x: 272.7, z: -88.6, h: -0.28 }, { x: 287.3, z: -88.6, h: 0.28 }, { x: 291.8, z: -88.6, h: 0.28 }];
/** Whoever sells them, just inside the door. */
export const SELLER: P2 & { h: number } = { x: 283.2, z: -92.7, h: 0.5 };
/** A car that has been paid for is brought round to here. */
export const DELIVERY: (P2 & { h: number })[] = [{ x: 288, z: -99.4, h: Math.PI / 2 }, { x: 272, z: -99.4, h: Math.PI / 2 }, { x: 294.5, z: -99.4, h: Math.PI / 2 }, { x: 266, z: -99.4, h: Math.PI / 2 }];

/** Inside, under the roof. `y` counts from the floor. */
export const inShowroom = (x: number, z: number, y = 1) => Math.abs(x - SHOWROOM.x) < SHOWROOM.hx - 0.15 && Math.abs(z - SHOWROOM.z) < SHOWROOM.hz - 0.15 && y > -0.5 && y < SHOWROOM.high - 0.2;

export function buildShowroom(site: Site, m: Mats) {
  const p = new Pile(m);
  const { x, z, hx, hz, high } = SHOWROOM;
  const y = site.level, f = y + SHOWROOM_FLOOR;
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const white = std({ color: '#f3f3f0', roughness: 0.55 });
  // the lamps inside are on all day: these shine a little by themselves
  const indoors = (color: string, k: number) => std({ color, roughness: 0.8, emissive: color, emissiveIntensity: k });
  const wall = indoors('#f0ece2', 0.34);
  const ceiling = indoors('#fbf5e8', 0.42);
  const graphite = std({ color: '#26292d', roughness: 0.45, metalness: 0.3 });
  const steel = std({ color: '#b8bdc1', roughness: 0.3, metalness: 0.8 });
  const wood = std({ color: '#8a6242', roughness: 0.6 });
  const hide = std({ color: '#30343a', roughness: 0.7 });
  const leaf = std({ color: '#3f7038', roughness: 0.9 });
  const lit = new THREE.MeshBasicMaterial({ color: '#fff6e4' });
  const line = new THREE.MeshBasicMaterial({ color: '#d92b20' });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#a9c4cc', roughness: 0.03, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.3 });
  const slab = painted(256, 256, (c) => {
    c.fillStyle = '#d5d6d4';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${150 + (i * 37) % 70},${150 + (i * 37) % 70},${150 + (i * 53) % 70},0.10)`; c.beginPath(); c.ellipse((i * 97) % 256, (i * 61) % 256, 8 + i % 30, 3 + i % 9, i, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(90,92,94,0.5)';
    c.strokeRect(0.5, 0.5, 255, 255);
  });
  slab.repeat.set(1 / 1.2, 1 / 1.2);
  const tile = std({ roughness: 0.16, metalness: 0.05, map: slab, emissive: '#ffe9cc', emissiveMap: slab, emissiveIntensity: 0.3 });

  // ground: a paved forecourt with bays marked on it, and the polished floor
  p.box(m.stone, SHOWROOM_LOT.x1 - SHOWROOM_LOT.x0, 0.12, FRONT - SHOWROOM_LOT.z0, x, y - 0.06, (FRONT + SHOWROOM_LOT.z0) / 2);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.box(white, 0.1, 0.012, 4.6, x + s * (4 + i * 6.5), y + 0.06, -99.4);
  p.box(tile, hx * 2 + 0.4, 0.3, hz * 2 + 0.4, x, f - 0.3, z);
  site.floor({ x0: x - hx - 0.2, x1: x + hx + 0.2, z0: z - hz - 0.2, z1: z + hz + 0.2, y: f });

  // back wall and the closed half of each side
  p.box(wall, hx * 2, high, 0.25, x, f, BACK - 0.12);
  site.solid({ x0: x - hx, x1: x + hx, z0: BACK - 0.3, z1: BACK + 0.2, h: high + 1.4 });
  for (const s of [-1, 1]) {
    p.box(wall, 0.25, high, hz, x + s * (hx - 0.12), f, z + hz / 2);
    p.add(glass, new THREE.PlaneGeometry(hz, high).rotateY(Math.PI / 2), x + s * (hx - 0.1), f + high / 2, z - hz / 2);
    for (let i = 0; i < 3; i++) p.box(graphite, 0.12, high, 0.1, x + s * (hx - 0.1), f, FRONT + 0.05 + i * hz / 3);
    site.solid({ x0: x + s * hx - 0.25, x1: x + s * hx + 0.25, z0: FRONT, z1: BACK, h: high + 1.4 });
  }
  // the glass front, open in the middle with a slim post, so that people get in and cars do not
  const gap = 1.9;
  for (const s of [-1, 1]) {
    const wide = hx - gap, mid = x + s * (gap + wide / 2);
    p.add(glass, new THREE.PlaneGeometry(wide, high), mid, f + high / 2, FRONT + 0.05);
    for (let i = 0; i <= 4; i++) p.box(graphite, 0.09, high, 0.14, x + s * (gap + wide * i / 4), f, FRONT + 0.05);
    p.box(graphite, wide, 0.1, 0.12, mid, f, FRONT + 0.05);
    p.box(graphite, wide, 0.07, 0.1, mid, f + 3, FRONT + 0.05);
    site.solid({ x0: Math.min(x + s * gap, x + s * hx), x1: Math.max(x + s * gap, x + s * hx), z0: FRONT - 0.15, z1: FRONT + 0.25, h: high + 1.4 });
  }
  p.box(graphite, 0.12, high, 0.14, x, f, FRONT + 0.05);
  p.box(graphite, gap * 2, 0.09, 0.14, x, f + 3, FRONT + 0.05);
  p.add(glass, new THREE.PlaneGeometry(gap * 2, high - 3), x, f + (high + 3) / 2, FRONT + 0.05);
  site.solid({ x0: x - 0.12, x1: x + 0.12, z0: FRONT - 0.1, z1: FRONT + 0.2, h: high });

  // roof: a deep white eave on slim posts, and a dark band for the name
  p.box(white, hx * 2 + 2.4, 0.34, hz * 2 + 3.4, x, f + high, z - 1.1);
  p.box(graphite, hx * 2 + 1.2, 1.15, 0.5, x, f + high + 0.34, FRONT - 1.6);
  p.box(line, hx * 2 + 2.42, 0.07, 0.02, x, f + high + 0.13, FRONT - 2.81);
  for (const s of [-1, 1]) {
    p.add(steel, new THREE.CylinderGeometry(0.11, 0.11, high + 0.1, 16), x + s * (hx + 0.6), f + high / 2 - 0.05, FRONT - 2.3);
    site.solid({ x0: x + s * (hx + 0.6) - 0.15, x1: x + s * (hx + 0.6) + 0.15, z0: FRONT - 2.45, z1: FRONT - 2.15, h: high });
  }
  p.box(ceiling, hx * 2 - 0.3, 0.04, hz * 2 - 0.3, x, f + high - 0.05, z);
  // ceiling: rows of light, and spots over the turntable
  for (const dz of [-4.4, 0, 4.4]) for (let i = -2; i <= 2; i++) p.box(lit, 3.6, 0.03, 0.16, x + i * 5.6, f + high - 0.08, z + dz);
  p.add(lit, new THREE.TorusGeometry(TURNTABLE.r + 0.2, 0.05, 6, 48).rotateX(Math.PI / 2), TURNTABLE.x, f + high - 0.22, TURNTABLE.z);

  // the feature wall behind the turntable
  p.box(graphite, 9.4, 3.6, 0.12, x, f + 0.35, BACK - 0.32);
  p.box(line, 9.4, 0.05, 0.02, x, f + 0.62, BACK - 0.4);
  // reception, a sofa and a low table, and something green in each corner
  p.box(graphite, 3.2, 1.05, 0.75, 291.6, f, BACK - 1.7);
  p.box(wood, 3.4, 0.06, 0.95, 291.6, f + 1.05, BACK - 1.7);
  p.box(graphite, 0.62, 0.4, 0.05, 291.1, f + 1.14, BACK - 1.6, 0.1);
  site.solid({ x0: 289.8, x1: 293.4, z0: BACK - 2.2, z1: BACK - 1.2, h: 1.1 });
  p.box(hide, 3, 0.42, 0.9, 268.6, f, BACK - 1);
  p.box(hide, 3, 0.45, 0.24, 268.6, f + 0.4, BACK - 0.62);
  for (const s of [-1, 1]) p.box(hide, 0.22, 0.6, 0.9, 268.6 + s * 1.5, f, BACK - 1);
  p.box(wood, 1.2, 0.06, 0.55, 268.6, f + 0.34, BACK - 2.1);
  for (const s of [-1, 1]) p.box(graphite, 0.06, 0.34, 0.5, 268.6 + s * 0.5, f, BACK - 2.1);
  site.solid({ x0: 266.9, x1: 270.3, z0: BACK - 2.4, z1: BACK, h: 0.85 });
  for (const [px, pz] of [[266, -94.1], [294, -94.1], [274.4, BACK - 0.9], [285.6, BACK - 0.9]]) {
    p.add(white, new THREE.CylinderGeometry(0.28, 0.21, 0.55, 14), px, f + 0.27, pz);
    for (let i = 0; i < 11; i++) p.add(leaf, new THREE.ConeGeometry(0.09, 1.15, 4).translate(0, 0.55, 0).rotateX(0.25 + (i % 3) * 0.22), px, f + 0.5, pz, i * 2.4);
    site.solid({ x0: px - 0.3, x1: px + 0.3, z0: pz - 0.3, z1: pz + 0.3, h: 1.5 });
  }
  p.build(site.scene, { name: 'showroom', reach: 700 });

  // the names: over the door, and on the wall inside
  const board = (w: number, h: number, my: string, en: string) => {
    const t = painted(1024, Math.round(1024 * h / w), (c) => {
      const H = c.canvas.height;
      c.fillStyle = '#26292d';
      c.fillRect(0, 0, 1024, H);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffffff';
      c.font = `700 ${H * 0.4}px "Myanmar Sangam MN", "Noto Sans Myanmar", sans-serif`;
      c.fillText(my, 512, H * 0.36);
      c.fillStyle = '#ff5a48';
      c.font = `800 ${H * 0.2}px system-ui, sans-serif`;
      c.fillText(en, 512, H * 0.79);
    }, false);
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.5 }));
    o.rotation.y = Math.PI;
    site.scene.add(o);
    return o;
  };
  board(9.2, 1.1, 'သီဟ ကားပြခန်း', 'THIHA MOTORS · CAR SHOWROOM').position.set(x, f + high + 0.92, FRONT - 1.87);
  board(6.6, 1.5, 'စိတ်ကူးထဲက ကား', 'THIHA MOTORS').position.set(x, f + 2.9, BACK - 0.4);
  site.sign('သီဟ ကားပြခန်း', 'Car showroom', SHOWROOM_LOT.x0 + 1.6, SHOWROOM_LOT.z0 + 1, Math.PI, 2.6);
  for (const [gx, gz] of [[270, -90], [280, -87.4], [290, -90], [280, -97]]) site.glow({ x: gx, z: gz, y: f + high - 0.5, power: 1.3, color: '#fff1d6' });
}
