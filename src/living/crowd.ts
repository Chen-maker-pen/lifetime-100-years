import * as THREE from 'three';
import { bare } from '../sky/bare';
import { tipped, type Tumble } from './tumble';
import { loadBaked, LONGYIS, SHIRTS, SKINS, type Slot } from '../trip/people';
import { thin } from '../city/thin';

// People on the move, cheaply. The Blender-made still figures are instanced,
// and the vertex shader swings their legs, arms and longyi hem, so forty
// passers-by cost a few dozen draw calls and no skeletons.

export type Body = 'man' | 'farmer' | 'woman' | 'auntie';

export interface Extra {
  x: number; y: number; z: number; heading: number;
  body: Body;
  sit: boolean;
  hat: boolean;
  /** Robed and shaven, with an alms bowl. */
  monk: boolean;
  scale: number;
  shirt: THREE.Color; cloth: THREE.Color; skin: THREE.Color;
  /** Where in the step they are, and how far they stride (0 stands still). */
  phase: number;
  stride: number;
  /** What the body adds: one arm raised 0..1 and how far the hand comes up, the head turned (rad) and tipped. */
  arm?: number; hand?: number; turn?: number; nod?: number;
  /** Knocked off their feet. */
  fall?: Tumble | null;
}

const BODIES: Body[] = ['man', 'farmer', 'woman', 'auntie'];
/** Most figures of one body and pose that can be drawn at once. */
const ROOM = 48;
/** People further off than this cast no shadow, in metres. */
const SHADE = 32;
/** Further than this from the player, a passer-by is drawn from the simpler shape. */
const PLAIN = 11;
/** How far a foot swings either side of the hips at full stride, in metres. */
export const REACH = 0.27;

const colour = (list: string[], k: number) => new THREE.Color(list[Math.floor(k * list.length) % list.length]);

/** A person drawn from a seed: the same seed is always dressed the same. */
export function dress(seed: number, o: Partial<Extra> = {}): Extra {
  const r = (n: number) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  return {
    x: 0, y: 0, z: 0, heading: 0, body: BODIES[Math.floor(r(1) * 4)], sit: false, hat: r(2) < 0.18, monk: false, scale: 0.95 + r(3) * 0.09,
    shirt: colour(SHIRTS, r(4)), cloth: colour(LONGYIS, r(5)), skin: colour(SKINS, r(6)), phase: r(7) * 6.28, stride: 0, ...o,
  };
}

const HEAD = /* glsl */`
attribute vec2 aGait;
attribute vec4 aLife;
uniform float uNeck;
attribute float aArm;
`;
const MOVE = /* glsl */`
{
  // the head turns on the neck
  float top = smoothstep(uNeck - 0.05, uNeck + 0.04, position.y);
  if (top > 0.0) {
    float c = cos(aLife.z * top), s = sin(aLife.z * top);
    transformed.xz = vec2(c * transformed.x + s * transformed.z, c * transformed.z - s * transformed.x);
    float n = aLife.w * top;
    transformed.yz = vec2(uNeck, 0.0) + mat2(cos(n), sin(n), -sin(n), cos(n)) * (transformed.yz - vec2(uNeck, 0.0));
  }
  // one arm comes up, bent at the elbow
  float shoulder = uNeck - 0.09, elbow = shoulder - 0.29;
  float limb = aArm * (1.0 - smoothstep(shoulder - 0.12, shoulder + 0.03, position.y));
  if (limb > 0.0 && aLife.x + aLife.y > 0.001) {
    float bend = aLife.y * limb * (1.0 - smoothstep(elbow - 0.05, elbow + 0.05, position.y));
    vec2 q = transformed.yz - vec2(elbow, 0.0);
    q = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * q + vec2(elbow - shoulder, 0.0);
    float a = aLife.x * limb;
    transformed.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q + vec2(shoulder, 0.0);
  }
  float side = clamp(position.x / 0.07, -1.0, 1.0);
  float swing = sin(aGait.x);
  float low = clamp(1.0 - position.y / 0.92, 0.0, 1.0);
  float arm = smoothstep(0.17, 0.23, abs(position.x)) * smoothstep(0.62, 0.74, position.y) * clamp((1.42 - position.y) * 1.6, 0.0, 1.0);
  transformed.z += aGait.y * side * swing * (low * ${REACH.toFixed(2)} - arm * 0.2);
  transformed.y += aGait.y * (max(0.0, -side * cos(aGait.x)) * low * low * 0.08 + abs(cos(aGait.x)) * 0.018);
}
`;

/** A monk's arms are held in under the robe, the hands bearing the bowl from beneath the cloth. */
const HOLD = /* glsl */`
{
  float t = smoothstep(0.1, 0.13, abs(position.x)) * smoothstep(0.5, 0.56, position.y) * clamp((1.25 - position.y) / 0.25, 0.0, 1.0);
  transformed.x = mix(transformed.x, transformed.x * 0.4, t);
}
`;

