import * as THREE from 'three';
import { Avatar } from '../thazin/avatar';
import { painted } from '../mandalay/kit';
import type { MoodHost } from '../mood/types';
import type { P2 } from '../trip/layout';
import { GARAGE } from './courses';
import { FRIENDS, type FriendId } from './friends';

// U Sein Win's garage on the moat road: a tin roof on posts, a wall of tools,
// a table for tea, and whoever is arguing round it today.

const W = 12.4;
const D = 7.2;
const FRONT = GARAGE.z - D / 2;
export const TABLE: P2 = { x: GARAGE.x - 1.2, z: FRONT - 2.4 };
/** Where the player stands when a race is over, and where the two vehicles are kept. */
export const FORECOURT = { x: GARAGE.x - 0.4, z: FRONT - 5, h: Math.PI };
export const BIKE_AT = { x: GARAGE.x - 7.6, z: FRONT - 2.2, h: 0.5 };
export const CAR_AT = { x: GARAGE.x + 3.4, z: GARAGE.z + 0.2, h: 0 };

interface Post { at: P2; sit?: boolean; face?: P2; }
const POSTS: Record<FriendId, Post> = {
  bobo: { at: { x: TABLE.x - 1.5, z: TABLE.z + 0.5 } },
  chaw: { at: { x: TABLE.x + 0.5, z: TABLE.z + 1.35 } },
  lone: { at: { x: TABLE.x + 1.45, z: TABLE.z - 0.35 }, sit: true },
  sein: { at: { x: GARAGE.x + 1.2, z: FRONT + 0.7 }, face: { x: GARAGE.x + 1.2, z: FRONT - 8 } },
  thiha: { at: { x: GARAGE.x + 6.4, z: FRONT - 3.6 } },
  ye: { at: { x: GARAGE.x + 7.5, z: FRONT - 2.7 } },
};

export interface Member { id: FriendId; body: Avatar; x: number; z: number; y: number; h: number; sit: boolean; here: boolean; talk: number; }

