import type { TalkChoice, TalkLine } from '../open/people';
import type { T2 } from '../living/missions';
import type { CourseId } from './courses';
import { FRIENDS, type FriendId } from './friends';
import type { RaceState } from './state';

// The words of "Kings of the Moat Road" (ကျုံးဘုရင်), Burmese first, then English.
//
// Bo Bo, Chaw Su, Phoe Lone and the player have been quarrelling about who is
// fastest since they were ten. What starts as a race for the tea bill becomes
// a race for the garage itself: Thiha's father has bought up its debt and
// wants a showroom there. Thirty years ago Chaw Su's father lost the only
// race that mattered because he stopped for a man who had crashed. On the wet
// road to Pathein Gyi the player is asked the same question, and it is Bo Bo
// who stands beside the smoking car.

export interface Teller {
  s: RaceState;
  name(): string;
  trust(who: FriendId, n: number): void;
  /** Says something that gets under their skin: faster, and more mistakes. */
  rile(who: FriendId): void;
  /** What is staked on it, where that is years of life: the words for the button, and whether there are enough. */
  wager?(): { risk: string; note: string; ok: boolean } | null;
  /** To the starting line. */
  race(): void;
  /** On to the next chapter. */
  next(): void;
  finish(end: 'tea' | 'alone'): void;
  earn(n: number, what: T2): void;
}

export type Part = [who: FriendId | 'you' | '', my: string, en: string];
export const YOU: T2 = ['ကိုယ်တိုင်', 'You'];
export const called = (id: FriendId | 'you' | '') => (id === '' ? '' : (id === 'you' ? YOU : FRIENDS[id].name).join(' · '));

/** Lines one after another, then the choices, or an end. */
export function tell(parts: Part[], end: TalkChoice[] | (() => void)): TalkLine {
  const [[id, my, en], ...rest] = parts;
  // without speech marks it is what is seen, not what they say
  const line = { who: called(id), my, en, voice: my.includes('“') ? undefined : null };
  if (rest.length) return { ...line, choices: [{ my: 'ဆက်ရန်', en: 'Continue', pick: () => tell(rest, end) }] };
  return { ...line, choices: Array.isArray(end) ? end : [{ my: 'ကောင်းပြီ', en: 'All right', pick: () => { end(); return null; } }] };
}
/** An answer, what it does, and what is said back. */
export const say = (my: string, en: string, back: Part[], end: TalkChoice[] | (() => void), does?: () => void): TalkChoice => ({ my, en, pick: () => { does?.(); return tell(back, end); } });

/** How it stands on the button. */
export const staked = (c: Teller, my: string) => { const w = c.wager?.(); return w ? { my: `${my} · ${w.risk}`, note: w.note, disabled: !w.ok } : { my }; };
export const ready = (c: Teller): TalkChoice[] => [
  { ...staked(c, 'လာ! စမယ်'), en: 'Right. To the line!', pick: () => { c.race(); return null; } },
  { my: 'ခဏနေဦး', en: 'Not just yet', pick: () => null },
];

export interface Rival { id: FriendId; skill: number; fond?: boolean }
export interface Chapter {
  course: CourseId;
  title: T2;
  /** What it takes to go on, in one line. */
  goal: T2;
  prize: number;
  field(s: RaceState): Rival[];
  /** Finished in this place, ahead of these. */
  won(place: number, beaten: FriendId[]): boolean;
  /** At the garage, before the race. */
  open(c: Teller): TalkLine;
  /** Again, after thinking it over. */
  again: Part;
  /** On the starting line, while the camera goes round. */
  grid: Part[];
  /** Said at this share of the way round. */
  cues: [number, FriendId, string, string][];
  after(c: Teller, how: 'won' | 'helped'): TalkLine;
  lost(c: Teller): Part[];
}

