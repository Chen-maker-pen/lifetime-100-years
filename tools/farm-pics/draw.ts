import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeBeast } from '../../src/farmlife/beasts';
import { ball, join, leaf, paint, stem, whorl, type V } from '../../src/farmlife/plants';
import { random } from '../../src/thazin/world';

// The pictures that the shops and the bag show for what the farm grows and keeps.

const SIZE = 512;
const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
gl.setSize(SIZE, SIZE);
gl.shadowMap.enabled = true;
gl.shadowMap.type = THREE.VSMShadowMap;
gl.toneMapping = THREE.ACESFilmicToneMapping;
gl.toneMappingExposure = 0.88;
const room = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;

const shiny = (roughness: number) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness, side: THREE.DoubleSide, clearcoat: roughness < 0.4 ? 0.5 : 0, clearcoatRoughness: 0.25 });
const mesh = (g: THREE.BufferGeometry, rough = 0.45) => { const m = new THREE.Mesh(g, shiny(rough)); m.castShadow = m.receiveShadow = true; return m; };
const r = random(5);
/** A fine ball, or whatever `bend` makes of it. */
function body(size: V, low: string, high: string, bend?: (p: THREE.Vector3) => void) {
  const g = new THREE.SphereGeometry(1, 64, 44), p = g.attributes.position, v = new THREE.Vector3();
  if (bend) { for (let i = 0; i < p.count; i++) { bend(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); } }
  g.scale(...size);
  g.computeVertexNormals();
  return paint(g, low, high);
}
const at = (o: THREE.Object3D, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
const star = (y: number, size: number, n: number, low: string, high: string, droop = 0.06) => join(whorl(n, r, (i, _t) => leaf([0, y, 0], i / n * Math.PI * 2, size, size * 0.34, size * 0.2, droop, low, high, 0.45)));

const aubergine = () => group(mesh(body([0.3, 0.62, 0.3], '#2c0f38', '#5d2878', (p) => { const k = 0.62 + 0.38 * (1 - p.y) / 2 * 1.15; p.x *= k; p.z *= k; }), 0.16), mesh(join([star(0.54, 0.24, 6, '#47703a', '#6fa04c', 0.2), stem([0, 0.56, 0], [0.05, 0.86, 0], 0.05, '#5b8040')]), 0.6));
const pumpkin = () => group(mesh(body([0.62, 0.46, 0.62], '#b8530f', '#f29a2c', (p) => { const k = 1 - 0.13 * Math.pow(Math.abs(Math.cos(Math.atan2(p.z, p.x) * 6)), 6), d = Math.hypot(p.x, p.z); p.x *= k; p.z *= k; p.y *= 1 - 0.28 * Math.exp(-d * d * 7); }), 0.36), mesh(stem([0, 0.3, 0], [0.1, 0.62, 0.03], 0.07, '#6f7d3a'), 0.8));
/** A leaf that cups a ball: a piece of a bigger one with a wavy edge. */
const cup = (size: number, wide: number, top: number, turn: number, low: string, high: string) => {
  const g = new THREE.SphereGeometry(size, 26, 18, turn, wide, top, Math.PI * 0.86 - top), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const edge = Math.max(0, uv.getY(i) - 0.55) * 2, k = 1 + edge * (0.14 + 0.05 * Math.sin(uv.getX(i) * 26)) + 0.02 * Math.abs(Math.sin(uv.getX(i) * 9)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * (0.9 - edge * 0.06), p.getZ(i) * k); }
  g.computeVertexNormals();
  return paint(g, low, high);
};
const cabbage = () => group(mesh(join([body([0.44, 0.41, 0.44], '#9fcb74', '#d3e9a6'), ...[0, 1, 2].map((i) => cup(0.455, 2.5, 0.25 + i * 0.12, i * 2.1, '#8cbf68', '#cbe59c')), ...[0, 1, 2, 3].map((i) => cup(0.5 + i * 0.012, 2, 1, i * 1.57 + 0.4, '#568f42', '#9cca70'))]), 0.6));
const straw = () => { const red = mesh(body([0.26, 0.34, 0.26], '#b50d16', '#ee3a34', (p) => { const k = 0.5 + 0.5 * Math.sqrt((p.y + 1) / 2); p.x *= k * 1.15; p.z *= k * 1.15; }), 0.2); const seeds: THREE.BufferGeometry[] = []; for (let i = 0; i < 90; i++) { const y = 0.8 - i / 90 * 1.6, a = i * 2.4, k = (0.5 + 0.5 * Math.sqrt((y + 1) / 2)) * 1.15 * Math.sqrt(1 - y * y) * 0.262; seeds.push(ball([Math.cos(a) * k, y * 0.34, Math.sin(a) * k], [0.011, 0.018, 0.011], '#f3cf5a')); } return group(red, mesh(join(seeds), 0.5), mesh(star(0.28, 0.2, 7, '#3f8430', '#7cc04e', 0.05), 0.6)); };
const pine = () => { const bumps: THREE.BufferGeometry[] = [body([0.34, 0.5, 0.34], '#a8610f', '#e2a02c')]; for (let k = 0; k < 11; k++) { const y = -0.86 + k * 0.172, rr = Math.sqrt(1 - y * y * 0.86) * 0.335; for (let i = 0; i < 13; i++) { const a = (i + (k % 2) / 2) / 13 * 6.283; bumps.push(ball([Math.cos(a) * rr, y * 0.5, Math.sin(a) * rr], [0.07, 0.05, 0.07], '#b8701a', '#f0bd44')); } } for (let k = 0; k < 4; k++) bumps.push(...whorl(9, r, (i) => leaf([0, 0.44 + k * 0.05, 0], i / 9 * 6.283 + k, 0.34 - k * 0.03, 0.05, 0.3 + k * 0.17, 0.1 - k * 0.03, '#3f7a44', '#86bb62', 0.3))); return mesh(join(bumps), 0.42); };
const calyx = () => mesh(join([body([0.13, 0.2, 0.13], '#7d0c28', '#d93456', (p) => { const up = Math.max(0, p.y), k = (1 + 0.16 * Math.cos(Math.atan2(p.z, p.x) * 5)) * (1 - 0.35 * up) ; p.x *= k; p.z *= k; p.y *= 1 + 0.35 * up; }), ...whorl(5, r, (i) => leaf([0, -0.19, 0], i / 5 * 6.283, 0.12, 0.05, 0.03, -0.05, '#7d0c28', '#b8203f', 0.3)), stem([0, -0.18, 0], [0, -0.26, 0], 0.02, '#8a5a3a')]), 0.36);
const mango = () => mesh(join([body([0.34, 0.44, 0.3], '#f0a91e', '#dd5a2a', (p) => { p.x += 0.16 * (p.y > 0 ? 0 : p.y * p.y); }), stem([0, 0.4, 0], [0.03, 0.55, 0], 0.022, '#5d4a30')]), 0.28);
const guava = (cut = false) => cut
  ? group(mesh(body([0.3, 0.32, 0.3], '#9dbf3a', '#cfe06a', (p) => { if (p.z > 0) p.z = 0; }), 0.4), at(mesh(paint(new THREE.CircleGeometry(0.285, 40), '#f7d9c6', '#f9e6d6'), 0.5), 0, 0, 0.004), at(mesh(paint(new THREE.CircleGeometry(0.19, 40), '#e2566a', '#f0808a'), 0.5), 0, 0, 0.008), mesh(join(Array.from({ length: 22 }, (_, i) => { const d = 0.05 + (i % 3) * 0.05; return ball([Math.cos(i * 2.4) * d, Math.sin(i * 2.4) * d, 0.012], [0.013, 0.013, 0.008], '#f5dfa6'); })), 0.5))
  : mesh(join([body([0.3, 0.33, 0.3], '#93b832', '#d3e36c'), ball([0, 0.32, 0], [0.06, 0.03, 0.06], '#5b6b2c')]), 0.4);
