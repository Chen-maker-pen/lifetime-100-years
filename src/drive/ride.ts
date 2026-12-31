import * as THREE from 'three';
import { bare, bareMaterial } from '../sky/bare';
import { Trishaw } from '../trip/vehicles';
import { Cabin, LINING } from './cabin';
import { lacquer, lightCars, loadCar, loadLight, MATS, numberPlate, plateGeometry, shapeOf, specOf, type Shape, type Style } from './cars';
import { poolGeometry, poolMaterial } from './fleet';
import { SPECS, type Body, type RideKind, type Spec } from './handling';
import { lensGeometry, MOTO, modelOf, PAINT, TRIM, wheelGeometry } from './models';

// A vehicle the player can take, with wheels that turn and steer, working
// lamps and, in a car, a cabin to look out from. A motorbike or trishaw is the
// same model as the traffic's; a car is a full model close to, and the
// traffic's light one further off.

let pool: { g: THREE.BufferGeometry; m: THREE.MeshBasicMaterial } | null = null;
/** Nearer than this a car shows its full model, m. */
const CLOSE = 27;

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
  /** How this one drives, and how much room it takes. */
  spec: Spec;
  style: Style;
  private rolled = 0;
  private wheels: { o: THREE.Object3D; r: number; steers: boolean }[] = [];
  private trishaw: Trishaw | null = null;
  private heads: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
  private tails: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
  /** The red glass over the tail lamps, which lights up with them. */
  private ruby = MATS.ruby.clone() as THREE.MeshPhysicalMaterial;
  private pool: THREE.Mesh;
  private cabin: Cabin | null = null;
  /** The car's bodywork, close to and from further off; whichever of them has been needed so far. */
  private paint: THREE.MeshPhysicalMaterial | null = null;
  private full: THREE.Group | null = null;
  private light: ReturnType<typeof lightCars> | null = null;
  private asked = false;
  private close = false;
  /** Stands under a roof with its own lamps, so it throws no shadow of the sun. */
  private indoors = false;

  constructor(readonly id: string, readonly kind: RideKind, public color: string, readonly name: [string, string], public owned: boolean, x: number, z: number, h: number, style: Style = 'wagon') {
    this.body = { x, z, h, v: 0, slide: 0, steer: 0, gear: 1, rpm: 0, drift: 0, held: 0, boost: 0 };
    this.root.rotation.order = 'YXZ';
    this.style = style;
    this.spec = kind === 'car' ? specOf(style) : SPECS[kind];
    pool ??= { g: poolGeometry(), m: poolMaterial() };
    this.pool = new THREE.Mesh(pool.g, pool.m);
    this.pool.renderOrder = 3;
    this.pool.visible = false;
    this.root.add(this.pool);
    if (kind === 'car') {
      this.heads = bareMaterial({ vertexColors: true, emissive: '#fff0cc', emissiveIntensity: 0, roughness: 0.2, metalness: 0.2 });
      this.tails = bareMaterial({ vertexColors: true, emissive: '#ff2414', emissiveIntensity: 0, roughness: 0.3 });
      this.dress(style);
      return;
    }
    const m = modelOf(kind);
    this.pool.position.z = -m.length / 2;
    if (kind === 'trishaw') {
      this.trishaw = new Trishaw(color);
      this.root.add(this.trishaw.root);
    } else {
      const paint = bare(PAINT.clone());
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
    this.heads = new THREE.MeshBasicMaterial();
    this.tails = new THREE.MeshBasicMaterial();
    for (const [list, size, mat] of [[m.head, m.lens, this.heads], [m.tail, m.tailLens ?? m.lens, this.tails]] as const) for (const at of list) {
      const o = new THREE.Mesh(lensGeometry(true).scale(size[0], size[1], 0.06), mat);
      o.position.set(at.x, at.y, at.z);
      this.root.add(o);
    }
    this.lamps(0, false, false);
  }

  /** The car's own sizes. */
  get shape(): Shape { return shapeOf(this.style); }

  /** Makes this car one of another style. The models come when they are first needed. */
  dress(style: Style) {
    for (const o of [this.full, this.light?.mesh, this.cabin?.root]) if (o) this.root.remove(o);
    this.style = style;
    this.spec = specOf(style);
    this.full = this.light = this.cabin = null;
    this.asked = this.close = false;
    this.wheels = [];
    this.paint ??= lacquer(this.color);
    this.pool.position.z = -this.shape.length / 2;
    loadLight(style).then((g) => {
      if (!g || this.style !== style || this.light) return;
      this.light = lightCars(g, 1);
      this.light.mesh.setMatrixAt(0, new THREE.Matrix4());
      this.light.mesh.castShadow = !this.indoors;
      this.root.add(this.light.mesh);
      this.respray(this.color);
      this.show();
    });
    this.lamps(0, false, false);
  }

  /** Gives it another engine, brakes and tyres; its size stays its own. */
  handle(s: Spec) { this.spec = { ...s, hl: this.spec.hl, hw: this.spec.hw, base: this.spec.base }; }

  /** Another colour. */
  respray(color: string) {
    this.color = color;
    this.paint?.color.set(color);
    if (!this.light) return;
    this.light.mesh.setColorAt(0, new THREE.Color(color));
    this.light.mesh.instanceColor!.needsUpdate = true;
  }

  /** Under a showroom's lamps the paint glows a little, whatever the light outside. */
  polish() {
    this.indoors = true;
    if (this.light) this.light.mesh.castShadow = false;
    if (this.paint) { this.paint.emissive.set(this.color); this.paint.emissiveIntensity = 0.22; this.paint.envMapIntensity = 1.5; }
  }

  /** How far off it is seen from, in metres. Close to, the full model takes the light one's place. */
  seen(from: number) {
    if (this.kind !== 'car') return;
    this.close = from < (this.indoors ? 20 : CLOSE) + (this.close ? 4 : 0);
    if (this.close && !this.asked) {
      this.asked = true;
      const style = this.style;
      loadCar(style).then((all) => {
        if (!all) this.asked = false; // the light one will do meanwhile
        else if (this.style === style && !this.full) { this.build(all); this.show(); }
      });
    }
    this.show();
    this.cabin?.detail(from < 9);
  }
  private show() {
    const near = this.close && !!this.full;
    if (this.full) this.full.visible = near;
    if (this.cabin) this.cabin.root.visible = near;
    if (this.light) this.light.mesh.visible = !near;
  }

  private build(all: Map<string, THREE.BufferGeometry>) {
    const s = this.shape;
    const own: Record<string, THREE.Material> = { ...MATS, paint: this.paint!, head: this.heads, tail: this.tails, ruby: this.ruby, lining: LINING };
    const full = this.full = new THREE.Group();
    const wheel = new THREE.Group();
    for (const [name, g] of all) {
      const turns = name.startsWith('wheel-');
      const mat = own[turns ? name.slice(6) : name];
      if (!mat) continue;
      const o = new THREE.Mesh(g, mat);
      o.castShadow = !this.indoors && ['paint', 'trim', 'wheel-trim'].includes(name);
      o.receiveShadow = !mat.transparent;
      if (mat.transparent) o.renderOrder = 2;
      (turns ? wheel : full).add(o);
    }
    s.axles.forEach((z, i) => {
      for (const side of [1, -1]) {
        const o = new THREE.Group();
        o.position.set(side * s.track[i], s.r, z);
        o.rotation.order = 'YXZ';
        // the one wheel is modelled for the right; the left has it turned about
        const w = wheel.clone();
        if (side < 0) w.rotation.y = Math.PI;
        o.add(w);
        full.add(o);
        this.wheels.push({ o, r: s.r, steers: i === 0 });
      }
    });
    const plate = numberPlate(this.id, !this.owned);
    for (const [x, y, z, lean, end] of s.plates) {
      const o = new THREE.Mesh(plateGeometry, plate);
      o.position.set(x, y, z);
      o.rotation.set(end < 0 ? -lean : lean, end < 0 ? Math.PI : 0, 0, 'XYZ');
      full.add(o);
    }
    this.cabin = new Cabin(this.style);
    this.root.add(full, this.cabin.root);
  }

  /** From the driver's seat the driver's own body is left out, and the arms come into view. */
  inside(on: boolean, mirrors?: THREE.Material) { this.cabin?.inside(on, mirrors); }

  /** What moves by itself while it is driven: needles, wipers, the garland on the mirror. `light` is 1 by day and 0 at night. */
  live(dt: number, o: { wet: number; light: number; driven: boolean; hired?: boolean }) { this.cabin?.live(dt, this.body, o); }

  lamps(level: number, on: boolean, braking: boolean) {
    if (this.heads instanceof THREE.MeshStandardMaterial && this.tails instanceof THREE.MeshStandardMaterial) {
      this.heads.emissiveIntensity = on ? 0.12 + level * 3 : 0;
      this.tails.emissiveIntensity = braking ? 4 : on ? 0.1 + level * 1.7 : 0;
      this.ruby.emissiveIntensity = this.tails.emissiveIntensity * 0.7;
      if (this.light) {
        this.light.lamp.setXY(0, this.heads.emissiveIntensity, this.tails.emissiveIntensity * 0.6);
        this.light.lamp.needsUpdate = true;
      }
    } else {
      (this.heads as THREE.MeshBasicMaterial).color.set('#fff3d2').multiplyScalar(on ? 0.8 + level * 3 : 0.7);
      (this.tails as THREE.MeshBasicMaterial).color.set('#c81a10').multiplyScalar(braking ? 2.6 : on ? 0.45 + level * 0.8 : 0.4);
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
  readonly eye = () => (this.kind === 'car' ? Cabin.eye(this.style) : this.kind === 'moto' ? new THREE.Vector3(0, 1.5, 0.02) : new THREE.Vector3(0, 1.62, 0.05));
}
