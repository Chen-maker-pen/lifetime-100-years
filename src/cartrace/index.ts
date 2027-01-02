import * as THREE from 'three';
import { audio } from '../audio';
import type { RadioSet } from '../audio/radio';
import { voices } from '../audio/voices';
import { CROPS } from '../farmlife/crops';
import type { FarmState } from '../farmlife/state';
import { Bubbles, type JournalRow } from '../living/journal';
import type { T2 } from '../living/missions';
import type { MoodHost, MoodThing } from '../mood/types';
import { createRaceHud, lapTime, type ResultRow } from '../race/hud';
import { mark } from '../sky/bare';
import { sky } from '../sky/state';
import { Avatar } from '../thazin/avatar';
import type { P2 } from '../trip/layout';
import { myNum } from '../trip/ui';
import { canvasTexture, signBoard } from '../trip/world';
import { createBars } from './bars';
import { call, go, homeward, knock, LAPS, LENGTH, pull, rival, team, type Cart, type Entry, type Rival, type Team } from './drive';
import { createGround, type Ground } from './ground';
import { CARTER_IDS, CARTERS, MINE, type CarterId, type PersonId } from './people';
import { Rig } from './rig';
import { CAKE, FEED, PORTIONS } from './state';
import { BICKER, called, QUARRELS, ready, ROUNDS, SHOUTS, tell, type Moment, type Teller } from './story';
import { BENDS, FAIR, inMud, LAP, placeAt } from './track';

// The village festival and its bullock cart races (လှည်းပြိုင်ပွဲ), a part of
// Farming Life. The words are in story.ts, the driving in drive.ts, the field
// in track.ts and ground.ts. What is grown on the player's land feeds the
// bullocks, and bullocks that have won plough faster at home.

const STORY = ROUNDS.length;
/** Prize money of an ordinary race, once a day. */
const PURSE = 6000;
const MIDDLE = { x: -290, z: 225 };
/** The notice by the bus road, where the lane to the field begins. */
export const BOARD = { x: -253.6, z: 60.5, h: Math.PI };
const GRID_LINE = 3.3;

interface Runner extends Rival { rig: Rig; ahead: boolean }
interface Heat {
  /** The race of the story, or null for one run for its own sake. */
  round: number | null;
  phase: 'grid' | 'count' | 'run' | 'done' | 'page';
  /** Seconds in this phase, and since the start. */
  t: number; clock: number;
  me: Team; rivals: Runner[];
  time: number | null;
  lines: number; cues: number; tick: number;
  last: number; led: boolean; bump: number; hoof: number;
}

