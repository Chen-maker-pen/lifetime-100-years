import * as THREE from 'three';
import { audio } from '../audio';
import type { T2 } from '../living/missions';
import type { MoodHost } from '../mood/types';
import { override, sky } from '../sky/state';
import { Avatar, type Look } from '../thazin/avatar';
import { F, type P2 } from '../trip/layout';
import { SIT, type Grandpa } from './grandpa';
import type { Captions } from './scenes';
import type { DreamState } from './state';
import { asleep, boo, fireside, nameOf, retold, TALE, type Ask, type Part, type Telling, type Who } from './words';
import './ghost.css';

// The dream of the ghost story. Grandpa tells it by a fire on the green, to
// four children who do not believe a word, and the player is in it: five lamps
// to light before the night is over, and whatever Grandpa says happens. The
// children argue, he corrects himself, and the dead have to keep up with it.
// Three times caught and the children have fallen asleep, as they always did.

/** The fire, on the open side of the green. */
const FIRE = F(33.2, 127.6);
/** Where each lamp stands, in metres from it, in the order he thinks of them: always across the green, and the first in plain sight. */
const LAMPS: [number, number][] = [[4, 12], [-10, 6], [13, -3], [-13, 15], [8, 5]];
/** Seconds beside a lamp before it burns. */
const KINDLE = 1;
const HEARTS = 3;
const ASK_FOR = 10;

export const KID_LOOKS: { id: Who; look: Look; x: number; z: number; tall: number }[] = [
  { id: 'toe', look: { outfit: 'longyi', model: 'man', shirt: '#d8862e', longyi: '#2c4a3a', hat: false, skin: '#a87250' }, x: -1.55, z: 1.15, tall: 0.66 },
  { id: 'ni', look: { outfit: 'longyi', model: 'woman', shirt: '#d65a7c', longyi: '#3b3566', hat: false, skin: '#bb8660' }, x: -0.55, z: 1.75, tall: 0.62 },
  { id: 'khwar', look: { outfit: 'longyi', model: 'man', shirt: '#6a9fd0', longyi: '#5a3b2a', hat: false, skin: '#8e5c3d' }, x: 0.55, z: 1.75, tall: 0.58 },
  { id: 'su', look: { outfit: 'longyi', model: 'woman', shirt: '#e6c34a', longyi: '#7a2f4a', hat: false, skin: '#a87250' }, x: 1.55, z: 1.15, tall: 0.7 },
];
const DEAD: Look[] = [
  { outfit: 'longyi', model: 'man', shirt: '#8a9a6a', longyi: '#4a3a2a', hat: false }, { outfit: 'longyi', model: 'woman', shirt: '#c9788a', longyi: '#3c4a6a', hat: false },
  { outfit: 'longyi', model: 'farmer', shirt: '#7d93a8', longyi: '#5a3b2a', hat: false }, { outfit: 'longyi', model: 'auntie', shirt: '#e8d3cf', longyi: '#5b2f3f', hat: false },
  { outfit: 'longyi', model: 'man', shirt: '#b8a46a', longyi: '#2f3f52', hat: false }, { outfit: 'longyi', model: 'woman', shirt: '#8fae7c', longyi: '#5a2f4a', hat: false },
  { outfit: 'longyi', model: 'farmer', shirt: '#a85a4a', longyi: '#33302c', hat: false },
];
const ELDER: Look = { outfit: 'longyi', shirt: '#f1ede2', longyi: '#4b3a2c', jacket: '#b89c6a', old: true, hat: false };

type Doing = 'chase' | 'feet' | 'dance' | 'fish' | 'listen' | 'away' | 'grumble' | 'stare';
interface Ghoul { body: Avatar; x: number; z: number; h: number; size: number; want: number; on: boolean; rise: number; doing: Doing; side: number; sideT: number; seed: number; elder: boolean; groan: number }
interface Step { say?: Part[]; go?: () => void; ask?: Ask; hold?: number }

