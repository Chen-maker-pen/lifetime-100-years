import * as THREE from 'three';
import { mark } from './bare';
import { NOISE_GLSL, noiseMap } from './noise';
import { sky } from './state';

// Ground you can stand on: photo-scanned grass, earth, mud, leaf litter, rock,
// asphalt and paving (CC0, polyhaven.com; packed by tools/ground/pack.py), and
// what rain does to them. All layers sit in two array textures, so a surface
// that mixes six of them still costs only two texture slots.

/** Must match LAYERS in tools/ground/pack.py. */
const LAYERS = ['grass', 'thin', 'earth', 'mud', 'litter', 'rock', 'asphalt', 'paving'] as const;
/** Mean colour of each scan, shown until the pictures have loaded. */
const MEAN = [[151, 131, 89], [101, 84, 51], [182, 140, 100], [83, 73, 59], [69, 54, 32], [131, 105, 80], [90, 90, 85], [134, 123, 111]];
const SIZE = 1024;
const DETAIL = 512;

function flatArray(size: number, colour: (layer: number) => number[], srgb: boolean) {
  const data = new Uint8Array(size * size * 4 * LAYERS.length);
  LAYERS.forEach((_, i) => {
    const c = colour(i);
    for (let k = i * size * size * 4; k < (i + 1) * size * size * 4; k += 4) {
      data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
    }
  });
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS.length);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Shared by every ground, road and grass material; `updateGround` moves them. */
export const groundUniforms = {
  gAlbedo: { value: null as THREE.DataArrayTexture | null },
  gDetail: { value: null as THREE.DataArrayTexture | null },
  gWet: { value: 0 },
  gRain: { value: 0 },
  gTime: { value: 0 },
  gNoiseMap: noiseMap,
};

/** Settles when the scans are in (or could not be fetched, and the plain colours stay). */
export let groundReady: Promise<void> = Promise.resolve();

function ensureTextures() {
  if (groundUniforms.gAlbedo.value) return;
  // four flat texels a side until the pictures arrive
  groundUniforms.gAlbedo.value = flatArray(4, (i) => MEAN[i], true);
  groundUniforms.gDetail.value = flatArray(4, () => [128, 128, 128], false);
  const base = `${(import.meta.env.BASE_URL ?? '/').replace(/\/?$/, '/')}textures/ground/`;
  const pixels = async (file: string, size: number) => {
    const reply = await fetch(base + file);
    if (!reply.ok) throw new Error(`${file}: ${reply.status}`);
    const image = await createImageBitmap(await reply.blob(), { colorSpaceConversion: 'none' });
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(image, 0, 0, size, size);
    image.close();
    return g.getImageData(0, 0, size, size).data;
  };
  const load = async (size: number, suffix: string, srgb: boolean) => {
    const layers = await Promise.all(LAYERS.map((name) => pixels(`${name}${suffix}.webp`, size)));
    const t = flatArray(size, () => [0, 0, 0], srgb);
    layers.forEach((data, i) => (t.image.data as Uint8Array).set(data, i * size * size * 4));
    return t;
  };
  groundReady = (async () => {
    try {
      const [a, d] = await Promise.all([load(SIZE, '', true), load(DETAIL, '-detail', false)]);
      groundUniforms.gAlbedo.value?.dispose();
      groundUniforms.gDetail.value?.dispose();
      groundUniforms.gAlbedo.value = a;
      groundUniforms.gDetail.value = d;
    } catch (e) {
      console.warn('ground pictures', e);
    }
  })();
}

export function updateGround(time: number, wet = sky.wet, rain = sky.rain) {
  groundUniforms.gTime.value = time;
  groundUniforms.gWet.value = wet;
  groundUniforms.gRain.value = rain;
}

/** Slow colour drift of the grass, the same for the ground and the blades on it. */
export const TINT_GLSL = /* glsl */`
float gHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
${NOISE_GLSL}
/** 0 lush, 1 dry; the hot season dries it out and the rains bring it back. */
float gDry(vec2 p) {
  float dry = smoothstep(0.35, 0.8, gNoise(p * 0.021) * 0.65 + gNoise(p * 0.09 + 7.0) * 0.35);
  return mix(dry, 1.0, gSeason.y * 0.65) * (1.0 - 0.75 * gSeason.z);
}
vec3 gGrassTint(vec2 p) {
  float dry = gDry(p);
  vec3 c = mix(vec3(0.40, 0.72, 0.21), mix(vec3(0.80, 0.86, 0.36), vec3(1.12, 0.92, 0.45), gSeason.y), dry);
  return c * (0.82 + 0.36 * gNoise(p * 0.33 + 3.0));
}`;

