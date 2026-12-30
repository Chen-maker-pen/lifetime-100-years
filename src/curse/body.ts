import * as THREE from 'three';
import type { Rig } from '../thazin/avatar';

// Bodies in a fight. Hands and feet are put where they belong (on a stick, on
// someone's shoulders, planted on the ground) and the limbs follow; a body
// that is knocked down falls as a weight does, joint by joint, and gets up
// from however it came to lie.
//
// Everything is in the space of the avatar's root: x to its right, y up, -z ahead.

const THIGH = 0.43;
const SHIN = 0.38;
const UPPER = 0.29;
const FORE = 0.25;
const HIP = 0.86;
/** Ankle above the sole. */
const SOLE = 0.05;

const Y = new THREE.Vector3(0, 1, 0);
/** How a stick lies in the fist, seen from the wrist. A held thing's own up points this way. */
export const GRIP = new THREE.Vector3(0, -0.55, -0.835).normalize();
export const gripped = new THREE.Quaternion().setFromUnitVectors(Y, GRIP);

const clamp = THREE.MathUtils.clamp;
export const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

// ---------------------------------------------------------------------------
// Poses

/**
 * A body at one moment. `hip` moves the pelvis; `yaw` turns it (left is positive), `twist` the shoulders over it;
 * `lean` is forward, `side` to the right. Hands and ankles are points, `rd` and `ld` where what they hold points.
 */
export interface Pose {
  hip: number[]; yaw: number; lean: number; twist: number; side: number; look: number[];
  r: number[]; rd: number[]; l: number[]; ld: number[]; fl: number[]; fr: number[];
}
export const STAND: Pose = {
  hip: [0, -0.02, 0], yaw: 0, lean: 0.04, twist: 0, side: 0, look: [0, 0],
  r: [0.27, 0.93, -0.12], rd: [0.1, -0.35, -1], l: [-0.33, 1.16, -0.33], ld: [-0.12, 1, -0.2],
  fl: [-0.1, 0, -0.04], fr: [0.1, 0, 0.05],
};
const mixN = (a: number, b: number, k: number) => a + (b - a) * k;
const mixA = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
export function between(a: Pose, b: Pose, k: number): Pose {
  return {
    hip: mixA(a.hip, b.hip, k), yaw: mixN(a.yaw, b.yaw, k), lean: mixN(a.lean, b.lean, k), twist: mixN(a.twist, b.twist, k), side: mixN(a.side, b.side, k), look: mixA(a.look, b.look, k),
    r: mixA(a.r, b.r, k), rd: mixA(a.rd, b.rd, k), l: mixA(a.l, b.l, k), ld: mixA(a.ld, b.ld, k), fl: mixA(a.fl, b.fl, k), fr: mixA(a.fr, b.fr, k),
  };
}
export const pose = (from: Pose, o: Partial<Pose>): Pose => ({ ...from, ...o });

/** One key of a movement: the pose reached at this second. `hard` arrives at full speed, as a blow does. */
export interface Key { t: number; p: Pose; hard?: boolean; }
export function at(keys: Key[], t: number): Pose {
  let i = 1;
  while (i < keys.length - 1 && t > keys[i].t) i++;
  const a = keys[i - 1], b = keys[i];
  const k = clamp((t - a.t) / Math.max(1e-4, b.t - a.t), 0, 1);
  // a blow gathers speed until it lands, and what follows runs on out of it
  return between(a.p, b.p, a.hard && b.hard ? k : b.hard ? k * k : a.hard ? 1 - (1 - k) * (1 - k) : ease(k));
}

// ---------------------------------------------------------------------------
// Joints

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const m1 = new THREE.Matrix4();

/** The turn of a limb that hangs along -y when at rest and folds towards `bend`. */
function limb(dir: THREE.Vector3, bend: THREE.Vector3, back: boolean, out: THREE.Quaternion) {
  const y = v1.copy(dir).negate();
  const z = v2.copy(bend).addScaledVector(dir, -bend.dot(dir));
  if (z.lengthSq() < 1e-8) z.set(0, dir.z, -dir.y).addScaledVector(dir, 0);
  z.normalize();
  if (!back) z.negate();
  const x = v3.crossVectors(y, z).normalize();
  return out.setFromRotationMatrix(m1.makeBasis(x, y, z));
}

interface Snap { at: THREE.Vector3; q: THREE.Quaternion[]; }

/** Moves one rig. Made anew each frame costs nothing: it keeps no state but scratch. */
export class Puppet {
  private bq = new THREE.Quaternion();
  private uq = new THREE.Quaternion();
  constructor(readonly rig: Rig) {}

