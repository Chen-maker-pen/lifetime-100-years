import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAGODA } from '../open/thazin';
import { LOOSE } from '../thazin/farm/layout';
import { F, VILLAGE, type P2 } from '../trip/layout';
import { BELL } from './bell';
import type { LivingState } from './state';
import type { Ground, Still } from './streets';

// What the main story puts in the world: the empty bell frame on Thazin's
// pagoda green, the bell itself, the oil lamps and the people who gather. The
// farm keeps its own metres; everything here is placed with F().

const FRAME = F(39.2, 138.6);
const CENTRE = F(PAGODA.x, PAGODA.z);
/** The festival's hours. After it, the lamps are lit every evening. */
const DUSK = 17.75;
const LATE = 22.5;

export const BOARD: P2 = F((LOOSE.x0 + LOOSE.x1) / 2, LOOSE.z);
export const BOARD_Y = LOOSE.y + VILLAGE.y;

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const facing = (a: P2, b: P2) => Math.atan2(-(b.x - a.x), -(b.z - a.z));

/** A Burmese bronze bell with its crown of lions reduced to a loop, mouth at 0. */
function makeBell() {
  const bronze = new THREE.MeshStandardMaterial({ color: '#8a6a34', roughness: 0.38, metalness: 0.75, side: THREE.DoubleSide });
  const g = new THREE.Group();
  const wall = [[0.34, 0], [0.355, 0.03], [0.335, 0.07], [0.29, 0.16], [0.262, 0.3], [0.25, 0.42], [0.225, 0.5], [0.15, 0.555], [0.02, 0.57]].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(wall, 28), bronze));
  for (const [r, y] of [[0.298, 0.14], [0.262, 0.31], [0.246, 0.43]]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.009, 6, 28).rotateX(Math.PI / 2), bronze);
    band.position.y = y;
    g.add(band);
  }
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16), bronze);
  loop.position.y = 0.62;
  g.add(loop);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

export interface BellScene {
  frame: P2;
  /** Which way it is turned: the log hangs on its +z side, the pagoda is towards +x. */
  turn: number;
  frameAt(): THREE.Vector3;
  /** The nearest lamp still to be lit, if any. */
  lampAt(from: P2): { i: number; at: THREE.Vector3 } | null;
  /** The festival is on now. */
  gathered(hour: number): boolean;
  stills: Still[];
  /** Where a named villager stands during the festival. */
  place(id: string): (P2 & { heading: number }) | null;
  swing(): void;
  /** Keeps everyone there, and the lamps alight, whatever the hour. */
  stay(on: boolean): void;
  update(dt: number, time: number, hour: number, p: P2, hand: THREE.Object3D | null): void;
}

