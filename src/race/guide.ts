import * as THREE from 'three';
import type { TripWorld } from '../trip/world';
import { painted } from '../mandalay/kit';
import { placeOn, type Course } from './courses';

// The way shown on the road itself: arrows that run on ahead of the player,
// green where there is room for speed, amber and red where there is not, and
// the arch over the finish.

const MOST = 26;
const EVERY = 7;
const colours = { go: new THREE.Color('#38e08a'), ease: new THREE.Color('#ffc23a'), brake: new THREE.Color('#ff4a36') };

export function createGuide(scene: THREE.Object3D, world: TripWorld) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const shape = new THREE.Shape();
  for (const [i, [x, y]] of ([[-0.8, -0.5], [0, 0.45], [0.8, -0.5], [0.8, 0.05], [0, 1], [-0.8, 0.05]] as const).entries()) if (i) shape.lineTo(x, y); else shape.moveTo(x, y);
  const arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), MOST);
  arrows.frustumCulled = false;
  arrows.renderOrder = 2;
  root.add(arrows);

  // the finish: two bamboo posts with a chequered cloth, and a line across the road
  const arch = new THREE.Group();
  const cheque = painted(512, 64, (c) => {
    c.fillStyle = '#f7f3e6';
    c.fillRect(0, 0, 512, 64);
    c.fillStyle = '#17181a';
    for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) c.fillRect(i * 16, j * 16, 16, 16);
    c.fillStyle = '#b3261a';
    c.fillRect(150, 4, 212, 56);
    c.fillStyle = '#ffe9b0';
    c.font = '700 34px "Myanmar Sangam MN", "Noto Sans Myanmar", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('ပန်းတိုင်', 256, 33);
  }, false);
  const wood = new THREE.MeshStandardMaterial({ color: '#b9924f', roughness: 0.8 });
  for (const x of [-5.6, 5.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 6, 8), wood);
    post.position.set(x, 3, 0);
    post.castShadow = true;
    arch.add(post);
  }
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 1.4), new THREE.MeshStandardMaterial({ map: cheque, side: THREE.DoubleSide, roughness: 0.9, emissive: '#ffffff', emissiveMap: cheque, emissiveIntensity: 0.18 }));
  cloth.position.y = 5.2;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: painted(256, 32, (c) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#e9e6dc' : '#1a1b1d'; c.fillRect(i * 16, j * 16, 16, 16); } }, false), polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, color: '#c9c9c9' }));
  line.position.y = 0.1;
  arch.add(cloth, line);
  root.add(arch);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const up = (x: number, z: number, near: number) => world.surface(x, z, near);
  return {
    open(course: Course) {
      // as wide as the road it stands across
      const { lo, hi } = placeOn(course, course.len);
      const end = placeOn(course, course.len, (lo + hi) / 2 - (hi - lo > 5 ? 0 : 1));
      const wide = hi - lo > 5 ? (hi - lo + 5.4) / 11.2 : 1;
      arch.scale.set(wide, Math.min(1.25, wide), 1);
      arch.position.set(end.x, world.surface(end.x, end.z), end.z);
      arch.rotation.y = end.h;
      root.visible = true;
    },
    close() { root.visible = false; },
    /** Lays the arrows out from `s` onwards for someone doing `v0`; `halt` is a stretch to stop in. */
    update(course: Course, pace: Float32Array, s: number, v0: number, y: number, halt: [number, number] | null = null) {
      const first = Math.ceil((s + 8) / EVERY) * EVERY;
      let n = 0;
      let high = y;
      for (let k = 0; k < MOST; k++) {
        const at = first + k * EVERY;
        if (at > course.len - 3) break;
        const p = placeOn(course, at), on = placeOn(course, at + 2);
        high = up(p.x, p.z, high + 1);
        const rise = up(on.x, on.z, high + 1) - high;
        e.set(Math.atan2(rise, 2), p.h, 0);
        m.compose(v.set(p.x, high + 0.12, p.z), q.setFromEuler(e), one);
        arrows.setMatrixAt(n, m);
        const want = halt && at > halt[0] && at < halt[1] ? 0 : pace[Math.min(pace.length - 1, Math.round(at / course.step))];
        // what could still be shed by the time it is reached
        const then = Math.sqrt(Math.max(0, v0 * v0 - 2 * 7 * (at - s)));
        arrows.setColorAt(n, then > want * 1.12 ? colours.brake : want < 15 ? colours.ease : colours.go);
        n++;
      }
      arrows.count = n;
      arrows.instanceMatrix.needsUpdate = true;
      if (arrows.instanceColor) arrows.instanceColor.needsUpdate = true;
    },
  };
}
export type Guide = ReturnType<typeof createGuide>;
