import * as THREE from 'three';
import { audio } from '../audio';
import type { Game } from '../game';
import { Bubbles } from '../living/journal';
import type { T2 } from '../living/missions';
import { ubeinAt } from '../mandalay/places';
import type { Blow } from './body';
import type { MoodHost, MoodRun, MoodThing } from '../mood/types';
import { sky } from '../sky/state';
import { Avatar } from '../thazin/avatar';
import { F, type P2 } from '../trip/layout';
import { createFighter, type Landed } from './fighter';
import { createFx } from './fx';
import { createHud } from './hud';
import { TOWN_AT, TOWNSPEOPLE, VILLAGERS } from './crew';
import { createDuel } from './duel';
import {
  all, ARMED, BAMBOO, Breath, chapterOf, count, DAWN, DOLLS, DUSK, fall, FALLS, FIGHT, fresh, GRACE, haunting, have, isNight, JARS, kit, LAMPS, Struggle, TODDY_MOST, TOOLS, until, upgrade,
  type CurseState, type Ending, type Find, type Item, type Step,
} from './rules';
import { createScene, GREEN, WAKE, WELL_AT } from './scene';
import {
  about, CHAPTERS, daughter, drawWell, ENDINGS, facingHer, FIND, FIRST_NIGHT, following, goal, greeting, ITEM, judgement, LAMPS_LIT, listen, release, sayadaw, searchHut, talk, THANKS, waking, wanted,
  type Talker,
} from './story';
import { createPack, regionOf, type Cursed, type Turned } from './turned';

// "The Cursed Village" (ကျိန်စာသင့်ရွာ): the zombie mood. By day the player
// asks, searches and prepares; by night the same people hunt them. The words
// are in story.ts, the numbers in rules.ts, the turned in turned.ts, the last
// fight in duel.ts and what stands in the world in scene.ts. This file ties
// them to the game.

/** Seconds a cup of toddy hides the player. */
const UNSEEN = 20;

/** A new game in this mood: on the river bank, an hour after sunrise. */
export function beginCurse(game: Game) {
  game.player.pose = { ...game.player.pose, x: WAKE.x, z: WAKE.z, heading: Math.PI / 2 };
  game.pass(30);
}