const WET_GLSL = /* glsl */`
uniform float gWet; uniform float gRain; uniform float gTime;
/** Sideways push of the rings that drops make, one ring per cell and beat. */
vec2 gRings(vec2 p, float t) {
  vec2 cell = floor(p);
  float h = gHash(cell);
  float beat = t * 1.3 + h * 17.0;
  float k = fract(beat);
  vec2 at = vec2(gHash(cell + floor(beat) * 1.7), gHash(cell.yx + floor(beat) * 2.3)) * 0.5 + 0.25;
  vec2 d = fract(p) - at;
  float r = length(d);
  float wave = sin((r - k * 0.42) * 58.0) * smoothstep(0.09, 0.0, abs(r - k * 0.42)) * (1.0 - k);
  return d / max(r, 1e-3) * wave;
}
/** Soaks a surface: darker, smoother, with standing water in the low places. */
void gSoak(vec3 world, float up, float hollow, float pools, vec3 flatN, vec3 tx, vec3 tz, inout vec3 albedo, inout float rough, inout vec3 n) {
  if (gWet < 0.01) return;
  float level = smoothstep(0.55, 0.95, up);
  float damp = gWet * (0.35 + 0.65 * level);
  float low = gNoise(world.xz * 0.27) * 0.55 + gNoise(world.xz * 0.9 + 5.0) * 0.27 + (1.0 - hollow) * 0.18;
  float pool = pools * level * smoothstep(0.0, 0.09, low - mix(0.92, 0.47, gWet));
  albedo *= mix(1.0, 0.52, damp);
  rough = mix(rough, min(rough, 0.3), damp * 0.9);
  if (pool > 0.004) {
    vec3 water = flatN;
    if (gRain > 0.02) {
      float near = smoothstep(20.0, 6.0, distance(world, cameraPosition));
      if (near > 0.0) {
        vec2 push = gRings(world.xz * 3.1, gTime) + gRings(world.xz * 4.7 + 11.0, gTime * 1.2);
        water = normalize(flatN + (tx * push.x + tz * push.y) * 0.24 * near * min(1.0, gRain * 1.6));
      }
    }
    n = normalize(mix(n, water, pool));
    rough = mix(rough, 0.05, pool);
    albedo *= mix(1.0, 0.45, pool);
  }
}`;

/** `mix(near, far)` samples of one layer, with explicit gradients so it may sit in a branch. */
const LAYER_GLSL = /* glsl */`
uniform sampler2DArray gAlbedo; uniform sampler2DArray gDetail;
struct GMix { vec3 c; vec3 d; float w; };
void gAdd(inout GMix m, float w, float layer, vec2 uv, vec2 dx, vec2 dy, vec3 tint) {
  if (w < 0.012) return;
  vec3 d = textureGrad(gDetail, vec3(uv, layer), dx, dy).rgb;
  // taller stones and blades win at the seam, so layers interlock
  float k = w * exp2((d.b - 0.5) * 5.0 * (1.0 - w));
  k *= k;
  m.c += textureGrad(gAlbedo, vec3(uv, layer), dx, dy).rgb * tint * k;
  m.d += d * k;
  m.w += k;
}`;

type Shader = Parameters<NonNullable<THREE.Material['onBeforeCompile']>>[0];

function patch(material: THREE.MeshStandardMaterial, key: string, extra: Record<string, THREE.IUniform>, parts: { pars: string; colour?: string; soak: string }) {
  ensureTextures();
  const before = material.onBeforeCompile;
  const beforeKey = material.customProgramCacheKey.bind(material)();
  material.onBeforeCompile = (shader: Shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, groundUniforms, extra);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGLocal; varying vec3 vGWorld; varying vec3 vGTx; varying vec3 vGTz; varying vec2 vGUv;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vGLocal = transformed;
        vec4 gw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          gw = instanceMatrix * gw;
        #endif
        vGWorld = (modelMatrix * gw).xyz;
        vGTx = normalMatrix * vec3(1.0, 0.0, 0.0);
        vGTz = normalMatrix * vec3(0.0, 0.0, 1.0);
        vGUv = uv;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGLocal; varying vec3 vGWorld; varying vec3 vGTx; varying vec3 vGTz; varying vec2 vGUv;
        ${TINT_GLSL}\n${WET_GLSL}\n${parts.pars}`)
      .replace('#include <map_fragment>', parts.colour ?? '#include <map_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${parts.soak}`);
  };
  material.customProgramCacheKey = () => `${beforeKey}|${key}`;
  material.needsUpdate = true;
  return material;
}

