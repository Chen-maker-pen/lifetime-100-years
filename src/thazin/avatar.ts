import * as THREE from 'three';
import { acting, clock, type Gesture } from '../audio/acting';
import { bare, bareMaterial } from '../sky/bare';
import { featuresOf, type Features } from './faces';
import { makeFlesh, makePaint, splash } from './flesh';
import { GESTURES, HEADS, type ArmPose } from './gestures';
import { pickStance, STANCES } from './stance';
import { isPlayer, Retarget, SHORT_LEG, whenVillager, type ModelName } from './villager';

// A villager: the rigged Blender body (src/thazin/villager.ts) posed from a
// skeleton of shaped parts (tapered limbs with elbows, knees and ankles, a
// torso, a head). The shaped parts are only seen until the model has loaded.
// Everyone, the player included, is dressed: a shirt (or a blouse, or an
// eingyi under a taikpon jacket for elders) worn over a longyi.
//
// The walk is driven by distance: during stance the planted foot moves back
// exactly as far as the body moves forward, so feet do not slide.

const LEG = 0.86; // hip to sole
const THIGH = 0.43;
const SHIN = LEG - THIGH;
const HIP_Y = 0.9;
const UPPER_ARM = 0.29;
const FOREARM = 0.25;
/** How far resting arms stand off the body (ARM_OUT in tools/blender/build_villagers.py). */
const ARM_REST = 0.15;
/** The joints are laid out for a grown-up of ordinary build. The people are shorter: everything below the head, from the shoulders to the stride, by this much. */
export const SMALL = SHORT_LEG / LEG;
/** Upper eyelid travel of a blink, radians. */
const LID = 0.55;
/** The models' skin maps are stored as skin / mean skin times this (SKIN_MID in tools/blender/textures.py). */
export const SKIN_MID = 0.5;
/** The villagers' complexions were written down for older, darker models: this brings them to the players'. */
export const FAIR = 1.42;
/** The longyi weaves are stored at half brightness, so light threads can be lighter than the cloth's colour. */
export const WEAVE_MID = 0.5;
/** And these are dyed a little lighter than the cloth the colours were first chosen for. */
export const DENIM = 1.5;

