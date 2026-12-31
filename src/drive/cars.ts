import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { modelLoader } from '../thazin/villager';
import { floats } from '../trip/people';
import { SPECS, type Spec } from './handling';
import SHAPES from './shapes.json';

// The cars. tools/cars shapes them ahead of time: public/models/car-<style>.glb
// to stand beside and look into, low-<style>.glb for the traffic and for
// anything further off. shapes.json, written by the same tool, says how big
// each one is and where its wheels, lamps and plates are, so the game knows
// its size before the model has arrived.

export type Style = keyof typeof SHAPES;
export interface Shape {
  length: number; width: number; height: number;
  /** Wheel radius and tyre width; axles along the car, front first; half the track of each. */
  r: number; tyre: number; axles: number[]; track: number[];
  /** The right-hand lamps and door mirror. */
  head: number[]; tail: number[]; mirror: number[];
  /** x, y, z, lean, and -1 for the front or 1 for the back. */
  plates: number[][];
  /** Height of the bonnet at the foot of the windscreen, and of the roof. */
  belt: number; top: number;
  /** Along the car: foot of the windscreen, its top, top of the back window, its foot. */
  cab: number[];
  open?: boolean;
  /** Rows of seats. */
  rows: number;
}
export const shapeOf = (s: Style) => SHAPES[s] as Shape;
export const isStyle = (s: unknown): s is Style => typeof s === 'string' && s in SHAPES;

/** What each is like to drive, where it is not like the plain wagon. */
const DRIVES: Partial<Record<Style, Partial<Spec>>> = {
  micro: { top: 27, pull: 5.3, corner: 7.8 },
  hatch: { top: 32, pull: 6.7, corner: 8.8 },
  sedan: { top: 35, pull: 7, corner: 8.6 },
  suv: { top: 34, pull: 6.8, corner: 8, rough: 0.64 },
  luxsuv: { top: 37, pull: 7.7, corner: 8.1, rough: 0.66 },
  mpv: { top: 32, pull: 6.2, corner: 7.6 },
  pickup: { top: 33, pull: 6.8, corner: 7.6, rough: 0.72 },
  offroad: { top: 31, pull: 6.8, corner: 7.4, rough: 0.86 },
  coupe: { top: 40, pull: 8.6, brake: 12.5, corner: 9.7, gears: 6 },
  convertible: { top: 39, pull: 8.4, brake: 12.5, corner: 9.5, gears: 6 },
  muscle: { top: 42, pull: 9.6, corner: 8.9, loose: 8.5 },
  sport: { top: 46, pull: 10.6, brake: 14, corner: 11, gears: 6 },
  hyper: { top: 50, pull: 12.4, brake: 15, corner: 12, gears: 7, rough: 0.4 },
  limo: { top: 36, pull: 6.6, corner: 7.4 },
  van: { top: 31, pull: 5.9, corner: 7.3 },
};
const specs = new Map<Style, Spec>();
export function specOf(style: Style): Spec {
  let s = specs.get(style);
  if (!s) {
    const d = shapeOf(style);
    s = { ...SPECS.car, ...DRIVES[style], base: d.axles[1] - d.axles[0], hl: d.length / 2, hw: d.width / 2 };
    specs.set(style, s);
  }
  return s;
}

// ---------------------------------------------------------------------------
// Loading

type Parts = Map<string, THREE.BufferGeometry>;
async function parts(file: string): Promise<Parts> {
  const base = (import.meta.env.BASE_URL ?? '/').replace(/\/?$/, '/');
  const { scene } = await modelLoader().loadAsync(`${base}models/${file}.glb`);
  scene.updateMatrixWorld(true);
  const out: Parts = new Map();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) g.setAttribute(k, floats(m.geometry.getAttribute(k)));
    // three channels, whatever the file has
    const c = m.geometry.getAttribute('color');
    const rgb = new Uint8Array(c.count * 3);
    for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = Math.round(c.getComponent(i, k) * 255);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3, true));
    g.setIndex(m.geometry.getIndex());
    g.applyMatrix4(m.matrixWorld);
    out.set(m.name.replace(/_\d+$/, ''), g);
  });
  return out;
}

