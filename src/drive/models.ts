import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Trishaw } from '../trip/vehicles';

// The vehicles of Mandalay's streets: an underbone motorbike, a pedal
// trishaw, a Probox-style wagon, a sedan, a pickup "line car", a minivan and
// a small truck. Each is built once and baked down to two meshes, bodywork
// (tinted per vehicle) and trim, so all the traffic of one kind takes two
// draw calls and the player's own vehicle uses the very same model. Every model stands on
// its own origin, facing -z.

export type Kind = 'moto' | 'trishaw' | 'car' | 'sedan' | 'pickup' | 'van' | 'truck';
export const KINDS: Kind[] = ['moto', 'trishaw', 'car', 'sedan', 'pickup', 'van', 'truck'];

export interface Baked {
  /** Bodywork and glass: vertex colours over the vehicle's own colour. */
  paint: THREE.BufferGeometry;
  /** Tyres, lamps' housings, chrome, seats. */
  trim: THREE.BufferGeometry;
}
export interface Model extends Baked {
  length: number; width: number;
  wheels: { x: number; y: number; z: number; r: number; w: number; steers: boolean }[];
  /** Lamp centres: headlamps and tail lamps, and how big a lens is. */
  head: { x: number; y: number; z: number }[]; tail: { x: number; y: number; z: number }[]; lens: [number, number];
}

// ---------------------------------------------------------------------------
// Shared materials

export const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.25 });
export const TRIM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });

const GLASS = '#151c21';
const WHITE = '#ffffff';
const BLACK = '#191a1c';
const RUBBER = '#141414';
const STEEL = '#a9adb0';
const GREY = '#4a4d50';

/** Collects coloured geometry for one of the two meshes. */
class Pile {
  readonly paint: THREE.BufferGeometry[] = [];
  readonly trim: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string, painted = false) {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(flat.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') flat.deleteAttribute(k);
    if (!flat.attributes.color) {
      const c = new THREE.Color(color);
      const a = new Float32Array(flat.attributes.position.count * 3);
      for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
      flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    (painted ? this.paint : this.trim).push(flat);
    return this;
  }
  box(color: string, w: number, h: number, d: number, x: number, y: number, z: number, painted = false, rx = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), color, painted);
  }
  tube(color: string, a: number[], b: number[], r: number, painted = false, r1 = r) {
    const p = new THREE.Vector3(...a as [number, number, number]);
    const q = new THREE.Vector3(...b as [number, number, number]);
    const g = new THREE.CylinderGeometry(r1, r, p.distanceTo(q), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
    return this.add(g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), color, painted);
  }
  bake(): Baked { return { paint: mergeGeometries(this.paint)!, trim: mergeGeometries(this.trim)! }; }
}

/**
 * A skin over a grid of points, rows[station][k], smooth all over; tint says
 * the colour of each cell, so windows are cut out of the same smooth shape.
 */
function skin(rows: [number, number, number][][], tint: (i: number, k: number) => string | null) {
  const K = rows[0].length;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
  const idx: number[] = [];
  const cells: (string | null)[] = [];
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < K - 1; k++) {
    const a = i * K + k;
    idx.push(a, a + 1, a + K, a + 1, a + K + 1, a + K);
    cells.push(tint(i, k));
  }
  g.setIndex(idx);
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  const keep: number[] = [];
  const color: number[] = [];
  cells.forEach((hex, n) => {
    if (!hex) return;
    const c = new THREE.Color(hex);
    for (let v = 0; v < 6; v++) { keep.push(n * 6 + v); color.push(c.r, c.g, c.b); }
  });
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const src = flat.attributes[name] as THREE.BufferAttribute;
    const a = new Float32Array(keep.length * 3);
    keep.forEach((v, i) => a.set([src.getX(v), src.getY(v), src.getZ(v)], i * 3));
    out.setAttribute(name, new THREE.BufferAttribute(a, 3));
  }
  out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return out;
}

/** Rounded solid along z: [z, centre y, width, height] stations. */
function pod(stations: [number, number, number, number][], round = 2.6, tint = WHITE, n = 14) {
  const rows = stations.map(([z, y, w, h]) => {
    const row: [number, number, number][] = [];
    for (let k = 0; k <= n; k++) {
      const a = -k / n * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      row.push([Math.sign(c) * Math.pow(Math.abs(c), 2 / round) * w / 2, y + Math.sign(s) * Math.pow(Math.abs(s), 2 / round) * h / 2, z]);
    }
    return row;
  });
  const [z0, y0] = stations[0];
  const [z1, y1] = stations[stations.length - 1];
  rows.unshift(rows[0].map(() => [0, y0, z0]));
  rows.push(rows[rows.length - 1].map(() => [0, y1, z1]));
  return skin(rows, () => tint);
}

