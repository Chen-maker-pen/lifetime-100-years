import * as THREE from 'three';
import { mark } from '../sky/bare';
import { leafy } from '../sky/foliage';
import { lawnVersion } from '../thazin/lawn';
import { BED_Y, bundX, dryBeds, groundHeight, smooth } from '../thazin/terrain';
import { clumpGeometry, random, swaying } from '../thazin/world';
import { signBoard } from '../trip/world';
import type { T2 } from '../living/missions';
import { CROP_IDS, CROPS, type CropId } from './crops';
import { plant } from './plants';
import { soilOf, type Soil } from './wits';
import type { FarmState, Row, Stage } from './state';
import { PIECES, ROWS } from './state';

// The land that can be bought: the seven paddy bays along the village path.
// A bay that is bought is drained and filled, its rice goes with the old
// owner, and it is worked in six rows from the path to the far bund.
// Everything here is in the farm's metres and hangs in the farmyard's group.

export interface Plot { id: number; name: T2; price: number; x0: number; x1: number; z0: number; z1: number; z: number; }

const NAMES: [number, T2, number][] = [
  // z of its middle, name, kyat; nearest the front gate first
  [-4, ['အိမ်ရှေ့ကွက်', 'The plot by the gate'], 45_000],
  [12, ['မန်ကျည်းပင်ကွက်', 'Tamarind plot'], 90_000],
  [-20, ['ထန်းပင်ကွက်', 'Toddy palm plot'], 140_000],
  [28, ['တောင်ဘက်ကွက်', 'South plot'], 200_000],
  [-36, ['ဈေးရှေ့ကွက်', 'The plot across from the market'], 280_000],
  [44, ['ဘုရားလမ်းကွက်', 'Pagoda road plot'], 380_000],
  [-52, ['ရွာထိပ်ကွက်', 'The plot at the head of the village'], 500_000],
];
export const PLOTS: Plot[] = NAMES.map(([z, name, price], id) => ({ id, name, price, x0: 7.35, x1: 23.25, z0: z - 7.55, z1: z + 7.55, z }));

/** Where work starts and stops along a row. */
export const ROW_X = [8.7, 22] as const;
export const rowZ = (p: Plot, i: number) => p.z + (i - (ROWS - 1) / 2) * 2.4;
/** Where the owner's board stands, by the path. */
export const signAt = (p: Plot) => ({ x: bundX(p.z) - 1.25, z: p.z });

export const growth = (row: Row, now: number) => (row.s === 'growing' && row.crop ? Math.min(1, Math.max(0, (now - row.at!) / CROPS[row.crop].grow)) : 0);
export const ripe = (row: Row, now: number) => growth(row, now) >= 1;
/** Weeds come up with the crop; pulling them is worth a quarter more. */
export const weedy = (row: Row, now: number) => { const g = growth(row, now); return g > 0.25 && g < 1 && !row.weeded && row.crop !== 'rice'; };
/** Close enough to do along with the rest. */
export const weedable = (row: Row, now: number) => { const g = growth(row, now); return g > 0.05 && g < 1 && !row.weeded && row.crop !== 'rice'; };

/** A row being worked: this side of `x` it is already `to`. */
export interface Front { plot: number; row: number; x: number; dir: number; to: Stage | 'weeded'; crop?: CropId; }

/** What a piece of ground worked by hand has come to (src/dreams/field.ts). */
export const RAW = 0, TILLED = 1, PLANTED = 2, CUT = 3;
/** A plot worked by hand, wherever the player happens to go over it, and not in whole rows. */
export interface Patch {
  plot: number;
  /** Its first corner, how many pieces each way, and how wide one is. */
  x0: number; z0: number; nx: number; nz: number; size: number;
  s: Uint8Array;
  /** 0 just planted, 1 ripe. */
  g: Float32Array;
  /** Water standing on it, 0 to 1. */
  wet: number;
}