  private joints() { const { rig: g } = this; return [g.body, g.upper, g.head, ...g.arms.flatMap((a) => [a.shoulder, a.elbow, a.wrist]), ...g.legs.flatMap((l) => [l.hip, l.knee, l.ankle])]; }
  snap(): Snap { return { at: this.rig.body.position.clone(), q: this.joints().map((o) => o.quaternion.clone()) }; }
  /** Goes back towards an earlier pose: k = 1 is all of it. The legs can keep more or less of it than the rest. */
  blend(s: Snap, k: number, legs = k) {
    this.rig.body.position.lerp(s.at, Math.max(k, legs));
    this.joints().forEach((o, i) => { const w = i > 8 || i === 0 ? legs : k; if (w > 0) o.quaternion.slerp(s.q[i], w); });
  }

  /** Hips and back. Call before the hands and feet. */
  trunk(x: number, y: number, z: number, yaw: number, lean: number, twist: number, side: number) {
    const { body, upper } = this.rig;
    body.rotation.set(-lean * 0.22, yaw, -side * 0.3, 'YXZ');
    // turns about the hips, not the ground
    v1.set(0, HIP, 0).applyQuaternion(body.quaternion);
    body.position.set(x - v1.x, y + HIP - v1.y, z - v1.z);
    upper.rotation.set(-lean, twist, -side, 'YXZ');
    this.settle();
  }
  settle() { this.bq.copy(this.rig.body.quaternion); this.uq.copy(this.bq).multiply(this.rig.upper.quaternion); }

  /** A hand to a point, by way of the elbow. `points` is where the thing it holds should point. */
  hand(i: 0 | 1, to: THREE.Vector3, points: THREE.Vector3 | null, elbowOut = 0.55) {
    const { body, upper, arms } = this.rig;
    const a = arms[i];
    const s = i ? 1 : -1;
    const from = v4.copy(a.shoulder.position).applyQuaternion(upper.quaternion).add(upper.position).applyQuaternion(this.bq).add(body.position);
    const d = to.clone().sub(from);
    const L = clamp(d.length(), 0.14, UPPER + FORE - 0.012);
    d.normalize();
    // the elbow hangs down and out
    const pole = new THREE.Vector3(s * elbowOut, -0.8, 0.35).applyQuaternion(this.uq);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    const cos = clamp((UPPER * UPPER + L * L - FORE * FORE) / (2 * UPPER * L), -1, 1);
    const u = d.clone().multiplyScalar(cos).addScaledVector(pole, Math.sqrt(1 - cos * cos));
    const q = new THREE.Quaternion();
    limb(u, pole.clone().negate(), false, q);
    a.shoulder.quaternion.copy(this.uq).invert().multiply(q);
    const fold = Math.PI - Math.acos(clamp((UPPER * UPPER + FORE * FORE - L * L) / (2 * UPPER * FORE), -1, 1));
    a.elbow.rotation.set(fold, 0, 0);
    a.wrist.quaternion.identity();
    if (!points) return;
    // the wrist gives only so far
    const e = q.multiply(a.elbow.quaternion);
    const now = GRIP.clone().applyQuaternion(e);
    const want = points.clone().normalize();
    const angle = now.angleTo(want);
    const turn = new THREE.Quaternion().setFromUnitVectors(now, want);
    const part = new THREE.Quaternion().slerp(turn, Math.min(1, 1.25 / Math.max(angle, 1e-4)));
    a.wrist.quaternion.copy(e).invert().multiply(part).multiply(e);
  }

