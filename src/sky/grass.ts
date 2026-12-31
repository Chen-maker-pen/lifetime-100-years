import * as THREE from 'three';
import { groundUniforms, TINT_GLSL } from './ground';
import { leafy } from './foliage';
import { sky } from './state';

// Grass that grows round the player. The land is cut into tiles; the ones near
// the player are planted a few at a time and forgotten again behind them. A
// tile further off draws fewer, wider tufts, so the count stays about the same
// everywhere, and each tuft shrinks away before it is dropped, so none pop.

const TILE = 8;
const REACH = 46;
/** Tufts per square metre next to the player. */
const DENSITY = 17;
/** Full density up to here; beyond it thins with the square of the distance. */
const FULL = 9;
const PER_TILE = Math.round(TILE * TILE * DENSITY);

/** Height of the ground at a point and how thick the grass is there (0 none, 1 full); null outside the land. */
export type Lawn = (x: number, z: number) => { h: number; d: number } | null;

function tuft() {
  const pos: number[] = [];
  const nor: number[] = [];
  const side: number[] = [];
  const idx: number[] = [];
  let seed = 41;
  const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const blades = 7;
  for (let b = 0; b < blades; b++) {
    const a = (b + r() * 0.8) / blades * Math.PI * 2;
    const h = 0.5 + r() * 0.5;
    const lean = 0.14 + r() * 0.4;
    const out = 0.04 + r() * 0.24;
    const w = 0.0065 + r() * 0.004;
    const k = pos.length / 3;
    // the middle line of the blade; `side` is how far its edge stands off, so far blades can widen without spreading
    for (const [t, s, wide] of [[0, -1, 1], [0, 1, 1], [0.55, -1, 0.8], [0.55, 1, 0.8], [1, 0, 0]]) {
      const reach = out + lean * t * t * h;
      pos.push(Math.cos(a) * reach, t * h * (1 - 0.2 * t * lean), Math.sin(a) * reach);
      side.push(-Math.sin(a) * w * s * wide, Math.cos(a) * w * s * wide);
      nor.push(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4);
    }
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  return { pos: new THREE.Float32BufferAttribute(pos, 3), nor: new THREE.Float32BufferAttribute(nor, 3), side: new THREE.Float32BufferAttribute(side, 2), idx };
}

const grassTime = { value: 0 };
const grassWind = { value: 0.3 };

function material() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: grassTime, uWind: grassWind, gWet: groundUniforms.gWet, gNoiseMap: groundUniforms.gNoiseMap });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 spot; attribute vec2 kind; attribute vec2 side;
        uniform float uTime; uniform float uWind;
        varying vec3 vBlade; ${TINT_GLSL}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float ca = cos(spot.w), sa = sin(spot.w);
        objectNormal = normalize(vec3(ca * objectNormal.x - sa * objectNormal.z, objectNormal.y, sa * objectNormal.x + ca * objectNormal.z));`)
      .replace('#include <begin_vertex>', `
        vec3 root = (modelMatrix * vec4(spot.xyz, 1.0)).xyz;
        float dist = distance(root.xz, cameraPosition.xz);
        // kind.x is this tuft's place in the queue to go: 0 stays longest
        float reach = min(${REACH.toFixed(1)}, ${FULL.toFixed(1)} / sqrt(max(kind.x, 0.0001)));
        float stay = 1.0 - smoothstep(reach * 0.72, reach * 0.98, dist);
        float dry = gDry(root.xz);
        float tall = kind.y * mix(1.0, 0.78, dry) * stay * (1.0 - 0.6 * gSeason.x) * (1.0 + 0.25 * gSeason.z);
        vec2 flatAt = position.xz * (0.35 + tall) + side * (1.0 + dist * 0.1) * step(0.01, stay);
        vec3 transformed = vec3(ca * flatAt.x - sa * flatAt.y, 0.0, sa * flatAt.x + ca * flatAt.y);
        transformed.y = position.y * tall;
        float t = position.y;
        float gust = sin(uTime * (1.1 + uWind) + root.x * 0.22 + root.z * 0.17) * 0.6 + sin(uTime * 2.7 + root.x * 0.8 - root.z * 0.6) * 0.25 + gNoise(root.xz * 0.12 - uTime * 0.6 * uWind) * 1.3 - 0.4;
        transformed.xz += vec2(0.8, 0.45) * gust * uWind * 0.42 * t * t * tall;
        transformed += spot.xyz;
        vec3 tip = gGrassTint(root.xz);
        vec3 lush = vec3(0.305, 0.227, 0.100) * tip;
        vBlade = mix(lush * 0.55, lush * mix(1.65, 1.8, dry) + vec3(0.012, 0.008, 0.0) * dry, smoothstep(0.0, 0.9, t)) * (0.82 + 0.36 * fract(kind.x * 91.7));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBlade; uniform float gWet;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vBlade * (1.0 - 0.32 * gWet);')
      // both faces are lit from above, as a lawn is
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.5, gWet);');
  };
  m.customProgramCacheKey = () => 'grass';
  return leafy(m, 0.2);
}

