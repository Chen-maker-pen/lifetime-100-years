import { PLAYER_LOOK } from '../thazin/looks';
import * as THREE from 'three';
import { audio, type Engine } from '../audio';
import { voices } from '../audio/voices';
import type { Ride } from '../drive';
import type { Game } from '../game';
import { Bubbles } from '../living/journal';
import type { T2 } from '../living/missions';
import type { MoodHost, MoodRun, MoodThing, Shooter } from '../mood/types';
import type { TalkChoice, TalkLine } from '../open/people';
import { FRIENDS } from '../race/friends';
import type { Avatar } from '../thazin/avatar';
import { toFarm, VILLAGE } from '../trip/layout';
import { BASES, createArena, GROUND, TEAMS, ZONE, type TeamId } from './arena';
import { CAMP, createCamp, FRONT } from './camp';
import { findHug, type Hug } from './cover';
import { createExtras, GIFTS, GRIP, type Zip } from './extras';
import { createMess, HELD, hold, makeGun, MUZZLE, type GunKind } from './gear';
import { createPaintHud, MY, type Row } from './hud';
import { CAR_STANDS, createMatch, EXTRA, GUNS, LENGTH, type Player } from './match';
import { LEVELS, levelOf, type Level } from './levels';
import { createPaintMap } from './map';
import { CRIES, cryOf, MATE_IDS, MATES, nameOf, OWN, type Cry, type MateId } from './people';
import { EACH, fresh, type PaintState } from './state';

// "One hit, you’re out" (မှင်ရည်သေနတ်): a friendly match with paint guns in the
// business quarter. The ground is in arena.ts, the players in match.ts, the
// guns in gear.ts and the screen in hud.ts. This file runs the afternoon:
// picking sides, the start, the player's own hands, and the end.

/** A new game in this mood: in front of the awning, where they are handing out guns. */
export function beginPaint(game: Game) {
  game.player.pose = { ...game.player.pose, ...toFarm(FRONT.x, FRONT.z), y: -VILLAGE.y, heading: FRONT.h + Math.PI };
}

/** Seconds before U Sein Win narrows it down, and before he gives the sniper gun's roof away. */
const HINT = 15, TOLD = 42;
/** Seconds allowed outside the ropes. */
const STRAY = 7;
/** A small orange arrow pointing down, the same size however far off. */
let arrow: THREE.SpriteMaterial | null = null;
const MARK = () => (arrow ??= (() => {
  const el = document.createElement('canvas');
  el.width = el.height = 64;
  const c = el.getContext('2d')!;
  c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = '#1a0d04'; c.fillStyle = TEAMS.gold.color;
  c.beginPath(); c.moveTo(10, 14); c.lineTo(54, 14); c.lineTo(32, 54); c.closePath(); c.stroke(); c.fill();
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false, toneMapped: false });
})());
const SEIN = FRIENDS.sein.name.join(' · ');
const YOU: T2 = ['ကိုယ်တိုင်', 'You'];

/** A match of somebody else's making: who plays, and what comes of it. The awning is theirs until it is over. */
export interface Special {
  level: Level; teams: Record<TeamId, MateId[]>;
  title: T2; sub: string;
  /** In place of the page with the score; the ground is still as the match left it. */
  over(r: { won: TeamId | null; got: number; out: boolean; joined: boolean; painted: MateId[] }): void;
  /** Left before the end. */
  left(): void;
}
export interface PaintGuest {
  /** Whether the everyday matches are to be had. */
  open(): boolean;
  /** What U Sein Win talks about until they are. */
  hail(): void;
}
export type PaintRun = MoodRun & { play(x: Special): void; home(then: () => void): void; readonly on: boolean; bodyOf(id: MateId): Avatar; shout(at: () => THREE.Vector3, line: T2, seconds: number, who: string): void };

interface Game1 {
  special: Special | null;
  phase: 'line' | 'run' | 'done' | 'page';
  t: number; level: Level; extra: boolean; tick: number;
  teams: Record<TeamId, MateId[]>;
  stray: number; hint: number; outFor: number; watch: number; fast: boolean; won: TeamId | null; toldLast: boolean; toldYours: boolean;
}

