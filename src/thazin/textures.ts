import * as THREE from 'three';

// Procedural, tileable textures. Each surface gets a colour map and a bump
// map so wood, woven bamboo, bamboo poles, thatch and dirt read differently
// up close without shipping image files.

function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function periodicNoise(seed: number, period: number) {
  const r = random(seed);
  const values = new Float32Array(period * period);
  for (let i = 0; i < values.length; i++) values[i] = r();
  const at = (x: number, y: number) =>
    values[(((x % period) + period) % period) + (((y % period) + period) % period) * period];
  return (u: number, v: number) => {
    const x = u * period;
    const y = v * period;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
    return a + (b - a) * fy;
  };
}

function fbm(seed: number, base: number, octaves: number) {
  const layers = Array.from({ length: octaves }, (_, o) => periodicNoise(seed + o * 31, base << o));
  return (u: number, v: number) => {
    let sum = 0;
    let weight = 0.5;
    let total = 0;
    for (const layer of layers) {
      sum += layer(u, v) * weight;
      total += weight;
      weight *= 0.5;
    }
    return sum / total;
  };
}

type Rgb = [number, number, number];
const hex = (value: string): Rgb => {
  const c = new THREE.Color(value);
  c.convertLinearToSRGB();
  return [c.r, c.g, c.b];
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a: Rgb, s: number): Rgb => [a[0] * s, a[1] * s, a[2] * s];

interface Painted { color: HTMLCanvasElement; height: HTMLCanvasElement; }

function paint(size: number, pixel: (u: number, v: number) => [Rgb, number]): Painted {
  const color = document.createElement('canvas');
  const height = document.createElement('canvas');
  color.width = color.height = height.width = height.height = size;
  const c = color.getContext('2d')!;
  const h = height.getContext('2d')!;
  const cData = c.createImageData(size, size);
  const hData = h.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [rgb, bump] = pixel((x + 0.5) / size, (y + 0.5) / size);
      const k = (y * size + x) * 4;
      cData.data[k] = Math.max(0, Math.min(255, rgb[0] * 255));
      cData.data[k + 1] = Math.max(0, Math.min(255, rgb[1] * 255));
      cData.data[k + 2] = Math.max(0, Math.min(255, rgb[2] * 255));
      cData.data[k + 3] = 255;
      hData.data[k] = hData.data[k + 1] = hData.data[k + 2] = Math.max(0, Math.min(255, bump * 255));
      hData.data[k + 3] = 255;
    }
  }
  c.putImageData(cData, 0, 0);
  h.putImageData(hData, 0, 0);
  return { color, height };
}

/** Draws a shape at every wrapped offset so it tiles. */
function wrapped(size: number, draw: (dx: number, dy: number) => void) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(dx, dy);
}

function toTextures({ color, height }: Painted) {
  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(height);
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  return { map, bump };
}

function dirt() {
  const size = 512;
  const broad = fbm(11, 4, 4);
  const fine = fbm(17, 32, 3);
  const light = hex('#d2b48c');
  const dark = hex('#a08060');
  const red = hex('#b98a62');
  const r = random(5);
  const painted = paint(size, (u, v) => {
    const n = broad(u, v);
    const f = fine(u, v);
    let col = mix(dark, light, THREE.MathUtils.clamp(n * 1.5 - 0.2, 0, 1));
    col = mix(col, red, Math.max(0, n - 0.55) * 0.9);
    const speck = r();
    col = scale(col, 0.88 + f * 0.24 + (speck > 0.985 ? 0.25 : speck < 0.02 ? -0.25 : 0));
    return [col, 0.35 + f * 0.3 + n * 0.2];
  });
  // Pebbles and small stones pressed into the path.
  const c = painted.color.getContext('2d')!;
  const h = painted.height.getContext('2d')!;
  for (let i = 0; i < 220; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 1.2 + r() ** 3 * 6;
    const angle = r() * Math.PI;
    const tone = 0.75 + r() * 0.35;
    wrapped(size, (dx, dy) => {
      c.fillStyle = `rgb(${Math.round(150 * tone + 40)},${Math.round(128 * tone + 30)},${Math.round(104 * tone + 22)})`;
      c.beginPath();
      c.ellipse(x + dx, y + dy, rad, rad * (0.6 + r() * 0.3), angle, 0, Math.PI * 2);
      c.fill();
      const g = h.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      g.addColorStop(0, '#fff');
      g.addColorStop(1, '#888');
      h.fillStyle = g;
      h.beginPath();
      h.ellipse(x + dx, y + dy, rad, rad * 0.8, angle, 0, Math.PI * 2);
      h.fill();
    });
  }
  // Dry cracks.
  c.strokeStyle = 'rgba(70,45,28,.35)';
  h.strokeStyle = 'rgba(0,0,0,.5)';
  for (let i = 0; i < 30; i++) {
    let x = r() * size;
    let y = r() * size;
    c.lineWidth = h.lineWidth = 0.6 + r();
    c.beginPath();
    h.beginPath();
    c.moveTo(x, y);
    h.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (r() - 0.5) * 26;
      y += (r() - 0.5) * 26;
      c.lineTo(x, y);
      h.lineTo(x, y);
    }
    c.stroke();
    h.stroke();
  }
  return toTextures(painted);
}