export function createGarage(host: MoodHost) {
  const { scene, world, p } = host;
  const y0 = world.surface(GARAGE.x, GARAGE.z);
  const root = new THREE.Group();
  root.position.set(GARAGE.x, y0, GARAGE.z);
  scene.add(root);

  const mat = (color: string, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const wood = mat('#6d4c33'), concrete = mat('#8f8b82', 0.95), rubber = mat('#17181a', 0.95), steel = mat('#8d9296', 0.45, 0.6), red = mat('#a3281c', 0.6), blue = mat('#24508a', 0.6), plastic = mat('#c22f24', 0.55), white = mat('#e8e2d2', 0.7);
  const tin = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.35, side: THREE.DoubleSide, map: painted(256, 256, (c) => {
    for (let x = 0; x < 256; x++) { const v = 128 + Math.sin(x / 256 * Math.PI * 32) * 34; c.fillStyle = `rgb(${v + 10},${v + 8},${v + 4})`; c.fillRect(x, 0, 1, 256); }
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(130,66,30,${0.05 + Math.random() * 0.16})`; c.beginPath(); c.ellipse(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 20, 10 + Math.random() * 44, 0, 0, 7); c.fill(); }
  }) });
  tin.map!.repeat.set(3, 1);
  const plaster = new THREE.MeshStandardMaterial({ roughness: 0.95, map: painted(256, 256, (c) => {
    c.fillStyle = '#b9a988'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#4f7f86'; c.fillRect(0, 150, 256, 106);
    for (let i = 0; i < 140; i++) { c.fillStyle = `rgba(40,30,20,${Math.random() * 0.09})`; c.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 40, 2 + Math.random() * 24); }
  }) });
  plaster.map!.repeat.set(3, 1);
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, parent: THREE.Object3D = root) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const tube = (r: number, h: number, r2 = r) => new THREE.CylinderGeometry(r2, r, h, 14);
  // floor, walls, roof
  put(box(W + 0.6, 0.12, D + 0.6), concrete, 0, 0.02, 0);
  put(box(W, 3.5, 0.16), plaster, 0, 1.75, D / 2);
  for (const s of [-1, 1]) put(box(0.16, 3.5, D - 0.3), plaster, s * W / 2, 1.75, 0.1);
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) put(tube(0.08, 3.9), wood, x, 1.95, -D / 2);
  put(box(W + 0.3, 0.16, 0.14), wood, 0, 3.85, -D / 2);
  const pitch = Math.atan2(0.5, D);
  put(new THREE.PlaneGeometry(W + 1.4, D + 2.2), tin, 0, 3.78, -0.5, -Math.PI / 2 + pitch);
  // the sign
  const sign = painted(1024, 160, (c) => {
    c.fillStyle = '#123f63'; c.fillRect(0, 0, 1024, 160);
    c.strokeStyle = '#ffd36b'; c.lineWidth = 8; c.strokeRect(8, 8, 1008, 144);
    c.fillStyle = '#ffe9b0'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '700 64px "Myanmar Sangam MN", "Noto Sans Myanmar", sans-serif'; c.fillText('စိန်ဝင်း ကားပြင်ဆိုင်', 512, 62);
    c.font = '700 30px system-ui, sans-serif'; c.fillText('SEIN WIN MOTORS · SINCE 1988', 512, 126);
  }, false);
  put(box(7.4, 1.15, 0.08), new THREE.MeshStandardMaterial({ map: sign, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.22, roughness: 0.6 }), 0, 4.85, -D / 2 - 0.5, 0, Math.PI);
  // the wall of tools and the bench under it
  put(box(5, 1.5, 0.05), wood, -2.6, 2.1, D / 2 - 0.12);
  for (let i = 0; i < 13; i++) put(box(0.05, 0.28 + (i * 7 % 5) * 0.08, 0.04), i % 4 === 2 ? red : steel, -4.8 + i * 0.37, 2.25, D / 2 - 0.17, 0, 0, (i % 3 - 1) * 0.12);
  put(box(5, 0.09, 0.8), wood, -2.6, 0.92, D / 2 - 0.55);
  for (const x of [-4.9, -2.6, -0.3]) put(box(0.1, 0.9, 0.7), wood, x, 0.45, D / 2 - 0.55);
  for (const [x, m] of [[-4.2, blue], [-3.4, red], [-1.4, white]] as const) put(box(0.42, 0.24, 0.3), m, x, 1.08, D / 2 - 0.55, 0, x);
  // tyres and drums
  const tyre = new THREE.TorusGeometry(0.29, 0.1, 9, 20);
  for (const [x, z, n] of [[-5.5, 1.2, 5], [-5.4, 0.3, 3], [5.5, 2.9, 4]] as const) for (let i = 0; i < n; i++) put(tyre, rubber, x + Math.sin(i * 5) * 0.03, 0.18 + i * 0.2, z, Math.PI / 2);
  put(tyre, rubber, -W / 2 - 0.3, 0.38, -2.2, 0, 1.4, 0.1);
  for (const [x, z, m] of [[-5.6, -1, blue], [-5.5, -1.75, red]] as const) put(tube(0.29, 0.88), m, x, 0.5, z);
  // tea: a low table, stools, cups and a flask
  const table = new THREE.Group();
  table.position.set(TABLE.x - GARAGE.x, world.surface(TABLE.x, TABLE.z) - y0, TABLE.z - GARAGE.z);
  root.add(table);
  put(box(0.95, 0.05, 0.7), blue, 0, 0.46, 0, 0, 0, 0, table);
  for (const [x, z] of [[-0.4, -0.28], [0.4, -0.28], [-0.4, 0.28], [0.4, 0.28]]) put(box(0.05, 0.46, 0.05), blue, x, 0.23, z, 0, 0, 0, table);
  for (const [x, z] of [[1.45, -0.35], [-0.75, 0.75], [0.1, -1]]) put(tube(0.17, 0.28, 0.13), plastic, x, 0.14, z, 0, 0, 0, table);
  for (const [x, z] of [[-0.25, 0.1], [0.05, -0.15], [0.3, 0.18]]) put(tube(0.035, 0.07, 0.045), white, x, 0.52, z, 0, 0, 0, table);
  put(tube(0.07, 0.3), red, 0.12, 0.63, 0.2, 0, 0, 0, table);
  // bulbs under the eaves, warm after dark
  const bulb = new THREE.MeshBasicMaterial({ color: '#8a7a58' });
  for (let i = 0; i < 9; i++) { const o = put(new THREE.SphereGeometry(0.055, 8, 6), bulb, -W / 2 + i * W / 8, 3.55 + Math.sin(i * 2) * 0.05, -D / 2 - 0.9); o.castShadow = false; }

  // the old car under its sheet, until it is wanted
  const sheet = new THREE.Group();
  sheet.position.set(CAR_AT.x - GARAGE.x, 0, CAR_AT.z - GARAGE.z);
  root.add(sheet);
  {
    // height and half width under the cloth, from nose to tail
    const rows = [[-2.3, 0.05, 0.95], [-2.15, 0.85, 0.9], [-1.1, 1.02, 0.95], [-0.5, 1.5, 0.82], [0.8, 1.55, 0.82], [1.9, 1.25, 0.88], [2.15, 0.9, 0.9], [2.3, 0.05, 0.95]];
    const pts: number[] = [], idx: number[] = [], K = 9;
    rows.forEach(([z, h, w]) => { for (let k = 0; k < K; k++) { const a = k / (K - 1) * Math.PI, c = Math.cos(a), s = Math.sin(a); pts.push(-Math.sign(c) * Math.abs(c) ** 0.45 * w * (1.08 - 0.08 * s) + Math.sin(k * 9 + z * 5) * 0.03, Math.max(0.02, s ** 0.5 * h), z + Math.sin(k * 5) * 0.04); } });
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < K - 1; k++) { const a = i * K + k; idx.push(a, a + K, a + 1, a + 1, a + K, a + K + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    put(g, new THREE.MeshStandardMaterial({ color: '#4d6b57', roughness: 0.95, side: THREE.DoubleSide }), 0, 0.08, 0, 0, 0, 0, sheet);
  }

  // walls stop people and vehicles alike; so does the table
  const open = world.walkable;
  const solid = (x: number, z: number) => {
    const dx = x - GARAGE.x, dz = z - GARAGE.z;
    if (Math.abs(dx) > W / 2 + 0.3 || dz > D / 2 + 0.3 || dz < -D / 2 - 4) return false;
    if (dz > D / 2 - 1.05 && dx < 0.1 && dz < D / 2 + 0.3) return true;
    if (dz > D / 2 - 0.3) return true;
    if (Math.abs(dx) > W / 2 - 0.28 && dz > -D / 2 - 0.1) return true;
    if (dx < -5 && dz > -2.2 && dz < 1.7) return true;
    if (sheet.visible && Math.abs(x - CAR_AT.x) < 1.1 && Math.abs(z - CAR_AT.z) < 2.4) return true;
    return Math.abs(x - TABLE.x) < 0.6 && Math.abs(z - TABLE.z) < 0.5;
  };
  world.walkable = (x, z, ...rest) => open(x, z, ...rest) && !solid(x, z);

  // the friends
  const crew = new Map<FriendId, Member>();
  const facing = (a: P2, b: P2) => Math.atan2(a.x - b.x, a.z - b.z);
  for (const id of Object.keys(POSTS) as FriendId[]) {
    const { at, sit, face } = POSTS[id];
    const body = new Avatar(FRIENDS[id].look);
    body.root.visible = false;
    scene.add(body.root);
    crew.set(id, { id, body, x: at.x, z: at.z, y: world.surface(at.x, at.z), h: facing(at, face ?? TABLE), sit: !!sit, here: false, talk: 0 });
  }
  const wave = (m: Member, time: number): NonNullable<Avatar['act']> => ({ head, arms }) => {
    head.rotation.y = Math.sin(time * 3.1) * 0.16;
    head.rotation.x = Math.sin(time * 5.3) * 0.07;
    const a = arms[m.id.length % 2];
    a.shoulder.rotation.x = 1.0 + Math.sin(time * 7) * 0.35;
    a.elbow.rotation.x = 0.9 + Math.sin(time * 7 + 1) * 0.4;
  };

  return {
    crew,
    /** Who is at the garage now; the rest are elsewhere. */
    muster(ids: FriendId[]) { for (const m of crew.values()) m.here = ids.includes(m.id); },
    set covered(v: boolean) { sheet.visible = v; },
    speak(id: FriendId, seconds: number) { const m = crew.get(id); if (m) m.talk = seconds; },
    /** Someone here stands in the way. */
    update(dt: number, time: number, lamps: number, near: boolean) {
      root.visible = Math.hypot(p.x - GARAGE.x, p.z - GARAGE.z) < 260;
      bulb.color.set(lamps > 0.3 ? '#ffd890' : '#8a7a58');
      for (const m of crew.values()) {
        const d = Math.hypot(p.x - m.x, p.z - m.z);
        m.body.root.visible = near && m.here && d < 90;
        if (!m.body.root.visible) continue;
        const want = !m.sit && d < 3.2 ? facing(m, p) : facing(m, POSTS[m.id].face ?? TABLE);
        m.h += Math.atan2(Math.sin(want - m.h), Math.cos(want - m.h)) * Math.min(1, dt * 5);
        m.talk -= dt;
        m.body.work = m.sit ? 'sit' : 'none';
        m.body.act = m.talk > 0 && !m.sit ? wave(m, time) : null;
        m.body.root.position.set(m.x, m.y + (m.sit ? 0.12 : m.id === 'sein' ? 0.08 : 0), m.z);
        m.body.root.rotation.y = m.h;
        m.body.update(dt, 0, 0, false);
      }
    },
  };
}
export type Garage = ReturnType<typeof createGarage>;