const SOAK = (hollow: string, pools: string) => `
  {
    float up = dot(nonPerturbedNormal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
    gSoak(vGWorld, up, ${hollow}, ${pools}, nonPerturbedNormal, vGTx, vGTz, diffuseColor.rgb, roughnessFactor, normal);
  }`;

/** Lets rain darken any material and leave puddles on its level parts (`pools` 0 to 1). */
export function wetGround(material: THREE.MeshStandardMaterial, pools = 0.7) {
  return patch(material, `wet${pools}`, {}, { pars: '', soak: SOAK('0.5', pools.toFixed(3)) });
}

export interface Cover { map: THREE.Texture; /** x0, z0, width and depth of the map, in the mesh's own metres. */ rect: THREE.Vector4; }

const TERRAIN_COLOUR = (weights: string) => /* glsl */`
  vec2 gp = vGLocal.xz;
  vec2 ww = vGWorld.xz;
  vec4 cover = texture2D(gCover, (gp - gCoverRect.xy) / gCoverRect.zw);
  float slope = 1.0 - clamp(dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0);
  float wGrass = 1.0, wThin = 0.0, wEarth = 0.0, wMud = 0.0, wLitter = 0.0, wRock = 0.0;
  vec3 earthTint = vec3(0.80, 0.80, 0.77);
  float patchy = gNoise(ww * 0.13) * 0.6 + gNoise(ww * 0.55) * 0.4;
  ${weights}
  float covered = clamp(wEarth + wMud + wRock, 0.0, 1.0);
  wThin = max(wThin, smoothstep(0.6, 0.78, patchy) * 0.75) * (1.0 - covered);
  wLitter *= 1.0 - covered;
  wGrass = max(0.0, 1.0 - covered - wThin - wLitter);
  vec3 tint = gGrassTint(ww);
  vec2 dx = dFdx(gp), dy = dFdy(gp);
  float away = smoothstep(14.0, 70.0, vViewPosition.z);
  GMix gm = GMix(vec3(0.0), vec3(0.0), 0.0);
  gAdd(gm, wGrass, 0.0, gp * 0.48, dx * 0.48, dy * 0.48, tint);
  gAdd(gm, wThin, 1.0, gp * 0.55, dx * 0.55, dy * 0.55, mix(vec3(1.0), tint * 2.0, 0.35));
  gAdd(gm, wEarth, 2.0, gp * 0.42, dx * 0.42, dy * 0.42, earthTint);
  gAdd(gm, wMud, 3.0, gp * 0.6, dx * 0.6, dy * 0.6, vec3(1.0, 0.94, 0.84));
  gAdd(gm, wLitter, 4.0, gp * 0.4, dx * 0.4, dy * 0.4, mix(vec3(1.0), tint * 2.4, 0.6));
  gAdd(gm, wRock, 5.0, gp * 0.16, dx * 0.16, dy * 0.16, vec3(0.95));
  gm.c /= gm.w; gm.d /= gm.w;
  // broad light and dark patches hide the repeat from a distance
  float broad = gNoise(ww * 0.045) * 0.5 + gNoise(ww * 0.21) * 0.3 + gNoise(ww * 0.9) * 0.2;
  gm.c *= mix(0.86 + 0.28 * broad, 0.62 + 0.72 * broad, away);
  diffuseColor.rgb *= gm.c;`;

/** The two terrain sheets. `weights` is GLSL that sets wEarth, wMud, wRock, wLitter and wThin from `cover`, `vGWorld` and `slope`. */
export function terrainMaterial(key: string, cover: Cover, weights: string) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  return patch(m, `terrain-${key}`, { gCover: { value: cover.map }, gCoverRect: { value: cover.rect } }, {
    pars: `${LAYER_GLSL}\nuniform sampler2D gCover; uniform vec4 gCoverRect;`,
    colour: TERRAIN_COLOUR(weights),
    soak: `
      normal = normalize(normal + (vGTx * (gm.d.r - 0.5) - vGTz * (gm.d.g - 0.5)) * 1.7 * (1.0 - away * 0.8));
      ${SOAK('gm.d.b', '(0.35 + 0.65 * covered) * (1.0 - smoothstep(0.03, 0.12, slope))')}`,
  });
}

/** Colour of one layer, tiled in world metres, with its bumps. */
const SURFACE = (layer: number, perMetre: number, tint: string) => `
  vec2 rp = vGWorld.xz * ${perMetre.toFixed(3)};
  vec2 rdx = dFdx(rp), rdy = dFdy(rp);
  GMix gm = GMix(vec3(0.0), vec3(0.0), 0.0);
  gAdd(gm, 1.0, ${layer.toFixed(1)}, rp, rdx, rdy, ${tint});
  float worn = gNoise(vGWorld.xz * 0.07) * 0.5 + gNoise(vGWorld.xz * 0.6) * 0.3 + gNoise(vGWorld.xz * 2.3) * 0.2;
  float across = abs(vGUv.x - 0.5) * 2.0;`;

