import * as THREE from 'three';
import type { Game } from '../game';
import type { MoodHost, MoodRun, MoodThing } from '../mood/types';
import { createFarmLife } from '../farmlife';
import { PLOTS } from '../farmlife/land';
import type { FarmState } from '../farmlife/state';
import { createPaint } from '../paint';
import { createRace } from '../race';
import { BIKE_AT, FORECOURT, TABLE } from '../race/garage';
import { FRIENDS } from '../race/friends';
import type { PaintState } from '../paint/state';
import type { RaceState } from '../race/state';
import { LOOKS } from '../thazin/looks';
import { Avatar } from '../thazin/avatar';
import { F, toFarm, VILLAGE } from '../trip/layout';
import { createBell } from './bell';
import { createFeast } from './feast';
import { createGhost } from './ghost';
import { createGrandpa } from './grandpa';
import { createMud } from './mud';
import { createNotebook } from './notebook';
import { createRice } from './rice';
import { createCaptions, createOpening, WAIT } from './scenes';
import { fresh, gather, racing, type DreamId, type DreamState } from './state';
import { createYears } from './years';
import { brought, cameTrue, DARK, FIELD, GREEN, MOAT, pieced, SPOKEN, table, YARD, WISHES, type Place } from './words';

// "Grandpa's Five Dreams" (အဖိုးရဲ့ အိပ်မက် ၅ ခု): the main story, and the
// one life the other moods come together in. Money, clock and belongings are
// this mood's own save, and each dream is played with another mood's rules
// inside it: so far the moat, with the racing of src/race, the rice, with the
// land of src/farmlife, the bell, with the main story of src/living, and the
// mud fight, with the paint match of src/paint, and the ghost story, which has
// rules of its own. The words are in words.ts and the first minutes in scenes.ts.

/** Where the trishaw is kept, and when they come to the tea table. */
const KEPT = { x: BIKE_AT.x - 2.4, z: BIKE_AT.z - 0.6, h: 0.5 };
const MORNING = 10 * 60 + 20;

let over: DreamState['brought'] = null;

/** A new life: on the landing, with whatever the other moods have earned. */
export function beginDreams(game: Game) {
  over = gather(game);
  toLanding(game);
}
/** Where the story opens, early in the morning. Also for someone who has lived this life freely until now. */
function toLanding(game: Game) {
  const day = game.minutes % 1440, dawn = 390;
  if (day > dawn + 60 || day < dawn - 60) game.pass((dawn - day + 1440) % 1440);
  game.player.pose = { ...game.player.pose, ...toFarm(WAIT.x + 1.5, WAIT.z + 1.2), y: -VILLAGE.y, heading: -Math.PI / 2 };
}

