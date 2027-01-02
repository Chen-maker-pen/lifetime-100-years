import * as THREE from 'three';
import { Painted } from './herd';
import { bareMaterial } from '../../sky/bare';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Procedural models for chapter 2: a pair of zebu bullocks, the two-wheeled
// Myanmar bullock cart (လှည်း) and the wooden plough (ထွန်တုံး). Every model
// faces -z, like the character, and stands on y = 0 at its origin.

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A rod between two points, for frames and legs. */
function rod(material: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, sides = 8) {
  const length = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, length, sides);
  const m = new THREE.Mesh(g, material);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true;
  return m;
}

function box(material: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Joins the still parts of each moving group into one mesh per material: the same animal in far fewer draws. */
export function fuse(root: THREE.Object3D, keep: THREE.Object3D[]) {
  const groups: THREE.Object3D[] = [];
  root.traverse((o) => { if (!(o as THREE.Mesh).isMesh) groups.push(o); });
  for (const group of groups) {
    const byMaterial = new Map<THREE.Material, THREE.Mesh[]>();
    for (const o of group.children) {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.children.length || keep.includes(mesh)) continue;
      const m = mesh.material as THREE.Material;
      byMaterial.set(m, [...(byMaterial.get(m) ?? []), mesh]);
    }
    for (const [material, meshes] of byMaterial) {
      if (meshes.length < 2) continue;
      const parts = meshes.map((m) => { m.updateMatrix(); return m.geometry.applyMatrix4(m.matrix); });
      const joined = new THREE.Mesh(mergeGeometries(parts), material);
      group.remove(...meshes);
      parts.forEach((g) => g.dispose());
      group.add(joined);
    }
  }
}

/** An ox for the yoke: the painted cow of herd.ts without her udder, in a shade of its own. */
export class Ox {
  private readonly body: Painted;
  readonly root: THREE.Group;
  /** Lies along the neck with −z towards the head. */
  readonly neck: THREE.Group;
  /** World point of the bell, for the sound. */
  readonly bellWorld = new THREE.Vector3();

  constructor(tint = '#ffffff') {
    // stood so that the yoke lies before the hump
    this.body = new Painted('cow', { tint, ahead: 0.3, milk: false });
    this.root = this.body.root;
    this.neck = this.body.collar;
  }
  /** speed in m/s; grazing lowers the head to the grass and chews. `run` from 0 to 1 is how far a walk has become a gallop. */
  update(dt: number, speed: number, grazing: boolean, run = 0) {
    this.body.update(dt, speed, grazing, false, run);
    this.body.throat(this.bellWorld);
  }
  /** World position of the muzzle, where a lead rope ties on. */
  nose(target: THREE.Vector3) { return this.body.nose(target); }
}

/** The two-wheeled bullock cart with its yoke, seat board and cargo. */
export class Cart {
  readonly root = new THREE.Group();
  private wheels: THREE.Group[] = [];
  readonly yoke = new THREE.Group();
  private prop: THREE.Mesh;
  readonly ploughSlot = new THREE.Group();
  private sacks: THREE.Mesh[] = [];
  private riceBags: THREE.Mesh[] = [];
  private roll = 0;

