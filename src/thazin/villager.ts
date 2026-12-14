import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

// The rigged villager models built in Blender from the CC0 MakeHuman body
// (tools/blender/build_villagers.py). They load in the background; every
// Avatar made before or after that is dressed in one as soon as it arrives.

export type ModelName = 'man' | 'woman' | 'elder';

const templates = new Map<ModelName, THREE.Object3D>();
const waiting = new Set<(name: ModelName, scene: THREE.Object3D) => void>();
let started = false;

export function loadVillagers() {
  if (started) return;
  started = true;
  const loader = new GLTFLoader();
  const base = (import.meta.env.BASE_URL ?? '/').replace(/\/?$/, '/');
  for (const name of ['man', 'woman', 'elder'] as ModelName[]) {
    loader.load(`${base}models/villager-${name}.glb`, (gltf) => {
      templates.set(name, gltf.scene);
      for (const f of waiting) f(name, gltf.scene);
    }, undefined, (e) => console.warn('villager model', name, e));
  }
}

/** Calls back with a fresh copy of the model, now or when it has loaded. */
export function whenVillager(name: ModelName, ready: (copy: THREE.Object3D) => void) {
  loadVillagers();
  const have = templates.get(name);
  if (have) { ready(SkeletonUtils.clone(have)); return () => {}; }
  const f = (n: ModelName, scene: THREE.Object3D) => {
    if (n !== name) return;
    waiting.delete(f);
    ready(SkeletonUtils.clone(scene));
  };
  waiting.add(f);
  return () => waiting.delete(f);
}

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _id = new THREE.Quaternion();

/** One driven bone: its body-space rest, how to turn the driver's rest onto it, and the driver. */
interface Drive {
  bone: THREE.Bone;
  driver: THREE.Object3D;
  /** Driver's body-space rest rotation, inverted. */
  driverRestInv: THREE.Quaternion;
  /** Rest-pose correction: turns the bone's rest direction onto the driver's. */
  correct: THREE.Quaternion;
  boneRest: THREE.Quaternion;
  /** For the spine: share of the driver's turn this bone takes. */
  share: number;
}

/**
 * Poses a skinned MakeHuman skeleton from the procedural Avatar's joint
 * groups (hips, knees, ankles, shoulders, elbows, wrists, waist, head): each
 * bone takes the turn its driver made from rest, after a fixed correction
 * for the different rest pose (the model stands in an A-pose).
 */
export class Retarget {
  private drives: Drive[] = [];
  private order: THREE.Bone[] = [];
  private restLocal = new Map<THREE.Bone, THREE.Quaternion>();
  private topParentQ = new Map<THREE.Bone, THREE.Quaternion>();
  private bodyQ = new Map<THREE.Bone, THREE.Quaternion>();

  constructor(
    private body: THREE.Object3D,
    model: THREE.Object3D,
    driverRest: Map<THREE.Object3D, { q: THREE.Quaternion; p: THREE.Vector3 }>,
    pairs: { bone: string; driver: THREE.Object3D; tip?: string; driverTip?: THREE.Object3D; share?: number }[],
  ) {
    body.updateMatrixWorld(true);
    const bodyInv = body.getWorldQuaternion(new THREE.Quaternion()).invert();
    const bodyInvM = new THREE.Matrix4().copy(body.matrixWorld).invert();
    const bones = new Map<string, THREE.Bone>();
    model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone); });
    // hierarchical order, parents first
    model.traverse((o) => {
      const b = o as THREE.Bone;
      if (!b.isBone) return;
      this.order.push(b);
      this.restLocal.set(b, b.quaternion.clone());
      if (!(b.parent as THREE.Bone)?.isBone) this.topParentQ.set(b, bodyInv.clone().multiply(b.parent!.getWorldQuaternion(new THREE.Quaternion())));
    });
    const bodyPos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(bodyInvM);
    const bodyRot = (o: THREE.Object3D) => bodyInv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
    for (const p of pairs) {
      const bone = bones.get(p.bone);
      const rest = driverRest.get(p.driver);
      if (!bone || !rest) continue;
      const correct = new THREE.Quaternion();
      const tip = p.tip ? bones.get(p.tip) : undefined;
      const dTip = p.driverTip ? driverRest.get(p.driverTip) : undefined;
      if (tip && dTip) {
        const from = bodyPos(tip).sub(bodyPos(bone)).normalize();
        const to = dTip.p.clone().sub(rest.p).normalize();
        correct.setFromUnitVectors(from, to);
      } else {
        // a hand or foot turns with the limb it hangs from
        for (let up = bone.parent; up; up = up.parent) {
          const d = this.drives.find((x) => x.bone === up);
          if (d) { correct.copy(d.correct); break; }
        }
      }
      this.drives.push({ bone, driver: p.driver, driverRestInv: rest.q.clone().invert(), correct, boneRest: bodyRot(bone), share: p.share ?? 1 });
    }
  }

  /** Poses the bones; call after the driver has moved this frame. */
  sync() {
    const bodyInv = this.body.getWorldQuaternion(_q2).invert().clone();
    const want = new Map<THREE.Bone, THREE.Quaternion>();
    for (const d of this.drives) {
      d.driver.getWorldQuaternion(_q);
      const turn = bodyInv.clone().multiply(_q).multiply(d.driverRestInv);
      if (d.share !== 1) turn.slerpQuaternions(_id, turn, d.share);
      want.set(d.bone, turn.multiply(d.correct).multiply(d.boneRest));
    }
    this.bodyQ.clear();
    for (const b of this.order) {
      const parent = b.parent as THREE.Bone;
      const parentQ = parent?.isBone ? this.bodyQ.get(parent)! : this.topParentQ.get(b)!;
      const w = want.get(b);
      if (w) b.quaternion.copy(parentQ).invert().multiply(w);
      else b.quaternion.copy(this.restLocal.get(b)!);
      this.bodyQ.set(b, parentQ.clone().multiply(b.quaternion));
    }
  }
}
