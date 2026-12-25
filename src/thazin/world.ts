import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addObstacle, homeField, STAIR_FOOT_Y, STAIR_RISE, surfaceAt } from './physics';
import {
  bundX, FENCE, fieldFactor, GATE, groundHeight, groundKind, groundMask, HOUSE, MASK, pathDistance,
  PATH_HALF, STAIRS, WATER_Y, yardDirt,
} from './terrain';
import type { Textures } from './textures';
import { RIVER, riverCenter } from './farm/layout';
import { HomeBuilder } from '../open/homes';
import { Landmarks, wayBoard } from '../open/landmarks';
import { GROUND, NORTH_GATE, PADDY, PAGODA, TEA, THAZIN_HOMES, THAZIN_TREES, WELL } from '../open/thazin';

const UP = new THREE.Vector3(0, 1, 0);

/** Collects static pieces per material and merges them into a few meshes. */
export class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geometry: THREE.BufferGeometry, material: THREE.Material, matrix: THREE.Matrix4) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    g.applyMatrix4(matrix);
    let list = this.parts.get(material);
    if (!list) this.parts.set(material, list = []);
    list.push(g);
  }

  build(parent: THREE.Object3D, castShadow = true) {
    const meshes: THREE.Mesh[] = [];
    for (const [material, list] of this.parts) {
      const merged = mergeGeometries(list);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      meshes.push(mesh);
      list.forEach((g) => g.dispose());
    }
    this.parts.clear();
    return meshes;
  }
}

const matrix = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const vec = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);

/** Box with UVs in metres / tile, so textures keep their real-world size. */
export function boxGeometry(w: number, h: number, d: number, tile = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const faces: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * faces[f][0] / tile, uv.getY(i) * faces[f][1] / tile);
    }
  }
  return g;
}

export function cylinderGeometry(rTop: number, rBottom: number, h: number, tile = 1, sides = 10) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, sides, 1);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const around = Math.max(1, Math.round(Math.PI * 2 * Math.max(rTop, rBottom) / tile));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * h / tile);
  return g;
}

export function addBox(batch: Batch, material: THREE.Material, x: number, y: number, z: number,
  w: number, h: number, d: number, tile = 1, rotation?: THREE.Euler) {
  quat.setFromEuler(rotation ?? euler.set(0, 0, 0));
  matrix.compose(vec.set(x, y, z), quat, one);
  batch.add(boxGeometry(w, h, d, tile), material, matrix);
}

/** Cylinder from a to b (centre line), tapering from rA to rB. */
export function addRod(batch: Batch, material: THREE.Material, a: THREE.Vector3, b: THREE.Vector3,
  rA: number, rB: number, tile = 1, sides = 8) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const length = dir.length();
  quat.setFromUnitVectors(UP, dir.normalize());
  matrix.compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), quat, one);
  batch.add(cylinderGeometry(rB, rA, length, tile, sides), material, matrix);
}

/** Lowest ground under a round footprint, so nothing hovers on slopes. */
export function lowestGround(x: number, z: number, radius: number) {
  let low = groundHeight(x, z);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    low = Math.min(low, groundHeight(x + Math.cos(a) * radius, z + Math.sin(a) * radius));
  }
  return low;
}
export function highestGround(x: number, z: number, radius: number) {
  let high = groundHeight(x, z);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    high = Math.max(high, groundHeight(x + Math.cos(a) * radius, z + Math.sin(a) * radius));
  }
  return high;
}

export function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function textured(texture: { map: THREE.Texture; bump: THREE.Texture }, options: THREE.MeshStandardMaterialParameters & { bumpScale?: number }) {
  return new THREE.MeshStandardMaterial({ map: texture.map, bumpMap: texture.bump, ...options });
}

