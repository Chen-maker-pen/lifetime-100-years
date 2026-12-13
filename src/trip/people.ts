import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Still townsfolk and villagers, instanced: one posed figure (longyi, shirt
// with sleeves, bare forearms, sandals, a head with hair) in a standing and
// a sitting version, coloured per person. Five draw calls for any crowd.

export interface Figure { x: number; y: number; z: number; heading: number; sit?: boolean; hat?: boolean; woman?: boolean; }

const cyl = (r0: number, r1: number, y0: number, y1: number, x = 0, z = 0, seg = 10) =>
  new THREE.CylinderGeometry(r1, r0, y1 - y0, seg).translate(x, (y0 + y1) / 2, z);

/** A limb from a to b. */
function rod(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seg = 7) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function parts(sit: boolean, woman: boolean) {
  const shirt: THREE.BufferGeometry[] = [];
  const cloth: THREE.BufferGeometry[] = [];
  const skin: THREE.BufferGeometry[] = [];
  const hair: THREE.BufferGeometry[] = [];
  const hip = sit ? 0.48 : 0.9;
  // legs and longyi
  if (sit) {
    // seated on a low stool: thighs forward, shins down
    cloth.push(new THREE.CylinderGeometry(0.2, 0.22, 0.2, 12).translate(0, hip, 0));
    cloth.push(rod(v(-0.09, hip, -0.02), v(-0.1, hip + 0.02, -0.42), 0.11, 0.1));
    cloth.push(rod(v(0.09, hip, -0.02), v(0.1, hip + 0.02, -0.42), 0.11, 0.1));
    cloth.push(rod(v(-0.1, hip + 0.02, -0.42), v(-0.1, 0.08, -0.46), 0.1, 0.09));
    cloth.push(rod(v(0.1, hip + 0.02, -0.42), v(0.1, 0.08, -0.46), 0.1, 0.09));
    skin.push(new THREE.BoxGeometry(0.09, 0.05, 0.22).translate(-0.1, 0.03, -0.52), new THREE.BoxGeometry(0.09, 0.05, 0.22).translate(0.1, 0.03, -0.52));
  } else {
    // a longyi falls straight to the ankle, slightly flared
    cloth.push(cyl(0.2, woman ? 0.2 : 0.17, 0.08, hip + 0.05, 0, 0, 14));
    skin.push(new THREE.BoxGeometry(0.09, 0.05, 0.24).translate(-0.08, 0.03, -0.04), new THREE.BoxGeometry(0.09, 0.05, 0.24).translate(0.08, 0.03, -0.04));
    skin.push(cyl(0.04, 0.04, 0.03, 0.1, -0.08, 0), cyl(0.04, 0.04, 0.03, 0.1, 0.08, 0));
  }
  // torso: a fitted shirt, waist to shoulders
  const waist = hip + 0.02;
  const chest = waist + 0.5;
  shirt.push(cyl(woman ? 0.16 : 0.17, woman ? 0.17 : 0.2, waist, chest, 0, 0, 12).scale(1, 1, 0.72));
  shirt.push(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.45, 0.72).translate(0, chest, 0));
  // arms: sleeves to the elbow, then bare forearms and hands
  for (const s of [-1, 1]) {
    const sh = v(s * 0.21, chest - 0.03, 0);
    const el = sit ? v(s * 0.24, chest - 0.3, -0.12) : v(s * 0.25, chest - 0.3, 0.02);
    const wr = sit ? v(s * 0.16, chest - 0.42, -0.36) : v(s * 0.24, chest - 0.56, -0.04);
    shirt.push(rod(sh, el, 0.065, 0.055));
    skin.push(rod(el, wr, 0.045, 0.038), new THREE.SphereGeometry(0.05, 8, 6).scale(0.8, 1.2, 0.6).translate(wr.x, wr.y - 0.04, wr.z));
  }
  // neck and head; the face is a little forward of the skull
  skin.push(cyl(0.05, 0.048, chest - 0.02, chest + 0.1));
  const hy = chest + 0.21;
  skin.push(new THREE.SphereGeometry(0.105, 16, 12).scale(0.92, 1.12, 1).translate(0, hy, -0.01));
  skin.push(new THREE.SphereGeometry(0.03, 6, 5).scale(0.8, 1, 1).translate(0, hy - 0.01, -0.11)); // nose
  skin.push(new THREE.SphereGeometry(0.025, 6, 5).translate(-0.1, hy, 0), new THREE.SphereGeometry(0.025, 6, 5).translate(0.1, hy, 0)); // ears
  hair.push(new THREE.SphereGeometry(0.112, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.12, 1.04).translate(0, hy + 0.01, 0.01));
  if (woman) {
    hair.push(new THREE.SphereGeometry(0.07, 10, 8).translate(0, hy + 0.02, 0.12)); // bun
    hair.push(new THREE.SphereGeometry(0.02, 5, 4).translate(0.06, hy + 0.08, 0.1)); // flower pin
  }
  return { shirt: mergeGeometries(shirt)!, cloth: mergeGeometries(cloth)!, skin: mergeGeometries(skin)!, hair: mergeGeometries(hair)!, top: hy + 0.12 };
}

