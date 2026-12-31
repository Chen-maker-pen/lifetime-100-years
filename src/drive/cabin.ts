import * as THREE from 'three';
import { bareMaterial } from '../sky/bare';
import { shapeOf, specOf, type Shape, type Style } from './cars';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Body } from './handling';

// The inside of the car: a moulded dashboard with working dials, the wheel
// and the driver's hands on it, seats, doors, mirrors, wipers, a jasmine
// garland, and the map on the screen in the middle. Right-hand drive, as most
// cars in Myanmar are. The windows are real glass, so it shows from outside.
//
// Everything is laid out in the plain wagon's measures, and `Fit` moves it to
// where another car's windscreen, roof, doors and floor are.

/** A little light of its own: a cabin is never as black as shadow alone would make it. */
const soft = (o: THREE.MeshStandardMaterialParameters) => bareMaterial({ ...o, emissive: '#ffffff', emissiveIntensity: 0 });
const inner = (m: THREE.MeshStandardMaterial) => {
  // the glow takes the surface's own colour
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;'); };
  return m;
};
export const LINING = inner(soft({ vertexColors: true, roughness: 0.95 }));
const FITTINGS = inner(soft({ vertexColors: true, roughness: 0.72, metalness: 0.02 }));

const DASH = '#2d2f33';
const DARK = '#1b1c1f';
const CLOTH = '#5b5e63';
const DOOR = '#74706a';
const TRIMLINE = '#a5a9ad';

type V = [number, number, number];
class Kit {
  list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, hex: string) {
    const f = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(f.attributes)) if (k !== 'position' && k !== 'normal') f.deleteAttribute(k);
    const c = new THREE.Color(hex);
    const a = new Float32Array(f.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    f.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(f);
  }
  box(hex: string, w: number, h: number, d: number, at: V, turn: V = [0, 0, 0], round = 0.02) {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2.1, h / 2.1, d / 2.1));
    this.add(g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1))), hex);
  }
  /** A moulding: the outline [z, y] drawn out across the car. */
  mould(hex: string, line: [number, number][], x0: number, x1: number) {
    // Shape lies in x-y: z takes its x, and the extrusion runs across
    const s = new THREE.Shape(line.map(([z, y]) => new THREE.Vector2(-z, y)));
    this.add(new THREE.ExtrudeGeometry(s, { depth: x1 - x0 - 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }).rotateY(Math.PI / 2).translate(x0 + 0.01, 0, 0), hex);
  }
  bake() { return mergeGeometries(this.list)!; }
}

/** The wagon the cabin was drawn for: foot and top of the windscreen, bonnet height at its foot, roof, and inside of the door. */
const WAGON = { cowl: -1.13, head: -0.4, belt: 0.954, top: 1.49, half: 0.755 };
/** Between these heights things keep their size: the dials, the wheel, the hands. */
const LOW = 0.75;
const HIGH = 1.03;

class Fit {
  readonly d: Shape;
  readonly dz: number;
  /** Where the dashboard meets the windscreen. */
  readonly front: number;
  /** Across, as a share of the wagon's width. */
  readonly k: number;
  private dy: number;
  private head: number;
  private foot: number;
  private slant: (y: number) => number;
  constructor(style: Style) {
    const d = this.d = shapeOf(style);
    const [foot, top] = d.cab;
    // halfway between where the screen's foot and its top would put the driver: some feet are far down the bonnet
    this.dz = 0.5 * (foot - WAGON.cowl) + 0.5 * (top - WAGON.head);
    this.front = foot + 0.07 - this.dz;
    this.dy = d.belt - WAGON.belt;
    this.k = (d.width / 2 - 0.095) / WAGON.half;
    this.head = (d.top - HIGH - this.dy) / (WAGON.top - HIGH);
    this.foot = (LOW + this.dy - d.belt * 0.33) / (LOW - 0.31);
    this.slant = (y) => foot + (top - foot) * Math.min(1, (y - d.belt) / (d.top - d.belt));
  }
  y(y: number) { return y > HIGH ? HIGH + this.dy + (y - HIGH) * this.head : y < LOW ? LOW + this.dy + (y - LOW) * this.foot : y + this.dy; }
  at(x: number, y: number, z: number): V { return [x * this.k, this.y(y), z + this.dz]; }
  /** Room between the dashboard and the roof, as a share of the wagon's. */
  get headroom() { return this.head; }
  /** Just inside the windscreen at this height. */
  screen(y: number) { return this.slant(this.y(y)) + 0.22; }
  /** Where the seats end, in the wagon's measures. */
  get back() { return this.d.cab[3] - this.dz; }
  bend(g: THREE.BufferGeometry) {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...this.at(p.getX(i), p.getY(i), p.getZ(i)));
    return g;
  }
}

