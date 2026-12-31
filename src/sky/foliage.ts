import type * as THREE from 'three';
import { mark } from './bare';

/**
 * Leaves: no white glare off the edges of the cards, and sunlight that shines
 * through them, so a crown between you and the sun is green, not black.
 */
export function leafy(material: THREE.MeshStandardMaterial, through = 0.32) {
  // seasons.ts colours leaves by this
  mark(material, 'LEAFY');
  const before = material.onBeforeCompile;
  const beforeKey = material.customProgramCacheKey.bind(material)();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directSpecular *= 0.1;
      reflectedLight.indirectSpecular *= 0.3;
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * vec3(1.0, 1.12, 0.45) * directionalLights[0].color
          * max(0.0, 0.3 - dot(geometryNormal, directionalLights[0].direction)) * ${through.toFixed(3)};
      #endif`);
  };
  material.customProgramCacheKey = () => `${beforeKey}|leafy${through}`;
  return material;
}