interface Tile { key: string; x: number; z: number; mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; n: number; order: Float32Array; }

export class Grass {
  readonly group = new THREE.Group();
  private tiles = new Map<string, Tile>();
  private free: Tile[] = [];
  private shape = tuft();
  private mat = material();
  private spots = new Float32Array(PER_TILE * 4);
  private kinds = new Float32Array(PER_TILE * 2);

  constructor(private lawn: Lawn) {
    this.group.name = 'grass';
  }

  /** Grass is cut again: call after the ground changes (a new furrow). */
  replant() {
    for (const t of this.tiles.values()) { t.mesh.visible = false; this.free.push(t); }
    this.tiles.clear();
  }

  private make(): Tile {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', this.shape.pos);
    g.setAttribute('normal', this.shape.nor);
    g.setAttribute('side', this.shape.side);
    g.setIndex(this.shape.idx);
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(PER_TILE * 4), 4));
    g.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(PER_TILE * 2), 2));
    g.boundingSphere = new THREE.Sphere();
    const mesh = new THREE.Mesh(g, this.mat);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return { key: '', x: 0, z: 0, mesh, n: 0, order: new Float32Array(PER_TILE) };
  }

  private plant(ix: number, iz: number) {
    const x0 = ix * TILE;
    const z0 = iz * TILE;
    let seed = (Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663)) >>> 0;
    const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    r();
    let n = 0;
    let low = Infinity;
    let high = -Infinity;
    // Tufts are made in the order they will be dropped, last to go first.
    for (let i = 0; i < PER_TILE; i++) {
      const x = x0 + r() * TILE;
      const z = z0 + r() * TILE;
      const turn = r() * 6.283;
      const size = r();
      const at = this.lawn(x, z);
      if (!at || at.d <= 0.02 || r() > at.d) continue;
      this.spots.set([x, at.h - 0.02, z, turn], n * 4);
      // most is ankle high, with a taller stalk here and there
      this.kinds[n * 2] = (i + 0.5) / PER_TILE;
      this.kinds[n * 2 + 1] = (0.13 + size * 0.17 + (size > 0.96 ? 0.2 : 0)) * (0.55 + 0.45 * at.d);
      if (at.h < low) low = at.h;
      if (at.h > high) high = at.h;
      n++;
    }
    const t = this.free.pop() ?? this.make();
    t.key = `${ix},${iz}`;
    t.x = x0 + TILE / 2;
    t.z = z0 + TILE / 2;
    t.n = n;
    const g = t.mesh.geometry;
    const spot = g.getAttribute('spot') as THREE.InstancedBufferAttribute;
    const kind = g.getAttribute('kind') as THREE.InstancedBufferAttribute;
    (spot.array as Float32Array).set(this.spots.subarray(0, n * 4));
    (kind.array as Float32Array).set(this.kinds.subarray(0, n * 2));
    for (let i = 0; i < n; i++) t.order[i] = this.kinds[i * 2];
    spot.needsUpdate = kind.needsUpdate = true;
    if (n) g.boundingSphere!.set(new THREE.Vector3(t.x, (low + high) / 2, t.z), TILE * 0.75 + (high - low) / 2);
    this.tiles.set(t.key, t);
  }

  /** `budget` is how many tiles may be planted this frame. */
  update(time: number, x: number, z: number, budget = 2) {
    grassTime.value = time;
    grassWind.value = sky.wind;
    const cx = Math.floor(x / TILE);
    const cz = Math.floor(z / TILE);
    const span = Math.ceil(REACH / TILE);
    for (const t of this.tiles.values()) {
      const d = Math.hypot(t.x - x, t.z - z) - TILE * 0.71;
      if (d > REACH + TILE) {
        t.mesh.visible = false;
        this.tiles.delete(t.key);
        this.free.push(t);
        continue;
      }
      // a tuft at queue place k is gone beyond FULL / sqrt(k)
      const last = d <= FULL ? 1 : (FULL / d) ** 2;
      let a = 0;
      let b = t.n;
      while (a < b) { const m = (a + b) >> 1; if (t.order[m] <= last) a = m + 1; else b = m; }
      t.mesh.visible = a > 0 && d < REACH;
      t.mesh.geometry.instanceCount = a;
    }
    for (let ring = 0; ring <= span && budget > 0; ring++) {
      for (let i = -ring; i <= ring && budget > 0; i++) {
        for (const j of Math.abs(i) === ring ? Array.from({ length: ring * 2 + 1 }, (_, k) => k - ring) : [-ring, ring]) {
          if (budget <= 0) break;
          if (Math.hypot(i, j) * TILE > REACH + TILE * 0.5 || this.tiles.has(`${cx + i},${cz + j}`)) continue;
          this.plant(cx + i, cz + j);
          budget--;
        }
      }
    }
  }
}
