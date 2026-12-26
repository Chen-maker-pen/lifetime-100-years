import * as THREE from 'three';
import { audio } from '../audio';
import type { Game } from '../game';
import { Bubbles } from '../living/journal';
import type { T2 } from '../living/missions';
import { ubeinAt } from '../mandalay/places';
import type { MoodHost, MoodRun, MoodThing } from '../mood/types';
import { sky } from '../sky/state';
import { Avatar } from '../thazin/avatar';
import { F, type P2 } from '../trip/layout';
import { createHud } from './hud';
import {
  all, Breath, count, DAWN, DOLLS, DUSK, fall, FALLS, FIGHT, fresh, haunting, isNight, JARS, LAMPS, pour, Struggle, TODDY_MOST, until,
  type CurseState, type Ending, type Gift, type Step,
} from './rules';
import { createScene, GREEN, WAKE, WELL_AT } from './scene';
import {
  daughter, drawWell, ENDINGS, facingHer, FIRST_NIGHT, GIFT, goal, greeting, judgement, LAMPS_LIT, listen, ripe, searchHut, talk, waking, waysText,
  type Talker,
} from './story';
import { createPack, regionOf, type Turned } from './turned';

// "The Cursed Village" (ကျိန်စာသင့်ရွာ): the zombie mood. By day the player
// asks, searches and prepares; by night the same people hunt them. The words
// are in story.ts, the numbers in rules.ts, the turned in turned.ts and what
// stands in the world in scene.ts. This file ties them to the game.

/** How long a hearth burns before it must be lit again, seconds. */
const HEARTH = 28;
/** Seconds all three must burn together before she will listen. */
const VIGIL = 15;
/** Seconds a cup of toddy hides the player. */
const UNSEEN = 20;

/** A new game in this mood: on the river bank, an hour after sunrise. */
export function beginCurse(game: Game) {
  game.player.pose = { ...game.player.pose, x: WAKE.x, z: WAKE.z, heading: Math.PI / 2 };
  game.pass(30);
}