export function createFair(host: MoodHost, farm: FarmState, o: { day(): number; save(): void }) {
  const { p, world, game } = host;
  const s = farm.fair;
  const bubbles = new Bubbles();
  const bars = createBars();
  const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  const far = (q: P2) => Math.hypot(q.x - p.x, q.z - p.z);
  const land = (x: number, z: number) => world.surface(x, z);
  const hud = createRaceHud({ quit: () => giveUp(), home: () => leave() }, CARTERS, ['ရွာပြန်', 'Back to the village']);
  let heat: Heat | null = null;
  let moving = false;
  let inside = false;
  const champion = () => s.step >= STORY;

  // -------------------------------------------------------------------
  // The field, built a piece at a time as the player comes near
  let ground: Ground | null = null;
  const rigs = new Map<CarterId | 'you', Rig>();
  const folk = new Map<PersonId, { body: Avatar; x: number; z: number; h: number }>();
  let music: RadioSet | null = null;
  const parked = new Map<CarterId | 'you', Cart>();
  (['you', ...CARTER_IDS] as const).forEach((id, i) => { const at = FAIR.paddock[i]; parked.set(id, { ...at, v: 0, s: 0, side: 0, steer: 0, tip: 0 }); });
  const stand = (id: PersonId) => (id === 'daw' ? FAIR.daw : { x: parked.get(id)!.x + 4.5, z: parked.get(id)!.z - 1.9, h: -Math.PI / 2 });
  const builds: (() => void)[] = [
    () => {
      ground = createGround(host.scene, world);
      music = audio.radio.set({ x: FAIR.stage.x, y: land(FAIR.stage.x, FAIR.stage.z) + 4, z: FAIR.stage.z, station: 0, level: 0, range: 120 });
      host.scene.add(puffs);
    },
    ...(['you', ...CARTER_IDS] as const).map((id) => () => {
      const who = id === 'you' ? MINE : CARTERS[id];
      const r = new Rig(world.materials, who.color, who.oxen!, id === 'you' ? null : CARTERS[id].look, id === 'you' ? '' : CARTERS[id].name[0]);
      r.place(parked.get(id)!, land, 0);
      host.scene.add(r.root);
      rigs.set(id, r);
    }),
    ...(Object.keys(CARTERS) as PersonId[]).map((id) => () => {
      const body = new Avatar(CARTERS[id].look);
      body.who = CARTERS[id].name[0];
      host.scene.add(body.root);
      folk.set(id, { body, ...stand(id) });
    }),
  ];
  const build = (all = false) => { do builds.shift()?.(); while (all && builds.length); };
  // carts at rest cannot be walked through
  const open = world.walkable;
  world.walkable = (x, z, ...rest) => open(x, z, ...rest) && (!!heat || !rigs.size || ![...parked.values()].some((c) => x > c.x - 1.6 && x < c.x + 4 && Math.abs(z - c.z) < 1.15));

  const board = signBoard('← လှည်းပြိုင်ပွဲ', 'Festival & bullock cart races', '#7d2a1e', '#ffe9b0', 2.6, 0.8);
  {
    const g = new THREE.Group();
    g.position.set(BOARD.x, land(BOARD.x, BOARD.z), BOARD.z);
    g.rotation.y = BOARD.h;
    board.position.y = 1.75;
    g.add(board);
    for (const x of [-1.15, 1.15]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 8), world.materials.bamboo); q.position.set(x, 1.2, -0.08); q.castShadow = true; g.add(q); }
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 0.04), world.materials.darkWood);
    back.position.set(0, 1.75, -0.04);
    g.add(back);
    host.scene.add(g);
  }

  // ----- Dust behind the wheels
  const MANY = 90;
  const soft = canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.34)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const powder = mark(new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: 0.5, depthWrite: false }), 'NO_SNOW');
  const EARTH = new THREE.Color('#cdb088'), SNOW = new THREE.Color('#e9eef5');
  const puffs = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), powder, MANY);
  puffs.frustumCulled = false;
  const dust = Array.from({ length: MANY }, () => ({ x: 0, y: -50, z: 0, age: 9, big: 0 }));
  let puffed = 0;
  const m4 = new THREE.Matrix4(), puffAt = new THREE.Vector3(), puffBig = new THREE.Vector3();
  function kick(c: Cart, dt: number) {
    // nothing flies up from wet ground
    if (sky.wet > 0.35 && sky.cover < 0.3) return;
    if (c.v < 3 || Math.random() > dt * c.v * 1.5 || inMud(c.s, c.side)) return;
    const e = Math.random() < 0.5 ? -0.75 : 0.75;
    const x = c.x + Math.cos(c.h) * e + Math.sin(c.h) * 0.6, z = c.z - Math.sin(c.h) * e + Math.cos(c.h) * 0.6;
    Object.assign(dust[puffed++ % MANY], { x, y: land(x, z) + 0.2, z, age: 0, big: 0.5 + Math.random() * 0.5 });
  }
  function settle(dt: number) {
    puffs.visible = !!heat;
    if (!heat) return;
    powder.color.lerpColors(EARTH, SNOW, sky.cover);
    dust.forEach((d, i) => {
      d.age += dt;
      const k = d.age / 1.7;
      const r = k > 1 ? 0 : d.big * (0.35 + k * 1.1) * Math.min(1, (1 - k) * 2.5);
      puffs.setMatrixAt(i, m4.compose(puffAt.set(d.x, d.y + r * 0.5 + k * 0.5, d.z), host.camera.quaternion, puffBig.setScalar(r * 1.5)));
    });
    puffs.instanceMatrix.needsUpdate = true;
  }

  // -------------------------------------------------------------------
  // Coming and going
  function fade(then: () => void) {
    if (moving) return;
    moving = true;
    host.behindFade(() => { moving = false; then(); });
  }
  const arrive = () => host.setPose(FAIR.arrive.x, FAIR.arrive.z, FAIR.arrive.h);
  /** The festival is a daytime thing: at night the clock runs on to the morning. */
  function daylight() {
    const now = game.minutes % 1440;
    if (now > 17.25 * 60 || now < 6.5 * 60) game.pass((7.5 * 60 - now + 1440) % 1440);
  }
  function visit() { fade(() => { host.dismount(); build(true); daylight(); arrive(); }); }
  function leave() {
    if (heat || moving || !host.free()) return;
    fade(() => { host.dismount(); const at = host.clear({ x: BOARD.x + 1.6, z: BOARD.z - 2 }); host.setPose(at.x, at.z, 0); });
  }
  function clear() {
    if (!heat) return;
    heat = null;
    hud.racing(false);
    hud.close();
    bars.show(false);
    silence();
    for (const [id, r] of rigs) { r.place(parked.get(id)!, land, 0); }
  }
  /** Back among the carts when a race is over. */
  function home(then: () => void) {
    fade(() => { clear(); arrive(); host.persist(); then(); });
  }

  // -------------------------------------------------------------------
  // Talk
  const teller: Teller = {
    s, name: () => host.name(),
    wager: () => (host.stakes && !champion() ? { risk: host.stakes.risk('hard'), note: host.stakes.say('hard', ROUNDS[s.step].prize), ok: host.stakes.enough('hard') } : null),
    race: () => start(champion() ? null : s.step),
    rile(who) { s.riled[who] = true; o.save(); },
    goodwill: (n) => host.goodwill(n),
    next() {
      s.step++;
      s.opened = false;
      s.tries = 0;
      o.save();
      host.sound.chime();
      if (champion()) host.toast(['ချန်ပီယံ! ခြူဆွဲထားတဲ့ နွားတွေက လယ်ကို နှစ်ဆ မြန်မြန် ထွန်ပေးမယ်', 'Champion! With the brass bells on, the bullocks plough your land twice as fast'], true);
      else host.toast([`ပွဲ ${myNum(s.step + 1)} — ${ROUNDS[s.step].title[0]}`, `Race ${s.step + 1}: ${ROUNDS[s.step].title[1]}`], true);
    },
  };
  const speak = (id: PersonId, seconds: number) => { const f = folk.get(id); f?.body.react('talk', seconds); };
  function hail(id: PersonId) {
    speak(id, 5);
    if (champion()) {
      const q = QUARRELS.find(([who]) => who === id) ?? QUARRELS[s.races % QUARRELS.length];
      host.say(tell([q], [...ready(teller), { my: 'ဒီနေ့တော့ မပြိုင်တော့ဘူး', en: 'Not today', pick: () => null }]));
      return;
    }
    const r = ROUNDS[s.step];
    if (s.opened) { host.say(tell([r.again], ready(teller))); return; }
    s.opened = true;
    o.save();
    host.say(r.open(teller));
  }

  /** Something from the player's own field, or cake from the stall. */
  function feed(what: (typeof FEED)[number] | null) {
    if (s.fed >= PORTIONS) return;
    if (what) farm.store[what.crop] = (farm.store[what.crop] ?? 0) - what.n;
    else if (!host.pay(CAKE, ['နှမ်းဖတ်', 'Sesame cake'])) return;
    s.fed++;
    audio.play('ox', { x: p.x, y: p.y + 1, z: p.z });
    host.pop(`${what ? CROPS[what.crop].icon : '🟤'} ${s.fed}/${PORTIONS}`);
    if (s.fed === PORTIONS) host.toast(['နွားတွေ ဝပြီ။ အားအပြည့်နဲ့ ပြိုင်နိုင်ပြီ', 'They are full and shining. They will run with all their strength'], true);
    o.save();
  }
  function feedMenu(): ReturnType<MoodThing['menu']> {
    const full = s.fed >= PORTIONS;
    return [
      ...FEED.map((f) => {
        const c = CROPS[f.crop], have = farm.store[f.crop] ?? 0;
        return { my: `${c.icon} ${c.name[0]} ${myNum(f.n)} ${c.unit[0]} ကျွေး`, en: `Feed ${f.n} ${c.unit[1]} of ${c.name[1].toLowerCase()} (you have ${have})`, ok: !full && have >= f.n, reason: full ? 'ဝနေပြီ · They are full' : 'ကိုယ့်လယ်မှာ စိုက်ပြီး ယူလာပါ · Grow it on your own land', go: () => feed(f) };
      }),
      { my: `နှမ်းဖတ် ဝယ်ကျွေး`, en: `Buy them sesame cake (${CAKE.toLocaleString('en-US')} Ks)`, ok: !full && game.money >= CAKE, reason: full ? 'ဝနေပြီ · They are full' : 'ငွေမလောက် · Not enough kyat', go: () => feed(null) },
      { my: 'လှည်းပေါ်တက်ပြီး ပြိုင်မယ်', en: 'Climb up and race', ok: !moving, go: () => hail('daw') },
    ];
  }

  // -------------------------------------------------------------------
  // The race
  function field(round: number | null): Entry[] {
    const hot = (e: Entry) => ({ ...e, skill: e.skill * (s.riled[e.id] ? 1.012 : 1) });
    if (round !== null) {
      const ease = 1 - Math.min(0.14, s.tries * 0.03);
      return ROUNDS[round].field.map((e) => hot({ ...e, skill: e.skill * ease * (1 - (host.stakes?.help() ?? 0) / 2) }));
    }
    // they get better as the player does
    const more = Math.min(0.03, Math.max(0, s.wins - STORY) * 0.003);
    return ([['htaung', 0.9], ['maung', 0.89], ['thandar', 0.91], ['thardin', 0.94]] as const).map(([id, k]) => hot({ id, skill: k + more }));
  }
  function start(round: number | null) {
    if (round !== null && host.stakes && !host.stakes.enough('hard')) { host.toast(['အသက်နှစ် မလောက်တော့ဘူး', 'Not enough years left to stake'], false); return; }
    fade(() => {
      clear();
      host.dismount();
      build(true);
      daylight();
      const entries = field(round);
      const spot = (i: number) => [-4 - Math.floor(i / 2) * 6.5, i % 2 ? 2.7 : -2.7] as const;
      const me = team(...spot(entries.length), s.fed);
      host.setPose(me.x, me.z, me.h);
      heat = {
        round, phase: 'grid', t: 0, clock: 0, me, time: null, lines: 0, cues: 0, tick: 9, last: 0, led: false, bump: 0, hoof: 0,
        rivals: entries.map((e, i) => ({ ...rival(e, ...spot(i)), rig: rigs.get(e.id)!, ahead: true })),
      };
      held.clear();
      hud.racing(true);
      const name: T2 = round === null ? ['ရွာပွဲတော် လှည်းပြိုင်ပွဲ', 'The festival cart race'] : ROUNDS[round].title;
      hud.big(name[0], name[1], 'small title');
      behind = me.h;
    });
  }
  function giveUp() {
    if (!heat || moving || heat.phase === 'page') return;
    const lost = host.stakes && heat.round !== null && heat.phase === 'run' ? host.stakes.lose('hard') : null;
    home(() => host.toast(lost ? ['ပွဲရပ်လိုက်တယ်', lost] : ['ပွဲရပ်လိုက်တယ်။ ပြန်ပြိုင်ချင်ရင် ဒေါ်စိန်မြကို ပြောပါ', 'You gave up the race. Talk to Daw Sein Mya to try again']));
  }

  function results(h: Heat): (ResultRow & { sort: number })[] {
    const rows: (ResultRow & { sort: number })[] = h.rivals.map((r) => { const time = r.time ?? h.time! + (LENGTH - r.s) / 8.4; return { id: r.id, name: CARTERS[r.id].name, time: lapTime(time), sort: time }; });
    rows.push({ id: 'you', name: [host.name(), 'You'], time: lapTime(h.time!), sort: h.time! });
    return rows.sort((a, b) => a.sort - b.sort);
  }
  function finished(h: Heat) {
    const rows = results(h);
    const place = rows.findIndex((r) => r.id === 'you') + 1;
    const r = h.round === null ? null : ROUNDS[h.round];
    const won = r ? r.won(place, rows.slice(place).map((q) => q.id as CarterId)) : place === 1;
    const best = s.best, record = best === null || h.time! < best;
    if (record) s.best = h.time!;
    s.races++;
    if (won) s.wins++; else if (r) s.tries++;
    s.riled = {};
    s.fed = 0;
    let purse = won && r ? host.stakes?.prize('hard', r.prize) ?? r.prize : 0;
    if (won && !r && s.paid !== o.day()) { s.paid = o.day(); purse = PURSE; }
    o.save();
    if (purse) host.earn(purse, ['လှည်းပြိုင်ပွဲဆု', 'Cart race prize']);
    audio.play(won ? 'bell.gong' : 'bell.small');
    h.phase = 'page';
    h.t = 0;
    bars.show(false);
    const facts: string[] = [];
    if (r && !won && host.stakes) facts.push(host.stakes.lose('hard'));
    if (purse) facts.push(`ဆုကြေး +${purse.toLocaleString('en-US')} ကျပ် · Prize`);
    else if (won && !r) facts.push('ဒီနေ့ဆု ယူပြီးပြီ။ မနက်ဖြန် ပြန်ရမယ် · Today’s purse is already yours; there is another tomorrow');
    if (record) facts.push(best === null ? 'ပထမဆုံး စံချိန် · First time set' : `စံချိန်သစ်! ${lapTime(best)} ကနေ ${lapTime(h.time!)} · New best`);
    if (!won) facts.push('နွားတွေကို ကိုယ့်လယ်က ပြောင်းဖူး၊ မြေပဲ ကျွေးရင် ပိုအားရှိမယ် · Feed the bullocks corn or groundnuts from your land and they last longer');
    const again: [T2, () => void] = [[r && host.stakes ? `ထပ်ပြိုင် · ${host.stakes.risk('hard')}` : 'ထပ်ပြိုင်', 'Race again'], () => start(h.round)];
    hud.page({
      good: won,
      title: won ? (place === 1 ? ['နိုင်ပြီ!', 'You won!'] : ['အောင်ပြီ!', 'You did it!']) : ['ရှုံးသွားပြီ', 'Not this time'],
      sub: r ? (won ? [`ပွဲ ${myNum(h.round! + 1)} — ${r.title[0]}`, `Race ${h.round! + 1}: ${r.title[1]}`] : r.goal) : won ? ['ရွာသူရွာသားတွေ လက်ခုပ်တီးနေတယ်', 'The whole village is clapping'] : ['နောက်တစ်ပွဲ ရှိသေးတယ်', 'There is always another race'],
      rows, facts,
      buttons: won && r ? [[['သူငယ်ချင်းတွေဆီ', 'To your friends'], () => home(() => host.say(r.after(teller)))]]
        : [...(r && host.stakes && !host.stakes.enough('hard') ? [] : [again]), [['ပွဲတော်ကွင်းပြန်', 'Back to the fair'], () => home(() => { if (r) host.say(tell(r.lost, () => {})); })]],
    });
  }

  // ----- Shouting
  let hush = 0;
  let queue: { id: PersonId; line: T2 }[] = [];
  const shouting = () => hush > 0 || (voices.speaking && hush > -5);
  function aloud(id: PersonId, line: T2) { hud.shout(id, line); voices.say(called(id), `“${line[0]}”`, 0.7); hush = 3.1; }
  /** Said now, or as soon as whoever is speaking has done. */
  function shout(id: PersonId, line: T2) { if (shouting()) { if (queue.length < 2) queue.push({ id, line }); } else aloud(id, line); }
  function silence() { queue = []; hush = 0; hud.shout(null); voices.hush(); }
  function jeer(moment: Moment, who: PersonId[], odds = 1) {
    if (shouting() || Math.random() > odds) return;
    const can = who.filter((id) => SHOUTS[id][moment]);
    if (can.length) { const id = pick(can); aloud(id, pick(SHOUTS[id][moment]!)); }
  }

  // ----- Every frame of it
  const held = new Set<string>();
  const down = (...codes: string[]) => (codes.some((c) => held.has(c)) ? 1 : 0);
  function run(h: Heat, dt: number) {
    h.t += dt;
    hush -= dt;
    if (!shouting()) { const q = queue.shift(); if (q) aloud(q.id, q.line); else hud.shout(null); }
    const { me, rivals } = h;
    if (h.phase === 'grid') {
      const grid = h.round === null ? [] : ROUNDS[h.round].grid;
      hud.note(h.t > 1 ? ['ကျော်မယ် — Space', 'Space to skip'] : null, true);
      if (h.t > 1.4 + h.lines * GRID_LINE && h.lines < grid.length && !shouting()) { const [who, my, en] = grid[h.lines++]; aloud(who as PersonId, [my, en]); }
      if (h.t > 2.4 + grid.length * GRID_LINE && h.lines >= grid.length && !shouting()) { hud.note(null); h.phase = 'count'; h.t = 0; h.tick = 4; }
    } else if (h.phase === 'count') {
      const n = 3 - Math.floor(h.t / 0.9);
      if (n !== h.tick) {
        h.tick = n;
        if (n > 0) { hud.big(['', '၁', '၂', '၃'][n], String(n)); audio.play('bell.small'); } else {
          hud.big('ထွက်!', 'GO!', 'go');
          audio.play('bell.gong');
          ground?.cheer(1);
          h.phase = 'run';
          h.t = 0;
          bars.show(true);
          jeer('start', [...rivals.map((r) => r.id), 'daw']);
        }
      }
    } else if (h.phase !== 'page') {
      h.clock += dt;
      race(h, dt);
    }
    // everyone where they now are
    rigs.get('you')!.place(me, land, dt);
    for (const r of rivals) r.rig.place(r, land, dt);
    behind += Math.atan2(Math.sin(me.h - behind), Math.cos(me.h - behind)) * (1 - Math.exp(-dt * 4.5));
    p.x = me.x;
    p.z = me.z;
    p.heading = me.h;
    p.vx = p.vz = 0;
  }
  function race(h: Heat, dt: number) {
    const { me, rivals } = h;
    const over = h.phase === 'done';
    const news = pull(me, over ? { go: me.v > 3 ? -1 : 0, turn: homeward(me), flat: false } : { go: down('KeyW', 'ArrowUp') - 2 * down('KeyS', 'ArrowDown'), turn: down('KeyA', 'ArrowLeft') - down('KeyD', 'ArrowRight'), flat: !!down('ShiftLeft', 'ShiftRight') }, dt);
    if (news === 'spill') { audio.play('crash', null, { level: 0.4 }); jeer('spill', ['daw']); }
    if (news === 'spent') audio.play('ox', { x: me.x, y: p.y + 1, z: me.z });
    const all: Cart[] = [...rivals, me];
    h.bump -= dt;
    for (const r of rivals) {
      if (go(r, all, me, h.clock, dt)) jeer('slip', [r.id], 0.7);
      const hit = over ? 0 : knock(me, r, dt);
      if (hit > 0.12 && h.bump < 0) { h.bump = 1.6; audio.play('crash', null, { level: 0.16 + hit * 0.14, rate: 1.4 }); jeer('knock', [r.id], 0.6); }
      kick(r, dt);
    }
    kick(me, dt);
    // hooves
    h.hoof += me.v * dt;
    if (h.hoof > 1.15) { h.hoof = 0; host.sound.step(world.footing(me.x, me.z, p.y).kind, false, 1.3); }
    if (over) { if (h.t > 3) finished(h); return; }
    bars.update(me, dt);

    const order = [...rivals.map((r) => ({ id: r.id as string, s: r.s, name: CARTERS[r.id].name })), { id: 'you', s: me.s, name: [host.name(), 'You'] as T2 }].sort((a, b) => b.s - a.s);
    const place = order.findIndex((q) => q.id === 'you') + 1;
    hud.show({
      place, of: order.length, time: h.clock, way: me.s / LENGTH, best: s.best,
      lap: `အပတ် ${myNum(Math.min(LAPS, Math.max(1, Math.floor(me.s / LAP) + 1)))}/${myNum(LAPS)} · Lap`,
      order: order.map((q) => { const d = (q.s - me.s) / Math.max(6, me.v); return { id: q.id, name: q.name, hot: q.id !== 'you' && !!s.riled[q.id as CarterId], gap: q.id === 'you' ? '' : `${d > 0 ? '−' : '+'}${Math.min(99, Math.abs(d)).toFixed(1)}` }; }),
    });
    const to = (b: (typeof BENDS)[number]) => ((b.s - me.s) % LAP + LAP) % LAP;
    const bend = BENDS.map((b) => ({ ...b, in: to(b) })).sort((a, b) => a.in - b.in)[0];
    hud.bend(bend.in < 14 + me.v * 2.4 ? bend : null);

    // ----- what there is to shout about
    const cue = h.round === null ? undefined : ROUNDS[h.round].cues[h.cues];
    if (cue && me.s > cue[0] * LENGTH) { h.cues++; shout(cue[1], [cue[2], cue[3]]); }
    for (const r of rivals) {
      const lead = r.s - me.s;
      if (r.ahead && lead < -2) { r.ahead = false; if (h.clock > 2) { audio.play('bell.small', undefined, { level: 0.25 }); ground?.cheer(0.7); jeer('pass', [r.id]); } } else if (!r.ahead && lead > 2) { r.ahead = true; jeer('passed', [r.id]); }
    }
    if (place === order.length) { h.last += dt; if (h.last > 11) { h.last = -14; jeer('behind', ['daw']); } } else h.last = Math.min(h.last, 0);
    if (place === 1 && !h.led && h.clock > 6) { h.led = true; jeer('lead', ['daw']); }

    hud.note(me.down > 0 ? ['လှည်း စောင်းသွားပြီ! ကွေ့ခါနီး S နဲ့ လျှော့ပါ', 'The cart tipped! Ease off with S before a bend']
      : Math.abs(me.tip) > 0.35 ? ['ဘီးမြောက်နေပြီ! လျှော့ပါ (S)', 'A wheel is lifting! Ease off (S)']
        : inMud(me.s, me.side) ? ['ရွှံ့ထဲ ရောက်နေတယ်', 'Stuck in the mud: steer round it']
          : s.races < 3 && h.clock < 14 ? ['W မောင်း · Shift အကုန်လွှတ် · S လျှော့ · A D ကွေ့ · V မြင်ကွင်း', 'W drive, Shift flat out, S ease off, A D steer, V view'] : null, me.down <= 0 && Math.abs(me.tip) <= 0.35);

    if (me.s >= LENGTH) {
      h.time = h.clock;
      h.phase = 'done';
      h.t = 0;
      hud.bend(null);
      hud.note(null);
      ground?.cheer(1.6);
      const n = results(h).findIndex((r) => r.id === 'you') + 1;
      hud.big(['', 'ပထမ!', 'ဒုတိယ', 'တတိယ', 'စတုတ္ထ', 'ပဉ္စမ'][n], ['', '1st', '2nd', '3rd', '4th', '5th'][n], n === 1 ? 'go title' : 'title');
      audio.play('bell.gong');
    }
  }
  const skip = () => { if (heat?.phase !== 'grid' || moving || heat.t < 0.6) return false; heat.phase = 'count'; heat.t = 0; heat.tick = 4; silence(); hud.note(null); return true; };

  // ----- What is seen of it
  const seat = new THREE.Vector3(), turned = new THREE.Quaternion(), eye = new THREE.Vector3(), look = new THREE.Vector3(), toEye = new THREE.Vector3(), toLook = new THREE.Vector3();
  let behind = 0;
  function chase(c: Cart, y: number) {
    toEye.set(c.x + Math.sin(behind) * 7.4, y + 3.9, c.z + Math.cos(behind) * 7.4);
    toLook.set(c.x - Math.sin(behind) * 5, y + 1.2, c.z - Math.cos(behind) * 5);
  }
  function view(cam: THREE.PerspectiveCamera) {
    if (!heat) return;
    const h = heat, me = h.me, rig = rigs.get('you')!;
    rig.seat(seat);
    rig.turned(turned);
    host.me.root.position.copy(seat);
    host.me.root.quaternion.copy(turned);
    const y = rig.root.position.y;
    host.me.root.visible = true;
    if (h.phase === 'grid') {
      const lines = h.round === null ? 0 : ROUNDS[h.round].grid.length, whole = 2.4 + lines * GRID_LINE;
      const who = h.lines ? ROUNDS[h.round!].grid[h.lines - 1][0] : null;
      const r = h.rivals.find((q) => q.id === who);
      if (r) {
        // a face to every voice
        const a = r.h + 0.75 + h.t * 0.03;
        eye.set(r.x - Math.sin(a) * 6.4, y + 2.6, r.z - Math.cos(a) * 6.4);
        look.set(r.x, y + 1.7, r.z);
      } else {
        const mid = placeAt(-4), a = mid.h + 0.6 + h.t / whole * 1.6;
        eye.set(mid.x - Math.sin(a) * 12, y + 2.6 + h.t / whole * 2, mid.z - Math.cos(a) * 12);
        look.set(mid.x, y + 1.2, mid.z);
      }
      chase(me, y);
      const k = THREE.MathUtils.smoothstep(h.t, whole - 0.9, whole);
      eye.lerp(toEye, k);
      look.lerp(toLook, k);
    } else if (h.phase === 'done' || h.phase === 'page') {
      // round to the front, to see their faces
      const a = me.h + Math.PI - Math.min(2.4, (h.phase === 'page' ? 3 + h.t * 0.2 : h.t) * 0.7);
      eye.set(me.x - Math.sin(a) * 8.5, y + 3, me.z - Math.cos(a) * 8.5);
      look.set(me.x, y + 1.2, me.z);
    } else if (inside) {
      host.me.root.visible = false;
      eye.set(seat.x, seat.y + 0.98, seat.z);
      look.set(-Math.sin(me.h), -0.13, -Math.cos(me.h)).multiplyScalar(10).add(eye);
    } else {
      chase(me, y);
      eye.copy(toEye);
      look.copy(toLook);
    }
    eye.y = Math.max(eye.y, land(eye.x, eye.z) + 0.5);
    cam.position.copy(eye);
    cam.lookAt(look);
    if (inside && h.phase === 'run') cam.rotateZ(me.tip * 0.2);
  }

  // -------------------------------------------------------------------
  // At the fair, between races
  let gossip = 5;
  let talkers: { lines: [PersonId, string, string][]; t: number } | null = null;
  function chatter(dt: number) {
    if (!folk.size || far(FAIR.paddock[2]) > 24 || host.reading() || moving) { talkers = null; return; }
    if (!talkers) { gossip -= dt; if (gossip <= 0) { gossip = 9 + Math.random() * 8; talkers = { lines: [...pick(BICKER)], t: 0 }; } return; }
    talkers.t -= dt;
    if (talkers.t > 0 || (voices.calling && talkers.t > -6)) return;
    const line = talkers.lines.shift();
    if (!line) { talkers = null; return; }
    talkers.t = 2.6;
    const f = folk.get(line[0])!;
    bubbles.say(() => (heat ? null : new THREE.Vector3(f.x, land(f.x, f.z) + 2, f.z)), [line[1], line[2]], 3, called(line[0]));
  }
  const wave = (time: number): NonNullable<Avatar['act']> => ({ head, arms }) => {
    head.rotation.y = Math.sin(time * 3.1) * 0.16;
    arms[1].shoulder.rotation.x = 1 + Math.sin(time * 7) * 0.35;
    arms[1].elbow.rotation.x = 0.9 + Math.sin(time * 7 + 1) * 0.4;
  };
  function update(dt: number, time: number) {
    const d = far(MIDDLE);
    if (d < 230 && builds.length) build();
    const near = d < 330;
    if (ground) {
      ground.root.visible = near;
      if (near) ground.update(dt, time);
      music!.level = game.minutes % 1440 > 360 && game.minutes % 1440 < 1260 ? (heat ? 0.35 : 0.8) : 0;
    }
    for (const [id, f] of folk) {
      const away = Math.hypot(p.x - f.x, p.z - f.z);
      f.body.root.visible = near && away < 110 && (!heat || id === 'daw');
      if (!f.body.root.visible) continue;
      const want = away < 4 && !heat ? Math.atan2(f.x - p.x, f.z - p.z) : stand(id).h;
      f.h += Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h)) * Math.min(1, dt * 5);
      f.body.act = heat && id === 'daw' && heat.phase === 'run' ? wave(time) : null;
      f.body.root.position.set(f.x, land(f.x, f.z), f.z);
      f.body.root.rotation.y = f.h;
      f.body.update(dt, 0, 0, false);
    }
    for (const [id, r] of rigs) {
      const out = heat && (id === 'you' || heat.rivals.some((q) => q.id === id));
      r.root.visible = near && (!!out || far(parked.get(id)!) < 150);
      if (r.driver) r.driver.root.visible = !!out;
      if (!out && r.root.visible) r.place(parked.get(id)!, land, dt);
    }
    hud.away = !heat && !moving && d < 110 && host.free() && !host.reading();
    bubbles.update(dt, host.camera);
    if (heat) { if (!moving) run(heat, dt); } else chatter(dt);
    settle(dt);
  }

  // -------------------------------------------------------------------
  const spot = new THREE.Vector3();
  const at = (x: number, z: number, h: number) => spot.set(x, land(x, z) + h, z).clone();
  const daily = (): T2 => (champion() ? ['ပွဲတော်မှာ ပြိုင်မယ်', 'Race at the festival'] : s.opened ? ['ပြိုင်မယ်!', 'Race!'] : ['စကားပြော၊ စာရင်းသွင်း', 'Talk, and enter the race']);
  const things: MoodThing[] = [
    ...(Object.keys(CARTERS) as PersonId[]).map((id): MoodThing => ({
      id: `cart-${id}`, r: 1.1,
      pos: () => { const f = folk.get(id); return f && !heat && ground?.root.visible ? at(f.x, f.z, 1.1) : null; },
      name: () => called(id), state: () => CARTERS[id].role.join(' · '),
      menu: () => { const [my, en] = daily(); return [{ my, en, ok: !moving, go: () => hail(id) }]; },
    })),
    {
      id: 'cart-mine', r: 1.7,
      pos: () => (rigs.has('you') && !heat && ground?.root.visible ? at(parked.get('you')!.x + 2.6, parked.get('you')!.z, 1) : null),
      name: () => 'ဖြူကြီးနဲ့ ညိုလေး · Big White and Little Brown',
      state: () => `အစာ ${myNum(s.fed)}/${myNum(PORTIONS)} · fed ${s.fed} of ${PORTIONS} for the next race`,
      menu: feedMenu,
    },
    {
      id: 'cart-board', r: 1.2,
      pos: () => (far(BOARD) < 80 && !heat ? at(BOARD.x, BOARD.z, 1.5) : null),
      name: () => 'ရွာပွဲတော် လှည်းပြိုင်ပွဲ · Village festival and cart races',
      state: () => (champion() ? 'ချန်ပီယံ · champion' : `ပွဲ ${myNum(s.step + 1)}/${myNum(STORY)} · ${ROUNDS[s.step].title[1]}`),
      menu: () => [{ my: 'ပွဲတော်ကွင်းကို သွားမယ်', en: 'Go to the festival field', ok: !moving, go: visit }],
    },
  ];

  return {
    things, update, view,
    champion,
    get busy() { return !!heat || moving; },
    get acting() { return !!heat; },
    /** What the Activities card says about it. `here` is while the player is at the field. */
    next(here: boolean): { my: string; en: string; at?: P2 } | null {
      if (heat) return { my: 'လှည်းပြိုင်ပွဲ', en: 'The cart race' };
      if (here !== far(MIDDLE) < 110 || (!here && champion())) return null;
      if (here) return { my: s.fed < PORTIONS ? 'နွားတွေကို အစာကျွေးပြီး ဒေါ်စိန်မြဆီမှာ စာရင်းသွင်းပါ' : 'ဒေါ်စိန်မြဆီမှာ စာရင်းသွင်းပြီး ပြိုင်ပါ', en: s.fed < PORTIONS ? 'Feed the bullocks, then tell Daw Sein Mya you will race' : 'Tell Daw Sein Mya you are ready to race', at: FAIR.daw };
      return { my: `သီးနှံရင့်တာ စောင့်ရင်း ရွာပွဲတော်မှာ လှည်းပြိုင်ရအောင် — ${ROUNDS[s.step].title[0]}`, en: `While the field grows, race a bullock cart at the festival: ${ROUNDS[s.step].title[1]}`, at: BOARD };
    },
    journal(): JournalRow {
      return champion()
        ? { title: ['လှည်းပြိုင်ပွဲ ချန်ပီယံ', 'Cart race champion'], text: [`ပွဲ ${myNum(s.races)} ပွဲ၊ နိုင် ${myNum(s.wins)} ပွဲ။ လယ်ထွန်တာ နှစ်ဆမြန်တယ်`, `${s.races} races, ${s.wins} won${s.best ? `, best ${lapTime(s.best)}` : ''}. Your bullocks plough twice as fast. ${PURSE.toLocaleString('en-US')} Ks for the first win of each day`] }
        : { title: [`လှည်းပြိုင်ပွဲ ${myNum(s.step + 1)}/${myNum(STORY)} — ${ROUNDS[s.step].title[0]}`, `Cart race ${s.step + 1} of ${STORY}: ${ROUNDS[s.step].title[1]}`], text: [`${ROUNDS[s.step].goal[0]}။ ဆု ${(host.stakes?.prize('hard', ROUNDS[s.step].prize) ?? ROUNDS[s.step].prize).toLocaleString('en-US')} ကျပ်။ ဘတ်စ်ကားမှတ်တိုင်နားက ဆိုင်းဘုတ်ကနေ သွားပါ`, `${ROUNDS[s.step].goal[1]} for ${(host.stakes?.prize('hard', ROUNDS[s.step].prize) ?? ROUNDS[s.step].prize).toLocaleString('en-US')} Ks. The notice by the bus stop shows the way. Corn, groundnuts, sunflowers or melons from your land make the bullocks stronger`] };
    },
    dots(): { x: number; z: number; color: string }[] {
      if (heat) return heat.rivals.map((r) => ({ x: r.x, z: r.z, color: CARTERS[r.id].color }));
      return [{ x: FAIR.daw.x, z: FAIR.daw.z, color: '#ff9a3a' }];
    },
    route() {
      if (!heat) return null;
      const line: P2[] = [];
      for (let q = heat.me.s; q < heat.me.s + LAP * 0.6; q += 6) { const m = placeAt(q); line.push({ x: m.x, z: m.z }); }
      return { line, name: ['ပြိုင်ကွင်း', 'The track'] as T2, sure: true };
    },
    key(code: string): boolean {
      if (hud.paged) { if (['Enter', 'Space', 'KeyE'].includes(code)) hud.pick(0); else if (code.startsWith('Digit')) hud.pick(Number(code.slice(5)) - 1); return true; }
      if (moving) return true;
      if (heat) {
        if (heat.phase === 'grid') { if (['Space', 'Enter', 'KeyE'].includes(code)) skip(); else if (code === 'Escape') giveUp(); else held.add(code); return true; }
        if (code === 'Escape') giveUp();
        else if (code === 'KeyV') inside = !inside;
        else if (code === 'Space' && heat.phase === 'run') {
          const how = call(heat.me);
          if (how) {
            bars.called(how);
            if (how === 'good') audio.play('bell.small', null, { level: 0.22, rate: 1.1 + Math.min(6, heat.me.streak) * 0.08 }); else audio.play('ox', { x: p.x, y: p.y + 1, z: p.z });
          }
        } else held.add(code);
        return !['KeyM', 'KeyP', 'KeyL'].includes(code);
      }
      if (code === 'KeyG' && far(MIDDLE) < 110 && host.free() && document.querySelector<HTMLElement>('#drop-pots')?.hidden !== false) { leave(); return true; }
      return false;
    },
    keyUp(code: string) { held.delete(code); },
    click: () => skip(),
    debug: { s, start, hail, visit, leave, held, feed, get heat() { return heat; }, get rigs() { return rigs; }, build: () => build(true), placeAt, inMud },
  };
}
export type Fair = ReturnType<typeof createFair>;
