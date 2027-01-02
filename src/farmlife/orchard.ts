import * as THREE from 'three';
import type { T2 } from '../living/missions';
import type { MoodHost, MoodThing } from '../mood/types';
import { bareMaterial } from '../sky/bare';
import { leafy } from '../sky/foliage';
import type { Counter } from '../shops/panel';
import { cropPic } from '../shops/pics';
import type { Work as Pose } from '../thazin/avatar';
import { addObstacle } from '../thazin/physics';
import { groundHeight } from '../thazin/terrain';
import { random, swaying } from '../thazin/world';
import { F, toFarm, VILLAGE } from '../trip/layout';
import { myNum } from '../trip/ui';
import { FRUIT_IDS, FRUITS, type FruitId } from './crops';
import type { Deed } from './keys';
import { HOLES, ORCHARD_JAR } from './places';
import { ball, join, leaf, paint, stem, whorl, type V } from './plants';
import type { FarmState, Tree } from './state';

// Fruit trees. A sapling is dug in and watered once, grows for some minutes,
// and then bears again and again: whoever wants the fruit reaches up for it,
// one at a time.

interface Model { tree: THREE.BufferGeometry; fruit: THREE.BufferGeometry; hangs: V[]; }

const round = (at: V, r: number, low: string, high: string) => { const g = new THREE.SphereGeometry(1, 14, 10), p = g.attributes.position; const rnd = random(Math.round(at[0] * 91 + at[1] * 37 + at[2] * 53) + 7); for (let i = 0; i < p.count; i++) { const k = 0.93 + 0.14 * Math.abs(Math.sin(p.getX(i) * 7 + p.getY(i) * 9 + p.getZ(i) * 5 + rnd())); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.82, p.getZ(i) * k); } g.computeVertexNormals(); return paint(g.scale(r, r, r).translate(...at), low, high); };

