import * as THREE from 'three';
import { audio } from '../audio';
import { voices } from '../audio/voices';
import type { Game } from '../game';
import { Bubbles } from '../living/journal';
import type { T2 } from '../living/missions';
import type { MoodHost, MoodRun, MoodThing, Wager } from '../mood/types';
import { Ride } from '../drive/ride';
import { SPECS } from '../drive/handling';
import { toFarm, VILLAGE } from '../trip/layout';
import { override, type Weather } from '../sky/state';
import { COURSES, courseOf, findOn, GARAGE, layCourse, placeOn, type Course, type CourseId } from './courses';
import { FRIENDS, type FriendId } from './friends';
import { BIKE_AT, CAR_AT, createGarage, FORECOURT, TABLE } from './garage';
import { createGuide } from './guide';
import { createRaceHud, lapTime, type ResultRow } from './hud';
import { BAY, createNight, type Trail } from './night';
import { createPack, type Pack } from './pack';
import { fresh, PRICES, tuneOf, type RaceState } from './state';
import { BICKER, called, chapterOf as written, CHAPTERS, LONG, lostEnd, NIGHT, QUARRELS, ready, SHOUTS, sides, tell, YOU, type Chapter, type Moment, type Rival, type Teller } from './story';

// "Kings of the Moat Road" (ကျုံးဘုရင်): the racing mood. The words are in
// story.ts, the courses in courses.ts, the other drivers in pack.ts and the
// screen in hud.ts. This file runs the evening: talk, the line, the race, and
// the quarrel about it afterwards.

/** A new game in this mood: at the garage, where they are already arguing. */
export function beginRace(game: Game) {
  // the first thing kept about the player is in the farm's metres
  game.player.pose = { ...game.player.pose, ...toFarm(FORECOURT.x, FORECOURT.z), y: -VILLAGE.y, heading: FORECOURT.h + Math.PI };
}

const BIKE = 'race-moto';
const CAR = 'race-car';
/** What a race is worth once the story is told. */
const PURSE: Record<CourseId, number> = { moat: 3000, strand: 3500, hill: 4500, blocks: 6000, highway: 5000, king: 9000, long: 15000 };
const STORY = CHAPTERS.length;

interface Heat {
  course: Course; pack: Pack; ride: Ride;
  /** The chapter (or LONG), or null for a race run for its own sake. */
  chapter: number | null;
  phase: 'grid' | 'count' | 'run' | 'done' | 'aid' | 'page';
  /** Seconds in this phase, and since the start. */
  t: number; clock: number;
  s: number; side: number;
  time: number | null;
  /** Lines still to be said on the grid, or cues along the way. */
  lines: number; cues: number;
  /** Who is in front of the player. */
  ahead: Set<FriendId>;
  lost: number; wrong: number; last: number; close: number; slide: number; tow: number; led: boolean; stopped: number; jolt: number; tick: number;
  /** The long race: its stops and water, gates already passed, seconds rested at the tea house (or done with it), and time added. */
  trail: Trail | null; called: boolean; gates: number; rest: number; rested: 'yes' | 'no' | null; extra: number; wash: number;
}

/** What another mood can change when it has these races in it (src/dreams). */
export interface RaceGuest {
  /** Told in place of the first chapter. */
  first: Chapter;
  /** That chapter has been won and talked over. */
  won(): void;
  /** Who sits behind the player in that race, and shouts about it. */
  rider: FriendId;
  /** Someone more at the tea table. */
  here(): FriendId[];
}