const full = new Map<Style, Promise<Parts | null>>();
/** Every part of the full model, by name. */
export function loadCar(style: Style) {
  let p = full.get(style);
  if (!p) {
    p = parts(`car-${style}`).catch((e) => { console.warn('car model', style, e); full.delete(style); return null; });
    full.set(style, p);
  }
  return p;
}

const light = new Map<Style, Promise<THREE.BufferGeometry | null>>();
/** The light model as a single piece; `aPart` says what is bodywork, headlamp and tail lamp. */
export function loadLight(style: Style) {
  let p = light.get(style);
  if (!p) {
    p = parts(`low-${style}`).then((all) => {
      const list = [...all].map(([name, g]) => {
        const n = g.attributes.position.count;
        const a = new Uint8Array(n * 3);
        const k = name === 'paint' ? 0 : name === 'head' ? 1 : name === 'tail' ? 2 : -1;
        if (k >= 0) for (let i = 0; i < n; i++) a[i * 3 + k] = 255;
        return g.setAttribute('aPart', new THREE.BufferAttribute(a, 3, true));
      });
      return mergeGeometries(list);
    }).catch((e) => { console.warn('car model', style, e); light.delete(style); return null; });
    light.set(style, p);
  }
  return p;
}

// ---------------------------------------------------------------------------
// The light model: a whole kind of car in one draw call, lamps and all

const LIGHT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
LIGHT.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aPart;\nattribute vec2 aLamp;\nvarying vec3 vGlow;\nvarying float vPaint;')
    .replace('#include <color_vertex>', `vColor = color;
      #ifdef USE_INSTANCING_COLOR
        vColor *= mix(vec3(1.0), instanceColor, aPart.x);
      #endif
      vPaint = aPart.x;
      vGlow = aPart.y * aLamp.x * vec3(1.0, 0.88, 0.62) + aPart.z * aLamp.y * vec3(1.0, 0.04, 0.02);`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;\nvarying float vPaint;')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.6, 0.24, vPaint);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
};

/** Room for so many light cars of one style. Set a colour and `lamp` for each. */
export function lightCars(geometry: THREE.BufferGeometry, room: number) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a);
  g.setIndex(geometry.index);
  const lamp = new THREE.InstancedBufferAttribute(new Float32Array(room * 2), 2);
  lamp.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aLamp', lamp);
  const mesh = new THREE.InstancedMesh(g, LIGHT, room);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color('#ffffff'));
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, lamp };
}

// ---------------------------------------------------------------------------
// The full model's materials. Paint and lamps are each car's own.

const glassy = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.04, transparent: true, depthWrite: false, envMapIntensity: 1.6, ...o });
export const MATS: Record<string, THREE.Material> = {
  gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14 }),
  trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }),
  chrome: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.17, metalness: 1 }),
  glass: glassy({ color: '#10171b', opacity: 0.45 }),
  tinted: glassy({ color: '#07090a', opacity: 0.86 }),
  lens: glassy({ color: '#ffffff', roughness: 0.02, opacity: 0.14 }),
  ruby: glassy({ color: '#a01008', emissive: '#ff1206', emissiveIntensity: 0, opacity: 0.45 }),
};
/** Lacquer over the colour, so that the sky lies along the car's flanks. */
export const lacquer = (color: string) => new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.4, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.15 });

/** A number plate: white on black for a private car, on red for a taxi. */
export function numberPlate(id: string, hire: boolean) {
  let n = 7;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const text = `${1 + n % 9}${'ABCDEFGHJKLMNPQR'[(n >> 4) % 16]}-${1000 + (n >> 8) % 9000}`;
  const e = document.createElement('canvas');
  e.width = 256;
  e.height = 74;
  const c = e.getContext('2d')!;
  c.fillStyle = hire ? '#a81d16' : '#0c0d0f';
  c.fillRect(0, 0, 256, 74);
  c.fillStyle = '#f4f2ea';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '600 15px system-ui, sans-serif';
  c.fillText('MANDALAY', 128, 13);
  c.font = '800 46px system-ui, sans-serif';
  c.fillText(text, 128, 47);
  const t = new THREE.CanvasTexture(e);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 });
}
export const plateGeometry = new THREE.PlaneGeometry(0.335, 0.094);
