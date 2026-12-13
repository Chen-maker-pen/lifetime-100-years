import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { compact } from './vehicles';
import {
  BANK_Y, BRIDGE, BUS_ROUTE, CART_TO_BUS, CART_TO_GHAT, dist, groundHeight, HUTS, RIVER, segDistance, SPOT, STREETS,
  WORLD, type P2,
} from './layout';

// Everything that stands still on the chapter 3 map: ground, river, roads,
// the South Bridge, Thazin Village with its mill, bus stop and ghat, and
// Mandalay with its ghat, market, brokerage, shops, bus station and palace.
// Repeated things (houses, trees, stalls, crowds) are instanced so Safari
// stays near 60 fps.

export interface Rect { x0: number; x1: number; z0: number; z1: number; }

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

const mat = (color: string, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const FONT = "system-ui, -apple-system, 'Myanmar Sangam MN', 'Myanmar MN', 'Noto Sans Myanmar', sans-serif";

/** A painted shop board: Burmese on top, English below. */
export function signBoard(my: string, en: string, bg = '#7d2a1e', fg = '#ffe9b0', w = 4, h = 1.1) {
  const tex = canvasTexture(512, 140, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 140);
    c.strokeStyle = fg;
    c.lineWidth = 5;
    c.strokeRect(8, 8, 496, 124);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.font = `600 50px ${FONT}`;
    c.fillText(my, 256, 72);
    c.font = `600 28px ${FONT}`;
    c.fillText(en, 256, 118);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
  return m;
}

function box(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, parent?: THREE.Object3D) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent?.add(m);
  return m;
}

/** A flat strip laid along a path, following the ground (or the given heights). */
function ribbon(path: (P2 & { y?: number })[], width: number, material: THREE.Material, lift = 0.05, step = 2) {
  const pts: THREE.Vector3[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const n = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const y = a.y !== undefined && b.y !== undefined ? Math.max(a.y + (b.y - a.y) * t, groundHeight(x, z)) : groundHeight(x, z);
      pts.push(new THREE.Vector3(x, y + lift, z));
    }
  }
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[Math.min(pts.length - 1, i + 1)];
    const o = pts[Math.max(0, i - 1)];
    const dx = q.x - o.x;
    const dz = q.z - o.z;
    const L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L * width / 2;
    const nz = dx / L * width / 2;
    if (i > 0) run += pts[i].distanceTo(pts[i - 1]);
    pos.push(p.x + nx, p.y, p.z + nz, p.x - nx, p.y, p.z - nz);
    uv.push(0, run / width, 1, run / width);
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}

function noiseTexture(seed: number, base = 200, spread = 55) {
  const r = rng(seed);
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = `rgb(${base},${base},${base})`;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const v = base + (r() - 0.5) * spread;
      c.fillStyle = `rgba(${v},${v},${v},0.5)`;
      c.fillRect(r() * 256, r() * 256, 1 + r() * 4, 1 + r() * 4);
    }
  });
}

function facadeTexture() {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = '#f2ede2';
    c.fillRect(0, 0, 256, 256);
    // two storeys of shutters over a shop front
    for (const y of [26, 92]) {
      for (const x of [26, 106, 186]) {
        c.fillStyle = '#4d3b2a';
        c.fillRect(x, y, 44, 46);
        c.fillStyle = '#7b5f40';
        c.fillRect(x + 3, y + 3, 18, 40);
        c.fillRect(x + 23, y + 3, 18, 40);
      }
      c.fillStyle = '#d9d0bd';
      c.fillRect(0, y + 54, 256, 5);
    }
    c.fillStyle = '#3a2f25';
    c.fillRect(14, 168, 228, 88);
    c.fillStyle = '#6d5a45';
    for (let x = 18; x < 240; x += 12) c.fillRect(x, 172, 9, 84);
  });
}

function hutGeometry() {
  // a stilt house: four posts, a woven body, a steep thatch roof and a ladder
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-2.4, -1.8], [2.4, -1.8], [-2.4, 1.8], [2.4, 1.8]]) parts.push(new THREE.CylinderGeometry(0.12, 0.14, 1.8, 6).translate(x, 0.9, z));
  parts.push(new THREE.BoxGeometry(5.4, 0.2, 4.2).translate(0, 1.8, 0));
  return { frame: mergeGeometries(parts)!, body: new THREE.BoxGeometry(5, 2.2, 3.8).translate(0, 3, 0), roof: roofGeometry(6.4, 5, 2.4).translate(0, 4.1, 0) };
}

/** Hipped roof (a squashed four-sided pyramid with a ridge). */
function roofGeometry(w: number, d: number, h: number) {
  const g = new THREE.CylinderGeometry(0.0001, Math.SQRT1_2, 1, 4, 1, true);
  g.rotateY(Math.PI / 4);
  g.scale(w, h, d);
  g.translate(0, h / 2, 0);
  return g;
}

/** Tiered Burmese roof (pyatthat): stacked hipped roofs and a spire. */
function pyatthat(levels: number, base: number, red: THREE.Material, gold: THREE.Material) {
  const g = new THREE.Group();
  let y = 0;
  let w = base;
  for (let i = 0; i < levels; i++) {
    const roof = new THREE.Mesh(roofGeometry(w, w, w * 0.32), i % 2 ? gold : red);
    roof.position.y = y;
    roof.castShadow = true;
    g.add(roof);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, w * 0.16, w * 0.5), gold);
    neck.position.y = y + w * 0.3;
    g.add(neck);
    y += w * 0.34;
    w *= 0.72;
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.35, w * 3.2, 8), gold);
  spire.position.y = y + w * 1.4;
  g.add(spire);
  return g;
}