export function createBellScene(scene: THREE.Scene, ground: Ground, state: () => LivingState): BellScene {
  const y0 = ground.surface(FRAME.x, FRAME.z);
  const wood = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.85 });
  const red = new THREE.MeshStandardMaterial({ color: '#8e2f22', roughness: 0.7 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d9aa3e', roughness: 0.35, metalness: 0.7 });

  const frame = new THREE.Group();
  const box = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.rotation.z = rz;
    o.castShadow = o.receiveShadow = true;
    frame.add(o);
  };
  for (const s of [-1, 1]) {
    box(red, 0.15, 2.5, 0.15, s * 0.85, 1.1, 0);
    box(wood, 0.3, 0.3, 0.6, s * 0.85, 0.05, 0);
    box(red, 1.3, 0.05, 0.75, s * 0.56, 2.5, 0, -s * 0.42);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 8), gold);
    tip.position.set(s * 1.16, 2.38, 0);
    frame.add(tip);
  }
  box(wood, 2.1, 0.14, 0.14, 0, 2.02, 0);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.6, 10), gold);
  crown.position.y = 3.0;
  frame.add(crown);
  // a log on ropes to strike it with
  const log = new THREE.Group();
  const beater = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 10).rotateX(Math.PI / 2), wood);
  beater.position.set(0, -0.62, 0);
  beater.castShadow = true;
  log.add(beater);
  for (const s of [-1, 1]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 4), wood);
    rope.position.set(0, -0.31, s * 0.25);
    log.add(rope);
  }
  log.position.set(0, 1.95, 0.85);
  frame.add(log);
  frame.position.set(FRAME.x, y0, FRAME.z);
  frame.rotation.y = facing(FRAME, CENTRE) + Math.PI / 2;
  scene.add(frame);

  const hung = makeBell();
  hung.position.y = 1.27;
  frame.add(hung);
  // on the way home: wrapped in the same blanket, its crown showing
  const load = new THREE.Group();
  const carried = makeBell();
  const blanket = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.38, 0.46, 14), new THREE.MeshStandardMaterial({ color: '#7a3b3f', roughness: 0.95 }));
  blanket.position.y = 0.2;
  load.add(carried, blanket);
  load.scale.setScalar(0.62);
  load.visible = false;
  scene.add(load);

  // ----- Lamps: a clay saucer and a flame each, round the pagoda
  const clay = new THREE.MeshStandardMaterial({ color: '#9a5a38', roughness: 0.9 });
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb24a').multiplyScalar(3) });
  const glowMat = new THREE.SpriteMaterial({ map: glowMap(), color: '#ff9a3a', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  // five saucers in a row to each lamp the player lights
  const row = (g: THREE.BufferGeometry, y: number) => mergeGeometries([-2, -1, 0, 1, 2].map((k) => g.clone().translate(k * 0.3, y, k % 2 ? 0.06 : 0)))!;
  const saucer = row(new THREE.CylinderGeometry(0.1, 0.06, 0.05, 12), 0);
  const flame = row(new THREE.SphereGeometry(0.035, 8, 6).scale(1, 2.1, 1), 0.1);
  const lamps = Array.from({ length: BELL.lamps }, (_, i) => {
    const a = i / BELL.lamps * Math.PI * 2 + 0.2;
    const x = CENTRE.x + Math.cos(a) * 4.7;
    const z = CENTRE.z + Math.sin(a) * 4.7;
    const g = new THREE.Group();
    const fire = new THREE.Mesh(flame, flameMat);
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(2.6, 1.3, 1);
    glow.position.y = 0.14;
    g.add(new THREE.Mesh(saucer, clay), fire, glow);
    g.position.set(x, ground.surface(x, z) + 0.03, z);
    g.rotation.y = -a + Math.PI / 2;
    scene.add(g);
    return { g, fire, glow };
  });

  // ----- The people who come: two half rings that leave the way to the bell open
  const s = state;
  const now = { on: false };
  const stills: Still[] = [];
  const mid = { x: (FRAME.x + CENTRE.x) / 2, z: (FRAME.z + CENTRE.z) / 2 };
  const out = Math.atan2(CENTRE.z - FRAME.z, CENTRE.x - FRAME.x);
  for (let i = 0; i < 20; i++) {
    const a = out + Math.PI / 2 + (i % 2 ? Math.PI : 0) + (Math.floor(i / 4) - 2) * 0.3;
    const r = 6.6 + (i % 4 < 2 ? 0 : 1.3);
    const at = { x: mid.x + Math.cos(a) * r, z: mid.z + Math.sin(a) * r };
    if (!ground.walkable(at.x, at.z, y0)) continue;
    stills.push({ ...at, heading: facing(at, mid), sit: i % 4 < 2, hat: false, where: 'village', level: () => (now.on ? 1 : 0) });
  }
  // low stools for those who sit
  const seats = stills.filter((q) => q.sit);
  const stools = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.15, 0.36, 10).translate(0, 0.18, 0), wood, seats.length);
  seats.forEach((q, i) => stools.setMatrixAt(i, new THREE.Matrix4().makeTranslation(q.x, ground.surface(q.x, q.z), q.z)));
  stools.castShadow = true;
  scene.add(stools);
  const spots: Record<string, [number, number]> = { phoe: [0.5, 1.9], nl2: [-0.75, 1.8], hla: [1.15, 2.6], tun: [-1.4, 2.7], aye: [1.7, 3.1], nu: [-2, 3.2] };
  const away = facing(CENTRE, FRAME);

  let ring = 0;
  let kept = false;
  const gathered = (hour: number) => {
    if (kept) return true;
    const m = s().missions.bell;
    return !!m && !m.end && ['lamps', 'tell', 'strike'].includes(m.step) && hour >= DUSK && hour < LATE;
  };

  return {
    frame: FRAME, turn: frame.rotation.y, stills, gathered,
    frameAt: () => v3(FRAME.x, y0 + 1.4, FRAME.z),
    lampAt(from) {
      const lit = s().flags.bellLamps ?? 0;
      let best = -1;
      let d = Infinity;
      lamps.forEach((l, i) => {
        const k = Math.hypot(l.g.position.x - from.x, l.g.position.z - from.z);
        if (!(lit >> i & 1) && k < d) { d = k; best = i; }
      });
      return best < 0 ? null : { i: best, at: lamps[best].g.position };
    },
    place(id) {
      if (!now.on || !spots[id]) return null;
      const [a, r] = spots[id];
      const at = { x: FRAME.x - Math.sin(away + Math.PI + a) * r, z: FRAME.z - Math.cos(away + Math.PI + a) * r };
      return { ...at, heading: facing(at, FRAME) };
    },
    swing() { ring = 1; },
    stay(on) { kept = on; },
    update(dt, time, hour, p, hand) {
      const m = s().missions.bell;
      now.on = gathered(hour);
      const near = Math.hypot(FRAME.x - p.x, FRAME.z - p.z) < 160;
      frame.visible = near;
      stools.visible = near && now.on;
      const home = !!m && (!!m.end || ['lamps', 'tell', 'strike'].includes(m.step));
      hung.visible = home;
      load.visible = !!hand && m?.step === 'carry' && !m.end;
      if (load.visible) { hand!.getWorldPosition(load.position); load.position.y -= 0.2; }
      if (ring > 0) {
        ring = Math.max(0, ring - dt * 0.4);
        hung.rotation.x = Math.sin(time * 7) * 0.09 * ring;
        log.rotation.x = -Math.max(0, ring - 0.75) * 1.6 * Math.cos((1 - ring) * 14);
      }
      const all = !!m?.end && (kept || (hour >= 18 && hour < LATE));
      const lit = m && !m.end ? s().flags.bellLamps ?? 0 : all ? 511 : 0;
      lamps.forEach((l, i) => {
        l.g.visible = near && home;
        l.fire.visible = l.glow.visible = !!(lit >> i & 1);
        if (l.fire.visible) l.fire.scale.y = 1 + Math.sin(time * 9 + i * 2.1) * 0.18;
      });
    },
  };
}

function glowMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