  constructor(materials: { wood: THREE.Material; darkWood: THREE.Material; bamboo: THREE.Material }) {
    const { wood, darkWood, bamboo } = materials;
    const iron = bareMaterial({ color: '#3c3a36', roughness: 0.6, metalness: 0.4 });
    const r = this.root;
    const axleY = 0.72;
    for (const side of [-1, 1]) {
      const wheel = new THREE.Group();
      wheel.position.set(0.86 * side, axleY, 0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 6, 30), darkWood);
      rim.rotation.y = Math.PI / 2;
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.022, 5, 30), iron);
      tyre.rotation.y = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.26, 10), darkWood);
      hub.rotation.z = Math.PI / 2;
      wheel.add(rim, tyre, hub);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        const spoke = rod(wood, v3(0, 0, 0), v3(0, Math.cos(a) * 0.66, Math.sin(a) * 0.66), 0.024, 0.018, 5);
        wheel.add(spoke);
      }
      r.add(wheel);
      this.wheels.push(wheel);
    }
    r.add(rod(darkWood, v3(-0.98, axleY, 0), v3(0.98, axleY, 0), 0.05, 0.05, 8));
    // bed: side beams, cross bars and planks, a little forward of the axle
    const bedY = 0.98;
    for (const side of [-1, 1]) r.add(box(darkWood, 0.09, 0.1, 2.5, 0.52 * side, bedY - 0.06, -0.15));
    for (let z = -1.35; z <= 1.05; z += 0.4) r.add(box(darkWood, 1.12, 0.06, 0.07, 0, bedY - 0.1, z));
    for (let x = -0.45; x <= 0.46; x += 0.15) r.add(box(wood, 0.14, 0.035, 2.45, x, bedY, -0.15));
    // bamboo stakes and side rails
    for (const side of [-1, 1]) {
      for (let z = -1.3; z <= 1.0; z += 0.46) r.add(rod(bamboo, v3(0.52 * side, bedY, z), v3(0.56 * side, bedY + 0.48, z), 0.022, 0.02, 6));
      r.add(rod(bamboo, v3(0.56 * side, bedY + 0.44, -1.35), v3(0.56 * side, bedY + 0.44, 1.05), 0.025, 0.025, 6));
    }
    // two shafts converging on the yoke
    const yokeZ = -3.5;
    const yokeY = 1.18;
    for (const side of [-1, 1]) r.add(rod(darkWood, v3(0.42 * side, bedY - 0.05, 1.0), v3(0.06 * side, yokeY - 0.06, yokeZ + 0.05), 0.045, 0.035, 7));
    this.yoke.position.set(0, yokeY, yokeZ);
    this.yoke.add(rod(wood, v3(-0.85, 0, 0), v3(0.85, 0, 0), 0.05, 0.05, 8));
    for (const x of [-0.72, -0.28, 0.28, 0.72]) this.yoke.add(rod(darkWood, v3(x, 0.04, 0), v3(x, -0.34, 0), 0.018, 0.018, 5));
    r.add(this.yoke);
    // a forked prop stick holds the shafts up when the oxen are out
    this.prop = rod(bamboo, v3(0, 0, yokeZ + 0.4), v3(0, yokeY - 0.08, yokeZ + 0.35), 0.03, 0.03, 6);
    r.add(this.prop);

    // cargo: the plough lies lengthwise; sacks of paddy and white rice bags
    this.ploughSlot.position.set(0.18, bedY + 0.06, -0.1);
    r.add(this.ploughSlot);
    const sackMaterial = bareMaterial({ color: '#cbb98f', roughness: 0.95 });
    const riceMaterial = bareMaterial({ color: '#f1ede2', roughness: 0.9 });
    const sackGeometry = new THREE.CapsuleGeometry(0.22, 0.36, 4, 10).scale(1, 0.72, 1);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(sackGeometry, sackMaterial);
      s.rotation.x = Math.PI / 2;
      s.position.set(i % 2 ? 0.25 : -0.25, bedY + 0.17 + Math.floor(i / 2) * 0.28, 0.55 - (i % 2) * 0.05);
      s.castShadow = true;
      s.visible = false;
      this.sacks.push(s);
      const b = new THREE.Mesh(sackGeometry, riceMaterial);
      b.rotation.x = Math.PI / 2;
      b.position.set(i % 2 ? 0.25 : -0.25, bedY + 0.17 + Math.floor(i / 2) * 0.28, -0.55);
      b.castShadow = true;
      b.visible = false;
      this.riceBags.push(b);
      r.add(s, b);
    }
    r.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }

  /** distance rolled this frame turns the wheels; the prop shows when unhitched. */
  update(rolled: number, hitched: boolean, sacks: number, riceBags: number) {
    this.roll += rolled / 0.7;
    for (const w of this.wheels) w.rotation.x = -this.roll;
    this.prop.visible = !hitched;
    this.sacks.forEach((s, i) => { s.visible = i < sacks; });
    this.riceBags.forEach((s, i) => { s.visible = i < riceBags; });
  }
}

export const CART = {
  /** Local points, metres along -z (forward) from the axle. */
  yoke: 3.5,
  seat: { z: -1.2, y: 0.98 },
  rear: 1.3,
  /** Where oxen stand, from the axle. */
  oxen: 2.75,
  front: -1.5,
};

export const PLOUGH = {
  /** From the plough origin (sole) forward to the yoke. */
  yoke: 2.55,
  /** From the plough origin back to the person holding the handle. */
  grip: 1.07,
  /** From the plough origin forward to where the oxen stand. */
  oxen: 1.8,
};

/** Wooden plough: sole with an iron share, a curved handle and a long beam. */
export function makePlough(materials: { wood: THREE.Material; darkWood: THREE.Material }) {
  const { wood, darkWood } = materials;
  const iron = bareMaterial({ color: '#57534c', roughness: 0.4, metalness: 0.6 });
  const g = new THREE.Group();
  g.add(box(darkWood, 0.09, 0.08, 0.62, 0, 0.05, 0.02));
  const share = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), iron);
  share.rotation.x = -Math.PI / 2 - 0.15;
  share.position.set(0, 0.05, -0.36);
  g.add(share);
  g.add(rod(darkWood, v3(0, 0.08, 0.05), v3(0, 0.48, 0.12), 0.04, 0.035, 7));
  // handle: up and back to hip height, a short cross grip at the top
  g.add(rod(wood, v3(0, 0.08, 0.28), v3(0, 0.9, 0.62), 0.035, 0.03, 7));
  g.add(rod(wood, v3(-0.12, 0.9, 0.62), v3(0.12, 0.9, 0.62), 0.022, 0.022, 6));
  // beam: from the stilt up and forward to the yoke
  g.add(rod(wood, v3(0, 0.42, 0.1), v3(0, 1.12, -PLOUGH.yoke), 0.04, 0.032, 7));
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

/** Yoke bar used across the oxen when they pull the plough. */
export function makeYoke(material: THREE.Material) {
  const g = new THREE.Group();
  g.add(rod(material, v3(-0.75, 0, 0), v3(0.75, 0, 0), 0.05, 0.05, 8));
  for (const x of [-0.65, -0.32, 0.32, 0.65]) g.add(rod(material, v3(x, 0.04, 0), v3(x, -0.32, 0), 0.016, 0.016, 5));
  return g;
}