  /** An ankle to a point `lift` over the ground, the knee ahead of it. */
  foot(i: 0 | 1, x: number, lift: number, z: number, ground = 0) {
    const { body, legs } = this.rig;
    const g = legs[i];
    const from = v4.copy(g.hip.position).applyQuaternion(this.bq).add(body.position);
    const d = new THREE.Vector3(x, SOLE + lift + ground, z).sub(from);
    const L = clamp(d.length(), 0.3, THIGH + SHIN - 0.004);
    d.normalize();
    const pole = new THREE.Vector3((i ? 1 : -1) * 0.18, 0, -1).applyQuaternion(this.bq);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    const cos = clamp((THIGH * THIGH + L * L - SHIN * SHIN) / (2 * THIGH * L), -1, 1);
    const u = d.multiplyScalar(cos).addScaledVector(pole, Math.sqrt(1 - cos * cos));
    const q = new THREE.Quaternion();
    limb(u, pole.clone().negate(), true, q);
    g.hip.quaternion.copy(this.bq).invert().multiply(q);
    const fold = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - L * L) / (2 * THIGH * SHIN), -1, 1));
    g.knee.rotation.set(-fold, 0, 0);
    // the sole flat, unless the foot is in the air
    const e = q.multiply(g.knee.quaternion);
    const flat = new THREE.Quaternion().setFromAxisAngle(Y, new THREE.Euler().setFromQuaternion(this.bq, 'YXZ').y);
    g.ankle.quaternion.copy(e).invert().multiply(flat);
    if (lift > 0.25) g.ankle.quaternion.slerp(new THREE.Quaternion(), 0.7);
  }

  /** The whole of a pose. */
  set(p: Pose, legs = true) {
    this.trunk(p.hip[0], p.hip[1], p.hip[2], legs ? p.yaw : p.yaw * 0.4, p.lean, p.twist + (legs ? 0 : p.yaw * 0.6), p.side);
    this.hand(1, new THREE.Vector3(...p.r), new THREE.Vector3(...p.rd));
    this.hand(0, new THREE.Vector3(...p.l), new THREE.Vector3(...p.ld));
    if (legs) { this.foot(0, p.fl[0], p.fl[1], p.fl[2]); this.foot(1, p.fr[0], p.fr[1], p.fr[2]); }
    // the eyes stay on what is in front
    this.rig.head.rotation.set(p.lean * 0.75 + p.look[0], -(p.yaw + p.twist) * 0.75 + p.look[1], p.side * 0.6, 'YXZ');
  }
}

// ---------------------------------------------------------------------------
// A shove that runs through a body and dies away

/** The upper body knocked off its balance, springing back. */
export class Jolt {
  /** Forward, to the right, and turned left, radians; and how fast each is going. */
  x = [0, 0, 0];
  private v = [0, 0, 0];
  /** `ahead` and `right` say where the push goes, `spin` how much it turns the shoulders. */
  push(ahead: number, right: number, spin: number) { this.v[0] += ahead; this.v[1] += right; this.v[2] += spin; }
  update(dt: number, stiff = 95, damp = 11) {
    for (let n = Math.ceil(dt / 0.012), h = dt / Math.max(1, n); n > 0; n--) {
      for (let i = 0; i < 3; i++) { this.v[i] += (-stiff * this.x[i] - damp * this.v[i]) * h; this.x[i] = clamp(this.x[i] + this.v[i] * h, -1.1, 1.1); }
    }
  }
  get still() { return Math.abs(this.x[0]) + Math.abs(this.x[1]) + Math.abs(this.x[2]) + (Math.abs(this.v[0]) + Math.abs(this.v[1]) + Math.abs(this.v[2])) * 0.1 < 0.01; }
  apply(g: Rig) {
    const [f, r, t] = this.x;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-f, t, -r, 'YXZ'));
    g.upper.quaternion.premultiply(q);
    g.body.quaternion.premultiply(new THREE.Quaternion().slerp(q, 0.18));
    // the head is left behind, then whips after it
    g.head.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(f * 0.5 - this.v[0] * 0.05, -this.v[2] * 0.04, r * 0.4 - this.v[1] * 0.05)));
  }
}

// ---------------------------------------------------------------------------
// Falling

const HL = 0, HR = 1, SL = 2, SR = 3, HD = 4, EL = 5, ER = 6, WL = 7, WR = 8, KL = 9, KR = 10, AL = 11, AR = 12;
const LINKS: [number, number, number][] = [
  [HL, HR, 0.18], [SL, SR, 0.356], [HL, SL, 0.572], [HR, SR, 0.572], [HL, SR, 0.625], [HR, SL, 0.625], [HD, SL, 0.32], [HD, SR, 0.32],
  [SL, EL, UPPER], [SR, ER, UPPER], [EL, WL, FORE], [ER, WR, FORE], [HL, KL, THIGH], [HR, KR, THIGH], [KL, AL, SHIN], [KR, AR, SHIN],
];
/** No nearer than this: necks, elbows and knees that fold only so far, legs that do not cross. */
const APART: [number, number, number][] = [
  [HD, HL, 0.76], [HD, HR, 0.76], [SL, WL, 0.2], [SR, WR, 0.2], [HL, AL, 0.34], [HR, AR, 0.34], [KL, KR, 0.13], [AL, AR, 0.12],
  [KL, SL, 0.42], [KR, SR, 0.42], [WL, WR, 0.12], [WL, HR, 0.14], [WR, HL, 0.14], [EL, HL, 0.18], [ER, HR, 0.18],
];
const ROUND = [0.1, 0.1, 0.09, 0.09, 0.1, 0.045, 0.045, 0.035, 0.035, 0.06, 0.06, 0.05, 0.05];
/** One over the weight, so arms follow the trunk and not the other way about. */
const LIGHT = [0.5, 0.5, 0.5, 0.5, 1, 1.5, 1.5, 2.2, 2.2, 1, 1, 1.4, 1.4];
const STEP = 1 / 100;

