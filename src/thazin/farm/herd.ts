import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { modelLoader } from '../villager';

// The painted animals (public/models/herd-*.glb, made by tools/blender/build_herd.py).
// The files hold no bones. Each point is given to the bones here, by where it
// lies: above the knee, along the neck, behind the rump. Every animal faces −z.

export type Herd = 'cow' | 'buffalo' | 'pig' | 'dog' | 'cat';

/** Joints, in metres, with the animal facing +z as it was modelled. */
interface Joints {
  /** Where the neck leaves the body and where the head sits on it: height, and how far forward. */
  neck: [number, number, number, number];
  /** Half the distance between the legs, where the fore and hind ones stand, and the heights of hip and knee. */
  legs: [number, number, number, number, number];
  /** Root of the tail; `over` is the height above which everything at the back is tail. */
  tail: [number, number]; over?: number;
  /** Height of the back. */
  back: number;
  /** How far neck and head bend to reach the ground. */
  bow: [number, number];
  /** Radius that holds all of it. */
  size: number;
}
const JOINTS: Record<Herd, Joints> = {
  cow: { neck: [0.93, 0.36, 1.3, 0.78], legs: [0.18, 0.33, -0.5, 0.8, 0.36], tail: [1.0, -0.76], back: 1.2, bow: [0.95, 0.4], size: 1.6 },
  buffalo: { neck: [1.0, 0.46, 1.22, 0.86], legs: [0.225, 0.37, -0.57, 0.86, 0.38], tail: [1.1, -0.86], back: 1.3, bow: [0.85, 0.4], size: 1.8 },
  pig: { neck: [0.43, 0.16, 0.5, 0.34], legs: [0.138, 0.175, -0.28, 0.33, 0.17], tail: [0.47, -0.42], back: 0.67, bow: [0.42, 0.25], size: 0.85 },
  dog: { neck: [0.44, 0.15, 0.58, 0.27], legs: [0.073, 0.133, -0.19, 0.34, 0.19], tail: [0.44, -0.23], over: 0.53, back: 0.5, bow: [1.0, 0.35], size: 0.85 },
  cat: { neck: [0.25, 0.09, 0.33, 0.145], legs: [0.046, 0.09, -0.115, 0.19, 0.11], tail: [0.26, -0.15], over: 0.32, back: 0.31, bow: [0.85, 0.3], size: 0.6 },
};
export const backOf = (kind: Herd) => JOINTS[kind].back;

const enum Bone { Body, Neck, Head, Tail, Hip, Knee = 8 }
const ease = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much of a point belongs to each bone. */
function weigh(j: Joints, part: string, x: number, y: number, z: number): [number, number][] {
  if (/^(Eye|Lid|Lash|Horns|Tuft|Smile|Nose|Tongue|Whiskers)/.test(part)) return [[Bone.Head, 1]];
  const [ay, az, by, bz] = j.neck, long = Math.hypot(by - ay, bz - az);
  const t = part === 'Bell' ? 0.72 : ((y - ay) * (by - ay) + (z - az) * (bz - az)) / long / long;
  const neck = ease(t, -0.25, 0.4) * (part === 'Bell' ? 1 : ease(z, az - long * 0.5, az)), head = ease(t, 0.55, 1.05);
  if (neck > 0.5 || part === 'Bell') return [[Bone.Body, 1 - neck], [Bone.Neck, neck * (1 - head)], [Bone.Head, neck * head]];
  const [lx, front, hind, hip, knee] = j.legs, [, tz] = j.tail;
  const tail = part === 'Brush' ? 1 : Math.max(ease(-z, -tz + long * 0.04, -tz + long * 0.3), j.over && z < tz * 0.3 ? ease(y, j.over - 0.06, j.over + 0.04) : 0);
  if (tail > 0) return [[Bone.Body, 1 - tail], [Bone.Tail, tail]];
  if (part === 'Udder') return [[Bone.Body, 1]];
  const fore = Math.abs(z - front) < Math.abs(z - hind), side = Math.abs(x) / lx;
  const off = Math.hypot(Math.abs(x) - lx, z - (fore ? front : hind)) / (hip * 0.26);
  const leg = (1 - ease(y, hip * 0.5, hip * 0.98)) * (1 - ease(off, 0.85, 1.3) * ease(y, knee * 0.4, knee * 0.6)) * Math.max(ease(side, 0.1, 0.55), 1 - ease(y, knee * 0.4, knee * 0.6));
  const low = 1 - ease(y, knee * 0.82, knee * 1.18), which = (fore ? 0 : 2) + (x > 0 ? 1 : 0);
  return neck > 0 && leg < 0.05 ? [[Bone.Body, 1 - neck], [Bone.Neck, neck]] : [[Bone.Body, 1 - leg], [Bone.Hip + which, leg * (1 - low)], [Bone.Knee + which, leg * low]];
}

