import { FAIR } from '../cartrace/track';
import { gather, fresh, racing, type DreamState } from '../dreams/state';
import { brought } from '../dreams/words';
import { createFarmLife } from '../farmlife';
import { outOf, STORE_HALF, STORES } from '../estate/lots';
import type { FarmState } from '../farmlife/state';
import type { Game } from '../game';
import type { T2 } from '../living/missions';
import { openMood } from '../mood/slot';
import type { MoodHost, MoodRun } from '../mood/types';
import { createPaint } from '../paint';
import { FRONT } from '../paint/camp';
import type { PaintState } from '../paint/state';
import { createRace } from '../race';
import { FORECOURT, TABLE } from '../race/garage';
import type { RaceState } from '../race/state';
import { START } from '../thazin/terrain';
import { F, type P2 } from '../trip/layout';

// "Free Play" (စိတ်ကြိုက်ဘဝ): where a new player begins. Everything there is to
// do is open from the first minute and nothing asks to be done: the land of
// src/farmlife, races with the friends of src/race without their story, and
// the matches of src/paint. It is the same life, in the same save, as the one
// Grandpa's story is told in (src/dreams), so that story can be begun and left
// at any time. What the story has written down is carried along untouched.

/** The wholesaler by the riverside market (src/farmlife/village.ts). */
const KYAW: P2 = { x: 95.5, z: 9.6 };

let over: DreamState['brought'] = null;

/** A new life, on the lane by the family house, with whatever the other moods have earned. */
export function beginFree(game: Game) { over = gather(game); }

type Doing = 'farm' | 'trade' | 'race' | 'carts' | 'paint' | 'board' | 'house';