export const CHAPTERS: Chapter[] = [
  {
    course: 'moat', title: ['လက်ဖက်ရည်ဖိုး ဘယ်သူရှင်းမလဲ', 'Who pays for the tea?'],
    goal: ['ဘိုဘို့ကို နိုင်အောင်မောင်းပါ', 'Finish ahead of Bo Bo'], prize: 4000,
    field: () => [{ id: 'bobo', skill: 0.8 }, { id: 'chaw', skill: 0.86 }],
    won: (_p, beaten) => beaten.includes('bobo'),
    open: (c) => tell([
      ['bobo', '“ငါ့ဆိုင်ကယ်က မန္တလေးမှာ အမြန်ဆုံးကွ။ ငါဖြတ်သွားရင် ကျုံးထဲက ငါးတွေတောင် ကြောက်လို့ ရေအောက်ငုပ်တယ်။”', '“Mine is the fastest bike in Mandalay. When I go by, even the fish in the moat duck.”'],
      ['chaw', '“ငါးတွေက နင့်အိတ်ဇောသံကို ကြောက်တာ။ ပြီးခဲ့တဲ့အပတ်က ကြက်တစ်ကောင် နင့်ကို ကျော်တက်သွားတယ်လေ။”', '“It’s your exhaust they’re scared of. Last week a chicken overtook you.”'],
      ['bobo', '“အဲ့ဒီကြက်က အရင်ထွက်တာ!”', '“That chicken had a head start!”'],
      ['lone', '“ငြိမ်ငြိမ်နေကြ။ ငါ့မှာ ဗီဒီယို သက်သေရှိတယ်။ …ဟာ။ ငါ့မျက်နှာချည်း ရိုက်မိထားတာပါလား။”', '“Quiet, both of you. I have video evidence. …Oh. It’s only my own face.”'],
      ['bobo', `“${c.name()}! မင်းပဲ ပြော။ ဒီထဲမှာ ဘယ်သူ အမြန်ဆုံးလဲ။”`, `“${c.name()}! You tell them. Who’s the fastest one here?”`],
    ], [
      say('မင်းပဲ။ ပါးစပ်လေ', 'You are. Your mouth, anyway', [
        ['bobo', '“ဟေ့ကောင်! အဲ့ဒါ ချီးကျူးတာလား၊ စော်ကားတာလား။”', '“Hey! Is that praise or an insult?”'],
        ['chaw', '“နင် မသိရင် ဒုတိယဟာပဲ။”', '“If you have to ask, it’s the second one.”'],
        ['lone', '“တော်ပြီ! ကျုံးတစ်ပတ်။ နောက်ဆုံးရောက်တဲ့လူ ဒေါ်မြင့်ဆိုင်က လက်ဖက်ရည်ကြွေး အကုန်ရှင်း။ ၁၄,၅၀၀ ကျပ်!”', '“Enough! Once round the moat. Last one home pays everybody’s tea debt. 14,500 kyat!”'],
        ['you', '“အဲ့ဒါ နင်တစ်ယောက်တည်း သောက်ထားတာ မဟုတ်လား။”', '“Isn’t that all yours, Phoe Lone?”'],
      ], ready(c), () => { c.rile('bobo'); c.trust('chaw', 1); }),
      say('ငါပေါ့။ မေးစရာလား', 'Me, obviously', [
        ['bobo', '“ဟား! ကြားလား။ လမ်းလျှောက်ရင်တောင် ခလုတ်တိုက်တဲ့ကောင်က!”', '“Ha! Listen to that. This one trips over just walking!”'],
        ['chaw', '“နင်တို့နှစ်ယောက်လုံး ငါပြင်ပေးထားတဲ့ ဆိုင်ကယ်တွေ စီးနေတာ မမေ့နဲ့။”', '“Don’t forget you’re both riding bikes I fixed.”'],
        ['lone', '“ဒါဆို ကျုံးတစ်ပတ်! နောက်ဆုံးရောက်တဲ့လူ လက်ဖက်ရည်ကြွေး ၁၄,၅၀၀ ရှင်း။ ငါက ဒိုင်မို့ မပါဘူး။”', '“Once round the moat, then! Last one home pays the 14,500 kyat tea debt. I’m the referee, so I’m exempt.”'],
      ], ready(c)),
      say('ကြက်ပဲ', 'The chicken', [
        ['chaw', '“အဲ့ဒါမှ အမှန်။”', '“Finally, an honest answer.”'],
        ['bobo', '“မင်းက ငါ့သူငယ်ချင်းနော်! ကောင်းပြီ။ ကျုံးတစ်ပတ်။ ခု! ကြက်မပါဘူး!”', '“You’re supposed to be my friend! Fine. Once round the moat. Now! No chickens!”'],
        ['lone', '“နောက်ဆုံးရောက်တဲ့လူ လက်ဖက်ရည်ကြွေး ၁၄,၅၀၀ ရှင်းရမယ်။ ကြက်ဆို သက်သာမယ်။”', '“Last one home pays the 14,500 kyat tea debt. The chicken gets a discount.”'],
      ], ready(c), () => { c.rile('bobo'); c.trust('bobo', 1); }),
    ]),
    again: ['bobo', '“ဘာလဲ၊ ကြောက်နေတာလား။ ကျုံးက မင်းကို စောင့်နေတယ်။”', '“What, scared? The moat is waiting for you.”'],
    grid: [
      ['lone', 'လမ်းကို ငါ့ဦးလေး ယာဉ်ထိန်းရဲက ဆယ်မိနစ် ပိတ်ပေးထားတယ်!', 'My uncle in the traffic police has closed the road for ten minutes!'],
      ['bobo', 'ငါ့နောက်မီးကို သေချာကြည့်ထား။ တစ်လမ်းလုံး မြင်ရမှာ။', 'Take a good look at my tail light. You’ll be seeing it all the way.'],
      ['chaw', 'နင့်နောက်မီး ပျက်နေတာ တစ်ပတ်ရှိပြီ။', 'Your tail light’s been broken for a week.'],
    ],
    cues: [
      [0.3, 'bobo', 'ဒီကွေ့က ငါ့ကွေ့! ငါ့နာမည် ထိုးထားတယ်!', 'This corner’s mine! It has my name on it!'],
      [0.62, 'chaw', 'ငါက ဘရိတ် စမ်းနေတာ။ ပြိုင်နေတာ မဟုတ်ဘူး။', 'I’m not racing. I’m only testing the brakes.'],
      [0.86, 'lone', 'မြင်ရပြီ! မြင်ရပြီ! ဘယ်သူလဲတော့ မသိဘူး!', 'I can see them! I can see them! No idea who it is!'],
    ],
    after: (c) => tell([
      ['bobo', '“ငါ လျှော့ပေးလိုက်တာ။”', '“I let you win.”'],
      ['chaw', '“နင် အော်ငိုနေတာ တစ်ဖက်ကမ်းကတောင် ကြားရတယ်။”', '“They could hear you crying from across the moat.”'],
      ['bobo', '“လေတိုက်လို့ မျက်ရည်ကျတာ! ပြီးတော့ ခွေးတစ်ကောင် ဖြတ်ပြေးတယ်။ ကြောင်လည်း ပါတယ်။”', '“That was the wind in my eyes! And a dog ran out. And a cat.”'],
      ['lone', '“ဒိုင်ရဲ့ ဆုံးဖြတ်ချက်။ ဘိုဘို ရှင်း! ငါ့အတွက် အီကြာကွေးလည်း ထပ်ထည့်။”', '“The referee has decided. Bo Bo pays! And add a fried breadstick for me.”'],
    ], [
      say('ခွေးကို ငါလည်း မြင်တယ်', 'I saw the dog too', [['bobo', '“တွေ့လား! …တကယ် မြင်တာလား။ ငါက အလကား ပြောတာ။”', '“See! …Wait, really? I made that up.”'], ['bobo', '“မင်းက ငါ့သူငယ်ချင်းအစစ်ပဲ။ ဒါပေမဲ့ နောက်တစ်ခါ ကမ်းနားလမ်းမှာ ဂုဏ်သိက္ခာ ပြန်ယူမယ်။”', '“You’re a true friend. But next time, on Strand Road, I’m taking my honour back.”']], () => c.next(), () => c.trust('bobo', 2)),
      say('ငိုချင်ရင် လက်ကိုင်ပဝါ ငှားမယ်', 'Want to borrow a handkerchief?', [['bobo', '“ကမ်းနားလမ်း။ ဒီညနေ။ နေမဝင်ခင်။ မင်း ယူလာတဲ့ လက်ကိုင်ပဝါက မင်းအတွက် ဖြစ်မယ်!”', '“Strand Road. This evening. Before the sun goes down. Bring the handkerchief, you’ll need it yourself!”']], () => c.next(), () => c.rile('bobo')),
    ]),
    lost: () => [
      ['bobo', '“မြင်လား! မြင်လား! ငါ ဘာပြောထားလဲ!”', '“See that? See that? What did I tell you!”'],
      ['chaw', '“ဘုရားရေ။ ဒီအကြောင်း နောက်ဆယ်နှစ် နားထောင်ရတော့မယ်။ ပြန်နိုင်ပေးစမ်းပါ။”', '“Heavens, we’ll be hearing about this for ten years. Please go and beat him.”'],
    ],
  },
  {
    course: 'strand', title: ['နေဝင်ချိန် ဂုဏ်သိက္ခာ', 'Honour at sunset'],
    goal: ['ပထမရအောင် မောင်းပါ', 'Come in first'], prize: 7000,
    field: () => [{ id: 'bobo', skill: 0.88 }, { id: 'chaw', skill: 0.92 }],
    won: (p) => p === 1,
    open: () => tell([], []),
    again: ['chaw', '“နေက စောင့်မနေဘူးနော်။ ကမ်းနားလမ်း သွားမှာလား၊ မသွားဘူးလား။”', '“The sun won’t wait. Strand Road, yes or no?”'],
    grid: [
      ['chaw', 'ဒီတစ်ခါတော့ ငါ ဘရိတ် မစမ်းဘူး။', 'This time I’m not testing the brakes.'],
      ['bobo', 'နင်တို့နှစ်ယောက် ပေါင်းပြီး ငါ့ကို ဝိုင်းနေတာ မဟုတ်လား!', 'You two are ganging up on me, aren’t you?'],
      ['lone', 'ပန်းတိုင်က နေဝင်ချိန်ကြည့်စင်! ငါ ကြာဆံကြော်သည်ဘေးမှာ စောင့်နေမယ်!', 'The finish is the Sunset Terrace! I’ll be waiting by the noodle seller!'],
    ],
    cues: [
      [0.3, 'bobo', 'ချောစု! နင် ငါ့ကို ဘေးတိုက်တယ်!', 'Chaw Su! You bumped me!'],
      [0.34, 'chaw', 'နင်က ငါ့ဘေးကို လာတိုက်တာ!', 'You bumped into me!'],
      [0.6, 'chaw', 'မြစ်ကို မကြည့်နဲ့! လမ်းကိုကြည့်!', 'Stop looking at the river! Look at the road!'],
      [0.88, 'lone', 'နေက အရင်ဝင်သွားတော့မယ်! မြန်မြန်!', 'The sun’s going to beat you all! Hurry!'],
    ],
    after: (c) => tell([
      ['bobo', '“ချောစုက ငါ့ကို တိုက်လို့ ရှုံးတာ!”', '“I only lost because Chaw Su hit me!”'],
      ['chaw', '“နင် လက်ပြပြီး ကောင်မလေးတွေကို ကြည့်နေလို့ ငါ့ဘက် ယိမ်းလာတာ!”', '“You were waving at some girls and swerved right into me!”'],
      ['lone', '“ဒိုင်ဆီမှာ ဗီဒီယိုရှိတယ်။ ကြာဆံကြော် ဗီဒီယို။ အရမ်းလှတယ်။”', '“The referee has video. Of the noodles. It’s beautiful.”'],
      ['bobo', '“မင်းက ငါတို့ရှေ့ကပဲ။ မင်း မြင်မှာပေါ့။ ဘယ်သူ့အမှားလဲ။”', '“You were right there. You must have seen. Whose fault was it?”'],
    ], [
      say('ဘိုဘို့အမှား', 'Bo Bo’s', [['bobo', '“ငါ့သူငယ်ချင်းက ငါ့ကို သစ္စာဖောက်ပြီ။ နေလည်း ဝင်ပြီ။ ဝမ်းနည်းစရာ။”', '“Betrayed by my own friend. And the sun has set. How sad.”']], () => c.next(), () => { c.trust('chaw', 1); c.trust('bobo', -1); }),
      say('ချောစု့အမှား', 'Chaw Su’s', [['chaw', '“အော်။ ဟုတ်လား။ နင့်ဆိုင်ကယ် ဘယ်သူပြင်ပေးနေတာလဲ ပြန်စဉ်းစား။”', '“Is that so. Remind me who fixes your bike?”'], ['bobo', '“တွေ့လား! အမှန်တရားက အနိုင်ရတယ်!”', '“See! Truth prevails!”']], () => c.next(), () => { c.trust('bobo', 1); c.trust('chaw', -1); }),
      say('ငါက ရှေ့ကမို့ ဘာမှ မမြင်ရဘူး', 'I was too far ahead to see', [['chaw', '“…”', '“…”'], ['bobo', '“…ဒီကောင့်ကို ကျုံးထဲ တွန်းချရအောင်။”', '“…Let’s push this one in the moat.”'], ['chaw', '“တစ်သက်မှာ ပထမဆုံးအကြိမ် နင်နဲ့ ငါ သဘောတူတယ်။”', '“For the first time in my life, I agree with you.”']], () => c.next(), () => { c.trust('bobo', 1); c.trust('chaw', 1); }),
    ]),
    lost: () => [
      ['chaw', '“ဒီကမ်းနားလမ်းက ငါ ငယ်ငယ်ကတည်းက စီးလာတာ။ စိတ်မကောင်းမဖြစ်နဲ့။”', '“I’ve been riding this road since I was small. Don’t take it to heart.”'],
      ['bobo', '“ဖြစ်! ဖြစ်! စိတ်မကောင်း ဖြစ်စမ်း!”', '“Do! Do take it to heart!”'],
    ],
  },
  {
    course: 'hill', title: ['တောင်ပေါ်က စိန်ခေါ်မှု', 'The challenge on the hill'],
    goal: ['သီဟကို တောင်ပေါ် အရင်ရောက်အောင်မောင်းပါ', 'Reach the top before Thiha'], prize: 12000,
    field: () => [{ id: 'thiha', skill: 0.9 }, { id: 'ye', skill: 0.84 }, { id: 'bobo', skill: 0.84 }],
    won: (_p, beaten) => beaten.includes('thiha'),
    open: () => tell([], []),
    again: ['thiha', '“တောင်က မြင့်တယ်နော်။ အသက်ရှူကျပ်ရင် ပြန်လှည့်လို့ ရတယ်။”', '“It’s a high hill. You can turn back if you get short of breath.”'],
    grid: [
      ['thiha', 'ငါ့ဆိုင်ကယ်က ဂျပန်က တိုက်ရိုက်မှာထားတာ။ မင်းဟာကရော။', 'My bike came straight from Japan. And yours?'],
      ['bobo', 'သူ့ဟာက ချောစုဆီက တိုက်ရိုက်မှာထားတာကွ!', 'Straight from Chaw Su! That’s where!'],
      ['ye', 'ကွေ့တွေများတယ်။ ချော်ကျရင် ဆေးရုံက အောက်မှာ။', 'Lots of bends. If you come off, the hospital’s at the bottom.'],
    ],
    cues: [
      [0.25, 'ye', 'ဘေးဖယ်! ဆရာလေး လာပြီ!', 'Out of the way! The young master’s coming!'],
      [0.52, 'bobo', 'ငါ သူတို့ကို စကားနဲ့ နှောင့်ယှက်ထားမယ်။ မင်းသွား!', 'I’ll distract them by talking. You go!'],
      [0.56, 'thiha', 'ဒီကောင် ပါးစပ်ပိတ်လို့ မရဘူးလား!', 'Does that one ever shut up?'],
      [0.85, 'chaw', 'နောက်ဆုံးကွေ့! ဂီယာ မချနဲ့! ဆွဲ!', 'Last bend! Don’t change down! Pull!'],
    ],
    after: (c) => tell([
      ['thiha', '“…တောင်ပေါ်က လမ်းကျဉ်းလို့ပါ။”', '“…The road was too narrow.”'],
      ['bobo', '“ဟေး! အဲ့ဒါ ငါ့ဆင်ခြေပုံစံ! မူပိုင်ခွင့် ရှိတယ်!”', '“Hey! That’s my kind of excuse! I own the copyright!”'],
      ['thiha', '“ဆိုင်ကယ်က ကလေးကစားစရာ။ ကားနဲ့ လာခဲ့။ ကျုံးဘုရင်ဖလား နိုင်ရင် ဂိုဒေါင်ကြွေး သိန်း ၃၀ စာရွက်ကို မင်းတို့ရှေ့မှာ ဆုတ်ပစ်မယ်။”', '“Bikes are toys. Bring a car. Win the Moat Cup, and I’ll tear up the garage’s debt, all three million, in front of you.”'],
      ['thiha', '“ရှုံးရင်တော့ ဒီဆိုင်နေရာမှာ ငါတို့ ကားပြခန်း ဆောက်မယ်။ ချောစုက အဲ့ဒီမှာ လာလုပ်ပေါ့။”', '“Lose, and our showroom goes up where the garage stands. Chaw Su can come and work in it.”'],
      ['chaw', '“ငါ့ကို လောင်းကြေးထဲ မထည့်နဲ့။ …ဒါပေမဲ့ ဆုတ်မယ့်စာရွက်ကိုတော့ ကြည့်ချင်တယ်။”', '“Leave me out of your bets. …Though I would like to see that paper torn.”'],
      ['sein', '“ကား လိုတယ်ဆိုရင်… လာ။ ဆိုင်နောက်က မိုးကာအောက်မှာ အနှစ်သုံးဆယ် အိပ်နေတာ တစ်စီး ရှိတယ်။”', '“If it’s a car you need… come. There’s one that has been asleep under a tarpaulin behind the shop for thirty years.”'],
    ], () => c.next()),
    lost: () => [
      ['thiha', '“ပြောသားပဲ။ တောင်က မြင့်တယ်လို့။”', '“I did say it was a high hill.”'],
      ['bobo', '“သူ ပြုံးနေတဲ့ပုံ ငါ မကြည့်ရက်ဘူး။ ထပ်တက်မယ်! အခု!”', '“I can’t bear that smile. Up again! Now!”'],
    ],
  },
  {
    course: 'blocks', title: ['ရွှေဟင်္သာ နိုးလာပြီ', 'The Golden Hintha wakes'],
    goal: ['ဒုတိယအထိ ဝင်ပါ', 'Finish in the first two'], prize: 16000,
    field: () => [{ id: 'thiha', skill: 0.88 }, { id: 'ye', skill: 0.8 }, { id: 'chaw', skill: 0.78 }],
    won: (p) => p <= 2,
    open: (c) => tell([
      ['sein', 'မိုးကာကို ဆွဲဖယ်လိုက်တယ်။ ဖုန်တွေကြားက ရွှေရောင်ကားဟောင်းတစ်စီး။\n“ရွှေဟင်္သာ။ ကျုံးပတ်မှာ သူ့ကို ဘယ်သူမှ မမီခဲ့ဘူး။”', 'He pulls the tarpaulin away. Under the dust is an old car the colour of gold.\n“The Golden Hintha. Nobody on the moat road ever caught her.”'],
      ['chaw', '“အဖေ နောက်ဆုံးပွဲမှာ ရှုံးခဲ့တာလေ။ ဘာလို့လဲဆိုတာ ဘယ်တော့မှ မပြောဘူး။”', '“You lost your last race, Father. You never say why.”'],
      ['sein', '“ရပ်လိုက်လို့။ ဒါပဲ။ ကဲ၊ ဘယ်သူ မောင်းမလဲ။”', '“Because I stopped. That’s all. Now, who’s driving?”'],
      ['bobo', '“ငါ! ငါ! ငါ ဆယ်နှစ်လုံးလုံး အိပ်မက်မက်ခဲ့တာ! ကားထဲမှာ သီချင်းဆိုဖို့တောင် ရွေးပြီးပြီ!”', '“Me! Me! I’ve dreamed of this for ten years! I’ve even picked the songs!”'],
      ['sein', `“${c.name()} မောင်းမယ်။”`, `“${c.name()} will drive.”`],
      ['bobo', '“…အော်။ …ရပါတယ်။ ငါ့ဘာသာ… တံခါးဖွင့်ပေးမယ်။”', '“…Oh. …That’s fine. I’ll just… open the door for you.”'],
    ], [
      say('ဘိုဘို၊ မင်းက ငါ့လေယာဉ်မှူးပဲ', 'Bo Bo, you’re my co-pilot', [['bobo', '“…တကယ်လား။ ဒါဆို ငါ သီချင်းဆိုမယ်။ အကျယ်ကြီး။”', '“…Really? Then I’m singing. Loudly.”'], ['chaw', '“မဆိုနဲ့။ ငါလည်း တစ်စီး မောင်းမယ်။ ဘယ်ညာကို ငါ လှမ်းပြောပေးမယ်။”', '“You are not. I’m taking a car of my own, and I’ll call out the bends.”']], ready(c), () => c.trust('bobo', 2)),
      say('အိပ်မက်က အခမဲ့ပဲလေ', 'Dreaming is free', [['bobo', '“ဟားဟား။ ရယ်ရတယ်။”', '“Ha ha. Very funny.”'], ['chaw', '“သူ မရယ်ဘူးနော်။ သတိထား။”', '“He isn’t laughing, you know. Careful.”']], ready(c), () => c.trust('bobo', -2)),
    ]),
    again: ['sein', '“ဟင်္သာက အရှိန်ကို မကြောက်ဘူး။ ကွေ့ကိုပဲ ရိုသေတယ်။ ကွေ့ခါနီး လျှော့၊ ကွေ့ပြီးမှ နင်း။”', '“The Hintha isn’t afraid of speed. She respects a corner. Slow before it, and put your foot down after.”'],
    grid: [
      ['thiha', 'ပြတိုက်က ခိုးလာတာလား။', 'Did you steal that from a museum?'],
      ['chaw', 'ပြတိုက်က ကားကို ရှုံးရင် ပိုရှက်ရမှာနော်။', 'It’ll be more embarrassing to lose to it, then.'],
      ['lone', 'နှစ်ပတ်! ရေတွက်တာ ငါ့တာဝန်! …တစ်ပြီးရင် ဘာလဲ။', 'Two laps! I’m counting! …What comes after one?'],
    ],
    cues: [
      [0.2, 'ye', 'အဘိုးကြီးကား! လမ်းဘေးကပ်!', 'Grandpa’s car! Pull over!'],
      [0.5, 'lone', 'တစ်ပတ်ပြီးပြီ! ဒါမှမဟုတ် နှစ်ပတ်! ဆက်မောင်း!', 'That’s one lap! Or two! Keep going!'],
      [0.72, 'sein', 'ငါ့ဟင်္သာ အသံ… အနှစ်သုံးဆယ် မကြားရတာ။', 'That sound… thirty years since I heard my Hintha.'],
      [0.9, 'chaw', 'နောက်ဆုံးကွေ့ပြီးရင် အကုန်နင်း!', 'After the last bend, give it everything!'],
    ],
    after: (c) => tell([
      ['lone', '“ရွှေဟင်္သာ ပြန်လာပြီ! တစ်မြို့လုံး ပြောနေကြပြီ!”', '“The Golden Hintha is back! The whole town is talking!”'],
      ['', 'လူတွေ မင်းကို ဝိုင်းဓာတ်ပုံရိုက်နေတယ်။ ဘိုဘို တစ်ယောက်တည်း ဘေးမှာ ရပ်နေတယ်။', 'Everyone crowds round to take your picture. Bo Bo stands off to one side by himself.'],
      ['bobo', '“ငါတို့ ဆယ်နှစ်သားကတည်းက အတူတူ ပြိုင်လာတာ။ အခု မင်းနာမည်ပဲ အော်နေကြတယ်။ ငါ့နာမည် တစ်ယောက်မှ မခေါ်ဘူး။”', '“We’ve raced together since we were ten. Now it’s your name they shout. Nobody calls mine.”'],
    ], [
      say('မင်းမရှိရင် ငါ ဒီမှာ ရှိမှာ မဟုတ်ဘူး', 'I wouldn’t be here without you', [
        ['bobo', '“…သိပါတယ်။ ဒါပေမဲ့ ငါလည်း တစ်ခါလောက် ရှေ့မှာ ရှိချင်တယ်။ သီဟက ငါ့ကို ကားတစ်စီး ပေးမယ်တဲ့။”', '“…I know. But just once I want to be the one in front. Thiha’s offered me a car.”'],
        ['chaw', '“ဘာ! နင် သူ့ဘက် သွားမလို့လား!”', '“What! You’re going over to him?”'],
        ['bobo', '“ပွဲတစ်ပွဲတည်းပဲ။ ပုသိမ်ကြီးလမ်း။ လမ်းပေါ်မှာ တွေ့မယ်… သူငယ်ချင်း။”', '“One race. The Pathein Gyi road. See you on it… friend.”'],
      ], () => c.next(), () => c.trust('bobo', 2)),
      say('မင်းလည်း နိုင်အောင်မောင်းလေ', 'Then drive faster', [
        ['bobo', '“အေး။ မောင်းမယ်။ သီဟရဲ့ ကားနဲ့ မောင်းမယ်!”', '“Fine. I will. In Thiha’s car!”'],
        ['chaw', `“နင်လည်း! ${c.name()}လည်း! နှစ်ယောက်လုံး ဦးနှောက်မရှိဘူး!”`, `“You! And ${c.name()} too! Not a brain between you!”`],
        ['bobo', '“ပုသိမ်ကြီးလမ်းမှာ တွေ့မယ်။”', '“See you on the Pathein Gyi road.”'],
      ], () => c.next(), () => c.trust('bobo', -2)),
    ]),
    lost: () => [
      ['ye', '“ပြတိုက်ကို ပြန်ပို့လိုက်တော့။”', '“Send it back to the museum.”'],
      ['sein', '“ဟင်္သာက မင်းကို လေ့လာနေတုန်းပဲ။ နောက်တစ်ခေါက်။”', '“She’s still getting to know you. Once more.”'],
    ],
  },
  {
    course: 'highway', title: ['မိုးရေထဲက သူငယ်ချင်း', 'A friend in the rain'],
    goal: ['သီဟကို နိုင်အောင်မောင်းပါ', 'Finish ahead of Thiha'], prize: 20000,
    field: () => [{ id: 'thiha', skill: 0.92 }, { id: 'bobo', skill: 0.95 }, { id: 'ye', skill: 0.84 }],
    won: (_p, beaten) => beaten.includes('thiha'),
    open: (c) => tell([
      ['', 'မိုးတွေ ရွာနေတယ်။ ဘိုဘို့ခုံက လွတ်နေတယ်။', 'It is raining. Bo Bo’s stool is empty.'],
      ['lone', '“သူမရှိတော့ ငြင်းစရာ မရှိဘူး။ တိတ်လွန်းလို့ ငါ နှစ်ယောက်စာ ငြင်းကြည့်သေးတယ်။ မရဘူး။”', '“There’s nobody to argue with. It’s so quiet I tried doing both sides myself. It isn’t the same.”'],
      ['chaw', '“ငါ မနက်က သီဟတို့ဆိုင်ရှေ့ ဖြတ်ခဲ့တယ်။ ဘိုဘို့ကို ပေးတဲ့ကားက ရေတိုင်ကီ ယိုနေတာ။ သူ့ကို ဘယ်သူမှ မပြောဘူး။”', '“I passed Thiha’s place this morning. The car they gave Bo Bo has a leaking radiator. Nobody’s told him.”'],
      ['you', '“မင်း ပြောလိုက်လား။”', '“Did you?”'],
      ['chaw', '“သူ ငါ့ဖုန်း မကိုင်ဘူး။ …ငါ စိတ်ပူတာ မဟုတ်ဘူးနော်။ စက်ကို နှမြောတာ။”', '“He won’t pick up. …I’m not worried about him. It’s the engine I feel sorry for.”'],
      ['sein', `“${c.name()}။ လမ်းက ချော်တယ်။ ပွဲတစ်ပွဲမှာ ပထမရတာထက် ပိုအရေးကြီးတာ တစ်ခုခု တွေ့ရင်… မင်း ဘာသာ သိလိမ့်မယ်။”`, `“${c.name()}. The road is slippery. If you should meet something on it that matters more than coming first… you’ll know it.”`],
    ], ready(c)),
    again: ['chaw', '“မိုးက ရပ်မယ့်ပုံ မပေါ်ဘူး။ သွားစို့။”', '“This rain isn’t stopping. Let’s go.”'],
    grid: [
      ['bobo', 'ဒီနေ့ ငါ့ကို မစောင့်နဲ့။', 'Don’t wait for me today.'],
      ['thiha', 'သူငယ်ချင်းအချင်းချင်း ပြိုင်တာ ကြည့်ကောင်းမယ်။', 'Friend against friend. This should be worth watching.'],
      ['chaw', 'လမ်းစိုနေတယ်။ ဘရိတ် စောစောနင်း။', 'The road’s wet. Brake early.'],
    ],
    cues: [
      [0.16, 'bobo', 'ကြည့်! ငါ ရှေ့ရောက်နေပြီ! …ဘယ်သူမှ မငြင်းကြတော့ဘူးလား။', 'Look! I’m in front! …Isn’t anybody going to argue?'],
      [0.34, 'chaw', 'ဘိုဘို့ကားက ရေငွေ့တွေ ထွက်နေပြီ!', 'There’s steam coming out of Bo Bo’s car!'],
    ],
    after: (c, how) => (how === 'helped' ? tell([
      ['bobo', '“မင်း… ရပ်လိုက်တာလား။ သီဟက ရှေ့မှာ! မင်း ရှုံးသွားမှာပေါ့!”', '“You… stopped? Thiha’s up ahead! You’re going to lose!”'],
      ['you', '“ကြက်တစ်ကောင် ကျော်တက်သွားတာ ကြည့်ချင်လို့။”', '“I wanted to see if a chicken would overtake you.”'],
      ['bobo', '“…ဟားဟားဟား! ရေတိုင်ကီ ပေါက်သွားတာ။ သူတို့ သိသိကြီးနဲ့ ပေးတာ။ ငါ… ငါ မှားသွားတယ်ကွာ။”', '“…Ha! Ha ha! The radiator’s gone. They knew when they gave it to me. I… I got it wrong, didn’t I.”'],
      ['sein', '“အနှစ်သုံးဆယ်က ငါလည်း ဒီလမ်းပေါ်မှာ ရပ်ခဲ့တယ်။ လဲနေတဲ့လူက ငါ့ပြိုင်ဘက်။ ပွဲရှုံးတယ်။ တစ်ခါမှ နောင်တ မရဘူး။”', '“Thirty years ago I stopped on this same road. The man in the ditch was the one I was racing. I lost. I have never been sorry.”'],
      ['chaw', '“အဲ့ဒါ ဘယ်သူလဲ အဖေ။”', '“Who was he, Father?”'],
      ['sein', '“…နောက်မှ ပြောမယ်။ ပွဲတစ်ပွဲ ကျန်သေးတယ်။”', '“…Another time. There’s a race left to run.”'],
      ['bobo', '“ငါလည်း ပါမယ်။ ဒီတစ်ခါ မင်းဘက်က။ ရဲကြီးကို ငါ့ကို ပေး!”', '“And I’m in it. On your side this time. Leave Ye Gyi to me!”'],
    ], () => c.next()) : tell([
      ['lone', '“နိုင်ပြီ! သီဟ မျက်နှာကြည့်! …ဘိုဘိုရော?”', '“We won! Look at Thiha’s face! …Where’s Bo Bo?”'],
      ['', 'နာရီဝက်ကြာမှ ဘိုဘို ရောက်လာတယ်။ လမ်းလျှောက်ပြီး။ တစ်ကိုယ်လုံး ရွှဲလို့။', 'Half an hour later Bo Bo arrives. On foot. Wet through.'],
      ['bobo', '“ရေတိုင်ကီ ပေါက်သွားတာ။ မင်းကား ဖြတ်သွားတာ မြင်လိုက်တယ်။”', '“The radiator went. I saw your car go by.”'],
    ], [
      say('ငါ ရပ်ခဲ့သင့်တာ။ တောင်းပန်တယ်', 'I should have stopped. I’m sorry', [
        ['bobo', '“…လက်ဖက်ရည် တစ်ခွက်။ အီကြာကွေး နှစ်ချောင်း။ ဒါဆို စဉ်းစားမယ်။”', '“…One tea. Two breadsticks. Then I’ll think about it.”'],
        ['chaw', '“သူ ပြန်လာပြီ။ ငါ မငိုဘူးနော်။ မိုးရေ။”', '“He’s back. I’m not crying. It’s the rain.”'],
        ['bobo', '“နောက်ဆုံးပွဲမှာ ငါလည်း ပါမယ်။ မင်းဘက်က။”', '“I’m driving in the last one too. On your side.”'],
      ], () => c.next(), () => c.trust('bobo', 3)),
      say('ပြိုင်ပွဲဆိုတာ ဒီလိုပဲ', 'That’s racing', [
        ['bobo', '“အေး။ ဟုတ်မှာပေါ့။”', '“Yes. I suppose it is.”'],
        ['sein', '“ပြိုင်ပွဲတိုင်းမှာ နိုင်တဲ့လူ တစ်ယောက်ရှိတယ်။ သူငယ်ချင်းကတော့ ပွဲတိုင်းမှာ မရှိဘူး။”', '“There’s a winner in every race. There isn’t always a friend.”'],
      ], () => c.next(), () => c.trust('bobo', -3)),
    ])),
    lost: () => [
      ['thiha', '“မိုးရေထဲမှာ ဟင်္သာက ရေကူးရမှာလေ။ ဘာလို့ ဒီလောက် နှေးလဲ။”', '“I thought a hintha was a water bird. Why so slow?”'],
      ['chaw', '“ဘိုဘို လမ်းဘေးမှာ ရပ်နေတာ မြင်လိုက်လား။ …ထပ်သွားမယ်။”', '“Did you see Bo Bo at the roadside? …We’re going again.”'],
    ],
  },
  {
    course: 'king', title: ['ကျုံးဘုရင်', 'King of the Moat'],
    goal: ['ပထမရအောင် မောင်းပါ။ ဂိုဒေါင်က ဒီပွဲပေါ်မှာ', 'Come in first. The garage depends on it'], prize: 50000,
    field: (s) => (sides(s) ? [{ id: 'thiha', skill: 0.96 }, { id: 'ye', skill: 0.82 }, { id: 'bobo', skill: 0.85 }] : [{ id: 'thiha', skill: 0.97 }, { id: 'ye', skill: 0.92 }]),
    won: (p) => p === 1,
    open: (c) => tell([
      ['', 'ည။ ကျုံးရေပြင်ပေါ်မှာ မီးတွေ လှုပ်နေတယ်။ တစ်မြို့လုံး လမ်းဘေးမှာ လာစောင့်နေကြတယ်။', 'Night. The lights tremble on the moat. Half the town has come to stand along the road.'],
      ['thiha', '“စာရွက် ပါလာတယ်။ သိန်း ၃၀။ ငါနိုင်ရင် မနက်ဖြန် ဒီဆိုင်ကို ဖြိုမယ်။”', '“I’ve brought the paper. Three million. If I win, this shop comes down tomorrow.”'],
      ['lone', '“ဒိုင်အနေနဲ့ ငါ ဘက်မလိုက်ရဘူး။ ဒါပေမဲ့ မင်း ရှုံးပါစေလို့ ဆုတောင်းခဲ့တယ်။”', '“As referee I can’t take sides. But I did pray for you to lose.”'],
      ...(sides(c.s) ? [
        ['bobo', '“ရဲကြီးကို ငါ ကိုင်မယ်။ ငါ သူ့ရှေ့မှာ အနှေးဆုံးမောင်းမယ်။ ငါ့ပါရမီပဲ။”', '“I’ll take care of Ye Gyi. I’ll get in front of him and go as slowly as I can. It’s my gift.”'],
        ['chaw', '“ဆယ်နှစ်အတွင်း နင် ပထမဆုံး မှန်တဲ့စကား ပြောတာ။”', '“That’s the first true thing you’ve said in ten years.”'],
      ] as Part[] : [
        ['chaw', '“ဘိုဘို မလာဘူး။ သူ့ခုံမှာ သူ့ဆိုင်ကယ်သော့ပဲ ထားခဲ့တယ်။”', '“Bo Bo hasn’t come. He just left his bike key on his stool.”'],
        ['you', '“…ငါတို့ဘာသာ နိုင်ရမှာပေါ့။”', '“…Then we’ll have to win it on our own.”'],
      ] as Part[]),
      ['sein', '“ဟင်္သာက လမ်းသိပြီးသား။ မင်းက သူ့ကို ယုံလိုက်ရုံပဲ။”', '“The Hintha knows the way. All you have to do is trust her.”'],
    ], ready(c)),
    again: ['sein', '“ညက ရှည်သေးတယ်။ အသက်ရှူ။ ပြီးမှ မောင်း။”', '“The night is long. Breathe. Then drive.”'],
    grid: [
      ['thiha', 'ဒီလမ်းက ငါ့လမ်း။ ဒီညကစပြီး။', 'This road is mine. As of tonight.'],
      ['chaw', 'လမ်းက ဘယ်သူ့ဟာမှ မဟုတ်ဘူး။ ဆိုင်ကတော့ ငါတို့ဟာ။', 'The road is nobody’s. The shop is ours.'],
      ['lone', 'သုံး၊ နှစ်၊ တစ်! …မဟုတ်သေးဘူး၊ လေ့ကျင့်တာ။', 'Three, two, one! …Not yet, I’m practising.'],
    ],
    cues: [
      [0.12, 'thiha', 'အဲ့ဒီသံတိုသံစ ငါ့မှန်ထဲမှာ ဘာလုပ်နေတာလဲ!', 'What’s that heap of scrap doing in my mirror?'],
      [0.6, 'sein', 'အခုပဲ။ သူ့ကို လွှတ်ပေးလိုက်။', 'Now. Let her run.'],
      [0.7, 'chaw', 'ကျုံးမြောက်ဘက်! အရှိန်ထိန်း၊ ကွေ့ကြီးလာမယ်!', 'North side of the moat! Steady, there’s a big bend coming!'],
      [0.86, 'lone', 'ကမ်းနားလမ်း ရောက်ပြီ! ကြာဆံကြော်သည်ကိုပါ နှုတ်ဆက်ပေး!', 'You’re on Strand Road! Say hello to the noodle seller!'],
      [0.955, 'chaw', 'ဂိုဒေါင်မီးတွေ မြင်ရပြီ! နင်း! နင်း!', 'I can see the garage lights! Go! Go!'],
    ],
    after: (c) => tell([
      ['lone', `“ကျုံးဘုရင်က… ${c.name()}!!! ငါ ဘက်လိုက်ပြီ! ဂရုမစိုက်ဘူး!”`, `“The King of the Moat is… ${c.name()}!!! I’m taking sides! I don’t care!”`],
      ...(sides(c.s) ? [['bobo', '“ရဲကြီးကို ငါ မိနစ်ဝက် ပိတ်ထားခဲ့တာ! သူ ဟွန်းတီးလွန်းလို့ ဘက်ထရီကုန်သွားပြီ!”', '“I held Ye Gyi up for half a minute! He honked so much his battery died!”'] as Part]
        : [['bobo', '“…နိုင်သွားတာပဲ။ ငါ? ငါ တံတိုင်းနောက်က ကြည့်နေတာ။ အစကတည်းက။ အသံတောင် ဝင်သွားပြီ။”', '“…You did it. Me? I was watching from behind the wall. The whole time. I’ve shouted myself hoarse.”'] as Part]),
      ['thiha', '“…ကတိက ကတိပဲ။” သူ စာရွက်ကို ထုတ်တယ်။ နောက်ကျောမှာ လက်ရေးဟောင်းတစ်ကြောင်း။', '“…A promise is a promise.” He takes out the paper. On the back is one line in an old hand.'],
      ['thiha', '“‘၁၉၉၆။ စိန်ဝင်းကို အသက်တစ်ချောင်း အကြွေးတင်တယ်။’ …ဒါ ငါ့အဖေ့လက်ရေး။”', '“‘1996. I owe Sein Win a life.’ …This is my father’s writing.”'],
      ['sein', '“မင်းအဖေ ကားမှောက်ပြီး မြောင်းထဲမှာ။ ငါ ရပ်လိုက်တယ်။ သူ ကျေးဇူးတင်စကား ဘယ်တော့မှ မပြောဖြစ်ခဲ့ဘူး။”', '“Your father’s car was upside down in the ditch. I stopped. He never did find a way to say thank you.”'],
      ['thiha', 'သူ စာရွက်ကို ဖြည်းဖြည်းချင်း ဆုတ်လိုက်တယ်။\n“…ငါက အကြွေးပြန်တောင်းနေတာ။ တကယ်က ငါတို့က ဆပ်ရမှာ။”', 'Slowly, he tears it across.\n“…Here I was collecting a debt. And all the time it was ours to pay.”'],
    ], [
      say('လာ။ လက်ဖက်ရည် သောက်မယ်', 'Come on. Have some tea with us', [
        ['thiha', '“…ငါ့ကိုလား။”', '“…Me?”'],
        ['bobo', '“နေဦး! သူ ငါ့ကို ရေယိုတဲ့ကား ပေးတာလေ!”', '“Wait! He gave me a leaking car!”'],
        ['chaw', '“ဒါဆို သူ ရှင်း။”', '“Then he can pay.”'],
        ['thiha', '“ကတ်နဲ့ ရလား။”', '“Do they take cards?”'],
        ['lone', '“လက်ဖက်ရည်ဆိုင်မှာ? ဟားဟားဟား! …ဒါဆို ဘယ်သူရှင်းမလဲ။”', '“At a tea shop? Ha ha ha! …So who’s paying?”'],
        ['bobo', '“ပြိုင်မယ်! ကျုံးတစ်ပတ်! နောက်ဆုံးလူ ရှင်း!”', '“Race for it! Once round the moat! Last one pays!”'],
        ['', 'ဇာတ်လမ်း ပြီးပါပြီ။ ငြင်းခုံတာကတော့ ဘယ်တော့မှ မပြီးဘူး။', 'That is the end of the story. The arguing never ends.'],
      ], () => c.finish('tea')),
      say('စာရွက် ဆုတ်ပြီးရင် ပြန်လို့ရပြီ', 'You’ve torn it up. You can go now', [
        ['thiha', '“…အေး။ ထိုက်ပါတယ်။” ရွှေဝါရောင်ကားလေး ညထဲ ဖြည်းဖြည်း ထွက်သွားတယ်။', '“…Yes. I’ve earned that.” The yellow car pulls slowly away into the night.'],
        ['sein', '“တစ်နေ့ သူ ပြန်လာလိမ့်မယ်။ သူ့အဖေလို အနှစ်သုံးဆယ်တော့ မကြာပါစေနဲ့။”', '“He’ll be back some day. I only hope it doesn’t take him thirty years, like his father.”'],
        ['bobo', '“ကဲ၊ လက်ဖက်ရည်! ဘယ်သူရှင်းမလဲ။ …ဘာလို့ ငါ့ကို ကြည့်ကြတာလဲ။”', '“Right, tea! Who’s paying? …Why is everyone looking at me?”'],
        ['', 'ဇာတ်လမ်း ပြီးပါပြီ။ ငြင်းခုံတာကတော့ ဘယ်တော့မှ မပြီးဘူး။', 'That is the end of the story. The arguing never ends.'],
      ], () => c.finish('alone')),
    ]),
    lost: () => [
      ['thiha', '“မနက်ဖြန် ကိုးနာရီ မြေထိုးစက် လာမယ်။”', '“The digger comes at nine tomorrow.”'],
      ['lone', '“နေဦး! ဒိုင်က ဝီစီမှုတ်ဖို့ မေ့သွားတယ်! ပွဲ ပျက်တယ်! ပြန်ပြိုင်!”', '“Wait! The referee forgot to blow the whistle! It doesn’t count! Run it again!”'],
    ],
  },
];
/** Bo Bo is on the player's side at the last. */
export function sides(s: RaceState) { return s.helped || (s.trust.bobo ?? 0) >= 2; }