export function createDreams(base: MoodHost): MoodRun {
  const { world, scene } = base;
  const s = base.load<DreamState>(fresh);
  if (s.stage === 'jetty' && !over) toLanding(base.game);
  if (over) { s.brought = over; s.race = racing(); over = null; }
  const keep = () => base.keep(s);
  const years = createYears(base, s, keep);
  const host: MoodHost = { ...base, stakes: years.stakes };
  const grandpa = createGrandpa(host);
  const words = createCaptions();

  const race = createRace({
    ...host,
    load: <T extends object>(f: () => T): T => ({ ...f(), ...s.race as Partial<T> }),
    keep(r) { s.race = r as RaceState; keep(); },
  }, {
    first: MOAT, rider: 'thet',
    here: () => (s.stage !== 'jetty' && s.stage !== 'drive' && !s.along && s.party === undefined ? ['thet'] : []),
    won: () => fulfilled('moat'),
  });

  /** Land, crops and the market, which are there to go on with once he has had his rice. */
  const farm = createFarmLife({
    ...host,
    load: <T extends object>(f: () => T): T => ({ ...f(), ...s.farm as Partial<T> }),
    keep(f) { s.farm = f as FarmState; keep(); },
    held: () => s.stage !== 'free' || rice.on || bell.on || mud.on || ghost.on || feast.on || race.racing || paint.on,
  });
  const rice = createRice(host, grandpa, words, farm.debug as Parameters<typeof createRice>[3], {
    get: () => s.field,
    set(f) { s.field = f; keep(); },
  }, () => !s.done.includes('rice'), () => { rice.stop(); if (s.along) grandpa.follow(); else waitHere(); }, () => {
    s.along = true;
    keep();
    grandpa.follow();
    fulfilled('rice');
  });

  const bell = createBell(host, grandpa, words, s, keep, () => come(), () => fulfilled('bell'));

  /** Matches with the friends are there to go on with, once he has had his victory. */
  const paint = createPaint({
    ...host,
    load: <T extends object>(f: () => T): T => ({ ...f(), ...s.paint as Partial<T> }),
    keep(q) { s.paint = q as PaintState; keep(); },
  }, { open: () => s.done.includes('mud'), hail: () => mud.start() });
  const mud = createMud(host, grandpa, words, paint, s, keep, () => come(), () => fulfilled('mud'));

  const ghost = createGhost(host, grandpa, words, s, keep, () => come(), () => fulfilled('ghost'));

  // ----- The story's own steps
  const opening = createOpening(host, grandpa, words, () => {
    s.stage = 'tea';
    keep();
    const t = host.drive.rides.find((r) => r.id === 'dream-trishaw');
    if (t) { Object.assign(t.body, { x: KEPT.x, z: KEPT.z, h: KEPT.h, v: 0 }); host.drive.carry(t, 0, 0); }
    host.setPose(FORECOURT.x, FORECOURT.z, FORECOURT.h);
    // the ride took them well into the morning
    const day = host.game.minutes % 1440;
    if (day < MORNING) host.game.pass(MORNING - day);
    race.stock();
    host.persist();
    host.say(table(() => { s.stage = 'free'; keep(); book.open(s); }));
  });
  const book = createNotebook({
    pick: (id) => dream(id),
    begun: (id) => !s.done.includes(id) && ((id === 'rice' && rice.begun) || (id === 'bell' && bell.begun) || (id === 'mud' && mud.begun) || (id === 'ghost' && ghost.begun)),
    shut: () => { if (s.brought && !s.brought.told) { s.brought.told = true; keep(); host.toast(brought(s.brought.kyat), true); } },
    feast: { get due() { return feast.due; }, get owed() { return !!s.debt; }, start: () => feast.start() },
    far,
    journal: () => { wantJournal = true; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })); },
  });
  /** The next J is for the everyday journal. */
  let wantJournal = false;

  /** How far the player's own dream has come, 0 to 1. */
  function far() {
    const f = s.farm;
    return !s.mine ? 0 : Math.min(1, s.mine === 'car' ? ((s.race.engine ?? 0) + (s.race.tyres ?? 0)) / 6
      : s.mine === 'land' ? Object.keys(f.land ?? {}).length / PLOTS.length
        : s.mine === 'paint' ? new Set(s.paint?.beaten ?? []).size / 10 : (f.fair?.step ?? 0) / 3);
  }
  function wish(w: DreamState['mine']) { s.mine = w; keep(); host.persist(); }

  function dream(id: DreamId) {
    if (id === 'rice') { rice.start(); return; }
    if (id === 'bell') { bell.start(); return; }
    if (id === 'mud') { mud.start(); return; }
    if (id === 'ghost') { ghost.start(); return; }
    if (id !== 'moat') return;
    const talk = () => {
      waitHere();
      // once it has come true the friends there have a story of their own to go on with
      race.hail('bobo');
    };
    // from the village, or from the far end of town
    if (Math.hypot(host.p.x - TABLE.x, host.p.z - TABLE.z) > 40) host.behindFade(() => { host.dismount(); host.setPose(FORECOURT.x, FORECOURT.z, FORECOURT.h); talk(); });
    else talk();
  }
  /** A dream has come true: a piece of the photograph comes, and whoever sent it goes. */
  function fulfilled(id: DreamId) {
    const first = !s.done.includes(id);
    if (first) { s.done.push(id); s.pieces = Math.min(5, s.pieces + 1); }
    keep();
    host.persist();
    if (!first) return;
    const n = s.pieces - 1;
    const where: Place = id === 'rice' ? 'field' : id === 'bell' ? 'green' : id === 'mud' ? 'yard' : id === 'ghost' ? 'fire' : 'town';
    book.reveal(n, () => { stroll(where); words.say({ field: FIELD.lady, green: GREEN, yard: YARD, fire: DARK, town: SPOKEN.lady }[where], () => { gaze = where !== 'town'; after = 0.6; host.say(pieced(n, where, () => { bell.over(); mud.over(); ghost.over(); book.open(s, id); })); }); });
  }

  // ----- Whoever sent it
  const lady = new Avatar({ ...LOOKS.grandmother, shirt: '#f3ecdf', longyi: '#6a2f4a' });
  lady.root.visible = false;
  scene.add(lady.root);
  // thazin in her hair, as on the photograph
  for (let i = 0; i < 9; i++) {
    const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.014 + (i % 3) * 0.004, 1), new THREE.MeshStandardMaterial({ color: i % 4 ? '#fffaf0' : '#f4d98a', roughness: 0.6 }));
    o.position.set(0.075 + Math.sin(i * 2.1) * 0.022, 0.045 - i * 0.011, 0.075 + Math.cos(i * 1.7) * 0.018);
    lady.joints.head.add(o);
  }
  const shade = new THREE.Group();
  {
    const cloth = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.26, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#a3202c', roughness: 0.6, side: THREE.DoubleSide }));
    cloth.position.y = 0.95;
    cloth.castShadow = true;
    const ribs = new THREE.Mesh(new THREE.ConeGeometry(0.63, 0.265, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#3a1014', wireframe: true, transparent: true, opacity: 0.35 }));
    ribs.position.y = 0.95;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.1, 6), new THREE.MeshStandardMaterial({ color: '#6d4c33' }));
    stick.position.y = 0.5;
    shade.add(cloth, ribs, stick);
  }
  const feast = createFeast(host, grandpa, words, bell, lady, shade, s, keep, () => come(), () => book.open(s));
  // nobody is there twice over
  const absent = host.folk.absent;
  host.folk.absent = (r) => (feast.on && (r.id === 'phoe' || r.id === 'nl2')) || absent(r);
  /** Everyone looks after her. */
  let gaze = false;
  /** Talking while she goes: until it is over, and a moment for it to begin. */
  let after = 0;
  let walking: { x: number; z: number; dx: number; dz: number; t: number } | null = null;
  const watch = { from: new THREE.Vector3(), up: 1.2 };
  function stroll(where: Place = 'town') {
    watch.up = 1.2;
    if (where === 'green') {
      const g = bell.leaving;
      walking = { ...g.at, ...g.to, t: 0 };
      watch.from.copy(g.eye);
    } else if (where === 'yard') {
      walking = { ...mud.leaving.at, ...mud.leaving.to, t: 0 };
      watch.from.copy(mud.leaving.eye());
      watch.up = 0.75;
    } else if (where === 'fire') {
      walking = { ...ghost.leaving.at, ...ghost.leaving.to, t: 0 };
      watch.from.copy(ghost.leaving.eye());
    } else if (where === 'field') {
      // along the village path, on the other side of the grass
      const z = rice.plot.z, a = F(-1.6, z + 1.5), e = F(3.1, z + 2.6);
      walking = { ...a, dx: 0, dz: 1, t: 0 };
      watch.from.set(e.x, world.surface(e.x, e.z) + 1.7, e.z);
    } else {
      walking = { x: TABLE.x + 5.2, z: TABLE.z - 4.9, dx: 1, dz: 0, t: 0 };
      watch.from.set(TABLE.x + 2.4, world.surface(TABLE.x, TABLE.z) + 1.75, TABLE.z - 3.4);
    }
    gaze = true;
    lady.root.visible = true;
    scene.add(shade);
  }

  // ----- Taking him along
  function come() {
    s.along = true;
    keep();
    race.muster();
    grandpa.follow();
  }
  /** Back to the tea table, by means he does not explain. */
  function waitHere() {
    s.along = false;
    keep();
    grandpa.away();
    if (!feast.home) race.muster();
  }

  const mine: MoodThing[] = [
    {
      id: 'dream-grandpa', r: 1.1,
      pos: () => (s.stage !== 'free' || race.racing || rice.on ? null : s.along || feast.home ? (grandpa.here && !grandpa.riding ? new THREE.Vector3(grandpa.at.x, grandpa.at.y + 1.2, grandpa.at.z) : null) : (() => { const m = race.garage.crew.get('thet')!; return new THREE.Vector3(m.x, m.y + 1, m.z); })()),
      name: () => FRIENDS.thet.name.join(' · '),
      state: () => FRIENDS.thet.role.join(' · '),
      menu: () => [
        { my: 'အိပ်မက်စာအုပ် ကြည့်မယ်', en: 'Look at the notebook', ok: true, go: () => book.open(s) },
        s.along && feast.home ? { my: 'ခင်လေးဆီ ပြန်ပို့မယ်', en: 'Back to Khin Lay with you', ok: true, go: waitHere } : s.along ? { my: 'လက်ဖက်ရည်ဆိုင်မှာ စောင့်နေပါ အဖိုး', en: 'Wait for me at the tea table, Grandpa', ok: true, go: waitHere } : { my: 'အတူလိုက်ခဲ့ပါ အဖိုး', en: 'Come along with me, Grandpa', ok: true, go: come },
      ],
    },
  ];

  if (s.stage === 'free' && s.along) grandpa.follow();
  const dialog = document.querySelector<HTMLElement>('#dialog')!;
  /** Talking round the tea table. */
  const seated = () => s.stage !== 'jetty' && s.stage !== 'drive' && !race.racing && !dialog.hidden && Math.hypot(host.p.x - TABLE.x, host.p.z - TABLE.z) < 9;
  let begun = false;
  let quiet = 0;
  /** What the page shows is the story's, and not the everyday game's. */
  const dreaming = (on: boolean) => document.body.classList.toggle('dreaming', on);

  return {
    things: [...race.things!.filter((t) => t.id !== 'race-thet'), ...farm.things!.map((q) => (q.id.startsWith('plot-') ? { ...q, pos: () => (rice.on && rice.holds(q.id) ? null : q.pos()), hit: (ray: THREE.Ray) => (rice.on ? null : q.hit!(ray)), menu: () => (rice.holds(q.id) ? [{ my: 'အဖိုးနဲ့ လယ်ဆက်လုပ်မယ်', en: 'Go on with the field, with Grandpa', ok: true, go: () => rice.start() }] : q.menu()) } : q)), ...paint.things!, years.thing, feast.pair, ...mine],
    job: () => (rice.on ? null : farm.job!()), picks: farm.picks, pick: farm.pick, halt: farm.halt, bag: farm.bag, before: paint.before,
    keyUp(code) { rice.keyUp(code); farm.keyUp!(code); paint.keyUp!(code); },
    get shooter() { return paint.shooter; },
    get lifted() { return paint.lifted || farm.lifted; },
    get dusty() { return farm.dusty; },
    reaches: () => !!farm.reaches?.(),
    get lite() { return paint.lite; },
    get working() { return !rice.on && !bell.on && !mud.on && !ghost.on && !feast.on && !!farm.working; },
    get pose() { return feast.on ? feast.pose : ghost.on ? ghost.pose : rice.on ? rice.pose ?? farm.pose : farm.pose; },
    get hold() { return rice.on ? rice.hold : null; },
    get sway() { return farm.sway; },
    get pace() { return paint.on ? paint.pace : rice.on ? rice.pace : farm.pace; },
    next() {
      if (opening.on) return { my: 'အဖိုးကို လက်ဖက်ရည်ဆိုင်ဆီ ပို့ပါ', en: 'Take Grandpa to the tea table', at: TABLE };
      if (paint.on || mud.on || ghost.on || feast.on) return null;
      if (race.racing) return race.next!();
      if (farm.working || farm.restless) return farm.next!();
      if (!s.years) return { my: 'နာရီဆိုင်မှာ အသက် ၁ နှစ် ဝယ်ပါ။ လယ်လုပ်တာနဲ့ အလုပ်တွေက ငွေပဲရတယ်၊ အသက် မလျော့ဘူး', en: 'Buy a year at the watch stall. Farming and errands earn money and never cost years', at: years.front };
      if (feast.due) return s.debt ? { my: 'အဖိုးဆီက ချေးထားတဲ့ ၁ နှစ် ပြန်ဆပ်ပါ။ ပြီးရင် မွေးနေ့ပွဲ!', en: 'Pay back Grandpa’s year, and then: the birthday!', at: years.front } : { my: '🎂 မွေးနေ့ပွဲ အသင့်ပဲ။ အိပ်မက်စာအုပ် ဖွင့်ပါ (J)', en: '🎂 Ready for the birthday party. Open the notebook (J)' };
      if (s.mine) return { my: `${WISHES[s.mine].icon} ${WISHES[s.mine].how[0]} (${Math.round(far() * 100)}%)`, en: WISHES[s.mine].how[1] };
      return s.done.length ? { my: 'အိပ်မက်စာအုပ် ဖွင့်ပါ (J)', en: 'Open the notebook of dreams (J)' } : { my: 'အိပ်မက်စာအုပ် ဖွင့်ပြီး တစ်ခုရွေးပါ (J)', en: 'Open the notebook and pick a dream (J)', at: TABLE };
    },
    journal: () => [
      { title: ['အဖိုးရဲ့ အိပ်မက် ၅ ခု', 'Grandpa’s five dreams'], text: [`${s.done.length} ခု ပြီးပြီ။ ဓာတ်ပုံ ${s.pieces} စိတ် ရပြီ။`, `${s.done.length} done, ${s.pieces} of 5 pieces of the photograph.`], main: true },
      ...(s.done.includes('moat') ? race.journal!() : []),
      ...(s.done.includes('rice') ? farm.journal!() : []),
      ...(s.done.includes('mud') ? paint.journal!() : []),
    ],
    dots: () => (opening.on ? [] : ghost.on ? [] : [...race.dots!(), ...(s.done.includes('rice') ? farm.dots!() : []), ...(s.done.includes('mud') ? paint.dots!() : [])]),
    route() {
      const c = opening.course;
      if (!c) return farm.route!() ?? race.route!();
      const line = c.marks.filter((_, i) => i * c.step > opening.s && i % 3 === 0);
      return line.length > 1 ? { line, name: c.name, sure: true } : null;
    },
    key(code) {
      if (book.key(code)) return true;
      if (opening.on) {
        if (['Space', 'Enter', 'KeyE'].includes(code) && opening.held) { opening.skip(); return true; }
        if (code === 'KeyR') { opening.reset(); return true; }
        if (code === 'Escape') { opening.finish(); return true; }
        // nobody is put down in the middle of the road
        return ['KeyE', 'KeyK', 'KeyJ', 'KeyB', 'KeyV'].includes(code);
      }
      if (rice.on) return rice.key(code);
      if (feast.on) return feast.key(code);
      if (ghost.on) return ghost.key(code);
      if (bell.on || mud.staged) return true;
      if (paint.key!(code)) return true;
      if (race.key!(code) || farm.key!(code)) return true;
      if (code === 'KeyJ' && s.stage === 'free' && !race.racing) {
        if (wantJournal) { wantJournal = false; return false; }
        if (host.free() && !host.reading()) { book.open(s); return true; }
      }
      return false;
    },
    click: () => (feast.on ? (feast.click(), true) : opening.held ? opening.skip() : rice.on ? (rice.click(), true) : race.click!() || farm.click!()),
    get locked() { return opening.held || book.isOpen || gaze || rice.held || bell.on || ghost.locked || feast.on || mud.staged || !!paint.locked || !!race.locked || !!farm.locked; },
    get alarm() { return race.alarm || farm.alarm || paint.alarm || ghost.on; },
    get scene() { return opening.on || book.isOpen || gaze || rice.on || bell.on || mud.on || ghost.on || feast.on; },
    get full() { return s.along && !!grandpa.riding; },
    get restless() { return opening.on || book.isOpen || rice.on || bell.on || mud.on || ghost.on || feast.on || !!paint.restless || !!race.restless || !!farm.restless; },
    view(cam) {
      opening.view(cam);
      race.view!(cam);
      farm.view!(cam);
      paint.view!(cam);
      if (opening.on) return;
      if (rice.on) { rice.view(cam); return; }
      if (bell.on && !(gaze && walking)) { bell.view(cam); return; }
      if (feast.on) { feast.view(cam); return; }
      if (ghost.on && !(gaze && walking)) { ghost.view(cam); return; }
      if (mud.staged && !(gaze && walking)) { mud.view(cam); return; }
      if (paint.on) return;
      const y = world.surface(TABLE.x, TABLE.z);
      if (gaze && walking) { cam.position.copy(watch.from); cam.lookAt(walking.x, world.surface(walking.x, walking.z) + watch.up, walking.z); } else if (seated()) {
        // at the table with them, low enough to see under the brim of a hat
        cam.position.set(TABLE.x + 2.7, y + 1.6, TABLE.z - 2.15);
        cam.lookAt(TABLE.x - 0.5, y + 0.05, TABLE.z - 0.25);
      }
    },
    update(dt, time) {
      if (!begun) {
        begun = true;
        // a page left half way begins that scene again
        if (s.stage === 'jetty') { opening.landing(); s.stage = 'drive'; } else if (s.stage === 'drive') opening.go();
        else if (s.stage === 'tea') host.say(table(() => { s.stage = 'free'; keep(); book.open(s); }));
      }
      words.update(dt);
      if (after > 0) { after -= dt; if (after <= 0 && host.reading()) after = 0.1; if (after <= 0) gaze = false; }
      opening.update(dt, time);
      dreaming(opening.on || gaze || rice.on || bell.on || mud.staged || ghost.on || feast.on || seated());
      if (!opening.on) race.update!(dt, time);
      farm.update!(dt, time);
      rice.update(dt, time);
      paint.update!(dt, time);
      mud.update(dt);
      ghost.update(dt);
      feast.update(dt, !walking && !gaze && !opening.on && !rice.on && !bell.on && !mud.on && !ghost.on && !paint.on && !race.racing);
      if (s.mine && !feast.on && host.free() && !host.reading() && !book.isOpen && !race.racing && !paint.on && far() >= 1) {
        const w = s.mine;
        s.lived = [...(s.lived ?? []).filter((q) => q !== w), w];
        wish(undefined);
        host.sound.chime();
        host.say(cameTrue(w, s.lived, wish));
      }
      years.update(dt);
      bell.update(dt, s.stage === 'free' && !opening.on && !rice.on && !race.racing && !farm.restless && !mud.on && !ghost.on && !feast.on && !paint.restless && !gaze && !book.isOpen);
      // once everybody has done talking about it
      quiet = s.years || opening.on || rice.on || bell.on || mud.on || ghost.on || feast.on || paint.restless || race.racing || farm.restless || gaze || book.isOpen || host.reading() || !host.free() ? 0 : quiet + dt;
      if (quiet > 1.2) { quiet = 0; years.lend(); }
      // on the back for his own race
      if (race.racing && race.mount && race.record.step === 0) { if (grandpa.riding !== race.mount) grandpa.board(race.mount); } else if (!opening.on && !rice.on && !bell.on && !mud.on && !ghost.on && !feast.on && !feast.home && !s.along && grandpa.here) grandpa.away();
      race.garage.crew.get('thet')!.here = s.stage !== 'jetty' && s.stage !== 'drive' && !s.along && !feast.home && !grandpa.here && !opening.on;
      grandpa.update(dt);
      if (walking && feast.on) { walking = null; shade.removeFromParent(); }
      if (walking) {
        walking.t += dt;
        walking.x += walking.dx * dt * 0.95;
        walking.z += walking.dz * dt * 0.95;
        const y = world.surface(walking.x, walking.z);
        lady.root.position.set(walking.x, y, walking.z);
        lady.root.rotation.y = Math.atan2(-walking.dx, -walking.dz);
        lady.update(dt, dt * 0.95, 0.95, false);
        shade.position.set(walking.x + 0.1, y + 1.02, walking.z - 0.12);
        if (walking.t > 45) { walking = null; lady.root.visible = false; shade.removeFromParent(); }
      }
    },
    debug: { s, world, scene, years, race, farm, rice, bell, mud, ghost, feast, far, paint, grandpa, opening, book, words, lady, shade, fulfilled, stroll },
  };
}
