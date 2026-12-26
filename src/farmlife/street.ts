import * as THREE from 'three';
import type { Lamp } from '../sky/lamps';
import { Batch, random } from '../thazin/world';
import { canvasTexture, FONT, type Rect } from '../trip/world';
import type { P2 } from '../trip/layout';

// The night street by the palace moat (ကျုံးဘေး ညလမ်း): a karaoke lounge, a
// beer station and a dance hall side by side, open to the road and the water.
// It takes its ground in the city only in moods that go out at night. This is
// the buildings; who is in them and what happens there is in nights.ts.

export type VenueId = 'ktv' | 'bar' | 'club';
/** Front to the north (−z), towards the moat. */
export const STREET = { x0: 158, x1: 201.5, front: -99.6, back: -86.5 };
export const VENUE_X: Record<VenueId, [number, number]> = { ktv: [159, 171.6], bar: [173, 186], club: [187.4, 200.4] };
const HIGH = 4.3;
export const middle = (id: VenueId) => (VENUE_X[id][0] + VENUE_X[id][1]) / 2;

export const NIGHT_SPOTS = {
  mic: { x: 165.3, z: -90.6 }, ktvHost: { x: 161.4, z: -97.6 },
  bar: { x: 179.5, z: -91.2 }, barman: { x: 179.5, z: -89.3 },
  floor: { x: 193.9, z: -94.4 }, dj: { x: 193.9, z: -88.4 },
} satisfies Record<string, P2>;
/** Tables at the beer station: middle of each. */
export const TABLES: P2[] = [{ x: 175.6, z: -97.4 }, { x: 179.4, z: -97 }, { x: 183.4, z: -97.6 }, { x: 175.4, z: -93.6 }, { x: 183.6, z: -93.8 }];
const TILES = 7;
const TILE = 1.12;

