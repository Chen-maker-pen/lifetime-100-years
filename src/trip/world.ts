import * as THREE from 'three';
import { bareMaterial } from '../sky/bare';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { compact, hullGeometry } from './vehicles';
import { bySquare, plantTrees } from './trees';
import { blocked as farmBlocked, homeField as farmHomes, surfaceAt as farmSurface } from '../thazin/physics';
import { createWorld as createFarmWorld } from '../thazin/world';
import type { Textures } from '../thazin/textures';
import { farmLawn } from '../thazin/lawn';
import { roadMaterial, terrainMaterial } from '../sky/ground';
import { paintCover } from './cover';
import type { Lamp } from '../sky/lamps';
import { drawPosts, greenLamps, porchBulbs, postLamp, postsAlong, type Post } from '../open/lampposts';
import { HomeBuilder } from '../open/homes';
import { GATE, HALF, LOTS, outOf, reserved, STORE_HALF, STORES } from '../estate/lots';
import { Landmarks } from '../open/landmarks';
import { buildCity, joinCities } from '../city/city';
import { ClimbField, layClimbs, ROOFS_USED, TOWER_STAIRS } from '../open/climbs';
import { drawClimbs } from '../open/climbmesh';
import { buildTowers, EAST_TOWERS, towerHeight, TOWERS, type Tower } from '../open/towers';
import { ChapterScene } from '../thazin/farm/fieldscene';
import { FarmScene } from '../thazin/farm/scene';
import type { Surface } from '../thazin/terrain';
import type { Avatar } from '../thazin/avatar';
import { buildNightStreet, STREET, type NightStreet } from '../farmlife/street';
import { STALL as TODDY } from '../farmlife/places';
import { mood } from '../mood/slot';
import { FAIR_SOLIDS, onField } from '../cartrace/track';
import { buildLandmarks } from '../mandalay';
import { inShowroom, SHOWROOM_FLOOR, SHOWROOM_LOT } from '../mandalay/showroom';
import { CLOCK_SQUARE, EAST_BLOCKS, EAST_STREETS, MARKETS, PONDS, TOWN_GATE, TOWN_PAGODA, YANKIN, YANKIN_ROAD, YANKIN_STAIR } from '../mandalay/east';
import { strandGap } from '../mandalay/riverside';
import { HILL_ROAD, hillHeight, kept, lineGap, NEW_ROADS, PALACE, STAIR, SUMMIT } from '../mandalay/places';
import { floodlit } from '../mandalay/kit';
import {
  BANK_Y, BRIDGE, BUS_ROUTE, CART_TO_GHAT, dist, F, farmOutside, groundHeight, homeField, inFarm, OLD_EAST, PADDIES, RIVER, TOWN_STREETS, VILLAGES,
  segDistance, SPOT, STREETS, toFarm, TRISHAW_FROM_GHAT, TRISHAW_FROM_STATION, VILLAGE, WALK_GHAT_TO_SCALE, VILLAGE_LANE, WORLD, type P2,
} from './layout';

// Everything that stands still on the chapter 3 map: ground, river, roads,
// the South Bridge, Thazin Village with its mill, bus stop and ghat, and
// Mandalay with its ghat, market, brokerage, shops, bus station and palace.
// Repeated things (houses, trees, stalls, crowds) are instanced so Safari
// stays near 60 fps.

export interface Rect { x0: number; x1: number; z0: number; z1: number; /** Height of its top above the ground, where it matters. */ h?: number; }

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

const mat = (color: string, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const FONT = "system-ui, -apple-system, 'Myanmar Sangam MN', 'Myanmar MN', 'Noto Sans Myanmar', sans-serif";

/** A painted shop board: Burmese on top, English below. */
export function signBoard(my: string, en: string, bg = '#7d2a1e', fg = '#ffe9b0', w = 4, h = 1.1) {
  const tex = canvasTexture(512, 140, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 140);
    c.strokeStyle = fg;
    c.lineWidth = 5;
    c.strokeRect(8, 8, 496, 124);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.font = `600 50px ${FONT}`;
    c.fillText(my, 256, 72, 476);
    c.font = `600 28px ${FONT}`;
    c.fillText(en, 256, 118, 476);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
  return m;
}

function box(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, parent?: THREE.Object3D) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent?.add(m);
  return m;
}

/** Every strip of road as it is drawn, by 8 m squares: wheels and feet go on the road itself, not on the ground under it. */
const strips = new Map<string, { a: THREE.Vector3; b: THREE.Vector3; half: number }[]>();
const CELL = 8;
function lay(a: THREE.Vector3, b: THREE.Vector3, half: number) {
  for (let i = Math.floor((Math.min(a.x, b.x) - half) / CELL); i <= Math.floor((Math.max(a.x, b.x) + half) / CELL); i++) {
    for (let j = Math.floor((Math.min(a.z, b.z) - half) / CELL); j <= Math.floor((Math.max(a.z, b.z) + half) / CELL); j++) {
      const key = `${i},${j}`;
      const list = strips.get(key);
      if (list) list.push({ a, b, half }); else strips.set(key, [{ a, b, half }]);
    }
  }
}
/** How high the drawn road is here, or -Infinity off it. */
function roadTop(x: number, z: number) {
  let top = -Infinity;
  let near = Infinity;
  for (const { a, b, half } of strips.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (d > half || d > near + 0.01) continue;
    // straight across from the nearest piece; of two strips on the same line, the upper one
    const y = a.y + (b.y - a.y) * t;
    top = d < near - 0.01 ? y : Math.max(top, y);
    near = Math.min(near, d);
  }
  return top;
}

/** A flat strip laid along a path, following the ground (or the given heights). */
function ribbon(path: (P2 & { y?: number })[], width: number, material: THREE.Material, lift = 0.05, step = 2) {
  const pts: THREE.Vector3[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const n = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const y = a.y !== undefined && b.y !== undefined ? Math.max(a.y + (b.y - a.y) * t, groundHeight(x, z)) : groundHeight(x, z);
      pts.push(new THREE.Vector3(x, y + lift, z));
    }
  }
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[Math.min(pts.length - 1, i + 1)];
    const o = pts[Math.max(0, i - 1)];
    const dx = q.x - o.x;
    const dz = q.z - o.z;
    const L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L * width / 2;
    const nz = dx / L * width / 2;
    if (i > 0) run += pts[i].distanceTo(pts[i - 1]);
    pos.push(p.x + nx, p.y, p.z + nz, p.x - nx, p.y, p.z - nz);
    uv.push(0, run / width, 1, run / width);
    if (i > 0) {
      lay(o, p, width / 2);
      const k = i * 2;
      idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}

function noiseTexture(seed: number, base = 200, spread = 55) {
  const r = rng(seed);
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = `rgb(${base},${base},${base})`;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const v = base + (r() - 0.5) * spread;
      c.fillStyle = `rgba(${v},${v},${v},0.5)`;
      c.fillRect(r() * 256, r() * 256, 1 + r() * 4, 1 + r() * 4);
    }
  });
}

/**
 * What is on a country tarmac road, across the width (u) and along 14 m (v):
 * wheel tracks and oil, patches and cracks, white edge lines and a broken
 * centre line. Clear elsewhere; the road material supplies the asphalt.
 */
