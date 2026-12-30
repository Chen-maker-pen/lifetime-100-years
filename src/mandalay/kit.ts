import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Building blocks shared by the landmarks: a pile that merges everything of
// one material into one mesh, the tiered roofs and golden pagodas of Burmese
// architecture, painted textures, and materials that are floodlit at night.

/** Things on this layer are seen in the still water of the moat and the lake. */
export const MIRRORED = 1;

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------------------
// Materials

const lit: { m: THREE.MeshStandardMaterial; k: number }[] = [];
/** Floodlights: 0 by day, 1 after dark. */
export function setFloodlights(k: number) { for (const l of lit) l.m.emissiveIntensity = l.k * k; }

/**
 * A material floodlit at night. With `foot` the light comes from lamps at that
 * height and fades over `reach` metres going up, as on the palace walls.
 */
export function floodlit(m: THREE.MeshStandardMaterial, color: string, strength: number, foot?: number, reach = 5) {
  m.emissive.set(color);
  m.emissiveIntensity = 0;
  if (m.map) m.emissiveMap = m.map;
  lit.push({ m, k: strength });
  if (foot !== undefined) {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlood;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvFlood = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvFlood = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlood;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float pool = 0.72 + 0.28 * cos((vFlood.x + vFlood.z) * 0.9);
          totalEmissiveRadiance *= 0.16 + pool * exp(-max(0.0, vFlood.y - ${foot.toFixed(2)}) / ${reach.toFixed(2)});`);
    };
    m.customProgramCacheKey = () => `flood-${foot}-${reach}`;
  }
  return m;
}

/** Two metres of old brickwork each way. */
function brickMap(base: [number, number, number], joint: string, seed: number) {
  const r = rng(seed);
  const t = painted(256, 256, (c) => {
    c.fillStyle = joint;
    c.fillRect(0, 0, 256, 256);
    const rows = 16;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 8; i++) {
      const k = 0.78 + r() * 0.36;
      c.fillStyle = `rgb(${base.map((v) => Math.min(255, v * k)).join(',')})`;
      c.fillRect(i * 32 + (j % 2) * 16 + 1, j * 16 + 1, 30, 14);
    }
    for (let i = 0; i < 26; i++) {
      const y = r() * 200;
      c.fillStyle = `rgba(30,22,16,${0.04 + r() * 0.07})`;
      c.fillRect(r() * 256, y, 3 + r() * 14, 256 - y);
    }
  });
  t.repeat.set(0.5, 0.5);
  return t;
}

export function makeMaterials() {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const roofMap = painted(128, 128, (c) => {
    const r = rng(5);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      c.fillStyle = 'rgba(0,0,0,0.28)';
      c.fillRect(0, y, 128, 2);
      for (let x = 0; x < 128; x += 16) {
        c.fillStyle = `rgba(0,0,0,${r() * 0.2})`;
        c.fillRect(x + (y / 16 % 2) * 8, y + 2, 15, 14);
      }
    }
  });
  const tile = painted(128, 128, (c) => {
    const r = rng(9);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 214 + r() * 26;
      c.fillStyle = `rgb(${v},${v - 3},${v - 12})`;
      c.fillRect(x * 32, y * 32, 32, 32);
      c.strokeStyle = 'rgba(90,84,72,0.4)';
      c.strokeRect(x * 32 + 0.5, y * 32 + 0.5, 31, 31);
    }
  });
  tile.repeat.set(0.5, 0.5);
  const grass = painted(128, 128, (c) => {
    const r = rng(31);
    c.fillStyle = '#7f8a4e';
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = `rgba(${70 + r() * 90},${90 + r() * 80},${35 + r() * 40},0.55)`;
      c.fillRect(r() * 128, r() * 128, 1 + r() * 2, 2 + r() * 4);
    }
  });
  grass.repeat.set(0.25, 0.25);
  const planks = painted(256, 128, (c) => {
    const r = rng(77);
    for (let x = 0; x < 256; x += 16) {
      const v = 118 + r() * 46;
      c.fillStyle = `rgb(${v},${v * 0.9},${v * 0.78})`;
      c.fillRect(x, 0, 15, 128);
      c.fillStyle = 'rgba(28,20,14,0.9)';
      c.fillRect(x + 15, 0, 1.4, 128);
      for (let k = 0; k < 14; k++) { c.fillStyle = `rgba(40,30,22,${r() * 0.28})`; c.fillRect(x + r() * 13, r() * 128, 1, 10 + r() * 50); }
    }
  });
  return {
    brick: floodlit(std({ map: brickMap([168, 88, 60], '#8d7566', 3), roughness: 0.92 }), '#ff9a3c', 1.5, 1.2, 5.5),
    clockBrick: floodlit(std({ map: brickMap([158, 48, 38], '#a98a7c', 4), roughness: 0.85 }), '#ff9c58', 0.9, 1.2, 14),
    stone: std({ map: tile, color: '#9a9384', roughness: 0.95 }),
    tile: std({ map: tile, roughness: 0.55 }),
    white: floodlit(std({ color: '#f2efe6', roughness: 0.75 }), '#ffd9a0', 0.42, undefined),
    shrine: floodlit(std({ color: '#ffffff', vertexColors: true, roughness: 0.72 }), '#c8d4ff', 0.1, undefined),
    gold: floodlit(std({ color: '#e0a83a', roughness: 0.3, metalness: 0.72 }), '#ff9d1e', 0.62, undefined),
    red: floodlit(std({ map: roofMap, color: '#8f3324', roughness: 0.7 }), '#ff5a1e', 0.5, undefined),
    teak: floodlit(std({ map: roofMap, color: '#6b4530', roughness: 0.75 }), '#ff7a28', 0.62, undefined),
    lacquer: floodlit(std({ color: '#7d2018', roughness: 0.42 }), '#ff5a28', 0.55, undefined),
    green: floodlit(std({ color: '#2e8f7c', roughness: 0.18, metalness: 0.5 }), '#5affd0', 0.35, undefined),
    wood: std({ color: '#5d4634', roughness: 0.9 }),
    planks: std({ map: planks, roughness: 0.92 }),
    grass: std({ map: grass, roughness: 1 }),
    dark: std({ color: '#241a14', roughness: 0.8 }),
    tin: std({ map: roofMap, color: '#8c4436', roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide }),
    marble: floodlit(std({ color: '#f7f5ef', roughness: 0.28 }), '#fff0d0', 0.5, undefined),
    road: std({ color: '#c9382c', roughness: 0.7 }),
  };
}
export type Mats = ReturnType<typeof makeMaterials>;

// ---------------------------------------------------------------------------
// Merging

export class Pile {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  constructor(readonly m: Mats) {}

  add(material: THREE.Material, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0) {
    const flat = g.index ? g.toNonIndexed() : g;
    if (ry) flat.rotateY(ry);
    flat.translate(x, y, z);
    if (!flat.attributes.uv) flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2));
    const list = this.parts.get(material);
    if (list) list.push(flat); else this.parts.set(material, [flat]);
    return this;
  }

  /** A box standing on y, its texture measured in metres. */
  box(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < 24; i++) { const [a, b] = size[i >> 2]; uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); }
    return this.add(material, g.translate(0, h / 2, 0), x, y, z, ry);
  }

  /** A four-sided roof with a flat top: eaves w × d, rising h to tw × td. */
  hip(material: THREE.Material, w: number, d: number, tw: number, td: number, h: number, x: number, y: number, z: number, ry = 0) {
    const a = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
    const b = [[-tw / 2, td / 2], [tw / 2, td / 2], [tw / 2, -td / 2], [-tw / 2, -td / 2]];
    const pos: number[] = [];
    const uv: number[] = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const L = Math.hypot(a[j][0] - a[i][0], a[j][1] - a[i][1]);
      const T = Math.hypot(b[j][0] - b[i][0], b[j][1] - b[i][1]);
      const v = Math.hypot(h, (i % 2 ? w - tw : d - td) / 2);
      const p = [[...a[i], 0, 0, 0], [...a[j], 0, L, 0], [...b[j], h, (L + T) / 2, v], [...b[i], h, (L - T) / 2, v]];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(p[k][0], p[k][2], p[k][1]); uv.push(p[k][3] * 0.5, p[k][4] * 0.5); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return this.add(material, g, x, y, z, ry);
  }

  /** One mesh for each material. */
  build(parent: THREE.Object3D, o: { cast?: boolean; mirror?: boolean; name?: string; /** Not drawn from further than this. */ reach?: number } = {}) {
    const out: THREE.Mesh[] = [];
    for (const [material, list] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(list)!, material);
      m.castShadow = o.cast ?? true;
      m.receiveShadow = true;
      if (o.name) m.name = o.name;
      if (o.reach) m.userData.reach = o.reach;
      if (o.mirror) m.layers.enable(MIRRORED);
      parent.add(m);
      out.push(m);
    }
    this.parts.clear();
    return out;
  }
}

// ---------------------------------------------------------------------------
// Architecture

/** The umbrella and spire that crown a pagoda or a tiered roof, h tall. */
function crown(p: Pile, x: number, y: number, z: number, h: number, seg = 8) {
  const w = h * 0.13;
  p.add(p.m.gold, new THREE.LatheGeometry([[w * 1.3, 0], [w, h * 0.08], [w * 1.05, h * 0.12], [w * 0.6, h * 0.3], [w * 0.8, h * 0.34], [w * 0.4, h * 0.5], [w * 0.62, h * 0.53], [w * 0.22, h * 0.68], [w * 0.08, h * 0.88], [0.001, h]].map(([r, v]) => new THREE.Vector2(r, v)), seg), x, y, z);
}

/**
 * A pyatthat: roof upon roof, each smaller, with gilded eaves, flame-shaped
 * corners and a golden spire. Returns the height reached.
 */
export function pyatthat(p: Pile, x: number, y: number, z: number, w: number, d: number, tiers: number, roof: THREE.Material = p.m.red) {
  const { gold, lacquer } = p.m;
  let h = y;
  for (let i = 0; i < tiers; i++) {
    const rise = Math.max(0.5, Math.min(w, d) * 0.2);
    p.box(gold, w * 1.02, 0.16, d * 1.02, x, h - 0.08, z);
    p.hip(roof, w, d, w * 0.58, d * 0.58, rise, x, h + 0.08, z);
    // the upswept corners and the leaf over the middle of each eave
    const s = Math.max(0.35, Math.min(w, d) * 0.12);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(gold, new THREE.ConeGeometry(s * 0.22, s * 1.7, 4), x + sx * w * 0.5, h + s * 0.7, z + sz * d * 0.5);
    for (const [ox, oz] of [[0, d * 0.5], [0, -d * 0.5], [w * 0.5, 0], [-w * 0.5, 0]]) p.add(gold, new THREE.ConeGeometry(s * 0.34, s * 1.5, 4), x + ox, h + s * 0.65, z + oz);
    h += rise + 0.08;
    const neck = Math.max(0.35, Math.min(w, d) * 0.13);
    if (i < tiers - 1) {
      p.box(lacquer, w * 0.54, neck, d * 0.54, x, h, z);
      p.box(gold, w * 0.56, neck * 0.3, d * 0.56, x, h, z);
      h += neck;
    }
    w *= 0.74;
    d *= 0.74;
  }
  const top = Math.min(w, d) * 0.7;
  p.box(gold, top, top * 0.5, top, x, h - 0.1, z);
  crown(p, x, h + top * 0.4, z, Math.max(1.6, top * 2.6));
  return h + top * 0.4 + Math.max(1.6, top * 2.6);
}

/** A golden pagoda on white terraces: R is half the lowest terrace, H the full height. */
export function pagoda(p: Pile, x: number, y: number, z: number, R: number, H: number, golden = 1) {
  const { white, gold } = p.m;
  let h = y;
  const step = H * 0.055;
  for (let i = 0; i < 4; i++) {
    const w = 2 * R * (1 - i * 0.13);
    const m = i >= 4 - golden * 2 ? gold : white;
    p.box(m, w, step, w, x, h, z);
    p.box(gold, w * 1.015, step * 0.14, w * 1.015, x, h + step * 0.86, z);
    // little pagodas on the corners of every terrace
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) crown(p, x + sx * w * 0.455, h + step, z + sz * w * 0.455, step * (2.3 - i * 0.25), 6);
    h += step;
  }
  const r = R * 0.54;
  const left = y + H - h;
  const line = [[1.12, 0], [1.14, 0.03], [1.02, 0.05], [1.05, 0.08], [0.95, 0.1], [0.98, 0.13], [0.86, 0.17], [0.8, 0.24], [0.68, 0.31], [0.5, 0.37], [0.42, 0.41], [0.46, 0.43], [0.36, 0.46], [0.4, 0.48], [0.3, 0.51], [0.33, 0.53], [0.24, 0.56], [0.27, 0.58], [0.2, 0.62], [0.24, 0.68], [0.15, 0.75], [0.09, 0.8], [0.2, 0.805], [0.13, 0.85], [0.14, 0.86], [0.07, 0.9], [0.02, 0.96], [0.001, 1]];
  p.add(gold, new THREE.LatheGeometry(line.map(([a, b]) => new THREE.Vector2(a * r, b * left)), 24), x, h, z);
  return y + H;
}

/**
 * A chinthe, the lion that guards a pagoda, sitting up and looking along -z.
 * White, with a gilded mane, brows, claws and crest; h tall.
 */
export function chinthe(p: Pile, x: number, y: number, z: number, h: number, ry: number) {
  const { white, gold, dark, road } = p.m;
  const put = (m: THREE.Material, g: THREE.BufferGeometry, px: number, py: number, pz: number) => {
    const s = h / 6;
    g.translate(px, py, pz).scale(s, s, s);
    p.add(m, g, x, y, z, ry);
  };
  const ball = (r: number, sx = 1, sy = 1, sz = 1, seg = 14) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)).scale(sx, sy, sz);
  put(white, new THREE.BoxGeometry(3.2, 0.5, 4.6), 0, 0.25, 0.3);
  put(gold, new THREE.BoxGeometry(3.3, 0.12, 4.7), 0, 0.5, 0.3);
  // haunches, back and chest
  put(white, ball(1.25, 0.95, 1, 1.15), 0, 1.6, 1.3);
  for (const s of [-1, 1]) {
    put(white, ball(0.85, 0.7, 1.15, 1.2), s * 0.95, 1.35, 1.35);
    put(white, new THREE.CapsuleGeometry(0.36, 0.9, 4, 10).rotateX(Math.PI / 2), s * 1.05, 0.85, 0.6);
    put(gold, ball(0.42, 1, 0.6, 1.1, 10), s * 1.05, 0.75, -0.1);
    // straight forelegs with bands
    put(white, new THREE.CylinderGeometry(0.36, 0.42, 2.5, 12), s * 0.68, 1.75, -1.05);
    put(gold, new THREE.CylinderGeometry(0.45, 0.45, 0.16, 12), s * 0.68, 1.2, -1.05);
    put(gold, new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12), s * 0.68, 2.6, -1.05);
    put(white, ball(0.48, 0.95, 0.6, 1.25, 12), s * 0.68, 0.75, -1.3);
    for (const k of [-1, 0, 1]) put(gold, new THREE.ConeGeometry(0.09, 0.3, 6).rotateX(-Math.PI / 2), s * 0.68 + k * 0.24, 0.68, -1.95);
  }
  put(white, ball(1.25, 0.9, 1.45, 0.95), 0, 2.7, 0.05);
  put(white, ball(1, 0.95, 1.2, 0.8), 0, 3, -0.65);
  // breast plate of overlapping leaves
  for (let i = 0; i < 4; i++) for (let k = -1; k <= 1; k++) put(gold, ball(0.27, 1, 1.2, 0.35, 8), k * 0.42 + (i % 2) * 0.12, 3.55 - i * 0.42, -1.33 - (i === 1 || i === 2 ? 0.12 : 0) + Math.abs(k) * 0.14);
  // the mane: two rings of curls behind the face
  for (const [n, r, oz, s] of [[13, 1.13, -0.35, 0.3], [11, 0.92, 0.1, 0.36]]) for (let i = 0; i < n; i++) {
    const a = -0.5 + i / (n - 1) * (Math.PI + 1);
    put(gold, ball(s, 1, 1, 0.75, 8), Math.cos(a) * r, 4.45 + Math.sin(a) * r * 1.02, oz);
  }
  // the head: brow, muzzle, open jaws, teeth, tongue and bulging eyes
  put(white, ball(0.98, 1, 0.98, 0.95), 0, 4.5, -0.5);
  put(white, ball(0.6, 1.15, 0.62, 1.05), 0, 4.55, -1.4);
  put(white, ball(0.5, 1.15, 0.36, 1.05), 0, 3.82, -1.25);
  put(dark, ball(0.52, 1.02, 0.5, 0.8), 0, 4.15, -1.22);
  put(road, ball(0.25, 1, 0.3, 1.7, 8), 0, 4.0, -1.6);
  for (const k of [-3, -2, -1, 1, 2, 3]) {
    const big = Math.abs(k) === 3 ? 0.32 : 0.16;
    put(white, new THREE.ConeGeometry(0.08, big, 6).rotateX(Math.PI), k * 0.17, 4.3 - big / 2, -1.88 + Math.abs(k) * 0.1);
    put(white, new THREE.ConeGeometry(0.07, big * 0.9, 6), k * 0.16, 3.95 + big / 2, -1.68 + Math.abs(k) * 0.08);
  }
  put(gold, ball(0.22, 1.5, 0.8, 0.8, 10), 0, 4.88, -1.9);
  for (const s of [-1, 1]) {
    put(white, ball(0.27, 1, 1, 0.7, 12), s * 0.42, 5.02, -1.2);
    put(dark, ball(0.13, 1, 1, 0.6, 8), s * 0.42, 5.02, -1.4);
    put(gold, new THREE.TorusGeometry(0.33, 0.08, 6, 14, Math.PI), s * 0.42, 5.08, -1.2);
    put(gold, new THREE.ConeGeometry(0.24, 0.85, 6).rotateZ(-s * 0.7), s * 0.98, 5.25, -0.35);
  }
  // the crest, and the tail up the back
  for (let i = 0; i < 3; i++) put(gold, new THREE.ConeGeometry(0.3 - i * 0.07, 0.75, 7), 0, 5.55 + i * 0.36, -0.55);
  put(gold, new THREE.TorusGeometry(1.05, 0.17, 7, 18, Math.PI * 0.9).rotateY(Math.PI / 2), 0, 2.4, 2.1);
  put(gold, ball(0.36, 0.8, 1.3, 0.8, 9), 0, 3.6, 2.2);
}

/** A small open pavilion: four posts, a floor and a tiered roof. */
export function pavilion(p: Pile, x: number, y: number, z: number, w: number, d: number, tiers: number, h = 3) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.box(p.m.lacquer, 0.26, h, 0.26, x + sx * (w / 2 - 0.3), y, z + sz * (d / 2 - 0.3));
    p.box(p.m.gold, 0.32, 0.2, 0.32, x + sx * (w / 2 - 0.3), y + h - 0.35, z + sz * (d / 2 - 0.3));
  }
  return pyatthat(p, x, y + h, z, w * 1.15, d * 1.15, tiers);
}
