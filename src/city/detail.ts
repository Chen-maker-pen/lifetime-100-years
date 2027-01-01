import * as THREE from 'three';
import { thin, thinned } from './thin';

// Skips whatever is too small on screen to see. Standing in Mandalay, every
// fence post, grass tuft and window bar of Thazin across the river is still
// in front of the camera; together they cost more than the town itself.

/** People further off than this are drawn from their simpler shape. */
const PERSON = 13;

/** Smallest angular radius worth drawing: about three pixels on a 720-line screen. */
const LEAST = 0.0042;

/** What a car's mirrors show has this layer: they are small, so far less is worth drawing in them. */
export const BEHIND = 3;
const LEAST_BEHIND = 0.014;
const REACH_BEHIND = 320;

interface Entry { mesh: THREE.Mesh; centre: THREE.Vector3; /** Of the whole mesh. */ spread: number; /** Of one copy of it. */ size: number; /** Beyond this it never shows, whatever its size: many small things drawn as one. */ reach: number; /** Nearer than this something finer stands in its place. */ from: number; /** A person's full shape. */ full?: THREE.BufferGeometry; }

export class DetailCuller {
  private list: Entry[] = [];
  private seen = new WeakSet<THREE.Object3D>();
  private wait = 0;
  private rescan = 0;
  private last = new THREE.Vector3(Infinity, 0, 0);

  /** Above 1 on a slow computer: more of the small things in the distance are left out. */
  strict = 1;

  /** What the Graphics menu asks for (src/trip/quality.ts). */
  quality = { strict: 1, edge: Infinity, tall: 0, person: PERSON };

  /**
   * Something fast is going on in the streets here. Houses hide nearly all of what is beyond the
   * next few streets, so it is left out, save for what is tall; from a roof more of it is kept.
   */
  lite = false;
  private was = false;

  constructor(private root: THREE.Object3D) {}

  private scan() {
    this.list = this.list.filter((e) => e.mesh.parent);
    const m4 = new THREE.Matrix4();
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (this.seen.has(o)) return;
      if (!mesh.isMesh || !mesh.frustumCulled) o.layers.enable(BEHIND); // lights and the sky
      if (!mesh.isMesh) return;
      if ((mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) { // a person, wherever the pose has put them
        this.seen.add(mesh);
        this.list.push({ mesh, centre: new THREE.Vector3(), spread: 0, size: 0.9, reach: Infinity, from: 0, full: mesh.geometry });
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
      this.list.push({ mesh, centre: sphere.center.clone(), spread: inst.isInstancedMesh ? sphere.radius * scale : 0, size: size * scale, reach: (mesh.userData.reach as number | undefined) ?? Infinity, from: (mesh.userData.from as number | undefined) ?? 0 });
    });
  }

  /** Call every frame; it looks round a few times a second. */
  update(dt: number, eye: THREE.Vector3) {
    this.wait -= dt;
    const begins = this.lite && !this.was;
    if (this.lite !== this.was) { this.was = this.lite; this.wait = 0; }
    if (this.wait > 0 && eye.distanceToSquared(this.last) < 100) return;
    this.last.copy(eye);
    this.wait = 0.4;
    if (--this.rescan < 0) { this.rescan = 12; this.scan(); } // models load late, and cars and people come and go
    const c = new THREE.Vector3();
    let cut = false;
    const q = this.quality, strict = Math.max(this.lite ? 2.6 : 1, this.strict, q.strict), up = eye.y > 7;
    const edge = this.lite ? (up ? 330 : 150) : up ? q.edge * 1.5 : q.edge, tall = !this.lite ? q.tall : up ? 9 : 30, person = Math.min(this.lite ? 7 : PERSON, q.person);
    for (const e of this.list) {
      const d = c.copy(e.centre).applyMatrix4(e.mesh.matrixWorld).distanceTo(eye) - e.spread;
      // its own layer, so it never fights with code that sets `visible`
      if (d > 30 && e.size < d * LEAST * strict || d > edge && e.size < tall || d - e.size > e.reach || e.from > 0 && d - e.size < e.from) e.mesh.layers.disable(0); else e.mesh.layers.enable(0);
      if (e.mesh.layers.isEnabled(0) && d < REACH_BEHIND && e.size > d * LEAST_BEHIND) e.mesh.layers.enable(BEHIND); else e.mesh.layers.disable(BEHIND);
      if (e.full) {
        const far = d > person;
        // cut one new shape at a time, so that a crowd coming into view does not make a hitch
        if (far && !thinned(e.full)) { if (cut && !begins) continue; cut = true; } // all of them behind the fade, before something fast
        e.mesh.geometry = far ? thin(e.full, 1 / 75) : e.full;
      }
    }
  }
}
