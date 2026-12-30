import * as THREE from 'three';
import { leafy } from '../sky/foliage';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// The Blender-made trees (tools/blender/build_trees.py): two spreading
// broadleaf shapes and the toddy palm of the dry zone. Each loads as a wood
// mesh and a leaf-card mesh, scaled to one metre tall so a tree is placed
// with one matrix whose scale is its height.

export type TreeKind = 'rain' | 'tamarind' | 'toddy';
export interface TreeModel { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry; woodMat: THREE.Material; leafMat: THREE.Material }

/** Leaf cards lit like one soft ball, from both faces, so no card turns black. */
function foliage(src: THREE.BufferGeometry) {
  const g = src.clone();
  g.computeBoundingBox();
  const box = g.boundingBox!;
  const c = box.getCenter(new THREE.Vector3());
  c.y -= (box.max.y - box.min.y) * 0.35;
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(c).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  // the back of every card, wound the other way, so it can stay single-sided
  const idx = g.getIndex()!;
  const both: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), d = idx.getX(i + 2);
    both.push(a, b, d, a, d, b);
  }
  g.setIndex(both);
  return g;
}

const cache = new Map<TreeKind, Promise<TreeModel | null>>();

export function loadTree(kind: TreeKind) {
  let p = cache.get(kind);
  if (!p) {
    const base = (import.meta.env.BASE_URL ?? '/').replace(/\/?$/, '/');
    p = new GLTFLoader().loadAsync(`${base}models/tree-${kind}.glb`).then((gltf) => {
      let wood: THREE.Mesh | undefined;
      let leaves: THREE.Mesh | undefined;
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (m.name.startsWith('Wood')) wood = m;
        else leaves = m;
      });
      if (!wood || !leaves) return null;
      const w = wood.geometry.clone().applyMatrix4(wood.matrixWorld);
      const l = foliage(leaves.geometry.clone().applyMatrix4(leaves.matrixWorld));
      const box = new THREE.Box3();
      for (const g of [w, l]) { g.computeBoundingBox(); box.union(g.boundingBox!); }
      const h = box.max.y;
      for (const g of [w, l]) g.scale(1 / h, 1 / h, 1 / h);
      const leafMat = (leaves.material as THREE.MeshStandardMaterial).clone();
      leafMat.alphaTest = 0.5;
      leafMat.transparent = false;
      leafMat.side = THREE.FrontSide;
      leafMat.roughness = 0.9;
      leafy(leafMat);
      const woodMat = (wood.material as THREE.MeshStandardMaterial).clone();
      woodMat.roughness = 0.95;
      return { wood: w, leaves: l, woodMat, leafMat };
    }).catch((e) => { console.warn('tree model', kind, e); return null; });
    cache.set(kind, p);
  }
  return p;
}

/**
 * Sorts copies into squares of the map, a mesh each, so the ones behind the
 * camera or outside the shadow box are never drawn. One mesh for a whole
 * map's trees cannot be skipped, and costs over a million triangles, twice.
 */
export function bySquare(mesh: THREE.InstancedMesh, cell = 110) {
  const squares = new Map<string, number[]>();
  const m = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    const key = `${Math.floor(m.elements[12] / cell)},${Math.floor(m.elements[14] / cell)}`;
    const list = squares.get(key);
    if (list) list.push(i); else squares.set(key, [i]);
  }
  const c = new THREE.Color();
  return [...squares.values()].map((list) => {
    const part = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
    list.forEach((i, k) => {
      mesh.getMatrixAt(i, m);
      part.setMatrixAt(k, m);
      if (mesh.instanceColor) { mesh.getColorAt(i, c); part.setColorAt(k, c); }
    });
    part.castShadow = mesh.castShadow;
    part.receiveShadow = mesh.receiveShadow;
    return part;
  });
}

/**
 * Instanced trees of one kind. Matrices carry position, turn and height
 * (and may stretch the width); the meshes appear once the model has loaded.
 */
export function plantTrees(scene: THREE.Object3D, kind: TreeKind, matrices: THREE.Matrix4[], tint?: THREE.Color[]) {
  if (!matrices.length) return;
  loadTree(kind).then((m) => {
    if (!m) return;
    const wood = new THREE.InstancedMesh(m.wood, m.woodMat, matrices.length);
    const leaves = new THREE.InstancedMesh(m.leaves, m.leafMat, matrices.length);
    matrices.forEach((mx, i) => {
      wood.setMatrixAt(i, mx);
      leaves.setMatrixAt(i, mx);
      if (tint) leaves.setColorAt(i, tint[i]);
    });
    for (const x of [wood, leaves]) { x.castShadow = true; x.receiveShadow = true; 
      for (const part of bySquare(x)) {
        // the newer town's trees are lost in the haze long before the old town's hills would miss them
        if (part.instanceMatrix.array[12] > 360) part.userData.reach = 480;
        scene.add(part);
      }
      x.dispose();
    }
  });
}
