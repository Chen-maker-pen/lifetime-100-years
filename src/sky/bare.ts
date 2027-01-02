import * as THREE from 'three';

// Snow settles on every material by itself (seasons.ts). `bare` is for what it
// must not lie on: water, people, and vehicles, whose seats would turn white.

type Defines = { defines?: Record<string, string> };
/** A switch for seasons.ts. three.js drops these when a material is cloned. */
export function mark<T extends THREE.Material>(m: T, name: 'NO_SNOW' | 'LEAFY' | 'SNOW_THIN' | 'SNOW_WORKED', value = ''): T {
  const d = m as Defines;
  d.defines = { ...d.defines, [name]: value };
  return m;
}
export const marked = (m: THREE.Material, name: 'NO_SNOW' | 'LEAFY') => name in ((m as Defines).defines ?? {});

export const bare = <T extends THREE.MeshStandardMaterial>(m: T): T => mark(m, 'NO_SNOW');
export const bareMaterial = (p?: THREE.MeshStandardMaterialParameters) => bare(new THREE.MeshStandardMaterial(p));