function tarmacTexture() {
  const r = rng(77);
  return canvasTexture(256, 512, (c) => {
    // wheel tracks, two per lane, polished darker
    for (const u of [0.2, 0.36, 0.64, 0.8]) {
      const g = c.createLinearGradient(u * 256 - 14, 0, u * 256 + 14, 0);
      g.addColorStop(0, 'rgba(40,38,36,0)');
      g.addColorStop(0.5, 'rgba(40,38,36,0.28)');
      g.addColorStop(1, 'rgba(40,38,36,0)');
      c.fillStyle = g;
      c.fillRect(u * 256 - 14, 0, 28, 512);
    }
    // oil drips down the middle of each lane
    for (let i = 0; i < 40; i++) {
      c.fillStyle = 'rgba(25,24,22,0.18)';
      c.beginPath();
      c.ellipse((r() < 0.5 ? 0.28 : 0.72) * 256 + (r() - 0.5) * 20, r() * 512, 3 + r() * 6, 5 + r() * 12, 0, 0, Math.PI * 2);
      c.fill();
    }
    // patched potholes
    for (let i = 0; i < 5; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(38,37,36,0.6)' : 'rgba(96,93,88,0.45)';
      const w = 20 + r() * 50;
      c.fillRect(20 + r() * 180, r() * 480, w, 15 + r() * 40);
    }
    // hairline cracks
    c.strokeStyle = 'rgba(30,28,26,0.55)';
    c.lineWidth = 1;
    for (let i = 0; i < 18; i++) {
      let x = 20 + r() * 216;
      let y = r() * 512;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 18; y += (r() - 0.3) * 16; c.lineTo(x, y); }
      c.stroke();
    }
    // painted lines, worn
    c.fillStyle = 'rgba(236,232,220,0.85)';
    for (const u of [0.07, 0.93]) c.fillRect(u * 256 - 3, 0, 6, 512);
    for (let y = 0; y < 512; y += 128) c.fillRect(125, y + 10, 6, 70);
    // worn away in flecks
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`; c.fillRect(r() * 256, r() * 512, 1 + r() * 2, 1 + r() * 2); }
  });
}

/** Hipped roof (a squashed four-sided pyramid with a ridge). */
function roofGeometry(w: number, d: number, h: number) {
  const g = new THREE.CylinderGeometry(0.0001, Math.SQRT1_2, 1, 4, 1, true);
  g.rotateY(Math.PI / 4);
  g.scale(w, h, d);
  g.translate(0, h / 2, 0);
  return g;
}

/** Tiered Burmese roof (pyatthat): stacked hipped roofs and a spire. */
function pyatthat(levels: number, base: number, red: THREE.Material, gold: THREE.Material) {
  const g = new THREE.Group();
  let y = 0;
  let w = base;
  for (let i = 0; i < levels; i++) {
    const roof = new THREE.Mesh(roofGeometry(w, w, w * 0.32), i % 2 ? gold : red);
    roof.position.y = y;
    roof.castShadow = true;
    g.add(roof);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, w * 0.16, w * 0.5), gold);
    neck.position.y = y + w * 0.3;
    g.add(neck);
    y += w * 0.34;
    w *= 0.72;
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.35, w * 3.2, 8), gold);
  spire.position.y = y + w * 1.4;
  g.add(spire);
  return g;
}

/** Two kinds of moored boat, instanced: a long-tail sampan and a covered cargo boat. */
function boatFleet(hullM: THREE.Material, deckM: THREE.Material, paintM: THREE.Material, coverM: THREE.Material) {
  const kinds = [
    {
      hull: hullGeometry(8, 1.5, 0.8, 0.7),
      deck: mergeGeometries([new THREE.BoxGeometry(1.1, 0.05, 5.5).translate(0, 0.45, 0.3), new THREE.BoxGeometry(1.4, 0.06, 0.3).translate(0, 0.8, -1), new THREE.BoxGeometry(1.4, 0.06, 0.3).translate(0, 0.8, 1.6)])!,
      paint: new THREE.BoxGeometry(0.05, 0.12, 6.5).translate(0.72, 0.78, 0).clone(),
      cover: new THREE.CylinderGeometry(0.85, 0.85, 2.2, 10, 1, true, -Math.PI / 2.4, Math.PI / 1.2).rotateX(Math.PI / 2).translate(0, 1.05, 0.6),
    },
    {
      hull: hullGeometry(16, 3.6, 1.5, 1.1),
      deck: mergeGeometries([new THREE.BoxGeometry(3, 0.08, 12).translate(0, 1.2, 0), new THREE.BoxGeometry(2.6, 1.4, 2.6).translate(0, 1.9, 5)])!,
      paint: new THREE.BoxGeometry(3.3, 0.16, 13.5).translate(0, 1.45, 0),
      cover: new THREE.CylinderGeometry(1.6, 1.6, 7, 12, 1, true, -Math.PI / 2.3, Math.PI / 1.15).rotateX(Math.PI / 2).translate(0, 1.4, -1.5),
    },
  ];
  const max = 40;
  const meshes = kinds.map((k) => [
    new THREE.InstancedMesh(k.hull, hullM, max), new THREE.InstancedMesh(k.deck, deckM, max),
    new THREE.InstancedMesh(k.paint, paintM, max), new THREE.InstancedMesh(k.cover, coverM, max),
  ]);
  const counts = [0, 0];
  for (const list of meshes) for (const m of list) { m.count = 0; m.castShadow = true; }
  (coverM as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  (hullM as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  return {
    place(kind: number, m4: THREE.Matrix4) {
      const i = counts[kind]++;
      for (const m of meshes[kind]) { m.setMatrixAt(i, m4); m.count = counts[kind]; }
    },
    add(scene: THREE.Object3D) { for (const list of meshes) for (const m of list) scene.add(m); },
  };
}

export function createWorld(scene: THREE.Scene, tex: Textures, me: Avatar) {
  const ripples = tex.ripples;
  const colliders: Rect[] = [];
  const block = (x: number, z: number, w: number, d: number, pad = 0.3) =>
    colliders.push({ x0: x - w / 2 - pad, x1: x + w / 2 + pad, z0: z - d / 2 - pad, z1: z + d / 2 + pad });
  const r = rng(20261213);
  const wood = mat('#7a5634', 0.8);
  const darkWood = mat('#4a3322', 0.8);
  const bamboo = mat('#b79c5c', 0.75);
  const thatch = mat('#a08a58', 1);
  const white = mat('#ece7da', 0.9);
  const iron = mat('#5d6266', 0.5, { metalness: 0.5 });
  const red = mat('#9b2f22', 0.6);
  const gold = mat('#d1a640', 0.35, { metalness: 0.65 });

  // -------------------------------------------------------------------
  // Thazin Village: the farm chapters' own world, turned to face the river
  const farm = createFarmWorld(tex);
  const farmScene = new FarmScene(farm, me);
  const village = new THREE.Group();
  village.position.set(VILLAGE.x, VILLAGE.y, VILLAGE.z);
  village.rotation.y = Math.PI;
  for (const o of [...farm.scene.children]) {
    if (o.name === 'river' || o.name === 'horizon' || o.name === 'farHill') continue;
    village.add(o);
  }
  // the oxen, the cart, the player's field: hidden together when the village is far away
  const farmyard = new THREE.Group();
  village.add(farmyard);
  scene.add(village);
  farm.scene = farmyard;
  const chapterScene = new ChapterScene(farm, me);
  // the ferry path from the lane to the jetty, a small sign at the mill corner
  {
    const s0 = F(-1.6, -35.8);
    const sign = signBoard('ကူးတို့ဆိပ် →', 'Ferry ghat →', '#1d4a52', '#f4f1e4', 1.8, 0.55);
    sign.position.set(s0.x + 1.4, groundHeight(s0.x + 1.4, s0.z - 1.6) + 1.9, s0.z - 1.6);
    sign.rotation.y = Math.PI / 2;
    scene.add(sign);
    box(darkWood, 0.1, 1.9, 0.1, s0.x + 1.45, groundHeight(s0.x + 1.4, s0.z - 1.6) + 0.95, s0.z - 1.6, scene);
  }

  // -------------------------------------------------------------------
  // Ground: one big sheet, coloured by what is on it. Inside the farm world's
  // rectangle it sits a hand lower, so the village's own ground shows.
  const cover = paintCover();
  let sheet = { cols: 1, rows: 1, y: null as unknown as THREE.BufferAttribute };
  const paddyAt = (x: number, z: number, pad = 0) => PADDIES.some(([px, pz, w, d]) => Math.abs(x - px) < w / 2 + pad && Math.abs(z - pz) < d / 2 + pad);
  {
    const W = WORLD.x1 - WORLD.x0;
    const D = WORLD.z1 - WORLD.z0;
    const g = new THREE.PlaneGeometry(W, D, Math.round(W / 4.5), Math.round(D / 4.5)).rotateX(-Math.PI / 2);
    g.translate((WORLD.x0 + WORLD.x1) / 2, 0, (WORLD.z0 + WORLD.z1) / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      let h = groundHeight(x, z);
      if (farmOutside(x, z) < -1.5) h -= 0.3;
      // Mandalay Hill and Yankin Hill have finer sheets of their own; this one stays under them
      const hill = x > 60 && z < -80 ? hillHeight(x, z) : 0;
      if (hill > 0) h -= Math.min(7, 0.2 + hill);
      p.setY(i, h);
    }
    // the town's layout follows this sequence of numbers, drawn once for every
    // point the sheet had when the town was laid out
    for (let i = 0; i < 343 * 330; i++) r();
    g.computeVertexNormals();
    sheet = { cols: Math.round(W / 4.5), rows: Math.round(D / 4.5), y: p };
    const groundM = terrainMaterial('trip', cover, `
      float bank = abs(ww.x - (${RIVER.cx.toFixed(1)}));
      float y = vGWorld.y;
      float beach = 1.0 - smoothstep(${(RIVER.half + 1).toFixed(1)}, ${(RIVER.half + RIVER.bank + 4).toFixed(1)}, bank + (patchy - 0.5) * 7.0);
      wEarth = max(smoothstep(0.2, 0.75, cover.r + (patchy - 0.5) * 0.45), beach);
      wEarth = max(wEarth, smoothstep(0.35, 0.7, cover.g + (patchy - 0.5) * 0.3));
      earthTint = mix(earthTint, vec3(0.52, 0.58, 0.64), cover.g * 0.95);
      earthTint = mix(earthTint, vec3(0.98, 0.98, 0.92), beach);
      wMud = 1.0 - smoothstep(0.1, 0.75, y + (patchy - 0.5) * 0.7);
      wEarth *= 1.0 - wMud;
      wRock = clamp(smoothstep(0.10, 0.22, slope + (patchy - 0.5) * 0.08) * smoothstep(8.0, 22.0, y) + smoothstep(56.0, 96.0, y + patchy * 24.0), 0.0, 1.0) * (1.0 - wEarth) * (1.0 - wMud);
      wLitter = smoothstep(4.5, 11.0, y + (patchy - 0.5) * 5.0) * 0.62;`);
    // drawn in squares that share the one sheet, so only the ones in view cost anything
    const { cols, rows } = sheet;
    const all = g.getIndex()!;
    const side = 28; // cells to a square, about 126 m
    const v = new THREE.Vector3();
    for (let r0 = 0; r0 < rows; r0 += side) {
      for (let c0 = 0; c0 < cols; c0 += side) {
        const index: number[] = [];
        const box = new THREE.Box3();
        for (let row = r0; row < Math.min(rows, r0 + side); row++) {
          for (let col = c0; col < Math.min(cols, c0 + side); col++) {
            for (let k = (row * cols + col) * 6, end = k + 6; k < end; k++) {
              index.push(all.getX(k));
              box.expandByPoint(v.fromBufferAttribute(p, all.getX(k)));
            }
          }
        }
        const part = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(g.attributes)) part.setAttribute(name, attribute);
        part.setIndex(index);
        part.boundingBox = box;
        part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        const ground = new THREE.Mesh(part, groundM);
        ground.receiveShadow = true;
        scene.add(ground);
      }
    }
    // beyond the map: a far plain so the horizon never shows an edge
    const far = new THREE.Mesh(new THREE.RingGeometry(900, 4000, 48, 1).rotateX(-Math.PI / 2), mat('#55693a', 1));
    far.position.set((WORLD.x0 + WORLD.x1) / 2, -1, (WORLD.z0 + WORLD.z1) / 2);
    scene.add(far);
  }

  // -------------------------------------------------------------------
  // The wide river
  const waterMaterial = bareMaterial({
    color: '#4d6460', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.9,
    normalMap: ripples, normalScale: new THREE.Vector2(0.45, 0.45),
  });
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.repeat.set(60, 300);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(RIVER.half * 2 + 20, 4000).rotateX(-Math.PI / 2), waterMaterial);
  water.position.set(RIVER.cx, RIVER.water, (WORLD.z0 + WORLD.z1) / 2);
  water.receiveShadow = true;
  scene.add(water);
  // the brown silt of the Ayeyarwady under the surface
  const silt = new THREE.Mesh(new THREE.PlaneGeometry(RIVER.half * 2, 4000).rotateX(-Math.PI / 2), mat('#5b5038', 1));
  silt.position.set(RIVER.cx, -3.5, (WORLD.z0 + WORLD.z1) / 2);
  scene.add(silt);
  // sandbanks mid-river, as in the dry season
  for (const [x, z, w, d] of [[-120, -260, 30, 120], [-40, 330, 24, 90], [-150, 760, 40, 150], [-30, -520, 26, 110]] as const) {
    const bar = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#c8b48a', 1));
    bar.scale.set(w / 2, 0.6, d / 2);
    bar.position.set(x, -0.35, z);
    bar.receiveShadow = true;
    scene.add(bar);
  }

  // paddy fields: flooded plots with rows of young rice, earth bunds around each
  {
    const paddyTex = canvasTexture(256, 256, (c) => {
      c.fillStyle = '#6f8f52';
      c.fillRect(0, 0, 256, 256);
      const rr = rng(77);
      for (let y = 2; y < 256; y += 7) {
        for (let x = 2; x < 256; x += 6) {
          c.fillStyle = `rgba(${70 + rr() * 50},${120 + rr() * 50},${40 + rr() * 20},0.95)`;
          c.fillRect(x + rr() * 2, y + rr() * 2, 3, 4);
        }
      }
      c.fillStyle = 'rgba(160,190,200,0.12)';
      for (let i = 0; i < 40; i++) c.fillRect(rr() * 256, rr() * 256, 30 + rr() * 60, 2);
    });
    paddyTex.wrapS = paddyTex.wrapT = THREE.RepeatWrapping;
    const pm = new THREE.MeshStandardMaterial({ map: paddyTex, roughness: 0.35, metalness: 0.05 });
    const plots: THREE.BufferGeometry[] = [];
    const bunds: THREE.BufferGeometry[] = [];
    for (const [x, z, w, d] of PADDIES) {
      const y = groundHeight(x, z) + 0.05;
      const pg = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
      const uv = pg.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 8, uv.getY(k) * d / 8);
      plots.push(pg.translate(x, y, z));
      for (const [bx, bz, bw, bd] of [[0, -d / 2, w + 1.2, 0.7], [0, d / 2, w + 1.2, 0.7], [-w / 2, 0, 0.7, d], [w / 2, 0, 0.7, d]]) {
        bunds.push(new THREE.BoxGeometry(bw, 0.35, bd).translate(x + bx, y + 0.08, z + bz));
      }
    }
    const pmesh = new THREE.Mesh(mergeGeometries(plots)!, pm);
    pmesh.receiveShadow = true;
    scene.add(pmesh);
    const bmesh = new THREE.Mesh(mergeGeometries(bunds)!, mat('#8a7650', 1));
    bmesh.receiveShadow = true;
    scene.add(bmesh);
  }

  // -------------------------------------------------------------------
  // Roads
  const tarmacMap = tarmacTexture();
  tarmacMap.wrapS = tarmacMap.wrapT = THREE.RepeatWrapping;
  tarmacMap.repeat.set(1, 0.5);
  const tarmac = roadMaterial('tarmac', tarmacMap);
  const dirtRoad = roadMaterial('lane');
  const shoulder = roadMaterial('shoulder');
  const paving = roadMaterial('street');
  const bridgeAt = BUS_ROUTE.findIndex((q) => q.y === BRIDGE.y);
  scene.add(ribbon(BUS_ROUTE.slice(0, bridgeAt + 1), 7, tarmac, 0.06));
  scene.add(ribbon(BUS_ROUTE.slice(bridgeAt + 1), 7, tarmac, 0.06));
  // dusty gravel shoulders either side of the seal
  scene.add(ribbon(BUS_ROUTE.slice(0, bridgeAt), 10.5, shoulder, 0.035));
  scene.add(ribbon(BUS_ROUTE.slice(bridgeAt + 2), 10.5, shoulder, 0.035));
  scene.add(ribbon(VILLAGE_LANE, 3.2, dirtRoad, 0.07));
  scene.add(ribbon(CART_TO_GHAT.slice(1), 2.8, dirtRoad, 0.06));
  // white edge lines and kilometre posts on the main road
  {
    const posts: THREE.BufferGeometry[] = [];
    let run = 0;
    for (let i = 1; i < BUS_ROUTE.length; i++) {
      const a = BUS_ROUTE[i - 1];
      const b = BUS_ROUTE[i];
      if (a.y === BRIDGE.y && b.y === BRIDGE.y) { run += dist(a, b); continue; }
      const L = dist(a, b);
      for (let s = (200 - run % 200) % 200; s < L; s += 200) {
        const t = s / L;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const nx = -(b.z - a.z) / L * 4.6;
        const nz = (b.x - a.x) / L * 4.6;
        posts.push(new THREE.BoxGeometry(0.25, 0.8, 0.25).translate(x + nx, groundHeight(x + nx, z + nz) + 0.4, z + nz));
      }
      run += L;
    }
    if (posts.length) {
      const m = new THREE.Mesh(mergeGeometries(posts)!, mat('#eeeae0', 0.8));
      m.castShadow = true;
      scene.add(m);
    }
  }
  for (const s of STREETS) scene.add(ribbon([s.a, s.b], s.w, paving, 0.06, 4));
  scene.add(ribbon([SPOT.cityGhatTop, { x: 66, z: 4 }], 6, paving, 0.06));

  // -------------------------------------------------------------------
  // The South Bridge: a steel truss on concrete piers
  {
    const deckL = BRIDGE.x1 - BRIDGE.x0;
    const concrete = mat('#a39d92', 0.9);
    const truss = mat('#c9cfcf', 0.45, { metalness: 0.6 });
    const mid = (BRIDGE.x0 + BRIDGE.x1) / 2;
    const deck = box(tarmac, deckL, 0.6, 8.5, mid, BRIDGE.y - 0.25, BRIDGE.z, scene);
    deck.receiveShadow = true;
    const nSpans = Math.round(deckL / 31);
    const spanL = deckL / nSpans;
    const spans: [number, number][] = [];
    for (let i = 0; i < nSpans; i++) spans.push([BRIDGE.x0 + i * spanL, BRIDGE.x0 + (i + 1) * spanL]);
    for (let i = 1; i < nSpans; i++) {
      const x = BRIDGE.x0 + i * spanL;
      box(concrete, 3, BRIDGE.y + 4, 5, x, (BRIDGE.y - 4) / 2, BRIDGE.z, scene);
    }
    // footpath rails
    for (const side of [-4.5, 4.5]) box(iron, deckL, 0.08, 0.08, mid, BRIDGE.y + 1.1, BRIDGE.z + side, scene);
    const bars: THREE.BufferGeometry[] = [];
    const bar = (ax: number, ay: number, bx: number, by: number, z: number) => {
      const L = Math.hypot(bx - ax, by - ay);
      const g = new THREE.BoxGeometry(L, 0.28, 0.28);
      g.rotateZ(Math.atan2(by - ay, bx - ax));
      g.translate((ax + bx) / 2, (ay + by) / 2, z);
      bars.push(g);
    };
    for (const [a, b] of spans) {
      for (const side of [-4.2, 4.2]) {
        const z = BRIDGE.z + side;
        const top = BRIDGE.y + 5.5;
        const y0 = BRIDGE.y + 0.1;
        const n = 6;
        for (let i = 0; i < n; i++) {
          const x0 = a + (b - a) * i / n;
          const x1 = a + (b - a) * (i + 1) / n;
          const arch = (x: number) => y0 + (top - y0) * Math.sin(Math.PI * (x - a) / (b - a));
          bar(x0, arch(x0), x1, arch(x1), z);
          bar(x0, y0, x1, y0, z);
          bar(x1, y0, x1, arch(x1), z);
          bar(x0, y0, x1, arch(x1), z);
        }
      }
    }
    const trussMesh = new THREE.Mesh(mergeGeometries(bars)!, truss);
    trussMesh.castShadow = true;
    scene.add(trussMesh);
    const sign = signBoard('တောင်ဘက်တံတား', 'South Bridge', '#1e3b5a', '#f2f2e6', 5, 1.3);
    sign.position.set(BRIDGE.x0 - 2, BRIDGE.y + 3.6, BRIDGE.z + 4.4);
    sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
  }

  // -------------------------------------------------------------------
  // Villages along the bus road (Thazin itself is the farm world, below)
  const tin = mat('#8b8f8c', 0.5, { metalness: 0.5 });
  const homeBuilder = new HomeBuilder(tex);
  {
    homeBuilder.place(scene, homeField.homes, groundHeight);
    const marks = new Landmarks(tex);
    for (const v of VILLAGES) {
      for (const lane of v.lanes) scene.add(ribbon(lane, 3.3, dirtRoad, 0.07));
      const face = Math.atan2(v.gate.x - v.x, v.gate.z - v.z);
      marks.pagoda(scene, v.pagoda.x, groundHeight(v.pagoda.x, v.pagoda.z), v.pagoda.z, face);
      block(v.pagoda.x, v.pagoda.z, 5.6, 5.6);
      marks.well(scene, v.well.x, groundHeight(v.well.x, v.well.z), v.well.z);
      block(v.well.x, v.well.z, 1.5, 1.5);
      marks.tea(scene, v.tea.x, groundHeight(v.tea.x, v.tea.z), v.tea.z, v.tea.r);
      block(v.tea.x + Math.sin(v.tea.r) * 1.35, v.tea.z + Math.cos(v.tea.r) * 1.35, 1.6, 1.6, 0);
      // the name board at the mouth of the lane, facing the road
      const at = (out: number, along: number) => ({ x: v.gate.x + v.n.x * out + v.t.x * along, z: v.gate.z + v.n.z * out + v.t.z * along });
      const b = at(8.5, -4);
      const y = groundHeight(b.x, b.z);
      const sign = signBoard(v.my, v.en, '#2f4a2f', '#f6f0d8', 3.4, 0.95);
      sign.position.set(b.x, y + 2.2, b.z);
      sign.rotation.y = Math.atan2(-v.n.x, -v.n.z);
      scene.add(sign);
      for (const e of [-1.5, 1.5]) box(darkWood, 0.12, 2.6, 0.12, b.x + v.t.x * e + v.n.x * 0.06, y + 1.2, b.z + v.t.z * e + v.n.z * 0.06, scene);
      // the bus stop: a post with a blue plate and a bench
      const g = new THREE.Group();
      g.position.set(v.stop.x, groundHeight(v.stop.x, v.stop.z), v.stop.z);
      g.rotation.y = Math.atan2(-v.n.x, -v.n.z);
      box(iron, 0.08, 2.7, 0.08, 0, 1.35, 0, g);
      const plate = signBoard('ကားမှတ်တိုင်', 'Bus Stop', '#1d4f9a', '#ffffff', 1.4, 0.45);
      plate.position.set(0, 2.45, 0.05);
      box(wood, 1.8, 0.08, 0.42, 1.6, 0.45, -0.5, g);
      for (const e of [0.9, 2.3]) box(darkWood, 0.08, 0.45, 0.36, e, 0.22, -0.5, g);
      g.add(plate);
      compact(g, [plate]);
      scene.add(g);
    }
  }
  {
    // village bus stop: a little shelter facing the road, a bench and the blue sign
    const stop = new THREE.Group();
    stop.position.set(SPOT.busStop.x, groundHeight(SPOT.busStop.x, SPOT.busStop.z), SPOT.busStop.z);
    for (const [x, z] of [[-1.6, -0.8], [1.6, -0.8], [-1.6, 0.8], [1.6, 0.8]]) box(darkWood, 0.15, 2.4, 0.15, x, 1.2, z, stop);
    const sr = new THREE.Mesh(roofGeometry(4.2, 2.6, 0.7), tin);
    sr.position.y = 2.4;
    stop.add(sr);
    box(wood, 2.8, 0.1, 0.5, 0, 0.5, 0.4, stop);
    box(darkWood, 3.2, 1.2, 0.06, 0, 1.4, -0.8, stop);
    box(iron, 0.08, 2.6, 0.08, 2.2, 1.3, 1.4, stop);
    const busSign = signBoard('သဇင်ရွာ ကားဂိတ်', 'Thazin Bus Stop', '#1d4f9a', '#ffffff', 1.8, 0.5);
    busSign.position.set(2.2, 2.5, 1.46);
    stop.add(busSign);
    compact(stop, [busSign]);
    scene.add(stop);
    for (const [x, z] of [[-1.6, -0.8], [1.6, -0.8], [-1.6, 0.8], [1.6, 0.8]]) block(SPOT.busStop.x + x, SPOT.busStop.z + z, 0.15, 0.15, 0.1);
    // the village road sign where the lane meets the main road
    const sign = signBoard('သဇင်ရွာ', 'Thazin Village', '#2f4a2f', '#f6f0d8', 3, 0.9);
    sign.position.set(-247.5, groundHeight(-247.5, 52.5) + 2.3, 52.5);
    scene.add(sign);
    box(darkWood, 0.12, 2.3, 0.12, -247.5, groundHeight(-247.5, 52.5) + 1.15, 52.4, scene);
  }

  // jetties (ghats) on both banks
  const jetty = (x0: number, x1: number, z: number, y: number) => {
    const g = new THREE.Group();
    const L = x1 - x0;
    box(wood, L, 0.18, 3, (x0 + x1) / 2, y, z, g);
    for (let x = x0 + 1; x < x1; x += 3) for (const s of [-1.3, 1.3]) box(darkWood, 0.2, 4, 0.2, x, y - 2, z + s, g);
    for (let x = x0; x < x1; x += 0.6) box(darkWood, 0.55, 0.04, 3, x + 0.3, y + 0.1, z, g);
    compact(g, []);
    scene.add(g);
  };
  jetty(SPOT.villageJetty.x0, SPOT.villageJetty.x1, SPOT.villageJetty.z, SPOT.villageJetty.y);
  jetty(SPOT.cityJetty.x0, SPOT.cityJetty.x1, SPOT.cityJetty.z, SPOT.cityJetty.y);
  {
    const sign = signBoard('ကူးတို့ဆိပ်', 'Ferry Ghat', '#1d4a52', '#f4f1e4', 2.6, 0.8);
    sign.position.set(SPOT.villageJetty.x0 + 0.5, SPOT.villageJetty.y + 2.1, -1.8);
    sign.rotation.y = Math.PI / 2;
    scene.add(sign);
    const sign2 = signBoard('မန္တလေး ကူးတို့ဆိပ်', 'Mandalay Ferry Ghat', '#1d4a52', '#f4f1e4', 3.4, 0.9);
    sign2.position.set(61.2, 3.2, -1.8);
    sign2.rotation.y = -Math.PI / 2;
    scene.add(sign2);
    box(darkWood, 0.15, 2.6, 0.15, SPOT.villageJetty.x0, SPOT.villageJetty.y + 1, -1, scene);
    box(darkWood, 0.15, 2.6, 0.15, 61.2, BANK_Y + 1.1, -1, scene);
  }

  // moored long-tail boats and cargo boats along both banks
  {
    const boats = boatFleet(darkWood, wood, mat('#2e5a6e', 0.7), mat('#b8a07a', 0.9));
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let k = 0;
    for (let i = 0; i < 40; i++) {
      const side = i < 20 ? -1 : 1;
      const z = -300 + (i % 20) * 34 + (r() - 0.5) * 14;
      if (Math.abs(z) < 14 || Math.abs(z - BRIDGE.z) < 20) continue;
      if (side < 0 && farmOutside(RIVER.cx - RIVER.half, z) < 0 && Math.abs(z) < 30) continue;
      const big = r() < 0.3;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.4 + (r() < 0.5 ? 0 : Math.PI));
      m4.compose(new THREE.Vector3(RIVER.cx + side * (RIVER.half - (big ? 6 : 2.5)), 0.05, z), q, new THREE.Vector3(1, 1, 1));
      boats.place(big ? 1 : 0, m4);
      k++;
    }
    void k;
    boats.add(scene);
  }

  // -------------------------------------------------------------------
  // Mandalay
  const special: Rect[] = [];
  const reserve = (x: number, z: number, w: number, d: number) => special.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  const inRect = (x: number, z: number, rr: Rect, pad = 0) => x > rr.x0 - pad && x < rr.x1 + pad && z > rr.z0 - pad && z < rr.z1 + pad;

  // the rice brokerage (ဆန်ပွဲရုံ) on the corner of Merchant Street and the bus station road
  {
    const g = new THREE.Group();
    g.position.set(SPOT.brokerage.x, BANK_Y, SPOT.brokerage.z);
    const wall = mat('#d8c6a0', 0.9);
    box(wall, 16, 6, 10, 0, 3, -1, g);
    const roof = new THREE.Mesh(roofGeometry(18, 12, 3), mat('#6b4b35', 0.8));
    roof.position.set(0, 6, -1);
    roof.castShadow = true;
    g.add(roof);
    // open front with an awning, sacks stacked inside, the big scale
    box(darkWood, 16.4, 0.2, 3.4, 0, 3.4, 5.6, g).rotation.x = -0.12;
    for (const x of [-7.8, -2.6, 2.6, 7.8]) box(darkWood, 0.25, 3.4, 0.25, x, 1.7, 7.1, g);
    box(mat('#9c917c', 1), 16, 0.3, 3.2, 0, 0.15, 5.4, g);
    const sackG = new THREE.CapsuleGeometry(0.3, 0.55, 4, 8).rotateZ(Math.PI / 2).scale(1, 0.7, 1);
    const sacks = new THREE.InstancedMesh(sackG, mat('#efe9da', 0.95), 40);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 40; i++) {
      m4.makeTranslation(-7 + (i % 8) * 1.1 + (Math.floor(i / 8) % 2) * 0.5, 0.65 + Math.floor(i / 8) * 0.42, 1.5 + (i % 3) * 0.1);
      sacks.setMatrixAt(i, m4);
    }
    sacks.castShadow = true;
    g.add(sacks);
    const sign = signBoard('ဒေါ်မြင့် ဆန်ပွဲရုံ', 'Daw Myint Rice Brokerage', '#7d2a1e', '#ffe9b0', 7, 1.6);
    sign.position.set(0, 5, 7.2);
    g.add(sign);
    compact(g, [sacks, sign]);
    scene.add(g);
    colliders.push({ x0: SPOT.brokerage.x - 8.2, x1: SPOT.brokerage.x + 8.2, z0: SPOT.brokerage.z - 6.2, z1: SPOT.brokerage.z + 3.2 });
    reserve(SPOT.brokerage.x, SPOT.brokerage.z + 1, 20, 18);
    // the platform scale out front
    const scaleG = new THREE.Group();
    scaleG.position.set(SPOT.scale.x, BANK_Y + 0.3, SPOT.scale.z);
    box(iron, 1.4, 0.12, 1.1, 0, 0.08, 0, scaleG);
    box(iron, 0.1, 1.3, 0.1, -0.6, 0.7, -0.5, scaleG);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 18).rotateX(Math.PI / 2), white);
    dial.position.set(-0.6, 1.4, -0.45);
    scaleG.add(dial);
    scene.add(scaleG);
  }

  // timber shop across the street: stacked planks under a lean-to
  {
    const g = new THREE.Group();
    g.position.set(SPOT.timber.x, BANK_Y, SPOT.timber.z);
    box(mat('#bfa27a', 0.9), 12, 4.5, 8, 0, 2.25, 2, g);
    box(darkWood, 12.6, 0.2, 4, 0, 3.6, -3.4, g).rotation.x = 0.15;
    for (const x of [-6, 0, 6]) box(darkWood, 0.2, 3.5, 0.2, x, 1.75, -5.2, g);
    const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 0.08, 0.3), mat('#b07a48', 0.7), 48);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 48; i++) {
      m4.makeTranslation(-4 + Math.floor(i / 24) * 5.2, 0.3 + (Math.floor(i / 4) % 6) * 0.1, -3.3 + (i % 4) * 0.32);
      planks.setMatrixAt(i, m4);
    }
    planks.castShadow = true;
    g.add(planks);
    const sign = signBoard('သစ်ဆိုင်', 'Timber', '#5b3a1e', '#ffe9b0', 4, 1.1);
    sign.position.set(0, 4.3, -1.95);
    sign.rotation.y = Math.PI;
    g.add(sign);
    compact(g, [planks, sign]);
    scene.add(g);
    colliders.push({ x0: SPOT.timber.x - 6.2, x1: SPOT.timber.x + 6.2, z0: SPOT.timber.z - 2.2, z1: SPOT.timber.z + 6.2 });
    reserve(SPOT.timber.x, SPOT.timber.z, 14, 14);
  }

  // riverside market above the city ghat: rows of stalls with tarps
  {
    const n = 18;
    const tops = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.08, 3), mat('#ffffff', 0.8), n);
    const tables = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.9, 1.4), mat('#ffffff', 0.95), n);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.04, 2.5, 5), bamboo, n * 4);
    const skirt = ['#7a5636', '#a8453a', '#3d6a8c', '#8a6a44', '#4f7a55', '#6d5034'];
    const tarp = ['#2f6aa8', '#c4462f', '#e0a43a', '#3d8a5a', '#8a3f8c'];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 6);
      const x = 72 + (i % 6) * 3.6;
      const z = -6 - row * 4.6 + (row === 0 ? 0 : 0);
      const zz = row === 2 ? 15 : z;
      q.setFromEuler(new THREE.Euler(0.12, 0, 0));
      m4.compose(new THREE.Vector3(x, BANK_Y + 2.5, zz), q, new THREE.Vector3(1, 1, 1));
      tops.setMatrixAt(i, m4);
      tops.setColorAt(i, new THREE.Color(tarp[i % tarp.length]));
      m4.makeTranslation(x, BANK_Y + 0.45, zz);
      tables.setMatrixAt(i, m4);
      tables.setColorAt(i, new THREE.Color(skirt[(i * 5) % skirt.length]));
      for (let k = 0; k < 4; k++) {
        const back = k > 1;
        m4.makeTranslation(x + (k % 2 ? 1.5 : -1.5), BANK_Y + (back ? 1.38 : 1.05), zz + (back ? -1.4 : 1.4));
        posts.setMatrixAt(i * 4 + k, m4);
      }
      block(x, zz, 2.8, 1.6, 0.1);
    }
    for (const m of [tops, tables, posts]) { m.castShadow = true; scene.add(m); }
    // produce on the tables
    // three heaps a stall, stacked like cannon balls, one kind of fruit or vegetable to a heap
    const PILE: [number, number, number][] = [];
    for (let level = 0, side = 4; side > 1; side--, level++) for (let i = 0; i < side; i++) for (let k = 0; k < side; k++) PILE.push([(i - (side - 1) / 2) * 0.17, level * 0.12, (k - (side - 1) / 2) * 0.17]);
    const veg = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.092, 1), mat('#ffffff', 0.6), n * 3 * PILE.length);
    const vc = ['#c4402a', '#d99a2e', '#5f8a3a', '#7a3b2a', '#dcd0a8', '#6a2f55', '#8fa84a', '#c96a2a'];
    let vi = 0;
    for (let s = 0; s < n; s++) for (let heap = 0; heap < 3; heap++) {
      const zz = s >= 12 ? 15 : -6 - Math.floor(s / 6) * 4.6;
      const tint = new THREE.Color(vc[(s * 3 + heap * 2 + (s >> 2)) % vc.length]);
      for (const [px, py, pz] of PILE) {
        m4.makeTranslation(72 + (s % 6) * 3.6 - 0.85 + heap * 0.85 + px + (r() - 0.5) * 0.03, BANK_Y + 0.97 + py, zz + pz + (r() - 0.5) * 0.03);
        veg.setMatrixAt(vi, m4);
        veg.setColorAt(vi++, tint.clone().multiplyScalar(0.85 + r() * 0.3));
      }
    }
    scene.add(veg);
    // big market umbrellas, and baskets of produce on the ground between the stalls
    const umb = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 0.55, 12, 1, true).translate(0, 2.75, 0), mat('#ffffff', 0.85, { side: THREE.DoubleSide }), 12);
    const umbPole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 5).translate(0, 1.3, 0), iron, 12);
    const basket = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.38, 0.3, 0.32, 12).translate(0, 0.16, 0), mat('#a8834e', 0.95), 48);
    const heap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, 0.3, 0), mat('#ffffff', 0.75), 48);
    const umbColors = ['#d23a2a', '#f0c030', '#2a7ac0', '#30905a', '#f2f2f2'];
    const heapColors = ['#e8452a', '#f2c23a', '#6aa83c', '#e0d0a8', '#7a3a8a', '#f08a30', '#c8302a'];
    for (let i = 0; i < 12; i++) {
      const x = 72 + (i % 6) * 3.6 + 1.8;
      const z = i < 6 ? -10.6 : 17.8;
      m4.makeTranslation(x, BANK_Y, z);
      umb.setMatrixAt(i, m4);
      umb.setColorAt(i, new THREE.Color(umbColors[i % umbColors.length]));
      umbPole.setMatrixAt(i, m4);
    }
    for (let i = 0; i < 48; i++) {
      const x = 71 + (i % 12) * 1.75 + (r() - 0.5) * 0.3;
      const z = [-12.2, -9, 13.4, 17.4][Math.floor(i / 12)] + (r() - 0.5) * 0.4;
      m4.makeTranslation(x, BANK_Y, z);
      basket.setMatrixAt(i, m4);
      heap.setMatrixAt(i, m4);
      heap.setColorAt(i, new THREE.Color(heapColors[Math.floor(r() * heapColors.length)]));
    }
    for (const m of [umb, umbPole, basket, heap]) { m.castShadow = true; scene.add(m); }
    reserve(83, -1, 26, 30);
    const sign = signBoard('ကမ်းနားဈေး', 'Riverside Market', '#7a4a1e', '#fff1cc', 4, 1.1);
    sign.position.set(71, 3.4, -10);
    sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
    box(darkWood, 0.15, 3, 0.15, 71.2, BANK_Y + 1.5, -11.6, scene);
    // a goods-unloading yard on the bank
    const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.8, 1), mat('#8a6a44', 0.9), 10);
    for (let i = 0; i < 10; i++) { m4.makeTranslation(73 + (i % 5) * 1.1, BANK_Y + 0.4 + Math.floor(i / 5) * 0.8, -20); crates.setMatrixAt(i, m4); }
    crates.castShadow = true;
    scene.add(crates);
    block(75.2, -20, 5.6, 1.4);
  }

  // the town bus station: a long shed with a red roof
  {
    const g = new THREE.Group();
    g.position.set(SPOT.busStation.x, BANK_Y, SPOT.busStation.z);
    for (let x = -12; x <= 12; x += 6) for (const z of [-3, 3]) box(iron, 0.3, 4.4, 0.3, x, 2.2, z, g);
    const roof = box(mat('#a3312a', 0.6), 27, 0.3, 8, 0, 4.5, 0, g);
    roof.rotation.x = 0.06;
    box(mat('#9a948a', 1), 26, 0.25, 5, 0, 0.12, 0, g);
    const sign = signBoard('မန္တလေး မြို့ကားဂိတ်', 'Mandalay Bus Station', '#a3312a', '#ffffff', 7, 1.4);
    sign.position.set(0, 5.4, -4.05);
    sign.rotation.y = Math.PI;
    g.add(sign);
    compact(g, [sign]);
    scene.add(g);
    reserve(SPOT.busStation.x, SPOT.busStation.z, 34, 20);
    for (let x = -12; x <= 12; x += 6) for (const z of [-3, 3]) block(SPOT.busStation.x + x, SPOT.busStation.z + z, 0.3, 0.3, 0.2);
  }

  // the palace, the hill, the temples of white shrines and U Bein Bridge
  const clock = { value: 0 };
  const landmarks = buildLandmarks({
    scene, level: BANK_Y, ground: groundHeight, ripples, signBoard, minutes: clock,
    ribbon: (path, width, kind, lift) => ribbon(path, width, kind === 'tarmac' ? tarmac : kind === 'lane' ? dirtRoad : shoulder, lift),
    terrain: (key, weights) => terrainMaterial(key, cover, weights),
  });
  reserve(PALACE.x, PALACE.z, (SPOT.palace.outer + 17) * 2, (SPOT.palace.outer + 15.5) * 2);

  // the tall buildings of the business quarter take their lots first, then
  // the streets fill up round them: shophouses, pavements, wires, stalls
  for (const t of TOWERS) {
    const rr = { x0: t.x - t.w / 2 - 0.6, x1: t.x + t.w / 2 + 0.6, z0: t.z - t.d / 2 - 0.6, z1: t.z + t.d / 2 + 0.6 };
    special.push({ x0: rr.x0 - 0.8, x1: rr.x1 + 0.8, z0: rr.z0 - 0.8, z1: rr.z1 + 0.8 });
    colliders.push({ x0: rr.x0 + 0.3, x1: rr.x1 - 0.3, z0: rr.z0 + 0.3, z1: rr.z1 - 0.3, h: towerHeight(t) });
  }
  // moods that go out at night have a street of their own by the moat
  let nights: NightStreet | null = null;
  if (mood === 'farm') {
    nights = buildNightStreet(scene, BANK_Y);
    colliders.push(...nights.solids);
    special.push({ x0: STREET.x0 - 1, x1: STREET.x1 + 1, z0: STREET.front - 3, z1: STREET.back + 1.5 });
  }
  buildTowers(scene, TOWERS, BANK_Y, (t) => signBoard(t.my, t.en, '#22303a', '#f4e6c0', 6, 1.3), (n) => TOWER_STAIRS.find(([m]) => m === n)?.[1] ?? null);
  const old = buildCity(scene, { taken: special, colliders, paving }, {
    seed: 1859, // the year King Mindon's city was finished
    streets: TOWN_STREETS, towers: TOWERS, old: true, blocks: [], prefix: '', roofs: ROOFS_USED,
    cleared: [
      ...MARKETS.map((m) => ({ x0: m.x - m.hx - 6, x1: m.x + m.hx + 9, z0: m.z - m.hz - 2, z1: m.z + m.hz + 2 })),
      // the car showroom on 26th Street, across from the moat
      SHOWROOM_LOT,
      // Strand Road, along the river
      { x0: 40, x1: 69, z0: -400, z1: -60 }, { x0: 40, x1: 72.5, z0: -60, z1: -8 }, { x0: 40, x1: 73.5, z0: 9, z1: 200 }, { x0: 66, x1: 100, z0: 112, z1: 124 },
    ],
  });

  // the newer town east of the moat, with its hotels and condominiums, and Pathein Gyi
  const lotOf = (t: Tower, pad: number): Rect => ({ x0: t.x - t.w / 2 - pad, x1: t.x + t.w / 2 + pad, z0: t.z - t.d / 2 - pad, z1: t.z + t.d / 2 + pad });
  for (const t of EAST_TOWERS) colliders.push({ ...lotOf(t, 0.3), h: towerHeight(t) });
  for (const m of MARKETS) special.push({ x0: m.x - m.hx - 1, x1: m.x + m.hx + 9, z0: m.z - m.hz - 2, z1: m.z + m.hz + 2 });
  special.push(SHOWROOM_LOT);
  const fair = MARKETS.find((m) => m.id === 'patheingyi')!;
  const east: Rect[] = [
    ...EAST_TOWERS.map((t) => lotOf(t, 3)), CLOCK_SQUARE,
    ...PONDS.map((p) => ({ x0: p.x - p.rx - 4, x1: p.x + p.rx + 4, z0: p.z - p.rz - 4, z1: p.z + p.rz + 4 })),
    { x0: TOWN_PAGODA.x - TOWN_PAGODA.half - 1, x1: TOWN_PAGODA.x + TOWN_PAGODA.half + 1, z0: TOWN_PAGODA.z - TOWN_PAGODA.half - 1, z1: TOWN_PAGODA.z + TOWN_PAGODA.half + 1 },
    { x0: fair.x - fair.hx - 9, x1: fair.x + fair.hx + 1, z0: fair.z - fair.hz - 1, z1: fair.z + fair.hz + 1 },
  ];
  special.push(...east);
  buildTowers(scene, EAST_TOWERS, BANK_Y, (t) => {
    const board = signBoard(t.my, t.en, '#22303a', '#f4e6c0', 9, 1.9);
    floodlit(board.material as THREE.MeshStandardMaterial, '#ffffff', 0.7);
    // the name again in lights along the roof
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(13, 3.55), board.material);
    const a = t.face * Math.PI / 2, out = (t.face % 2 ? t.w : t.d) / 2 * (t.floors >= 10 ? 0.72 : 1) + 0.3;
    roof.position.set(t.x + Math.sin(a) * out, BANK_Y + towerHeight(t) + 2.6, t.z + Math.cos(a) * out);
    roof.rotation.y = a;
    scene.add(roof);
    return board;
  });
  const city = joinCities([old, buildCity(scene, {
    // the road round the moat keeps its own verge
    taken: [...east, { x0: 352, x1: 371.5, z0: -365, z1: -112.6 }], colliders, paving,
  }, { seed: 1904, streets: EAST_STREETS.map((s) => (s.a.x === TOWN_GATE ? { ...s, a: { ...s.a, x: TOWN_GATE + 20 } } : s)), // no houses round the wide crossing
     towers: EAST_TOWERS, old: false, blocks: EAST_BLOCKS, prefix: 'east-', cleared: [] })]);

  // stairs up the outside of the business quarter's buildings, and their roofs
  const climbs = new ClimbField(layClimbs(BANK_Y, old.roofs), BANK_Y);
  drawClimbs(scene, climbs.climbs);

  // -------------------------------------------------------------------
  // Trees: broadleaf and palms, thick on the hills, sparse in town
  const treeTrunks: P2[] = [];
  {
    const max = 4600, more = 4400;
    const trunkG = new THREE.CylinderGeometry(0.18, 0.3, 1, 6).translate(0, 0.5, 0);
    // a clumpy crown: several lumpy blobs, so it reads as leaves, not a ball
    const blob = (r0: number, x: number, y: number, z: number, seed: number, detail = 1) => {
      const g = new THREE.IcosahedronGeometry(r0, detail);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vy = p.getY(i);
        const vz = p.getZ(i);
        const n = 1 + 0.16 * Math.sin(vx * 9 + seed) * Math.sin(vy * 8 + seed * 2) * Math.sin(vz * 10 - seed) + 0.08 * Math.sin((vx + vz) * 17 + seed);
        p.setXYZ(i, vx * n, vy * n * 0.85, vz * n);
      }
      return g.translate(x, y, z);
    };
    const crownG = mergeVertices(mergeGeometries([
      blob(1, 0, 1.15, 0, 1), blob(0.78, 0.62, 0.72, 0.3, 2), blob(0.74, -0.58, 0.78, -0.35, 3), blob(0.62, -0.05, 0.68, 0.62, 5),
    ])!.deleteAttribute('normal').deleteAttribute('uv'));
    crownG.computeVertexNormals();
    const PLAIN = 170;
    const farCrownG = mergeVertices(mergeGeometries([
      blob(1.12, 0, 1.15, 0, 1, 0), blob(0.88, 0.62, 0.72, 0.3, 2, 0), blob(0.84, -0.58, 0.78, -0.35, 3, 0), blob(0.7, -0.05, 0.68, 0.62, 5, 0),
    ])!.deleteAttribute('normal').deleteAttribute('uv'));
    farCrownG.computeVertexNormals();
    const frondG = (() => {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 8; i++) {
        const leaf = new THREE.BoxGeometry(0.35, 0.05, 2.6).translate(0, 0, 1.3).rotateX(0.45).rotateY(i / 8 * Math.PI * 2);
        parts.push(leaf);
      }
      return mergeGeometries(parts)!;
    })();
    const trunks = new THREE.InstancedMesh(trunkG, mat('#5a4531', 0.95), max + more);
    const crowns = new THREE.InstancedMesh(crownG, mat('#ffffff', 0.9), max + more);
    const palms = new THREE.InstancedMesh(frondG, mat('#5f8a3a', 0.85, { side: THREE.DoubleSide }), 1500);
    const palmTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1, 6).translate(0, 0.5, 0), mat('#6d5a44', 0.95), 1500);
    let n = 0;
    let np = 0;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const greens = ['#4f7a35', '#5d8a3c', '#3f6a2e', '#6b9442', '#476f33'];
    const rain: THREE.Matrix4[] = [];
    const tamarind: THREE.Matrix4[] = [];
    const toddy: THREE.Matrix4[] = [];
    const rainTint: THREE.Color[] = [];
    const tamarindTint: THREE.Color[] = [];
    const leafTints = ['#ffffff', '#e8f2d8', '#f4ffe0', '#d8e6c4', '#fff6dc'];
    const newRoads = NEW_ROADS.filter((s) => s.id === 'kanlal' || s.id === 'highway' || s.id === 'ring' || s.id === 'yankin' && s.line !== YANKIN_ROAD);
    /** Close enough to where the player goes to deserve a detailed tree. */
    const seen = (x: number, z: number) => {
      if (x > 40 && x < 140 && strandGap(x, z) < 60) return true;
      if (x > 40 && x < 330 && z > -105 && z < 120) return true; // town
      if (x > 360 && z > -360) {
        const reach = Math.hypot(x - YANKIN.x, z - YANKIN.z) < YANKIN.r + 6 ? 12 : 34;
        return EAST_STREETS.some((s) => segDistance({ x, z }, s.a, s.b).d < reach) || newRoads.some((s) => lineGap(x, z, s.line) < reach) || lineGap(x, z, YANKIN_ROAD) < 12
          || Math.abs(z - YANKIN_STAIR.z) < 13 && x > YANKIN_STAIR.x0 - 10 && x < YANKIN_STAIR.x1;
      }
      if (x > 60 && z < -400) return Math.abs(x - STAIR.x) < 13 && z > STAIR.z1 - 12 || lineGap(x, z, HILL_ROAD) < 13;
      if (VILLAGES.some((v) => Math.hypot(x - v.x, z - v.z) < v.r + 40)) return true;
      if (farmOutside(x, z) < 70) return true;
      for (let i = 1; i < BUS_ROUTE.length; i++) {
        const a = BUS_ROUTE[i - 1];
        const b = BUS_ROUTE[i];
        if (x < Math.min(a.x, b.x) - 60 || x > Math.max(a.x, b.x) + 60 || z < Math.min(a.z, b.z) - 60 || z > Math.max(a.z, b.z) + 60) continue;
        if (segDistance({ x, z }, a, b).d < 60) return true;
      }
      return false;
    };
    const bad = (x: number, z: number) => {
      if (Math.abs(x - RIVER.cx) < RIVER.half + 4) return true;
      if (farmOutside(x, z) < 3) return true; // the village has its own trees
      for (let i = 1; i < BUS_ROUTE.length; i++) {
        const a = BUS_ROUTE[i - 1];
        const b = BUS_ROUTE[i];
        if (x < Math.min(a.x, b.x) - 8 || x > Math.max(a.x, b.x) + 8 || z < Math.min(a.z, b.z) - 8 || z > Math.max(a.z, b.z) + 8) continue;
        if (segDistance({ x, z }, a, b).d < 7) return true;
      }
      for (const s of STREETS) if (segDistance({ x, z }, s.a, s.b).d < s.w / 2 + 2) return true;
      if (mood === 'farm' && onField(x, z)) return true; // the festival field
      for (const c of colliders) if (inRect(x, z, c, 1.5)) return true;
      for (const s of special) if (inRect(x, z, s, 1)) return true;
      if (paddyAt(x, z, 1.5)) return true;
      if (x > 40 && kept(x, z, 1)) return true;
      // the brow of the hill is open to the view
      if (x > 60 && z < -400) { const up = hillHeight(x, z); if (up > 74 || up > 50 && z > SUMMIT.z - 10) return true; }
      if (x > 1695 && z > -400 && z < -80 && hillHeight(x, z) > 36) return true;
      for (const v of VILLAGES) {
        if (Math.hypot(x - v.x, z - v.z) > v.r + 30) continue;
        if (Math.hypot(x - v.x, z - v.z) < 16) return true;
        for (const h of v.homes) if (Math.hypot(x - h.x, z - h.z) < 6.6) return true;
        for (const l of v.lanes) for (let i = 1; i < l.length; i++) if (segDistance({ x, z }, l[i - 1], l[i]).d < 2.8) return true;
        if (Math.hypot(x - v.stop.x, z - v.stop.z) < 5) return true;
      }
      if (Math.hypot(x - SPOT.busCartPark.x, z - SPOT.busCartPark.z) < 8) return true;
      if (x > 60 && x < 318 && z > -100 && z < 108) return r() > 0.12; // town: a few street trees
      return false;
    };
    /** Trees over the land from x0 to x1, until so many of either kind stand. */
    const grow = (r: () => number, x0: number, x1: number, tries: number, max: number, maxPalms: number) => { for (let i = 0; i < tries && n < max; i++) {
      const x = x0 + 10 + r() * (x1 - x0 - 20);
      const z = WORLD.z0 + 10 + r() * (WORLD.z1 - WORLD.z0 - 20);
      const h = groundHeight(x, z);
      const dense = h > BANK_Y + 4;
      if (h > 95) continue; // bare rock near the tops
      const nearVillage = VILLAGES.some((v) => Math.hypot(x - v.x, z - v.z) < v.r + 14);
      if (!dense && !nearVillage && r() > 0.12) continue;
      if (bad(x, z)) continue;
      if (x > 360 && r() > 0.25 && EAST_BLOCKS.some((b) => inRect(x, z, b))) continue; // the new town: a few in the yards
      const palm = !dense && r() < 0.55 && np < maxPalms;
      const s = 0.8 + r() * 0.8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
      // land for sale is cleared; last, so that every other tree stays where it was
      if (reserved(x, z, 3.5)) continue;
      if (h < 40) treeTrunks.push({ x, z });
      if (seen(x, z)) {
        // near the road, the villages and the town: the Blender-made trees
        if (palm) {
          const H = 9 + r() * 6;
          toddy.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3(H, H, H)));
        } else {
          const H = 6 + r() * 5;
          const wide = 0.9 + r() * 0.35;
          const list = r() < 0.5 ? rain : tamarind;
          list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h - 0.1, z), q, new THREE.Vector3(H * wide, H, H * wide)));
          (list === rain ? rainTint : tamarindTint).push(new THREE.Color(leafTints[Math.floor(r() * leafTints.length)]));
        }
        continue;
      }
      if (palm) {
        const th = 7 + r() * 5;
        m4.compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3(1, th, 1));
        palmTrunks.setMatrixAt(np, m4);
        m4.compose(new THREE.Vector3(x, h + th, z), q, new THREE.Vector3(s, s, s));
        palms.setMatrixAt(np, m4);
        np++;
      } else {
        const th = 2.2 + r() * 2.5;
        m4.compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3(s, th, s));
        trunks.setMatrixAt(n, m4);
        m4.compose(new THREE.Vector3(x, h + th - 0.6, z), q, new THREE.Vector3(s * 2.2, s * 2.2, s * 2.2));
        crowns.setMatrixAt(n, m4);
        crowns.setColorAt(n, new THREE.Color(greens[Math.floor(r() * greens.length)]));
        n++;
      }
    } };
    grow(r, WORLD.x0, OLD_EAST, 47000, max, 900);
    grow(rng(64), OLD_EAST - 20, WORLD.x1, 42000, n + more, 1500);
    for (const t of [...city.trees, ...landmarks.trees]) {
      if (reserved(t.x, t.z, 8)) continue; // its crown would hang across a gate
      const wide = t.height * (0.8 + r() * 0.2);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
      const list = r() < 0.6 ? rain : tamarind;
      list.push(new THREE.Matrix4().compose(new THREE.Vector3(t.x, groundHeight(t.x, t.z), t.z), q, new THREE.Vector3(wide, t.height, wide)));
      (list === rain ? rainTint : tamarindTint).push(new THREE.Color(leafTints[Math.floor(r() * leafTints.length)]));
    }
    trunks.count = crowns.count = n;
    palms.count = palmTrunks.count = np;
    plantTrees(scene, 'rain', rain, rainTint);
    plantTrees(scene, 'tamarind', tamarind, tamarindTint);
    plantTrees(scene, 'toddy', toddy);
    // further off a crown is a rounder, plainer shape: a quarter of the triangles
    const farCrowns = new THREE.InstancedMesh(farCrownG, crowns.material, n);
    farCrowns.instanceMatrix = crowns.instanceMatrix;
    farCrowns.instanceColor = crowns.instanceColor;
    for (const m of [trunks, crowns, palms, palmTrunks, farCrowns]) {
      m.castShadow = true;
      m.receiveShadow = true;
      for (const part of bySquare(m, 220)) {
        if (m === crowns) part.userData.reach = PLAIN + 2;
        if (m === farCrowns) part.userData.from = PLAIN;
        scene.add(part);
      }
      m.dispose();
    }
  }

  // Solid things by 16 m square, so a step only looks at its neighbours.
  const cells = new Map<string, Rect[]>();
  const CELL = 16;
  const file = (c: Rect) => {
    for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++) for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) {
      const k = `${i},${j}`;
      const list = cells.get(k);
      if (list) list.push(c); else cells.set(k, [c]);
    }
  };
  if (mood === 'farm') colliders.push(...FAIR_SOLIDS);
  colliders.forEach(file);
  landmarks.solids.forEach(file);
  for (const t of treeTrunks) file({ x0: t.x - 0.42, x1: t.x + 0.42, z0: t.z - 0.42, z1: t.z + 0.42 });
  /** Something solid here; with a height, only what stands taller than that (trunks and low things aside). */
  const solid = (x: number, z: number, y?: number) => cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some((c) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && (y === undefined || (c.h ?? 0) > y)) ?? false;

  // -------------------------------------------------------------------
  /** Raised floors: the brokerage front. */
  const platforms = [
    { x0: SPOT.brokerage.x - 8, x1: SPOT.brokerage.x + 8, z0: SPOT.brokerage.z + 3.8, z1: SPOT.brokerage.z + 7, y: BANK_Y + 0.3 },
  ];
  const jetties = [SPOT.villageJetty, SPOT.cityJetty];
  /** Ground height for walking: jetties are walkable over the water; in the village the farm's own floors and stairs count. */
  function surface(x: number, z: number, feet = 0) {
    for (const j of jetties) if (x >= j.x0 && x <= j.x1 && Math.abs(z - j.z) < 1.5) return j.y + 0.1;
    for (const p of platforms) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p.y;
    if (inFarm(x, z)) {
      const f = toFarm(x, z);
      return farmSurface(f.x, f.z, feet - VILLAGE.y).h + VILLAGE.y;
    }
    const built = landmarks.surface(x, z);
    if (built !== null) return Math.max(built, roadTop(x, z));
    // the bridge deck and its approaches
    if (Math.abs(z - BRIDGE.z) < 4.2 && x > BRIDGE.x0 && x < BRIDGE.x1) return BRIDGE.y + 0.06;
    return Math.max(city.kerb(x, z) ?? groundHeight(x, z), roadTop(x, z), homeField.surface(x, z, feet), climbs.surface(x, z, feet));
  }

  function walkable(x: number, z: number, feet = 0) {
    if (x < WORLD.x0 + 5 || x > WORLD.x1 - 5 || z < WORLD.z0 + 5 || z > WORLD.z1 - 5) return false;
    const onJetty = jetties.some((j) => x >= j.x0 && x <= j.x1 + 0.4 && Math.abs(z - j.z) < 1.5);
    if (onJetty) return true;
    if (inFarm(x, z)) {
      const f = toFarm(x, z);
      return !farmBlocked(f.x, f.z, feet - VILLAGE.y);
    }
    if (x > BRIDGE.x0 - 1 && x < BRIDGE.x1 + 1 && Math.abs(z - BRIDGE.z) < 4.0) return true;
    const up = climbs.walkable(x, z, feet);
    if (up !== null) return up;
    const built = landmarks.walkable(x, z, feet);
    if (built === false) return false;
    if (built === null && groundHeight(x, z) < 0.35) return false;
    return !solid(x, z) && !homeField.blocked(x, z, feet);
  }

  /** What is underfoot, for the sound of a step and how fast it is walked. */
  function footing(x: number, z: number, feet: number): { kind: Surface; stairs: boolean } {
    if (inFarm(x, z)) {
      const f = toFarm(x, z);
      return farmSurface(f.x, f.z, feet - VILLAGE.y);
    }
    return { kind: 'dirt', stairs: climbs.stairs(x, z, feet) };
  }

  /** What part of a building a point is in, for keeping the camera on the player's side of walls. */
  function room(x: number, y: number, z: number) {
    if (inFarm(x, z)) {
      const f = toFarm(x, z);
      return farmHomes.room(f.x, y - VILLAGE.y, f.z);
    }
    const r = homeField.room(x, y, z);
    if (r) return r;
    if (nights?.roofed(x, y, z)) return 'wall';
    if (inShowroom(x, z, y - BANK_Y - SHOWROOM_FLOOR)) return 'showroom';
    // under a market stall's tarp the camera stays under it too
    if (x > 70 && x < 92 && y > BANK_Y + 2.15 && y < BANK_Y + 3.1 && [-6, -10.6, 15].some((row) => Math.abs(z - row) < 1.7)) return 'wall';
    return x > 60 && solid(x, z, y - groundHeight(x, z)) ? 'wall' : '';
  }

  // -------------------------------------------------------------------
  // Lamps: village lanes and porches, and the posts the town draws itself
  const lampGlow = farm.lanternGlow;
  const lamps: Lamp[] = [];
  {
    const at = (x: number, z: number) => groundHeight(x, z);
    const posts: Post[] = [];
    for (const v of VILLAGES) {
      posts.push(...v.lanes.flatMap((l) => postsAlong(l, 36, 2.4, at, false, (x, z) => !solid(x, z) && !homeField.blocked(x, z, at(x, z)))));
      lamps.push(...porchBulbs(v.homes, at), ...greenLamps(v.pagoda, v.well, v.tea, at));
    }
    // a lamp at the gate of every plot, and two before each house store
    for (const l of LOTS) posts.push({ ...outOf(l, GATE.x - GATE.half - 1.2, HALF.z + 0.9), dx: Math.sin(l.r), dz: Math.cos(l.r), ground: groundHeight(l.x, l.z), height: 4.1, reach: 0.6, steel: false });
    for (const s of STORES) for (const e of [-1, 1]) posts.push({ ...outOf(s, e * (STORE_HALF.x - 0.6), STORE_HALF.z - 0.8), dx: Math.sin(s.r), dz: Math.cos(s.r), ground: groundHeight(s.x, s.z), height: 4.1, reach: 0.6, steel: false });
    for (const s of STORES) { const q = outOf(s, 0, -2); lamps.push({ ...q, y: groundHeight(q.x, q.z) + 3.6, ground: groundHeight(q.x, q.z), power: 1.1, color: '#fff1d6' }); }
    for (const l of landmarks.posts) posts.push({ x: l.x, z: l.z, dx: 0, dz: 1, height: l.height, reach: 0.02, ground: surface(l.x, l.z, 1e3), steel: false });
    lamps.push(...landmarks.glows);
    scene.add(drawPosts(posts, lampGlow));
    lamps.push(...posts.map(postLamp));
    if (nights) {
      lamps.push(...nights.lamps);
      // a bulb under the roof of the toddy stall
      const q = F(TODDY.x, TODDY.z), ground = groundHeight(q.x, q.z);
      lamps.push({ x: q.x, z: q.z, y: ground + 2.05, ground, power: 0.7 });
    }
    lamps.push(...city.lamps.map((l) => ({ ...l, ground: at(l.x, l.z), power: 1 })));
    for (const l of farm.lamps) {
      const q = F(l.x, l.z);
      lamps.push({ ...l, x: q.x, z: q.z, y: l.y + VILLAGE.y, ground: l.ground + VILLAGE.y });
    }
  }

  /** Height of the drawn ground sheet, whose facets are 4.5 m wide. */
  function sheetHeight(x: number, z: number) {
    const u = (x - WORLD.x0) / (WORLD.x1 - WORLD.x0) * sheet.cols;
    const v = (z - WORLD.z0) / (WORLD.z1 - WORLD.z0) * sheet.rows;
    const i = Math.max(0, Math.min(sheet.cols - 1, Math.floor(u)));
    const j = Math.max(0, Math.min(sheet.rows - 1, Math.floor(v)));
    const fu = u - i;
    const fv = v - j;
    const y = (a: number, b: number) => sheet.y.getY(b * (sheet.cols + 1) + a);
    const b = y(i, j + 1);
    const d = y(i + 1, j);
    return fu + fv <= 1 ? y(i, j) + (d - y(i, j)) * fu + (b - y(i, j)) * fv
      : y(i + 1, j + 1) + (b - y(i + 1, j + 1)) * (1 - fu) + (d - y(i + 1, j + 1)) * (1 - fv);
  }
  /** Where grass grows, over the whole map. */
  function lawn(x: number, z: number) {
    if (x < WORLD.x0 || x > WORLD.x1 || z < WORLD.z0 || z > WORLD.z1) return null;
    const out = farmOutside(x, z);
    if (out < -1) {
      const f = toFarm(x, z);
      const at = farmLawn(f.x, f.z);
      return at && { h: at.h + VILLAGE.y, d: at.d };
    }
    const up = x > 60 && z < -80 ? hillHeight(x, z) : 0;
    const h = up > 0.05 ? BANK_Y + 0.02 + up : sheetHeight(x, z);
    if (h < 0.75 || Math.abs(x - RIVER.cx) < RIVER.half + RIVER.bank + 1 || h > 70 && !up) return { h, d: 0 };
    const [bare, town, none] = cover.at(x, z);
    return { h, d: Math.max(0, 1 - bare * 1.5) * Math.max(0, 1 - town * 1.6) * Math.max(0, 1 - none * 2) };
  }

  return { homeMats: homeBuilder.mats, city, landmarks, climbs, nights, clock, waterMaterial, colliders, lawn, lamps, surface, walkable, room, footing, farm, farmScene, chapterScene, farmyard, village, materials: { wood, darkWood, bamboo, iron, white, red, gold } };
}

export type TripWorld = ReturnType<typeof createWorld>;
