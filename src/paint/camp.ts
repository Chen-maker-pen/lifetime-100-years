import * as THREE from 'three';
import { painted } from '../mandalay/kit';
import type { MoodHost } from '../mood/types';
import { FRIENDS } from '../race/friends';
import { Avatar } from '../thazin/avatar';
import type { P2 } from '../trip/layout';
import { TEAMS } from './arena';
import { makeGun } from './gear';
import { MATE_IDS, type MateId } from './people';

// Where the friends meet before a match: an awning in the yard south of the
// ground, a table of guns, drums of paint, and U Sein Win with his whistle.

export const CAMP: P2 = { x: 284, z: 86 };
const REF: P2 = { x: CAMP.x, z: CAMP.z - 0.2 };
/** Where the player stands before a match and after one. */
export const FRONT = { x: CAMP.x, z: CAMP.z - 3, h: Math.PI };

export function createCamp(host: MoodHost, bodyOf: (id: MateId) => Avatar) {
  const { scene, world, p } = host;
  const y = world.surface(CAMP.x, CAMP.z);
  const root = new THREE.Group();
  root.position.set(CAMP.x, y, CAMP.z);
  scene.add(root);
  const mat = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, h: number, z: number, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, h, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; root.add(o); return o; };
  const wood = mat('#6d4c33'), top = mat('#8a6a45');
  const cloth = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, map: painted(256, 64, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? TEAMS.gold.cloth : TEAMS.blue.cloth; c.fillRect(i * 32, 0, 32, 64); } }, false) });
  for (const [px, pz, h] of [[-3, -1.3, 2.5], [3, -1.3, 2.5], [-3, 1.7, 2.95], [3, 1.7, 2.95]]) put(new THREE.CylinderGeometry(0.05, 0.06, h, 8), wood, px, h / 2, pz);
  put(new THREE.PlaneGeometry(6.8, 3.6), cloth, 0, 2.76, 0.2, -Math.PI / 2 - 0.15);
  put(new THREE.BoxGeometry(3.6, 0.06, 0.85), top, 0, 0.86, 1);
  for (const px of [-1.65, 1.65]) put(new THREE.BoxGeometry(0.08, 0.86, 0.7), wood, px, 0.43, 1);
  for (let i = 0; i < 5; i++) { const g = makeGun('marker', i % 2 ? TEAMS.gold.color : TEAMS.blue.color); g.position.set(-1.4 + i * 0.6, 0.95, 1); g.rotation.set(0, 0.25, Math.PI / 2); root.add(g); }
  { const g = makeGun('sniper', '#ffe08a'); g.position.set(1.45, 0.95, 1); g.rotation.set(0, 0.1, Math.PI / 2); root.add(g); }
  const drum = new THREE.CylinderGeometry(0.29, 0.29, 0.86, 16), lid = new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16);
  for (const [px, pz, t] of [[-2.5, 0.8, 'blue'], [-2.4, 0.1, 'blue'], [2.5, 0.8, 'gold'], [2.45, 0.1, 'gold']] as const) { put(drum, mat('#d8d4c8', 0.5), px, 0.43, pz); put(lid, mat(TEAMS[t].paint, 0.15), px, 0.87, pz); }
  const sign = painted(1024, 200, (c) => {
    c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, 1024, 200);
    for (const [px, py, r, col] of [[60, 50, 46, TEAMS.blue.paint], [130, 160, 30, TEAMS.blue.paint], [960, 60, 50, TEAMS.gold.paint], [900, 170, 26, TEAMS.gold.paint]] as const) { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, k = r * (i % 2 ? 0.75 : 1.2); c.lineTo(px + Math.cos(a) * k, py + Math.sin(a) * k); } c.fill(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#1c2a22';
    c.font = '700 66px "Myanmar Sangam MN", "Noto Sans Myanmar", sans-serif'; c.fillText('မှင်ရည်သေနတ် အပျော်ပြိုင်ပွဲ', 512, 76);
    c.font = '800 40px system-ui, sans-serif'; c.fillText('PAINT MATCH · ONE HIT, YOU’RE OUT', 512, 158);
  }, false);
  put(new THREE.BoxGeometry(5.6, 1.1, 0.05), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.8 }), 0, 3.05, -1.4, 0, Math.PI);
  // nobody walks through the table
  const open = world.walkable;
  world.walkable = (x, z, ...rest) => open(x, z, ...rest) && !(Math.abs(x - CAMP.x) < 2.85 && z > CAMP.z - 0.3 + 0.75 && z < CAMP.z + 1.6);

  const facing = (a: P2, b: P2) => Math.atan2(a.x - b.x, a.z - b.z);
  const ref = new Avatar(FRIENDS.sein.look);
  ref.who = FRIENDS.sein.name[0];
  ref.root.visible = false;
  scene.add(ref.root);
  interface One { body: Avatar; x: number; y: number; z: number; h: number; id: MateId | 'sein' }
  const people = new Map<MateId | 'sein', One>();
  const stand = (id: MateId | 'sein', at: P2, body: Avatar) => people.set(id, { id, body, ...at, y: world.surface(at.x, at.z), h: facing(at, FRONT) });
  stand('sein', REF, ref);
  MATE_IDS.forEach((id, i) => { const left = i < 5, k = left ? i : i - 5; stand(id, host.clear({ x: CAMP.x + (left ? -1 : 1) * (3.9 + (k % 2) * 1.2), z: CAMP.z - 0.6 - k * 1.35 }), bodyOf(id)); });

  // while they wait they turn to whoever is beside them, and one or another always has something to tell
  const friends = MATE_IDS.map((id) => people.get(id)!);
  const beside = new Map(friends.map((o, i) => [o, friends[i ^ 1] ?? friends[i - 1]]));
  let chat = 2;
  const CHAT = ['talk', 'laugh', 'spirited', 'ask', 'yes', 'no', 'count', 'laugh'] as const;

  return {
    people,
    speak(id: MateId | 'sein', seconds: number) { const o = people.get(id); o?.body.react('talk', seconds); },
    /** `here`: nobody is out on the ground. */
    update(dt: number, _time: number, here: boolean) {
      const away = Math.hypot(p.x - CAMP.x, p.z - CAMP.z);
      root.visible = away < 220;
      if (here && away < 60 && (chat -= dt) < 0) {
        chat = 1.2 + Math.random() * 2.2;
        const one = friends[Math.floor(Math.random() * friends.length)];
        one.body.react(CHAT[Math.floor(Math.random() * CHAT.length)], 1.8 + Math.random() * 1.6);
        if (Math.random() < 0.4) beside.get(one)?.body.react(Math.random() < 0.6 ? 'laugh' : 'yes', 1.6);
      }
      for (const o of people.values()) {
        const show = (here || o.id === 'sein') && away < 95;
        if (!here && o.id !== 'sein') continue;
        o.body.root.visible = show;
        if (!show) continue;
        const near = Math.hypot(p.x - o.x, p.z - o.z) < 5;
        const pal = beside.get(o);
        // half towards the friend, half towards the ground
        const out = facing(o, FRONT), turn = pal ? facing(o, pal) - out : 0;
        const want = near ? facing(o, p) : out + Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.55;
        o.h += Math.atan2(Math.sin(want - o.h), Math.cos(want - o.h)) * Math.min(1, dt * 4);
        o.body.work = 'none';
        o.body.act = null;
        o.body.root.position.set(o.x, o.y, o.z);
        o.body.root.rotation.set(0, o.h, 0);
        o.body.update(dt, 0, 0, false);
      }
    },
  };
}
export type Camp = ReturnType<typeof createCamp>;
