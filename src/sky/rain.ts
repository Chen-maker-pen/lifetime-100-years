import * as THREE from 'three';
import { sky } from './state';

// Monsoon rain: streaks in a box that travels with the camera and rings where
// drops land. A small picture of the world from straight above says how high
// the nearest roof or leaf is, so it stays dry under houses, shelters and
// trees and drops burst on roofs instead of floors.

const BOX = new THREE.Vector3(26, 15, 26);
const STREAKS = 7000;
const RINGS = 900;
const VIEW = 72;

export class Rain {
  readonly group = new THREE.Group();
  private eye = new THREE.OrthographicCamera(-VIEW / 2, VIEW / 2, VIEW / 2, -VIEW / 2, 1, 160);
  private roofs = new THREE.WebGLRenderTarget(512, 512, { depthTexture: new THREE.DepthTexture(512, 512, THREE.UnsignedIntType), samples: 0 });
  private flat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private seen = { x: 1e9, z: 1e9, age: 99 };
  private streaks: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private rings: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private u = {
    uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uBox: { value: BOX }, uSlant: { value: new THREE.Vector2() },
    uRoofs: { value: null as THREE.Texture | null }, uFrom: { value: new THREE.Vector3() }, uView: { value: VIEW },
    uLight: { value: new THREE.Color() }, uClear: { value: 0 }, uRain: { value: 0 },
  };

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.u.uRoofs.value = this.roofs.depthTexture;
    this.eye.up.set(0, 0, -1);
    const under = /* glsl */`
      uniform float uTime; uniform vec3 uEye; uniform vec3 uBox; uniform vec2 uSlant; uniform sampler2D uRoofs; uniform vec3 uFrom; uniform float uView; uniform float uClear; uniform float uRain;
      float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      /** Height of whatever is highest at this spot. */
      float roof(vec2 at) {
        vec2 uv = vec2((at.x - uFrom.x) / uView + 0.5, 0.5 - (at.y - uFrom.z) / uView);
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return -100.0;
        return uFrom.y - 1.0 - texture2D(uRoofs, uv).r * 159.0;
      }`;
    const quad = (n: number) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      const id = new Float32Array(n);
      for (let i = 0; i < n; i++) id[i] = i;
      g.setAttribute('id', new THREE.InstancedBufferAttribute(id, 1));
      return g;
    };
    this.streaks = new THREE.Mesh(quad(STREAKS), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `${under}
        attribute float id; varying float vA; varying float vX;
        void main() {
          vec3 seed = vec3(h1(id), h1(id + 71.3), h1(id + 193.1));
          float speed = 8.5 + 2.5 * h1(id + 7.7);
          vec3 fall = vec3(uSlant.x, -1.0, uSlant.y) * speed;
          vec3 p = mod(seed * uBox + fall * uTime - uEye, uBox) - uBox * 0.5 + uEye;
          vec3 away = p - uEye;
          float d = length(away);
          float len = 0.5 + 0.35 * seed.y;
          vec3 dir = normalize(fall);
          vec3 side = normalize(cross(dir, away)) * (0.0022 + d * 0.0014);
          p += side * position.x * 2.0 - dir * position.y * len;
          bool dry = p.y < roof(p.xz) + 0.05 || length(away.xz) < uClear;
          vA = dry ? 0.0 : smoothstep(0.8, 2.6, d) * (1.0 - smoothstep(uBox.x * 0.36, uBox.x * 0.5, length(away.xz))) * (0.5 + 0.5 * uRain);
          vX = position.x * 2.0;
          gl_Position = dry ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform vec3 uLight; varying float vA; varying float vX;
        void main() { gl_FragColor = vec4(uLight, vA * (1.0 - vX * vX) * 0.62); }`,
    }));
    this.rings = new THREE.Mesh(quad(RINGS), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `${under}
        attribute float id; varying vec2 vAt; varying float vK; varying float vFade;
        void main() {
          float beat = uTime * 2.6 + h1(id) * 9.0;
          float k = fract(beat);
          float turn = floor(beat);
          vec2 at = vec2(h1(id + turn * 0.37), h1(id * 1.7 + turn * 0.71)) * 28.0;
          at = mod(at - uEye.xz, 28.0) - 14.0 + uEye.xz;
          float y = roof(at);
          // every third drop throws up a little crown; the rest spread flat
          bool crown = mod(id, 3.0) < 1.0;
          float d = distance(vec3(at.x, y, at.y), uEye);
          vec3 p = vec3(at.x, y + 0.02, at.y);
          vec2 q = vec2(position.x * 2.0, position.y * 2.0 - 1.0);
          if (crown) {
            vec3 side = normalize(vec3(p.z - uEye.z, 0.0, uEye.x - p.x));
            p += side * q.x * 0.035 * (0.5 + k) + vec3(0.0, (q.y + 1.0) * 0.045 * sin(k * 3.14), 0.0);
          } else p.xz += q * (0.02 + 0.09 * k);
          vAt = crown ? vec2(q.x, q.y * 0.5) * 0.9 : q;
          vK = k;
          vFade = (1.0 - k) * (1.0 - smoothstep(4.0, 12.0, d));
          bool off = y < -50.0 || length(at - uEye.xz) < uClear;
          gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform vec3 uLight; varying vec2 vAt; varying float vK; varying float vFade;
        void main() {
          float r = length(vAt);
          float a = smoothstep(0.3, 0.0, abs(r - 0.72)) * vFade * 0.42;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uLight, a);
        }`,
    }));
    for (const m of [this.streaks, this.rings]) { m.frustumCulled = false; m.renderOrder = 20; this.group.add(m); }
    this.group.visible = false;
  }

  /** `hide` lists what must not count as a roof: the player, vehicles they ride, the sky. */
  update(dt: number, time: number, camera: THREE.Camera, light: THREE.Color, hide: THREE.Object3D[], inVehicle: boolean) {
    const on = sky.rain > 0.02;
    this.group.visible = on;
    if (!on) { this.seen.age = 99; return; }
    this.u.uTime.value = time;
    this.u.uEye.value.copy(camera.position);
    this.u.uSlant.value.set(0.1 + sky.wind * 0.32, sky.wind * 0.16);
    this.u.uClear.value = inVehicle ? 6 : 0;
    this.u.uRain.value = sky.rain;
    // drops catch the sky, and lightning
    this.u.uLight.value.copy(light).lerp(new THREE.Color(1, 1, 1), 0.25 + sky.flash * 0.6);
    this.streaks.geometry.instanceCount = Math.round(STREAKS * Math.min(1, 0.2 + sky.rain * 0.9));
    this.rings.geometry.instanceCount = Math.round(RINGS * Math.min(1, 0.15 + sky.rain));
    this.seen.age += dt;
    if (Math.hypot(camera.position.x - this.seen.x, camera.position.z - this.seen.z) > 14 || this.seen.age > 6) this.lookDown(camera, hide);
  }

  private lookDown(camera: THREE.Camera, hide: THREE.Object3D[]) {
    this.seen = { x: camera.position.x, z: camera.position.z, age: 0 };
    this.eye.position.set(camera.position.x, camera.position.y + 90, camera.position.z);
    this.eye.lookAt(camera.position.x, 0, camera.position.z);
    this.eye.updateMatrixWorld();
    this.u.uFrom.value.copy(this.eye.position);
    const { renderer, scene } = this;
    const was = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    this.group.visible = false;
    const shadows = renderer.shadowMap.autoUpdate;
    const material = scene.overrideMaterial;
    const target = renderer.getRenderTarget();
    renderer.shadowMap.autoUpdate = false;
    scene.overrideMaterial = this.flat;
    renderer.setRenderTarget(this.roofs);
    renderer.render(scene, this.eye);
    renderer.setRenderTarget(target);
    scene.overrideMaterial = material;
    renderer.shadowMap.autoUpdate = shadows;
    this.group.visible = true;
    hide.forEach((o, i) => { o.visible = was[i]; });
  }
}
