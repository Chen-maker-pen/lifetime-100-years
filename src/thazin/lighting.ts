import * as THREE from 'three';

export type LightName = 'day' | 'sunset' | 'night';
export const LIGHTS: LightName[] = ['day', 'sunset', 'night'];

/** The light for a clock hour, the same in every chapter. */
export function lightFor(hour: number): LightName {
  if (hour >= 19.3 || hour < 5.2) return 'night';
  if (hour >= 17.2 || hour < 6.6) return 'sunset';
  return 'day';
}

interface Preset {
  elevation: number; azimuth: number;
  sun: string; sunIntensity: number;
  hemiSky: string; hemiGround: string; hemiIntensity: number;
  skyTop: string; skyHorizon: string; skyBottom: string; glow: number; disc: number; clouds: string; cloudAmount: number;
  fog: string; fogDensity: number;
  exposure: number; environment: number; lanterns: number;
  water: string;
}

// Sunset is matched to the menu artwork: low warm sun over the paddies,
// peach horizon, blue-violet sky above and hazy green hills.
const PRESETS: Record<LightName, Preset> = {
  day: {
    elevation: 58, azimuth: -25, sun: '#fff1dc', sunIntensity: 3.1,
    hemiSky: '#c3dbf2', hemiGround: '#7a6a48', hemiIntensity: 1.05,
    skyTop: '#3f7ac0', skyHorizon: '#cfe2ee', skyBottom: '#9fb39a', glow: 0.35, disc: 0.6, clouds: '#ffffff', cloudAmount: 0.55,
    fog: '#c6d8e2', fogDensity: 0.0026, exposure: 1.0, environment: 0.75, lanterns: 0, water: '#4f6460',
  },
  sunset: {
    elevation: 7, azimuth: -18, sun: '#ffa25a', sunIntensity: 2.7,
    hemiSky: '#f0b48a', hemiGround: '#4d3a26', hemiIntensity: 0.72,
    skyTop: '#55709f', skyHorizon: '#ffb070', skyBottom: '#6d5a44', glow: 1.25, disc: 3.5, clouds: '#ff9e6a', cloudAmount: 0.7,
    fog: '#d9a07a', fogDensity: 0.0042, exposure: 1.08, environment: 0.95, lanterns: 0.35, water: '#5b5048',
  },
  night: {
    elevation: 38, azimuth: 150, sun: '#9fb6ff', sunIntensity: 0.38,
    hemiSky: '#23345a', hemiGround: '#0c0e12', hemiIntensity: 0.42,
    skyTop: '#03081a', skyHorizon: '#16233f', skyBottom: '#0b0f18', glow: 0.25, disc: 0.4, clouds: '#2c3a5a', cloudAmount: 0.35,
    fog: '#111a2c', fogDensity: 0.0085, exposure: 1.2, environment: 0.3, lanterns: 1, water: '#1c2430',
  },
};