const lerpLine = (pts: [number, number][], z: number) => {
  if (z <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (z <= pts[i][0]) {
    const t = (z - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0] || 1);
    return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t;
  }
  return pts[pts.length - 1][1];
};

/** Tyre, rim and spokes lying across x, for a wheel standing at the origin. */
function wheelInto(p: Pile, r: number, w: number, x: number, y: number, z: number, wire = false) {
  const at = (g: THREE.BufferGeometry) => g.translate(x, y, z);
  if (wire) {
    p.add(at(new THREE.TorusGeometry(r - w / 2, w / 2, 8, 26).rotateY(Math.PI / 2)), RUBBER);
    p.add(at(new THREE.TorusGeometry(r - w, 0.014, 5, 24).rotateY(Math.PI / 2)), STEEL);
    for (let i = 0; i < 9; i++) p.add(at(new THREE.BoxGeometry(0.012, (r - w) * 2, 0.007).rotateX(i / 9 * Math.PI)), STEEL);
    p.add(at(new THREE.CylinderGeometry(0.045, 0.045, w * 1.5, 10).rotateZ(Math.PI / 2)), GREY);
    return;
  }
  // tyre with rounded shoulders, a recessed steel rim and five windows in it
  p.add(at(new THREE.LatheGeometry([[r * 0.62, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.32], [r, w * 0.32], [r * 0.93, w / 2], [r * 0.62, w / 2]].map(([a, b]) => new THREE.Vector2(a, b)), 22).rotateZ(Math.PI / 2)), RUBBER);
  p.add(at(new THREE.CylinderGeometry(r * 0.64, r * 0.64, w * 0.97, 20).rotateZ(Math.PI / 2)), STEEL);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    p.add(at(new THREE.CylinderGeometry(r * 0.11, r * 0.11, w * 0.985, 7).rotateZ(Math.PI / 2).translate(0, Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4)), '#26282a');
  }
  p.add(at(new THREE.CylinderGeometry(r * 0.14, r * 0.14, w, 8).rotateZ(Math.PI / 2)), GREY);
}

/** The wheel on its own, for the player's vehicle, where wheels turn. */
export function wheelGeometry(r: number, w: number, wire: boolean) {
  const p = new Pile();
  wheelInto(p, r, w, 0, 0, 0, wire);
  return mergeGeometries(p.trim)!;
}

// ---------------------------------------------------------------------------
// Cars

interface CarSpec {
  L: number; W: number;
  /** Wheel centres and radius. */
  axles: [number, number]; r: number;
  /** Top of the lower body along the car: bonnet, waistline, boot. */
  deck: [number, number][];
  sill: number;
  /** Cabin: foot of the windscreen, its top, end of the roof, foot of the rear window; roof height. */
  cabin: [number, number, number, number]; roof: number;
  /** Side windows between pillars. */
  windows: [number, number][];
  /** Door shut lines. */
  doors: number[];
}

