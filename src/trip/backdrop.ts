import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { litWindows } from '../sky/lamps';
import { buildTowers, TOWERS } from '../open/towers';
import { BRIDGE, RIVER, SPOT, VILLAGE } from './layout';

// Mandalay as seen from Thazin Village across the Ayeyarwady: the far bank,
// the town's rooftops, its stupas, the palace spire, Mandalay Hill, the
// moored boats and the long South Bridge downstream. Drawn cheaply (a few
// instanced meshes) for the farm pages, in the chapter-3 map's coordinates
// and turned into the farm's own by the same half-turn that places the farm
// in chapter 3.

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function windows() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#6d6a62';
  for (const x of [8, 26, 44]) for (const y of [10, 38]) g.fillRect(x, y, 12, 16);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function addMandalayView(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.position.set(VILLAGE.x, -VILLAGE.y, VILLAGE.z);
  root.rotation.y = Math.PI;
  const r = rng(808);
  const mat = (color: string, roughness = 0.9, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const east = RIVER.cx + RIVER.half;

  // the far bank and the land behind it
  const land = new THREE.Mesh(new THREE.PlaneGeometry(900, 2400).rotateX(-Math.PI / 2), mat('#7b8a58', 1));
  land.position.set(east + 450 + 4, 1.1, 0);
  root.add(land);
  const bank = new THREE.Mesh(new THREE.BoxGeometry(10, 2.4, 2400), mat('#b7a47c', 1));
  bank.position.set(east + 2, 0, 0);
  bank.rotation.z = 0.2;
  root.add(bank);
  const town = new THREE.Mesh(new THREE.PlaneGeometry(240, 380).rotateX(-Math.PI / 2), mat('#a99d86', 1));
  town.position.set(178, 1.15, -70);
  root.add(town);

  // rooftops: low shophouses near the river, taller blocks behind
  const n = 420;
  const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), litWindows(new THREE.MeshStandardMaterial({ map: windows(), roughness: 0.9 }), [3.5, 2], 0.4, '(1.0 - smoothstep(0.2, 0.5, texel.b))'), n);
  const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat('#7c6a58', 0.85), n);
  const palette = ['#efe4cc', '#dcc8a8', '#cfdcd2', '#e6d0c0', '#f4ecd8', '#d6c9a4', '#c4d0dc', '#e8cfa0', '#d99a7a'];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let k = 0;
  for (let i = 0; i < n * 3 && k < n; i++) {
    const x = east + 8 + Math.pow(r(), 1.4) * 250;
    const z = -260 + r() * 380;
    if (Math.abs(x - SPOT.palace.x) < SPOT.palace.half + SPOT.palace.moat + 6 && Math.abs(z - SPOT.palace.z) < SPOT.palace.half + SPOT.palace.moat + 6) continue;
    if (Math.abs(z) < 10 && x < east + 26) continue; // the ghat
    const w = 6 + r() * 6;
    const d = 6 + r() * 6;
    if (TOWERS.some((t) => Math.abs(x - t.x) < t.w / 2 + 6 && Math.abs(z - t.z) < t.d / 2 + 6)) continue;
    const h = 5 + Math.floor(r() * (z < -60 ? 3 : 5)) * 3.1;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.1);
    m4.compose(new THREE.Vector3(x, 1.1, z), q, new THREE.Vector3(w, h, d));
    blocks.setMatrixAt(k, m4);
    blocks.setColorAt(k, new THREE.Color(palette[Math.floor(r() * palette.length)]));
    m4.compose(new THREE.Vector3(x, 1.1 + h, z), q, new THREE.Vector3(w + 0.4, 0.5, d + 0.4));
    roofs.setMatrixAt(k, m4);
    k++;
  }
  blocks.count = roofs.count = k;
  buildTowers(root, TOWERS, 1.1, null);
  root.add(blocks, roofs);

  // trees along the bank and between the blocks
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1).scale(1, 0.85, 1), mat('#4f7536', 0.9), 260);
  for (let i = 0; i < 260; i++) {
    const x = east + 4 + r() * 320;
    const z = -800 + r() * 1600;
    const s = 2.4 + r() * 2.6;
    m4.compose(new THREE.Vector3(x, 1.1 + s * 1.2, z), q.identity(), new THREE.Vector3(s, s, s));
    trees.setMatrixAt(i, m4);
  }
  root.add(trees);

  // golden stupas, the palace's tiered spire and red walls, and Mandalay Hill with its pagoda
  const gold = mat('#d6aa45', 0.35, { metalness: 0.7 });
  const white = mat('#efe9dc', 0.8);
  const stupa = (x: number, z: number, s: number) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3 * s, 3.6 * s, 2 * s, 14), white);
    base.position.y = s;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(2.6 * s, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.3, 1), gold);
    bell.position.y = 2 * s;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.9 * s, 6 * s, 12), gold);
    spire.position.y = 8 * s;
    g.add(base, bell, spire);
    g.position.set(x, 1.1, z);
    root.add(g);
  };
  stupa(east + 30, -34, 1.6);
  stupa(east + 110, 60, 2.2);
  stupa(east + 60, -150, 1.4);
  const P = SPOT.palace;
  const wallM = mat('#9c4a32', 0.9);
  for (const [dx, dz, w, d] of [[0, -P.half, P.half * 2, 2], [0, P.half, P.half * 2, 2], [-P.half, 0, 2, P.half * 2], [P.half, 0, 2, P.half * 2]] as const) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), wallM);
    wall.position.set(P.x + dx, 4, P.z + dz);
    root.add(wall);
  }
  const spireParts: THREE.BufferGeometry[] = [];
  let y = 8;
  let w = 22;
  for (let i = 0; i < 7; i++) {
    spireParts.push(new THREE.CylinderGeometry(0.0001, w * 0.7, w * 0.3, 4).rotateY(Math.PI / 4).translate(0, y, 0));
    y += w * 0.26;
    w *= 0.76;
  }
  spireParts.push(new THREE.ConeGeometry(w * 0.4, w * 4, 8).translate(0, y + w * 1.6, 0));
  const spire = new THREE.Mesh(mergeGeometries(spireParts)!, gold);
  spire.position.set(P.x, 1.1, P.z);
  root.add(spire);
  const hg = new THREE.IcosahedronGeometry(1, 4);
  const hp = hg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i);
    const y = hp.getY(i);
    const z = hp.getZ(i);
    const n = 1 + 0.12 * Math.sin(x * 7 + z * 3) * Math.cos(z * 5 - x * 2) + 0.06 * Math.sin(z * 13);
    hp.setXYZ(i, x * n, Math.max(0, y) * n * (1 - 0.35 * Math.abs(z)), z * n);
  }
  hg.computeVertexNormals();
  const hill = new THREE.Mesh(hg, mat('#4c6a36', 1));
  hill.scale.set(55, 75, 150);
  hill.position.set(250, 0, -430);
  root.add(hill);
  stupa(250, -430 + 0, 1.2);
  root.children[root.children.length - 1].position.y = 70;

  // moored boats at the town ghat
  const boats = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 9, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.5, 1), mat('#5a3d27', 0.85, { side: THREE.DoubleSide }), 26);
  for (let i = 0; i < 26; i++) {
    const z = -260 + i * 22 + (r() - 0.5) * 8;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.5);
    m4.compose(new THREE.Vector3(east - 3 - r() * 4, 0.3, z), q, new THREE.Vector3(1, 1, 1));
    boats.setMatrixAt(i, m4);
  }
  root.add(boats);

  // the South Bridge far downstream
  const bridge = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.x1 - BRIDGE.x0 + 40, 0.8, 9), mat('#8a8780', 0.9));
  deck.position.set((BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE.y, BRIDGE.z);
  bridge.add(deck);
  for (let x = BRIDGE.x0; x <= BRIDGE.x1; x += 31) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(3, BRIDGE.y + 4, 5), mat('#a39d92', 0.9));
    pier.position.set(x, (BRIDGE.y - 4) / 2, BRIDGE.z);
    bridge.add(pier);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(15.5, 0.3, 4, 20, Math.PI), mat('#c9cfcf', 0.5, { metalness: 0.6 }));
    arch.scale.set(1, 0.35, 1);
    arch.position.set(x + 15.5, BRIDGE.y, BRIDGE.z);
    bridge.add(arch);
  }
  root.add(bridge);

  // a ferry halfway across, on its way to town
  const ferry = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 11, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.5, 1), mat('#5d3c24', 0.85, { side: THREE.DoubleSide }));
  ferry.position.set(RIVER.cx + 20, 0.4, 3);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.1, 2.6), mat('#3d5a8a', 0.8));
  canopy.position.set(RIVER.cx + 20, 1.9, 3);
  root.add(ferry, canopy);

  root.traverse((o) => { o.receiveShadow = false; o.castShadow = false; });
  scene.add(root);
  return root;
}
