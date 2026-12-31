import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { litWindows } from '../sky/lamps';

// The tall buildings of Mandalay's business quarter, south and east of the
// market and well short of the palace, whose surroundings stay low. The list
// is plain data, so the town, the map and the view from Thazin's bank all
// draw the same skyline.

export type TowerStyle = 'glass' | 'flats' | 'bands';
export interface Tower {
  x: number; z: number; w: number; d: number;
  floors: number;
  style: TowerStyle;
  tint: string;
  /** Which way the lobby faces, as a quarter turn (0 = +z). */
  face: 0 | 1 | 2 | 3;
  my: string; en: string;
}

const T = (x: number, z: number, w: number, d: number, floors: number, style: TowerStyle, tint: string, face: 0 | 1 | 2 | 3, my: string, en: string): Tower =>
  ({ x, z, w, d, floors, style, tint, face, my, en });

export const TOWERS: Tower[] = [
  // between Merchant Street's end and the station road
  T(256, 20, 17, 15, 12, 'glass', '#cfe6ee', 2, 'ဧရာဝတီဘဏ်', 'Ayeyarwady Bank'),
  T(283, 21, 18, 17, 18, 'glass', '#dcefe4', 2, 'မန္တလေး မျှော်စင်', 'Mandalay Tower'),
  T(256, 40, 16, 13, 10, 'bands', '#f2ead8', 0, 'ရွှေမန်း ဟိုတယ်', 'Shwe Mann Hotel'),
  T(284, 40, 20, 13, 14, 'flats', '#e9d3ba', 0, 'သီရိ ကွန်ဒို', 'Thiri Condo'),
  // west of the boulevard
  T(222, 40, 15, 13, 11, 'flats', '#d9e2d6', 0, 'ပန်းခြံ အိမ်ရာ', 'Garden Flats'),
  T(197, 40, 15, 13, 8, 'bands', '#ead9c8', 0, 'မြို့လယ် ဟိုတယ်', 'Midtown Hotel'),
  T(221, 19, 15, 12, 9, 'glass', '#c9dbe8', 2, 'မြန်မာ့ ရုံးခန်း', 'Myanma Offices'),
  // south of the station road
  T(212, 70, 13, 15, 13, 'flats', '#efe0c4', 2, 'နေခြည် အိမ်ရာ', 'Sunlight Flats'),
  T(225, 70, 11, 15, 16, 'glass', '#d2e4f0', 2, 'မြစ်မြင် တာဝါ', 'Riverview Tower'),
  T(256, 71, 17, 17, 15, 'bands', '#f4f0e6', 2, 'ပုလဲ ဟိုတယ်', 'Pearl Hotel'),
  T(279, 72, 18, 18, 17, 'flats', '#d6dde4', 2, 'အောင်မင်္ဂလာ ကွန်ဒို', 'Aung Mingalar Condo'),
  T(295, 72, 10, 16, 11, 'glass', '#cfe0da', 2, 'ကုန်သွယ်ရေး စင်တာ', 'Trade Centre'),
  T(178, 67, 17, 12, 8, 'flats', '#e6cdb4', 2, 'ဂိတ်ဟောင်း အိမ်ရာ', 'Station Flats'),
  // north of Merchant Street, lower toward the palace
  T(256, -14, 17, 17, 11, 'bands', '#e2e8ea', 0, 'မဟာ ရုံးစိုက်ရာ', 'Maha House'),
  T(289, -13, 16, 17, 13, 'glass', '#d9ecec', 0, 'ပတ္တမြား တာဝါ', 'Ruby Tower'),
  T(256, -39, 16, 14, 8, 'flats', '#efe2cf', 1, 'ကျုံးမြင် အိမ်ရာ', 'Moat View Flats'),
  T(289, -38, 16, 14, 9, 'flats', '#dfe4d2', 3, 'မြရည် အိမ်ရာ', 'Mya Yi Flats'),
];

/**
 * The big hotels and condominiums of the newer town: along 26th Street by the
 * moat, up 19th Street to the lakes, and the resort at the foot of the hill.
 */