export function createWorld(scene: THREE.Scene, ripples: THREE.Texture) {
  const colliders: Rect[] = [];
  const block = (x: number, z: number, w: number, d: number, pad = 0.3) =>
    colliders.push({ x0: x - w / 2 - pad, x1: x + w / 2 + pad, z0: z - d / 2 - pad, z1: z + d / 2 + pad });
  const r = rng(20261213);
  const wood = mat('#7a5634', 0.8);
  const darkWood = mat('#4a3322', 0.8);
  const bamboo = mat('#b79c5c', 0.75);
  const thatch = mat('#a08a58', 1);
  const white = mat('#ece7da', 0.9);
  const iron = mat('#5d6266', 0.5, { metalness: 0.5 });
  const red = mat('#9b2f22', 0.6);
  const gold = mat('#d1a640', 0.35, { metalness: 0.65 });

  // -------------------------------------------------------------------
  // Ground: one big sheet, coloured by what is on it.
  {
    const W = WORLD.x1 - WORLD.x0;
    const D = WORLD.z1 - WORLD.z0;
    const seg = 230;
    const g = new THREE.PlaneGeometry(W, D, seg, seg).rotateX(-Math.PI / 2);
    g.translate((WORLD.x0 + WORLD.x1) / 2, 0, (WORLD.z0 + WORLD.z1) / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    const grass = new THREE.Color('#6d8c43');
    const forest = new THREE.Color('#44602f');
    const sand = new THREE.Color('#b3a07a');
    const mud = new THREE.Color('#5f5a46');
    const town = new THREE.Color('#a59882');
    const yard = new THREE.Color('#a08660');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const h = groundHeight(x, z);
      p.setY(i, h);
      const ax = Math.abs(x);
      c.copy(grass).offsetHSL((Math.sin(x * 0.13) * Math.cos(z * 0.11)) * 0.02, 0, (r() - 0.5) * 0.04);
      if (h > BANK_Y + 3) c.lerp(forest, Math.min(1, (h - BANK_Y - 3) / 6));
      if (x > 60 && x < 280 && z < 110 && z > -255) c.lerp(town, 0.85);
      if (Math.hypot(x + 112, z) < 26 || Math.hypot(x + 86, z - 34) < 9 || Math.hypot(x + 70, z - 3) < 10) c.lerp(yard, 0.8);
      if (ax < RIVER.half + RIVER.bank + 2) c.lerp(sand, Math.min(1, (RIVER.half + RIVER.bank + 2 - ax) / 5));
      if (h < 0.2) c.lerp(mud, 0.7);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const detail = noiseTexture(3, 215, 70);
    detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
    detail.repeat.set(W / 6, D / 6);
    const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, roughness: 1 }));
    ground.receiveShadow = true;
    scene.add(ground);
  }

  // -------------------------------------------------------------------
  // The wide river
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: '#3f5f63', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88,
    normalMap: ripples, normalScale: new THREE.Vector2(0.35, 0.35),
  });
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.repeat.set(24, 140);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(RIVER.half * 2 + 16, WORLD.z1 - WORLD.z0).rotateX(-Math.PI / 2), waterMaterial);
  water.position.set(0, RIVER.water, (WORLD.z0 + WORLD.z1) / 2);
  water.receiveShadow = true;
  scene.add(water);

  // paddy fields: flat bright plots with bunds, both sides of the river
  {
    const paddyTex = canvasTexture(128, 128, (c) => {
      c.fillStyle = '#7fa64a';
      c.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 8) { c.fillStyle = y % 16 ? '#8db455' : '#719a40'; c.fillRect(0, y, 128, 4); }
      c.strokeStyle = '#8a7a55';
      c.lineWidth = 6;
      c.strokeRect(0, 0, 128, 128);
    });
    const plots: [number, number, number, number][] = [
      [-160, -95, 30, 22], [-128, -95, 30, 22], [-185, -10, 22, 30], [-190, 26, 26, 26], [-130, 60, 34, 22], [-96, 62, 18, 22],
      [-165, 64, 26, 22], [200, 120, 34, 24], [238, 122, 34, 24], [200, 150, 34, 24], [238, 152, 34, 24],
    ];
    const pm = new THREE.MeshStandardMaterial({ map: paddyTex, roughness: 0.6 });
    for (const [x, z, w, d] of plots) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), pm);
      m.position.set(x, groundHeight(x, z) + 0.06, z);
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  // -------------------------------------------------------------------
  // Roads
  const tarmac = new THREE.MeshStandardMaterial({ color: '#5c5a55', roughness: 0.95, map: noiseTexture(9, 190, 40) });
  const dirtRoad = new THREE.MeshStandardMaterial({ color: '#a2865d', roughness: 1, map: noiseTexture(11, 200, 60) });
  const paving = new THREE.MeshStandardMaterial({ color: '#8f8778', roughness: 0.95, map: noiseTexture(13, 200, 50) });
  scene.add(ribbon(BUS_ROUTE.slice(0, 10), 7, tarmac, 0.06));
  scene.add(ribbon(BUS_ROUTE.slice(10), 7, tarmac, 0.06));
  scene.add(ribbon(CART_TO_BUS, 3.4, dirtRoad, 0.07));
  scene.add(ribbon(CART_TO_GHAT, 3.4, dirtRoad, 0.07));
  scene.add(ribbon([{ x: -150, z: 6 }, { x: -118, z: 6 }, SPOT.junction], 3.2, dirtRoad, 0.065));
  scene.add(ribbon([{ x: -110, z: 6 }, { x: -108, z: -60 }], 3, dirtRoad, 0.065));
  for (const s of STREETS) scene.add(ribbon([s.a, s.b], s.w, paving, 0.06, 4));
  scene.add(ribbon([SPOT.cityGhatTop, { x: 66, z: 4 }], 6, paving, 0.06));

  // -------------------------------------------------------------------
  // The South Bridge: a steel truss on concrete piers
  {
    const deckL = BRIDGE.x1 - BRIDGE.x0;
    const concrete = mat('#a39d92', 0.9);
    const truss = mat('#c9cfcf', 0.45, { metalness: 0.6 });
    const deck = box(tarmac, deckL, 0.6, 8.5, 0, BRIDGE.y - 0.25, BRIDGE.z, scene);
    deck.receiveShadow = true;
    for (let x = -45; x <= 45; x += 30) box(concrete, 3, BRIDGE.y + 3, 5, x, (BRIDGE.y - 3) / 2, BRIDGE.z, scene);
    const spans = [[-74, -45], [-45, -15], [-15, 15], [15, 45], [45, 74]];
    const bars: THREE.BufferGeometry[] = [];
    const bar = (ax: number, ay: number, bx: number, by: number, z: number) => {
      const L = Math.hypot(bx - ax, by - ay);
      const g = new THREE.BoxGeometry(L, 0.28, 0.28);
      g.rotateZ(Math.atan2(by - ay, bx - ax));
      g.translate((ax + bx) / 2, (ay + by) / 2, z);
      bars.push(g);
    };
    for (const [a, b] of spans) {
      for (const side of [-4.2, 4.2]) {
        const z = BRIDGE.z + side;
        const top = BRIDGE.y + 5.5;
        const y0 = BRIDGE.y + 0.1;
        const n = 6;
        for (let i = 0; i < n; i++) {
          const x0 = a + (b - a) * i / n;
          const x1 = a + (b - a) * (i + 1) / n;
          const arch = (x: number) => y0 + (top - y0) * Math.sin(Math.PI * (x - a) / (b - a));
          bar(x0, arch(x0), x1, arch(x1), z);
          bar(x0, y0, x1, y0, z);
          bar(x1, y0, x1, arch(x1), z);
          bar(x0, y0, x1, arch(x1), z);
        }
      }
    }
    const trussMesh = new THREE.Mesh(mergeGeometries(bars)!, truss);
    trussMesh.castShadow = true;
    scene.add(trussMesh);
    const sign = signBoard('တောင်ဘက်တံတား', 'South Bridge', '#1e3b5a', '#f2f2e6', 5, 1.3);
    sign.position.set(-76, BRIDGE.y + 3.6, BRIDGE.z + 4.4);
    sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
  }

  // -------------------------------------------------------------------
  // Thazin Village
  {
    const hut = hutGeometry();
    const n = HUTS.length;
    const frames = new THREE.InstancedMesh(hut.frame, darkWood, n);
    const bodies = new THREE.InstancedMesh(hut.body, new THREE.MeshStandardMaterial({ color: '#c2a776', roughness: 1, map: noiseTexture(21, 210, 70) }), n);
    const roofs = new THREE.InstancedMesh(hut.roof, thatch, n);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    HUTS.forEach((h, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.r);
      m4.compose(new THREE.Vector3(h.x, groundHeight(h.x, h.z), h.z), q, new THREE.Vector3(h.s, h.s, h.s));
      frames.setMatrixAt(i, m4);
      bodies.setMatrixAt(i, m4);
      roofs.setMatrixAt(i, m4);
      block(h.x, h.z, 5.6 * h.s, 4.6 * h.s, 0.2);
    });
    for (const m of [frames, bodies, roofs]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }

    // the rice mill: a long timber shed with a tin roof, a chimney and a loading platform
    const mill = new THREE.Group();
    mill.position.set(SPOT.mill.x, BANK_Y, SPOT.mill.z);
    box(wood, 14, 5, 9, 0, 2.5, 0, mill);
    const tin = mat('#8b8f8c', 0.5, { metalness: 0.5 });
    const roof = new THREE.Mesh(roofGeometry(16, 11, 3), tin);
    roof.position.y = 5;
    roof.castShadow = true;
    mill.add(roof);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 6, 10), iron);
    chimney.position.set(-4, 8, -2.5);
    mill.add(chimney);
    box(darkWood, 4, 3, 0.2, 9.9 - 3.4, 1.6, 0, mill).rotation.y = Math.PI / 2; // door
    box(mat('#8f7a5d', 1), 6, 0.5, 6, 11.5, 0.25, 6, mill); // platform
    const millSign = signBoard('သဇင် ဆန်စက်', 'Thazin Rice Mill', '#2f4a2f', '#ffe9b0', 5, 1.3);
    millSign.position.set(7.08, 4, 0);
    millSign.rotation.y = Math.PI / 2;
    mill.add(millSign);
    // stacked paddy sacks against the wall
    const sackG = new THREE.CapsuleGeometry(0.3, 0.5, 4, 8).rotateZ(Math.PI / 2).scale(1, 0.7, 1);
    const sackM = mat('#c9b88d', 0.95);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(sackG, sackM);
      s.position.set(7.6, 0.25 + Math.floor(i / 3) * 0.4, -3.5 + (i % 3) * 0.9);
      s.castShadow = true;
      mill.add(s);
    }
    compact(mill, []);
    scene.add(mill);
    block(SPOT.mill.x, SPOT.mill.z, 14.4, 9.4);

    // village bus stop: a little shelter, a bench and the blue sign
    const stop = new THREE.Group();
    stop.position.set(SPOT.busStop.x - 1.6, BANK_Y, SPOT.busStop.z - 2.4);
    stop.rotation.y = Math.PI / 2;
    for (const [x, z] of [[-1.6, -0.8], [1.6, -0.8], [-1.6, 0.8], [1.6, 0.8]]) box(darkWood, 0.15, 2.4, 0.15, x, 1.2, z, stop);
    const sr = new THREE.Mesh(roofGeometry(4.2, 2.6, 0.7), tin);
    sr.position.y = 2.4;
    stop.add(sr);
    box(wood, 2.8, 0.1, 0.5, 0, 0.5, 0.4, stop);
    const post = box(iron, 0.08, 2.6, 0.08, 2.2, 1.3, 1.4, stop);
    void post;
    const busSign = signBoard('ကားဂိတ်', 'Bus Stop', '#1d4f9a', '#ffffff', 1.3, 0.45);
    busSign.position.set(2.2, 2.4, 1.46);
    stop.add(busSign);
    compact(stop, [busSign]);
    scene.add(stop);
    for (const [x, z] of [[-0.8, -1.6], [0.8, -1.6], [-0.8, 1.6], [0.8, 1.6]]) block(SPOT.busStop.x - 1.6 + x, SPOT.busStop.z - 2.4 + z, 0.15, 0.15, 0.1);
    // goods platform beside the stop
    box(mat('#8f7a5d', 1), 3, 0.3, 4, SPOT.busCartPark.x + 3.6, BANK_Y + 0.15, SPOT.busCartPark.z, scene);
  }

  // jetties (ghats) on both banks
  const jetty = (x0: number, x1: number, z: number, y: number) => {
    const g = new THREE.Group();
    const L = x1 - x0;
    box(wood, L, 0.18, 3, (x0 + x1) / 2, y, z, g);
    for (let x = x0 + 1; x < x1; x += 3) for (const s of [-1.3, 1.3]) box(darkWood, 0.2, 4, 0.2, x, y - 2, z + s, g);
    for (let x = x0; x < x1; x += 0.6) box(darkWood, 0.55, 0.04, 3, x + 0.3, y + 0.1, z, g);
    compact(g, []);
    scene.add(g);
  };
  jetty(SPOT.villageJetty.x0, SPOT.villageJetty.x1, SPOT.villageJetty.z, SPOT.villageJetty.y);
  jetty(SPOT.cityJetty.x0, SPOT.cityJetty.x1, SPOT.cityJetty.z, SPOT.cityJetty.y);
  {
    const sign = signBoard('ကူးတို့ဆိပ်', 'Ferry Ghat', '#1d4a52', '#f4f1e4', 2.6, 0.8);
    sign.position.set(-66, 3, -1.8);
    sign.rotation.y = Math.PI / 2;
    scene.add(sign);
    const sign2 = signBoard('မန္တလေး ကူးတို့ဆိပ်', 'Mandalay Ferry Ghat', '#1d4a52', '#f4f1e4', 3.4, 0.9);
    sign2.position.set(66.5, 3.2, -1.8);
    sign2.rotation.y = -Math.PI / 2;
    scene.add(sign2);
    for (const [x, z] of [[-66.5, -1.8], [66.5, -1.8]]) box(darkWood, 0.15, 2.6, 0.15, x, BANK_Y + 1.1, z + 0.8, scene);
  }

  // moored boats along both banks
  {
    const hull = new THREE.CylinderGeometry(0.9, 0.9, 7, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.55, 1);
    const boats = new THREE.InstancedMesh(hull, mat('#5a3d27', 0.8), 14);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < 14; i++) {
      const side = i < 7 ? -1 : 1;
      const z = -70 + (i % 7) * 22 + (r() - 0.5) * 8;
      if (Math.abs(z) < 12) continue;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.6);
      m4.compose(new THREE.Vector3(side * (RIVER.half + 1), 0.45, z), q, new THREE.Vector3(1, 1, 1));
      boats.setMatrixAt(i, m4);
    }
    scene.add(boats);
  }

  // -------------------------------------------------------------------
  // Mandalay
  const special: Rect[] = [];
  const reserve = (x: number, z: number, w: number, d: number) => special.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  const inRect = (x: number, z: number, rr: Rect, pad = 0) => x > rr.x0 - pad && x < rr.x1 + pad && z > rr.z0 - pad && z < rr.z1 + pad;

  // the rice brokerage (ဆန်ပွဲရုံ) on the corner of Merchant Street and the bus station road
  {
    const g = new THREE.Group();
    g.position.set(SPOT.brokerage.x, BANK_Y, SPOT.brokerage.z);
    const wall = mat('#d8c6a0', 0.9);
    box(wall, 16, 6, 10, 0, 3, -1, g);
    const roof = new THREE.Mesh(roofGeometry(18, 12, 3), mat('#6b4b35', 0.8));
    roof.position.set(0, 6, -1);
    roof.castShadow = true;
    g.add(roof);
    // open front with an awning, sacks stacked inside, the big scale
    box(darkWood, 16.4, 0.2, 3.4, 0, 3.4, 5.6, g).rotation.x = -0.12;
    for (const x of [-7.8, -2.6, 2.6, 7.8]) box(darkWood, 0.25, 3.4, 0.25, x, 1.7, 7.1, g);
    box(mat('#9c917c', 1), 16, 0.3, 3.2, 0, 0.15, 5.4, g);
    const sackG = new THREE.CapsuleGeometry(0.3, 0.55, 4, 8).rotateZ(Math.PI / 2).scale(1, 0.7, 1);
    const sacks = new THREE.InstancedMesh(sackG, mat('#efe9da', 0.95), 40);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 40; i++) {
      m4.makeTranslation(-7 + (i % 8) * 1.1 + (Math.floor(i / 8) % 2) * 0.5, 0.65 + Math.floor(i / 8) * 0.42, 1.5 + (i % 3) * 0.1);
      sacks.setMatrixAt(i, m4);
    }
    sacks.castShadow = true;
    g.add(sacks);
    const sign = signBoard('ဒေါ်မြင့် ဆန်ပွဲရုံ', 'Daw Myint Rice Brokerage', '#7d2a1e', '#ffe9b0', 7, 1.6);
    sign.position.set(0, 5, 7.2);
    g.add(sign);
    compact(g, [sacks, sign]);
    scene.add(g);
    colliders.push({ x0: SPOT.brokerage.x - 8.2, x1: SPOT.brokerage.x + 8.2, z0: SPOT.brokerage.z - 6.2, z1: SPOT.brokerage.z + 3.2 });
    reserve(SPOT.brokerage.x, SPOT.brokerage.z + 1, 20, 18);
    // the platform scale out front
    const scaleG = new THREE.Group();
    scaleG.position.set(SPOT.scale.x, BANK_Y + 0.3, SPOT.scale.z);
    box(iron, 1.4, 0.12, 1.1, 0, 0.08, 0, scaleG);
    box(iron, 0.1, 1.3, 0.1, -0.6, 0.7, -0.5, scaleG);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 18).rotateX(Math.PI / 2), white);
    dial.position.set(-0.6, 1.4, -0.45);
    scaleG.add(dial);
    scene.add(scaleG);
  }

  // timber shop across the street: stacked planks under a lean-to
  {
    const g = new THREE.Group();
    g.position.set(SPOT.timber.x, BANK_Y, SPOT.timber.z);
    box(mat('#bfa27a', 0.9), 12, 4.5, 8, 0, 2.25, 2, g);
    box(darkWood, 12.6, 0.2, 4, 0, 3.6, -3.4, g).rotation.x = 0.15;
    for (const x of [-6, 0, 6]) box(darkWood, 0.2, 3.5, 0.2, x, 1.75, -5.2, g);
    const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 0.08, 0.3), mat('#b07a48', 0.7), 48);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 48; i++) {
      m4.makeTranslation(-4 + Math.floor(i / 24) * 5.2, 0.3 + (Math.floor(i / 4) % 6) * 0.1, -3.3 + (i % 4) * 0.32);
      planks.setMatrixAt(i, m4);
    }
    planks.castShadow = true;
    g.add(planks);
    const sign = signBoard('သစ်ဆိုင်', 'Timber', '#5b3a1e', '#ffe9b0', 4, 1.1);
    sign.position.set(0, 4.3, -1.95);
    sign.rotation.y = Math.PI;
    g.add(sign);
    compact(g, [planks, sign]);
    scene.add(g);
    colliders.push({ x0: SPOT.timber.x - 6.2, x1: SPOT.timber.x + 6.2, z0: SPOT.timber.z - 2.2, z1: SPOT.timber.z + 6.2 });
    reserve(SPOT.timber.x, SPOT.timber.z, 14, 14);
  }

  // more named shops on Merchant Street
  const namedShop = (x: number, z: number, facing: 1 | -1, my: string, en: string, color: string, sign: string) => {
    const g = new THREE.Group();
    g.position.set(x, BANK_Y, z);
    box(mat(color, 0.9), 8, 6.5, 8, 0, 3.25, 0, g);
    box(mat('#4f4237', 0.9), 8.6, 0.25, 8.6, 0, 6.6, 0, g);
    box(mat('#c9b48a', 0.8), 8.2, 0.12, 2.4, 0, 3, facing * 5, g).rotation.x = facing * 0.18;
    const s = signBoard(my, en, sign, '#fff3cf', 5, 1.2);
    s.position.set(0, 4.6, facing * 4.02);
    if (facing < 0) s.rotation.y = Math.PI;
    g.add(s);
    compact(g, [s]);
    scene.add(g);
    block(x, z, 8, 8);
    reserve(x, z, 9, 9);
  };
  namedShop(142, -7, 1, 'ကိရိယာဆိုင်', 'Tools', '#cfd4c8', '#3a4a5a');
  namedShop(132, -7, 1, 'အဝတ်အထည်ဆိုင်', 'Clothing', '#e0c9cf', '#7a2a52');
  namedShop(SPOT.teaShop.x, SPOT.teaShop.z + 1, -1, 'ရွှေမြင့် လက်ဖက်ရည်', 'Tea Shop', '#e8dcb8', '#2f5a3a');
  {
    // teashop stools and low tables out front
    const t = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 10), mat('#2f6c8f', 0.6), 6);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 6; i++) { m4.makeTranslation(SPOT.teaShop.x - 3 + (i % 3) * 3, BANK_Y + 0.25, SPOT.teaShop.z - 5 + Math.floor(i / 3) * 1.5); t.setMatrixAt(i, m4); }
    scene.add(t);
  }

  // riverside market above the city ghat: rows of stalls with tarps
  {
    const n = 18;
    const tops = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.08, 3), mat('#ffffff', 0.8), n);
    const tables = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.9, 1.4), mat('#6d5034', 0.9), n);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 5), darkWood, n);
    const tarp = ['#2f6aa8', '#c4462f', '#e0a43a', '#3d8a5a', '#8a3f8c'];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 6);
      const x = 72 + (i % 6) * 3.6;
      const z = -6 - row * 4.6 + (row === 0 ? 0 : 0);
      const zz = row === 2 ? 15 : z;
      q.setFromEuler(new THREE.Euler(0.12, 0, 0));
      m4.compose(new THREE.Vector3(x, BANK_Y + 2.5, zz), q, new THREE.Vector3(1, 1, 1));
      tops.setMatrixAt(i, m4);
      tops.setColorAt(i, new THREE.Color(tarp[i % tarp.length]));
      m4.makeTranslation(x, BANK_Y + 0.45, zz);
      tables.setMatrixAt(i, m4);
      m4.makeTranslation(x - 1.4, BANK_Y + 1.25, zz + 1.3);
      posts.setMatrixAt(i, m4);
      block(x, zz, 2.8, 1.6, 0.1);
    }
    for (const m of [tops, tables, posts]) { m.castShadow = true; scene.add(m); }
    // produce on the tables
    const veg = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), mat('#ffffff', 0.7), n * 6);
    const vc = ['#d94a2b', '#e8b33a', '#5c9a3c', '#8a4a2a', '#f0e6c8'];
    for (let i = 0; i < n * 6; i++) {
      const s = Math.floor(i / 6);
      const row = Math.floor(s / 6);
      const x = 72 + (s % 6) * 3.6 - 0.9 + (i % 6) * 0.36;
      const zz = row === 2 ? 15 : -6 - row * 4.6;
      m4.makeTranslation(x, BANK_Y + 1.0, zz + (i % 2) * 0.3);
      veg.setMatrixAt(i, m4);
      veg.setColorAt(i, new THREE.Color(vc[s % vc.length]));
    }
    scene.add(veg);
    reserve(83, -1, 26, 30);
    const sign = signBoard('ကမ်းနားဈေး', 'Riverside Market', '#7a4a1e', '#fff1cc', 4, 1.1);
    sign.position.set(70, 3.4, -10);
    sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
    box(darkWood, 0.15, 3, 0.15, 70.2, BANK_Y + 1.5, -11.6, scene);
    // a goods-unloading yard on the bank
    const crates = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.8, 1), mat('#8a6a44', 0.9), 10);
    for (let i = 0; i < 10; i++) { m4.makeTranslation(68 + (i % 5) * 1.1, BANK_Y + 0.4 + Math.floor(i / 5) * 0.8, -20); crates.setMatrixAt(i, m4); }
    crates.castShadow = true;
    scene.add(crates);
    block(70, -20, 6, 1.4);
  }

  // the town bus station: a long shed with a red roof
  {
    const g = new THREE.Group();
    g.position.set(SPOT.busStation.x, BANK_Y, SPOT.busStation.z);
    for (let x = -12; x <= 12; x += 6) for (const z of [-3, 3]) box(iron, 0.3, 4.4, 0.3, x, 2.2, z, g);
    const roof = box(mat('#a3312a', 0.6), 27, 0.3, 8, 0, 4.5, 0, g);
    roof.rotation.x = 0.06;
    box(mat('#9a948a', 1), 26, 0.25, 5, 0, 0.12, 0, g);
    const sign = signBoard('မန္တလေး မြို့ကားဂိတ်', 'Mandalay Bus Station', '#a3312a', '#ffffff', 7, 1.4);
    sign.position.set(0, 5.4, -4.05);
    sign.rotation.y = Math.PI;
    g.add(sign);
    compact(g, [sign]);
    scene.add(g);
    reserve(SPOT.busStation.x, SPOT.busStation.z, 34, 20);
    for (let x = -12; x <= 12; x += 6) for (const z of [-3, 3]) block(SPOT.busStation.x + x, SPOT.busStation.z + z, 0.3, 0.3, 0.2);
  }

  // the palace: moat, red-brick walls with merlons, a gate pyatthat and the golden spire
  {
    const P = SPOT.palace;
    const moatW = P.moat;
    const outer = P.half + moatW;
    const moatM = waterMaterial;
    for (const [x, z, w, d] of [
      [P.x, P.z - P.half - moatW / 2, outer * 2, moatW], [P.x, P.z + P.half + moatW / 2, outer * 2, moatW],
      [P.x - P.half - moatW / 2, P.z, moatW, P.half * 2], [P.x + P.half + moatW / 2, P.z, moatW, P.half * 2],
    ] as [number, number, number, number][]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), moatM);
      m.position.set(x, BANK_Y - 0.5, z);
      scene.add(m);
      colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
    }
    // a causeway over the moat to the south gate
    box(mat('#a08a6a', 1), 8, 0.6, moatW + 1, P.x, BANK_Y - 0.1, P.z + P.half + moatW / 2, scene);
    colliders.splice(colliders.length - 3, 1);
    colliders.push({ x0: P.x - outer, x1: P.x - 4.5, z0: P.z + P.half, z1: P.z + P.half + moatW });
    colliders.push({ x0: P.x + 4.5, x1: P.x + outer, z0: P.z + P.half, z1: P.z + P.half + moatW });
    const brick = mat('#9c5338', 0.9);
    const wallH = 6;
    for (const [x, z, w, d] of [
      [P.x, P.z - P.half, P.half * 2, 2], [P.x - P.half, P.z, 2, P.half * 2], [P.x + P.half, P.z, 2, P.half * 2],
      [P.x - P.half / 2 - 4, P.z + P.half, P.half - 8, 2], [P.x + P.half / 2 + 4, P.z + P.half, P.half - 8, 2],
    ] as [number, number, number, number][]) {
      box(brick, w, wallH, d, x, BANK_Y + wallH / 2, z, scene);
      block(x, z, w, d, 0.4);
    }
    const merlons = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.2, 2.2), brick, 240);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (let s = -P.half; s <= P.half && k < 236; s += 2.2) {
      for (const [x, z] of [[P.x + s, P.z - P.half], [P.x - P.half, P.z + s], [P.x + P.half, P.z + s], [P.x + s, P.z + P.half]]) {
        if (z === P.z + P.half && Math.abs(x - P.x) < 6) continue;
        m4.makeTranslation(x, BANK_Y + wallH + 0.6, z);
        merlons.setMatrixAt(k++, m4);
      }
    }
    merlons.count = k;
    scene.add(merlons);
    // the gate tower and its tiered roof
    const gate = pyatthat(4, 9, red, gold);
    compact(gate, []);
    gate.position.set(P.x, BANK_Y + wallH + 1.5, P.z + P.half);
    scene.add(gate);
    box(brick, 3, wallH + 1.5, 3, P.x - 4.5, BANK_Y + (wallH + 1.5) / 2, P.z + P.half, scene);
    box(brick, 3, wallH + 1.5, 3, P.x + 4.5, BANK_Y + (wallH + 1.5) / 2, P.z + P.half, scene);
    for (const [cx, cz] of [[P.x - P.half, P.z - P.half], [P.x + P.half, P.z - P.half], [P.x - P.half, P.z + P.half], [P.x + P.half, P.z + P.half]]) {
      const t = pyatthat(3, 5, red, gold);
      compact(t, []);
      t.position.set(cx, BANK_Y + wallH + 0.5, cz);
      scene.add(t);
    }
    // central palace hall and its great spire
    const hall = new THREE.Group();
    hall.position.set(P.x, BANK_Y, P.z - 6);
    box(mat('#c8b58a', 0.9), 40, 2, 30, 0, 1, 0, hall);
    box(red, 30, 6, 20, 0, 5, 0, hall);
    const r1 = new THREE.Mesh(roofGeometry(36, 26, 5), red);
    r1.position.y = 8;
    hall.add(r1);
    const spire = pyatthat(7, 16, red, gold);
    spire.position.y = 11;
    hall.add(spire);
    compact(hall, []);
    scene.add(hall);
    reserve(P.x, P.z, (P.half + moatW) * 2 + 6, (P.half + moatW) * 2 + 6);
  }

  // shophouses along every street
  {
    const placed: Rect[] = [];
    const bodies: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const palette = ['#e9dcc0', '#d8c3a5', '#c9d6cf', '#e3cfc0', '#f0e6d0', '#d6c9a4', '#bcc9d6', '#e6d2a8', '#d99a7a', '#9fbf9a'];
    const ok = (rr: Rect) => {
      if (rr.x0 < 64) return false;
      for (const s of special) if (rr.x1 > s.x0 && rr.x0 < s.x1 && rr.z1 > s.z0 && rr.z0 < s.z1) return false;
      for (const p of placed) if (rr.x1 > p.x0 - 0.2 && rr.x0 < p.x1 + 0.2 && rr.z1 > p.z0 - 0.2 && rr.z0 < p.z1 + 0.2) return false;
      for (const s of STREETS) {
        const cx = (rr.x0 + rr.x1) / 2;
        const cz = (rr.z0 + rr.z1) / 2;
        const half = Math.max(rr.x1 - rr.x0, rr.z1 - rr.z0) / 2;
        if (segDistance({ x: cx, z: cz }, s.a, s.b).d < s.w / 2 + 1.4 + half * 0.5) return false;
      }
      return true;
    };
    for (const s of STREETS) {
      const L = dist(s.a, s.b);
      const ux = (s.b.x - s.a.x) / L;
      const uz = (s.b.z - s.a.z) / L;
      for (const side of [-1, 1]) {
        let t = 3;
        while (t < L - 3) {
          const w = 6 + r() * 3;
          const d = 9 + r() * 3;
          const h = 5.5 + Math.floor(r() * 3) * 3;
          const off = s.w / 2 + 1.8 + d / 2;
          const cx = s.a.x + ux * (t + w / 2) + -uz * off * side;
          const cz = s.a.z + uz * (t + w / 2) + ux * off * side;
          const along = Math.abs(ux) > 0.5;
          const rr: Rect = along ? { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 } : { x0: cx - d / 2, x1: cx + d / 2, z0: cz - w / 2, z1: cz + w / 2 };
          if (ok(rr)) {
            placed.push(rr);
            bodies.push(new THREE.Matrix4().compose(new THREE.Vector3(cx, BANK_Y + h / 2, cz), new THREE.Quaternion(), new THREE.Vector3(rr.x1 - rr.x0, h, rr.z1 - rr.z0)));
            colors.push(new THREE.Color(palette[Math.floor(r() * palette.length)]));
            colliders.push({ x0: rr.x0 - 0.2, x1: rr.x1 + 0.2, z0: rr.z0 - 0.2, z1: rr.z1 + 0.2 });
          }
          t += w + 0.4;
        }
      }
    }
    // back blocks fill the town behind the street fronts
    for (let i = 0; i < 160; i++) {
      const cx = 70 + r() * 200;
      const cz = -150 + r() * 240;
      const w = 7 + r() * 5;
      const d = 7 + r() * 5;
      const rr = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 };
      if (!ok(rr)) continue;
      const h = 4 + Math.floor(r() * 3) * 3;
      placed.push(rr);
      bodies.push(new THREE.Matrix4().compose(new THREE.Vector3(cx, BANK_Y + h / 2, cz), new THREE.Quaternion(), new THREE.Vector3(w, h, d)));
      colors.push(new THREE.Color(palette[Math.floor(r() * palette.length)]));
      colliders.push({ x0: rr.x0 - 0.2, x1: rr.x1 + 0.2, z0: rr.z0 - 0.2, z1: rr.z1 + 0.2 });
    }
    const facade = facadeTexture();
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: facade, roughness: 0.9 }), bodies.length);
    const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat('#5b4a3e', 0.85), bodies.length);
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    bodies.forEach((m, i) => {
      body.setMatrixAt(i, m);
      body.setColorAt(i, colors[i]);
      m.decompose(pos, q, sc);
      roofs.setMatrixAt(i, new THREE.Matrix4().compose(pos.clone().setY(BANK_Y + sc.y + 0.15), q, new THREE.Vector3(sc.x + 0.6, 0.3, sc.z + 0.6)));
    });
    for (const m of [body, roofs]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  }

  // -------------------------------------------------------------------
  // Trees: broadleaf and palms, thick on the hills, sparse in town
  {
    const max = 1400;
    const trunkG = new THREE.CylinderGeometry(0.18, 0.3, 1, 6).translate(0, 0.5, 0);
    const crownG = mergeGeometries([
      new THREE.IcosahedronGeometry(1, 1).scale(1.1, 0.85, 1.1).translate(0, 1.15, 0),
      new THREE.IcosahedronGeometry(0.8, 1).translate(0.6, 0.7, 0.3),
      new THREE.IcosahedronGeometry(0.75, 1).translate(-0.55, 0.75, -0.35),
    ])!;
    const frondG = (() => {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 8; i++) {
        const leaf = new THREE.BoxGeometry(0.35, 0.05, 2.6).translate(0, 0, 1.3).rotateX(0.45).rotateY(i / 8 * Math.PI * 2);
        parts.push(leaf);
      }
      return mergeGeometries(parts)!;
    })();
    const trunks = new THREE.InstancedMesh(trunkG, mat('#5a4531', 0.95), max);
    const crowns = new THREE.InstancedMesh(crownG, mat('#ffffff', 0.9), max);
    const palms = new THREE.InstancedMesh(frondG, mat('#5f8a3a', 0.85, { side: THREE.DoubleSide }), 400);
    const palmTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1, 6).translate(0, 0.5, 0), mat('#6d5a44', 0.95), 400);
    let n = 0;
    let np = 0;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const greens = ['#4f7a35', '#5d8a3c', '#3f6a2e', '#6b9442', '#476f33'];
    const bad = (x: number, z: number) => {
      if (Math.abs(x) < RIVER.half + 4) return true;
      for (let i = 1; i < BUS_ROUTE.length; i++) if (segDistance({ x, z }, BUS_ROUTE[i - 1], BUS_ROUTE[i]).d < 7) return true;
      for (const s of STREETS) if (segDistance({ x, z }, s.a, s.b).d < s.w / 2 + 2) return true;
      for (const c of colliders) if (inRect(x, z, c, 1.5)) return true;
      for (const s of special) if (inRect(x, z, s, 1)) return true;
      if (Math.hypot(x - SPOT.cart.x, z - SPOT.cart.z) < 14) return true;
      if (Math.hypot(x - SPOT.busCartPark.x, z - SPOT.busCartPark.z) < 8) return true;
      if (Math.hypot(x - SPOT.villageGhat.x, z) < 9) return true;
      if (x > 60 && x < 280 && z > -255 && z < 105) return r() > 0.12; // town: a few street trees
      if (z > 110 && z < 170 && x > 180 && x < 260) return true; // town paddies
      if (x < -60 && x > -205 && z > -110 && z < 80 && Math.hypot(x + 112, z) > 30) return r() > 0.55; // village gardens
      return false;
    };
    for (let i = 0; i < 6000 && n < max; i++) {
      const x = WORLD.x0 + 10 + r() * (WORLD.x1 - WORLD.x0 - 20);
      const z = WORLD.z0 + 10 + r() * (WORLD.z1 - WORLD.z0 - 20);
      const h = groundHeight(x, z);
      const dense = h > BANK_Y + 2 || z > 140 || x < -200;
      if (!dense && r() > 0.35) continue;
      if (bad(x, z)) continue;
      const palm = !dense && r() < 0.45 && np < 400;
      const s = 0.8 + r() * 0.8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
      if (palm) {
        const th = 7 + r() * 5;
        m4.compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3(1, th, 1));
        palmTrunks.setMatrixAt(np, m4);
        m4.compose(new THREE.Vector3(x, h + th, z), q, new THREE.Vector3(s, s, s));
        palms.setMatrixAt(np, m4);
        np++;
      } else {
        const th = 2.2 + r() * 2.5;
        m4.compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3(s, th, s));
        trunks.setMatrixAt(n, m4);
        m4.compose(new THREE.Vector3(x, h + th - 0.6, z), q, new THREE.Vector3(s * 2.2, s * 2.2, s * 2.2));
        crowns.setMatrixAt(n, m4);
        crowns.setColorAt(n, new THREE.Color(greens[Math.floor(r() * greens.length)]));
        n++;
      }
    }
    trunks.count = crowns.count = n;
    palms.count = palmTrunks.count = np;
    for (const m of [trunks, crowns, palms, palmTrunks]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  }

  // -------------------------------------------------------------------
  // Still crowds: vendors, people at the teashop and the station
  const crowd = (spots: { x: number; z: number; sit?: boolean }[]) => {
    const n = spots.length;
    const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.22, 0.9, 4, 8).translate(0, 0.75, 0), mat('#ffffff', 0.9), n);
    const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 10, 8), mat('#8a5a3a', 0.6), n);
    const shirts = ['#e7dcc4', '#3a5a8a', '#b8463a', '#e0b84a', '#f2f2f2', '#5a7a4a', '#c97aa0'];
    const m4 = new THREE.Matrix4();
    spots.forEach((s, i) => {
      const y = groundHeight(s.x, s.z) - (s.sit ? 0.4 : 0);
      m4.makeTranslation(s.x, y, s.z);
      bodies.setMatrixAt(i, m4);
      bodies.setColorAt(i, new THREE.Color(shirts[i % shirts.length]));
      m4.makeTranslation(s.x, y + 1.62, s.z);
      heads.setMatrixAt(i, m4);
    });
    bodies.castShadow = heads.castShadow = true;
    scene.add(bodies, heads);
  };
  const people: { x: number; z: number; sit?: boolean }[] = [];
  for (let i = 0; i < 18; i++) people.push({ x: 72 + (i % 6) * 3.6 + 0.6, z: (Math.floor(i / 6) === 2 ? 15 : -6 - Math.floor(i / 6) * 4.6) - 1.2 });
  for (let i = 0; i < 6; i++) people.push({ x: SPOT.teaShop.x - 3 + (i % 3) * 3 + 0.7, z: SPOT.teaShop.z - 5 + Math.floor(i / 3) * 1.5, sit: true });
  for (let i = 0; i < 7; i++) people.push({ x: SPOT.busStation.x - 10 + i * 3.2, z: SPOT.busStation.z + 1.5 });
  people.push({ x: -112, z: 6 }, { x: -118, z: 8 }, { x: -140, z: -14 }, { x: -96, z: -30 }, { x: SPOT.brokerage.x - 5, z: SPOT.brokerage.z + 4 }, { x: SPOT.brokerage.x + 4, z: SPOT.brokerage.z + 3.5 });
  people.push({ x: 236, z: -86 }, { x: 241, z: -88 }, { x: 160, z: 7 }, { x: 196, z: 0 });
  crowd(people);

  // -------------------------------------------------------------------
  /** Raised floors: the mill platform and the brokerage front. */
  const platforms = [
    { x0: -113.5, x1: -107.5, z0: -3, z1: 3, y: BANK_Y + 0.5 },
    { x0: SPOT.brokerage.x - 8, x1: SPOT.brokerage.x + 8, z0: SPOT.brokerage.z + 3.8, z1: SPOT.brokerage.z + 7, y: BANK_Y + 0.3 },
  ];
  /** Ground height for walking: jetties are walkable over the water. */
  function surface(x: number, z: number) {
    for (const j of [SPOT.villageJetty, SPOT.cityJetty]) if (x >= j.x0 && x <= j.x1 && Math.abs(z - j.z) < 1.5) return j.y + 0.1;
    for (const p of platforms) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p.y;
    return groundHeight(x, z);
  }

  function walkable(x: number, z: number) {
    if (x < WORLD.x0 + 5 || x > WORLD.x1 - 5 || z < WORLD.z0 + 5 || z > WORLD.z1 - 5) return false;
    const onJetty = [SPOT.villageJetty, SPOT.cityJetty].some((j) => x >= j.x0 && x <= j.x1 + 0.4 && Math.abs(z - j.z) < 1.5);
    if (!onJetty && groundHeight(x, z) < 0.35) return false;
    for (const c of colliders) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return false;
    return true;
  }

  return { waterMaterial, colliders, surface, walkable, materials: { wood, darkWood, bamboo, iron, white, red, gold } };
}

export type TripWorld = ReturnType<typeof createWorld>;
