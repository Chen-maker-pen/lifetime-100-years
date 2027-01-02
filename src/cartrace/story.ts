import type { TalkChoice, TalkLine } from '../open/people';
import type { T2 } from '../living/missions';
import type { Entry } from './drive';
import { CARTERS, type CarterId, type PersonId } from './people';
import type { FairState } from './state';

// The words of the cart races, Burmese first, then English.
//
// Every year after the harvest the neighbours race their bullock carts at the
// village festival, and every year U Thar Din wins. The player, with a borrowed
// cart and somebody else's bullocks, is not even on the list. What starts as
// Ko Phoe Htaung's joke ends with the old champion watching a young farmer
// drive the way he used to.

export interface Teller {
  s: FairState;
  name(): string;
  /** What is staked on it, where that is years of life: the words for the button, and whether there are enough. */
  wager?(): { risk: string; note: string; ok: boolean } | null;
  race(): void;
  /** The race is won: on to the next. */
  next(): void;
  rile(who: CarterId): void;
  goodwill(n: number): void;
}

type Part = [who: PersonId | 'you' | '', my: string, en: string];
const YOU: T2 = ['ကိုယ်တိုင်', 'You'];
export const called = (id: PersonId | 'you' | '') => (id === '' ? '' : (id === 'you' ? YOU : CARTERS[id].name).join(' · '));

/** Lines one after another, then the choices, or an end. */
export function tell(parts: Part[], end: TalkChoice[] | (() => void)): TalkLine {
  const [[id, my, en], ...rest] = parts;
  const line = { who: called(id), my, en, voice: my.includes('“') ? undefined : null };
  if (rest.length) return { ...line, choices: [{ my: 'ဆက်ရန်', en: 'Continue', pick: () => tell(rest, end) }] };
  return { ...line, choices: Array.isArray(end) ? end : [{ my: 'ကောင်းပြီ', en: 'All right', pick: () => { end(); return null; } }] };
}
const say = (my: string, en: string, back: Part[], end: TalkChoice[] | (() => void), does?: () => void): TalkChoice => ({ my, en, pick: () => { does?.(); return tell(back, end); } });

const staked = (c: Teller, my: string) => { const w = c.wager?.(); return w ? { my: `${my} · ${w.risk}`, note: w.note, disabled: !w.ok } : { my }; };
export const ready = (c: Teller): TalkChoice[] => [
  { ...staked(c, 'လှည်းပေါ် တက်မယ်!'), en: 'Up on the cart!', pick: () => { c.race(); return null; } },
  { my: 'နွားတွေကို အရင်ကျွေးဦးမယ်', en: 'Let me feed the bullocks first', pick: () => null },
];

export interface Round {
  title: T2;
  goal: T2;
  prize: number;
  field: Entry[];
  won(place: number, beaten: CarterId[]): boolean;
  open(c: Teller): TalkLine;
  again: Part;
  /** On the starting line, while the camera goes round. */
  grid: Part[];
  /** Said at this share of the race. */
  cues: [number, PersonId, string, string][];
  after(c: Teller): TalkLine;
  lost: Part[];
}

