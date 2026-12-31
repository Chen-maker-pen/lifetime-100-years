import * as THREE from 'three';
import { bareMaterial } from '../sky/bare';
import { MIRRORED } from './kit';
import { PONDS } from './east';
import { LAKE, MOAT, PALACE, WATER } from './places';

// The still water of the moat and the lake. Both lie at one height, so one
// small picture of the world upside down serves both. Only what is marked
// MIRRORED is drawn into it (walls, gates, the hill, lamps and sky), and only
// while some of the water is near and in view.

/** Further from the water than this, it shows plain sky. */
const REACH = 170;

export class Mirror {
  readonly material: THREE.MeshStandardMaterial;
  private target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 0 });
  private eye = new THREE.PerspectiveCamera();
  private u = {
    mPicture: { value: this.target.texture }, mMatrix: { value: new THREE.Matrix4() }, mOn: { value: 0 }, mTime: { value: 0 }, mRain: { value: 0 },
  };
  private boxes: THREE.Box3[];
  private frustum = new THREE.Frustum();
  private frames = 0;
  /** Whether the last frame drew the picture. */
  active = false;

  constructor(ripples: THREE.Texture) {
    const { x, z } = PALACE;
    const box = (x0: number, z0: number, x1: number, z1: number) => new THREE.Box3(new THREE.Vector3(x0, WATER - 0.1, z0), new THREE.Vector3(x1, WATER + 0.1, z1));
    const { inner: i, outer: o } = MOAT;
    this.boxes = [
      box(x - o, z - o, x + o, z - i), box(x - o, z + i, x + o, z + o), box(x - o, z - i, x - i, z + i), box(x + i, z - i, x + o, z + i),
      box(LAKE.x - LAKE.rx, LAKE.z - LAKE.rz, LAKE.x + LAKE.rx, LAKE.z + LAKE.rz),
      ...PONDS.map((p) => box(p.x - p.rx, p.z - p.rz, p.x + p.rx, p.z + p.rz)),
    ];
    this.material = bareMaterial({ color: '#3f5550', roughness: 0.08, metalness: 0.1, normalMap: ripples, normalScale: new THREE.Vector2(0.18, 0.18) });
    this.material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mMatrix; varying vec4 vMirror; varying vec3 vStill;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvStill = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirror = mMatrix * vec4(vStill, 1.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D mPicture; uniform float mOn, mTime, mRain; varying vec4 vMirror; varying vec3 vStill;')
        .replace('#include <opaque_fragment>', `
          if (mOn > 0.0) {
            vec2 w = vStill.xz;
            float wave = sin(w.x * 1.7 + mTime * 0.9) * sin(w.y * 2.3 - mTime * 0.7) + 0.6 * sin(w.x * 4.1 - w.y * 3.3 + mTime * 1.6) + 0.35 * sin(w.y * 9.0 + w.x * 2.0 + mTime * 2.3);
            float far = length(vStill - cameraPosition);
            float amp = (0.0045 + 0.012 * mRain) / (1.0 + far * 0.012);
            vec2 at = vMirror.xy / vMirror.w + vec2(wave * amp * 0.5, wave * amp);
            // drawn out downwards, the way lights streak on dark water
            vec3 seen = vec3(0.0);
            float all = 0.0;
            for (int i = -2; i <= 2; i++) {
              float k = 1.0 - abs(float(i)) * 0.28;
              seen += min(texture2D(mPicture, at + vec2(0.0, float(i) * (0.006 + amp * 0.8))).rgb, vec3(6.0)) * k;
              all += k;
            }
            seen /= all;
            float facing = max(0.0, dot(normalize(cameraPosition - vStill), vec3(0.0, 1.0, 0.0)));
            float strength = mix(0.86, 0.3, smoothstep(0.02, 0.75, facing)) * mOn;
            outgoingLight = mix(outgoingLight, seen * 0.92, strength);
          }
          #include <opaque_fragment>`);
    };
    this.material.customProgramCacheKey = () => 'still-water';
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number, rain: number) {
    this.u.mTime.value = time;
    this.u.mRain.value = rain;
    // the first frames draw the shadow maps this picture borrows
    const eyeAt = camera.position;
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
    let near = Infinity;
    for (const b of this.boxes) if (this.frustum.intersectsBox(b)) near = Math.min(near, b.distanceToPoint(eyeAt));
    this.active = this.frames++ > 2 && near < REACH && eyeAt.y > WATER + 0.1;
    this.u.mOn.value = this.active ? Math.min(1, (REACH - near) / 40) : 0;
    if (!this.active) return;

    const size = renderer.getSize(new THREE.Vector2());
    const w = Math.min(800, Math.round(size.x * 0.6));
    const h = Math.round(w * size.y / size.x);
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);

    // the same eye, as far below the water as it is above
    const eye = this.eye;
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    eye.position.set(eyeAt.x, 2 * WATER - eyeAt.y, eyeAt.z);
    eye.up.set(up.x, -up.y, up.z);
    eye.lookAt(eye.position.x + look.x, eye.position.y - look.y, eye.position.z + look.z);
    eye.near = camera.near;
    eye.far = camera.far;
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    this.u.mMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // cut away everything under the water (Lengyel's oblique near plane)
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER - 0.02).applyMatrix4(eye.matrixWorldInverse);
    const c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = eye.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(2 / c.dot(q));
    e[2] = c.x;
    e[6] = c.y;
    e[10] = c.z + 1;
    e[14] = c.w;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.layers.set(MIRRORED);

    const shadows = renderer.shadowMap.autoUpdate;
    const before = renderer.getRenderTarget();
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = shadows;
  }
}