/** What the curse does to skin, stored like the skin itself. */
const DEAD = new THREE.Color('#5d7468').multiplyScalar(1 / SKIN_MID);
/** The glow over the eyes of the turned: one small soft dot for everybody. */
const EMBER = (() => {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.min(1, Math.hypot(i % n - 15.5, Math.floor(i / n) - 15.5) / 15.5);
    data.set([255, 255, 255, 255 * Math.pow(1 - r, 2.6)], i * 4);
  }
  const map = new THREE.DataTexture(data, n, n);
  map.needsUpdate = true;
  return new THREE.SpriteMaterial({ map, color: new THREE.Color(5, 0.12, 0.05), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
})();

/** A warm mid-brown, as people in the Dry Zone are. */
export const SKIN = '#b07a55';

export type Hold = 'none' | 'pole' | 'shoulder' | 'both';
export type Work = 'none' | 'bend' | 'pour' | 'cut' | 'push' | 'hand' | 'sit' | 'hammer' | 'plough' | 'lead' | 'fill' | 'eat' | 'lurch' | 'reach' | 'held' | 'swing';

export interface Look {
  /** 'farmer' wears the conical hat by default; both wear a shirt and longyi. */
  outfit?: 'farmer' | 'longyi';
  /** Default: one of a few complexions, by the clothes' colours. */
  skin?: string;
  shirt?: string;
  longyi?: string;
  /** The elder's taikpon jacket. */
  jacket?: string;
  hat?: boolean;
  /** Grey hair and a slight stoop. */
  old?: boolean;
  build?: number;
  /** Which rigged body to wear (default: elder when old, else one of the two men, by the clothes' colours); false keeps the built-in figure. */
  model?: ModelName | false;
  /** What makes the face and the head their own; whatever is not said is chosen by the clothes' colours. */
  face?: Features;
}

/** Complexions of the Dry Zone, from field-brown to fair. */
const TONES = ['#b07a55', '#9c6846', '#a87250', '#bb8660', '#8e5c3d'];

/** A number from the clothes, so the same clothes always give the same person and nobody changes face between chapters. */
function identity(look: Look) {
  let h = 7;
  for (const c of `${look.shirt}${look.longyi}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function pickModel(look: Look): ModelName {
  if (look.model === 'woman' && look.old) return 'grandmother';
  if (look.model) return look.model;
  if (look.old) return 'elder';
  return identity(look) % 5 < 3 ? 'farmer' : 'man';
}

/** The joints a body is posed by, for whoever poses it from outside (src/curse/body.ts). Left is first. */
export interface Rig { root: THREE.Group; body: THREE.Group; upper: THREE.Group; head: THREE.Group; arms: Arm[]; legs: Leg[]; }

interface Leg { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group; phase: number; }
interface Arm { shoulder: THREE.Group; elbow: THREE.Group; wrist: THREE.Group; side: number; }

/** Smooth limb along -y: radii are sampled from top to bottom. */
function limb(length: number, radii: number[], segments = 12) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.0001, 0)];
  radii.forEach((r, i) => pts.push(new THREE.Vector2(r, -length * i / (radii.length - 1))));
  pts.push(new THREE.Vector2(0.0001, -length));
  const g = new THREE.LatheGeometry(pts, segments);
  g.computeVertexNormals();
  return g;
}

/** Soft, blotchy skin so it does not read as plastic. */
function skinTexture(base: string) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  let s = 7;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 900; i++) {
    const shade = r() < 0.5 ? 'rgba(60,30,15,' : 'rgba(255,220,190,';
    c.fillStyle = `${shade}${(0.01 + r() * 0.025).toFixed(3)})`;
    c.beginPath();
    c.arc(r() * size, r() * size, 0.5 + r() * 3, 0, Math.PI * 2);
    c.fill();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Woven bamboo for the conical hat (ခမောက်). */
function weaveTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#b8955a';
  c.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const over = ((x + y) / 8) % 2 === 0;
      c.fillStyle = over ? '#c9a868' : '#9c7a44';
      c.fillRect(x + 1, y + 1, over ? 7 : 6, over ? 6 : 7);
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 2);
  return t;
}

const shared: { hat?: THREE.Texture } = {};

const TORSO: [number, number][] = [
  [0.0001, 0.86], [0.125, 0.88], [0.13, 0.95], [0.122, 1.03], [0.13, 1.12], [0.15, 1.22], [0.163, 1.3],
  [0.165, 1.38], [0.14, 1.44], [0.085, 1.48], [0.0001, 1.49],
];

/**
 * Bare torso skin with the lean muscle painted in as soft shading (chest,
 * breastbone, abdominals, ribs), so the body stays one smooth surface.
 */
function torsoTexture(base: string) {
  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  c.fillStyle = base;
  c.fillRect(0, 0, W, H);
  // v runs along the lathe profile by point index; find v for a height
  const vAt = (y: number) => {
    for (let i = 1; i < TORSO.length; i++) {
      const [, y0] = TORSO[i - 1];
      const [, y1] = TORSO[i];
      if (y <= y1) return (i - 1 + (y - y0) / (y1 - y0)) / (TORSO.length - 1);
    }
    return 1;
  };
  const Y = (y: number) => H - vAt(y) * H;
  const X = (u: number) => u * W; // front of the body is u = 0.5
  c.filter = 'blur(3px)';
  c.strokeStyle = 'rgba(40,18,8,0.32)';
  c.lineWidth = 5;
  // lower edge of each pectoral
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(X(0.5 + side * 0.012), Y(1.36));
    c.quadraticCurveTo(X(0.5 + side * 0.06), Y(1.22), X(0.5 + side * 0.15), Y(1.33));
    c.stroke();
  }
  // breastbone and the line down the belly
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(X(0.5), Y(1.42));
  c.lineTo(X(0.5), Y(0.95));
  c.stroke();
  // abdominal rows
  c.lineWidth = 3;
  for (const y of [1.17, 1.1, 1.03]) {
    c.beginPath();
    c.moveTo(X(0.455), Y(y));
    c.quadraticCurveTo(X(0.5), Y(y - 0.012), X(0.545), Y(y));
    c.stroke();
  }
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(X(0.5 + side * 0.06), Y(1.2));
    c.quadraticCurveTo(X(0.5 + side * 0.075), Y(1.05), X(0.5 + side * 0.055), Y(0.92));
    c.stroke();
    // ribs along the side
    c.lineWidth = 2.5;
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.moveTo(X(0.5 + side * 0.1), Y(1.25 - k * 0.04));
      c.quadraticCurveTo(X(0.5 + side * 0.14), Y(1.24 - k * 0.04 - 0.02), X(0.5 + side * 0.19), Y(1.24 - k * 0.045));
      c.stroke();
    }
    // hip lines toward the waist
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(X(0.5 + side * 0.13), Y(1.0));
    c.quadraticCurveTo(X(0.5 + side * 0.09), Y(0.92), X(0.5 + side * 0.04), Y(0.88));
    c.stroke();
  }
  // highlights on the chest and shoulders
  c.fillStyle = 'rgba(255,215,180,0.08)';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.ellipse(X(0.5 + side * 0.065), Y(1.31), 16, 12, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = 'rgba(30,12,6,0.4)';
  c.beginPath();
  c.ellipse(X(0.5), Y(0.98), 2.5, 3.5, 0, 0, Math.PI * 2); // navel
  c.fill();
  // spine groove on the back
  c.strokeStyle = 'rgba(40,18,8,0.25)';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(X(0.0), Y(1.44));
  c.lineTo(X(0.0), Y(0.9));
  c.moveTo(X(1.0), Y(1.44));
  c.lineTo(X(1.0), Y(0.9));
  c.stroke();
  c.filter = 'none';
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Avatar {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  /** Torso, head and arms; pivots at the hips so the villager can bend. */
  readonly upper = new THREE.Group();
  /** Empty group at the right hand, for tools. */
  readonly hand = new THREE.Group();
  /** Empty group at the left hand. */
  readonly leftHand = new THREE.Group();
  readonly head = new THREE.Group();
  /** What the character is carrying, which changes the arm pose. */
  hold: Hold = 'none';
  /** The job being done, if any. */
  work: Work = 'none';
  /** Sitting at pedals: how far round they are, rad; null when there are none. */
  pedal: number | null = null;
  /** Sitting with the hands on handlebars, which are lower and further apart than reins. */
  bars = false;
  /** Poses the joints after the walk and the work have, every frame it is set. */
  act: ((rig: Rig, dt: number) => void) | null = null;
  /** Eyes shut. */
  asleep = false;
  private acted = false;
  /** Whose body this is, by the name their lines carry: it speaks with its mouth and hands when they do. */
  who = '';
  /** Seated with nothing to hold, so the hands are free to talk. */
  lounging = false;
  /** The player's own body, which does not look at itself. */
  static me: Avatar | null = null;
  /** Where the player's eyes are, for people to look at; null when there is no one to be seen. */
  static eye: THREE.Vector3 | null = null;
  /** Whoever spoke last, for those standing by to turn to. */
  private static floor: { by: Avatar; at: THREE.Vector3; until: number } | null = null;
  private once: { gesture: Gesture; t: number; long: number } | null = null;
  /** The gesture being made, how fully, and how fully the hands may. */
  private doing: Gesture = 'talk';
  private doingT = 0;
  private shown = 0;
  private gaze = { yaw: 0, pitch: 0, k: 0 };
  private jaw: { angle: number } | null = null;
  private brows: { angle: number }[] = [];
  /** Lively or quiet, right- or left-handed: people do not all move alike. */
  private manner = { size: 0.75 + Math.random() * 0.45, pace: 0.85 + Math.random() * 0.35, hand: Math.random() < 0.8 ? 1 : 0 };
  private workTime = 0;
  private bend = 0;
  private sit = 0;
  private holdBlend = 0;
  private legs: Leg[] = [];
  private arms: Arm[] = [];
  private blend = 0;
  private cycle = 0;
  private stoop: number;
  /** Brings the joints down to the size of the body. */
  private frame = new THREE.Group();
  bob = 0;
  /** The rigged body, once loaded, and what poses it. */
  model: THREE.Object3D | null = null;
  private retarget: Retarget | null = null;
  private builtIn: THREE.Mesh[] = [];
  private lids: { angle: number }[] = [];
  private eyes: { angle: number; turn: number }[] = [];
  private glance = { yaw: 0, pitch: 0, next: 0 };
  /** Meshes whose smile can go. */
  private faces: THREE.Mesh[] = [];
  private smile = 0;
  private wow = 0;
  private features: Features = {};
  /** 0 old, 1 woman, 2 other men: who stands how. */
  private kind: 0 | 1 | 2 = 2;
  private stance = { now: -1, k: 0, left: Math.random() * 5, lean: 0 };
  private paint = makePaint();
  private life = Math.random() * 100;
  private nextBlink = 1 + Math.random() * 4;

  /** One of the three the player can be, in clothes of their own. */
  private own = false;

  constructor(private look: Look = {}) {
    const outfit = look.outfit ?? 'farmer';
    const skinColor = look.skin ?? SKIN;
    const skin = bareMaterial({ color: '#ffffff', map: skinTexture(skinColor), roughness: 0.52 });
    const shorts = bareMaterial({ color: '#2b3442', roughness: 0.92 });
    const cloth = bareMaterial({ color: '#8b98ab', roughness: 0.95 });
    const shirt = bareMaterial({ color: look.shirt ?? '#e7dcc4', roughness: 0.88 });
    const longyi = bareMaterial({ color: look.longyi ?? '#41513f', roughness: 0.9 });
    const hair = bareMaterial({ color: look.old ? '#8d8a84' : '#141210', roughness: 0.75 });
    const dark = bareMaterial({ color: '#1a1210', roughness: 0.4 });
    const lip = bareMaterial({ color: '#6b3a2c', roughness: 0.6 });
    // nobody goes bare-chested; the shaped stand-in wears the same clothes as the model
    const bare = false as boolean;
    const torsoMat = shirt;
    const armMat = shirt;
    const build = look.build ?? 1;
    this.stoop = look.old ? 0.12 : 0;

    const part = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D,
      x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geometry, material);
      this.builtIn.push(mesh);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const ball = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);

    this.frame.scale.setScalar(SMALL);
    this.root.add(this.frame);
    this.frame.add(this.body);
    this.upper.position.y = HIP_Y;
    this.body.add(this.upper);
    const u = this.upper;
    const y0 = -HIP_Y; // upper-local offset: world height h is at h + y0

    // Torso: a lathe from the waist up to the shoulders, flattened front to back.
    const torso = new THREE.LatheGeometry(TORSO.map(([r, y]) => new THREE.Vector2(r * build, y + y0)), 28);
    torso.computeVertexNormals();
    part(torso, torsoMat, u, 0, 0, 0, 1.08, 1, 0.68);
    if (bare) {
      // trapezius slope and collarbones
      for (const side of [-1, 1]) {
        part(ball(0.06, 12, 8), skin, u, 0.075 * side, 1.445 + y0, 0.012, 1.25, 0.45, 0.75);
      }
    } else {
      // collar and front placket of the shirt
      part(new THREE.TorusGeometry(0.06, 0.012, 5, 16), shirt, u, 0, 1.465 + y0, -0.005, 1, 1, 0.9).rotation.x = Math.PI / 2;
      for (let k = 0; k < 4; k++) part(ball(0.007, 6, 4), dark, u, 0, 1.38 - k * 0.09 + y0, -0.118);
    }
    // Neck and head
    part(limb(0.1, [0.054, 0.056, 0.064]), skin, u, 0, 1.585 + y0, 0.01);
    this.head.position.set(0, 1.6 + y0, 0.005);
    u.add(this.head);
    const h = this.head;
    part(ball(0.104, 20, 16), skin, h, 0, 0.065, 0.01, 0.9, 1.1, 1.0);
    part(ball(0.07, 16, 12), skin, h, 0, 0.012, -0.022, 0.92, 0.85, 0.9); // jaw
    part(ball(0.022, 10, 8), skin, h, 0, -0.02, -0.066, 1.25, 0.75, 0.55); // chin
    for (const side of [-1, 1]) {
      part(ball(0.024, 10, 8), skin, h, 0.048 * side, 0.05, -0.066, 1, 0.6, 0.55); // cheekbone
      part(ball(0.022, 8, 6), skin, h, 0.092 * side, 0.06, 0.005, 0.45, 1.25, 0.9); // ear
      part(ball(0.0085, 8, 6), dark, h, 0.033 * side, 0.08, -0.083); // eye
      const brow = part(new THREE.BoxGeometry(0.036, 0.008, 0.012), hair, h, 0.036 * side, 0.103, -0.086);
      brow.rotation.z = -side * 0.12;
    }
    const nose = part(new THREE.ConeGeometry(0.014, 0.045, 8), skin, h, 0, 0.055, -0.094);
    nose.rotation.x = -Math.PI / 2 + 0.35;
    part(ball(0.012, 8, 6), skin, h, 0, 0.036, -0.097, 1.4, 0.75, 0.9);
    part(new THREE.BoxGeometry(0.034, 0.006, 0.01), lip, h, 0, 0.004, -0.093);
    // short hair
    part(new THREE.SphereGeometry(0.104, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, h, 0, 0.075, 0.018, 0.92, 1.05, 1.0);
    if (look.hat ?? outfit === 'farmer') {
      // conical woven bamboo hat, tied under the chin
      shared.hat ??= weaveTexture();
      const straw = bareMaterial({ map: shared.hat, roughness: 0.85, side: THREE.DoubleSide });
      const cone = part(new THREE.ConeGeometry(0.31, 0.17, 36, 1, true), straw, h, 0, 0.215, 0.01);
      cone.rotation.x = 0.04;
      part(new THREE.TorusGeometry(0.308, 0.008, 5, 36), straw, h, 0, 0.13, 0.016).rotation.x = Math.PI / 2;
      part(ball(0.028, 10, 6), straw, h, 0, 0.305, 0.01);
      part(new THREE.CylinderGeometry(0.075, 0.09, 0.06, 14, 1, true), straw, h, 0, 0.15, 0.012);
      for (const side of [-1, 1]) {
        const tie = part(new THREE.CylinderGeometry(0.003, 0.003, 0.17, 4), dark, h, 0.075 * side, 0.04, -0.02);
        tie.rotation.z = side * 0.35;
      }
    }

    // Arms: shoulder → upper arm → elbow → forearm → hand
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(0.178 * side * build, 1.425 + y0, 0.005);
      shoulder.rotation.z = side * ARM_REST;
      u.add(shoulder);
      part(ball(0.049 * build, 20, 16), armMat, shoulder, 0.002 * side, -0.03, 0, 0.92, 1.15, 0.95); // deltoid
      part(limb(UPPER_ARM, [0.048, 0.046, 0.047, 0.045, 0.04, 0.036].map((r) => r * build)), armMat, shoulder, 0, -0.01, 0);
      const elbow = new THREE.Group();
      elbow.position.y = -UPPER_ARM;
      shoulder.add(elbow);
      part(ball(0.035, 14, 10), skin, elbow, 0, 0, 0);
      part(limb(FOREARM, [0.036, 0.04, 0.035, 0.028, 0.024]), skin, elbow, 0, 0, 0);
      if (!bare) part(limb(0.06, [0.052, 0.05]), shirt, shoulder, 0, -UPPER_ARM + 0.06, 0);
      const wrist = new THREE.Group();
      wrist.position.y = -FOREARM;
      elbow.add(wrist);
      part(ball(0.03, 10, 8), skin, wrist, 0, -0.045, -0.004, 0.72, 1.45, 0.42); // palm and fingers
      const thumb = part(new THREE.CapsuleGeometry(0.009, 0.035, 3, 6), skin, wrist, -0.017 * side, -0.035, -0.016);
      thumb.rotation.z = side * 0.5;
      const grip = side === 1 ? this.hand : this.leftHand;
      grip.position.set(0, -0.07, -0.005);
      wrist.add(grip);
      this.arms.push({ shoulder, elbow, wrist, side });
    }

    // Hips: shorts and a tied waist cloth, or a longyi to the ankles.
    if (bare) {
      part(limb(0.2, [0.135, 0.15, 0.155, 0.16]), shorts, this.body, 0, HIP_Y + 0.04, 0, 1.08, 1, 0.74);
      part(new THREE.TorusGeometry(0.14, 0.025, 6, 24), cloth, this.body, 0, HIP_Y + 0.025, 0, 1.08, 0.74, 1).rotation.x = Math.PI / 2;
      part(ball(0.04, 10, 8), cloth, this.body, 0.03, HIP_Y + 0.02, -0.105, 1.2, 0.9, 0.7); // knot
      const tail = part(new THREE.BoxGeometry(0.06, 0.2, 0.012), cloth, this.body, 0.045, HIP_Y - 0.09, -0.108);
      tail.rotation.z = 0.12;
      const tail2 = part(new THREE.BoxGeometry(0.05, 0.16, 0.012), cloth, this.body, 0.0, HIP_Y - 0.07, -0.106);
      tail2.rotation.z = -0.1;
    } else {
      part(limb(HIP_Y - 0.06, [0.15, 0.165, 0.17, 0.175, 0.18, 0.17], 18), longyi, this.body, 0, HIP_Y + 0.05, 0, 1.05, 1, 0.8);
      part(ball(0.035, 8, 6), longyi, this.body, 0, HIP_Y + 0.02, -0.13, 1.2, 0.8, 0.7); // the tuck
    }

    // Legs: hip → thigh → knee → shin → ankle → foot
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.09 * side, LEG, 0);
      this.body.add(hip);
      const thighMat = bare ? shorts : longyi;
      if (bare) part(limb(THIGH, [0.085, 0.082, 0.075, 0.066, 0.055]), skin, hip, 0, 0, 0);
      if (bare) part(limb(THIGH * 0.78, [0.092, 0.09, 0.086, 0.084]), thighMat, hip, 0, 0.02, 0);
      const knee = new THREE.Group();
      knee.position.y = -THIGH;
      hip.add(knee);
      // under a longyi only the feet show
      if (bare) {
        part(ball(0.05, 14, 10), skin, knee, 0, 0, 0);
        part(limb(SHIN - 0.05, [0.05, 0.054, 0.05, 0.04, 0.031, 0.027]), skin, knee, 0, 0, 0);
      }
      const ankle = new THREE.Group();
      ankle.position.y = -(SHIN - 0.05);
      knee.add(ankle);
      // bare foot: heel, sole and a row of toes
      part(new THREE.CapsuleGeometry(0.03, 0.12, 4, 8), skin, ankle, 0, -0.025, -0.045, 1.15, 1, 0.75).rotation.x = Math.PI / 2;
      for (let t = 0; t < 4; t++) part(ball(0.011, 6, 4), skin, ankle, (t - 1.5) * 0.015 * side, -0.035, -0.125 + Math.abs(t - 1) * 0.004);
      this.legs.push({ hip, knee, ankle, phase: side < 0 ? 0 : 0.5 });
    }
    const chest = new THREE.Group();
    chest.position.y = y0;
    u.add(chest);
    this.joints = { head: this.head, wrist: this.arms[0].wrist, ankles: this.legs.map((l) => l.ankle), chest };
    const model = look.model === false ? null : pickModel(look);
    if (model) {
      const rest = this.restPose();
      this.features = { ...(look.face || look.outfit !== 'longyi' ? {} : featuresOf(model, identity(look))), ...look.face };
      this.kind = look.old ? 0 : model === 'woman' || model === 'auntie' ? 1 : 2;
      const tall = this.features.tall ?? 1, wide = tall * Math.pow(build, 0.6);
      this.frame.scale.set(wide, tall, wide).multiplyScalar(SMALL);
      // the plain figure stands in only when the real one is long in coming
      for (const m of this.builtIn) m.visible = false;
      setTimeout(() => { if (!this.model) for (const m of this.builtIn) m.visible = true; }, 12000);
      whenVillager(model, (copy) => this.dress(copy, look, rest));
    }
  }

  /** Body-space rest rotation and position of every joint group, taken before anything moves. */
  private restPose() {
    this.root.updateMatrixWorld(true);
    const inv = this.body.getWorldQuaternion(new THREE.Quaternion()).invert();
    const invM = new THREE.Matrix4().copy(this.body.matrixWorld).invert();
    const rest = new Map<THREE.Object3D, { q: THREE.Quaternion; p: THREE.Vector3 }>();
    const joints: THREE.Object3D[] = [this.upper, this.head];
    for (const l of this.legs) joints.push(l.hip, l.knee, l.ankle);
    for (const a of this.arms) joints.push(a.shoulder, a.elbow, a.wrist);
    for (const j of joints) {
      rest.set(j, {
        q: inv.clone().multiply(j.getWorldQuaternion(new THREE.Quaternion())),
        p: j.getWorldPosition(new THREE.Vector3()).applyMatrix4(invM),
      });
    }
    return rest;
  }

  /** The joints that worn things are fastened to. `chest` measures from the ground, like the body itself. */
  joints: { head: THREE.Group; wrist: THREE.Group; ankles: THREE.Group[]; chest: THREE.Group };
  clothes: { shirt: string; longyi: string; hat: boolean; hair?: string; feet?: string } | null = null;

  /** Changes clothes: now, and on the rigged body when it arrives. */
  wear(o: { shirt: string; longyi: string; hat: boolean; hair?: string; feet?: string }) {
    this.clothes = o;
    const own = this.own;
    this.model?.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      const dye = (colour: string, usual: string | undefined, lift: number) => {
        if (!own) { mat.color.set(colour).multiplyScalar(lift); return; }
        // the player's own clothes have their checks woven in; what is bought is of one colour
        const first = (m.userData.cloth ??= mat.map) as THREE.Texture | null, map = colour === usual ? first : null;
        if (mat.map !== map) { mat.map = map; mat.needsUpdate = true; }
        mat.color.set(map ? '#ffffff' : colour).multiplyScalar(map ? 1 : 1.25);
      };
      if (m.name.startsWith('Shirt')) dye(o.shirt, this.look.shirt, 1);
      if (m.name.startsWith('Longyi')) dye(o.longyi, this.look.longyi, DENIM / WEAVE_MID);
      if (m.name === 'Boots' && own) {
        if (o.feet) mat.color.set(o.feet).multiplyScalar(4).addScalar(0.1); else mat.color.set('#ffffff');
      }
      if (m.name.startsWith('Hat')) m.visible = o.hat;
      if (!own && this.heads.includes(m.name)) m.visible = m.name === this.head1(o.hat);
      if (/^(Hair|Locks|Beard|Moustache)/.test(m.name)) {
        const was = (m.userData.own ??= mat.color.clone()) as THREE.Color;
        if (o.hair) mat.color.set(o.hair).multiplyScalar(5); else mat.color.copy(was);
      }
    });
  }

  /** The heads of hair a body has, of which it wears one. */
  private heads = ['Hair', 'Hair2', 'Hair3', 'HairUnder'];
  /** Which one: under a hat or a cap there is room for only the flattest. */
  private head1(hat: boolean) { return hat || this.features.wrap ? 'HairUnder' : ['Hair', 'Hair', 'Hair2', 'Hair3'][this.features.hair ?? 1]; }

  private haunt = 0;
  /** 0 to 1: grey, sunken skin and eyes that glow red. */
  set haunted(k: number) {
    if (Math.abs(k - this.haunt) < 0.01) return;
    this.haunt = k;
    this.stain();
  }
  private embers: THREE.Sprite[] | null = null;
  private stain() {
    if (this.haunt > 0 && !this.embers) {
      // two red points that show in the dark long before the face does
      this.embers = [-1, 1].map((side) => {
        const e = new THREE.Sprite(EMBER);
        e.position.set(side * 0.083, 0.285, -0.24);
        e.scale.setScalar(0.2);
        this.joints.head.add(e);
        return e;
      });
    }
    for (const e of this.embers ?? []) e.visible = this.haunt > 0.5;
    this.model?.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (m.name.startsWith('Body')) {
        const own = (m.userData.alive ??= mat.color.clone()) as THREE.Color;
        mat.color.copy(own).lerp(DEAD, this.haunt * 0.92);
        // cold even by torchlight
        mat.emissive.set('#26352c');
        mat.emissiveIntensity = this.haunt * 0.5;
      }
      if (m.name.startsWith('Eyes')) { mat.emissive.set('#ff0c02'); mat.emissiveIntensity = this.haunt * 3; }
    });
  }

  /** Puts on the rigged body: hides the built-in figure, recolours the clothes, binds the bones to the joints. */
  private dress(model: THREE.Object3D, look: Look, rest: Map<THREE.Object3D, { q: THREE.Quaternion; p: THREE.Vector3 }>) {
    const skinTone = new THREE.Color(look.skin ?? TONES[(identity(look) >>> 3) % TONES.length]);
    const hatted = look.hat ?? (look.outfit ?? 'farmer') === 'farmer';
    model.rotation.y = Math.PI; // the model faces +z, the villager -z
    model.scale.setScalar(1 / SMALL);
    this.own = isPlayer(look.model || '');
    const whole: THREE.SkinnedMesh[] = [];
    const f = this.features;
    this.faces = [];
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      whole.push(m);
      const mat = bare((m.material as THREE.MeshStandardMaterial).clone());
      m.material = mat;
      const name = m.name.replace(/_\d+$/, '');
      // double-sided cloth would shadow itself in stripes; cast from the back faces only
      if (mat.side === THREE.DoubleSide) mat.shadowSide = THREE.BackSide;
      if (name.startsWith('Body')) mat.color.copy(skinTone).multiplyScalar((this.own ? 1 : FAIR) / SKIN_MID);
      if (this.own && /^(Shirt|Longyi)/.test(name)) return;
      if (name.startsWith('Shirt')) mat.color.set(look.shirt ?? '#e7dcc4');
      if (name.startsWith('Jacket')) mat.color.set(look.jacket ?? '#b49a6c');
      if (name.startsWith('Longyi')) mat.color.set(look.longyi ?? '#41513f').multiplyScalar(DENIM / WEAVE_MID);
      if (name.startsWith('Hat')) m.visible = !!hatted;
      if (m.morphTargetDictionary && 'Glum' in m.morphTargetDictionary) this.faces.push(m);
      if (this.heads.includes(name)) m.visible = name === this.head1(!!hatted);
      const has: Record<string, unknown> = { Moustache: f.moustache, Beard: f.beard, Glasses: f.glasses, Gaungbaung: f.wrap && !hatted, Flower: f.flower && !hatted && !f.wrap };
      if (name in has) m.visible = !!has[name];
      if (name === 'Gaungbaung' && f.wrap) mat.color.set(f.wrap);
      if (name.startsWith('Eyes')) mat.envMapIntensity = 0.9;
    });
    // faces differ by how round or long the head is, and by the nose
    const shape = (bone: string, x: number, y: number, z: number) => model.getObjectByName(bone)?.scale.set(x, y, z);
    const round = f.round ?? 0, long = f.long ?? 0, strong = f.strong ?? 0;
    shape('head', 1 + round * 0.07 - long * 0.06 + strong * 0.02, 1 - round * 0.03 + long * 0.07, 1 + round * 0.03 - long * 0.03);
    shape('nose', 0.92 + strong * 0.42 + round * 0.12 - long * 0.05, 0.92 + strong * 0.3 + long * 0.22, 0.94 + strong * 0.3 + long * 0.25);
    this.body.add(model);
    this.body.updateMatrixWorld(true);
    // packed models keep their true size in the bones, so the standing body is found through one of them
    const toBody = new THREE.Matrix4().copy(this.body.matrixWorld).invert();
    for (const m of whole) {
      if (!m.isSkinnedMesh || /^(Eyes|Glasses)/.test(m.name)) continue;
      const rest = new THREE.Matrix4().multiplyMatrices(toBody, m.skeleton.bones[0].matrixWorld).multiply(m.skeleton.boneInverses[0]).multiply(m.bindMatrix).premultiply(new THREE.Matrix4().makeScale(SMALL, SMALL, SMALL));
      makeFlesh(m.material as THREE.MeshStandardMaterial, this.paint, rest, m.name.startsWith('Body'));
    }
    // bones move the skin where the shape's own bounds do not follow, so a roomy ball
    // round the whole body says whether anyone is in view, standing, sitting or lying down
    const middle = this.body.localToWorld(new THREE.Vector3(0, 0.8 / SMALL, 0));
    for (const m of whole) m.boundingSphere = new THREE.Sphere(m.worldToLocal(middle.clone()), 2.2 / m.matrixWorld.getMaxScaleOnAxis());
    const side = (s: number) => (s < 0 ? 'L' : 'R');
    const pairs: ConstructorParameters<typeof Retarget>[3] = [
      { bone: 'spine05', driver: this.upper, share: 0.25 }, { bone: 'spine04', driver: this.upper, share: 0.5 },
      { bone: 'spine03', driver: this.upper, share: 0.75 }, { bone: 'spine02', driver: this.upper },
      { bone: 'head', driver: this.head },
    ];
    this.legs.forEach((l, i) => {
      const x = side(i === 0 ? -1 : 1);
      pairs.push({ bone: `upperleg01${x}`, driver: l.hip, tip: `lowerleg01${x}`, driverTip: l.knee });
      pairs.push({ bone: `lowerleg01${x}`, driver: l.knee, tip: `foot${x}`, driverTip: l.ankle });
      pairs.push({ bone: `foot${x}`, driver: l.ankle });
    });
    for (const a of this.arms) {
      const x = side(a.side);
      pairs.push({ bone: `upperarm01${x}`, driver: a.shoulder, tip: `lowerarm01${x}`, driverTip: a.elbow });
      pairs.push({ bone: `lowerarm01${x}`, driver: a.elbow, tip: `wrist${x}`, driverTip: a.wrist });
      pairs.push({ bone: `wrist${x}`, driver: a.wrist });
    }
    this.retarget = new Retarget(this.body, model, rest, pairs);
    for (const m of this.builtIn) m.visible = false;
    // hat, tools and anything held move onto the rigged head and hands
    const bones = new Map<string, THREE.Object3D>();
    model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name, o); });
    const bodyInv = this.body.getWorldQuaternion(new THREE.Quaternion()).invert();
    const holder = (boneName: string, driver: THREE.Object3D) => {
      const bone = bones.get(boneName);
      if (!bone) return null;
      const h = new THREE.Group();
      const boneRest = bodyInv.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
      h.quaternion.copy(boneRest.invert().multiply(rest.get(driver)!.q));
      bone.add(h);
      return h;
    };
    // anything put on the head (a flower) follows the rigged head
    const head = holder('head', this.head);
    if (head) {
      for (const o of this.head.children.filter((c) => !this.builtIn.includes(c as THREE.Mesh))) head.add(o);
      this.joints = { ...this.joints, head };
    }
    for (const a of this.arms) {
      const grip = a.side === 1 ? this.hand : this.leftHand;
      const h = holder(`wrist${side(a.side)}`, a.wrist);
      if (h) h.add(grip);
    }
    this.model = model;
    if (this.clothes) this.wear(this.clothes);
    if (this.haunt) this.stain();
    this.lids = ['orbicularis03L', 'orbicularis03R'].map((n) => this.retarget!.addNod(n)).filter((n) => !!n);
    this.eyes = ['eyeL', 'eyeR'].map((n) => this.retarget!.addNod(n)).filter((n) => !!n);
    this.jaw = this.retarget.addNod('jaw');
    this.brows = ['oculi01L', 'oculi01R'].map((n) => this.retarget!.addNod(n)).filter((n) => !!n);
    this.retarget.sync();
  }

  /** Breathing, a wandering gaze and blinking: small, but a face without them is a mask. */
  private alive(dt: number) {
    this.life += dt;
    const t = this.life;
    const still = 1 - this.blend * 0.7;
    this.upper.rotation.x += Math.sin(t * 1.7) * 0.007 * still;
    for (const a of this.arms) a.shoulder.rotation.z += a.side * Math.sin(t * 1.7 + 0.4) * 0.006;
    if (this.work === 'none') {
      this.head.rotation.y = (Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1) * 0.3 + Math.sin(t * 0.83) * 0.03) * still;
      this.head.rotation.x += Math.sin(t * 0.43 + 2) * 0.035 * still;
    } else this.head.rotation.y *= 0.9;
    this.nextBlink -= dt;
    const closing = this.nextBlink < 0 ? Math.sin(Math.min(1, -this.nextBlink / 0.16) * Math.PI) : 0;
    if (this.nextBlink < -0.16) this.nextBlink = 1.5 + Math.random() * 4.5;
    for (const l of this.lids) l.angle = LID * (this.asleep ? 1 : closing);
  }

  /** Paint on them: `side` radians round from the front, `height` metres up. */
  splash(side: number, height: number, color: THREE.ColorRepresentation) { splash(this.paint, side, height, color); }
  /** And washed off again. */
  rinse() { this.paint.n.value = 0; }

  /** One gesture, whether or not anything is said: a wave, a nod. */
  react(gesture: Gesture, seconds = 1.8) { this.once = { gesture, t: 0, long: seconds }; }

  /** Speaking, listening and looking at whoever is there. */
  private express(dt: number, speed: number) {
    const now = this.who ? acting(this.who) : null;
    if (this.once && (this.once.t += dt) > this.once.long) this.once = null;
    const free = !this.act && !this.asleep && this.haunt < 0.3;
    const g = now?.gesture ?? this.once?.gesture ?? null;
    const sec = now ? now.t : this.once?.t ?? 0;
    const left = now ? now.long - now.t : this.once ? this.once.long - this.once.t : 0;
    // one gesture dies down before the next begins
    const on = g && free && left > 0.25;
    if (on && g !== this.doing && this.shown < 0.12) { this.doing = g; this.doingT = 0; }
    this.shown += ((on && g === this.doing ? 1 : 0) - this.shown) * (1 - Math.exp(-dt * (on ? 7 : 5)));
    this.doingT += dt * this.manner.pace;
    const open = now?.open ?? (g === 'laugh' && !now ? (0.55 + 0.35 * Math.sin(this.life * 13)) * this.shown : 0);

    // ----- the face
    if (this.jaw) this.jaw.angle += (-open * 0.17 - this.jaw.angle) * Math.min(1, dt * 22);
    for (const b of this.brows) b.angle += ((g === 'ask' || g === 'startle' ? 0.14 : g === 'spirited' || g === 'laugh' ? 0.09 : open * 0.05) - b.angle) * Math.min(1, dt * 8);

    // a smile of their own, more of one in company; a start opens everything
    const grim = this.haunt > 0.3 || this.asleep;
    const glad = g === 'laugh' ? 1 : g === 'wave' || g === 'bow' || g === 'spirited' ? 0.8 : g === 'sad' || g === 'startle' ? 0 : g === 'no' ? 0.1
      : 0.28 + (this.features.cheer ?? 0) * 0.2 + this.gaze.k * 0.3 + Math.max(0, Math.sin(this.life * 0.37)) * 0.15;
    this.smile += ((grim ? 0 : glad) - this.smile) * Math.min(1, dt * 4);
    this.wow += ((!grim && on && g === 'startle' ? 1 : !grim && g === 'ask' ? 0.3 : 0) - this.wow) * Math.min(1, dt * 9);
    const glum = THREE.MathUtils.clamp(grim ? 1 : (0.3 - this.smile) * 3 - (this.features.cheer ?? 0) * 0.3, 0, 1);
    for (const m of this.faces) m.morphTargetInfluences![m.morphTargetDictionary!.Glum] = glum;

    // ----- the eyes and head: to the speaker, or to the player when they are close
    const me = Avatar.me === this;
    const m = this.root.matrixWorld.elements;
    if (now && now.t <= now.long) {
      const floor = Avatar.floor?.by === this ? Avatar.floor : (Avatar.floor = { by: this, at: new THREE.Vector3(), until: 0 });
      floor.at.set(m[12], m[13] + 1.3, m[14]);
      floor.until = clock() + 0.7;
    }
    let want = 0;
    let yaw = 0;
    let pitch = 0;
    if (free && (this.who || me) && (this.work === 'none' || this.work === 'sit' || this.work === 'lead' || this.work === 'hand') && g !== 'away') {
      const look = (at: THREE.Vector3, reach: number) => {
        const dx = at.x - m[12], dy = at.y - m[13] - (this.work === 'sit' ? 0.85 : 1.3), dz = at.z - m[14];
        const flat = Math.hypot(dx, dz);
        if (flat > reach || flat < 0.25) return false;
        // the body's own right and front
        const x = (dx * m[0] + dz * m[2]) / flat, z = (dx * m[8] + dz * m[10]) / flat;
        yaw = Math.atan2(-x, -z);
        pitch = Math.atan2(dy, flat);
        return Math.abs(yaw) < 2;
      };
      const floor = Avatar.floor && Avatar.floor.until > clock() && Avatar.floor.by !== this ? Avatar.floor : null;
      const beat = this.life * 0.16 % 1;
      if (floor && look(floor.at, 6)) want = beat < 0.85 ? 1 : 0.3;
      else if (!me && Avatar.eye && look(Avatar.eye, now ? 9 : 5.5)) want = now ? (beat < 0.75 ? 1 : 0.35) : beat < 0.5 ? 0.9 : 0;
      want *= speed > 0.5 ? 0.6 : 1;
    }
    const e = 1 - Math.exp(-dt * 5);
    const z = this.gaze;
    z.k += (want - z.k) * e;
    if (want) {
      z.yaw += (THREE.MathUtils.clamp(yaw, -1.25, 1.25) - z.yaw) * e;
      z.pitch += (THREE.MathUtils.clamp(pitch, -0.45, 0.45) - z.pitch) * e;
    }
    const twist = this.upper.rotation;
    twist.y = z.yaw * z.k * 0.22;
    twist.z = 0;
    this.head.rotation.y = this.head.rotation.y * (1 - z.k) + z.yaw * z.k * 0.75;
    this.head.rotation.x += z.pitch * z.k * 0.8;

    // the eyes get there before the head does, and never rest for long
    const gl = this.glance;
    if ((gl.next -= dt) < 0) {
      const held = z.k > 0.5;
      gl.next = 0.5 + Math.random() * (held ? 2.5 : 2);
      gl.yaw = (Math.random() - 0.5) * (held ? 0.1 : 0.4);
      gl.pitch = (Math.random() - 0.6) * (held ? 0.06 : 0.2);
    }
    const ahead = want ? THREE.MathUtils.clamp((yaw - z.yaw * z.k) * 0.7 + z.yaw * z.k * 0.05, -0.3, 0.3) : 0;
    for (const eye of this.eyes) {
      const q = Math.min(1, dt * 28);
      eye.turn += ((grim ? 0 : ahead + gl.yaw) - eye.turn) * q;
      eye.angle += ((grim ? 0 : gl.pitch) - eye.angle) * q;
    }

    // ----- the words in the head: a dip on every stressed syllable, and what the gesture asks
    const k = this.shown * this.manner.size;
    const t = this.doingT;
    this.head.rotation.x -= open * 0.09;
    if (k > 0.01) {
      const h = HEADS[this.doing]?.(t);
      if (h) { this.head.rotation.x += h[0] * k; this.head.rotation.y += h[1] * k; this.head.rotation.z += h[2] * k; twist.x += (h[3] ?? 0) * k; }
    } else if (want > 0.6 && !now && Avatar.floor && Avatar.floor.until > clock()) {
      // someone listening nods now and then
      const nod = this.life * 0.23 % 1;
      if (nod < 0.16) this.head.rotation.x -= Math.sin(nod / 0.16 * Math.PI * 2) ** 2 * 0.1;
    }

    // ----- the hands
    const hands = this.hold === 'none' && (this.work === 'none' || (this.work === 'sit' && this.lounging));
    this.stand(dt, speed, free && !me && hands && this.work === 'none');
    const pose = hands && k > 0.01 ? GESTURES[this.doing](t, open, sec) : null;
    this.arms.forEach((a, i) => {
      const s = a.side;
      const p = pose && (pose.both ?? (i === this.manner.hand ? pose.one : pose.other));
      const w = p ? Math.min(1, this.shown * (pose.exact ? 1 : 0.6 + 0.4 * this.manner.size)) : 0;
      a.shoulder.rotation.y = 0;
      a.wrist.rotation.set(0, 0, 0);
      const idle = this.stance.k > 0.001 ? STANCES[this.stance.now] : null;
      if (idle) this.hold1(a, s < 0 ? idle.left : idle.right, this.stance.k);
      if (p && w) this.hold1(a, p, w);
    });
  }

  /** Brings one arm towards a pose. */
  private hold1(a: Arm, p: ArmPose, w: number) {
    const s = a.side, sh = a.shoulder.rotation, wr = a.wrist.rotation;
    sh.x += (p[0] - sh.x) * w;
    sh.z += (s * p[1] - sh.z) * w;
    sh.y += (s * p[2] - sh.y) * w;
    a.elbow.rotation.x += (p[3] - a.elbow.rotation.x) * w;
    wr.x += ((p[4] ?? 0) - wr.x) * w;
    wr.z += (s * (p[5] ?? 0) - wr.z) * w;
  }

  /** Standing about: the weight on one leg, the arms somewhere comfortable, and a change of both before long. */
  private stand(dt: number, speed: number, idle: boolean) {
    const st = this.stance;
    const still = idle && speed < 0.15;
    st.left -= dt;
    // one way of standing is left before the next is taken up
    const leaving = !still || st.left < 0 || st.now < 0;
    st.k = Math.max(0, Math.min(1, st.k + (leaving ? -dt * 1.8 : dt * 1.3)));
    if (st.now < 0 && still) { // met already standing about
      st.now = pickStance(this.kind, -1);
      st.k = 1;
      st.left = 4 + Math.random() * 11;
      st.lean = STANCES[st.now].lean;
    } else if (still && leaving && st.k <= 0) {
      st.now = pickStance(this.kind, st.now);
      st.left = 7 + Math.random() * 11;
      if (Math.random() < 0.2 && !this.once) this.react('think', 2.6);
    }
    const s = STANCES[st.now];
    const e = st.k * st.k * (3 - 2 * st.k);
    const goal = still && s ? s.lean * (1 + 0.15 * Math.sin(this.life * 0.5)) : 0;
    st.lean += (goal - st.lean) * Math.min(1, dt * 2.5);
    const over = st.lean * 0.034;
    this.body.position.x = over;
    if (Math.abs(over) < 1e-4) { for (const l of this.legs) l.hip.rotation.z = 0; return; }
    // the feet stay where they are, and the free knee gives
    this.legs.forEach((l, i) => {
      l.hip.rotation.z = -over / LEG;
      const free = Math.max(0, (i === 0 ? 1 : -1) * st.lean);
      l.hip.rotation.x += free * 0.12;
      l.knee.rotation.x -= free * 0.25;
      l.ankle.rotation.x += free * 0.13;
    });
    this.upper.rotation.z += over * 1.1;
    if (s?.head) { this.head.rotation.x += s.head[0] * e; this.head.rotation.y += s.head[1] * e; this.head.rotation.z += s.head[2] * e - over * 0.7; }
  }

  /**
   * Advances the walk by the distance actually travelled this frame.
   * Returns the indexes of feet that were planted.
   */
  update(dt: number, distance: number, speed: number, stairs: boolean) {
    if (this.acted) this.straighten();
    const moving = speed > 0.15 && this.work !== 'sit';
    this.blend += ((moving ? 1 : 0) - this.blend) * Math.min(1, dt * 9);
    const stride = speed > 2.8 ? 0.72 : speed < 1.1 ? 0.42 : 0.54; // step length in metres
    const planted: number[] = [];
    if (moving) {
      const advance = distance / (2 * stride);
      this.cycle += advance;
      for (let i = 0; i < this.legs.length; i++) {
        const leg = this.legs[i];
        const before = leg.phase;
        leg.phase = (leg.phase + advance) % 1;
        if (leg.phase < before) planted.push(i);
      }
    }
    let lowest = 0;
    const reach = stride / SMALL; // as the joints measure it
    const lift = stairs ? 1.8 : 1;
    this.legs.forEach((leg, i) => {
      const p = leg.phase;
      let x: number;
      let knee = 0;
      let raise = 0;
      if (p < 0.5) {
        x = reach / 2 - (p / 0.5) * reach;
        knee = 0.08;
      } else {
        const t = (p - 0.5) / 0.5;
        const s = t * t * (3 - 2 * t);
        x = -reach / 2 + s * reach;
        knee = Math.sin(Math.PI * t) * 0.95 * lift;
        raise = Math.sin(Math.PI * t) * 0.3 * lift;
      }
      const theta = Math.asin(THREE.MathUtils.clamp(x / LEG, -1, 1));
      leg.hip.rotation.x = (theta + raise) * this.blend;
      leg.knee.rotation.x = -knee * this.blend;
      // keep the sole level with the ground
      leg.ankle.rotation.x = -(leg.hip.rotation.x + leg.knee.rotation.x) * 0.8;
      if (p < 0.5) lowest = LEG - Math.sqrt(LEG * LEG - x * x);
      const arm = this.arms[i];
      arm.shoulder.rotation.x = -theta * 0.9 * this.blend;
      arm.elbow.rotation.x = 0.12 + Math.max(0, -theta) * 0.5 * this.blend;
    });
    this.bob = -lowest * this.blend;
    this.body.position.y = this.bob;
    this.body.rotation.x = -0.04 * this.blend * Math.min(1, speed / 2);
    this.pose(dt);
    this.alive(dt);
    this.express(dt, speed);
    if (this.act) {
      this.acted = true;
      this.act({ root: this.root, body: this.body, upper: this.upper, head: this.head, arms: this.arms, legs: this.legs }, dt);
    }
    if (this.retarget) {
      this.root.updateMatrixWorld(true);
      this.retarget.sync();
    }
    return planted;
  }

  /** Joints back to rest where the walk and the work do not set them themselves. */
  private straighten() {
    this.acted = false;
    this.body.position.set(0, 0, 0);
    for (const o of [this.body, this.upper, this.head, ...this.legs.flatMap((l) => [l.hip, l.knee, l.ankle]), ...this.arms.flatMap((a) => [a.shoulder, a.elbow, a.wrist])]) o.rotation.set(0, 0, 0);
  }

  /**
   * Work and carrying poses on top of the walk. Rice is planted and cut
   * bent at the waist with straight legs, the way it is done in a paddy.
   */
  private pose(dt: number) {
    const k = 1 - Math.exp(-dt * 6);
    const w = this.work;
    const bendGoal = w === 'bend' || w === 'cut' ? 1.05 : w === 'hammer' ? 0.95 : w === 'fill' ? 0.85
      : w === 'pour' ? 0.45 : w === 'push' ? 0.3 : w === 'plough' ? 0.28 : w === 'hand' ? 0.12 : w === 'lurch' ? 0.24 : w === 'reach' ? 0.34 : w === 'held' ? -0.12 : 0;
    this.bend += (bendGoal + this.stoop - this.bend) * k;
    this.sit += ((w === 'sit' ? 1 : 0) - this.sit) * k;
    this.holdBlend += ((this.hold === 'none' ? 0 : 1) - this.holdBlend) * k;
    if (w !== 'none') this.workTime += dt;
    else this.workTime = 0;
    const t = this.workTime;
    this.upper.rotation.x = -this.bend;
    this.head.rotation.x = this.bend * 0.45; // keep looking at the work
    this.head.rotation.z = w === 'lurch' ? 0.38 + Math.sin(this.life * 0.9) * 0.12 : w === 'reach' ? 0.18 : 0;
    for (const leg of this.legs) {
      leg.knee.rotation.x += -0.12 * this.bend;
      // sitting on the cart: thighs forward, shins down
      leg.hip.rotation.x = leg.hip.rotation.x * (1 - this.sit) + this.sit * 1.45;
      leg.knee.rotation.x = leg.knee.rotation.x * (1 - this.sit) - this.sit * 1.35;
      leg.ankle.rotation.x *= 1 - this.sit;
      if (this.pedal !== null && w === 'sit') {
        const turn = this.pedal + leg.phase * Math.PI * 2;
        leg.hip.rotation.x += (Math.sin(turn) * 0.3 - 0.35) * this.sit;
        leg.knee.rotation.x += (0.25 - Math.cos(turn) * 0.32) * this.sit;
      }
    }
    this.body.position.y -= 0.04 * this.bend + this.sit * (LEG - 0.12);
    const [left, right] = this.arms;
    const set = (arm: Arm, shoulder: number, elbow: number, amount = 1) => {
      arm.shoulder.rotation.x = arm.shoulder.rotation.x * (1 - amount) + shoulder * amount;
      arm.elbow.rotation.x = arm.elbow.rotation.x * (1 - amount) + elbow * amount;
    };
    // arms hang toward the ground when bent, then do the job
    const hang = this.bend * 0.95;
    left.shoulder.rotation.x = left.shoulder.rotation.x * (1 - this.bend) + hang;
    right.shoulder.rotation.x = right.shoulder.rotation.x * (1 - this.bend) + hang;
    right.shoulder.rotation.z = ARM_REST;
    left.shoulder.rotation.z = -ARM_REST;
    if (w === 'bend') {
      // left hand holds the seedling bunch, right hand pushes hills into the mud
      left.shoulder.rotation.x += 0.25;
      left.elbow.rotation.x = 0.6;
      right.shoulder.rotation.x += 0.15 + Math.max(0, Math.sin(t * 5.5)) * 0.35;
      right.elbow.rotation.x = 0.2 + Math.max(0, Math.sin(t * 5.5 + 0.6)) * 0.5;
    } else if (w === 'cut') {
      left.shoulder.rotation.x += 0.3 + Math.sin(t * 3.2) * 0.1;
      left.elbow.rotation.x = 0.5;
      right.shoulder.rotation.x += 0.2 + Math.sin(t * 3.2 + 1.2) * 0.4;
      right.elbow.rotation.x = 0.4 + Math.max(0, Math.sin(t * 3.2)) * 0.6;
      right.shoulder.rotation.z = ARM_REST + Math.max(0, Math.sin(t * 3.2)) * 0.35;
    } else if (w === 'pour') {
      // a pot held in both hands, tipped over the row
      set(left, 0.95, 0.9);
      set(right, 0.95, 0.9);
      left.shoulder.rotation.z = -0.35;
      right.shoulder.rotation.z = 0.35;
    } else if (w === 'fill') {
      set(left, 1.0 + this.bend * 0.5, 0.3);
      set(right, 1.0 + this.bend * 0.5, 0.3);
    } else if (w === 'push') {
      set(left, 1.6 + Math.sin(t * 2) * 0.08, 0.25);
      set(right, 1.6 + Math.sin(t * 2 + 0.3) * 0.08, 0.25);
    } else if (w === 'hand') {
      set(right, 0.9, 0.5);
    } else if (w === 'eat') {
      // the bowl held up in the left hand, the right going between it and the mouth
      const up = 0.5 + 0.5 * Math.sin(t * 2.6);
      set(left, 0.62, 1.25);
      set(right, 0.72 + up * 0.35, 1.3 + up * 0.85);
      left.shoulder.rotation.z = 0.1;
      right.shoulder.rotation.z = -0.4;
    } else if (w === 'hammer') {
      set(left, 1.5, 0.4);
      const swing = Math.max(0, Math.sin(t * 7));
      set(right, 1.3 + swing * 0.9, 0.3 + swing * 1.2);
    } else if (w === 'plough') {
      // both hands on the plough handle behind the oxen
      set(left, 0.55, 0.55);
      set(right, 0.55, 0.55);
      left.shoulder.rotation.z = -0.25;
      right.shoulder.rotation.z = 0.25;
    } else if (w === 'lurch') {
      // one arm out, the other forgotten, the head fallen to one side
      set(left, 1.05 + Math.sin(this.life * 1.3) * 0.16, 0.35);
      set(right, 0.5 + Math.sin(this.life * 1.1 + 1) * 0.12, 0.2);
      left.shoulder.rotation.z = -0.1;
    } else if (w === 'reach') {
      set(left, 1.62 + Math.sin(this.life * 9) * 0.08, 0.12);
      set(right, 1.55 + Math.sin(this.life * 8 + 1) * 0.08, 0.16);
      left.shoulder.rotation.z = 0.06;
      right.shoulder.rotation.z = -0.06;
    } else if (w === 'held') {
      // both arms braced against someone's chest
      set(left, 1.25 + Math.sin(this.life * 13) * 0.12, 0.75);
      set(right, 1.25 + Math.sin(this.life * 12 + 2) * 0.12, 0.75);
    } else if (w === 'swing') {
      const k2 = Math.min(1, t / 0.32);
      set(right, 2.5 - 2.1 * k2 * k2, 0.35 * (1 - k2));
      right.shoulder.rotation.z = ARM_REST + 0.7 * (1 - k2) - 0.35 * k2;
    } else if (w === 'lead') {
      set(right, 0.55, 0.35);
    } else if (w === 'sit') {
      // holding the reins
      if (this.bars) { this.upper.rotation.x = -0.2; for (const a of [left, right]) { set(a, 1.02, 0.3); a.shoulder.rotation.z = a.side * 0.22; } }
      else {
        set(left, 0.7, 0.9);
        set(right, 0.7 + Math.sin(t * 1.3) * 0.05, 0.9);
      }
    }
    if (w === 'none' || w === 'lead') {
      // carrying: hands steady the pole, a load on the shoulder or one in both arms
      const b = this.holdBlend;
      if (this.hold === 'pole') set(right, 0.55, 1.9, b);
      else if (this.hold === 'shoulder') {
        set(right, 2.55, 1.0, b);
        right.shoulder.rotation.z = ARM_REST + 0.25 * b;
      } else if (this.hold === 'both') {
        set(left, 0.75, 0.85, b);
        set(right, 0.75, 0.85, b);
        left.shoulder.rotation.z = -0.3 * b;
        right.shoulder.rotation.z = 0.3 * b;
      }
    }
  }
}