export const EAST_TOWERS: Tower[] = [
  T(404, -88, 44, 17, 10, 'bands', '#f3ecdc', 2, 'ဟီလ်တန် မန္တလေး', 'Hilton Mandalay'),
  T(548, -60, 26, 30, 15, 'glass', '#d2e6ee', 3, 'ရတနာမန်း စင်တာ', 'Yadanar Mann Centre'),
  T(480, -125, 40, 15, 6, 'bands', '#ead7b4', 0, 'မန္တလေး ဆွမ်း ဟိုတယ်', 'Mandalay Swan Hotel'),
  T(480, -256, 36, 18, 12, 'bands', '#f7f1e2', 0, 'ရွှေမြို့တော် ဟိုတယ်', 'Golden City Hotel'),
  T(402, -214, 34, 18, 18, 'flats', '#ecd9bd', 2, 'နန်းရှေ့ ကွန်ဒို', 'Palace East Condo'),
  T(566, -256, 38, 20, 24, 'glass', '#cfe4ea', 0, 'မန်းရွှေ တာဝါ', 'Mann Shwe Tower'),
  T(464, -214, 22, 18, 22, 'flats', '#dfe6e0', 2, 'ကန်တော်မြင် ကွန်ဒို', 'Lakeview Condo'),
  T(566, -212, 44, 20, 19, 'flats', '#e6d2c0', 2, 'ရန်ကင်းမြင် ကွန်ဒို', 'Yankin View Condo'),
  T(140, -400, 38, 16, 9, 'bands', '#f1e3c8', 0, 'မန္တလေးဟေးလ် ရီဆော့', 'Mandalay Hill Resort'),
  T(495, -214, 22, 18, 20, 'flats', '#dfe6e0', 2, 'ကန်တော်မြင် ကွန်ဒို', 'Lakeview Condo'),
  T(462, -84, 20, 20, 16, 'flats', '#efe6d2', 3, 'မင်္ဂလာမန္တလေး', 'Mingalar Mandalay'),
  T(497, -84, 20, 20, 18, 'flats', '#efe6d2', 1, 'မင်္ဂလာမန္တလေး', 'Mingalar Mandalay'),
  T(462, -28, 20, 20, 20, 'flats', '#e4e8dc', 3, 'မင်္ဂလာမန္တလေး', 'Mingalar Mandalay'),
  T(497, -28, 20, 20, 17, 'flats', '#e4e8dc', 1, 'မင်္ဂလာမန္တလေး', 'Mingalar Mandalay'),
];

export const FLOOR = 3.3;
const PODIUM = 5;
export const towerHeight = (t: Tower) => PODIUM + (t.floors - 1) * FLOOR;

