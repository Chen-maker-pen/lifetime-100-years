import * as THREE from 'three';
import { ROOF_GLSL, roofUniforms } from './roofs';
import { sky } from './state';

// What a season does to every lit thing in the world: snow settles on whatever
// faces up and has no roof over it, and leaves and grass turn dry in the heat
// or deep green in the rains. It is part of three.js's own lighting code here,
// so houses, trees, roads and hills need no code of their own.

/** three.js copies its built-in uniforms for every material; this hands each of them the same object. */
const shared = <T extends object>(kind: 'isVector4' | 'isTexture', it: () => T) => ({ value: { [kind]: true, clone: it } });
/** x: snow on the ground, y: heat, z: how green the rains have made things. */
const now = new THREE.Vector4();

let done = false;
/** Must run before the first material is compiled. */
export function patchSeasonShaders() {
  if (done) return;
  done = true;
  Object.assign(THREE.ShaderLib.physical.uniforms, {
    gSeason: shared('isVector4', () => now),
    uFrom: shared('isVector4', () => roofUniforms.uFrom.value),
    uRoofs: shared('isTexture', () => roofUniforms.uRoofs.value!),
  });
  const chunk = THREE.ShaderChunk as Record<string, string>;
  chunk.common += '\nuniform vec4 gSeason;\n';
  chunk.lights_physical_pars_fragment += /* glsl */`
#ifndef NO_SNOW
${ROOF_GLSL}
/** 1 in the open, 0 under a roof, with a soft edge. */
float openSky(vec3 at) {
  float o = 0.0;
  o += step(roof(at.xz + vec2(0.22, 0.09)), at.y + 0.4);
  o += step(roof(at.xz + vec2(-0.19, 0.16)), at.y + 0.4);
  o += step(roof(at.xz + vec2(-0.03, -0.24)), at.y + 0.4);
  return o / 3.0;
}
#endif`;
  chunk.lights_physical_fragment = /* glsl */`
#ifdef LEAFY
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.32, 1.02, 0.62), gSeason.y * 0.55) * mix(vec3(1.0), vec3(0.86, 1.08, 0.8), gSeason.z * 0.6);
#endif
#if !defined( NO_SNOW ) && !defined( USE_SKINNING )
if (gSeason.x > 0.01) {
  vec3 snowUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float level = dot(nonPerturbedNormal, snowUp);
  if (level > 0.15) {
    vec3 snowAt = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec2 q = snowAt.xz;
    float lumps = 0.5 + 0.25 * (sin(q.x * 0.9 + 1.7 * sin(q.y * 0.37)) + sin(q.y * 1.1 + 1.3 * sin(q.x * 0.53)));
    float snow = smoothstep(0.32, 0.72, level + (lumps - 0.5) * 0.3) * smoothstep(0.0, 0.35, gSeason.x * 1.35 - lumps);
    #ifdef SNOW_THIN
      // trodden slush: the road and its lines show through
      snow *= SNOW_THIN * (0.8 + 0.4 * lumps);
    #endif
    #ifdef SNOW_WORKED
      // dug ground: the snow is turned under
      snow *= vColor.a;
    #endif
    if (snow > 0.003) snow *= openSky(snowAt);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.79, 0.87) * (0.93 + 0.07 * lumps), snow * 0.95);
    roughnessFactor = mix(roughnessFactor, 0.88, snow);
    metalnessFactor *= 1.0 - snow;
    normal = normalize(mix(normal, nonPerturbedNormal, snow * 0.6));
  }
}
#endif
` + chunk.lights_physical_fragment;
}

export function updateSeasons() {
  now.set(sky.cover, sky.heat, sky.lush, 0);
}
