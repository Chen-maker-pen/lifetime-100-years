import * as THREE from 'three';
import { audio } from '../audio';
import { tempo } from '../auto/tempo';
import { CROPS } from '../farmlife/crops';
import { PLOTS, rowZ, ROW_X, type Land, type Plot } from '../farmlife/land';
import { newLand, type FarmState } from '../farmlife/state';
import type { Task, Work } from '../farmlife/work';
import type { MoodHost } from '../mood/types';
import { override, type Weather } from '../sky/state';
import { Avatar } from '../thazin/avatar';
import { bundX, groundHeight } from '../thazin/terrain';
import { F, VILLAGE } from '../trip/layout';
import { SIT, type Grandpa } from './grandpa';
import type { Captions } from './scenes';
import { eaten, FIELD, landed, seedlings } from './words';

// The dream of the rice: a hundred days by one field, in about four minutes.
// The work is the farm's own (src/farmlife), row by row; the seasons go by
// while Grandpa watches, and at the end of it he cooks. Nothing here can be
// failed: the work goes on by itself, Space only makes it quicker, and the
// rice is done sooner or later however the fire is kept.

const el = (tag: string, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
/** The rows they work; he sits beyond the last of them. */
const ROWS = [0, 1, 2, 3];
/** The rest of the plot, which U Ba Hla sees to. */
const HIS = [4, 5];
const ALL = [...ROWS, ...HIS];
/** What the paddy they did not eat is sold for. */
const PADDY = 20_000, AGAIN = 5_000;
/** Seconds the rain lasts, and then the hundred days. */
const RAIN = 5, DAYS = 15;
/** Seconds in the gold that cook the rice, and where the gold is. */
const COOK = 13, GOLD = [0.42, 0.68] as const;

type Phase = 'off' | 'hello' | 'plough' | 'seedlings' | 'sow' | 'grow' | 'harvest' | 'cook' | 'eat' | 'end';

export function createRice(host: MoodHost, grandpa: Grandpa, words: Captions, farm: { s: FarmState; land: Land; work: Work }, first: () => boolean, done: () => void) {
  const { scene, world, game, p } = host;
  const { s, land, work } = farm;
  let phase: Phase = 'off';
  let t = 0;
  let plot: Plot = PLOTS[0];
  /** Lines already said in this part of it. */
  let said = 0;
  let upside = false;
  let hour = 8;
  let weather: Weather = 'clear';
  let since = 9;
  let moving = false;
  let total = 0;

  // ----- Things that are only here for this
  const at = (fx: number, fz: number, up = 0) => { const q = F(fx, fz); return new THREE.Vector3(q.x, VILLAGE.y + groundHeight(fx, fz) + up, q.z); };
  const mat = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };
  const hearth = new THREE.Group();
  const flames: THREE.Mesh[] = [];
  const puffs: THREE.Mesh[] = [];
  {
    const clay = mat('#8a4b32'), iron = mat('#1d1b1a', 0.55), wood = mat('#5b4029');
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; hearth.add(mesh(new THREE.BoxGeometry(0.16, 0.22, 0.12), clay, Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2)); }
    for (let i = 0; i < 4; i++) { const o = mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.6, 7), wood, 0, 0.04, 0); o.rotation.set(Math.PI / 2, 0, i * 0.8 + 0.3); hearth.add(o); }
    const pot = mesh(new THREE.SphereGeometry(0.21, 20, 14, 0, Math.PI * 2, 0.5, 2.1), iron, 0, 0.4, 0);
    const lid = mesh(new THREE.SphereGeometry(0.19, 20, 8, 0, Math.PI * 2, 0, 0.9), mat('#3a3633', 0.5), 0, 0.46, 0);
    lid.scale.y = 0.6;
    hearth.add(pot, lid, mesh(new THREE.SphereGeometry(0.028, 8, 6), wood, 0, 0.59, 0));
    for (let i = 0; i < 9; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 7), new THREE.MeshBasicMaterial({ color: ['#ffd45a', '#ff9a2c', '#ff6a1c'][i % 3], transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      const a = i * 2.4, r = 0.05 + (i % 3) * 0.055;
      f.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r);
      flames.push(f);
      hearth.add(f);
    }
    for (let i = 0; i < 7; i++) {
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#f3ece0', transparent: true, opacity: 0, depthWrite: false }));
      puffs.push(o);
      hearth.add(o);
    }
  }
  /** A plate of rice for each of them. */
  const plates = [0, 1].map(() => {
    const g = new THREE.Group();
    const dish = mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.025, 20), mat('#eef1ee', 0.35));
    const rice = mesh(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#fffaf0', 0.8), 0, 0.01, 0);
    rice.scale.y = 0.75;
    g.add(dish, rice);
    return { g, rice };
  });
  const log = mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.42, 14), mat('#7b5a3a'));

  const hint = el('div', 'dream-hint');
  hint.append(el('kbd', '', 'Space'), el('span'));
  const fire = el('div', 'dream-fire');
  const track = el('div', 'track'), mark = el('div', 'mark', '🔥'), bar = el('div', 'rice'), full = el('i');
  track.append(mark);
  bar.append(full);
  fire.append(track, bar, el('p', '', 'မီးကို ရွှေရောင်ထဲမှာ ထိန်းပါ'));
  document.body.append(hint, fire);
  const ask = (text: string | null) => { hint.classList.toggle('on', !!text); if (text) hint.lastElementChild!.textContent = text; };
  let heat = 0.3, rice = 0, warned = 0, bite = 0;

  // ----- Where everybody is
  // the farm's own U Ba Hla stays by his oxen, and is out of sight while this one is here
  const other = world.chapterScene.bahla.root;
  const bahla = new Avatar({ outfit: 'longyi', old: true, shirt: '#e9e4d6', longyi: '#5a2f2a', jacket: '#3f5a52' });
  bahla.who = 'ဦးဘလှ';
  /** In the farm's own metres; he faces as the world turns. */
  const stand = (x: number, z: number, h: number) => { bahla.root.position.copy(at(x, z)); bahla.root.rotation.y = h; scene.add(bahla.root); };
  const edge = () => bundX(plot.z) + 0.25;
  /** Facing the field, as the world turns. */
  const OUT = Math.PI / 2;
  /** Where the three of them are, along the edge of the field. */
  const him = () => plot.z + 3.5, neighbour = () => plot.z + 5, mine = () => plot.z + 2.2;
  const fireAt = () => ({ x: edge() - 2.6, z: plot.z + 3 });

  /** A piece of land nobody has sown, or else the one by the gate once more. */
  function claim() {
    plot = PLOTS.find((q) => s.land[q.id] && ALL.every((i) => s.land[q.id][i].s === 'raw')) ?? PLOTS.find((q) => !s.land[q.id]) ?? PLOTS[0];
    if (!s.land[plot.id]) { s.land[plot.id] = newLand(); land.open(plot); }
    // whatever stood there has been brought in
    for (const i of ALL) { const r = s.land[plot.id][i]; if (r.s === 'growing' && r.crop && r.crop !== 'rice') s.store[r.crop] = (s.store[r.crop] ?? 0) + CROPS[r.crop].yield; s.land[plot.id][i] = { s: 'raw' }; }
    land.touch();
  }
  function scenery() {
    for (const o of [bahla.root, hearth, log, ...plates.map((q) => q.g)]) o.removeFromParent();
  }

  function next(to: Phase) { phase = to; t = 0; said = 0; since = 9; if (to === 'seedlings') his('ploughed'); }
  const his = (to: 'ploughed' | 'raw') => { for (const i of HIS) s.land[plot.id][i] = { s: to }; land.touch(); };
  /** The next part begins behind a fade. */
  function cut(then: () => void) {
    if (moving) return;
    moving = true;
    ask(null);
    fire.classList.remove('on');
    host.behindFade(() => { moving = false; if (phase !== 'off') then(); });
  }

  function start() {
    if (phase !== 'off' || moving) return;
    moving = true;
    host.behindFade(() => {
      moving = false;
      host.dismount();
      work.stop(true);
      claim();
      upside = false;
      // a fresh morning, if this one is nearly over
      const now = game.minutes % 1440;
      if (now > 840 || now < 360) game.pass((480 - now + 1440) % 1440);
      hour = 8;
      weather = 'clear';
      const x = edge();
      grandpa.bag.visible = false;
      const g = F(x, him());
      grandpa.sit(g.x, g.z, OUT);
      stand(x - 0.1, neighbour(), OUT - 0.6);
      greet();
      next('hello');
      words.title('ကိုယ့်လယ်က ထမင်း', 'Rice from a field of my own');
    });
  }
  /** The player turns to the two of them. */
  function greet() { const a = F(edge() + 0.5, mine() - 0.2); host.setPose(a.x, a.z, 0.25); }
  /** Off to somewhere else, at any time. */
  function stop() {
    if (phase === 'off') return;
    phase = 'off';
    moving = false;
    work.stop(true);
    words.clear();
    ask(null);
    fire.classList.remove('on');
    scenery();
    override.hour = null;
    override.weather = null;
  }

  /** Does one kind of work to every row; true when all are done. */
  function labour(task: Task, from: string, dt: number): boolean {
    const rows = s.land[plot.id];
    const left = ROWS.filter((i) => (task === 'plough' ? rows[i].s === 'raw' : task === 'sow' ? rows[i].s === 'ploughed' : rows[i].s === 'growing'));
    if (!left.length && !work.mine) return true;
    since += dt;
    if (!work.mine && since > 5 && !host.reading() && host.afoot()) {
      since = 0;
      const a = F(ROW_X[0], rowZ(plot, left[0]));
      if (Math.hypot(p.x - a.x, p.z - a.z) > 2.5 && Math.hypot(p.x - F(ROW_X[1], 0).x, p.z - a.z) > 2.5) host.setPose(a.x, a.z, OUT);
      if (task === 'sow') game.money += CROPS.rice.seed * left.length; // from Grandpa's suitcase
      work.start(plot, task, left, task === 'sow' ? 'rice' : undefined);
    }
    const told = [FIELD[from], FIELD[`${from}2`]];
    if (said < 2 && !words.busy && (ROWS.length - left.length >= said * 2) && t > 0.6) words.say(told[said++]);
    return false;
  }

  const sweep = (from: number, to: number, k: number) => from + (to - from) * Math.min(1, Math.max(0, k));
  function grow(dt: number) {
    const rows = s.land[plot.id];
    if (t - dt <= 0) {
      for (const i of ALL) { rows[i].s = 'growing'; rows[i].crop = 'rice'; rows[i].at = game.minutes; }
      words.say(FIELD.rain);
      grandpa.body.react('laugh', 3);
      stand(edge() - 0.1, neighbour(), OUT);
      const me = F(edge(), mine());
      host.setPose(me.x, me.z, OUT);
    }
    weather = t < RAIN ? 'rain' : 'clear';
    const k = (t - RAIN) / DAYS;
    // days and nights, quicker and quicker
    if (k > 0) {
      const d = 4 * Math.min(1, k) ** 1.2 % 1;
      // the nights are short
      hour = (d < 0.84 ? 9 + d / 0.84 * 9.5 : 18.5 + (d - 0.84) / 0.16 * 14.5) % 24;
    }
    if (said === 0 && t > RAIN + 1) { said = 1; words.title('ရက်တစ်ရာ', 'A hundred days'); }
    if (said === 1 && t > RAIN + 2.5) { said = 2; words.say(FIELD.grow); }
    for (const i of ALL) rows[i].at = game.minutes - CROPS.rice.grow * sweep(0.02, 1.001, k);
    land.touch();
    if (k < 1 || words.busy) { if (k >= 1) hour = 9; return; }
    hour = 15.6;
    if (upside && said === 2) { said = 3; words.say(FIELD.flip); return; }
    next('harvest');
  }

  function cook(dt: number) {
    hour = sweep(17.3, 17.8, t / 30);
    
    heat = Math.max(0, heat - dt * (0.16 + heat * 0.1));
    const good = heat > GOLD[0] && heat < GOLD[1];
    rice = Math.min(1, rice + dt / COOK * (good ? 1 : 0.3));
    mark.style.left = `${heat * 100}%`;
    full.style.width = `${rice * 100}%`;
    warned -= dt;
    if (!words.busy && warned <= 0 && t > 3 && rice < 0.9) {
      if (heat < 0.2) { warned = 9; words.say(FIELD.low); } else if (heat > 0.84) { warned = 9; words.say(FIELD.high); }
    }
    if (rice >= 1 && said === 0) { said = 1; ask(null); fire.classList.remove('on'); words.say(FIELD.done, () => cut(eat)); }
  }
  function kitchen() {
    next('cook');
    his('raw');
    // to the mill, and not about with them on somebody's head
    const bag = game.player.bag;
    bag.paddy = Math.max(0, (bag.paddy ?? 0) - ROWS.length);
    if (!bag.paddy) delete bag.paddy;
    heat = 0.3; rice = 0; warned = 6;
    const k = fireAt();
    scene.add(hearth);
    hearth.position.copy(at(k.x, k.z));
    hearth.updateMatrixWorld(true);
    const g = F(k.x + 0.1, k.z + 1);
    grandpa.sit(g.x, g.z, 0);
    grandpa.at.h = Math.atan2(-(hearth.position.x - g.x), -(hearth.position.z - g.z));
    stand(k.x - 1.3, k.z + 0.2, OUT);
    const me = F(k.x + 0.25, k.z - 0.95);
    host.setPose(me.x, me.z, Math.atan2(-(hearth.position.x - me.x), -(hearth.position.z - me.z)));
    seat(k.x + 0.24, k.z - 0.8);
    ask('ယပ်ခတ်');
    fire.classList.add('on');
    words.say(FIELD.fire);
  }
  /** Something for the player to sit on too. */
  function seat(fx: number, fz: number) {
    scene.add(log);
    log.position.copy(at(fx, fz, 0.2));
    log.updateMatrixWorld(true);
  }
  function eat() {
    next('eat');
    hour = 17.75;
    bite = 0;
    const x = edge();
    hearth.removeFromParent();
    const g = F(x, him()), me = F(x, mine());
    grandpa.sit(g.x, g.z, OUT);
    stand(x - 0.1, neighbour() - 0.2, OUT);
    host.setPose(me.x, me.z, OUT);
    seat(x - 0.15, mine());
    plates.forEach((q, i) => { scene.add(q.g); q.g.position.copy(at(x + 0.42, i ? mine() : him(), SIT + (i ? 0.57 : 0.44))); q.g.updateMatrixWorld(true); });
  }

  const seated = () => phase === 'cook' || phase === 'eat' || phase === 'end';

  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  let shotOf = '';
  let drawn = 0;
  function view(cam: THREE.PerspectiveCamera) {
    if (phase === 'off' || (moving && phase === 'hello')) return;
    const x = edge(), z = plot.z, g = him();
    const me = { x: VILLAGE.x - p.x, z: VILLAGE.z - p.z };
    const clock = performance.now(), gone = Math.min(1, (clock - drawn) / 1000);
    drawn = clock;
    const aim = (name: string, a: [number, number, number], b: [number, number, number]) => {
      const from = at(a[0], a[1]).setY(VILLAGE.y + a[2]), to = at(b[0], b[1]).setY(VILLAGE.y + b[2]);
      const soft = name === shotOf ? 1 - Math.exp(-gone * 4.5) : 1;
      shotOf = name;
      eye.lerp(from, soft);
      look.lerp(to, soft);
    };
    if (phase === 'hello' || phase === 'seedlings') aim('hello', [x + 3.1, g + 1.5, 1.5], [x, g + 0.35, 0.5]);
    else if (phase === 'plough' || phase === 'sow' || phase === 'harvest') {
      const row = work.mine?.done ?? 0;
      // from behind Grandpa, and then walking along with the player
      if (row % 2 === 0) aim('wide', [x - 2.4, g + 2.6, 2.3], [x + 4 + (me.x - x) * 0.35, z + 0.6 + (me.z - z) * 0.5, 0.3]);
      else aim('near', [me.x + 1.2, me.z + (me.z > z ? -4.6 : 4.6), 1.9], [me.x + 0.2, me.z, 0.75]);
    } else if (phase === 'grow') aim('grow', [x - 3, g + 2.6, 2.1], [x + 6, z + 0.6, 0.4]);
    else if (phase === 'cook') { const k = fireAt(); aim('cook', [k.x + 2.5, k.z - 0.3, 1.25], [k.x - 0.1, k.z + 0.03, 0.5]); } else aim('eat', [x + 3.3 - Math.min(1, t / 22) * 0.8, g - 1.3, 1.2], [x, g - 0.35, 0.72]);
    host.me.root.visible = true;
    cam.position.copy(eye);
    cam.lookAt(look);
  }

  return {
    start, stop, view,
    get on() { return phase !== 'off'; },
    get phase() { return phase; },
    get plot() { return plot; },
    get seconds() { return total; },
    /** For trying one part of it: straight to the fire, or to the meal. */
    parts: { kitchen, eat, next },
    get pose() { return seated() ? 'sit' as const : null; },
    /** Space, or a click anywhere. */
    press() {
      if (phase === 'plough' || phase === 'sow' || phase === 'harvest') tempo.tap();
      else if (phase === 'cook') { heat = Math.min(1, heat + 0.13); audio.play('curse.fire', hearth.position, { level: 0.25 }); } else if (phase === 'grow' || phase === 'eat') words.skip();
    },
    update(dt: number, time: number) {
      if (phase === 'off') return;
      override.hour = hour;
      override.weather = weather;
      other.visible = false;
      bahla.update(dt, 0, 0, false);
      if (moving) return;
      t += dt;
      total += dt;
      if (phase === 'hello') {
        if (!said && t > 2.2) { said = 1; host.say(landed(() => { if (phase === 'hello') next('plough'); })); }
        // the talk was closed without an answer
        else if (said && t > 3.5 && !host.reading()) next('plough');
      } else if (phase === 'seedlings') {
        if (!said && t > 0.3) { said = 1; host.say(seedlings((down) => { upside = down; if (phase === 'seedlings') next('sow'); })); } else if (said && t > 2 && !host.reading()) next('sow');
      } else if (phase === 'plough') {
        ask('မြန်မြန်');
        if (labour('plough', 'plough', dt)) { ask(null); next('seedlings'); greet(); }
      } else if (phase === 'sow') {
        ask('မြန်မြန်');
        hour = sweep(8.5, 11, t / 25);
        if (labour('sow', 'sow', dt) && !words.busy) { ask(null); next('grow'); }
      } else if (phase === 'grow') grow(dt);
      else if (phase === 'harvest') {
        hour = sweep(15.6, 16.8, t / 25);
        ask('မြန်မြန်');
        if (labour('harvest', 'reap', dt) && !words.busy) cut(kitchen);
      } else if (phase === 'cook') cook(dt);
      else if (phase === 'eat') {
        hour = sweep(17.75, 18.25, t / 24);
        
        bite += dt;
        const left = Math.max(0.15, 1 - (bite % 7.5) / 7.5);
        for (const q of plates) q.rice.scale.set(0.7 + left * 0.3, left * 0.75, 0.7 + left * 0.3);
        // a long time without a word
        if (!said && t > 5) { said = 1; words.say(FIELD.eat); }
        if (said === 1 && !words.busy && t > 8) { said = 2; words.say(FIELD.own); }
        if (said === 2 && !words.busy) { next('end'); host.say(eaten(finish)); }
      } else if (phase === 'end') {
        
        if (t > 2 && !host.reading()) finish();
      }
      if (phase === 'cook') {
        flames.forEach((f, i) => { const k = 0.35 + heat * 1.5 + Math.sin(time * (9 + i) + i * 2) * 0.16; f.scale.set(0.8 + heat * 0.5, Math.max(0.15, k), 0.8 + heat * 0.5); f.position.y = 0.05 + 0.13 * f.scale.y; f.updateMatrixWorld(true); });
        puffs.forEach((o, i) => { const k = (time * 0.3 + i / puffs.length) % 1; o.position.set(Math.sin(i * 3 + time * 0.6) * 0.06 * (1 + k * 3), 0.6 + k * 1.2, Math.cos(i * 5) * 0.05); o.scale.setScalar(0.5 + k * 2); (o.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.22 * Math.min(1, rice * 3); o.updateMatrixWorld(true); });
      }
    },
  };
  function finish() {
    if (phase === 'off') return;
    // the evening they have had
    const now = game.minutes % 1440;
    if (now < 1085) game.pass(1085 - now);
    const me = F(edge() - 1, mine());
    stop();
    host.setPose(me.x, me.z, OUT);
    host.earn(first() ? PADDY : AGAIN, ['စပါးရောင်းရငွေ', 'The rest of the paddy, sold']);
    done();
  }
}
export type Rice = ReturnType<typeof createRice>;