/** `free`: no chapters, only races with the friends, on any course from the start. What the story has come to is left as it is. */
export function createRace(host: MoodHost, guest?: RaceGuest, free = false) {
  const chapterOf = (n: number): Chapter => (n === 0 && guest ? guest.first : written(n));
  const along = (): FriendId[] => (guest && heat?.chapter === 0 ? [guest.rider] : []);
  const { p, drive, world, game, camera } = host;
  const s = host.load<RaceState>(fresh);
  const garage = createGarage(host);
  const guide = createGuide(host.scene, world);
  const night = createNight(host.scene, world);
  const bubbles = new Bubbles();
  const courses = new Map<CourseId, Course>();
  const course = (id: CourseId) => { let c = courses.get(id); if (!c) courses.set(id, c = layCourse(courseOf(id), drive.net)); return c; };
  let heat: Heat | null = null;
  /** Between two scenes, in the dark. */
  let moving = false;
  /** The hour and weather a scene is set in, until the player wanders off. */
  let set: { hour: number; weather: Weather } | null = null;

  /** There is no chapter waiting. */
  const told = () => free || s.step >= STORY;

  const keep = () => host.keep(s);
  const far = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z);
  const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  const hud = createRaceHud({ reset: () => putBack(), quit: () => giveUp(), home: () => goHome() });

  // ----- What the player rides
  function mine(kind: 'moto' | 'car') {
    const r = kind === 'moto'
      ? drive.give({ id: BIKE, kind, color: '#1f5fae', name: ['ကိုယ့်ပြိုင်ဆိုင်ကယ်', 'My racing bike'], at: BIKE_AT })
      : drive.give({ id: CAR, kind, style: 'muscle', color: '#c8871b', name: ['ရွှေဟင်္သာ', 'The Golden Hintha'], at: CAR_AT });
    if (kind === 'car') r.handle(SPECS.car); // the races were set for the plain car's engine
    r.tune = tuneOf(s);
    return r;
  }
  let loan: Ride | null = null;
  /** Chaw Su lends a car to whoever has none yet. */
  function borrowed() {
    loan ??= new Ride('race-loan', 'car', '#e8e2d2', ['ချောစုဆီက ငှားတဲ့ကား', 'Chaw Su’s spare car'], false, CAR_AT.x, CAR_AT.z, 0, 'sedan');
    loan.handle(SPECS.car);
    loan.tune = tuneOf(s);
    host.scene.add(loan.root);
    return loan;
  }
  const hasCar = () => s.step > 3 || (s.step === 3 && s.opened);
  function park(r: Ride) { const at = r.kind === 'car' ? CAR_AT : BIKE_AT; if (Math.hypot(r.body.x - at.x, r.body.z - at.z) > 3) drive.move(r, at.x, at.z, at.h); }
  function stock() {
    garage.covered = !hasCar();
    park(mine('moto'));
    if (hasCar()) park(mine('car'));
    muster();
  }
  function muster() {
    const four: FriendId[] = ['bobo', 'chaw', 'lone', 'sein'];
    garage.muster([...(guest?.here() ?? []), ...((): FriendId[] => (s.step < 2 ? four
      : s.step < 4 ? [...four, 'thiha', 'ye']
        : s.step === 4 ? ['chaw', 'lone', 'sein']
          : s.step === 5 ? [...(sides(s) ? four : four.slice(1)), 'thiha', 'ye']
            : s.end === 'tea' ? [...four, 'thiha'] : four))()]);
  }

  // ----- Years of life, where they are staked
  /** A chapter of the story, until it has been won. */
  const kindOf = (chapter: number | null): Wager | null => (!host.stakes || chapter === null || (chapter === LONG && longRun().wins > 0) ? null : guest && chapter === 0 ? 'dream' : 'hard');
  const prizeOf = (chapter: number) => { const k = kindOf(chapter), n = chapterOf(chapter).prize; return k ? host.stakes!.prize(k, n) : n; };
  const wager = (chapter: number) => { const k = kindOf(chapter); return k && { risk: host.stakes!.risk(k), note: host.stakes!.say(k, chapterOf(chapter).prize), ok: host.stakes!.enough(k) }; };

  // ----- Talk
  const teller: Teller = {
    s, name: () => host.name(),
    trust(who, n) { s.trust[who] = (s.trust[who] ?? 0) + n; keep(); },
    rile(who) { s.heat[who] = 1; keep(); },
    wager: () => wager(s.step),
    race: () => start(chapterOf(s.step).course, s.step),
    next() {
      s.step++;
      s.opened = false;
      s.tries = 0;
      s.heat = {};
      keep();
      host.persist();
      const away = heat;
      const then = () => {
        host.sound.chime();
        if (guest && s.step === 1) { guest.won(); return; }
        if (s.step < STORY) host.toast([`အခန်း ${s.step + 1} — ${CHAPTERS[s.step].title[0]}`, `Chapter ${s.step + 1}: ${CHAPTERS[s.step].title[1]}`], true);
      };
      if (away) home(() => then()); else { stock(); then(); }
    },
    finish(end) { s.end = end; teller.next(); host.toast(['ဇာတ်လမ်း ပြီးပြီ။ သူငယ်ချင်းတွေနဲ့ ကြိုက်တဲ့လမ်းမှာ ဆက်ပြိုင်လို့ရတယ်', 'The story is told. Race your friends on any course you like'], true); },
    earn: (n, what) => host.earn(n, what),
  };

  function hail(id: FriendId) {
    garage.speak(id, 6);
    if (told()) { quarrel(); return; }
    const ch = chapterOf(s.step);
    if (s.opened) { host.say(tell([ch.again], ready(teller))); return; }
    // the scene is set first: its hour, its weather, and who is there
    fade(() => {
      const c = courseOf(ch.course);
      stage(c.hour, c.weather);
      host.dismount();
      host.setPose(FORECOURT.x, FORECOURT.z, FORECOURT.h);
      s.opened = true;
      keep();
      stock();
      host.say(ch.open(teller));
    });
  }
  /** The long race has its own small story, and waits for no chapter. */
  const longRun = () => (s.long ??= { opened: false, tries: 0, wins: 0 });
  const nightTeller: Teller = { ...teller, wager: () => wager(LONG), race: () => start('long', LONG) };
  function hailLong(id: FriendId) {
    garage.speak(id, 6);
    const l = longRun();
    if (l.opened) { host.say(tell([NIGHT.again], ready(nightTeller))); return; }
    fade(() => {
      stage(17.6, 'cloudy');
      host.dismount();
      host.setPose(FORECOURT.x, FORECOURT.z, FORECOURT.h);
      l.opened = true;
      keep();
      host.say(NIGHT.open(nightTeller));
    });
  }
  function quarrel() {
    const q = QUARRELS[s.quarrel % QUARRELS.length];
    const who = garage.crew.get(q.who)!.here ? q.who : 'bobo';
    host.say(tell([[who, q.my, q.en]], [
      ...COURSES.filter((c) => c.id !== 'long').map((c) => ({ my: `${c.name[0]} ${c.kind === 'car' ? '🚗' : '🏍'}`, en: `${c.name[1]}${s.best[c.id] ? ` · best ${lapTime(s.best[c.id]!)}` : ''}`, pick: () => { s.quarrel++; start(c.id, null); return null; } })),
      { my: 'မပြိုင်တော့ဘူး', en: 'Not now', pick: () => null },
    ]));
  }
  function workshop() {
    const offer = (what: 'engine' | 'tyres', my: string, en: string) => {
      const n = s[what], price = PRICES[n];
      return { my: price ? `${my} ${n + 1} — ${price.toLocaleString('en-US')} ကျပ်` : `${my} — အကောင်းဆုံး ဖြစ်နေပြီ`, en: price ? `${en}, stage ${n + 1} for ${price.toLocaleString('en-US')} Ks` : `${en}: as good as it gets`, disabled: !price || game.money < price, note: price && game.money < price ? 'ငွေမလောက် · Not enough kyat' : undefined,
        pick: () => {
          if (!host.pay(price, [my, en])) return null;
          s[what]++;
          keep();
          mine('moto');
          if (hasCar()) mine('car');
          host.persist();
          return tell([['sein', what === 'engine' ? '“နားထောင်ကြည့်။ …ဒီအသံကို ကြိုက်တယ်။”' : '“ကွေ့ထဲမှာ ယုံလိုက်။ ဒီတာယာတွေ ကိုင်ထားလိမ့်မယ်။”', what === 'engine' ? '“Listen to that. …Now there’s a sound I like.”' : '“Trust them in the bends. These will hold.”']], () => {});
        } };
    };
    host.say(tell([['sein', '“ဘာပြင်ပေးရမလဲ။ ဆိုင်ကယ်ရော ကားရော တစ်ခါတည်း လုပ်ပေးမယ်။”', '“What shall I see to? I’ll do the bike and the car together.”']], [
      offer('engine', 'အင်ဂျင်', 'A stronger engine'), offer('tyres', 'တာယာ', 'Better tyres'), { my: 'ဒီလိုပဲ ကောင်းပါတယ်', en: 'It’s fine as it is', pick: () => null },
    ]));
  }

  // ----- From one place to another
  function fade(then: () => void) {
    if (moving) return;
    moving = true;
    host.behindFade(() => { moving = false; then(); });
  }
  /** Lets the clock run on to this hour, and holds it and the weather there. */
  function stage(hour: number, weather: Weather) {
    const on = ((hour * 60 - game.minutes % 1440) + 1440) % 1440;
    if (on < 1440 - 180) game.pass(on);
    set = { hour, weather };
  }
  function unstage() {
    if (!set) return;
    set = null;
    override.hour = null;
    override.weather = null;
  }
  function clear() {
    if (!heat) return;
    heat.pack.clear();
    heat = null;
    drive.follow(null);
    night.close();
    loan?.root.removeFromParent();
    guide.close();
    hud.racing(false);
    hud.close();
    silence();
    drive.traffic.closed = false;
  }
  /** Back at the garage when a race is over. */
  function home(then: () => void) {
    fade(() => {
      drive.dismount();
      clear();
      stock();
      host.setPose(FORECOURT.x, FORECOURT.z, FORECOURT.h);
      host.persist();
      then();
    });
  }
  function goHome() {
    if (heat || moving || !host.free()) return;
    fade(() => { host.dismount(); stock(); host.setPose(FORECOURT.x, FORECOURT.z, FORECOURT.h); });
  }

  // ----- The race
  /** Sets a vehicle down exactly here, on the road or not. */
  function putAt(r: Ride, c: Course, at: number, side: number) {
    const m = placeOn(c, at, side);
    Object.assign(r.body, { x: m.x, z: m.z, h: m.h, v: 0, slide: 0, steer: 0, drift: 0, held: 0, boost: 0 });
    r.y = world.surface(m.x, m.z);
    drive.carry(r, 0, 0);
  }
  function field(id: CourseId, chapter: number | null): Rival[] {
    if (chapter !== null) {
      const ease = guest && chapter === 0 ? 1 - Math.min(0.3, s.tries * 0.07) : 1 - Math.min(0.16, (chapter === LONG ? longRun().tries : s.tries) * 0.035);
      return chapterOf(chapter).field(s).map((r) => ({ ...r, skill: r.skill * ease * (1 - (host.stakes?.help() ?? 0)), fond: !!guest && chapter === 0 }));
    }
    const car = courseOf(id).kind === 'car';
    // they get better as the player does
    const base = 0.86 + Math.min(0.12, s.wins * 0.008);
    return [{ id: 'bobo', skill: base }, { id: car || s.end !== 'tea' ? 'chaw' : 'thiha', skill: base + 0.03 }, ...(car && s.end === 'tea' ? [{ id: 'thiha' as const, skill: base + 0.05 }] : [])];
  }
  function start(id: CourseId, chapter: number | null) {
    const k = kindOf(chapter);
    if (k && !host.stakes!.enough(k)) { host.toast(['အသက်နှစ် မလောက်တော့ဘူး', 'Not enough years left to stake'], false); return; }
    fade(() => {
      clear();
      host.dismount();
      const c = course(id);
      stage(c.hour, c.weather);
      drive.traffic.closed = true;
      const ride = c.kind === 'car' && !hasCar() ? borrowed() : mine(c.kind === 'car' ? 'car' : 'moto');
      garage.covered = !hasCar();
      const rivals = field(id, chapter);
      const gap = c.kind === 'car' ? 6.5 : 4;
      const spot = (i: number) => ({ s: 2 + (rivals.length - i) * gap, side: i % 2 ? (placeOn(c, 2).lo < -5 ? -4 : -2.3) : 0.2 });
      const pack = createPack(host.scene, drive, c, rivals.map((r) => ({ ...r, heat: s.heat[r.id], color: c.kind === 'car' ? { bobo: '#c8321e', chaw: '#1f8a8a', thiha: '#f0c419', ye: '#2b2e34', lone: '#d9a21e', sein: '#8a8f96', thet: '#b0703a' }[r.id] : undefined })), spot);
      const trail = c.id === 'long' ? night.open(c) : null;
      if (trail) pack.trail(trail.pit, trail.pools);
      const slot = spot(rivals.length);
      putAt(ride, c, slot.s, slot.side);
      host.setPose(ride.body.x, ride.body.z, ride.body.h);
      drive.mount(ride);
      if (drive.inside) drive.toggleView();
      guide.open(c);
      drive.follow({ pts: c.marks, at: () => heat?.s ?? 0 });
      hud.racing(true);
      hud.big(c.name[0], c.name[1], 'small title');
      heat = { course: c, pack, ride, chapter, phase: 'grid', t: 0, clock: 0, s: slot.s, side: slot.side, time: null, lines: 0, cues: 0, ahead: new Set(rivals.map((r) => r.id)), lost: 0, wrong: 0, last: 0, close: 0, slide: 0, tow: 0, led: false, stopped: 0, jolt: 0, tick: 9, trail, called: false, gates: 0, rest: 0, rested: null, extra: 0, wash: 0 };
    });
  }
  function putBack() {
    if (!heat || heat.phase !== 'run' || moving) return;
    // not onto someone's roof
    const taken = (at: number) => heat!.pack.runners.some((r) => Math.abs(r.s - at) < 5 && Math.abs(r.side) < 2.4);
    let at = Math.max(0, heat.s);
    while (at > 6 && taken(at)) at -= 3;
    putAt(heat.ride, heat.course, at, 0);
    heat.s = at;
    heat.lost = heat.wrong = heat.stopped = 0;
  }
  /** `off`: thrown from it, which is nobody's choice and costs nothing. */
  function giveUp(off = false) {
    if (!heat || moving || heat.phase === 'page' || heat.phase === 'aid') return;
    const k = off || heat.phase !== 'run' ? null : kindOf(heat.chapter);
    const lost = k && host.stakes!.lose(k);
    home(() => host.toast(lost ? ['ပွဲရပ်လိုက်တယ်', lost] : ['ပွဲရပ်လိုက်တယ်။ ပြန်ပြိုင်ချင်ရင် သူငယ်ချင်းတွေနဲ့ စကားပြောပါ', 'You gave up the race. Talk to your friends to try again']));
  }

  /** Who came where, with the times of those still on the road worked out. */
  /** Seconds a rival is behind the player, once the player's penalty is counted in; negative is ahead. */
  const behind = (h: Heat, r: { s: number; v: number; time: number | null; broken: boolean }) => (r.broken ? 999 : r.time !== null ? r.time - h.clock : (h.s - r.s) / Math.max(12, r.v)) - h.extra;
  function results(h: Heat): (ResultRow & { sort: number })[] {
    const rows = h.pack.runners.map((r) => {
      const time = r.broken ? Infinity : r.time ?? h.clock + (h.course.len - r.s) / Math.max(12, r.v);
      return { id: r.id as FriendId | 'you', name: r.name, time: r.broken ? 'စက်ပျက် · broke down' : lapTime(time), sort: time };
    });
    rows.push({ id: 'you', name: [host.name(), YOU[1]], time: lapTime(h.time!), sort: h.time!, ...(h.extra ? { how: `မောင်းချိန် Drive ${lapTime(h.time! - h.extra)} + ဒဏ် Penalty ${h.extra} s` } : {}) });
    return rows.sort((a, b) => a.sort - b.sort);
  }
  function finished(h: Heat) {
    const rows = results(h);
    const place = rows.findIndex((r) => r.id === 'you') + 1;
    const beaten = rows.slice(place).map((r) => r.id as FriendId);
    const ch = h.chapter === null ? null : chapterOf(h.chapter);
    const won = ch ? ch.won(place, beaten) : place === 1;
    const best = s.best[h.course.id];
    const record = best === undefined || h.time! < best;
    if (record) s.best[h.course.id] = h.time!;
    s.races++;
    if (won) s.wins++;
    const k = kindOf(h.chapter);
    const purse = !won ? 0 : ch ? prizeOf(h.chapter!) : PURSE[h.course.id];
    if (h.chapter === LONG) { const l = longRun(); l.tries = won ? 0 : l.tries + 1; if (won) l.wins++; } else if (ch && !won) s.tries++;
    s.heat = {};
    keep();
    if (purse) host.earn(purse, ['ပြိုင်ပွဲဆုကြေး', 'Prize money']);
    audio.play(won ? 'bell.gong' : 'bell.small');
    h.phase = 'page';
    h.t = 0;
    const facts: string[] = [];
    if (k && !won) facts.push(host.stakes!.lose(k));
    if (purse) facts.push(`ဆုကြေး +${purse.toLocaleString('en-US')} ကျပ် · Prize`);
    if (h.rested === 'no') {
      const across = rows.filter((r) => r.id !== 'you' && r.sort < h.time! - h.extra).length + 1;
      facts.push(across < place ? `မျဉ်းကို ${across === 1 ? 'ပထမဆုံး' : `အဆင့် ${across} နဲ့`} ဖြတ်ခဲ့ပေမဲ့ လက်ဖက်ရည်ဆိုင်မှာ မရပ်ခဲ့လို့ +${BAY.fine} စက္ကန့် ဒဏ်ထိပြီး အဆင့် ${place} ဖြစ်သွားတယ်` : `လက်ဖက်ရည်ဆိုင်မှာ မရပ်ခဲ့လို့ +${BAY.fine} စက္ကန့် ဒဏ်ထိတယ်`,
        across < place ? `You crossed the line ${['', '1st', '2nd', '3rd', '4th'][across]}, but missing the tea stop cost ${BAY.fine} seconds` : `Missing the tea stop cost ${BAY.fine} seconds`);
    }
    if (record) facts.push(best === undefined ? 'ပထမဆုံး စံချိန် · First time set' : `စံချိန်သစ်! ${lapTime(best)} ကနေ ${lapTime(h.time!)} · New best`);
    const again: [T2, () => void] = [[k ? `ထပ်ပြိုင် · ${host.stakes!.risk(k)}` : 'ထပ်ပြိုင်', 'Race again'], () => start(h.course.id, h.chapter)];
    const back: [T2, () => void] = [['ဂိုဒေါင်ပြန်', 'Back to the garage'], () => home(() => { if (ch && !won) host.say(tell(ch.lost(teller), lostEnd(h.chapter === LONG ? nightTeller : teller))); })];
    hud.page({
      good: won,
      title: won ? (place === 1 ? ['နိုင်ပြီ!', 'You won!'] : ['အောင်ပြီ!', 'You did it!']) : ['ရှုံးသွားပြီ', 'Not this time'],
      sub: won ? (h.chapter === LONG ? ch!.title : ch ? [`အခန်း ${h.chapter! + 1} — ${ch.title[0]}`, `Chapter ${h.chapter! + 1}: ${ch.title[1]}`] : ['ငြင်းစရာ ကုန်ပြီ။ …ခဏတော့ပေါ့', 'That settles it. …For now']) : ch ? ch.goal : ['နောက်တစ်ပွဲ ရှိသေးတယ်', 'There is always another race'],
      rows, facts,
      buttons: k && !won && !host.stakes!.enough(k) ? [back] : won ? (ch ? [[['သူငယ်ချင်းတွေဆီ', 'To your friends'], () => home(() => { if (h.chapter === LONG) stage(23.5, 'rain'); host.say(ch.after(teller, 'won')); })]] : [again, back]) : [again, back],
    });
  }

  // ----- Shouting
  let hush = 0;
  let queue: { id: FriendId; line: T2 }[] = [];
  /** Somebody is still being read or heard. */
  const shouting = () => hush > 0 || (voices.speaking && hush > -5);
  function shout(id: FriendId, line: T2, now = false) {
    if (shouting() && !now) { return; }
    if (shouting() && now && (hush > 0.8 || hush <= 0)) { if (queue.length < 2) queue.push({ id, line }); return; }
    aloud(id, line);
  }
  function aloud(id: FriendId, line: T2) {
    hud.shout(id, line);
    voices.say(called(id), `“${line[0]}”`, 0.7);
    hush = 3.1;
  }
  function silence() { queue = []; hud.shout(null); voices.hush(); }
  /** One of `who` has something to say about it. */
  function jeer(moment: Moment, who: FriendId[], odds = 1) {
    if (shouting() || Math.random() > odds) return;
    const can = [...who, ...along(), ...along()].filter((id) => SHOUTS[id][moment]);
    if (can.length) { const id = pick(can); shout(id, pick(SHOUTS[id][moment]!)); }
  }
  /** Those who watch, and shout advice down the telephone. */
  const crowd = (): FriendId[] => (along().length ? [] : ['chaw', 'lone', 'sein'] as FriendId[]).filter((id) => !heat?.pack.runners.some((r) => r.id === id));

  // ----- Every frame of it
  function run(h: Heat, dt: number, time: number) {
    const { course: c, pack, ride } = h;
    const b = ride.body;
    // got off, or was thrown off, in the middle of it
    if (drive.riding !== ride && !moving && h.phase !== 'page' && h.phase !== 'aid') { giveUp(true); return; }
    h.t += dt;
    hush -= dt;
    if (!shouting()) { if (queue.length) { const q = queue.shift()!; aloud(q.id, q.line); } else hud.shout(null); }
    const me = { s: h.s, side: h.side, v: Math.max(0, b.v) };

    if (h.phase === 'grid') {
      pack.update(dt, 0, me, false, () => {});
      hud.note(h.t > 1 ? ['ကျော်မယ် — Space', 'Space to skip'] : null, true);
      const grid = h.chapter === null ? [] : chapterOf(h.chapter).grid;
      if (h.t > 1.4 + h.lines * 3.3 && h.lines < grid.length && !shouting()) {
        const [who, my, en] = grid[h.lines++];
        hush = 0;
        shout(who as FriendId, [my, en]);
      }
      if (h.t > 2.4 + grid.length * 3.3 && h.lines >= grid.length && !shouting()) { hud.note(null); h.phase = 'count'; h.t = 0; h.tick = 4; }
      return;
    }
    if (h.phase === 'count') {
      pack.update(dt, 0, me, false, () => {});
      const n = 3 - Math.floor(h.t / 0.9);
      if (n !== h.tick) {
        h.tick = n;
        if (n > 0) { hud.big(['', '၁', '၂', '၃'][n], String(n)); audio.play('bell.small'); } else {
          hud.big('ထွက်!', 'GO!', 'go');
          audio.play('bell.gong');
          h.phase = 'run';
          h.t = 0;
          hush = 0;
          jeer('start', [...pack.runners.map((r) => r.id), ...crowd()]);
        }
      }
      return;
    }

    h.clock += h.time === null ? dt : 0;
    const at = findOn(c, b, h.s);
    if (at.off < 30) { h.s = at.s; h.side = at.side; }
    me.s = h.s; me.side = h.side;
    const frozen = h.phase === 'aid';
    if (!frozen) pack.update(dt, h.time === null ? h.clock : (h.clock + h.t), me, true, (id) => jeer('slip', [id], 0.8));
    pack.nudge(b, dt);
    if (h.phase !== 'run') {
      if (h.phase === 'done' && h.t > 2.6) finished(h);
      return;
    }

    // ----- where everyone is
    guide.update(c, pack.pace, h.s, me.v, ride.y, h.trail && !h.rested ? [h.trail.pit - 20, h.trail.pit + BAY.after] : null);
    const order = [...pack.runners.map((r) => ({ id: r.id as FriendId | 'you', s: r.s, name: r.name, broken: r.broken, late: behind(h, r) })), { id: 'you' as const, s: h.s, name: [host.name(), 'You'] as T2, broken: false, late: 0 }]
      // a penalty counts from the moment it is given, so that the finish holds no surprise
      .sort((x, y) => (h.extra ? x.late - y.late : y.s - x.s));
    const place = order.findIndex((o) => o.id === 'you') + 1;
    const pass = Math.floor(h.s / (c.len / (c.laps ?? 1)));
    hud.show({
      place, of: order.length, time: h.clock, way: h.s / c.len, best: s.best[c.id] ?? null,
      lap: c.laps ? `အပတ် ${Math.min(c.laps, pass + 1)}/${c.laps} · Lap` : null,
      order: order.map((o) => { const d = h.extra ? -o.late : (o.s - h.s) / Math.max(9, me.v); return { id: o.id, name: o.name, hot: o.id !== 'you' && !!s.heat[o.id], gap: o.id === 'you' ? '' : o.broken ? '🔧' : `${d > 0 ? '−' : '+'}${Math.min(99, Math.abs(d)).toFixed(1)}` }; }),
      duty: !h.trail ? null : h.rested === 'yes' ? { state: 'done', text: '☕ ရပ်ပြီးပြီ ✓ Tea stop done' } : h.rested === 'no' ? { state: 'fined', text: `☕ မရပ်ခဲ့ +${BAY.fine} s Penalty` }
        : { state: 'due', text: `☕ ရပ်ရမယ် Tea stop · ${h.trail.pit - h.s > 950 ? `${((h.trail.pit - h.s) / 1000).toFixed(1)} km` : `${Math.max(0, Math.round((h.trail.pit - h.s) / 10) * 10)} m`}` },
    });
    const bend = c.bends.find((q) => q.s > h.s - 2 && q.s - h.s < 30 + me.v * 2.6);
    hud.bend(bend ? { left: bend.left, sharp: bend.sharp, in: Math.max(0, bend.s - h.s) } : null);

    // ----- what there is to shout about
    const ch = h.chapter === null ? null : chapterOf(h.chapter);
    const cue = ch?.cues[h.cues];
    if (cue && h.s > cue[0] * c.len) { h.cues++; shout(cue[1], [cue[2], cue[3]], true); }
    let near = false;
    for (const r of pack.runners) {
      const lead = r.s - h.s;
      if (h.ahead.has(r.id) && lead < -2) { h.ahead.delete(r.id); if (!r.broken) { audio.play('bell.small', undefined, { level: 0.25 }); jeer('pass', [r.id]); } } else if (!h.ahead.has(r.id) && lead > 2) { h.ahead.add(r.id); jeer('passed', [r.id]); }
      if (Math.abs(lead) < 2.4 && Math.abs(r.side - h.side) < 2.6 && me.v > 8) { near = true; h.close += dt; if (h.close > 1.4) { h.close = -8; jeer('close', [r.id]); } }
    }
    if (!near && h.close > 0) h.close = 0; else if (h.close < 0) h.close += dt;
    if (drive.jolt > h.jolt + 0.25 && h.clock > 2) jeer('crash', [...pack.runners.map((r) => r.id), ...crowd()], 0.7);
    h.jolt = drive.jolt;
    if (b.drift > 0.5) { h.slide += dt; if (h.slide > 0.9) { h.slide = -9; jeer('drift', ['chaw', 'lone', 'sein'], 0.8); } } else if (h.slide > 0) h.slide = 0; else if (h.slide < 0) h.slide += dt;
    if (place === order.length) { h.last += dt; if (h.last > 9) { h.last = -8; jeer('behind', crowd().length ? crowd() : ['chaw']); } } else h.last = Math.min(h.last, 0);
    if (place === 1 && !h.led && h.clock > 5) { h.led = true; jeer('lead', ['chaw', 'lone']); }

    // ----- in the lee of whoever is in front there is less wind to push against
    const tow = me.v > 13 && pack.runners.some((r) => r.s - h.s > 2.5 && r.s - h.s < 17 && Math.abs(r.side - h.side) < 1.3 && !r.broken);
    h.tow = Math.max(0, Math.min(1, h.tow + (tow ? dt * 0.9 : -dt * 0.5)));
    if (h.tow > 0.2 && b.v < (c.kind === 'car' ? 41 : 33)) b.v += h.tow * 2.6 * dt;
    if (tow && h.tow > 0.9) jeer('draft', ['chaw'], 0.02);

    // ----- off the road, or the wrong way along it
    const m = placeOn(c, h.s);
    const edge = placeOn(c, h.s);
    h.lost = at.off > 9 && (at.side < edge.lo - 5 || at.side > edge.hi + 5 || at.off > 20) ? h.lost + dt : 0;
    h.wrong = me.v > 3 && Math.cos(b.h - m.h) < -0.3 ? h.wrong + dt : Math.max(0, h.wrong - dt * 3);
    h.stopped = me.v < 0.8 && h.clock > 4 ? h.stopped + dt : 0;

    // ----- Bo Bo, on the road to Pathein Gyi
    let word: T2 | null = null;
    const bobo = ch?.course === 'highway' ? pack.runners.find((r) => r.id === 'bobo') : undefined;
    if (bobo) {
      if (!bobo.broken) {
        // he is out in front, wanting so much to be; and then he is not
        pack.press('bobo', h.s > c.len * 0.12 && bobo.s < h.s + 45 ? 1.25 : 1);
        if (h.s > c.len * 0.5) pack.fail('bobo', Math.min(c.len * 0.78, Math.max(bobo.s, h.s + 60)));
      } else {
        const gap = bobo.s - h.s;
        if (gap > -30 && gap < 130) word = ['ဘိုဘို့ကား ပျက်သွားပြီ! ဘေးမှာ ရပ်ပြီး ကူမလား၊ ဆက်မောင်းမလား', 'Bo Bo has broken down! Pull up beside him, or drive on?'];
        if (Math.abs(gap) < 14 && h.stopped > 0.7) {
          h.phase = 'aid';
          s.helped = true;
          s.races++;
          teller.trust('bobo', 4);
          hud.racing(false);
          silence();
          host.say(ch!.after(teller, 'helped'));
          return;
        }
      }
    }
    // ----- the long race: water, watches, and tea
    let calm = false;
    if (h.trail) {
      const { pit, pools, gates } = h.trail;
      const pool = pools.find((w) => Math.abs(w.s - h.s) < w.long / 2 + 1 && Math.abs(w.side - h.side) < w.half + 0.5);
      h.wash = Math.max(0, h.wash - dt);
      if (pool) {
        // hit fast, the tyres float: speed goes, and the back wants to come round
        if (me.v > 8) night.splash(b.x, ride.y, b.z, b.h, me.v);
        if (me.v > 17) {
          b.v -= (6 + (me.v - 17) * 3) * dt;
          b.slide += Math.sign(h.side - pool.side || 1) * (me.v - 15) * 0.55 * dt;
          drive.jar(0.22);
          if (!h.wash) { h.wash = 5; audio.play('curse.whoosh', undefined, { level: 0.9 }); jeer('crash', [...pack.runners.map((r) => r.id)], 0.4); }
        }
      } else {
        const ahead = pools.find((w) => w.s > h.s && w.s - h.s < 24 + me.v * 2 && Math.abs(w.side - h.side) < w.half + 1.4);
        if (ahead) { const { lo, hi } = placeOn(c, ahead.s), left = ahead.side - lo > hi - ahead.side; word = left ? ['ရေအိုင်! ဘယ်ဘက်ကပ်', 'Water! Keep left'] : ['ရေအိုင်! ညာဘက်ကပ်', 'Water! Keep right']; }
      }
      const gate = gates[h.gates];
      if (gate && h.s > gate.s) { h.gates++; hud.big(gate.name[0], `${gate.name[1]} · ${lapTime(h.clock)} · ${place}/${order.length}`, 'small title'); }
      if (!h.rested) {
        const to = pit - h.s;
        if (to < BAY.call && !h.called) {
          h.called = true;
          hud.big('☕ ရပ်ရမယ်', `Tea stop ahead · ${BAY.stay} s, or +${BAY.fine} s`, 'small title');
          audio.play('bell.small');
          shout('sein', ['ရှေ့မှာ ငါ့ဆိုင်! အဝါရောင်ဆိုင်းဘုတ်အောက်မှာ ရပ်!', 'My stop’s just ahead! Pull up past the yellow sign!'], true);
        }
        if (to < BAY.before && to > -BAY.after) {
          // S held down stops here, and does not go on into reverse
          if (b.v < 0) b.v = 0;
          if (me.v < 0.8) h.rest += dt;
          h.stopped = 0;
          const still = Math.max(1, Math.ceil(BAY.stay - h.rest));
          calm = me.v < 0.8;
          word = calm ? [`လက်ဖက်ရည်သောက်နေတယ်… ${['', '၁', '၂', '၃'][still]}`, `Tea… ${still}`] : ['ရပ်! ရပ်! S ကို ဖိထား', 'Stop here! Hold S'];
          if (h.rest >= BAY.stay) { h.rested = 'yes'; hud.big('ထွက်!', 'GO!', 'go'); audio.play('bell.gong'); shout('sein', ['သောက်ပြီးပြီ! ကဲ၊ သွား! မိုးကြိုးလာပြီ!', 'Drunk it? Then go! There’s thunder coming!'], true); }
        } else if (to <= -BAY.after) {
          h.rested = 'no';
          h.extra += BAY.fine;
          hud.big(`+${BAY.fine}`, 'လက်ဖက်ရည် မသောက်ခဲ့ဘူး · You missed the tea stop', 'small title');
          shout('sein', ['ဟေ့! လက်ဖက်ရည် အေးသွားပြီ! ၁၅ စက္ကန့် ဒဏ်!', 'Hey! Your tea’s going cold! Fifteen seconds for that!'], true);
        } else if (to < BAY.call) {
          // red from where the brakes are needed, in the wet
          const m10 = Math.round(to / 10) * 10;
          calm = to > me.v * me.v / 12 + me.v;
          word = calm ? [`လက်ဖက်ရည်ဆိုင်မှာ ${BAY.stay} စက္ကန့် ရပ်ရမယ် · ${m10} m`, `Stop ${BAY.stay} s at the tea house`] : [`ဘရိတ်! S · ${m10} m`, 'Brake for the tea stop!'];
        }
      }
    }
    if (h.lost > 1.2 || (h.stopped > 3 && !word)) word = ['လမ်းပေါ် ပြန်တင်ဖို့ R နှိပ်ပါ', 'Press R to get back on the road'];
    if (h.wrong > 0.8) word = ['ပြောင်းပြန် မောင်းနေတယ်! R နှိပ်ပါ', 'You are going the wrong way! Press R'];
    hud.note(word ?? (h.clock < 9 && s.races < 3 ? ['W သွား · Shift အရှိန်တင် · S ဘရိတ် · Space နဲ့ကွေ့ရင် drift', 'W go, Shift flat out, S brake, Space in a bend to drift'] : null), calm || !word);
    if (h.lost > 7) putBack();

    if (h.s >= c.len - 1) {
      h.time = h.clock + h.extra;
      h.phase = 'done';
      h.t = 0;
      hud.bend(null);
      hud.note(null);
      const n = results(h).findIndex((r) => r.id === 'you') + 1;
      hud.big(['', 'ပထမ!', 'ဒုတိယ', 'တတိယ', 'စတုတ္ထ', 'ပဉ္စမ'][n], ['', '1st', '2nd', '3rd', '4th', '5th'][n], n === 1 ? 'go title' : 'title');
      audio.play('horn.car');
    }
    void time;
  }

  // ----- The camera on the starting line: from in front of them, round to behind the player
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), from = new THREE.Vector3(), aim = new THREE.Vector3();
  function sweep(h: Heat, cam: THREE.PerspectiveCamera) {
    const lines = h.chapter === null ? 0 : chapterOf(h.chapter).grid.length;
    const whole = 2.4 + lines * 3.3;
    const mid = placeOn(h.course, h.s + 7);
    const y = h.ride.y;
    // each line has its speaker's face, if they are on the grid
    const speaker = h.lines ? chapterOf(h.chapter!).grid[h.lines - 1][0] : null;
    const r = h.pack.runners.find((q) => q.id === speaker);
    if (r) {
      const b = r.ride.body, car = h.course.kind === 'car', turn = (h.t * 0.1) % 1;
      const a = b.h + 0.55 + turn * 0.5, d = car ? 5.4 : 3.1;
      eye.set(b.x - Math.sin(a) * d, r.ride.y + (car ? 1.5 : 1.75), b.z - Math.cos(a) * d);
      look.set(b.x, r.ride.y + (car ? 0.8 : 1.25), b.z);
    } else {
      const k = h.t / whole;
      const a = mid.h + 0.5 + k * 2.2;
      eye.set(mid.x - Math.sin(a) * 13, y + 2.4 + k * 1.4, mid.z - Math.cos(a) * 13);
      look.set(mid.x, y + 0.9, mid.z);
    }
    // ease into the everyday view for the last second
    const settle = THREE.MathUtils.smoothstep(h.t, whole - 0.9, whole);
    from.copy(cam.position);
    cam.getWorldDirection(aim).multiplyScalar(8).add(from);
    const low = world.surface(eye.x, eye.z, y + 1) + 0.6;
    eye.y = Math.max(eye.y, low);
    eye.lerp(from, settle);
    look.lerp(aim, settle);
    cam.position.copy(eye);
    cam.lookAt(look);
  }
  const skipGrid = () => { if (heat?.phase !== 'grid' || moving || heat.t < 0.6) return false; heat.phase = 'count'; heat.t = 0; heat.tick = 4; silence(); hud.note(null); return true; };

  // ----- At the garage
  let gossip = 6;
  let talkers: { lines: [FriendId, string, string][]; t: number } | null = null;
  function idle(dt: number) {
    const near = far(GARAGE);
    if (set && !host.reading() && near > 70) unstage();
    hud.away = !guest && !free && !moving && near > 70 && host.free() && !host.reading();
    if (near > 22 || host.reading()) { talkers = null; return; }
    if (!talkers) {
      gossip -= dt;
      if (gossip > 0) return;
      gossip = 9 + Math.random() * 8;
      const can = BICKER.filter((l) => l.every(([id]) => garage.crew.get(id)!.here));
      if (can.length) talkers = { lines: [...pick(can)], t: 0 };
      return;
    }
    talkers.t -= dt;
    if (talkers.t > 0 || (voices.calling && talkers.t > -6)) return;
    const line = talkers.lines.shift();
    if (!line) { talkers = null; return; }
    talkers.t = 2.6;
    const m = garage.crew.get(line[0])!;
    garage.speak(line[0], 2.4);
    bubbles.say(() => (m.here ? new THREE.Vector3(m.x, m.y + (m.sit ? 1.6 : 2), m.z) : null), [line[1], line[2]], 3, called(line[0]));
  }

  const things: MoodThing[] = [...garage.crew.values()].map((m) => ({
    id: `race-${m.id}`, r: 1.1,
    pos: () => (m.here && !heat ? new THREE.Vector3(m.x, m.y + 1.1, m.z) : null),
    name: () => called(m.id),
    state: () => FRIENDS[m.id].role.join(' · '),
    menu: () => [
      !told() ? { my: s.opened ? 'ပြိုင်မယ်' : 'စကားပြော', en: s.opened ? 'Race!' : 'Talk', ok: !moving, go: () => hail(m.id) } : { my: 'ငြင်းမယ်၊ ပြိုင်မယ်!', en: 'Argue, then race for it', ok: !moving, go: () => hail(m.id) },
      { my: 'မိုးညခရီးရှည် ပြိုင်မယ် 🌧', en: `The Long Wet Night: 7 km to Pathein Gyi${s.best.long ? ` · best ${lapTime(s.best.long)}` : ''}`, ok: !moving, go: () => hailLong(m.id) },
      ...(m.id === 'sein' && (free || s.step > 0) ? [{ my: 'စက်နဲ့ တာယာ မြှင့်', en: 'Better engine and tyres', ok: true, go: workshop }] : []),
    ],
  }));

  stock();
  const run1: MoodRun = {
    things,
    next() {
      if (heat) return { my: heat.course.name[0], en: heat.course.name[1] };
      if (told()) return { my: 'သူငယ်ချင်းတွေနဲ့ ငြင်းပြီး ပြိုင်ပါ', en: 'Argue with your friends, and race for it', at: TABLE };
      const ch = chapterOf(s.step);
      return { my: `ဂိုဒေါင်မှာ သူငယ်ချင်းတွေနဲ့ စကားပြောပါ — ${ch.title[0]}`, en: `Talk to your friends at the garage: ${ch.title[1]}`, at: TABLE };
    },
    journal() {
      if (free) return [{ title: ['ကားပြိုင်၊ ဆိုင်ကယ်ပြိုင်', 'Races'], text: [`ပွဲ ${s.races} ပွဲ၊ နိုင် ${s.wins} ပွဲ။`, `${s.races} races, ${s.wins} won.`] }];
      if (s.step >= STORY) return [{ title: ['ကျုံးဘုရင်', 'King of the Moat'], text: [`ပွဲ ${s.races} ပွဲ၊ နိုင် ${s.wins} ပွဲ။ ${s.end === 'tea' ? 'သီဟလည်း အခု လက်ဖက်ရည်ဝိုင်းထဲမှာ။' : 'သီဟတော့ မပေါ်လာသေးဘူး။'}`, `${s.races} races, ${s.wins} won. ${s.end === 'tea' ? 'Thiha has a stool at the tea table now.' : 'Thiha has not been back.'}`], main: true }];
      const ch = chapterOf(s.step);
      return [{ title: [`အခန်း ${s.step + 1}/${STORY} — ${ch.title[0]}`, `Chapter ${s.step + 1} of ${STORY}: ${ch.title[1]}`], text: [`${courseOf(ch.course).name[0]}။ ${ch.goal[0]}။`, `${courseOf(ch.course).name[1]}. ${ch.goal[1]}.`], main: true }];
    },
    dots() {
      if (heat) return heat.pack.runners.map((r) => ({ x: r.ride.body.x, z: r.ride.body.z, color: FRIENDS[r.id].color }));
      return [{ x: GARAGE.x, z: GARAGE.z, color: '#ffd27a' }];
    },
    route() {
      if (!heat) return null;
      const { course: c, s: at } = heat;
      const line = c.marks.filter((_, i) => i * c.step > at && i % 3 === 0).slice(0, 160);
      return line.length > 1 ? { line, name: c.name, sure: true } : null;
    },
    key(code) {
      if (hud.paged) { if (code === 'Enter' || code === 'Space' || code === 'KeyE') hud.pick(0); else if (code.startsWith('Digit')) hud.pick(Number(code.slice(5)) - 1); return true; }
      if (moving) return true;
      if (heat) {
        if (heat.phase === 'grid' && ['Space', 'Enter', 'KeyE'].includes(code)) return skipGrid();
        if (code === 'KeyR') { putBack(); return true; }
        if (code === 'Escape') { giveUp(); return true; }
        // no getting off, going to bed or reading the journal at this speed
        return ['KeyE', 'KeyK', 'KeyJ', 'KeyB', 'KeyN', 'Digit4', 'KeyG'].includes(code);
      }
      if (code === 'KeyG' && !free && far(GARAGE) > 70 && document.querySelector<HTMLElement>('#drop-pots')?.hidden !== false) { goHome(); return true; }
      return false;
    },
    click: () => skipGrid(),
    get locked() { return moving || (!!heat && !['run', 'done'].includes(heat.phase)); },
    get alarm() { return !!heat; },
    get restless() { return !!heat || moving; },
    view(cam) {
      if (!heat || moving) return;
      if (heat.phase === 'grid') sweep(heat, cam);
      // the world rushes in as the wind drops behind another vehicle
      else if (heat.phase === 'run' && heat.tow > 0.3) { const k = (heat.tow - 0.3) * 0.02; cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k; }
    },
    update(dt, time) {
      if (heat?.trail && set && !moving) set.hour = night.sky(heat.phase === 'grid' || heat.phase === 'count' ? 0 : heat.s / heat.course.len);
      if (set) { override.hour = set.hour; override.weather = set.weather; }
      night.update(dt);
      garage.update(dt, time, set && (set.hour < 6 || set.hour > 18) ? 1 : 0, !heat || heat.phase === 'grid');
      bubbles.update(dt, camera);
      if (heat) { hud.away = false; if (!moving || heat.phase === 'done') run(heat, dt, time); } else idle(dt);
    },
    debug: { s, start, hail, hailLong, putBack, get heat() { return heat; }, course, garage, home, keep, stock },
  };
  const more = {
    /** Whether a race is on, or about to be. */
    get racing() { return !!heat || moving; },
    /** What the player is riding in it. */
    get mount() { return heat?.ride ?? null; },
    hail, garage, muster, stock,
    /** The record it keeps, for a mood that shows it. */
    record: s as Readonly<RaceState>,
  };
  // with its getters, which Object.assign would read once and for all
  return Object.defineProperties(run1, Object.getOwnPropertyDescriptors(more)) as MoodRun & typeof more;
}
