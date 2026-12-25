import * as THREE from 'three';
import { Trishaw } from '../trip/vehicles';
import { poolGeometry, poolMaterial } from './fleet';
import type { Body, RideKind } from './handling';
import { MOTO, modelOf, PAINT, TRIM, wheelGeometry } from './models';

// A vehicle the player can take: the same model as the traffic's, with
// wheels that turn and steer, working lamps, and a cabin to look out from.

let pool: { g: THREE.BufferGeometry; m: THREE.MeshBasicMaterial } | null = null;

export class Ride {
  readonly root = new THREE.Group();
  readonly body: Body;
  y = 0;
  pitch = 0;
  roll = 0;
  lean = 0;
  /** How far the pedals have gone round. */
  crank = 0;
  private rolled = 0;
  private wheels: { o: THREE.Object3D; r: number; steers: boolean }[] = [];
  private trishaw: Trishaw | null = null;
  private heads: THREE.MeshBasicMaterial;
  private tails: THREE.MeshBasicMaterial;
  private pool: THREE.Mesh;
  private ring: THREE.Object3D | null = null;
  private cabin = new THREE.Group();

  constructor(readonly id: string, readonly kind: RideKind, readonly color: string, readonly name: [string, string], public owned: boolean, x: number, z: number, h: number) {
    this.body = { x, z, h, v: 0, slide: 0, steer: 0, gear: 1, rpm: 0 };
    this.root.rotation.order = 'YXZ';
    const m = modelOf(kind);
    if (kind === 'trishaw') {
      this.trishaw = new Trishaw(color);
      this.root.add(this.trishaw.root);
    } else {
      const paint = PAINT.clone();
      paint.color.set(color);
      for (const [g, mat] of [[m.paint, paint], [m.trim, TRIM]] as const) {
        const o = new THREE.Mesh(g, mat);
        o.castShadow = o.receiveShadow = true;
        this.root.add(o);
      }
      const shared = new Map<string, THREE.BufferGeometry>();
      for (const w of m.wheels) {
        const key = `${w.r}-${w.w}`;
        if (!shared.has(key)) shared.set(key, wheelGeometry(w.r, w.w, kind === 'moto'));
        const o = new THREE.Mesh(shared.get(key)!, TRIM);
        o.castShadow = true;
        o.position.set(w.x, w.y, w.z);
        o.rotation.order = 'YXZ';
        this.root.add(o);
        this.wheels.push({ o, r: w.r, steers: w.steers });
      }
    }
    const lens = new THREE.SphereGeometry(0.5, 12, 8).scale(m.lens[0], m.lens[1], 0.06);
    this.heads = new THREE.MeshBasicMaterial();
    this.tails = new THREE.MeshBasicMaterial();
    for (const [list, mat] of [[m.head, this.heads], [m.tail, this.tails]] as const) for (const at of list) {
      const o = new THREE.Mesh(lens, mat);
      o.position.set(at.x, at.y, at.z);
      this.root.add(o);
    }
    pool ??= { g: poolGeometry(), m: poolMaterial() };
    this.pool = new THREE.Mesh(pool.g, pool.m);
    this.pool.position.z = -m.length / 2;
    this.pool.renderOrder = 3;
    this.pool.visible = false;
    this.root.add(this.pool);
    if (kind === 'car') this.furnish();
    this.lamps(0, false, false);
  }

  /** Dashboard, wheel, pillars and roof lining, seen only from the driver's seat (right-hand drive, as most cars in Myanmar are). */
  private furnish() {
    const dark = new THREE.MeshStandardMaterial({ color: '#25272a', roughness: 0.85, side: THREE.DoubleSide });
    const grey = new THREE.MeshStandardMaterial({ color: '#8a8780', roughness: 0.95, side: THREE.DoubleSide });
    const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      this.cabin.add(o);
      return o;
    };
    box(dark, 1.42, 0.22, 0.44, 0, 0.93, -0.74, 0.08);
    box(dark, 0.36, 0.09, 0.2, 0.36, 1.06, -0.66, 0.2);
    box(dark, 1.56, 0.02, 2.5, 0, 0.99, 0.72);
    box(grey, 1.3, 0.02, 1.9, 0, 1.49, 0.72);
    for (const s of [-1, 1]) {
      box(dark, 0.045, 0.045, 0.8, s * 0.69, 1.22, -0.76, 0.66, s * 0.1);
      box(dark, 0.05, 0.12, 2.2, s * 0.8, 0.96, 0.5);
      for (const z of [0.12, 1.0]) box(dark, 0.05, 0.5, 0.08, s * 0.74, 1.22, z, 0, 0, s * 0.2);
    }
    box(dark, 0.19, 0.05, 0.02, 0, 1.39, -0.36);
    const ring = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 8, 28), dark);
    ring.add(rim, new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.02), dark), new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateX(Math.PI / 2), dark));
    const hold = new THREE.Group();
    hold.position.set(0.36, 1.03, -0.42);
    hold.rotation.x = -0.45;
    hold.add(ring);
    this.ring = ring;
    this.cabin.add(hold);
    this.cabin.visible = false;
    this.root.add(this.cabin);
  }

  inside(on: boolean) { this.cabin.visible = on && this.kind === 'car'; }

  lamps(level: number, on: boolean, braking: boolean) {
    this.heads.color.set('#fff3d2').multiplyScalar(on ? 0.8 + level * 3 : 0.7);
    this.tails.color.set('#c81a10').multiplyScalar(braking ? 2.6 : on ? 0.45 + level * 0.8 : 0.4);
    this.pool.visible = on && level > 0.05 && this.kind !== 'trishaw';
    if (this.pool.visible) pool!.m.opacity = level * 0.75;
  }

  /** Puts the model where the body is; `moved` metres rolled since last time. */
  pose(moved: number) {
    const b = this.body;
    this.root.position.set(b.x, this.y, b.z);
    this.root.rotation.set(this.pitch, b.h, this.roll + this.lean);
    this.rolled += moved;
    this.crank += moved / 0.95;
    this.trishaw?.update(moved);
    for (const w of this.wheels) w.o.rotation.set(-this.rolled / w.r, w.steers ? b.steer * (this.kind === 'moto' ? 0.4 : 1) : 0, 0);
    if (this.ring) this.ring.rotation.z = b.steer * 5;
  }

  /** Where the rider's body goes, in the vehicle's own space. */
  readonly saddle = () => (this.kind === 'moto' ? new THREE.Vector3(0, MOTO.seat - 0.06, MOTO.seatZ + 0.02) : new THREE.Vector3(0, 0.83, 0.15));
  /** The driver's eyes. */
  readonly eye = () => (this.kind === 'car' ? new THREE.Vector3(0.36, 1.27, 0.2) : this.kind === 'moto' ? new THREE.Vector3(0, 1.5, 0.02) : new THREE.Vector3(0, 1.62, 0.05));
}