/** Which points belong to the arm that is raised: 1 there, 0 elsewhere. */
function armOf(g: THREE.BufferGeometry, slot: Layer['slot'], neck: number) {
  const p = g.getAttribute('position');
  const out = new Float32Array(p.count);
  if (slot === 'shirt') for (let i = 0; i < p.count; i++) out[i] = THREE.MathUtils.smoothstep(p.getX(i), 0.165, 0.195);
  if (slot !== 'skin') return out;
  // below the sleeve the arm is a piece of its own: everything joined to the point furthest out
  const top = neck - 0.14;
  const same = new Map<string, number>();
  const home = Array.from({ length: p.count }, (_, i) => {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    if (!same.has(key)) same.set(key, i);
    return same.get(key)!;
  });
  const find = (i: number) => { while (home[i] !== i) i = home[i] = home[home[i]]; return i; };
  const inside = (i: number) => p.getX(i) > 0 && p.getY(i) < top;
  const index = g.getIndex();
  const n = index ? index.count : p.count;
  for (let t = 0; t < n; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k));
    if (!inside(a) || !inside(b) || !inside(c)) continue;
    home[find(b)] = find(a);
    home[find(c)] = find(a);
  }
  let far = -1;
  for (let i = 0; i < p.count; i++) if (inside(i) && p.getY(i) > neck - 0.8 && (far < 0 || p.getX(i) > p.getX(far))) far = i;
  if (far < 0) return out;
  const arm = find(far);
  for (let i = 0; i < p.count; i++) out[i] = p.getY(i) >= top ? (p.getX(i) > 0.13 ? 1 : 0) : inside(i) && find(i) === arm ? 1 : 0;
  return out;
}

