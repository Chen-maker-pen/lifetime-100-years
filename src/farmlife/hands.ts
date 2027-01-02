import * as THREE from 'three';
import { makeBunch, makeSickle, makeTeam } from '../dreams/ricekit';
import type { MoodHost } from '../mood/types';
import type { Work as Pose } from '../thazin/avatar';
import { BED_Y, groundHeight } from '../thazin/terrain';
import { F, toFarm } from '../trip/layout';
import type { Body } from './beasts';
import { CROPS } from './crops';
import type { Deed } from './keys';
import { pieceX, PLOTS, ROW_X, rowZ, signAt, type Land, type Plot } from './land';
import { ORCHARD_JAR } from './places';
import { steerTeam, type Rig } from './oxen';
import { PIECES, type FarmState } from './state';
import { LEAVES, rowsFor, TASKS, type Task, type Work } from './work';

// The player's own hands on their own land. They walk where they like, and
// Space does whatever the ground in front of them is ready for: a stroke of
// the hoe, a handful of seed, water from the can, a weed out by its root, a cut
// of the sickle. It can be held. The oxen wait at the corner for whoever would
// sooner plough. Nothing here goes by itself.

/** Pieces of ground one can of water does: three rows. */
export const CAN = PIECES * 3;
const IN_ORDER: Task[] = ['harvest', 'water', 'weed', 'sow', 'plough'];
/** Seconds to a stroke, and how far along the row it reaches to either side. */
const STROKE: Record<Task, [number, number, Pose]> = { plough: [0.5, 0.45, 'hammer'], sow: [0.42, 0.8, 'bend'], water: [0.36, 0.95, 'pour'], weed: [0.42, 0.8, 'bend'], harvest: [0.4, 0.85, 'cut'] };
type Tool = 'hoe' | 'seed' | 'can' | 'sickle';
const TOOL: Record<Task, Tool | null> = { plough: 'hoe', sow: 'seed', water: 'can', weed: null, harvest: 'sickle' };
/** Tufts to pull for a day's wage on somebody else's rice. */
const TUFTS = 14;
/** What has to be thought about before the first stroke. */
const ASK: Record<Task, [string, string]> = { plough: ['ဘယ်လို ထွန်မလဲ ဆုံးဖြတ်မယ်', 'Decide how to plough'], sow: ['', ''], water: ['ရေဘယ်လောက်လဲ ဆုံးဖြတ်မယ်', 'Decide how much water'], weed: ['အပင်တွေကို စစ်ကြည့်မယ်', 'Look the plants over'], harvest: ['ရိတ်ချိန် ဆုံးဖြတ်မယ်', 'Decide when to cut'] };
type Spot = { x: number; z: number };