const CAR: Record<'car' | 'sedan' | 'pickup' | 'van' | 'truck', CarSpec> = {
  car: {
    L: 4.2, W: 1.69, axles: [-1.32, 1.23], r: 0.3, sill: 0.24,
    deck: [[-2.1, 0.66], [-1.95, 0.78], [-1.1, 0.93], [0, 0.95], [2.1, 0.97]],
    cabin: [-1.12, -0.42, 1.78, 2.06], roof: 1.5, windows: [[-0.55, 0.08], [0.17, 0.95], [1.05, 1.75]], doors: [-0.86, 0.12, 1.0],
  },
  sedan: {
    L: 4.45, W: 1.72, axles: [-1.38, 1.27], r: 0.31, sill: 0.23,
    deck: [[-2.22, 0.62], [-2.05, 0.74], [-1.15, 0.9], [0, 0.92], [1.4, 0.95], [2.05, 0.95], [2.22, 0.9]],
    cabin: [-1.18, -0.38, 0.82, 1.55], roof: 1.44, windows: [[-0.55, 0.1], [0.19, 0.92]], doors: [-0.88, 0.14, 0.98],
  },
  pickup: {
    L: 4.6, W: 1.7, axles: [-1.5, 1.4], r: 0.33, sill: 0.32,
    deck: [[-2.3, 0.74], [-2.15, 0.87], [-1.45, 0.98], [2.3, 1.0]],
    cabin: [-1.5, -0.95, -0.12, 0.0], roof: 1.62, windows: [[-1.05, -0.22]], doors: [-1.26, -0.12],
  },
  van: {
    L: 4.55, W: 1.7, axles: [-1.42, 1.35], r: 0.31, sill: 0.27,
    deck: [[-2.27, 0.86], [-2.15, 1.0], [-1.95, 1.06], [2.27, 1.06]],
    cabin: [-2.02, -1.35, 2.1, 2.24], roof: 1.92, windows: [[-1.5, -0.62], [-0.5, 0.72], [0.84, 1.98]], doors: [-1.68, -0.56, 0.78],
  },
  truck: {
    L: 5.4, W: 1.9, axles: [-1.95, 1.55], r: 0.38, sill: 0.42,
    deck: [[-2.7, 1.05], [-2.62, 1.16], [-1.2, 1.18], [-1.0, 1.18]],
    cabin: [-2.62, -2.3, -1.15, -1.05], roof: 2.1, windows: [[-2.36, -1.4]], doors: [-2.45, -1.25],
  },
};

