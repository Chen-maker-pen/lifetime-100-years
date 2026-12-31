import * as THREE from 'three';

/**
 * Most of the fourteen thousand things in the world never move, yet three.js
 * works out the place of every one again for every picture. This makes it
 * remember where a thing stood, and do the sums only when that has changed,
 * or when it hangs from something else than before.
 */
export function rememberPlaces() {
  type Kept = THREE.Object3D & { keptAt?: number[]; keptBy?: THREE.Object3D | null };
  const work = THREE.Object3D.prototype.updateMatrix;
  THREE.Object3D.prototype.updateMatrix = function (this: Kept) {
    const { position: p, quaternion: q, scale: s } = this;
    const k = this.keptAt;
    if (!k) this.keptAt = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z];
    else {
      if (k[0] === p.x && k[2] === p.z && k[1] === p.y && k[4] === q.y && k[6] === q.w && k[3] === q.x && k[5] === q.z
        && k[7] === s.x && k[8] === s.y && k[9] === s.z && this.keptBy === this.parent) return;
      k[0] = p.x; k[1] = p.y; k[2] = p.z; k[3] = q.x; k[4] = q.y; k[5] = q.z; k[6] = q.w; k[7] = s.x; k[8] = s.y; k[9] = s.z;
    }
    this.keptBy = this.parent;
    work.call(this);
  };
  const spread = THREE.Object3D.prototype.updateMatrixWorld;
  THREE.Object3D.prototype.updateMatrixWorld = function (force?: boolean) {
    if (placing && !this.visible) { if (force) this.matrixWorldNeedsUpdate = true; return; }
    spread.call(this, force);
  };
}

let placing = false;

/** Puts everything that shows in its place for this frame's picture. What is hidden waits until it is shown. */
export function placeAll(scene: THREE.Scene) {
  scene.matrixWorldAutoUpdate = true;
  placing = true;
  scene.updateMatrixWorld();
  placing = false;
  // both the water's picture and the screen's use these; three.js need not do it again
  scene.matrixWorldAutoUpdate = false;
}
