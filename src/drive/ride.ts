import * as THREE from 'three';
import { Trishaw } from '../trip/vehicles';
import { poolGeometry, poolMaterial } from './fleet';
import type { Body, RideKind } from './handling';
import { Cabin, GLASS, LINING } from './cabin';
import { lensGeometry, MOTO, modelOf, PAINT, TRIM, wheelGeometry } from './models';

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
  /** The work of a good mechanic: how much better than new. */
  tune: { top: number; pull: number; corner: number } | null = null;
  /** Nose down under braking, up under power. */
  dive = 0;
  /** How far the pedals have gone round. */
  crank = 0;
  private rolled = 0;
  private wheels: { o: THREE.Object3D; r: number; steers: boolean }[] = [];
  private trishaw: Trishaw | null = null;
  private heads: THREE.MeshBasicMaterial | THREE.MeshPhysicalMaterial;
  private tails: THREE.MeshBasicMaterial | THREE.MeshPhysicalMaterial;
  private pool: THREE.Mesh;
  private cabin: Cabin | null = null;

  constructor(readonly id: string, readonly kind: RideKind, readonly color: string, readonly name: [string, string], public owned: boolean, x: number, z: number, h: number) {
    this.body = { x, z, h, v: 0, slide: 0, steer: 0, gear: 1, rpm: 0, drift: 0, held: 0, boost: 0 };
    this.root.rotation.order = 'YXZ';
    const m = modelOf(kind);
    if (kind === 'trishaw') {
      this.trishaw = new Trishaw(color);
      this.root.add(this.trishaw.root);
    } else {
      // lacquer over the colour, so that the sky lies along the car's flanks
      const paint = kind === 'car' ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 }) : PAINT.clone();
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
    const lamp = (color: string, emissive: string) => (kind === 'car' ? new THREE.MeshPhysicalMaterial({ color, emissive, roughness: 0.25, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 }) : new THREE.MeshBasicMaterial());
    this.heads = lamp('#76828a', '#fff0cc');
    this.tails = lamp('#9a120c', '#ff2414');
    for (const [list, size, mat] of [[m.head, m.lens, this.heads], [m.tail, m.tailLens ?? m.lens, this.tails]] as const) for (const at of list) {
      const o = new THREE.Mesh(lensGeometry(kind !== 'car').scale(size[0], size[1], kind === 'car' ? 0.12 : 0.06), mat);
      o.position.set(at.x, at.y, at.z);
      this.root.add(o);
    }
    pool ??= { g: poolGeometry(), m: poolMaterial() };
    this.pool = new THREE.Mesh(pool.g, pool.m);
    this.pool.position.z = -m.length / 2;
    this.pool.renderOrder = 3;
    this.pool.visible = false;
    this.root.add(this.pool);
    if (kind === 'car') {
      const glass = new THREE.Mesh(m.glass!, GLASS);
      glass.renderOrder = 2;
      this.root.add(glass, new THREE.Mesh(m.lining!, LINING));
      this.cabin = new Cabin();
      this.root.add(this.cabin.root);
    }
    this.lamps(0, false, false);
  }

  /** From the driver's seat the driver's own body is left out, and the arms come into view. */
  inside(on: boolean) { this.cabin?.inside(on); }

  /** What moves by itself while it is driven: needles, wipers, the garland on the mirror. `light` is 1 by day and 0 at night. */
  live(dt: number, o: { wet: number; light: number; driven: boolean; hired?: boolean }) { this.cabin?.live(dt, this.body, o); }

  lamps(level: number, on: boolean, braking: boolean) {
    if (this.heads instanceof THREE.MeshPhysicalMaterial && this.tails instanceof THREE.MeshPhysicalMaterial) {
      this.heads.emissiveIntensity = on ? 0.12 + level * 3 : 0;
      this.tails.emissiveIntensity = braking ? 2.6 : on ? level * 0.8 : 0;
    } else {
      this.heads.color.set('#fff3d2').multiplyScalar(on ? 0.8 + level * 3 : 0.7);
      this.tails.color.set('#c81a10').multiplyScalar(braking ? 2.6 : on ? 0.45 + level * 0.8 : 0.4);
    }
    this.pool.visible = on && level > 0.05 && this.kind !== 'trishaw';
    if (this.pool.visible) pool!.m.opacity = level * 0.75;
  }

  /** Puts the model where the body is; `moved` metres rolled since last time. */
  pose(moved: number) {
    const b = this.body;
    this.root.position.set(b.x, this.y, b.z);
    this.root.rotation.set(this.pitch + this.dive, b.h, this.roll + this.lean);
    // in a drift the front wheels point where it is going, not where the nose is
    const counter = b.drift > 0.05 ? Math.atan2(b.slide, Math.max(4, b.v)) * Math.min(1, b.drift * 1.6) : 0;
    this.rolled += moved;
    this.crank += moved / 0.95;
    this.trishaw?.update(moved);
    for (const w of this.wheels) w.o.rotation.set(-this.rolled / w.r, w.steers ? (b.steer - counter) * (this.kind === 'moto' ? 0.4 : 1) : 0, 0);
  }

  /** Where the rider's body goes, in the vehicle's own space. */
  readonly saddle = () => (this.kind === 'moto' ? new THREE.Vector3(0, MOTO.seat - 0.06, MOTO.seatZ + 0.02) : new THREE.Vector3(0, 0.83, 0.15));
  /** The driver's eyes. */
  readonly eye = () => (this.kind === 'car' ? new THREE.Vector3(0.36, 1.25, 0.16) : this.kind === 'moto' ? new THREE.Vector3(0, 1.5, 0.02) : new THREE.Vector3(0, 1.62, 0.05));
}