export function createCurse(host: MoodHost): MoodRun {
  const { p, me, world, game } = host;
  const s = host.load<CurseState>(fresh);
  const place = createScene(host);
  const bubbles = new Bubbles();
  const breath = new Breath();

  const hour = () => (game.minutes % 1440) / 60;
  const night = () => !s.end && isNight(hour());
  const freed = (village: string) => village === 'mandalay' && all(s.jars, JARS);
  const here = () => regionOf(p.x, p.z);
  const far = (q: P2) => Math.hypot(q.x - p.x, q.z - p.z);
  /** Nights are counted at first light, so one slept through counts as well. */
  const dawns = () => Math.floor((game.minutes - DAWN * 60) / 1440);

  let dawnsSeen = dawns();
  let wasNight = night();
  let begun = false;
  let speed = 0;
  let last = { x: p.x, z: p.z };
  let held: Turned | null = null;
  let struggle: Struggle | null = null;
  let grace = 0;
  let swing = 0;
  let landed = true;
  let unseen = 0;
  let heart = 0;
  let calm = 0;
  /** Between losing and waking again. */
  let out = false;
  let work: { name: T2; at: P2; t: number; need: number; done(): void } | null = null;
  /** The last night: seconds each hearth has left, how long all three have burned together, and until more of them come. */
  let stand: { fire: number[]; vigil: number; more: number } | null = null;
  let voices: [string, string, string][] = [];
  let voiceT = 0;

  /** What the hands are at, over whatever else the body would show. */
  const pose = () => (struggle ? 'held' : swing > FIGHT.rest - 0.42 ? 'swing' : work ? 'hand' : null);
  let posed = false;

  const keep = () => host.keep(s);
  const c: Talker = {
    s, keep,
    get day() { return Math.floor(game.minutes / 1440); },
    get night() { return night(); },
    name: () => host.name(),
    go(step: Step) { s.step = step; host.sound.chime(); keep(); host.persist(); },
    chime: () => host.sound.chime(),
    toast: (t, good) => host.toast(t, good),
    finish,
  };
  const voice = (lines: [string, string, string][]) => { voices.push(...lines); };

  const inRing = () => place.rings(s).some((r) => Math.hypot(p.x - r.x, p.z - r.z) < r.r);
  /** Out of their reach: held already, just free, in a bus, or going too fast to be caught. */
  const safe = () => !!struggle || out || grace > 0 || !host.free() || (!host.afoot() && speed > 3.2);
  const pack = createPack({
    host, bubbles, freed, safe, s: () => s,
    rings: () => place.rings(s),
    hidden: () => unseen > 0,
    onHold(z) {
      work = null;
      held = z;
      host.dismount();
      struggle = new Struggle(s.nights);
      audio.play('curse.shriek', null);
    },
  });

  // -------------------------------------------------------------------------
  // Fighting

  function strike() {
    if (struggle) { struggle.press(); return; }
    if (!night() || !host.afoot() || host.reading() || out || swing > 0) return;
    if (!breath.use(FIGHT.cost)) { host.toast(['အသက်ရှူမဝဘူး၊ ခဏရပ်', 'Out of breath. Stand still a moment'], false); return; }
    work = null;
    unseen = 0;
    swing = FIGHT.rest;
    landed = false;
    // a strike finds whoever is closest, unless they are behind
    const near = inReach(2)[0];
    if (near) p.heading = Math.atan2(-(near.t.x - p.x), -(near.t.z - p.z));
  }
  /** Those within reach of the stick and this far either side of straight ahead, nearest first. */
  function inReach(arc: number) {
    return pack.list.filter((z) => {
      if (z.t.indoors || z.mode === 'down' || far(z.t) > FIGHT.reach || Math.abs(z.t.y - p.y) > 1.2) return false;
      const a = Math.atan2(-(z.t.x - p.x), -(z.t.z - p.z)) - p.heading;
      return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < arc;
    }).sort((a, b) => far(a.t) - far(b.t));
  }
  function land() {
    landed = true;
    for (const z of inReach(FIGHT.arc).slice(0, 2)) {
      const elder = z.t.r.id === 'phoe' && s.step === 'ways' && s.blood === 'listen';
      pack.knock(z, elder ? FIGHT.downElder : FIGHT.down);
      audio.play('curse.hit', { x: z.t.x, y: z.t.y + 1.2, z: z.t.z });
      if (elder) host.toast(['ဦးဖိုးသာ တစ်ခုခု ပြောနေတယ်။ အနားသွားပြီး နားထောင်', 'U Phoe Thar is saying something. Go to him and listen'], true);
    }
  }

  function drink() {
    if (!night() || !s.toddy || unseen > 0 || struggle || out || host.reading()) return;
    s.toddy--;
    unseen = UNSEEN;
    host.toast([`ထန်းရည်နံ့က မင်းကို ဖုံးထားတယ် · ${UNSEEN} စက္ကန့်`, `They cannot smell you for ${UNSEEN} seconds. Don’t strike`], true);
    keep();
  }

  function letGo() {
    held = null;
    struggle = null;
    hud.fight(null);
  }

  /** Nearest lamplight to wake in; the river bank while Thazin has none. */
  function refuge(): P2 {
    const near = place.rings(s).filter((r) => far(r) < 260).sort((a, b) => far(a) - far(b))[0];
    if (here() === 'thazin') return all(s.lamps, LAMPS) ? { x: GREEN.x + 5.6, z: GREEN.z + 2 } : F(WAKE.x, WAKE.z);
    return near ? { x: near.x + near.r * 0.7, z: near.z } : F(WAKE.x, WAKE.z);
  }

  function lose() {
    letGo();
    work = null;
    out = true;
    audio.play('curse.laugh', null);
    const over = fall(s);
    keep();
    host.persist();
    host.behindFade(() => {
      if (over) { failed(); return; }
      // the dolls' last fires and the hearths are cold again by morning
      stand = null;
      const q = host.clear(refuge());
      host.setPose(q.x, q.z, 0);
      game.minutes += until(game.minutes, DAWN + 0.1);
      out = false;
      breath.v = 1;
      host.persist();
      const left = FALLS - s.falls;
      host.toast([`သူတို့ မင်းကို ဖမ်းမိသွားတယ်။ မီးအိမ် ${left} လုံး ကျန်တော့တယ်`, `They caught you. ${left} ${left === 1 ? 'chance' : 'chances'} left`], false);
    });
  }

  function failed() {
    out = true;
    hud.page('lost', ['မစ်ရှင် ကျရှုံးပြီ', 'Mission failed'],
      ['ငါးကြိမ်မြောက် ကျဆုံးတဲ့ညမှာ မင်းလက်ကောက်ဝတ်မှာလည်း အမည်းကွင်းတစ်ကွင်း ပေါ်လာတယ်။ သဇင်ရွာမှာ နိုးနေတဲ့လူ တစ်ယောက်မှ မကျန်တော့ဘူး။',
        'On the fifth night a black ring appears on your wrist too. In Thazin there is no one left awake.'],
      `${FALLS} / ${FALLS} · ည ${s.nights} · ${s.nights} nights`,
      [[['အစကနေ ပြန်စမယ်', 'Begin again'], () => host.restart()]]);
  }

  function finish(e: Ending) {
    s.end = e;
    s.step = 'over';
    keep();
    out = true;
    host.behindFade(() => {
      stand = null;
      pack.spell = false;
      game.minutes += until(game.minutes, DAWN + 0.6);
      host.goodwill(12);
      host.persist();
      const { title, text } = ENDINGS[e];
      hud.page('won', title, text, `ည ${s.nights} · ${s.nights} nights   |   ကျရှုံး ${s.falls} · ${s.falls} falls   |   ဇာတ်သိမ်း ၄ မျိုးထဲက ၁ မျိုး · one of 4 endings`, [
        [['ရွာမှာ ဆက်နေမယ်', 'Stay in the village'], () => { out = false; }],
        [['အစကနေ ပြန်ကစားမယ်', 'Play again'], () => host.restart()],
      ]);
    });
  }

  // -------------------------------------------------------------------------
  // Things to do with one's hands. They take a moment of standing still.

  function doing(name: T2, at: P2, need: number, done: () => void) {
    const start = () => { work = { name, at, t: 0, need, done }; };
    if (far(at) < 2) start(); else host.walkTo(`${name[0]} / ${name[1]}`, at, 1.5, start);
  }

  function lightLamp() {
    const q = place.lampAt(s);
    if (!q) return;
    doing(['ဆီမီး ထွန်းနေတယ်', 'Lighting the lamps'], q.at, 1.7, () => {
      s.lamps |= 1 << q.i;
      audio.play('curse.fire', q.at);
      keep();
    });
  }
  function burnDoll() {
    const q = place.dollAt(s);
    if (!q) return;
    doing(['မီးရှို့နေတယ်', 'Setting it alight'], q.at, 2.6, () => {
      s.dolls |= 1 << q.i;
      place.burn(q.i);
      audio.play('curse.fire', q.at);
      audio.play('curse.shriek', q.at, { range: 200 });
      pack.alert(q.at, 60);
      const n = count(s.dolls);
      host.toast(n === DOLLS ? ['ကောက်ရိုးကြိုး ပြေပြီ · သူတို့ မင်းကို သိပ်မကြားတော့ဘူး', 'The cord of straw is loosed. They no longer hear you so well']
        : [`ကောက်ရိုးရုပ် ${n}/${DOLLS} · အသံကြားပြီး သူတို့ လာနေပြီ`, `${n} of ${DOLLS} burned. They heard it, and they are coming`], n === DOLLS);
      if (n === DOLLS) loosed();
      keep();
    });
  }
  function breakJar() {
    const q = place.jarAt(s);
    if (!q) return;
    doing(['ရေအိုးကို ရိုက်ခွဲနေတယ်', 'Breaking the jar'], q.at, 2.8, () => {
      s.jars |= 1 << q.i;
      audio.play('curse.hit', q.at);
      const n = count(s.jars);
      if (n < JARS) { pack.alert(q.at, 55); host.toast([`ရေအိုး ${n}/${JARS}`, `${n} of ${JARS} jars broken`], true); } else {
        s.blood = 'return';
        pack.release();
        host.toast(['မန္တလေး လွတ်မြောက်ပြီ · မသက်ထားဆီ ပြန်သွားပါ', 'Mandalay is free. Go back to Ma Thet Htar by day'], true);
        host.sound.chime();
      }
      keep();
      host.persist();
    });
  }
  function lightHearth(i: number) {
    doing(['မီးဖို ထွန်းနေတယ်', 'Lighting the hearth'], place.hearths[i].at, 2.2, () => {
      if (!stand) return;
      stand.fire[i] = HEARTH;
      audio.play('curse.fire', place.hearths[i].at);
      pack.alert(place.hut, 40);
    });
  }
  function loosed() { ripe(c); host.sound.chime(); }

  function face() {
    host.say(facingHer(() => {
      stand = { fire: [0, 0, 0], vigil: 0, more: 9 };
      audio.play('curse.laugh', null);
      pack.call(place.hut, 5, 13);
      voice([['သုံးဖိုလုံး · All three', `မီးဖိုတစ်ဖိုက ${HEARTH} စက္ကန့်ပဲ ခံတယ်။ သုံးဖိုလုံး တစ်ပြိုင်တည်း ${VIGIL} စက္ကန့် လင်းနေအောင် ထိန်းပါ။`, `Each hearth burns for only ${HEARTH} seconds. Keep all three alight together for ${VIGIL}.`]]);
    }));
  }

  // -------------------------------------------------------------------------
  // What can be used

  const daughterAt = ubeinAt(46);
  const thet = new Avatar({ outfit: 'longyi', model: 'auntie', shirt: '#dfe7ea', longyi: '#5b3a6e' });
  const thetPos = new THREE.Vector3(daughterAt.x - daughterAt.uz * 0.75, 0, daughterAt.z + daughterAt.ux * 0.75);
  thetPos.y = world.surface(thetPos.x, thetPos.z);
  thet.root.position.copy(thetPos);
  thet.root.rotation.y = Math.atan2(daughterAt.uz, -daughterAt.ux);
  host.scene.add(thet.root);

  type Act = ReturnType<MoodThing['menu']>[number];
  const act = (my: string, en: string, go: () => void, ok = true, reason?: string): Act => ({ my, en, ok, reason, go });
  /** A thing that is only there while something can be done with it. */
  const thing = (id: string, r: number, at: () => THREE.Vector3 | null, lift: number, name: string, menu: () => Act[]): MoodThing => ({
    id, r, menu, name: () => name, state: () => '',
    pos() { const q = at(); return q && menu().length ? q.clone().setY(q.y + lift) : null; },
  });
  const over = (q: P2) => new THREE.Vector3(q.x, world.surface(q.x, q.z), q.z);
  const past = (...steps: Step[]) => !steps.includes(s.step);

  const nearRing = () => {
    const r = place.rings(s).filter((q) => far(q) < q.r + 6).sort((a, b) => far(a) - far(b))[0];
    return r ? over(r) : far(GREEN) < 14 ? over(GREEN) : null;
  };
  const things: MoodThing[] = [
    thing('curse-well', 1.1, () => over(WELL_AT), 0.8, 'ရေတွင်း · The well', () => {
      if (s.step === 'well') return [act('ရေဆွဲတင်ကြည့်', 'Draw some water', () => host.walkTo('ရေတွင်း / The well', WELL_AT, 2, () => host.say(drawWell(c))))];
      if (s.step !== 'ways' || s.well) return [];
      return (['turmeric', 'palm', 'ash'] as Gift[]).filter((g) => s.gifts[g] && !s.poured.includes(g))
        .map((g) => act(`${GIFT[g][0]} ထည့်`, `Put in the ${GIFT[g][1]}`, () => host.walkTo('ရေတွင်း / The well', WELL_AT, 2, () => pourIn(g))));
    }),
    thing('curse-lamp', 0.9, () => (night() ? place.lampAt(s)?.at ?? null : null), 0, 'ဆီမီးတန်း · Oil lamps', () => [act('ဆီမီး ထွန်း', 'Light the lamps', lightLamp)]),
    thing('curse-ring', 3.2, nearRing, 1.4, 'မီးဝိုင်း · The ring of lamps', () => {
      const out: Act[] = [];
      if (s.step === 'ways' && !s.well && !s.gifts.ash && !s.poured.includes('ash') && far(GREEN) < 14) out.push(act('ဆီမီးပြာ ယူ', 'Gather lamp ash', () => { s.gifts.ash = true; host.toast(['ဆီမီးပြာ ရပြီ', 'You have lamp ash'], true); host.sound.chime(); keep(); }));
      if (night()) { if (inRing()) out.push(act('မိုးလင်းအထိ နားမယ်', 'Rest until dawn', () => host.pass(until(game.minutes, DAWN + 0.1)), !stand)); } else if (!s.end && past('wake', 'aye', 'phoe', 'well')) out.push(act('နေဝင်အထိ စောင့်မယ်', 'Wait until dark', () => host.pass(until(game.minutes, DUSK - 0.1))));
      return out;
    }),
    thing('curse-hut', 2.4, () => place.hut, 1, 'မီးလောင်အိမ် · The burnt house', () => {
      if (s.step === 'hut') return [act('ရှာကြည့်', 'Search the ashes', () => host.walkTo('မီးလောင်အိမ် / The burnt house', place.hut, 3.4, () => host.say(searchHut(c))))];
      if (s.step === 'midnight' && !stand && !pack.spell && night()) return [act('သူ့ကို ရင်ဆိုင်', 'Face her', face, haunting(hour()), 'ည ၉ နာရီမှ သူ လာမယ် · She comes after nine')];
      return [];
    }),
    ...place.hearths.map((h, i) => thing(`curse-hearth-${i}`, 0.7, () => h.at, 0.4, 'မီးဖို · Hearth', () => (stand && stand.fire[i] < HEARTH - 9 ? [act('မီးထွန်း', 'Light it', () => lightHearth(i))] : []))),
    thing('curse-doll', 0.7, () => (night() ? place.dollAt(s)?.at ?? null : null), 1.4, 'ကောက်ရိုးရုပ် · Straw figure', () => (past('ways', 'midnight') ? [] : [act('မီးရှို့', 'Burn it', burnDoll)])),
    thing('curse-jar', 0.8, () => place.jarAt(s)?.at ?? null, 0.6, 'သဇင်ရေမန္တန် · Thazin blessed water', () => {
      if (s.blood === 'jars') return [act('ရိုက်ခွဲ', 'Break it', breakJar, night(), 'ညမှ တံဆိပ်ပေါ်မယ် · Her seal only shows at night')];
      return [];
    }),
    thing('curse-elder', 0.9, () => { const z = pack.find('phoe'); return z && z.mode === 'down' && !z.t.indoors ? new THREE.Vector3(z.t.x, z.t.y, z.t.z) : null; }, 0.4, 'ဦးဖိုးသာ · U Phoe Thar',
      () => (s.step === 'ways' && s.blood === 'listen' ? [act('နားထောင်', 'Listen to him', () => host.say(listen(c)))] : [])),
    thing('curse-daughter', 0.6, () => (thet.root.visible ? thetPos : null), 1.2, 'မသက်ထား · Ma Thet Htar', () => [act('စကားပြော', 'Talk', () => host.walkTo('မသက်ထား / Ma Thet Htar', thetPos, 1.6, () => host.say(daughter(c))))]),
  ];

  function pourIn(g: Gift) {
    const r = pour(s, g);
    if (r === 'wrong') { audio.play('curse.shriek', WELL_SOUND, { level: 0.6 }); host.toast(['ရေတွင်းက ပြန်အန်ထုတ်လိုက်တယ်။ အစဉ် မှားနေပြီ၊ ပြာ ပြန်ရှာရမယ်', 'The well throws it back. The order was wrong; you need fresh ash'], false); } else if (r === 'good') { host.sound.thud(0.3); host.toast([`${GIFT[g][0]} ထည့်ပြီ · ရေက ငြိမ်သွားတယ်`, 'The water grows still. It is right so far'], true); } else { host.toast(['ရေကြိုး ပြေပြီ · သူတို့ နှေးသွားမယ်', 'The cord of water is loosed. They grow slower and fewer'], true); loosed(); }
    keep();
  }
  const WELL_SOUND = over(WELL_AT);

  const hud = createHud({ strike, drink, press: () => struggle?.press() });

  /** Where the gold ring points for this step. */
  function target(): P2 | null {
    const of = (id: string) => { const t = host.folk.all.find((q) => q.r.id === id); return t && { x: t.x, z: t.z }; };
    const dark = night();
    if (s.end) return null;
    switch (s.step) {
      case 'aye': return dark ? GREEN : of('aye') ?? null;
      case 'phoe': case 'morning': return dark ? GREEN : of('phoe') ?? null;
      case 'well': return WELL_AT;
      case 'dusk': return GREEN;
      case 'lamps': return place.lampAt(s)?.at ?? GREEN;
      case 'hut': return place.hut;
      case 'midnight': {
        const cold = stand ? place.hearths.filter((_, i) => stand!.fire[i] <= 0) : [];
        return cold.sort((a, b) => far(a.at) - far(b.at))[0]?.at ?? place.hut;
      }
      case 'ways':
        if (s.follow === 'water' && !s.well) {
          if (!s.gifts.ash && !s.poured.includes('ash')) return GREEN;
          if (!s.gifts.turmeric && !s.poured.includes('turmeric')) return of('nu') ?? null;
          if (!s.gifts.palm) return of('np1') ?? null;
          return WELL_AT;
        }
        if (s.follow === 'straw' && !all(s.dolls, DOLLS)) return dark ? place.dollAt(s)?.at ?? null : GREEN;
        if (s.blood === 'listen') { const z = dark ? pack.find('phoe') : null; return z ? (z.t.indoors ? null : { x: z.t.x, z: z.t.z }) : GREEN; }
        if (s.blood === 'jars') return place.jarAt(s)?.at ?? null;
        return s.blood === 'done' ? null : thetPos;
      default: return null;
    }
  }

  /** The elder walks where the player can meet him while his words are wanted. */
  let elderT = 0;
  function bringElder(dt: number) {
    if (s.step !== 'ways' || s.blood !== 'listen' || here() !== 'thazin' || (elderT -= dt) > 0) return;
    elderT = 6;
    const z = pack.find('phoe');
    if (z && (z.t.indoors || far(z.t) > 60)) pack.bring(z, 28, 50);
  }

  function dawn() {
    s.nights++;
    if (s.step === 'lamps') s.step = 'dusk';
    keep();
  }

  function update(dt: number, time: number) {
    if (!begun) {
      begun = true;
      if (s.falls >= FALLS && !s.end) { failed(); return; }
      if (s.step === 'wake') host.say(waking(c));
    }
    const reading = host.reading();
    const dark = night();
    speed += (Math.hypot(p.x - last.x, p.z - last.z) / Math.max(dt, 1e-3) - speed) * Math.min(1, dt * 12);
    if (speed > 60) speed = 0;
    last = { x: p.x, z: p.z };

    if (dawns() > dawnsSeen) { dawnsSeen = dawns(); if (!s.end) dawn(); }
    if (dark && !wasNight) {
      audio.play('curse.laugh', null);
      if (s.nights === 0) voice(FIRST_NIGHT);
    }
    if (dark && s.step === 'dusk') { s.step = 'lamps'; keep(); }
    if (s.step === 'lamps' && all(s.lamps, LAMPS)) { voice(LAMPS_LIT); c.go('morning'); }
    if (!dark && wasNight) { stand = null; work = null; unseen = 0; if (struggle) letGo(); }
    wasNight = dark;

    const frozen = reading || out || !host.free();
    if (!frozen) bringElder(dt);
    pack.update(dt, dark, frozen, speed);

    if (!reading) {
      grace = Math.max(0, grace - dt);
      unseen = Math.max(0, unseen - dt);
      if (dark && host.afoot()) breath.update(dt, speed); else if (!dark) breath.v = 1;
      if (swing > 0) {
        swing -= dt;
        if (!landed && swing < FIGHT.rest - 0.16) land();
      }
      if (struggle && held) {
        p.heading = Math.atan2(-(held.t.x - p.x), -(held.t.z - p.z));
        const r = struggle.update(dt);
        hud.fight(struggle.v);
        if (r === 'free') {
          const z = held;
          letGo();
          pack.knock(z, FIGHT.down);
          grace = FIGHT.grace;
          audio.play('curse.hit', null);
        } else if (r === 'lost') lose();
      }
      if (work) {
        work.t += dt;
        if (speed > 0.6 && work.t > 0.35 || far(work.at) > 3.2 || struggle || out) work = null;
        else if (work.t >= work.need) { const { done } = work; work = null; done(); }
      }
      const vigil = stand && stand.vigil > 0 ? stand.vigil / VIGIL : null;
      hud.work(work ? work.t / work.need : vigil, work ? `${work.name[0]} · ${work.name[1]}` : 'သုံးဖိုလုံး လင်းနေပါစေ · Keep all three burning');
      if (stand) {
        stand.fire = stand.fire.map((t) => Math.max(0, t - dt));
        place.hearths.forEach((h, i) => { h.flame.visible = stand!.fire[i] > 0; });
        if ((stand.more -= dt) <= 0) { stand.more = 9; pack.call(place.hut, 2, 13); }
        if (stand.fire.every((t) => t > 0)) stand.vigil += dt;
        if (stand.vigil >= VIGIL && !struggle) {
          stand = null;
          pack.spell = true;
          for (const h of place.hearths) h.flame.visible = true;
          hud.work(null);
          host.say(judgement(c));
        } else if (far(place.hut) > 45 || !haunting(hour())) { stand = null; host.toast(['စုန်းမကြီး ပျောက်သွားတယ်။ ပြန်လာခဲ့', 'She is gone. Come back and face her again'], false); }
      } else if (!pack.spell) for (const h of place.hearths) h.flame.visible = false;
    }

    // done with it: the hands come down again
    if (pose()) posed = true; else if (posed) { posed = false; me.work = 'none'; }

    // the heart beats faster the nearer they are
    const near = dark && !frozen ? pack.danger() : Infinity;
    calm += ((near < 14 ? 1 - near / 14 : 0) - calm) * Math.min(1, dt * 3);
    heart -= dt;
    if (near < 14 && heart <= 0) { heart = 0.45 + near * 0.05; audio.play('curse.heart', null, { level: 0.4 + calm }); }

    const gloom = dark && !freed(here() ?? '') ? 1 : 0;
    sky.gloom += (gloom - sky.gloom) * Math.min(1, dt * 0.6);
    thet.root.visible = !dark && far(thetPos) < 70;
    if (thet.root.visible) thet.update(dt, 0, 0, false);
    place.haunt(!s.end && s.step === 'midnight' && dark && haunting(hour()) && far(place.hut) < 60 ? { x: place.hut.x, z: place.hut.z + 0.3 } : null);
    place.update(dt, time, s, dark, dark && s.torch && host.free());
    bubbles.update(dt, host.camera);

    if (voices.length) {
      if (voiceT === 0) host.ui.subtitle({ who: voices[0][0], my: voices[0][1], en: voices[0][2] });
      voiceT += dt;
      if (voiceT > 6) { voices.shift(); voiceT = 0; if (!voices.length) host.ui.subtitle(null); }
    }
    hud.show({ falls: s.falls, breath: breath.v, spent: breath.spent, night: gloom > 0 && !reading && !out, toddy: s.toddy, hidden: unseen, fear: calm, over: !!s.end || hud.paged });
  }

  return {
    things, update,
    next() { const [my, en] = goal(s, night()); return s.end ? null : { my, en, at: target() }; },
    talk: (who) => talk(c, who.r.id),
    greet: (who) => greeting(c, who.r.id),
    before: (id) => id.startsWith('curse-') && id !== 'curse-ring',
    journal: () => {
      if (s.end) return [{ title: ENDINGS[s.end].title, text: ENDINGS[s.end].text, main: true }];
      const [my, en] = goal(s, night());
      return [
        { title: ['ကျိန်စာသင့်ရွာ', 'The Cursed Village'], text: [my, en], main: true },
        { title: [`မီးအိမ် ${FALLS - s.falls}/${FALLS}`, `Chances ${FALLS - s.falls}/${FALLS}`], text: ['သူတို့ ဖမ်းမိတိုင်း တစ်လုံး ငြိမ်းမယ်။ ငါးလုံးလုံး ငြိမ်းရင် အစကနေ ပြန်စရမယ်', 'One goes out each time they catch you. When all five are out, it begins again'] },
        ...(s.step === 'ways' ? waysText(s).map((w) => ({
          title: (w.done ? [`✓ ${w.title[0]}`, w.title[1]] : w.title) as T2, text: w.text,
          tracked: !w.done && s.follow === w.id, track: w.done ? undefined : () => { s.follow = w.id; keep(); host.toast(w.title, true); },
        })) : []),
      ];
    },
    bag: () => [
      ...(s.torch ? [{ id: 'torch', n: '1', my: 'မီးတုတ်', en: 'Torch: it burns through the night' }] : []),
      ...(s.toddy ? [{ id: 'toddy', n: `${s.toddy}/${TODDY_MOST}`, my: 'ထန်းရည်', en: 'Toddy: press C at night and they cannot smell you' }] : []),
      ...(!past('ways', 'midnight') ? [{ id: 'bangle', n: '1', my: 'ငွေလက်ကောက်လေး', en: 'A child’s silver bangle' }] : []),
      ...(['ash', 'turmeric'] as Gift[]).filter((g) => s.gifts[g]).map((g) => ({ id: g, n: '1', my: GIFT[g][0], en: GIFT[g][1] })),
    ],
    dots: () => (s.end ? [] : place.rings(s).map((r) => ({ x: r.x, z: r.z, color: '#ffb24a' }))),
    key(code) {
      if (out || hud.paged) return true;
      if (struggle) { if (code === 'Space' || code === 'KeyE') struggle.press(); return code !== 'Escape'; }
      if (code === 'Space' && night() && host.afoot()) { strike(); return true; }
      if (code === 'KeyC' && night()) { drink(); return true; }
      return false;
    },
    get locked() { return !!struggle || out || hud.paged; },
    get pose() { return pose(); },
    get pace() { return breath.spent && night() ? 0.62 : 1; },
    get sway() { return unseen > 0 ? Math.sin(unseen * 1.3) * 0.035 : 0; },
    get alarm() { return night() && !freed(here() ?? ''); },
    debug: { s, pack, place, breath, get held() { return held; }, get work() { return work; }, get stand() { return stand; }, get struggle() { return struggle; }, lose, strike, drink, target, hud },
  };
}
