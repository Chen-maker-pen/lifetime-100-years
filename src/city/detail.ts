import * as THREE from 'three';

// Skips whatever is too small on screen to see. Standing in Mandalay, every
// fence post, grass tuft and window bar of Thazin across the river is still
// in front of the camera; together they cost more than the town itself.

/** Smallest angular radius worth drawing: about three pixels on a 720-line screen. */
const LEAST = 0.0042;

interface Entry { mesh: THREE.Mesh; centre: THREE.Vector3; /** Of the whole mesh. */ spread: number; /** Of one copy of it. */ size: number; /** Beyond this it never shows, whatever its size: many small things drawn as one. */ reach: number; }

export class DetailCuller {
  private list: Entry[] = [];
  private seen = new WeakSet<THREE.Object3D>();
  private wait = 0;
  private rescan = 0;
  private last = new THREE.Vector3(Infinity, 0, 0);

  constructor(private root: THREE.Object3D) {}

  private scan() {
    this.list = this.list.filter((e) => e.mesh.parent);
    const m4 = new THREE.Matrix4();
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || this.seen.has(mesh)) return;
      if ((mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) { // a person, wherever the pose has put them
        this.seen.add(mesh);
        this.list.push({ mesh, centre: new THREE.Vector3(), spread: 0, size: 0.9, reach: Infinity });
        return;
      }
      if (!mesh.frustumCulled) return;
      this.seen.add(mesh);
      const g = mesh.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      let size = g.boundingSphere!.radius;
      let sphere = g.boundingSphere!;
      const inst = mesh as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        if (!inst.count) return;
        if (!inst.boundingSphere) inst.computeBoundingSphere();
        sphere = inst.boundingSphere!;
        let k = 0;
        for (let i = 0; i < inst.count; i += Math.max(1, Math.floor(inst.count / 24))) { inst.getMatrixAt(i, m4); k = Math.max(k, m4.getMaxScaleOnAxis()); }
        size *= k;
      }
      const scale = mesh.matrixWorld.getMaxScaleOnAxis();
      this.list.push({ mesh, centre: sphere.center.clone(), spread: inst.isInstancedMesh ? sphere.radius * scale : 0, size: size * scale, reach: (mesh.userData.reach as number | undefined) ?? Infinity });
    });
  }

  /** Call every frame; it looks round a few times a second. */
  update(dt: number, eye: THREE.Vector3) {
    this.wait -= dt;
    if (this.wait > 0 && eye.distanceToSquared(this.last) < 100) return;
    this.last.copy(eye);
    this.wait = 0.4;
    if (--this.rescan < 0) { this.rescan = 12; this.scan(); } // models load late, and cars and people come and go
    const c = new THREE.Vector3();
    for (const e of this.list) {
      const d = c.copy(e.centre).applyMatrix4(e.mesh.matrixWorld).distanceTo(eye) - e.spread;
      // its own layer, so it never fights with code that sets `visible`
      if (d > 30 && e.size < d * LEAST || d - e.size > e.reach) e.mesh.layers.disable(0); else e.mesh.layers.enable(0);
    }
  }
}
