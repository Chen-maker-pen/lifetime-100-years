import * as THREE from 'three';
import { audio } from '../audio';
import type { TalkLine } from '../open/people';
import { PAGODA } from '../open/thazin';
import { sky } from '../sky/state';
import { Avatar, type Rig } from '../thazin/avatar';
import { LOOKS } from '../thazin/looks';
import { F, type P2 } from '../trip/layout';
import type { JournalRow } from '../living/journal';
import { ks, opt, type Ctx, type T2 } from '../living/missions';
import type { Ground, Still } from '../living/streets';
import { BARRELS, CLUSTERS, DRESSINGS, makeBalloons, makeBed, makeBowl, makeForts, makeLights, makeRoller, makeSnowman, makeThingyan, PARTS, STAGE, WALLS, type Lights } from './props';
import { BOWLS, createThrowing, type Load, type Pitch } from './throw';
import { feastOf, feastOn, HOURS, turnOf, type Feast } from './when';
import './festival.css';

// The festivals of the year, held on the green of Thazin and on the east lawn
// inside the palace walls: water at Thingyan in the hot season, lights at Thadingyut when
// the rains end, and a snowman and snowballs in the cold season. Whichever
// ground the player is nearer to is the one that is built.

export interface FestivalHost {
  scene: THREE.Scene;
  camera: THREE.Camera;
  ground: Ground;
  p: { x: number; y: number; z: number; heading?: number };
  me: Avatar;
  ctx: Ctx;
  /** Festivals are held in this kind of game. */
  held: boolean;
  free(): boolean;
  vehicle(): boolean;
  clear(at: P2): P2;
  say(line: TalkLine): void;
  /** A conversation or a menu is open. */
  saying(): boolean;
  shout(at: () => { x: number; y: number; z: number } | null, text: T2, who: string): void;
  /** The main story has the Thazin green to itself this evening. */
  taken(): boolean;
}
interface Thing { id: string; r: number; pos(): THREE.Vector3 | null; name(): string; state(): string; menu(): { my: string; en: string; ok: boolean; reason?: string; go?: () => void }[]; }

/** One place where they are held. The middle is 0,0 and the stage stands on its +z side; the pagoda is towards -z. */
interface Site extends Pitch { name: T2; c: P2; turn: number; shrine: number; ring: number; sand: boolean; }
function site(name: T2, c: P2, turn: number, r: number, shrine: number, ring: number, sand: boolean): Site {
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return {
    name, c, turn, r, shrine, ring, sand,
    at: (x, z) => ({ x: c.x + x * cos + z * sin, z: c.z - x * sin + z * cos }),
    from: (x, z) => ({ x: (x - c.x) * cos - (z - c.z) * sin, z: (x - c.x) * sin + (z - c.z) * cos }),
  };
}
const PAGODA_AT = F(PAGODA.x, PAGODA.z);
const SITES: Site[] = [
  site(['သဇင်ရွာ စေတီရင်ပြင်', 'the pagoda green in Thazin'], { x: PAGODA_AT.x, z: PAGODA_AT.z + 12 }, 0, 8.6, -12, 6.2, false),
  site(['မန္တလေးနန်းတော်အတွင်း အရှေ့ဘက် မြက်ခင်း', 'the east lawn inside Mandalay Palace'], { x: 310.6, z: -206 }, Math.PI, 8.4, -8.6, 3.2, true),
];
/** How far out the stage stands. */
const STAGE_AT = 8.3;
const ELDERS = { x: -6.1, z: 2.4 };
const MAN = { x: 6, z: 4.6 };
const SEE = 150;

export const FEASTS: Record<Feast, { title: T2; row: T2; begun: T2 }> = {
  thingyan: { title: ['သင်္ကြန်ပွဲတော်', 'Thingyan, the water festival'], row: ['မဏ္ဍပ်ရှေ့မှာ ရေပက်ကစားကြတယ်', 'Water, music and dancing in front of the stage'], begun: ['သင်္ကြန်ကျပြီ! မဏ္ဍပ်ရှေ့မှာ ရေပက်ကြမယ်', 'It’s Thingyan! There is water-throwing in front of the stage'] },
  thadingyut: { title: ['သီတင်းကျွတ် မီးထွန်းပွဲ', 'Thadingyut, the festival of lights'], row: ['ဆီမီးထွန်း၊ လူကြီးတွေကို ကန်တော့၊ မီးပုံးပျံ လွှတ်ကြတယ်', 'Light the lamps, pay respects to the elders and send up a fire balloon'], begun: ['ဝါကျွတ်ပြီ! ဒီည စေတီမှာ မီးထွန်းပွဲ ရှိတယ်', 'The rains are over! Tonight the lamps are lit at the pagoda'] },
  snow: { title: ['နှင်းပွဲတော်', 'Snow days'], row: ['နှင်းလူရုပ်လုပ်၊ နှင်းဘောလုံး ပစ်ကစားကြတယ်', 'Build a snowman and join the snowball fight'], begun: ['နှင်းတွေ ကျပြီ! ကွင်းထဲမှာ နှင်းဘောလုံးပွဲ ရှိတယ်', 'Snow! There is a snowball fight on the green'] },
};
const SECONDS: Record<Load, number> = { water: 60, snow: 75 };
const BALLOON = 500;
/** Who answers for the two of them (src/audio/speech.ts). */
const ELDER = 'ဘိုးဘွားများ';