export interface Blow {
  /** Which way it drives, a unit vector over the ground. */
  x: number; z: number;
  /** Metres a second it gives to what it lands on. */
  power: number;
  /** Metres over the ground where it lands. */
  y: number;
  /** Upward share of it. */
  up?: number;
}

export interface Ground { surface(x: number, z: number, y?: number): number; walkable(x: number, z: number, y?: number): boolean; }

/** A body falling. Points are in the world; `to` lays them onto the rig. */
export class Ragdoll {
  readonly p: THREE.Vector3[];
  private q: THREE.Vector3[];
  private floor: number[];
  private rest = 0;
  private left = 0;
  /** Has met the ground with this much speed since last asked. */
  thud = 0;
  constructor(rig: Rig, private ground: Ground, vx: number, vz: number, b: Blow) {
    rig.root.updateMatrixWorld(true);
    const w = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const [L, R] = rig.arms, [l, r] = rig.legs;
    const head = rig.head.localToWorld(new THREE.Vector3(0, 0.1, 0));
    this.p = [w(l.hip), w(r.hip), w(L.shoulder), w(R.shoulder), head, w(L.elbow), w(R.elbow), w(L.wrist), w(R.wrist), w(l.knee), w(r.knee), w(l.ankle), w(r.ankle)];
    const y0 = rig.root.position.y;
    this.floor = this.p.map(() => y0);
    this.q = this.p.map((p, i) => {
      // what is struck goes first; the feet stay where they stood
      const near = Math.exp(-(((p.y - y0 - b.y) / 0.42) ** 2));
      const k = b.power * (0.35 + 0.95 * near) * (i >= KL ? 0.3 : 1);
      return new THREE.Vector3(p.x - (vx + b.x * k) * STEP, p.y - k * (b.up ?? 0.12) * STEP, p.z - (vz + b.z * k) * STEP);
    });
  }
  /** Struck again on the way down or on the ground. */
  kick(b: Blow) { this.p.forEach((p, i) => { this.q[i].x -= b.x * b.power * 0.5 * STEP; this.q[i].z -= b.z * b.power * 0.5 * STEP; this.q[i].y -= b.power * 0.15 * STEP; void p; }); this.rest = 0; }
  get middle() { return v1.copy(this.p[HL]).add(this.p[HR]).multiplyScalar(0.5); }
  /** On its back rather than its face. */
  get faceUp() {
    const { p } = this;
    const right = v1.copy(p[HR]).sub(p[HL]).add(p[SR]).sub(p[SL]);
    return v3.crossVectors(v2.copy(p[SL]).add(p[SR]).sub(p[HL]).sub(p[HR]), right).y > 0;
  }
  get lies() { return this.rest > 0.4; }