function walks<T extends THREE.Material>(m: T, neck: number, slot: Layer['slot']): T {
  const monk = slot === 'bare';
  m.onBeforeCompile = (s) => {
    s.uniforms.uNeck = { value: neck };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${monk ? HOLD : ''}${MOVE}`);
  };
  m.customProgramCacheKey = () => (monk ? 'living-monk' : 'living-walk');
  return m;
}

/** The same vertex data with room for each instance's own step. */
function withGait(g: THREE.BufferGeometry, slot: Layer['slot'], neck: number) {
  const own = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) own.setAttribute(k, a);
  own.setIndex(g.getIndex());
  own.setAttribute('aArm', new THREE.BufferAttribute(armOf(g, slot, neck), 1));
  const gait = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 2), 2);
  gait.setUsage(THREE.DynamicDrawUsage);
  own.setAttribute('aGait', gait);
  const life = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  life.setUsage(THREE.DynamicDrawUsage);
  own.setAttribute('aLife', life);
  return own;
}

/** A robe wrapped to the neck over both shoulders, as it is worn on the alms round. */
function robeGeometry() {
  const rows: [number, number, number][] = [
    // height, half width, half depth
    [0.22, 0.185, 0.16], [0.45, 0.19, 0.165], [0.7, 0.205, 0.175], [0.85, 0.23, 0.2], [0.98, 0.262, 0.215], [1.12, 0.272, 0.19], [1.3, 0.25, 0.158], [1.39, 0.225, 0.135], [1.44, 0.15, 0.11], [1.475, 0.095, 0.092], [1.5, 0.078, 0.082],
  ];
  const seg = 72;
  const pos: number[] = [];
  const idx: number[] = [];
  rows.forEach(([y, w, d], j) => {
    const loose = Math.max(0, 1 - y / 1.4);
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2;
      const fold = 1 + (Math.sin(a * 11 + y * 3.4) * 0.05 + Math.sin(a * 23 - y * 7) * 0.025) * (0.35 + loose);
      pos.push(Math.cos(a) * w * fold, y + Math.sin(a * 2 + 0.6) * 0.02 * loose, Math.sin(a) * d * fold + 0.005);
      if (j && i < seg) {
        const n = j * (seg + 1) + i;
        const m = n - seg - 1;
        idx.push(m, n, m + 1, n, n + 1, m + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function bowlGeometry() {
  const p = [[0.001, 0], [0.07, 0.01], [0.12, 0.06], [0.135, 0.12], [0.115, 0.18], [0.1, 0.195], [0.09, 0.19], [0.08, 0.15], [0.001, 0.14]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(p, 20).translate(0, 0.86, -0.27);
}

interface Layer { mesh: THREE.InstancedMesh; slot: Slot | 'robe' | 'bowl' | 'bare'; gait: THREE.InstancedBufferAttribute; life: THREE.InstancedBufferAttribute; n: number; /** How many of them are close enough to cast a shadow. */ lit: number; }

export class Crowd {
  private kinds = new Map<string, Layer[]>();
  /** The same people in simpler shapes, for the far side of the street. */
  private far = new Map<string, Layer[]>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private at = new THREE.Vector3();
  private size = new THREE.Vector3();
  private robes: Layer[];

  constructor(private scene: THREE.Object3D) {
    for (const body of BODIES) for (const pose of ['stand', 'sit']) {
      loadBaked(`${pose}-${body}`).then((b) => {
        if (!b) return;
        // the crown of the head is the top of the skin; the neck is a head's height below it
        b.slots.skin?.geometry.computeBoundingBox();
        const neck = b.slots.skin ? b.slots.skin.geometry.boundingBox!.max.y - 0.23 : 9;
        this.kinds.set(`${pose}-${body}`, Object.entries(b.slots).map(([slot, s]) => this.layer(s.geometry, s.material.clone(), slot as Slot, neck)));
        const plain = (g: THREE.BufferGeometry, slot: string) => slot === 'eyes' ? g : thin(g, 1 / 60);
        this.far.set(`${pose}-${body}`, Object.entries(b.slots).map(([slot, s]) => this.layer(plain(s.geometry, slot), s.material.clone(), slot as Slot, neck)));
        const skin = b.slots.skin;
        if (pose === 'stand' && skin && (body === 'man' || body === 'farmer')) {
          this.kinds.get(`stand-${body}`)!.push(this.layer(skin.geometry, skin.material.clone(), 'bare', neck));
          this.far.get(`stand-${body}`)!.push(this.layer(plain(skin.geometry, 'skin'), skin.material.clone(), 'bare', neck));
        }
      });
    }
    const cloth = new THREE.MeshStandardMaterial({ color: '#6b1a10', roughness: 0.92, side: THREE.DoubleSide });
    const lacquer = new THREE.MeshStandardMaterial({ color: '#17120f', roughness: 0.32, metalness: 0.1, side: THREE.DoubleSide });
    this.robes = [this.layer(robeGeometry(), cloth, 'robe'), this.layer(bowlGeometry(), lacquer, 'bowl')];
  }

  private layer(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, slot: Layer['slot'], neck = 9): Layer {
    const g = withGait(geometry, slot, neck);
    const mesh = new THREE.InstancedMesh(g, walks(bare(material), neck, slot), ROOM);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (slot === 'shirt' || slot === 'cloth' || slot === 'skin' || slot === 'bare') mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3).fill(1), 3);
    // hair and eyes are too small for their shadow to be missed
    mesh.castShadow = slot !== 'eyes' && slot !== 'hair';
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = walks(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), neck, slot);
    // the instances move every frame and are only ever near the player
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    this.scene.add(mesh);
    const layer: Layer = { mesh, slot, gait: g.getAttribute('aGait') as THREE.InstancedBufferAttribute, life: g.getAttribute('aLife') as THREE.InstancedBufferAttribute, n: 0, lit: 0 };
    // the sun's shadow map only reaches this far, so only the nearest are drawn into it
    mesh.onBeforeShadow = () => { mesh.count = layer.lit; };
    mesh.onAfterShadow = () => { mesh.count = layer.n; };
    return layer;
  }

  private put(l: Layer, e: Extra, near: boolean) {
    if (l.n >= ROOM) return;
    if (near) l.lit = l.n + 1;
    l.mesh.setMatrixAt(l.n, this.m4);
    l.gait.setXY(l.n, e.phase, e.stride);
    l.life.setXYZW(l.n, e.arm ?? 0, e.hand ?? 0, e.turn ?? 0, e.nod ?? 0);
    if (l.mesh.instanceColor) l.mesh.setColorAt(l.n, l.slot === 'shirt' ? e.shirt : l.slot === 'cloth' ? e.cloth : e.skin);
    l.n++;
  }

  /** Draws exactly these people this frame, seen from (px, pz); nearest first. */
  draw(list: Extra[], px = 0, pz = 0) {
    const gap = (e: Extra) => (e.x - px) ** 2 + (e.z - pz) ** 2;
    const order = list.map((e) => ({ e, d: gap(e) })).sort((a, b) => a.d - b.d);
    const all = [...this.robes];
    for (const layers of [...this.kinds.values(), ...this.far.values()]) all.push(...layers);
    for (const l of all) l.n = l.lit = 0;
    for (const { e, d } of order) {
      const near = d < SHADE * SHADE;
      this.at.set(e.x, e.y, e.z);
      this.q.setFromAxisAngle(this.up, e.heading);
      if (e.fall) tipped(e.fall, e.scale, this.at, this.q);
      this.m4.compose(this.at, this.q, this.size.setScalar(e.scale));
      for (const l of (d < PLAIN * PLAIN ? this.kinds : this.far).get(`${e.sit ? 'sit' : 'stand'}-${e.body}`) ?? []) {
        if (e.monk ? l.slot !== 'bare' && l.slot !== 'eyes' : l.slot === 'bare' || (l.slot === 'hat' && !e.hat)) continue;
        this.put(l, e, near);
      }
      if (e.monk) for (const l of this.robes) this.put(l, e, near);
    }
    for (const l of all) {
      l.mesh.count = l.n;
      l.mesh.visible = l.n > 0;
      if (!l.n) continue;
      l.mesh.instanceMatrix.needsUpdate = true;
      l.gait.needsUpdate = true;
      l.life.needsUpdate = true;
      if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true;
    }
  }
}
