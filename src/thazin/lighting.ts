import * as THREE from 'three';
import { NOISE_GLSL, noiseMap } from '../sky/noise';
import { patchSeasonShaders } from '../sky/seasons';
import { patchLightShaders } from '../sky/shaders';
import { lightFor, sky } from '../sky/state';

export { lightFor };
export type LightName = 'day' | 'sunset' | 'night';
export const LIGHTS: LightName[] = ['day', 'sunset', 'night'];
/** The clock hour that stands for each named light. */
export const LIGHT_HOURS: Record<LightName, number> = { day: 9.5, sunset: 17.75, night: 21.5 };

/** The look of the sky and the light at one hour of a clear day. */
interface Look {
  sun: string; sunIntensity: number;
  hemiSky: string; hemiGround: string; hemi: number;
  top: string; horizon: string; bottom: string;
  /** Colour of the band round the sun near the horizon, and how strong it is. */
  band: string; glow: number;
  cloud: string; shade: string;
  fog: string; haze: number; exposure: number; environment: number; water: string;
}

const NIGHT: Look = {
  sun: '#a9bdf0', sunIntensity: 0.85, hemiSky: '#31456f', hemiGround: '#12151c', hemi: 0.95,
  top: '#040a1c', horizon: '#16233f', bottom: '#0a0e16', band: '#25365c', glow: 0.12, cloud: '#2b3956', shade: '#0b1120',
  fog: '#141f35', haze: 1.5, exposure: 1.25, environment: 0.5, water: '#1c2430',
};
const NOON: Look = {
  sun: '#fff0d8', sunIntensity: 4.6, hemiSky: '#a9cdf2', hemiGround: '#6f5f3f', hemi: 0.5,
  top: '#2a66b4', horizon: '#c3dcec', bottom: '#8f9a80', band: '#fff3da', glow: 0.25, cloud: '#ffffff', shade: '#9fb0c2',
  fog: '#bcd2df', haze: 0.85, exposure: 0.92, environment: 0.5, water: '#4f6460',
};
/** A clear day, by the clock. Between two entries everything blends. */
const DAY: [number, Look][] = [
  [0, NIGHT],
  [4.7, NIGHT],
  [5.5, {
    ...NIGHT, sunIntensity: 0.1, hemiSky: '#5d6a94', hemiGround: '#2a2524', hemi: 0.7,
    top: '#1d2f5c', horizon: '#c98a78', bottom: '#3a3436', band: '#f29a6a', glow: 0.5, cloud: '#b87a80', shade: '#3b4060',
    fog: '#77708a', haze: 1.9, exposure: 1.18, environment: 0.7, water: '#3f4552',
  }],
  [6.25, {
    sun: '#ffa35c', sunIntensity: 2.3, hemiSky: '#c9b7b8', hemiGround: '#5a4632', hemi: 0.5,
    top: '#4a72ad', horizon: '#f4bd8c', bottom: '#7d6a54', band: '#ffb066', glow: 1.0, cloud: '#ffc9a0', shade: '#8a7f98',
    fog: '#d3b49e', haze: 1.9, exposure: 1.04, environment: 0.62, water: '#5f6064',
  }],
  [7.6, { ...NOON, sun: '#ffd7a0', sunIntensity: 3.9, hemi: 0.45, horizon: '#d8dfde', band: '#ffe2b0', glow: 0.5, fog: '#cbd2cf', haze: 1.35, exposure: 0.96 }],
  [9.5, NOON],
  [14.8, NOON],
  [16.6, { ...NOON, sun: '#ffd192', sunIntensity: 4.2, hemi: 0.42, top: '#3468ac', horizon: '#ddd9c4', band: '#ffdc9c', glow: 0.55, fog: '#cfcbb6', haze: 1.0, exposure: 0.95 }],
  [17.6, {
    sun: '#ff9d4a', sunIntensity: 3.6, hemiSky: '#c0b0aa', hemiGround: '#54432e', hemi: 0.5,
    top: '#3f639e', horizon: '#f9b368', bottom: '#75583c', band: '#ff9a3c', glow: 1.15, cloud: '#ffb878', shade: '#8c6f80',
    fog: '#dca672', haze: 1.3, exposure: 1.0, environment: 0.58, water: '#6b5648',
  }],
  [18.15, {
    sun: '#ff8748', sunIntensity: 1.9, hemiSky: '#a3a0b4', hemiGround: '#43332c', hemi: 0.62,
    top: '#33457f', horizon: '#ff9656', bottom: '#5c4038', band: '#ff6e30', glow: 1.5, cloud: '#ff8558', shade: '#6a4c70',
    fog: '#c07a62', haze: 1.4, exposure: 1.08, environment: 0.5, water: '#5b4850',
  }],
  [18.75, {
    ...NIGHT, sunIntensity: 0.05, hemiSky: '#666a9c', hemiGround: '#2a2228', hemi: 0.7,
    top: '#1a2552', horizon: '#b0607a', bottom: '#33293a', band: '#e8623e', glow: 0.7, cloud: '#8a4c6e', shade: '#2c2a50',
    fog: '#5c4f70', haze: 1.4, exposure: 1.18, environment: 0.7, water: '#34344a',
  }],
  [19.6, NIGHT],
  [24, NIGHT],
];