const SHIRTS = ['#f1ece0', '#e9e2d0', '#3a5a8a', '#b8463a', '#e0b84a', '#f7f7f2', '#5a7a4a', '#c97aa0', '#7a8fb0', '#d9a066', '#efe0f0'];
const LONGYIS = ['#3e4f3a', '#4a3a5a', '#5a4632', '#2f3f5a', '#6a2a3a', '#7a2a4a', '#3a5a5a', '#5e4a7a', '#8a5a2a', '#2a4a3a'];
const SKINS = ['#9a6440', '#8a5634', '#b07a50', '#7a4a2c', '#a36d45', '#c08a5e'];
const HAIRS = ['#14110e', '#1d1712', '#2a2420', '#8c8a84'];

export function makePeople(figures: Figure[]) {
  const group = new THREE.Group();
  const shirtM = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const clothM = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const skinM = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  const hairM = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const hatM = new THREE.MeshStandardMaterial({ color: '#d8c38e', roughness: 0.9, side: THREE.DoubleSide });
  const kinds = new Map<string, Figure[]>();
  for (const f of figures) {
    const key = `${f.sit ? 1 : 0}${f.woman ? 1 : 0}`;
    kinds.set(key, [...(kinds.get(key) ?? []), f]);
  }
  let seed = 4242;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  const hats: THREE.Matrix4[] = [];
  for (const [key, list] of kinds) {
    const p = parts(key[0] === '1', key[1] === '1');
    const meshes = [
      new THREE.InstancedMesh(p.shirt, shirtM, list.length), new THREE.InstancedMesh(p.cloth, clothM, list.length),
      new THREE.InstancedMesh(p.skin, skinM, list.length), new THREE.InstancedMesh(p.hair, hairM, list.length),
    ];
    list.forEach((f, i) => {
      const s = (f.woman ? 0.94 : 1) * (0.94 + rnd() * 0.1);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.heading);
      m4.compose(new THREE.Vector3(f.x, f.y, f.z), q, new THREE.Vector3(s, s, s));
      for (const m of meshes) m.setMatrixAt(i, m4);
      meshes[0].setColorAt(i, c.set(SHIRTS[Math.floor(rnd() * SHIRTS.length)]));
      meshes[1].setColorAt(i, c.set(LONGYIS[Math.floor(rnd() * LONGYIS.length)]));
      meshes[2].setColorAt(i, c.set(SKINS[Math.floor(rnd() * SKINS.length)]));
      meshes[3].setColorAt(i, c.set(HAIRS[rnd() < 0.15 ? 3 : Math.floor(rnd() * 3)]));
      if (f.hat) hats.push(new THREE.Matrix4().compose(new THREE.Vector3(f.x, f.y + p.top * s - 0.04, f.z), q, new THREE.Vector3(s, s, s)));
    });
    for (const m of meshes) { m.castShadow = true; m.receiveShadow = true; group.add(m); }
  }
  if (hats.length) {
    // the conical palm-leaf hat (ခမောက်)
    const hat = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 0.17, 18, 1, true).translate(0, 0.085, 0), hatM, hats.length);
    hats.forEach((m, i) => hat.setMatrixAt(i, m));
    hat.castShadow = true;
    group.add(hat);
  }
  return group;
}