// the two scenes that grow out of the one before
CHAPTERS[1].open = (c) => tell([
  ['chaw', '“ဘိုဘို မနက်ကတည်းက ဆိုင်ကယ် ရေဆေးနေတာ။ လေးခါ။”', '“Bo Bo has washed his bike since this morning. Four times.”'],
  ['bobo', '“ဖုန်က အလေးချိန်ရှိတယ်! သိပ္ပံကွ!”', '“Dust has weight! It’s science!”'],
  ['chaw', '“ဒါဆို နင့်မာနကိုပါ ဆေးချခဲ့။ အဲ့ဒါက ပိုလေးတယ်။”', '“Then wash off your pride. That weighs more.”'],
  ['lone', '“ကမ်းနားလမ်း။ နေဝင်ချိန်ကြည့်စင်အထိ။ နိုင်တဲ့လူကို ရှုံးတဲ့လူတွေက ကြာဆံကြော် ကျွေး။ ဒိုင်ကိုလည်း ကျွေး။”', '“Strand Road, as far as the Sunset Terrace. The losers buy the winner noodles. And the referee.”'],
], [
  say('ငါ ဗိုက်မဆာဘူး၊ ဒါပေမဲ့ နိုင်မယ်', 'I’m not hungry, but I’ll win', [['bobo', '“ဒါဆို မင်းရှုံးရင် ငါ့အတွက် နှစ်ပွဲ!”', '“Then if you lose, two plates for me!”']], ready(c)),
  say('ချောစု၊ သူ့ဘရိတ်ကြိုး ဖြတ်ထားလား', 'Chaw Su, did you cut his brakes?', [['bobo', '“ဘာ!”', '“What?!”'], ['chaw', '“မဖြတ်ပါဘူး။ …သူ တစ်ခါမှ မသုံးလို့ မလိုဘူး။”', '“No. …He never uses them, so there’s no point.”']], ready(c), () => { c.rile('bobo'); c.trust('chaw', 1); }),
]);
CHAPTERS[2].open = (c) => tell([
  ...YELLOW_CAR,
  ['ye', '“ဒီဂိုဒေါင်က သေးလိုက်တာ။ ကားပြခန်းလုပ်ရင် ရှေ့ပိုင်းပဲ ရမယ်။”', '“What a poky little place. It’ll only do for the front of the showroom.”'],
  ['chaw', '“သီဟ။ ဘာလာလုပ်တာလဲ။”', '“Thiha. What do you want?”'],
  ['thiha', '“လာကြည့်တာ။ တောင်ပေါ် အရင်ရောက်တဲ့လူ စကားပြောခွင့်ရှိတယ်။ ကျန်တဲ့လူ နားထောင်။”', '“To look round. Whoever’s first up the hill gets to talk. The rest can listen.”'],
  ['bobo', '“ဒါဆို ငါ့အတွက် အရမ်းအရေးကြီးတဲ့ပွဲပဲ!”', '“Then this is the most important race of my life!”'],
], ready(c));