function grass() {
  const size = 512;
  const broad = fbm(23, 4, 4);
  const lush = hex('#55732f');
  const dry = hex('#8d8a45');
  const deep = hex('#38521f');
  const r = random(9);
  const painted = paint(size, (u, v) => {
    const n = broad(u, v);
    const col = mix(mix(deep, lush, n * 1.4), dry, Math.max(0, n - 0.6) * 1.6);
    return [scale(col, 0.92 + r() * 0.16), 0.4 + r() * 0.2];
  });
  const c = painted.color.getContext('2d')!;
  const h = painted.height.getContext('2d')!;
  const blades = ['#6b8a3a', '#4c6a26', '#7f9a46', '#9aa155', '#3f5a1f', '#a49a5a'];
  for (let i = 0; i < 9000; i++) {
    const x = r() * size;
    const y = r() * size;
    const len = 4 + r() * 10;
    const a = r() * Math.PI * 2;
    c.strokeStyle = blades[Math.floor(r() * blades.length)];
    c.lineWidth = h.lineWidth = 0.7 + r() * 0.9;
    h.strokeStyle = `rgba(255,255,255,${0.3 + r() * 0.5})`;
    wrapped(size, (dx, dy) => {
      c.beginPath();
      c.moveTo(x + dx, y + dy);
      c.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
      c.stroke();
      h.beginPath();
      h.moveTo(x + dx, y + dy);
      h.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
      h.stroke();
    });
  }
  return toTextures(painted);
}

/** Weathered teak planks; grain runs along v. */
function wood() {
  const size = 512;
  const warp = fbm(41, 4, 3);
  const fine = fbm(43, 64, 2);
  const planks = 4;
  const r = random(3);
  const tints = Array.from({ length: planks }, () => 0.85 + r() * 0.3);
  const offsets = Array.from({ length: planks }, () => r() * 10);
  const darkTeak = hex('#5e3a22');
  const teak = hex('#94643f');
  const weathered = hex('#8a7f70');
  const painted = paint(size, (u, v) => {
    const pu = u * planks;
    const index = Math.floor(pu);
    const local = pu - index;
    const gap = local < 0.025 || local > 0.975;
    const grain = Math.sin((pu * 11 + offsets[index] + warp(u, v) * 5) * Math.PI * 2);
    const ring = 0.5 + grain * 0.5;
    let col = mix(darkTeak, teak, ring * 0.6 + fine(u, v) * 0.4);
    col = mix(col, weathered, warp(u + 0.5, v) * 0.35);
    col = scale(col, tints[index]);
    if (gap) col = scale(col, 0.35);
    return [col, gap ? 0.05 : 0.5 + grain * 0.12 + fine(u, v) * 0.2];
  });
  const c = painted.color.getContext('2d')!;
  const h = painted.height.getContext('2d')!;
  for (let i = 0; i < 7; i++) {
    const x = (Math.floor(r() * planks) + 0.3 + r() * 0.4) * size / planks;
    const y = r() * size;
    wrapped(size, (dx, dy) => {
      c.fillStyle = 'rgba(48,28,15,.75)';
      c.beginPath();
      c.ellipse(x + dx, y + dy, 4 + r() * 3, 9 + r() * 6, 0, 0, Math.PI * 2);
      c.fill();
      h.fillStyle = 'rgba(0,0,0,.5)';
      h.beginPath();
      h.ellipse(x + dx, y + dy, 5, 10, 0, 0, Math.PI * 2);
      h.fill();
    });
  }
  return toTextures(painted);
}

/** Woven bamboo matting (ya-hta) in a two-over-two twill. */
function weave() {
  const size = 512;
  const strips = 16;
  const streak = fbm(51, 8, 3);
  const r = random(77);
  const tint = Array.from({ length: strips * 2 }, () => 0.82 + r() * 0.3);
  const skin = hex('#d4b77c');
  const pith = hex('#b08c55');
  const gapColour = hex('#3d2e1b');
  const painted = paint(size, (u, v) => {
    const i = Math.floor(u * strips);
    const j = Math.floor(v * strips);
    const fu = u * strips - i;
    const fv = v * strips - j;
    const horizontalOver = (((i - j) % 4) + 4) % 4 < 2;
    const across = horizontalOver ? fv : fu;
    const along = horizontalOver ? u : v;
    const id = horizontalOver ? j : i + strips;
    const edge = Math.min(across, 1 - across);
    if (edge < 0.06) return [gapColour, 0.02];
    const base = id % 2 === 0 ? skin : pith;
    const lines = streak(horizontalOver ? u * 4 : across * 0.1 + i * 0.07, horizontalOver ? across * 0.1 + j * 0.07 : v * 4);
    let col = scale(base, tint[id] * (0.8 + lines * 0.35));
    col = scale(col, 0.72 + Math.sin(Math.PI * across) * 0.3);
    const dip = 0.85 + 0.15 * Math.sin(Math.PI * ((along * strips / 2) % 1));
    return [col, (0.35 + Math.sin(Math.PI * across) * 0.6) * dip];
  });
  return toTextures(painted);
}