export function createHands(host: MoodHost, s: FarmState, land: Land, work: Work, o: {
  now(): number;
  /** Lets the player choose what to sow. */
  choose(plot: Plot, then?: () => void): void;
  /** Whether the player has settled how this step is to be done on this row, and the question if not. */
  settled(task: Task, plot: Plot, i: number): boolean;
  decide(plot: Plot, task: Task, i: number, then: () => void): void;
  over(task: Task, plot: Plot, rows: number, labour?: boolean): void;
  save(): void;
  fast(): boolean;
  strong(): boolean;
  /** A grown buffalo of their own that has come along, to go before the plough instead of the oxen; and letting it go again. */
  hitch(): Body | null;
  unhitch(at: Spot): void;
}) {
  const { p } = host;
  const yard = host.world.farmyard;
  const mat = (color: string, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; return q; };

  // ----- What is held
  const tools: Record<Tool, THREE.Object3D> = { hoe: new THREE.Group(), seed: makeBunch(), can: new THREE.Group(), sickle: makeSickle() };
  {
    const wood = mat('#6b4a30'), iron = mat('#6f7479', 0.4), tin = mat('#4f8f9c', 0.35);
    tools.hoe.add(mesh(new THREE.CylinderGeometry(0.016, 0.019, 1.1, 7), wood, 0, 0.25, 0), mesh(new THREE.BoxGeometry(0.17, 0.03, 0.2), iron, 0, 0.78, -0.1));
    tools.hoe.rotation.x = Math.PI / 2 + 0.5;
    const spout = mesh(new THREE.CylinderGeometry(0.016, 0.026, 0.34, 8), tin, 0, 0.02, -0.25);
    spout.rotation.x = -0.95;
    const rose = mesh(new THREE.CylinderGeometry(0.055, 0.03, 0.05, 12), tin, 0, 0.13, -0.41);
    rose.rotation.x = -0.95;
    const grip = mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 16, Math.PI), tin, 0, 0.11, 0);
    grip.rotation.y = Math.PI / 2;
    tools.can.add(mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.24, 16), tin), spout, rose, grip);
    tools.can.position.set(0, -0.16, -0.04);
    tools.seed.position.set(0, 0.02, -0.05);
    tools.seed.rotation.x = Math.PI;
    tools.seed.scale.setScalar(0.7);
    tools.sickle.rotation.set(Math.PI / 2, 0, 0);
    tools.sickle.position.set(0, -0.02, -0.06);
    for (const t of Object.values(tools)) { t.visible = false; host.me.hand.add(t); }
  }
  let shown: Tool | null = null, showFor = 0;
  const show = (t: Tool | null, secs = 2.2) => { shown = t; showFor = secs; };

  // ----- A jar of water by each plot, and the oxen
  const jars = new Map<number, THREE.Object3D>();
  const jarAt = (q: Plot): Spot => ({ x: signAt(q).x + 0.1, z: signAt(q).z + 2.1 });
  function jar(id: number, at: Spot) {
    const g = new THREE.Group(), clay = mat('#8f4a2c');
    g.add(mesh(new THREE.LatheGeometry([[0.01, 0], [0.24, 0.02], [0.36, 0.28], [0.34, 0.5], [0.2, 0.66], [0.25, 0.73]].map(([x, y]) => new THREE.Vector2(x, y)), 20), clay),
      mesh(new THREE.CircleGeometry(0.2, 18).rotateX(-Math.PI / 2), mat('#5d8ba0', 0.08), 0, 0.64, 0));
    g.position.set(at.x, groundHeight(at.x, at.z), at.z);
    yard.add(g);
    jars.set(id, g);
  }
  jar(-1, ORCHARD_JAR);

  const team = makeTeam(host.world.materials);
  team.root.visible = false;
  yard.add(team.root);
  const rig: Rig & { mine: boolean; plot: number } = { x: 0, z: 0, h: Math.PI / 2, v: 0, mine: false, plot: -1 };
  let hitched: Body | null = null;
  /** Whether a plot has anything for the plough; with nothing to do they stand off the crops, beside the field. */
  const wanted = (q: Plot) => s.land[q.id]?.some((row) => row.s === 'raw') ?? false;
  let parked = false;
  const corner = (q: Plot) => { parked = !wanted(q); Object.assign(rig, parked ? { x: 4.6, z: q.z - 7.6, h: 0, v: 0, plot: q.id } : { x: 7.5, z: q.z - 5.4, h: Math.PI / 2, v: 0, plot: q.id }); };
  /** Plots the player works; one kept by Grandpa's dream is not among them. */
  const mine = () => PLOTS.filter((q) => s.land[q.id] && land.patch?.plot !== q.id);

  // ----- Now
  let act: { pose: Pose; left: number } | null = null;
  let last = { x: p.x, z: p.z };
  let urged = 0;
  let labour: { plot: Plot; left: Spot[] } | null = null;
  const tufts = Array.from({ length: TUFTS }, () => { const t = makeBunch(); t.scale.set(1.7, 1.5, 1.7); t.visible = false; yard.add(t); return t; });
  const busy = (pose: Pose, left: number) => { act = { pose, left: left / (o.fast() ? 1.35 : 1) }; };
  const me = () => toFarm(p.x, p.z);
  const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
  const ahead = (d: number) => { const f = me(); return { x: f.x + Math.sin(p.heading) * d, z: f.z + Math.cos(p.heading) * d }; };
  const idle = () => host.auto.on || !!work.mine || !host.afoot();

  /** Where a spot is among the rows, if it is on the player's own. */
  function rowUnder(a: Spot): { plot: Plot; i: number } | null {
    const plot = mine().find((q) => a.z > q.z0 && a.z < q.z1);
    if (!plot || a.x < ROW_X[0] - 0.7 || a.x > ROW_X[1] + 0.7) return null;
    const i = Math.round((a.z - rowZ(plot, 0)) / 2.4);
    return i >= 0 && i < s.land[plot.id].length ? { plot, i } : null;
  }
  /** Pieces within reach of here that are still to do. */
  function left(plot: Plot, i: number, task: Task, x: number, r: number) {
    const row = s.land[plot.id][i], on = row.part?.to === LEAVES[task] ? row.part.on : 0;
    let bits = 0;
    for (let k = 0; k < PIECES; k++) if (!(on & 1 << k) && Math.abs(pieceX(k) - x) < r) bits |= 1 << k;
    return bits;
  }
  const count = (n: number) => { let c = 0; for (; n; n &= n - 1) c++; return c; };
  function stroke(plot: Plot, i: number, task: Task, bits: number) {
    const row = s.land[plot.id][i], to = LEAVES[task];
    if (row.part?.to !== to) row.part = { to, on: 0, ...(task === 'sow' && s.seed ? { crop: s.seed } : {}) };
    row.part.on |= bits;
    // the last clod or two fall in by themselves
    if (count(row.part.on) >= PIECES - 1) {
      work.complete(plot, i, task, row.part.crop, true);
      if (!rowsFor(s.land[plot.id], task, o.now()).length) o.over(task, plot, 1);
    }
    land.touch();
  }

  /** What Space would do. */
  function deed(): Deed | null {
    if (idle()) return null;
    if (rig.mine) return { text: ['မောင်းမယ်', 'Urge them on'], go: () => { urged = 2.2; host.sound.squelch(); } };
    const f = me();
    if (labour) {
      const t = labour.left.reduce<Spot | null>((b, q) => (!b || gap(q, f) < gap(b, f) ? q : b), null);
      if (t && gap(t, f) < 1.5) return { text: [`ပေါင်းနုတ်မယ် · ${labour.left.length} ပင် ကျန်`, `Pull the weed, ${labour.left.length} left`], what: 'labour', go: () => { busy('bend', 0.5); host.sound.squelch(); labour!.left = labour!.left.filter((q) => q !== t); strew(); if (!labour!.left.length) { const q = labour!.plot; labour = null; o.over('weed', q, 1, true); } } };
      return null;
    }
    // straight ahead first, and then under the feet
    for (const a of [ahead(0.65), f]) {
      const at = rowUnder(a);
      if (!at) continue;
      const { plot, i } = at, row = s.land[plot.id][i];
      const ready = IN_ORDER.find((t) => rowsFor([row], t, o.now()).length && left(plot, i, t, a.x, STROKE[t][1]));
      if (!ready) continue;
      if (!o.settled(ready, plot, i)) return { text: ASK[ready], what: 'decide', go: () => o.decide(plot, ready, i, () => {}) };
      const [secs, reach, pose] = STROKE[ready], bits = left(plot, i, ready, a.x, reach);
      const go = () => { busy(pose, secs); show(TOOL[ready]); stroke(plot, i, ready, bits); };
      if (ready === 'plough') return { text: ['ပေါက်တူးနဲ့ ပေါက်မယ်', 'Dig with the hoe'], go: () => { host.sound.thud(0.3); go(); } };
      if (ready === 'harvest') return { text: [`${CROPS[row.crop!].icon} ရိတ်သိမ်းမယ်`, 'Bring it in'], go: () => { host.sound.swish(); go(); } };
      if (ready === 'weed') return { text: ['ပေါင်းနုတ်မယ်', 'Pull the weeds'], go: () => { host.sound.squelch(); go(); } };
      if (ready === 'water') {
        show('can', 0.3);
        if (s.can < 1) return { text: ['ရေကုန်ပြီ။ ရေအိုးမှာ ဖြည့်ပါ', 'The can is empty. Fill it at the jar'] };
        return { text: ['ရေလောင်းမယ်', 'Water it'], go: () => { host.sound.pour(0.35); s.can = Math.max(0, s.can - count(bits) * (row.dose === 2 ? 2 : 1)); go(); } };
      }
      const id = row.part?.crop ?? s.seed;
      if (!id) return { text: ['မျိုးစေ့ ရွေးမယ်', 'Choose a seed'], go: () => { o.choose(plot); } };
      const c = CROPS[id];
      if (!row.part && host.game.money < c.seed) return { text: [`${c.name[0]} မျိုးစေ့ဖိုး မလောက်ဘူး`, 'Not enough for the seed'], go: () => { o.choose(plot); } };
      return { text: [`${c.icon} ${c.name[0]} စိုက်မယ်`, `Sow ${c.name[1].toLowerCase()}`], go: () => { if (!row.part) host.game.money -= c.seed; host.sound.squelch(); go(); } };
    }
    return null;
  }

  /** What E would do, if it is the field's own business. */
  function reach(): Deed | null {
    if (idle()) return null;
    if (rig.mine) return { text: ['ထွန်ကို ထားခဲ့မယ်', 'Let go of the plough'], go: drop };
    const f = me();
    if (labour && !labour.left.some((q) => gap(q, f) < 30)) return null;
    if (team.root.visible && !parked && gap(f, rig) < 1.7) return { text: ['ထွန်ကိုင်ပြီး လယ်ထွန်မယ်', 'Take the plough'], go: () => { const i = s.land[rig.plot].findIndex((r) => r.s === 'raw'); o.decide(PLOTS[rig.plot], 'plough', i, takeUp); } };
    const near = s.can < CAN && [ORCHARD_JAR, ...mine().map(jarAt)].some((q) => gap(f, q) < 1.25);
    if (near) return { text: ['ရေပုံးထဲ ရေဖြည့်မယ်', 'Fill the can'], go: () => { s.can = CAN; busy('bend', 0.9); show('can', 3); host.sound.pour(1.1); } };
    return null;
  }
  /** Q: another seed. */
  function other(): Deed | null {
    if (idle() || rig.mine || labour) return null;
    const at = rowUnder(ahead(0.65)) ?? rowUnder(me());
    if (!at || !s.seed || s.land[at.plot.id][at.i].s !== 'ploughed' || s.land[at.plot.id][at.i].part) return null;
    return { text: ['မျိုးစေ့ ပြောင်းမယ်', 'Another seed'], go: () => o.choose(at.plot) };
  }

  function takeUp() {
    hitched = o.hitch();
    yokeUp();
    const q = F(rig.x, rig.z);
    rig.mine = true;
    host.setPose(q.x, q.z, rig.h);
    p.vx = p.vz = 0;
    last = { x: p.x, z: p.z };
  }
  /** Puts whoever is to pull before the plough. */
  function yokeUp() {
    for (const ox of team.oxen) ox.root.visible = !hitched;
    if (!hitched) return;
    team.root.add(hitched.root);
    hitched.root.position.set(0, 0, team.oxen[0].root.position.z);
  }
  function drop() {
    if (hitched) { hitched.root.removeFromParent(); hitched = null; yokeUp(); o.unhitch({ x: rig.x - 1.5, z: rig.z }); }
    rig.mine = false; rig.v = 0; urged = 0; o.save(); }
  function strew() { tufts.forEach((t, i) => { const q = labour?.left[i]; t.visible = !!q; if (q) { t.position.set(q.x, groundHeight(q.x, q.z) + 0.02, q.z); t.rotation.y = i * 2; } }); }

  function plough(dt: number) {
    const plot = PLOTS[rig.plot];
    const strong = (o.strong() || hitched ? 1.25 : 1) * (s.land[plot.id].some((r) => r.s === 'raw' && r.till === 'deep') ? 0.75 : 1);
    const at = steerTeam(rig, p, last, plot.z, dt, (urged > 0 ? 1.45 : 1) * strong);
    if (!at) return;
    const row = rowUnder(at);
    // one furrow is as wide as a row
    if (row && s.land[plot.id][row.i].s === 'raw' && Math.abs(at.z - rowZ(plot, row.i)) < 1.15) {
      const bits = left(plot, row.i, 'plough', at.x, 0.55);
      if (bits) { stroke(plot, row.i, 'plough', bits); if (Math.random() < 0.3) host.sound.squelch(); }
    }
  }

  return {
    deed, reach, other, drop,
    /** Standing among one's own rows. */
    get inside() { return !idle() && !!rowUnder(me()); },
    get rig() { return rig; },
    get water() { return shown === 'can' ? s.can / CAN : null; },
    get pose(): Pose | null { return act?.pose ?? (rig.mine ? 'plough' : null); },
    get pace() { return rig.mine ? 0.9 : act ? 0.62 : 1; },
    get ploughing() { return rig.mine; },
    get labour() { return labour && { plot: labour.plot, left: labour.left.length, at: labour.left[0] }; },
    /** Taking a day's work from a landowner. */
    hireOut(plot: Plot) {
      drop();
      labour = { plot, left: tufts.map((_, i) => ({ x: 8.6 + (i * 5.3 % 12), z: plot.z - 5.4 + (i * 3.1 % 10.8) })) };
      strew();
    },
    jarAt,
    /** Where to go for the plough. */
    team: () => ({ x: rig.x, z: rig.z }),
    /** So many pieces' worth of water out of the can, if there is that much. */
    spend(n: number) { if (s.can < n) return false; s.can -= n; show('can'); return true; },
    /** A click on one's own ground: whatever is to be done there, if it is near enough. */
    tap(x: number, z: number) {
      const f = me(), d = Math.hypot(x - f.x, z - f.z);
      if (rig.mine || act) return d <= 2.8;
      if (d > 2.8) return false;
      if (d > 0.3) p.heading = Math.atan2(x - f.x, z - f.z);
      const q = deed();
      q?.go?.();
      return !!q;
    },
    update(dt: number) {
      for (const q of mine()) if (!jars.has(q.id)) jar(q.id, jarAt(q));
      if (act && (act.left -= dt) <= 0) act = null;
      urged = Math.max(0, urged - dt);
      const reading = host.reading();
      if (idle() && (rig.mine || act)) { drop(); act = null; }
      if (rig.mine && !reading) plough(dt);
      last = { x: p.x, z: p.z };
      if (labour && gap(me(), { x: 15, z: labour.plot.z }) > 60) { labour = null; strew(); host.toast(['နေ့စားအလုပ် မပြီးဘဲ ထားခဲ့တယ်', 'You left the day’s work undone'], false); }

      // the tool stays in the hand a little after it was used
      if (showFor > 0) showFor -= dt; else shown = null;
      for (const [k, t] of Object.entries(tools)) t.visible = k === shown && !rig.mine && host.afoot();

      // the team waits at whichever of the player's plots they are nearest to
      if (!yard.visible) return;
      const f = me();
      if (!rig.mine) {
        const near = mine().sort((a, b) => Math.abs(a.z - f.z) - Math.abs(b.z - f.z))[0];
        if (!near) rig.plot = -1; else if ((near.id !== rig.plot || parked === wanted(near)) && (rig.plot < 0 || gap(f, rig) > (near.id !== rig.plot ? 14 : 4))) corner(near);
      }
      // hired hands and the farm that works by itself bring a team of their own
      team.root.visible = rig.plot >= 0 && !host.auto.on && !work.mine;
      if (!team.root.visible) return;
      team.root.position.set(rig.x, Math.max(BED_Y, groundHeight(rig.x, rig.z)), rig.z);
      team.root.rotation.y = rig.h - Math.PI;
      if (hitched) hitched.update(dt, rig.v * 0.8, false, false); else for (const ox of team.oxen) ox.update(dt, rig.v * 0.8, false);
      if (!rig.mine) rig.v = 0;
    },
  };
}
export type Hands = ReturnType<typeof createHands>;
