import * as THREE from 'three';
import { clumpGeometry } from '../thazin/world';
import { makePlough, makeYoke, Ox, PLOUGH } from '../thazin/farm/rigs';

// What a farmer has about them for one field of rice: the oxen and the plough,
// seedlings, a sickle, the gate in the bund, sheaves, a mat to beat them on,
// firewood, and the pot.

const mat = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };

export function makeTeam(materials: { wood: THREE.Material; darkWood: THREE.Material }) {
  const root = new THREE.Group();
  const plough = makePlough(materials);
  plough.position.z = -PLOUGH.grip;
  const yoke = makeYoke(materials.wood);
  yoke.position.set(0, 1.18, -PLOUGH.grip - PLOUGH.yoke);
  const oxen = [new Ox(), new Ox('#e6c39c')];
  oxen.forEach((o, i) => { o.root.position.set(i ? 0.48 : -0.48, 0, -PLOUGH.grip - PLOUGH.oxen); root.add(o.root); });
  root.add(plough, yoke);
  return { root, oxen };
}

export function makeHearth() {
  const root = new THREE.Group(), pot = new THREE.Group(), fire = new THREE.Group();
  const flames: THREE.Mesh[] = [], puffs: THREE.Mesh[] = [], sticks: THREE.Mesh[] = [];
  const clay = mat('#8a4b32'), iron = mat('#1d1b1a', 0.55), wood = mat('#5b4029');
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; root.add(mesh(new THREE.BoxGeometry(0.16, 0.22, 0.12), clay, Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2)); }
  for (let i = 0; i < 6; i++) { const o = mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.6, 7), wood, 0, 0.04 + (i > 3 ? 0.04 : 0), 0); o.rotation.set(Math.PI / 2, 0, i * 0.8 + 0.3); sticks.push(o); root.add(o); }
  const lid = mesh(new THREE.SphereGeometry(0.19, 20, 8, 0, Math.PI * 2, 0, 0.9), mat('#3a3633', 0.5), 0, 0.46, 0);
  lid.scale.y = 0.6;
  pot.add(mesh(new THREE.SphereGeometry(0.21, 20, 14, 0, Math.PI * 2, 0.5, 2.1), iron, 0, 0.4, 0), lid, mesh(new THREE.SphereGeometry(0.028, 8, 6), wood, 0, 0.59, 0));
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 7), new THREE.MeshBasicMaterial({ color: ['#ffd45a', '#ff9a2c', '#ff6a1c'][i % 3], transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    const a = i * 2.4, r = 0.05 + (i % 3) * 0.055;
    f.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r);
    flames.push(f);
    fire.add(f);
  }
  for (let i = 0; i < 7; i++) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#f3ece0', transparent: true, opacity: 0, depthWrite: false }));
    puffs.push(o);
    root.add(o);
  }
  root.add(pot, fire);
  return {
    root, pot,
    show(time: number, logs: number, lit: boolean, heat: number, steam: number, burnt: number) {
      sticks.forEach((o, i) => { o.visible = i < logs; });
      fire.visible = lit;
      if (lit) flames.forEach((f, i) => { f.scale.set(0.8 + heat * 0.5, Math.max(0.15, 0.35 + heat * 1.5 + Math.sin(time * (9 + i) + i * 2) * 0.16), 0.8 + heat * 0.5); f.position.y = 0.05 + 0.13 * f.scale.y; });
      puffs.forEach((o, i) => {
        const k = (time * 0.3 + i / puffs.length) % 1, m = o.material as THREE.MeshBasicMaterial;
        o.visible = lit;
        o.position.set(Math.sin(i * 3 + time * 0.6) * 0.06 * (1 + k * 3), 0.6 + k * 1.2, Math.cos(i * 5) * 0.05);
        o.scale.setScalar(0.5 + k * 2);
        m.color.set(burnt > 0.1 ? '#4a4440' : '#f3ece0');
        m.opacity = (1 - k) * (burnt > 0.1 ? 0.45 : 0.22 * Math.min(1, steam * 3));
      });
    },
  };
}

/** A plate of rice. */
export function makePlate() {
  const g = new THREE.Group();
  const rice = mesh(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#fffaf0', 0.8), 0, 0.01, 0);
  rice.scale.y = 0.75;
  g.add(mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.025, 20), mat('#eef1ee', 0.35)), rice);
  return { g, rice };
}
export const makeLog = () => mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.42, 14), mat('#7b5a3a'));