/** Bamboo pole skin; one internode per tile along v, node ring at v = 0. */
function bamboo() {
  const size = 256;
  const streak = fbm(61, 4, 3);
  const r = random(8);
  const straw = hex('#c9b27a');
  const green = hex('#9c9a5c');
  const node = hex('#6d5a35');
  const painted = paint(size, (u, v) => {
    const n = Math.min(v, 1 - v);
    const lines = streak(u * 8, v * 0.5);
    let col = mix(straw, green, streak(u, v) * 0.7);
    col = scale(col, 0.85 + lines * 0.3 + (r() - 0.5) * 0.05);
    if (n < 0.035) col = mix(node, col, n / 0.035 * 0.6);
    const ridge = n < 0.035 ? 1 - n / 0.035 : 0;
    return [col, 0.45 + lines * 0.1 + ridge * 0.45];
  });
  return toTextures(painted);
}

function thatch() {
  const size = 512;
  const rows = 4;
  const strand = periodicNoise(71, 256);
  const strandB = periodicNoise(73, 64);
  const tone = fbm(75, 4, 3);
  const light = hex('#b39a6a');
  const dark = hex('#4e4030');
  const grey = hex('#8a8478');
  const painted = paint(size, (u, v) => {
    const row = u * rows;
    const t = row - Math.floor(row);
    const s = strand(v, t * 0.1 + Math.floor(row) * 0.37) * 0.6 + strandB(v + Math.floor(row) * 0.21, t * 0.05) * 0.4;
    let col = mix(dark, light, s);
    col = mix(col, grey, tone(u, v) * 0.45);
    col = scale(col, 1 - smooth01(0.7, 1, t) * 0.32);
    return [col, s * 0.6 + (1 - t) * 0.4];
  });
  return toTextures(painted);
}

function stone() {
  const size = 256;
  const n = fbm(81, 8, 4);
  const a = hex('#6f6a62');
  const b = hex('#a39d90');
  const painted = paint(size, (u, v) => {
    const x = n(u, v);
    return [mix(a, b, x), x];
  });
  return toTextures(painted);
}

function smooth01(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Alpha texture for palm fronds: a midrib with drooping leaflets. */
function frond() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const r = random(91);
  c.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const t = i / 70;
    const x = 12 + t * 490;
    const len = 58 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08));
    for (const side of [-1, 1]) {
      const g = 90 + r() * 60;
      c.strokeStyle = `rgb(${Math.round(g * 0.55)},${Math.round(g)},${Math.round(g * 0.32)})`;
      c.lineWidth = 3 + r() * 2;
      c.beginPath();
      c.moveTo(x, 64);
      c.quadraticCurveTo(x + 14, 64 + side * len * 0.5, x + 26, 64 + side * len);
      c.stroke();
    }
  }
  c.strokeStyle = '#6d6b3a';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(0, 64);
  c.lineTo(512, 64);
  c.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Alpha texture for broadleaf canopy cards. */
function leaves() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const r = random(97);
  for (let i = 0; i < 230; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 108;
    const x = 128 + Math.cos(a) * d;
    const y = 128 + Math.sin(a) * d;
    const g = 70 + r() * 80;
    c.fillStyle = `rgb(${Math.round(g * 0.6)},${Math.round(g)},${Math.round(g * 0.38)})`;
    c.beginPath();
    c.ellipse(x, y, 4 + r() * 3, 9 + r() * 5, r() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Tileable ripple normal map for paddy water. */
function ripples() {
  const size = 256;
  const n = fbm(101, 8, 3);
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] = n(x / size, y / size);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hx = heights[y * size + ((x + 1) % size)] - heights[y * size + ((x - 1 + size) % size)];
      const hy = heights[((y + 1) % size) * size + x] - heights[((y - 1 + size) % size) * size + x];
      const v = new THREE.Vector3(-hx * 6, -hy * 6, 1).normalize();
      const k = (y * size + x) * 4;
      data[k] = (v.x * 0.5 + 0.5) * 255;
      data[k + 1] = (v.y * 0.5 + 0.5) * 255;
      data[k + 2] = (v.z * 0.5 + 0.5) * 255;
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function createTextures() {
  return {
    dirt: dirt(),
    grass: grass(),
    wood: wood(),
    weave: weave(),
    bamboo: bamboo(),
    thatch: thatch(),
    stone: stone(),
    frond: frond(),
    leaves: leaves(),
    ripples: ripples(),
  };
}
export type Textures = ReturnType<typeof createTextures>;