export function createFree(host: MoodHost): MoodRun {
  const s = host.load<DreamState>(fresh);
  if (over) { s.brought = over; s.race = racing(); over = null; }
  const keep = () => host.keep(s);

  const farm = createFarmLife({
    ...host,
    load: <T extends object>(f: () => T): T => ({ ...f(), ...s.farm as Partial<T> }),
    keep(f) { s.farm = f as FarmState; keep(); },
    held: () => race.racing || paint.on,
  });
  const race = createRace({
    ...host,
    load: <T extends object>(f: () => T): T => ({ ...f(), ...s.race as Partial<T> }),
    keep(r) { s.race = r as RaceState; keep(); },
  }, undefined, true);
  const paint = createPaint({
    ...host,
    load: <T extends object>(f: () => T): T => ({ ...f(), ...s.paint as Partial<T> }),
    keep(q) { s.paint = q as PaintState; keep(); },
  });

  // ----- The list in the journal: pick one and be there
  const home = F(START.x, START.z);
  /** Behind the player's own seat, where nothing stands overhead. */
  const beside = () => { const t = host.boardGame(); return t && { x: t.at.x - t.dir.x * 2.6, z: t.at.z - t.dir.z * 2.6, h: Math.atan2(-t.dir.x, -t.dir.z) }; };
  /** In front of the house store in Thazin, with the first plots for sale close by. */
  const store = outOf(STORES[0], 0, STORE_HALF.z - 1);
  const LIST: { id: Doing; title: T2; text: T2; to: { x: number; z: number; h: number } | null; next(): { my: string; en: string; at?: P2 | null; who?: T2 } | null }[] = [
    { id: 'farm', title: ['🌾 လယ်စိုက်မယ်', 'Farm'], text: ['စပါး၊ သီးနှံ၊ သစ်သီးပင် စိုက်၊ တိရစ္ဆာန် မွေး၊ လယ်မြေ ဝယ်', 'Grow rice, crops and fruit, raise animals, and buy land'], to: { ...home, h: START.heading + Math.PI }, next: () => farm.next!() },
    { id: 'trade', title: ['🧺 ဈေးရောင်း ဈေးဝယ်မယ်', 'Trade'], text: ['မန္တလေးဈေးမှာ သီးနှံရောင်း၊ ပါဆယ်ပို့၊ ဆိုင်တွေမှာ ဝယ်', 'Sell crops in Mandalay, deliver parcels, and go round the shops'], to: { x: KYAW.x, z: KYAW.z + 2.5, h: 0 }, next: () => ({ my: 'ဦးကျော်ဆီမှာ သီးနှံရောင်းပါ။ ကိုသူရဆီမှာ ပါဆယ်ပို့တဲ့အလုပ် ရှိတယ်', en: 'Sell crops to U Kyaw. Ko Thura has parcels to deliver', at: KYAW }) },
    { id: 'race', title: ['🏁 ကားပြိုင်မယ်', 'Race'], text: ['ဆိုင်ကယ် ဒါမှမဟုတ် ကားနဲ့ ကြိုက်တဲ့လမ်း ရွေးပြိုင်၊ ဆုကြေးယူ', 'By motorbike or car, on any course you like, for prize money'], to: FORECOURT, next: () => ({ my: 'သူငယ်ချင်းတွေနဲ့ စကားပြောပြီး လမ်းရွေးပါ', en: 'Talk to your friends and pick a course', at: TABLE }) },
    { id: 'carts', title: ['🐂 လှည်းပြိုင်မယ်', 'Race bullock carts'], text: ['သဇင်ရွာ ပွဲတော်ကွင်းမှာ', 'At Thazin’s festival field'], to: FAIR.arrive, next: () => ({ my: 'ဒေါ်စိန်မြဆီမှာ စာရင်းသွင်းပြီး ပြိုင်ပါ', en: 'Tell Daw Sein Mya you are ready to race', at: FAIR.daw }) },
    { id: 'paint', title: ['🎨 မှင်သေနတ်ပစ်မယ်', 'Play a paint match'], text: ['သူငယ်ချင်းတွေနဲ့ အဖွဲ့ခွဲပြီး မန္တလေးမြို့ထဲမှာ', 'In teams with your friends, in the middle of Mandalay'], to: FRONT, next: () => paint.next!() },
    { id: 'board', title: ['♟️ စစ်တုရင်၊ ကျားကွက် ကစားမယ်', 'Play chess or checkers'], text: ['လက်ဖက်ရည်ဆိုင်က စားပွဲမှာ ထိုင်ကစား', 'Sit down at a table by the tea stall'], get to() { return beside(); }, next: () => host.boardGame() },
    { id: 'house', title: ['🏡 ခြံဝယ်၊ အိမ်ဝယ်မယ်', 'Buy land and a house'], text: ['ခြံကို အရင်ဝယ်၊ ပြီးရင် ဆိုင်မှာ အိမ်ရွေး', 'Land first, then pick a finished house at the store'], to: { ...store, h: STORES[0].r }, next: () => ({ my: 'ခြံတွေနဲ့ အိမ်ဆိုင်ကို ကြည့်ပါ', en: 'Look round the house store and the plots for sale', at: STORES[0] }) },
  ];
  const doing = () => LIST.find((d) => d.id === s.doing);
  /** The journal opens and shuts with its own key. */
  const shut = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' })); };
  function go(d: (typeof LIST)[number]) {
    shut();
    if (farm.lifted) { host.toast(['ကျွဲပေါ်က အရင်ဆင်းပါ', 'Get down first'], false); return; }
    const to = d.to;
    if (to && Math.hypot(host.p.x - to.x, host.p.z - to.z) > 40 && !host.travel(to)) return;
    s.doing = d.id;
    keep();
  }

  if (s.brought && !s.brought.told) { s.brought.told = true; keep(); const n = s.brought.kyat; setTimeout(() => host.toast(brought(n), true), 1500); }

  return {
    things: [...race.things!, ...farm.things!, ...paint.things!],
    job: farm.job, picks: farm.picks, pick: farm.pick, halt: farm.halt, bag: farm.bag, before: paint.before,
    keyUp(code) { farm.keyUp!(code); paint.keyUp!(code); },
    get shooter() { return paint.shooter; },
    get lifted() { return paint.lifted || farm.lifted; },
    get dusty() { return farm.dusty; },
    get hold() { return farm.hold; },
    reaches: () => !!farm.reaches?.(),
    get lite() { return paint.lite; },
    get working() { return !!farm.working; },
    get pose() { return farm.pose; },
    get sway() { return farm.sway; },
    get pace() { return paint.on ? paint.pace : farm.pace; },
    get locked() { return !!paint.locked || !!race.locked || !!farm.locked; },
    get alarm() { return !!race.alarm || !!farm.alarm || !!paint.alarm; },
    get restless() { return !!paint.restless || !!race.restless || !!farm.restless; },
    next() {
      if (paint.on) return null;
      if (race.racing) return race.next!();
      if (farm.working || farm.restless) return farm.next!();
      const d = doing();
      return d ? d.next() : { my: 'စိတ်ကြိုက် ကစားပါ။ ဘာလုပ်စရာတွေ ရှိလဲ ကြည့်ချင်ရင် J', en: 'Do as you like. J shows what there is to do' };
    },
    journal: () => [
      ...LIST.map((d) => ({ title: d.title, text: d.text, track: () => go(d), tracked: s.doing === d.id })),
      ...(s.doing ? [{ title: ['🚶 စိတ်ကြိုက် လျှောက်လည်မယ်', 'Just wander'] as T2, text: ['ဘာမှ လမ်းမပြတော့ဘူး', 'No more directions'] as T2, track: () => { delete s.doing; keep(); shut(); } }] : []),
      {
        title: ['📖 ဇာတ်လမ်း — အဖိုးရဲ့ အိပ်မက် ၅ ခု', 'Story: Grandpa’s five dreams'], main: true,
        text: s.stage === 'jetty' ? ['ပျင်းလာရင် ဒီက စပါ။ ငွေနဲ့ ပစ္စည်းတွေ အတူပါသွားမယ်၊ အချိန်မရွေး ပြန်ထွက်လို့ရတယ်', 'Start it whenever you like. Your money and belongings come along, and you can leave at any time']
          : [`အိပ်မက် ${s.done.length}/5 ပြီးပြီ။ ရပ်ထားတဲ့နေရာက ဆက်သွားမယ်`, `${s.done.length} of 5 dreams done. Go on from where you left it`],
        track: () => { shut(); host.persist(); openMood('dreams'); },
      },
    ],
    dots: () => (race.racing ? race.dots!() : paint.on ? paint.dots!() : [...race.dots!(), ...farm.dots!(), ...paint.dots!()]),
    route: () => farm.route!() ?? race.route!(),
    key: (code) => paint.key!(code) || race.key!(code) || farm.key!(code),
    click: () => race.click!() || farm.click!(),
    view(cam) { race.view!(cam); farm.view!(cam); paint.view!(cam); },
    update(dt, time) {
      // whole years, as the story counts them
      if (s.years) host.game.player.timeWallet = s.years;
      race.update!(dt, time);
      farm.update!(dt, time);
      paint.update!(dt, time);
    },
    debug: { s, race, farm, paint, go: (id: Doing) => go(LIST.find((d) => d.id === id)!) },
  };
}
