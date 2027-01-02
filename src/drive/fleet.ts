import * as THREE from 'three';
import { bareMaterial } from '../sky/bare';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadBaked, LONGYIS, parts, SHIRTS, SKINS } from '../trip/people';
import { lightCars, loadLight, type Style } from './cars';
import { bikeOf, type Built, type Kind } from './machine';
import { MOST, type Driver } from './traffic';

// Draws all the traffic with instancing: one draw call for each kind of vehicle
// however many there are, one for the pools of light in front of them, and a
// handful for the riders.

/** Which model each kind of vehicle wears; two motorbikes in five are scooters. */
const STYLE: Record<Kind | 'scooter', Style | Built> = { moto: 'moto', scooter: 'scooter', trishaw: 'trishaw', truck: 'truck', car: 'wagon', sedan: 'sedan', hatch: 'hatch', suv: 'suv', pickup: 'linecar', van: 'van' };

const ROOM = MOST + 2;
/** Riders this close get the Blender villagers' bodies; the rest a simple figure. */
const DETAIL = 38;
const DETAILED = 7;

/** Soft patch of headlamp light on the road, brightest a few metres out. */
function poolTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d')!;
  const im = x.createImageData(64, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) {
    const v = 1 - j / 127; // 0 at the bumper, 1 far off
    const u = (i - 31.5) / 32 / (0.38 + 0.6 * v);
    const a = Math.max(0, 1 - u * u) ** 1.5 * Math.min(1, v * 7) * (1 - v) ** 1.3;
    im.data.set([255, 255, 255, a * 255], (j * 64 + i) * 4);
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export const poolMaterial = () => new THREE.MeshBasicMaterial({ color: '#ffe2a8', map: poolTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
export const poolGeometry = () => new THREE.PlaneGeometry(4.4, 13).rotateX(-Math.PI / 2).translate(0, 0.08, -6.6);

export class Fleet {
  readonly root = new THREE.Group();
  private cars = new Map<Kind | 'scooter', ReturnType<typeof lightCars>>();
  private pools: THREE.InstancedMesh;
  private simple: { shirt: THREE.InstancedMesh; rest: THREE.InstancedMesh };
  private helmets: THREE.InstancedMesh;
  private detailed: { man: THREE.InstancedMesh[]; woman: THREE.InstancedMesh[] } = { man: [], woman: [] };
  private m = new THREE.Matrix4();
  private n = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private p = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private c = new THREE.Color();
  private leans = new WeakMap<Driver, { h: number; lean: number }>();

  constructor() {
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow: boolean) => {
      const o = new THREE.InstancedMesh(g, m, n);
      o.count = 0;
      o.frustumCulled = false; // they are all round the player
      o.castShadow = shadow;
      o.receiveShadow = shadow;
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.root.add(o);
      return o;
    };
    for (const [kind, style] of Object.entries(STYLE) as [Kind | 'scooter', Style | Built][]) loadLight(style).then((g) => {
      if (!g) return;
      const c = lightCars(g, ROOM);
      c.mesh.count = 0;
      c.mesh.frustumCulled = false;
      this.root.add(c.mesh);
      this.cars.set(kind, c);
    });
    this.pools = inst(poolGeometry(), poolMaterial(), ROOM, false);
    this.pools.renderOrder = 3;
    // simple riders: a shirt in anyone's colour over trousers, skin and hair
    const f = parts(true, false);
    const tint = (g: THREE.BufferGeometry, hex: string) => {
      const flat = g.index ? g.toNonIndexed() : g;
      flat.deleteAttribute('uv');
      const c = new THREE.Color(hex);
      const a = new Float32Array(flat.attributes.position.count * 3);
      for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
      return flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
    };
    this.simple = {
      shirt: inst(f.shirt, bareMaterial({ roughness: 0.85 }), ROOM * 2, true),
      rest: inst(mergeGeometries([tint(f.cloth, LONGYIS[0]), tint(f.skin, SKINS[0]), tint(f.hair, '#14110e')])!, TRIM, ROOM * 2, true),
    };
    this.helmets = inst(new THREE.SphereGeometry(0.262, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(0.3).scale(1, 1, 1.02), PAINT_PLAIN, ROOM * 2, true);
    for (const [who, key] of [['man', 'sit-man'], ['woman', 'sit-woman']] as const) {
      loadBaked(key).then((b) => {
        if (!b) return;
        for (const [slot, part] of Object.entries(b.slots)) {
          if (slot === 'hat' || slot === 'eyes') continue;
          const o = inst(part.geometry, part.material, DETAILED * 2, slot !== 'hair');
          o.name = slot;
          this.detailed[who].push(o);
        }
      });
    }
  }

  private put(mesh: THREE.InstancedMesh, m: THREE.Matrix4, color?: THREE.Color) {
    const i = mesh.count;
    if (i >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(i, m);
    if (color) mesh.setColorAt(i, color);
    mesh.count = i + 1;
  }

  /** Lays out every vehicle for this frame. lamps 0..1: headlamps on. */
  draw(drivers: Driver[], dt: number, lamps: number, eye: THREE.Vector3) {
    const all: THREE.InstancedMesh[] = [...[...this.cars.values()].map((c) => c.mesh), this.pools, this.simple.shirt, this.simple.rest, this.helmets, ...this.detailed.man, ...this.detailed.woman];
    for (const o of all) o.count = 0;
    (this.pools.material as THREE.MeshBasicMaterial).opacity = lamps * 0.55;
    const near = drivers.filter((d) => d.kind === 'moto' || d.kind === 'trishaw')
      .map((d) => ({ d, k: (d.at.x - eye.x) ** 2 + (d.at.z - eye.z) ** 2 })).filter((o) => o.k < DETAIL * DETAIL)
      .sort((a, b) => a.k - b.k).slice(0, DETAILED).map((o) => o.d);
    for (const d of drivers) {
      let lean = 0;
      if (d.kind === 'moto') {
        let was = this.leans.get(d);
        if (!was) this.leans.set(d, was = { h: d.at.h, lean: 0 });
        const yaw = Math.atan2(Math.sin(d.at.h - was.h), Math.cos(d.at.h - was.h)) / Math.max(dt, 1e-3);
        was.h = d.at.h;
        was.lean += (Math.max(-0.5, Math.min(0.5, d.v * yaw / 9.8)) - was.lean) * Math.min(1, dt * 5);
        lean = was.lean;
      }
      this.e.set(d.at.pitch, d.at.h, lean);
      this.m.compose(this.p.set(d.at.x, d.at.y, d.at.z), this.q.setFromEuler(this.e), this.one);
      const car = this.cars.get(d.kind === 'moto' ? bikeOf(d.look) as 'moto' | 'scooter' : d.kind);
      if (!car) continue; // its model is still on the way
      car.lamp.setXY(car.mesh.count, d.kind === 'trishaw' ? 0 : 0.15 + lamps * 3, d.braking && d.kind !== 'trishaw' ? 2.4 : lamps * 0.8);
      this.put(car.mesh, this.m, this.c.set(d.color));
      if (lamps > 0.05 && d.kind !== 'trishaw') {
        this.n.makeTranslation(0, 0, -d.half).premultiply(this.m);
        this.put(this.pools, this.n);
      }
      if (d.kind === 'moto') {
        this.rider(0, 0.33, 0.18, d.look, d.woman, near.includes(d), true);
        if (d.pillion) this.rider(0, 0.36, 0.56, d.look + 7, !d.woman, near.includes(d), d.look % 3 > 0);
      } else if (d.kind === 'trishaw') {
        this.rider(0, 0.55, 0.16, d.look, false, near.includes(d), false);
        if (d.pillion) this.rider(0.95, 0.17, 0.02, d.look + 7, true, near.includes(d), false);
      }
    }
    for (const o of all) {
      o.visible = o.count > 0;
      if (!o.visible) continue;
      o.instanceMatrix.clearUpdateRanges();
      o.instanceMatrix.addUpdateRange(0, o.count * 16);
      o.instanceMatrix.needsUpdate = true;
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
    }
    for (const c of this.cars.values()) if (c.mesh.visible) c.lamp.needsUpdate = true;
  }

  private rider(x: number, y: number, z: number, look: number, woman: boolean, detail: boolean, helmet: boolean) {
    this.n.makeTranslation(x, y, z).premultiply(this.m);
    const real = this.detailed[woman ? 'woman' : 'man'];
    const shirt = SHIRTS[look % SHIRTS.length];
    if (detail && real.length) {
      for (const o of real) {
        const c = o.name === 'shirt' ? shirt : o.name === 'cloth' ? LONGYIS[(look >> 2) % LONGYIS.length] : o.name === 'skin' ? SKINS[(look >> 1) % SKINS.length] : null;
        this.put(o, this.n, c ? this.c.set(c) : undefined);
      }
    } else {
      this.put(this.simple.shirt, this.n, this.c.set(shirt));
      this.put(this.simple.rest, this.n);
    }
    if (helmet) {
      this.n.makeTranslation(x, y + 1.27, z + 0.01).premultiply(this.m);
      this.put(this.helmets, this.n, this.c.set(['#1b1c1f', '#e8e6e0', '#a8221c', '#1d3f7a', '#c9a02a'][look % 5]));
    }
  }
}

const TRIM = bareMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });
const PAINT_PLAIN = bareMaterial({ roughness: 0.35, metalness: 0.1 });