interface Parts { skin: THREE.BufferGeometry; shine: THREE.BufferGeometry; udder: THREE.BufferGeometry | null; }
const SHINY = /^(Eye|Nose|Bell|Horns|Tongue)/;
const models = new Map<Herd, Promise<Parts>>();
function parts(kind: Herd): Promise<Parts> {
  let p = models.get(kind);
  if (!p) {
    p = modelLoader().loadAsync(`${import.meta.env.BASE_URL}models/herd-${kind}.glb`).then((gltf) => {
      const j = JOINTS[kind], skin: THREE.BufferGeometry[] = [], shine: THREE.BufferGeometry[] = [], udder: THREE.BufferGeometry[] = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const from = m.geometry, n = from.attributes.position.count, name = m.name || m.parent!.name;
        const g = new THREE.BufferGeometry(), v = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
        const at = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = new Uint16Array(n * 4), wgt = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
          v.fromBufferAttribute(from.attributes.position, i).applyMatrix4(m.matrixWorld).toArray(at, i * 3);
          weigh(j, name, v.x, v.y, v.z).forEach(([b, w], k) => { idx[i * 4 + k] = b; wgt[i * 4 + k] = w; });
          v.fromBufferAttribute(from.attributes.normal, i).applyMatrix3(turn).normalize().toArray(nor, i * 3);
          v.fromBufferAttribute(from.attributes.color, i).toArray(col, i * 3);
        }
        g.setAttribute('position', new THREE.BufferAttribute(at, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(wgt, 4));
        // some parts come inside out, which shows in the volume they hold
        const idxs = [...from.index!.array], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        let holds = 0;
        for (let i = 0; i < idxs.length; i += 3) holds += a.fromArray(at, idxs[i] * 3).dot(b.fromArray(at, idxs[i + 1] * 3).cross(c.fromArray(at, idxs[i + 2] * 3)));
        if (holds < 0) { for (let i = 0; i < idxs.length; i += 3) [idxs[i], idxs[i + 1]] = [idxs[i + 1], idxs[i]]; for (let i = 0; i < nor.length; i++) nor[i] = -nor[i]; }
        g.setIndex(idxs);
        (name === 'Udder' ? udder : SHINY.test(name) ? shine : skin).push(g);
      });
      const one = (list: THREE.BufferGeometry[]) => { const g = mergeGeometries(list)!; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, j.back * 0.7, 0), j.size); return g; };
      return { skin: one(skin), shine: one(shine), udder: udder.length ? one(udder) : null };
    });
    models.set(kind, p);
  }
  return p;
}

const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18 });
const coats = new Map<string, THREE.MeshStandardMaterial>();
function coat(tint: string) {
  let m = coats.get(tint);
  if (!m) coats.set(tint, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, color: tint }));
  return m;
}

/** One animal, which walks, runs, bends to the ground, looks about and wags. */
export class Painted {
  readonly root = new THREE.Group();
  /** Lies along the neck with −z towards the head, for what is hung round it. */
  readonly collar = new THREE.Group();
  private readonly shift = new THREE.Group();
  private readonly bones: THREE.Bone[];
  private readonly j: Joints;
  private phase = Math.random() * 6;
  private time = Math.random() * 10;
  private low = 0;
  private glance = 0;
  private bounding = false;

