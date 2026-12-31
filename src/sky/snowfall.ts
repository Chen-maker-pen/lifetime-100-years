import * as THREE from 'three';
import { ROOF_GLSL, roofUniforms } from './roofs';
import { sky } from './state';

// Falling snow: soft flakes that rock on their way down, in a box that travels
// with the camera. They stop at roofs, like the rain.

const BOX = new THREE.Vector3(30, 16, 30);
const FLAKES = 7000;

export class Snowfall {
  readonly group = new THREE.Group();
  private flakes: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private drift = new THREE.Vector3();
  private u = {
    ...roofUniforms, uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uBox: { value: BOX }, uDrift: { value: this.drift },
    uLight: { value: new THREE.Color() }, uClear: { value: 0 },
  };

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('id', new THREE.InstancedBufferAttribute(Float32Array.from({ length: FLAKES }, (_, i) => i), 1));
    this.flakes = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`${ROOF_GLSL}
        uniform float uTime; uniform vec3 uEye; uniform vec3 uBox; uniform vec3 uDrift; uniform float uClear;
        attribute float id; varying vec2 vAt; varying float vA;
        float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        void main() {
          vec3 seed = vec3(h1(id), h1(id + 71.3), h1(id + 193.1));
          float own = h1(id + 7.7);
          vec3 at = seed * uBox + uDrift * (0.75 + 0.5 * own);
          at.xz += vec2(sin(uTime * (0.7 + own) + own * 40.0), cos(uTime * (0.6 + seed.x) + own * 25.0)) * 0.28;
          vec3 p = mod(at - uEye, uBox) - uBox * 0.5 + uEye;
          float d = distance(p, uEye);
          bool gone = p.y < roof(p.xz) + 0.03 || distance(p.xz, uEye.xz) < uClear;
          vA = smoothstep(0.5, 1.6, d) * (1.0 - smoothstep(uBox.x * 0.36, uBox.x * 0.5, distance(p.xz, uEye.xz)));
          vAt = position.xy;
          vec4 v = viewMatrix * vec4(p, 1.0);
          v.xy += position.xy * (0.011 + 0.014 * seed.z + d * 0.0007);
          gl_Position = gone ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */`uniform vec3 uLight; varying vec2 vAt; varying float vA;
        void main() { gl_FragColor = vec4(uLight, vA * smoothstep(1.0, 0.25, length(vAt)) * 0.9); }`,
    }));
    this.flakes.frustumCulled = false;
    this.flakes.renderOrder = 20;
    this.group.add(this.flakes);
    this.group.visible = false;
  }

  update(dt: number, time: number, camera: THREE.Camera, light: THREE.Color, inVehicle: boolean) {
    this.group.visible = sky.snow > 0.02;
    if (!this.group.visible) return;
    this.u.uTime.value = time;
    this.u.uEye.value.copy(camera.position);
    // the wind is added up, so a change of wind never makes the flakes jump
    this.drift.x += sky.wind * 2.2 * dt;
    this.drift.y -= 1.25 * dt;
    this.drift.z += sky.wind * 1.1 * dt;
    this.u.uClear.value = inVehicle ? 6 : 0;
    this.u.uLight.value.copy(light).lerp(new THREE.Color(1, 1, 1), 0.4 + 0.3 * (1 - sky.night));
    this.flakes.geometry.instanceCount = Math.round(FLAKES * Math.min(1, 0.12 + sky.snow * 0.9));
  }
}
