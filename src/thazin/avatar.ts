import * as THREE from 'three';

const LEG = 0.86; // hip to sole
const THIGH = 0.43;

interface Leg { hip: THREE.Group; knee: THREE.Group; phase: number; }

/**
 * A simple villager with a distance-driven walk cycle. During stance the
 * planted foot moves backwards exactly as far as the body moves forwards,
 * so feet do not slide on the ground. Each foot plant reports a step.
 */
export type Hold = 'none' | 'pole' | 'shoulder';
export type Work = 'none' | 'bend' | 'pour' | 'cut' | 'push' | 'hand';

const HIP_Y = 0.9;

export class Avatar {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  /** Torso, head and arms; pivots at the hips so the villager can bend. */
  readonly upper = new THREE.Group();
  /** Empty group at the right hand, for tools. */
  readonly hand = new THREE.Group();
  /** What the character is carrying, which changes the arm pose. */
  hold: Hold = 'none';
  /** The job being done, if any. */
  work: Work = 'none';
  private workTime = 0;
  private bend = 0;
  private holdBlend = 0;
  private legs: Leg[] = [];
  private arms: THREE.Group[] = [];
  private blend = 0;
  private cycle = 0;
  bob = 0;

  constructor(colors: { shirt?: string; longyi?: string; skin?: string } = {}) {
    const skin = new THREE.MeshStandardMaterial({ color: colors.skin ?? '#9a6a4b', roughness: 0.7 });
    const shirt = new THREE.MeshStandardMaterial({ color: colors.shirt ?? '#e7dcc4', roughness: 0.85 });
    const longyi = new THREE.MeshStandardMaterial({ color: colors.longyi ?? '#41513f', roughness: 0.9 });
    const hair = new THREE.MeshStandardMaterial({ color: '#1d1916', roughness: 0.6 });
    const sandal = new THREE.MeshStandardMaterial({ color: '#3a2a1f', roughness: 0.8 });
    const part = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    this.root.add(this.body);
    this.upper.position.y = HIP_Y;
    this.body.add(this.upper);
    const u = this.upper;
    part(new THREE.CapsuleGeometry(0.17, 0.42, 4, 10), shirt, u, 0, 1.2 - HIP_Y, 0).scale.set(1.05, 1, 0.72);
    part(new THREE.CylinderGeometry(0.17, 0.19, 0.22, 12), longyi, this.body, 0, 0.9, 0).scale.set(1, 1, 0.75);
    part(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 8), skin, u, 0, 1.52 - HIP_Y, 0);
    part(new THREE.SphereGeometry(0.115, 16, 12), skin, u, 0, 1.63 - HIP_Y, 0).scale.set(0.92, 1.08, 1);
    part(new THREE.SphereGeometry(0.12, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair, u, 0, 1.655 - HIP_Y, 0.01);
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.095 * side, LEG, 0);
      this.body.add(hip);
      part(new THREE.CapsuleGeometry(0.075, THIGH - 0.12, 4, 8), longyi, hip, 0, -THIGH / 2, 0);
      const knee = new THREE.Group();
      knee.position.y = -THIGH;
      hip.add(knee);
      part(new THREE.CapsuleGeometry(0.055, LEG - THIGH - 0.14, 4, 8), skin, knee, 0, -(LEG - THIGH) / 2 + 0.02, 0);
      part(new THREE.BoxGeometry(0.09, 0.04, 0.25), sandal, knee, 0, -(LEG - THIGH) + 0.02, -0.06);
      this.legs.push({ hip, knee, phase: side < 0 ? 0 : 0.5 });
      const shoulder = new THREE.Group();
      shoulder.position.set(0.22 * side, 1.43 - HIP_Y, 0);
      shoulder.rotation.z = side * 0.08;
      this.upper.add(shoulder);
      part(new THREE.CapsuleGeometry(0.05, 0.46, 4, 8), shirt, shoulder, 0, -0.27, 0);
      part(new THREE.SphereGeometry(0.05, 8, 6), skin, shoulder, 0, -0.56, 0);
      if (side === 1) {
        this.hand.position.set(0, -0.6, 0);
        shoulder.add(this.hand);
      }
      this.arms.push(shoulder);
    }
  }

  /**
   * Advances the walk by the distance actually travelled this frame.
   * Returns the indexes of feet that were planted.
   */
  update(dt: number, distance: number, speed: number, stairs: boolean) {
    const moving = speed > 0.15;
    this.blend += ((moving ? 1 : 0) - this.blend) * Math.min(1, dt * 9);
    const stride = speed > 2.8 ? 0.92 : 0.68; // step length in metres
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
    const lift = stairs ? 1.8 : 1;
    this.legs.forEach((leg, i) => {
      const p = leg.phase;
      let x: number;
      let knee = 0;
      let raise = 0;
      if (p < 0.5) {
        x = stride / 2 - (p / 0.5) * stride;
        knee = 0.08;
      } else {
        const t = (p - 0.5) / 0.5;
        const s = t * t * (3 - 2 * t);
        x = -stride / 2 + s * stride;
        knee = Math.sin(Math.PI * t) * 0.95 * lift;
        raise = Math.sin(Math.PI * t) * 0.3 * lift;
      }
      const theta = Math.asin(THREE.MathUtils.clamp(x / LEG, -1, 1));
      leg.hip.rotation.x = (theta + raise) * this.blend;
      leg.knee.rotation.x = -knee * this.blend;
      if (p < 0.5) lowest = LEG - Math.sqrt(LEG * LEG - x * x);
      const arm = this.arms[i];
      arm.rotation.x = -theta * 0.9 * this.blend;
    });
    this.bob = -lowest * this.blend;
    this.body.position.y = this.bob;
    this.body.rotation.x = -0.04 * this.blend * Math.min(1, speed / 2);
    this.pose(dt);
    return planted;
  }

  /**
   * Work and carrying poses on top of the walk. Rice is planted and cut
   * bent at the waist with straight legs, the way it is done in a paddy.
   */
  private pose(dt: number) {
    const k = 1 - Math.exp(-dt * 6);
    const bendGoal = this.work === 'bend' || this.work === 'cut' ? 1.05
      : this.work === 'pour' ? 0.45 : this.work === 'push' ? 0.3 : this.work === 'hand' ? 0.12 : 0;
    this.bend += (bendGoal - this.bend) * k;
    this.holdBlend += ((this.hold === 'none' ? 0 : 1) - this.holdBlend) * k;
    if (this.work !== 'none') this.workTime += dt;
    else this.workTime = 0;
    const t = this.workTime;
    this.upper.rotation.x = -this.bend;
    // knees give a little when bending low
    for (const leg of this.legs) leg.knee.rotation.x += -0.12 * this.bend;
    this.body.position.y -= 0.04 * this.bend;
    const [left, right] = this.arms;
    // arms hang toward the ground when bent, then do the job
    const hang = this.bend * 0.95;
    left.rotation.x = left.rotation.x * (1 - this.bend) + hang;
    right.rotation.x = right.rotation.x * (1 - this.bend) + hang;
    if (this.work === 'bend') {
      // left hand holds the seedling bunch, right hand pushes hills into the mud
      left.rotation.x += 0.25;
      right.rotation.x += 0.15 + Math.max(0, Math.sin(t * 5.5)) * 0.35;
    } else if (this.work === 'cut') {
      left.rotation.x += 0.3 + Math.sin(t * 3.2) * 0.1;
      right.rotation.x += 0.2 + Math.sin(t * 3.2 + 1.2) * 0.4;
      right.rotation.z = 0.08 + Math.max(0, Math.sin(t * 3.2)) * 0.35;
    } else if (this.work === 'pour') {
      left.rotation.x += 0.5;
      right.rotation.x += 0.5;
    } else if (this.work === 'push') {
      left.rotation.x = 1.6 + Math.sin(t * 2) * 0.08;
      right.rotation.x = 1.6 + Math.sin(t * 2 + 0.3) * 0.08;
    } else if (this.work === 'hand') {
      right.rotation.x = 0.9;
    }
    if (this.work === 'none') {
      right.rotation.z = 0.08;
      // carrying: the right hand steadies the pole or load on the shoulder
      if (this.hold !== 'none') {
        right.rotation.x = right.rotation.x * (1 - this.holdBlend) + this.holdBlend * (this.hold === 'pole' ? 1.45 : 2.4);
        right.rotation.z = 0.08 + this.holdBlend * 0.25;
      }
    }
  }
}