const YELLOW_CAR: Part[] = [
  ['', 'အဝါရောင် ကားသစ်တစ်စီး ဂိုဒေါင်ရှေ့မှာ ရပ်လာတယ်။ မှန် တစ်ဝက်ပဲ ချတယ်။', 'A new yellow car stops outside the garage. The window comes down half way.'],
  ['thiha', '“ဦးစိန်ဝင်း ရှိလား။ အဖေက ဒီဂိုဒေါင်ရဲ့ အကြွေးစာချုပ်ကို ဘဏ်ကနေ ဝယ်လိုက်ပြီ။ သိန်း ၃၀။ လကုန်။”', '“Is U Sein Win in? My father has bought this garage’s debt from the bank. Three million kyat. By the end of the month.”'],
  ['bobo', '“သိန်း ၃၀! ငါ လက်ဖက်ရည်ဖိုး ၁၄,၅၀၀ တောင် မရှင်းနိုင်သေးဘူး!”', '“Three million! I still haven’t paid the 14,500 for tea!”'],
];

// ---------------------------------------------------------------------------
// Lost, whoever said what

export const lostEnd = (c: Teller): TalkChoice[] => [
  { ...staked(c, 'ထပ်ပြိုင်မယ်!'), en: 'Again!', pick: () => { c.race(); return null; } },
  { my: 'ခဏနားမယ်', en: 'Give me a minute', pick: () => null },
];