const hm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;
export const hoursOf = (f: Feast) => `${hm(HOURS[f][0])}–${hm(HOURS[f][1])}`;
const dist = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (a: P2, b: P2) => Math.atan2(-(b.x - a.x), -(b.z - a.z));

export function createFestivals(host: FestivalHost) {
  const { scene, ground, p, ctx, me } = host;
  const f = () => ctx.s.flags;
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  /** The site that is built, and for which festival. */
  let here: Site = SITES[0];
  let feast: Feast | null = null;
  let near = false;
  const v3 = (q: P2, up: number) => new THREE.Vector3(q.x, ground.surface(q.x, q.z) + up, q.z);
  const on = () => near && feastOn(feast) && !shut();
  const shut = () => !host.held || (feast === 'thadingyut' && here === SITES[0] && host.taken());

  // ----- What stands on the ground, made the first time it is wanted
  const made: Partial<Record<string, THREE.Object3D>> = {};
  const keepOne = <T extends THREE.Object3D>(id: string, make: () => T): T => { let o = made[id] as T | undefined; if (!o) { o = make(); made[id] = o; group.add(o); } return o; };
  const lights = new Map<Site, Lights>();
  const man = makeSnowman();
  group.add(man.group);
  const balloons = makeBalloons();
  scene.add(balloons.group);
  const roller = makeRoller();
  roller.visible = false;
  scene.add(roller);
  const bowl = makeBowl();
  bowl.visible = false;
  me.hand.add(bowl);

  /** Round things of the festival's own that nobody walks through, in the ground's metres. */
  let solids: { x: number; z: number; r: number }[] = [];
  function build() {
    group.position.set(here.c.x, ground.surface(here.c.x, here.c.z), here.c.z);
    group.rotation.y = here.turn;
    for (const o of Object.values(made)) o!.visible = false;
    for (const l of lights.values()) l.group.visible = false;
    solids = [];
    if (feast === 'thingyan') {
      keepOne('thingyan', () => makeThingyan(STAGE_AT)).visible = true;
      for (const [x, z] of BARRELS) solids.push({ x, z, r: 0.75 });
      for (let i = -3; i <= 3; i++) solids.push({ x: i * 1.1, z: STAGE_AT - 0.2, r: 1.55 }, { x: i * 1.1, z: STAGE_AT + 0.6, r: 1.4 });
    }
    if (feast === 'thadingyut') {
      let l = lights.get(here);
      if (!l) {
        const s = here;
        l = makeLights(s.shrine, s.ring, (x, z) => { const q = s.at(x, z); return ground.surface(q.x, q.z) - ground.surface(s.c.x, s.c.z); }, s.sand);
        lights.set(s, l);
        group.add(l.group);
      }
      l.group.visible = true;
      const bed = keepOne('bed', makeBed);
      bed.position.set(ELDERS.x, 0, ELDERS.z);
      bed.rotation.y = -Math.PI / 2;
      bed.visible = true;
      for (const z of [-0.6, 0, 0.6]) solids.push({ x: ELDERS.x, z: ELDERS.z + z, r: 0.75 });
      if (here.sand) solids.push({ x: 0, z: here.shrine, r: 2 });
    }
    if (feast === 'snow') {
      keepOne('forts', makeForts).visible = true;
      for (const w of WALLS) for (const k of [-0.8, 0, 0.8]) solids.push({ x: w.x + k, z: w.z, r: 0.5 });
    }
  }
  const room = (x: number, z: number) => { const l = here.from(x, z); return !solids.some((s) => Math.hypot(l.x - s.x, l.z - s.z) < s.r) && !(feast === 'snow' && f().snowman && Math.hypot(l.x - MAN.x, l.z - MAN.z) < 0.85); };

  // ----- Wet through, or snow in the eyes
  const veil = document.createElement('div');
  veil.className = 'festwet';
  veil.hidden = true;
  document.body.append(veil);
  let wet = 0;
  const throwing = createThrowing({
    scene, camera: host.camera, ground, p, room, shout: host.shout,
    onMe(load) { veil.className = `festwet ${load}`; wet = 1; },
  });

  const hud = document.createElement('div');
  hud.className = 'runclock fest';
  hud.hidden = true;
  hud.innerHTML = '<b></b><span></span><small></small>';
  document.body.append(hud);
  function tell(top: string, my: string, en: string) {
    hud.hidden = false;
    [top, my, en].forEach((t, i) => { if (hud.children[i].textContent !== t) hud.children[i].textContent = t; });
  }

  // ----- The player's own arms, handed back afterwards
  let before: Avatar['act'] = null;
  let holding: Avatar['act'] = null;
  function arms(pose: Avatar['act']) {
    if (holding && me.act === holding) me.act = before;
    if (pose) { before = me.act; me.act = pose; }
    holding = pose;
  }

  // ----- The bouts
  function begin(load: Load) {
    if (!near) return;
    throwing.start(load, SECONDS[load]);
    arms(throwing.pose);
    bowl.visible = load === 'water';
    audio.play('bell.gong', { x: p.x, y: p.y + 2, z: p.z });
    ctx.toast(load === 'water' ? ['ကလစ် (သို့) Space နဲ့ ရေပက်ပါ။ ရေကုန်ရင် ရေစည်နား သွားပါ', 'Click or press Space to throw. Go to a barrel when the bowl is empty'] : ['ကလစ် (သို့) Space နဲ့ ပစ်ပါ။ နှင်းတံတိုင်းနောက်မှာ ပုန်းပါ', 'Click or press Space to throw. Hide behind the snow walls']);
  }
  function finish(quit = false) {
    const b = throwing.stop();
    arms(null);
    bowl.visible = false;
    hud.hidden = true;
    if (!b || quit) { if (b) ctx.toast(['ပွဲက ထွက်လိုက်ပြီ', 'You left the game'], false); return; }
    audio.play('bell.gong', { x: p.x, y: p.y + 2, z: p.z });
    const first = f().festPlay !== sky.day;
    if (b.load === 'water') {
      const best = f().waterBest ?? 0;
      if (b.us > best) f().waterBest = b.us;
      ctx.toast([`${b.us} ခါ ရေလောင်းနိုင်ခဲ့တယ်${b.us > best ? ' · စံချိန်သစ်!' : ''}`, `You drenched people ${b.us} times and got wet ${b.them} times${b.us > best ? ', your best yet' : ` (best ${best})`}`]);
      if (first && b.us >= 5) { f().festPlay = sky.day; ctx.goodwill(b.us >= 12 ? 3 : 2); }
    } else {
      const won = b.us > b.them;
      if (won) f().snowWins = (f().snowWins ?? 0) + 1;
      ctx.toast([`${b.us}–${b.them} · ${won ? 'နိုင်ပြီ!' : b.us === b.them ? 'သရေကျတယ်' : 'ရှုံးသွားတယ်၊ နောက်တစ်ပွဲ!'}`, `${b.us}–${b.them}. ${won ? 'Your side won!' : b.us === b.them ? 'A draw' : 'Your side lost. Again!'} You hit ${b.mine}`], b.us >= b.them);
      if (won && first) { f().festPlay = sky.day; ctx.goodwill(2); ctx.earn(2000, ['နှင်းဘောလုံးပွဲ ဆု', 'Snowball prize']); }
    }
    ctx.keep();
  }

  // ----- Lamps, elders and balloons
  const lampsLit = () => (f().festLampDay === sky.day ? f().festLamps ?? 0 : 0);
  const ALL = (1 << CLUSTERS) - 1;
  const world = (q: { x: number; z: number }) => here.at(q.x, q.z);
  function darkLamp(): { i: number; at: P2 } | null {
    const l = lights.get(here);
    if (!l) return null;
    const bits = lampsLit();
    let best: { i: number; at: P2 } | null = null;
    l.clusters.forEach((c, i) => { const at = world(c); if (!(bits >> i & 1) && (!best || dist(at, p) < dist(best.at, p))) best = { i, at }; });
    return best;
  }
  function lightLamp(i: number) {
    f().festLamps = lampsLit() | 1 << i;
    f().festLampDay = sky.day;
    audio.play('bell.small', { x: p.x, y: p.y + 0.5, z: p.z }, { level: 0.35 });
    if (f().festLamps === ALL) {
      ctx.goodwill(2);
      audio.play('bell.gong', { x: p.x, y: p.y + 2, z: p.z });
      ctx.toast(['စေတီတစ်ဝိုင်းလုံး လင်းသွားပြီ။ သာဓု သာဓု သာဓု', 'The whole green is alight. Well done, well done, well done']);
      for (let n = 0; n < 8; n++) crowdBalloon();
    }
    ctx.keep();
  }

  /** Kneeling to the elders: how long is left of it. */
  let bow = 0;
  const kneel = ({ body, upper, head, arms: a, legs }: Rig) => {
    const t = BOW - bow, k = Math.min(1, t / 0.7, bow / 0.6), down = Math.max(0, Math.sin(Math.max(0, t - 0.9) / (BOW - 1.6) * Math.PI * 3)) * k;
    body.position.y -= 0.3 * k;
    for (const l of legs) { l.hip.rotation.x += 0.15 * k; l.knee.rotation.x -= 1.65 * k; l.ankle.rotation.x -= 0.5 * k; }
    upper.rotation.x -= down * 0.85;
    head.rotation.x -= down * 0.25;
    for (const s of a) { s.shoulder.rotation.set(0.75 * k + down * 0.25, 0, s.side * -0.42 * k); s.elbow.rotation.x = 1.75 * k; }
  };
  const BOW = 5;
  let elders: Avatar[] = [];
  function respects() {
    const at = here.at(ELDERS.x + 1.55, ELDERS.z);
    p.x = at.x;
    p.z = at.z;
    p.heading = facing(at, here.at(ELDERS.x, ELDERS.z));
    bow = BOW;
    arms(kneel);
  }
  function blessing() {
    arms(null);
    const first = f().festBless !== sky.day;
    f().festBless = sky.day;
    if (first) { ctx.goodwill(2); ctx.earn(1000, ['ကန်တော့လို့ ရတဲ့ မုန့်ဖိုး', 'Pocket money from the elders'], { ...world(ELDERS), y: p.y + 1.2 }); }
    ctx.keep();
    host.say({
      who: 'ဘိုးဘွားများ · The elders',
      my: '“ကျန်းမာပါစေ၊ ချမ်းသာပါစေ။ လိုတာတွေ ပြည့်ပါစေ။ ငါတို့ မကောင်းခဲ့တာ ရှိရင်လည်း ခွင့်လွှတ်ပါကွယ်။”', en: '“May you be well and want for nothing. And if we have ever been unfair to you, forgive us too.”',
      choices: [opt('ကျေးဇူးတင်ပါတယ်။', 'Thank you.', () => null)],
    });
  }

  const wishAt = () => here.at(1.4, -0.6);
  function askWish() {
    const go = (my: string, en: string) => opt(my, en, () => {
      if (!ctx.pay(BALLOON, ['မီးပုံးပျံဖိုး', 'A fire balloon'])) return null;
      const at = here.at(1.4, -0.6);
      p.heading = facing(p, at);
      balloons.release(at.x, ground.surface(at.x, at.z) + 0.9, at.z, true);
      f().balloons = (f().balloons ?? 0) + 1;
      if (f().balloonDay !== sky.day) { f().balloonDay = sky.day; ctx.goodwill(1); }
      audio.play('curse.fire', { x: at.x, y: p.y + 1, z: at.z }, { level: 0.2 });
      ctx.keep();
      return null;
    });
    host.say({
      who: 'မီးပုံးပျံ · A fire balloon', my: 'ဘာဆုတောင်းပြီး လွှတ်မလဲ။', en: 'What will you wish for as it goes up?',
      choices: [
        go('မိသားစု ကျန်းမာပါစေ။', 'Health for my family.'), go('ဒီနှစ် စပါး ကောင်းပါစေ။', 'A good harvest this year.'), go('အားလုံး ငြိမ်းချမ်းပါစေ။', 'Peace for everyone.'),
        opt('နောက်မှ။', 'Not yet.', () => null)],
    });
  }
  let puff = 1;
  function crowdBalloon(already = 0) {
    const a = Math.random() * 7, d = 3 + Math.random() * 9;
    const at = here.at(Math.cos(a) * d, Math.sin(a) * d * 0.7);
    if (room(at.x, at.z)) balloons.release(at.x + sky.wind * 0.5 * already, ground.surface(at.x, at.z) + 0.9 + already * 1.1, at.z, false, already ? already + 3 : 0);
  }

  // ----- The snowman
  /** The ball being rolled: how big it is so far. */
  let ball: { r: number; far: number } | null = null;
  const parts = () => f().snowman ?? 0;
  const pushing = ({ upper, arms: a }: Rig) => { upper.rotation.x -= 0.35; for (const s of a) { s.shoulder.rotation.set(1.05, 0, s.side * 0.08); s.elbow.rotation.x = 0.25; } };
  const manAt = () => here.at(MAN.x, MAN.z);
  function roll() {
    ball = { r: 0.13, far: 0 };
    arms(pushing);
    ctx.toast(['လမ်းလျှောက်ပြီး နှင်းလုံးကို လှိမ့်ပါ။ ကြီးလာရင် ပြန်ယူခဲ့ပါ', 'Walk to roll the snowball. Bring it back when it is big enough']);
  }
  function dropBall() { ball = null; roller.visible = false; arms(null); hud.hidden = true; }
  function pushBall(dt: number, moved: number) {
    if (!ball) return;
    const want = PARTS[parts()].r;
    ball.r = Math.min(want, ball.r + moved * 0.03);
    ball.far += moved;
    const h = p.heading ?? 0, d = ball.r + 0.42;
    const x = p.x - Math.sin(h) * d, z = p.z - Math.cos(h) * d;
    roller.visible = true;
    roller.scale.setScalar(ball.r);
    roller.position.set(x, ground.surface(x, z, p.y) + ball.r * 0.94, z);
    roller.rotation.set(-ball.far / Math.max(0.2, ball.r), h, 0, 'YXZ');
    const full = ball.r >= want - 1e-3, name = PART[parts()];
    if (full) tell('✓', `${name[0]} ရပြီ။ နှင်းလူရုပ်နေရာကို ပြန်ယူခဲ့ပါ`, `The ${name[1]} is ready. Roll it back to the snowman`);
    else tell(`${Math.round(ball.r / want * 100)}%`, `${name[0]}အတွက် နှင်းလုံး လှိမ့်နေတယ်`, `Rolling the ${name[1]}. Keep walking · Esc: leave it`);
    if (full && dist(manAt(), p) < 2.4) {
      f().snowman = parts() + 1;
      f().snowLook = 0;
      f().snowSite = SITES.indexOf(here);
      audio.play('fest.snow', { ...manAt(), y: p.y + 0.6 });
      dropBall();
      ctx.keep();
      if (parts() === PARTS.length) dressUp();
    } else if (dist(manAt(), p) > 45) dropBall();
    void dt;
  }
  const PART: T2[] = [['ကိုယ်လုံး', 'body'], ['ရင်ဘတ်', 'chest'], ['ခေါင်း', 'head']];
  function dressUp() {
    const wear = (look: number, my: string, en: string) => opt(my, en, () => {
      const first = !f().snowLook && f().snowGood !== turnOf();
      f().snowLook = look;
      if (first) { f().snowGood = turnOf(); ctx.goodwill(2); }
      audio.play('bell.small', { ...manAt(), y: p.y + 1 }, { level: 0.4 });
      ctx.toast(['နှင်းလူရုပ် ပြီးပြီ! နှင်းမအရည်ပျော်ခင် ဒီမှာ ရှိနေမယ်', 'Your snowman is finished! It stays until the snow melts']);
      ctx.keep();
      return null;
    });
    host.say({
      who: 'နှင်းလူရုပ် · The snowman', my: 'ဘာ ဝတ်ပေးမလဲ။', en: 'What shall it wear?',
      choices: [wear(1, 'ခမောက်နဲ့ မာဖလာ', 'A bamboo hat and a scarf'), wear(2, 'ခေါင်းပေါင်းနဲ့ ပုဆိုး', 'A gaung baung and a longyi'), wear(3, 'ပန်းနဲ့ သနပ်ခါး', 'Flowers and thanaka')],
    });
  }

  // ----- People who come
  const stills: Still[] = [];
  for (const s of SITES) {
    const here1 = (what: Feast) => () => (s === here && feast === what && on() && !throwing.bout ? 1 : 0);
    const stand = (what: Feast, x: number, z: number, tx: number, tz: number, sit = false) => {
      const at = s.at(x, z);
      if (ground.walkable(at.x, at.z)) stills.push({ ...at, heading: facing(at, s.at(tx, tz)), sit, hat: false, where: 'village', level: what === 'thadingyut' ? here1(what) : () => (s === here && feast === what && on() ? 1 : 0) });
    };
    // watching the water and the dancing from the sides
    for (let i = 0; i < 5; i++) for (const k of [-1, 1]) stand('thingyan', k * (7.8 + (i % 2) * 0.8), -4 + i * 1.9, 0, i > 2 ? 8 : 0);
    // before the lamps, some on their knees
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2, d = s.ring + 1.5 + (i % 3) * 0.4; if (Math.abs(Math.sin(a)) > 0.25 || Math.cos(a) < 0) stand('thadingyut', Math.sin(a) * d, s.shrine + Math.cos(a) * d, 0, s.shrine); }
    for (const [x, z] of [[4.6, 2.5], [5.2, 3.2], [2.3, 6.2], [-2.2, 6.8]]) stand('thadingyut', x, z, 1.4, -0.6);
    for (let i = 0; i < 4; i++) for (const k of [-1, 1]) stand('snow', k * 7.7, -3.6 + i * 2.1, 0, 0);
  }

  // three on the stage, dancing
  let dancers: Avatar[] = [];
  let beat = 0;
  let bar = -1;
  function dance(rig: Rig, i: number) {
    const t = beat * Math.PI, s = i % 2 ? -1 : 1;
    rig.body.position.y -= 0.05 + Math.abs(Math.sin(t)) * 0.06;
    rig.body.position.x = Math.sin(t / 2) * 0.12;
    rig.upper.rotation.set(-0.04, Math.sin(t / 2) * 0.35 * s, Math.sin(t / 2) * 0.12);
    rig.head.rotation.set(0, Math.sin(t / 2) * -0.3, Math.sin(t) * 0.12);
    for (const a of rig.arms) {
      const up = Math.sin(t / 2 + (a.side > 0 ? 0 : Math.PI)) * 0.5 + 0.5;
      a.shoulder.rotation.set(0.6 + up * 1.5, 0, a.side * (0.55 - up * 0.2));
      a.elbow.rotation.x = 0.9 + Math.sin(t + i) * 0.35;
      a.wrist.rotation.x = Math.sin(t * 2) * 0.5;
    }
    for (const l of rig.legs) { const k = Math.max(0, Math.sin(t + (l === rig.legs[0] ? 0 : Math.PI))); l.hip.rotation.x += k * 0.35; l.knee.rotation.x -= k * 0.65; }
  }
  /** The drums, in eighths of a bar. */
  const DRUM = [1, 0, 1.6, 1.6, 1, 1.6, 2.1, 1.6];
  function stageShow(dt: number, live: boolean) {
    if (live && !dancers.length) dancers = [LOOKS.woman, LOOKS.auntie, { ...LOOKS.woman, shirt: '#ffcf3a', longyi: '#b8326a' }].map((look, i) => {
      const a = new Avatar({ ...look, shirt: ['#ff8fb3', '#7fd0e8', '#ffd24a'][i], longyi: ['#7a2350', '#23506e', '#a8321f'][i], hat: false, model: 'woman', outfit: 'longyi' });
      a.act = (rig) => dance(rig, i);
      scene.add(a.root);
      return a;
    });
    for (const [i, a] of dancers.entries()) {
      a.root.visible = live;
      if (!live) continue;
      const at = here.at((i - 1) * 1.9, STAGE_AT - 0.1);
      a.root.position.set(at.x, group.position.y + STAGE.y, at.z);
      a.root.rotation.y = here.turn;
      a.update(dt, 0, 0, false);
    }
    if (!live) return;
    beat += dt * 2.1;
    const n = Math.floor(beat * 2);
    if (n !== bar) { bar = n; const k = DRUM[n % 8]; const at = here.at(2.6, STAGE_AT); if (k) audio.play('fest.drum', { x: at.x, y: p.y + 1.5, z: at.z }, { rate: k, level: k === 1 ? 0.45 : 0.28 }); }
  }
  function eldersSit(dt: number, live: boolean) {
    if (live && !elders.length) elders = [LOOKS.elder, LOOKS.grandmother].map((look) => { const a = new Avatar(look); a.work = 'sit'; scene.add(a.root); return a; });
    if (elders[0]) elders[0].who = ELDER;
    elders.forEach((a, i) => {
      a.root.visible = live;
      if (!live) return;
      const at = here.at(ELDERS.x + 0.3, ELDERS.z + (i ? 0.62 : -0.62));
      a.root.position.set(at.x, group.position.y + 0.46, at.z);
      a.root.rotation.y = facing(at, here.at(20, ELDERS.z));
      a.update(dt, 0, 0, false);
    });
  }

  // -------------------------------------------------------------------------
  const playable = () => on() && !throwing.bout && !ball && bow <= 0 && host.free();
  const closed = (what: Feast) => `${hoursOf(what)} မှာ လာပါ · Come between ${hoursOf(what)}`;
  const things: Thing[] = [
    {
      id: 'fest:play', r: 1.2, pos: () => (near && !throwing.bout && !ball && (feast === 'thingyan' || feast === 'snow') && !shut() ? v3(here.at(0, feast === 'snow' ? 0 : 4.6), 1.1) : null),
      name: () => (feast === 'snow' ? 'နှင်းဘောလုံးပွဲ · Snowball fight' : 'သင်္ကြန် ရေပက်ပွဲ · Thingyan water fight'),
      state: () => (feast === 'snow' ? `${hoursOf('snow')}${f().snowWins ? ` · ${f().snowWins} ပွဲ နိုင်ဖူး · won ${f().snowWins}` : ''}` : `${hoursOf('thingyan')}${f().waterBest ? ` · စံချိန် · best ${f().waterBest}` : ''}`),
      menu: () => (!feast || !host.free() ? [] : [feast === 'snow'
        ? { my: 'အသင်းထဲ ဝင်ကစားမယ်', en: 'Join a side, three against three', ok: playable(), reason: closed('snow'), go: () => begin('snow') }
        : { my: 'ခွက်ယူပြီး ရေပက်မယ်', en: 'Take a bowl and join in', ok: playable(), reason: closed('thingyan'), go: () => begin('water') }]),
    },
    {
      id: 'fest:lamp', r: 0.7, pos: () => { const l = on() && feast === 'thadingyut' ? darkLamp() : null; return l ? v3(l.at, 0.3) : null; },
      name: () => 'ဆီမီးခွက်များ · Oil lamps', state: () => { let n = 0; for (let b = lampsLit(); b; b >>= 1) n += b & 1; return `${n}/${CLUSTERS}`; },
      menu: () => (playable() ? [{ my: 'ဆီမီး ထွန်းမယ်', en: 'Light the lamps', ok: true, go: () => { const l = darkLamp(); if (l) lightLamp(l.i); } }] : []),
    },
    {
      id: 'fest:elders', r: 1, pos: () => (on() && feast === 'thadingyut' ? v3(here.at(ELDERS.x + 0.6, ELDERS.z), 0.9) : null),
      name: () => 'ဘိုးဘွားများ · The elders', state: () => (f().festBless === sky.day ? 'ဒီည ကန်တော့ပြီးပြီ · You have paid your respects tonight' : 'သီတင်းကျွတ်မှာ လူကြီးတွေကို ကန်တော့ကြတယ် · At Thadingyut people pay respects to their elders'),
      menu: () => (playable() ? [{ my: 'ကန်တော့မယ်', en: 'Kneel and pay respects', ok: true, go: respects }] : []),
    },
    {
      id: 'fest:balloon', r: 0.9, pos: () => (on() && feast === 'thadingyut' ? v3(wishAt(), 0.9) : null),
      name: () => 'မီးပုံးပျံ လွှတ်ရာ · Fire balloons', state: () => (f().balloons ? `${f().balloons} လုံး လွှတ်ဖူး · ${f().balloons} sent up` : ks(BALLOON)),
      menu: () => (playable() ? [{ my: `မီးပုံးပျံ လွှတ်မယ် (${ks(BALLOON)})`, en: 'Send up a fire balloon', ok: ctx.money() >= BALLOON, reason: 'ငွေမလောက် · Not enough kyat', go: askWish }] : []),
    },
    {
      id: 'fest:man', r: 1, pos: () => (near && feast === 'snow' && !shut() && !throwing.bout && !ball && (!parts() || SITES[f().snowSite ?? 0] === here) ? v3(manAt(), parts() ? 1.2 : 0.4) : null),
      name: () => (parts() >= PARTS.length ? 'ကိုယ့်နှင်းလူရုပ် · Your snowman' : 'နှင်းလူရုပ် လုပ်ရာ · A place for a snowman'), state: () => (parts() < PARTS.length ? `${parts()}/${PARTS.length}` : ''),
      menu: () => {
        if (!host.free() || throwing.bout || ball) return [];
        if (parts() < PARTS.length) return [{ my: `${PART[parts()][0]}အတွက် နှင်းလုံး လှိမ့်မယ်`, en: `Roll a ball for the ${PART[parts()][1]}`, ok: true, go: roll }];
        return [{ my: f().snowLook ? 'အဝတ် လဲပေးမယ်' : 'အဝတ် ဝတ်ပေးမယ်', en: f().snowLook ? 'Dress it differently' : 'Dress the snowman', ok: true, go: dressUp }];
      },
    },
  ];

  /** The ground nearer to the player. */
  const closest = () => SITES.reduce((a, b) => (dist(b.c, p) < dist(a.c, p) ? b : a));
  let looked = 0;
  let lastX = p.x;
  let lastZ = p.z;

  return {
    things, stills, room, throwing,
    /** Festival people have the Thazin green, so the cane ball rests. */
    get green() { return near && here === SITES[0] && on(); },
    /** Something of the festival is being played now. */
    get playing() { return !!throwing.bout || !!ball || bow > 0; },
    /** A click or a tap on the view, -1 to 1 each way. */
    tap(x: number, y: number) { if (!throwing.bout) return false; throwing.toss(x, y); return true; },
    key(code: string) {
      if (throwing.bout) {
        if (code === 'Space') { throwing.toss(0, 0.05); return true; }
        if (code === 'Escape') { finish(true); return true; }
      }
      if (ball && code === 'Escape') { dropBall(); return true; }
      return bow > 0 && (code === 'Space' || code === 'KeyE');
    },
    dots: () => (host.held && feastOn(feastOf()) ? SITES.map((s) => ({ x: s.c.x, z: s.c.z, color: '#ff9ed0' })) : []),
    row(track: () => void, tracked: boolean): JournalRow[] {
      const now = host.held ? feastOf() : null;
      if (!now) return [];
      const t = FEASTS[now], s = closest();
      return [{ title: t.title, text: [`${t.row[0]} · ${s.name[0]} · ${hoursOf(now)}`, `${t.row[1]}: ${s.name[1]}, ${hoursOf(now)}`], track, tracked }];
    },
    /** What to do next at the festival, or the way there. */
    goal(): { my: string; en: string; at: P2 | null } | null {
      const now = host.held ? feastOf() : null;
      if (!now) return null;
      const s = closest(), t = FEASTS[now];
      const out = (my: string, en: string, at: P2 | null) => ({ my, en, at });
      if (!feastOn(now) || !near || s !== here || shut()) return out(`${t.title[0]} · ${s.name[0]} · ${hoursOf(now)}`, `${t.title[1]}: ${s.name[1]}, ${hoursOf(now)}`, s.c);
      if (throwing.bout) return out(t.title[0], t.title[1], null);
      if (now === 'thingyan') return out('မဏ္ဍပ်ရှေ့က ရေပက်ပွဲထဲ ဝင်ပါ', 'Join the water fight in front of the stage', here.at(0, 4.6));
      if (now === 'thadingyut') {
        const l = darkLamp();
        if (l) return out('စေတီပတ်လည်က ဆီမီးတွေ ထွန်းပါ', 'Light the lamps round the pagoda', l.at);
        if (f().festBless !== sky.day) return out('ဘိုးဘွားတွေကို ကန်တော့ပါ', 'Pay your respects to the elders', here.at(ELDERS.x + 1.55, ELDERS.z));
        return out('ဆုတောင်းပြီး မီးပုံးပျံ လွှတ်ပါ', 'Make a wish and send up a fire balloon', wishAt());
      }
      if (ball) return out('နှင်းလုံး လှိမ့်ပါ', 'Roll the snowball', manAt());
      if (parts() < PARTS.length && (!parts() || SITES[f().snowSite ?? 0] === here)) return out(`နှင်းလူရုပ် လုပ်ပါ (${parts()}/${PARTS.length})`, `Build the snowman (${parts()}/${PARTS.length})`, manAt());
      return out('နှင်းဘောလုံးပွဲထဲ ဝင်ပါ', 'Join the snowball fight', here.at(0, 0));
    },
    cancel() { if (throwing.bout) finish(true); if (ball) dropBall(); if (bow > 0) { bow = 0; arms(null); } },
    update(dt: number, time: number, quiet: boolean) {
      const moved = Math.min(1, Math.hypot(p.x - lastX, p.z - lastZ));
      looked -= dt;
      if (looked <= 0) {
        looked = 0.4;
        const s = throwing.bout || ball || bow > 0 ? here : closest();
        const now = host.held ? feastOf() : null;
        const was = near;
        near = !!now && !quiet && dist(s.c, p) < SEE;
        if (near && (!was || s !== here || now !== feast)) { this.cancel(); here = s; feast = now; build(); balloons.clear(); if (on() && feast === 'thadingyut') for (let i = 0; i < 9; i++) crowdBalloon(6 + i * 6); }
        if (!near && was) this.cancel();
        // the snowman goes with the snow
        if (parts() && sky.season !== 'snow' && sky.cover < 0.05) { f().snowman = f().snowLook = 0; ctx.keep(); }
        // word gets round once in every season
        if (now && feastOn(now) && host.free() && !host.saying() && !quiet && f().festTold !== turnOf() * 4 + 1 + ['thingyan', 'thadingyut', 'snow'].indexOf(now)) {
          f().festTold = turnOf() * 4 + 1 + ['thingyan', 'thadingyut', 'snow'].indexOf(now);
          ctx.toast([`${FEASTS[now].begun[0]} (${closest().name[0]} · J)`, `${FEASTS[now].begun[1]}: ${closest().name[1]} (J)`]);
          ctx.keep();
        }
      }
      lastX = p.x;
      lastZ = p.z;
      group.visible = near;
      const live = on(), close = near && dist(here.c, p) < 70;
      const load: Load | null = feast === 'thingyan' ? 'water' : feast === 'snow' ? 'snow' : null;
      throwing.show(live && close && !!load, here, load ?? 'water');
      stageShow(dt, live && close && feast === 'thingyan');
      eldersSit(dt, live && close && feast === 'thadingyut');
      const mine = near && feast === 'snow' && SITES[f().snowSite ?? 0] === here;
      man.group.position.set(MAN.x, 0, MAN.z);
      man.group.rotation.y = Math.atan2(MAN.x, MAN.z);
      man.set(mine ? parts() : 0, Math.min(DRESSINGS, f().snowLook ?? 0), sky.cover);
      if (made.forts?.visible) made.forts.scale.y = Math.max(0.02, sky.cover);
      if (near && feast === 'thadingyut') lights.get(here)!.light(lampsLit(), time, live);
      if (live && feast === 'thadingyut') { puff -= dt; if (puff <= 0) { puff = 3 + Math.random() * 4; if (balloons.count < 22) crowdBalloon(); } }
      balloons.update(dt, time, sky.wind);

      // nobody walks through a barrel or a wall
      if (near && !host.vehicle()) {
        const l = here.from(p.x, p.z);
        for (const s of solids) {
          const d = Math.hypot(l.x - s.x, l.z - s.z), r = s.r - 0.05;
          if (d < r && d > 1e-4) { l.x = s.x + (l.x - s.x) / d * r; l.z = s.z + (l.z - s.z) / d * r; const q = here.at(l.x, l.z); if (ground.walkable(q.x, q.z, p.y)) { p.x = q.x; p.z = q.z; } }
        }
      }
      if (ball) { if (host.vehicle() || !host.free()) dropBall(); else pushBall(dt, moved); }
      if (bow > 0) { bow -= dt; if (bow <= 0) blessing(); else { const at = here.at(ELDERS.x + 1.55, ELDERS.z); p.x = at.x; p.z = at.z; } }
      throwing.update(dt);
      const b = throwing.bout;
      if (b) {
        const l = here.from(p.x, p.z);
        if (host.vehicle() || !host.free() || Math.hypot(l.x, l.z) > 18) finish(true);
        else if (b.left <= 0) finish();
        else if (b.load === 'water') tell(`${Math.ceil(b.left)} s · 💧 ${b.us}`, b.water ? `ရေ ${'●'.repeat(b.water)}${'○'.repeat(BOWLS - b.water)}` : 'ရေကုန်ပြီ! အပြာရောင် ရေစည်နား သွားပါ', b.water ? 'Click or Space: throw · Esc: leave' : 'Empty! Run to a blue barrel');
        else tell(`${Math.ceil(b.left)} s · ${b.us}–${b.them}`, 'ကိုယ့်အသင်း – တစ်ဖက်အသင်း', 'Your side – theirs · click or Space: throw · Esc: leave');
      } else if (!ball) hud.hidden = true;
      wet = Math.max(0, wet - dt / 2.6);
      veil.hidden = wet <= 0;
      if (wet > 0) veil.style.opacity = String(Math.min(1, wet * 1.6));
    },
    debug: { begin, finish, roll, respects, lightLamp, get ball() { return ball; }, set grown(r: number) { if (ball) ball.r = r; }, get here() { return here; }, get feast() { return feast; }, get near() { return near; }, sites: SITES, balloons, crowdBalloon },
  };
}
export type Festivals = ReturnType<typeof createFestivals>;