/** A tower's outline: 0 plain, 1 set back above two thirds, 2 two slabs of different height. */
const shapeOf = (t: Tower, n: number) => (t.floors < 10 ? 0 : n % 3);
/** The highest roof of the n-th tower of a list: its middle, size, and height above the ground. */
export function roofOf(t: Tower, n: number) {
  const shape = shapeOf(t, n);
  return { x: shape === 2 ? t.x - t.w * 0.225 : t.x, w: t.w * [1, 0.72, 0.55][shape], d: t.d * (shape === 1 ? 0.72 : 1), y: towerHeight(t) + 1 };
}
/** The boxes a tower is made of, above ground level 0, for whatever has to be stopped by its walls. */
export function towerBoxes(t: Tower, n: number) {
  const shape = shapeOf(t, n), r = roofOf(t, n), top = towerHeight(t);
  const box = (x: number, w: number, d: number, y1: number) => ({ x0: x - w / 2, x1: x + w / 2, z0: t.z - d / 2, z1: t.z + d / 2, y0: 0, y1 });
  if (shape === 1) return [box(t.x, t.w, t.d, PODIUM + Math.round((t.floors - 1) * 0.66) * FLOOR + 0.8), box(r.x, r.w, r.d, r.y)];
  if (shape === 2) return [box(r.x, r.w, r.d, r.y), box(t.x + t.w * 0.275, t.w * 0.45, t.d * 0.86, top - 2 * FLOOR + 1)];
  return [box(t.x, t.w, t.d, r.y)];
}

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** Each texture is eight bays (3.2 m each) wide and eight floors high. */
const BAYS = 8;
const BAY = 3.2;
function facade(style: TowerStyle) {
  const r = rng(style === 'glass' ? 11 : style === 'flats' ? 23 : 37);
  return canvas(1024, 1024, (c) => {
    const u = 1024 / BAYS;
    c.fillStyle = style === 'glass' ? '#6d8794' : '#f3efe6';
    c.fillRect(0, 0, 1024, 1024);
    for (let j = 0; j < 8; j++) for (let i = 0; i < BAYS; i++) {
      const x = i * u;
      const y = j * u;
      if (style === 'glass') {
        // a curtain wall: four panes a bay, each with its own sky, and a spandrel at the slab
        for (let k = 0; k < 2; k++) {
          const v = 105 + r() * 50;
          const g = c.createLinearGradient(0, y, 0, y + u);
          g.addColorStop(0, `rgb(${v + 30},${v + 58},${v + 72})`);
          g.addColorStop(1, `rgb(${v - 30},${v - 4},${v + 12})`);
          c.fillStyle = g;
          c.fillRect(x + k * u / 2, y, u / 2, u);
          if (r() < 0.3) { c.fillStyle = 'rgba(240,235,215,0.5)'; c.fillRect(x + k * u / 2 + 6, y + 24, u / 2 - 12, 18 + r() * 40); }
        }
        c.fillStyle = '#4c606b';
        c.fillRect(x, y + u - 24, u, 24);
        c.fillStyle = '#c3ced2';
        c.fillRect(x, y, 5, u);
        c.fillRect(x + u / 2, y, 3, u);
        c.fillRect(x, y + u - 26, u, 4);
      } else if (style === 'flats') {
        // a recessed balcony with doors, washing and plants, or a pair of windows
        c.fillStyle = `rgba(90,80,66,${0.03 + r() * 0.05})`;
        c.fillRect(x, y, u, u);
        if (i % 2 === 0) {
          c.fillStyle = '#4a4238';
          c.fillRect(x + 10, y + 14, u - 20, u - 26);
          c.fillStyle = '#7f97a0';
          c.fillRect(x + 26, y + 26, u - 52, u - 40);
          c.fillStyle = '#f0ece2';
          c.fillRect(x + u / 2 - 2, y + 26, 4, u - 40);
          if (r() < 0.6) for (let k = 0; k < 4; k++) { c.fillStyle = ['#b06a62', '#6d86a6', '#d9cfae', '#7d9a80', '#e6e0d2', '#8a6f8c', '#c99a5e'][Math.floor(r() * 7)]; c.fillRect(x + 16 + k * 24, y + 46, 16, 28); }
          c.fillStyle = '#d6cfc0';
          c.fillRect(x + 4, y + u - 44, u - 8, 34);
          c.fillStyle = '#8f8878';
          for (let k = x + 8; k < x + u - 8; k += 9) c.fillRect(k, y + u - 40, 2, 26);
          if (r() < 0.5) { c.fillStyle = '#4c7a3a'; c.beginPath(); c.arc(x + 24 + r() * 70, y + u - 48, 9, 0, 7); c.fill(); }
        } else {
          for (const k of [18, 70]) {
            c.fillStyle = '#d8d0c0';
            c.fillRect(x + k - 4, y + 32, 48, 66);
            c.fillStyle = '#5f7884';
            c.fillRect(x + k, y + 36, 40, 56);
            c.fillStyle = 'rgba(255,255,255,0.25)';
            c.fillRect(x + k + 3, y + 39, 12, 50);
          }
          if (r() < 0.6) { c.fillStyle = '#c9c9c2'; c.fillRect(x + 46, y + 102, 32, 18); }
        }
      } else {
        // long window bands between white slabs
        c.fillStyle = '#54707e';
        c.fillRect(x, y + 34, u, 62);
        c.fillStyle = `rgba(255,248,225,${r() * 0.45})`;
        c.fillRect(x + 6, y + 38, u - 12, 54);
        c.fillStyle = '#eae5da';
        c.fillRect(x, y + 34, 6, 62);
        c.fillRect(x + u / 2, y + 34, 3, 62);
        c.fillStyle = 'rgba(90,84,74,0.25)';
        c.fillRect(x, y + 96, u, 6);
      }
    }
    // rain streaks below the slabs
    if (style !== 'glass') for (let i = 0; i < 420; i++) {
      c.fillStyle = `rgba(80,72,60,${0.03 + r() * 0.09})`;
      c.fillRect(r() * 1024, r() * 1024, 2 + r() * 7, 30 + r() * 130);
    }
  });
}