function fittings(fit: Fit) {
  const k = new Kit();
  const back = fit.back;
  const rows = fit.d.rows > 1;
  // doors and floor run from the dashboard to behind the last seat
  const z0 = -0.8, z1 = rows ? Math.min(1.9, back - 0.12) : 0.95;
  const long = z1 - z0, mid = (z0 + z1) / 2;
  // dashboard: the top slopes up from the windscreen to a soft lip, then falls away to the knees
  k.mould(DASH, [[fit.front, 0.9], [Math.min(-0.8, fit.front + 0.11), 0.945], [-0.62, 0.975], [-0.55, 0.965], [-0.53, 0.94], [-0.57, 0.86], [-0.6, 0.72], [-0.68, 0.6], [Math.min(-0.8, fit.front + 0.04), 0.6]], -0.74, 0.74);
  k.box('#8c8a84', 0.7, 0.012, 0.012, [-0.38, 0.868, -0.558], [0, 0, 0], 0.005);
  k.box(DARK, 0.5, 0.13, 0.012, [-0.42, 0.775, -0.578], [-0.18, 0, 0]); // glovebox
  k.box(TRIMLINE, 0.07, 0.014, 0.02, [-0.42, 0.825, -0.566]);
  // the hood over the dials
  k.mould(DARK, [[-0.8, 0.965], [-0.62, 1.015], [-0.46, 1.026], [-0.45, 1.016], [-0.55, 0.995], [-0.62, 0.95], [-0.78, 0.94]], 0.17, 0.55);
  for (const x of [0.165, 0.555]) k.box(DARK, 0.022, 0.14, 0.13, [x, 0.95, -0.525], [-0.3, 0, 0]);
  // middle: screen surround, vents, heater knobs, and the console down to the gear lever
  k.box(DARK, 0.27, 0.165, 0.05, [0, 0.925, -0.535], [-0.2, 0, 0], 0.015);
  for (const x of [-0.66, -0.19, 0.64]) {
    k.box(TRIMLINE, 0.115, 0.075, 0.02, [x, 0.905, -0.54], [-0.15, 0, 0], 0.012);
    k.box('#0b0b0c', 0.1, 0.06, 0.022, [x, 0.905, -0.537], [-0.15, 0, 0], 0.008);
    for (const dy of [-0.016, 0, 0.016]) k.box(DASH, 0.096, 0.005, 0.03, [x, 0.905 + dy, -0.535], [-0.35, 0, 0], 0.002);
  }
  k.mould(DARK, [[-0.62, 0.83], [-0.545, 0.83], [-0.56, 0.7], [-0.4, 0.55], [0.35, 0.53], [0.35, 0.3], [-0.62, 0.3]], -0.13, 0.13);
  for (const x of [-0.075, 0, 0.075]) k.add(new THREE.CylinderGeometry(0.022, 0.025, 0.025, 14).rotateX(Math.PI / 2 - 0.12).translate(x, 0.775, -0.54), TRIMLINE);
  k.add(new THREE.CylinderGeometry(0.008, 0.01, 0.17, 8).rotateX(0.2).translate(0, 0.62, -0.28), TRIMLINE);
  k.add(new THREE.SphereGeometry(0.027, 12, 9).translate(0, 0.71, -0.262), '#0d0d0e');
  k.box(DARK, 0.035, 0.035, 0.24, [-0.02, 0.6, 0.1], [0.25, 0, 0]);
  // floor, doors with armrest and window sill
  k.box('#26272a', 1.4, 0.03, long + 0.25, [0, 0.31, mid - 0.12]);
  for (const s of [-1, 1]) {
    k.box(DOOR, 0.05, 0.56, long, [s * 0.755, 0.64, mid]);
    k.box(DARK, 0.075, 0.03, long, [s * 0.75, 0.935, mid], [0, 0, 0], 0.014);
    for (const z of rows ? [-0.05, 0.9] : [-0.05]) {
      k.box(DASH, 0.075, 0.05, 0.5, [s * 0.715, 0.76, z + 0.05], [0, 0, 0], 0.022);
      k.box(TRIMLINE, 0.02, 0.025, 0.1, [s * 0.725, 0.86, z - 0.12], [0, 0, 0], 0.008);
    }
    // sun visors against the roof
    if (!fit.d.open) k.box('#a39e92', 0.42, 0.016, 0.15, [s * 0.32, 1.425, fit.screen(1.425) + 0.09 - fit.dz], [0.22, 0, 0], 0.007);
  }
  // seats: two in front, a bench behind
  const seat = (x: number, z: number, w: number) => {
    k.box(CLOTH, w, 0.15, 0.5, [x, 0.52, z - 0.12], [0.1, 0, 0], 0.06);
    k.box(CLOTH, w, 0.58, 0.14, [x, 0.82, z + 0.2], [0.2, 0, 0], 0.06);
  };
  for (const x of [-0.37, 0.37]) {
    seat(x, 0.3, 0.5);
    k.box(CLOTH, 0.26, 0.15, 0.09, [x, 1.16, 0.58], [0.15, 0, 0], 0.04);
    for (const s of [-1, 1]) k.box('#46494d', 0.07, 0.5, 0.18, [x + s * 0.22, 0.82, 0.47], [0.2, 0, 0], 0.03);
  }
  if (rows) {
    // as many benches as the car is long, the last against the back
    const last = Math.min(back - 0.62, 2.9);
    const n = Math.max(1, Math.floor((last - 0.3) / 0.85));
    for (let i = 1; i <= n; i++) seat(0, n > 1 ? 0.3 + (last - 0.3) * i / n : Math.min(1.15, last), 1.3);
    if (back > 2.1 && n === 1) k.box('#3a3b3e', 1.36, 0.03, 0.62, [0, 0.93, 1.68]); // luggage cover
  }
  // inside mirror on its stalk
  k.box('#191a1c', 0.31, 0.098, 0.022, [0.04, 1.335, fit.screen(1.335) - fit.dz], [0.05, 0.22, 0], 0.012);
  k.box('#191a1c', 0.014, 0.075, 0.014, [0.035, 1.395, fit.screen(1.335) - 0.015 - fit.dz], [0.2, 0, 0], 0.005);
  return fit.bend(k.bake());
}