function buildCar(kind: keyof typeof CAR): Model {
  const s = CAR[kind];
  const p = new Pile();
  const h = s.L / 2;
  // the truck's lower body is its cab only; a chassis and a flat bed follow
  const tail = kind === 'truck' ? -1.0 : h;
  const mid = (tail - h) / 2;
  const half = (tail + h) / 2;
  const wide = (z: number) => s.W / 2 * (1 - 0.13 * Math.pow(Math.abs((z - mid) / half), 5));
  // lower body: stations close together at the rounded ends
  const zs: number[] = [];
  for (let i = 0; i <= 30; i++) zs.push(mid - half * Math.cos(i / 30 * Math.PI));
  const body = zs.map((z): [number, number, number][] => {
    const w = wide(z);
    const top = lerpLine(s.deck, z);
    const low = s.sill + 0.1 * Math.pow(Math.abs((z - mid) / half), 6);
    const half1: [number, number][] = [[w * 0.9, low], [w * 0.985, low + 0.07], [w, low + (top - low) * 0.45], [w * 0.985, low + (top - low) * 0.72], [w * 0.965, top - 0.045], [w * 0.92, top - 0.008], [w * 0.55, top + 0.018], [0, top + 0.028]];
    return [...half1.map(([x, y]): [number, number, number] => [x, y, z]), ...half1.slice(0, -1).reverse().map(([x, y]): [number, number, number] => [-x, y, z])];
  });
  // close both ends with a slightly bulging face
  const face = (row: [number, number, number][], z: number, k: number): [number, number, number][] => {
    const cy = (row[0][1] + row[7][1]) / 2;
    return row.map(([x, y]) => [x * k, cy + (y - cy) * k, z]);
  };
  const first = body[0];
  const last = body[body.length - 1];
  body.unshift(face(first, -h - 0.05, 0.75));
  body.unshift(face(first, -h - 0.055, 0));
  body.push(face(last, tail + 0.03, 0.8), face(last, tail + 0.035, 0));
  p.add(skin(body, () => WHITE), WHITE, true);
  p.box(BLACK, s.W * 0.86, 0.12, half * 1.9, 0, s.sill + 0.05, mid);

  // cabin: pillars and roof in paint, windows cut from the same skin
  const [c0, c1, c2, c3] = s.cabin;
  const cut = [c0, c0 + (c1 - c0) * 0.1, c0 + (c1 - c0) * 0.93, c1, c2, c2 + (c3 - c2) * 0.1, c2 + (c3 - c2) * 0.88, c3];
  const stations = [...new Set([...cut, ...s.windows.flat().filter((z) => z > c0 && z < c3), (c1 + c2) / 2].map((z) => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
  const roofAt = (z: number, belt: number) => {
    const crown = s.roof - 0.045 * Math.pow((z - (c1 + c2) / 2) / ((c2 - c1) / 2 || 1), 2);
    if (z < c1) return belt + (s.roof - 0.045 - belt) * (z - c0) / (c1 - c0);
    if (z > c2) return belt + (s.roof - 0.045 - belt) * (c3 - z) / (c3 - c2);
    return crown;
  };
  const cabin = stations.map((z): [number, number, number][] => {
    const belt = lerpLine(s.deck, z) - 0.012;
    const top = Math.max(belt + 0.001, roofAt(z, belt));
    const up = top - belt;
    const w = wide(z) * 0.955;
    const lean = Math.min(1, up / (s.roof - belt)) * 0.13;
    const half1: [number, number][] = [[w, belt], [w - 0.006, belt + up * 0.06], [w - lean, belt + up * 0.83], [w - lean - 0.05, belt + up * 0.95], [w - lean - 0.17, top], [0, top + 0.02]];
    return [...half1.map(([x, y]): [number, number, number] => [x, y, z]), ...half1.slice(0, -1).reverse().map(([x, y]): [number, number, number] => [-x, y, z])];
  });
  const isIn = (z: number, a: number, b: number) => z > a - 0.001 && z < b + 0.001;
  p.add(skin(cabin, (i, k) => {
    const z = (stations[i] + stations[i + 1]) / 2;
    const row = k < 5 ? k : 9 - k;
    if (row === 1 && s.windows.some(([a, b]) => isIn(z, a, b))) return GLASS;
    const screen = isIn(z, cut[1], cut[2]) || (kind !== 'pickup' && kind !== 'truck' && isIn(z, cut[5], cut[6]));
    return screen && row >= 4 ? GLASS : WHITE;
  }), WHITE, true);

  // wheels sit in dark arches
  const wheels: Model['wheels'] = [];
  const ww = s.r * 0.66;
  s.axles.forEach((z, i) => {
    for (const side of [-1, 1]) {
      const w = z > tail ? s.W / 2 * 0.95 : wide(z);
      p.add(new THREE.CylinderGeometry(s.r * 1.17, s.r * 1.17, 0.12, 24, 1, false).rotateZ(Math.PI / 2).translate(side * (w - 0.053), s.r * 1.03, z), '#0c0c0d');
      wheels.push({ x: side * (w - ww / 2 + 0.018), y: s.r, z, r: s.r, w: ww, steers: i === 0 });
    }
  });

  // shut lines, handles, mirrors, bumpers, grille, plates, wipers
  for (const side of [-1, 1]) {
    for (const z of s.doors) {
      const top = lerpLine(s.deck, z) - 0.05;
      if (s.axles.some((a) => Math.abs(a - z) < s.r * 1.1)) continue;
      p.box('#101112', 0.012, top - s.sill - 0.1, 0.012, side * (wide(z) + 0.0015 - 0.004), (top + s.sill + 0.1) / 2, z);
    }
    for (const z of s.doors.slice(1)) p.box(kind === 'sedan' ? STEEL : BLACK, 0.03, 0.028, 0.15, side * (wide(z) * 0.985 + 0.004), lerpLine(s.deck, z) - 0.13, z - 0.14);
    const mz = c0 + (c1 - c0) * 0.62;
    const my = lerpLine(s.deck, mz) + 0.1;
    p.add(new THREE.SphereGeometry(0.1, 10, 8).scale(1, 0.72, 0.6).translate(side * (wide(mz) + 0.08), my, mz), kind === 'sedan' ? WHITE : BLACK, kind === 'sedan');
    p.box(BLACK, 0.12, 0.03, 0.04, side * (wide(mz) - 0.01), my - 0.04, mz);
    p.box(BLACK, 0.02, 0.05, half * 1.1, side * (wide(mid) * 0.995 + 0.004), s.sill + 0.12, mid + 0.02);
  }
  const nose = lerpLine(s.deck, -h);
  p.add(pod([[-h - 0.1, s.sill + 0.15, s.W * 0.7, 0.12], [-h - 0.075, s.sill + 0.15, s.W * 0.83, 0.2], [-h + 0.12, s.sill + 0.15, s.W * 0.9, 0.22]], 5, BLACK), BLACK);
  p.box('#0d0e0f', s.W * 0.42, 0.11, 0.05, 0, nose - 0.13, -h - 0.045);
  for (const dy of [-0.025, 0.025]) p.box(STEEL, s.W * 0.4, 0.012, 0.055, 0, nose - 0.13 + dy, -h - 0.047);
  p.box('#d9d2b0', 0.34, 0.11, 0.015, 0, s.sill + 0.17, -h - 0.108);
  if (kind !== 'truck') {
    p.add(pod([[h - 0.12, s.sill + 0.16, s.W * 0.9, 0.2], [h + 0.06, s.sill + 0.16, s.W * 0.84, 0.2], [h + 0.085, s.sill + 0.16, s.W * 0.7, 0.12]], 5, BLACK), BLACK);
    p.box('#d9d2b0', 0.34, 0.11, 0.015, 0, s.sill + 0.36, h + 0.045);
    p.add(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 8).rotateX(Math.PI / 2).translate(s.W * 0.28, s.sill + 0.06, h - 0.02), STEEL);
  }
  if (kind === 'car' || kind === 'van') {
    // roof rails and a rear wiper
    for (const side of [-1, 1]) p.box(BLACK, 0.03, 0.035, (c2 - c1) * 0.8, side * (s.W / 2 - 0.27), s.roof + 0.02, (c1 + c2) / 2);
  }
  if (kind === 'pickup') {
    // the "line car": benches down both sides under a canvas roof on a frame
    const z0 = 0.06;
    const z1 = h - 0.03;
    const zm = (z0 + z1) / 2;
    p.box('#26282a', s.W * 0.86, 0.02, z1 - z0, 0, lerpLine(s.deck, 1) + 0.034, zm);
    for (const side of [-1, 1]) {
      p.box(WHITE, 0.05, 0.3, z1 - z0, side * (s.W / 2 - 0.1), 1.15, zm, true);
      p.box('#6b4a30', 0.3, 0.05, z1 - z0 - 0.1, side * 0.5, 1.3, zm);
      for (const z of [z0 + 0.05, zm, z1 - 0.05]) p.tube(GREY, [side * (s.W / 2 - 0.1), 1.1, z], [side * (s.W / 2 - 0.14), 2.02, z], 0.022);
      p.tube(GREY, [side * (s.W / 2 - 0.11), 1.62, z0], [side * (s.W / 2 - 0.11), 1.62, z1], 0.015);
    }
    p.box(GREY, s.W * 0.8, 0.05, 0.3, 0, 0.5, h + 0.2); // the step where boys ride
    const arc = (dy: number) => [z0 - 0.1, z1 + 0.08].map((z) => Array.from({ length: 11 }, (_, k): [number, number, number] => {
      const u = 1 - k / 5;
      return [u * (s.W / 2 - 0.06), 2.02 + 0.16 * (1 - u * u) + dy, z];
    }));
    p.add(skin(arc(0.03), () => '#2b4a3c'), WHITE).add(flip(skin(arc(0), () => '#1c2f27')), WHITE);
  }
  if (kind === 'truck') {
    p.box('#1c1d1f', 0.8, 0.16, 3.7, 0, 0.62, 0.85);
    p.box('#6b4a30', s.W, 0.08, 3.6, 0, 0.98, 0.9);
    for (const side of [-1, 1]) p.box(WHITE, 0.05, 0.5, 3.6, side * (s.W / 2 - 0.03), 1.27, 0.9, true);
    p.box(WHITE, s.W, 0.5, 0.05, 0, 1.27, 2.68, true);
    p.box(WHITE, s.W, 0.75, 0.05, 0, 1.4, -0.88, true);
    // rice sacks aboard
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 18; i++) {
      p.add(new THREE.CapsuleGeometry(0.17, 0.24, 3, 8).rotateZ(Math.PI / 2).scale(1, 0.72, 1.15).rotateY((rnd() - 0.5) * 0.3)
        .translate((i % 3 - 1) * 0.55, 1.15 + (i >= 12 ? 0.28 : 0), i >= 12 ? -0.3 + Math.floor((i - 12) / 3) * 0.5 : -0.5 + Math.floor(i / 3) * 0.75), ['#d8d0b8', '#c9bd9c', '#e2dccb'][i % 3]);
    }
    p.box('#d9d2b0', 0.34, 0.11, 0.015, 0, 0.75, h + 0.02);
  }
  const lampY = nose - 0.11;
  const tailZ = h + (kind === 'truck' ? 0.02 : 0.035);
  const tailY = kind === 'truck' ? 0.8 : lerpLine(s.deck, h) - (kind === 'van' ? 0.05 : 0.14);
  return {
    ...p.bake(), length: s.L, width: s.W, wheels, lens: [0.24, kind === 'sedan' ? 0.12 : 0.15],
    head: [-1, 1].map((k) => ({ x: k * s.W * 0.33, y: lampY, z: -h - 0.04 })),
    tail: [-1, 1].map((k) => ({ x: k * s.W * 0.36, y: tailY, z: tailZ })),
  };
}

// ---------------------------------------------------------------------------
// The underbone motorbike

export const MOTO = { seat: 0.77, seatZ: 0.2, wheel: 0.285, axles: [-0.62, 0.6] as [number, number] };

function buildMoto(): Model {
  const p = new Pile();
  const r = MOTO.wheel;
  const [za, zb] = MOTO.axles;
  // leg shields, the tunnel between them and the tail, all one colour
  for (const side of [-1, 1]) {
    p.add(skin([[-0.36, 0.86, 0.1, 0.06], [-0.4, 0.72, 0.17, 0.08], [-0.37, 0.55, 0.19, 0.09], [-0.27, 0.4, 0.17, 0.08]].map(([z, y, w, inn]): [number, number, number][] => [
      [side * inn, y, z - 0.05], [side * (inn + w) * 0.62, y, z - 0.03], [side * (inn + w * 0.62), y, z + 0.06], [side * (inn + w * 0.55), y, z + 0.085], [side * inn, y, z + 0.02],
    ]), () => WHITE), WHITE, true);
  }
  p.paint[p.paint.length - 2] = flip(p.paint[p.paint.length - 2]);
  p.add(pod([[-0.42, 0.72, 0.1, 0.26], [-0.34, 0.72, 0.14, 0.34], [-0.2, 0.6, 0.13, 0.24], [-0.02, 0.56, 0.14, 0.2], [0.08, 0.6, 0.18, 0.24]]), WHITE, true);
  p.add(pod([[-0.02, 0.62, 0.14, 0.16], [0.14, 0.64, 0.25, 0.2], [0.42, 0.68, 0.25, 0.17], [0.68, 0.75, 0.18, 0.12], [0.84, 0.79, 0.1, 0.06]]), WHITE, true);
  p.add(pod([[-0.12, 0.74, 0.12, 0.05], [0.0, 0.755, 0.22, 0.09], [0.2, 0.76, 0.26, 0.1], [0.42, 0.79, 0.26, 0.1], [0.66, 0.81, 0.22, 0.09], [0.76, 0.82, 0.15, 0.05]], 2.6, BLACK), BLACK);
  // handlebar cowl, clocks, bars, grips, mirrors
  p.add(pod([[-0.53, 0.95, 0.1, 0.1], [-0.49, 0.95, 0.2, 0.18], [-0.41, 0.97, 0.24, 0.17], [-0.33, 0.98, 0.18, 0.1]]), WHITE, true);
  p.box('#0f1214', 0.15, 0.02, 0.08, 0, 1.035, -0.4, false, 0.4);
  for (const side of [-1, 1]) {
    p.tube(STEEL, [side * 0.08, 0.98, -0.38], [side * 0.34, 1.0, -0.29], 0.012);
    p.tube(BLACK, [side * 0.24, 0.993, -0.325], [side * 0.36, 1.002, -0.283], 0.018);
    p.tube(STEEL, [side * 0.2, 0.99, -0.34], [side * 0.27, 1.17, -0.33], 0.006);
    p.add(new THREE.SphereGeometry(0.055, 10, 8).scale(1.15, 0.8, 0.35).translate(side * 0.28, 1.19, -0.33), BLACK);
    p.tube(STEEL, [side * 0.075, r, za], [side * 0.075, 0.66, za + 0.17], 0.02);
    p.tube(BLACK, [side * 0.075, 0.6, za + 0.15], [side * 0.06, 0.84, za + 0.24], 0.026);
    p.tube(STEEL, [side * 0.12, 0.33, zb], [side * 0.12, 0.62, zb - 0.09], 0.024); // shocks
    p.tube(GREY, [side * 0.07, r, zb], [side * 0.07, 0.36, 0.12], 0.018); // swing arm
    p.tube(BLACK, [side * 0.09, 0.27, -0.1], [side * 0.27, 0.27, -0.1], 0.016); // pegs
    p.tube(BLACK, [side * 0.09, 0.34, 0.32], [side * 0.22, 0.35, 0.32], 0.014);
  }
  // mudguards follow the tyres
  const guard = (z: number, a0: number, a1: number, painted: boolean) => {
    const rows: [number, number, number][][] = [];
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (a1 - a0) * i / 10;
      const c = Math.cos(a);
      const s = Math.sin(a);
      rows.push([[0.055, r + 0.015], [0.045, r + 0.045], [0, r + 0.055], [-0.045, r + 0.045], [-0.055, r + 0.015]].map(([x, q]) => [x, r + s * q, z + c * q]));
    }
    p.add(flip(skin(rows, () => (painted ? WHITE : BLACK))), WHITE, painted);
  };
  guard(za, 0.55, 2.75, true);
  guard(zb, 0.1, 2.2, false);
  // engine, fins, exhaust, chain case, stand, rack, plate
  p.add(pod([[-0.16, 0.36, 0.1, 0.1], [-0.12, 0.36, 0.17, 0.16], [0.02, 0.35, 0.2, 0.2], [0.16, 0.34, 0.22, 0.2], [0.2, 0.34, 0.14, 0.14]], 3.5, GREY), GREY);
  for (let i = 0; i < 5; i++) p.box(STEEL, 0.17, 0.15, 0.008, 0, 0.36, -0.2 + i * 0.022);
  p.tube(STEEL, [0.06, 0.3, -0.18], [0.13, 0.22, 0.1], 0.016);
  p.tube(STEEL, [0.14, 0.23, 0.1], [0.17, 0.33, 0.78], 0.035, false, 0.045);
  p.box(GREY, 0.03, 0.07, 0.48, -0.1, 0.3, 0.36);
  p.tube(GREY, [-0.1, 0.27, 0.06], [-0.2, 0.05, 0.12], 0.012);
  p.tube(STEEL, [-0.1, 0.83, 0.72], [-0.09, 0.85, 0.95], 0.009);
  p.tube(STEEL, [0.1, 0.83, 0.72], [0.09, 0.85, 0.95], 0.009);
  p.tube(STEEL, [-0.09, 0.85, 0.95], [0.09, 0.85, 0.95], 0.009);
  p.box('#b3201c', 0.2, 0.12, 0.01, 0, 0.6, 0.9, false, -0.3);
  return {
    ...p.bake(), length: 1.85, width: 0.7, lens: [0.13, 0.1],
    wheels: [{ x: 0, y: r, z: za, r, w: 0.075, steers: true }, { x: 0, y: r, z: zb, r, w: 0.085, steers: false }],
    head: [{ x: 0, y: 0.95, z: -0.535 }], tail: [{ x: 0, y: 0.76, z: 0.85 }],
  };
}