export const ROUNDS: Round[] = [
  {
    title: ['ငှားလာတဲ့ လှည်း', 'The borrowed cart'], goal: ['ကိုဖိုးထောင့်ကို နိုင်အောင် မောင်းပါ', 'Finish ahead of Ko Phoe Htaung'], prize: 5000,
    field: [{ id: 'htaung', skill: 0.86 }, { id: 'maung', skill: 0.84 }],
    won: (_p, beaten) => beaten.includes('htaung'),
    open: (c) => tell([
      ['daw', '“ရွာသူရွာသားအပေါင်းတို့! လှည်းပြိုင်ပွဲ စာရင်းပိတ်တော့မယ်! …ဟေ့၊ အဲ့ဒါ ဦးဘလှရဲ့ နွားတွေ မဟုတ်လား။”', '“Ladies and gentlemen! Last call for the cart race! …Wait. Aren’t those U Ba Hla’s bullocks?”'],
      ['htaung', '“ဟား ဟား! ငှားထားတဲ့လှည်း၊ ငှားထားတဲ့နွား။ မောင်းမယ့်လူကိုရော ငှားထားတာလား။”', '“Ha! Borrowed cart, borrowed bullocks. Did you borrow the driver too?”'],
      ['maung', '“သူ့ကို မနောက်ပါနဲ့။ …ဒါနဲ့ အဲ့ဒီ မုန့်လုံးရေပေါ် စားမှာလား။”', '“Leave them alone. …Are you going to finish those rice dumplings?”'],
      ['htaung', '“ငါ့နွားတွေက လေထက်မြန်တယ်။ မနေ့က ငါ့အရိပ်တောင် ငါ့ကို မမီဘူး!”', '“My bullocks are faster than the wind. Yesterday my own shadow couldn’t keep up!”'],
    ], [
      say('မနေ့က မိုးအုံ့နေတာလေ', 'It was cloudy yesterday', [
        ['maung', '“ဟား ဟား ဟား! မှန်တယ်! အရိပ်မှ မရှိတာ!”', '“Ha ha! That’s true! There were no shadows!”'],
        ['htaung', '“မင်း… မင်း ပြိုင်ကွင်းထဲ လာခဲ့! ရှုံးတဲ့လူ ငါ့နွားချေး တစ်လ ကျုံးရမယ်!”', '“You… get on that track! Loser shovels my cowshed for a month!”'],
      ], ready(c), () => c.rile('htaung')),
      say('ပြိုင်ကြည့်မှ သိမှာပေါ့', 'Let’s race and find out', [
        ['htaung', '“ကြိုက်ပြီ! ရှုံးတဲ့လူ ငါ့နွားချေး တစ်လ ကျုံးရမယ်!”', '“Done! Loser shovels my cowshed for a month!”'],
        ['maung', '“နိုင်တဲ့လူက မုန့်ဝယ်ကျွေးရမယ်နော်။”', '“And the winner buys the snacks.”'],
      ], ready(c)),
    ]),
    again: ['htaung', '“ပေါက်ပြားက အဆင်သင့်ပဲ။ နွားတင်းကုတ်က မင်းကို စောင့်နေတယ်။”', '“The shovel’s ready. My cowshed is waiting for you.”'],
    grid: [
      ['daw', 'နှစ်ပတ်! ပထမဆုံး ပန်းတိုင်ဝင်တဲ့သူ နိုင်မယ်! နွားကို မရိုက်ရဘူး၊ အော်ပဲ အော်ရမယ်!', 'Two laps! No whips on the bullocks, only voices!'],
      ['htaung', 'ငါ့ဖုန်ကို မှတ်ထား။ ဒီနေ့ မင်းစားရမယ့် ထမင်းပဲ!', 'Get used to my dust. It’s your lunch today!'],
      ['maung', 'ထမင်းဆိုလို့ ဗိုက်ဆာလိုက်တာ။', 'Don’t say lunch. I’m starving.'],
    ],
    cues: [
      [0.16, 'htaung', 'မြင်လား! မြင်လား! လျှပ်စီးလိုပဲ!', 'See that? See that? Like lightning!'],
      [0.45, 'daw', 'တစ်ပတ်ပြည့်တော့မယ်! ကိုကြီးမောင်က မောင်းရင်း အကြော်စားနေတယ်!', 'Nearly one lap! Ko Gyi Maung is eating fritters as he drives!'],
      [0.72, 'htaung', 'ဟေ့ နွားတွေ! ဘာလို့ နှေးသွားတာလဲ! ခုမှပဲ ရှိသေးတယ်!', 'Hey, you two! Why are you slowing down? We’ve only just started!'],
    ],
    after: (c) => tell([
      ['daw', '“အံ့ဩစရာ! ငှားထားတဲ့လှည်းက ကိုဖိုးထောင့်ကို ကျော်သွားပြီ!”', '“Unbelievable! The borrowed cart has beaten Ko Phoe Htaung!”'],
      ['htaung', '“နေက မျက်လုံးထဲ ဝင်နေလို့! ပြီးတော့ ယင်ကောင်တစ်ကောင်လည်း ရှိတယ်!”', '“The sun was in my eyes! And there was a fly!”'],
      ['maung', '“နွားတင်းကုတ် ကျုံးရမှာ မင်းပဲ။ မင်းတင်းကုတ်ပဲ ဥစ္စာ။”', '“So you shovel the cowshed. It’s your cowshed anyway.”'],
      ['thandar', '“ဟိုကွေ့မှာ စောစောလျှော့တာ ကောင်းတယ်။ ဒါပေမဲ့ နွားတွေကို ဘာကျွေးထားလဲ။ ပိန်နေတာပဲ။”', '“You eased off early for that bend. Good. But what are you feeding those two? They’re all ribs.”'],
    ], [
      say('ကိုယ့်လယ်က အသီးအနှံ ကျွေးမယ်', 'I’ll feed them from my own field', [['thandar', '“ပြောင်းဖူးနဲ့ မြေပဲ ကြိုက်တယ်။ ဝအောင်ကျွေးပြီး လာခဲ့။ နောက်ပွဲမှာ ငါပါမယ်။”', '“They like corn and groundnuts. Fill them up and come back. I’ll be in the next one.”']], () => c.next()),
      say('ပိန်ပေမဲ့ နိုင်တယ်လေ', 'Thin, but they won', [['thandar', '“ကိုဖိုးထောင့်ကို နိုင်တာ နိုင်တယ်လို့ မခေါ်ဘူး။ ငါ့ကို နိုင်မှ လာပြော။”', '“Beating Ko Phoe Htaung isn’t winning. Tell me again when you’ve beaten me.”']], () => c.next(), () => c.rile('thandar')),
    ]),
    lost: [
      ['htaung', '“ဟား! ပေါက်ပြား ဟိုမှာ။ တင်းကုတ်က ဟိုဘက်မှာ!”', '“Ha! There’s the shovel. The cowshed’s that way!”'],
      ['maung', '“သူ့နွားတွေက အစပဲမြန်တာ။ ဒုတိယအပတ်ကျ မောပြီ။ အဲ့အချိန် ကျော်လိုက်။”', '“His two only start fast. On the second lap they’re finished. Pass him then.”'],
    ],
  },
  {
    title: ['ကွေ့တိုင်းကို သိတဲ့သူ', 'She knows every bend'], goal: ['ပထမရအောင် မောင်းပါ', 'Come in first'], prize: 12000,
    field: [{ id: 'maung', skill: 0.87 }, { id: 'thandar', skill: 0.89 }, { id: 'htaung', skill: 0.89 }],
    won: (p) => p === 1,
    open: (c) => tell([
      ['daw', '“အကြိုဗိုလ်လုပွဲ! ပထမရတဲ့သူ တစ်ယောက်တည်း ဦးသာဒင်နဲ့ တွေ့ရမယ်!”', '“The semi-final! Only the winner gets to face U Thar Din!”'],
      ['htaung', '“ဒီတစ်ခါ နေကာမျက်မှန် ပါတယ်။ ယင်ကောင်ဆေးလည်း ဖျန်းထားတယ်။”', '“This time I brought sunglasses. And fly spray.”'],
      ['thandar', '“မြန်တိုင်း မနိုင်ဘူး။ ကွေ့ထဲ အမြန်ဝင်တဲ့လှည်း မှောက်တာ ငါ ငယ်ငယ်ကတည်းက ကြည့်လာတာ။”', '“Fast isn’t the same as first. I’ve watched carts tip over in these bends since I was small.”'],
      ['maung', '“ငါ့ဘေးကိုတော့ သိပ်မကပ်နဲ့နော်။ ငါ့နွားတွေက လူချစ်တတ်တယ်၊ တွန်းတတ်တယ်။”', '“Don’t come too close to me. My two are friendly. They lean.”'],
    ], [
      say('ကွေ့တွေကို သင်ပေးပါလား', 'Teach me the bends?', [
        ['thandar', '“ရယ်ရတယ်။ …ကောင်းပြီ၊ တစ်ခုတည်း ပြောမယ်။ အလယ်က ဘယ်ကွေ့မှာ မကွေ့ခင် လျှော့။ ထွက်မှ အော်။”', '“You’re funny. …All right, one thing. At the left bend in the middle, ease off before it. Shout on the way out.”'],
        ['htaung', '“ဟေ့! ငါ့ကိုတော့ ဘယ်သူမှ မသင်ပေးဘူး!”', '“Hey! Nobody ever teaches me!”'],
      ], ready(c)),
      say('ဒီနေ့ နင် ငါ့ဖုန် စားရမယ်', 'Today you eat my dust', [
        ['htaung', '“အဲ့ဒါ ငါ့စကား!”', '“That’s my line!”'],
        ['thandar', '“ကောင်းပြီ။ ဒီတစ်ခါ မညှာတော့ဘူး။”', '“Fine. Then I won’t be gentle.”'],
      ], ready(c), () => c.rile('thandar')),
    ]),
    again: ['thandar', '“နွားတွေ အသက်ရှူဝပြီလား။ ငါကတော့ အဆင်သင့်ပဲ။”', '“Have your two got their breath back? I’m ready.”'],
    grid: [
      ['thandar', 'ငါ့နောက်ကနေ လိုက်ကြည့်။ အလကား သင်ပေးတာ။', 'Watch me from behind. The lesson is free.'],
      ['htaung', 'ငါ့မျက်မှန် မည်းလွန်းလို့ ဘာမှ မမြင်ရဘူး!', 'These glasses are so dark I can’t see a thing!'],
      ['daw', 'ကိုဖိုးထောင်ရေ၊ လမ်းက ဟိုဘက်မှာ!', 'Ko Phoe Htaung, the track is that way!'],
    ],
    cues: [
      [0.22, 'thandar', 'ဒီကွေ့က ဖြည်းဖြည်း။ …နင် နားမထောင်ဘူးပဲ။', 'Slowly in this one. …You’re not listening.'],
      [0.5, 'daw', 'နောက်ဆုံးအပတ်! ကြက်ဥရောင်းတဲ့ အဒေါ်၊ လမ်းပေါ်က ဖယ်ပါ!', 'Last lap! Auntie with the eggs, please get off the track!'],
      [0.82, 'maung', 'ပန်းတိုင်နားက မုန့်ဆိုင် မြင်ရပြီ! သွားမယ်!', 'I can see the snack stall by the finish! Charge!'],
    ],
    after: (c) => tell([
      ['thandar', '“…ရှုံးသွားပြီ။ ပထမဆုံးအကြိမ် ကိုယ့်ထက် ကွေ့တတ်တဲ့သူ တွေ့ဖူးတာ။”', '“…I lost. That’s the first time I’ve met someone who takes the bends better than me.”'],
      ['htaung', '“ငါလည်း ရှုံးတယ်နော်! ဘယ်သူမှ ဂရုမစိုက်ဘူး!”', '“I lost too, you know! Nobody cares!”'],
      ['thardin', '“ငါ့ကို မှတ်မိလား။ မင်းလယ်ဘေးက လယ်ပိုင်ရှင်ပါ။ …နွားတွေ မောင်းတာ မဆိုးဘူး။”', '“You know me. I own the land next to yours. …You don’t handle those two badly.”'],
      ['thardin', '“ဒါပေမဲ့ ဗိုလ်လုပွဲမှာ ခြောက်နှစ် ငါမရှုံးဖူးဘူး။ သောင်းငါးထောင် ပေးမယ်။ အိမ်ပြန်ပြီး နားလိုက်ပါလား။”', '“But I haven’t lost a final in six years. Here’s fifteen thousand. Why not go home and rest?”'],
    ], [
      say('ပိုက်ဆံနဲ့ မရောင်းဘူး', 'It’s not for sale', [
        ['thardin', '“…ကောင်းတယ်။ ယူလိုက်ရင် မင်းနဲ့ မပြိုင်တော့ဘူးလို့ စိတ်ကူးထားတာ။”', '“…Good. If you had taken it, I would never have raced you.”'],
        ['thardin', '“နောက်ပွဲမှာ တွေ့မယ်။ နွားတွေကို ဝအောင်ကျွေးခဲ့။”', '“I’ll see you in the final. Feed them well.”'],
      ], () => { c.goodwill(3); c.next(); }),
      say('ဘယ်လောက်ဆို ရှုံးပေးရမှာလဲ', 'How much to lose, exactly?', [
        ['thardin', '“စမ်းကြည့်တာပါ။ တစ်ပြားမှ မပေးဘူး။ …မင်းမျက်နှာကို မြင်ချင်လို့။”', '“I was testing you. You get nothing. …I only wanted to see your face.”'],
        ['thandar', '“ရှက်စရာကြီး။ ဗိုလ်လုပွဲမှာ ပြန်ကောင်းအောင် လုပ်။”', '“How embarrassing. Make up for it in the final.”'],
      ], () => c.next(), () => c.rile('thardin')),
    ]),
    lost: [
      ['thandar', '“နင့်နွားတွေ မောနေတာ နင် မသိဘူး။ သူတို့ခြေသံနဲ့အညီ အော်ပေး၊ အားပြန်ရလိမ့်မယ်။”', '“You didn’t notice they were tired. Call in time with their hooves and they’ll find their strength again.”'],
      ['htaung', '“ငါ့ကိုလည်း အကြံပေးပါဦး!”', '“Give me some advice too!”'],
    ],
  },
  {
    title: ['ခြောက်နှစ် ချန်ပီယံ', 'Six years a champion'], goal: ['ဦးသာဒင်ကို ကျော်ပြီး ပထမရပါ', 'Beat U Thar Din and come in first'], prize: 40000,
    field: [{ id: 'htaung', skill: 0.91 }, { id: 'maung', skill: 0.9 }, { id: 'thandar', skill: 0.92 }, { id: 'thardin', skill: 0.955 }],
    won: (p) => p === 1,
    open: (c) => tell([
      ['daw', '“ဗိုလ်လုပွဲ! တစ်ရွာလုံး ရောက်နေပြီ! ဘုန်းကြီးကျောင်းက ကိုရင်လေးတွေတောင် သစ်ပင်ပေါ် တက်ကြည့်နေတယ်!”', '“The final! The whole village is here! Even the little novices are watching from the trees!”'],
      ['thardin', '“ဒီနွားတွေရဲ့ အဖေနဲ့ ငါ လယ်ထွန်ခဲ့တယ်။ အဖိုးနဲ့ ငါ့အဖေ ထွန်ခဲ့တယ်။”', '“I ploughed with these bullocks’ father. My father ploughed with their grandfather.”'],
      ['thardin', '“ပြိုင်ပွဲဆိုတာ တစ်ရက်တည်း နိုင်တာ မဟုတ်ဘူး။ တစ်နှစ်လုံး လယ်ထဲမှာ နိုင်လာတာ။”', '“A race isn’t won in a day. It’s won in the field, all year round.”'],
      ['maung', '“နက်နဲလိုက်တာ။ …မုန့်စားမလား။”', '“That’s deep. …Dumpling?”'],
    ], [
      say('ဒီနွားတွေလည်း လယ်ထဲက လာတာပါ', 'Mine come from the field too', [
        ['thardin', '“သိတယ်။ နေ့တိုင်း မြင်နေတာပဲ။ ဒါကြောင့် ဒီပွဲကို စောင့်နေတာ။”', '“I know. I see you there every day. That’s why I have looked forward to this.”'],
        ['htaung', '“ငါ့ကိုရော မစောင့်ဘူးလား။”', '“Weren’t you looking forward to me?”'],
      ], ready(c)),
      say('ခြောက်နှစ်ဆို လုံလောက်ပါပြီ ဦးလေး', 'Six years is plenty, Uncle', [
        ['thandar', '“အိုး…”', '“Ooh…”'],
        ['thardin', '“ဟား! ရယ်စရာပြောတတ်သားပဲ။ လာ၊ ခုနစ်နှစ်မြောက် ဖြစ်အောင် ကူညီပေး။”', '“Ha! You’re funny. Come and help me make it seven.”'],
      ], ready(c), () => c.rile('thardin')),
    ]),
    again: ['thardin', '“ကြာကြာ မစောင့်နိုင်ဘူး။ ငါက အသက်ကြီးပြီ။ …နောက်နေတာ။”', '“I can’t wait long. I’m an old man. …I’m joking.”'],
    grid: [
      ['thardin', 'အစမှာ မလောနဲ့။ နောက်ဆုံးမှာ ငါ မြန်မယ်။ ကြိုပြောထားတာ။', 'Don’t rush at the start. I’ll be fast at the end. I’m telling you now.'],
      ['thandar', 'သူ အမှန်ပြောနေတာ။ အဲ့ဒါက ပိုကြောက်စရာကောင်းတယ်။', 'He means it. That’s the frightening part.'],
      ['htaung', 'ငါကတော့ အစမှာ မြန်မယ်! ပြီးရင်လည်း… ကြည့်ကြတာပေါ့!', 'I’ll be fast at the start! And after that… we’ll see!'],
    ],
    cues: [
      [0.14, 'htaung', 'ငါ နှစ်ခုံမြောက်ကွေ့အထိတော့ ချန်ပီယံပဲ!', 'I’m the champion as far as the second bend!'],
      [0.5, 'daw', 'နောက်ဆုံးအပတ်! ဦးသာဒင် လုံချည်ကို ပြင်ဝတ်လိုက်ပြီ! အဲ့ဒါ သူ စတော့မယ့် အချက်ပဲ!', 'Last lap! U Thar Din has straightened his longyi! That means he’s about to begin!'],
      [0.62, 'thardin', 'ကဲ သားတို့၊ အိမ်ပြန်ကြမယ်!', 'Come, my boys. Let’s go home!'],
      [0.86, 'thandar', 'အခု! အော်လိုက်! နင့်နွားတွေ အားရှိသေးတယ်!', 'Now! Call them! Yours still have strength left!'],
    ],
    after: (c) => tell([
      ['daw', '“ချန်ပီယံအသစ်! ချန်ပီယံအသစ်! ငှားထားတဲ့ လှည်းနဲ့!”', '“A new champion! A new champion! In a borrowed cart!”'],
      ['thardin', '“ခြောက်နှစ်လုံး နောက်ကို လှည့်မကြည့်ခဲ့ရဘူး။ ဒီနေ့မှ ရှေ့က ဖုန်ကို မြင်ရတာ။ …လှတယ်။”', '“For six years I never had to look back. Today I saw the dust in front of me. …It’s beautiful.”'],
      ['thardin', '“ဒီကြေးခြူတွေ ယူ။ ငါ့အဖေ့ဟာ။ နိုင်တဲ့နွားရဲ့ လည်ပင်းမှာပဲ ဆွဲရတယ်။ ခြူသံကြားရင် ထွန်လည်း မြန်တယ်။”', '“Take these brass bells. They were my father’s. Only winning bullocks wear them. They plough faster to the sound.”'],
      ['htaung', '“ငါ့ကို မနိုင်ခင်က ငါ သင်ပေးထားတာနော်။ အားလုံး မှတ်ထားကြ။”', '“I taught them everything, remember that, everyone.”'],
    ], [
      say('ဦးလေးကို လက်အုပ်ချီ ကန်တော့မယ်', 'Bow to the old champion', [['thardin', '“ထ၊ ထ။ နောက်နှစ် ပြန်လာခဲ့။ ငါ မအိုသေးဘူး။”', '“Up, up. Come back next year. I’m not old yet.”'], ['daw', '“ဒိုးပတ်အဖွဲ့ရေ! တီးတော့!”', '“Drummers! Play!”']], () => { c.goodwill(4); c.next(); }),
      say('မုန့်ဆိုင်ကို သွားကြမယ်။ အားလုံးကို ကျွေးမယ်', 'Snacks for everyone, on me', [['maung', '“ဒါမှ ငါ့ချန်ပီယံကွ!”', '“Now that’s my kind of champion!”'], ['thardin', '“ငါ့အတွက်လည်း မုန့်လုံးရေပေါ် တစ်ပွဲ။”', '“A plate of dumplings for me too.”']], () => { c.goodwill(4); c.next(); }),
    ]),
    lost: [
      ['thardin', '“နီးတယ်။ အားကို နောက်ဆုံးအပတ်အတွက် ချန်ထား။ ပြီးတော့ နွားတွေကို ဝအောင်ကျွေး။”', '“Close. Save their strength for the last lap. And feed them properly.”'],
      ['maung', '“ရှုံးရင် မုန့်စားရတယ်။ နိုင်လည်း စားရတယ်။ ဘာပူစရာရှိလဲ။”', '“If you lose, you eat. If you win, you eat. What’s to worry about?”'],
    ],
  },
];

