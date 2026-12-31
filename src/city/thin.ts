import * as THREE from 'three';

const made = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** Whether the simpler shape is there already. */
export const thinned = (full: THREE.BufferGeometry) => made.has(full);

/**
 * The same shape with far fewer triangles, for seeing from a distance: points
 * that fall in one small box (`cell`, as a share of the shape's height) become
 * one point. The points themselves are shared with the full shape, so it takes
 * hardly any memory, and bones and clothes go on fitting.
 */
export function thin(full: THREE.BufferGeometry, cell: number) {
  const have = made.get(full);
  if (have) return have;
  const { position, uv } = full.attributes;
  const index = full.index;
  let low = full;
  if (index) {
    if (!full.boundingBox) full.computeBoundingBox();
    const box = full.boundingBox!;
    const step = (box.max.y - box.min.y) * cell;
    const first = new Map<string, number>();
    const to = new Uint32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      // the seams of the picture on it stay where they are
      const key = `${Math.round(position.getX(i) / step)},${Math.round(position.getY(i) / step)},${Math.round(position.getZ(i) / step)}${uv ? `,${Math.round(uv.getX(i) * 6)},${Math.round(uv.getY(i) * 6)}` : ''}`;
      const at = first.get(key);
      if (at === undefined) first.set(key, i);
      to[i] = at ?? i;
    }
    const keep: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = to[index.getX(i)], b = to[index.getX(i + 1)], c = to[index.getX(i + 2)];
      if (a !== b && b !== c && a !== c) keep.push(a, b, c);
    }
    if (keep.length < index.count * 0.7) {
      low = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(full.attributes)) low.setAttribute(name, attribute);
      low.setIndex(keep);
      low.boundingBox = box;
      low.boundingSphere = full.boundingSphere;
    }
  }
  made.set(full, low);
  made.set(low, low);
  return low;
}
