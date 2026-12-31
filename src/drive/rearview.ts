import * as THREE from 'three';
import { BEHIND } from '../city/detail';
import type { Ride } from './ride';

// What the driver sees behind: one small, wide picture taken from the back
// window, drawn only while someone looks out from behind the wheel. The three
// mirrors of the car each show their own part of it (see Cabin).

const WIDE = 1024;
const HIGH = 256;
/** Half the width of the picture, as a slope: 45 degrees to either side. */
const SPREAD = 1;

export class RearView {
  readonly material: THREE.MeshBasicMaterial;
  private target = new THREE.WebGLRenderTarget(WIDE, HIGH, { type: THREE.HalfFloatType, samples: 4 });
  private eye = new THREE.PerspectiveCamera(2 * Math.atan(SPREAD * HIGH / WIDE) * 180 / Math.PI, WIDE / HIGH, 0.1, 1800);
  private turn = 0;
  private of: Ride | null = null;

  constructor() {
    this.material = new THREE.MeshBasicMaterial({ map: this.target.texture, color: '#eef2f4' });
    this.eye.layers.set(BEHIND);
  }

  /** Every other frame is enough, and every fourth on a slow computer. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, r: Ride, slow: boolean) {
    if (this.of === r && ++this.turn % (slow ? 4 : 2)) return;
    this.of = r;
    const s = r.shape;
    r.root.updateMatrixWorld();
    // at the back window, a little under the roof, looking back
    this.eye.position.set(0, s.top - 0.12, Math.max(s.cab[2], s.length / 2 - 0.9));
    r.root.localToWorld(this.eye.position);
    this.eye.rotation.set(-r.pitch - 0.035, r.body.h + Math.PI, 0, 'YXZ');
    this.eye.updateMatrixWorld();
    const shadows = renderer.shadowMap.autoUpdate;
    const before = renderer.getRenderTarget();
    const seen = r.root.visible;
    // the car itself is left out, and the sun's shadows are the last frame's
    r.root.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.eye);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = shadows;
    r.root.visible = seen;
  }
}