const KEYS = Object.keys(NOON) as (keyof Look)[];
/** Looks with their colours parsed once, so blending each frame makes no garbage. */
type Values = Record<keyof Look, number | THREE.Color>;
const parse = (l: Look) => Object.fromEntries(KEYS.map((k) => [k, typeof l[k] === 'string' ? new THREE.Color(l[k] as string) : l[k]])) as Values;
const PARSED = DAY.map(([h, l]) => [h, parse(l)] as const);

const skyVertex = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const skyFragment = `
uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 band;
uniform vec3 sunColor; uniform vec3 sunDir; uniform vec3 moonDir; uniform vec3 cloudColor; uniform vec3 cloudShade;
uniform float glow; uniform float disc; uniform float cover; uniform float time; uniform float stars; uniform float flash; uniform float wind;
varying vec3 vDir;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
${NOISE_GLSL}
float fbm(vec2 p) {
  float s = 0.0; float w = 0.5;
  for (int i = 0; i < 5; i++) { s += gNoise(p) * w; p = mat2(1.62, 1.18, -1.18, 1.62) * p; w *= 0.5; }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float up = clamp(h, 0.0, 1.0);
  vec3 col = h > 0.0 ? mix(horizon, top, 1.0 - exp(-up * 4.2)) : mix(horizon, bottom, smoothstep(0.0, -0.18, h));
  float s = max(dot(d, sunDir), 0.0);
  // the warm band hugs the horizon on the sun's side
  float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(sunDir.xz + 1e-4));
  float clearing = 1.0 - cover * 0.92;
  col = mix(col, band, clamp(glow * 0.62 * exp(-abs(h) * 6.5) * side * side * side, 0.0, 0.92) * clearing);
  col += sunColor * (pow(s, 10.0) * 0.2 + pow(s, 90.0) * 0.45) * glow * clearing;
  col += sunColor * smoothstep(0.99955, 0.99975, s) * disc * clearing * clearing;
  if (h > 0.0) {
    if (stars > 0.0) {
      vec2 g = d.xz / (h + 0.35) * 190.0;
      vec2 cell = floor(g);
      float k = hash(cell);
      vec2 off = fract(g) - 0.5 - (vec2(hash(cell + 3.0), hash(cell + 9.0)) - 0.5) * 0.6;
      float twinkle = 0.7 + 0.3 * sin(time * (1.5 + k * 4.0) + k * 90.0);
      col += vec3(0.8, 0.88, 1.0) * smoothstep(0.24, 0.0, length(off)) * step(0.972, k) * (k - 0.95) * 22.0 * twinkle * stars * smoothstep(0.03, 0.3, h);
      float m = max(dot(d, moonDir), 0.0);
      col += vec3(0.75, 0.82, 1.0) * (smoothstep(0.99965, 0.9998, m) * 1.6 + pow(m, 260.0) * 0.22) * stars;
    }
    vec2 uv = d.xz / (h + 0.13) * 1.15 + vec2(time * 0.0035 * wind, time * 0.0012);
    float thick = fbm(uv);
    float edge = mix(0.62, 0.2, cover);
    float c = smoothstep(edge, edge + 0.24, thick);
    // the side of a cloud that faces the sun is lit, the far side is in shade
    float toward = fbm(uv + normalize(sunDir.xz + 1e-4) * 0.16);
    float lit = clamp(0.5 + (thick - toward) * 3.2, 0.0, 1.0) * (1.0 - cover * 0.45);
    vec3 cc = mix(cloudShade, cloudColor, lit);
    cc += sunColor * pow(s, 6.0) * 0.35 * glow * clearing;
    cc += vec3(0.75, 0.8, 1.0) * flash * (0.3 + thick * 1.4);
    // clouds thin out into the haze at the horizon
    col = mix(col, cc, c * smoothstep(0.0, 0.2, h) * mix(0.85, 1.0, cover));
  }
  col += vec3(0.35, 0.38, 0.5) * flash * 0.5;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function createSkyMaterial() {
  const colour = () => ({ value: new THREE.Color() });
  return new THREE.ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: colour(), horizon: colour(), bottom: colour(), band: colour(), sunColor: colour(), cloudColor: colour(), cloudShade: colour(),
      sunDir: { value: new THREE.Vector3() }, moonDir: { value: new THREE.Vector3() },
      glow: { value: 1 }, disc: { value: 1 }, cover: { value: 0 }, time: { value: 0 }, stars: { value: 0 }, flash: { value: 0 }, wind: { value: 0.3 }, gNoiseMap: noiseMap,
    },
  });
}

/** The colour of the cursed nights (sky.gloom). */
const MIST = new THREE.Color('#1c2f2b');
/** Daylight in the hot season, and over snow. */
const DUST = new THREE.Color('#e6c994');
const FROST = new THREE.Color('#cfdeee');

interface Lantern { light: THREE.PointLight; base: number; }

export interface LightingOptions {
  /** Turns the sun's path, for a page whose map is turned (the farm looks the other way from Mandalay's map). */
  turn?: number;
  /** Half the width of the sharp shadow box, metres. */
  near?: number;
  /** Half the width of the wide shadow box. */
  far?: number;
  /** Haze thickness on a clear noon. */
  haze?: number;
}

const DEG = Math.PI / 180;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Sun, moon, sky, haze and shadows for the shared clock and weather in `sky`. */
export class Lighting {
  readonly sun = new THREE.DirectionalLight('#ffffff', 1);
  /** Carries the wide shadow box only; see sky/shaders.ts. */
  readonly wide = new THREE.DirectionalLight('#ffffff', 0);
  readonly hemi = new THREE.HemisphereLight('#ffffff', '#000000', 1);
  readonly fog = new THREE.FogExp2('#ffffff', 0.005);
  readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private envScene = new THREE.Scene();
  private pmrem: THREE.PMREMGenerator;
  private envTarget?: THREE.WebGLRenderTarget;
  private look = parse(NOON);
  /** The hour and cloud on show; they glide when the clock jumps (sleeping, a long ride). */
  private hour = -1;
  private cloud = 0;
  private rain = 0;
  private baked = { hour: -9, cloud: -9, cover: -9, heat: -9 };
  private drawn = { x: 1e9, z: 1e9, dir: new THREE.Vector3(), age: 0 };
  private places = new Map<THREE.Object3D, THREE.Vector3>();
  readonly sunDir = new THREE.Vector3();
  private near: number;
  private far: number;
  private turn: number;
  private haze: number;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene,
    private lanterns: Lantern[], private lanternGlow: THREE.MeshStandardMaterial,
    private water: THREE.MeshStandardMaterial, options: LightingOptions = {}) {
    patchLightShaders();
    patchSeasonShaders();
    this.near = options.near ?? 30;
    this.far = options.far ?? 170;
    this.turn = options.turn ?? 0;
    this.haze = options.haze ?? 0.0026;
    const box = (light: THREE.DirectionalLight, half: number, depth: number, size: number) => {
      light.castShadow = true;
      light.shadow.mapSize.set(size, size);
      const cam = light.shadow.camera;
      cam.left = cam.bottom = -half;
      cam.right = cam.top = half;
      cam.near = 1;
      cam.far = depth;
    };
    box(this.sun, this.near, 440, 2048);
    this.sun.shadow.bias = -0.00012;
    this.sun.shadow.normalBias = 0.03;
    box(this.wide, this.far, 900, 2048);
    this.wide.shadow.bias = -0.0006;
    this.wide.shadow.normalBias = 0.25;
    this.wide.shadow.autoUpdate = false;
    this.wide.shadow.needsUpdate = false;
    scene.add(this.sun, this.sun.target, this.wide, this.wide.target, this.hemi);
    scene.fog = this.fog;
    const material = createSkyMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), material);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1000;
    scene.add(this.sky);
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), material));
    this.pmrem = new THREE.PMREMGenerator(renderer);
    // The wide box is drawn after the sharp one in the same pass. What moves is
    // hidden just for it; by then three.js has already listed what the camera sees.
    const aim = this.wide.shadow.updateMatrices.bind(this.wide.shadow);
    this.wide.shadow.updateMatrices = (light) => { this.hideMovers(); aim(light); };
    scene.onAfterRender = () => { for (const o of this.hidden.splice(0)) o.visible = true; };
  }

  /** 0 to 1: how far above the haze the camera is. */
  clear = 0;

  /** Shows the present hour and weather at once instead of gliding to them. */
  snap() { this.hour = -1; }

  /** Follows the shared clock and weather, and keeps the sharp shadows round the player. */
  update(dt: number, time: number, focus: THREE.Vector3) {
    if (this.hour < 0) { this.hour = sky.hour; this.cloud = sky.cloud; this.rain = sky.rain; }
    const ahead = ((sky.hour - this.hour + 36) % 24) - 12;
    this.hour = (this.hour + Math.sign(ahead) * Math.min(Math.abs(ahead), dt * Math.max(0.5, Math.abs(ahead) * 3)) + 24) % 24;
    const ease = 1 - Math.exp(-dt * 1.2);
    this.cloud += (sky.cloud - this.cloud) * ease;
    this.rain += (Math.max(sky.rain, sky.snow * 0.55) - this.rain) * ease;
    this.apply(time);
    this.sky.position.copy(focus);
    this.follow(focus);
    if (Math.abs(((this.hour - this.baked.hour + 36) % 24) - 12) > (this.hour > 8.5 && this.hour < 16 ? 0.5 : 0.12) || Math.abs(this.cloud - this.baked.cloud) > 0.07
      || Math.abs(sky.cover - this.baked.cover) + Math.abs(sky.heat - this.baked.heat) > 0.15) this.bakeEnvironment();
    const flicker = 1 + Math.sin(time * 9.1) * 0.04 + Math.sin(time * 23.7) * 0.03;
    for (const l of this.lanterns) l.light.intensity = l.base * sky.lamps * flicker;
    this.lanternGlow.emissiveIntensity = 0.2 + sky.lamps * 2.2 * flicker;
    this.drawWideShadows(dt, focus);
  }

  private blend() {
    let i = 1;
    while (i < PARSED.length - 1 && PARSED[i][0] < this.hour) i++;
    const [h0, a] = PARSED[i - 1];
    const [h1, b] = PARSED[i];
    const t = clamp01((this.hour - h0) / (h1 - h0));
    for (const k of KEYS) {
      const av = a[k];
      const bv = b[k];
      if (typeof av === 'number') (this.look[k] as number) = av + ((bv as number) - av) * t;
      else (this.look[k] as THREE.Color).lerpColors(av, bv as THREE.Color, t);
    }
  }

  private apply(time: number) {
    this.blend();
    const n = (k: keyof Look) => this.look[k] as number;
    const c = (k: keyof Look) => this.look[k] as THREE.Color;
    // The sun rises in the east at about six and sets in the west at about a
    // quarter past, leaning to the south; the moon takes the night.
    const path = (hour: number, rise: number, set: number, lean: number, out: THREE.Vector3) => {
      const a = (hour - rise) / (set - rise) * Math.PI;
      const x = Math.cos(a);
      const y = Math.sin(a);
      const z = lean * Math.max(0, y) + 0.22;
      const cos = Math.cos(this.turn);
      const sin = Math.sin(this.turn);
      return out.set(x * cos + z * sin, y, -x * sin + z * cos).normalize();
    };
    const u = this.sky.material.uniforms;
    const sunAt = path(this.hour, 5.85, 18.3, 0.62, u.sunDir.value);
    const moonAt = path(this.hour < 12 ? this.hour + 24 : this.hour, 17.6, 30.6, 0.5, u.moonDir.value);
    const moon = this.hour < 5.5 || this.hour > 18.75;
    this.sunDir.copy(moon ? moonAt : sunAt);
    // never let shadows stretch to the horizon
    const low = Math.sin(5.5 * DEG);
    if (this.sunDir.y < low) { this.sunDir.y = low; this.sunDir.normalize(); }

    // clouds: a soft veil until half covered, then grey light with faint shadows
    const over = smooth(0.35, 0.95, this.cloud);
    const bright = Math.max(c('horizon').r * 0.3 + c('horizon').g * 0.5 + c('horizon').b * 0.2, 0.02);
    const day = clamp01(bright * 1.5);
    const storm = this.rain * 0.35;
    this.sun.color.copy(c('sun'));
    this.sun.intensity = n('sunIntensity') * (1 - over * (0.45 + 0.43 * day));
    const grey = this.tmp.setRGB(0.80, 0.88, 0.96).multiplyScalar(bright * (0.72 - storm * 0.6));
    this.hemi.color.copy(c('hemiSky')).lerp(this.tmp2.setRGB(0.62, 0.68, 0.74), over * day);
    this.hemi.groundColor.copy(c('hemiGround'));
    this.hemi.intensity = n('hemi') * (1 + over * 0.9 * day) * (1 - storm * 0.5 * day) + sky.flash * 2.4;
    this.fog.color.copy(c('fog')).lerp(grey, over * 0.9);
    this.fog.density = this.haze * (1 - 0.62 * this.clear) * n('haze') * (1 + over * 0.35 + this.rain * 2.1) + sky.gloom * 0.011 + Math.max(0, sky.gloom - 1) * 0.12;
    if (sky.gloom > 0) this.fog.color.lerp(MIST, sky.gloom * 0.75);
    this.renderer.toneMappingExposure = n('exposure');
    this.scene.environmentIntensity = n('environment') * (1 + over * 0.25);
    this.water.color.copy(c('water'));
    u.top.value.copy(c('top')).lerp(this.tmp2.copy(grey).multiplyScalar(0.72), over * 0.92);
    u.horizon.value.copy(c('horizon')).lerp(grey, over * 0.9);
    u.bottom.value.copy(c('bottom')).lerp(this.tmp2.copy(grey).multiplyScalar(0.5), over * 0.7);
    if (sky.gloom > 0) for (const k of ['horizon', 'bottom']) u[k].value.lerp(MIST, sky.gloom * 0.8);
    // the season: a dusty glare in the heat; thin cold light, thrown back by the ground, over snow
    const hot = sky.heat * day * (1 - over);
    const cold = sky.cover * day;
    this.sun.color.lerp(DUST, hot * 0.3).lerp(FROST, cold * 0.4);
    this.sun.intensity *= 1 - 0.3 * sky.cover;
    this.hemi.groundColor.lerp(FROST, sky.cover * (0.08 + 0.4 * day));
    this.fog.color.lerp(this.tmp2.copy(DUST).multiplyScalar(bright), hot * 0.4).lerp(this.tmp2.copy(FROST).multiplyScalar(bright), cold * 0.45);
    this.fog.density *= 1 + hot * 0.5 + cold * 0.2;
    u.horizon.value.lerp(this.tmp2.copy(DUST).multiplyScalar(bright), hot * 0.4).lerp(this.tmp2.copy(FROST).multiplyScalar(bright), cold * 0.45);
    u.top.value.lerp(this.tmp2.copy(FROST).multiplyScalar(bright * 0.7), cold * 0.3);
    u.band.value.copy(c('band'));
    u.sunColor.value.copy(c('sun'));
    u.cloudColor.value.copy(c('cloud')).lerp(this.tmp2.copy(grey).multiplyScalar(1.12), over * 0.92);
    u.cloudShade.value.copy(c('shade')).lerp(this.tmp2.copy(grey).multiplyScalar(0.42), over * 0.95);
    u.glow.value = moon ? n('glow') * 0.6 : n('glow');
    u.disc.value = sunAt.y > -0.02 ? 5 : 0;
    u.cover.value = this.cloud;
    u.stars.value = smooth(0.35, 1, sky.night) * (1 - over);
    u.time.value = time;
    u.flash.value = sky.flash;
    u.wind.value = 1 + sky.wind;
  }
  private tmp = new THREE.Color();
  private tmp2 = new THREE.Color();

  private right = new THREE.Vector3();
  private above = new THREE.Vector3();
  /** Moves the shadow box in whole texels of its own map, so edges do not crawl as the player walks. */
  private follow(focus: THREE.Vector3) {
    const texel = this.near * 2 / 2048;
    this.right.set(0, 1, 0).cross(this.sunDir).normalize();
    this.above.crossVectors(this.sunDir, this.right);
    const r = focus.dot(this.right);
    const a = focus.dot(this.above);
    this.sun.target.position.copy(focus)
      .addScaledVector(this.right, Math.round(r / texel) * texel - r)
      .addScaledVector(this.above, Math.round(a / texel) * texel - a);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 220);
  }

  /**
   * The wide shadows: redrawn after a walk of some metres or when the sun has
   * moved. Things that move are left out, or their shadows would stay behind.
   */
  private drawWideShadows(dt: number, focus: THREE.Vector3) {
    const d = this.drawn;
    d.age += dt;
    const moved = Math.hypot(focus.x - d.x, focus.z - d.z);
    const turned = d.dir.angleTo(this.sunDir);
    // while the town and its models are still loading, look again every few seconds
    if (moved < this.far * 0.16 && turned < 1.2 * DEG && d.age < 12) return;
    if (d.age < 0.4) return;
    d.x = focus.x;
    d.z = focus.z;
    d.age = 0;
    d.dir.copy(this.sunDir);
    this.wide.target.position.copy(focus);
    this.wide.position.copy(focus).addScaledVector(this.sunDir, 450);
    this.wide.shadow.needsUpdate = true;
  }
  private hidden: THREE.Object3D[] = [];

  private hideMovers() {
    for (const o of this.scene.children) {
      const last = this.places.get(o);
      if (o.visible && (o.userData.moves || (last && last.distanceToSquared(o.position) > 0.01))) { o.visible = false; this.hidden.push(o); }
      if (last) last.copy(o.position); else this.places.set(o, o.position.clone());
    }
    if (this.places.size > this.scene.children.length * 2 + 50) this.places.clear();
  }

  /** What shiny and shaded things see of the sky. */
  private bakeEnvironment() {
    this.baked.hour = this.hour;
    this.baked.cloud = this.cloud;
    this.baked.cover = sky.cover;
    this.baked.heat = sky.heat;
    const u = this.sky.material.uniforms;
    const disc = u.disc.value;
    const flash = u.flash.value;
    u.disc.value = 0;
    u.flash.value = 0;
    const previous = this.envTarget;
    this.envTarget = this.pmrem.fromScene(this.envScene, 0.01, 0.1, 1000);
    this.scene.environment = this.envTarget.texture;
    previous?.dispose();
    u.disc.value = disc;
    u.flash.value = flash;
  }
}