/** A bushy tree: a trunk, boughs, and balls of leaves with leaves standing out of them. */
function bushy(seed: number, high: number, wide: number, low: string, top: string, leafLong: number): { tree: THREE.BufferGeometry; tips: V[] } {
  const r = random(seed), parts: THREE.BufferGeometry[] = [stem([0, -0.1, 0], [0.04, high * 0.5, 0.02], 0.1, '#6d5540')], tips: V[] = [];
  const heads: V[] = [[0, high, 0], ...Array.from({ length: 5 }, (_, i): V => { const a = i * 1.257 + r() * 0.4; return [Math.cos(a) * wide * 0.62, high * (0.74 + r() * 0.12), Math.sin(a) * wide * 0.62]; })];
  for (const c of heads) {
    parts.push(stem([0.03, high * 0.42, 0.02], [c[0] * 0.8, c[1] - 0.12, c[2] * 0.8], 0.05, '#6d5540'), round(c, wide * 0.5, low, top));
    parts.push(...whorl(26, r, (_, turn, t) => { const up = t * 1.9 - 0.9, k = Math.sqrt(Math.max(0.05, 1 - up * up * 0.9)) * wide * 0.46; return leaf([c[0] + Math.cos(turn) * k, c[1] + up * wide * 0.38, c[2] + Math.sin(turn) * k], turn, leafLong, leafLong * 0.24, 0.05, leafLong * 0.7, low, top, 0.4); }));
  }
  for (let i = 0; i < 24; i++) { const c = heads[1 + i % 5], a = i * 2.4, k = wide * 0.5; tips.push([c[0] + Math.cos(a) * k, c[1] - wide * (0.14 + 0.16 * r()), c[2] + Math.sin(a) * k]); }
  return { tree: join(parts), tips };
}
/** Leaves right before the camera thin out, so that whoever stands at the tree is seen. */
function parting(m: THREE.MeshStandardMaterial) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m)();
  m.onBeforeCompile = (shader, gl) => {
    before.call(m, shader, gl);
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(2.6, 4.6, length(vViewPosition)) + 0.04) discard;`);
  };
  m.customProgramCacheKey = () => `${key}|parting`;
  return m;
}
/** A crown of long fronds on a bare trunk. */
const crown = (n: number, top: V, long: number, wide: number, rise: number, droop: number, low: string, high: string, seed: number) => whorl(n, random(seed), (_, turn, t) => leaf(top, turn, long * (1 - t * 0.25), wide, rise + t * 0.9, droop * (1 - t * 0.5), low, high, 0.4));

function model(id: FruitId): Model {
  switch (id) {
    case 'mango': { const b = bushy(11, 2.9, 1.5, '#2f5a26', '#5f8f35', 0.34); return { tree: b.tree, hangs: b.tips, fruit: join([stem([0, 0.14, 0], [0, 0, 0], 0.006, '#6b7a3a'), ball([0, -0.09, 0], [0.065, 0.09, 0.058], '#e8a22c', '#d8562a')]) }; }
    case 'guava': { const b = bushy(23, 2.3, 1.15, '#4c7a3a', '#8bb35a', 0.22); return { tree: b.tree, hangs: b.tips, fruit: join([stem([0, 0.08, 0], [0, 0, 0], 0.005, '#6b7a3a'), ball([0, -0.05, 0], [0.056, 0.062, 0.056], '#a8c63e', '#d7e676')]) }; }
    case 'lime': { const b = bushy(37, 1.9, 1, '#2f6a30', '#62a040', 0.15); return { tree: b.tree, hangs: b.tips, fruit: ball([0, -0.04, 0], [0.043, 0.047, 0.043], '#6aa52a', '#b6d84a') }; }
    case 'coconut': {
      const top: V = [0.35, 5, 0.1], parts = [stem([0, -0.1, 0], [0.12, 1.7, 0.03], 0.16, '#8a7a66'), stem([0.12, 1.65, 0.03], [0.25, 3.4, 0.07], 0.12, '#94846f'), stem([0.25, 3.35, 0.07], top, 0.1, '#8a7a66')];
      return { tree: join([...parts, ...crown(16, top, 2.3, 0.26, 0.5, 1.9, '#3f6f2c', '#86ab48', 5)]), hangs: Array.from({ length: 8 }, (_, i): V => [top[0] + Math.cos(i * 0.785) * 0.2, top[1] - 0.16 - (i % 2) * 0.14, top[2] + Math.sin(i * 0.785) * 0.2]), fruit: ball([0, 0, 0], [0.12, 0.14, 0.12], '#5f7a2c', '#9ab04a') };
    }
    case 'papaya': {
      const top: V = [0.05, 2.5, 0];
      return { tree: join([stem([0, -0.1, 0], top, 0.085, '#9a9a80'), ...crown(13, top, 1, 0.34, 0.45, 0.6, '#3f7a34', '#7fb04a', 9)]), hangs: Array.from({ length: 5 }, (_, i): V => [0.05 + Math.cos(i * 1.257) * 0.13, 2.28 - (i % 2) * 0.22, Math.sin(i * 1.257) * 0.13]), fruit: ball([0, -0.06, 0], [0.085, 0.15, 0.085], '#e9a02c', '#8aa63a') };
    }
    case 'banana': {
      const trunks: [V, V][] = [[[0, -0.1, 0], [0.08, 1.9, 0.05]], [[0.42, -0.1, 0.25], [0.6, 1.35, 0.35]]];
      const hand = Array.from({ length: 7 }, (_, i) => { const a = (i - 3) * 0.34; return stem([Math.sin(a) * 0.04, 0, Math.cos(a) * 0.04], [Math.sin(a) * 0.15, 0.1, Math.cos(a) * 0.14], 0.026, i % 2 ? '#e8c52c' : '#f2d84a'); });
      return { tree: join([...trunks.map(([a, b]) => stem(a, b, 0.12, '#8ea35a')), ...crown(8, trunks[0][1], 1.7, 0.27, 0.8, 1.1, '#4f8a34', '#9cc95a', 3), ...crown(6, trunks[1][1], 1.2, 0.2, 0.7, 0.8, '#4f8a34', '#9cc95a', 4), stem([0.08, 1.9, 0.05], [-0.3, 1.95, -0.2], 0.03, '#7f8f45'), stem([-0.3, 1.95, -0.2], [-0.42, 1.05, -0.28], 0.025, '#7f8f45'), ball([-0.43, 1, -0.28], [0.06, 0.11, 0.06], '#6a2038', '#a23a55')]), hangs: [[-0.33, 1.68, -0.21], [-0.35, 1.54, -0.23], [-0.37, 1.4, -0.25], [-0.39, 1.26, -0.26]], fruit: join(hand) };
    }
  }
}

export function createOrchard(host: MoodHost, s: FarmState, o: { counter: Counter; now(): number; save(): void; /** Water from the can, if there is enough. */ water(n: number): boolean; wet(): boolean }) {
  const { game: G, p } = host;
  const yard = host.world.farmyard, now = o.now;
  const ks = (n: number) => `${n.toLocaleString('en-US')} Ks`;
  const me = () => toFarm(p.x, p.z);
  const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const bark = parting(leafy(swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), 0.08), 0.2));
  const skin = parting(swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), 0.08));
  const beds = new Map<FruitId, { model: Model; trees: THREE.InstancedMesh; fruit: THREE.InstancedMesh }>();
  const bed = (id: FruitId) => {
    let b = beds.get(id);
    if (!b) {
      const m = model(id), make = (g: THREE.BufferGeometry, k: THREE.Material, n: number) => { const q = new THREE.InstancedMesh(g, k, n); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.count = 0; yard.add(q); return q; };
      beds.set(id, b = { model: m, trees: make(m.tree, bark, HOLES.length), fruit: make(m.fruit, skin, HOLES.length * m.hangs.length) });
    }
    return b;
  };
  // bare earth round each, and a stake where there is no tree yet
  const earth = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.62, 0.78, 0.1, 18), bareMaterial({ color: '#7d5a3c', roughness: 1 }), HOLES.length);
  const stake = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.03, 0.9, 6), new THREE.MeshStandardMaterial({ color: '#b79c5c', roughness: 0.9 }), HOLES.length);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  const ground = HOLES.map((h) => groundHeight(h.x, h.z));
  HOLES.forEach((h, i) => { earth.setMatrixAt(i, m4.makeTranslation(h.x, ground[i] + 0.01, h.z)); addObstacle(h.x - 0.05, h.z - 0.05, h.x + 0.05, h.z + 0.05, { id: `tree-${i}`, pad: 0.16 }); });
  earth.receiveShadow = stake.castShadow = true;
  earth.frustumCulled = stake.frustumCulled = false;
  yard.add(earth, stake);

  const grown = (t: Tree) => (t.at === undefined ? 0 : Math.min(1, (now() - t.at) / FRUITS[t.kind].grow));
  const bears = (t: Tree) => (t.due !== undefined && now() >= t.due ? t.left ?? FRUITS[t.kind].bears : 0);
  function dress() {
    const n = new Map<FruitId, [number, number]>();
    let stakes = 0;
    HOLES.forEach((h, i) => {
      const t = s.trees[i];
      if (!t) { stake.setMatrixAt(stakes++, m4.makeTranslation(h.x, ground[i] + 0.4, h.z)); return; }
      const b = bed(t.kind), c = n.get(t.kind) ?? [0, 0], g = grown(t), k = 0.24 + 0.76 * Math.sqrt(g);
      n.set(t.kind, c);
      q4.setFromAxisAngle(up, i * 2.1);
      b.trees.setMatrixAt(c[0]++, m4.compose(at.set(h.x, ground[i], h.z), q4, size.setScalar(k)));
      // it swells in the last part of its time
      const from = FRUITS[t.kind].again * 0.45, soon = t.due === undefined ? 0 : Math.max(0, Math.min(1, 1 - (t.due - now()) / from));
      if (g < 1 || soon < 0.15) return;
      const hang = soon < 1 ? FRUITS[t.kind].bears : bears(t);
      for (let f = 0; f < hang; f++) {
        const v = b.model.hangs[f % b.model.hangs.length];
        at.set(v[0], v[1], v[2]).applyQuaternion(q4);
        b.fruit.setMatrixAt(c[1]++, m4.compose(at.set(h.x + at.x, ground[i] + at.y, h.z + at.z), q4, size.setScalar(0.35 + 0.65 * soon)));
      }
    });
    stake.count = stakes;
    stake.instanceMatrix.needsUpdate = true;
    for (const [id, b] of beds) { const [a, f] = n.get(id) ?? [0, 0]; b.trees.count = a; b.fruit.count = f; b.trees.visible = a > 0; b.fruit.visible = f > 0; b.trees.instanceMatrix.needsUpdate = b.fruit.instanceMatrix.needsUpdate = true; }
  }
  dress();

  let act: { pose: Pose; left: number } | null = null;
  const busy = (pose: Pose, left: number) => { act = { pose, left }; };
  const near = () => { const f = me(); let b = -1; HOLES.forEach((h, i) => { if (gap(h, f) < (b < 0 ? 1.7 : gap(HOLES[b], f))) b = i; }); return b; };
  const face = (i: number) => { const f = me(); p.heading = Math.atan2(HOLES[i].x - f.x, HOLES[i].z - f.z); };

  function choose(i: number) {
    o.counter.show({
      shop: ['သီးပင်ပေါက်', 'Saplings'], keeper: ['ကိုယ့်သီးပင်ခြံ', 'Your orchard'], says: ['တစ်ခါစိုက်ရင် ထပ်ခါထပ်ခါ သီးမယ်။ ဘာပင် စိုက်မလဲ။', 'Plant it once and it bears again and again. Which will it be?'], money: ks(G.money),
      cards: FRUIT_IDS.map((id) => {
        const c = FRUITS[id];
        return { pic: cropPic(id), my: c.name[0], en: c.name[1], price: ks(c.seed), note: [`${myNum(Math.round(c.grow / 60))} မိနစ်နဲ့ သီးမယ်၊ တစ်ခါ ${myNum(c.bears)} ${c.unit[0]}`, `first fruit in ${Math.round(c.grow / 60)} min, ${c.bears} at a time`] as T2, buttons: [{ label: ['စိုက်မယ်', 'Plant it'] as T2, off: G.money < c.seed, go: () => {
          o.counter.close();
          if (s.trees[i] || !host.pay(c.seed, [`${c.name[0]}ပင်`, `${c.name[1]}: a sapling`])) return;
          s.trees[i] = { kind: id };
          face(i);
          busy('hammer', 1);
          host.sound.thud(0.4);
          dress();
          o.save();
          host.toast(['စိုက်ပြီးပြီ။ ရေလောင်းပေးပါ', 'Planted. Now give it water']);
        } }] };
      }), asks: [],
    });
  }
  function pick(i: number) {
    const t = s.trees[i], c = FRUITS[t.kind], n = bears(t);
    if (!n) return;
    t.left = n - 1;
    s.store[t.kind] = (s.store[t.kind] ?? 0) + 1;
    s.picked[t.kind] = (s.picked[t.kind] ?? 0) + 1;
    busy('reach', 0.42);
    host.sound.swish();
    host.pop(`${c.icon} +1`);
    if (!t.left) { t.due = now() + c.again; delete t.left; o.save(); }
    dress();
  }
  function dig(i: number) { delete s.trees[i]; busy('hammer', 1); host.sound.thud(0.6); dress(); o.save(); }

  function deed(): Deed | null {
    if (host.auto.on || !host.afoot()) return null;
    const i = near();
    if (i < 0) return null;
    const t = s.trees[i], on = (go: () => void) => () => { face(i); go(); };
    if (!t) return { text: ['သီးပင် စိုက်မယ်', 'Plant a fruit tree'], go: () => choose(i) };
    const c = FRUITS[t.kind];
    if (t.at === undefined) return o.wet() ? { text: [`${c.name[0]}ပင်ကို ရေလောင်းမယ်`, 'Water it'], go: on(() => { if (!o.water(4)) return; busy('pour', 0.9); host.sound.pour(0.8); t.at = now(); t.due = t.at + c.grow; o.save(); }) } : { text: ['ရေလိုတယ်။ ရေအိုးမှာ ရေပုံးဖြည့်ပါ', 'It needs water. Fill the can at the jar'] };
    const n = bears(t);
    return n ? { text: [`${c.icon} ${c.name[0]} ခူးမယ် · ${myNum(n)} ကျန်`, `Pick, ${n} left`], what: 'pick', go: on(() => pick(i)) } : null;
  }

  const things: MoodThing[] = HOLES.map((h, i): MoodThing => {
    const w = F(h.x, h.z), v = new THREE.Vector3(w.x, VILLAGE.y + ground[i] + 0.9, w.z);
    return {
      id: `tree-${i}`, r: 0.8, shy: () => 0.4,
      pos: () => (yard.visible ? v : null),
      name: () => (s.trees[i] ? `${FRUITS[s.trees[i].kind].name[0]}ပင် · ${FRUITS[s.trees[i].kind].name[1]}` : 'သီးပင်စိုက်ဖို့ နေရာ · Room for a tree'),
      state: () => { const t = s.trees[i]; if (!t) return ''; const n = bears(t); if (n) return `${myNum(n)} ခူးလို့ရပြီ · ${n} to pick`; if (t.at === undefined) return 'ရေလိုတယ် · needs water'; const m = Math.max(1, Math.ceil((t.due! - now()) / 60)); return `${myNum(m)} မိနစ်မှာ သီးမယ် · fruit in ${m} min`; },
      menu: () => {
        const t = s.trees[i], go = (then: () => void) => () => { if (gap(me(), h) < 1.9) { face(i); then(); } else host.walkTo('သီးပင်ဆီ / To the tree', w, 1.3, () => { face(i); then(); }); };
        if (!t) return [{ my: 'သီးပင် စိုက်မယ်', en: 'Plant a fruit tree', ok: true, go: go(() => choose(i)) }];
        return [
          ...(bears(t) ? [{ my: 'ခူးမယ်', en: 'Pick: Space, one at a time', ok: true, go: go(() => pick(i)) }] : []),
          { my: 'ပင်ဟောင်း တူးထုတ်မယ်', en: 'Dig this tree out', ok: true, go: go(() => host.say({ who: 'ကိုယ်တိုင် · You', my: 'ဒီအပင်ကို တကယ် တူးထုတ်မှာလား။', en: 'Dig this tree out for good?', choices: [{ my: 'တူးထုတ်မယ်', en: 'Dig it out', pick: () => { dig(i); return null; } }, { my: 'ထားလိုက်မယ်', en: 'Leave it', pick: () => null }] })) },
        ];
      },
    };
  });

  let slow = 0;
  return {
    things, deed,
    get pose(): Pose | null { return act?.pose ?? null; },
    get act() { return !!act; },
    get pace() { return act ? 0.3 : 1; },
    /** A tree with something to do at it. */
    next(): { my: string; en: string; at: { x: number; z: number } } | null {
      const i = HOLES.findIndex((_, k) => s.trees[k] && bears(s.trees[k]) > 0), d = HOLES.findIndex((_, k) => s.trees[k] && s.trees[k].at === undefined);
      if (d >= 0) return !o.wet() ? { my: 'ရေအိုးမှာ ရေပုံးဖြည့်ပါ', en: 'Fill the can for the young tree', at: ORCHARD_JAR } : { my: `${FRUITS[s.trees[d].kind].name[0]}ပင်ကို ရေလောင်းပါ`, en: 'Water the young tree', at: HOLES[d] };
      return i >= 0 ? { my: `${FRUITS[s.trees[i].kind].name[0]} ခူးပါ`, en: `Pick the ${FRUITS[s.trees[i].kind].name[1].toLowerCase()}`, at: HOLES[i] } : null;
    },
    update(dt: number) {
      if (act && (act.left -= dt) <= 0) act = null;
      if (!yard.visible || (slow -= dt) > 0) return;
      slow = 2;
      dress();
    },
  };
}
export type Orchard = ReturnType<typeof createOrchard>;
