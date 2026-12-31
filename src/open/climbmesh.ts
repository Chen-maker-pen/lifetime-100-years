import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { painted } from '../mandalay/kit';
import type { Climb, Deck, P3 } from './climbs';

// Draws the stairs of src/open/climbs.ts: steel treads between two stringers,
// rails, posts down to the ground, and a parapet round each tower's roof. One
// mesh a building.

const STEEL = new THREE.Color('#5c6a62');
const TREAD = new THREE.Color('#8d938c');
const RAILING = new THREE.Color('#c9a23a');
const WALL = new THREE.Color('#ddd6c6');

export function drawClimbs(parent: THREE.Object3D, climbs: Climb[]) {
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35 });
  const wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const board = new THREE.MeshStandardMaterial({ map: roofSign(), roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0.12, side: THREE.DoubleSide });
  for (const c of climbs) {
    const parts: THREE.BufferGeometry[] = [], brick: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1);
    const tint = (g: THREE.BufferGeometry, color: THREE.Color) => {
      const n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([color.r, color.g, color.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return g;
    };
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: THREE.Color, into = parts) =>
      into.push(tint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color));
    /** A straight bar between two points. */
    const bar = (a: P3, b: P3, w: number, h: number, color: THREE.Color) => {
      const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), L = d.length();
      q.setFromUnitVectors(up, d.normalize());
      m.compose(new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), q, new THREE.Vector3(1, 1, 1));
      parts.push(tint(new THREE.BoxGeometry(w, h, L).applyMatrix4(m), color));
    };
    const rail = (a: P3, b: P3) => {
      for (const h of [0.5, 0.98]) bar({ ...a, y: a.y + h }, { ...b, y: b.y + h }, 0.045, 0.045, RAILING);
      const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 1.4));
      for (let i = 0; i <= n; i++) { const k = i / n, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k; box(x - 0.02, x + 0.02, y, y + 0.98, z - 0.02, z + 0.02, RAILING); }
    };
    for (const f of c.flights) {
      const alongX = f.axis === 'x';
      const len = alongX ? f.x1 - f.x0 : f.z1 - f.z0;
      const n = Math.max(2, Math.round(Math.abs(f.y1 - f.y0) / 0.2));
      for (let i = 0; i < n; i++) {
        const s = len * i / n, e = len * (i + 1) / n + 0.03;
        const y = f.y0 + (f.y1 - f.y0) * (i + 0.5) / n;
        if (alongX) box(f.x0 + s, f.x0 + e, y - 0.045, y, f.z0 + 0.03, f.z1 - 0.03, TREAD); else box(f.x0 + 0.03, f.x1 - 0.03, y - 0.045, y, f.z0 + s, f.z0 + e, TREAD);
      }
      for (const k of [0, 1]) {
        const a: P3 = alongX ? { x: f.x0, y: f.y0, z: k ? f.z1 - 0.03 : f.z0 + 0.03 } : { x: k ? f.x1 - 0.03 : f.x0 + 0.03, y: f.y0, z: f.z0 };
        const b: P3 = alongX ? { ...a, x: f.x1, y: f.y1 } : { ...a, z: f.z1, y: f.y1 };
        bar({ ...a, y: a.y - 0.1 }, { ...b, y: b.y - 0.1 }, 0.05, 0.22, STEEL);
        rail(a, b);
      }
    }
    const touches = (d: Deck, x: number, z: number, y: number) => x > d.x0 - 0.06 && x < d.x1 + 0.06 && z > d.z0 - 0.06 && z < d.z1 + 0.06 && Math.abs((d.axis ? Math.min(Math.abs(d.y0 - y), Math.abs(d.y1 - y)) : Math.abs(d.y0 - y))) < 0.12;
    const top = c.landings[c.landings.length - 1];
    for (const l of c.landings) {
      box(l.x0, l.x1, l.y0 - 0.09, l.y0, l.z0, l.z1, TREAD);
      // rails along the edges that lead nowhere, metre by metre
      const edges: [P3, P3, number, number][] = [
        [{ x: l.x0, y: l.y0, z: l.z0 }, { x: l.x1, y: l.y0, z: l.z0 }, 0, -1], [{ x: l.x0, y: l.y0, z: l.z1 }, { x: l.x1, y: l.y0, z: l.z1 }, 0, 1],
        [{ x: l.x0, y: l.y0, z: l.z0 }, { x: l.x0, y: l.y0, z: l.z1 }, -1, 0], [{ x: l.x1, y: l.y0, z: l.z0 }, { x: l.x1, y: l.y0, z: l.z1 }, 1, 0],
      ];
      for (const [a, b, ox, oz] of edges) {
        const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 1.05));
        for (let i = 0; i < n; i++) {
          const p = (k: number): P3 => ({ x: a.x + (b.x - a.x) * k / n, y: a.y, z: a.z + (b.z - a.z) * k / n });
          const s = p(i), e = p(i + 1), x = (s.x + e.x) / 2 + ox * 0.12, z = (s.z + e.z) / 2 + oz * 0.12;
          const open = [...c.flights, ...c.landings].some((d) => d !== l && touches(d, x, z, l.y0))
            || (l === top && x > c.roof.x0 - 0.2 && x < c.roof.x1 + 0.2 && z > c.roof.z0 - 0.2 && z < c.roof.z1 + 0.2 && c.y > l.y0 - 0.1);
          if (!open) rail(s, e);
        }
      }
    }
    // posts at the corners of the whole stair, down to where it starts
    const outer = c.landings.filter((l) => l !== top);
    const sites = outer.length ? outer : [];
    if (sites.length) {
      const x0 = Math.min(...sites.map((l) => l.x0)), x1 = Math.max(...sites.map((l) => l.x1)), z0 = Math.min(...sites.map((l) => l.z0)), z1 = Math.max(...sites.map((l) => l.z1));
      const y0 = Math.min(...c.path.map((p) => p.y)) - 0.15, y1 = Math.max(...sites.map((l) => l.y0));
      for (const x of [x0 + 0.05, x1 - 0.05]) for (const z of [z0 + 0.05, z1 - 0.05]) box(x - 0.06, x + 0.06, y0, y1, z - 0.06, z + 0.06, STEEL);
      // braces, so that it does not look as if it stood on stilts
      for (const l of sites) { const y = l.y0 - 0.12; box(x0, x1, y - 0.1, y, z0 + 0.02, z0 + 0.1, STEEL); box(x0, x1, y - 0.1, y, z1 - 0.1, z1 - 0.02, STEEL); }
    }
    if (c.tower) {
      // the parapet, open where the stair comes over
      const r = { x0: c.roof.x0 - 0.24, x1: c.roof.x1 + 0.24, z0: c.roof.z0 - 0.24, z1: c.roof.z1 + 0.24 }, h = 0.95, g = c.gate!;
      const run = (side: string, a: number, b: number) => {
        const piece = (p: number, e: number) => {
          if (e - p < 0.05) return;
          if (side === 'n') box(p, e, c.y - 0.05, c.y + h, r.z0, r.z0 + 0.18, WALL, brick);
          if (side === 's') box(p, e, c.y - 0.05, c.y + h, r.z1 - 0.18, r.z1, WALL, brick);
          if (side === 'w') box(r.x0, r.x0 + 0.18, c.y - 0.05, c.y + h, p, e, WALL, brick);
          if (side === 'e') box(r.x1 - 0.18, r.x1, c.y - 0.05, c.y + h, p, e, WALL, brick);
        };
        if (side === g.side) { piece(a, g.a); piece(g.b, b); } else piece(a, b);
      };
      run('n', r.x0, r.x1); run('s', r.x0, r.x1); run('w', r.z0, r.z1); run('e', r.z0, r.z1);
    }
    const put = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
      if (!list.length) return;
      const o = new THREE.Mesh(mergeGeometries(list)!, mat);
      o.castShadow = o.receiveShadow = true;
      o.name = `climb-${c.id}`;
      parent.add(o);
      for (const g of list) g.dispose();
    };
    put(parts, metal);
    put(brick, wall);
    // a board at the foot says where it goes
    if (!c.from) {
      const [a, b] = c.path;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.5), board);
      s.position.set(b.x, a.y + 2.35, b.z);
      s.rotation.y = Math.atan2(a.x - b.x, a.z - b.z);
      parent.add(s);
    }
  }
}

function roofSign() {
  return painted(368, 160, (c) => {
    c.fillStyle = '#1f5a3a'; c.fillRect(0, 0, 368, 160);
    c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(6, 6, 356, 148);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '700 46px "Myanmar Sangam MN", "Noto Sans Myanmar", sans-serif'; c.fillText('အမိုးပေါ်သို့ ↑', 184, 62);
    c.font = '700 30px system-ui, sans-serif'; c.fillText('TO THE ROOF', 184, 122);
  }, false);
}