  update(dt: number) {
    if (dt <= 0) return;
    const { p, q } = this;
    p.forEach((o, i) => { this.floor[i] = this.ground.surface(o.x, o.z, o.y); });
    this.left = Math.min(0.1, this.left + dt);
    let moved = 0;
    for (; this.left >= STEP; this.left -= STEP) {
      p.forEach((o, i) => {
        const vx = (o.x - q[i].x) * 0.996, vy = (o.y - q[i].y) * 0.996, vz = (o.z - q[i].z) * 0.996;
        q[i].copy(o);
        o.x += vx;
        o.y += vy - 9.8 * STEP * STEP;
        o.z += vz;
      });
      for (let n = 0; n < 7; n++) {
        for (const [a, b, d] of LINKS) this.hold(a, b, d, false);
        for (const [a, b, d] of APART) this.hold(a, b, d, true);
        this.bends();
        p.forEach((o, i) => {
          const y = this.floor[i] + ROUND[i];
          if (o.y >= y) return;
          const fast = (q[i].y - o.y) / STEP;
          if (i < 5 && fast > 1.4) this.thud = Math.max(this.thud, fast);
          o.y = y;
          q[i].y = Math.min(q[i].y, y);
          // earth grips cloth
          q[i].x += (o.x - q[i].x) * 0.12;
          q[i].z += (o.z - q[i].z) * 0.12;
        });
      }
      for (let i = 0; i < 5; i++) moved = Math.max(moved, p[i].distanceTo(q[i]) / STEP);
    }
    // walls and trees stop it
    const m = this.middle;
    if (!this.ground.walkable(m.x, m.z, m.y)) p.forEach((o, i) => { const x = o.x - q[i].x, z = o.z - q[i].z; o.x -= x * 1.3; o.z -= z * 1.3; q[i].x = o.x; q[i].z = o.z; });
    this.rest = moved < 0.25 ? this.rest + dt : 0;
  }
  private hold(a: number, b: number, d: number, least: boolean) {
    const { p } = this;
    const v = v2.copy(p[b]).sub(p[a]);
    const L = v.length() || 1e-4;
    if (least && L >= d) return;
    const w = LIGHT[a] + LIGHT[b];
    v.multiplyScalar((L - d) / L / w);
    p[a].addScaledVector(v, LIGHT[a]);
    p[b].addScaledVector(v, -LIGHT[b]);
  }
  /** Knees go forward and elbows back. */
  private bends() {
    const { p } = this;
    const right = v1.copy(p[HR]).sub(p[HL]);
    const up = v2.copy(p[SL]).add(p[SR]).sub(p[HL]).sub(p[HR]);
    const ahead = v3.crossVectors(up, right).normalize();
    for (const [a, m, b, s] of [[HL, KL, AL, 1], [HR, KR, AR, 1], [SL, EL, WL, -1], [SR, ER, WR, -1]]) {
      const k = (v4.copy(p[a]).add(p[b]).multiplyScalar(-0.5).add(p[m]).dot(ahead)) * s;
      if (k > 0.015) continue;
      const push = (0.015 - k) * 0.5 * s;
      p[m].addScaledVector(ahead, push);
      p[b].addScaledVector(ahead, -push * 0.5);
      p[a].addScaledVector(ahead, -push * 0.25);
    }
  }

  /** Lays the rig along the points. The root must stand where the caller wants it. */
  to(rig: Rig) {
    rig.root.updateMatrixWorld(true);
    const p = this.p.map((o) => rig.root.worldToLocal(o.clone()));
    const mid = (a: number, b: number) => p[a].clone().add(p[b]).multiplyScalar(0.5);
    const frame = (l: number, r: number, up: THREE.Vector3) => {
      const y = up.clone().normalize();
      const x = p[r].clone().sub(p[l]);
      x.addScaledVector(y, -x.dot(y)).normalize();
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
    };
    const hips = mid(HL, HR), chest = mid(SL, SR);
    const up = chest.clone().sub(hips);
    const bq = frame(HL, HR, up), uq = frame(SL, SR, up);
    rig.body.quaternion.copy(bq);
    rig.body.position.copy(hips).sub(new THREE.Vector3(0, HIP, 0).applyQuaternion(bq));
    rig.upper.quaternion.copy(bq).invert().multiply(uq);
    const nod = new THREE.Quaternion().setFromUnitVectors(Y, p[HD].clone().sub(chest).applyQuaternion(uq.clone().invert()).normalize());
    rig.head.quaternion.identity().slerp(nod, 0.9);
    const ahead = new THREE.Vector3(0, 0, -1);
    const two = (a: number, m: number, b: number, parent: THREE.Quaternion, top: THREE.Object3D, low: THREE.Object3D, back: boolean) => {
      const u = p[m].clone().sub(p[a]).normalize(), f = p[b].clone().sub(p[m]).normalize();
      const angle = u.angleTo(f);
      const bend = f.clone().addScaledVector(u, -f.dot(u));
      // nearly straight: which way it folds is taken from the trunk, not from noise
      const plain = ahead.clone().multiplyScalar(back ? -1 : 1).applyQuaternion(parent);
      bend.lerp(plain, clamp(1 - angle / 0.5, 0, 1));
      const q = limb(u, bend, back, new THREE.Quaternion());
      top.quaternion.copy(parent).invert().multiply(q);
      low.rotation.set(back ? -angle : angle, 0, 0);
    };
    const [L, R] = rig.arms, [l, r] = rig.legs;
    two(SL, EL, WL, uq, L.shoulder, L.elbow, false);
    two(SR, ER, WR, uq, R.shoulder, R.elbow, false);
    two(HL, KL, AL, bq, l.hip, l.knee, true);
    two(HR, KR, AR, bq, r.hip, r.knee, true);
    for (const a of rig.arms) a.wrist.rotation.set(0.25, 0, 0);
    for (const g of rig.legs) g.ankle.rotation.set(-0.45, 0, 0);
  }
}
