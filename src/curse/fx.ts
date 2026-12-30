import * as THREE from 'three';
import type { Blow } from './body';

// What a blow leaves in the air: dust beaten out of cloth and earth, flecks of
// the curse's black ash still glowing at the edges, the streak of the stick,
// and the camera that feels it.

const DUST = 48;
const FLECKS = 260;
const TRAIL = 14;

/** A soft uneven puff. */
function puffMap() {
  const n = 64;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 14 * Math.sqrt(i / 26), px = 32 + Math.cos(a) * r, py = 32 + Math.sin(a) * r, s = 9 + (i * 7) % 8;
    const g = x.createRadialGradient(px, py, 0, px, py, s);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, n, n);
  }
  return new THREE.CanvasTexture(c);
}

export function createFx(scene: THREE.Scene, floor: (x: number, z: number, y: number) => number) {
  const map = puffMap();
  const dust = Array.from({ length: DUST }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#8a7256', transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false;
    scene.add(s);
    return { s, v: new THREE.Vector3(), t: 0, last: 1, size: 1, thick: 0.5 };
  });
  let nd = 0;
  const at = new Float32Array(FLECKS * 3).fill(-999);
  const tint = new Float32Array(FLECKS * 3);
  const flecks = Array.from({ length: FLECKS }, () => ({ v: new THREE.Vector3(), t: 0, hot: 0, y: 0 }));
  let nf = 0;
  const points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.045, vertexColors: true, transparent: true, depthWrite: false }));
  points.geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  points.geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  points.frustumCulled = false;
  scene.add(points);

  // the streak: pairs of points from the grip and the tip
  const strip = new Float32Array(TRAIL * 6);
  const shade = new Float32Array(TRAIL * 8);
  const ribbon = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  ribbon.geometry.setAttribute('position', new THREE.BufferAttribute(strip, 3));
  ribbon.geometry.setAttribute('color', new THREE.BufferAttribute(shade, 4));
  ribbon.geometry.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat());
  ribbon.frustumCulled = false;
  ribbon.visible = false;
  scene.add(ribbon);
  const path: { a: THREE.Vector3; b: THREE.Vector3; t: number }[] = [];
  const warm = new THREE.Color();

  let shake = 0;
  let clock = 0;
  const kickBy = new THREE.Vector3();
  const r = (k = 1) => (Math.random() * 2 - 1) * k;

  function puff(x: number, y: number, z: number, n: number, size: number, spread: number, color = '#8a7256', thick = 0.5) {
    for (let i = 0; i < n; i++) {
      const d = dust[nd++ % DUST];
      d.s.position.set(x + r(0.12), y + r(0.08), z + r(0.12));
      d.v.set(r(spread), Math.random() * spread * 0.5, r(spread));
      d.t = 0;
      d.last = 0.7 + Math.random() * 0.7;
      d.size = size * (0.7 + Math.random() * 0.7);
      d.thick = thick;
      d.s.material.color.set(color);
      d.s.material.rotation = Math.random() * 6;
      d.s.visible = true;
    }
  }
  function spray(x: number, y: number, z: number, b: Blow, n: number, hot: number) {
    for (let i = 0; i < n; i++) {
      const k = nf++ % FLECKS;
      const f = flecks[k];
      const s = b.power * (0.3 + Math.random() * 0.75);
      f.v.set(b.x * s + r(1.1), 0.6 + Math.random() * 2.4, b.z * s + r(1.1));
      f.t = 0.5 + Math.random() * 0.6;
      f.hot = Math.random() < hot ? 1 : 0;
      f.y = floor(x, z, y);
      at.set([x + r(0.07), y + r(0.1), z + r(0.07)], k * 3);
    }
  }

  return {
    puff,
    /** A blow landing on a body. */
    strike(x: number, y: number, z: number, b: Blow, heavy: boolean) {
      puff(x, y, z, heavy ? 7 : 4, heavy ? 0.6 : 0.4, heavy ? 1.1 : 0.7, '#9a8a74', heavy ? 0.5 : 0.36);
      spray(x, y, z, b, heavy ? 46 : 22, 0.35);
    },
    /** A body landing on the earth. */
    land(x: number, y: number, z: number, hard: number) { puff(x, y + 0.12, z, Math.min(9, 3 + Math.round(hard)), 0.9, 0.9, '#8a7256', 0.42); },
    /** Knocks the camera: `x`, `z` the way the blow went. */
    jar(k: number, x = 0, z = 0) { shake = Math.min(1, shake + k); kickBy.x += x * k * 0.16; kickBy.z += z * k * 0.16; kickBy.y -= k * 0.03; },
    /** The stick, while it is dangerous. */
    trail(from: THREE.Vector3, to: THREE.Vector3, light: number) {
      path.unshift({ a: from.clone(), b: to.clone(), t: 0 });
      if (path.length > TRAIL) path.length = TRAIL;
      warm.setRGB(0.5, 0.46, 0.4).lerp(new THREE.Color(1.6, 1.1, 0.35), light);
    },
    update(dt: number) {
      clock += dt;
      for (const d of dust) {
        if (!d.s.visible) continue;
        d.t += dt;
        const k = d.t / d.last;
        if (k >= 1) { d.s.visible = false; continue; }
        d.v.multiplyScalar(Math.exp(-dt * 3.2));
        d.v.y += dt * 0.25;
        d.s.position.addScaledVector(d.v, dt);
        d.s.scale.setScalar(d.size * (0.5 + 1.3 * Math.sqrt(k)));
        d.s.material.opacity = d.thick * Math.min(1, k * 10) * (1 - k) ** 1.4;
      }
      flecks.forEach((f, i) => {
        if (f.t <= 0) return;
        f.t -= dt;
        f.v.y -= 9.8 * dt;
        const j = i * 3;
        at[j] += f.v.x * dt;
        at[j + 1] += f.v.y * dt;
        at[j + 2] += f.v.z * dt;
        if (at[j + 1] < f.y + 0.02) { at[j + 1] = f.y + 0.02; f.v.set(f.v.x * 0.3, -f.v.y * 0.2, f.v.z * 0.3); }
        const h = f.hot * Math.min(1, f.t * 1.8);
        tint[j] = 0.05 + h * 2.2;
        tint[j + 1] = 0.045 + h * 0.45;
        tint[j + 2] = 0.04 + h * 0.08;
        if (f.t <= 0) at[j + 1] = -999;
      });
      points.geometry.attributes.position.needsUpdate = points.geometry.attributes.color.needsUpdate = true;
      for (const q of path) q.t += dt;
      while (path.length && path[path.length - 1].t > 0.13) path.pop();
      ribbon.visible = path.length > 1;
      if (ribbon.visible) {
        for (let i = 0; i < TRAIL; i++) {
          const q = path[Math.min(i, path.length - 1)];
          strip.set([q.a.x, q.a.y, q.a.z, q.b.x, q.b.y, q.b.z], i * 6);
          const o = Math.max(0, 1 - q.t / 0.13) ** 1.5;
          shade.set([warm.r, warm.g, warm.b, 0, warm.r, warm.g, warm.b, o * 0.32], i * 8);
        }
        ribbon.geometry.attributes.position.needsUpdate = ribbon.geometry.attributes.color.needsUpdate = true;
      }
      shake = Math.max(0, shake - dt * 2.4);
      kickBy.multiplyScalar(Math.exp(-dt * 13));
    },
    view(c: THREE.PerspectiveCamera) {
      if (shake < 0.002 && kickBy.lengthSq() < 1e-6) return;
      const a = shake * shake;
      c.position.add(kickBy);
      c.position.x += Math.sin(clock * 71) * a * 0.09;
      c.position.y += Math.sin(clock * 83 + 1) * a * 0.09;
      c.rotateZ(Math.sin(clock * 61 + 2) * a * 0.035);
      c.rotateX(Math.sin(clock * 77 + 4) * a * 0.02);
    },
  };
}
export type Fx = ReturnType<typeof createFx>;