// ---------------------------------------------------------------------------
// Shouted over the engines

export type Moment = 'start' | 'pass' | 'passed' | 'crash' | 'slip' | 'drift' | 'behind' | 'lead' | 'close' | 'draft';
type Shouts = Partial<Record<Moment, T2[]>>;
/** 'pass' is the player going past them; 'passed' is them going past the player. */
export const SHOUTS: Record<FriendId, Shouts> = {
  bobo: {
    start: [['သွားပြီ! နောက်မှာ ဖုန်စားနေကြ!', 'I’m off! Enjoy the dust!'], ['ကြက် မပါဘူးနော်!', 'No chickens this time!']],
    pass: [['ဟေ့! တန်းစီလေ!', 'Hey! There’s a queue!'], ['အဲ့ဒါ ညစ်တာ! ဘယ်လိုညစ်လဲတော့ မသိဘူး!', 'That’s cheating! I don’t know how, but it is!'], ['ငါ့ဖိနပ် ကျကျန်ခဲ့လို့!', 'I dropped a sandal!'], ['ငါ လျှော့ပေးတာ!', 'I’m letting you!']],
    passed: [['တွေ့မယ်! နောက်ဘဝမှာ!', 'See you! In your next life!'], ['ငါ့နောက်မီး လှလား!', 'How do you like my tail light?'], ['လက်ဖက်ရည်ဖိုး ပြင်ထား!', 'Get your tea money ready!']],
    crash: [['လမ်းက အဲ့ဒီဘက်မှာ မဟုတ်ဘူး!', 'The road isn’t over there!'], ['တိုင်ကို တောင်းပန်လိုက်!', 'Say sorry to that wall!']],
    slip: [['မဟုတ်ဘူး! ဒါ စတိုင်!', 'No, no! That was style!'], ['လမ်းက ရွေ့သွားတာ!', 'The road moved!']],
    close: [['ငါ့ကို မတိုက်နဲ့! ဆေးသုတ်ထားတာ ခုမှခြောက်တာ!', 'Don’t touch! The paint’s only just dry!']],
  },
  chaw: {
    start: [['ဂီယာတွေ ငါ့ကို ဒုက္ခမပေးနဲ့နော်။', 'Be kind to those gears. I have to fix them.']],
    pass: [['မဆိုးဘူး။ ငါပြင်ထားလို့။', 'Not bad. I did tune it.'], ['နင့်အိတ်ဇောသံ မှားနေတယ်။ နောက်မှ ပြင်မယ်။', 'Your exhaust sounds wrong. I’ll look at it later.']],
    passed: [['ဘရိတ် စမ်းနေတုန်းပဲ။', 'Still only testing the brakes.'], ['ဆီ လိုရင် ပြောနော်။', 'Let me know if you need oil.']],
    crash: [['အဲ့ဒါ ၈,၀၀၀ ကျပ်ဖိုး!', 'That’s 8,000 kyat’s worth!'], ['ငါ့အလုပ်တွေ တိုးနေပြီ!', 'You’re making work for me!']],
    drift: [['အဲ့ဒါ ဘယ်က သင်လာတာလဲ!', 'Where did you learn that?'], ['တာယာ! တာယာဖိုး!', 'The tyres! Think of the tyres!']],
    slip: [['…ဘယ်သူမှ မမြင်လိုက်ဘူး။', '…Nobody saw that.']],
    behind: [['ကွေ့ခါနီး လျှော့၊ ကွေ့ပြီးမှ နင်း!', 'Slow before the bend, power after it!'], ['သူတို့နောက်က လေကွယ်ထဲ ဝင်!', 'Tuck in behind them, out of the wind!']],
    lead: [['ရှေ့ဆုံးပဲ! နောက်မကြည့်နဲ့!', 'You’re in front! Don’t look back!']],
    draft: [['လေကွယ် ရပြီ! ခုကျော်!', 'You’ve got the tow! Go past now!']],
  },
  lone: {
    start: [['စပြီ! …ငါ အလံ မမြှောက်ရသေးဘူး!', 'They’re off! …I hadn’t raised the flag!']],
    lead: [['ရှေ့ဆုံးက… နေဦး၊ ငါ့မျက်မှန်… ဟုတ်တယ် မင်းပဲ!', 'In front is… wait, my glasses… yes, it’s you!']],
    behind: [['ဘာမှမဖြစ်ဘူး! နောက်ဆုံးလူလည်း လူပဲ!', 'Never mind! The last one home is still a person!']],
    drift: [['အိုး! ငါ့မုန့် လွတ်ကျသွားပြီ!', 'Ooh! I dropped my snack!']],
    crash: [['ဒိုင်က မမြင်လိုက်ဘူး!', 'The referee saw nothing!']],
  },
  sein: { behind: [['စိတ်မလောနဲ့။ ကွေ့တိုင်းမှာ အခွင့်အရေးရှိတယ်။', 'Patience. There’s a chance in every bend.']], drift: [['ဟား… ငါငယ်ငယ်ကလိုပဲ။', 'Ha… just like I used to.']] },
  thiha: {
    start: [['ဒီပွဲ မြန်မြန်ပြီးအောင် လုပ်လိုက်မယ်။', 'Let’s get this over with.']],
    pass: [['ဘာ! ဒီဟာကြီးနဲ့လား!', 'What? In that thing?'], ['ခဏပဲ။ ခဏပဲ!', 'Not for long. Not for long!']],
    passed: [['ပြခန်းမှာ လာဝယ်လို့ရတယ်နော်။', 'You can buy one like it at our showroom.'], ['ဘေးဖယ်ပေးတာ ကျေးဇူး။', 'Kind of you to make way.']],
    slip: [['တာယာက! တာယာကြောင့်!', 'The tyres! It’s the tyres!']],
    close: [['ငါ့ဆေး! ဒီဆေးက ဘယ်လောက်တန်လဲ သိလား!', 'My paintwork! Do you know what that cost?']],
    crash: [['ဟား။ မောင်းသင်တန်း တက်ပါလား။', 'Ha. Have you thought of driving lessons?']],
  },
  ye: {
    pass: [['ဆရာလေး! သူ ကျော်သွားပြီ!', 'Young master! That one got past!']],
    passed: [['နောက်မှာ နေ!', 'Stay back there!']],
    slip: [['ဆရာလေး မကြည့်နဲ့!', 'Don’t look, young master!']],
    close: [['မကပ်နဲ့!', 'Keep off!']],
  },
  thet: {
    start: [['နင်း! နင်း! ငါ့အသက်က ၉၉ ရှိပြီ၊ စောင့်ဖို့ အချိန်မရှိဘူး!', 'Go! Go! I’m ninety-nine, I can’t wait about!']],
    pass: [['တွေ့လား! အသက်ကြီးသူကို ဦးစားပေးရတယ်!', 'See that? You give way to your elders!'], ['နေရစ်ခဲ့ ကလေး!', 'Bye-bye, little one!']],
    passed: [['ဟေ့! လူကြီးကို ကျော်မတက်ရဘူး!', 'Hey! No overtaking your elders!'], ['လိုက်! သူ့ဖိနပ်ကြိုး ပြေနေတယ်လို့ အော်လိုက်!', 'After him! Shout that his shoelace is undone!']],
    crash: [['ဟားဟား! ထပ်လုပ်!', 'Ha ha! Do that again!'], ['ငါ့သွားတု! …အော်၊ ရှိသေးတယ်။', 'My false teeth! …Oh. Still there.']],
    drift: [['ဝူး! သင်္ဘောတောင် ဒီလို မယိမ်းဖူးဘူး!', 'Whee! Not even my ship rolled like that!']],
    slip: [['သူ ချော်ပြီ! ငါ မရယ်ပါဘူး။ …ဟားဟား!', 'He slipped! I’m not laughing. …Ha ha!']],
    behind: [['မလောနဲ့။ ငါ နှစ်ရှစ်ဆယ် စောင့်ပြီးပြီ၊ နောက်တစ်ကွေ့ စောင့်နိုင်တယ်။', 'No hurry. I’ve waited eighty years, I can wait for one more bend.']],
    lead: [['ငါတို့ ရှေ့ဆုံး! နောက်လှည့်ပြီး လက်ပြလို့ ရလား!', 'We’re in front! May I turn round and wave?']],
    close: [['သူ့လက်ဖက်ရည်နံ့တောင် ရတယ်!', 'I can smell the tea on him!']],
  },
};

