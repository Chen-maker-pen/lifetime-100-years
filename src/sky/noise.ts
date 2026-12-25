import * as THREE from 'three';

/** A tile of random values. Reading it between texels gives smooth noise for one texture fetch instead of a page of arithmetic per pixel. */
export const noiseMap = { value: make() };

function make() {
  const n = 128;
  const data = new Uint8Array(n * n);
  let s = 90210;
  for (let i = 0; i < data.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; data[i] = s >>> 24; }
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** `gNoise(p)`: 0 to 1, one bump per unit, repeating every 128. */
export const NOISE_GLSL = /* glsl */`
uniform sampler2D gNoiseMap;
float gNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = p - i;
  return textureLod(gNoiseMap, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 128.0, 0.0).r;
}`;