export function createCurse(host: MoodHost): MoodRun {
  const { p, me, world, game } = host;
  const s = upgrade(host.load<CurseState>(fresh));
  host.folk.join('thazin', VILLAGERS);
  host.folk.join('mandalay', TOWNSPEOPLE, TOWN_AT.map((q) => host.clear(q)));
  const place = createScene(host);
  const bubbles = new Bubbles();
  const breath = new Breath();

  const hour = () => (game.minutes % 1440) / 60;
  const night = () => !s.end && isNight(hour());
  const healed = new Set(s.healed);
  /** How many of a place are themselves again, and how many live there. */
  function tally(village: Cursed): [number, number] {
    const all = host.folk.all.filter((t) => t.village === village && !host.folk.absent(t.r));
    return [all.filter((t) => healed.has(t.r.id)).length, all.length];
  }
  /** Nobody is left to fear in this place. */
  const freed = (village: Cursed | null) => { if (!village) return true; const [a, b] = tally(village); return a === b; };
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
  /** The instant of a blow, when everything hangs; and the drawn-out moment after a blow slipped at the last second. */
  let stop = 0;
  let slow = 0;
  /** Seconds left in which a blow is worth more, after such a slip. */
  let counter = 0;
  let unseen = 0;
  let heart = 0;
  let calm = 0;
  /** Between losing and waking again. */
  let out = false;
  let work: { name: T2; at: P2; t: number; need: number; done(): void } | null = null;
  /** The last talk is going on, or she is beaten. */
  let judged = false;
  /** Seconds until each can be used again. */
  const wait = { sling: 0, net: 0, flare: 0 };
  /** Blows of loving-kindness in hand. */
  let light = GRACE.most as number;
  /** The breastplate has not been struck yet tonight. */
  let guarded = true;
  let voices: [string, string, string][] = [];
  let voiceT = 0;

  /** What the hands are at, over whatever else the body would show. */
  const pose = () => (work ? 'hand' : null);
  let posed = false;

  const keep = () => host.keep(s);
  const c: Talker = {
    s, keep,
    get day() { return Math.floor(game.minutes / 1440); },
    get night() { return night(); },
    name: () => host.name(),
    go(step: Step) { 
      const was = chapterOf(s.step);
      s.step = step;
      host.sound.chime();
      keep();
      host.persist();
      const n = chapterOf(step);
      if (n > was) host.toast([`အခန်း ${n} — ${CHAPTERS[n - 1][0]}`, `Chapter ${n}: ${CHAPTERS[n - 1][1]}`], true);
    },
    chime: () => host.sound.chime(),
    toast: (t, good) => host.toast(t, good),
    pay: (n, what) => host.pay(n, what),
    gain, take, lesson, tally, finish,
  };
  const voice = (lines: [string, string, string][]) => { voices.push(...lines); };

  function gain(f: Find) {
    s.finds[f] = true;
    host.sound.chime();
    host.toast([`${FIND[f].name[0]} ရပြီ — ${FIND[f].use[0]}`, `${FIND[f].name[1]}. ${FIND[f].use[1]}`], true);
    keep();
    if (s.step === 'arms' && have(s.finds) >= ARMED) c.go('elder');
    host.persist();
  }
  function take(i: Item) {
    s.items[i] = true;
    host.sound.chime();
    host.toast([`${ITEM[i].name[0]} ရပြီ · ${have(s.items)}/4`, `${ITEM[i].name[1]} · ${have(s.items)} of 4`], true);
    keep();
    host.persist();
  }
  function lesson() {
    host.ring.start({
      title: ['လေးခွ သင်ခန်းစာ', 'Shooting mangoes'], how: ['အဝိုင်း ထပ်တဲ့အချိန် Space', 'Space as the rings meet'],
      gap: (i) => (i < 5 ? 1.5 - i * 0.12 : null), lead: 0.9, window: 0.18,
      onNote: (_, q) => { if (q > 0) host.sound.thud(0.4); },
      onEnd: (r) => { if (r.hits >= 3) gain('sling'); else if (!r.quit) host.toast([`${r.hits}/3 ထိတယ်။ ထပ်ကြိုးစားကြည့်`, `${r.hits} of 3. Have another go`], false); },
    });
  }
  function breathe() {
    host.ring.start({
      title: ['အာနာပါန', 'Breath by breath'], how: ['အဝိုင်း ထပ်တိုင်း ဖြည်းဖြည်း Space', 'Space, gently, as the rings meet'],
      gap: (i) => (i < 6 ? 2.1 : null), lead: 1.5, window: 0.2,
      onEnd: (r) => { if (r.hits >= 5) gain('wind'); else if (!r.quit) host.toast([`စိတ်ပျံ့သွားတယ် · ${r.hits}/5`, `Your mind wandered · ${r.hits} of 5`], false); },
    });
  }

  const inRing = () => place.rings(s).some((r) => Math.hypot(p.x - r.x, p.z - r.z) < r.r);
  /** Out of their reach: held already, just free, in a bus, or going too fast to be caught. */
  const safe = () => !!struggle || out || grace > 0 || fighter.clear || !host.free() || (!host.afoot() && speed > 3.2);
  const pack = createPack({
    host, bubbles, safe, s: () => s,
    rings: () => place.rings(s),
    hidden: () => unseen > 0,
    healed: (t) => healed.has(t.r.id),
    onHealed(t) {
      bubbles.say(() => ({ x: t.x, y: t.y + 1.9, z: t.z }), THANKS[Math.floor(Math.random() * THANKS.length)], 4);
      if (healed.has(t.r.id)) return;
      healed.add(t.r.id);
      s.healed.push(t.r.id);
      const [a, b] = tally(t.village as Cursed);
      const where: T2 = t.village === 'thazin' ? ['ရွာ', 'Village'] : ['မြို့', 'Town'];
      host.toast([`${t.r.name[0]} ပြန်ကောင်းပြီ · ${where[0]} ${a}/${b}`, `${t.r.name[1]} is back · ${where[1]} ${a} of ${b}`], true);
      host.sound.chime();
      keep();
      if (freed('thazin') && freed('mandalay')) c.go('muster'); else if (a === b) host.toast([`${where[0]} တစ်ခုလုံး လွတ်ပြီ`, `The whole ${where[1].toLowerCase()} is free`], true);
      host.persist();
    },
    onClaw(z) {
      work = null;
      const d = far(z.t) || 1;
      const x = (p.x - z.t.x) / d, y = (p.z - z.t.z) / d;
      const winded = breath.v <= 0.02;
      breath.v = Math.max(0, breath.v - FIGHT.claw);
      fighter.hurt(x, y, z.kind === 'heavy' ? 3.4 : 2.2);
      fx.jar(z.kind === 'heavy' ? 0.75 : 0.5, x, y);
      fx.strike(p.x - x * 0.2, p.y + 1.3, p.z - y * 0.2, { x, z: y, power: 1.6, y: 1.3 }, false);
      hud.struck();
      audio.play('curse.claw', null);
      audio.play('curse.hurt', null);
      // no breath left to stay on your feet with
      if (winded) { z.mode = 'hold'; z.c = 0; this.onHold(z); }
    },
    onLand(x, y, z, hard) {
      fx.land(x, y, z, hard);
      audio.play('curse.fall', { x, y, z }, { level: Math.min(1.3, 0.4 + hard * 0.16), rate: 0.9 + Math.random() * 0.2 });
      if (Math.hypot(x - p.x, z - p.z) < 4) fx.jar(0.14);
    },
    onHold(z) {
      work = null;
      fighter.stop();
      if (s.finds.armour && guarded) {
        guarded = false;
        grace = FIGHT.grace;
        z.mode = 'still';
        fighter.kick();
        audio.play('curse.hit', null);
        host.toast(['ဝါးချပ်ဝတ်က ကာပေးလိုက်တယ် · ဒီညအတွက် ကုန်ပြီ', 'The bamboo turned it aside. It will not do so again tonight'], true);
        return;
      }
      held = z;
      host.dismount();
      struggle = new Struggle(chapterOf(s.step));
      audio.play('curse.shriek', null);
    },
  });

  /** Seconds before the curse can burn again. */
  let scorched = 0;
  const duel = createDuel({
    host, pack, place, voice,
    crowd: () => host.folk.all.filter((t) => t.village === 'thazin' && healed.has(t.r.id)).slice(0, 13),
    // held fast there is no way out of the circle, so that one is forgiven
    clear: () => fighter.clear || !!struggle || scorched > 0,
    onBurn(over) {
      scorched = 2.5;
      breath.v = 0;
      breath.update(0, 0);
      work = null;
      fighter.hurt(Math.sin(p.heading), Math.cos(p.heading), 3.5);
      fx.jar(0.9);
      hud.struck();
      audio.play('curse.hurt', null);
      host.sound.thud(1);
      if (over) lose(); else host.toast(['ကျိန်စာ ထိသွားတယ်! အနီကွင်းထဲက ထွက်ပါ', 'The curse struck you! Get out of the red circles'], false);
    },
    onWon() {
      judged = true;
      for (const z of pack.list) pack.heal(z);
      host.say(judgement(c));
    },
  });

  // -------------------------------------------------------------------------
  // Fighting

  const fx = createFx(host.scene, (x, z, y) => world.surface(x, z, y));
  let panting = 0;
  /** How much of the fighting has been shown since the game was opened. */
  let taught = s.step === 'dusk' || s.step === 'lamps' || s.step === 'wake' ? 0 : 2;
  const fighter = createFighter({
    host,
    reach: () => kit(s).reach,
    marks: () => [
      ...(duel.open ? [{ at: duel.at, id: duel as unknown }] : []),
      ...pack.list.filter((z) => !z.t.indoors && z.mode !== 'down' && z.mode !== 'healing' && z.mode !== 'turning' && Math.abs(z.t.y - p.y) < 1.2).map((z) => ({ at: z.t, id: z as unknown })),
    ].sort((a, b) => far(a.at) - far(b.at)),
    breathe(n) {
      if (breath.use(n)) return true;
      host.toast(['အသက်ရှူမဝဘူး၊ ခဏရပ်', 'Out of breath. Stand still a moment'], false);
      return false;
    },
    hit: (m, l) => { if (m.id === duel) meetWitch(l); else meet(m.id as Turned, l); },
    dodged() {
      const close = pack.list.some((z) => !z.t.indoors && far(z.t) < 2.6 && (z.mode === 'lunge' || (z.mode === 'windup' && z.c > z.last - 0.22) || (z.mode === 'claw' && z.c > 0.26 && z.c < 0.62)))
        || duel.bolts.some((b) => b.g.visible && b.t < 0.4 && far(b.g.position) < 1.9);
      if (!close) return;
      slow = 0.75;
      counter = 1.8;
      hud.cry(['ရှောင်လွတ်ပြီ! ပြန်ရိုက်!', 'Slipped it! Hit back!']);
    },
    held: () => (struggle && held ? { v: struggle.v, ahead: far(held.t) } : null),
  });

  function impact(x: number, z: number, y: number, b: Blow, heavy: boolean) {
    fx.strike(x - b.x * 0.18, y + b.y, z - b.z * 0.18, b, heavy);
    fx.jar(heavy ? 0.6 : 0.3, b.x, b.z);
    stop = heavy ? 0.12 : 0.06;
    audio.play(heavy ? 'curse.crack' : 'curse.hit', { x, y: y + 1.2, z }, { rate: 0.92 + Math.random() * 0.16 });
  }
  /** The stick meets one of them. */
  function meet(z: Turned, l: Landed) {
    const extra = counter > 0 && l.move !== 'kick' ? 2 : 0;
    const b: Blow = { x: l.x, z: l.z, power: l.power + extra * 0.8, y: l.y, up: l.up };
    const { x, y, z: w } = { x: z.t.x, y: z.t.y, z: z.t.z };
    const felled = pack.strike(z, l.dmg * kit(s).force + extra, b);
    impact(x, w, y, b, felled || l.move === 'sweep');
    if (!felled) return;
    counter = 0;
    if (l.move !== 'kick' && bless(z, b)) return;
    const elder = z.t.r.id === 'phoe' && s.step === 'rescue' && !s.items.beads;
    pack.knock(z, elder ? FIGHT.downElder : kit(s).down, b);
    if (elder) host.toast(['ဦးဖိုးသာ လဲသွားပြီ။ အနားသွားပြီး ပုတီးကို ယူပါ (E)', 'U Phoe Thar is down. Go to him and take the beads (E)'], true);
  }
  function meetWitch(l: Landed) {
    if (!duel.strike({ x: l.x, z: l.z, power: l.power, y: l.y })) return;
    impact(duel.at.x, duel.at.z, p.y, { x: l.x, z: l.z, power: l.power, y: l.y }, true);
  }
  const canFight = () => night() && host.afoot() && !host.reading() && !out;
  /** The key goes down, and comes up again: tapped it strikes, held it winds up. */
  function strike() {
    if (struggle) { struggle.press(); return; }
    if (!canFight()) return;
    work = null;
    unseen = 0;
    fighter.press();
  }
  function letFly() { if (canFight() && !struggle) fighter.release(); else fighter.drop(); }
  const tap = () => { strike(); letFly(); };
  function slip() { if (canFight() && !struggle) { work = null; fighter.slip(); } }
  /** Those this far either side of straight ahead, nearest first. */
  function inReach(arc: number, reach: number) {
    return pack.list.filter((z) => {
      if (z.t.indoors || z.mode === 'down' || z.mode === 'healing' || far(z.t) > reach || Math.abs(z.t.y - p.y) > 1.2) return false;
      const a = Math.atan2(-(z.t.x - p.x), -(z.t.z - p.z)) - p.heading;
      return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < arc;
    }).sort((a, b) => far(a.t) - far(b.t));
  }
  /** The Sayadaw's light in the blow: whoever it lands on is given back. */
  function bless(z: Turned, b: Blow) {
    if (chapterOf(s.step) < 4 || light < 1) return false;
    if (z.t.village === 'mandalay' && !all(s.jars, JARS)) {
      host.toast(['ရေအိုးတွေ မခွဲသေးသမျှ သူတို့ ပြန်မကောင်းနိုင်ဘူး', 'The jars still hold them. Break those first'], false);
      return false;
    }
    light -= 1;
    pack.heal(z, { ...b, power: b.power * 0.6 });
    place.burst(z.t, 3.2, '#ffd45e');
    audio.play('bell.small', { x: z.t.x, y: z.t.y + 1.4, z: z.t.z });
    return true;
  }

  const ready = (f: 'sling' | 'net' | 'flare') => !!s.finds[f] && wait[f] <= 0 && night() && host.afoot() && !host.reading() && !out && !struggle;
  const awake = (reach: number, arc: number) => inReach(arc, reach).filter((z) => z.mode !== 'turning');
  function sling() {
    if (!ready('sling')) return;
    const z = awake(TOOLS.sling.reach, 0.9)[0];
    if (!z) { host.toast(['ချိန်စရာ မရှိဘူး', 'Nobody ahead to aim at'], false); return; }
    wait.sling = TOOLS.sling.wait;
    p.heading = Math.atan2(-(z.t.x - p.x), -(z.t.z - p.z));
    audio.play('curse.whoosh', null, { rate: 1.5 });
    const d = far(z.t) || 1;
    const b: Blow = { x: (z.t.x - p.x) / d, z: (z.t.z - p.z) / d, power: 4, y: 1.6, up: 0.05 };
    impact(z.t.x, z.t.z, z.t.y, b, false);
    pack.knock(z, TOOLS.sling.down, b);
  }
  function net() {
    if (!ready('net')) return;
    const list = awake(TOOLS.net.reach, 1.1);
    if (!list.length) { host.toast(['ရှေ့မှာ ဘယ်သူမှ မရှိဘူး', 'Nobody in front of you'], false); return; }
    wait.net = TOOLS.net.wait;
    place.burst({ x: p.x - Math.sin(p.heading) * 3, z: p.z - Math.cos(p.heading) * 3 }, 3, '#d8d2bc');
    host.sound.thud(0.6);
    for (const z of list) pack.knock(z, TOOLS.net.down);
  }
  function flare() {
    if (!ready('flare')) return;
    wait.flare = TOOLS.flare.wait;
    place.burst(p, TOOLS.flare.reach, '#ff8a2a');
    audio.play('curse.fire', null);
    fx.jar(0.8);
    for (const z of awake(TOOLS.flare.reach, 4)) {
      const d = far(z.t) || 1;
      pack.knock(z, TOOLS.flare.down, { x: (z.t.x - p.x) / d, z: (z.t.z - p.z) / d, power: 7 - d * 0.4, y: 1.1, up: 0.45 });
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
      duel.stop();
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
      duel.stop();
      judged = false;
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
      if (n < DOLLS) host.toast([`ကောက်ရိုးရုပ် ${n}/${DOLLS} · အသံကြားပြီး သူတို့ လာနေပြီ`, `${n} of ${DOLLS} burned. They heard it, and they are coming`], false);
      if (n === DOLLS) gain('flare');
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
        host.toast(['ရေအိုးတွေ ကွဲပြီ · မြို့က လူတွေကို ပြန်ခေါ်လို့ ရပြီ', 'The jars are broken. The people of the town can be brought back now'], true);
        host.sound.chime();
      }
      keep();
      host.persist();
    });
  }
  function cutBamboo() {
    const q = place.bambooAt(s);
    if (!q) return;
    doing(['ဝါး ခုတ်နေတယ်', 'Cutting bamboo'], q.at, 2.6, () => {
      s.bamboo |= 1 << q.i;
      host.sound.thud(0.4);
      const n = count(s.bamboo);
      host.toast(n === BAMBOO ? ['ဝါး စုံပြီ · ကိုထွန်းလင်းဆီ ယူသွားပါ', 'That is enough bamboo. Take it to Ko Tun Lin'] : [`ဝါး ${n}/${BAMBOO} စည်း`, `${n} of ${BAMBOO} bundles`], true);
      keep();
    });
  }
  const search = (at: THREE.Vector3, f: Find) => doing(['ရှာနေတယ်', 'Searching'], at, 2.4, () => gain(f));

  function face() {
    host.say(facingHer(() => { judged = false; duel.start(); }));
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

  /** This can be searched for just now. */
  const hunting = (f: Find) => !night() && chapterOf(s.step) >= 2 && !s.end && !s.finds[f];
  const nearRing = () => {
    const r = place.rings(s).filter((q) => far(q) < q.r + 6).sort((a, b) => far(a) - far(b))[0];
    return r ? over(r) : far(GREEN) < 14 ? over(GREEN) : null;
  };
  const things: MoodThing[] = [
    thing('curse-well', 1.1, () => over(WELL_AT), 0.8, 'ရေတွင်း · The well', () => {
      if (s.step === 'well') return [act('ရေဆွဲတင်ကြည့်', 'Draw some water', () => host.walkTo('ရေတွင်း / The well', WELL_AT, 2, () => host.say(drawWell(c))))];
      return [];
    }),
    thing('curse-lamp', 0.9, () => (night() ? place.lampAt(s)?.at ?? null : null), 0, 'ဆီမီးတန်း · Oil lamps', () => [act('ဆီမီး ထွန်း', 'Light the lamps', lightLamp)]),
    thing('curse-ring', 3.2, nearRing, 1.4, 'မီးဝိုင်း · The ring of lamps', () => {
      const out: Act[] = [];
      if (!night() && far(GREEN) < 14 && chapterOf(s.step) >= 2 && !s.end && !s.finds.wind) out.push(act('တရားထိုင်', 'Sit in meditation', breathe));
      if (night()) { if (inRing()) out.push(act('မိုးလင်းအထိ နားမယ်', 'Rest until dawn', () => host.pass(until(game.minutes, DAWN + 0.1)))); } else if (!s.end && past('wake', 'aye', 'phoe', 'well', 'morning', 'elder', 'muster')) out.push(act('နေဝင်အထိ စောင့်မယ်', 'Wait until dark', () => host.pass(until(game.minutes, DUSK - 0.1))));
      return out;
    }),
    thing('curse-hut', 2.4, () => place.hut, 1, 'မီးလောင်အိမ် · The burnt house', () => {
      if (s.step === 'hut') return [act('ရှာကြည့်', 'Search the ashes', () => host.walkTo('မီးလောင်အိမ် / The burnt house', place.hut, 3.4, () => host.say(searchHut(c))))];
      if (s.step === 'rescue' && have(s.items) === 4) return [act('ချည်နီကို ဖြေပေးမယ်', 'Loose the red thread', () => host.walkTo('ဆရာတော် / The Sayadaw', place.monkAt(s) ?? place.hut, 1.8, () => host.say(release(c))))];
      if (s.step === 'final' && !duel.on && !judged && night()) return [act('တစ်ရွာလုံးနဲ့ ရင်ဆိုင်', 'Face her, together', face, haunting(hour()), 'ည ၈ နာရီမှ သူ လာမယ် · She comes after eight')];
      return [];
    }),
    thing('curse-staff', 0.8, () => (hunting('staff') ? place.staffAt : null), 0.6, 'လှေသမားတွေရဲ့ ပစ္စည်းပုံ · The boatmen’s things', () => [act('ရှာကြည့်', 'Search', () => search(place.staffAt, 'staff'))]),
    thing('curse-net', 0.9, () => (hunting('net') ? place.netAt : null), 0.8, 'လှန်းထားတဲ့ ပိုက်ကွန် · A net hung to dry', () => [act('ယူမယ်', 'Take it down', () => search(place.netAt, 'net'))]),
    thing('curse-bamboo', 0.7, () => (hunting('armour') ? place.bambooAt(s)?.at ?? null : null), 1, 'ဝါးရုံ · Bamboo', () => [act('ဝါး ခုတ်', 'Cut a bundle', cutBamboo)]),
    thing('curse-monk', 0.7, () => { const q = place.monkAt(s); return q && chapterOf(s.step) >= 4 && far(q) < 60 ? q : null; }, 1.1, 'ဆရာတော် ဦးဝိမလ · Sayadaw U Vimala', () => [act('ဦးတင်ပြီး စကားလျှောက်', 'Pay respects and talk', () => host.walkTo('ဆရာတော် / The Sayadaw', place.monkAt(s)!, 1.8, () => host.say(sayadaw(c))))]),
    thing('curse-doll', 0.7, () => (night() ? place.dollAt(s)?.at ?? null : null), 1.4, 'ကောက်ရိုးရုပ် · Straw figure', () => (chapterOf(s.step) < 2 || s.end ? [] : [act('မီးရှို့', 'Burn it', burnDoll)])),
    thing('curse-jar', 0.8, () => place.jarAt(s)?.at ?? null, 0.6, 'သဇင်ရေမန္တန် · Thazin blessed water', () => {
      if (s.step === 'heal') return [act('ရိုက်ခွဲ', 'Break it', breakJar, night(), 'ညမှ တံဆိပ်ပေါ်မယ် · Her seal only shows at night')];
      return [];
    }),
    thing('curse-elder', 0.9, () => { const z = pack.find('phoe'); return z && z.mode === 'down' && !z.t.indoors ? new THREE.Vector3(z.t.x, z.t.y, z.t.z) : null; }, 0.4, 'ဦးဖိုးသာ · U Phoe Thar',
      () => (s.step === 'rescue' && !s.items.beads ? [act('ပုတီးကို ယူ', 'Take the beads', () => host.say(listen(c)))] : [])),
    thing('curse-daughter', 0.6, () => (thet.root.visible ? thetPos : null), 1.2, 'မသက်ထား · Ma Thet Htar', () => [act('စကားပြော', 'Talk', () => host.walkTo('မသက်ထား / Ma Thet Htar', thetPos, 1.6, () => host.say(daughter(c))))]),
    // those the rest of the game does not know
    ...host.folk.all.filter((t) => VILLAGERS.includes(t.r) || TOWNSPEOPLE.includes(t.r)).map((t) => thing(`crew-${t.r.id}`, 0.6, () => (t.avatar?.root.visible && !host.folk.puppet(t) ? new THREE.Vector3(t.x, t.y, t.z) : null), 1.2, `${t.r.name[0]} · ${t.r.name[1]}`,
      () => [act('စကားပြော', 'Talk', () => host.walkTo(`${t.r.name[0]} / To ${t.r.name[1]}`, t, 1.7, () => {
        const [my, en] = greeting(c, t.r.id) ?? t.r.hello;
        host.folk.talking = t;
        host.say({ who: `${t.r.name[0]} · ${t.r.name[1]} · ${t.r.role[1]}`, my: `“${my}”`, en: `“${en}”`, choices: [{ my: 'သွားတော့မယ်နော်။', en: 'Goodbye.', pick: () => { host.folk.talking = null; return null; } }] });
      }))])),
  ];

  const hud = createHud({ strike: tap, slip, drink, sling, net, flare, press: () => struggle?.press() });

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
      case 'arms': case 'rescue': {
        const f = following(s, dark);
        if (!f) return s.step === 'rescue' && have(s.items) === 4 ? place.hut : GREEN;
        if (f === 'staff') return place.staffAt;
        if (f === 'net') return place.netAt;
        if (f === 'armour') return count(s.bamboo) < BAMBOO ? place.bambooAt(s)?.at ?? null : of('tun') ?? null;
        if (f === 'flare') return place.dollAt(s)?.at ?? null;
        if (f === 'wind') return GREEN;
        if (f === 'lotus') return thetPos;
        if (f === 'beads') { const z = dark ? pack.find('phoe') : null; return z ? (z.t.indoors ? null : { x: z.t.x, z: z.t.z }) : GREEN; }
        return of({ sling: 'kyaw', sandals: 'nu', turmeric: 'nu', thread: 'aye' }[f]) ?? null;
      }
      case 'elder': case 'muster': return of('phoe') ?? null;
      case 'heal': {
        const place0: Cursed = freed('thazin') ? 'mandalay' : 'thazin';
        if (!dark) return place0 === 'thazin' ? GREEN : place.town[0];
        if (place0 === 'mandalay' && !all(s.jars, JARS)) return place.jarAt(s)?.at ?? null;
        const z = pack.list.filter((q) => q.t.village === place0 && !q.t.indoors && q.mode !== 'healing').sort((a, b) => far(a.t) - far(b.t))[0];
        return z ? { x: z.t.x, z: z.t.z } : place0 === 'thazin' ? GREEN : place.town[0];
      }
      case 'final': return place.hut;
      default: return null;
    }
  }

  /** The elder walks where the player can meet him while his words are wanted. */
  let elderT = 0;
  function bringElder(dt: number) {
    if (s.step !== 'rescue' || s.items.beads || here() !== 'thazin' || (elderT -= dt) > 0) return;
    elderT = 6;
    const z = pack.find('phoe');
    if (z && (z.t.indoors || far(z.t) > 60)) pack.bring(z, 28, 50);
  }

  function dawn() {
    s.nights++;
    guarded = true;
    duel.stop();
    if (s.step === 'lamps') s.step = 'dusk';
    keep();
  }

  function update(dt: number, time: number) {
    if (!begun) {
      begun = true;
      if (s.falls >= FALLS && !s.end) { failed(); return; }
      if (s.step === 'wake') host.say(waking(c));
      if (freed('thazin') && freed('mandalay') && s.step === 'heal') c.go('muster');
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
    if (!dark && wasNight) { work = null; unseen = 0; if (struggle) letGo(); }
    wasNight = dark;

    if (reading || !dark) fighter.drop();
    const frozen = reading || out || !host.free();
    if (!frozen) bringElder(dt);
    // time hangs for an instant on a blow, and runs slow after a close escape
    stop = Math.max(0, stop - dt);
    slow = Math.max(0, slow - dt);
    counter = Math.max(0, counter - dt);
    const pulse = dt * (stop > 0 ? 0.06 : slow > 0 ? 0.32 : 1);
    if (held) {
      // chest to chest
      const d = far(held.t) || 1, k = (0.6 - d) * Math.min(1, dt * 10);
      held.t.x += (held.t.x - p.x) / d * k;
      held.t.z += (held.t.z - p.z) / d * k;
    }
    pack.update(pulse, dark, frozen, speed);
    if (!frozen) {
      const near = pack.nearest() ?? (duel.on ? duel.at : null);
      // the first of them teaches the keys, and time waits for the first dodge
      if (dark && near && !out && taught < 2) {
        if (taught === 0 && far(near) < 9) { taught = 1; host.toast(['Space ရိုက် · Space ဖိထားပြီး လွှတ်ရင် အားစုရိုက် · F ရှောင်', 'Space strikes. Hold it and let go for a heavy blow. F dodges'], true); }
        if (pack.list.some((z) => !z.t.indoors && z.mode === 'windup' && z.c > z.last * 0.45 && far(z.t) < 2.8)) { taught = 2; slow = 1.1; hud.cry(['အခု F နှိပ်ပြီး ရှောင်!', 'Press F now to dodge!']); }
      }
      fighter.update(slow > 0 && stop <= 0 ? dt * 0.7 : pulse, dark && host.afoot() && !work, near, speed);
      if (fighter.swinging) fx.trail(place.stick.a(), place.stick.b(), chapterOf(s.step) >= 4 && light >= 1 ? 1 : 0);
    }
    fx.update(stop > 0 ? dt * 0.2 : dt);

    if (!reading) {
      grace = Math.max(0, grace - dt);
      scorched = Math.max(0, scorched - dt);
      unseen = Math.max(0, unseen - dt);
      for (const k of ['sling', 'net', 'flare'] as const) wait[k] = Math.max(0, wait[k] - dt);
      light = Math.min(GRACE.most, light + dt / GRACE.wait * (inRing() || duel.on ? 2.2 : 1));
      if (dark && host.afoot()) {
        // nobody catches their breath in the middle of a fight
        panting = fighter.busy ? 1.1 : Math.max(0, panting - dt);
        breath.update(dt, speed, kit(s).rest * (panting > 0 ? 0.2 : 1), kit(s).tire);
      } else if (!dark) breath.v = 1;
      if (struggle && held) {
        p.heading = Math.atan2(-(held.t.x - p.x), -(held.t.z - p.z));
        const r = struggle.update(dt);
        hud.fight(struggle.v);
        if (r === 'free') {
          const z = held;
          letGo();
          z.mode = 'still';
          grace = FIGHT.grace;
          fighter.kick();
        } else if (r === 'lost') lose();
      }
      if (work) {
        work.t += dt;
        if (speed > 0.6 && work.t > 0.35 || far(work.at) > 3.2 || struggle || out) work = null;
        else if (work.t >= work.need) { const { done } = work; work = null; done(); }
      }
      hud.work(work && work.t / work.need, work ? `${work.name[0]} · ${work.name[1]}` : '');
    }

    // the last night: they are waiting for the player
    const met = s.step === 'final' && dark && far(place.hut) < 70;
    if (met && !out && haunting(hour())) duel.gather(); else if (!duel.on && !judged && pack.allies.size && !met) duel.scatter();
    if (duel.on && (far(place.hut) > 34 || !haunting(hour()))) { duel.stop(); host.toast(['သူမ ပျောက်သွားတယ်။ ပြန်လာခဲ့', 'She is gone. Come back and face her again'], false); }
    place.haunt(met && (haunting(hour()) || judged) && !out ? (duel.on || judged ? duel.at : { x: place.hut.x, z: place.hut.z + 0.3 }) : null, judged ? 0 : 0.3);
    duel.update(pulse, time, frozen || judged);
    // walking away from her last words does not end it
    if (judged && !reading && !out && !s.end) host.say(judgement(c));
    const d = duel.state;
    hud.foe(duel.on ? { name: `မြမှိုင်း · The witch   ${d.round + 1}/${d.rounds}`, left: d.left, line: duel.open ? 'သူမ အားနည်းနေတယ် — အနားကပ်ပြီး ရိုက်! · She is weak. Get close and strike!'
      : `ပြန်ပါသွားတဲ့ ရွာသားတွေကို ကယ်ပါ (${pack.list.length}) · အနီကွင်းကို ရှောင် · Save those she took, and stay out of the red circles   ♥ ${d.bear - d.burns}` } : null);

    // done with it: the hands come down again
    if (pose()) posed = true; else if (posed) { posed = false; me.work = 'none'; }

    // the heart beats faster the nearer they are
    const near = dark && !frozen ? pack.danger() : Infinity;
    calm += ((near < 14 ? 1 - near / 14 : 0) - calm) * Math.min(1, dt * 3);
    heart -= dt;
    if (near < 14 && heart <= 0) { heart = 0.45 + near * 0.05; audio.play('curse.heart', null, { level: 0.4 + calm }); }

    const gloom = !dark ? 0 : freed(here()) && !met ? 0.25 : 1;
    sky.gloom += (gloom - sky.gloom) * Math.min(1, dt * 0.6);
    thet.root.visible = !dark && far(thetPos) < 70;
    if (thet.root.visible) thet.update(dt, 0, 0, false);
    place.update(dt, time, s, dark, dark && s.torch && host.free(), dark && chapterOf(s.step) >= 4 && !s.end ? light : 0);
    bubbles.update(dt, host.camera);

    if (voices.length) {
      if (voiceT === 0) host.ui.subtitle({ who: voices[0][0], my: voices[0][1], en: voices[0][2] });
      voiceT += dt;
      if (voiceT > 6) { voices.shift(); voiceT = 0; if (!voices.length) host.ui.subtitle(null); }
    }
    hud.show({ falls: s.falls, breath: breath.v, spent: breath.spent, night: (gloom === 1) && !reading && !out, toddy: s.toddy, hidden: unseen, fear: calm, over: !!s.end || hud.paged,
      chapter: CHAPTERS[chapterOf(s.step) - 1], n: chapterOf(s.step), light: chapterOf(s.step) >= 4 ? light : null,
      tools: { sling: s.finds.sling ? wait.sling : null, net: s.finds.net ? wait.net : null, flare: s.finds.flare ? wait.flare : null } });
  }

  return {
    things, update,
    next() { const [my, en] = goal(c, night()); return s.end ? null : { my, en, at: target() }; },
    talk: (who) => talk(c, who.r.id),
    greet: (who) => greeting(c, who.r.id),
    before: (id) => id.startsWith('curse-') && id !== 'curse-ring' && id !== 'curse-monk',
    journal: () => {
      if (s.end) return [{ title: ENDINGS[s.end].title, text: ENDINGS[s.end].text, main: true }];
      const [my, en] = goal(c, night());
      return [
        { title: ['ကျိန်စာသင့်ရွာ', 'The Cursed Village'], text: [my, en], main: true },
        { title: [`မီးအိမ် ${FALLS - s.falls}/${FALLS}`, `Chances ${FALLS - s.falls}/${FALLS}`], text: ['သူတို့ ဖမ်းမိတိုင်း တစ်လုံး ငြိမ်းမယ်။ ငါးလုံးလုံး ငြိမ်းရင် အစကနေ ပြန်စရမယ်', 'One goes out each time they catch you. When all five are out, it begins again'] },
        ...wanted(s).map((id) => ({
          title: about(id).name, text: about(id).how, tracked: following(s, night()) === id,
          track: () => { s.follow = id; keep(); host.toast(about(id).name, true); },
        })),
      ];
    },
    bag: () => [
      ...(s.torch ? [{ id: 'torch', n: '1', my: 'မီးတုတ်', en: 'Torch: it burns through the night' }] : []),
      ...(s.toddy ? [{ id: 'toddy', n: `${s.toddy}/${TODDY_MOST}`, my: 'ထန်းရည်', en: 'Toddy: press C at night and they cannot smell you' }] : []),
      ...(Object.keys(s.finds) as Find[]).map((f) => ({ id: f, n: '✓', my: FIND[f].name[0], en: `${FIND[f].name[1]}: ${FIND[f].use[1]}` })),
      ...(s.step === 'rescue' ? (Object.keys(s.items) as Item[]).map((i) => ({ id: i, n: '1', my: ITEM[i].name[0], en: ITEM[i].name[1] })) : []),
      ...(count(s.bamboo) && !s.finds.armour ? [{ id: 'bamboo', n: `${count(s.bamboo)}/${BAMBOO}`, my: 'ဝါး', en: 'Bamboo for Ko Tun Lin' }] : []),
    ],
    dots: () => (s.end ? [] : [...pack.list.filter((z) => chapterOf(s.step) === 4 && !z.t.indoors).map((z) => ({ x: z.t.x, z: z.t.z, color: '#ff5a48' })), ...place.rings(s).map((r) => ({ x: r.x, z: r.z, color: '#ffb24a' }))]),
    key(code) {
      if (out || hud.paged) return true;
      if (struggle) { if (code === 'Space' || code === 'KeyE') struggle.press(); return code !== 'Escape'; }
      if (code === 'Space' && night() && host.afoot()) { strike(); return true; }
      const tool = ({ KeyC: drink, KeyR: sling, KeyQ: net, KeyX: flare } as Record<string, (() => void) | undefined>)[code];
      if (code === 'KeyF' && canFight()) { slip(); return true; }
      if (tool && night() && host.afoot()) { tool(); return true; }
      return false;
    },
    keyUp(code) { if (code === 'Space') letFly(); },
    click() {
      if (struggle) { struggle.press(); return true; }
      if (!canFight()) return false;
      tap();
      return true;
    },
    view: (c) => fx.view(c),
    get locked() { return !!struggle || out || hud.paged; },
    get pose() { return pose(); },
    get pace() { return (night() ? fighter.pace : 1) * (breath.spent && night() ? 0.62 : 1) * kit(s).pace; },
    get sway() { return unseen > 0 ? Math.sin(unseen * 1.3) * 0.035 : 0; },
    get alarm() { return night() && (!freed(here()) || duel.on || s.step === 'final' && far(place.hut) < 70); },
    debug: { s, pack, place, breath, get held() { return held; }, get work() { return work; }, duel, healed, tally, wait, sling, net, flare, get light() { return light; }, get struggle() { return struggle; }, lose, strike: tap, fighter, fx, slip, drink, target, hud },
  };
}