const lime = () => mesh(join([body([0.2, 0.215, 0.2], '#4f9420', '#a9d544', (p) => { p.y *= 1 + 0.12 * Math.pow(Math.abs(p.y), 8); }), ball([0, 0.222, 0], [0.025, 0.014, 0.025], '#5b6b2c')]), 0.3);
const papaya = () => mesh(join([body([0.27, 0.52, 0.27], '#ee9a1e', '#7ea436', (p) => { const k = 1 - 0.26 * Math.max(0, p.y); p.x *= k; p.z *= k; }), ball([0, 0.52, 0], [0.05, 0.03, 0.05], '#6b5a34')]), 0.34);
const bananas = () => mesh(join([...Array.from({ length: 6 }, (_, i) => {
  const a = (i - 2.5) * 0.3, pts = Array.from({ length: 9 }, (_, k) => { const t = k / 8, out = 0.1 + Math.sin(t * 1.9) * 0.52; return new THREE.Vector3(Math.sin(a) * out, 0.52 - t * 0.98 + t * t * 0.12, Math.cos(a) * out); });
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.098, 7), p = g.attributes.position;
  for (let s = 0; s <= 24; s++) { const c = new THREE.CatmullRomCurve3(pts).getPointAt(s / 24), k = Math.min(1, 0.34 + Math.sin(Math.min(1, s / 24 * 1.02) * Math.PI) * 0.9); for (let j = 0; j <= 7; j++) { const n = s * 8 + j; p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k); } }
  g.computeVertexNormals();
  return paint(g, '#e0ab1a', '#f8dc4e');
}), ball([0, 0.55, 0.06], [0.13, 0.1, 0.1], '#8a7a34')]), 0.45);
const milk = () => {
  const glass = new THREE.MeshPhysicalMaterial({ color: '#eaf4f4', roughness: 0.08, transparent: true, opacity: 0.28 }), line = (k: number, y0 = 0) => [[0.001, 0], [0.26, 0], [0.28, 0.05], [0.28, 0.62], [0.13, 0.84], [0.12, 1.02], [0.14, 1.05]].map(([x, y]) => new THREE.Vector2(Math.max(0.001, x - k), y + y0));
  const jar = new THREE.Mesh(new THREE.LatheGeometry(line(0), 44), glass), white = new THREE.Mesh(new THREE.LatheGeometry([...line(0.018, 0.015).slice(0, 5), new THREE.Vector2(0.001, 0.855)], 44), new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.35 }));
  white.castShadow = true;
  const lid = mesh(paint(new THREE.CylinderGeometry(0.155, 0.155, 0.09, 30).translate(0, 1.07, 0), '#b9302c', '#d8443a'), 0.35);
  return group(white, jar, lid);
};