function canvas(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const e = document.createElement('canvas');
  e.width = w;
  e.height = h;
  paint(e.getContext('2d')!);
  const t = new THREE.CanvasTexture(e);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The swing of both needles either side of upright. */
const SWING = 2.2;
/** `most` is the top of the speed dial, km/h. */
const dials = (most: number) => canvas(768, 256, (c) => {
  c.fillStyle = '#07090b';
  c.fillRect(0, 0, 768, 256);
  const dial = (x: number, most: number, by: number, label: string, red: number) => {
    c.strokeStyle = '#39434a';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(x, 130, 112, 0, Math.PI * 2);
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const steps = most / by * 2;
    for (let i = 0; i <= steps; i++) {
      const a = -SWING + i / steps * SWING * 2;
      const big = i % 2 === 0;
      c.strokeStyle = i / steps >= red ? '#ff4a30' : '#e9f2f5';
      c.lineWidth = big ? 5 : 2.5;
      c.beginPath();
      c.moveTo(x + Math.sin(a) * 104, 130 - Math.cos(a) * 104);
      c.lineTo(x + Math.sin(a) * (big ? 87 : 94), 130 - Math.cos(a) * (big ? 87 : 94));
      c.stroke();
      if (!big) continue;
      c.fillStyle = '#e9f2f5';
      c.font = '600 25px system-ui, sans-serif';
      c.fillText(String(i / 2 * by), x + Math.sin(a) * 67, 130 - Math.cos(a) * 67);
    }
    c.fillStyle = '#7fd4e8';
    c.font = '600 19px system-ui, sans-serif';
    c.fillText(label, x, 200);
  };
  dial(200, 8, 1, 'x1000 r/min', 0.8);
  dial(568, most, most / 8, 'km/h', 2);
  c.fillStyle = '#59e07a';
  c.font = '600 22px system-ui, sans-serif';
  c.fillText('D', 384, 96);
  c.fillStyle = '#ffb02e';
  c.fillRect(350, 150, 68, 7);
  c.fillStyle = '#9fb0b8';
  c.font = '15px system-ui, sans-serif';
  c.fillText('E        F', 384, 176);
});

interface Shared { sign: THREE.Texture; view: THREE.MeshStandardMaterial; rim: THREE.BufferGeometry; }
let shared: Shared | null = null;
const fits = new Map<Style, THREE.BufferGeometry>();
const faces = new Map<number, THREE.MeshBasicMaterial>();

const SKIN = inner(soft({ color: '#a8714c', roughness: 0.7 }));
const SHIRT = inner(soft({ color: '#e6e2d6', roughness: 0.9 }));
const HAIR = bareMaterial({ color: '#14110e', roughness: 0.6 });
const RIM = inner(soft({ vertexColors: true, roughness: 0.5 }));
const RUBBER = bareMaterial({ color: '#0c0d0e', roughness: 0.6 });
const PETAL = inner(soft({ color: '#f6f1df', roughness: 0.8 }));
const NEEDLE = new THREE.MeshBasicMaterial({ color: '#ff5a2a' });

const WHEEL = { at: new THREE.Vector3(0.36, 0.905, -0.31), tilt: -0.42, r: 0.183 };

function rimGeometry() {
  const k = new Kit();
  k.add(new THREE.TorusGeometry(WHEEL.r, 0.0155, 12, 48), '#17181a');
  k.box('#212326', 0.13, 0.1, 0.035, [0, -0.005, 0.0], [0, 0, 0], 0.017);
  for (const s of [-1, 1]) {
    k.box('#212326', 0.12, 0.034, 0.018, [s * 0.115, 0.008, -0.004], [0, 0, s * -0.12], 0.008);
    k.box(TRIMLINE, 0.045, 0.01, 0.02, [s * 0.1, 0.012, 0.002], [0, 0, s * -0.12], 0.004);
  }
  k.box('#212326', 0.045, 0.12, 0.016, [0, -0.115, -0.004], [0, 0, 0], 0.008);
  k.add(new THREE.TorusGeometry(0.017, 0.004, 6, 18).translate(0, 0, 0.019), '#d5d9dc');
  return k.bake();
}

export class Cabin {
  readonly root = new THREE.Group();
  /** Small things nobody can make out from across the road. */
  private small = new THREE.Group();
  private dial: number;
  private wheel = new THREE.Group();
  private speed: THREE.Mesh;
  private revs: THREE.Mesh;
  private hands: { hand: THREE.Object3D; arm: THREE.Mesh; at: number; elbow: THREE.Vector3 }[] = [];
  private driver = new THREE.Group();
  private arms = new THREE.Group();
  private wipers: THREE.Object3D[] = [];
  private garland = new THREE.Group();
  private sign: THREE.Mesh;
  private map: THREE.MeshBasicMaterial;
  private mapT = 0;
  private wipe = 0;
  private swing = 0;
  private swingV = 0;
  private was = 0;

  /** The driver's eyes in a car of this style, far enough back for both door mirrors to be in view. */
  static eye(style: Style) {
    const fit = new Fit(style);
    // under a low roof the driver slides down and forward, or the roof would hide the mirror beside them
    const low = Math.max(0, 1 - fit.headroom);
    const [x, y, z] = fit.at(0.36, 1.25, 0.36 - 0.25 * low);
    return new THREE.Vector3(x, y - 0.22 * low, z);
  }

  constructor(style: Style) {
    const fit = new Fit(style);
    const d = fit.d;
    this.dial = specOf(style).top > 38 ? 240 : 160;
    shared ??= {
      rim: rimGeometry(),
      // what lies behind, as a mirror this small shows it: sky, a line of roofs and trees, and the road running away
      view: bareMaterial({
        roughness: 0.25, map: canvas(256, 128, (c) => {
          const g = c.createLinearGradient(0, 0, 0, 128);
          for (const [k, v] of [[0, '#a9c3d6'], [0.46, '#dbe2df'], [0.47, '#8b8f8a'], [1, '#55585a']] as const) g.addColorStop(k, v);
          c.fillStyle = g;
          c.fillRect(0, 0, 256, 128);
          for (let i = 0; i < 34; i++) {
            const k = i / 33;
            const off = Math.abs(k - 0.5) * 2;
            const h = 6 + off * off * 46 + (i * 37 % 11);
            c.fillStyle = ['#7d8a72', '#8f8478', '#a39685', '#5f7058'][i * 7 % 4];
            c.fillRect(k * 248, 62 - h, 11, h + off * 22);
          }
          c.fillStyle = '#d8d3c0';
          for (let i = 0; i < 5; i++) c.fillRect(127 - i * 0.6, 66 + i * i * 3.4, 2 + i * 1.2, 2 + i * 2);
        }),
      }),
      sign: canvas(256, 80, (c) => { c.fillStyle = '#ffd23a'; c.fillRect(0, 0, 256, 80); c.fillStyle = '#15171a'; c.font = '800 60px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TAXI', 128, 43); }),
    };
    const put = (g: THREE.BufferGeometry, m: THREE.Material, at: V = [0, 0, 0], turn: V = [0, 0, 0], to: THREE.Object3D = this.root) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(...at);
      o.rotation.set(...turn);
      to.add(o);
      return o;
    };
    if (!fits.has(style)) fits.set(style, fittings(fit));
    put(fits.get(style)!, FITTINGS).receiveShadow = true;
    // the driver's place keeps its size and only moves
    const place = new THREE.Group();
    place.position.set(0.36 * (fit.k - 1), d.belt - WAGON.belt, fit.dz);
    this.root.add(place, this.small);
    if (!faces.has(this.dial)) faces.set(this.dial, new THREE.MeshBasicMaterial({ map: dials(this.dial), toneMapped: false }));

    // dials, tilted up to the driver's eyes
    const panel = new THREE.Group();
    panel.position.set(0.36, 0.952, -0.498);
    panel.rotation.x = -0.36;
    place.add(panel);
    put(new THREE.PlaneGeometry(0.345, 0.115), faces.get(this.dial)!, [0, 0, 0], [0, 0, 0], panel);
    const needle = new THREE.PlaneGeometry(0.0028, 0.045).translate(0, 0.017, 0);
    this.revs = put(needle, NEEDLE, [-0.0827, -0.001, 0.002], [0, 0, 0], panel);
    this.speed = put(needle, NEEDLE, [0.0827, -0.001, 0.002], [0, 0, 0], panel);

    // the screen in the middle carries the corner map
    this.map = new THREE.MeshBasicMaterial({ color: '#0d1a22', toneMapped: false });
    put(new THREE.PlaneGeometry(0.235, 0.132), this.map, fit.at(0, 0.927, -0.508), [-0.2, 0, 0], this.small);

    // steering wheel
    const hold = new THREE.Group();
    hold.position.copy(WHEEL.at);
    hold.rotation.x = WHEEL.tilt;
    place.add(hold);
    hold.add(this.wheel);
    put(shared.rim, RIM, [0, 0, 0], [0, 0, 0], this.wheel);
    put(new THREE.CylinderGeometry(0.03, 0.04, 0.2, 12).rotateX(Math.PI / 2), RUBBER, [0, 0, -0.11], [0, 0, 0], hold);
    for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.006, 0.009, 0.13, 8), RUBBER, [s * 0.085, 0.02, -0.06], [0, 0, s * 1.35], hold);

    // the driver's hands and forearms
    place.add(this.arms);
    for (const s of [-1, 1]) {
      const hand = new THREE.Group();
      put(new RoundedBoxGeometry(0.06, 0.085, 0.045, 3, 0.02), SKIN, [s * 0.008, 0, 0.018], [0, 0, 0], hand);
      for (let i = 0; i < 4; i++) put(new THREE.CapsuleGeometry(0.0095, 0.035, 3, 8), SKIN, [-s * 0.012, 0.03 - i * 0.02, -0.014], [0, 0.4 * s, Math.PI / 2], hand);
      put(new THREE.CapsuleGeometry(0.011, 0.035, 3, 8), SKIN, [-s * 0.018, 0.04, 0.022], [0, 0, s * 0.7], hand);
      this.arms.add(hand);
      const arm = put(new THREE.CylinderGeometry(0.03, 0.046, 1, 14), SKIN, [0, 0, 0], [0, 0, 0], this.arms);
      put(new THREE.CylinderGeometry(0.056, 0.066, 0.42, 14), SHIRT, [0, -0.32, 0], [0, 0, 0], arm);
      this.hands.push({ hand, arm, at: s > 0 ? 0.42 : Math.PI - 0.42, elbow: new THREE.Vector3(0.36 + s * 0.27, 0.74, 0.16) });
    }
    // and the rest of the driver, for whoever looks in from the road
    put(new THREE.CapsuleGeometry(0.155, 0.3, 5, 14).scale(1.25, 1, 0.75), SHIRT, [0.36, 0.84, 0.32], [0.16, 0, 0], this.driver);
    put(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 10), SKIN, [0.36, 1.13, 0.31], [0, 0, 0], this.driver);
    put(new THREE.SphereGeometry(0.098, 18, 14).scale(0.86, 1.12, 1), SKIN, [0.36, 1.25, 0.29], [0, 0, 0], this.driver);
    put(new THREE.SphereGeometry(0.106, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.9, 1.12, 1.05), HAIR, [0.36, 1.258, 0.302], [0.35, 0, 0], this.driver);
    // a low roof means a driver who sits low
    this.driver.scale.y = Math.min(1, (d.top - 0.06 - (d.belt - WAGON.belt)) / 1.4);
    place.add(this.driver);

    // mirrors: the inside one, and the glass set in the housings on the doors
    // each shows its own part of the one picture of what is behind, left and right as in a looking-glass
    const glass = (w: number, h: number, u0: number, u1: number, v: number) => {
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), 0.5 + (uv.getY(i) - 0.5) * v);
      return g;
    };
    // its housing is as tall as the roof of this car leaves room for
    const tall = fit.y(1.375) - fit.y(1.295);
    this.mirrors.push(put(glass(0.29 * fit.k, tall, 0.74, 0.26, Math.min(1, tall * 7.2)), shared.view, [0.0425 * fit.k, fit.y(1.335), fit.screen(1.335) + 0.02], [0.05, 0.22, 0], this.small));
    const [mx, my, mz] = d.mirror;
    // the door mirrors' glass is turned in towards the driver, the far one more, in a black surround
    for (const s of [-1, 1]) {
      const turn = s > 0 ? -0.08 : 0.3;
      const at: V = [s * (mx - 0.012), my, mz + (s > 0 ? 0.03 : 0.042)];
      put(new RoundedBoxGeometry(0.176, 0.114, 0.03, 2, 0.014), RUBBER, [at[0], at[1], at[2] - 0.017], [0, turn, 0], this.small);
      this.mirrors.push(put(s > 0 ? glass(0.16, 0.1, 0.42, 0.1, 0.8) : glass(0.16, 0.1, 0.9, 0.58, 0.8), shared.view, at, [0, turn, 0], this.small));
    }

    // wipers lying along the foot of the windscreen
    for (const x of [-0.42, 0.28]) {
      const arm = new THREE.Group();
      arm.position.set(x * fit.k, d.belt + 0.011, d.cab[0] + 0.055);
      arm.rotation.x = -Math.atan2(d.cab[1] - d.cab[0], d.top - d.belt);
      const blade = new THREE.Group();
      put(new THREE.BoxGeometry(0.42, 0.012, 0.008), RUBBER, [0.27, 0.012, 0.02], [0, 0, 0], blade);
      put(new THREE.BoxGeometry(0.3, 0.008, 0.01), RUBBER, [0.15, 0, 0.026], [0, 0, 0.04], blade);
      arm.add(blade);
      this.small.add(arm);
      this.wipers.push(blade);
    }

    // jasmine for luck, hung from the mirror
    this.garland.position.set(0.035, fit.y(1.3), fit.screen(1.335));
    const buds: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2;
      buds.push(new THREE.SphereGeometry(0.0085, 6, 5).translate(Math.sin(a) * 0.026, -0.055 + Math.cos(a) * 0.045, (i % 2) * 0.006));
    }
    for (let i = 0; i < 4; i++) buds.push(new THREE.SphereGeometry(0.008, 6, 5).translate((i % 2) * 0.008, -0.108 - i * 0.012, 0));
    put(mergeGeometries(buds)!, PETAL, [0, 0, 0], [0, 0, 0], this.garland);
    this.garland.scale.setScalar(0.72);
    this.small.add(this.garland);

    // the sign on the roof
    const face = new THREE.MeshBasicMaterial({ map: shared.sign });
    const side = bareMaterial({ color: '#ffd23a', roughness: 0.4 });
    this.sign = put(new THREE.BoxGeometry(0.4, 0.125, 0.12), side, [0, d.top + 0.11, (d.cab[1] + d.cab[2]) / 2 - 0.3]);
    this.sign.material = [side, side, side, side, face, face];
    this.sign.visible = false;
    this.driver.visible = this.arms.visible = false;
    this.pose(0);
  }

  /** Seen from close enough to make out the needles. */
  detail(on: boolean) { this.small.visible = on; }

  private view = false;
  private mirrors: THREE.Mesh[] = [];
  /** From the driver's seat the mirrors show what is really behind. */
  inside(on: boolean, mirrors?: THREE.Material) {
    this.view = on;
    for (const m of this.mirrors) m.material = on && mirrors ? mirrors : shared!.view;
  }

  private rim = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private readonly tilt = new THREE.Euler(WHEEL.tilt, 0, 0);
  private readonly y = new THREE.Vector3(0, 1, 0);

  /** Turns the wheel, and the hands with it as far as arms go; past that they let it slip through. */
  private pose(turn: number) {
    this.wheel.rotation.z = turn;
    const with_ = Math.max(-0.85, Math.min(0.85, turn));
    for (const { hand, arm, at, elbow } of this.hands) {
      const a = at + with_;
      this.rim.set(Math.cos(a) * WHEEL.r, Math.sin(a) * WHEEL.r, 0.004).applyEuler(this.tilt).add(WHEEL.at);
      hand.position.copy(this.rim);
      hand.rotation.set(WHEEL.tilt, 0, a - (at > 1.6 ? Math.PI : 0));
      this.rim.z += 0.035;
      this.dir.subVectors(this.rim, elbow);
      arm.scale.y = this.dir.length();
      arm.position.copy(elbow).addScaledVector(this.dir, 0.5);
      arm.quaternion.setFromUnitVectors(this.y, this.dir.normalize());
    }
  }

  live(dt: number, b: Body, o: { wet: number; light: number; driven: boolean; hired?: boolean }) {
    const glow = 0.1 + 0.3 * o.light;
    for (const m of [LINING, FITTINGS, SKIN, SHIRT, RIM, PETAL]) m.emissiveIntensity = glow;
    this.arms.visible = o.driven;
    this.driver.visible = o.driven && !this.view;
    this.sign.visible = !!o.hired;
    this.pose(b.steer * 4.5);
    const set = (m: THREE.Mesh, k: number) => { m.rotation.z += (SWING - Math.min(1, Math.max(0, k)) * SWING * 2 - m.rotation.z) * Math.min(1, dt * 12); };
    set(this.speed, Math.abs(b.v) * 3.6 / this.dial);
    set(this.revs, o.driven ? 0.1 + b.rpm * 0.72 : 0);
    // wipers beat in the rain and finish their stroke when it stops
    if (o.driven && (o.wet > 0.25 || this.wipe % 1 > 0.02)) this.wipe += dt * 0.85; else this.wipe = 0;
    const w = (1 - Math.cos(this.wipe * Math.PI * 2)) / 2 * 1.75;
    for (const q of this.wipers) q.rotation.z = w;
    // the garland is a small pendulum
    const push = (b.v - this.was) / Math.max(dt, 1e-3);
    this.was = b.v;
    const side = b.v * b.v * Math.tan(b.steer) / 2.55;
    this.swingV += (-this.swing * 60 + Math.max(-9, Math.min(9, side)) * 3.4 - this.swingV * 2.4) * dt;
    this.swing += this.swingV * dt;
    this.garland.rotation.z = Math.max(-0.9, Math.min(0.9, this.swing));
    this.garland.rotation.x += (Math.max(-0.4, Math.min(0.4, push * 0.04)) - this.garland.rotation.x) * Math.min(1, dt * 5);
    if (!this.view) return;
    this.mapT -= dt;
    if (this.mapT > 0) return;
    this.mapT = 0.25;
    if (!this.map.map) {
      const e = document.querySelector<HTMLCanvasElement>('#minimap');
      if (!e?.width) return;
      const t = new THREE.CanvasTexture(e);
      t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      t.repeat.set(0.8, 0.45);
      t.offset.set(0.1, 0.275);
      this.map.map = t;
      this.map.color.set('#ffffff');
      this.map.needsUpdate = true;
    }
    this.map.map!.needsUpdate = true;
  }
}
