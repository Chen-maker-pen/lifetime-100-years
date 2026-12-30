import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { audio } from '../audio';
import type { MoodHost } from '../mood/types';
import type { P2 } from '../trip/layout';
import { FENCE_R, GAPS, HALF, SIEGE, SITES, type CurseState } from './rules';
import { GREEN, type CurseScene } from './scene';
import type { Turned } from './turned';

// The stockade round Thazin's pagoda, built by day and tried by night: bamboo
// fences between the four ways in, a snare lying in each way, and an iron
// basket of fire beside it. A marked-out place shows faintly where something
// can still be built.

const TAU = Math.PI * 2;
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function createFort(host: MoodHost, place: CurseScene, s: CurseState) {
  const { scene, world } = host;
  const at = (a: number, r: number, y = 0) => { const x = GREEN.x + Math.cos(a) * r, z = GREEN.z + Math.sin(a) * r; return new THREE.Vector3(x, world.surface(x, z) + y, z); };

  const cane = new THREE.MeshStandardMaterial({ color: '#a8a052', roughness: 0.65 });
  const old = new THREE.MeshStandardMaterial({ color: '#7d6a3e', roughness: 0.85 });
  const rope = new THREE.MeshStandardMaterial({ color: '#b9a77a', roughness: 1 });
  const iron = new THREE.MeshStandardMaterial({ color: '#3b3d42', roughness: 0.5, metalness: 0.7 });
  const char = new THREE.MeshStandardMaterial({ color: '#1a1410', roughness: 0.95 });
  const mesh = new THREE.MeshStandardMaterial({ color: '#d8cfae', roughness: 1, wireframe: true });
  const ghost = new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.16, depthWrite: false });
  const solid = (o: THREE.Object3D) => { o.traverse((n) => { if ((n as THREE.Mesh).isMesh) { n.castShadow = true; n.receiveShadow = true; } }); return o; };
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 6) => {
    const d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r * 0.85, r, d.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  /** One length of fence as geometry about its own middle: canes with cut points, two rails, lashings. */
  function fence(a: number) {
    const c = at(a, FENCE_R);
    const canes: THREE.BufferGeometry[] = [], ties: THREE.BufferGeometry[] = [], spikes: THREE.BufferGeometry[] = [];
    const n = 30;
    let last: THREE.Vector3[] | null = null;
    for (let i = 0; i < n; i++) {
      const b = a - HALF + (i + 0.5) / n * HALF * 2;
      const wob = Math.sin(i * 12.9 + a * 7);
      const foot = at(b, FENCE_R + wob * 0.03).sub(c);
      const h = 1.62 + Math.sin(i * 5.3 + a) * 0.14;
      const top = foot.clone().add(V(wob * 0.05, h, Math.cos(i * 7.7) * 0.05));
      canes.push(rod(foot.clone().setY(foot.y - 0.25), top, 0.035));
      // cut to a point
      canes.push(new THREE.ConeGeometry(0.031, 0.17, 6).translate(top.x, top.y + 0.08, top.z));
      if (i % 5 === 0 || i === n - 1) {
        const rails = [0.5, 1.2].map((y) => at(b, FENCE_R - 0.05, y).sub(c));
        if (last) rails.forEach((q, k) => canes.push(rod(last![k], q, 0.03)));
        rails.forEach((q) => ties.push(new THREE.TorusGeometry(0.042, 0.013, 5, 10).rotateY(-b).translate(q.x, q.y, q.z)));
        // a prop from inside
        if (i % 10 === 0) canes.push(rod(at(b, FENCE_R - 0.85, -0.1).sub(c), at(b, FENCE_R - 0.05, 1.25).sub(c), 0.034));
        last = rails;
      }
      if (i % 3 === 1) { const q = at(b, FENCE_R + 0.02, 0.95 + (i % 2) * 0.4).sub(c); const out = V(Math.cos(b), 0.25, Math.sin(b)); spikes.push(new THREE.ConeGeometry(0.022, 0.3, 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), out.normalize())).translate(q.x + Math.cos(b) * 0.14, q.y, q.z + Math.sin(b) * 0.14)); }
    }
    const strip = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((q) => { const o = q.index ? q.toNonIndexed() : q; o.deleteAttribute('uv'); return o; }))!;
    return { c, canes: strip(canes), ties: strip(ties), spikes: strip(spikes) };
  }

  interface Built { i: number; at: THREE.Vector3; whole: THREE.Group; ghost: THREE.Object3D; ruin: THREE.Object3D | null; shake: number; /** Seconds a fire has left, or whether a snare is set. */ live: number; flame: THREE.Group | null; iron: THREE.Object3D | null; catch: THREE.Object3D | null; dirX: number; dirZ: number; }
  const sites: Built[] = SITES.map((q, i) => {
    const whole = new THREE.Group();
    let pale: THREE.Object3D;
    let ruin: THREE.Object3D | null = null, flame: THREE.Group | null = null, bound: THREE.Object3D | null = null, caught: THREE.Object3D | null = null;
    const c = at(q.a, q.r);
    if (q.kind === 'fence') {
      const f = fence(q.a);
      bound = new THREE.Mesh(f.spikes, iron);
      whole.add(new THREE.Mesh(f.canes, cane), new THREE.Mesh(f.ties, rope), bound);
      pale = new THREE.Mesh(f.canes, ghost);
      // what is left when it goes down
      const bits: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 9; k++) { const b = q.a + (k / 8 - 0.5) * HALF * 1.8, l = 0.5 + Math.abs(Math.sin(k * 9.1)) * 0.6; const m = at(b, FENCE_R + Math.sin(k * 5.1) * 0.5, 0.05).sub(c); bits.push(rod(m, m.clone().add(V(Math.cos(k * 2.3) * l, 0.03, Math.sin(k * 2.3) * l)), 0.034)); if (k % 2) bits.push(rod(at(b, FENCE_R, -0.1).sub(c), at(b, FENCE_R, 0.35 + 0.1 * k % 0.3).sub(c), 0.036)); }
      ruin = new THREE.Mesh(mergeGeometries(bits)!, old);
    } else if (q.kind === 'trap') {
      // a loop of rope on scattered leaves, and the bent cane that pulls it
      const leaves = new THREE.Mesh(new THREE.CircleGeometry(1.05, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5a4a26', roughness: 1 }));
      leaves.position.y = 0.03;
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.022, 6, 30).rotateX(Math.PI / 2), rope);
      loop.position.y = 0.06;
      const side = V(-Math.sin(q.a), 0, Math.cos(q.a));
      const curve = new THREE.CatmullRomCurve3([side.clone().multiplyScalar(1.9).setY(-0.2), side.clone().multiplyScalar(1.85).setY(1.3), side.clone().multiplyScalar(1.3).setY(1.75), side.clone().multiplyScalar(0.75).setY(1.1)]);
      whole.add(leaves, loop, new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.035, 6), cane), new THREE.Mesh(rod(side.clone().multiplyScalar(0.75).setY(1.1), side.clone().multiplyScalar(0.72).setY(0.06), 0.012), rope));
      for (let k = 0; k < 8; k++) whole.add(new THREE.Mesh(rod(V(Math.cos(k * TAU / 8) * 1.1, 0, Math.sin(k * TAU / 8) * 1.1), V(Math.cos(k * TAU / 8) * 1.18, 0.16, Math.sin(k * TAU / 8) * 1.18), 0.02), old));
      caught = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 7, 0, TAU, 0, Math.PI / 2).scale(1, 0.55, 1), mesh);
      caught.visible = false;
      pale = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.1, 30).rotateX(-Math.PI / 2).translate(0, 0.06, 0), ghost);
    } else {
      const legs = [0, 1, 2].map((k) => rod(V(Math.cos(k * TAU / 3) * 0.42, -0.05, Math.sin(k * TAU / 3) * 0.42), V(Math.cos(k * TAU / 3) * -0.16, 1.35, Math.sin(k * TAU / 3) * -0.16), 0.034));
      const frame = mergeGeometries(legs)!;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.2, 0.3, 12, 1, true), new THREE.MeshStandardMaterial({ color: '#2c2a2a', roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide }));
      bowl.position.y = 1.32;
      const logs = new THREE.Mesh(mergeGeometries([0, 1, 2, 3].map((k) => rod(V(Math.cos(k * 1.6) * 0.24, 1.3, Math.sin(k * 1.6) * 0.24), V(Math.cos(k * 1.6) * -0.2, 1.52, Math.sin(k * 1.6) * -0.2), 0.045)))!, char);
      whole.add(new THREE.Mesh(frame, cane), bowl, logs);
      flame = new THREE.Group();
      flame.add(...place.tongues([[0, 1.4, 0, 1.15], [0.12, 1.38, 0.08, 0.8], [-0.12, 1.38, -0.06, 0.85], [0.02, 1.36, -0.13, 0.7]]), place.halo('#ff8a30', 5.5, 0.45));
      flame.children[4].position.y = 1.7;
      const pool = new THREE.Mesh(new THREE.CircleGeometry(3.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: place.map, color: '#ff7a24', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
      pool.position.y = 0.07;
      flame.add(pool);
      flame.visible = false;
      pale = new THREE.Mesh(frame, ghost);
    }
    for (const o of [whole, pale, ruin, caught, flame]) if (o) { o.position.copy(c); if (o !== pale && o !== flame && o !== caught) solid(o); o.visible = false; scene.add(o); }
    return { i, at: c, whole, ghost: pale, ruin, shake: 0, live: 0, flame, iron: bound, catch: caught, dirX: Math.cos(q.a), dirZ: Math.sin(q.a) };
  });
  /** Whether a broken fence still lies where it fell. */
  const fallen = new Set<number>();
  const stands = (i: number) => s.fort[i] > 0 && s.sound[i] > 0;

  /** The standing fence this spot is in, or -1. */
  function inFence(x: number, z: number, more = 0.32) {
    const dx = x - GREEN.x, dz = z - GREEN.z;
    const r = Math.hypot(dx, dz);
    if (Math.abs(r - FENCE_R) > more) return -1;
    const a = Math.atan2(dz, dx);
    return SITES.findIndex((q, i) => q.kind === 'fence' && Math.abs(turnTo(a, q.a)) < HALF + 0.012 && stands(i));
  }
  // nobody walks through a fence, the player no more than they do
  const open = world.walkable;
  world.walkable = (x, z, ...rest) => open(x, z, ...rest) && (Math.abs(x - GREEN.x) > 13 || inFence(x, z) < 0);

  /** Whether a standing fence is between two spots. */
  function between(a: P2, b: P2) {
    const ax = a.x - GREEN.x, az = a.z - GREEN.z, dx = b.x - a.x, dz = b.z - a.z;
    const A = dx * dx + dz * dz, B = ax * dx + az * dz, D = B * B - A * (ax * ax + az * az - FENCE_R * FENCE_R);
    if (A < 1e-6 || D <= 0) return false;
    return [-1, 1].some((k) => { const t = (-B + k * Math.sqrt(D)) / A; return t >= 0 && t <= 1 && inFence(a.x + dx * t, a.z + dz * t) >= 0; });
  }
  /** Where to head for to come to a spot: straight there, or by the nearest way through the fences. */
  function way(from: P2, to: P2): P2 {
    if (!between(from, to)) return to;
    const a = Math.atan2(from.z - GREEN.z, from.x - GREEN.x), b = Math.atan2(to.z - GREEN.z, to.x - GREEN.x);
    const within = Math.hypot(from.x - GREEN.x, from.z - GREEN.z) < FENCE_R;
    let g = GAPS[0], k = Infinity;
    for (const q of [...GAPS, ...SITES.filter((q, i) => q.kind === 'fence' && !stands(i)).map((q) => q.a)]) { const d = Math.abs(turnTo(a, q)) + Math.abs(turnTo(q, b)); if (d < k) { k = d; g = q; } }
    const off = turnTo(g, a);
    // along the fence to the opening, then through it
    const through = Math.abs(off) < 0.12;
    const r = within === through ? FENCE_R + 1.5 : FENCE_R - 1.6, c = through ? g : a + Math.max(-0.4, Math.min(0.4, off));
    return { x: GREEN.x + Math.cos(c) * r, z: GREEN.z + Math.sin(c) * r };
  }

  return {
    sites, stands, fallen, between, way,
    ahead(x: number, z: number) {
      const r = Math.hypot(x - GREEN.x, z - GREEN.z);
      return r > FENCE_R ? inFence(x, z, 1.15) : -1;
    },
    /** A blow lands on a fence. True when it goes down. */
    batter(i: number, z: Turned) {
      const b = sites[i];
      b.shake = 1;
      s.sound[i] -= SIEGE.batter[s.fort[i]] * (z.kind === 'heavy' ? 2 : 1);
      audio.play('curse.hit', { x: z.t.x, y: b.at.y + 1, z: z.t.z }, { rate: 0.7 + Math.random() * 0.15 });
      if (s.sound[i] > 0) return false;
      s.sound[i] = 0;
      s.fort[i] = 0;
      fallen.add(i);
      audio.play('curse.crack', b.at, { rate: 0.7 });
      audio.play('curse.fall', b.at);
      return true;
    },
    /** Sets every snare and lights every basket for the night. */
    arm(burn: number) { for (const b of sites) b.live = s.fort[b.i] ? SITES[b.i].kind === 'fire' ? burn : 1 : 0; },
    disarm() { for (const b of sites) { b.live = 0; if (b.catch) b.catch.visible = false; } },
    /** The burning basket this near a spot. */
    fire: (x: number, z: number, r: number) => sites.find((b) => b.flame && b.live > 0 && Math.hypot(b.at.x - x, b.at.z - z) < r) ?? null,
    /** The snare that has just been stepped in. */
    snare(x: number, z: number) {
      const b = sites.find((q) => q.catch && q.live > 0 && s.fort[q.i] > 0 && Math.hypot(q.at.x - x, q.at.z - z) < 0.8);
      if (!b) return null;
      b.live = 0;
      b.catch!.visible = true;
      return b;
    },
    /** The most battered fence that still stands. */
    worst: () => sites.filter((b) => SITES[b.i].kind === 'fence' && stands(b.i) && s.sound[b.i] < 0.97).sort((a, b) => s.sound[a.i] - s.sound[b.i])[0] ?? null,
    update(dt: number, time: number, o: { shown: boolean; planning: boolean; siege: boolean }) {
      for (const b of sites) {
        const kind = SITES[b.i].kind;
        const up = s.fort[b.i] > 0;
        b.whole.visible = o.shown && up;
        b.ghost.visible = o.shown && o.planning && !up;
        if (b.ruin) b.ruin.visible = o.shown && !up && fallen.has(b.i);
        if (b.iron) b.iron.visible = s.fort[b.i] > 1;
        if (kind === 'fence' && up) {
          b.shake = Math.max(0, b.shake - dt * 2.6);
          // leans inwards as it gives way, and jumps under a blow
          const lean = (1 - s.sound[b.i]) * 0.3 + Math.sin(b.shake * 34) * b.shake * 0.05;
          b.whole.quaternion.setFromAxisAngle(new THREE.Vector3(-b.dirZ, 0, b.dirX), lean);
        }
        if (b.flame) {
          if (o.siege) b.live = Math.max(0, b.live - dt);
          b.flame.visible = o.shown && up && b.live > 0;
          if (b.flame.visible) place.lick(b.flame, time + b.i, Math.min(1, 0.45 + b.live / 14));
        }
        if (kind === 'trap' && up) { const set = !o.siege || b.live > 0; b.whole.children[1].visible = set; b.whole.children[3].visible = set; }
      }
    },
  };
}
export type Fort = ReturnType<typeof createFort>;
