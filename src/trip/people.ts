import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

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
const SKINS = ['#a8734f', '#9a6644', '#b98560', '#8f5e3e', '#b07a55', '#c4916a'];
const HAIRS = ['#14110e', '#1d1712', '#2a2420', '#8c8a84'];

/** The Blender-made still figures (tools/blender/build_villagers.py --crowd), merged by colour slot. */
interface Baked { shirt: THREE.BufferGeometry; cloth: THREE.BufferGeometry; skin: THREE.BufferGeometry; hair: THREE.BufferGeometry; top: number }
const baked = new Map<string, Promise<Baked | null>>();
function loadBaked(sit: boolean, woman: boolean) {
  const key = `${sit ? 'sit' : 'stand'}-${woman ? 'woman' : 'man'}`;
  let p = baked.get(key);
  if (!p) {
    const base = (import.meta.env.BASE_URL ?? '/').replace(/\/?$/, '/');
    p = new GLTFLoader().loadAsync(`${base}models/crowd-${key}.glb`).then((gltf) => {
      const slots: Record<'shirt' | 'cloth' | 'skin' | 'hair', THREE.BufferGeometry[]> = { shirt: [], cloth: [], skin: [], hair: [] };
      gltf.scene.rotation.y = Math.PI; // modelled facing +z; a figure faces -z
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', m.geometry.getAttribute('position'));
        g.setAttribute('normal', m.geometry.getAttribute('normal'));
        g.setIndex(m.geometry.getIndex());
        g.applyMatrix4(m.matrixWorld);
        const n = m.name;
        (n.startsWith('Body') ? slots.skin : n.startsWith('Shirt') ? slots.shirt : n.startsWith('Longyi') ? slots.cloth : slots.hair).push(g);
      });
      const merged = {
        shirt: mergeGeometries(slots.shirt)!, cloth: mergeGeometries(slots.cloth)!,
        skin: mergeGeometries(slots.skin)!, hair: mergeGeometries(slots.hair)!,
      };
      const box = new THREE.Box3();
      for (const g of Object.values(merged)) { g.computeBoundingBox(); box.union(g.boundingBox!); }
      for (const g of Object.values(merged)) g.translate(0, -box.min.y, 0);
      return { ...merged, top: box.max.y - box.min.y };
    }).catch((e) => { console.warn('crowd model', key, e); return null; });
    baked.set(key, p);
  }
  return p;
}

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
  const hatGeo = new THREE.ConeGeometry(0.3, 0.17, 18, 1, true).translate(0, 0.085, 0);
  for (const [key, list] of kinds) {
    const sit = key[0] === '1';
    const woman = key[1] === '1';
    const p = parts(sit, woman);
    const mats = [shirtM, clothM, skinM, hairM];
    const place: THREE.Matrix4[] = [];
    const colours: THREE.Color[][] = [];
    const scales: number[] = [];
    list.forEach((f) => {
      const s = (f.woman ? 0.94 : 1) * (0.94 + rnd() * 0.1);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.heading);
      place.push(new THREE.Matrix4().compose(new THREE.Vector3(f.x, f.y, f.z), q.clone(), new THREE.Vector3(s, s, s)));
      scales.push(s);
      colours.push([
        new THREE.Color(SHIRTS[Math.floor(rnd() * SHIRTS.length)]), new THREE.Color(LONGYIS[Math.floor(rnd() * LONGYIS.length)]),
        new THREE.Color(SKINS[Math.floor(rnd() * SKINS.length)]), new THREE.Color(HAIRS[rnd() < 0.15 ? 3 : Math.floor(rnd() * 3)]),
      ]);
    });
    const hatted = list.map((f, i) => (f.hat ? i : -1)).filter((i) => i >= 0);
    let shown: THREE.InstancedMesh[] = [];
    const show = (geos: THREE.BufferGeometry[], top: number) => {
      for (const m of shown) { group.remove(m); m.dispose(); }
      shown = geos.map((g, k) => {
        const m = new THREE.InstancedMesh(g, mats[k], list.length);
        place.forEach((mx, i) => { m.setMatrixAt(i, mx); m.setColorAt(i, colours[i][k]); });
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      });
      if (hatted.length) {
        // the conical palm-leaf hat (ခမောက်)
        const hat = new THREE.InstancedMesh(hatGeo, hatM, hatted.length);
        const pos = new THREE.Vector3();
        hatted.forEach((i, n) => {
          place[i].decompose(pos, q, new THREE.Vector3());
          const s = scales[i];
          hat.setMatrixAt(n, m4.compose(pos.clone().setY(pos.y + top * s - 0.06), q, new THREE.Vector3(s, s, s)));
        });
        hat.castShadow = true;
        group.add(hat);
        shown.push(hat);
      }
    };
    show([p.shirt, p.cloth, p.skin, p.hair], p.top);
    // swap in the rigged villagers' still copies once they have loaded
    loadBaked(sit, woman).then((b) => { if (b) show([b.shirt, b.cloth, b.skin, b.hair], b.top); });
  }
  return group;
}
