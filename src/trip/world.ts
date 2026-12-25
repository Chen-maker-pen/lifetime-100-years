import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { compact, hullGeometry } from './vehicles';
import { makePeople } from './people';
import { plantTrees } from './trees';
import { blocked as farmBlocked, homeField as farmHomes, surfaceAt as farmSurface } from '../thazin/physics';
import { createWorld as createFarmWorld } from '../thazin/world';
import type { Textures } from '../thazin/textures';
import { farmLawn } from '../thazin/lawn';
import { roadMaterial, terrainMaterial } from '../sky/ground';
import { paintCover } from './cover';
import type { Lamp } from '../sky/lamps';
import { drawPosts, greenLamps, porchBulbs, postLamp, postsAlong, type Post } from '../open/lampposts';
import { HomeBuilder } from '../open/homes';
import { Landmarks } from '../open/landmarks';
import { buildTowers, towerHeight, TOWERS } from '../open/towers';
import { FarmScene } from '../thazin/farm/scene';
import { Avatar } from '../thazin/avatar';
import { PLAYER_LOOK } from '../thazin/looks';
import { loadPlayer, loadVillage, LOCAL_PLAYER } from '../thazin/farm/save';
import { newPlayer, newVillage } from '../thazin/farm/state';
import {
  BANK_Y, BRIDGE, BUS_ROUTE, CART_TO_GHAT, dist, F, farmOutside, groundHeight, homeField, inFarm, PADDIES, RIVER, VILLAGES,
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

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const FONT = "system-ui, -apple-system, 'Myanmar Sangam MN', 'Myanmar MN', 'Noto Sans Myanmar', sans-serif";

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
    c.fillText(my, 256, 72);
    c.font = `600 28px ${FONT}`;
    c.fillText(en, 256, 118);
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

/** One storey of a Mandalay shophouse front: stucco, three shuttered windows with grilles, a balcony ledge. */
function facadeTexture() {
  const rr = rng(515);
  return canvasTexture(512, 256, (c) => {
    c.fillStyle = '#f4efe4';
    c.fillRect(0, 0, 512, 256);
    // weathered stucco and monsoon streaks
    for (let i = 0; i < 2200; i++) {
      const v = 200 + rr() * 50;
      c.fillStyle = `rgba(${v},${v - 6},${v - 16},0.25)`;
      c.fillRect(rr() * 512, rr() * 256, 2 + rr() * 6, 2 + rr() * 6);
    }
    for (let i = 0; i < 26; i++) {
      const x = rr() * 512;
      const g = c.createLinearGradient(0, 200, 0, 256);
      g.addColorStop(0, 'rgba(60,50,40,0)');
      g.addColorStop(1, 'rgba(60,50,40,0.22)');
      c.fillStyle = g;
      c.fillRect(x, 150 + rr() * 50, 3 + rr() * 8, 106);
    }
    for (const x of [44, 204, 364]) {
      // window recess, glass, timber shutters folded open, an iron grille
      c.fillStyle = '#3a2e24';
      c.fillRect(x, 50, 104, 120);
      c.fillStyle = '#5c7482';
      c.fillRect(x + 8, 58, 88, 104);
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.fillRect(x + 12, 62, 30, 96);
      c.fillStyle = '#6b4a2e';
      c.fillRect(x - 26, 54, 24, 112);
      c.fillRect(x + 106, 54, 24, 112);
      c.fillStyle = '#7d5a3a';
      for (let y = 60; y < 164; y += 9) { c.fillRect(x - 24, y, 20, 4); c.fillRect(x + 108, y, 20, 4); }
      c.strokeStyle = '#2b2b2b';
      c.lineWidth = 3;
      for (let gx = x + 14; gx < x + 100; gx += 14) { c.beginPath(); c.moveTo(gx, 58); c.lineTo(gx, 162); c.stroke(); }
      c.fillStyle = '#e6dccb';
      c.fillRect(x - 6, 40, 116, 10);
      c.fillRect(x - 6, 170, 116, 8);
    }
    // an air conditioner box and its drip stain
    c.fillStyle = '#e8e8e2';
    c.fillRect(170, 120, 28, 22);
    c.fillStyle = '#9a9a92';
    c.fillRect(172, 124, 24, 2);
    // the balcony ledge and railing along the bottom of the storey
    c.fillStyle = '#cfc5b2';
    c.fillRect(0, 226, 512, 14);
    c.fillStyle = '#3d3d3d';
    c.fillRect(0, 196, 512, 3);
    for (let x = 4; x < 512; x += 12) c.fillRect(x, 196, 3, 30);
  });
}

/** A ground-floor shop front: open roller shutter, a dark shop with shelves of goods. */
function shopTexture(seed: number) {
  const rr = rng(seed);
  return canvasTexture(512, 256, (c) => {
    c.fillStyle = '#2a231c';
    c.fillRect(0, 0, 512, 256);
    // shelves and goods
    for (let y = 70; y < 230; y += 40) {
      c.fillStyle = '#5a4632';
      c.fillRect(20, y, 472, 6);
      for (let x = 24; x < 490; x += 10 + rr() * 14) {
        c.fillStyle = `hsl(${rr() * 360},${40 + rr() * 40}%,${35 + rr() * 30}%)`;
        const h = 12 + rr() * 22;
        c.fillRect(x, y - h, 8 + rr() * 8, h);
      }
    }
    // a strip light inside
    c.fillStyle = 'rgba(255,248,220,0.7)';
    c.fillRect(120, 20, 260, 6);
    // the rolled-up shutter and its rails
    c.fillStyle = '#8e9091';
    c.fillRect(0, 0, 512, 30);
    c.fillStyle = '#6d6f70';
    for (let y = 3; y < 30; y += 6) c.fillRect(0, y, 512, 2);
    c.fillStyle = '#7a7c7d';
    c.fillRect(0, 0, 14, 256);
    c.fillRect(498, 0, 14, 256);
  });
}

/** A painted shop sign. */
function shopSign(my: string, en: string, bg: string, fg: string) {
  return canvasTexture(512, 128, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.font = `700 52px ${FONT}`;
    c.fillText(my, 256, 66);
    c.font = `600 26px ${FONT}`;
    c.fillText(en, 256, 108);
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

export function createWorld(scene: THREE.Scene, tex: Textures) {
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
  const farm = createFarmWorld(tex, { soloSpots: false });
  const farmScene = new FarmScene(farm, new Avatar(PLAYER_LOOK));
  try {
    const pose = { x: 0, z: 0, y: 0, heading: 0 };
    farmScene.sync(loadVillage('thazin') ?? newVillage(), loadPlayer(LOCAL_PLAYER, pose) ?? newPlayer(LOCAL_PLAYER, pose), null, 0, 0, 0);
  } catch (e) {
    console.warn('village state', e);
  }
  const village = new THREE.Group();
  village.position.set(VILLAGE.x, VILLAGE.y, VILLAGE.z);
  village.rotation.y = Math.PI;
  for (const o of [...farm.scene.children]) {
    if (o.name === 'river' || o.name === 'horizon' || o.name === 'farHill') continue;
    village.add(o);
  }
  scene.add(village);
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
      p.setY(i, h);
      r(); // the town's layout follows this sequence of numbers
    }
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
    const ground = new THREE.Mesh(g, groundM);
    ground.receiveShadow = true;
    scene.add(ground);
    // beyond the map: a far plain so the horizon never shows an edge
    const far = new THREE.Mesh(new THREE.RingGeometry(900, 4000, 48, 1).rotateX(-Math.PI / 2), mat('#55693a', 1));
    far.position.set((WORLD.x0 + WORLD.x1) / 2, -1, (WORLD.z0 + WORLD.z1) / 2);
    scene.add(far);
  }

  // -------------------------------------------------------------------
  // The wide river
  const waterMaterial = new THREE.MeshStandardMaterial({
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
  {
    new HomeBuilder(tex).place(scene, homeField.homes, groundHeight);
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
    sign2.position.set(66.5, 3.2, -1.8);
    sign2.rotation.y = -Math.PI / 2;
    scene.add(sign2);
    box(darkWood, 0.15, 2.6, 0.15, SPOT.villageJetty.x0, SPOT.villageJetty.y + 1, -1, scene);
    box(darkWood, 0.15, 2.6, 0.15, 66.5, BANK_Y + 1.1, -1, scene);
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

  // more named shops on Merchant Street
  const namedShop = (x: number, z: number, facing: 1 | -1, my: string, en: string, color: string, sign: string) => {
    const g = new THREE.Group();
    g.position.set(x, BANK_Y, z);
    box(mat(color, 0.9), 8, 6.5, 8, 0, 3.25, 0, g);
    box(mat('#4f4237', 0.9), 8.6, 0.25, 8.6, 0, 6.6, 0, g);
    box(mat('#c9b48a', 0.8), 8.2, 0.12, 2.4, 0, 3, facing * 5, g).rotation.x = facing * 0.18;
    const s = signBoard(my, en, sign, '#fff3cf', 5, 1.2);
    s.position.set(0, 4.6, facing * 4.02);
    if (facing < 0) s.rotation.y = Math.PI;
    g.add(s);
    compact(g, [s]);
    scene.add(g);
    block(x, z, 8, 8);
    colliders[colliders.length - 1].h = 6.7;
    reserve(x, z, 9, 9);
  };
  namedShop(142, -7, 1, 'ကိရိယာဆိုင်', 'Tools', '#cfd4c8', '#3a4a5a');
  namedShop(132, -7, 1, 'အဝတ်အထည်ဆိုင်', 'Clothing', '#e0c9cf', '#7a2a52');
  namedShop(SPOT.teaShop.x, SPOT.teaShop.z + 1, -1, 'ရွှေမြင့် လက်ဖက်ရည်', 'Tea Shop', '#e8dcb8', '#2f5a3a');
  {
    // teashop stools and low tables out front
    const t = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 10), mat('#2f6c8f', 0.6), 6);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 6; i++) { m4.makeTranslation(SPOT.teaShop.x - 3 + (i % 3) * 3, BANK_Y + 0.25, SPOT.teaShop.z - 5 + Math.floor(i / 3) * 1.5); t.setMatrixAt(i, m4); }
    scene.add(t);
  }

  // riverside market above the city ghat: rows of stalls with tarps
  {
    const n = 18;
    const tops = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.08, 3), mat('#ffffff', 0.8), n);
    const tables = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.9, 1.4), mat('#6d5034', 0.9), n);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 5), darkWood, n);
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
      m4.makeTranslation(x - 1.4, BANK_Y + 1.25, zz + 1.3);
      posts.setMatrixAt(i, m4);
      block(x, zz, 2.8, 1.6, 0.1);
    }
    for (const m of [tops, tables, posts]) { m.castShadow = true; scene.add(m); }
    // produce on the tables
    const veg = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), mat('#ffffff', 0.7), n * 6);
    const vc = ['#d94a2b', '#e8b33a', '#5c9a3c', '#8a4a2a', '#f0e6c8'];
    for (let i = 0; i < n * 6; i++) {
      const s = Math.floor(i / 6);
      const row = Math.floor(s / 6);
      const x = 72 + (s % 6) * 3.6 - 0.9 + (i % 6) * 0.36;
      const zz = row === 2 ? 15 : -6 - row * 4.6;
      m4.makeTranslation(x, BANK_Y + 1.0, zz + (i % 2) * 0.3);
      veg.setMatrixAt(i, m4);
      veg.setColorAt(i, new THREE.Color(vc[s % vc.length]));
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
    sign.position.set(70, 3.4, -10);
    sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
    box(darkWood, 0.15, 3, 0.15, 70.2, BANK_Y + 1.5, -11.6, scene);
    // a goods-unloading yard on the bank
    const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.8, 1), mat('#8a6a44', 0.9), 10);
    for (let i = 0; i < 10; i++) { m4.makeTranslation(68 + (i % 5) * 1.1, BANK_Y + 0.4 + Math.floor(i / 5) * 0.8, -20); crates.setMatrixAt(i, m4); }
    crates.castShadow = true;
    scene.add(crates);
    block(70, -20, 6, 1.4);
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

  // the palace: moat, red-brick walls with merlons, a gate pyatthat and the golden spire
  {
    const P = SPOT.palace;
    const moatW = P.moat;
    const outer = P.half + moatW;
    const moatM = waterMaterial;
    for (const [x, z, w, d] of [
      [P.x, P.z - P.half - moatW / 2, outer * 2, moatW], [P.x, P.z + P.half + moatW / 2, outer * 2, moatW],
      [P.x - P.half - moatW / 2, P.z, moatW, P.half * 2], [P.x + P.half + moatW / 2, P.z, moatW, P.half * 2],
    ] as [number, number, number, number][]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), moatM);
      m.position.set(x, BANK_Y - 0.5, z);
      scene.add(m);
      colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
    }
    // a causeway over the moat to the south gate
    box(mat('#a08a6a', 1), 8, 0.6, moatW + 1, P.x, BANK_Y - 0.1, P.z + P.half + moatW / 2, scene);
    colliders.splice(colliders.length - 3, 1);
    colliders.push({ x0: P.x - outer, x1: P.x - 4.5, z0: P.z + P.half, z1: P.z + P.half + moatW });
    colliders.push({ x0: P.x + 4.5, x1: P.x + outer, z0: P.z + P.half, z1: P.z + P.half + moatW });
    const brick = mat('#9c5338', 0.9);
    const wallH = 6;
    for (const [x, z, w, d] of [
      [P.x, P.z - P.half, P.half * 2, 2], [P.x - P.half, P.z, 2, P.half * 2], [P.x + P.half, P.z, 2, P.half * 2],
      [P.x - P.half / 2 - 4, P.z + P.half, P.half - 8, 2], [P.x + P.half / 2 + 4, P.z + P.half, P.half - 8, 2],
    ] as [number, number, number, number][]) {
      box(brick, w, wallH, d, x, BANK_Y + wallH / 2, z, scene);
      block(x, z, w, d, 0.4);
    }
    const merlons = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.2, 2.2), brick, 240);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (let s = -P.half; s <= P.half && k < 236; s += 2.2) {
      for (const [x, z] of [[P.x + s, P.z - P.half], [P.x - P.half, P.z + s], [P.x + P.half, P.z + s], [P.x + s, P.z + P.half]]) {
        if (z === P.z + P.half && Math.abs(x - P.x) < 6) continue;
        m4.makeTranslation(x, BANK_Y + wallH + 0.6, z);
        merlons.setMatrixAt(k++, m4);
      }
    }
    merlons.count = k;
    scene.add(merlons);
    // the gate tower and its tiered roof
    const gate = pyatthat(4, 9, red, gold);
    compact(gate, []);
    gate.position.set(P.x, BANK_Y + wallH + 1.5, P.z + P.half);
    scene.add(gate);
    box(brick, 3, wallH + 1.5, 3, P.x - 4.5, BANK_Y + (wallH + 1.5) / 2, P.z + P.half, scene);
    box(brick, 3, wallH + 1.5, 3, P.x + 4.5, BANK_Y + (wallH + 1.5) / 2, P.z + P.half, scene);
    for (const [cx, cz] of [[P.x - P.half, P.z - P.half], [P.x + P.half, P.z - P.half], [P.x - P.half, P.z + P.half], [P.x + P.half, P.z + P.half]]) {
      const t = pyatthat(3, 5, red, gold);
      compact(t, []);
      t.position.set(cx, BANK_Y + wallH + 0.5, cz);
      scene.add(t);
    }
    // central palace hall and its great spire
    const hall = new THREE.Group();
    hall.position.set(P.x, BANK_Y, P.z - 6);
    box(mat('#c8b58a', 0.9), 40, 2, 30, 0, 1, 0, hall);
    box(red, 30, 6, 20, 0, 5, 0, hall);
    const r1 = new THREE.Mesh(roofGeometry(36, 26, 5), red);
    r1.position.y = 8;
    hall.add(r1);
    const spire = pyatthat(7, 16, red, gold);
    spire.position.y = 11;
    hall.add(spire);
    compact(hall, []);
    scene.add(hall);
    reserve(P.x, P.z, (P.half + moatW) * 2 + 6, (P.half + moatW) * 2 + 6);
  }

  // shophouses along every street: stuccoed fronts, a shop on the ground
  // floor under an awning and a painted sign, flat roofs with water tanks
  {
    interface House { rr: Rect; k: number; face: 'x+' | 'x-' | 'z+' | 'z-' | null; color: THREE.Color; }
    const houses: House[] = [];
    const palette = ['#f1e6cf', '#e3cdb0', '#cfe0d6', '#ead5c4', '#f5edd8', '#ddd0a8', '#c4d3e2', '#ecd9ae', '#e8b89a', '#b7d1b0', '#f0d0d8', '#d8e8f0'];
    // every way a wheel or a loaded walker takes through town, as points with a half width
    const ways: { x: number; z: number; w: number }[] = [];
    const way = (a: P2, b: P2, w: number) => {
      const n = Math.ceil(dist(a, b) / 1.5);
      for (let i = 0; i <= n; i++) ways.push({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n, w });
    };
    for (const s of STREETS) way(s.a, s.b, s.w / 2 + 1.6);
    for (let i = 1; i < BUS_ROUTE.length; i++) if (BUS_ROUTE[i].z < 170 && BUS_ROUTE[i].x > 60) way(BUS_ROUTE[i - 1], BUS_ROUTE[i], 6.5);
    for (const path of [TRISHAW_FROM_STATION, TRISHAW_FROM_GHAT, WALK_GHAT_TO_SCALE]) for (let i = 1; i < path.length; i++) way(path[i - 1], path[i], 1.8);
    const clearOfRoads = (rr: Rect) => ways.every((p) => Math.hypot(Math.max(rr.x0 - p.x, 0, p.x - rr.x1), Math.max(rr.z0 - p.z, 0, p.z - rr.z1)) > p.w);
    const ok = (rr: Rect) => {
      if (rr.x0 < 64) return false;
      for (const s of special) if (rr.x1 > s.x0 && rr.x0 < s.x1 && rr.z1 > s.z0 && rr.z0 < s.z1) return false;
      for (const h of houses) { const p = h.rr; if (rr.x1 > p.x0 - 0.2 && rr.x0 < p.x1 + 0.2 && rr.z1 > p.z0 - 0.2 && rr.z0 < p.z1 + 0.2) return false; }
      return clearOfRoads(rr);
    };
    // the tall buildings of the business quarter take their lots first
    for (const t of TOWERS) {
      const rr = { x0: t.x - t.w / 2 - 0.6, x1: t.x + t.w / 2 + 0.6, z0: t.z - t.d / 2 - 0.6, z1: t.z + t.d / 2 + 0.6 };
      if (!clearOfRoads(rr)) console.warn(`tower on a road: ${t.en}`);
      special.push({ x0: rr.x0 - 0.8, x1: rr.x1 + 0.8, z0: rr.z0 - 0.8, z1: rr.z1 + 0.8 });
      colliders.push({ ...rr, h: towerHeight(t) });
    }
    buildTowers(scene, TOWERS, BANK_Y, (t) => signBoard(t.my, t.en, '#22303a', '#f4e6c0', 6, 1.3));
    for (const s of STREETS) {
      const L = dist(s.a, s.b);
      const ux = (s.b.x - s.a.x) / L;
      const uz = (s.b.z - s.a.z) / L;
      for (const side of [-1, 1]) {
        let t = 3;
        while (t < L - 3) {
          const w = 5.5 + r() * 3;
          const d = 9 + r() * 3;
          // taller toward the business quarter, low by the palace moat
          const mid = { x: s.a.x + ux * t, z: s.a.z + uz * t };
          const tall = mid.z < -50 ? 0 : Math.max(0, Math.min(1, (mid.x - 90) / 130));
          const k = Math.min(6, 2 + Math.floor(r() * (2.2 + tall * 2.8)));
          const off = s.w / 2 + 2.6 + d / 2;
          const cx = s.a.x + ux * (t + w / 2) + -uz * off * side;
          const cz = s.a.z + uz * (t + w / 2) + ux * off * side;
          const along = Math.abs(ux) > 0.5;
          const rr: Rect = along ? { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 } : { x0: cx - d / 2, x1: cx + d / 2, z0: cz - w / 2, z1: cz + w / 2 };
          // the side that faces the street
          const nx = uz * side;
          const nz = -ux * side;
          const face = along ? (nz > 0 ? 'z+' : 'z-') : (nx > 0 ? 'x+' : 'x-');
          if (ok(rr)) {
            houses.push({ rr, k, face, color: new THREE.Color(palette[Math.floor(r() * palette.length)]) });
            colliders.push({ x0: rr.x0 - 0.2, x1: rr.x1 + 0.2, z0: rr.z0 - 0.2, z1: rr.z1 + 0.2, h: 3.5 + (k - 1) * 3.1 });
          }
          t += w + 0.15;
        }
      }
    }
    // back blocks fill the town behind the street fronts
    for (let i = 0; i < 700; i++) {
      const cx = 70 + r() * 244;
      const cz = -150 + r() * 256;
      const w = 7 + r() * 5;
      const d = 7 + r() * 5;
      const rr = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 };
      if (!ok(rr)) continue;
      const k = 1 + Math.floor(r() * (cz < -60 ? 3 : cx > 160 ? 6 : 4));
      houses.push({ rr, k, face: null, color: new THREE.Color(palette[Math.floor(r() * palette.length)]) });
      colliders.push({ x0: rr.x0 - 0.2, x1: rr.x1 + 0.2, z0: rr.z0 - 0.2, z1: rr.z1 + 0.2, h: 3.5 + (k - 1) * 3.1 });
    }
    const facade = facadeTexture();
    facade.wrapS = facade.wrapT = THREE.RepeatWrapping;
    const wallM = new THREE.MeshStandardMaterial({ map: facade, roughness: 0.92 });
    const storeyH = 3.1;
    const ground = 3.5;
    const bodies = [1, 2, 3, 4, 5, 6].map((k) => {
      const g = new THREE.BoxGeometry(1, 1, 1);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      // faces 0-1 are ±x, 4-5 are ±z; tile one storey per 3.1 m, two bays wide
      for (let f = 0; f < 6; f++) for (let j = 0; j < 4; j++) {
        const i = f * 4 + j;
        if (f === 2 || f === 3) { uv.setXY(i, 0.02, 0.98); continue; }
        uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * (k - 1 + 0.001) + 0.0);
      }
      return new THREE.InstancedMesh(g, wallM, houses.filter((h) => h.k === k).length);
    });
    const plinth = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat('#d8d0c0', 0.95), houses.length);
    const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat('#8a8478', 0.9), houses.length);
    const parapets = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat('#efe8da', 0.9), houses.length);
    const tanks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 12), mat('#ffffff', 0.6), houses.length);
    const fronts = houses.filter((h) => h.face);
    const shopTex = [shopTexture(31), shopTexture(32), shopTexture(33)];
    const shopMeshes = shopTex.map((t) => new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), fronts.length));
    const awnings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.05, 1), mat('#ffffff', 0.8, { side: THREE.DoubleSide }), fronts.length);
    const signs = [
      shopSign('ရွှေဆိုင်', 'Gold Shop', '#7a1f1a', '#ffd76a'), shopSign('ဆေးဆိုင်', 'Pharmacy', '#1f6a4a', '#ffffff'),
      shopSign('အထည်ဆိုင်', 'Cloth', '#2a3f7a', '#ffe9b0'), shopSign('ဖုန်းဆိုင်', 'Mobile Phones', '#d8441e', '#ffffff'),
      shopSign('ကုန်စုံဆိုင်', 'General Store', '#3a2a1a', '#ffd27a'), shopSign('ထမင်းဆိုင်', 'Rice Shop', '#8a5a1a', '#fff4d8'),
      shopSign('စက်ဘီးပြင်', 'Bicycle Repair', '#30505a', '#f0f0e0'), shopSign('လက်ဖက်ရည်', 'Tea', '#5a2a3a', '#ffe0b0'),
    ].map((t) => new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), fronts.length));
    // balconies on the upper storeys of street fronts: a slab and a grille
    const balconyMax = fronts.length * 5;
    const slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat('#ece4d4', 0.9), balconyMax);
    const grilleTex = canvasTexture(128, 64, (c) => {
      c.clearRect(0, 0, 128, 64);
      c.fillStyle = '#2b2b2b';
      c.fillRect(0, 0, 128, 5);
      c.fillRect(0, 60, 128, 4);
      for (let x = 2; x < 128; x += 8) c.fillRect(x, 0, 2, 64);
      c.strokeStyle = '#2b2b2b';
      c.lineWidth = 2;
      for (let x = 0; x < 128; x += 16) { c.beginPath(); c.arc(x + 8, 32, 6, 0, Math.PI * 2); c.stroke(); }
    });
    grilleTex.wrapS = THREE.RepeatWrapping;
    const grilleG = new THREE.PlaneGeometry(1, 1);
    const rails = new THREE.InstancedMesh(grilleG, new THREE.MeshStandardMaterial({ map: grilleTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }), balconyMax);
    const awningColors = ['#2f6aa8', '#c4462f', '#3d8a5a', '#d9a23a', '#8c8c8c', '#7a3f8c', '#e0e0d8'];
    const counts = new Map<THREE.InstancedMesh, number>();
    const put = (m: THREE.InstancedMesh, m4: THREE.Matrix4, color?: THREE.Color | string) => {
      const i = counts.get(m) ?? 0;
      m.setMatrixAt(i, m4);
      if (color) m.setColorAt(i, typeof color === 'string' ? new THREE.Color(color) : color);
      counts.set(m, i + 1);
    };
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (const h of houses) {
      const { rr, k } = h;
      const cx = (rr.x0 + rr.x1) / 2;
      const cz = (rr.z0 + rr.z1) / 2;
      const w = rr.x1 - rr.x0;
      const d = rr.z1 - rr.z0;
      const upper = (k - 1) * storeyH;
      const H = ground + upper;
      // the ground floor is a plain plinth; upper storeys carry the window texture
      m4.compose(new THREE.Vector3(cx, BANK_Y + ground / 2, cz), q.identity(), new THREE.Vector3(w, ground, d));
      put(plinth, m4, h.color);
      if (k > 1) {
        m4.compose(new THREE.Vector3(cx, BANK_Y + ground + upper / 2, cz), q.identity(), new THREE.Vector3(w, upper, d));
        put(bodies[k - 1], m4, h.color);
      } else {
        m4.compose(new THREE.Vector3(cx, BANK_Y + ground + 0.01, cz), q.identity(), new THREE.Vector3(0.001, 0.001, 0.001));
        put(bodies[0], m4, h.color);
      }
      m4.compose(new THREE.Vector3(cx, BANK_Y + H + 0.1, cz), q.identity(), new THREE.Vector3(w - 0.3, 0.2, d - 0.3));
      put(roofs, m4);
      m4.compose(new THREE.Vector3(cx, BANK_Y + H + 0.35, cz), q.identity(), new THREE.Vector3(w + 0.15, 0.7, d + 0.15));
      put(parapets, m4, h.color);
      if (r() < 0.55) {
        m4.compose(new THREE.Vector3(cx + (r() - 0.5) * w * 0.5, BANK_Y + H + 0.9, cz + (r() - 0.5) * d * 0.5), q.identity(), new THREE.Vector3(1, 1, 1));
        put(tanks, m4, r() < 0.5 ? '#2a2a2a' : '#3a6aa8');
      }
      if (!h.face) continue;
      // street side: shop front, awning and sign
      const ang = h.face === 'z+' ? 0 : h.face === 'z-' ? Math.PI : h.face === 'x+' ? Math.PI / 2 : -Math.PI / 2;
      q.setFromAxisAngle(yAxis, ang);
      const nx = Math.sin(ang);
      const nz = Math.cos(ang);
      const halfDepth = h.face[0] === 'z' ? d / 2 : w / 2;
      const span = (h.face[0] === 'z' ? w : d) - 0.5;
      const fx = cx + nx * (halfDepth + 0.02);
      const fz = cz + nz * (halfDepth + 0.02);
      m4.compose(new THREE.Vector3(fx, BANK_Y + 1.45, fz), q, new THREE.Vector3(span - 0.4, 2.9, 1));
      put(shopMeshes[Math.floor(r() * shopMeshes.length)], m4);
      const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.28);
      m4.compose(new THREE.Vector3(cx + nx * (halfDepth + 1.1), BANK_Y + 3.0, cz + nz * (halfDepth + 1.1)), q.clone().multiply(tilt), new THREE.Vector3(span, 1, 2.2));
      put(awnings, m4, awningColors[Math.floor(r() * awningColors.length)]);
      for (let j = 1; j < k; j++) {
        if (r() < 0.25) continue;
        const fy = BANK_Y + ground + (j - 1) * storeyH + (j === 1 ? 0.15 : 0);
        m4.compose(new THREE.Vector3(cx + nx * (halfDepth + 0.45), fy, cz + nz * (halfDepth + 0.45)), q, new THREE.Vector3(span, 0.14, 0.9));
        put(slabs, m4);
        m4.compose(new THREE.Vector3(cx + nx * (halfDepth + 0.88), fy + 0.5, cz + nz * (halfDepth + 0.88)), q, new THREE.Vector3(span, 0.9, 1));
        put(rails, m4);
      }
      if (r() < 0.8) {
        m4.compose(new THREE.Vector3(fx + nx * 0.03, BANK_Y + ground + 0.55 + (k > 1 ? 0 : -0.05), fz + nz * 0.03), q, new THREE.Vector3(Math.min(span - 0.4, 4.6), 1.1, 1));
        put(signs[Math.floor(r() * signs.length)], m4);
      }
    }
    const flat = new Set<THREE.InstancedMesh>([awnings, ...shopMeshes, ...signs]);
    for (const m of [...bodies, plinth, roofs, parapets, tanks, ...shopMeshes, awnings, ...signs, slabs, rails] as THREE.InstancedMesh[]) {
      m.count = counts.get(m) ?? 0;
      m.castShadow = !flat.has(m);
      m.receiveShadow = true;
      scene.add(m);
    }
    // power poles and sagging wires along the main streets
    const poles: THREE.BufferGeometry[] = [];
    const wire: number[] = [];
    for (const s of STREETS.slice(0, 4)) {
      const L = dist(s.a, s.b);
      const ux = (s.b.x - s.a.x) / L;
      const uz = (s.b.z - s.a.z) / L;
      let prev: THREE.Vector3 | null = null;
      for (let t = 4; t < L; t += 28) {
        const x = s.a.x + ux * t - uz * (s.w / 2 + 1);
        const z = s.a.z + uz * t + ux * (s.w / 2 + 1);
        poles.push(new THREE.CylinderGeometry(0.1, 0.14, 8, 6).translate(x, BANK_Y + 4, z));
        poles.push(new THREE.BoxGeometry(1.4, 0.1, 0.1).rotateY(Math.atan2(-uz, ux)).translate(x, BANK_Y + 7.6, z));
        const top = new THREE.Vector3(x, BANK_Y + 7.7, z);
        if (prev) {
          for (const off of [-0.6, 0, 0.6]) {
            const ox = -uz * 0;
            void ox;
            const a = prev.clone().add(new THREE.Vector3(ux * 0, 0, 0)).add(new THREE.Vector3(uz * off, 0, -ux * off).multiplyScalar(-1));
            const b = top.clone().add(new THREE.Vector3(uz * off, 0, -ux * off).multiplyScalar(-1));
            for (let i = 0; i < 8; i++) {
              const t0 = i / 8;
              const t1 = (i + 1) / 8;
              const sag = (t: number) => -1.1 * 4 * t * (1 - t);
              wire.push(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0 + sag(t0), a.z + (b.z - a.z) * t0);
              wire.push(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1 + sag(t1), a.z + (b.z - a.z) * t1);
            }
          }
        }
        prev = top;
      }
    }
    const pm = new THREE.Mesh(mergeGeometries(poles)!, mat('#8f8a80', 0.9));
    pm.castShadow = true;
    scene.add(pm);
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#1e1e1e' })));
  }

  // -------------------------------------------------------------------
  // Trees: broadleaf and palms, thick on the hills, sparse in town
  const treeTrunks: P2[] = [];
  {
    const max = 3800;
    const trunkG = new THREE.CylinderGeometry(0.18, 0.3, 1, 6).translate(0, 0.5, 0);
    // a clumpy crown: several lumpy blobs, so it reads as leaves, not a ball
    const blob = (r0: number, x: number, y: number, z: number, seed: number) => {
      const g = new THREE.IcosahedronGeometry(r0, 1);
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
    const frondG = (() => {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 8; i++) {
        const leaf = new THREE.BoxGeometry(0.35, 0.05, 2.6).translate(0, 0, 1.3).rotateX(0.45).rotateY(i / 8 * Math.PI * 2);
        parts.push(leaf);
      }
      return mergeGeometries(parts)!;
    })();
    const trunks = new THREE.InstancedMesh(trunkG, mat('#5a4531', 0.95), max);
    const crowns = new THREE.InstancedMesh(crownG, mat('#ffffff', 0.9), max);
    const palms = new THREE.InstancedMesh(frondG, mat('#5f8a3a', 0.85, { side: THREE.DoubleSide }), 900);
    const palmTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1, 6).translate(0, 0.5, 0), mat('#6d5a44', 0.95), 900);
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
    /** Close enough to where the player goes to deserve a detailed tree. */
    const seen = (x: number, z: number) => {
      if (x > 40 && x < 330 && z > -270 && z < 120) return true; // town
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
      for (const c of colliders) if (inRect(x, z, c, 1.5)) return true;
      for (const s of special) if (inRect(x, z, s, 1)) return true;
      if (paddyAt(x, z, 1.5)) return true;
      for (const v of VILLAGES) {
        if (Math.hypot(x - v.x, z - v.z) > v.r + 30) continue;
        if (Math.hypot(x - v.x, z - v.z) < 16) return true;
        for (const h of v.homes) if (Math.hypot(x - h.x, z - h.z) < 6.6) return true;
        for (const l of v.lanes) for (let i = 1; i < l.length; i++) if (segDistance({ x, z }, l[i - 1], l[i]).d < 2.8) return true;
        if (Math.hypot(x - v.stop.x, z - v.stop.z) < 5) return true;
      }
      if (Math.hypot(x - SPOT.busCartPark.x, z - SPOT.busCartPark.z) < 8) return true;
      if (x > 60 && x < 318 && z > -255 && z < 108) return r() > 0.12; // town: a few street trees
      return false;
    };
    for (let i = 0; i < 40000 && n < max; i++) {
      const x = WORLD.x0 + 10 + r() * (WORLD.x1 - WORLD.x0 - 20);
      const z = WORLD.z0 + 10 + r() * (WORLD.z1 - WORLD.z0 - 20);
      const h = groundHeight(x, z);
      const dense = h > BANK_Y + 4;
      if (h > 95) continue; // bare rock near the tops
      const nearVillage = VILLAGES.some((v) => Math.hypot(x - v.x, z - v.z) < v.r + 14);
      if (!dense && !nearVillage && r() > 0.12) continue;
      if (bad(x, z)) continue;
      const palm = !dense && r() < 0.55 && np < 900;
      const s = 0.8 + r() * 0.8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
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
    }
    trunks.count = crowns.count = n;
    palms.count = palmTrunks.count = np;
    plantTrees(scene, 'rain', rain, rainTint);
    plantTrees(scene, 'tamarind', tamarind, tamarindTint);
    plantTrees(scene, 'toddy', toddy);
    for (const m of [trunks, crowns, palms, palmTrunks]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  }

  // -------------------------------------------------------------------
  // Still crowds: vendors, people at the teashop and the station
  const crowd = (spots: { x: number; z: number; sit?: boolean; heading?: number; hat?: boolean }[]) => {
    scene.add(makePeople(spots.map((p, i) => ({
      x: p.x, z: p.z, y: groundHeight(p.x, p.z) + (p.sit ? 0.0 : 0), heading: p.heading ?? r() * Math.PI * 2,
      sit: p.sit, hat: p.hat ?? (r() < 0.25), woman: i % 2 === 1,
    }))));
  };
  const people: { x: number; z: number; sit?: boolean; heading?: number; hat?: boolean }[] = [];
  for (let i = 0; i < 18; i++) people.push({ x: 72 + (i % 6) * 3.6 + 0.6, z: (Math.floor(i / 6) === 2 ? 15 : -6 - Math.floor(i / 6) * 4.6) - 1.3, sit: i % 3 === 0, heading: Math.PI });
  for (let i = 0; i < 14; i++) people.push({ x: 73 + r() * 20, z: -1.5 + r() * 2.5 - (i % 2) * 9.5, heading: r() * 6.28 });
  for (let i = 0; i < 6; i++) people.push({ x: SPOT.teaShop.x - 3 + (i % 3) * 3 + 0.7, z: SPOT.teaShop.z - 5 + Math.floor(i / 3) * 1.5, sit: true });
  for (let i = 0; i < 7; i++) people.push({ x: SPOT.busStation.x - 10 + i * 3.2, z: SPOT.busStation.z + 1.5 });
  people.push({ x: SPOT.brokerage.x - 5, z: SPOT.brokerage.z + 4 }, { x: SPOT.brokerage.x + 4, z: SPOT.brokerage.z + 3.5 });
  people.push({ x: 236, z: -86 }, { x: 241, z: -88 }, { x: 160, z: 7 }, { x: 196, z: 0 });
  // planters bent over the paddies are drawn standing in the water, hats on
  for (const [x, z, w] of PADDIES.filter((_, i) => i % 4 === 0)) for (let k = 0; k < 3; k++) people.push({ x: x - w * 0.3 + k * 1.4, z: z + (k - 1) * 0.8, hat: true, heading: 0 });
  crowd(people);
  // the pagoda on top of Mandalay Hill
  {
    const top = groundHeight(250, -430);
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(5, 6, 3, 14), white);
    base.position.y = 1.5;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(4, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.3, 1), gold);
    bell.position.y = 3;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.4, 10, 12), gold);
    spire.position.y = 12;
    g.add(base, bell, spire);
    g.position.set(250, top - 1, -430);
    scene.add(g);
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
  colliders.forEach(file);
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
    // the bridge deck and its approaches
    if (Math.abs(z - BRIDGE.z) < 4.2 && x > BRIDGE.x0 && x < BRIDGE.x1) return BRIDGE.y + 0.06;
    return Math.max(groundHeight(x, z), homeField.surface(x, z, feet));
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
    if (groundHeight(x, z) < 0.35) return false;
    return !solid(x, z) && !homeField.blocked(x, z, feet);
  }

  /** What part of a building a point is in, for keeping the camera on the player's side of walls. */
  function room(x: number, y: number, z: number) {
    if (inFarm(x, z)) {
      const f = toFarm(x, z);
      return farmHomes.room(f.x, y - VILLAGE.y, f.z);
    }
    const r = homeField.room(x, y, z);
    if (r) return r;
    return x > 60 && solid(x, z, y - groundHeight(x, z)) ? 'wall' : '';
  }

  // -------------------------------------------------------------------
  // Lamps: village lanes and porches, and posts along the town streets
  const lampGlow = farm.lanternGlow;
  const lamps: Lamp[] = [];
  {
    const at = (x: number, z: number) => groundHeight(x, z);
    const posts: Post[] = [];
    for (const v of VILLAGES) {
      posts.push(...v.lanes.flatMap((l) => postsAlong(l, 36, 2.4, at, false, (x, z) => !solid(x, z) && !homeField.blocked(x, z, at(x, z)))));
      lamps.push(...porchBulbs(v.homes, at), ...greenLamps(v.pagoda, v.well, v.tea, at));
    }
    for (const s of STREETS) posts.push(...postsAlong([s.a, s.b], 18, s.w / 2 + 0.7, at, true, (x, z) => !solid(x, z) && STREETS.every((o) => segDistance({ x, z }, o.a, o.b).d > o.w / 2 + 0.3)));
    scene.add(drawPosts(posts, lampGlow));
    lamps.push(...posts.map(postLamp));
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
    const h = sheetHeight(x, z);
    if (h < 0.75 || Math.abs(x - RIVER.cx) < RIVER.half + RIVER.bank + 1 || h > 70) return { h, d: 0 };
    const [bare, town, none] = cover.at(x, z);
    return { h, d: Math.max(0, 1 - bare * 1.5) * Math.max(0, 1 - town * 1.6) * Math.max(0, 1 - none * 2) };
  }

  return { waterMaterial, colliders, lawn, lamps, surface, walkable, room, farm, farmScene, village, materials: { wood, darkWood, bamboo, iron, white, red, gold } };
}

export type TripWorld = ReturnType<typeof createWorld>;