/** A box whose side texture is measured in metres. */
function walls(w: number, h: number, d: number, x: number, y: number, z: number, tint: THREE.Color, bays = BAYS, rows = BAYS) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let f = 0; f < 6; f++) for (let j = 0; j < 4; j++) {
    const i = f * 4 + j;
    if (f === 2 || f === 3) { uv.setXY(i, 0.004, 0.004); continue; }
    const span = Math.max(1, Math.round((f < 2 ? d : w) / BAY));
    uv.setXY(i, uv.getX(i) * span / bays, uv.getY(i) * (rows === 1 ? 1 : Math.round(h / FLOOR) / rows));
  }
  g.translate(x, y + h / 2, z);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([tint.r, tint.g, tint.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

let made: Record<string, THREE.MeshStandardMaterial> | null = null;

/** Draws the towers. `sign` makes the name board over each lobby. */
export function buildTowers(parent: THREE.Object3D, list: Tower[], y0: number, sign: ((t: Tower) => THREE.Mesh) | null, stairs: (n: number) => 'n' | 's' | 'e' | 'w' | null = () => null) {
  const by: Record<TowerStyle | 'trim' | 'shop', THREE.BufferGeometry[]> = { glass: [], flats: [], bands: [], trim: [], shop: [] };
  const white = new THREE.Color('#ffffff');
  const trim = (w: number, h: number, d: number, x: number, y: number, z: number, tone = '#cfc9bc') => by.trim.push(walls(w, h, d, x, y, z, new THREE.Color(tone)));
  /** Real balconies over the painted ones: a floor slab and a parapet on every other bay. */
  const balconies = (w: number, h: number, d: number, x: number, y: number, z: number, tint: string, without: number) => {
    const slab = new THREE.Color(tint).multiplyScalar(0.92);
    const wall = new THREE.Color(tint).multiplyScalar(1.04);
    for (let side = 0; side < 4; side++) {
      if (side === without) continue;
      const across = side % 2 ? d : w, out = (side % 2 ? w : d) / 2 + 0.45;
      const n = Math.max(1, Math.round(across / BAY)), bay = across / n;
      const a = side * Math.PI / 2;
      for (let i = 0; i < n; i += 2) for (let j = 0; j < Math.round(h / FLOOR); j++) {
        const u = -across / 2 + bay * (i + 0.5);
        const cx = x + Math.cos(a) * u + Math.sin(a) * out, cz = z - Math.sin(a) * u + Math.cos(a) * out;
        const [bw, bd] = side % 2 ? [0.9, bay * 0.92] : [bay * 0.92, 0.9];
        by.trim.push(walls(bw, 0.16, bd, cx, y + j * FLOOR, cz, slab));
        const [pw, pd] = side % 2 ? [0.1, bd] : [bw, 0.1];
        by.trim.push(walls(pw, 0.85, pd, cx + Math.sin(a) * 0.4, y + j * FLOOR + 0.16, cz + Math.cos(a) * 0.4, wall));
      }
    }
  };
  list.forEach((t, n) => {
    const tint = new THREE.Color(t.tint);
    const body = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      by[t.style].push(walls(w, h, d, x, y, z, tint));
      // none where a stair goes up
      if (t.style === 'flats' && sign) balconies(w, h, d, x, y, z, t.tint, ['s', 'e', 'n', 'w'].indexOf(stairs(n) ?? ''));
    };
    const H = (t.floors - 1) * FLOOR;
    const top = y0 + PODIUM + H;
    // a glazed lobby on a stone base with a canopy
    by.shop.push(walls(t.w, PODIUM - 0.6, t.d, t.x, y0, t.z, white, 4, 1));
    trim(t.w + 1.2, 0.6, t.d + 1.2, t.x, y0 + PODIUM - 0.6, t.z, '#e4ded0');
    trim(t.w + 0.8, 0.25, t.d + 0.8, t.x, y0, t.z, '#9a948a');
    const shape = shapeOf(t, n);
    if (shape === 0) {
      body(t.w, H, t.d, t.x, y0 + PODIUM, t.z);
    } else if (shape === 1) {
      // steps back above two thirds
      const h1 = Math.round((t.floors - 1) * 0.66) * FLOOR;
      body(t.w, h1, t.d, t.x, y0 + PODIUM, t.z);
      trim(t.w + 0.4, 0.9, t.d + 0.4, t.x, y0 + PODIUM + h1 - 0.1, t.z);
      body(t.w * 0.72, H - h1, t.d * 0.72, t.x, y0 + PODIUM + h1, t.z);
    } else {
      // two slabs of different height
      body(t.w * 0.55, H, t.d, t.x - t.w * 0.225, y0 + PODIUM, t.z);
      body(t.w * 0.45, H - 2 * FLOOR, t.d * 0.86, t.x + t.w * 0.275, y0 + PODIUM, t.z);
      trim(t.w * 0.45 + 0.3, 1, t.d * 0.86 + 0.3, t.x + t.w * 0.275, top - 2 * FLOOR, t.z);
    }
    // roof: parapet, lift house, tanks and a mast
    const roof = roofOf(t, n);
    const rx = roof.x, rw = roof.w / t.w, rd = roof.d / t.d;
    trim(t.w * rw + 0.35, 1.1, t.d * rd + 0.35, rx, top - 0.1, t.z);
    trim(t.w * rw * 0.4, 3, t.d * rd * 0.4, rx, top + 0.8, t.z, '#b9b3a6');
    for (const [dx, dz] of [[-0.3, 0.3], [0.3, 0.3]]) {
      const tank = new THREE.CylinderGeometry(0.9, 0.9, 1.8, 10).translate(rx + dx * t.w * rw, top + 1.8, t.z + dz * t.d * rd);
      const cn = tank.attributes.position.count;
      tank.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cn * 3).fill(0.08), 3));
      by.trim.push(tank);
    }
    if (t.floors > 12) trim(0.25, 9, 0.25, rx, top + 3.6, t.z, '#b0483a');
    if (sign) {
      const s = sign(t);
      const a = t.face * Math.PI / 2;
      const out = (t.face % 2 ? t.w : t.d) / 2;
      s.position.set(t.x + Math.sin(a) * (out + 0.68), y0 + PODIUM + 0.3, t.z + Math.cos(a) * (out + 0.68));
      s.rotation.y = a;
      parent.add(s);
      // canopy over the door
      trim(t.face % 2 ? 2.2 : 5, 0.2, t.face % 2 ? 5 : 2.2, t.x + Math.sin(a) * (out + 1.1), y0 + 3.1, t.z + Math.cos(a) * (out + 1.1), '#5a5f63');
    }
  });
  const mats = made ??= materials();
  for (const [k, parts] of Object.entries(by)) {
    if (!parts.length) continue;
    const m = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!, mats[k]);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
  }
}

