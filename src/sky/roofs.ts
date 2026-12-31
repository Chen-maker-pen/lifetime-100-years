import * as THREE from 'three';
import { marked } from './bare';
import { sky } from './state';

// A small picture of the world from straight above: how high the nearest roof
// or leaf is at each spot. Rain and snow use it to stay out of houses.

const VIEW = 72;

/** Shared by the rain, the flakes and the snow lying on things. */
export const roofUniforms = {
  uRoofs: { value: null as THREE.Texture | null },
  /** Where the picture was taken from, and how many metres wide it is (0 before the first). */
  uFrom: { value: new THREE.Vector4() },
};

export const ROOF_GLSL = /* glsl */`
uniform sampler2D uRoofs; uniform vec4 uFrom;
/** Height of whatever is highest at this spot; far below ground outside the picture. */
float roof(vec2 at) {
  if (uFrom.w < 1.0) return -100.0;
  vec2 uv = vec2((at.x - uFrom.x) / uFrom.w + 0.5, 0.5 - (at.y - uFrom.z) / uFrom.w);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return -100.0;
  return uFrom.y - 1.0 - textureLod(uRoofs, uv, 0.0).r * 159.0;
}`;

export class Roofs {
  private eye = new THREE.OrthographicCamera(-VIEW / 2, VIEW / 2, VIEW / 2, -VIEW / 2, 1, 160);
  private target = new THREE.WebGLRenderTarget(512, 512, { depthTexture: new THREE.DepthTexture(512, 512, THREE.UnsignedIntType), samples: 0 });
  private flat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private seen = { x: 1e9, z: 1e9, age: 99 };
  private snowy = false;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene) {
    roofUniforms.uRoofs.value = this.target.depthTexture;
    this.eye.up.set(0, 0, -1);
  }

  /** Looks again when the camera has gone some way. `hide` lists what is no roof: the player, the sky, grass. */
  update(dt: number, camera: THREE.Camera, hide: THREE.Object3D[]) {
    const snowy = sky.cover > 0.01 || sky.snow > 0.02;
    if (sky.rain <= 0.02 && !snowy) { this.seen.age = 99; return; }
    this.seen.age += dt;
    const { x, z } = camera.position;
    if (Math.hypot(x - this.seen.x, z - this.seen.z) > 14 || this.seen.age > 6 || snowy !== this.snowy) this.look(camera, hide, snowy);
  }

  private look(camera: THREE.Camera, hide: THREE.Object3D[], snowy: boolean) {
    this.snowy = snowy;
    this.seen = { x: camera.position.x, z: camera.position.z, age: 0 };
    this.eye.position.set(camera.position.x, camera.position.y + 90, camera.position.z);
    this.eye.lookAt(camera.position.x, 0, camera.position.z);
    this.eye.updateMatrixWorld();
    roofUniforms.uFrom.value.set(this.eye.position.x, this.eye.position.y, this.eye.position.z, VIEW);
    const { renderer, scene } = this;
    const off = [...hide];
    // snow sifts down through the leaves, so the ground under a tree turns white too
    if (snowy) scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && !Array.isArray(m) && (marked(m, 'LEAFY') || marked(m, 'NO_SNOW'))) off.push(o);
    });
    const was = off.map((o) => o.visible);
    for (const o of off) o.visible = false;
    const shadows = renderer.shadowMap.autoUpdate;
    const material = scene.overrideMaterial;
    const target = renderer.getRenderTarget();
    renderer.shadowMap.autoUpdate = false;
    scene.overrideMaterial = this.flat;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.eye);
    renderer.setRenderTarget(target);
    scene.overrideMaterial = material;
    renderer.shadowMap.autoUpdate = shadows;
    // last first: an object listed twice ends as it began
    for (let i = off.length - 1; i >= 0; i--) off[i].visible = was[i];
  }
}
