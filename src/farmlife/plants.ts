import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clumpGeometry, random } from '../thazin/world';
import type { CropId } from './crops';

// One plant of each crop, full grown, about a metre to the unit: its leaves,
// and what is picked from it. Colours are painted on the corners, so a whole
// field is one draw call.

type V = [number, number, number];

/** Plain colour, or shaded from the bottom to the top. */
function paint(g: THREE.BufferGeometry, low: string, high = low) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const p = g.attributes.position;
  const a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color();
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    c.copy(a).lerp(b, (p.getY(i) - min.y) / Math.max(0.001, max.y - min.y)).toArray(out, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  g.deleteAttribute('uv');
  return g;
}

function stem(a: V, b: V, r: number, colour: string) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), d = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r * 0.7, r, d.length(), 5, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return paint(g.translate(...from.add(to).multiplyScalar(0.5).toArray()), colour);
}

const ball = (at: V, size: V, low: string, high = low) => paint(new THREE.SphereGeometry(1, 9, 7).scale(...size).translate(...at), low, high);

/** A leaf that leaves `at` towards `turn`, rises, and droops at the tip; `belly` is where it is widest. */
function leaf(at: V, turn: number, length: number, width: number, rise: number, droop: number, low: string, high: string, belly = 0.45) {
  const n = 5;
  const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [];
  const a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color();
  const dx = Math.cos(turn), dz = Math.sin(turn);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const out = length * t, y = at[1] + rise * t - droop * t * t;
    const w = width * (t < belly ? Math.sin(t / belly * Math.PI / 2) * 0.85 + 0.15 : Math.cos((t - belly) / (1 - belly) * Math.PI / 2));
    for (const s of [-1, 1]) {
      pos.push(at[0] + dx * out - dz * w * s, y + Math.abs(w) * 0.25, at[2] + dz * out + dx * w * s);
      nor.push(dx * -0.2, 0.95, dz * -0.2);
      c.copy(a).lerp(b, t).toArray(col, col.length);
    }
    if (i) { const k = i * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}

const join = (list: THREE.BufferGeometry[]) => mergeGeometries(list)!;

/** Leaves all round a stem, each a golden turn on from the last. */
function whorl(n: number, r: () => number, one: (i: number, turn: number, t: number) => THREE.BufferGeometry) {
  return Array.from({ length: n }, (_, i) => one(i, i * 2.4 + r() * 0.5, i / Math.max(1, n - 1)));
}

export interface Plant {
  leaves: THREE.BufferGeometry;
  /** Shown as the crop ripens. */
  fruit: THREE.BufferGeometry | null;
  /** How the leaves turn as it ripens. */
  ripe: string;
  sway: number;
}

export function plant(id: CropId): Plant {
  const r = random(id.length * 977 + id.charCodeAt(0));
  switch (id) {
    case 'mustard': return {
      leaves: join(whorl(9, r, (_, turn, t) => leaf([0, 0.02, 0], turn, 0.34 - t * 0.12, 0.1, 0.2 + t * 0.26, 0.12, '#cfe0a0', '#4f8f2c', 0.62))),
      fruit: join(whorl(7, r, (i, turn) => ball([Math.cos(turn) * 0.06, 0.5 + i * 0.012, Math.sin(turn) * 0.06], [0.028, 0.022, 0.028], '#f0c419', '#ffe35a'))),
      ripe: '#ffffff', sway: 0.4,
    };
    case 'onion': return {
      leaves: paint(clumpGeometry(8, 0.46, 0.4, '#8fb27a', '#4c8a55', 11), '#c4d8b0', '#4c8a55'),
      fruit: ball([0, 0.03, 0], [0.075, 0.065, 0.075], '#8a3350', '#c77a93'),
      ripe: '#e8dfa0', sway: 1,
    };
    case 'corn': return {
      leaves: join([stem([0, 0, 0], [0.02, 1.75, 0], 0.024, '#7fa44a'), ...whorl(9, r, (_, turn, t) => leaf([0.01, 0.2 + t * 1.25, 0], turn, 0.72 - t * 0.2, 0.045, 0.34, 0.5, '#5f9134', '#86b548', 0.3)),
        ...whorl(6, r, (_, turn) => stem([0.02, 1.72, 0], [0.02 + Math.cos(turn) * 0.13, 1.98, Math.sin(turn) * 0.13], 0.009, '#d8c27a'))]),
      fruit: join([ball([0.07, 0.88, 0.03], [0.045, 0.14, 0.045], '#7da243', '#f3cc3c'), ball([-0.06, 1.05, -0.04], [0.042, 0.13, 0.042], '#7da243', '#f3cc3c')]),
      ripe: '#f2e3a8', sway: 0.18,
    };
    case 'rice': return {
      leaves: clumpGeometry(9, 0.78, 0.42, '#4c7a26', '#9ccf4e', 5),
      fruit: join(whorl(7, r, (_, turn) => leaf([Math.cos(turn) * 0.05, 0.5, Math.sin(turn) * 0.05], turn, 0.24, 0.02, 0.3, 0.42, '#d9ae45', '#f0cf6a', 0.7))),
      ripe: '#f7d96a', sway: 0.9,
    };
    case 'tomato': return {
      leaves: join([stem([0, 0, 0], [0.02, 1.02, 0], 0.016, '#8f7a4a'), stem([0.05, 0, 0.04], [0.05, 1.15, 0.04], 0.013, '#b79c5c'),
        ...whorl(16, r, (_, turn, t) => leaf([0.02, 0.14 + t * 0.78, 0], turn, 0.3 - t * 0.08, 0.075, 0.12, 0.16, '#3f7a30', '#6ba046', 0.5))]),
      fruit: join(whorl(9, r, (i, turn, t) => ball([Math.cos(turn) * 0.17, 0.2 + t * 0.62, Math.sin(turn) * 0.17], [0.052, 0.046, 0.052], i % 4 ? '#c22a1a' : '#d97a2a', '#ea4a2c'))),
      ripe: '#ffffff', sway: 0.2,
    };
    case 'sunflower': return {
      leaves: join([stem([0, 0, 0], [0, 1.5, 0], 0.02, '#7f9d4a'), ...whorl(9, r, (_, turn, t) => leaf([0, 0.25 + t * 0.95, 0], turn, 0.34, 0.12, 0.14, 0.2, '#4f8531', '#77a84a', 0.4))]),
      fruit: (() => {
        const petals = Array.from({ length: 18 }, (_, i) => leaf([Math.cos(i / 18 * Math.PI * 2) * 0.07, 0, Math.sin(i / 18 * Math.PI * 2) * 0.07], i / 18 * Math.PI * 2, 0.13, 0.026, 0.02, 0.01, '#f0a81c', '#ffd23e', 0.5));
        const head = join([paint(new THREE.CylinderGeometry(0.095, 0.08, 0.03, 14), '#3f2a16', '#5a3b1c'), ...petals]);
        // all of them look west, to the path and the evening sun
        return head.rotateZ(1.05).translate(-0.05, 1.53, 0);
      })(),
      ripe: '#f4efc8', sway: 0.16,
    };
    case 'chili': return {
      leaves: join([stem([0, 0, 0], [0, 0.42, 0], 0.014, '#6d8a3c'), ...whorl(18, r, (_, turn, t) => leaf([Math.cos(turn) * 0.05, 0.12 + t * 0.4, Math.sin(turn) * 0.05], turn, 0.2, 0.04, 0.1, 0.1, '#3a7430', '#5f9a45', 0.45))]),
      fruit: join(whorl(11, r, (_, turn, t) => paint(new THREE.ConeGeometry(0.017, 0.12, 6).rotateX(Math.PI).translate(Math.cos(turn) * (0.13 + r() * 0.05), 0.2 + t * 0.26, Math.sin(turn) * 0.15), '#c4160f', '#e8321f'))),
      ripe: '#ffffff', sway: 0.4,
    };
    case 'peanut': return {
      leaves: join(whorl(20, r, (_, turn, t) => leaf([Math.cos(turn) * 0.05, 0.05 + t * 0.12, Math.sin(turn) * 0.05], turn, 0.26 - t * 0.1, 0.045, 0.16, 0.13, '#4c8436', '#7fb052', 0.6))),
      fruit: join(whorl(6, r, (_, turn) => ball([Math.cos(turn) * 0.15, 0.035, Math.sin(turn) * 0.15], [0.035, 0.024, 0.02], '#c79a5a', '#e2bf82'))),
      ripe: '#f3eeb4', sway: 0.5,
    };
    case 'melon': return {
      leaves: join(whorl(26, r, (_, turn, t) => { const d = 0.1 + t * 0.42; return leaf([Math.cos(turn) * d, 0.05, Math.sin(turn) * d], turn + r(), 0.2, 0.09, 0.14, 0.12, '#3f7a3a', '#6a9f4e', 0.5); })),
      fruit: (() => {
        const g = new THREE.SphereGeometry(1, 20, 12).scale(0.24, 0.17, 0.18).translate(0.2, 0.15, 0.16);
        paint(g, '#2c5f2c');
        const c = g.attributes.color as THREE.BufferAttribute;
        const p = g.attributes.position;
        const dark = new THREE.Color('#1f4a22'), pale = new THREE.Color('#8fbf5a');
        for (let i = 0; i < p.count; i++) {
          const a = Math.atan2(p.getY(i) - 0.15, p.getZ(i) - 0.16);
          (Math.sin(a * 9) > 0.1 ? dark : pale).toArray(c.array, i * 3);
        }
        return g;
      })(),
      ripe: '#f0ecb8', sway: 0.1,
    };
  }
}