const ROADS = {
  /** Two-lane tarmac: a picture of lines, tracks and patches over scanned asphalt, breaking up into dust at the sides. */
  tarmac: {
    colour: `${SURFACE(6, 0.36, 'vec3(0.92, 0.90, 0.88)')}
      vec4 paint = texture2D(map, vMapUv);
      gm.c = mix(gm.c * (0.72 + 0.5 * worn), paint.rgb, paint.a * (0.55 + 0.45 * gm.d.b));
      float crumble = smoothstep(0.93, 0.985, across + (worn - 0.5) * 0.16 + (gm.d.b - 0.5) * 0.05);
      gAdd(gm, crumble * 1.4, 2.0, rp * 1.2, rdx * 1.2, rdy * 1.2, vec3(0.80, 0.74, 0.68));
      gm.c /= gm.w; gm.d /= gm.w;
      diffuseColor.rgb *= gm.c;`,
    pools: '0.8',
  },
  /** A cart track: two worn ruts, grass on the crown and fading edges. */
  lane: {
    colour: `${SURFACE(2, 0.42, 'vec3(0.80, 0.80, 0.77)')}
      float rut = 1.0 - smoothstep(0.10, 0.26, abs(across - 0.42) + (worn - 0.5) * 0.12);
      float crown = (1.0 - smoothstep(0.10, 0.26, across + (worn - 0.5) * 0.5)) * smoothstep(0.42, 0.6, worn);
      gm.c *= mix(1.04, 0.74, rut) * (0.82 + 0.36 * worn);
      gAdd(gm, crown * 1.2, 1.0, rp * 1.3, rdx * 1.3, rdy * 1.3, vec3(1.0, 1.15, 0.8));
      gm.c /= gm.w; gm.d /= gm.w;
      diffuseColor.rgb *= gm.c;
      diffuseColor.a *= 1.0 - smoothstep(0.62, 0.98, across + (worn - 0.5) * 0.5 + (gm.d.b - 0.5) * 0.3);`,
    pools: '(0.35 + 0.75 * rut)',
  },
  /** The gravel verge beside the tarmac. */
  shoulder: {
    colour: `${SURFACE(2, 0.5, 'vec3(0.76, 0.75, 0.72)')}
      gm.c *= 0.78 + 0.44 * worn;
      diffuseColor.rgb *= gm.c / gm.w;
      diffuseColor.a *= 1.0 - smoothstep(0.70, 1.0, across + (worn - 0.5) * 0.45 + (gm.d.b - 0.5) * 0.2);`,
    pools: '0.7',
  },
  /** Town streets: old tarmac, patched and dusty, with grit gathering at the kerbs. */
  street: {
    colour: `${SURFACE(6, 0.42, 'vec3(0.98, 0.95, 0.91)')}
      gm.c *= 0.74 + 0.5 * worn;
      float mend = step(0.80, gHash(floor(vGWorld.xz * vec2(0.23, 0.31)))) * step(0.12, gNoise(vGWorld.xz * 3.0));
      gm.c *= mix(1.0, 0.70, mend);
      float grit = smoothstep(0.66, 1.0, across + (worn - 0.5) * 0.7);
      gAdd(gm, grit * 0.62, 2.0, rp * 1.2, rdx * 1.2, rdy * 1.2, vec3(0.70, 0.66, 0.62));
      gm.c /= gm.w; gm.d /= gm.w;
      diffuseColor.rgb *= gm.c;`,
    pools: '0.85',
  },
};

/** A road or lane for a ribbon whose u runs across it. `map`, where given, is painted over the surface. */
export function roadMaterial(kind: keyof typeof ROADS, map: THREE.Texture | null = null) {
  const soft = kind === 'lane' || kind === 'shoulder';
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, map, transparent: soft, depthWrite: !soft });
  // wheels and feet keep a road half clear
  mark(m, 'SNOW_THIN', '0.55');
  return patch(m, `road-${kind}`, {}, {
    pars: LAYER_GLSL,
    colour: ROADS[kind].colour,
    soak: `
      normal = normalize(normal + (vGTx * (gm.d.r - 0.5) - vGTz * (gm.d.g - 0.5)) * 0.9);
      ${SOAK('gm.d.b', ROADS[kind].pools)}`,
  });
}
