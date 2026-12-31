import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bareMaterial } from '../sky/bare';
import { Avatar, type Look } from '../thazin/avatar';
import { Cart, CART, fuse, Ox } from '../thazin/farm/rigs';
import type { Cart as Going } from './drive';

// A racing cart as it is seen: two bullocks in cloths and pompoms of their
// owner's colour, the cart with a painted board and a pennant, and a driver.

type Woods = { wood: THREE.Material; darkWood: THREE.Material; bamboo: THREE.Material };

export class Rig {
  readonly root = new THREE.Group();
  /** Leans as the wheels lift, apart from the lie of the land. */
  private lean = new THREE.Group();
  private cart: Cart;
  private oxen: Ox[];
  private flag: THREE.Mesh;
  readonly driver: Avatar | null;
  private time = Math.random() * 9;

  constructor(woods: Woods, color: string, hides: [string, string][], look: Look | null, name = '') {
    const cloth = bareMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
    const gold = bareMaterial({ color: '#e6b94a', roughness: 0.5, metalness: 0.3 });
    this.cart = new Cart(woods);
    this.cart.update(0, true, 0, 0);
    // no load and no prop stick in a race
    const body = this.cart.root;
    for (const o of [...body.children]) if (!o.visible || o === this.cart.ploughSlot) body.remove(o);
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; to.add(q); return q; };
    for (const e of [-1, 1]) {
      put(new THREE.BoxGeometry(0.03, 0.34, 2.36), cloth, e * 0.585, 1.21, -0.15, body);
      put(new THREE.BoxGeometry(0.036, 0.05, 2.38), gold, e * 0.587, 1.36, -0.15, body);
    }
    put(new THREE.BoxGeometry(1.14, 0.34, 0.03), cloth, 0, 1.21, 1.04, body);
    put(new THREE.CylinderGeometry(0.018, 0.022, 2.1, 6), woods.bamboo, 0.5, 2, 1, body);
    fuse(body, []);
    this.flag = put(new THREE.PlaneGeometry(0.85, 0.42, 8, 1).translate(0.425, 0, 0).rotateY(-Math.PI / 2), cloth, 0.5, 2.8, 1, body);
    this.lean.add(body);

    this.oxen = hides.map(([hide, shade]) => new Ox(hide, shade));
    const pompom = new THREE.IcosahedronGeometry(0.06, 1);
    this.oxen.forEach((o, i) => {
      const team = new THREE.Group();
      team.position.set(i ? 0.5 : -0.5, 0, -CART.oxen);
      // a cloth over the back, and pompoms at the collar
      put(new THREE.CylinderGeometry(0.46, 0.46, 0.62, 14, 1, true, -1.2, 2.4).rotateX(-Math.PI / 2).scale(0.84, 1, 1), cloth, 0, 1, 0.22, o.root);
      put(mergeGeometries([-1, -0.5, 0, 0.5, 1].map((k) => pompom.clone().translate(Math.sin(k) * 0.25, -Math.cos(k) * 0.25, -0.12)))!, gold, 0, 0, 0, o.neck);
      team.add(o.root);
      this.root.add(team);
    });
    this.root.add(this.lean);
    this.driver = look && new Avatar(look);
    if (this.driver) this.driver.who = name;
    if (this.driver) { this.driver.work = 'sit'; this.root.add(this.driver.root); this.driver.root.position.set(0, CART.seat.y - 0.06, CART.seat.z + 0.35); }
  }

  /** The point where the driver sits. */
  seat(out: THREE.Vector3) { this.root.updateMatrixWorld(); return this.lean.localToWorld(out.set(0, CART.seat.y - 0.06, CART.seat.z + 0.35)); }
  /** Which way the seat is turned. */
  turned(out: THREE.Quaternion) { return this.lean.getWorldQuaternion(out); }

  /** Stands it on the ground where it now is and moves the legs and wheels. `ground` gives the height of the land. */
  place(c: Going, ground: (x: number, z: number) => number, dt: number) {
    this.time += dt;
    const sin = Math.sin(c.h), cos = Math.cos(c.h);
    const front = ground(c.x - sin * CART.oxen, c.z - cos * CART.oxen), here = ground(c.x, c.z);
    this.root.position.set(c.x, here, c.z);
    this.root.rotation.set(Math.atan2(front - here, CART.oxen), c.h, 0, 'YXZ');
    const run = THREE.MathUtils.smoothstep(c.v, 3, 7);
    // on rough ground at speed the whole cart rattles
    this.lean.rotation.z = c.tip * 0.42 + Math.sin(this.time * 23) * 0.008 * run;
    this.lean.position.y = Math.abs(c.tip) * 0.24 + Math.abs(Math.sin(this.time * 17)) * 0.018 * run;
    if (this.driver) {
      this.driver.root.position.set(-c.tip * 0.42, CART.seat.y - 0.06 + this.lean.position.y, CART.seat.z + 0.35);
      this.driver.root.rotation.z = c.tip * 0.25;
      this.driver.update(dt, 0, 0, false);
    }
    this.cart.update(c.v * dt, true, 0, 0);
    this.oxen.forEach((o, i) => {
      const team = o.root.parent!;
      team.rotation.y = c.steer * 0.16;
      team.position.x = (i ? 0.5 : -0.5) - c.steer * 0.16;
      o.update(dt, Math.min(2.4, c.v), c.v < 0.2 && Math.sin(this.time * 0.3 + i * 2) > 0.2, run);
    });
    const at = this.flag.geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < at.count; k++) { const z = at.getZ(k); at.setX(k, Math.sin(this.time * (5 + c.v) - z * 6) * 0.09 * z); }
    at.needsUpdate = true;
  }
}
