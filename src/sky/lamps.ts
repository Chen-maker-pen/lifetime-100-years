import * as THREE from 'three';
import { sky } from './state';

// Street lamps and house bulbs. Hundreds can burn at once: each is a glowing
// dot and a soft patch of light on the ground, and only the few nearest the
// player are real lights that shape walls and people.

export interface Lamp {
  x: number; y: number; z: number;
  /** Height of the ground under it. */
  ground: number;
  /** 1 for a street lamp, less for a bulb under the eaves. */
  power: number;
  color?: string;
}

const REAL = 6;

const FACING = /* glsl */`
  attribute vec4 lamp; attribute vec4 tint;
  varying vec2 vAt; varying vec4 vTint;
  uniform float uOn;`;

export class Lamps {
  readonly group = new THREE.Group();
  private lights: THREE.PointLight[] = [];
  private held: { lamp: number; level: number }[] = [];
  private on = { value: 0 };
  private near: number[] = [];
  private look = 0;
  private colors: THREE.Color[];

  constructor(private lamps: Lamp[]) {
    this.colors = lamps.map((l) => new THREE.Color(l.color ?? (l.power > 0.7 ? '#ffc98a' : '#ffb566')));
    for (let i = 0; i < REAL; i++) {
      // always in the scene, dark by day: adding a light later would rebuild every material
      const p = new THREE.PointLight('#ffc98a', 0, 20, 1.7);
      this.lights.push(p);
      this.held.push({ lamp: -1, level: 0 });
      this.group.add(p);
    }
    const make = (at: (l: Lamp) => [number, number, number, number], strength: (l: Lamp) => number, vertex: string, fragment: string) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('lamp', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap(at)), 4));
      g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap((l, i) => [...this.colors[i].toArray(), strength(l)])), 4));
      g.instanceCount = lamps.length;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { uOn: this.on }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, vertexShader: `${FACING}\n${vertex}`, fragmentShader: `varying vec2 vAt; varying vec4 vTint; uniform float uOn;\n${fragment}`,
      }));
      m.frustumCulled = false;
      m.renderOrder = 10;
      this.group.add(m);
      return m;
    };
    // the halo round each bulb, never smaller than a few pixels
    make((l) => [l.x, l.y, l.z, 0.5 + l.power * 0.7], (l) => 0.35 + l.power * 0.45, `
      void main() {
        vAt = position.xy; vTint = tint;
        vec4 p = viewMatrix * vec4(lamp.xyz, 1.0);
        p.xy += position.xy * (lamp.w + -p.z * 0.006);
        p.z += 0.25;
        gl_Position = uOn < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * p;
      }`, `
      void main() {
        float r = length(vAt);
        float a = pow(max(0.0, 1.0 - r), 3.0) * 0.8 + smoothstep(0.16, 0.05, r);
        gl_FragColor = vec4(vTint.rgb * a * vTint.a * uOn, 1.0);
        #include <colorspace_fragment>
      }`);
    // the patch of light on the ground; it hands over to the real light close by
    make((l) => [l.x, l.ground + 0.1, l.z, 3 + l.power * 5.5], (l) => 0.12 + l.power * 0.22, `
      varying float vFar;
      void main() {
        vAt = position.xy; vTint = tint;
        vec3 p = lamp.xyz + vec3(position.x, 0.0, position.y) * lamp.w;
        vFar = smoothstep(20.0, 42.0, distance(cameraPosition, lamp.xyz));
        gl_Position = uOn < 0.01 || vFar < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`, `
      varying float vFar;
      void main() {
        float a = pow(max(0.0, 1.0 - dot(vAt, vAt)), 2.0);
        gl_FragColor = vec4(vTint.rgb * a * vTint.a * uOn * vFar, 1.0);
      }`);
  }

  update(dt: number, x: number, z: number) {
    this.on.value = sky.lamps;
    this.look -= dt;
    if (sky.lamps > 0.01 && this.look <= 0) {
      this.look = 0.3;
      this.near = this.lamps
        .map((l, i) => ({ i, d: Math.hypot(l.x - x, l.z - z) / (0.6 + 0.4 * l.power) }))
        .filter((o) => o.d < 42).sort((a, b) => a.d - b.d).slice(0, REAL).map((o) => o.i);
    }
    // a light fades out before it moves to another lamp, so nothing jumps
    const taken = new Set(this.held.map((h) => h.lamp));
    const waiting = this.near.filter((i) => !taken.has(i));
    this.held.forEach((h, k) => {
      const wanted = h.lamp >= 0 && this.near.includes(h.lamp);
      h.level = Math.max(0, Math.min(1, h.level + (wanted ? dt : -dt) * 1.8));
      if (h.level === 0 && waiting.length) {
        h.lamp = waiting.shift()!;
        const l = this.lamps[h.lamp];
        this.lights[k].position.set(l.x, l.y - 0.15, l.z);
        this.lights[k].color.copy(this.colors[h.lamp]);
      }
      const l = h.lamp >= 0 ? this.lamps[h.lamp] : null;
      this.lights[k].intensity = l ? h.level * sky.lamps * (10 + l.power * 80) : 0;
      this.lights[k].distance = l ? 9 + l.power * 15 : 1;
    });
  }
}

// ---------------------------------------------------------------------------
// Lit windows

const lit = { value: 0 };
/**
 * Lights some of the windows on a repeating front at night. `cells` is how many
 * windows across and up one repeat of the picture holds. `glass` is GLSL for
 * which part of a window glows, from `at` (0 to 1 across and up the cell) and
 * `texel` (the picture's colour).
 */
export function litWindows(material: THREE.MeshStandardMaterial, cells: [number, number], share = 0.4, glass = '1.0') {
  const before = material.onBeforeCompile;
  const beforeKey = material.customProgramCacheKey.bind(material)();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uLit = lit;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLot;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLot = 0.0;
        #ifdef USE_INSTANCING
          vLot = fract(instanceMatrix[3][0] * 0.137 + instanceMatrix[3][2] * 0.311);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLot; uniform float uLit;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uLit > 0.01) {
          vec2 at = vMapUv * vec2(${cells[0].toFixed(2)}, ${cells[1].toFixed(2)});
          vec2 room = floor(at);
          at -= room;
          float h = fract(sin(dot(room, vec2(12.9898, 78.233)) + vLot * 91.0) * 43758.5453);
          vec3 texel = texture2D(map, vMapUv).rgb;
          vec3 lampColor = mix(vec3(1.0, 0.56, 0.22), vec3(0.62, 0.8, 1.0), step(0.84, fract(h * 317.0)));
          totalEmissiveRadiance += lampColor * step(h, ${share.toFixed(3)}) * (0.3 + 0.7 * fract(h * 531.0)) * (0.45 + dot(texel, vec3(0.5))) * (${glass}) * uLit * 0.75;
        }`);
  };
  material.customProgramCacheKey = () => `${beforeKey}|lit${cells}${share}${glass}`;
  return material;
}
export function updateWindows() {
  // people go to bed: most windows are dark by midnight
  const h = sky.hour;
  const late = h > 21 ? 1 - Math.min(1, (h - 21) / 3) * 0.7 : h < 5 ? 0.3 : 1;
  lit.value = sky.lamps * late;
}
