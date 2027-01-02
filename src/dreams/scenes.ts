import * as THREE from 'three';
import { audio } from '../audio';
import { voices } from '../audio/voices';
import { Ride } from '../drive/ride';
import type { MoodHost } from '../mood/types';
import { findOn, layCourse, placeOn, type Course } from '../race/courses';
import { FRIENDS, type FriendId } from '../race/friends';
import { createGuide } from '../race/guide';
import { paceOf } from '../race/pack';
import { Avatar } from '../thazin/avatar';
import { override } from '../sky/state';
import { SPOT } from '../trip/layout';
import { Ferry } from '../trip/vehicles';
import type { Grandpa } from './grandpa';
import { nameOf, SIGHTS, SPOKEN, type Part } from './words';

// The first minutes: Grandpa comes off the morning boat and walks straight
// past the two who came to meet him, then has himself pedalled through town.
// Every street corner has one of his five dreams in it, though he has not
// named them yet. Nothing here can be failed.

const el = (tag: string, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
/** Where the trishaw waits, on the road above the landing. */
export const WAIT = { x: 66, z: -9, h: 0 };
const TABLE_END = { x: 205, z: -108 };

/** Words at the foot of the picture, which come and go by themselves. */
export function createCaptions() {
  const box = el('div', 'dream-say');
  const who = el('b'), my = el('p'), en = el('small');
  box.append(who, my, en);
  const title = el('div', 'dream-title');
  document.body.append(box, title);
  let queue: Part[] = [];
  let on = false;
  let left = 0;
  let onDone: (() => void) | null = null;
  const show = ([id, a, b]: Part) => {
    who.textContent = nameOf(id).split(' · ')[0];
    who.style.color = !(id in FRIENDS) ? '' : `color-mix(in srgb, ${FRIENDS[id as FriendId].color} 40%, white)`;
    my.textContent = a;
    en.textContent = b;
    box.classList.add('on');
    on = true;
    voices.say(nameOf(id), `“${a}”`, 0.6);
    left = 1.6 + a.length * 0.055;
  };
  return {
    /** Said one after the other. Whatever was being said gives way. */
    say(lines: Part[], then: (() => void) | null = null) { queue = [...lines]; onDone = then; const first = queue.shift(); if (first) show(first); else { onDone = null; then?.(); } },
    get busy() { return on; },
    title(a: string, b: string) { title.replaceChildren(el('b', '', a), el('span', '', b)); title.classList.remove('on'); void title.offsetWidth; title.classList.add('on'); },
    /** On to the next line at once. */
    skip() { voices.hush(); left = Math.min(left, 0.01); },
    clear() { queue = []; on = false; left = 0; onDone = null; box.classList.remove('on'); voices.hush(); },
    update(dt: number) {
      if (!on) return;
      left -= dt;
      // a voice still speaking is heard out, up to a point
      if (left > 0 || (voices.speaking && left > -3)) return;
      const next = queue.shift();
      if (next) { show(next); return; }
      on = false;
      box.classList.remove('on');
      const f = onDone;
      onDone = null;
      f?.();
    },
  };
}
export type Captions = ReturnType<typeof createCaptions>;

export function createOpening(host: MoodHost, grandpa: Grandpa, words: Captions, done: () => void) {
  const { scene, world, drive, p } = host;
  const net = drive.net;
  let course: Course | null = null;
  let pace: Float32Array | null = null;
  const guide = createGuide(scene, world);
  let phase: 'off' | 'landing' | 'aboard' | 'drive' | 'end' = 'off';
  let t = 0;
  let s = 0;
  let told = 0;
  let jolt = 0, bumped = 0, bumps = 0, lost = 0, still = 0, strayed = false;
  let saika: Ride | null = null;
  const boy = new Avatar(FRIENDS.bobo.look);
  boy.who = FRIENDS.bobo.name[0];
  boy.hold = 'both';
  boy.root.visible = false;
  scene.add(boy.root);
  // the welcome, held upside down
  const sign = el('canvas') as HTMLCanvasElement;
  sign.width = 512; sign.height = 256;
  {
    const c = sign.getContext('2d')!;
    c.fillStyle = '#f5edd8'; c.fillRect(0, 0, 512, 256);
    c.strokeStyle = '#b3202e'; c.lineWidth = 12; c.strokeRect(14, 14, 484, 228);
    c.fillStyle = '#7a1420'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '700 62px "Noto Sans Myanmar", "Myanmar Sangam MN", sans-serif'; c.fillText('အဖိုး', 256, 88);
    c.font = '600 42px "Noto Sans Myanmar", "Myanmar Sangam MN", sans-serif'; c.fillText('ကြိုဆိုပါတယ်', 256, 178);
  }
  const map = new THREE.CanvasTexture(sign);
  map.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.34), new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9 }));
  board.visible = false;
  board.castShadow = true;
  scene.add(board);
  const splat = el('div', 'dream-splat');
  splat.style.backgroundImage = `url("${import.meta.env.BASE_URL}dreams/splat.svg")`;
  const keys = el('div', 'dream-keys');
  for (const [k, my] of [['W', 'ရှေ့'], ['A D', 'ကွေ့'], ['S', 'ရပ်']]) { const one = el('span'); one.append(el('kbd', '', k), my); keys.append(one); }
  // what the ride is for and how far it still is, or the way back for someone who has left the route
  const goal = el('div', 'dream-goal');
  const goalMy = el('b'), goalEn = el('small'), acts = el('div', 'acts');
  const press = (key: string, my: string, en: string, go: () => void) => {
    const one = el('button') as HTMLButtonElement;
    one.type = 'button';
    one.append(el('kbd', '', key), el('span', '', my), el('small', '', en));
    one.addEventListener('click', () => { one.blur(); go(); });
    return one;
  };
  acts.append(press('R', 'လမ်းပေါ် ပြန်သွားမယ်', 'Back to the route', () => reset()), press('Esc', 'ကျော်မယ်', 'Skip the ride', () => finish()));
  goal.append(goalMy, goalEn, acts);
  let shownGoal = '';
  /** Changes the words only when they say something new. */
  function aim(off: boolean, far: number) {
    const now = off ? 'off' : String(far);
    if (now === shownGoal) return;
    shownGoal = now;
    goal.classList.toggle('off', off);
    goalMy.textContent = off ? 'လမ်းကြောင်းကနေ ထွက်သွားပြီ။ R နှိပ်ပြီး ပြန်သွားပါ' : `အဖိုးကို လက်ဖက်ရည်ဆိုင်ဆီ ပို့ပါ · ${far} m`;
    goalEn.textContent = off ? 'You have left the route. Press R to go back' : 'Take Grandpa to the tea table. Follow the green arrows';
  }
  document.body.append(splat, keys, goal);
  // the boat he came on
  const boat = new Ferry();
  boat.root.position.set(SPOT.ferryCity.x, -0.35, 0);
  boat.root.rotation.y = Math.PI / 2;
  boat.root.visible = false;
  scene.add(boat.root);

  // the two who come tearing past at the moat
  let racers: { ride: Ride; body: Avatar; s: number; side: number }[] = [];
  function tear() {
    for (const [id, side, back] of [['bobo', -1.5, 26], ['chaw', -2.6, 33]] as [FriendId, number, number][]) {
      const at = placeOn(course!, Math.max(0, s - back), side);
      const ride = new Ride(`dream-${id}`, 'moto', FRIENDS[id].color, [FRIENDS[id].name[0], FRIENDS[id].name[1]], false, at.x, at.z, at.h);
      const body = new Avatar(FRIENDS[id].look);
      body.work = 'sit';
      scene.add(ride.root, body.root);
      racers.push({ ride, body, s: Math.max(0, s - back), side });
    }
    audio.play('horn.motorbike');
  }
  const saddle = new THREE.Vector3();
  function rush(dt: number) {
    for (const r of racers) {
      const v = 21;
      r.s += v * dt;
      const at = placeOn(course!, Math.min(course!.len, r.s), r.side);
      Object.assign(r.ride.body, { x: at.x, z: at.z, h: at.h, v });
      drive.carry(r.ride, dt, v * dt);
      r.ride.root.updateMatrixWorld();
      r.body.root.position.copy(r.ride.root.localToWorld(saddle.copy(r.ride.saddle())));
      r.body.root.quaternion.copy(r.ride.root.quaternion);
      r.body.update(dt, 0, 0, false);
    }
    racers = racers.filter((r) => { if (r.s < course!.len - 2) return true; r.ride.root.removeFromParent(); r.body.root.removeFromParent(); return false; });
  }

  function cart() {
    saika = drive.give({ id: 'dream-trishaw', kind: 'trishaw', color: '#b3202e', name: ['ကိုယ့်ဆိုက်ကား', 'My trishaw'], at: WAIT });
    // he will not sit in anything slow
    saika.tune = { top: 2, pull: 2.6, corner: 1.7 };
    return saika;
  }
  function set(r: Ride, x: number, z: number, h: number) {
    Object.assign(r.body, { x, z, h, v: 0, slide: 0, steer: 0, drift: 0, held: 0, boost: 0 });
    r.y = world.surface(x, z);
    drive.carry(r, 0, 0);
  }
  function lay() {
    course ??= layCourse({ id: 'moat', name: ['လက်ဖက်ရည်ဆိုင်ဆီ', 'To the tea table'], kind: 'trishaw', hour: 6.6, weather: 'clear', from: WAIT, via: [{ x: 66, z: -60 }, { x: 110, z: -108 }, TABLE_END] }, net);
    pace ??= paceOf(course).map((v) => Math.max(v, 16));
  }

  /** He walks off the boat. */
  function landing() {
    lay();
    phase = 'landing';
    t = 0;
    host.dismount();
    const r = cart();
    const m = placeOn(course!, 3, 0);
    set(r, m.x, m.z, m.h);
    drive.traffic.closed = true;
    host.setPose(m.x - 1.2, m.z + 1.1, Math.PI * 0.8);
    boy.root.visible = board.visible = boat.root.visible = true;
    grandpa.place(52, 0.2, -Math.PI / 2);
    grandpa.bag.visible = true;
    words.title('မန္တလေးဆိပ်ကမ်း', 'The landing at Mandalay, early morning');
    audio.play('horn.truck', { x: 44, y: 3, z: 0 });
    words.say(SPOKEN.landing);
    grandpa.walk([{ x: 62, z: 0.3 }, { x: m.x - 0.6, z: m.z + 4.6 }, { x: m.x + 1.7, z: m.z + 0.3 }], 1.9, aboard);
  }
  function aboard() {
    if (phase !== 'landing') return;
    phase = 'aboard';
    t = 0;
    words.clear();
    grandpa.board(saika!);
    const b = saika!.body;
    host.setPose(b.x, b.z, b.h);
    drive.mount(saika!);
    boy.react('startle', 1.2);
    // by whatever name the player goes
    words.say(SPOKEN.aboard.map(([id, my, en]): Part => [id, my.replace('ချစ်ပေါ့', `${host.name()}ပေါ့`), en]), go);
  }
  /** Off through town, from the landing or from where the page was last left. */
  function go() {
    lay();
    phase = 'drive';
    t = s = told = bumps = bumped = lost = still = 0;
    strayed = false;
    boy.root.visible = board.visible = false;
    const r = saika ?? cart();
    const m = placeOn(course!, 3, 0);
    if (drive.riding !== r) { host.dismount(); set(r, m.x, m.z, m.h); host.setPose(m.x, m.z, m.h); drive.mount(r); }
    // looking the way they are going
    host.setPose(r.body.x, r.body.z, r.body.h);
    grandpa.board(r);
    grandpa.bag.visible = true;
    // the town keeps out of the way this once: it is a ride to look about on
    drive.traffic.closed = true;
    guide.open(course!);
    drive.follow({ pts: course!.marks, at: () => s });
    jolt = drive.jolt;
    keys.classList.add('on');
    goal.classList.add('on');
    document.body.classList.add('dream-ride');
  }
  /** Back onto the way. */
  function reset() {
    if (phase !== 'drive') return;
    const m = placeOn(course!, s);
    set(saika!, m.x, m.z, m.h);
    host.setPose(m.x, m.z, m.h);
    lost = 0;
  }
  /** Where someone who left the way has come upon it again, further on, or null. */
  function rejoined() {
    const c = course!;
    let best = -1, off = 9;
    for (let i = Math.ceil(s / c.step); i < c.marks.length; i++) {
      const d = Math.hypot(c.marks[i].x - p.x, c.marks[i].z - p.z);
      if (d < off) { off = d; best = i; }
    }
    return best < 0 ? null : best * c.step;
  }
  /** The ride's own part of the screen goes. */
  function bare() {
    keys.classList.remove('on');
    goal.classList.remove('on');
    document.body.classList.remove('dream-ride');
  }
  function finish() {
    if (phase === 'end') return;
    phase = 'end';
    words.clear();
    bare();
    host.behindFade(() => {
      phase = 'off';
      clear();
      done();
    });
  }
  function clear() {
    bare();
    boat.root.visible = false;
    guide.close();
    drive.follow(null);
    drive.traffic.closed = false;
    host.dismount();
    grandpa.away();
    boy.root.visible = board.visible = false;
    for (const r of racers) { r.ride.root.removeFromParent(); r.body.root.removeFromParent(); }
    racers = [];
    override.hour = override.weather = null;
  }

  const eye = new THREE.Vector3(), look = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    landing, go,
    get on() { return phase !== 'off'; },
    /** The player's hands are off the handlebars. */
    get held() { return phase === 'landing' || phase === 'aboard' || phase === 'end'; },
    get course() { return phase === 'drive' ? course : null; },
    get s() { return s; },
    skip() {
      if (phase === 'landing') { const m = placeOn(course!, 3); grandpa.place(m.x - 1.3, m.z - 0.6, 0); aboard(); return true; }
      if (phase === 'aboard') { words.skip(); return true; }
      return false;
    },
    reset,
    finish,
    debug: { get phase() { return phase; }, get len() { return course?.len; }, get at() { return { s, told, off: course && findOn(course, p, s).off }; }, get course() { return course; }, get trishaw() { return saika; }, to(v: number) { s = v; const m = placeOn(course!, s); set(saika!, m.x, m.z, m.h); } },

    update(dt: number, time: number) {
      if (phase === 'off') return;
      t += dt;
      // the sun climbs as they go
      override.hour = 7.8 + Math.min(1, course ? s / course.len * 2.5 : 0) * 2.6;
      override.weather = 'clear';
      boat.root.position.y = -0.35 + Math.sin(time * 1.3) * 0.05;
      boat.root.rotation.z = Math.sin(time * 0.9) * 0.02;
      if (boy.root.visible) {
        const m = placeOn(course!, 3);
        const x = m.x - 2, z = m.z + 0.2, y = world.surface(x, z);
        // he looks out over the river, then round at whoever has just sat down behind him
        const h = phase === 'aboard' ? Math.atan2(x - grandpa.at.x, z - grandpa.at.z) : Math.PI * 0.75;
        boy.root.position.set(x, y, z);
        boy.root.rotation.y += Math.atan2(Math.sin(h - boy.root.rotation.y), Math.cos(h - boy.root.rotation.y)) * Math.min(1, dt * 5);
        boy.update(dt, 0, 0, false);
        const f = boy.root.rotation.y;
        board.position.set(x - Math.sin(f) * 0.42, y + 1.18 + Math.sin(time * 2) * 0.01, z - Math.cos(f) * 0.42);
        board.rotation.set(0.12, f + Math.PI, Math.PI, 'YXZ');
      }
      if (phase !== 'drive') return;

      rush(dt);
      const c = course!;
      let at = findOn(c, p, s);
      // a short cut through other streets is as good a way as any
      if (at.off >= 26) { const on = rejoined(); if (on !== null) { s = on; at = findOn(c, p, s); } }
      if (at.off < 26) s = Math.max(s, at.s);
      guide.update(c, pace!, s, Math.abs(saika!.body.v), saika!.y);
      const next = SIGHTS[told];
      if (next && s > next.at * c.len && (!words.busy || s > (next.at + 0.07) * c.len)) {
        told++;
        if (next.what === 'bell') audio.play('bell.temple', undefined, { level: 0.8 });
        if (next.what === 'splat') { audio.play('paint.splat'); splat.classList.remove('on'); void splat.offsetWidth; splat.classList.add('on'); grandpa.body.react('startle', 1); }
        if (next.what === 'bikes') tear();
        if (next.what === 'river') grandpa.body.react('point', 2.4);
        words.say(next.say);
      }
      // a knock only makes him laugh
      bumped -= dt;
      if (drive.jolt > jolt + 0.15 && bumped <= 0) {
        bumped = 5;
        grandpa.body.react('laugh', 2);
        if (!words.busy) words.say([SPOKEN.bump[bumps++ % SPOKEN.bump.length]]);
      }
      jolt = drive.jolt;
      lost = at.off > 16 ? lost + dt : 0;
      if (lost > 2 && !strayed && !words.busy) { strayed = true; words.say(SPOKEN.astray); }
      if (at.off < 8) strayed = false;
      aim(lost > 2, Math.max(0, Math.round((c.len - s) / 10) * 10));
      still = Math.abs(saika!.body.v) < 0.3 ? still + dt : 0;
      keys.classList.toggle('on', s <= 25 || still > 6);
      if (s > c.len - 5) finish();
    },

    /** The camera of the landing: out over the boat, along beside him, and round to the two who are still waiting. */
    view(cam: THREE.PerspectiveCamera) {
      if (phase !== 'landing' && phase !== 'aboard') return;
      const m = placeOn(course!, 3);
      const g = grandpa.at;
      if (phase === 'landing') {
        const k = THREE.MathUtils.smoothstep(t, 4.2, 8.6);
        a.set(g.x + 4.6, g.y + 1.25, g.z + 1.9);
        b.set(m.x - 1.8, world.surface(m.x, m.z) + 1.75, m.z - 5.6);
        eye.lerpVectors(a, b, k);
        look.lerpVectors(a.set(g.x, g.y + 1.25, g.z), b.set(m.x - 0.4, world.surface(m.x, m.z) + 1.1, m.z + 0.6), k * 0.75);
      } else {
        const turn = 0.5 + t * 0.03;
        const y = world.surface(m.x, m.z);
        eye.set(m.x + Math.sin(m.h + Math.PI + turn) * 3.4, y + 1.5, m.z + Math.cos(m.h + Math.PI + turn) * 3.4);
        look.set(m.x, y + 1.05, m.z);
      }
      const low = world.surface(eye.x, eye.z, eye.y) + 0.5;
      eye.y = Math.max(eye.y, low);
      cam.position.copy(eye);
      cam.lookAt(look);
    },
  };
}
export type Opening = ReturnType<typeof createOpening>;
