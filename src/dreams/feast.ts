import * as THREE from 'three';
import { audio } from '../audio';
import { Ride } from '../drive/ride';
import type { MoodHost, MoodThing } from '../mood/types';
import { soak } from '../paint/gear';
import { MATES } from '../paint/people';
import { FRIENDS } from '../race/friends';
import { override } from '../sky/state';
import { Avatar, type Look } from '../thazin/avatar';
import { F } from '../trip/layout';
import type { createBell } from './bell';
import { KID_LOOKS } from './ghost';
import { SIT, type Grandpa } from './grandpa';
import type { Captions } from './scenes';
import type { DreamState, Wish } from './state';
import { BICKER, daily, FEAST, handed, nameOf, planned, type Part, type Who } from './words';

// The birthday that closes the story. Everyone who was in one of the five
// dreams comes to the green by the bell; the old clock strikes, and he is a
// hundred. Then he has the bell rung once more, two, a pause and one, and this
// time there is an answer. Nothing in it can be failed. Afterwards the two of
// them stay by the bell and compete at something new every day, and the player
// writes a dream of their own on the blank page.

/** The middle of the table, on the open side of the green. */
const T = F(33.2, 127.6);
/** How far along the table the cake stands, so that he is seen behind it. */
const CAKE = 0.46, HIS = -0.35;
/** Just dark, with some red still in the sky. */
const EVENING = 18.9;
/** Where the two of them sit every day from then on. */
const HOME = { x: T.x + 7, z: T.z + 1 };
const at = (x: number, z: number) => ({ x: T.x + x, z: T.z + z });
/** To face the one who takes the picture, and to face the table from there. */
const OUT = Math.PI, IN = 0;
const towards = (q: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(q.x - to.x, q.z - to.z);

interface Guest { id: Who; body: Avatar; x: number; z: number; h: number; act: Avatar['act']; work: Avatar['work']; tall: number }
const PLACES: [Who, number, number][] = [
  ['bobo', -1.95, -1.45], ['chaw', 1.5, -1.6], ['sein', 2.25, -1.2], ['nay', 0.95, -1.05], ['lone', 3.05, -0.5],
  ['phoe', -2.7, -1.2], ['myint', -2.3, -2.2], ['kyi', -1.25, -2.3], ['thaung', -3.5, -0.6], ['bahla', 1.75, -2.25], ['chein', 3.55, -1.6],
  ['toe', -1.9, 0.95], ['ni', -1.1, 1.3], ['khwar', 1.1, 1.3], ['su', 1.9, 0.95],
];
const LOOK: Partial<Record<Who, Look>> = {
  bobo: FRIENDS.bobo.look, chaw: FRIENDS.chaw.look, sein: FRIENDS.sein.look, lone: FRIENDS.lone.look,
  phoe: MATES.phoe.look, myint: MATES.myint.look, kyi: MATES.kyi.look, thaung: MATES.thaung.look,
  nay: { outfit: 'longyi', shirt: '#c9b27a', longyi: '#3a2a3a', hat: false },
  bahla: { outfit: 'longyi', shirt: '#8a9a7a', longyi: '#4a3626', old: true, hat: false },
  chein: { outfit: 'longyi', old: true, shirt: '#f0ead8', longyi: '#27455c', jacket: '#6d2f34' },
};
const SPOTS = ['#1f6fd0', '#e0762a', '#1f6fd0', '#3aa35a'];

export interface Beat { go?(): void; say?: Part[]; hold?: number; until?(): boolean }
const el = (tag: string, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

export function createFeast(host: MoodHost, grandpa: Grandpa, words: Captions, bell: ReturnType<typeof createBell>, lady: Avatar, shade: THREE.Object3D, s: DreamState, keep: () => void, come: () => void, done: () => void) {
  const { scene, world, p } = host;
  let phase: 'off' | 'fade' | 'on' = 'off';
  let clock = 0;
  const day = () => Math.floor(host.game.minutes / 1440);
  const ground = (x: number, z: number) => world.surface(x, z);

  // ----- What the day needs, made while it is being talked over
  interface Stage { root: THREE.Group; guests: Guest[]; car: Ride; flames: THREE.Object3D[]; lamp: THREE.PointLight; lantern: THREE.Group; glow: THREE.PointLight; crown: THREE.Object3D; paper: THREE.InstancedMesh; bits: { x: number; y: number; z: number; v: number; s: number }[]; cake: Record<'tower' | 'rice', THREE.Group>; lights: Record<'paper' | 'stars', THREE.Group>; hats: Record<'crown' | 'flowers', THREE.Object3D> }
  let made: Stage | null = null;
  function make(): Stage {
    const root = new THREE.Group();
    const mat = (color: string, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const put = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const y = ground(T.x, T.z);
    root.position.set(T.x, y, T.z);
    root.visible = false;
    const wood = mat('#6e4526'), cream = mat('#fff3da', 0.6), pink = mat('#e9899b', 0.6), gold = mat('#f0bf45', 0.28, 0.75), leaf = mat('#3f7d3a', 0.7);
    // the table, with a red cloth
    put(root, new THREE.BoxGeometry(2.5, 0.06, 0.95), mat('#a3202c', 0.9), 0, 0.78, 0);
    put(root, new THREE.BoxGeometry(2.52, 0.34, 0.97), mat('#8c1d2b', 0.95), 0, 0.63, 0);
    for (const x of [-1.1, 1.1]) for (const z of [-0.38, 0.38]) put(root, new THREE.CylinderGeometry(0.035, 0.035, 0.78, 8), wood, x, 0.39, z);
    for (const [x, z] of [[-0.95, 0.15], [-0.62, -0.2], [-0.25, 0.24], [1, 0.05]]) { put(root, new THREE.CylinderGeometry(0.17, 0.12, 0.035, 20), cream, x, 0.83, z); for (let i = 0; i < 6; i++) put(root, new THREE.SphereGeometry(0.045, 10, 8), i % 2 ? pink : mat('#f4e2b0'), x + Math.cos(i) * 0.085, 0.875, z + Math.sin(i) * 0.085); }
    // what stands in the middle of it
    const flames: THREE.Object3D[] = [], fire = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb84e').multiplyScalar(2.6) });
    const candle = (to: THREE.Object3D, x: number, h: number, z: number, big = 1) => { put(to, new THREE.CylinderGeometry(0.009 * big, 0.009 * big, 0.09 * big, 6), mat(['#7ec8e0', '#f6d860', '#f29bb0', '#9ad08a'][flames.length % 4], 0.5), x, h + 0.045 * big, z); const f = new THREE.Mesh(new THREE.SphereGeometry(0.014 * big, 6, 5).scale(1, 2, 1), fire); f.position.set(x, h + 0.115 * big, z); to.add(f); flames.push(f); };
    const tower = new THREE.Group(), rice = new THREE.Group();
    for (const [r, h, yy, m] of [[0.36, 0.2, 0.91, cream], [0.26, 0.18, 1.1, pink], [0.16, 0.16, 1.27, cream]] as const) {
      put(tower, new THREE.CylinderGeometry(r, r, h, 40), m, 0, yy, 0);
      put(tower, new THREE.TorusGeometry(r, 0.018, 8, 44).rotateX(Math.PI / 2), gold, 0, yy + h / 2, 0);
      const n = Math.round(r * 60);
      for (let i = 0; i < n; i++) candle(tower, Math.cos(i / n * Math.PI * 2) * (r - 0.035), yy + h / 2, Math.sin(i / n * Math.PI * 2) * (r - 0.035));
    }
    candle(tower, 0, 1.35, 0, 2);
    put(rice, new THREE.CylinderGeometry(0.46, 0.46, 0.015, 9), leaf, 0, 0.82, 0);
    put(rice, new THREE.SphereGeometry(0.36, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1), new THREE.MeshStandardMaterial({ color: '#fdf8ea', roughness: 1 }), 0, 0.82, 0);
    for (let i = 0; i < 12; i++) put(rice, new THREE.SphereGeometry(0.04, 8, 6), i % 2 ? mat('#d86a3a') : leaf, Math.cos(i / 2) * 0.38, 0.85, Math.sin(i / 2) * 0.38);
    candle(rice, 0, 1.26, 0, 3);
    tower.position.x = rice.position.x = CAKE;
    root.add(tower, rice);
    // lights over the green, on four bamboo poles
    const poles = [[-5.4, -3.6], [5.4, -3.6], [5.2, 3.4], [-5.2, 3.9]];
    for (const [x, z] of poles) put(root, new THREE.CylinderGeometry(0.035, 0.05, 3.7, 8), mat('#b79a5a'), x, 1.85, z);
    const paper = new THREE.Group(), stars = new THREE.Group();
    const runs: [number, number][] = [[0, 1], [1, 2], [3, 0], [0, 2], [1, 3]];
    const string = new THREE.MeshBasicMaterial({ color: '#2a1c12' });
    runs.forEach(([a, b], r) => {
      const [ax, az] = poles[a], [bx, bz] = poles[b], sag = (k: number) => 3.6 - Math.sin(k * Math.PI) * 0.55, pts = Array.from({ length: 14 }, (_, i) => new THREE.Vector3(ax + (bx - ax) * i / 13, sag(i / 13), az + (bz - az) * i / 13));
      root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.008, 4), string));
      for (let i = 1; i < 7; i++) {
        const k = i / 7, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
        const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(['#ff8a3a', '#ffc24a', '#f2574a'][(i + r) % 3]).multiplyScalar(1.25) });
        const o = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1.2, 1), glow);
        o.position.set(x, sag(k) - 0.24, z);
        paper.add(o);
      }
      for (let i = 1; i < 20; i++) {
        const k = i / 20, o = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(['#ffd35a', '#ff6a5a', '#6ad0ff', '#8ae07a', '#ff9ae0'][(i + r) % 5]).multiplyScalar(1.9) }));
        o.position.set(ax + (bx - ax) * k, sag(k) - 0.05, az + (bz - az) * k);
        stars.add(o);
      }
    });
    root.add(paper, stars);
    const lamp = new THREE.PointLight('#ffbd78', 0, 17, 1.5);
    lamp.position.set(0, 2.9, 1.2);
    root.add(lamp);
    // on his head
    const crown = new THREE.Group();
    put(crown, new THREE.CylinderGeometry(0.118, 0.108, 0.05, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#f5c84a', roughness: 0.3, metalness: 0.7, side: THREE.DoubleSide }), 0, 0, 0);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; put(crown, new THREE.ConeGeometry(0.03, 0.09, 4), gold, Math.cos(a) * 0.116, 0.06, Math.sin(a) * 0.116); }
    const flowers = new THREE.Group();
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; put(flowers, new THREE.IcosahedronGeometry(0.032, 1), i % 3 ? mat('#fff6e0', 0.7) : mat('#f2b632', 0.7), Math.cos(a) * 0.112, 0.01 + (i % 2) * 0.012, Math.sin(a) * 0.122); }
    const head = new THREE.Group();
    head.add(crown, flowers);
    // what she carries
    const lantern = new THREE.Group();
    put(lantern, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc46a').multiplyScalar(2) }), 0, 0, 0);
    for (const yy of [-0.09, 0.09]) put(lantern, new THREE.CylinderGeometry(0.075, 0.075, 0.02, 12), wood, 0, yy, 0);
    const glow = new THREE.PointLight('#ffb45a', 0, 9, 1.5);
    lantern.add(glow);
    lantern.visible = false;
    scene.add(root, lantern);
    // paper falling
    const bits = Array.from({ length: 220 }, () => ({ x: 0, y: -1, z: 0, v: 0, s: Math.random() * 9 }));
    const scraps = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.09), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.08 }), bits.length);
    bits.forEach((_, i) => scraps.setColorAt(i, new THREE.Color(['#f5c84a', '#e2435a', '#4aa8e0', '#6cc070', '#f4f0e4'][i % 5])));
    scraps.frustumCulled = false;
    scraps.visible = false;
    root.add(scraps);

    const guests = PLACES.map(([id, x, z]): Guest => {
      const kid = KID_LOOKS.find((k) => k.id === id), body = new Avatar(kid?.look ?? LOOK[id]!);
      body.who = nameOf(id).split(' · ')[0];
      if (kid) body.root.scale.setScalar(kid.tall);
      body.root.visible = false;
      scene.add(body.root);
      const q = at(x, z);
      return { id, body, ...q, h: kid ? IN : OUT, act: null, work: 'none', tall: kid?.tall ?? 1 };
    });
    // the paint never quite came out
    ['phoe', 'myint', 'kyi', 'thaung'].forEach((id, i) => { const g = guests.find((q) => q.id === id)!; for (const [a, b] of [[1, 0.14], [-1, 0.27]]) g.body.upper.add(soak(g.body.upper, a, b, SPOTS[i])); });
    const car = new Ride('feast-hintha', 'car', '#c8871b', ['ရွှေဟင်္သာ', 'The Golden Hintha'], false, T.x - 15, T.z + 3, -Math.PI / 2, 'muscle');
    car.root.visible = false;
    scene.add(car.root);
    return { root, guests, car, flames, lamp, lantern, glow, crown: head, paper: scraps, bits, cake: { tower, rice }, lights: { paper, stars }, hats: { crown, flowers } };
  }
  function strike() {
    if (!made) return;
    for (const g of made.guests) g.body.root.removeFromParent();
    for (const o of [made.root, made.lantern, made.car.root, made.crown]) o.removeFromParent();
    made = null;
  }

  // ----- On the screen
  const hint = el('div', 'dream-hint feast-hint');
  const said = el('b'), small = el('small');
  hint.append(el('kbd', '', 'Space'), said, small);
  const flash = el('div', 'feast-flash');
  document.body.append(hint, flash);
  let press: (() => void) | null = null;
  function ask(my: string, en: string, go: () => void) { said.textContent = my; small.textContent = en; hint.classList.add('on'); press = go; }
  function unask() { press = null; hint.classList.remove('on'); }

  // ----- How it goes: one thing after another
  let beats: Beat[] = [], now: Beat | null = null, left = 0;
  const cam = { from: new THREE.Vector3(), to: new THREE.Vector3(), look: new THREE.Vector3(), lookTo: new THREE.Vector3(), t: 0, over: 1 };
  const V = (v: [number, number, number]) => new THREE.Vector3(T.x + v[0], ground(T.x, T.z) + v[1], T.z + v[2]);
  /** The picture: from where, at what, and where it drifts to. */
  function shot(from: THREE.Vector3, look: THREE.Vector3, to = from, lookTo = look, over = 9) { Object.assign(cam, { t: 0, over }); cam.from.copy(from); cam.look.copy(look); cam.to.copy(to); cam.lookTo.copy(lookTo); }
  const view = (from: [number, number, number], look: [number, number, number], to?: [number, number, number], over = 9) => shot(V(from), V(look), to ? V(to) : undefined, undefined, over);
  const who = (id: Who) => made!.guests.find((g) => g.id === id)!;
  const react = (id: Who, g: Parameters<Avatar['react']>[0], n = 2) => who(id).body.react(g, n);
  const close = (id: Who, d = 1.7) => { const g = who(id), yy = 1.5 * g.tall; view([g.x - T.x + 0.35, yy + 0.1, g.z - T.z + (g.h === OUT ? d : -d)], [g.x - T.x, yy - 0.28, g.z - T.z]); };
  const all = (f: (g: Guest, i: number) => void) => made!.guests.forEach(f);
  const KIDS: Who[] = ['toe', 'ni', 'khwar', 'su'];
  const clap: Avatar['act'] = ({ arms }) => { const k = 0.5 + 0.5 * Math.sin(clock * 13); for (const a of arms) { a.shoulder.rotation.set(1.05, 0, -a.side * (0.12 + k * 0.22)); a.elbow.rotation.x = 0.95; } };
  const cheer: Avatar['act'] = ({ body, arms }) => { body.position.y += Math.abs(Math.sin(clock * 6)) * 0.07; for (const a of arms) { a.shoulder.rotation.set(2.7, 0, a.side * (0.3 + 0.15 * Math.sin(clock * 12))); a.elbow.rotation.x = 0.25; } };
  const lurch: Avatar['act'] = ({ upper, head, arms }) => { upper.rotation.z = Math.sin(clock * 2) * 0.12; head.rotation.z = Math.sin(clock * 1.6) * 0.25; for (const a of arms) { a.shoulder.rotation.set(1.4, 0, a.side * 0.1); a.elbow.rotation.x = 0.15; } };
  function confetti() { made!.paper.visible = true; for (const b of made!.bits) Object.assign(b, { x: (Math.random() - 0.5) * 9, y: 3.5 + Math.random() * 3.5, z: (Math.random() - 0.5) * 6 - 0.6, v: 0.55 + Math.random() * 0.5 }); }
  /** He is put there, and with whatever is on his head. */
  function him(x: number, z: number, h: number) { grandpa.away(); grandpa.place(x, z, h); }
  const me = (x: number, z: number, h: number) => host.setPose(x, z, h);

  let chosen: NonNullable<DreamState['feast']> = { cake: 'tower', light: 'paper', hat: 'crown' };
  let pose: Avatar['work'] | null = null, drive = 0, blown = false, candles = false;
  let strokes: number[] = [], ladyAt: { x: number; z: number; h: number; to: { x: number; z: number } | null; v: number } | null = null;

  /** The bell: two, a pause, and one. Too soon is only told, and does not count. */
  function ring() {
    const last = strokes[strokes.length - 1] ?? -9, gap = clock - last;
    if (gap < 0.9) return;
    bell.strike();
    pose = 'push';
    if (strokes.length === 2 && gap < 2.2) { words.say(FEAST.early); return; }
    strokes.push(clock);
    if (strokes.length === 2) { said.textContent = 'ခဏရပ်… ပြီးမှ တစ်ချက်'; small.textContent = 'Wait… then once more'; words.say(FEAST.pause); }
    if (strokes.length === 3) unask();
  }
  function snap(save: boolean) {
    flash.classList.remove('on');
    void flash.offsetWidth;
    flash.classList.add('on');
    audio.play('curse.crack', null, { level: 0.5, rate: 2.2 });
    if (save) wanted = true;
  }
  let wanted = false;
  /** The picture just drawn, small enough to be kept with the rest of this life. */
  function develop() {
    const from = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!from) return;
    const c = document.createElement('canvas'), w = 720, h = 480, k = Math.max(w / from.width, h / from.height);
    c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(from, (w - from.width * k) / 2, (h - from.height * k) / 2, from.width * k, from.height * k);
    try { s.album = c.toDataURL('image/jpeg', 0.8); keep(); } catch { /* not to be had in this browser */ }
  }

  function party(): Beat[] {
    const river = (): THREE.Vector3 => V([14, 1.3, 2]);
    return [
      // ----- They come
      { go: () => { view([1.5, 2.3, 8.6], [0, 1.5, -2.5], [-0.6, 1.9, 7.2], 12); words.title(...FEAST.title); audio.play('fest.drum', null, { level: 0.8 }); }, hold: 4 },
      { go: () => { drive = 0.001; made!.car.root.visible = true; view([-3.6, 1.5, 6.4], [-9, 0.9, 2.6], [-2.8, 1.7, 6.2], 6); audio.play('horn.car', { x: T.x - 12, y: p.y + 1, z: T.z + 3 }); }, say: FEAST.car, until: () => drive >= 1 },
      { go: () => { him(T.x - 4.6, T.z + 1.2, towards({ x: T.x - 4.6, z: T.z + 1.2 }, T)); all((g) => { g.act = g.act === lurch ? lurch : clap; }); grandpa.walk([at(-3.5, 1.6), at(-3, 0.2), at(-0.95, -1.25)].slice(0, 1), 1.05, () => {}); view([-1.4, 1.7, 3.4], [-4.3, 1.25, 1.2]); }, say: FEAST.hello, hold: 0.6 },
      { go: () => { him(T.x + HIS, T.z - 1.05, OUT); all((g) => { g.act = g.act === lurch ? lurch : null; }); view([-1.1, 1.75, 2.3], [-2.9, 1.3, -1.2], [-1.5, 1.7, 1.9]); react('phoe', 'bow'); react('myint', 'laugh', 3); }, say: FEAST.elders },
      { go: () => { all((g) => { if (KIDS.includes(g.id)) g.h = OUT; }); view([0.5, 1.05, 4.3], [0, 0.72, 1.1], [-0.2, 1.1, 3.7]); }, say: FEAST.kids },
      { go: () => { all((g) => { if (KIDS.includes(g.id)) g.h = IN; }); close('nay'); react('nay', 'point', 2.5); }, say: FEAST.leaf },
      { go: () => { close('lone'); react('lone', 'spirited', 4); }, say: FEAST.judge, hold: 0.3 },
      // ----- A hundred
      { go: () => { view([3.95, 1.62, -0.05], [3.55, 1.25, -1.6]); }, say: FEAST.tick },
      { go: () => { view([0.25, 1.7, 1.7], [0, 1.08, -1.05], [0, 1.6, 1.35], 8); grandpa.body.react('think', 3); }, say: FEAST.wish },
      { go: () => ask('ဖယောင်းတိုင် အတူမှုတ်မယ်', 'Blow out the candles together', () => { unask(); blown = true; candles = false; audio.play('curse.whoosh', null, { level: 0.5, rate: 1.5 }); }), until: () => blown, hold: 0.9 },
      { go: () => { audio.play('bell.gong', null, { level: 1 }); words.title('၉၉ → ၁၀၀', 'ninety-nine, and now a hundred'); view([0, 1.9, 5.4], [0, 1.35, -1.3], [0, 2.2, 6.6], 8); confetti(); all((g) => { g.act = cheer; }); audio.play('fest.drum', null, { level: 1 }); }, hold: 2.4 },
      { say: FEAST.hundred, hold: 1 },
      // ----- He looks to the river
      { go: () => { all((g) => { g.act = null; }); grandpa.body.react('sad', 5); him(T.x + HIS, T.z - 1.05, towards(at(HIS, -1.05), river())); view([0.35, 1.62, 0.45], [HIS, 1.3, -1.05], [0.2, 1.6, 0.2], 8); }, hold: 2.6 },
      { say: FEAST.askBell, hold: 0.4 },
      { go: () => { dark(() => { const a = bell.spot(-0.15, 2.9), b = bell.spot(1.25, 2.5); me(a.x, a.z, a.h); him(b.x, b.z, b.h); shot(bell.spot(-3.3, -0.9, 1.6).v, bell.spot(0.1, 1.3, 1.4).v, bell.spot(-2.3, 0.3, 1.6).v, bell.spot(0.1, 1.9, 1.1).v, 16); strokes = []; ask('ခေါင်းလောင်း ထိုးမယ် · နှစ်ချက်၊ ခဏရပ်၊ တစ်ချက်', 'Strike the bell: two, wait, one', ring); }); }, until: () => phase === 'on' && strokes.length === 3, hold: 5.2 },
      { go: () => { grandpa.body.react('sad', 6); }, hold: 2 },
      { say: FEAST.silence, hold: 1.6 },
      // a pot lid, a long way off
      { go: () => lid(), hold: 1.15 }, { go: () => lid(), hold: 2.6 }, { go: () => { lid(); grandpa.body.react('startle', 2); }, hold: 2 },
      { say: FEAST.heard, hold: 0.4 },
      // ----- And she comes
      { go: () => dark(() => {
        me(T.x - 1.35, T.z - 1.15, towards(at(-1.35, -1.15), at(13, 3)));
        him(T.x + 0.1, T.z + 2.1, towards(at(0.1, 2.1), at(13, 3)));
        all((g) => { g.h = towards(g, at(13, 3)); if (KIDS.includes(g.id)) { g.z = T.z + 0.2 + KIDS.indexOf(g.id) * 0.32; g.x = T.x - 2.1 - KIDS.indexOf(g.id) * 0.45; } });
        const a = at(12.5, 3.2);
        ladyAt = { ...a, h: towards(a, at(1.35, 2.1)), to: at(1.35, 2.1), v: 1.35 };
        made!.lantern.visible = true;
        made!.lamp.position.set(0.7, 3.3, 5.2);
        view([-1.5, 1.72, 2.9], [7, 1.2, 2.5], [-1.2, 1.66, 3.1], 9);
      }), until: () => phase === 'on' && !!ladyAt && !ladyAt.to, hold: 0.9 },
      { go: () => { grandpa.at.h = towards(at(0.1, 2.1), at(1.35, 2.1)); view([0.7, 1.55, 4.15], [0.72, 1.3, 2.1], [0.7, 1.5, 3.75], 14); }, say: FEAST.meet, hold: 0.5 },
      { go: () => { all((g) => { g.body.react('laugh', 4); g.h = towards(g, at(0.7, 2.1)); }); view([0.7, 1.9, 5.4], [0.5, 1.2, 0]); audio.play('fest.drum', null, { level: 0.7 }); confetti(); }, hold: 2.6, say: FEAST.laugh },
      // ----- The photograph
      { go: () => { who('lone').h = OUT; close('lone', 1.2); }, say: FEAST.cheese, hold: 0.3 },
      { go: () => { view([2.9, 1.52, 0.1], [3.05, 1.5, -0.5]); }, hold: 0.5 },
      { go: () => snap(false), hold: 1.1 },
      { go: () => { line(); view([0, 1.66, 5], [0, 1.12, 0]); }, say: FEAST.turned },
      { go: () => ask('ဓာတ်ပုံ ရိုက်မယ်', 'Take the photograph', () => { unask(); blown = false; all((g) => { g.act = g.id === 'bobo' || KIDS.includes(g.id) ? cheer : null; }); confetti(); }), until: () => !blown, hold: 1.1 },
      { go: () => snap(true), hold: 2.2 },
      // ----- The blank page
      { go: () => { him(T.x - 0.35, T.z + 2.2, towards(at(-0.35, 2.2), at(0.75, 2.5))); me(T.x + 0.75, T.z + 2.5, towards(at(0.75, 2.5), at(-0.35, 2.2))); view([0.1, 1.62, 4.7], [0.2, 0.72, 2.3]); host.say(handed((w) => { choose(w); chose = true; })); chose = false; }, until: () => chose },
      { go: () => { view([2.6, 2.1, 7.2], [0, 1.3, 0], [3.4, 2.9, 9.8], 9); all((g) => { g.act = clap; }); words.title(...FEAST.end); audio.play('bell.temple', null, { level: 0.9 }); }, hold: 5 },
    ];
  }
  let chose = false, held = false;
  const lid = () => audio.play('bell.small', { x: T.x + 22, y: p.y + 1, z: T.z + 2 }, { level: 1.6, rate: 0.55 });
  /** Everyone in their places for it, the two of them in the middle. */
  function line() {
    him(T.x - 0.42, T.z + 0.95, OUT);
    ladyAt = { ...at(0.42, 0.95), h: OUT, to: null, v: 0 };
    me(T.x - 1.4, T.z + 0.8, OUT);
    made!.lantern.visible = false;
    made!.lamp.position.set(0, 2.7, 4.4);
    all((g) => { const i = PLACES.findIndex((q) => q[0] === g.id), k = KIDS.indexOf(g.id); Object.assign(g, k >= 0 ? at([-2.15, -0.92, 0.98, 2.15][k], 1.7) : at(PLACES[i][1], PLACES[i][2]), { h: OUT }); g.act = null; });
    const l = who('lone');
    Object.assign(l, at(1.5, 0.9));
    l.body.react('wave', 9);
    blown = true;
  }
  /** Behind the dark, between two places. */
  function dark(f: () => void) { phase = 'fade'; host.behindFade(() => { f(); phase = 'on'; }); }

  function start() {
    if (phase !== 'off') return;
    made ??= make();
    host.say(planned((f) => { chosen = f; begin(); }, () => { if (phase === 'off') strike(); }));
  }
  function begin() {
    phase = 'fade';
    host.behindFade(() => {
      const m = made ??= make();
      if (!s.along) come();
      host.dismount();
      s.feast = chosen;
      keep();
      bell.crowd(true);
      m.root.visible = true;
      m.lamp.intensity = 46;
      for (const [k, o] of Object.entries(m.cake)) o.visible = k === chosen.cake;
      for (const [k, o] of Object.entries(m.lights)) o.visible = k === chosen.light;
      for (const [k, o] of Object.entries(m.hats)) o.visible = k === chosen.hat;
      grandpa.body.joints.head.add(m.crown);
      m.crown.position.set(0, 0.112, 0.008);
      m.crown.scale.set(0.94, 0.72, 1);
      for (const g of m.guests) { g.body.root.visible = true; if (KIDS.includes(g.id)) { g.body.haunted = 1; g.act = lurch; } }
      me(T.x - 1.15, T.z - 1.2, OUT);
      grandpa.away();
      candles = true; blown = false; drive = 0; pose = null; ladyAt = null;
      beats = party();
      now = null;
      phase = 'on';
    });
  }
  function choose(w: Wish) { s.mine = w; keep(); }
  function finish() {
    phase = 'fade';
    host.behindFade(() => {
      unask();
      strike();
      phase = 'off';
      override.hour = null;
      override.weather = null;
      bell.crowd(false);
      s.party = day();
      s.along = false;
      keep();
      grandpa.away();
      ladyAt = null;
      shade.removeFromParent();
      settle();
      done();
      host.persist();
    });
  }

  // ----- Every day after that
  let home: THREE.Group | null = null, near = false, turn = 0, seated = false;
  function settle() {
    if (!home) {
      home = new THREE.Group();
      const m = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
      const put = (g: THREE.BufferGeometry, c: string, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m(c)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; home!.add(o); };
      put(new THREE.CylinderGeometry(0.42, 0.34, 0.5, 18), '#7b5a3a', 0, 0.25, 0);
      put(new THREE.BoxGeometry(0.46, 0.03, 0.46), '#3b2415', 0, 0.515, 0);
      for (let i = 0; i < 16; i++) if ((i + (i >> 2)) % 2) put(new THREE.BoxGeometry(0.1, 0.006, 0.1), '#e8d7b0', (i % 4 - 1.5) * 0.105, 0.532, ((i >> 2) - 1.5) * 0.105);
      for (let i = 0; i < 7; i++) put(new THREE.CylinderGeometry(0.035, 0.035, 0.022, 14), i % 2 ? '#b3202e' : '#fff3da', (i * 5 % 4 - 1.5) * 0.105, 0.546, (i * 3 % 4 - 1.5) * 0.105);
      put(new THREE.CylinderGeometry(0.2, 0.23, 0.42, 14), '#7b5a3a', 0.95, 0.2, 0);
      home.position.set(HOME.x, ground(HOME.x, HOME.z), HOME.z);
      scene.add(home);
    }
    seated = false;
  }
  if (s.party !== undefined) settle();
  const pair: MoodThing = {
    id: 'dream-pair', r: 1.1,
    pos: () => (s.party === undefined || phase !== 'off' ? null : new THREE.Vector3(HOME.x + 0.95, ground(HOME.x, HOME.z) + 1, HOME.z)),
    name: () => nameOf('khin'),
    state: () => 'အဖိုးရဲ့ ပြိုင်ဘက် · Grandpa’s rival',
    menu: () => [{ my: 'ဒီနေ့ ဘာပြိုင်နေကြတာလဲ', en: 'What is today’s contest?', ok: true, go: () => { lady.react('laugh', 2); host.say(daily(day(), s.along)); } }],
  };

  return {
    start, pair,
    get on() { return phase !== 'off'; },
    get pose() { return pose; },
    /** All five have come true, and it has not been held yet. */
    get due() { return s.done.length >= 5 && s.party === undefined; },
    /** He is at home by the bell, whenever he is not out with the player. */
    get home() { return s.party !== undefined; },
    key(code: string) {
      if (['Space', 'Enter', 'KeyE'].includes(code)) { if (press) press(); else words.skip(); }
      return true;
    },
    click() { if (press) press(); else words.skip(); },

    update(dt: number, idle: boolean) {
      clock += dt;
      if (phase === 'off') {
        if (!home) return;
        const d = Math.hypot(p.x - HOME.x, p.z - HOME.z), y = ground(HOME.x, HOME.z);
        home.visible = d < 140;
        if (!idle) return;
        lady.root.visible = d < 140;
        if (lady.root.visible) {
          lady.work = 'sit';
          lady.lounging = true;
          lady.root.position.set(HOME.x + 0.95, y + SIT, HOME.z);
          lady.root.rotation.set(0, Math.PI / 2, 0);
          lady.update(dt, 0, 0, false);
        }
        if (!s.along && (!seated || !grandpa.here)) { grandpa.away(); grandpa.sit(HOME.x - 0.95, HOME.z, -Math.PI / 2); seated = true; }
        if (s.along) seated = false;
        if (d > 16) near = false;
        else if (d < 6.5 && !near && !s.along && !words.busy && !host.reading()) { near = true; words.say(BICKER[turn++ % BICKER.length]); lady.react('point', 2); }
        return;
      }
      const m = made;
      if (!m) return;
      // the clock outside would bring its own light
      if (m.root.visible) { override.hour = EVENING; override.weather = 'clear'; }
      // ----- the next thing
      if (phase === 'on') {
        if (left > 0) left -= dt;
        if (!now || (!words.busy && (now.until?.() ?? true) && left <= 0)) {
          if (now?.until && now.hold && left <= 0 && !held) { held = true; left = now.hold; } else {
            now = beats.shift() ?? null;
            held = false;
            if (!now) { finish(); return; }
            left = now.until ? 0 : now.hold ?? 0;
            now.go?.();
            if (now?.say) words.say(now.say);
          }
        }
      }
      if (pose && clock - (strokes[strokes.length - 1] ?? 0) > 0.55) pose = null;
      cam.t += dt;
      // ----- everything that moves
      m.flames.forEach((f, i) => { f.visible = candles; f.scale.y = 1 + Math.sin(clock * 11 + i * 1.7) * 0.25; });
      m.lights.paper.children.forEach((o, i) => { o.rotation.z = Math.sin(clock * 0.9 + i) * 0.08; });
      m.lamp.intensity = 46 + Math.sin(clock * 7) * 1.5;
      if (drive > 0 && drive < 1) {
        drive = Math.min(1, drive + dt / 3.4);
        const k = 1 - (1 - drive) ** 2, x = T.x - 15 + k * 8.4, moved = x - m.car.body.x;
        m.car.body.x = x;
        host.drive.carry(m.car, dt, moved);
      }
      if (m.paper.visible) {
        const o = new THREE.Object3D();
        let up = false;
        m.bits.forEach((b, i) => { b.y -= b.v * dt; if (b.y > 0.02) up = true; else b.y = Math.max(b.y, 0.015); o.position.set(b.x + Math.sin(clock + b.s) * 0.2, b.y, b.z); o.rotation.set(b.y > 0.02 ? clock * 3 + b.s : Math.PI / 2, b.s + clock, b.s); if (b.y <= 0.02) o.rotation.set(Math.PI / 2, 0, b.s); o.updateMatrix(); m.paper.setMatrixAt(i, o.matrix); });
        if (up) m.paper.instanceMatrix.needsUpdate = true;
      }
      for (const g of m.guests) {
        const b = g.body;
        b.act = g.act;
        b.work = g.work;
        b.root.position.set(g.x, ground(g.x, g.z), g.z);
        b.root.rotation.set(0, g.h, 0);
        b.update(dt, 0, 0, false);
      }
      if (ladyAt) {
        const l = ladyAt;
        let moved = 0;
        if (l.to) { const dx = l.to.x - l.x, dz = l.to.z - l.z, d = Math.hypot(dx, dz); moved = Math.min(d, l.v * dt); if (d < 0.05) { l.to = null; l.h = towards(l, at(0.1, 2.1)); } else { l.x += dx / d * moved; l.z += dz / d * moved; } }
        const y = ground(l.x, l.z);
          lady.root.visible = true;
        lady.work = 'none';
        lady.root.position.set(l.x, y, l.z);
        lady.root.rotation.set(0, l.h, 0);
        lady.update(dt, moved, moved / Math.max(dt, 1e-3), false);
        lady.act = m.lantern.visible ? ({ arms }) => { const a = arms[0]; a.shoulder.rotation.set(0.7, 0, 0); a.elbow.rotation.x = 0.75; } : null;
        lady.joints.wrist.getWorldPosition(m.lantern.position);
        m.lantern.position.y -= 0.2;
        m.glow.intensity = m.lantern.visible ? 11 : 0;
      } else lady.root.visible = false;
    },

    view(c: THREE.PerspectiveCamera) {
      if (phase !== 'on') return;
      const k = THREE.MathUtils.smoothstep(Math.min(1, cam.t / cam.over), 0, 1);
      c.position.lerpVectors(cam.from, cam.to, k);
      c.lookAt(new THREE.Vector3().lerpVectors(cam.look, cam.lookTo, k));
      // what is drawn now is still there when this frame's work is over
      if (wanted) { wanted = false; queueMicrotask(develop); }
    },
    debug: { get phase() { return phase; }, get made() { return made; }, get left() { return beats.length; }, get strokes() { return strokes; }, get press() { return press; }, begin, finish, skipTo(n: number) { beats.splice(0, n); now = null; left = 0; words.clear(); }, chosen: () => chosen },
  };
}