/** Turns a mirrored skin the right way out. */
function flip(g: THREE.BufferGeometry) {
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name] as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i += 3) {
      const t = [a.getX(i), a.getY(i), a.getZ(i)];
      a.setXYZ(i, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, t[0], t[1], t[2]);
    }
    if (name === 'normal') for (let i = 0; i < a.count; i++) a.setXYZ(i, -a.getX(i), -a.getY(i), -a.getZ(i));
  }
  return g;
}

// ---------------------------------------------------------------------------

/** The chapter's own pedal trishaw, baked the same way. */
function buildTrishaw(): Model {
  const t = new Trishaw('#ffffff');
  const p = new Pile();
  t.root.updateMatrixWorld(true);
  t.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    // the frame and sidecar take the owner's colour
    p.add(g, `#${mat.color.getHexString()}`, mat.color.getHex() === 0xffffff);
  });
  return { ...p.bake(), length: 2, width: 1.7, wheels: [], lens: [0.07, 0.07], head: [{ x: 0, y: 0.9, z: -0.62 }], tail: [{ x: 0, y: 0.55, z: 0.82 }] };
}

const cache = new Map<Kind, Model>();
export function modelOf(kind: Kind): Model {
  let m = cache.get(kind);
  if (!m) {
    m = kind === 'moto' ? buildMoto() : kind === 'trishaw' ? buildTrishaw() : buildCar(kind);
    cache.set(kind, m);
  }
  return m;
}

/** The whole vehicle with its wheels fixed, for traffic. */
export function trafficGeometry(kind: Kind): Baked {
  const m = modelOf(kind);
  if (!m.wheels.length) return { paint: m.paint, trim: m.trim };
  const p = new Pile();
  for (const w of m.wheels) wheelInto(p, w.r, w.w, w.x, w.y, w.z, kind === 'moto');
  return { paint: m.paint, trim: mergeGeometries([m.trim, ...p.trim])! };
}