/** The bickering that goes on at the garage all day. */
export const BICKER: [FriendId, string, string][][] = [
  [['bobo', 'ကျုံးကို ငါ တစ်ခါက မိနစ်ဝက်နဲ့ ပတ်ဖူးတယ်။', 'I once went round the moat in half a minute.'], ['chaw', 'မြေပုံပေါ်မှာလား။', 'On a map?']],
  [['lone', 'ဒီနေ့ အီကြာကွေး ဘယ်သူဝယ်မလဲ။', 'Who’s buying the breadsticks today?'], ['bobo', 'မနေ့က ငါဝယ်တာ။', 'I bought them yesterday.'], ['chaw', 'မနေ့က နင် ငါ့ပိုက်ဆံနဲ့ ဝယ်တာ။', 'You bought them yesterday with my money.']],
  [['bobo', 'အရှိန်က သွေးထဲမှာ ပါတာ။', 'Speed is in the blood.'], ['chaw', 'နင့်သွေးထဲမှာ ထမင်းကြော်ပဲ ပါတယ်။', 'All you have in your blood is fried rice.']],
  [['lone', 'ဒိုင်လူကြီးကို လေးစားကြပါ။', 'Show the referee some respect.'], ['bobo', 'ဘယ်သူ ခန့်တာလဲ။', 'Who appointed you?'], ['lone', 'ငါ။ တညီတညွတ်တည်း။', 'I did. It was unanimous.']],
  [['chaw', 'ဘယ်သူ ငါ့ ၁၂ နံပါတ် ဂွ ယူသွားလဲ။', 'Who took my number twelve spanner?'], ['bobo', '…ဘာလဲ အဲ့ဒါ။', '…What’s that?'], ['chaw', 'နင့်လက်ထဲက ဟာ။', 'The thing in your hand.']],
  [['bobo', 'ကားက ဆိုင်ကယ်ထက် မြန်တယ်။', 'Cars are faster than bikes.'], ['lone', 'မနေ့က ဆိုင်ကယ်က ပိုမြန်တယ်ဆို။', 'Yesterday you said bikes were.'], ['bobo', 'မနေ့က ငါ့မှာ ဆိုင်ကယ်ရှိတာကိုး!', 'Yesterday I had the bike!']],
];

