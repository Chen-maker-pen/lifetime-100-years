import * as THREE from 'three';
import { bareMaterial } from '../sky/bare';
import BUILT from './built.json';
import { bikePlate, lacquer, lightCars, loadCar, loadLight, MATS, plateGeometry } from './cars';

// The motorbikes, the pedal trishaw and the rice truck. tools/cars/bikes.py
// shapes them ahead of time the way tools/cars shapes the cars: a full model to
// ride and stand beside, a light one for the traffic and for further off.
// built.json, written by the same tool, says where the parts that move are.

export type Built = keyof typeof BUILT;
/** Every kind of vehicle in the traffic. */
export type Kind = 'moto' | 'trishaw' | 'truck' | 'car' | 'sedan' | 'hatch' | 'suv' | 'pickup' | 'van';

interface Plan {
  length: number; width: number; height: number;
  /** The steering: height and distance along of a point on its axis, and how far back that leans. */
  pivot?: number[];
  /** x, y, z, radius, and 1 if it steers. */
  wheels: number[][];
  /** x, y, z, lean. */
  plate?: number[];
  /** Height and distance along of the middle of the pedals. */
  crank?: number[];
}
export const planOf = (k: Built) => BUILT[k] as Plan;

/** Underbone or scooter: every bike keeps the one its number gives it. */
export const bikeOf = (n: number): Built => (Math.abs(n) % 5 < 2 ? 'scooter' : 'moto');
export const bikeFor = (id: string): Built => {
  // the player's own is the one every family has
  if (id === 'my-moto') return 'moto';
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return bikeOf(n >> 3);
};

/** Handlebars turn no further than the rider's hands can follow. */
const TURN = 0.32;

/** One of them, with wheels, handlebars and pedals that turn and lamps that light. */
export class Machine {
  readonly root = new THREE.Group();
  readonly plan: Plan;
  private paint: THREE.MeshPhysicalMaterial;
  private heads = bareMaterial({ vertexColors: true, emissive: '#fff0cc', emissiveIntensity: 0, roughness: 0.2, metalness: 0.2 });
  private tails = bareMaterial({ vertexColors: true, emissive: '#ff2414', emissiveIntensity: 0, roughness: 0.3 });
  /** The red glass over the tail lamp, which lights up with it. */
  private ruby = MATS.ruby.clone() as THREE.MeshPhysicalMaterial;
  private light: ReturnType<typeof lightCars> | null = null;
  private full: THREE.Group | null = null;
  private asked = false;
  private close = false;
  private front = new THREE.Group();
  private axis = new THREE.Vector3(0, 1, 0);
  private wheels: { o: THREE.Object3D; r: number }[] = [];
  private pedals: THREE.Group | null = null;
  private stand: THREE.Group | null = null;

  constructor(readonly kind: Built, private color: string, private id = '', private hire = false) {
    this.plan = planOf(kind);
    this.paint = lacquer(color);
    loadLight(kind).then((g) => {
      if (!g) return;
      this.light = lightCars(g, 1);
      this.light.mesh.setMatrixAt(0, new THREE.Matrix4());
      this.root.add(this.light.mesh);
      this.respray(this.color);
      this.lamps(this.heads.emissiveIntensity, this.tails.emissiveIntensity);
      this.show();
    });
  }

  respray(color: string) {
    this.color = color;
    this.paint.color.set(color);
    if (!this.light) return;
    this.light.mesh.setColorAt(0, new THREE.Color(color));
    this.light.mesh.instanceColor!.needsUpdate = true;
  }

  /** How far off it is seen from, in metres. Close to, the full model takes the light one's place. */
  seen(from: number) {
    this.close = from < 16 + (this.close ? 3 : 0);
    if (this.close && !this.asked) {
      this.asked = true;
      loadCar(this.kind).then((all) => {
        if (!all) this.asked = false; // the light one will do meanwhile
        else { this.build(all); this.show(); }
      });
    }
    this.show();
  }
  private show() {
    const near = this.close && !!this.full;
    if (this.full) this.full.visible = near;
    if (this.light) this.light.mesh.visible = !near;
  }

  private build(all: Map<string, THREE.BufferGeometry>) {
    const { pivot, wheels, crank, plate } = this.plan;
    const own: Record<string, THREE.Material> = { ...MATS, paint: this.paint, head: this.heads, tail: this.tails, ruby: this.ruby };
    const full = this.full = new THREE.Group();
    const wheel = new THREE.Group();
    const hang = (g: THREE.Group, y: number, z: number) => { g.position.set(0, y, z); full.add(g); return g; };
    if (pivot) { hang(this.front, pivot[0], pivot[1]); this.axis.set(0, Math.cos(pivot[2]), Math.sin(pivot[2])); }
    for (const [name, g] of all) {
      const [, set, part] = /^(?:(front|wheel|crank|stand)-)?(.+)$/.exec(name)!;
      const mat = own[part];
      if (!mat) continue;
      const o = new THREE.Mesh(g, mat);
      o.castShadow = !mat.transparent;
      o.receiveShadow = !mat.transparent;
      if (mat.transparent) o.renderOrder = 2;
      if (set === 'wheel') wheel.add(o);
      else if (set === 'front') { o.position.copy(this.front.position).negate(); this.front.add(o); }
      else if (set === 'crank') (this.pedals ??= hang(new THREE.Group(), crank![0], crank![1])).add(o);
      else if (set === 'stand') (this.stand ??= hang(new THREE.Group(), 0, 0)).add(o);
      else full.add(o);
    }
    // the one wheel is modelled at the size of the first
    if (wheel.children.length) for (const [x, y, z, r, steers] of wheels) {
      const o = wheel.clone();
      const k = r / wheels[0][3];
      o.scale.set(1, k, k);
      o.position.set(x, y, z);
      if (steers) { o.position.sub(this.front.position); this.front.add(o); } else full.add(o);
      this.wheels.push({ o, r });
    }
    if (plate) {
      const o = new THREE.Mesh(plateGeometry, bikePlate(this.id, this.hire));
      o.scale.set(0.19 / 0.335, 0.14 / 0.094, 1);
      o.position.set(plate[0], plate[1], plate[2]);
      o.rotation.x = plate[3];
      full.add(o);
    }
    this.root.add(full);
  }

  /** `rolled` metres so far, handlebars turned by `steer`, pedals gone round by `crank`. */
  pose(rolled: number, steer: number, crank: number, parked: boolean) {
    this.front.quaternion.setFromAxisAngle(this.axis, Math.max(-TURN, Math.min(TURN, steer)));
    for (const w of this.wheels) w.o.rotation.x = -rolled / w.r;
    if (this.pedals) this.pedals.rotation.x = -crank;
    if (this.stand) this.stand.visible = parked;
  }

  /** How brightly the headlamp and the tail lamp burn. */
  lamps(head: number, tail: number) {
    this.heads.emissiveIntensity = head;
    this.tails.emissiveIntensity = tail;
    this.ruby.emissiveIntensity = tail * 0.7;
    if (!this.light) return;
    this.light.lamp.setXY(0, head, tail * 0.6);
    this.light.lamp.needsUpdate = true;
  }
}