const EARTH: Record<Stage | 'wet', THREE.Color> = {
  raw: new THREE.Color('#b59a6e'), ploughed: new THREE.Color('#8d6546'), sown: new THREE.Color('#916a4a'), growing: new THREE.Color('#855b3e'), wet: new THREE.Color('#6b452d'),
};
/** Clay is redder, sand paler. */
const KIND: Record<Soil, THREE.Color> = { clay: new THREE.Color(1.2, 1.06, 0.94), sand: new THREE.Color(1.22, 1.17, 1.02), loam: new THREE.Color(1, 1, 1) };
/** Which piece of a row this is in, and the middle of one. */
export const pieceAt = (x: number) => Math.floor((x - ROW_X[0]) / (ROW_X[1] - ROW_X[0]) * PIECES);
export const pieceX = (i: number) => ROW_X[0] + (i + 0.5) * (ROW_X[1] - ROW_X[0]) / PIECES;
/** Whether the hands have already been over this place in the row. */
const handled = (row: Row, x: number) => !!row.part && !!(row.part.on & 1 << Math.max(0, Math.min(PIECES - 1, pieceAt(x))));
const COLS = 44;
const DEEP = 120;

export function createLand(yard: THREE.Group, s: FarmState, now: () => number) {
  const group = new THREE.Group();
  yard.add(group);
  const fronts = new Set<Front>();
  let patch: Patch | null = null;

  // -----------------------------------------------------------------------
  // Earth
  const base = `${(import.meta.env.BASE_URL ?? '/').replace(/\/?$/, '/')}textures/ground/earth.webp`;
  const map = new THREE.TextureLoader().load(base);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  // how white the snow may lie is the fourth part of each point's colour: what has been turned over stays brown
  const earth = mark(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.96 }), 'SNOW_WORKED');
  const soils = new Map<number, THREE.Mesh>();

  function soil(p: Plot) {
    const w = p.x1 - p.x0, d = p.z1 - p.z0;
    const g = new THREE.PlaneGeometry(w, d, COLS, DEEP).rotateX(-Math.PI / 2).translate((p.x0 + p.x1) / 2, 0, p.z);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2.4, uv.getY(i) * d / 2.4);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(uv.count * 4), 4));
    const m = new THREE.Mesh(g, earth);
    m.receiveShadow = true;
    group.add(m);
    soils.set(p.id, m);
    shape(p);
  }

  /** How far the ground is broken at this point of the patch, 0 to 1, soft at its edges. */
  function broken(q: Patch, x: number, z: number) {
    const u = (x - q.x0) / q.size - 0.5, v = (z - q.z0) / q.size - 0.5;
    const i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k;
    const at = (ix: number, iz: number) => (ix < 0 || iz < 0 || ix >= q.nx || iz >= q.nz || q.s[iz * q.nx + ix] === RAW ? 0 : 1);
    return at(i, k) * (1 - a) * (1 - b) + at(i + 1, k) * a * (1 - b) + at(i, k + 1) * (1 - a) * b + at(i + 1, k + 1) * a * b;
  }

  const tint = new THREE.Color(), soaked = new THREE.Color();
  /** Lays the furrows and colours of one plot as its rows now are. */
  function shape(p: Plot) {
    const mesh = soils.get(p.id);
    const rows = s.land[p.id];
    if (!mesh || !rows) return;
    const at = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const col = mesh.geometry.attributes.color as THREE.BufferAttribute;
    const t = now();
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), z = at.getZ(i);
      const k = Math.round((z - p.z) / 2.4 + (ROWS - 1) / 2);
      const off = Math.abs(z - rowZ(p, k));
      const edge = Math.min(x - p.x0, p.x1 - x, z - p.z0, p.z1 - z);
      let y = BED_Y + Math.sin(x * 2.3 + z * 1.1) * 0.012 + Math.sin(z * 3.7 - x) * 0.008;
      tint.copy(EARTH.raw);
      let white = 1;
      const row = rows[k];
      if (patch?.plot === p.id) {
        const in01 = smooth(0.25, 0.75, broken(patch, x, z));
        y += in01 * (0.05 + 0.055 * Math.cos((z - p.z) / 0.6 * Math.PI * 2) + Math.sin(x * 9 + z * 4) * 0.014);
        tint.lerp(soaked.copy(EARTH.growing).lerp(EARTH.wet, Math.min(1, patch.wet * 1.6)).multiplyScalar(0.86 + 0.16 * Math.cos((z - p.z) / 0.6 * Math.PI * 2)), in01);
        white = 1 - in01;
        if (patch.wet > 0.05) tint.lerp(EARTH.wet, patch.wet * 0.35);
      } else if (row && off < 1.05 && x > ROW_X[0] - 0.6 && x < ROW_X[1] + 0.7) {
        let stage: Stage = row.s;
        for (const f of fronts) if (f.plot === p.id && f.row === k && f.to !== 'weeded' && (x - f.x) * f.dir < 0) stage = f.to;
        if (row.part && row.part.to !== 'weeded' && handled(row, x)) stage = row.part.to;
        if (stage !== 'raw') {
          const in01 = smooth(1.05, 0.85, off);
          y += in01 * (0.05 + 0.055 * Math.cos((z - rowZ(p, k)) / 0.6 * Math.PI * 2)) + Math.sin(x * 9 + z * 4) * 0.012 * in01;
          const wet = stage === 'growing' && t - (row.at ?? t) < 60 ? 'wet' : stage;
          tint.lerp(EARTH[wet], in01);
          white = 1 - 0.96 * in01;
        } else if (row.was) white = 1 - 0.65 * smooth(1.05, 0.7, off); // trodden at the harvest
      }
      tint.multiply(KIND[soilOf(p.id)]).multiplyScalar(0.92 + 0.1 * Math.sin(x * 1.3 + z * 0.8) * Math.sin(z * 1.9));
      at.setY(i, THREE.MathUtils.lerp(-0.42, y, smooth(0, 0.4, edge)));
      col.setXYZW(i, tint.r, tint.g, tint.b, white);
    }
    at.needsUpdate = col.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }

  // -----------------------------------------------------------------------
  // Crops
  /** Only a dusting of snow, so that what grows can be told apart in winter. */
  const dusted = (m: THREE.MeshStandardMaterial) => mark(m, 'SNOW_THIN', '0.25');
  const material = (strength: number) => dusted(leafy(swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), strength), 0.2));
  const fruitMaterial = (strength: number) => dusted(swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), strength));
  interface Bed { leaves: THREE.InstancedMesh; fruit: THREE.InstancedMesh | null; ripe: THREE.Color; }
  const beds = new Map<CropId, Bed>();
  const perRow = (id: CropId) => CROPS[id].lines * Math.ceil((ROW_X[1] - ROW_X[0]) / CROPS[id].gap + 1);
  function bed(id: CropId) {
    let b = beds.get(id);
    if (!b) {
      const p = plant(id);
      const make = (g: THREE.BufferGeometry, m: THREE.Material) => {
        const mesh = new THREE.InstancedMesh(g, m, PLOTS.length * ROWS * perRow(id));
        mesh.count = 0;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        group.add(mesh);
        return mesh;
      };
      beds.set(id, b = { leaves: make(p.leaves, material(p.sway)), fruit: p.fruit && make(p.fruit, fruitMaterial(p.sway)), ripe: new THREE.Color(p.ripe) });
    }
    return b;
  }
  const weeds = new THREE.InstancedMesh(clumpGeometry(6, 0.3, 0.7, '#6d7a35', '#a9b45e', 9), material(1), PLOTS.length * ROWS * 40 + 400);
  weeds.count = 0;
  weeds.receiveShadow = true;
  weeds.frustumCulled = false;
  group.add(weeds);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  const colour = new THREE.Color(), dry = new THREE.Color('#d8c07a');
  /** The plants of a patch, each in its own piece of ground: weeds, rice, or what the sickle left. */
  function strew(bay: Patch, w: number, count: Map<CropId, [number, number]>) {
    const b = bed('rice'), tally = count.get('rice') ?? [0, 0];
    count.set('rice', tally);
    for (let i = 0; i < bay.s.length; i++) {
      const r = random(i * 53 + 11), what = bay.s[i], g = bay.g[i];
      const x = bay.x0 + (i % bay.nx) * bay.size, z = bay.z0 + Math.floor(i / bay.nx) * bay.size;
      if (what === RAW) {
        if (r() < 0.42) weeds.setMatrixAt(w++, m4.compose(at.set(x + r() * bay.size, BED_Y, z + r() * bay.size), q.setFromAxisAngle(up, r() * 6), size.setScalar(0.5 + r() * 0.7)));
        continue;
      }
      if (what === TILLED) continue;
      for (let k = 0; k < 4; k++) {
        const own = 0.86 + r() * 0.28;
        at.set(x + (k % 2 + 0.3 + r() * 0.4) * bay.size / 2, BED_Y + 0.05, z + ((k >> 1) + 0.3 + r() * 0.4) * bay.size / 2);
        q.setFromAxisAngle(up, r() * 6.28);
        if (what === CUT) { colour.setRGB(2.1, 1.35, 0.9); size.set(0.55, 0.15 * own, 0.55); } else {
          // thirsty ones turn pale
          colour.set('#ffffff').lerp(b.ripe, smooth(0.72, 1, g));
          if (bay.wet < 0.12 && g < 0.9) colour.lerp(dry, 0.45);
          size.setScalar((0.35 + 0.65 * smooth(0, 0.8, g)) * own);
        }
        m4.compose(at, q, size);
        b.leaves.setMatrixAt(tally[0], m4);
        b.leaves.setColorAt(tally[0]++, colour);
        const f = what === PLANTED ? smooth(0.55, 0.95, g) : 0;
        if (b.fruit && f > 0.02) b.fruit.setMatrixAt(tally[1]++, m4.compose(at, q, size.multiplyScalar(0.55 + 0.45 * f)));
      }
    }
    return w;
  }
  /** Puts every plant where it stands and at the size it has grown to. */
  function dress() {
    const t = now();
    const count = new Map<CropId, [number, number]>();
    let w = 0;
    for (const p of PLOTS) {
      const rows = s.land[p.id];
      if (!rows) continue;
      if (patch?.plot === p.id) { w = strew(patch, w, count); continue; }
      rows.forEach((row, i) => {
        const front = [...fronts].find((f) => f.plot === p.id && f.row === i);
        const passed = (x: number) => (!!front && (x - front.x) * front.dir < 0) || handled(row, x);
        const turning = front?.to ?? row.part?.to;
        const z = rowZ(p, i);
        const r = random(p.id * 97 + i * 13 + 5);
        const g = growth(row, t);
        // weeds stand on raw earth, and come up between the plants
        const n = row.s === 'raw' ? 34 : weedy(row, t) ? 22 : 0;
        for (let k = 0; k < n; k++) {
          const x = ROW_X[0] + r() * (ROW_X[1] - ROW_X[0]), dz = (r() - 0.5) * 2;
          const tall = (0.5 + r() * 0.7) * (row.s === 'raw' ? 1 : smooth(0.25, 0.45, g));
          if (passed(x)) continue;
          weeds.setMatrixAt(w++, m4.compose(at.set(x, BED_Y, z + dz), q.setFromAxisAngle(up, r() * 6), size.setScalar(tall)));
        }
        const sowing = front?.to === 'sown' ? front.crop : row.part?.to === 'sown' ? row.part.crop : undefined;
        const id = row.crop ?? sowing;
        if (!id || (row.s !== 'sown' && row.s !== 'growing' && !sowing)) return;
        const c = CROPS[id], b = bed(id);
        const tally = count.get(id) ?? [0, 0];
        count.set(id, tally);
        const lean = random(p.id * 31 + i * 7 + 3);
        const along = Math.floor((ROW_X[1] - ROW_X[0]) / c.gap);
        colour.set('#ffffff').lerp(b.ripe, smooth(0.75, 1, g));
        for (let l = 0; l < c.lines; l++) for (let k = 0; k <= along; k++) {
          const x = ROW_X[0] + k * c.gap + (lean() - 0.5) * c.gap * 0.3;
          const dz = (l - (c.lines - 1) / 2) * (1.8 / c.lines) + (lean() - 0.5) * 0.08;
          const own = 0.86 + lean() * 0.28, turn = id === 'sunflower' ? (lean() - 0.5) * 0.5 : lean() * 6.28;
          if (turning === 'sown' ? !passed(x) : turning === 'raw' && passed(x)) continue;
          // seedlings are set out by hand; seed only shows once it is watered
          const h = (id === 'rice' ? 0.35 + 0.65 * smooth(0, 0.8, g) : 0.1 + 0.9 * smooth(0, 0.85, g)) * own;
          q.setFromAxisAngle(up, turn);
          at.set(x, BED_Y + 0.05, z + dz);
          b.leaves.setMatrixAt(tally[0], m4.compose(at, q, size.setScalar(h)));
          b.leaves.setColorAt(tally[0]++, colour);
          const f = smooth(0.55, 0.95, g);
          if (b.fruit && f > 0.02) {
            // fruit swells where it hangs
            b.fruit.setMatrixAt(tally[1]++, m4.compose(at, q, size.setScalar(h * (0.55 + 0.45 * f))));
          }
        }
      });
    }
    weeds.count = w;
    weeds.instanceMatrix.needsUpdate = true;
    for (const [id, b] of beds) {
      const [l, f] = count.get(id) ?? [0, 0];
      b.leaves.count = l;
      b.leaves.visible = l > 0;
      b.leaves.instanceMatrix.needsUpdate = true;
      if (b.leaves.instanceColor) b.leaves.instanceColor.needsUpdate = true;
      if (b.fruit) { b.fruit.count = f; b.fruit.visible = f > 0; b.fruit.instanceMatrix.needsUpdate = true; }
    }
  }

  // -----------------------------------------------------------------------
  // Boards by the path, and the old rice
  const post = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.9 });
  const boards = new Map<number, THREE.Group>();
  function board(p: Plot) {
    const old = boards.get(p.id);
    old?.removeFromParent();
    const mine = !!s.land[p.id];
    const g = new THREE.Group();
    const { x, z } = signAt(p);
    g.position.set(x, groundHeight(x, z), z);
    const face = mine ? signBoard('ကိုယ့်လယ်', 'Your land', '#33543a', '#f2e6bd', 1.15, 0.42) : signBoard('လယ်ရောင်းမည်', `For sale · ${p.price.toLocaleString('en-US')} Ks`, '#7d2a1e', '#ffe9b0', 1.7, 0.52);
    // it looks at the path
    face.rotation.y = -Math.PI / 2;
    face.position.set(-0.05, mine ? 0.95 : 1.35, 0);
    face.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.04, mine ? 0.46 : 0.57, mine ? 1.2 : 1.76), post);
    back.position.set(-0.02, face.position.y, 0);
    const high = face.position.y + 0.2;
    for (const dz of mine ? [-0.42, 0.42] : [-0.65, 0.65]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, high + 0.25, 6), post);
      leg.position.set(0.02, high / 2 - 0.12, dz);
      leg.castShadow = true;
      g.add(leg);
    }
    g.add(face, back);
    group.add(g);
    boards.set(p.id, g);
  }

  /** The seller's rice is cut before the land changes hands. */
  function clearRice(p: Plot) {
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    (yard.parent ?? yard).traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (o.name !== 'rice' || !m.isInstancedMesh) return;
      let hit = false;
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, m4);
        const x = m4.elements[12], z = m4.elements[14];
        if (x > p.x0 - 0.7 && x < p.x1 + 0.2 && z > p.z0 - 0.3 && z < p.z1 + 0.3) { m.setMatrixAt(i, none); hit = true; }
      }
      if (hit) m.instanceMatrix.needsUpdate = true;
    });
  }

  /** Turns a bay into dry land. */
  function open(p: Plot) {
    dryBeds.push({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1 });
    clearRice(p);
    soil(p);
    board(p);
    lawnVersion.n++;
  }
  for (const p of PLOTS) if (s.land[p.id]) open(p); else board(p);
  dress();

  let timer = 0;
  let slow = 0;
  let dirty = true;
  return {
    open, fronts,
    /** The one plot being worked by hand, if there is one. */
    get patch() { return patch; },
    set patch(q: Patch | null) { patch = q; dirty = true; },
    /** Something about the rows has changed. */
    touch() { dirty = true; },
    update(dt: number) {
      if (!yard.visible) return;
      timer -= dt;
      slow -= dt;
      if (timer <= 0 && (dirty || fronts.size || slow <= 0)) {
        timer = 0.12;
        const turning = new Set([...fronts].filter((f) => f.to !== 'weeded').map((f) => f.plot));
        for (const p of PLOTS) if (s.land[p.id] && (dirty || turning.has(p.id) || slow <= 0)) shape(p);
        dress();
        if (slow <= 0) slow = 2;
        dirty = false;
      }
    },
    /** The plot this point is in, if it is the player's. */
    under: (x: number, z: number) => PLOTS.find((p) => s.land[p.id] && x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) ?? null,
  };
}
export type Land = ReturnType<typeof createLand>;

export const isCrop = (id: string): id is CropId => (CROP_IDS as readonly string[]).includes(id);
