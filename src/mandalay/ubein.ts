import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makePeople } from '../trip/people';
import { hullGeometry } from '../trip/vehicles';
import { MIRRORED, pagoda, Pile, rng, type Mats } from './kit';
import { LAKE, lakeDepth, onUbein, UBEIN, UBEIN_DECK, UBEIN_LENGTH, ubeinAt, ubeinDeck, WATER } from './places';
import type { Site } from './index';

// U Bein Bridge: old teak posts and planks across Taungthaman Lake, with its
// name board, red benches and shelters, rowing boats, and rafts of hyacinth.

export function buildUbein(site: Site, m: Mats, still: THREE.Material) {
  const r = rng(1851); // the bridge's posts came from the old palace of Inwa about then
  const scene = site.scene;
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), still);
  water.scale.set(LAKE.rx * 1.12, 1, LAKE.rz * 1.12);
  water.position.set(LAKE.x, WATER, LAKE.z);
  {
    const uv = water.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.05);
  }
  water.receiveShadow = true;
  scene.add(water);

  // ----- Posts, in pairs, standing a little proud of the deck and none quite straight
  const teak = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
  const post = new THREE.CylinderGeometry(0.13, 0.17, 1, 7).translate(0, 0.5, 0);
  const gap = 2.1;
  const spots: { x: number; y: number; z: number; h: number }[] = [];
  const beams = new Pile(m);
  for (let s = 1; s < UBEIN_LENGTH - 0.5; s += gap) {
    const a = ubeinAt(s);
    const deck = ubeinDeck(s);
    const turn = Math.atan2(-a.uz, a.ux);
    for (const side of [-1, 1]) {
      const x = a.x - a.uz * side * (UBEIN_DECK.half + 0.02), z = a.z + a.ux * side * (UBEIN_DECK.half + 0.02);
      const foot = Math.min(site.ground(x, z), WATER) - 0.6;
      spots.push({ x, y: foot, z, h: deck - foot + 0.25 + r() * 0.75 });
    }
    beams.box(m.wood, 0.16, 0.2, UBEIN_DECK.half * 2 + 0.7, a.x, deck - 0.36, a.z, turn);
    if (deck > 2.6) beams.box(m.wood, 0.1, 0.14, UBEIN_DECK.half * 2 + 0.4, a.x, deck - 1.7, a.z, turn);
  }
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  const quarter = Math.ceil(spots.length / 4);
  for (let k = 0; k < 4; k++) {
    const list = spots.slice(k * quarter, (k + 1) * quarter);
    const mesh = new THREE.InstancedMesh(post, teak, list.length);
    list.forEach((p, i) => {
      q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.06, r() * 6, (r() - 0.5) * 0.06));
      mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(1, p.h, 1)));
      mesh.setColorAt(i, c.setRGB(0.32, 0.25, 0.19).multiplyScalar(0.7 + r() * 0.75));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.layers.enable(MIRRORED);
    scene.add(mesh);
  }

  // ----- The deck: planks laid crosswise, one strip that bends with the bridge
  {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const n = Math.ceil(UBEIN_LENGTH / 1.5);
    for (let i = 0; i <= n; i++) {
      const s = i / n * UBEIN_LENGTH;
      const a = ubeinAt(s);
      const y = ubeinDeck(s);
      for (const [side, dy] of [[-1, -0.14], [-1, 0], [1, 0], [1, -0.14]]) {
        const w = side * (UBEIN_DECK.half + 0.18);
        pos.push(a.x - a.uz * w, y + dy, a.z + a.ux * w);
        uv.push(s / 3.2, side * 0.5 + dy);
      }
      if (i) for (let k = 0; k < 4; k++) {
        const b = i * 4 + k, d = i * 4 + (k + 1) % 4;
        idx.push(b - 4, b, d - 4, d - 4, b, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    const old = m.planks.clone();
    old.side = THREE.DoubleSide;
    const deck = new THREE.Mesh(flat, old);
    deck.castShadow = deck.receiveShadow = true;
    deck.layers.enable(MIRRORED);
    scene.add(deck);
  }

  // ----- Benches, shelters, and the name board at the town end
  const red = new THREE.MeshStandardMaterial({ color: '#8a2a20', roughness: 0.7 });
  for (let s = 20; s < UBEIN_LENGTH - 14; s += 17) {
    const a = ubeinAt(s);
    const y = ubeinDeck(s);
    const side = Math.round(s / 17) % 2 ? 1 : -1;
    const turn = Math.atan2(-a.uz, a.ux);
    const at = (along: number, out: number) => ({ x: a.x + a.ux * along - a.uz * out * side, z: a.z + a.uz * along + a.ux * out * side });
    const b = at(0, 0.82);
    beams.box(red, 1.7, 0.07, 0.42, b.x, y + 0.42, b.z, turn);
    const back = at(0, 1.06);
    beams.box(red, 1.7, 0.36, 0.06, back.x, y + 0.62, back.z, turn);
    for (const k of [-0.7, 0.7]) { const l = at(k, 0.85); beams.box(red, 0.07, 0.46, 0.38, l.x, y, l.z, turn); }
    if (Math.round(s) % 3 !== 0) { const w = at(0.35, 0.8); site.sit({ ...w, heading: Math.atan2(-a.uz * side, a.ux * side), y }); }
  }
  for (const s of [UBEIN_LENGTH * 0.36, UBEIN_LENGTH * 0.66]) {
    // a wooden rest house: the roof spans the deck, so the way stays open
    const a = ubeinAt(s);
    const y = ubeinDeck(s);
    const turn = Math.atan2(-a.uz, a.ux);
    for (const along of [-2.4, 0, 2.4]) for (const o of [-1, 1]) beams.box(m.wood, 0.16, 2.7, 0.16, a.x + a.ux * along - a.uz * o * 1.24, y, a.z + a.uz * along + a.ux * o * 1.24, turn);
    beams.hip(m.tin, 6.4, 4, 4.6, 0.3, 1.2, a.x, y + 2.65, a.z, turn);
    site.glow({ x: a.x, z: a.z, y: y + 2.4, power: 0.5, color: '#ffcf8a' });
  }
  {
    const a = ubeinAt(2.4);
    const y = ubeinDeck(2.4);
    for (const o of [-1, 1]) {
      const x = a.x - a.uz * o * 1.3, z = a.z + a.ux * o * 1.3;
      beams.add(m.wood, new THREE.CylinderGeometry(0.13, 0.17, 5, 9), x, y + 1.3, z);
      beams.add(m.wood, new THREE.ConeGeometry(0.13, 0.5, 8), x, y + 4, z);
    }
    const board = nameBoard();
    board.position.set(a.x, y + 3.2, a.z);
    board.rotation.y = Math.atan2(-a.ux, -a.uz);
    scene.add(board);
  }
  beams.build(scene, { mirror: true, name: 'ubein' });

  // ----- Water hyacinth and lotus pads in drifts, thicker towards the shore
  {
    const leaf = mergeGeometries([0, 1, 2, 3, 4].map((i) => new THREE.CircleGeometry(0.19, 7).rotateX(-Math.PI / 2 + 0.3).translate(0.2, 0.05 + i * 0.02, 0).rotateY(i * 1.256)))!;
    const list: THREE.Matrix4[] = [];
    for (let k = 0; k < 70; k++) {
      const a = r() * 6.283, e = 0.5 + Math.sqrt(r()) * 0.5;
      const cx = LAKE.x + Math.cos(a) * LAKE.rx * e, cz = LAKE.z + Math.sin(a) * LAKE.rz * e;
      const size = 2 + r() * 5;
      for (let i = 0; i < size * 16; i++) {
        const b = r() * 6.283, d = Math.sqrt(r()) * size;
        const x = cx + Math.cos(b) * d * 1.7, z = cz + Math.sin(b) * d;
        if (lakeDepth(x, z) < 0.035) continue;
        list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, WATER, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6), new THREE.Vector3().setScalar(0.8 + r() * 0.9)));
      }
    }
    const mesh = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), list.length);
    list.forEach((x, i) => { mesh.setMatrixAt(i, x); mesh.setColorAt(i, c.setHSL(0.26 + r() * 0.05, 0.5, 0.17 + r() * 0.12)); });
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // ----- A drowned tree
  {
    const p = new Pile(m);
    const limb = (x0: number, y0: number, z0: number, a: number, up: number, L: number, w: number, depth: number) => {
      const d = new THREE.Vector3(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
      const g = new THREE.CylinderGeometry(w * 0.6, w, L, 6).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
      p.add(m.wood, g, x0, y0, z0);
      if (depth) for (let i = 0; i < 3; i++) limb(x0 + d.x * L * 0.95, y0 + d.y * L * 0.95, z0 + d.z * L * 0.95, a + (i - 1) * 1.3 + r(), 0.5 + r() * 0.7, L * 0.62, w * 0.55, depth - 1);
    };
    limb(372, WATER - 1, 190, 0.4, 1.4, 4.2, 0.34, 3);
    p.build(scene, { mirror: true });
  }

  // ----- Rowing boats: some moored, some carrying people about the lake
  const colours = ['#2f7a8a', '#c4562f', '#3f7a4a', '#c9a02a', '#7a3a5a'];
  const hull = hullGeometry(6.4, 1.35, 0.62, 0.5);
  hull.deleteAttribute('uv');
  const boat = (i: number, people: boolean) => {
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: colours[i % 5], roughness: 0.6, side: THREE.DoubleSide });
    const p = new Pile(m);
    p.add(paint, hull.clone());
    for (const z of [-1.4, 0, 1.4]) p.box(m.wood, 1.1, 0.06, 0.34, 0, 0.34, z);
    for (const s of [-1, 1]) p.add(m.wood, new THREE.BoxGeometry(1.9, 0.05, 0.05).rotateZ(-s * 0.3), s * 1.25, 0.5, 1.9);
    p.build(g, { mirror: true });
    if (people) {
      const crew = makePeople([{ x: 0, y: -0.12, z: 1.9, heading: 0, sit: true, hat: true }, { x: 0.1, y: -0.12, z: -0.1, heading: Math.PI, sit: true, woman: true }, { x: -0.1, y: -0.12, z: -1.4, heading: 0, sit: true }].slice(0, 2 + i % 2));
      g.add(crew);
    }
    scene.add(g);
    return g;
  };
  for (let i = 0; i < 9; i++) {
    const s = 30 + i * 6;
    const a = ubeinAt(s);
    const g = boat(i, false);
    g.position.set(a.x - a.uz * (7 + i % 3 * 2), WATER - 0.14, a.z + a.ux * (7 + i % 3 * 2));
    g.rotation.y = 0.5 + r() * 0.9;
  }
  const rowing = [0, 1, 2, 3, 4].map((i) => ({ g: boat(i + 2, true), cx: 285 + i * 32, cz: i % 2 ? 176 : 236, rx: 24 + i * 3, rz: 11, a: i * 1.7, v: (i % 2 ? 1 : -1) * 0.028 }));
  site.tick(LAKE, 330, (dt, time) => {
    for (const b of rowing) {
      b.a += b.v * dt;
      const x = b.cx + Math.cos(b.a) * b.rx, z = b.cz + Math.sin(b.a) * b.rz;
      const vx = -Math.sin(b.a) * b.rx * b.v, vz = Math.cos(b.a) * b.rz * b.v;
      b.g.position.set(x, WATER - 0.14 + Math.sin(time * 1.1 + b.cx) * 0.03, z);
      b.g.rotation.set(0, Math.atan2(-vx, -vz), Math.sin(time * 0.9 + b.cz) * 0.025);
      b.g.visible = true;
    }
  }, () => { for (const b of rowing) b.g.visible = false; });

  // ----- The two ends: lamps, shade, a small pagoda across the water
  const far = UBEIN[UBEIN.length - 1];
  const p = new Pile(m);
  pagoda(p, far.x + 20, site.ground(far.x + 20, far.z + 16), far.z + 16, 4.6, 16, 0.5);
  p.build(scene, { mirror: true });
  site.solid({ x0: far.x + 15.4, x1: far.x + 24.6, z0: far.z + 11.4, z1: far.z + 20.6, h: 8 });
  for (const [x, z] of [[203, 194], [191, 193], [far.x + 4, far.z + 5]]) site.lamp({ x, z, height: 4 });
  for (const [x, z, h] of [[188, 201, 11], [222, 172, 10], [212, 176, 9], [226, 206, 9], [far.x + 9, far.z - 8, 11], [far.x + 8, far.z + 26, 10], [340, 128, 9], [300, 131, 10]]) if (onUbein(x, z, 3) === null) site.tree(x, z, h);
  site.sign('တောင်သမန်အင်း', 'Taungthaman Lake', 199, 176, 0.5, 2.8);
}

/** The carved board over the way on: the bridge's name, readable from both sides. */
function nameBoard() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#6d3a22';
  c.fillRect(0, 0, 512, 128);
  c.strokeStyle = '#c9b89a';
  c.lineWidth = 5;
  c.strokeRect(9, 9, 494, 110);
  c.fillStyle = '#efe8d6';
  c.textAlign = 'center';
  c.font = "700 58px 'Myanmar Sangam MN', 'Myanmar MN', 'Noto Sans Myanmar', sans-serif";
  c.fillText('ဦးပိန်တံတား', 256, 74, 440);
  c.font = '600 22px Georgia, serif';
  c.fillText('U BEIN BRIDGE', 256, 108);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const g = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
  const wood = new THREE.MeshStandardMaterial({ color: '#5a2f1c', roughness: 0.85 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.86, 0.1), wood);
  back.castShadow = true;
  g.add(back);
  for (const s of [1, -1]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.78), face);
    f.position.z = s * 0.06;
    if (s < 0) f.rotation.y = Math.PI;
    g.add(f);
  }
  return g;
}