  /** `ahead` moves the body along its own length; `milk` is whether there is an udder. */
  constructor(private readonly kind: Herd, { tint = kind === 'buffalo' ? '#a9a9b8' : '#ffffff', ahead = 0, milk = true } = {}) {
    const j = this.j = JOINTS[kind], [ay, az, by, bz] = j.neck, [lx, front, hind, hip, knee] = j.legs;
    const places: [number, number, number, number][] = [[-1, 0, 0, 0], [0, 0, ay, az], [1, 0, by, bz], [0, 0, ...j.tail]];
    for (let i = 0; i < 4; i++) places.push([0, i % 2 ? lx : -lx, hip, i < 2 ? front : hind]);
    for (let i = 0; i < 4; i++) places.push([Bone.Hip + i, i % 2 ? lx : -lx, knee, i < 2 ? front : hind]);
    this.bones = places.map(() => new THREE.Bone());
    places.forEach(([up, x, y, z], i) => {
      const from = up < 0 ? [0, 0, 0] : places[up].slice(1);
      this.bones[i].position.set(x - from[0], y - from[1], z - from[2]);
      if (up >= 0) this.bones[up].add(this.bones[i]);
    });
    this.shift.rotation.y = Math.PI;
    this.shift.position.z = -ahead;
    this.shift.add(this.bones[Bone.Body]);
    this.root.add(this.shift);
    const t = 0.5;
    this.collar.position.set(0, (by - ay) * t, (bz - az) * t);
    this.collar.rotation.set(-Math.atan2(by - ay, bz - az), Math.PI, 0, 'XYZ');
    this.bones[Bone.Neck].add(this.collar);
    const rest = places.map(([, x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z));
    const skeleton = new THREE.Skeleton(this.bones, rest);
    void parts(kind).then((p) => {
      for (const [g, m] of [[p.skin, coat(tint)], [p.shine, shiny], [milk ? p.udder : null, coat('#ffffff')]] as const) {
        if (!g) continue;
        const s = new THREE.SkinnedMesh(g, m);
        s.castShadow = m !== shiny;
        s.receiveShadow = true;
        s.boundingSphere = g.boundingSphere!;
        s.bind(skeleton, new THREE.Matrix4());
        this.shift.add(s);
      }
    });
  }
  get back() { return this.j.back; }

  /** Speed in metres a second; `down` for a head at the ground; `glad` wags the tail; `run` from 0 to 1 is how far a walk has become a gallop. */
  update(dt: number, speed: number, down: boolean, glad = false, run = 0) {
    const { bones, j } = this, [, , , hip] = j.legs;
    this.time += dt;
    this.phase += dt * (speed * 2.7 / hip * (1 - run) + 15 * run);
    const swing = Math.min(1, speed / (hip * 0.9)), t = this.time;
    for (let i = 0; i < 4; i++) {
      const hind = i > 1, right = i % 2 === 1;
      // a walk goes by opposite corners; at a gallop the fore legs reach out together as the hind legs gather
      const at = this.phase + (right === hind ? 0 : Math.PI) * (1 - run) + run * ((hind ? 2.5 : 0) + (right ? 0.5 : 0));
      bones[Bone.Hip + i].rotation.x = -Math.sin(at) * (0.4 + run * 0.34) * swing;
      bones[Bone.Knee + i].rotation.x = Math.max(0, Math.cos(at)) * (0.6 + run * 0.5) * swing;
    }
    this.low += ((down ? 1 : 0) - this.low) * Math.min(1, dt * 2.4);
    // now and then it turns to look at something
    const want = down ? 0 : Math.sin(t * 0.37) + Math.sin(t * 0.83 + 2) > 0.9 ? 0.45 * Math.sign(Math.sin(t * 0.21)) : 0;
    this.glance += (want - this.glance) * Math.min(1, dt * 2.5);
    const neck = bones[Bone.Neck], head = bones[Bone.Head], tail = bones[Bone.Tail];
    neck.rotation.set(this.low * j.bow[0] + Math.sin(this.phase * 2) * 0.035 * swing * (1 - run) - run * Math.sin(this.phase + 1) * 0.12 + Math.sin(t * 1.3) * 0.012, this.glance * 0.5, 0);
    head.rotation.set(this.low * (j.bow[1] + Math.max(0, Math.sin(t * 7)) * 0.07), this.glance * 0.7, Math.sin(t * 0.5) * 0.05);
    const quick = glad && (this.kind === 'dog' || this.kind === 'pig');
    tail.rotation.set(Math.sin(t * 1.1) * 0.07, 0, Math.sin(t * (quick ? 16 : this.kind === 'dog' ? 5 : 1.7)) * (quick ? 0.45 : 0.2));
    bones[Bone.Body].position.y = Math.abs(Math.sin(this.phase)) * hip * 0.028 * swing * (1 - run) + Math.sin(t * 1.6) * 0.002;
    if (run > 0 || this.bounding) {
      this.root.rotation.x = run * Math.sin(this.phase) * 0.055;
      this.root.position.y = run * Math.max(0, Math.cos(this.phase)) * 0.09;
      this.bounding = run > 0;
    }
  }

  /** World position of the muzzle. */
  nose(target: THREE.Vector3) {
    return this.bones[Bone.Head].localToWorld(target.set(0, 0, this.kind === 'cow' ? 0.6 : 0.5));
  }
  /** World position of whatever hangs under the neck. */
  throat(target: THREE.Vector3) { return this.collar.getWorldPosition(target); }
}