/** Thin blade clumps (rice, grass) with vertex colours from base to tip. */
export function clumpGeometry(blades: number, height: number, lean: number, base: string, tip: string, seed: number) {
  const r = random(seed);
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const c0 = new THREE.Color(base);
  const c1 = new THREE.Color(tip);
  const segments = 2;
  for (let b = 0; b < blades; b++) {
    const a = b / blades * Math.PI * 2 + r() * 0.8;
    const bend = lean * (0.6 + r() * 0.8);
    const h = height * (0.75 + r() * 0.35);
    const w = 0.012 + r() * 0.008;
    const start = positions.length / 3;
    const ox = (r() - 0.5) * 0.05;
    const oz = (r() - 0.5) * 0.05;
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const cx = ox + Math.cos(a) * bend * t * t * h;
      const cz = oz + Math.sin(a) * bend * t * t * h;
      const width = w * (1 - t * 0.85);
      const px = -Math.sin(a) * width;
      const pz = Math.cos(a) * width;
      positions.push(cx - px, t * h, cz - pz, cx + px, t * h, cz + pz);
      const n = new THREE.Vector3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize();
      normals.push(n.x, n.y, n.z, n.x, n.y, n.z);
      const col = c0.clone().lerp(c1, t);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
    for (let s = 0; s < segments; s++) {
      const i = start + s * 2;
      indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}

export const wind = { value: 0 };
export function swaying(material: THREE.MeshStandardMaterial, strength: number) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = wind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 ip = vec2(0.0);
        #endif
        float sw = sin(uTime * 1.7 + ip.x * 0.31 + ip.y * 0.23) * 0.6 + sin(uTime * 3.1 + ip.x * 0.9) * 0.25;
        transformed.xz += vec2(0.09, 0.05) * sw * ${strength.toFixed(3)} * position.y * position.y;`);
  };
  return material;
}

export interface Spot { position: THREE.Vector3; group: THREE.Group; taken: boolean; }

export function createWorld(tex: Textures, options: { soloSpots?: boolean } = {}) {
  const scene = new THREE.Scene();
  const occluders: THREE.Object3D[] = [];

  // Materials. Wood, woven bamboo, bamboo poles, thatch and dirt each get
  // their own texture, bump and roughness so they separate up close.
  const wood = textured(tex.wood, { roughness: 0.78, bumpScale: 2.2, color: '#d8c3ae' });
  const darkWood = textured(tex.wood, { roughness: 0.85, bumpScale: 2, color: '#8a6b55' });
  const weave = textured(tex.weave, { roughness: 0.7, bumpScale: 3.5, color: '#f0e2c4' });
  const bamboo = textured(tex.bamboo, { roughness: 0.48, bumpScale: 2.5 });
  const thatch = textured(tex.thatch, { roughness: 0.95, bumpScale: 5, color: '#d9d2c4' });
  const stone = textured(tex.stone, { roughness: 0.9, bumpScale: 2.5 });
  const bark = textured(tex.wood, { roughness: 0.92, bumpScale: 4, color: '#8d7e6c' });
  const rattan = new THREE.MeshStandardMaterial({ color: '#4a3520', roughness: 0.8 });
  const clay = textured(tex.dirt, { roughness: 0.75, bumpScale: 1, color: '#d98a5c' });
  const lanternGlow = new THREE.MeshStandardMaterial({ color: '#ffd59a', emissive: '#ffb45a', emissiveIntensity: 0 });

  // Ground: grass and dirt blended by a painted mask, with wet earth near the paddies.
  // The mask is read in the ground's own coordinates, so the village looks the same
  // when chapter 3 moves and turns it to face the river.
  const mask = groundMask();
  const groundGeometry = new THREE.PlaneGeometry(GROUND.x1 - GROUND.x0, GROUND.z1 - GROUND.z0, (GROUND.x1 - GROUND.x0) * 2, (GROUND.z1 - GROUND.z0) * 2);
  groundGeometry.rotateX(-Math.PI / 2);
  groundGeometry.translate((GROUND.x0 + GROUND.x1) / 2, 0, (GROUND.z0 + GROUND.z1) / 2);
  const pos = groundGeometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)));
  groundGeometry.computeVertexNormals();
  const groundMaterial = new THREE.MeshStandardMaterial({ map: tex.grass.map, roughness: 0.96 });
  groundMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.dirtMap = { value: tex.dirt.map };
    shader.uniforms.maskMap = { value: mask };
    shader.uniforms.maskRect = { value: new THREE.Vector4(MASK.x0, MASK.z0, MASK.width, MASK.depth) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundPos = transformed;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundPos;\nuniform sampler2D dirtMap;\nuniform sampler2D maskMap;\nuniform vec4 maskRect;')
      .replace('#include <map_fragment>', `
        vec2 wxz = vGroundPos.xz;
        vec3 grassNear = texture2D(map, wxz * 0.34).rgb;
        vec3 grassFar = texture2D(map, wxz * 0.043 + 0.3).rgb;
        vec3 grassC = grassNear * (0.55 + grassFar * 0.75);
        vec3 dirtC = texture2D(dirtMap, wxz * 0.4).rgb;
        float macro = texture2D(dirtMap, wxz * 0.05).r;
        vec4 groundMask = texture2D(maskMap, (wxz - maskRect.xy) / maskRect.zw);
        float dirtAmount = smoothstep(0.3, 0.7, groundMask.r + (macro - 0.45) * 0.4);
        vec3 groundColor = mix(grassC, dirtC * (0.85 + macro * 0.3), dirtAmount);
        groundColor = mix(groundColor, dirtC * vec3(0.42, 0.37, 0.31), groundMask.g);
        diffuseColor.rgb *= groundColor;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.45, groundMask.g);`);
  };
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.receiveShadow = true;
  scene.add(ground);

  const horizon = new THREE.Mesh(new THREE.PlaneGeometry(940, 1800).rotateX(-Math.PI / 2).translate(RIVER.x + RIVER.half + 2.5 + 470, 0, 0),
    new THREE.MeshStandardMaterial({ color: '#4b5d33', roughness: 1 }));
  horizon.position.y = -0.6;
  horizon.name = 'horizon';
  scene.add(horizon);

  // Paddy water with moving ripples that pick up the sky.
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: '#4a5a52', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.8,
    normalMap: tex.ripples, normalScale: new THREE.Vector2(0.25, 0.25),
  });
  tex.ripples.repeat.set(30, 60);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(PADDY.x1 - 6, PADDY.z1 - PADDY.z0 - 1).rotateX(-Math.PI / 2), waterMaterial);
  water.position.set((PADDY.x1 + 5) / 2, WATER_Y, (PADDY.z0 + PADDY.z1) / 2);
  {
    // ripples keep their size: 60.5 m and 160 m to one repeat of the shared texture
    const uv = water.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (PADDY.x1 - 6) / 60.5, uv.getY(i) * (PADDY.z1 - PADDY.z0 - 1) / 160);
  }
  water.receiveShadow = true;
  scene.add(water);

  // River west of the village: a meandering strip of the same water, with the
  // ripple texture kept at the paddy's scale.
  {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const width = RIVER.half + RIVER.bank;
    const steps = 280;
    for (let i = 0; i <= steps; i++) {
      const z = -700 + i / steps * 1400;
      const c = riverCenter(z);
      for (const x of [c + RIVER.half - RIVER.width - 60, c + width]) {
        positions.push(x, RIVER.water, z);
        uvs.push(x / 60.5, -z / 160);
      }
      if (i < steps) {
        const k = i * 2;
        indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const river = new THREE.Mesh(g, waterMaterial);
    river.receiveShadow = true;
    river.name = 'river';
    scene.add(river);
    // the river bed under the open water, beyond the ground sheet
    const bedMesh = new THREE.Mesh(new THREE.PlaneGeometry(RIVER.width + 80, 1400).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#3a3a2c', roughness: 1 }));
    bedMesh.position.set(RIVER.x - RIVER.width / 2 - 20, RIVER.deep - 0.1, 0);
    bedMesh.name = 'river';
    scene.add(bedMesh);
  }

  // Young rice in rows; dense near the bund, sparser further out.
  const riceMaterial = swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 1);
  function plantRice(x0: number, x1: number, spacing: number, geometry: THREE.BufferGeometry, scaleBase: number, seed: number) {
    const r = random(seed);
    const cells: THREE.Matrix4[] = [];
    for (let x = x0; x < x1; x += spacing) {
      for (let z = -78; z < 78; z += spacing) {
        const px = x + (r() - 0.5) * spacing * 0.25;
        const pz = z + (r() - 0.5) * spacing * 0.25;
        if (fieldFactor(px, pz) < 0.95) continue;
        const g = groundHeight(px, pz);
        if (g > WATER_Y - 0.08) continue;
        const s = scaleBase * (0.85 + r() * 0.3);
        quat.setFromEuler(euler.set(0, r() * Math.PI * 2, 0));
        cells.push(new THREE.Matrix4().compose(new THREE.Vector3(px, g, pz), quat, new THREE.Vector3(s, s, s)));
      }
    }
    const mesh = new THREE.InstancedMesh(geometry, riceMaterial, cells.length);
    cells.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
  plantRice(7, 30, 0.36, clumpGeometry(5, 0.62, 0.35, '#2f5a16', '#8cc43c', 5), 1, 21);
  plantRice(30, 64, 0.7, clumpGeometry(6, 0.62, 0.45, '#335e18', '#86bd3a', 6), 1.35, 22);

  // Reeds and tall grass along both river banks, thick at the water line.
  {
    const r = random(77);
    const cells: THREE.Matrix4[] = [];
    for (let z = -78; z < GROUND.z1 - 4; z += 0.35) {
      for (const side of [1]) {
        if (Math.abs(z - 18) < 2.4 || Math.abs(z + 36) < 3) continue; // keep the bathing steps and the ferry jetty clear
        const c = riverCenter(z);
        const x = c + side * (RIVER.half + 0.9 + r() * 1.6);
        const zz = z + (r() - 0.5) * 0.3;
        if (r() < 0.25) continue;
        const s = 0.8 + r() * 0.9;
        quat.setFromEuler(euler.set(0, r() * Math.PI * 2, 0));
        cells.push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundHeight(x, zz) - 0.05, zz), quat, new THREE.Vector3(s, s, s)));
      }
    }
    const reedMaterial = swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 0.8);
    const reeds = new THREE.InstancedMesh(clumpGeometry(9, 1.25, 0.25, '#3c4f1d', '#a4a258', 13), reedMaterial, cells.length);
    cells.forEach((m, i) => reeds.setMatrixAt(i, m));
    reeds.receiveShadow = true;
    reeds.computeBoundingSphere();
    scene.add(reeds);
  }

  // Grass tufts, denser along the path verge and the bund.
  {
    const r = random(31);
    const cells: THREE.Matrix4[] = [];
    let tries = 0;
    while (cells.length < 8200 && tries++ < 120000) {
      // half round the old village, half through the new quarters
      const old = cells.length < 4200;
      const x = old ? -40 + r() * 50 : -30 + r() * 128;
      const z = old ? -62 + r() * 104 : 44 + r() * 150;
      if (!old && homeField.blocked(x, z, groundHeight(x, z))) continue;
      if (groundKind(x, z) !== 'grass') continue;
      if (x > HOUSE.x0 - 0.6 && x < STAIRS.xFoot + 0.4 && z > HOUSE.z0 - 0.6 && z < HOUSE.z1 + 0.6) continue;
      const verge = Math.min(Math.abs(pathDistance(x, z) - PATH_HALF - 0.3), Math.abs(x - bundX(z) + 0.9));
      if (verge > 1.2 && r() > 0.35) continue;
      const s = 0.6 + r() * 0.8;
      quat.setFromEuler(euler.set(0, r() * Math.PI * 2, 0));
      cells.push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundHeight(x, z) - 0.02, z), quat, new THREE.Vector3(s, s, s)));
    }
    const tuftMaterial = swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 0.6);
    const tufts = new THREE.InstancedMesh(clumpGeometry(7, 0.34, 0.6, '#3d521c', '#9aa64e', 9), tuftMaterial, cells.length);
    cells.forEach((m, i) => tufts.setMatrixAt(i, m));
    tufts.receiveShadow = true;
    tufts.computeBoundingSphere();
    scene.add(tufts);
  }

  // ---------------------------------------------------------------------
  // Stilt house: posts on stone pads, raised teak floor, woven bamboo walls,
  // thatch roof, veranda and stairs down to the yard.
  const house = new Batch();
  const H = HOUSE;
  const postXs = [H.x0, -14.3, H.wallX, H.x1];
  const postZs = [H.z0, -4, H.z1];
  const eave = 4.25;
  for (const x of postXs) {
    for (const z of postZs) {
      const low = lowestGround(x, z, 0.34);
      const high = highestGround(x, z, 0.34);
      const padTop = high + 0.09;
      const padBottom = low - 0.14;
      addRod(house, stone, new THREE.Vector3(x, padBottom, z), new THREE.Vector3(x, padTop, z), 0.36, 0.28, 0.5, 9);
      addRod(house, wood, new THREE.Vector3(x, padTop - 0.02, z), new THREE.Vector3(x, eave, z), 0.12, 0.105, 0.6, 10);
    }
  }
  // Floor beams, joists and boards.
  for (const x of postXs) addBox(house, wood, x, H.floor - 0.21, (H.z0 + H.z1) / 2, 0.16, 0.24, H.z1 - H.z0 + 0.3, 0.7);
  for (let z = H.z0; z <= H.z1 + 0.01; z += 0.875) addBox(house, darkWood, (H.x0 + H.x1) / 2, H.floor - 0.1, z, H.x1 - H.x0 + 0.2, 0.1, 0.09, 0.7);
  addBox(house, wood, (H.x0 + H.x1) / 2, H.floor - 0.03, (H.z0 + H.z1) / 2, H.x1 - H.x0 + 0.25, 0.06, H.z1 - H.z0 + 0.25, 0.9);
  // Walls of woven bamboo inside a timber frame, with window openings.
  const wallBottom = H.floor;
  const wallTop = 3.95;
  const wallMid = (wallBottom + wallTop) / 2;
  const wallHeight = wallTop - wallBottom;
  addBox(house, weave, H.x0 + 0.03, wallMid, (H.z0 + H.z1) / 2, 0.05, wallHeight, H.z1 - H.z0, 1.2);
  const win = { x0: -15.4, x1: -13.6, y0: 2.45, y1: 3.2 };
  for (const z of [H.z0 + 0.03, H.z1 - 0.03]) {
    const segments: [number, number, number, number][] = [
      [H.x0, win.x0, wallBottom, wallTop], [win.x1, H.wallX, wallBottom, wallTop],
      [win.x0, win.x1, wallBottom, win.y0], [win.x0, win.x1, win.y1, wallTop],
    ];
    for (const [x0, x1, y0, y1] of segments) addBox(house, weave, (x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, 0.05, 1.2);
    addBox(house, wood, (win.x0 + win.x1) / 2, win.y0 - 0.03, z, win.x1 - win.x0 + 0.2, 0.07, 0.14, 0.6);
    addBox(house, wood, (win.x0 + win.x1) / 2, win.y1 + 0.03, z, win.x1 - win.x0 + 0.2, 0.07, 0.14, 0.6);
    for (const x of [win.x0, win.x1]) addBox(house, wood, x, (win.y0 + win.y1) / 2, z, 0.07, win.y1 - win.y0, 0.12, 0.6);
    for (let x = win.x0 + 0.3; x < win.x1 - 0.1; x += 0.3) {
      addRod(house, bamboo, new THREE.Vector3(x, win.y0, z), new THREE.Vector3(x, win.y1, z), 0.018, 0.018, 0.35, 6);
    }
  }
  const door = { z0: -4.5, z1: -3.5, top: H.floor + 2.05 };
  for (const [z0, z1] of [[H.z0, door.z0], [door.z1, H.z1]]) {
    addBox(house, weave, H.wallX, wallMid, (z0 + z1) / 2, 0.05, wallHeight, z1 - z0, 1.2);
  }
  addBox(house, weave, H.wallX, (door.top + wallTop) / 2, (door.z0 + door.z1) / 2, 0.05, wallTop - door.top, door.z1 - door.z0, 1.2);
  for (const z of [door.z0, door.z1]) addBox(house, wood, H.wallX, (wallBottom + door.top) / 2, z, 0.12, door.top - wallBottom, 0.1, 0.6);
  addBox(house, wood, H.wallX, door.top + 0.04, (door.z0 + door.z1) / 2, 0.14, 0.08, door.z1 - door.z0 + 0.2, 0.6);
  // Top plates.
  addBox(house, wood, H.x0, wallTop + 0.06, (H.z0 + H.z1) / 2, 0.14, 0.12, H.z1 - H.z0 + 0.2, 0.7);
  addBox(house, wood, H.wallX, wallTop + 0.06, (H.z0 + H.z1) / 2, 0.14, 0.12, H.z1 - H.z0 + 0.2, 0.7);
  addBox(house, wood, H.x1, eave - 0.06, (H.z0 + H.z1) / 2, 0.14, 0.12, H.z1 - H.z0 + 0.2, 0.7);
  for (const z of [H.z0, H.z1]) addBox(house, wood, (H.x0 + H.x1) / 2, wallTop + 0.06, z, H.x1 - H.x0 + 0.2, 0.12, 0.14, 0.7);

  // Veranda railing (bamboo), open where the stairs arrive.
  const railYs = [H.floor + 0.5, H.floor + 0.95];
  const railRuns: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(H.x1, 0, H.z0), new THREE.Vector3(H.x1, 0, STAIRS.z0)],
    [new THREE.Vector3(H.x1, 0, STAIRS.z1), new THREE.Vector3(H.x1, 0, H.z1)],
    [new THREE.Vector3(H.wallX, 0, H.z0), new THREE.Vector3(H.x1, 0, H.z0)],
    [new THREE.Vector3(H.wallX, 0, H.z1), new THREE.Vector3(H.x1, 0, H.z1)],
  ];
  for (const [a, b] of railRuns) {
    for (const y of railYs) addRod(house, bamboo, a.clone().setY(y), b.clone().setY(y), 0.03, 0.03, 0.4, 8);
    const length = a.distanceTo(b);
    for (let t = 0.12; t < length - 0.05; t += 0.22) {
      const p = a.clone().lerp(b, t / length);
      addRod(house, bamboo, p.clone().setY(H.floor), p.clone().setY(H.floor + 0.95), 0.017, 0.017, 0.35, 6);
    }
  }

  // Thatch roof: ridge along z, slopes facing the path and the back yard.
  const ridgeX = (H.x0 + H.x1) / 2;
  const ridgeY = 6.1;
  const overhang = 0.95;
  const run = (H.x1 - H.x0) / 2 + overhang;
  const fall = ridgeY - eave + 0.1;
  const slope = Math.atan2(fall, run);
  const slopeLength = Math.hypot(run, fall) + 0.15;
  const roofDepth = H.z1 - H.z0 + overhang * 2;
  for (const side of [-1, 1]) {
    addBox(house, thatch, ridgeX + side * run / 2, (ridgeY + eave) / 2 + 0.02, (H.z0 + H.z1) / 2,
      slopeLength, 0.24, roofDepth, 2.2, new THREE.Euler(0, 0, -side * slope));
    addBox(house, darkWood, ridgeX + side * (run - 0.02), eave - 0.08, (H.z0 + H.z1) / 2, 0.06, 0.16, roofDepth, 0.7,
      new THREE.Euler(0, 0, -side * slope));
  }
  addRod(house, thatch, new THREE.Vector3(ridgeX, ridgeY + 0.08, H.z0 - overhang - 0.05),
    new THREE.Vector3(ridgeX, ridgeY + 0.08, H.z1 + overhang + 0.05), 0.16, 0.16, 1.3, 10);
  // Gable triangles of woven bamboo.
  const gableShape = new THREE.Shape()
    .moveTo(H.x0 - ridgeX, 0).lineTo(H.x1 - ridgeX, 0).lineTo(0, ridgeY - wallTop - 0.15).closePath();
  const gable = new THREE.ExtrudeGeometry(gableShape, { depth: 0.04, bevelEnabled: false });
  const gableUv = gable.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < gableUv.count; i++) gableUv.setXY(i, gableUv.getX(i) / 1.2, gableUv.getY(i) / 1.2);
  for (const z of [H.z0 + 0.03, H.z1 - 0.07]) {
    matrix.compose(vec.set(ridgeX, wallTop + 0.12, z), quat.identity(), one);
    house.add(gable, weave, matrix);
  }

  // Stairs: stringers on a stone footing, treads every rise, bamboo handrails.
  const S = STAIRS;
  const runLength = S.xFoot - S.xTop;
  const tread = runLength / S.steps;
  const footStoneTop = STAIR_FOOT_Y + 0.05;
  addBox(house, stone, S.xFoot - 0.05, STAIR_FOOT_Y - 0.06, (S.z0 + S.z1) / 2, 0.75, 0.24, S.z1 - S.z0 + 0.35, 0.6);
  for (const z of [S.z0 - 0.04, S.z1 + 0.04]) {
    const a = new THREE.Vector3(S.xFoot, footStoneTop, z);
    const b = new THREE.Vector3(S.xTop, H.floor - 0.05, z);
    const length = a.distanceTo(b) + 0.2;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    addBox(house, wood, (a.x + b.x) / 2, (a.y + b.y) / 2 - 0.05, z, length, 0.2, 0.07, 0.8, new THREE.Euler(0, 0, angle));
  }
  for (let k = 1; k < S.steps; k++) {
    const top = STAIR_FOOT_Y + k * STAIR_RISE;
    const xCenter = S.xFoot - (k + 0.5) * tread;
    addBox(house, wood, xCenter, top - 0.025, (S.z0 + S.z1) / 2, tread + 0.04, 0.05, S.z1 - S.z0 + 0.06, 0.8);
  }
  for (const z of [S.z0 - 0.1, S.z1 + 0.1]) {
    const footPost = new THREE.Vector3(S.xFoot - 0.1, lowestGround(S.xFoot - 0.1, z, 0.06) - 0.2, z);
    addRod(house, bamboo, footPost, footPost.clone().setY(STAIR_FOOT_Y + 1.05), 0.035, 0.035, 0.4, 8);
    addRod(house, bamboo, new THREE.Vector3(S.xFoot - 0.1, STAIR_FOOT_Y + 0.95, z),
      new THREE.Vector3(S.xTop, H.floor + 0.95, z), 0.028, 0.028, 0.4, 8);
  }

  // Domestic details: drinking-water pots on a stand, a floor mat, firewood.
  addBox(house, darkWood, H.x1 - 0.55, H.floor + 0.35, H.z0 + 0.6, 0.9, 0.06, 0.45, 0.6);
  for (const [dx, dz] of [[-0.2, 0], [0.22, 0]]) {
    for (const leg of [-0.35, 0.35]) addBox(house, darkWood, H.x1 - 0.55 + leg, H.floor + 0.16, H.z0 + 0.6, 0.05, 0.32, 0.4, 0.6);
    const g = new THREE.SphereGeometry(0.2, 14, 10);
    g.scale(1, 1.05, 1);
    matrix.compose(vec.set(H.x1 - 0.55 + dx, H.floor + 0.58, H.z0 + 0.6 + dz), quat.identity(), one);
    house.add(g, clay, matrix);
  }
  addBox(house, weave, -14, H.floor + 0.012, -4, 2.4, 0.02, 1.6, 0.4);
  for (let i = 0; i < 9; i++) {
    const y = groundHeight(-15.5, -6.6) + 0.08 + Math.floor(i / 3) * 0.13;
    const z = -6.6 + (i % 3) * 0.14;
    addRod(house, bark, new THREE.Vector3(-16.4, y, z), new THREE.Vector3(-14.8, y, z), 0.065, 0.06, 0.5, 7);
  }
  const houseMeshes = house.build(scene);
  occluders.push(...houseMeshes);

  // Lanterns: one on the veranda, one inside.
  const lanterns: { light: THREE.PointLight; base: number }[] = [];
  for (const [x, y, z, base] of [[H.x1 - 0.5, 3.55, -2.1, 6], [-14.2, 3.35, -4, 4]] as const) {
    const light = new THREE.PointLight('#ffb35c', 0, 11, 2);
    light.position.set(x, y - 0.12, z);
    scene.add(light);
    lanterns.push({ light, base });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.22, 10), lanternGlow);
    body.position.set(x, y - 0.12, z);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 4), rattan);
    cord.position.set(x, y + 0.2, z);
    scene.add(body, cord);
  }

  // Walking limits for the house.
  addObstacle(H.x0, H.z0, H.x1, H.z1, { maxY: 1.0, pad: 0.3 });
  addObstacle(H.x0, H.z0, H.x0, H.z1, { minY: 1.0 });
  addObstacle(H.x0, H.z0, H.x1, H.z0, { minY: 1.0 });
  addObstacle(H.x0, H.z1, H.x1, H.z1, { minY: 1.0 });
  addObstacle(H.wallX, H.z0, H.wallX, door.z0, { minY: 1.0, pad: 0.22 });
  addObstacle(H.wallX, door.z1, H.wallX, H.z1, { minY: 1.0, pad: 0.22 });
  addObstacle(H.x1, H.z0, H.x1, S.z0 - 0.02, { minY: 1.0, pad: 0.22 });
  addObstacle(H.x1, S.z1 + 0.02, H.x1, H.z1, { minY: 1.0, pad: 0.22 });
  addObstacle(S.xTop + 0.05, S.z0 - 0.12, S.xFoot, S.z0 - 0.1, { minY: 0.35, pad: 0.16 });
  addObstacle(S.xTop + 0.05, S.z1 + 0.1, S.xFoot, S.z1 + 0.12, { minY: 0.35, pad: 0.16 });
  addObstacle(H.x1 - 1, H.z0, H.x1 - 0.1, H.z0 + 0.85, { minY: 1.0, pad: 0.15 });
  addObstacle(-16.4, -6.75, -14.8, -6.3, { maxY: 1.0, pad: 0.2 });

  // ---------------------------------------------------------------------
  // Bamboo fence: posts sunk into the ground, three lashed rails.
  const fence = new Batch();
  const fencePosts: THREE.Vector3[][] = [];
  function fenceRun(points: [number, number][]) {
    const run: THREE.Vector3[] = [];
    for (const [x, z] of points) {
      const low = lowestGround(x, z, 0.06);
      run.push(new THREE.Vector3(x, low, z));
    }
    fencePosts.push(run);
  }
  function line(x0: number, z0: number, x1: number, z1: number, spacing = 1.8) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const count = Math.max(1, Math.round(length / spacing));
    return Array.from({ length: count + 1 }, (_, i) => [x0 + (x1 - x0) * i / count, z0 + (z1 - z0) * i / count] as [number, number]);
  }
  fenceRun(line(FENCE.x, FENCE.z1, FENCE.x, GATE.z1 + 0.07));
  fenceRun(line(FENCE.x, GATE.z0 - 0.07, FENCE.x, FENCE.z0));
  fenceRun(line(FENCE.x, FENCE.z1, FENCE.westX, FENCE.z1));
  fenceRun(line(FENCE.x, FENCE.z0, FENCE.westX, FENCE.z0));
  const r = random(41);
  for (const run of fencePosts) {
    run.forEach((p, i) => {
      const gate = run[0].x === FENCE.x && run[run.length - 1].x === FENCE.x && Math.abs(p.z - (GATE.z0 + GATE.z1) / 2) < 1;
      const radius = gate ? 0.065 : 0.045 + r() * 0.012;
      const top = groundHeight(p.x, p.z) + (gate ? 1.38 : 1.12 + r() * 0.1);
      addRod(fence, bamboo, p.clone().setY(p.y - 0.32), p.clone().setY(top), radius, radius * 0.92, 0.38, 8);
      // cut top of the pole
      addRod(fence, rattan, p.clone().setY(top - 0.005), p.clone().setY(top + 0.005), radius * 0.85, radius * 0.85, 1, 8);
      if (i === 0) return;
      const q = run[i - 1];
      for (const h of [0.32, 0.66, 1.0]) {
        const a = q.clone().setY(groundHeight(q.x, q.z) + h);
        const b = p.clone().setY(groundHeight(p.x, p.z) + h);
        const sideways = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(0.07);
        addRod(fence, bamboo, a.clone().add(sideways), b.clone().add(sideways), 0.028, 0.026, 0.42, 7);
        for (const end of [a, b]) {
          const knot = end.clone().add(sideways.clone().multiplyScalar(0.5));
          addRod(fence, rattan, knot.clone().setY(knot.y - 0.035), knot.clone().setY(knot.y + 0.035), 0.056, 0.056, 1, 8);
        }
      }
    });
    const a = run[0];
    const b = run[run.length - 1];
    addObstacle(a.x, a.z, b.x, b.z, { pad: 0.24 });
  }
  fence.build(scene);

  // Bamboo gate on a hinge post; opens into the yard.
  const gatePivot = new THREE.Group();
  const hingeGround = groundHeight(FENCE.x, GATE.z0);
  gatePivot.position.set(FENCE.x, hingeGround, GATE.z0);
  scene.add(gatePivot);
  {
    const leaf = new Batch();
    const width = GATE.z1 - GATE.z0 - 0.04;
    let clearance = 0;
    for (let t = 0; t <= 1; t += 0.1) clearance = Math.max(clearance, groundHeight(FENCE.x, GATE.z0 + t * width) - hingeGround);
    const bottom = clearance + 0.06;
    for (const z of [0.05, width - 0.03]) {
      addRod(leaf, bamboo, new THREE.Vector3(0, bottom, z), new THREE.Vector3(0, bottom + 1.08, z), 0.04, 0.038, 0.38, 8);
    }
    for (const y of [0.1, 0.42, 0.74, 1.02]) {
      addRod(leaf, bamboo, new THREE.Vector3(0.05, bottom + y, 0), new THREE.Vector3(0.05, bottom + y, width), 0.026, 0.026, 0.42, 7);
    }
    addRod(leaf, bamboo, new THREE.Vector3(-0.03, bottom + 0.12, 0.08), new THREE.Vector3(-0.03, bottom + 1.0, width - 0.08), 0.022, 0.022, 0.42, 6);
    for (let z = 0.25; z < width - 0.1; z += 0.2) {
      addRod(leaf, bamboo, new THREE.Vector3(0.09, bottom + 0.1, z), new THREE.Vector3(0.09, bottom + 1.02, z), 0.016, 0.016, 0.35, 6);
    }
    addRod(leaf, rattan, new THREE.Vector3(0, bottom + 0.95, width - 0.02), new THREE.Vector3(0, bottom + 0.95, width + 0.1), 0.02, 0.02, 1, 6);
    leaf.build(gatePivot);
  }
  addObstacle(FENCE.x, GATE.z0, FENCE.x, GATE.z1, { id: 'gate', pad: 0.24 });

  // ---------------------------------------------------------------------
  // Trees. Trunks start below the lowest ground under them and roots run
  // down into the soil, so none of them float on the slope.
  const trees = new Batch();
  const canopyMaterial = new THREE.MeshStandardMaterial({
    map: tex.leaves, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, color: '#e6efcf',
  });
  const canopyCore = new THREE.MeshStandardMaterial({ color: '#3b5427', roughness: 0.95 });
  const canopyParts: THREE.BufferGeometry[] = [];
  function broadleaf(x: number, z: number, s: number, seed: number) {
    const tr = random(seed);
    const base = lowestGround(x, z, 0.45 * s);
    const crown = new THREE.Vector3(x + (tr() - 0.5) * 0.4, base + 3.3 * s, z + (tr() - 0.5) * 0.4);
    addRod(trees, bark, new THREE.Vector3(x, base - 0.3, z), crown, 0.34 * s, 0.2 * s, 0.9, 12);
    const roots = 6;
    for (let i = 0; i < roots; i++) {
      const a = i / roots * Math.PI * 2 + tr() * 0.6;
      const length = (1 + tr() * 0.9) * s;
      const start = new THREE.Vector3(x + Math.cos(a) * 0.22 * s, base + 0.42 * s, z + Math.sin(a) * 0.22 * s);
      const mx = x + Math.cos(a) * length * 0.45;
      const mz = z + Math.sin(a) * length * 0.45;
      const mid = new THREE.Vector3(mx, groundHeight(mx, mz) + 0.05 * s, mz);
      const ex = x + Math.cos(a) * length;
      const ez = z + Math.sin(a) * length;
      const end = new THREE.Vector3(ex, groundHeight(ex, ez) - 0.09, ez);
      addRod(trees, bark, start, mid, 0.15 * s, 0.09 * s, 0.9, 7);
      addRod(trees, bark, mid, end, 0.09 * s, 0.025, 0.9, 6);
      const joint = new THREE.SphereGeometry(0.09 * s, 7, 5);
      matrix.compose(mid, quat.identity(), one);
      trees.add(joint, bark, matrix);
    }
    for (let i = 0; i < 4; i++) {
      const a = tr() * Math.PI * 2;
      const tip = crown.clone().add(new THREE.Vector3(Math.cos(a) * 1.4 * s, (0.5 + tr() * 0.8) * s, Math.sin(a) * 1.4 * s));
      addRod(trees, bark, crown.clone().setY(crown.y - 0.6 * s), tip, 0.13 * s, 0.05 * s, 0.9, 6);
    }
    const center = crown.clone().setY(crown.y + 1.0 * s);
    const core = new THREE.IcosahedronGeometry(1.15 * s, 1);
    core.scale(1, 0.8, 1);
    matrix.compose(center, quat.identity(), one);
    trees.add(core, canopyCore, matrix);
    for (let i = 0; i < 46; i++) {
      const u = tr() * Math.PI * 2;
      const v = Math.acos(tr() * 1.6 - 0.8);
      const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * 2.1 * s, Math.cos(v) * 1.25 * s, Math.sin(v) * Math.sin(u) * 2.1 * s);
      const card = new THREE.PlaneGeometry(1.7 * s, 1.7 * s);
      card.rotateX(tr() * Math.PI);
      card.rotateY(tr() * Math.PI * 2);
      card.translate(p.x + center.x, p.y + center.y, p.z + center.z);
      const n = card.attributes.normal as THREE.BufferAttribute;
      const cp = card.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < n.count; k++) {
        vec.set(cp.getX(k) - center.x, (cp.getY(k) - center.y) * 1.4, cp.getZ(k) - center.z).normalize();
        n.setXYZ(k, vec.x, vec.y, vec.z);
      }
      canopyParts.push(card);
    }
    addObstacle(x - 0.3 * s, z - 0.3 * s, x + 0.3 * s, z + 0.3 * s, { pad: 0.2 });
  }

  const palmTrunk = new THREE.MeshStandardMaterial({
    map: tex.bamboo.map.clone(), bumpMap: tex.bamboo.bump.clone(), bumpScale: 5, color: '#9a8a74', roughness: 0.9,
  });
  for (const t of [palmTrunk.map!, palmTrunk.bumpMap!]) {
    t.center.set(0.5, 0.5);
    t.rotation = Math.PI / 2;
    t.repeat.set(1, 30);
  }
  const frondMaterial = new THREE.MeshStandardMaterial({
    map: tex.frond, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75, color: '#e2ecc8',
  });
  const crownGeometry = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const fr = random(55);
    for (let i = 0; i < 13; i++) {
      const length = 3.1 + fr() * 0.7;
      const g = new THREE.PlaneGeometry(length, 0.9, 12, 2);
      g.translate(length / 2, 0, 0);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position as THREE.BufferAttribute;
      const droop = 0.12 + fr() * 0.08;
      const rise = 0.55 - (i % 3) * 0.18;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k);
        p.setY(k, x * rise - x * x * droop - Math.abs(p.getZ(k)) * 0.35);
      }
      g.rotateY(i / 13 * Math.PI * 2 + fr() * 0.3);
      g.computeVertexNormals();
      parts.push(g);
    }
    return mergeGeometries(parts)!;
  })();
  function palm(x: number, z: number, height: number, seed: number) {
    const pr = random(seed);
    const base = lowestGround(x, z, 0.32);
    const lean = new THREE.Vector3(pr() - 0.5, 0, pr() - 0.5).normalize().multiplyScalar(0.6 + pr() * 1.1);
    const points = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3(
      x + lean.x * t * t, base - 0.2 + t * height, z + lean.z * t * t));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 14, 0.15, 8, false);
    matrix.identity();
    trees.add(tube, palmTrunk, matrix);
    addRod(trees, palmTrunk, new THREE.Vector3(x, base - 0.25, z), new THREE.Vector3(x, base + 0.45, z), 0.36, 0.17, 0.4, 10);
    const top = points[3];
    matrix.compose(top, quat.setFromEuler(euler.set(0, pr() * Math.PI * 2, 0)), one);
    trees.add(crownGeometry, frondMaterial, matrix);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.SphereGeometry(0.11, 8, 6);
      const a = i * 1.7;
      matrix.compose(vec.set(top.x + Math.cos(a) * 0.16, top.y - 0.15, top.z + Math.sin(a) * 0.16), quat.identity(), one);
      trees.add(g, darkWood, matrix);
    }
    addObstacle(x - 0.2, z - 0.2, x + 0.2, z + 0.2, { pad: 0.2 });
  }

  broadleaf(3.4, 5, 1.05, 3);
  broadleaf(-9, 8.5, 1.2, 4);
  broadleaf(-22, 2, 1.3, 5);
  broadleaf(3.3, -17, 0.95, 6);
  broadleaf(-11.5, -16, 1.15, 7);
  broadleaf(-25, -26, 1.4, 8);
  broadleaf(-7.5, 30, 1.3, 9);
  palm(4.4, 18, 7.4, 11);
  palm(4.7, 27.5, 8.6, 12);
  palm(-19.5, -10, 8.2, 13);
  palm(-7.8, -11.5, 6.8, 14);
  palm(-19, 6, 7.6, 15);
  palm(4.6, -29, 7.9, 16);
  palm(-8, 20, 8.8, 17);
  for (const [x, z, h] of [[33, -33, 9], [44, 12, 8], [58, -9, 9.5], [71, 24, 8.5], [52, -40, 9], [84, 2, 10], [85, -18, 9]] as const) {
    if (!homeField.blocked(x, z, groundHeight(x, z))) palm(x, z, h, Math.round(x * 7 + z));
  }
  THAZIN_TREES.forEach((t, i) => { if (t.palm) palm(t.x, t.z, 6 + t.s * 2.2, 200 + i); else broadleaf(t.x, t.z, t.s, 200 + i); });
  trees.build(scene);
  const canopy = new THREE.Mesh(mergeGeometries(canopyParts)!, canopyMaterial);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  scene.add(canopy);

  // The wider village: houses to walk into, the pagoda green, a well, a tea stall and boards.
  new HomeBuilder(tex).place(scene, THAZIN_HOMES, groundHeight);
  const marks = new Landmarks(tex);
  marks.pagoda(scene, PAGODA.x, groundHeight(PAGODA.x, PAGODA.z), PAGODA.z, Math.PI);
  marks.well(scene, WELL.x, groundHeight(WELL.x, WELL.z), WELL.z);
  marks.tea(scene, TEA.x, groundHeight(TEA.x, TEA.z), TEA.z, TEA.r);
  wayBoard(scene, 'ကားလမ်းမကြီးသို့ ↑', 'To the main road · all villages', NORTH_GATE.x + 3.4, groundHeight(NORTH_GATE.x + 3.4, NORTH_GATE.z), NORTH_GATE.z, 0);
  wayBoard(scene, 'တောင်ပိုင်း ↓', 'South quarter · pagoda and tea', 5.9, groundHeight(5.9, 45), 45, 0, 2.2);
  const hillMaterial = new THREE.MeshStandardMaterial({ color: '#34492d', roughness: 1, flatShading: false });
  const hr = random(61);
  for (let i = 0; i < 14; i++) {
    const a = -1.3 + i / 13 * 2.6 + (hr() - 0.5) * 0.15;
    const d = 300 + hr() * 140;
    const g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const n = 1 + (Math.sin(p.getX(k) * 5 + i) * Math.cos(p.getZ(k) * 4 + i * 2)) * 0.08;
      p.setXYZ(k, p.getX(k) * n, Math.max(0, p.getY(k)) * n, p.getZ(k) * n);
    }
    g.computeVertexNormals();
    const hill = new THREE.Mesh(g, hillMaterial);
    hill.position.set(Math.cos(a) * d, -2, Math.sin(a) * d);
    hill.scale.set(70 + hr() * 70, 22 + hr() * 30, 60 + hr() * 60);
    hill.name = 'farHill';
    scene.add(hill);
  }

  // ---------------------------------------------------------------------
  // Solo match spots: ten small oil lamps along the slice.
  const spotMaterial = new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ff9d3c', emissiveIntensity: 1.6 });
  const ringMaterial = new THREE.MeshBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0.55, depthWrite: false });
  const spotPlaces: [number, number, number][] = [
    [1.4, 14, 0], [2.4, 3.2, 0], [-4.3, -1.6, 0], [-6.9, -2.7, 0], [-10.6, -6.4, 2],
    [-14.5, -2.4, 2], [bundX(-8), -8, 0], [bundX(-23), -23, 0], [3.6, 16.6, 0], [-0.6, -31, 0],
  ];
  const spots: Spot[] = (options.soloSpots === false ? [] : spotPlaces).map(([x, z, y]) => {
    const h = surfaceAt(x, z, y).h;
    const group = new THREE.Group();
    group.position.set(x, h, z);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.06, 12), clay);
    dish.position.y = 0.03;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 8), spotMaterial);
    flame.position.y = 0.11;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.48, 32).rotateX(-Math.PI / 2), ringMaterial);
    ring.position.y = 0.03;
    group.add(dish, flame, ring);
    scene.add(group);
    return { position: group.position.clone(), group, taken: false };
  });

  void yardDirt;
  return {
    scene, occluders, gatePivot, lanterns, lanternGlow, waterMaterial, spots, ground,
    materials: { wood, darkWood, weave, bamboo, thatch, stone, bark, rattan, clay },
  };
}
export type World = ReturnType<typeof createWorld>;
