import * as THREE from 'three';
import { bare, bareMaterial } from '../sky/bare';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DENIM, FAIR, SKIN_MID, WEAVE_MID } from '../thazin/avatar';
import { modelLoader } from '../thazin/villager';

// Still townsfolk and villagers, instanced: one posed figure (trousers, shirt
// with sleeves, bare forearms, boots, a big head with hair) in a standing and
// a sitting version, coloured per person. A handful of draw calls for any crowd.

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

export function parts(sit: boolean, woman: boolean) {
  const shirt: THREE.BufferGeometry[] = [];
  const cloth: THREE.BufferGeometry[] = [];
  const skin: THREE.BufferGeometry[] = [];
  const hair: THREE.BufferGeometry[] = [];
  const hip = sit ? 0.5 : 0.575;
  // trousers and boots
  for (const x of [-1, 1]) {
    const foot = sit ? v(x * 0.1, hip - 0.43, -0.28) : v(x * 0.1, 0.05, -0.03), knee = sit ? v(x * 0.095, hip + 0.02, -0.25) : v(x * 0.095, 0.33, -0.01);
    cloth.push(rod(v(x * 0.088, hip, 0), knee, 0.09, 0.08), rod(knee, v(foot.x, foot.y + 0.09, foot.z + 0.03), 0.08, 0.078));
    skin.push(new THREE.SphereGeometry(0.06, 9, 6).scale(1, 0.9, 1.8).translate(foot.x, foot.y, foot.z));
  }
  cloth.push(new THREE.SphereGeometry(0.15, 12, 8).scale(1, 0.8, 0.8).translate(0, hip + 0.05, 0));
  // a round shirt, sleeves to the elbow, then bare forearms and hands
  const chest = hip + 0.4;
  shirt.push(new THREE.SphereGeometry(0.16, 12, 9).scale(woman ? 0.9 : 1, 1.55, 0.78).translate(0, hip + 0.23, 0));
  for (const s of [-1, 1]) {
    const sh = v(s * 0.15, chest - 0.03, 0), el = sit ? v(s * 0.17, chest - 0.17, -0.1) : v(s * 0.2, chest - 0.2, 0), wr = sit ? v(s * 0.16, chest - 0.18, -0.26) : v(s * 0.21, chest - 0.36, -0.03);
    shirt.push(rod(sh, el, 0.066, 0.062));
    skin.push(rod(el, wr, 0.044, 0.034), new THREE.SphereGeometry(0.045, 8, 6).scale(0.8, 1.2, 1).translate(wr.x, wr.y - 0.04, wr.z));
  }
  // the head, with its nose and ears
  skin.push(cyl(0.07, 0.07, chest - 0.02, chest + 0.14));
  const hy = chest + 0.35;
  skin.push(new THREE.SphereGeometry(0.22, 16, 12).scale(1, 1.02, 0.95).translate(0, hy, 0));
  skin.push(new THREE.SphereGeometry(0.04, 7, 6).translate(0, hy - 0.06, -0.22));
  for (const s of [-1, 1]) skin.push(new THREE.SphereGeometry(0.055, 7, 6).scale(0.5, 1.2, 1).translate(s * 0.23, hy - 0.04, 0));
  hair.push(new THREE.SphereGeometry(0.236, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(0.35).translate(0, hy + 0.01, 0.01));
  if (woman) hair.push(new THREE.SphereGeometry(0.08, 10, 8).translate(0, hy + 0.2, 0.14)); // bun
  return { shirt: mergeGeometries(shirt)!, cloth: mergeGeometries(cloth)!, skin: mergeGeometries(skin)!, hair: mergeGeometries(hair)!, top: hy + 0.16 };
}

export const SHIRTS = ['#f1ece0', '#e9e2d0', '#3a5a8a', '#b8463a', '#e0b84a', '#f7f7f2', '#5a7a4a', '#c97aa0', '#7a8fb0', '#d9a066', '#efe0f0'];
export const LONGYIS = ['#3e4f3a', '#4a3a5a', '#5a4632', '#2f3f5a', '#6a2a3a', '#7a2a4a', '#3a5a5a', '#5e4a7a', '#8a5a2a', '#2a4a3a'];
export const SKINS = ['#a8734f', '#9a6644', '#b98560', '#8f5e3e', '#b07a55', '#c4916a'];
export const HAIRS = ['#14110e', '#1d1712', '#2a2420', '#8c8a84'];

/**
 * The Blender-made still figures (tools/blender/build_players.py --crowd):
 * the villagers' own bodies and clothes, posed, with fewer triangles. Each has
 * two different men or women to draw from.
 */
export type Slot = 'shirt' | 'cloth' | 'skin' | 'hair' | 'eyes' | 'feet' | 'hat';
export interface Baked { slots: Partial<Record<Slot, { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }>> }
const PEOPLE = { man: ['man', 'farmer'], woman: ['woman', 'auntie'] } as const;
const SLOTS: [string, Slot][] = [['Body', 'skin'], ['Shirt', 'shirt'], ['Longyi', 'cloth'], ['Hair', 'hair'], ['Eyes', 'eyes'], ['Boots', 'feet'], ['Hat', 'hat']];
const baked = new Map<string, Promise<Baked | null>>();

/** Packed (quantized) attributes as plain floats, so that they can be moved about. */
export function floats(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return new THREE.BufferAttribute(out, a.itemSize);
}

export function loadBaked(key: string) {
  let p = baked.get(key);
  if (!p) {
    const base = (import.meta.env.BASE_URL ?? '/').replace(/\/?$/, '/');
    p = modelLoader().loadAsync(`${base}models/crowd-${key}.glb`).then((gltf) => {
      const slots: Baked['slots'] = {};
      gltf.scene.rotation.y = Math.PI; // modelled facing +z; a figure faces -z
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        const slot = SLOTS.find(([n]) => m.name.startsWith(n))?.[1];
        if (!m.isMesh || !slot) return;
        const g = new THREE.BufferGeometry();
        for (const name of ['position', 'normal', 'uv', 'color']) {
          const at = m.geometry.getAttribute(name);
          if (at) g.setAttribute(name, floats(at));
        }
        g.setIndex(m.geometry.getIndex());
        g.applyMatrix4(m.matrixWorld);
        const material = m.material as THREE.MeshStandardMaterial;
        if (material.side === THREE.DoubleSide) material.shadowSide = THREE.BackSide;
        if (slot === 'skin') material.color.setScalar(FAIR / SKIN_MID);
        if (slot === 'cloth') material.color.setScalar(DENIM / WEAVE_MID);
        // the alpha of the colours says what is arm (src/living/crowd.ts), not what shows through
        material.transparent = false;
        material.depthWrite = true;
        slots[slot] = { geometry: g, material: bare(material) };
      });
      return { slots };
    }).catch((e) => { console.warn('crowd model', key, e); return null; });
    baked.set(key, p);
  }
  return p;
}