const FRUITS: Record<string, () => THREE.Object3D> = {
  eggplant: () => group(at(aubergine(), -0.22, 0.3, 0, 0.15, 0, 1.25), at(aubergine(), 0.12, 0.3, 0.52, -0.1, 0.5, 1.5)),
  cabbage: () => at(cabbage(), 0, 0.45, 0),
  roselle: () => group(...Array.from({ length: 9 }, (_, i) => at(calyx(), Math.cos(i * 2.4) * 0.14 * Math.sqrt(i), i < 3 ? 0.36 : 0.17, Math.sin(i * 2.4) * 0.14 * Math.sqrt(i), r() * 0.8 - 0.4, i, r() * 0.8 - 0.4))),
  pumpkin: () => at(pumpkin(), 0, 0.44, 0),
  strawberry: () => group(at(straw(), -0.3, 0.3, 0, 0.5, 0, 0.7), at(straw(), 0.3, 0.3, 0.05, 0.4, 0.5, -0.8), at(straw(), 0, 0.28, 0.42, 1.25, 0.2, 0.1), at(straw(), 0.02, 0.66, 0.05, 0.3, 1, 0.25)),
  pineapple: () => at(pine(), 0, 0.5, 0, 0, 0, 0.12),
  mango: () => group(at(mango(), -0.3, 0.34, 0, 0, 0.3, 0.7), at(mango(), 0.34, 0.32, 0.1, 0.1, 2.4, -1), mesh(join([leaf([-0.36, 0.72, 0], 0.4, 0.6, 0.12, 0.1, 0.2, '#2f6a28', '#6aa23c'), leaf([-0.36, 0.72, 0], 2.2, 0.5, 0.11, 0.12, 0.18, '#2f6a28', '#6aa23c')]), 0.5)),
  banana: () => at(bananas(), 0, 0.5, -0.1, -0.35, 0.3, 0),
  papaya: () => group(at(papaya(), -0.1, 0.3, -0.1, 0, 0.2, 1.25), at(papaya(), 0.2, 0.28, 0.45, 0.2, 0.6, 1.5)),
  guava: () => group(at(guava(), -0.3, 0.32, 0, 0, 0, 0.3), at(guava(), 0.28, 0.3, -0.1, 0.2, 1, -0.4), at(guava(true), 0.1, 0.3, 0.42, -0.25, 0.1, 0)),
  limes: () => group(...([[-0.26, 0.2, 0], [0.18, 0.2, -0.16], [0.2, 0.2, 0.28], [-0.14, 0.2, 0.4], [0, 0.52, 0.1]] as V[]).map((v, i) => at(lime(), ...v, i, i * 2, 1.2))),
  milk: () => group(at(milk(), -0.2, 0, 0), at(milk(), 0.36, 0, 0.22)),
};

function shoot(o: THREE.Object3D, from: V, fill: number): string {
  const scene = new THREE.Scene();
  scene.environment = room;
  scene.environmentIntensity = 0.55;
  scene.add(o);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.34 }));
  floor.receiveShadow = true;
  o.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length() / 2;
  floor.position.y = box.min.y;
  const sun = new THREE.DirectionalLight('#fff1d8', 2.6);
  sun.position.set(c.x - R * 2, c.y + R * 4, c.z + R * 2.4);
  sun.target.position.copy(c);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 7;
  Object.assign(sun.shadow.camera, { left: -R * 4, right: R * 4, top: R * 4, bottom: -R * 4, near: 0.1, far: R * 9 });
  scene.add(floor, sun, sun.target);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 80), d = R / Math.sin(0.21) / fill;
  cam.position.copy(c).add(new THREE.Vector3(...from).normalize().multiplyScalar(d));
  cam.lookAt(c);
  gl.setClearColor(0, 0);
  gl.render(scene, cam);
  const small = document.createElement('canvas');
  small.width = small.height = 256;
  const g = small.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(gl.domElement, 0, 0, 256, 256);
  const url = small.toDataURL('image/webp', 0.9), img = new Image();
  img.src = url;
  document.body.append(img);
  return url;
}

const out: Record<string, string> = {};
for (const [id, make] of Object.entries(FRUITS)) out[id] = shoot(make(), [0.25, 0.62, 1], 1.22);
for (const kind of ['buffalo', 'cow', 'pig', 'dog', 'cat'] as const) {
  const b = makeBeast(kind);
  while (b.root.children[0].children.length < 3) await new Promise((r) => setTimeout(r, 50));
  b.update(0.4, 0, false, true);
  out[`beast-${kind}`] = shoot(b.root, [-0.85, 0.3, -1], 1.3);
}
(window as unknown as { pics: typeof out }).pics = out;
