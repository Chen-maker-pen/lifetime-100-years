import * as THREE from 'three';
import { audio } from '../audio';
import { CROPS } from '../farmlife/crops';
import { PLOTS, type Land, type Plot } from '../farmlife/land';
import { newLand, type FarmState } from '../farmlife/state';
import type { Work } from '../farmlife/work';
import type { MoodHost } from '../mood/types';
import { override, type Weather } from '../sky/state';
import { Avatar, type Work as Pose } from '../thazin/avatar';
import { PLOUGH } from '../thazin/farm/rigs';
import { BED_Y, bundX, groundHeight } from '../thazin/terrain';
import { F, toFarm, VILLAGE } from '../trip/layout';
import { createField, CUT, LANE, LANES, PLANTED, SHEAF, TILLED, type Field, type FieldSave } from './field';
import { SIT, type Grandpa } from './grandpa';
import { makeBird, makeBunch, makeFloor, makeGate, makeHearth, makeLog, makeMark, makePlate, makeSeedlings, makeSheaf, makeSickle, makeStick, makeTeam } from './ricekit';
import type { Captions } from './scenes';
import { asked, eaten, FIELD, landed, measured, type Asks, type RiceHint, type RiceTaste } from './words';

// The dream of the rice. The player has the field to themselves: they walk
// about as they always do, take up the plough, the seedlings or the sickle,
// and the ground changes where they go over it. Nothing has to be done in any
// order but the one a plant has, nothing has to be finished, and nothing goes
// by itself unless somebody is asked to help. Space works with what is in the
// hands, E takes hold of things and puts them down. The picture is only taken
// out of the player's hands for the first talk, for sitting down with Grandpa,
// and for the meal.