/** Glowing letters on a dark board. */
function neon(my: string, en: string, colour: string, second: string, w: number, h: number) {
  const tex = canvasTexture(1024, Math.round(1024 * h / w), (c) => {
    const H = Math.round(1024 * h / w);
    c.fillStyle = '#08060c';
    c.fillRect(0, 0, 1024, H);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const write = (text: string, size: number, y: number, col: string) => {
      c.font = `700 ${size}px ${FONT}`;
      c.shadowColor = col;
      c.fillStyle = col;
      for (const blur of [38, 16]) { c.shadowBlur = blur; c.fillText(text, 512, y); }
      c.shadowBlur = 0;
      c.globalAlpha = 0.55;
      c.fillStyle = '#ffffff';
      c.fillText(text, 512, y);
      c.globalAlpha = 1;
    };
    write(my, H * 0.36, H * 0.38, colour);
    write(en, H * 0.2, H * 0.77, second);
    c.strokeStyle = colour;
    c.lineWidth = 6;
    c.shadowColor = colour;
    c.shadowBlur = 24;
    c.strokeRect(16, 16, 992, H - 32);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
}

export function buildNightStreet(scene: THREE.Scene, y: number) {
  const root = new THREE.Group();
  root.position.y = y;
  scene.add(root);
  const solids: Rect[] = [];
  const lamps: Lamp[] = [];
  const batch = new Batch();
  const mat = (color: string, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const box = (m: THREE.Material, w: number, h: number, d: number, x: number, by: number, z: number) => batch.add(new THREE.BoxGeometry(w, h, d), m, new THREE.Matrix4().makeTranslation(x, by + h / 2, z));
  const tube = (m: THREE.Material, r: number, h: number, x: number, by: number, z: number, top = r) => batch.add(new THREE.CylinderGeometry(top, r, h, 12), m, new THREE.Matrix4().makeTranslation(x, by + h / 2, z));
  const solid = (x: number, z: number, w: number, d: number, h: number) => solids.push({ x0: x - w / 2 - 0.25, x1: x + w / 2 + 0.25, z0: z - d / 2 - 0.25, z1: z + d / 2 + 0.25, h });
  /** Tubes and bulbs that come on with the street lamps. */
  const lit: { m: THREE.MeshStandardMaterial; power: number }[] = [];
  const glow = (color: string, power = 1.5) => { const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.35), emissive: color, emissiveIntensity: 0, roughness: 0.4 }); lit.push({ m, power }); return m; };

  const roof = mat('#2b2a30', 0.9), concrete = mat('#8d8478', 0.95), dark = mat('#17151b', 0.7), wood = mat('#6a4326', 0.55), steel = mat('#8b9094', 0.35, 0.7);
  const { front, back } = STREET;
  const deep = back - front;
  const midZ = (front + back) / 2;
  const signs: THREE.Mesh[] = [];

  function shell(id: VenueId, walls: THREE.Material, floor: THREE.Material, trim: THREE.Material, sign: THREE.Mesh, open: number) {
    const [x0, x1] = VENUE_X[id];
    const w = x1 - x0, cx = (x0 + x1) / 2;
    box(floor, w, 0.05, deep, cx, 0, midZ);
    box(roof, w + 0.5, 0.22, deep + 1.6, cx, HIGH, midZ - 0.6);
    box(walls, w, HIGH, 0.25, cx, 0, back);
    solid(cx, back, w, 0.25, HIGH);
    for (const x of [x0, x1]) { box(walls, 0.25, HIGH, deep, x, 0, midZ); solid(x, midZ, 0.25, deep, HIGH); }
    // the front: what is left either side of the way in
    const side = (w - open) / 2;
    if (side > 0.3) for (const s of [-1, 1]) { const x = cx + s * (open / 2 + side / 2); box(walls, side, HIGH, 0.25, x, 0, front); solid(x, front, side, 0.25, HIGH); }
    box(dark, w + 0.5, 1.5, 0.3, cx, HIGH + 0.05, front - 1.3);
    sign.position.set(cx, HIGH + 0.8, front - 1.47);
    sign.rotation.y = Math.PI;
    root.add(sign);
    signs.push(sign);
    // tubes along the eaves and down the corners
    box(trim, w + 0.5, 0.07, 0.07, cx, HIGH - 0.06, front - 1.42);
    box(trim, w + 0.5, 0.07, 0.07, cx, HIGH + 1.56, front - 1.42);
    for (const x of [x0 - 0.1, x1 + 0.1]) box(trim, 0.07, HIGH, 0.07, x, 0, front - 0.18);
  }

  // -------------------------------------------------------------------
  // Karaoke: carpet, a small stage with a screen, red sofas down both sides
  const screen = document.createElement('canvas');
  screen.width = 768; screen.height = 432;
  const screenMap = new THREE.CanvasTexture(screen);
  screenMap.colorSpace = THREE.SRGBColorSpace;
  {
    const [x0, x1] = VENUE_X.ktv, cx = middle('ktv');
    const pink = glow('#ff3fa4');
    shell('ktv', mat('#7a4a86', 0.85), mat('#6a2c56', 0.98), pink, neon('ရွှေနားတော် KTV', 'GOLDEN VOICE KARAOKE', '#ff4fb0', '#7fe9ff', 9, 1.25), 6);
    box(wood, 7, 0.02, 3.4, cx, 0.05, back + -1.9);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.92), new THREE.MeshBasicMaterial({ map: screenMap, toneMapped: false }));
    s.position.set(cx, 2.35, back - 0.2);
    s.rotation.y = Math.PI;
    box(dark, 5.5, 3.2, 0.08, cx, 0.75, back - 0.14);
    root.add(s);
    const velvet = mat('#8c1f33', 0.92);
    for (const e of [-1, 1]) {
      const x = e < 0 ? x0 + 0.75 : x1 - 0.75;
      box(velvet, 0.9, 0.42, 6.4, x, 0.05, midZ - 1.2);
      box(velvet, 0.28, 0.95, 6.4, x + e * 0.4, 0.05, midZ - 1.2);
      for (const z of [-3.2, 3.2]) box(velvet, 0.95, 0.62, 0.24, x, 0.05, midZ - 1.2 + z);
      solid(x, midZ - 1.2, 1, 6.6, 1);
      const tx = x - e * 1.35;
      box(mat('#20181f', 0.25), 0.7, 0.05, 1.6, tx, 0.44, midZ - 1.2);
      for (const z of [-0.6, 0.6]) box(steel, 0.5, 0.4, 0.06, tx, 0.05, midZ - 1.2 + z);
      solid(tx, midZ - 1.2, 0.6, 1.5, 0.5);
      for (let i = 0; i < 4; i++) tube(mat(['#f0c05a', '#5aa86a', '#d9e6ea', '#c0502a'][i], 0.2), 0.035, 0.15, tx + (i % 2 - 0.5) * 0.25, 0.49, midZ - 1.7 + i * 0.35, 0.03);
      box(dark, 0.7, 1.5, 0.6, cx + e * 3.7, 0.05, back - 0.6);
      solid(cx + e * 3.7, back - 0.6, 0.7, 0.6, 1.5);
    }
    // the stand is waist high; the singer stands behind it
    tube(steel, 0.02, 1.3, NIGHT_SPOTS.mic.x, 0.05, NIGHT_SPOTS.mic.z - 0.42);
    tube(steel, 0.16, 0.03, NIGHT_SPOTS.mic.x, 0.05, NIGHT_SPOTS.mic.z - 0.42);
    batch.add(new THREE.SphereGeometry(0.045, 10, 8), dark, new THREE.Matrix4().makeTranslation(NIGHT_SPOTS.mic.x, 1.38, NIGHT_SPOTS.mic.z - 0.42));
    box(pink, 7, 0.05, 0.05, cx, 0.06, back - 3.6);
    // light along the walls, above the sofas
    const violet = glow('#9a5cff');
    for (const x of [x0 + 0.16, x1 - 0.16]) { box(pink, 0.04, 0.05, 9, x, 1.75, midZ - 0.6); box(violet, 0.04, 0.05, 9, x, 3.2, midZ - 0.6); }
    lamps.push({ x: cx, y: y + 3.6, z: back - 3.4, ground: y, power: 0.6, color: '#ff9ad0' }, { x: cx, y: y + 3.6, z: front + 2.6, ground: y, power: 0.6, color: '#c9a6ff' });
  }

  // -------------------------------------------------------------------
  // The beer station: open all along the front, tables, a long counter
  {
    const [x0, x1] = VENUE_X.bar, cx = middle('bar');
    const amber = glow('#ffb02e', 1.4);
    shell('bar', mat('#5a3d28', 0.9), mat('#8a7a66', 0.95), amber, neon('ကျုံးဘေး ဘီယာဆိုင်', 'MOATSIDE BEER STATION', '#ffb636', '#8effa0', 9.4, 1.25), 12.7);
    // counter, taps and the shelves behind it
    box(wood, 7.4, 1.05, 0.65, cx, 0.05, back - 3.6);
    box(mat('#2c1a10', 0.3), 7.7, 0.07, 0.85, cx, 1.1, back - 3.6);
    solid(cx, back - 3.6, 7.5, 0.7, 1.2);
    for (const dx of [-0.3, 0, 0.3]) { tube(steel, 0.03, 0.35, cx + 1.8 + dx, 1.17, back - 3.6); box(mat(dx ? '#c23a2a' : '#e6b84a', 0.4), 0.05, 0.16, 0.05, cx + 1.8 + dx, 1.5, back - 3.6); }
    const r = random(77);
    const glass = ['#3f7a3a', '#7a4a1c', '#c9d8dc', '#b5422a', '#d8a83a'].map((c) => mat(c, 0.18));
    for (let shelf = 0; shelf < 3; shelf++) {
      box(wood, 6.6, 0.05, 0.32, cx, 1.25 + shelf * 0.62, back - 0.35);
      box(amber, 6.6, 0.03, 0.03, cx, 1.22 + shelf * 0.62, back - 0.5);
      for (let i = 0; i < 26; i++) tube(glass[Math.floor(r() * glass.length)], 0.045, 0.24 + r() * 0.1, cx - 3.1 + i * 0.248, 1.3 + shelf * 0.62, back - 0.35, 0.025);
    }
    const top = mat('#a33026', 0.5), stool = mat('#2f6a9a', 0.6);
    TABLES.forEach((t, k) => {
      tube(top, 0.52, 0.04, t.x, 0.72, t.z);
      tube(steel, 0.04, 0.68, t.x, 0.05, t.z);
      solid(t.x, t.z, 0.6, 0.6, 0.8);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + k * 0.5;
        tube(stool, 0.17, 0.42, t.x + Math.cos(a) * 0.95, 0.05, t.z + Math.sin(a) * 0.95, 0.15);
        tube(mat('#e8a52e', 0.25), 0.04, 0.13, t.x + Math.cos(a) * 0.32, 0.76, t.z + Math.sin(a) * 0.32);
        tube(mat('#fbf6e6', 0.7), 0.041, 0.025, t.x + Math.cos(a) * 0.32, 0.89, t.z + Math.sin(a) * 0.32);
      }
      tube(mat('#efe6d2', 0.6), 0.14, 0.03, t.x, 0.76, t.z);
    });
    // the charcoal grill by the way in
    box(steel, 1.5, 0.25, 0.5, x0 + 1.5, 0.75, front - 0.9);
    for (const dx of [-0.6, 0.6]) box(steel, 0.05, 0.75, 0.4, x0 + 1.5 + dx, 0, front - 0.9);
    box(glow('#ff5a1a', 1.6), 1.35, 0.02, 0.38, x0 + 1.5, 1, front - 0.9);
    for (let i = 0; i < 9; i++) box(mat('#8a4a22', 0.6), 0.035, 0.03, 0.5, x0 + 0.95 + i * 0.14, 1.05, front - 0.95);
    solid(x0 + 1.5, front - 0.9, 1.5, 0.5, 1);
    // bulbs strung across the front
    const bulb = glow('#ffd08a', 2.2);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      batch.add(new THREE.SphereGeometry(0.055, 8, 6), bulb, new THREE.Matrix4().makeTranslation(x0 + (x1 - x0) * t, 3.75 - Math.sin(t * Math.PI * 4) ** 2 * 0.35, front - 1.1));
    }
    lamps.push({ x: cx, y: y + 3.6, z: back - 3, ground: y, power: 0.75, color: '#ffc06a' }, { x: cx, y: y + 3.6, z: front + 2.4, ground: y, power: 0.9, color: '#ffb45a' });
  }

  // -------------------------------------------------------------------
  // The dance hall: a floor of lit tiles, a DJ's desk between two walls of speakers
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE * 0.95, 0.05, TILE * 0.95), new THREE.MeshBasicMaterial({ toneMapped: false }), TILES * TILES);
  const beams: THREE.Mesh[] = [];
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 3), new THREE.MeshStandardMaterial({ color: '#dfe6f0', metalness: 0.95, roughness: 0.18, flatShading: true }));
  {
    const [x0, x1] = VENUE_X.club, cx = middle('club');
    const cyan = glow('#23d6ff');
    shell('club', mat('#39427a', 0.8), mat('#2a2c3c', 0.5), cyan, neon('ည ၁၂ နာရီ', 'MIDNIGHT DANCE HALL', '#35e0ff', '#ff6be0', 9, 1.25), 6.4);
    const m = new THREE.Matrix4();
    for (let i = 0; i < TILES * TILES; i++) {
      tiles.setMatrixAt(i, m.makeTranslation(NIGHT_SPOTS.floor.x + (i % TILES - (TILES - 1) / 2) * TILE, 0.045, NIGHT_SPOTS.floor.z + (Math.floor(i / TILES) - (TILES - 1) / 2) * TILE));
      tiles.setColorAt(i, new THREE.Color('#101018'));
    }
    root.add(tiles);
    box(dark, 3, 1.05, 0.7, cx, 0.05, back - 3);
    box(cyan, 3, 0.05, 0.05, cx, 0.95, back - 3.37);
    box(glow('#ff4fd8'), 3, 0.05, 0.05, cx, 0.25, back - 3.37);
    solid(cx, back - 3, 3, 0.7, 1.1);
    for (const dx of [-0.75, 0.75]) { tube(steel, 0.27, 0.04, cx + dx, 1.1, back - 3); tube(dark, 0.24, 0.02, cx + dx, 1.14, back - 3); }
    const cone = mat('#3a3d48', 0.5);
    for (const e of [-1, 1]) {
      const x = cx + e * 4.4;
      box(dark, 1.3, 2.5, 0.9, x, 0.05, back - 1.2);
      solid(x, back - 1.2, 1.3, 0.9, 2.5);
      for (let k = 0; k < 3; k++) batch.add(new THREE.CylinderGeometry(0.34, 0.2, 0.08, 18).rotateX(Math.PI / 2), cone, new THREE.Matrix4().makeTranslation(x, 0.5 + k * 0.78, back - 1.67));
      // high tables along the walls
      for (const z of [front + 2.2, front + 5.2]) { const tx = e < 0 ? x0 + 0.95 : x1 - 0.95; tube(dark, 0.3, 0.04, tx, 1.05, z); tube(steel, 0.03, 1, tx, 0.05, z); solid(tx, z, 0.3, 0.3, 1.1); }
    }
    ball.position.set(NIGHT_SPOTS.floor.x, 3.5, NIGHT_SPOTS.floor.z);
    root.add(ball);
    tube(steel, 0.015, 0.45, ball.position.x, 3.85, ball.position.z);
    ['#ff3f8a', '#35e0ff', '#ffd23f', '#7a5cff'].forEach((c, i) => {
      const g = new THREE.ConeGeometry(0.8, 4, 20, 1, true).translate(0, -2, 0);
      // bright at the lamp, gone before the floor
      const fade = new Float32Array(g.attributes.position.count * 3).map((_, k) => Math.max(0, 1 + g.attributes.position.getY(Math.floor(k / 3)) / 4));
      g.setAttribute('color', new THREE.BufferAttribute(fade, 3));
      const b = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      b.position.set(cx + (i - 1.5) * 2.4, HIGH - 0.05, NIGHT_SPOTS.floor.z + (i % 2 ? 2.4 : -2.4));
      root.add(b);
      beams.push(b);
    });
    lamps.push({ x: cx, y: y + 3.6, z: back - 4.4, ground: y, power: 1, color: '#8ae0ff' }, { x: cx, y: y + 3.6, z: front + 2.4, ground: y, power: 0.9, color: '#ff9ae6' });
  }

  // the forecourt they share
  box(concrete, STREET.x1 - STREET.x0, 0.04, 2.6, (STREET.x0 + STREET.x1) / 2, 0, front - 1.2);
  batch.build(root);

  const colour = new THREE.Color();
  return {
    solids, lamps, root,
    screen, screenMap, tiles, ball, beams,
    /** Under a roof here, for the camera. */
    roofed: (x: number, wy: number, z: number) => wy > y + HIGH - 0.25 && wy < y + HIGH + 1.8 && z > front - 1.4 && z < back + 0.3 && Object.values(VENUE_X).some(([a, b]) => x > a - 0.2 && x < b + 0.2),
    /** How far the lamps are on, 0 to 1, and how hard the dance floor beats. */
    light(on: number, time: number, party: number) {
      for (const l of lit) l.m.emissiveIntensity = l.power * on;
      for (const s of signs) (s.material as THREE.MeshBasicMaterial).color.setScalar(0.28 + on * 0.85);
      ball.rotation.y = time * 0.6;
      const beat = Math.floor(time * 2);
      for (let i = 0; i < TILES * TILES; i++) {
        const a = i % TILES, b = Math.floor(i / TILES);
        const wave = Math.sin(a * 0.9 + beat * 1.7) + Math.cos(b * 0.8 - beat * 1.1);
        colour.setHSL(((a * 0.11 + b * 0.07 + beat * 0.13) % 1 + 1) % 1, 0.85, 0.05 + party * (0.1 + 0.36 * Math.max(0, wave) / 2 * (1 - (time * 2 % 1) * 0.5)));
        tiles.setColorAt(i, colour);
      }
      tiles.instanceColor!.needsUpdate = true;
      beams.forEach((b, i) => {
        (b.material as THREE.MeshBasicMaterial).opacity = 0.2 * party;
        b.visible = party > 0.02;
        b.rotation.set(Math.sin(time * 1.1 + i * 1.7) * 0.5, 0, Math.cos(time * 0.9 + i * 2.1) * 0.5);
      });
    },
  };
}
export type NightStreet = ReturnType<typeof buildNightStreet>;
