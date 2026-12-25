import * as THREE from 'three';
import { frontZ, SHAPES, stairLength, toWorld } from '../open/homefield';
import { AVENUE, HILL_TOP, LOOKOUT, MOAT, NEW_ROADS, PALACE, STAIR, SUMMIT, TEMPLES } from '../mandalay/places';
import type { Cover } from '../sky/ground';
import { BRIDGE, BUS_ROUTE, CART_TO_GHAT, homeField, PADDIES, STREETS, VILLAGE_LANE, VILLAGES, WORLD, type P2 } from './layout';

// What lies on the land between Thazin and Mandalay, painted once from above:
// red is trodden earth, green is town ground, blue is where no grass grows.
// The ground shader reads it for its textures and the grass for its roots.

const W = WORLD.x1 - WORLD.x0;
const D = WORLD.z1 - WORLD.z0;
const COLS = 2048;
const ROWS = Math.round(COLS * D / W);

export function paintCover(): Cover & { at(x: number, z: number): [number, number, number] } {
  const canvas = document.createElement('canvas');
  canvas.width = COLS;
  canvas.height = ROWS;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, COLS, ROWS);
  c.setTransform(COLS / W, 0, 0, ROWS / D, -WORLD.x0 * COLS / W, -WORLD.z0 * ROWS / D);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = c.lineJoin = 'round';
  const line = (path: P2[], width: number, colour: string) => {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.beginPath();
    path.forEach((p, i) => (i ? c.lineTo(p.x, p.z) : c.moveTo(p.x, p.z)));
    c.stroke();
  };
  const disc = (x: number, z: number, r0: number, r1: number, colour: string, a: number) => {
    const g = c.createRadialGradient(x, z, r0, x, z, r1);
    g.addColorStop(0, `rgba(${colour},${a})`);
    g.addColorStop(1, `rgba(${colour},0)`);
    c.fillStyle = g;
    c.fillRect(x - r1, z - r1, r1 * 2, r1 * 2);
  };
  // town ground, feathering out into the fields
  c.filter = 'blur(5px)';
  c.fillStyle = '#00ff00';
  c.fillRect(63, -112, 252, 220);
  c.filter = 'none';
  // the bus road's dusty verges
  const bridgeAt = BUS_ROUTE.findIndex((q) => q.y === BRIDGE.y);
  for (const part of [BUS_ROUTE.slice(0, bridgeAt), BUS_ROUTE.slice(bridgeAt + 2)]) {
    line(part, 13, 'rgb(90,0,0)');
    line(part, 10, 'rgb(120,0,200)');
  }
  for (const lane of [VILLAGE_LANE, CART_TO_GHAT.slice(1), ...VILLAGES.flatMap((v) => v.lanes)]) {
    line(lane, 4.6, 'rgb(90,0,0)');
    line(lane, 3, 'rgb(150,0,120)');
  }
  for (const s of STREETS) line([s.a, s.b], s.w + 3, 'rgb(40,0,200)');
  for (const s of NEW_ROADS) line(s.line, s.w + 3, 'rgb(90,0,220)');
  // swept ground round the palace halls
  c.fillStyle = 'rgb(70,0,60)';
  c.fillRect(PALACE.x - 44, PALACE.z - 58, 88, 116);
  // nothing grows through the paving of the promenade, the courts and the hilltop
  c.fillStyle = 'rgb(0,0,255)';
  const paved = (x0: number, z0: number, x1: number, z1: number) => c.fillRect(x0, z0, x1 - x0, z1 - z0);
  {
    const { x, z, half } = PALACE, o = MOAT.outer + 7;
    paved(x - o, z - o, x + o, z - half); paved(x - o, z + half, x + o, z + o);
    paved(x - o, z - half, x - half, z + half); paved(x + half, z - half, x + o, z + half);
    paved(x - 5, z - half, x + 5, z + half); paved(x - half, z - 5, x + half, z + 5);
  }
  for (const t of Object.values(TEMPLES)) paved(t.x - t.hx - 1, t.z - t.hz - 1, t.x + t.hx + 1, t.z + t.hz + 1);
  paved(STAIR.x - 15.5, STAIR.z0 - 0.5, STAIR.x + 15.5, STAIR.z0 + 26.5);
  paved(STAIR.x - 5, Math.min(AVENUE[0].z, AVENUE[1].z), STAIR.x + 5, Math.max(AVENUE[0].z, AVENUE[1].z));
  paved(STAIR.x - 5, STAIR.z1 - 1, STAIR.x + 5, STAIR.z0);
  paved(SUMMIT.x - SUMMIT.half - 3, SUMMIT.z - SUMMIT.half - 3, SUMMIT.x + SUMMIT.half + 3, SUMMIT.z + SUMMIT.half + 3);
  paved(LOOKOUT.x0 - 1, LOOKOUT.z0 - 1, LOOKOUT.x1 + 1, LOOKOUT.z1 + 1);
  disc(HILL_TOP.x, HILL_TOP.z, 9, 11, '0,0,255', 1);
  // villages: a swept green, trodden yards round every house
  for (const v of VILLAGES) {
    disc(v.x, v.z, 9, 18, '255,0,60', 0.85);
    disc(v.stop.x, v.stop.z, 1, 5, '255,0,80', 0.8);
  }
  for (const h of homeField.homes) {
    const s = SHAPES[h.kind];
    disc(h.x, h.z, 2.5, 8, '200,0,40', 0.6);
    const front = frontZ(s) + stairLength(s) + 1;
    const corners = [[-s.w / 2, -s.d / 2], [s.w / 2, -s.d / 2], [s.w / 2, front], [-s.w / 2, front]].map(([x, z]) => toWorld(h, x, z));
    c.fillStyle = 'rgb(150,0,255)';
    c.beginPath();
    corners.forEach((p, i) => (i ? c.lineTo(p.x, p.z) : c.moveTo(p.x, p.z)));
    c.fill();
  }
  c.fillStyle = 'rgb(60,0,255)';
  for (const [x, z, w, d] of PADDIES) c.fillRect(x - w / 2 - 0.8, z - d / 2 - 0.8, w + 1.6, d + 1.6);

  const data = c.getImageData(0, 0, COLS, ROWS).data;
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 4;
  return {
    map,
    rect: new THREE.Vector4(WORLD.x0, WORLD.z0, W, D),
    at(x, z) {
      const i = Math.max(0, Math.min(COLS - 1, Math.floor((x - WORLD.x0) / W * COLS)));
      const j = Math.max(0, Math.min(ROWS - 1, Math.floor((z - WORLD.z0) / D * ROWS)));
      const k = (j * COLS + i) * 4;
      return [data[k] / 255, data[k + 1] / 255, data[k + 2] / 255];
    },
  };
}
