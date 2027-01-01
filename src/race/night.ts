import * as THREE from 'three';
import { HALFWAY } from '../mandalay/riverside';
import type { T2 } from '../living/missions';
import { override } from '../sky/state';
import type { TripWorld } from '../trip/world';
import { placeOn, type Course } from './courses';
import type { Pool } from './pack';

// What makes the long race long: the evening that goes on while it is run,
// from sunset over the Ayeyarwady to a storm near midnight; the water that
// gathers on the road; and one stop for tea at the house half way. The weather
// is laid over the everyday one and taken off again when the race is over.

/** Share of the way, the hour there, cloud, rain, how wet the road is, and whether it thunders. */
const EVENING: [way: number, hour: number, cloud: number, rain: number, wet: number, storm: boolean][] = [
  [0, 17.8, 0.45, 0, 0, false],
  [0.14, 18.35, 0.8, 0, 0, false],
  [0.21, 18.7, 0.92, 0.2, 0.3, false],
  [0.36, 19.6, 0.94, 0.5, 0.85, false],
  [0.6, 21.2, 0.96, 0.62, 0.95, false],
  [0.68, 21.7, 1, 1, 1, true],
  [0.9, 23, 1, 0.9, 1, true],
  [1, 23.5, 0.95, 0.45, 1, false],
];
/** Places to look at the watch, by where they are. */
const GATES: { x: number; z: number; from: number; name: T2 }[] = [
  { x: 210, z: -108, from: 0.05, name: ['ကျုံးတစ်ပတ် ပြီးပြီ', 'Round the moat'] },
  { x: 122, z: 440, from: 0.2, name: ['ကမ်းနားလမ်း ကုန်ပြီ', 'End of Strand Road'] },
  { x: 700, z: -232, from: 0.4, name: ['မြို့ပြင် ရောက်ပြီ', 'Out of the city'] },
  { x: 900, z: -418, from: 0.62, name: ['မြို့ပတ်လမ်း မြောက်ဘက်', 'Ring Road north'] },
];
/** The stop: this far before the tea house and past it counts, for this long, or it costs this much. */
export const BAY = { before: 50, after: 40, stay: 3, fine: 15, call: 320 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where the course first passes the tea house on its own side of the road. */
function teaAt(c: Course) {
  let best = 0, least = Infinity;
  c.marks.forEach((m, i) => {
    const right = (HALFWAY.x - m.x) * Math.cos(m.h) - (HALFWAY.z - m.z) * Math.sin(m.h);
    const d = Math.hypot(HALFWAY.x - m.x, HALFWAY.z - m.z);
    if (right > 0 && d < least) { least = d; best = i; }
  });
  return best * c.step;
}
function nearest(c: Course, g: { x: number; z: number; from: number }) {
  let best = -1, least = 30;
  c.marks.forEach((m, i) => { const d = Math.hypot(m.x - g.x, m.z - g.z); if (i * c.step > g.from * c.len && d < least) { least = d; best = i; } });
  return best * c.step;
}
/** Water lies on the straighter stretches once it has rained for a while: always in the same places, so that it can be learnt. */
function poolsOn(c: Course, pit: number): Pool[] {
  const out: Pool[] = [];
  for (let s = c.len * 0.3, n = 0; s < c.len - 160; s += 4) {
    const i = Math.round(s / c.step);
    if (Math.abs(s - pit) < 150) continue;
    if (c.marks.slice(i - 25, i + 16).some((m) => Math.abs(m.k) > 0.014)) continue;
    const { lo, hi } = c.marks[i], wide = hi - lo > 6;
    const half = wide ? 2.2 + (n % 3) * 0.35 : 1.35;
    // on or beside the racing line, and always with a way past
    const free = half + 1.3;
    let side = (n * 0.37 % 1 - 0.5) * 1.6;
    if (side - free < lo && side + free > hi) side = hi - 0.4;
    // on the tarmac, not over its edge
    if (wide) side = Math.max(lo - 1.2 + half, Math.min(hi + 1.2 - half, side));
    out.push({ s, side, half, long: 9 + (n * 5 % 7) });
    n++;
    s += 170 + (n * 61 % 90);
  }
  return out;
}

export interface Trail { pit: number; pools: Pool[]; gates: { s: number; name: T2 }[]; }

export function createNight(scene: THREE.Object3D, world: TripWorld) {
  let on: Trail | null = null;
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const water = new THREE.MeshStandardMaterial({ color: '#1e2a31', roughness: 0.05, metalness: 0.75, transparent: true, opacity: 0, depthWrite: false, emissive: '#7fa6bd', emissiveIntensity: 0.1, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const paint = new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  // the board over the road where the bay begins
  const card = document.createElement('canvas');
  card.width = 1024;
  card.height = 192;
  const ink = card.getContext('2d')!;
  ink.fillStyle = '#ffd24a';
  ink.fillRect(0, 0, 1024, 192);
  ink.fillStyle = '#1a1b1d';
  ink.fillRect(12, 12, 1000, 168);
  ink.fillStyle = '#ffd24a';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.font = "700 84px 'Noto Sans Myanmar', 'Myanmar Sangam MN', system-ui, sans-serif";
  ink.fillText('☕ ဒီမှာ ရပ် · STOP', 512, 100, 940);
  const face = new THREE.CanvasTexture(card);
  face.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.MeshBasicMaterial({ map: face }), post = new THREE.MeshBasicMaterial({ color: '#c99a24' });

  // what a car throws up
  const DROPS = 140;
  const at = new Float32Array(DROPS * 3).fill(-999), going = new Float32Array(DROPS * 3), left = new Float32Array(DROPS);
  const spray = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)), new THREE.PointsMaterial({ color: '#cfe2ec', size: 0.2, transparent: true, opacity: 0.7, depthWrite: false }));
  spray.frustumCulled = false;
  scene.add(spray);
  let next = 0;

  /** A flat patch that lies along the road from `s0` to `s1`; `width` says how wide it is at each share of that. */
  function patch(c: Course, s0: number, s1: number, side: number, width: (t: number) => number, material: THREE.Material) {
    const n = Math.max(4, Math.ceil((s1 - s0) / 0.4)), pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const w = width(i / n);
      for (const e of [-1, 1]) { const p = placeOn(c, s0 + (s1 - s0) * i / n, side + e * w); pos.push(p.x, world.surface(p.x, p.z) + 0.035, p.z); }
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.renderOrder = 1;
    root.add(mesh);
  }

  return {
    open(c: Course): Trail {
      const pit = teaAt(c);
      on = { pit, pools: poolsOn(c, pit), gates: GATES.map((g) => ({ s: nearest(c, g), name: g.name })).filter((g) => g.s > 0) };
      for (const w of on.pools) patch(c, w.s - w.long / 2, w.s + w.long / 2, w.side, (t) => w.half * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)) * (1 + 0.07 * Math.sin(t * 9 + w.s)), water);
      // the bay in front of the tea house: a yellow line along each end and side
      const { lo, hi } = placeOn(c, pit), a = pit - BAY.before, b = pit + BAY.after;
      for (const s of [a, b]) patch(c, s, s + 0.5, (lo + hi) / 2, () => (hi - lo) / 2 + 1, paint);
      const gate = placeOn(c, a, (lo + hi) / 2), ground = world.surface(gate.x, gate.z), wide = hi - lo + 3;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), board);
      sign.position.set(gate.x, ground + 6.4, gate.z);
      sign.rotation.y = gate.h;
      root.add(sign);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.16, 0.16), post);
      bar.position.set(gate.x, ground + 7.35, gate.z);
      bar.rotation.y = gate.h;
      root.add(bar);
      for (const e of [-1, 1]) {
        const p = placeOn(c, a, (lo + hi) / 2 + e * wide / 2), pole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 7.9, 0.2), post);
        pole.position.set(p.x, ground + 3.5, p.z);
        root.add(pole);
      }
      for (let s = a; s < b; s += 5) patch(c, s, s + 2.4, hi + 1, () => 0.12, paint);
      root.visible = true;
      this.sky(0);
      return on;
    },
    /** The hour and the weather `way` (0 to 1) along; gives the hour. */
    sky(way: number) {
      let i = 1;
      while (i < EVENING.length - 1 && EVENING[i][0] < way) i++;
      const a = EVENING[i - 1], b = EVENING[i], t = Math.max(0, Math.min(1, (way - a[0]) / (b[0] - a[0])));
      const wet = mix(a[4], b[4], t);
      override.mix = { cloud: mix(a[2], b[2], t), rain: mix(a[3], b[3], t), snow: 0, wet, storm: a[5] && b[5] || (b[5] ? t > 0.7 : a[5] && t < 0.5) };
      water.opacity = Math.min(0.8, wet);
      return mix(a[1], b[1], t);
    },
    /** Water flies from under a vehicle going at `v`. */
    splash(x: number, y: number, z: number, h: number, v: number) {
      for (let i = 0; i < 9; i++) {
        const k = next = (next + 1) % DROPS, e = i % 2 ? 1 : -1, out = e * (2 + Math.random() * 3.5);
        at.set([x + Math.cos(h) * e * 0.9, y + 0.15, z - Math.sin(h) * e * 0.9], k * 3);
        going.set([Math.cos(h) * out - Math.sin(h) * v * 0.45, 2 + Math.random() * 3, -Math.sin(h) * out - Math.cos(h) * v * 0.45], k * 3);
        left[k] = 0.8;
      }
    },
    update(dt: number) {
      for (let i = 0; i < DROPS; i++) {
        if (left[i] <= 0) continue;
        left[i] -= dt;
        going[i * 3 + 1] -= 9.8 * dt;
        for (let k = 0; k < 3; k++) at[i * 3 + k] += going[i * 3 + k] * dt;
        if (left[i] <= 0) at[i * 3 + 1] = -999;
      }
      spray.geometry.getAttribute('position').needsUpdate = true;
    },
    close() {
      if (!on) return;
      on = null;
      override.mix = null;
      root.visible = false;
      for (const m of [...root.children] as THREE.Mesh[]) { m.geometry.dispose(); m.removeFromParent(); }
      at.fill(-999);
      left.fill(0);
      spray.geometry.getAttribute('position').needsUpdate = true;
    },
  };
}