const el = (tag: string, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
/** Seconds from seedling to ripe on its feet, and how much quicker it goes sitting down with him. */
const GROW = 170, SITTING = 7;
/** Seconds to the hour while the work goes on, and the hour at which the sun waits for them. */
const HOUR = 75, LATE = 16.9;
/** Seconds in the gold that cook the rice, and where the gold is. */
const COOK = 16, GOLD = [0.42, 0.68] as const;
/** Further than this from the field, and it is left for another day. */
const FAR = 80;

type Phase = 'off' | 'hello' | 'field' | 'rest' | 'eat' | 'end';
type Hand = null | 'plough' | 'seedlings' | 'sickle' | 'sheaf' | 'wood';
type Spot = { x: number; z: number };
/** Somebody who helps: one strip at a time, in the farm's metres. */
interface Helper { on: boolean; to: number; lane: number; leg: 0 | 1 | 2; at(): Spot; go(way: Spot[], v: number, then: () => void): void; pose(w: Pose): void; home(): void }

export function createRice(host: MoodHost, grandpa: Grandpa, words: Captions, farm: { s: FarmState; land: Land; work: Work }, kept: { get(): FieldSave | undefined; set(f: FieldSave | undefined): void }, first: () => boolean, leave: () => void, done: () => void) {
  const { world, game, p } = host;
  const { s, land, work } = farm;
  const yard = world.farmyard;
  let phase: Phase = 'off';
  let t = 0, total = 0;
  let plot: Plot = PLOTS[0];
  let field: Field = createField(plot);
  let moving = false;
  let hour = 7.5;
  let weather: Weather = 'clear';

  // ----- Things that are only here for this; they hang in the farmyard, in its own metres
  const put = (o: THREE.Object3D, x: number, z: number, up = 0, turn = 0) => { o.position.set(x, groundHeight(x, z) + up, z); o.rotation.y = turn; yard.add(o); return o; };
  const world3 = (fx: number, fz: number, up = 0) => { const q = F(fx, fz); return new THREE.Vector3(q.x, VILLAGE.y + groundHeight(fx, fz) + up, q.z); };
  const team = makeTeam(world.materials);
  /** Where the plough stands, who has it, and which way it looks as the world turns. */
  const rig = { x: 0, z: 0, h: Math.PI / 2, by: null as null | 'me' | 'bahla', v: 0 };
  const film = new THREE.MeshStandardMaterial({ color: '#57635a', roughness: 0.07, transparent: true, opacity: 0.72, depthWrite: false, normalMap: world.waterMaterial.normalMap, normalScale: new THREE.Vector2(0.14, 0.14) });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 14.9).rotateX(-Math.PI / 2), film);
  sheet.receiveShadow = true;
  const gate = makeGate(film), hearth = makeHearth(), floor = makeFloor();
  const bundles = makeSeedlings(), sickle = makeSickle(), log = makeLog();
  const plates = [makePlate(), makePlate()];
  const sticks = Array.from({ length: 8 }, (_, i) => makeStick(i));
  const inHand = { bunch: makeBunch(), sickle: makeSickle() };
  inHand.bunch.position.set(0, 0.02, -0.05);
  inHand.bunch.rotation.x = Math.PI;
  inHand.sickle.rotation.set(Math.PI / 2, 0, 0);
  inHand.sickle.position.set(0, -0.02, -0.06);
  for (const o of Object.values(inHand)) { o.visible = false; host.me.hand.add(o); }
  const sheafs: THREE.Group[] = [];
  const birds = Array.from({ length: 6 }, (_, i) => ({ ...makeBird(i), at: new THREE.Vector3(), to: new THREE.Vector3(), hop: i }));
  const tufts = Array.from({ length: 7 }, () => { const o = makeBunch(); o.scale.set(1.5, 1.1, 1.5); return o; });
  const marks = new Map<string, THREE.Sprite>();

  // ----- The screen: two keys, and the fire while there is one
  const hint = el('div', 'dream-hint rice-keys');
  const rows = { Space: el('p'), E: el('p') };
  for (const [k, row] of Object.entries(rows)) { row.append(el('kbd', '', k), el('span')); hint.append(row); }
  const bar = el('div', 'dream-fire');
  const track = el('div', 'track'), mark = el('div', 'mark', '🔥'), riceBar = el('div', 'rice'), full = el('i');
  track.append(mark);
  riceBar.append(full);
  bar.append(track, riceBar);
  document.body.append(hint, bar);
  const key = (k: 'Space' | 'E', text: string | null) => { rows[k].hidden = !text; if (text && rows[k].lastElementChild!.textContent !== text) rows[k].lastElementChild!.textContent = text; };

  // ----- What has been done so far
  let hand: Hand = null;
  /** Sheaves or sticks being carried. */
  let load = 0;
  let water: 'shut' | 'in' | 'out' = 'shut';
  let sheaves: Spot[] = [];
  let mat = 0, beats = 0, grain = 0, logs = 0;
  /** Cut, and not yet enough for a sheaf. */
  let loose = 0;
  let wood: Spot[] = [];
  let weeds: Spot[] | null = null;
  const pot = { where: 'none' as 'none' | 'on' | 'off', lit: false, heat: 0, cooked: 0, burnt: 0, water: 0 as -1 | 0 | 1 };
  let told = new Set<string>();
  let tended = false;
  /** What the body is doing for a moment. */
  let act: { pose: Pose; left: number } | null = null;
  let holding = false;
  let last = { x: p.x, z: p.z };
  /** Walking behind the plough: how far since it last was lifted, how much it turned, and the time since new ground. */
  const line = { far: 0, bent: 0, idle: 0 };
  let urged = 0, hurried = 0, planted = 0;
  let sat = 0, from = 0, sitFor = 0;
  let bite = 0, said = 0, saveIn = 5, growIn = 0;
  const flock = { is: 'away' as 'away' | 'in' | 'out', t: 40 };

  // ----- Talk. What has a reason to be said waits its turn, and most of it is only said once.
  let waiting: string[] = [];
  let hush = 0;
  const cool = new Map<string, number>();
  const tell = (k: string, again = 0) => {
    if (again ? (cool.get(k) ?? -1e9) > total - again : told.has(k)) return;
    told.add(k);
    cool.set(k, total);
    waiting = [...waiting.slice(-1), k];
  };
  const urgent = (k: string, again: number) => { if ((cool.get(k) ?? -1e9) > total - again) return; cool.set(k, total); waiting = []; words.say(FIELD[k]); };

  // ----- Where everybody and everything is
  // the farm's own U Ba Hla stays by his oxen, and is out of sight while this one is here
  const other = world.chapterScene.bahla.root;
  const bahla = new Avatar({ outfit: 'longyi', old: true, shirt: '#e9e4d6', longyi: '#5a2f2a', jacket: '#3f5a52' });
  bahla.who = 'ဦးဘလှ';
  const bh = { x: 0, z: 0, h: 0, v: 0, way: [] as Spot[], then: null as null | (() => void), pose: 'none' as Pose };
  const edge = () => bundX(plot.z) + 0.25;
  /** Facing the field, as the world turns. */
  const OUT = Math.PI / 2;
  const him = () => plot.z + 3.5, neighbour = () => plot.z + 5, mine = () => plot.z + 2.2;
  const at = {
    seedlings: () => ({ x: edge() - 0.45, z: plot.z - 1.7 }), sickle: () => ({ x: edge() - 0.4, z: plot.z - 0.35 }),
    gate: () => ({ x: bundX(plot.z - 3.7) + 0.1, z: plot.z - 3.7 }), floor: () => ({ x: edge() - 2.9, z: plot.z - 1 }), hearth: () => ({ x: edge() - 2.7, z: plot.z + 3 }),
    plough: () => ({ x: 7.5, z: plot.z - 5.4 }),
  };
  const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
  const nearest = (list: Spot[], a: Spot) => list.reduce<Spot | null>((b, q) => (!b || gap(q, a) < gap(b, a) ? q : b), null);
  const me = () => toFarm(p.x, p.z);

  const bahlaHome = () => { bh.h = OUT - 0.5; bh.pose = 'none'; };
  const bahlaSpot = () => ({ x: edge() - 0.1, z: neighbour() });
  const sitHim = () => { const g = F(edge(), him()); grandpa.does = 'none'; grandpa.sit(g.x, g.z, OUT); };
  const helpers: Record<'bahla' | 'thet', Helper> = {
    bahla: {
      on: false, to: 0, lane: -1, leg: 0, at: () => bh, pose: (w) => { bh.pose = w; },
      go: (way, v, then) => { bh.way = [...way]; bh.v = v; bh.then = then; },
      home() { this.go([bahlaSpot()], 1.6, bahlaHome); },
    },
    thet: {
      on: false, to: 0, lane: -1, leg: 0, at: () => toFarm(grandpa.at.x, grandpa.at.z), pose: (w) => { grandpa.does = w; },
      go: (way, v, then) => grandpa.walk(way.map((q) => F(q.x, q.z)), v, then),
      home() { this.go([{ x: edge(), z: him() }], 1.1, sitHim); },
    },
  };
  function dismiss(h: Helper) { h.on = false; h.leg = 0; h.lane = -1; h.pose('none'); if (h === helpers.bahla && rig.by === 'bahla') rig.by = null; h.home(); }

  // ----- Laying it all out
  function props() {
    for (const o of sheafs) o.visible = false;
    let n = 0;
    const show = (x: number, z: number, up: number, turn: number) => { const o = sheafs[n] ?? (sheafs[n] = makeSheaf()); n++; o.visible = true; put(o, x, z, up, turn); return o; };
    sheaves.forEach((q, i) => show(q.x, q.z, 0.02, i * 1.1));
    const m = at.floor();
    for (let i = 0; i < Math.min(5, mat); i++) show(m.x - 0.6, m.z - 0.55 + (i % 3) * 0.42, 0.06 + Math.floor(i / 3) * 0.2, 0);
    if (hand === 'sheaf') for (let i = 0; i < load; i++) show(0, 0, 0, 0).userData.up = i + 1;
    sheafs.forEach((o, i) => { if (i < n && !(hand === 'sheaf' && i >= n - load)) o.userData.up = 0; });
    sticks.forEach((o, i) => { const q = wood[i]; o.visible = !!q || (hand === 'wood' && i >= wood.length && i < wood.length + load); if (q) put(o, q.x, q.z, 0.05, i * 1.9); else if (o.visible) yard.add(o); });
    tufts.forEach((o, i) => { const q = weeds?.[i]; o.visible = !!q; if (q) put(o, q.x, q.z, 0.02, i * 2); });
    floor.grain(grain);
    sickle.visible = hand !== 'sickle';
    inHand.sickle.visible = hand === 'sickle';
    inHand.bunch.visible = hand === 'seedlings';
  }
  function build() {
    const a = at.seedlings(), b = at.sickle(), g = at.gate(), m = at.floor(), k = at.hearth();
    put(bundles, a.x, a.z);
    put(sickle, b.x, b.z, 0.14, 0.4).rotation.z = Math.PI;
    put(gate.root, g.x, g.z);
    put(floor.root, m.x, m.z);
    put(hearth.root, k.x, k.z);
    put(log, edge() - 0.15, mine(), 0.2);
    yard.add(sheet, team.root);
    sheet.position.set(15.3, BED_Y, plot.z);
    hearth.pot.visible = pot.where === 'on';
    hearth.pot.position.set(0, 0, 0);
    props();
  }
  function clear() {
    for (const o of [bundles, sickle, gate.root, floor.root, hearth.root, log, sheet, team.root, ...sheafs, ...sticks, ...tufts, ...birds.map((b) => b.g), ...plates.map((q) => q.g), ...marks.values(), bahla.root]) o.removeFromParent();
    for (const o of Object.values(inHand)) o.visible = false;
  }
  const save = () => kept.set({ ...field.write(), sheaves: sheaves.map((q) => [q.x, q.z]), mat, grain, logs, loose, told: [...told], tended });

  /** A piece of land nobody has sown, or else the one by the gate once more. */
  function claim() {
    plot = PLOTS.find((q) => s.land[q.id]?.every((r) => r.s === 'raw')) ?? PLOTS.find((q) => !s.land[q.id]) ?? PLOTS[0];
    own();
    // whatever stood there has been brought in
    s.land[plot.id].forEach((r, i) => { if (r.s === 'growing' && r.crop && r.crop !== 'rice') s.store[r.crop] = (s.store[r.crop] ?? 0) + CROPS[r.crop].yield; s.land[plot.id][i] = { s: 'raw' }; });
  }
  function own() { if (!s.land[plot.id]) { s.land[plot.id] = newLand(); land.open(plot); } }
  /** Takes up the field as it was written down. */
  function resume(f: FieldSave) {
    plot = PLOTS[f.plot] ?? PLOTS[0];
    own();
    field = createField(plot, f);
    sheaves = f.sheaves.map(([x, z]) => ({ x, z }));
    ({ mat, grain, logs, loose } = f);
    told = new Set(f.told);
    tended = !!f.tended;
    land.patch = field.patch;
  }
  if (kept.get()) resume(kept.get()!);

  function start() {
    if (phase !== 'off' || moving) return;
    moving = true;
    host.behindFade(() => {
      moving = false;
      host.dismount();
      work.stop(true);
      const old = kept.get();
      if (old) resume(old); else {
        claim();
        field = createField(plot);
        sheaves = [];
        mat = grain = logs = loose = 0;
        told = new Set();
        tended = false;
        land.patch = field.patch;
      }
      // a fresh morning, if this one is nearly over
      const now = game.minutes % 1440;
      if (now > 840 || now < 360) game.pass((450 - now + 1440) % 1440);
      hour = 7.5;
      weather = 'clear';
      hand = null; load = 0; water = 'shut'; beats = 0; weeds = null; act = null; waiting = []; holding = false; hush = 0; total = 0;
      cool.clear();
      Object.assign(pot, { where: 'none', lit: false, heat: 0, cooked: 0, burnt: 0, water: 0 });
      Object.assign(flock, { is: 'away', t: 30 });
      Object.assign(rig, at.plough(), { h: OUT, by: null });
      const e = edge(), z = plot.z;
      wood = [[-1.9, 5.6], [-4.3, 4.6], [-3.6, 1.3], [-1.5, -5.9], [-4.6, -3.6], [-2.2, 7.4], [-4.9, 1.9], [-3.1, -6.8]].map(([x, dz]) => ({ x: e + x, z: z + dz })).slice(0, 8 - Math.min(5, logs));
      for (const h of Object.values(helpers)) { h.on = false; h.leg = 0; h.lane = -1; }
      grandpa.bag.visible = false;
      sitHim();
      Object.assign(bh, bahlaSpot(), { way: [], then: null });
      bahlaHome();
      host.scene.add(bahla.root);
      build();
      land.touch();
      const a = F(e + 0.5, mine() - 0.2);
      host.setPose(a.x, a.z, 0.25);
      last = { x: p.x, z: p.z };
      words.title('ကိုယ့်လယ်က ထမင်း', 'Rice from a field of my own');
      next(old ? 'field' : 'hello');
      save();
    });
  }
  function next(to: Phase) { phase = to; t = 0; said = 0; }
  /** Off to somewhere else, at any time. The field stays as it is. */
  function stop(keep = true) {
    if (phase === 'off') return;
    if (keep && first()) { save(); } else { kept.set(undefined); land.patch = null; }
    phase = 'off';
    moving = false;
    host.me.lounging = false;
    words.clear();
    hint.classList.remove('on', 'here');
    bar.classList.remove('on');
    clear();
    land.touch();
    override.hour = null;
    override.weather = null;
  }
  /** The next part begins behind a fade. */
  function cut(then: () => void) {
    if (moving) return;
    moving = true;
    host.behindFade(() => { moving = false; if (phase !== 'off') then(); });
  }

  // ----- What the hands can do here
  interface Deed { text: string; go(): void }
  /** What would be of use just now, for whoever is asked. */
  function useful(): RiceHint {
    const c = field.count();
    if (pot.where === 'off') return 'eat';
    if (grain || pot.where === 'on') return logs < 3 ? 'wood' : 'pot';
    if (mat) return 'beat';
    if (sheaves.length) return 'carry';
    if (c.ripe) return 'reap';
    const wet = field.patch.wet;
    if (c.planted >= SHEAF) return wet < 0.15 ? 'water' : 'wait';
    if (c.tilled + c.planted + c.cut < SHEAF) return 'plough';
    return wet < 0.2 ? 'water' : 'plant';
  }
  const drop = () => {
    const f = me();
    if (hand === 'plough') rig.by = null;
    else if (hand === 'sheaf') for (let i = 0; i < load; i++) sheaves.push({ x: f.x + 0.3 + i * 0.25, z: f.z + i * 0.3 });
    else if (hand === 'wood') for (let i = 0; i < load; i++) wood.push({ x: f.x + 0.3, z: f.z + i * 0.2 });
    hand = null;
    load = 0;
    props();
  };
  const take = (h: Hand, n = 0) => { if (hand && hand !== h) drop(); hand = h; load = n; props(); };
  const busy = (pose: Pose, left: number) => { act = { pose, left }; };

  function talk(who: 'thet' | 'bahla') {
    const h = helpers[who];
    const can: Asks = { home: who === 'thet' ? leave : undefined };
    if (who === 'thet') can.sit = rest;
    if (h.on) can.enough = () => dismiss(h);
    else if (job(h) || (who === 'thet' && field.count().raw)) can.join = () => { h.on = true; if (who === 'thet') grandpa.stand(); };
    host.say(asked(who, useful(), can, h.on));
  }

  /** E: the nearest thing that can be taken hold of, put down or spoken to. */
  function reach(): Deed | null {
    const f = me();
    if (hand === 'plough') return { text: 'ထွန်ကို ထားခဲ့မယ်', go: drop };
    const k = at.hearth(), m = at.floor();
    if (gap(f, k) < 1.5) {
      if (hand === 'wood') return { text: 'ထင်းထည့်မယ်', go: () => { logs += load; load = 0; hand = null; props(); audio.play('curse.fire', hearth.root.getWorldPosition(new THREE.Vector3()), { level: 0.15 }); } };
      if (pot.where === 'none' && grain) return { text: 'ထမင်းအိုး တည်မယ်', go: () => host.say(measured((w) => { pot.water = w; pot.where = 'on'; hearth.pot.visible = true; hearth.pot.position.set(0, 0, 0); if (logs < 3) tell('grain'); })) };
      if (pot.where === 'on' && !pot.lit && logs >= 3) return { text: 'မီးမွှေးမယ်', go: () => { pot.lit = true; pot.heat = 0.35; busy('bend', 1); tell('lit'); audio.play('curse.fire', hearth.root.getWorldPosition(new THREE.Vector3()), { level: 0.3 }); } };
      if (pot.where === 'on' && pot.lit) return { text: 'အိုးချမယ်', go: () => { pot.where = 'off'; hearth.pot.position.set(-0.62, -0.19, 0.1); busy('bend', 0.7); if (pot.cooked < 0.85) urgent('raw', 0); } };
      if (pot.where === 'off') return pot.cooked < 0.85 ? { text: 'ပြန်တည်မယ်', go: () => { pot.where = 'on'; hearth.pot.position.set(0, 0, 0); pot.heat = Math.max(pot.heat, 0.2); } } : { text: 'ထမင်းခူးမယ်', go: () => cut(eat) };
    }
    if (hand === 'sheaf') return gap(f, m) < 1.9 ? { text: 'ဖျာပေါ် ချမယ်', go: () => { mat += load; load = 0; hand = null; props(); host.sound.swish(); tell('beat'); } } : pick(f) ?? { text: 'ချထားမယ်', go: drop };
    if (gap(f, { x: edge(), z: him() }) < 1.3 && !helpers.thet.on) return { text: 'အဖိုးနဲ့ စကားပြောမယ်', go: () => talk('thet') };
    if (helpers.thet.on && gap(f, helpers.thet.at()) < 1.4) return { text: 'အဖိုးနဲ့ စကားပြောမယ်', go: () => talk('thet') };
    if (gap(f, bh) < 1.5) return { text: 'ဦးဘလှနဲ့ စကားပြောမယ်', go: () => talk('bahla') };
    if (gap(f, at.gate()) < 1.3) {
      const low = field.patch.wet < 0.9, c = field.count();
      if (water === 'in') return { text: 'ရေတံခါး ပိတ်မယ်', go: () => { water = 'shut'; busy('bend', 0.6); } };
      if (water === 'out') return { text: 'ရေတံခါး ပိတ်မယ်', go: () => { water = 'shut'; busy('bend', 0.6); } };
      if (c.ripe && field.patch.wet > 0.15) return { text: 'ရေ ဖောက်ချမယ်', go: () => { water = 'out'; busy('bend', 0.6); host.sound.pour(1); } };
      if (low) return { text: 'ရေသွင်းမယ်', go: () => { water = 'in'; busy('bend', 0.6); host.sound.pour(1.6); tell('water'); } };
    }
    if (hand !== 'seedlings' && gap(f, at.seedlings()) < 1.2) return { text: 'ပျိုးစည်း ယူမယ်', go: () => take('seedlings') };
    if (hand !== 'sickle' && gap(f, at.sickle()) < 1) return { text: 'တံစဉ် ယူမယ်', go: () => take('sickle') };
    if (!rig.by && gap(f, rig) < 1.6) return { text: 'ထွန်ကိုင်မယ်', go: () => { take('plough'); rig.by = 'me'; const q = F(rig.x, rig.z); host.setPose(q.x, q.z, rig.h); last = { x: p.x, z: p.z }; line.far = line.bent = 0; tell('hold'); } };
    const up = pick(f);
    if (up) return up;
    if (hand === 'seedlings') return { text: 'ပျိုးစည်း ပြန်ချမယ်', go: drop };
    if (hand === 'sickle') return { text: 'တံစဉ် ပြန်ချမယ်', go: drop };
    if (hand === 'wood') return { text: 'ထင်း ချထားမယ်', go: drop };
    return null;
  }
  /** Something lying about that can be carried. */
  function pick(f: Spot): Deed | null {
    const a = hand && hand !== 'sheaf' ? null : nearest(sheaves, f);
    if (a && gap(a, f) < 1.3 && load < 3) return { text: load ? 'နောက်တစ်စည်း ထပ်ထမ်းမယ်' : 'ကောက်စည်း ထမ်းမယ်', go: () => { sheaves = sheaves.filter((q) => q !== a); hand = 'sheaf'; load++; busy('bend', 0.45); props(); if (load === 3) tell('heavy'); } };
    const w = hand && hand !== 'wood' ? null : nearest(wood, f);
    if (w && gap(w, f) < 1.2 && load < 4) return { text: 'ထင်းကောက်မယ်', go: () => { wood = wood.filter((q) => q !== w); hand = 'wood'; load++; busy('bend', 0.4); props(); } };
    return null;
  }

  /** Space: the work of whatever is in the hands. */
  function deed(): Deed | null {
    const f = me(), sx = Math.sin(p.heading), sz = Math.cos(p.heading);
    const ahead = (d: number) => ({ x: f.x + sx * d, z: f.z + sz * d });
    if (hand === 'plough') return { text: 'နွားတွေကို မောင်းမယ်', go: () => { urged = 2.2; busy('plough', 0.2); if (++hurried > 4) { hurried = 0; tell('hurry', 60); } host.sound.squelch(); } };
    if (hand === 'seedlings') {
      const a = ahead(0.35);
      if (field.near(a.x, a.z, 0.75, PLANTED)) return { text: 'စိုက်မယ် · ဖိထားလည်း ရတယ်', go: () => { busy('bend', 0.42); planted += field.brush(a.x, a.z, 0.75, PLANTED); host.sound.squelch(); land.touch(); tell(field.patch.wet < 0.12 ? 'hardground' : 'plant'); if (planted > 60) tell('back'); } };
    }
    if (hand === 'sickle') {
      const a = ahead(0.7);
      if (field.near(a.x, a.z, 0.95, CUT)) return { text: 'ရိတ်မယ် · ဖိထားလည်း ရတယ်', go: () => { busy('cut', 0.42); reap(field.brush(a.x, a.z, 0.95, CUT), f); host.sound.swish(); land.touch(); tell('reap'); } };
    }
    // a sickle or a bunch of seedlings is no hindrance to the rest
    if (hand === 'sheaf' || hand === 'wood') return null;
    if (pot.where === 'on' && pot.lit && gap(f, at.hearth()) < 1.9) return { text: 'ယပ်ခတ်မယ်', go: () => { pot.heat = Math.min(1, pot.heat + 0.12); busy('hand', 0.25); audio.play('curse.fire', hearth.root.getWorldPosition(new THREE.Vector3()), { level: 0.22 }); } };
    if (mat && gap(f, at.floor()) < 1.9) return { text: 'ကောက်စည်း ရိုက်မယ်', go: () => { busy('hammer', 0.5); host.sound.swish(); if (++beats >= 4) { beats = 0; mat--; grain++; host.pop('🌾 +1'); if (grain === 1) tell('grain'); } props(); } };
    const weed = weeds && nearest(weeds, f);
    if (weed && gap(weed, f) < 1.3) return { text: 'မြက်နုတ်မယ်', go: () => { weeds = weeds!.filter((q) => q !== weed); busy('bend', 0.5); host.sound.squelch(); props(); if (!weeds.length) { tended = true; tell('clean'); } } };
    if (flock.is === 'in' && birds.some((b) => gap(b.at, f) < 9)) return { text: 'စာကလေး မောင်းမယ်', go: () => { busy('reach', 0.6); shoo(); } };
    return null;
  }
  function reap(n: number, f: Spot) {
    if (!n) return;
    loose += n;
    if (loose > SHEAF / 2) tell('smell');
    while (loose >= SHEAF || (loose > 9 && !field.count().ripe)) { loose = Math.max(0, loose - SHEAF); sheaves.push({ x: f.x - 0.5 - Math.random() * 0.4, z: f.z + (Math.random() - 0.5) }); props(); tell('sheaf'); }
  }
  function shoo() { if (flock.is !== 'in') return; flock.is = 'out'; flock.t = 30 + Math.random() * 25; tell('flown'); host.sound.swish(); }

  // ----- Sitting down with him while it grows
  function rest() {
    cut(() => {
      if (hand) drop();
      if (helpers.thet.on) { dismiss(helpers.thet); sitHim(); }
      next('rest');
      const a = F(edge(), mine());
      host.setPose(a.x, a.z, OUT);
      from = field.count().grown;
      sat = hour;
      sitFor = 0;
      holding = false;
    });
  }
  function up() {
    if (phase !== 'rest' || moving) return;
    next('field');
    weather = 'clear';
    if (hour < 6 || hour > LATE) hour = 7.5;
    const a = F(edge() + 0.5, mine());
    host.setPose(a.x, a.z, OUT);
    last = { x: p.x, z: p.z };
  }

  // ----- The meal
  const taste = (): RiceTaste => (pot.burnt > 0.35 ? 'burnt' : pot.water > 0 ? 'soft' : pot.water < 0 ? 'hard' : 'good');
  function eat() {
    for (const h of Object.values(helpers)) { h.on = false; h.leg = 0; }
    rig.by = null;
    hand = null;
    load = 0;
    props();
    next('eat');
    hour = 17.75;
    weather = 'clear';
    bite = 0;
    waiting = [];
    words.clear();
    pot.lit = false;
    const x = edge();
    sitHim();
    Object.assign(bh, { x: x - 0.1, z: neighbour() - 0.2, way: [], then: null });
    bahlaHome();
    const a = F(x, mine());
    host.setPose(a.x, a.z, OUT);
    plates.forEach((q, i) => put(q.g, x + 0.42, i ? mine() : him(), SIT + (i ? 0.57 : 0.44)));
  }
  function finish() {
    if (phase === 'off') return;
    // what stands or lies about is brought in for them, and sold
    const c = field.count();
    const sacks = Math.min(14, grain + mat + sheaves.length + (c.planted + loose) / SHEAF);
    const pay = Math.round(((first() ? 14_000 : 3_000) + sacks * (first() ? 1_000 : 600) + (tended ? 1_000 : 0)) / 100) * 100;
    const now = game.minutes % 1440;
    if (now < 1085) game.pass(1085 - now);
    const a = F(edge() - 1, mine());
    stop(false);
    host.setPose(a.x, a.z, OUT);
    host.earn(pay, ['စပါးရောင်းရငွေ', 'The rest of the paddy, sold']);
    done();
  }

  // ----- Those who help, when they have been asked
  const needs = (h: Helper) => {
    const c = field.count(), plough = c.raw > 0 && h === helpers.bahla && rig.by !== 'me';
    // he keeps ahead of anybody who is planting
    return c.ripe ? CUT : plough && (hand === 'seedlings' || helpers.thet.on) ? TILLED : c.tilled ? PLANTED : plough ? TILLED : 0;
  };
  const job = (h: Helper) => needs(h) !== 0;
  function help(h: Helper, quick: number) {
    if (!h.on) return;
    if (h.leg === 0) {
      const to = needs(h);
      if (!to) { const c = field.count(); h.pose('none'); if (!c.tilled && (!c.raw || h === helpers.bahla)) dismiss(h); return; }
      if (to !== TILLED && h === helpers.bahla && rig.by === 'bahla') rig.by = null;
      const a = h.at();
      let best: { a: number; b: number; z: number } | null = null, lane = -1, d = Infinity;
      for (let i = 0; i < LANES; i++) {
        if (Object.values(helpers).some((q) => q !== h && q.on && q.lane === i)) continue;
        const q = field.strip(i, to);
        if (!q) continue;
        // he leaves the player's side of the field to them
        const k = Math.abs(q.z - a.z) + (Math.abs(q.z - me().z) < LANE * 1.5 ? 5 : 0);
        if (k < d) { d = k; best = q; lane = i; }
      }
      if (!best) return;
      const back = to === TILLED ? PLOUGH.grip : to === CUT ? 0.5 : 0;
      const west = Math.abs(a.x - best.a) <= Math.abs(a.x - best.b), dir = west ? 1 : -1;
      const begin = { x: (west ? best.a - 0.4 : best.b + 0.4) - dir * back, z: best.z }, end = { x: (west ? best.b + 0.4 : best.a - 0.4) - dir * back, z: best.z };
      h.to = to;
      h.lane = lane;
      h.leg = 1;
      h.pose('none');
      const way = [begin];
      if (to === TILLED && !rig.by) { rig.by = null; way.unshift({ x: rig.x, z: rig.z }); }
      h.go(way, 1.7 * quick, () => { if (!h.on) return; if (to === TILLED) { if (rig.by === 'me') { h.leg = 0; return; } rig.by = 'bahla'; } h.leg = 2; h.pose(to === CUT ? 'cut' : to === TILLED ? 'plough' : 'bend'); h.go([end], (to === TILLED ? 1.6 : 0.75) * quick, () => { h.leg = 0; h.lane = -1; }); });
      return;
    }
    if (h.leg !== 2) return;
    const a = h.at(), w = h === helpers.bahla ? bh.h : grandpa.at.h, d = h.to === TILLED ? PLOUGH.grip : h.to === CUT ? 0.5 : 0.1;
    const x = a.x + Math.sin(w) * d, z = a.z + Math.cos(w) * d;
    const n = field.brush(x, z, 0.85, h.to);
    if (n) { land.touch(); if (h.to === CUT) reap(n, a); }
  }

  // ----- Every frame
  function steer(dt: number) {
    // the oxen turn in their own time: whatever way the player leans, they come round to it
    const dx = p.x - last.x, dz = p.z - last.z, want = Math.hypot(dx, dz);
    const v = Math.hypot(p.vx, p.vz);
    let go = 0;
    if (v > 0.25 || want > 0.002) {
      const to = Math.atan2(-p.vx, -p.vz), off = Math.atan2(Math.sin(to - rig.h), Math.cos(to - rig.h));
      const turn = Math.sign(off) * Math.min(Math.abs(off), dt * 1.5);
      rig.h += turn;
      line.bent += Math.abs(turn);
      go = Math.min(v, 2.1) * dt * Math.max(0.3, Math.cos(off)) * (urged > 0 ? 1.45 : 1);
    }
    // in the farm's metres; the share stays inside the bunds
    const f = toFarm(last.x, last.z), sx = Math.sin(rig.h), sz = Math.cos(rig.h), g = PLOUGH.grip;
    const nx = THREE.MathUtils.clamp(f.x + sx * go, 7.2, 22.9), nz = THREE.MathUtils.clamp(f.z + sz * go, plot.z - 7.3, plot.z + 7.3);
    const inside = (x: number, z: number) => x > 7.3 && x < 22.9 && Math.abs(z - plot.z) < 7.4;
    const ok = inside(nx + sx * g, nz + sz * g) || !inside(f.x + sx * g, f.z + sz * g);
    const a = ok ? { x: nx, z: nz } : f;
    rig.v = ok ? go / Math.max(dt, 1e-3) : 0;
    rig.x = a.x; rig.z = a.z;
    const q = F(a.x, a.z);
    p.x = q.x; p.z = q.z;
    p.heading = rig.h;
    if (rig.v < 0.05) return;
    const n = field.brush(a.x + sx * g, a.z + sz * g, 0.85, TILLED);
    line.idle = n ? 0 : line.idle + dt;
    if (line.idle > 0.7) line.far = line.bent = 0;
    if (!n) return;
    land.touch();
    line.far += go;
    if (line.far > 7) { tell(line.bent < 0.5 ? 'straight' : line.bent > 1.6 ? 'crooked' : 'hold'); line.far = line.bent = 0; }
    if (Math.random() < dt * 2.2) host.sound.squelch();
  }

  function fly(dt: number, time: number) {
    flock.t -= dt;
    const c = flock.is === 'away' && flock.t < 0 ? field.count() : null;
    if (c && c.planted > 20 && c.grown > 0.75) {
      flock.is = 'in';
      const some = Array.from({ length: field.patch.s.length }, (_, i) => i).filter((i) => field.patch.s[i] === PLANTED && field.patch.g[i] > 0.7);
      const mid = field.mid(some[Math.floor(Math.random() * some.length)]);
      birds.forEach((b, i) => {
        const q = field.mid(some.filter((k) => gap(field.mid(k), mid) < 2.6)[i * 5 % 11] ?? some[i % some.length]);
        b.to.set(q.x, BED_Y + 0.78, q.z);
        b.at.set(q.x + 12 + i, 7 + i * 0.4, q.z + 10 - i * 2);
        yard.add(b.g);
      });
      tell('birds', 90);
    } else if (flock.t < 0) flock.t = 6;
    if (flock.is === 'away') return;
    const f = me();
    // somebody walking in among them is enough
    if (flock.is === 'in' && birds.some((b) => b.at.y < 1.4 && gap(b.at, f) < 2.6)) shoo();
    if (flock.is === 'out' && birds.every((b) => b.at.y > 7)) { flock.is = 'away'; for (const b of birds) b.g.removeFromParent(); return; }
    birds.forEach((b, i) => {
      if (flock.is === 'out') b.to.set(b.at.x + 6 + i * 0.3, 9, b.at.z - 5 + i);
      const d = b.to.clone().sub(b.at), far = d.length();
      if (far > 0.05) {
        b.at.addScaledVector(d, Math.min(1, dt * (flock.is === 'out' ? 7 : 5.5) / far));
        b.g.rotation.y = Math.atan2(-d.x, -d.z);
        b.flap(Math.sin(time * 34 + i) * 0.9);
      } else {
        b.flap(1.35);
        b.hop -= dt;
        if (b.hop < 0) { b.hop = 0.6 + Math.random() * 1.6; b.g.rotation.y += Math.random() - 0.5; }
      }
      b.g.position.copy(b.at);
      b.g.rotation.x = far > 0.05 ? 0 : Math.max(0, Math.sin(time * 9 + i * 2)) * -0.5;
    });
  }

  /** Sets a sign over whatever would be of use next, if it is not already in hand or underfoot. */
  function point(time: number, seen: boolean) {
    for (const o of marks.values()) o.visible = false;
    if (!seen) return;
    const w = useful(), f = me();
    const [icon, q, up]: [string, Spot | null, number] = w === 'plough' ? ['🐂', hand === 'plough' ? null : rig.by ? null : { x: rig.x + Math.sin(rig.h) * 1.2, z: rig.z + Math.cos(rig.h) * 1.2 }, 2.1]
      : w === 'water' ? ['💧', water === 'in' ? null : at.gate(), 1.5] : w === 'plant' ? ['🌱', hand === 'seedlings' ? null : at.seedlings(), 1.1]
        : w === 'reap' ? ['🌾', hand === 'sickle' ? null : at.sickle(), 1.1] : w === 'carry' ? ['🌾', hand === 'sheaf' ? at.floor() : nearest(sheaves, f), 1.1]
          : w === 'beat' ? ['🌾', at.floor(), 1.3] : w === 'wood' ? ['🔥', hand === 'wood' ? at.hearth() : nearest(wood, f), 1] : w === 'wait' ? ['💬', { x: edge(), z: him() }, 1.9] : [w === 'eat' ? '🍚' : '🔥', at.hearth(), 1.2];
    if (!q || gap(q, f) < 1.7) return;
    let o = marks.get(icon);
    if (!o) marks.set(icon, o = makeMark(icon));
    o.visible = true;
    put(o, q.x, q.z, up + Math.sin(time * 2.4) * 0.06);
  }

  function tend(dt: number, time: number) {
    const c = field.count(), q = field.patch;
    // ----- water
    const before = q.wet;
    q.wet = THREE.MathUtils.clamp(q.wet + (water === 'in' ? dt / 16 : water === 'out' ? -dt / 11 : -dt / 300), 0, 1);
    if (phase === 'rest' && c.planted > c.ripe) q.wet = Math.max(q.wet, 0.55);
    if (water === 'in' && q.wet >= 1) tell('full');
    if (q.wet >= 1 && water === 'in' && !told.has('spill')) { told.add('spill'); }
    if (Math.abs(before - q.wet) > 1e-5) growIn = Math.min(growIn, 0.4);
    sheet.visible = q.wet > 0.02;
    sheet.position.y = BED_Y - 0.03 + q.wet * 0.12;
    film.opacity = 0.35 + q.wet * 0.4;
    gate.board.position.y += ((water === 'shut' ? 0.1 : 0.42) - gate.board.position.y) * Math.min(1, dt * 5);
    gate.stream.visible = water !== 'shut' && (water === 'in' || q.wet > 0.02);
    // ----- growing
    if (c.planted > c.ripe) {
      const quick = phase === 'rest' ? SITTING : 1;
      field.grow(dt / GROW * quick * (q.wet > 0.12 ? 1 : 0.15));
      growIn -= dt;
      if (growIn <= 0) { growIn = phase === 'rest' ? 0.1 : 0.5; land.touch(); }
    } else if (growIn > 0) { growIn -= dt; if (growIn <= 0) land.touch(); }
    if (c.tilled >= SHEAF * 1.5) tell('some');
    if (!c.raw) tell('whole');
    if (c.planted >= SHEAF * 1.3) tell('pot');
    if (c.planted > 20 && q.wet < 0.1 && c.ripe < c.planted) tell('thirsty', 80);
    if (c.planted >= SHEAF && !c.tilled && !c.ripe && q.wet > 0.2) tell('wait');
    if (c.ripe > 20) { tell('ripe'); if (q.wet > 0.3 && hand === 'sickle') tell('drain'); }
    if (!weeds && c.planted > 30 && c.grown > 0.3 && c.grown < 0.8) {
      const some = Array.from({ length: q.s.length }, (_, i) => i).filter((i) => q.s[i] === PLANTED);
      weeds = tufts.map(() => { const m = field.mid(some[Math.floor(Math.random() * some.length)]); return { x: m.x + 0.2, z: m.z + 0.2 }; });
      props();
      tell('weeds');
    }
    // ----- the fire
    if (pot.lit) {
      pot.heat = Math.max(0, pot.heat - dt * (0.07 + pot.heat * 0.08) * 4 / (logs + 1));
      if (pot.where === 'on') {
        pot.cooked += dt / COOK * (pot.heat > GOLD[0] ? 1 : 0.3);
        if (pot.heat > GOLD[1] + 0.1 || pot.cooked > 1.35) pot.burnt += dt / 9;
        if (pot.heat < 0.18) tell('low', 14); else if (pot.heat > 0.84) tell('high', 14);
        if (pot.cooked > 0.7) tell('nearly');
        if (pot.cooked > 1) tell('ready');
        if (pot.burnt > 0.5 || pot.cooked > 1.5) urgent('burning', 16);
      }
      mark.style.left = `${pot.heat * 100}%`;
      full.style.width = `${Math.min(1, pot.cooked) * 100}%`;
    }
    hearth.show(time, logs, pot.lit, pot.heat, pot.where === 'on' ? pot.cooked : 0, pot.where === 'on' ? pot.burnt : 0);
    fly(dt, time);
  }

  function people(dt: number) {
    help(helpers.bahla, 1);
    help(helpers.thet, 0.7);
    let moved = 0;
    if (bh.way.length) {
      const q = bh.way[0], dx = q.x - bh.x, dz = q.z - bh.z, d = Math.hypot(dx, dz), go = Math.min(d, bh.v * dt);
      if (d > 0.02) { bh.x += dx / d * go; bh.z += dz / d * go; const to = Math.atan2(dx, dz); bh.h += Math.atan2(Math.sin(to - bh.h), Math.cos(to - bh.h)) * Math.min(1, dt * 7); }
      moved = go;
      if (d < 0.1) { bh.way.shift(); if (!bh.way.length) { const f = bh.then; bh.then = null; f?.(); } }
    }
    bahla.work = bh.pose;
    bahla.root.position.copy(world3(bh.x, bh.z));
    bahla.root.rotation.y = bh.h;
    bahla.update(dt, moved, moved / Math.max(dt, 1e-3), false);
    if (rig.by === 'bahla') Object.assign(rig, { x: bh.x, z: bh.z, h: bh.h, v: moved / Math.max(dt, 1e-3) });
    else if (!rig.by) rig.v = 0;
    team.root.position.set(rig.x, groundHeight(rig.x, rig.z), rig.z);
    team.root.rotation.y = rig.h - Math.PI;
    for (const ox of team.oxen) ox.update(dt, rig.v * 0.8, false);
  }

  function carry() {
    const f = me(), y = p.y - VILLAGE.y, sx = Math.sin(p.heading), sz = Math.cos(p.heading);
    if (hand === 'sheaf') for (const o of sheafs) if (o.visible && o.userData.up) { const k = o.userData.up - 1; o.position.set(f.x + sz * (k - (load - 1) / 2) * 0.13, y + 1.6 + (k % 2) * 0.12, f.z - sx * (k - (load - 1) / 2) * 0.13); o.rotation.set(0, Math.atan2(-sz, sx), 0); }
    if (hand === 'wood') sticks.forEach((o, i) => { const k = i - wood.length; if (k < 0 || k >= load) return; o.position.set(f.x + sx * 0.34, y + 1.02 + k * 0.055, f.z + sz * 0.34); o.rotation.set(Math.PI / 2, 0, -p.heading + k * 0.15 + Math.PI / 2); });
  }

  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  let shotOf = '', drawn = 0;
  function view(cam: THREE.PerspectiveCamera) {
    if (phase === 'off' || phase === 'field' || (moving && phase === 'hello')) { shotOf = ''; return; }
    const x = edge(), z = plot.z, g = him();
    const clock = performance.now(), gone = Math.min(1, (clock - drawn) / 1000);
    drawn = clock;
    const aim = (name: string, a: [number, number, number], b: [number, number, number]) => {
      const q = world3(a[0], a[1]).setY(VILLAGE.y + a[2]), to = world3(b[0], b[1]).setY(VILLAGE.y + b[2]);
      const soft = name === shotOf ? 1 - Math.exp(-gone * 4.5) : 1;
      shotOf = name;
      eye.lerp(q, soft);
      look.lerp(to, soft);
    };
    if (phase === 'hello') aim('hello', [x + 3.1, g + 1.5, 1.5], [x, g + 0.35, 0.5]);
    else if (phase === 'rest') aim('rest', [x - 3, g + 2.4, 2.1], [x + 6, z + 0.8, 0.4]);
    else aim('eat', [x + 2.9 - Math.min(1, t / 22) * 0.5, g - 3.5, 1.45], [x, g - 0.45, 0.72]);
    host.me.root.visible = true;
    cam.position.copy(eye);
    cam.lookAt(look);
  }

  return {
    start, stop, view,
    get on() { return phase !== 'off'; },
    /** The picture or the player's feet are not their own just now. */
    get held() { return phase !== 'off' && (phase !== 'field' || moving); },
    get phase() { return phase; },
    get plot() { return plot; },
    /** There is a field half done, to go back to. */
    get begun() { return !!kept.get(); },
    /** The plot is not the everyday farm's while it is being worked by hand. */
    holds: (id: string) => land.patch !== null && id === `plot-${land.patch.plot}`,
    get seconds() { return total; },
    /** For trying one part of it. */
    parts: { eat, rest, up, useful, talk, reach, deed, pot, rig, flock, helpers, get field() { return field; }, get hand() { return hand; }, set: (o: { mat?: number; grain?: number; logs?: number; sheaves?: Spot[]; hour?: number }) => { mat = o.mat ?? mat; grain = o.grain ?? grain; logs = o.logs ?? logs; sheaves = o.sheaves ?? sheaves; hour = o.hour ?? hour; props(); }, get state() { return { hand, load, water, mat, grain, logs, loose, sheaves, wood, weeds, hour, told: [...told] }; } },
    get pose(): Pose | null { return phase === 'rest' || phase === 'eat' || phase === 'end' ? 'sit' : phase === 'field' ? act?.pose ?? (hand === 'plough' ? 'plough' : null) : null; },
    get hold() { return hand === 'sheaf' && !act ? 'shoulder' as const : hand === 'wood' && !act ? 'both' as const : null; },
    get pace() { return hand === 'plough' ? 0.9 : hand === 'sheaf' ? 0.95 - load * 0.1 : act ? (act.pose === 'bend' || act.pose === 'cut' ? 0.5 : 0.25) : 1; },
    /** A key before anything else has it; true when it was used. */
    key(code: string): boolean {
      if (phase !== 'field') {
        if (phase === 'rest' && /^(Space|Enter|KeyE|Escape|Key[WASD]|Arrow)/.test(code)) up();
        else if (code === 'Escape') leave();
        else if (code === 'Space' || code === 'Enter') words.skip();
        return true;
      }
      if (moving) return true;
      if (code === 'Space' || code === 'Enter') { holding = code === 'Space'; if (!act) deed()?.go(); return true; }
      if (code === 'KeyE') { const r = reach(); if (!r) return false; r.go(); return true; }
      if (code === 'Escape') { talk('thet'); return true; }
      // no sleeping, no other dream and no vehicles of its own accord in the middle of this
      return ['KeyK', 'KeyJ', 'KeyO', 'KeyT', 'KeyG'].includes(code);
    },
    keyUp(code: string) { if (code === 'Space') holding = false; },
    click() { if (phase === 'field') { if (!act && !moving) deed()?.go(); } else if (phase === 'rest') up(); else words.skip(); },
    update(dt: number, time: number) {
      if (phase === 'off') return;
      override.hour = hour;
      override.weather = weather;
      other.visible = false;
      t += moving ? 0 : dt;
      total += dt;
      if (act && (act.left -= dt) <= 0) act = null;
      urged = Math.max(0, urged - dt);
      const reading = host.reading();
      hush = words.busy || reading ? 0 : hush + dt;
      if (waiting.length && hush > 0.9 && phase !== 'eat' && phase !== 'end') words.say(FIELD[waiting.shift()!]);
      if (phase === 'hello') {
        if (!said && t > 2) { said = 1; host.say(landed(() => { if (phase === 'hello') next('field'); })); } else if (said && t > 3 && !reading) next('field');
      }
      if (phase === 'field' && !moving) {
        if (hand === 'plough') { steer(dt); } else if (holding && !act && !reading) deed()?.go();
        hour = Math.min(pot.lit ? 17.6 : LATE, hour + dt / HOUR);
        carry();
        if (gap(me(), { x: 15, z: plot.z }) > FAR) { leave(); host.toast(['လယ်ကို ဒီအတိုင်း ထားခဲ့တယ်။ အိပ်မက်စာအုပ်ကနေ ပြန်ဆက်လို့ရတယ်', 'The field stays as you left it. Go on with it from the notebook']); return; }
        if ((saveIn -= dt) < 0) { saveIn = 6; save(); }
      }
      host.me.lounging = phase !== 'field';
      last = { x: p.x, z: p.z };
      if (phase !== 'eat' && phase !== 'end') tend(dt, time);
      else hearth.show(time, logs, false, 0, 0, 0);
      people(dt);
      const free = phase === 'field' && !moving && !reading;
      point(time, free);
      const a = free ? deed() : null, b = free ? reach() : null;
      hint.classList.toggle('on', !!a || !!b || (phase === 'rest' && !moving));
      hint.classList.toggle('here', phase === 'field');
      key('Space', phase === 'rest' ? 'ထမယ်' : a?.text ?? null);
      key('E', b?.text ?? null);
      bar.classList.toggle('on', phase === 'field' && pot.lit && pot.where === 'on' && gap(me(), at.hearth()) < 6);
      if (phase === 'rest' && !moving) {
        sitFor += dt;
        const c = field.count(), grows = c.planted > c.ripe;
        // days and nights go by while it grows; otherwise it is only a rest
        if (grows) {
          const k = (c.grown - from) / Math.max(0.05, 1 - from), d = 4 * Math.min(1, Math.max(0, k)) ** 1.15 % 1;
          hour = (d < 0.84 ? sat + d / 0.84 * (18.5 - sat) : 18.5 + (d - 0.84) / 0.16 * (5.5 + sat)) % 24;
          weather = k > 0.3 && k < 0.5 ? 'rain' : 'clear';
          if (k > 0.31 && !told.has('rain')) { told.add('rain'); words.say(FIELD.rain); }
        } else hour = Math.min(LATE, hour + dt / HOUR);
        const n = ['sit1', 'sit2', 'sit3'].find((q) => !told.has(q));
        if (n && sitFor > 2.5 && hush > 1.6) { told.add(n); words.say(FIELD[n]); }
        if (c.planted && !grows && sitFor > 2 && !words.busy) { hour = 8; up(); }
      } else if (phase === 'eat') {
        hour = Math.min(18.25, 17.75 + t / 48);
        bite += dt;
        const left = Math.max(0.15, 1 - (bite % 7.5) / 7.5);
        for (const q of plates) q.rice.scale.set(0.7 + left * 0.3, left * 0.75, 0.7 + left * 0.3);
        // a long time without a word
        if (!said && t > 4.5) { said = 1; words.say(FIELD[taste()]); }
        if (said === 1 && !words.busy && t > 8) { said = 2; words.say(FIELD.own); }
        if (said === 2 && !words.busy) { next('end'); host.say(eaten(finish)); }
      } else if (phase === 'end' && t > 2 && !reading) finish();
    },
  };
}
export type Rice = ReturnType<typeof createRice>;