export function createPaint(host: MoodHost, guest?: PaintGuest): PaintRun {
  const { p, world, drive, game, camera, scene, me } = host;
  const s = host.load<PaintState>(fresh);
  const arena = createArena(host);
  const extras = createExtras(host, arena);
  const map = createPaintMap(arena, () => extras.zips);
  const mess = createMess(scene);
  const bubbles = new Bubbles();
  let m: Game1 | null = null;
  let moving = false;
  const keep = () => host.keep(s);
  const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  const hud = createPaintHud({ quit: () => leave(), next: () => { if (m) m.watch++; }, faster: () => { if (m) m.fast = !m.fast; }, chart: () => map.grow(!map.big) });
  const label = (c: Player): T2 => (c === match.you ? [host.name() || YOU[0], 'You'] : MATES[c.id as MateId].name);

  // ----- What happens out there
  const match = createMatch(host, arena, mess, {
    out(who, by, how) {
      const w = { name: label(who)[0], team: who.team };
      hud.feed(by && { name: label(by)[0], team: by.team }, w, how === 'sniper' ? '🎯' : how === 'bomb' ? '🎈' : how === 'edge' ? '🚷' : '💦');
      audio.play('bell.small', null, { level: 0.5 });
      if (by === match.you) streak();
      if (who === match.you) wasOut(by); else {
        cry(who, 'out');
        if (by && by !== match.you && Math.random() < 0.6) setTimeout(() => { if (m && !by.out) cry(by, 'got'); }, 900);
      }
      const left = match.alive(who.team);
      if (left.length === 1 && m && !m.toldLast && left[0] !== match.you && match.alive(who.team === 'blue' ? 'gold' : 'blue').length > 1) { m.toldLast = true; setTimeout(() => { if (m && !left[0].out) cry(left[0], 'last'); }, 1700); }
    },
    whizz() { audio.play('paint.whizz', null, { rate: 0.9 + Math.random() * 0.2 }); },
    touched() { hud.hit(); audio.play('bell.small', null, { level: 0.35, rate: 1.7 }); },
    shot() {},
    shielded() { hud.mess(TEAMS.gold.paint); hud.big('🛡 ကာလိုက်ပြီ!', 'Your shield took it', 'small title'); audio.play('bell.small', null, { level: 0.8, rate: 0.7 }); },
    burst() {},
    soaked(ride, left) {
      if (left <= 0) {
        if (drive.riding === ride) { drive.dismount(); hud.note(['ကားမှန် မှင်ဖုံးသွားပြီ! ဆင်းပြီး ပုန်းပါ', 'The windows are covered in paint! Get out and hide']); noteFor = 4; }
      } else { hud.note([`ကား မှင်စိုပြီ — နောက် ${MY(left)} ချက်ဆို ဆင်းရမယ်`, `The car can take ${left} more`]); noteFor = 2.5; }
    },
    sniper(who) {
      if (who === match.you) return;
      if (who) hud.shout(label(who), TEAMS[who.team].color, ['စနိုက်ပါ ငါ့လက်ထဲ ရောက်ပြီ!', 'I’ve got the sniper!']);
    },
    spotted(who) { if (Math.random() < 0.25 && who.team === 'blue') cry(who, 'seen'); },
    rode(who) { cry(who, 'ride'); },
    says(who, what) { own(who, what); },
  });
  const camp = createCamp(host, match.bodyOf);

  let quiet = 0;
  /** Something only they would say. */
  function own(who: Player, what: 'stop' | 'deal' | 'nodeal' | 'sold') {
    const list = OWN[who.id as MateId]?.[what];
    if (!list) return;
    if (what === 'stop' && (quiet > 0 || Math.hypot(who.x - p.x, who.z - p.z) > 55)) return;
    quiet = 2.6;
    const line = pick(list);
    if (Math.hypot(who.x - p.x, who.z - p.z) < 28) bubbles.say(() => new THREE.Vector3(who.x, who.y + 2.05, who.z), line, 3.4, nameOf(who.id as MateId)); else hud.shout(label(who), TEAMS[who.team].color, line);
  }
  function cry(who: Player, what: Cry) {
    if (who === match.you || (quiet > 0 && what !== 'out' && what !== 'last')) return;
    quiet = 2.2;
    if (what === 'out' && 'deal' in who && Number(who.deal) > 0) { own(who, 'nodeal'); return; }
    const line = pick(cryOf(who.id as MateId, what, !!m?.special && (who.id !== 'bobo' || Math.random() < 0.5))), near = Math.hypot(who.x - p.x, who.y - p.y, who.z - p.z) < 26;
    if (near) bubbles.say(() => new THREE.Vector3(who.x, who.y + 2.05, who.z), line, 2.6, nameOf(who.id as MateId));
    // one's own team talks by radio
    else if (who.team === 'blue' || what === 'out') hud.shout(label(who), TEAMS[who.team].color, line);
  }

  // ----- Vehicles of the match
  const bring = () => (['blue', 'gold'] as const).flatMap((t) => {
    const b = BASES[t], word = TEAMS[t].name;
    const moto = drive.give({ id: `paint-moto-${t}`, kind: 'moto', color: TEAMS[t].cloth, name: [`${word[0]} ဆိုင်ကယ်`, `${word[1]} motorbike`], at: b.moto });
    const car = drive.give({ id: `paint-car-${t}`, kind: 'car', style: 'hatch', color: TEAMS[t].cloth, name: [`${word[0]} ကား`, `${word[1]} car`], at: b.car });
    return [[moto, b.moto], [car, b.car]] as const;
  });
  function park(): Ride[] { return bring().map(([r, at]) => { drive.move(r, at.x, at.z, at.h); return r; }); }

  // ----- Choosing sides
  const says = (my: string, en: string, choices: TalkChoice[]): TalkLine => ({ who: SEIN, my: `“${my}”`, en: `“${en}”`, choices });
  const bye: TalkChoice = { my: 'ခဏနေဦး', en: 'Not just yet', pick: () => null };
  function hail() {
    camp.speak('sein', 6);
    const rules: TalkChoice = { my: 'စည်းကမ်း ပြောပြပါဦး', en: 'Tell me the rules', pick: () => says(
      'မှင်တစ်ချက် ထိရင် ထွက်ရမယ်။ ကြိုးတန်းပြင် ထွက်ရင်လည်း ထွက်ရမယ်။ ငါးမိနစ်ကုန်လို့ လူပိုကျန်တဲ့အဖွဲ့ နိုင်တယ်။',
      'One splash and you’re out. Leave the ropes and you’re out. After five minutes, whoever has more people standing wins.',
      [{ my: 'နောက်ထပ်', en: 'Go on', pick: () => says(
        'အဆောက်အုံတွေရဲ့ အပြင်လှေကားက အမိုးပေါ်အထိ တက်လို့ရတယ်။ အမိုးတစ်ခုပေါ်မှာ စနိုက်ပါတစ်လက် ဝှက်ထားတယ်။ ဆိုင်ကယ်နဲ့ ကားလည်း ယူမောင်းလို့ရတယ်၊ ကားကတော့ မှင်ငါးချက်ပဲ ခံတယ်။',
        `The outside stairs go all the way up to the roofs, and there’s a sniper hidden on one of them. Take the motorbikes and the cars if you like. A car only stands ${CAR_STANDS} splashes, mind.`,
        [choose, ...straight(), bye]) }]) };
    host.say(says('ကဲ… ဘယ်အဆင့် ကစားမလဲ။ အဆင့် ၁ က အလွယ်ဆုံး၊ ၁၀ က အခက်ဆုံး။', 'Well then, which level? One is the gentlest, ten the hardest.', [...straight(), choose, rules, bye]));
  }
  /** The level to suggest: the one after the last that was won, or that one again. */
  const ready = () => levelOf(s.beaten.includes(s.level) ? s.level + 1 : s.level);
  const straight = (): TalkChoice[] => { const l = ready(); return [{ my: `အဆင့် ${MY(l.n)} စမယ် — ${l.name[0]}`, en: `Start level ${l.n}: ${l.name[1]}`, pick: () => { start(l.n); return null; } }]; };
  const choose: TalkChoice = { my: 'အဆင့် ၁ ကနေ ၁၀ ထဲက ရွေးမယ်', en: 'Choose from levels 1 to 10', pick: () => { hud.levels({ at: ready().n, beaten: s.beaten, go: (n) => start(n) }); return null; } };

  function draw(level: Level): Record<TeamId, MateId[]> {
    const friends = level.blue - 1;
    const mixed = [...MATE_IDS].sort(() => Math.random() - 0.5);
    // whoever was asked for comes first; the rest are drawn, and both sides end up about as good as each other
    const asked = mixed.filter((id) => s.side.includes(id)).slice(0, friends);
    const pool = mixed.filter((id) => !asked.includes(id)).slice(0, friends + level.gold - asked.length);
    let best: Record<TeamId, MateId[]> | null = null, odd = Infinity;
    for (let i = 0; i < 40; i++) {
      pool.sort(() => Math.random() - 0.5);
      const blue = [...asked, ...pool.slice(0, friends - asked.length)], gold = pool.slice(friends - asked.length);
      const sum = (l: MateId[]) => l.reduce((a, id) => a + MATES[id].eye, 0) / (l.length || 1);
      const rider = (l: MateId[]) => (l.filter((id) => MATES[id].habit === 'ride').length > 1 ? 0.3 : 0);
      const d = Math.abs(sum(blue) - sum(gold)) + rider(blue) + rider(gold);
      if (d < odd) { odd = d; best = { blue, gold }; }
    }
    return best!;
  }

  function fade(then: () => void) { if (moving) return; moving = true; host.behindFade(() => { moving = false; then(); }); }

  // ----- The player's own hands
  let gun: GunKind = 'marker', has = false;
  let ammo: Record<GunKind, number> = { marker: 0, sniper: 0 };
  let spare = 0;
  let trigger = false, sights = false, low = 0, crouched = false, wait = 0, loading = 0, kick = 0, bloom = 0, zoom = 4, noteFor = 0, sway = 0;
  let clothes = me.clothes;
  const mine = { marker: makeGun('marker', TEAMS.blue.color), sniper: makeGun('sniper', TEAMS.blue.color) };
  for (const g of Object.values(mine)) { g.position.copy(HELD).setY(HELD.y - 0.9); g.visible = false; me.upper.add(g); }
  // the same guns as seen from behind them, small and close so that they never poke through a wall
  const hands = new THREE.Group();
  hands.visible = false;
  hands.scale.setScalar(0.4);
  scene.add(hands);
  const seen = { marker: makeGun('marker', TEAMS.blue.color), sniper: makeGun('sniper', TEAMS.blue.color) };
  {
    const skin = new THREE.MeshStandardMaterial({ color: '#b07a55', roughness: 0.8 }), sleeve = new THREE.MeshStandardMaterial({ color: TEAMS.blue.cloth, roughness: 0.9 });
    const arm = (from: THREE.Vector3, to: THREE.Vector3) => {
      const add = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, a.distanceTo(b), 4, 10), mat); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); hands.add(o); };
      const mid = from.clone().lerp(to, 0.45);
      add(from, mid, 0.055, sleeve);
      add(mid, to, 0.036, skin);
    };
    arm(new THREE.Vector3(0.2, -0.34, 0.5), new THREE.Vector3(0.012, -0.07, 0.05));
    arm(new THREE.Vector3(-0.34, -0.36, 0.34), new THREE.Vector3(-0.012, -0.08, -0.17));
    for (const g of Object.values(seen)) { g.castShadow = false; hands.add(g); }
  }
  // ----- Hiding, climbing and sliding
  let hug: Hug | null = null, nearby = false, doing: 'up' | 'down' | 'zip' | null = null, looked = 0, pop = 0, queued = false, lean = 0, leanTo: { x: number; z: number } | null = null, seen1 = false;
  let bombs = 0, quick = 0, chained = 0, chainFor = 0;
  /** Being carried up a stair or down a cable. */
  let carried: { line: { x: number; y: number; z: number }[]; at: number; v: number; most: number; zip: boolean } | null = null;
  function streak() {
    chained = chainFor > 0 ? chained + 1 : 1;
    chainFor = 7;
    if (chained < 2) return;
    const [my, en] = chained === 2 ? ['နှစ်ယောက်ဆက်!', 'Double!'] : chained === 3 ? ['သုံးယောက်ဆက်!!', 'Triple!!'] : [`${MY(chained)} ယောက်ဆက်!!!`, `${chained} in a row!!!`];
    hud.big(`🔥 ${my}`, en, 'go');
    audio.play('bell.small', null, { level: 0.9, rate: 1 + chained * 0.2 });
  }
  function unhug() { hug = null; lean = 0; leanTo = null; pop = 0; queued = false; }
  function takeCover() {
    if (hug) { if (leanTo) { p.x = hug.x; p.z = hug.z; } unhug(); return; }
    if (drive.riding || carried) return;
    hug = findHug(arena, world.walkable, p.x, p.y, p.z);
    if (!hug) { hud.note(['နံရံ ဒါမှမဟုတ် သေတ္တာနား ကပ်ပြီးမှ X နှိပ်ပါ', 'Stand close to a wall or a crate, then press X']); noteFor = 2.5; return; }
    crouched = false;
    looked = 0.4;
    p.x = hug.x; p.z = hug.z;
    p.vx = p.vz = 0;
  }
  const popped = () => !hug || (hug.low ? low < 0.45 : !leanTo || lean > 0.75);
  function hiding(dt: number) {
    chainFor -= dt;
    quick = Math.max(0, quick - dt);
    pop -= dt;
    looked -= dt;
    // what E would do here
    const by = (q: { x: number; y: number; z: number }, r: number) => Math.hypot(q.x - p.x, q.z - p.z) < r && Math.abs(q.y - p.y) < 1;
    doing = null;
    if (extras.zips.some((z) => by(z.start, 2.8))) doing = 'zip';
    else for (const c of arena.climbs) { const a = c.path[0], b = c.path[c.path.length - 1], up = b.y > a.y; if (by(a, 2.9)) doing = up ? 'up' : 'down'; else if (by(b, 2.9)) doing = up ? 'down' : 'up'; if (doing) break; }
    if (hug && (drive.riding || carried)) unhug();
    if (hug) {
      const out = trigger || sights || pop > 0, walking = Math.hypot(p.vx, p.vz) > 0.7;
      if (!hug.low) {
        // round whichever end is nearer to where the player looks
        if (out && !leanTo && lean <= 0 && hug.ends.length) { const h = hug; leanTo = [...h.ends].sort((a, b) => (b.x - h.x) * dir.x + (b.z - h.z) * dir.z - (a.x - h.x) * dir.x - (a.z - h.z) * dir.z)[0]; }
        if (leanTo) {
          if (walking) unhug(); else {
            lean = Math.max(0, Math.min(1, lean + (out ? dt : -dt) * 6));
            p.x = hug.x + (leanTo.x - hug.x) * lean;
            p.z = hug.z + (leanTo.z - hug.z) * lean;
            if (lean <= 0) leanTo = null;
          }
        }
      }
      // along the wall one stays close to it; away from it, one is free
      if (hug && !leanTo && walking && looked <= 0) { looked = 0.15; hug = findHug(arena, world.walkable, p.x, p.y, p.z); if (!hug) unhug(); }
    } else if (looked <= 0) { looked = 0.25; nearby = !drive.riding && !carried && !!findHug(arena, world.walkable, p.x, p.y, p.z); }
  }
  function carry(line: { x: number; y: number; z: number }[], zip: boolean) {
    unhug();
    crouched = false;
    let L = Math.hypot(line[0].x - p.x, line[0].y - p.y, line[0].z - p.z);
    for (let i = 1; i < line.length; i++) L += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y, line[i].z - line[i - 1].z);
    carried = { line: [{ x: p.x, y: p.y, z: p.z }, ...line], at: 0, v: zip ? 5 : 7, most: zip ? 19 : Math.max(7, L / 7), zip };
    audio.play('paint.load', null, { rate: zip ? 1.5 : 0.8 });
  }
  function travel(dt: number) {
    const c = carried!;
    c.v = Math.min(c.most, c.v + dt * (c.zip ? 11 : 14));
    let step = c.v * dt;
    while (step > 0 && c.line.length > 1) {
      const a = c.line[0], b = c.line[1], d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      if (d <= step) { c.line.shift(); step -= d; continue; }
      const k = step / d;
      c.line[0] = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
      step = 0;
    }
    const at = c.line[0];
    p.x = at.x; p.y = at.y; p.z = at.z;
    p.vx = p.vz = 0;
    if (c.line.length < 2) { if (c.zip) audio.play('paint.splat', null, { level: 0.4, rate: 0.5 }); carried = null; }
  }
  const ride = (z: Zip) => carry([{ ...z.a, y: z.a.y - GRIP }, { ...z.b, y: z.b.y - GRIP }, z.end], true);
  function lob() {
    if (bombs <= 0) { hud.note(['မှင်ဗုံး မရှိတော့ဘူး — ပန်းရောင်အလင်းကို သွားကောက်ပါ', 'No paint bombs left. Pick up the pink light']); noteFor = 2.5; return; }
    bombs--;
    pop = Math.max(pop, 0.35);
    camera.getWorldDirection(dir);
    const e = match.eyes(match.you);
    // from over the cover, not from down behind it
    match.lob({ x: e.x + dir.x * 0.3, y: p.y + 1.7, z: e.z + dir.z * 0.3 }, dir);
  }

  const pose = hold(() => pitchNow, () => Math.min(1, low), () => match.you.out);
  let pitchNow = 0, yawNow = 0;
  function dress(on: boolean) {
    if (on) { clothes = me.clothes; me.wear({ shirt: TEAMS.blue.cloth, longyi: clothes?.longyi ?? PLAYER_LOOK.longyi!, hat: false, hair: clothes?.hair, feet: clothes?.feet }); me.act = (rig) => {
        pose(rig);
        // in the saddle only the shoulders turn to what is aimed at
        if (drive.riding && !match.you.out) rig.upper.rotation.y = THREE.MathUtils.clamp(Math.atan2(Math.sin(yawNow - p.heading), Math.cos(yawNow - p.heading)), -1.5, 1.5);
      }; } else {
      if (clothes) me.wear(clothes); else me.wear({ shirt: PLAYER_LOOK.shirt!, longyi: PLAYER_LOOK.longyi!, hat: true });
      me.act = null;
      for (const g of Object.values(mine)) g.visible = false;
    }
  }
  function take(kind: GunKind) {
    if (kind === gun || (kind === 'sniper' && !has)) return;
    gun = kind;
    loading = 0;
    wait = 0.45;
    sights = false;
  }
  function reload() {
    if (loading > 0 || ammo[gun] >= GUNS[gun].load || match.you.out) return;
    if (gun === 'sniper' && spare <= 0) { hud.note(['စနိုက်ပါ ကျည် ကုန်ပြီ — 1 နှိပ်ပြီး မှင်သေနတ် ကိုင်ပါ', 'The sniper is empty. Press 1 for your marker']); noteFor = 3; return; }
    loading = GUNS[gun].reload;
    sights = false;
    audio.play('paint.load', null, { rate: gun === 'sniper' ? 0.75 : 1 });
  }
  const dir = new THREE.Vector3(), right = new THREE.Vector3();
  /** Whoever a shot would go to now. */
  let marked: ReturnType<typeof match.target> = null;
  function shoot() {
    const g = GUNS[gun], you = match.you;
    if (ammo[gun] <= 0) { reload(); return; }
    camera.getWorldDirection(dir);
    right.set(-dir.z, 0, dir.x).normalize();
    const eye = camera.position;
    // from beside the player's eye, not from the camera behind their shoulder
    const own = match.eyes(you), skip = Math.max(0, (own.x - eye.x) * dir.x + (own.y - eye.y) * dir.y + (own.z - eye.z) * dir.z);
    const start = { x: eye.x + dir.x * skip, y: eye.y + dir.y * skip, z: eye.z + dir.z * skip }, far = 160;
    const hit = arena.cast(start.x, start.y, start.z, dir.x * far, dir.y * far, dir.z * far), d = Math.max(2, (hit?.t ?? 1) * far);
    const at = { x: start.x + dir.x * d, y: start.y + dir.y * d, z: start.z + dir.z * d };
    const side = sights ? 0 : 0.1, out = 0.45;
    let from = { x: own.x + dir.x * out + right.x * side, y: own.y + dir.y * out - (sights ? 0.03 : 0.1), z: own.z + dir.z * out + right.z * side };
    if (arena.cast(own.x, own.y, own.z, from.x - own.x, from.y - own.y, from.z - own.z)) from = own;
    // nearly in the sights is good enough: the shot goes to them, as far as the level allows
    const help = match.target(from, dir, gun);
    if (help) match.fire(you, from, help.dx, help.dy, help.dz, gun, spreadNow() * 0.5);
    else match.fire(you, from, at.x - from.x, at.y - from.y, at.z - from.z, gun, spreadNow());
    ammo[gun]--;
    wait = g.wait;
    kick = 1;
    bloom = Math.min(1, bloom + (gun === 'marker' ? 0.16 : 1));
    if (gun === 'sniper') trigger = false;
    if (ammo[gun] <= 0) reload();
  }
  const pace = () => Math.min(1, Math.hypot(match.you.vx, match.you.vz) / 5);
  const spreadNow = () => { const g = GUNS[gun]; return gun === 'sniper' ? (sights ? g.spread : 0.05) + pace() * 0.02 : g.spread * (sights ? 0.45 : 1) * (1 - low * 0.3) + pace() * 0.016 + bloom * 0.012; };

  const shooter: Shooter = {
    get fov() { return !sights || loading > 0 ? null : gun === 'sniper' ? 2 * Math.atan(Math.tan(37 * Math.PI / 180) / zoom) * 180 / Math.PI : 48; },
    get low() { return hug ? low * 0.16 : low * 0.52; },
    get behind() { return !!hug; },
    get steady() { return marked ? 1 - match.level.pull * 0.08 : 1; },
    trigger(v) { trigger = v; if (v && hug) { queued = true; pop = 0.55; } },
    sights(v) { sights = v && !match.you.out; },
    wheel(n) { if (gun === 'sniper' && sights) zoom = Math.max(2, Math.min(10, zoom - n * 2)); else if (has) take(gun === 'sniper' ? 'marker' : 'sniper'); },
  };
  const armed = () => !!m && !moving && (m.phase === 'line' || m.phase === 'run') && !match.you.out;

  function handle(dt: number) {
    const playing = m!.phase === 'run';
    wait -= dt;
    kick = Math.max(0, kick - dt * (gun === 'sniper' ? 1.8 : 7));
    bloom = Math.max(0, bloom - dt * 1.6);
    const riding = !!drive.riding;
    hiding(dt);
    const out = trigger || sights || pop > 0, want = riding || carried ? 0 : hug ? (hug.low && !out ? 1.42 : 0) : crouched ? 1 : 0;
    low += (want - low) * Math.min(1, dt * 12);
    match.you.low = low;
    if (loading > 0 && (loading -= dt) <= 0) { const need = GUNS[gun].load - ammo[gun], n = gun === 'sniper' ? Math.min(spare, need) : need; ammo[gun] += n; if (gun === 'sniper') spare -= n; }
    camera.getWorldDirection(dir);
    yawNow = Math.atan2(-dir.x, -dir.z);
    pitchNow = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
    marked = playing ? match.target(match.eyes(match.you), dir, gun) : null;
    if (marked) match.spot(marked.who);
    if ((trigger || queued) && playing && wait <= 0 && loading <= 0 && popped()) { queued = false; shoot(); }
    if (loading > 0) queued = false;
    for (const k of ['marker', 'sniper'] as const) { mine[k].visible = k === gun && drive.riding?.kind !== 'car'; mine[k].rotation.x = pitchNow - me.upper.rotation.x; }
    hud.gun({ kind: gun, rounds: ammo[gun], load: gun === 'sniper' ? ammo.sniper + spare : GUNS.marker.load, loading: loading > 0, other: has, spread: 3 + spreadNow() * 560, marked: !!marked });
    hud.bag(bombs, match.shield);
    hud.state(!playing || carried || riding ? null : doing ? doing : seen1 ? 'seen' : hug && !out ? 'hidden' : nearby && !hug ? 'near' : null);
    hud.scope(shooter.fov !== null && gun === 'sniper' ? zoom : null);
  }

  // ----- From the awning to the ground and back
  function start(n: number, teams = draw(levelOf(n)), special: Special | null = null) {
    const level = special?.level ?? levelOf(n);
    fade(() => {
      host.dismount();
      clear();
      hud.close();
      if (!special) { s.level = level.n; keep(); }
      // it is a thing for daylight
      const h = game.minutes % 1440 / 60;
      if (h < 10 || h > 16) game.pass(((14 - h + 24) % 24) * 60);
      drive.traffic.closed = true;
      const rides = park();
      arena.open();
      match.set(teams, rides, level);
      extras.open([BASES.blue.at, BASES.gold.at]);
      map.open();
      const b = BASES.blue, at = host.clear({ x: b.at.x - 1.6, z: b.at.z - 0.6 });
      host.setPose(at.x, at.z, b.h);
      gun = 'marker'; has = false; ammo = { marker: 30, sniper: 0 }; spare = 0;
      unhug(); carried = null; bombs = 2; quick = 0; chained = 0; chainFor = 0; seen1 = false;
      trigger = sights = crouched = false; low = loading = wait = kick = 0; zoom = 4;
      dress(true);
      hud.playing(true);
      hud.mess(null);
      m = { special, phase: 'line', t: 0, level, extra: false, tick: 9, teams, stray: 0, hint: 0, outFor: 0, watch: 0, fast: false, won: null, toldLast: false, toldYours: false };
      if (special) hud.big(special.title[0], `${special.title[1]} · ${special.sub}`, 'small title');
      else hud.big(`အဆင့် ${MY(level.n)} — ${level.name[0]}`, `Level ${level.n}, ${level.blue} against ${level.gold} · ကိုယ့်ဘက် With you: ${teams.blue.map((id) => MATES[id].name[0]).join('၊ ')}`, 'small title');
      host.persist();
    });
  }
  function clear() {
    if (!m) return;
    for (const [, e] of engines) e.stop();
    engines.clear();
    if (drive.riding) drive.dismount();
    match.clear();
    extras.close();
    unhug();
    carried = null;
    map.close();
    for (const o of marks) o.visible = false;
    arena.close();
    m = null;
    drive.traffic.closed = false;
    dress(false);
    hud.playing(false);
    hud.close();
    beam.visible = false;
    park();
    me.root.visible = true;
  }
  function home(then: () => void = () => {}) { fade(() => { clear(); host.setPose(FRONT.x, FRONT.z, FRONT.h); host.persist(); then(); }); }
  let sure = -9;
  function leave() {
    if (!m || moving || m.phase === 'page') return;
    if (clock - sure > 3) { sure = clock; hud.note(['ပွဲက ထွက်မှာ သေချာလား — Esc ထပ်နှိပ်ပါ', 'Leave the match? Press Esc again']); noteFor = 3; return; }
    const x = m.special;
    if (x) { home(() => x.left()); return; }
    home(() => host.toast(['ပွဲက ထွက်လိုက်တယ်။ ထပ်ကစားချင်ရင် ဦးစိန်ဝင်းကို ပြောပါ', 'You left the match. Talk to U Sein Win to play again']));
  }

  function wasOut(by: Player | null) {
    if (!m) return;
    m.outFor = 0;
    m.watch = 0;
    unhug();
    carried = null;
    trigger = sights = false;
    if (drive.riding) drive.dismount();
    hud.scope(null);
    if (by) hud.mess(TEAMS[by.team].paint);
    audio.play('paint.splat', null, { level: 1.4 });
    const how = by ? ([`${label(by)[0]} ပစ်လိုက်တာ ထိသွားပြီ`, `${label(by)[1]} got you`] as T2) : (['နယ်မြေပြင် ထွက်သွားလို့', 'You stayed outside the ropes'] as T2);
    hud.big('ထွက်ပြီ!', how.join(' · '), 'title');
  }

  function finish(g: Game1, won: TeamId | null) {
    g.phase = 'done';
    g.t = 0;
    g.won = won;
    hud.note(null);
    hud.edge(null);
    hud.scope(null);
    trigger = sights = false;
    audio.play('bell.gong');
    hud.big(won === 'blue' ? 'နိုင်ပြီ!' : won ? 'ရှုံးပြီ' : 'သရေ!', won === 'blue' ? 'Your team wins!' : won ? 'They got you all' : 'A draw!', `title ${won === 'blue' ? 'go' : ''}`);
    const w = won && match.alive(won).find((c) => c !== match.you);
    if (w) cry(w, 'won');
  }
  function result(g: Game1) {
    g.phase = 'page';
    const you = match.you, won = g.won === 'blue';
    if (g.special) {
      document.exitPointerLock?.();
      g.special.over({ won: g.won, got: you.got, out: you.out, joined: match.joined, painted: match.bots.filter((c) => c.out).map((c) => c.id) });
      return;
    }
    s.matches++;
    if (won) s.wins++;
    s.got += you.got;
    if (!you.out) s.stood++;
    const first = won && !s.beaten.includes(g.level.n);
    if (first) s.beaten = [...s.beaten, g.level.n].sort((a, b) => a - b);
    const record = you.got > s.best;
    s.best = Math.max(s.best, you.got);
    keep();
    const prize = (won ? g.level.prize : 0) + you.got * EACH;
    if (prize) host.earn(prize, ['မှင်သေနတ်ပွဲ ဆုကြေး', 'Paint match prize']);
    const rows: Row[] = match.all.map((c) => ({ name: label(c), team: c.team, got: c.got, out: c.out, you: c === you }));
    const facts = [];
    if (first) facts.push(g.level.n === LEVELS.length ? 'အဆင့် ၁၀ ကို အနိုင်ယူပြီ! ဆရာကြီး! · You have beaten level 10!' : `အဆင့် ${MY(g.level.n)} အောင်ပြီ! ✓ · Level ${g.level.n} won`);
    if (!won && !match.joined) facts.push('ကိုယ်တိုင် ပါဝင်ပစ်မှ နိုင်မယ် · Your team can only win if you join in');
    if (prize) facts.push(`ဆုကြေး +${prize.toLocaleString('en-US')} ကျပ် · Prize`);
    if (record && you.got > 1) facts.push(`စံချိန်သစ်! တစ်ပွဲတည်း ${MY(you.got)} ယောက် · New best: ${you.got} in one match`);
    const { blue, gold } = { blue: match.alive('blue').length, gold: match.alive('gold').length };
    document.exitPointerLock?.();
    hud.page({
      won, title: won ? ['နိုင်ပြီ!', 'You won!'] : g.won ? ['ရှုံးသွားပြီ', 'Not this time'] : ['သရေကျတယ်', 'A draw'],
      sub: [`ကျန်တဲ့လူ — အပြာ ${MY(blue)}၊ လိမ္မော် ${MY(gold)}`, `Still standing: blue ${blue}, orange ${gold}`], rows, facts,
      buttons: [...(won && g.level.n < LEVELS.length ? [[[`အဆင့် ${MY(g.level.n + 1)} ဆက်မယ်`, `On to level ${g.level.n + 1}`], () => start(g.level.n + 1)] as [T2, () => void]] : []), [['ထပ်ကစားမယ်', 'Play again'], () => start(g.level.n, g.teams)], ...(!won && g.level.n > 1 ? [[[`အဆင့် ${MY(g.level.n - 1)} နဲ့ ကစားမယ်`, `Try level ${g.level.n - 1}`], () => start(g.level.n - 1)] as [T2, () => void]] : []), [['စခန်းပြန်', 'Back to the awning'], () => home(() => {
        const o = pick([...camp.people.values()].filter((q) => q.id !== 'sein'));
        const line = pick(CRIES[won ? 'won' : 'lost']);
        bubbles.say(() => new THREE.Vector3(o.x, o.y + 2, o.z), line, 4, nameOf(o.id as MateId));
      })]],
    });
  }

  // ----- Every frame of it
  const engines = new Map<Ride, Engine>();
  let clock = 0;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 60, 16, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.visible = false;
  scene.add(beam);
  let roofs: string[] = [];
  // a mark over the heads of those who have been seen, through walls too
  const marks = Array.from({ length: 7 }, () => { const o = new THREE.Sprite(MARK()); o.scale.set(0.035, 0.035, 1); o.renderOrder = 50; o.visible = false; scene.add(o); return o; });
  let hide: ReturnType<typeof match.hide> = null, hideFor = 0;
  function chart(g: Game1, dt: number) {
    const live = g.phase === 'run' || g.phase === 'line', foes = live ? match.foes() : [];
    marks.forEach((o, i) => { const f = foes.filter((q) => q.now)[i]; o.visible = !!f && g.level.marks && g.phase === 'run' && !match.you.out; if (f) o.position.set(f.x, f.y + 2.25, f.z); });
    const gift = extras.update(dt, clock, g.phase === 'run' && !match.you.out && !carried ? p : null);
    if (gift) {
      if (gift === 'shield') match.shield = true; else if (gift === 'bombs') bombs += 2; else quick = 15;
      hud.note(GIFTS[gift].note);
      noteFor = 3;
      audio.play('bell.small', null, { level: 0.9, rate: 1.4 });
    }
    if ((hideFor -= dt) <= 0) { hideFor = 0.25; seen1 = g.phase === 'run' && !match.you.out && match.exposed(); hide = g.phase === 'run' ? match.hide() : null; }
    map.cover(g.phase === 'page' || (shooter.fov !== null && gun === 'sniper'));
    map.update(dt, clock, () => ({ you: match.you, mates: match.alive('blue').filter((c) => c !== match.you), foes, rides: match.rides, sniper: g.hint > 1 && !match.sniper.by ? match.sniper.at : null, hide, presents: extras.presents, yaw: yawNow }));
  }

  function run(g: Game1, dt: number) {
    g.t += dt;
    quiet -= dt;
    if (noteFor > 0 && (noteFor -= dt) <= 0) hud.note(null);
    const you = match.you;
    if (g.phase === 'page') { match.update(dt, false); return; }
    if (g.phase === 'line') {
      match.update(dt, false);
      handle(dt);
      const n = 6 - Math.floor(g.t);
      if (n !== g.tick) {
        g.tick = n;
        if (n > 0 && n < 4) { hud.big(MY(n), String(n)); audio.play('bell.small'); }
        if (n <= 0) {
          g.phase = 'run';
          g.t = 0;
          hud.big('စ!', 'GO!', 'go');
          audio.play('bell.gong');
          const mate = match.alive('blue').find((c) => c !== you);
          if (mate) { quiet = 0; cry(mate, 'go'); }
          if (s.matches < 2) { hud.note(['mouse နဲ့ချိန် · ဘယ်click ပစ် · ညာclick မှန်ပြောင်း · X ကပ်ပုန်း · G မှင်ဗုံး · E အမိုးတက် · R ဖြည့် · Shift ပြေး · V မြင်ကွင်း', 'Aim with the mouse, left click to shoot, right click for sights, X take cover, G paint bomb, E climb stairs, R reload, Shift run, V view']); noteFor = 9; }
        }
      }
    } else {
      const live = g.phase === 'run';
      if (live && !you.out) handle(dt);
      // someone who only watches may have it over sooner
      for (let i = 0; i < (g.fast && you.out ? 4 : 1); i++) { match.update(dt, live); if (i) g.t += dt; }
      if (live) {
        const blue = match.alive('blue').length, gold = match.alive('gold').length, over = match.time - LENGTH;
        if (!blue || !gold) finish(g, blue ? 'blue' : gold ? 'gold' : null);
        // more of them left is a win only for someone who took part
        else if (over >= 0 && blue !== gold) finish(g, blue < gold ? 'gold' : match.joined ? 'blue' : null);
        else if (over >= EXTRA) finish(g, null);
        else if (over >= 0 && !g.extra) { g.extra = true; hud.big('နောက်ဆုံးတစ်မိနစ်!', 'Level! One more minute', 'small title'); audio.play('bell.gong'); }
        if (!you.out && g.phase === 'run' && !g.toldYours && g.t > 9 && match.leaves) { g.toldYours = true; hud.note(['ကျန်တဲ့သူကို မင်းအတွက် ချန်ထားတယ်။ မင်း တစ်ယောက် ပစ်မှ နိုင်မယ်!', 'The rest are yours. Paint at least one to win!']); noteFor = 6; }
        if (!you.out && g.phase === 'run') { sniperNews(g); stray(g, dt); if (drive.riding && match.soaked.get(drive.riding) && match.soaked.get(drive.riding)!.n >= CAR_STANDS) drive.dismount(); }
      } else if (g.t > 3.4) result(g);
      if (you.out) { g.outFor += dt; if (g.outFor > 3.6) follow(g); }
    }
    hud.show({ title: g.special?.title, left: { blue: match.alive('blue').length, gold: match.alive('gold').length }, size: { blue: g.level.blue, gold: g.level.gold }, level: g.level.n, time: g.extra ? LENGTH + EXTRA - match.time : LENGTH - match.time, extra: g.extra, watching: you.out });
    // motorbikes other than the player's are heard
    for (const c of match.bots) if (c.ride && !engines.has(c.ride)) engines.set(c.ride, audio.engine('motorbike', { x: c.x, y: c.y, z: c.z }));
    for (const [r, e] of engines) { const who = match.taken(r); if (!who || who === you) { e.stop(); engines.delete(r); } else e.set({ x: r.body.x, y: r.y, z: r.body.z, rpm: 0.15 + Math.abs(r.body.v) / 22, load: r.body.v > 11 ? 0.8 : 0.4 }); }
  }
  function sniperNews(g: Game1) {
    const { at, on, by, found } = match.sniper;
    if (by || found) { beam.visible = !by && match.time > TOLD; if (beam.visible) beam.position.set(at.x, at.y, at.z); g.hint = by ? g.hint : Math.max(g.hint, 1); if (by || !beam.visible) return; }
    if (g.hint === 0 && match.time > HINT) {
      g.hint = 1;
      const others = arena.climbs.filter((c) => c !== on).sort(() => Math.random() - 0.5).slice(0, 2).map((c) => c.name);
      const three = [on!.name, ...others].sort(() => Math.random() - 0.5);
      roofs = three.map((n) => n[0]);
      hud.shout(FRIENDS.sein.name, FRIENDS.sein.color, [`စနိုက်ပါက ${roofs.join('၊ ')} — ဒီသုံးခုထဲက တစ်ခုရဲ့ အမိုးပေါ်မှာ!`, `The sniper is on one of these roofs: ${three.map((n) => n[1]).join(', ')}`]);
    }
    if (g.hint === 1 && match.time > TOLD) {
      g.hint = 2;
      beam.visible = true;
      beam.position.set(at.x, at.y, at.z);
      if (on) hud.shout(FRIENDS.sein.name, FRIENDS.sein.color, [`စနိုက်ပါ ${on.name[0]} အမိုးပေါ်မှာ! အလင်းတန်းကို ကြည့်`, `The sniper is on the roof of ${on.name[1]}! Look for the light`]);
    }
  }
  function stray(g: Game1, dt: number) {
    if (arena.inside(p.x, p.z)) { if (g.stray) { g.stray = 0; hud.edge(null); } return; }
    g.stray += dt;
    hud.edge(STRAY - g.stray);
    if (g.stray > STRAY) { hud.edge(null); match.put(match.you, 'edge'); }
  }

  // ----- Watching the rest
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), q0 = new THREE.Vector3();
  let watched: Player | null = null, turn = 0;
  function follow(g: Game1) {
    const can = [...match.alive('blue'), ...match.alive('gold')].filter((c) => c !== match.you);
    if (!can.length) return;
    const mates = can.filter((c) => c.team === 'blue'), list = mates.length ? mates : can;
    if (g.watch || !watched || watched.out) { const i = watched ? list.indexOf(watched) : -1; watched = list[(i + 1 + list.length) % list.length]; g.watch = 0; turn = watched.h; hud.note([`${label(watched)[0]} ကို ကြည့်နေတယ်`, `Watching ${label(watched)[1]}`]); noteFor = 3; }
    p.x = watched.x; p.z = watched.z; p.y = watched.y;
    p.vx = p.vz = 0;
  }
  const watching = () => !!m && match.you.out && m.outFor > 3.6 && !!watched && m.phase !== 'page';

  const playable = () => m?.phase === 'run' && !match.you.out && !carried && !drive.riding;
  const things: MoodThing[] = [
    { id: 'paint-sein', r: 1.2, pos: () => { const o = camp.people.get('sein')!; return m ? null : new THREE.Vector3(o.x, o.y + 1.1, o.z); }, name: () => SEIN, state: () => 'ပွဲစီစဉ်သူ · runs the match', menu: () => [{ my: 'မှင်သေနတ်ပွဲ ကစားမယ်', en: 'Play a paint match', ok: !moving, go: () => (guest && !guest.open() ? guest.hail() : hail()) }] },
    ...MATE_IDS.map((id): MoodThing => ({
      id: `paint-${id}`, r: 1, pos: () => { const o = camp.people.get(id)!; return m || (guest && !guest.open()) ? null : new THREE.Vector3(o.x, o.y + 1.1, o.z); }, name: () => nameOf(id), state: () => (s.side.includes(id) ? `ကိုယ့်ဘက်က · on your side` : MATES[id].way.join(' · ')),
      menu: () => [s.side.includes(id)
        ? { my: 'မဲကျတဲ့ဘက်မှာပဲ ကစားတော့', en: 'Play for whichever side you draw', ok: true, go: () => { s.side = s.side.filter((x) => x !== id); keep(); camp.speak(id, 2); } }
        : { my: 'ငါ့ဘက်မှာ ကစားပေး', en: 'Be on my side', ok: true, go: () => { s.side = [...s.side, id].slice(-4); keep(); camp.speak(id, 2); bubbles.say(() => { const o = camp.people.get(id)!; return new THREE.Vector3(o.x, o.y + 2, o.z); }, ['အဆင်သင့်ပဲ! သွားမယ်!', 'Ready! Let’s go!'], 3, nameOf(id)); } }],
    })),
    // one key all the way up a stair, and all the way down; a cable is quicker still
    ...arena.climbs.flatMap((c): MoodThing[] => (['up', 'down'] as const).map((way) => {
      const line = way === 'up' ? c.path : [...c.path].reverse(), foot = line[0], top = c.path[c.path.length - 1].y > c.path[0].y;
      return {
        id: `paint-${way}-${c.id}`, r: 1.3, pos: () => (playable() && Math.abs(p.y - foot.y) < 1 ? new THREE.Vector3(foot.x, foot.y + 1, foot.z) : null), name: () => c.name.join(' · '), state: () => 'လှေကား · stairs',
        menu: () => [(way === 'up') === top ? { my: 'အမိုးပေါ် တက်မယ်', en: 'Climb to the roof', ok: true, go: () => carry(line, false) } : { my: 'အောက်ဆင်းမယ်', en: 'Go down', ok: true, go: () => carry(line, false) }],
      };
    })),
    ...Array.from({ length: arena.climbs.length }, (_, i): MoodThing => ({
      id: `paint-zip-${i}`, r: 1.2, pos: () => { const z = extras.zips[i]; return z && playable() && Math.abs(p.y - z.start.y) < 1 ? new THREE.Vector3(z.start.x, z.start.y + 1.2, z.start.z) : null; }, name: () => 'ကြိုး · Zip line', state: () => 'ကြိုးစီးပြီး ဆင်း · slide down',
      menu: () => [{ my: 'ကြိုးစီးမယ်!', en: 'Ride the zip line!', ok: true, go: () => { const z = extras.zips[i]; if (z) ride(z); } }],
    })),
    { id: 'paint-sniper', r: 1.1, pos: () => (m?.phase === 'run' && !match.sniper.by && !match.you.out ? new THREE.Vector3(match.sniper.at.x, match.sniper.at.y + 0.2, match.sniper.at.z) : null), name: () => 'စနိုက်ပါ · Sniper', state: () => 'မှန်ဘီလူးနဲ့ အဝေးပစ် · a scope, for long shots',
      menu: () => [{ my: 'စနိုက်ပါ ယူ', en: 'Take the sniper', ok: true, go: () => {
        if (!match.takeSniper(match.you)) return;
        has = true;
        ammo.sniper = GUNS.sniper.load;
        spare = 10;
        take('sniper');
        beam.visible = false;
        audio.play('paint.load', null, { rate: 0.75 });
        hud.note(['စနိုက်ပါ ရပြီ! ညာclick နဲ့ မှန်ဘီလူးကြည့်၊ wheel နဲ့ ချဲ့ · 1 / 2 သေနတ်ပြောင်း', 'You have the sniper! Right click for the scope, wheel to zoom, 1 / 2 to change guns']);
        noteFor = 6;
      } }] },
  ];

  return {
    play(x) { start(x.level.n, x.teams, x); },
    home, bodyOf: match.bodyOf,
    shout: (at, line, seconds, who) => bubbles.say(at, line, seconds, who),
    get on() { return !!m; },
    things,
    before: (id) => id === 'paint-sniper' || id === 'paint-sein' || id.startsWith('paint-up') || id.startsWith('paint-down') || id.startsWith('paint-zip'),
    next() {
      if (m || (guest && !guest.open())) return null;
      return { my: 'ဦးစိန်ဝင်းနဲ့ စကားပြောပြီး မှင်သေနတ်ပွဲ ကစားပါ', en: 'Talk to U Sein Win and play a paint match', at: CAMP, who: ['ဦးစိန်ဝင်း', 'U Sein Win'] };
    },
    journal: () => [{ title: ['မှင်ရည်သေနတ် ပြိုင်ပွဲ', 'The paint match'], text: [`အောင်ပြီးတဲ့အဆင့် ${MY(s.beaten.length)}/၁၀။ ${s.matches} ပွဲ ကစား၊ ${s.wins} ပွဲ နိုင်။ မှင်စိုစေခဲ့တဲ့လူ ${s.got} ယောက်၊ တစ်ပွဲမှာ အများဆုံး ${s.best} ယောက်။`, `${s.beaten.length} of 10 levels won. ${s.matches} played, ${s.wins} won. ${s.got} painted in all, ${s.best} at most in one match.`], main: true }],
    dots() {
      if (!m) return [{ x: CAMP.x, z: CAMP.z, color: '#ffe08a' }];
      return []; // the match has a map of its own
    },
    get shooter() { return armed() ? shooter : null; },
    key(code) {
      if (hud.paged) { if (code === 'Escape' && !m) { hud.close(); return true; } if (code.startsWith('Digit')) hud.pick((Number(code.slice(5)) + 9) % 10); else if (code === 'Enter') hud.pick(0); return !code.startsWith('Key') || ['KeyE', 'KeyK', 'KeyJ', 'KeyB', 'KeyN'].includes(code); }
      if (!m) return false;
      if (code === 'Escape') { if (map.big) map.grow(false); else leave(); return true; }
      if (code === 'KeyM') { map.grow(!map.big); return true; }
      if (match.you.out) { if (code === 'Space') m.watch++; else if (code === 'Enter') m.fast = !m.fast; return code !== 'KeyP'; }
      if (code === 'KeyR') reload();
      else if (code === 'Digit1') take('marker');
      else if (code === 'Digit2') take('sniper');
      else if (code === 'KeyQ') take(gun === 'sniper' ? 'marker' : 'sniper');
      else if (code === 'KeyC') { if (hug) takeCover(); else crouched = !crouched; }
      else if (code === 'KeyX') takeCover();
      else if (code === 'KeyG') lob();
      else if (code === 'Space' && !drive.riding) shooter.trigger(true);
      else if (code === 'KeyE' && drive.riding) { drive.dismount(); return true; }
      // no bed, bag or journal in the middle of it
      return ['KeyR', 'Digit1', 'Digit2', 'Digit4', 'KeyQ', 'KeyC', 'KeyK', 'KeyJ', 'KeyB', 'KeyN', 'KeyG', 'KeyO', 'KeyX'].includes(code) || (code === 'Space' && !drive.riding);
    },
    keyUp(code) { if (code === 'Space') trigger = false; },
    get lifted() { return !!carried; },
    get locked() { return moving || !!carried || hud.paged || (!!m && (m.phase !== 'run' || match.you.out)); },
    get pace() { return !m ? 1 : (1 - Math.min(1, low) * 0.55) * (sights ? 0.6 : 1.22) * (quick > 0 ? 1.6 : 1); },
    get alarm() { return !!m; },
    get lite() { return !!m; },
    get restless() { return !!m || moving; },
    view(cam) {
      hands.visible = false;
      if (watching() && watched) {
        me.root.visible = false;
        const w = watched;
        turn += Math.atan2(Math.sin(w.h - turn), Math.cos(w.h - turn)) * 0.06;
        aim.set(w.x, w.y + 1.55, w.z);
        eye.set(w.x + Math.sin(turn) * 3.4 + Math.cos(turn) * 0.7, w.y + 2.25, w.z + Math.cos(turn) * 3.4 - Math.sin(turn) * 0.7);
        const hit = arena.cast(aim.x, aim.y, aim.z, eye.x - aim.x, eye.y - aim.y, eye.z - aim.z);
        if (hit) eye.lerpVectors(aim, eye, Math.max(0.12, hit.t - 0.08));
        cam.position.copy(eye);
        cam.lookAt(q0.set(w.x - Math.sin(turn) * 6, w.y + 1.3, w.z - Math.cos(turn) * 6));
        return;
      }
      if (!armed()) return;
      const first = !me.root.visible && drive.riding?.kind !== 'car';
      const scoped = shooter.fov !== null && gun === 'sniper';
      if (scoped) { sway += 0.016; const k = (1 - low * 0.6) * (0.0011 + pace() * 0.004); cam.rotateY(Math.sin(sway * 1.1) * k); cam.rotateX(Math.sin(sway * 1.7 + 1) * k); }
      if (kick > 0 && gun === 'sniper') cam.rotateX(kick * 0.02);
      if (!first && !(drive.riding?.kind === 'car' && !me.root.visible && drive.inside)) return;
      if (scoped) return;
      hands.visible = true;
      for (const k of ['marker', 'sniper'] as const) seen[k].visible = k === gun;
      const bob = clock * 9, walk = drive.riding ? 0 : pace(), dip = loading > 0 ? Math.min(1, loading * 4, (GUNS[gun].reload - loading) * 4) : Math.max(0, wait - GUNS[gun].wait) * 2;
      const sx = sights ? 0 : 0.21, sy = sights ? -0.25 : -0.23;
      hands.quaternion.copy(cam.quaternion);
      q0.set(sx + Math.sin(bob) * 0.008 * walk, sy + Math.abs(Math.cos(bob)) * 0.01 * walk - dip * 0.22, -0.56 + kick * 0.045).multiplyScalar(0.4).applyQuaternion(cam.quaternion);
      hands.position.copy(cam.position).add(q0);
      hands.rotateX(kick * 0.07 - dip * 0.6);
    },
    update(dt, time) {
      clock += dt;
      hud.update(dt);
      camp.update(dt, time, !m);
      bubbles.update(dt, camera);
      arena.update(dt, time, p.x, p.z);
      if (m && !moving) { if (carried && m.phase === 'run') travel(dt); run(m, dt); if (m) chart(m, dt); }
      if (!m || !match.you.out) watched = null;
    },
    debug: { s, match, arena, extras, takeCover, lob, get hug() { return { hug, low, lean, seen: seen1, nearby, carried, bombs }; }, map, get marked() { return marked; }, start, home, camp, hud, MUZZLE, ZONE, GROUND, voices, get m() { return m; }, shooter, set trigger(v: boolean) { trigger = v; }, get gun() { return { gun, has, ammo, spare, low, loading }; } },
  };
}
