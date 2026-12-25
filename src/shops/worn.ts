import * as THREE from 'three';
import type { Avatar } from '../thazin/avatar';
import { PLAYER_LOOK } from '../thazin/looks';
import { good, type Slot } from './goods';

// What the player has bought and put on: cloth takes the garment's colour,
// and sandals, watch, glasses, chain and shoulder bag are small models that
// ride on the body's joints.

export type Worn = Partial<Record<Slot, string>>;

const mat = (color: string, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};

function sandal(color: string, side: number) {
  const g = new THREE.Group();
  const sole = new THREE.Shape();
  sole.absellipse(0, 0.055, 0.046, 0.075, 0, Math.PI, false, 0);
  sole.absellipse(0, -0.075, 0.036, 0.045, Math.PI, Math.PI * 2, false, 0);
  const flat = new THREE.ExtrudeGeometry(sole, { depth: 0.014, bevelEnabled: false }).rotateX(-Math.PI / 2);
  g.add(mesh(flat, mat('#1d1a18', 0.9), 0.008 * side, -0.062, -0.05));
  const strap = mat(color, 0.95);
  g.add(mesh(new THREE.SphereGeometry(0.036, 12, 8).scale(1.05, 0.5, 1.5), mat(PLAYER_LOOK.skin!, 0.6), 0.006 * side, -0.042, -0.07));
  for (const s of [-1, 1]) {
    const from = new THREE.Vector3(0.008 * side + s * 0.045, -0.045, -0.055), mid = new THREE.Vector3(0.008 * side + s * 0.03, -0.004, -0.085), to = new THREE.Vector3(0.004 * side, -0.02, -0.125);
    g.add(mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, to), 8, 0.008, 6), strap));
  }
  // the toes show from under the hem
  g.position.set(0, 0.17, -0.025);
  return g;
}

function glasses(color: string, dark: boolean) {
  const g = new THREE.Group();
  const frame = mat(color, 0.35);
  const lens = new THREE.MeshStandardMaterial({ color: dark ? '#0a0b0e' : '#cfe0e8', transparent: true, opacity: dark ? 0.9 : 0.18, roughness: 0.1 });
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.TorusGeometry(0.024, 0.0028, 6, 20), frame, s * 0.033, 0, 0), mesh(new THREE.CircleGeometry(0.023, 18).rotateY(Math.PI), lens, s * 0.033, 0, 0));
    g.add(mesh(new THREE.BoxGeometry(0.003, 0.004, 0.1), frame, s * 0.066, 0.004, 0.05));
  }
  g.add(mesh(new THREE.BoxGeometry(0.02, 0.003, 0.003), frame));
  return g;
}

function shoulderBag(color: string) {
  const g = new THREE.Group();
  const cloth = mat(color, 0.95), band = mat('#e2c98a', 0.95);
  const body = mesh(new THREE.BoxGeometry(0.075, 0.27, 0.25), cloth, 0.235, 0.86, 0);
  g.add(body, mesh(new THREE.BoxGeometry(0.078, 0.025, 0.252), band, 0.235, 0.92, 0), mesh(new THREE.BoxGeometry(0.078, 0.012, 0.252), band, 0.235, 0.81, 0));
  for (let i = 0; i < 9; i++) g.add(mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.07, 4), cloth, 0.235, 0.69, -0.11 + i * 0.0275));
  // the strap goes over the other shoulder, across the chest and the back
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0.225, 0.99, s * 0.1), new THREE.Vector3(0.1, 1.17, s * 0.155), new THREE.Vector3(-0.045, 1.36, s * 0.13), new THREE.Vector3(-0.1, 1.475, s * 0.02)]);
    g.add(mesh(new THREE.TubeGeometry(c, 16, 0.013, 5), cloth));
  }
  return g;
}

export class Wardrobe {
  private extra: THREE.Object3D[] = [];

  constructor(private me: Avatar) {}

  put(worn: Worn, hair?: string) {
    const colour = (s: Slot) => (worn[s] && good(worn[s]!)?.color) || undefined;
    this.me.wear({ shirt: colour('shirt') ?? PLAYER_LOOK.shirt!, longyi: colour('longyi') ?? PLAYER_LOOK.longyi!, hat: !!worn.hat, hair });
    for (const o of this.extra) o.removeFromParent();
    this.extra = [];
    const on = (parent: THREE.Object3D, o: THREE.Object3D) => { parent.add(o); this.extra.push(o); };
    const j = this.me.joints;
    if (worn.feet) j.ankles.forEach((a, i) => on(a, sandal(colour('feet') ?? '#2c3038', i ? 1 : -1)));
    if (worn.glasses) { const g = glasses(colour('glasses') ?? '#1c1c20', worn.glasses === 'sunglasses'); g.position.set(0, 0.032, -0.1); on(j.head, g); }
    if (worn.watch) {
      const g = new THREE.Group(), metal = mat(colour('watch') ?? '#d8dade', 0.3, 0.8);
      g.add(mesh(new THREE.TorusGeometry(0.031, 0.006, 6, 20).rotateX(Math.PI / 2), metal), mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.01, 16).rotateZ(Math.PI / 2), metal, -0.034, 0, 0));
      g.position.y = 0.012;
      on(j.wrist, g);
    }
    if (worn.neck) {
      const jade = worn.neck === 'jadePendant', gold = mat('#e8b430', 0.25, 0.9);
      const c = new THREE.CatmullRomCurve3([[0, 0.07], [-0.068, 0.02], [-0.06, -0.07], [0, -0.125], [0.06, -0.07], [0.068, 0.02]].map(([x, z]) => new THREE.Vector3(x, z < 0 ? 0.03 + z * 0.75 : 0.03, z)), true);
      const g = new THREE.Group();
      g.add(mesh(new THREE.TubeGeometry(c, 40, 0.0045, 6, true), gold), mesh(new THREE.SphereGeometry(jade ? 0.017 : 0.01, 12, 10).scale(1, 1.3, 0.5), jade ? mat('#3f9a64', 0.2) : gold, 0, -0.078, -0.13));
      g.position.set(0, 1.445, 0.01);
      on(j.chest, g);
    }
    if (worn.bag) on(j.chest, shoulderBag(colour('bag') ?? '#a23530'));
  }
}

const BOWL = new THREE.LatheGeometry([[0.001, 0], [0.035, 0], [0.04, 0.012], [0.075, 0.06], [0.071, 0.06], [0.045, 0.02], [0.001, 0.016]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
/** A bowl, a glass or a snack in the hand while eating. */
export function meal(drink: boolean, soup: boolean) {
  const g = new THREE.Group();
  if (drink) g.add(mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.1, 16), mat('#e9e2d2', 0.3)), mesh(new THREE.CircleGeometry(0.034, 16).rotateX(-Math.PI / 2), mat('#a8683a', 0.4), 0, 0.051, 0));
  else if (soup) g.add(mesh(BOWL, mat('#eef0ee', 0.3)), mesh(new THREE.CircleGeometry(0.066, 18).rotateX(-Math.PI / 2), mat('#c98a3a', 0.6), 0, 0.05, 0));
  else g.add(mesh(new THREE.SphereGeometry(0.035, 12, 8).scale(1, 0.7, 1), mat('#c98a42', 0.9)));
  // a glass or a snack goes to the mouth itself; a bowl stays in the left hand
  g.userData.right = !soup;
  return g;
}