const skyVertex = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const skyFragment = `
uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom;
uniform vec3 sunColor; uniform vec3 sunDir; uniform vec3 cloudColor;
uniform float glow; uniform float disc; uniform float cloudAmount; uniform float time; uniform float stars;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0; float w = 0.5; for (int i = 0; i < 4; i++) { s += noise(p) * w; p *= 2.03; w *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.5)) : mix(horizon, bottom, smoothstep(0.0, -0.2, h));
  float s = max(dot(d, sunDir), 0.0);
  col += sunColor * (pow(s, 8.0) * 0.35 + pow(s, 2.5) * 0.12) * glow;
  col += sunColor * smoothstep(0.9993, 0.9997, s) * disc;
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.12) * 1.4 + vec2(time * 0.004, 0.0);
    float c = smoothstep(0.5, 0.8, fbm(uv)) * smoothstep(0.0, 0.25, h);
    vec3 lit = mix(cloudColor, sunColor, pow(s, 3.0) * 0.6);
    col = mix(col, lit, c * cloudAmount);
    float star = step(0.9975, hash(floor(d.xz / (h + 0.3) * 300.0))) * stars * smoothstep(0.1, 0.4, h);
    col += vec3(star);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
      sunColor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, cloudColor: { value: new THREE.Color() },
      glow: { value: 1 }, disc: { value: 1 }, cloudAmount: { value: 0.5 }, time: { value: 0 }, stars: { value: 0 },
    },
  });
}

interface Lantern { light: THREE.PointLight; base: number; }

export class Lighting {
  readonly sun = new THREE.DirectionalLight('#ffffff', 1);
  readonly hemi = new THREE.HemisphereLight('#ffffff', '#000000', 1);
  readonly fog = new THREE.FogExp2('#ffffff', 0.005);
  readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private envScene = new THREE.Scene();
  private envSky: THREE.Mesh;
  private pmrem: THREE.PMREMGenerator;
  private envTarget?: THREE.WebGLRenderTarget;
  private from: Preset;
  private to: Preset;
  private current: Preset;
  private t = 1;
  name: LightName;
  readonly sunDir = new THREE.Vector3();

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene,
    private lanterns: Lantern[], private lanternGlow: THREE.MeshStandardMaterial,
    private water: THREE.MeshStandardMaterial, initial: LightName) {
    this.name = initial;
    this.from = this.to = { ...PRESETS[initial] };
    this.current = { ...PRESETS[initial] };
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -26;
    cam.right = cam.top = 26;
    cam.near = 1;
    cam.far = 160;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = this.fog;
    const material = createSkyMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), material);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1000;
    scene.add(this.sky);
    this.envSky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), material);
    this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.apply(this.current);
    this.bakeEnvironment();
  }

  set(name: LightName) {
    if (name === this.name && this.t >= 1) return;
    this.name = name;
    this.from = { ...this.current };
    this.to = PRESETS[name];
    this.t = 0;
  }

  cycle() {
    this.set(LIGHTS[(LIGHTS.indexOf(this.name) + 1) % LIGHTS.length]);
  }

  /** Moves the sun and its shadow box with the player so shadows stay sharp. */
  update(dt: number, time: number, focus: THREE.Vector3) {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / 1.6);
      const k = this.t * this.t * (3 - 2 * this.t);
      this.current = blend(this.from, this.to, k);
      this.apply(this.current);
      if (this.t >= 1) this.bakeEnvironment();
    }
    this.sky.material.uniforms.time.value = time;
    this.sky.position.copy(focus);
    const texel = 52 / 2048;
    const fx = Math.round(focus.x / texel) * texel;
    const fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.set(fx, focus.y, fz).addScaledVector(this.sunDir, 80);
    const flicker = 1 + Math.sin(time * 9.1) * 0.04 + Math.sin(time * 23.7) * 0.03;
    for (const l of this.lanterns) l.light.intensity = l.base * this.current.lanterns * flicker;
    this.lanternGlow.emissiveIntensity = 0.2 + this.current.lanterns * 2.2 * flicker;
  }

  private apply(p: Preset) {
    const el = THREE.MathUtils.degToRad(p.elevation);
    const az = THREE.MathUtils.degToRad(p.azimuth);
    this.sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
    this.sun.color.set(p.sun);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.set(p.hemiSky);
    this.hemi.groundColor.set(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;
    this.fog.color.set(p.fog);
    this.fog.density = p.fogDensity;
    this.renderer.toneMappingExposure = p.exposure;
    this.scene.environmentIntensity = p.environment;
    this.water.color.set(p.water);
    const u = this.sky.material.uniforms;
    u.top.value.set(p.skyTop);
    u.horizon.value.set(p.skyHorizon);
    u.bottom.value.set(p.skyBottom);
    u.sunColor.value.set(p.sun);
    u.cloudColor.value.set(p.clouds);
    u.sunDir.value.copy(this.sunDir);
    u.glow.value = p.glow;
    u.disc.value = p.disc;
    u.cloudAmount.value = p.cloudAmount;
    u.stars.value = this.name === 'night' ? Math.max(0, p.lanterns - 0.5) * 2 : 0;
  }

  private bakeEnvironment() {
    const previous = this.envTarget;
    this.envTarget = this.pmrem.fromScene(this.envScene, 0.02, 0.1, 1000);
    this.scene.environment = this.envTarget.texture;
    previous?.dispose();
  }
}

function blend(a: Preset, b: Preset, t: number): Preset {
  const out = { ...b };
  const c1 = new THREE.Color();
  const c2 = new THREE.Color();
  for (const key of Object.keys(b) as (keyof Preset)[]) {
    const av = a[key];
    const bv = b[key];
    if (typeof av === 'number' && typeof bv === 'number') {
      if (key === 'azimuth') {
        let d = bv - av;
        d = ((d + 540) % 360) - 180;
        (out[key] as number) = av + d * t;
      } else (out[key] as number) = av + (bv - av) * t;
    } else if (typeof av === 'string' && typeof bv === 'string') {
      (out[key] as string) = '#' + c1.set(av).lerp(c2.set(bv), t).getHexString();
    }
  }
  return out;
}