/** Once the story is told: a new quarrel to settle every time. */
export const QUARRELS: { who: FriendId; my: string; en: string }[] = [
  { who: 'bobo', my: '“မုန့်ဟင်းခါးမှာ ဘဲဥထည့်ရမလား၊ ကြက်ဥထည့်ရမလား။ ငြင်းမနေနဲ့၊ ပြိုင်ပြီး ဆုံးဖြတ်မယ်!”', en: '“Duck egg or hen’s egg in mohinga? No more talk. We race for it!”' },
  { who: 'chaw', my: '“ဘိုဘိုက ကားဆေးတာ သူ့အလှည့် မဟုတ်ဘူးတဲ့။ နောက်ဆုံးလူ ဆေးမယ်။”', en: '“Bo Bo says it isn’t his turn to wash the car. Last one home washes it.”' },
  { who: 'lone', my: '“မနေ့ညက ဘောလုံးပွဲမှာ ဂိုးဝင်လား၊ မဝင်လား။ နိုင်တဲ့လူ ပြောတာ အမှန်ပဲ။”', en: '“Was it a goal last night or wasn’t it? Whoever wins is right.”' },
  { who: 'thiha', my: '“ငါ့ကားသစ်က အရောင် ကြက်သွန်နီရောင်တဲ့။ ပြန်ပြောဖို့ အခွင့်အရေး ပေးမယ်။”', en: '“Somebody said my new car is the colour of an onion. I’m giving them a chance to take it back.”' },
  { who: 'bobo', my: '“ဟိုကြက် ပြန်ရောက်နေပြီ။ ငါ လေ့ကျင့်ဖို့ လိုတယ်!”', en: '“That chicken is back. I need the practice!”' },
  { who: 'chaw', my: '“တစ်ယောက်ယောက်က ငါ့လက်ဖက်သုပ် စားသွားတယ်။ နောက်ဆုံးရောက်တဲ့လူက တရားခံ။”', en: '“Someone ate my tea-leaf salad. Last one home did it.”' },
];

// ---------------------------------------------------------------------------
// The Long Wet Night: Mandalay to Pathein Gyi the longest way there is. It
// stands beside the story, and can be run whenever they feel like it.