const el = (tag: string, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createGhost(host: MoodHost, grandpa: Grandpa, words: Captions, s: DreamState, keep: () => void, come: () => void, done: () => void) {
  const { scene, world, p } = host;
  let phase: 'off' | 'fade' | 'circle' | 'talk' | 'tale' | 'caught' | 'dawn' | 'scream' | 'alone' | 'twig' | 'sleepy' = 'off';
  let t = 0;
  let hour: number | null = null;
  const ground = (x: number, z: number) => world.surface(x, z);
  const from = (x: number, z: number): P2 => ({ x: FIRE.x + x, z: FIRE.z + z });

  // ----- What is only here for this, and only once it is wanted
  interface Stage { root: THREE.Group; flames: THREE.Mesh[]; fire: THREE.PointLight; torch: THREE.PointLight; kids: { body: Avatar; id: Who; x: number; z: number; h: number; run: number }[]; ghouls: Ghoul[]; lamps: { at: P2; g: THREE.Group; flame: THREE.Mesh; glow: THREE.Sprite; beam: THREE.Mesh; lit: number }[]; fish: THREE.Group }
  let made: Stage | null = null;
  function make(): Stage {
    const root = new THREE.Group();
    scene.add(root);
    const mat = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = root) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const y = ground(FIRE.x, FIRE.z);
    const hearth = new THREE.Group();
    hearth.position.set(FIRE.x, y, FIRE.z);
    root.add(hearth);
    const bark = mat('#4a3322'), stone = mat('#7d776c');
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; put(new THREE.IcosahedronGeometry(0.13, 0), stone, Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55, hearth).rotation.set(i, i * 2, 0); }
    for (let i = 0; i < 6; i++) { const o = put(new THREE.CylinderGeometry(0.04, 0.05, 0.85, 7), bark, 0, 0.22, 0, hearth); o.rotation.set(0.95, i * Math.PI / 3, 0, 'YXZ'); }
    const flames = Array.from({ length: 12 }, (_, i) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.62, 8), new THREE.MeshBasicMaterial({ color: ['#ffd45a', '#ff9a2c', '#ff6a1c'][i % 3], transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      const a = i * 2.4, r = (i % 4) * 0.08;
      f.position.set(Math.cos(a) * r, 0.34, Math.sin(a) * r);
      hearth.add(f);
      return f;
    });
    const fire = new THREE.PointLight('#ff9a4a', 30, 16, 1.6);
    fire.position.set(FIRE.x, y + 1.1, FIRE.z);
    const torch = new THREE.PointLight('#ffc27a', 0, 11, 1.5);
    root.add(fire, torch);
    // logs to sit on
    const seats = [...KID_LOOKS.map((k) => [k.x, k.z]), [0, -1.75], [2.15, -0.5]];
    for (const [x, z] of seats) { const q = from(x, z); put(new THREE.CylinderGeometry(0.19, 0.22, 0.36, 12), bark, q.x, ground(q.x, q.z) + 0.16, q.z); }

    const kids = KID_LOOKS.map((k) => { const body = new Avatar(k.look); body.who = nameOf(k.id).split(' · ')[0]; body.root.scale.setScalar(k.tall); scene.add(body.root); const q = from(k.x, k.z); return { body, id: k.id, x: q.x, z: q.z, h: 0, run: 0 }; });
    const ghouls: Ghoul[] = [...DEAD, ELDER].map((look, i) => { const body = new Avatar(look), elder = i === DEAD.length; body.haunted = 1; if (elder) body.who = nameOf('phoe').split(' · ')[0]; body.root.visible = false; scene.add(body.root); return { body, x: 0, z: 0, h: 0, size: 1, want: 1, on: false, rise: 0, doing: 'chase', side: i % 2 ? 1 : -1, sideT: 0, seed: i * 1.7, elder, groan: 2 + i }; });
    const glowMap = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#ffffffe6'); r.addColorStop(0.3, '#ffffff55'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const fadeMap = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d')!, r = g.createLinearGradient(0, 0, 0, 64); r.addColorStop(0, '#000'); r.addColorStop(1, '#fff'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const lamps = LAMPS.map(([x, z]) => {
      const at = host.clear(from(x, z)), g = new THREE.Group();
      g.position.set(at.x, ground(at.x, at.z), at.z);
      put(new THREE.CylinderGeometry(0.05, 0.07, 1.05, 8), bark, 0, 0.52, 0, g);
      put(new THREE.CylinderGeometry(0.19, 0.11, 0.1, 14), mat('#9a5a38'), 0, 1.08, 0, g);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6).scale(1, 2.1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb24a').multiplyScalar(3) }));
      flame.position.y = 1.26;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: '#ff9a3a', transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(4.2);
      glow.position.y = 1.25;
      // what is still to be lit shows from anywhere
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.3, 7, 20, 1, true).translate(0, 3.5, 0), new THREE.MeshBasicMaterial({ map: fadeMap, color: '#ff9426', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }));
      g.add(flame, glow, beam);
      root.add(g);
      return { at, g, flame, glow, beam, lit: 0 };
    });
    const fish = new THREE.Group();
    put(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), bark, 0, 0.75, 0, fish);
    for (let i = 0; i < 4; i++) { const o = put(new THREE.SphereGeometry(0.11, 10, 6).scale(0.35, 1.9, 0.9), mat('#c9a263', 0.6), (i - 1.5) * 0.2, 1.22, 0, fish); o.rotation.z = (i - 1.5) * 0.1; }
    put(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6).rotateZ(Math.PI / 2), bark, 0, 1.45, 0, fish);
    fish.visible = false;
    root.add(fish);
    return { root, flames, fire, torch, kids, ghouls, lamps, fish };
  }
  function strike() {
    if (!made) return;
    for (const a of [...made.kids, ...made.ghouls]) a.body.root.removeFromParent();
    made.root.removeFromParent();
    made = null;
  }

  // ----- On the screen
  const hud = el('div', 'tale-hud'), lights = el('b'), hearts = el('span');
  hud.append(lights, hearts);
  const page = el('div', 'tale-page');
  const box = el('div', 'tale-ask');
  hud.hidden = page.hidden = box.hidden = true;
  document.body.append(page, hud, box);
  const note = el('div', 'tale-note');
  document.body.append(note);
  function tell(text: T2 | null) { note.replaceChildren(...(text ? [el('b', '', text[0]), el('small', '', text[1])] : [])); note.classList.toggle('on', !!text); }

  // ----- The tale itself
  // Until he has made up his mind how many there are, and for a moment after
  // each fright, they come close and no closer: that is what `safe` counts.
  let left = HEARTS, lit = 0, script: Step[] = [], wait = 0, ask: Ask | null = null, askT = 0, pace = 1, gloom = 0, safe = 0, sure = -9, clock = 0, stretch = 0, fled = false;
  const ease = () => 1 - Math.min(0.24, (s.ghost ?? 0) * 0.08) - (host.stakes?.help() ?? 0);
  const dead = () => made!.ghouls.filter((g) => g.on);
  const all = (doing: Doing, seconds: number) => { stretch = seconds; for (const g of dead()) if (!g.elder) g.doing = doing; };
  /** Out of the ground, somewhere the player is not. */
  function raise(n: number, big = false) {
    const free = made!.ghouls.filter((g) => !g.on && !g.elder).slice(0, n);
    free.forEach((g, i) => {
      const a = Math.random() * 1.2 + i / Math.max(1, free.length) * Math.PI * 2, q = host.clear({ x: p.x + Math.cos(a) * 10, z: p.z + Math.sin(a) * 10 });
      Object.assign(g, { x: q.x, z: q.z, h: Math.atan2(q.x - p.x, q.z - p.z), on: true, rise: 0, doing: 'chase', size: 1, want: big ? 2.3 : 1 });
    });
    audio.play('curse.groan', null, { level: 0.9 });
  }
  /** Never was there. */
  function puff(g: Ghoul) { g.want = 0; g.doing = 'stare'; }
  const fx: Record<string, () => void> = {
    seven: () => raise(7),
    two: () => { dead().filter((g) => !g.elder).slice(2).forEach(puff); safe = 4; audio.play('curse.whoosh', null, { level: 1 }); },
    feet: () => all('feet', 5.5),
    cross: () => { pace = 1.5; stretch = 0; for (const g of dead()) g.doing = 'chase'; },
    calm: () => { pace = 1; },
    elder: () => { const g = made!.ghouls.find((q) => q.elder)!; const q = host.clear({ x: p.x - Math.sin(p.heading) * 5, z: p.z - Math.cos(p.heading) * 5 }); Object.assign(g, { x: q.x, z: q.z, on: true, rise: 0, size: 1, want: 1, doing: 'grumble' }); all('stare', 7); },
    elderOff: () => { const g = made!.ghouls.find((q) => q.elder)!; if (g.on) g.doing = 'away'; },
    dance: () => { all('dance', 9); audio.play('fest.drum', null, { level: 1 }); },
    fish: () => { const q = host.clear(from(p.x > FIRE.x ? -11 : 11, p.z > FIRE.z + 6 ? -2 : 14)); made!.fish.position.set(q.x, ground(q.x, q.z), q.z); made!.fish.visible = true; all('fish', 9); },
    big: () => { raise(2); raise(1, true); },
    tiny: () => { for (const g of dead()) if (g.want > 1.5) { g.want = 0.45; g.doing = 'away'; } },
    cat: () => { for (const g of dead()) if (g.want > 1.5) g.doing = 'away'; },
    dark: () => { gloom = 0.95; pace = 1.15; },
    dawn: () => { phase = 'dawn'; t = 0; gloom = 0; hour = 6.1; audio.play('bell.temple', null, { level: 0.9 }); for (const g of dead()) g.doing = 'away'; },
  };
  const run = (name: string) => () => fx[name]?.();
  const steps = (list: Telling[]): Step[] => list.map((q) => ({ say: q.say, ask: q.ask, hold: q.hold, go: q.go ? run(q.go) : undefined }));
  const scriptOf = (key: string) => steps(TALE[key] ?? []);

  function pick(i: number) {
    if (!ask) return;
    const o = ask.options[i] ?? ask.options[0];
    ask = null;
    box.hidden = true;
    script.unshift(...steps(o.then));
    audio.play('bell.small', null, { level: 0.6 });
    for (const g of dead()) if (g.doing === 'listen') g.doing = 'chase';
    wait = 0;
  }
  function question(a: Ask) {
    ask = a;
    askT = ASK_FOR;
    box.replaceChildren(el('p', '', a.who[1]), el('small', '', a.who[2]), ...a.options.map((o, i) => { const b = el('button'); b.append(el('kbd', '', String(i + 1)), el('b', '', o.line[0]), el('small', '', o.line[1])); b.addEventListener('click', () => pick(i)); return b; }));
    box.hidden = false;
    document.exitPointerLock?.();
    for (const g of dead()) if (!g.elder) g.doing = 'listen';
  }

  function begin() {
    phase = 'fade';
    host.behindFade(() => {
      const m = made!;
      grandpa.away();
      for (const k of m.kids) k.body.root.visible = false;
      for (const g of m.ghouls) { g.on = false; g.body.root.visible = false; g.body.haunted = 1; }
      for (const l of m.lamps) l.lit = 0;
      m.fish.visible = false;
      left = HEARTS; lit = 0; pace = 1; gloom = 0.42; safe = 99; wait = 1.2; ask = null; stretch = 0; fled = false;
      const q = host.clear(from(0, 2.4));
      host.setPose(q.x, q.z, Math.PI);
      hour = 23.6;
      script = scriptOf('start');
      hud.hidden = page.hidden = false;
      phase = 'tale';
      t = 0;
      score();
      host.persist();
    });
  }
  function score() { lights.textContent = `🪔 ${lit}/${LAMPS.length}`; hearts.textContent = '❤'.repeat(left) + '🤍'.repeat(HEARTS - left); }
  function caught(g: Ghoul) {
    left--;
    score();
    safe = 5;
    audio.play('curse.shriek', null, { level: 0.9 });
    page.classList.remove('hit');
    void page.offsetWidth;
    page.classList.add('hit');
    if (left <= 0) { phase = 'caught'; t = 0; words.say(TALE.over[0].say!); return; }
    // he cannot have the hero of his story eaten
    g.doing = 'away';
    for (const o of dead()) if (!o.elder) { const a = Math.atan2(o.x - p.x, o.z - p.z), q = host.clear({ x: p.x + Math.sin(a) * 11, z: p.z + Math.cos(a) * 11 }); o.x = q.x; o.z = q.z; o.rise = 0; o.doing = 'chase'; }
    script.unshift(...scriptOf(left === 2 ? 'missed' : 'missed2'));
    words.clear();
    wait = 0;
  }
  /** Back by the fire. */
  function circle(next: 'circle' | 'scream' | 'sleepy') {
    phase = 'fade';
    host.behindFade(() => {
      made ??= make();
      if (!s.along) come();
      host.dismount();
      hud.hidden = page.hidden = box.hidden = true;
      tell(null);
      hour = 20.4;
      sky.gloom = 0;
      for (const g of made.ghouls) { g.on = false; g.body.root.visible = false; }
      for (const l of made.lamps) { l.lit = 0; l.g.visible = false; }
      made.fish.visible = false;
      const me = from(2.15, -0.5), him = from(0, -1.75);
      host.setPose(me.x, me.z, Math.atan2(me.x - FIRE.x, me.z - FIRE.z));
      grandpa.away();
      grandpa.sit(him.x, him.z, Math.atan2(him.x - FIRE.x, him.z - FIRE.z));
      made.kids.forEach((k, i) => { const q = from(KID_LOOKS[i].x, KID_LOOKS[i].z); Object.assign(k, { ...q, h: Math.atan2(q.x - him.x, q.z - him.z), run: 0 }); k.body.asleep = next === 'sleepy'; k.body.root.visible = true; });
      phase = next;
      t = 0;
      if (next === 'scream') { words.say(TALE.scream[0].say!); audio.play('curse.shriek', null, { level: 0.5, rate: 1.5 }); }
    });
  }

  const kind = () => (s.done.includes('ghost') ? null : host.stakes ?? null);
  const choices = { play: begin, later: () => leave(), wager: () => { const k = kind(); return k && { risk: k.risk('dream'), note: k.say('dream', 0), ok: k.enough('dream') }; } };
  let lost = '';

  function start() { if (phase === 'off') circle('circle'); }
  function leave() {
    phase = 'fade';
    host.behindFade(() => end());
  }
  function end() { phase = 'off'; strike(); hud.hidden = page.hidden = box.hidden = true; tell(null); hour = override.hour = null; sky.gloom = 0; grandpa.does = 'none'; grandpa.body.act = null; grandpa.away(); grandpa.follow(); }

  // ----- How the dead go about it
  const shamble = (g: Ghoul, speed: number): NonNullable<Avatar['act']> => ({ body, upper, head, arms, legs }) => {
    const w = clock * 2.2 + g.seed;
    if (g.rise < 1) body.position.y -= (1 - g.rise) * 1.5;
    if (g.elder) {
      // arms folded, and one foot tapping
      for (const a of arms) { a.shoulder.rotation.set(0.75, 0, -a.side * 0.35); a.elbow.rotation.x = 1.75; a.wrist.rotation.y = 0; }
      head.rotation.y = Math.sin(clock * 5) * 0.22;
      return;
    }
    if (g.doing === 'dance') {
      const b = clock * 7 + g.seed * 0.2;
      body.position.y += Math.abs(Math.sin(b / 2)) * 0.1;
      upper.rotation.y = Math.sin(b / 2) * 0.55;
      for (const a of arms) { a.shoulder.rotation.set(1.9 + Math.sin(b + a.side * 1.5) * 0.9, 0, a.side * 0.3); a.elbow.rotation.x = 0.7 + Math.sin(b) * 0.5; }
      legs.forEach((l, i) => { const k = Math.max(0, Math.sin(b / 2 + i * Math.PI)); l.hip.rotation.x += k * 0.8; l.knee.rotation.x -= k * 1.2; });
      return;
    }
    if (g.doing === 'feet') { upper.rotation.x = -0.45; head.rotation.x = -0.75; for (const a of arms) { a.shoulder.rotation.set(0.35, 0, a.side * 0.25); a.elbow.rotation.x = 0.3; } legs[g.seed % 2 > 1 ? 0 : 1].hip.rotation.x += 0.45 + Math.sin(clock * 3) * 0.12; return; }
    if (g.doing === 'listen') { upper.rotation.x = -0.1; head.rotation.set(0.12, 0, 0.42); for (const a of arms) { a.shoulder.rotation.set(0.15, 0, a.side * 0.12); a.elbow.rotation.x = 0.25; } return; }
    upper.rotation.x = -0.24;
    upper.rotation.z = Math.sin(w) * 0.13;
    head.rotation.z = Math.sin(w * 0.7 + 1) * 0.3;
    const up = g.doing === 'away' ? 2.4 : 1.35;
    for (const a of arms) { a.shoulder.rotation.set(up + Math.sin(w + a.side) * 0.14, 0, a.side * 0.12); a.elbow.rotation.x = 0.18; }
    if (speed > 2.4) upper.rotation.x = -0.4;
  };
  function prowl(g: Ghoul, dt: number, near: number) {
    g.rise = Math.min(1, g.rise + dt / 1.1);
    g.size += (g.want - g.size) * Math.min(1, dt * (g.want ? 3 : 7));
    if (g.size < 0.08) { g.on = false; g.body.root.visible = false; return; }
    g.sideT -= dt;
    let to: P2 | null = null, v = 0;
    if (g.rise >= 1) {
      if (g.doing === 'chase') { to = p; v = safe > 0 && near < 3 ? 0 : (1.75 + (g.seed % 3) * 0.14) * pace * ease() * (g.want > 1.5 ? 0.85 : 1); } else if (g.doing === 'fish') { to = made!.fish.position; v = 3; if (Math.hypot(to.x - g.x, to.z - g.z) < 1.3) v = 0; } else if (g.doing === 'away') { to = { x: g.x * 2 - p.x, z: g.z * 2 - p.z }; v = g.elder ? 1.5 : 3.6; }
    }
    // never on each other's toes
    let px = 0, pz = 0;
    for (const o of dead()) if (o !== g) { const dx = g.x - o.x, dz = g.z - o.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 0.01) { px += dx / d * (1.1 - d); pz += dz / d * (1.1 - d); } }
    const x0 = g.x, z0 = g.z;
    let face = Math.atan2(g.x - p.x, g.z - p.z);
    if (to && v > 0) {
      const a = Math.atan2(to.x - g.x, to.z - g.z);
      // straight there if it can, and round whatever is in the way if not
      for (const k of [0, 0.6, 1.1, 1.6, 2.1]) {
        const b = a + k * g.side, nx = g.x + Math.sin(b) * v * dt, nz = g.z + Math.cos(b) * v * dt;
        if (!world.walkable(g.x + Math.sin(b) * 0.55, g.z + Math.cos(b) * 0.55)) { if (k === 2.1 && g.sideT < 0) { g.side = -g.side; g.sideT = 1.5; } continue; }
        g.x = nx; g.z = nz;
        face = b + Math.PI;
        break;
      }
    }
    if (world.walkable(g.x + px * dt * 3, g.z + pz * dt * 3)) { g.x += px * dt * 3; g.z += pz * dt * 3; }
    g.h += angle(face - g.h) * Math.min(1, dt * 6);
    const moved = Math.hypot(g.x - x0, g.z - z0), b = g.body;
    b.root.visible = true;
    b.root.scale.setScalar(g.size);
    b.root.position.set(g.x, ground(g.x, g.z), g.z);
    b.root.rotation.set(0, g.h, 0);
    b.act = shamble(g, v);
    b.update(dt, moved / g.size, moved / Math.max(dt, 1e-3) / g.size, false);
    if ((g.groan -= dt) < 0) { g.groan = 5 + Math.random() * 6; if (!g.elder && near < 16) audio.play('curse.groan', { x: g.x, y: p.y + 1.4, z: g.z }, { level: 0.7, rate: g.want > 1.5 ? 0.6 : 1 }); }
    if (g.doing === 'away' && near > 22) { g.on = false; b.root.visible = false; }
  }

  function tale(dt: number) {
    const m = made!;
    safe -= dt;
    if (stretch > 0 && !ask && (stretch -= dt) <= 0) { m.fish.visible = false; for (const g of dead()) if (['feet', 'dance', 'fish', 'stare'].includes(g.doing)) g.doing = 'chase'; }
    // one thing after another, as he tells it
    if (ask) { if ((askT -= dt) <= 0) pick(0); } else if (wait > 0) wait -= dt; else if (script.length && !words.busy) {
      const q = script.shift()!;
      q.go?.();
      if (q.say) words.say(q.say);
      if (q.ask) question(q.ask);
      wait = q.hold ?? 0.25;
    }
    if (phase !== 'tale') return;
    // the next lamp is only there once he has come to it
    const next = lit < LAMPS.length && (!lit || (!script.length && !ask && !words.busy)) ? m.lamps[lit] : null;
    m.lamps.forEach((l) => { l.g.visible = l.lit >= 1 || l === next || l.lit > 0; l.beam.visible = l === next; });
    if (next) {
      const near = Math.hypot(next.at.x - p.x, next.at.z - p.z) < 1.7;
      next.lit = near ? next.lit + dt / KINDLE : Math.max(0, next.lit - dt);
      if (near && next.lit < 1 && next.lit - dt / KINDLE <= 0) audio.play('curse.fire', { x: next.at.x, y: p.y + 1, z: next.at.z });
      if (next.lit >= 1) {
        lit++;
        score();
        audio.play('bell.small', null, { level: 1, rate: 1 + lit * 0.1 });
        script.push(...scriptOf(`lamp${lit}`));
      }
    }
    tell(lit === 0 && t < 30 ? ['အလင်းတန်းရှိတဲ့ ဆီမီးနား ခဏရပ်ရင် မီးထွန်းပြီးသား · Shift နဲ့ ပြေး', 'Stand by the lamp under the beam for a moment to light it. Hold Shift to run']
      : lit === 1 && !next ? ['အဖိုး ပြောနေတုန်း ဇွန်ဘီတွေကို ရှောင်ပါ', 'Keep away from the zombies while he talks'] : null);
  }

  return {
    start,
    get on() { return phase !== 'off'; },
    /** In the tale, and free to run. */
    get running() { return phase === 'tale'; },
    get locked() { return phase !== 'off' && phase !== 'tale'; },
    get begun() { return s.ghost !== undefined; },
    /** On a log by the fire. */
    get pose() { return phase !== 'off' && phase !== 'tale' && phase !== 'caught' && phase !== 'dawn' ? 'sit' as const : null; },
    over() { if (phase !== 'off') end(); },
    /** By the trees, where the twig was. */
    leaving: { at: from(-3.6, 5.2), to: { dx: -0.85, dz: 0.52 }, eye: () => new THREE.Vector3(FIRE.x + 1.2, ground(FIRE.x, FIRE.z) + 1.6, FIRE.z - 1.6) },
    key(code: string) {
      if (phase === 'tale') {
        if (ask && /^(Digit|Numpad)[1-3]$/.test(code)) { pick(Number(code.slice(-1)) - 1); return true; }
        if (code === 'Escape') {
          if (clock - sure > 3) { sure = clock; host.toast(['ပုံပြင်ကို ရပ်မလား — Esc ထပ်နှိပ်ပါ', 'Stop the story? Press Esc again'], false); return true; }
          const said = kind()?.lose('dream');
          if (said) host.toast(['ပုံပြင် ရပ်လိုက်တယ်', said], false);
          leave();
          return true;
        }
        return ['KeyE', 'KeyK', 'KeyJ', 'KeyB', 'KeyN', 'KeyG', 'KeyO', 'KeyR'].includes(code);
      }
      if (['Space', 'Enter'].includes(code)) words.skip();
      return true;
    },

    update(dt: number) {
      if (phase === 'off' || !made) return;
      t += dt;
      clock += dt;
      // the clock outside would bring its own light
      if (hour !== null) override.hour = hour;
      const m = made, wind = clock * 9;
      m.flames.forEach((f, i) => { f.scale.set(1, 0.75 + 0.4 * Math.abs(Math.sin(wind * 0.7 + i * 1.9)), 1); f.rotation.z = Math.sin(wind * 0.5 + i) * 0.16; });
      m.fire.intensity = 30 + Math.sin(wind) * 3 + Math.sin(wind * 1.7) * 2;
      const inside = phase === 'tale' || phase === 'caught' || phase === 'dawn';
      m.torch.position.set(p.x, p.y + 2.1, p.z);
      m.torch.intensity = inside ? 13 : 0;
      if (inside) sky.gloom += (gloom - sky.gloom) * Math.min(1, dt * 0.9);
      m.lamps.forEach((l, i) => { const k = Math.min(1, l.lit); l.flame.visible = l.glow.visible = k > 0; l.flame.scale.set(k, k * (1 + Math.sin(wind + i) * 0.18), k); l.glow.scale.setScalar(0.5 + k * 3.7); });
      if (phase === 'tale') tale(dt);
      if (inside) for (const g of dead()) {
        const near = Math.hypot(g.x - p.x, g.z - p.z);
        if (phase !== 'caught') prowl(g, dt, near);
        if (phase === 'tale' && !ask && safe < 0 && g.doing === 'chase' && g.rise >= 1 && near < 0.45 + 0.35 * g.size) { caught(g); break; }
      }
      // ----- by the fire
      if (!inside && phase !== 'fade') for (const k of m.kids) {
        const b = k.body;
        let moved = 0;
        if (phase === 'scream' || phase === 'alone' || phase === 'twig') {
          k.run += dt;
          const a = Math.atan2(k.x - FIRE.x, k.z - FIRE.z), v = k.run < 0.5 ? 0 : 4.3;
          k.x += Math.sin(a) * v * dt;
          k.z += Math.cos(a) * v * dt;
          moved = v * dt;
          k.h = k.run < 0.5 ? k.h : a + Math.PI;
          b.work = 'none';
          b.act = ({ arms }) => { for (const q of arms) { q.shoulder.rotation.set(2.8, 0, q.side * (0.35 + 0.2 * Math.sin(clock * 16))); q.elbow.rotation.x = 0.2; } };
          b.root.visible = k.run < 5;
          b.root.position.set(k.x, ground(k.x, k.z), k.z);
        } else {
          b.work = 'sit';
          b.lounging = true;
          b.act = phase === 'sleepy' ? ({ head, upper }) => { head.rotation.set(-0.7, 0, 0.35); upper.rotation.x = -0.25 + Math.sin(clock * 1.3) * 0.03; } : null;
          b.root.position.set(k.x, ground(k.x, k.z) + SIT * 0.95, k.z);
        }
        b.root.rotation.set(0, k.h, 0);
        b.update(dt, moved / 0.65, moved / Math.max(dt, 1e-3) / 0.65, false);
      }
      if (phase === 'circle' && t > 1.4) {
        phase = 'talk';
        const first = s.ghost === undefined;
        s.ghost ??= 0;
        keep();
        host.say(first ? fireside(choices) : retold(choices));
      }
      if (phase === 'caught' && t > 2.6 && !words.busy) {
        lost = kind()?.lose('dream') ?? '';
        s.ghost = (s.ghost ?? 0) + 1;
        keep();
        circle('sleepy');
      }
      if (phase === 'sleepy' && t > 2.2) { phase = 'talk'; host.say(asleep(lost, choices)); }
      if (phase === 'dawn' && t > 4.2 && !words.busy) {
        host.earn(kind()?.prize('dream', 0) ?? 5_000, ['ပုံပြင်ဆု', 'For a good story']);
        circle('scream');
      }
      if (phase === 'scream' && t > 4.6 && !words.busy) {
        phase = 'alone';
        grandpa.stand();
        host.say(boo.proud(() => { phase = 'twig'; t = 0; audio.play('curse.crack', { x: FIRE.x - 4, y: p.y + 0.5, z: FIRE.z + 5 }, { level: 1.2 }); }));
      }
      if (phase === 'twig') {
        if (!fled && t > 0.9) { fled = true; words.say(TALE.twig[0].say!); const a = from(9, -9); grandpa.walk([a], 5.2, () => { grandpa.away(); }); }
        if (t > 5 && !words.busy) {
          phase = 'alone';
          t = 0;
          const first = !s.done.includes('ghost');
          host.say(boo.left(first, () => {
            const him = from(-1.5, 0.3);
            grandpa.away();
            grandpa.place(him.x, him.z, Math.atan2(him.x - p.x, him.z - p.z) );
            if (first) done(); else leave();
          }));
        }
      }
    },

    view(cam: THREE.PerspectiveCamera) {
      if (phase === 'off' || phase === 'fade' || phase === 'tale' || phase === 'caught' || phase === 'dawn') return;
      const y = ground(FIRE.x, FIRE.z);
      if (phase === 'scream' || phase === 'twig') {
        cam.position.set(FIRE.x - 2.6, y + 1.5, FIRE.z - 4.6);
        cam.lookAt(FIRE.x + 0.5, y + 0.9, FIRE.z + 0.6);
        return;
      }
      // over the children's heads towards him, slowly nearer
      const k = Math.min(1, t / 14);
      cam.position.set(FIRE.x - 3.7 + k * 0.5, y + 1.95, FIRE.z + 2.1 - k * 0.4);
      cam.lookAt(FIRE.x + 0.4, y - 0.15, FIRE.z - 0.1);
    },
    debug: { get phase() { return phase; }, begin, pick, fx, get made() { return made; }, get lit() { return lit; }, get ask() { return ask; }, get left() { return left; }, get script() { return script; } },
  };
}