function materials() {
  const lobby = canvas(512, 128, (c) => {
    c.fillStyle = '#7d766a';
    c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 4; i++) {
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#d8c79a');
      g.addColorStop(0.35, '#6f7f84');
      g.addColorStop(1, '#33424a');
      c.fillStyle = g;
      c.fillRect(i * 128 + 8, 12, 112, 110);
      c.fillStyle = '#aeb6b8';
      c.fillRect(i * 128 + 62, 12, 4, 110);
      c.fillRect(i * 128 + 8, 40, 112, 3);
    }
  });
  const mats: Record<string, THREE.MeshStandardMaterial> = {
    glass: new THREE.MeshStandardMaterial({ map: facade('glass'), vertexColors: true, roughness: 0.22, metalness: 0.35 }),
    flats: new THREE.MeshStandardMaterial({ map: facade('flats'), vertexColors: true, roughness: 0.9 }),
    bands: new THREE.MeshStandardMaterial({ map: facade('bands'), vertexColors: true, roughness: 0.75 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    shop: new THREE.MeshStandardMaterial({ map: lobby, vertexColors: true, roughness: 0.4 }),
  };
  litWindows(mats.glass, [8, 4], 0.3, 'step(0.05, at.x) * step(0.22, at.y)');
  litWindows(mats.flats, [4, 4], 0.45, 'step(0.12, at.x) * step(at.x, 0.88) * step(0.3, at.y) * step(at.y, 0.8) * smoothstep(0.3, 0.05, texel.r)');
  litWindows(mats.bands, [8, 4], 0.34, 'step(0.08, at.x) * step(0.27, at.y) * step(at.y, 0.72)');
  return mats;
}