export function makePeople(figures: Figure[]) {
  const group = new THREE.Group();
  const plain = {
    shirt: bareMaterial({ roughness: 0.85 }),
    cloth: bareMaterial({ roughness: 0.8 }),
    skin: bareMaterial({ roughness: 0.55 }),
    hair: bareMaterial({ roughness: 0.6 }),
    hat: bareMaterial({ color: '#d8c38e', roughness: 0.9, side: THREE.DoubleSide }),
  };
  let seed = 4242;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
  const kinds = new Map<string, Figure[]>();
  for (const f of figures) {
    const key = `${f.sit ? 'sit' : 'stand'}-${pick(PEOPLE[f.woman ? 'woman' : 'man'])}`;
    kinds.set(key, [...(kinds.get(key) ?? []), f]);
  }
  for (const [key, list] of kinds) {
    const everyone = list.map((f) => {
      const s = 0.96 + rnd() * 0.08;
      return {
        hat: !!f.hat,
        place: new THREE.Matrix4().compose(new THREE.Vector3(f.x, f.y, f.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.heading), new THREE.Vector3(s, s, s)),
        colour: {
          shirt: new THREE.Color(pick(SHIRTS)), cloth: new THREE.Color(pick(LONGYIS)), skin: new THREE.Color(pick(SKINS)),
          hair: new THREE.Color(rnd() < 0.15 ? HAIRS[3] : pick(HAIRS.slice(0, 3))),
        } as Partial<Record<Slot, THREE.Color>>,
      };
    });
    let shown: THREE.InstancedMesh[] = [];
    const show = (slots: Partial<Record<Slot, { geometry: THREE.BufferGeometry; material: THREE.Material }>>, tintHair: boolean) => {
      for (const m of shown) { group.remove(m); m.dispose(); }
      shown = [];
      for (const [slot, { geometry, material }] of Object.entries(slots) as [Slot, { geometry: THREE.BufferGeometry; material: THREE.Material }][]) {
        const who = slot === 'hat' ? everyone.filter((p) => p.hat) : everyone;
        if (!who.length) continue;
        const m = new THREE.InstancedMesh(geometry, material, who.length);
        who.forEach((p, i) => {
          m.setMatrixAt(i, p.place);
          const c = p.colour[slot];
          if (c && (slot !== 'hair' || tintHair)) m.setColorAt(i, c);
        });
        m.castShadow = slot !== 'eyes';
        m.receiveShadow = true;
        group.add(m);
        shown.push(m);
      }
    };
    // simple figures until the villagers' still copies have loaded
    const p = parts(key.startsWith('sit'), PEOPLE.woman.some((n) => key.endsWith(n)));
    show({
      shirt: { geometry: p.shirt, material: plain.shirt }, cloth: { geometry: p.cloth, material: plain.cloth },
      skin: { geometry: p.skin, material: plain.skin }, hair: { geometry: p.hair, material: plain.hair },
      hat: { geometry: new THREE.ConeGeometry(0.34, 0.17, 18, 1, true).translate(0, p.top + 0.025, 0), material: plain.hat },
    }, true);
    loadBaked(key).then((b) => { if (b) show(b.slots, false); });
  }
  return group;
}