/** After the story: why there has to be another race today. */
export const QUARRELS: Part[] = [
  ['htaung', '“ငါ့နွားတွေ ဒီနေ့ မနက်စာ နှစ်ခါ စားထားတယ်။ ဒီတစ်ခါ သေချာပြီ!”', '“My two had breakfast twice today. This time it’s certain!”'],
  ['maung', '“ရှုံးတဲ့လူ မုန့်ဟင်းခါး ဝယ်ကျွေးမယ်။ ငါ့ဗိုက်က အဆင်သင့်ပဲ။”', '“Loser buys the mohinga. My stomach is ready.”'],
  ['thandar', '“ကွေ့သစ်တစ်မျိုး လေ့ကျင့်ထားတယ်။ ကြည့်ချင်လား။”', '“I’ve been practising a new way through the bends. Want to see?”'],
  ['thardin', '“ခြူသံ လွမ်းလို့။ တစ်ပွဲလောက် ပြိုင်ရအောင်။”', '“I miss the sound of those bells. One more race?”'],
];

/** Said on the way, to whoever has earned it. */
export type Moment = 'start' | 'pass' | 'passed' | 'knock' | 'slip' | 'spill' | 'lead' | 'behind';
export const SHOUTS: Record<PersonId, Partial<Record<Moment, T2[]>>> = {
  htaung: {
    start: [['ဖယ်! ဖယ်! လျှပ်စီး လာပြီ!', 'Out of the way! Lightning coming through!']],
    pass: [['ဟေ့ဟေ့! အဲ့ဒါ ငါ့နေရာ!', 'Hey hey! That’s my place!'], ['လှည်းမှားပြီး ကျော်သွားတာ မဟုတ်လား!', 'You passed the wrong cart, right?']],
    passed: [['နောက်မှာ နေရတာ အဆင်ပြေလား!', 'How’s the view from back there?'], ['ဖုန်စားလို့ ကောင်းလား!', 'How does my dust taste?']],
    knock: [['ငါ့လှည်း မနေ့ကမှ ဆေးသုတ်ထားတာ!', 'I only painted this cart yesterday!']],
    slip: [['ဒါ တမင် လုပ်တာ!', 'I meant to do that!'], ['ဘယ်ဘက်! ငါ့ ဘယ်ဘက်!', 'Left! My left!']],
  },
  maung: {
    start: [['ဖြည်းဖြည်းသွား၊ အကြော်တွေ ကျကုန်မယ်!', 'Gently! My fritters will fall off!']],
    pass: [['သွားပါ သွားပါ။ ငါ စားနေတုန်း!', 'Go on, go on. I’m eating!']],
    passed: [['မုန့်ဆိုင် ပိတ်တော့မှာမို့!', 'The snack stall closes soon!']],
    knock: [['တောင်းပန်ပါတယ်! နွားတွေက မင်းကို ချစ်လို့!', 'Sorry! They just like you!'], ['နေရာ နည်းနည်း ပေးပါ! ငါက ကိုယ်လုံးကြီးတာ!', 'A little room, please! I’m a big man!']],
    slip: [['ဟာ! ငါ့ အကြော်!', 'No! My fritter!']],
  },
  thandar: {
    start: [['ကွေ့မှာ တွေ့မယ်!', 'See you in the bends!']],
    pass: [['ကောင်းတယ်။ ဒါပေမဲ့ ကွေ့ လာဦးမယ်!', 'Nice. But there’s a bend coming!']],
    passed: [['မလောနဲ့လို့ ပြောထားတယ်လေ!', 'I told you not to rush!']],
    knock: [['လမ်းက ကျယ်ပါတယ်!', 'The track is wide enough!']],
    slip: [['ဟယ်! ဒီတစ်ခါပဲ!', 'Oh! Just this once!']],
  },
  thardin: {
    start: [['ဖြည်းဖြည်း သားတို့။ နေက မဝင်သေးဘူး!', 'Easy, my boys. The day is long!']],
    pass: [['ကောင်းတယ် လူလေး။ ဒါပေမဲ့ အစောကြီးပဲ ရှိသေးတယ်!', 'Well done, youngster. But it’s early yet!']],
    passed: [['ခွင့်ပြုပါဦး!', 'Excuse me!']],
    knock: [['နွားကို သတိထား! လှည်းက အရေးမကြီးဘူး!', 'Mind the bullocks! Never mind the cart!']],
    slip: [['ဟဲ့ သားကြီး! ဘာတွေ့လို့လဲ!', 'Now then, big fellow! What did you see?']],
  },
  daw: {
    start: [['ထွက်သွားကြပြီ! ဘယ်သူမှ လမ်းပေါ် မဆင်းကြနဲ့!', 'They’re off! Everybody stay off the track!']],
    spill: [['အမလေး! လှည်း စောင်းသွားပြီ! ကွေ့ရင် လျှော့ပါ!', 'Oh my! The cart’s going over! Slow down for the bends!']],
    lead: [['ငှားထားတဲ့လှည်းက ရှေ့ဆုံးမှာ! မျက်စိမှားတာလား!', 'The borrowed cart is in front! Are my eyes all right?']],
    behind: [['နောက်ဆုံးက လှည်းလေးကို လက်ခုပ်တီးပေးကြပါ!', 'A round of applause for the little cart at the back!']],
  },
};
/** At the fairground, between themselves. */
export const BICKER: [PersonId, string, string][][] = [
  [['htaung', 'ငါ့နွားတွေ စာဖတ်တတ်တယ်!', 'My bullocks can read!'], ['thandar', 'ဒါဆို နင့်ထက် သာတာပေါ့။', 'Then they’re ahead of you.']],
  [['maung', 'ပြိုင်ပွဲမတိုင်ခင် နည်းနည်း စားထားရမယ်။', 'You should eat a little before a race.'], ['htaung', 'အဲ့ဒါ နည်းနည်းလား! ဒယ်အိုးကြီးတစ်လုံးလုံး!', 'That’s a little? It’s the whole pan!']],
  [['thandar', 'ဦးသာဒင်၊ နွားတွေကို ဘာအရင် သင်ရလဲ။', 'U Thar Din, what do you teach a bullock first?'], ['thardin', 'သူတို့က ငါ့ကို သင်တာ။', 'They teach me.']],
  [['daw', 'စမ်းသပ်! စမ်းသပ်! တစ်၊ နှစ်၊ သုံး! အသံကြားလား!', 'Testing! Testing! One, two, three! Can you hear me?'], ['maung', 'မြစ်ဟိုဘက်ကမ်းကတောင် ကြားတယ်!', 'They can hear you across the river!']],
];
