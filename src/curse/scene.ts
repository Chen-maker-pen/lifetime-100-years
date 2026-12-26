import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MoodHost } from '../mood/types';
import { PAGODA, WELL } from '../open/thazin';
import { Avatar } from '../thazin/avatar';
import { F, VILLAGES, type P2 } from '../trip/layout';
import { UBEIN } from '../mandalay/places';
import { all, LAMPS, type CurseState } from './rules';
import type { Ring } from './turned';

// What the curse puts in the world: the burnt house and its hearths, the
// lamps that hold the dark off, the straw figures, the jars in town, the
// player's torch and the witch. Placed in the farm's metres with F().

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Where the player wakes, in the farm's metres. */
export const WAKE = { x: -24.5, z: 92.6 };
export const GREEN = F(PAGODA.x, PAGODA.z);
export const WELL_AT = F(WELL.x, WELL.z);
const HUT_AT = F(-0.6, 207);
const DOLL_AT: P2[] = [F(-3.4, -57), F(63.5, -40), F(87, 77.5), F(61.5, 148), F(-13, 95.5)];
const JAR_AT: P2[] = [{ x: 69.5, z: -8.4 }, { x: 95.5, z: -10 }, { x: 94.5, z: 17 }];

function glowMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** One tongue of fire: white-hot at the wick, orange above, gone at the tip. */
function flameMap() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  for (const [w, h, color] of [[30, 118, '#d9380c'], [23, 92, '#ff7a14'], [15, 62, '#ffc247'], [8, 34, '#fff3c0']] as const) {
    g.filter = 'blur(4px)';
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(32, 124 - h);
    g.bezierCurveTo(34, 124 - h * 0.6, 32 + w, 124 - h * 0.5, 32 + w * 0.8, 112);
    g.bezierCurveTo(32 + w * 0.5, 124, 32 - w * 0.5, 124, 32 - w * 0.8, 112);
    g.bezierCurveTo(32 - w, 124 - h * 0.5, 30, 124 - h * 0.6, 32, 124 - h);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface Spot { i: number; at: THREE.Vector3; }

export function createScene(host: MoodHost) {
  const { scene, world, p } = host;
  const surface = (q: P2) => world.surface(q.x, q.z);
  const lift = (q: P2, y = 0) => v3(q.x, surface(q) + y, q.z);

  const clay = new THREE.MeshStandardMaterial({ color: '#8f5636', roughness: 0.9 });
  const char = new THREE.MeshStandardMaterial({ color: '#16120f', roughness: 0.95 });
  const ash = new THREE.MeshStandardMaterial({ color: '#4a4642', roughness: 1 });
  const straw = new THREE.MeshStandardMaterial({ color: '#b99a56', roughness: 0.95 });
  const stone = new THREE.MeshStandardMaterial({ color: '#6a655d', roughness: 0.95 });
  const red = new THREE.MeshStandardMaterial({ color: '#9c1a14', roughness: 0.8 });
  const fire = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffab42').multiplyScalar(2) });
  const eyes = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2410').multiplyScalar(3) });
  const map = glowMap();
  const halo = (color: string, size: number, opacity = 0.6) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size);
    return s;
  };
  const tongue = new THREE.SpriteMaterial({ map: flameMap(), color: new THREE.Color(1.5, 1.35, 1.2), transparent: true, depthWrite: false });
  /** Tongues of fire standing at these points, each this tall. */
  const tongues = (at: [number, number, number, number][]) => at.map(([x, y, z, h]) => {
    const s = new THREE.Sprite(tongue);
    s.center.set(0.5, 0.05);
    s.position.set(x, y, z);
    s.userData.h = h;
    return s;
  });
  const lick = (o: THREE.Object3D, time: number, k: number) => {
    o.children.forEach((q, i) => {
      const h = q.userData.h as number | undefined;
      if (h) q.scale.set(h * 0.5 * k, h * k * (1 + Math.sin(time * 10 + i * 2.1) * 0.16 + Math.sin(time * 23 + i) * 0.08), 1);
    });
  };
  const shadowed = (g: THREE.Object3D) => { g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; }); return g; };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

  // ----- Lamp-lit ground: every village's pagoda, and two watch fires in town
  const flameShape = new THREE.SphereGeometry(0.035, 7, 5).scale(1, 2.2, 1).translate(0, 0.09, 0);
  const saucerShape = new THREE.CylinderGeometry(0.1, 0.06, 0.05, 10);
  /** A circle of lamps, or the part of it from one angle to another. */
  function lampRing(c: P2, r: number, from = 0, to = Math.PI * 2) {
    const n = Math.max(3, Math.round(r * (to - from) / 0.95));
    const spots = Array.from({ length: n }, (_, i) => from + (to - from) * (i + 0.5) / n).map((a) => ({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r }))
      .filter((q) => world.walkable(q.x, q.z, surface(q))).map((q) => lift(q, 0.03));
    if (!spots.length) return null;
    const g = new THREE.Group();
    g.add(mesh(mergeGeometries(spots.map((q) => saucerShape.clone().translate(q.x, q.y, q.z)))!, clay));
    const flames = mesh(mergeGeometries(spots.map((q) => flameShape.clone().translate(q.x, q.y, q.z)))!, fire);
    g.add(flames);
    const pool = new THREE.Points(new THREE.BufferGeometry().setFromPoints(spots.map((q) => q.clone().setY(q.y + 0.14))),
      new THREE.PointsMaterial({ map, color: '#ff9238', size: 1.5, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(pool);
    scene.add(g);
    return { g, lit: [flames, pool] as THREE.Object3D[] };
  }
  const THAZIN_R = 7.6;
  const quarters = Array.from({ length: LAMPS }, (_, i) => {
    const a = i * Math.PI * 2 / LAMPS + 0.4;
    return { ring: lampRing(GREEN, THAZIN_R, a - Math.PI / LAMPS, a + Math.PI / LAMPS), at: lift({ x: GREEN.x + Math.cos(a) * THAZIN_R, z: GREEN.z + Math.sin(a) * THAZIN_R }, 0.4) };
  });
  const town = [host.clear({ x: 103, z: 9.5 }), host.clear({ x: 234, z: 46 }), host.clear({ x: UBEIN[0].x - 6, z: UBEIN[0].z - 4 })];
  const others: Ring[] = [...VILLAGES.map((v) => ({ ...v.pagoda, r: 7 })), ...town.map((q) => ({ ...q, r: 4.5 }))].map(({ x, z, r }) => ({ x, z, r }));
  const otherRings = others.map((r) => ({ r, made: null as ReturnType<typeof lampRing> }));
  // a watch fire in the middle of the ones that have no pagoda
  for (const q of town) {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) { const log = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 6), char); log.rotation.set(1.05, i * 1.26, 0, 'YXZ'); log.position.y = 0.2; g.add(log); }
    g.position.copy(lift(q));
    scene.add(shadowed(g));
  }

  // ----- The burnt house
  const hutAt = host.clear(HUT_AT);
  const hut = new THREE.Group();
  hut.position.copy(lift(hutAt));
  {
    const floor = mesh(new THREE.CircleGeometry(4.2, 28).rotateX(-Math.PI / 2), ash, 0, 0.03, 0);
    hut.add(floor);
    const post = (x: number, z: number, h: number, lean: number) => { const o = mesh(new THREE.CylinderGeometry(0.07, 0.12, h, 7), char, x, h / 2, z); o.rotation.z = lean; hut.add(o); };
    ([[-2.2, -1.7, 2.6, 0.06], [2.1, -1.8, 1.7, -0.12], [-2.1, 1.7, 1.1, 0.2], [2.2, 1.6, 2.2, 0.04], [0, -1.9, 2.9, -0.03], [-0.7, 1.75, 1.95, 0.02], [0.7, 1.75, 1.95, -0.02]] as const).forEach(([x, z, h, l]) => post(x, z, h, l));
    const beam = (w: number, x: number, y: number, z: number, rz: number, ry = 0) => { const o = mesh(new THREE.BoxGeometry(w, 0.13, 0.13), char, x, y, z); o.rotation.set(0, ry, rz); hut.add(o); };
    beam(2.6, -1.1, 2.55, -1.8, 0.09);
    beam(3.4, 0.9, 0.9, 0.2, 0.55, 0.7);
    beam(2.4, -1.1, 0.2, 0.4, 0.05, -0.5);
    // the door, and the bar that was put across it from the outside
    const door = mesh(new THREE.BoxGeometry(1.25, 1.75, 0.06), char, 0, 0.92, 1.75);
    hut.add(door);
    const bar = mesh(new THREE.BoxGeometry(1.9, 0.12, 0.1), new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 0.9 }), 0, 1.05, 1.86);
    hut.add(bar);
    shadowed(hut);
    floor.castShadow = false;
    scene.add(hut);
  }
  const hearths = [0, 1, 2].map((i) => {
    const a = i * Math.PI * 2 / 3 + 0.6;
    const at = host.clear({ x: hutAt.x + Math.cos(a) * 6.4, z: hutAt.z + Math.sin(a) * 6.4 });
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) g.add(mesh(new THREE.DodecahedronGeometry(0.2), stone, Math.cos(k * 2.1) * 0.32, 0.13, Math.sin(k * 2.1) * 0.32));
    const flame = new THREE.Group();
    flame.add(...tongues([[0, 0.12, 0, 1], [0.14, 0.1, 0.06, 0.7], [-0.13, 0.1, 0.05, 0.62], [0.02, 0.1, -0.13, 0.75]]), halo('#ff7a24', 3.4, 0.5));
    flame.children[4].position.y = 0.5;
    flame.visible = false;
    g.add(flame);
    g.position.copy(lift(at));
    scene.add(shadowed(g));
    return { at: g.position, flame };
  });

  // ----- Straw figures on poles, seen only at night
  const dolls = DOLL_AT.map((q, i) => {
    const at = host.clear(q);
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.5, 6), char, 0, 0.75, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.55, 9), straw, 0, 1.45, 0), mesh(new THREE.SphereGeometry(0.13, 10, 8), straw, 0, 1.86, 0));
    // tied bundles for arms, hanging, and a skirt of loose straw
    const arms = new THREE.Group();
    for (const k of [-1, 1]) { const arm = mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.5, 7), straw, k * 0.2, 1.46, -0.04); arm.rotation.set(0.25, 0, k * 0.42); arms.add(arm); }
    const skirt = mesh(new THREE.ConeGeometry(0.27, 0.42, 11, 1, true), straw, 0, 1.12, 0);
    g.add(skirt);
    g.add(arms, mesh(new THREE.TorusGeometry(0.13, 0.018, 5, 14).rotateX(Math.PI / 2), red, 0, 1.72, 0), mesh(new THREE.TorusGeometry(0.15, 0.018, 5, 14).rotateX(Math.PI / 2), red, 0, 1.4, 0));
    for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), eyes, s * 0.05, 1.88, -0.115));
    const glow = halo('#ff2a14', 1.5, 0.5);
    glow.position.set(0, 1.86, -0.1);
    g.add(glow);
    const flame = new THREE.Group();
    // many small tongues of fire from the hem up, not one tall flame
    flame.add(...tongues(Array.from({ length: 9 }, (_, k): [number, number, number, number] => [Math.cos(k * 2.4) * (0.22 - k * 0.012), 0.86 + k * 0.1, Math.sin(k * 2.4) * (0.22 - k * 0.012), 0.55])));
    const blaze = halo('#ff7a24', 3, 0.45);
    blaze.position.y = 1.4;
    flame.add(blaze);
    flame.visible = false;
    g.add(flame);
    g.position.copy(lift(at));
    g.visible = false;
    scene.add(shadowed(g));
    return { at: g.position, g, flame, glow, burn: 0, i };
  });

  // ----- The jars in town: plain by day, her seal alight on them by night
  const pot = new THREE.LatheGeometry([[0.001, 0], [0.22, 0.02], [0.4, 0.28], [0.44, 0.5], [0.34, 0.78], [0.22, 0.86], [0.27, 0.95], [0.2, 0.95]].map(([x, y]) => new THREE.Vector2(x, y)), 22);
  const jars = JAR_AT.map((q, i) => {
    const at = host.clear(q);
    const g = new THREE.Group();
    const whole = new THREE.Group();
    whole.add(mesh(pot, clay), mesh(new THREE.TorusGeometry(0.29, 0.015, 5, 20).rotateX(Math.PI / 2), red, 0, 0.82, 0));
    const seal = new THREE.Group();
    seal.add(mesh(new THREE.TorusGeometry(0.44, 0.012, 5, 26).rotateX(Math.PI / 2), eyes, 0, 0.5, 0), halo('#ff2a14', 1.9, 0.5));
    seal.children[1].position.y = 0.6;
    whole.add(seal);
    const shards = new THREE.Group();
    for (let k = 0; k < 7; k++) { const s = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 5, 1, true, k, 0.6), clay, Math.cos(k * 2.4) * 0.22, 0.09, Math.sin(k * 2.4) * 0.22); s.rotation.set(1.1, k, 0.4); shards.add(s); }
    g.add(whole, shards);
    g.position.copy(lift(at));
    scene.add(shadowed(g));
    return { at: g.position, whole, seal, shards, i };
  });

  // ----- What is left of last night on the river bank
  const camp = new THREE.Group();
  {
    const q = host.clear(F(WAKE.x - 0.9, WAKE.z + 0.7));
    const small = mesh(pot, clay);
    small.scale.setScalar(0.34);
    const spilt = mesh(pot, clay, 0.5, 0.13, 0.25);
    spilt.scale.setScalar(0.3);
    spilt.rotation.set(1.5, 0.6, 0);
    camp.add(small, spilt, mesh(new THREE.BoxGeometry(0.9, 0.015, 1.8), straw, -0.9, 0.02, 0.2));
    camp.position.copy(lift(q));
    scene.add(shadowed(camp));
  }

  // ----- The torch, with the one light that moves
  const torch = new THREE.Group();
  const torchFlame = new THREE.Group();
  torchFlame.add(...tongues([[0, -0.08, 0, 0.42], [0.03, -0.06, 0.03, 0.3]]), halo('#ff8a30', 1.3, 0.4));
  torchFlame.position.y = 0.52;
  torch.add(mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.8, 7), char, 0, 0.08, 0), mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.14, 8), straw, 0, 0.44, 0), torchFlame);
  torch.rotation.x = -0.35;
  torch.visible = false;
  host.me.hand.add(torch);
  const light = new THREE.PointLight('#ff9a4c', 0, 20, 1);
  scene.add(light);

  // ----- The witch
  const witch = new Avatar({ outfit: 'longyi', model: 'grandmother', old: true, shirt: '#17120f', longyi: '#3a0d10', skin: '#7f6a58' });
  witch.root.visible = false;
  witch.root.userData.moves = true;
  scene.add(witch.root);
  const mist = halo('#d23a26', 4.2, 0.5);
  mist.position.y = 1.1;
  witch.root.add(mist);

  const near = <T extends { at: THREE.Vector3 }>(list: T[], open: (q: T, i: number) => boolean) => {
    let best: T | null = null;
    let d = Infinity;
    list.forEach((q, i) => { const k = Math.hypot(q.at.x - p.x, q.at.z - p.z); if (open(q, i) && k < d) { d = k; best = q; } });
    return best as T | null;
  };
  const spots = <T extends { at: THREE.Vector3 }>(list: T[], open: (i: number) => boolean): Spot | null => {
    const q = near(list, (_, i) => open(i));
    return q && { i: list.indexOf(q), at: q.at };
  };

  return {
    hut: hut.position, hearths, witch, dolls, jars, town,
    lampAt: (s: CurseState) => spots(quarters, (i) => !(s.lamps & 1 << i)),
    dollAt: (s: CurseState) => spots(dolls, (i) => !(s.dolls & 1 << i)),
    jarAt: (s: CurseState) => spots(jars, (i) => !(s.jars & 1 << i)),
    /** The lamp-lit places that hold now: Thazin's only once every lamp there burns. */
    rings: (s: CurseState): Ring[] => (all(s.lamps, LAMPS) ? [{ ...GREEN, r: THAZIN_R }, ...others] : others),
    burn(i: number) { dolls[i].burn = 3; },
    /** Where the witch stands, or nowhere. */
    haunt(at: P2 | null) { witch.root.visible = !!at; if (at) witch.root.position.copy(lift(at)); },
    update(dt: number, time: number, s: CurseState, night: boolean, torchLit: boolean) {
      const flicker = 1 + Math.sin(time * 11) * 0.06 + Math.sin(time * 27.3) * 0.05;
      quarters.forEach((q, i) => { for (const o of q.ring?.lit ?? []) o.visible = !!(s.lamps & 1 << i) && (night || s.step === 'lamps'); });
      for (const r of otherRings) {
        const close = Math.hypot(r.r.x - p.x, r.r.z - p.z) < 140;
        if (close && night && !r.made) r.made = lampRing(r.r, r.r.r);
        if (r.made) r.made.g.visible = close && night;
      }
      for (const d of dolls) {
        const gone = !!(s.dolls & 1 << d.i);
        d.burn = Math.max(0, d.burn - dt);
        d.g.visible = d.burn > 0 || (!gone && night && (s.step === 'ways' || s.step === 'midnight'));
        d.flame.visible = d.burn > 0;
        d.glow.visible = d.burn === 0;
        lick(d.flame, time + d.i, Math.min(1, d.burn));
        d.g.rotation.y = Math.atan2(-(p.x - d.at.x), -(p.z - d.at.z));
      }
      for (const j of jars) {
        const broken = !!(s.jars & 1 << j.i);
        j.whole.visible = !broken;
        j.shards.visible = broken;
        j.seal.visible = night && s.blood === 'jars';
      }
      for (const h of hearths) if (h.flame.visible) lick(h.flame, time, 1);
      camp.visible = Math.hypot(camp.position.x - p.x, camp.position.z - p.z) < 80;
      hut.visible = Math.hypot(hut.position.x - p.x, hut.position.z - p.z) < 170;
      torch.visible = torchLit;
      lick(torchFlame, time, 1);
      light.intensity = torchLit ? 7 * flicker : 0;
      light.position.set(p.x - Math.sin(p.heading) * 0.9, p.y + 2.5, p.z - Math.cos(p.heading) * 0.9);
      if (witch.root.visible) {
        const w = witch.root;
        w.rotation.y = Math.atan2(-(p.x - w.position.x), -(p.z - w.position.z));
        witch.haunted = s.end ? 0 : 0.75;
        w.position.y = surface(w.position) + 0.22 + Math.sin(time * 1.4) * 0.08;
        witch.update(dt, 0, 0, false);
      }
    },
  };
}
export type CurseScene = ReturnType<typeof createScene>;