const green = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
const straw = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
/** Bundles of seedlings, set down along the bund. */
export function makeSeedlings() {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Group(), blades = new THREE.Mesh(clumpGeometry(30, 0.42, 0.14, '#3d6a1c', '#9acb4c', 300 + i), green);
    blades.castShadow = true;
    b.add(blades, mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#4a3a28', 1), 0, 0.03, 0));
    b.position.set((i % 2) * 0.24, 0.02, (i - 2) * 0.27);
    b.rotation.set((i % 3 - 1) * 0.12, i * 1.3, 0.12);
    g.add(b);
  }
  return g;
}
export function makeBunch() { const o = new THREE.Mesh(clumpGeometry(16, 0.32, 0.1, '#3d6a1c', '#9acb4c', 778), green); o.castShadow = true; return o; }
export function makeSickle() {
  const g = new THREE.Group();
  const blade = mesh(new THREE.TorusGeometry(0.13, 0.009, 4, 18, Math.PI * 1.1), new THREE.MeshStandardMaterial({ color: '#8f9396', metalness: 0.85, roughness: 0.35 }), 0.11, 0.12, 0);
  blade.scale.set(1, 1, 2.2);
  blade.rotation.z = -0.4;
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 7), mat('#4a3020'), 0, -0.02, 0), blade);
  return g;
}
/** Lying down, its heads to one side. */
export function makeSheaf() {
  const g = new THREE.Group();
  const a = new THREE.Mesh(clumpGeometry(46, 0.95, 0.2, '#b99b4c', '#f0cf6a', 91), straw);
  a.rotation.z = Math.PI / 2;
  a.position.set(0.45, 0.13, 0);
  a.castShadow = true;
  const tie = mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 14), mat('#8d6b2f'), 0.05, 0.13, 0);
  tie.rotation.y = Math.PI / 2;
  g.add(a, tie);
  return g;
}
export function makeStick(i: number) { const o = mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.62 + (i % 3) * 0.1, 7), mat('#6b4e35')); o.rotation.set(Math.PI / 2, 0, i * 1.9); return o; }

/** The gate that lets water through the bund: two posts, a board that lifts, and the water that comes. */
export function makeGate(water: THREE.Material) {
  const g = new THREE.Group(), wood = mat('#6b4a30'), board = mesh(new THREE.BoxGeometry(0.05, 0.5, 0.56), mat('#8a6a48'), 0, 0.1, 0);
  for (const z of [-0.34, 0.34]) g.add(mesh(new THREE.BoxGeometry(0.1, 0.95, 0.1), wood, 0, 0.25, z));
  g.add(mesh(new THREE.BoxGeometry(0.09, 0.08, 0.86), wood, 0, 0.74, 0), board);
  board.add(mesh(new THREE.BoxGeometry(0.03, 0.3, 0.05), wood, 0, 0.36, 0));
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.5, 8, 1).rotateX(-Math.PI / 2), water);
  stream.position.set(0.5, 0.02, 0);
  stream.rotation.z = -0.22;
  stream.visible = false;
  g.add(stream);
  return { root: g, board, stream };
}
/** The mat, the board the sheaves are beaten on, and the grain that gathers there. */
export function makeFloor() {
  const g = new THREE.Group();
  const sheet = mesh(new THREE.BoxGeometry(2.3, 0.02, 2), mat('#c8a86a'), 0, 0.03, 0);
  const board = mesh(new THREE.BoxGeometry(0.5, 0.06, 0.9), mat('#7a5a3c'), 0.45, 0.3, 0);
  board.rotation.z = 0.45;
  const pile = mesh(new THREE.ConeGeometry(0.5, 0.3, 22), mat('#d9ae4a', 0.95), -0.2, 0.04, 0);
  pile.visible = false;
  g.add(sheet, board, mesh(new THREE.BoxGeometry(0.08, 0.4, 0.8), mat('#5f452e'), 0.62, 0.2, 0), pile);
  return { root: g, grain(n: number) { pile.visible = n > 0; const k = Math.min(1.5, 0.45 + n * 0.12); pile.scale.set(k, k, k); pile.position.y = 0.04 + 0.15 * k; } };
}
export function makeBird(i: number) {
  const g = new THREE.Group(), brown = mat(i % 2 ? '#7a5636' : '#8d6a48'), wings: THREE.Mesh[] = [];
  const b = mesh(new THREE.SphereGeometry(0.06, 10, 8), brown);
  b.scale.set(0.85, 0.85, 1.35);
  g.add(b, mesh(new THREE.SphereGeometry(0.038, 10, 8), mat('#5f3f27'), 0, 0.05, -0.07), mesh(new THREE.ConeGeometry(0.012, 0.035, 5).rotateX(-Math.PI / 2), mat('#2a2420'), 0, 0.045, -0.115), mesh(new THREE.BoxGeometry(0.035, 0.008, 0.09), brown, 0, 0.01, 0.1));
  for (const s of [-1, 1]) { const w = mesh(new THREE.BoxGeometry(0.13, 0.008, 0.075).translate(s * 0.065, 0, 0), brown, s * 0.03, 0.03, 0); wings.push(w); g.add(w); }
  return { g, flap(a: number) { wings[0].rotation.z = -a; wings[1].rotation.z = a; } };
}
/** A sign that hangs over something that is of use just now. */
export function makeMark(icon: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const x = c.getContext('2d')!;
  x.fillStyle = '#1c0f12b8';
  x.beginPath(); x.arc(48, 48, 44, 0, 7); x.fill();
  x.font = '48px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(icon, 48, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, fog: false, toneMapped: false }));
  o.scale.setScalar(0.065);
  o.renderOrder = 20;
  return o;
}
