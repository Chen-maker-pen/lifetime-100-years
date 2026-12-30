import * as THREE from 'three';
import type { Avatar } from '../thazin/avatar';

// What flies up from the player's hands at work: clods behind the plough,
// drops of water, straw and chaff, bits of leaf.

const MOST = 140;
type Pose = Avatar['work'];
const LOOK: Partial<Record<Pose, { colours: string[]; size: number; up: number; out: number; rate: number }>> = {
  plough: { colours: ['#6d4a33', '#8d6546', '#523625'], size: 0.04, up: 2, out: 1.1, rate: 34 },
  bend: { colours: ['#6d8a35', '#7a5a3a', '#8fae4a'], size: 0.03, up: 1.7, out: 0.8, rate: 14 },
  pour: { colours: ['#bfe3f5', '#8cc4e4', '#e8f7ff'], size: 0.026, up: 1.2, out: 1, rate: 44 },
  cut: { colours: ['#e8c860', '#d0a63c', '#f4e29a'], size: 0.034, up: 2.4, out: 1.2, rate: 30 },
};

export function createDust(scene: THREE.Scene) {
  const mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), MOST);
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  const bits: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; size: number; colour: THREE.Color }[] = [];
  const colours = new Map<string, THREE.Color>();
  const colour = (c: string) => { let k = colours.get(c); if (!k) colours.set(c, k = new THREE.Color(c)); return k; };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3();
  let due = 0;
  const wide = (n: number) => (Math.random() - 0.5) * 2 * n;

  return {
    /** `by` is where the player stands; `pose` what they are doing, or 'none'. */
    update(dt: number, by: { x: number; y: number; z: number; heading: number }, pose: Pose, pace: number) {
      const look = LOOK[pose];
      due = look ? Math.min(6, due + dt * look.rate * pace) : 0;
      while (look && due >= 1) {
        due--;
        if (bits.length >= MOST) break;
        const ahead = pose === 'plough' ? 1 : 0.55;
        bits.push({
          x: by.x - Math.sin(by.heading) * ahead + wide(0.25), y: by.y + (pose === 'pour' ? 0.5 : 0.12), z: by.z - Math.cos(by.heading) * ahead + wide(0.25),
          vx: wide(look.out), vy: look.up * (0.5 + Math.random() * 0.6), vz: wide(look.out), t: 0,
          size: look.size * (0.6 + Math.random() * 0.7), colour: colour(look.colours[Math.floor(Math.random() * look.colours.length)]),
        });
      }
      if (!bits.length && !mesh.count) return;
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.t += dt;
        b.vy -= 7.5 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        if (b.t > 0.75) bits.splice(i, 1);
      }
      bits.forEach((b, i) => {
        q.setFromEuler(e.set(b.t * 9 + i, b.t * 7, i));
        mesh.setMatrixAt(i, m.compose(at.set(b.x, b.y, b.z), q, size.setScalar(b.size * Math.min(1, (0.75 - b.t) * 5))));
        mesh.setColorAt(i, b.colour);
      });
      mesh.count = bits.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