export const LONG = -1;
export const NIGHT: Chapter = {
  course: 'long', title: ['မိုးညခရီးရှည်', 'The Long Wet Night'],
  goal: ['လမ်းလယ်ဆိုင်မှာ ၃ စက္ကန့် ရပ်ပြီး ပုသိမ်ကြီးကို ပထမဆုံး ရောက်အောင်မောင်းပါ', 'Stop 3 seconds for tea on the way, and be the first into Pathein Gyi'], prize: 15000,
  field: () => [{ id: 'lone', skill: 0.85 }, { id: 'bobo', skill: 0.87 }, { id: 'chaw', skill: 0.89 }],
  won: (p) => p === 1,
  open: (c) => tell([
    ['bobo', '“ပုသိမ်ကြီးမှာ မုန့်လုံးရေပေါ် ညဆိုင် ဖွင့်တယ်တဲ့။ သွားစားကြမယ်!”', '“There’s a night stall in Pathein Gyi selling rice balls in syrup. Let’s go!”'],
    ['chaw', '“ခု? မိုးတိမ်တွေ ကြည့်ဦး။”', '“Now? Look at those clouds.”'],
    ['bobo', '“မိုးက ရေပဲ။ ငါ့ကားက ဆားမဟုတ်ဘူး။”', '“Rain is only water. My car isn’t made of salt.”'],
    ['lone', '“ဆိုင်က သန်းခေါင်ပိတ်တယ်။ မုန့်က တစ်ပန်းကန်ပဲ ကျန်တော့မယ်။ ဒီတစ်ခါ ဒိုင်လည်း ပါမယ်! ဦးလေးဆီက ကား ငှားထားတယ်!”', '“The stall shuts at midnight, and there’ll be one bowl left. This time the referee is racing too! I borrowed my uncle’s car!”'],
    ['sein', '“အဝေးဆုံးလမ်းက သွား။ ကျုံး၊ ကမ်းနားလမ်း၊ မြို့ပတ်လမ်း။ လမ်းလယ်ဆိုင်မှာ ငါ လက်ဖက်ရည်နဲ့ စောင့်မယ်။ မရပ်တဲ့လူ ၁၅ စက္ကန့် ဒဏ်။”', '“Go the long way: the moat, Strand Road, the Ring Road. I’ll be at the Halfway Tea House with tea. Anyone who doesn’t stop loses fifteen seconds.”'],
    ['chaw', '“အဖေ… ဒါက ဘေးကင်းဖို့လား၊ လက်ဖက်ရည်ရောင်းဖို့လား။”', '“Father… is that for safety, or to sell tea?”'],
  ], [
    say('မုန့်က ငါ့ဟာ', 'That bowl is mine', [
      ['bobo', '“ဟား! ပန်းကန်ပြောင်ပဲ မြင်ရမယ်!”', '“Ha! You’ll see it empty!”'],
      ['lone', '“ဒိုင်က မုန့်ကို ကြိုစစ်ဆေးခွင့်ရှိတယ်။”', '“The referee is entitled to inspect the bowl first.”'],
    ], ready(c), () => c.rile('bobo')),
    say('ချောစု၊ မိုးထဲ ဘယ်လိုမောင်းရမလဲ', 'Chaw Su, how do I drive in this?', [
      ['chaw', '“ရေအိုင်ကို ရှောင်။ မရှောင်နိုင်ရင် အရှိန်လျှော့ပြီး ဖြတ်။ အရှိန်နဲ့ဝင်ရင် တာယာက ရေပေါ်မှာ လျှောသွားလိမ့်မယ်။”', '“Go round the standing water. If you can’t, slow down first. Hit it fast and the tyres will float.”'],
      ['bobo', '“ဟေ့! သူ့ကိုပဲ ဘာလို့ ပြောပြတာလဲ!”', '“Hey! Why does nobody tell me?”'],
      ['chaw', '“နင့်ကို ငါးနှစ်လုံးလုံး ပြောနေတာ။”', '“I have been telling you for five years.”'],
    ], ready(c), () => c.trust('chaw', 1)),
    say('နောက်ဆုံးရောက်တဲ့လူက အကုန်ရှင်း', 'Last one there pays for everybody', [
      ['lone', '“ဒါဆို ငါ နုတ်ထွက်… နေဦး၊ ငါက ဒိုင်ပဲ။ ငါ့ကို မပါနဲ့။”', '“Then I resi… wait, I’m the referee. That rule isn’t for me.”'],
      ['bobo', '“ပါတယ်!”', '“It is!”'],
      ['chaw', '“ပါတယ်။”', '“It is.”'],
    ], ready(c), () => c.rile('lone')),
  ]),
  again: ['sein', '“မိုးညက ရှည်တယ်။ လက်ဖက်ရည်က ပူတယ်။ ဘာလောစရာ ရှိလဲ။ …ကဲ၊ သွား!”', '“The night is long and the tea is hot. What’s the hurry? …Well, go on!”'],
  grid: [
    ['lone', 'နေဝင်တော့မယ်! အားလုံး မီးဖွင့်! ငါ့မီးခလုတ် ဘယ်မှာလဲ!', 'Sun’s going down! Lights on, everybody! Where’s my light switch?'],
    ['bobo', 'အဲ့ဒါ ဝိုင်ပါ ခလုတ်လေ!', 'That’s the wipers!'],
    ['chaw', 'ကောင်းတယ်။ အဲ့ဒါလည်း လိုလိမ့်မယ်။', 'Good. You’ll need those too.'],
  ],
  cues: [
    [0.07, 'bobo', 'ကျုံးတစ်ပတ်! ငါးတွေ နှုတ်ဆက်တယ်!', 'Round the moat! The fish say hello!'],
    [0.15, 'chaw', 'လေနံ့ နံတယ်။ မိုးလာပြီ။', 'Smell that? Here comes the rain.'],
    [0.21, 'lone', 'မိုးစက်! ငါ့နှာခေါင်းပေါ်! …ပြတင်းပေါက် ပိတ်ဖို့ မေ့သွားတယ်!', 'A raindrop! On my nose! …I forgot to shut the window!'],
    [0.29, 'bobo', 'ချိုးကွေ့ကြီး! ကမ်းနားလမ်း ကုန်ပြီ!', 'Hairpin! That’s the end of Strand Road!'],
    [0.38, 'chaw', 'ရေအိုင်တွေ စပြီ။ လမ်းပေါ် ကြည့်မောင်း!', 'There’s water on the road now. Watch the surface!'],
    [0.47, 'bobo', 'မြို့မီးတွေ ကုန်ပြီ။ …ချောစု၊ နင် သရဲ ကြောက်လား။', 'No more city lights. …Chaw Su, are you afraid of ghosts?'],
    [0.505, 'chaw', 'နင့်သီချင်းသံကိုပဲ ကြောက်တာ။', 'Only of your singing.'],
    [0.56, 'sein', 'လမ်းလယ်ဆိုင်မှာ မီးဖွင့်ထားတယ်။ လက်ဖက်ရည် ငှဲ့ပြီးပြီ။', 'The lamp is lit at the tea house. I’ve poured the tea.'],
    [0.7, 'lone', 'မိုးကြိုး! ဒိုင်က ပွဲကို ရပ်… မရပ်ဘူး! မုန့် ကျန်သေးတယ်!', 'Thunder! The referee stops the… no he doesn’t! There’s dessert!'],
    [0.82, 'bobo', 'ငါ ဘာမှ မမြင်ရတော့ဘူး! ဒါပေမဲ့ ငါ မြန်နေတယ်!', 'I can’t see a thing! But I’m going fast!'],
    [0.94, 'chaw', 'ပုသိမ်ကြီး မီးတွေ! နောက်ဆုံးအားနဲ့ နင်း!', 'The lights of Pathein Gyi! Everything you’ve got!'],
  ],
  after: (c) => tell([
    ['', 'ဂိုဒေါင် ပြန်ရောက်ပြီ။ ကားလေးစီးလုံး ရေတစက်စက် ကျနေတုန်း။ ပုသိမ်ကြီးက နောက်ဆုံးမုန့်တစ်ပန်းကန်က စားပွဲပေါ်မှာ။', 'Back at the garage, all four cars are still dripping. The last bowl from Pathein Gyi sits on the table.'],
    ['bobo', '“…မင်း နိုင်တာ။ စား။ ငါ ကြည့်နေမယ်။ အနီးကပ်။”', '“…You won. Eat. I’ll just watch. From very close.”'],
    ['lone', '“ဒိုင်က အဆိပ်ရှိမရှိ စမ်းပေးမယ်!”', '“The referee will test it for poison!”'],
  ], [
    say('ဇွန်း လေးချောင်း ယူခဲ့', 'Bring four spoons', [
      ['chaw', '“ငါးချောင်း။ အဖေ လက်ဖက်ရည်အိုးနဲ့ လိုက်လာပြီ။”', '“Five. Father’s coming with the teapot.”'],
      ['bobo', '“မန္တလေးတစ်မြို့လုံးမှာ ဒီမုန့်က အကောင်းဆုံးပဲ။ …ငါ ဒုတိယ ရတာမို့ ပိုကောင်းတာ။”', '“Best dessert in the country. …It tastes better when you’ve chased it.”'],
    ], () => {}, () => { c.trust('bobo', 1); c.trust('chaw', 1); }),
    say('မုန့်က ငါ့ဟာလို့ ပြောထားတယ်လေ', 'I did say it was mine', [
      ['bobo', '“ရက်စက်လိုက်တာ! ကဲ၊ နောက်တစ်ညမှ ပြန်တွေ့မယ်! ပန်းကန်ကြီးနဲ့!”', '“So cruel! Right, another night! And a bigger bowl!”'],
      ['chaw', '“သူ ခုကတည်းက ဆိုင်ရှင်ကို နှစ်ပန်းကန် ကြိုမှာနေပြီ။”', '“He is already ordering two for next time.”'],
    ], () => {}, () => c.rile('bobo')),
  ]),
  lost: () => [
    ['bobo', '“မုန့်က ကုန်သွားပြီ။ ပန်းကန်လေးတော့ နမ်းလို့ရတယ်။”', '“All gone. You may smell the bowl.”'],
    ['sein', '“ရေအိုင်ရှောင်၊ လက်ဖက်ရည်သောက်၊ ပြီးမှ နင်း။ ဒီညတော့ မနက်ဖြန်လည်း ရှိသေးတယ်။”', '“Round the water, drink your tea, then put your foot down. There’s always another night.”'],
  ],
};
export const chapterOf = (n: number) => (n === LONG ? NIGHT : CHAPTERS[n]);
