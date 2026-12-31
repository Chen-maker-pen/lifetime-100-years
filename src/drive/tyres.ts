import * as THREE from 'three';
import type { Spec } from './handling';
import type { Ride } from './ride';

// What a sliding vehicle leaves behind: dark rubber on the road, which fades
// as new marks replace it, and white smoke off the back tyres. One mesh and
// one cloud of points, so a drift costs two draw calls.

const MARKS = 360;
const PUFFS = 90;

const SMOKE = {
  vertex: /* glsl */`
attribute float aAge;
attribute float aSize;
varying float vAge;
void main() {
  vAge = aAge;
  float grown = aSize * (0.35 + 1.3 * sqrt(aAge));
  // rests on the road instead of being cut in half by it
  vec4 at = modelViewMatrix * vec4(position + vec3(0.0, grown * 0.36, 0.0), 1.0);
  gl_Position = projectionMatrix * at;
  gl_PointSize = aAge >= 1.0 ? 0.0 : min(320.0, grown * 620.0 / max(1.0, -at.z));
}`,
  fragment: /* glsl */`
uniform vec3 uColor;
varying float vAge;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.1, d) * (1.0 - vAge) * smoothstep(0.0, 0.08, vAge) * 0.42;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}`,
};

export class Tyres {
  private pos = new Float32Array(MARKS * 12);
  private dark = new Float32Array(MARKS * 4);
  private marks: THREE.Mesh;
  private next = 0;
  /** Where each back wheel last left rubber: its two edges. */
  private last: ([number, number, number, number, number] | null)[] = [null, null];
  private at = new Float32Array(PUFFS * 3);
  private age = new Float32Array(PUFFS).fill(1);
  private size = new Float32Array(PUFFS);
  private drift = new Float32Array(PUFFS * 3);
  private smoke: THREE.Points;
  private puff = 0;
  private due = 0;
  private tint = new THREE.Color('#d9d9d6');

  constructor(scene: THREE.Object3D) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aDark', new THREE.BufferAttribute(this.dark, 1).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < MARKS; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    g.setIndex(idx);
    const rubber = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: 'attribute float aDark; varying float vDark; void main() { vDark = aDark; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vDark; void main() { gl_FragColor = vec4(0.012, 0.012, 0.014, vDark); }',
    });
    this.marks = new THREE.Mesh(g, rubber);
    const s = new THREE.BufferGeometry();
    s.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    s.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    s.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.smoke = new THREE.Points(s, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uColor: { value: this.tint } }, vertexShader: SMOKE.vertex, fragmentShader: SMOKE.fragment }));
    for (const o of [this.marks, this.smoke]) { o.frustumCulled = false; o.visible = false; scene.add(o); }
    this.marks.renderOrder = 1;
    this.smoke.renderOrder = 6;
  }

  /** The back wheels of the vehicle, this frame. */
  roll(r: Ride, s: Spec, wet: number, road: boolean) {
    const b = r.body;
    const slip = r.kind === 'trishaw' ? 0 : Math.min(1, Math.max(0, Math.abs(b.slide) - 0.9) / 3);
    const c = Math.cos(b.h);
    const n = Math.sin(b.h);
    const wheels = r.kind === 'car' ? [-r.shape.track[1], r.shape.track[1]] : [0];
    this.due += slip * (r.kind === 'car' ? 1.5 : 0.7);
    wheels.forEach((lx, i) => {
      const lz = s.base / 2;
      const x = b.x + lx * c + lz * n;
      const z = b.z - lx * n + lz * c;
      if (slip < 0.08) { this.last[i] = null; return; }
      const y = r.y + 0.025;
      if (road) {
        const w = r.kind === 'car' ? r.shape.tyre / 2 : 0.05;
        // across the way it is travelling, not across the tyre
        const vx = -n * b.v + c * b.slide;
        const vz = -c * b.v - n * b.slide;
        const L = Math.hypot(vx, vz) || 1;
        const edge: [number, number, number, number, number] = [x - vz / L * w, z + vx / L * w, x + vz / L * w, z - vx / L * w, y];
        const was = this.last[i];
        if (!was) { this.last[i] = edge; }
        else if (Math.hypot(edge[0] - was[0], edge[1] - was[1]) > 0.35) {
          if (Math.hypot(edge[0] - was[0], edge[1] - was[1]) < 4) {
            this.pos.set([was[0], was[4], was[1], was[2], was[4], was[3], edge[0], y, edge[1], edge[2], y, edge[3]], this.next * 12);
            this.dark.fill((0.25 + 0.4 * slip) * (1 - 0.6 * wet), this.next * 4, this.next * 4 + 4);
            this.next = (this.next + 1) % MARKS;
            this.marks.visible = true;
            for (const k of ['position', 'aDark']) this.marks.geometry.getAttribute(k).needsUpdate = true;
          }
          this.last[i] = edge;
        }
      }
      if (this.due < 1) return;
      this.due -= 1;
      const k = this.puff;
      this.puff = (k + 1) % PUFFS;
      this.at.set([x, y + 0.15, z], k * 3);
      this.drift.set([-n * b.v * 0.12 + (Math.random() - 0.5), 0.5 + Math.random() * 0.6, -c * b.v * 0.12 + (Math.random() - 0.5)], k * 3);
      this.age[k] = 0;
      this.size[k] = (road ? 1.1 : 1.5) * (0.7 + slip * 0.6);
      this.tint.set(road ? '#d9d9d6' : '#a98f6c');
      this.smoke.visible = true;
    });
  }

  update(dt: number) {
    if (!this.smoke.visible) return;
    let alive = false;
    for (let i = 0; i < PUFFS; i++) {
      if (this.age[i] >= 1) continue;
      alive = true;
      this.age[i] = Math.min(1, this.age[i] + dt / 1.5);
      for (let k = 0; k < 3; k++) this.at[i * 3 + k] += this.drift[i * 3 + k] * dt;
    }
    for (const k of ['position', 'aAge', 'aSize']) this.smoke.geometry.getAttribute(k).needsUpdate = true;
    this.smoke.visible = alive;
  }
}
