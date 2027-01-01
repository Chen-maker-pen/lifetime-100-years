import type { T2 } from '../living/missions';
import type { TalkLine } from '../open/people';
import { ready, say, tell, type Chapter, type Part, type Teller } from '../race/story';
import type { DreamId } from './state';

// The words of "Grandpa's Five Dreams" (အဖိုးရဲ့ အိပ်မက် ၅ ခု), Burmese first,
// then English.
//
// Grandpa Thet Shay cooked on river steamers all his life. At ninety-nine he
// comes ashore at Mandalay with one suitcase and a notebook, and meets his
// grandchild for the first time. In the notebook are five things he never got
// round to. What he does not say is that they are the five contests he lost to
// one girl, Khin Lay, eighty years ago, and that she is watching.

export interface Dream {
  id: DreamId;
  /** As he wrote it in the notebook. */
  line: T2;
  /** What one does, in few words. */
  play: T2;
  /** Ready to be played. */
  open: boolean;
}

export const DREAMS: Dream[] = [
  { id: 'rice', line: ['ကိုယ့်လယ်က ထမင်း စားချင်တယ်။', 'I want to eat rice from a field of my own.'], play: ['စိုက်၊ ရိတ်၊ ချက်', 'Plant, reap, cook'], open: false },
  { id: 'bell', line: ['အဖေ့ခေါင်းလောင်းသံ ပြန်ကြားချင်တယ်။', 'I want to hear my father’s bell again.'], play: ['ပျောက်နေတဲ့ ခေါင်းလောင်း ရှာ', 'Find the lost bell'], open: false },
  { id: 'mud', line: ['ဟိုကောင်တွေကို တစ်ခါလောက် နိုင်ချင်တယ်။', 'I want to beat those rascals, just once.'], play: ['မှင်ရည်သေနတ်ပွဲ', 'A paint match'], open: false },
  { id: 'moat', line: ['ကျုံးကို အမြန်ဆုံး ပတ်ချင်တယ်။', 'I want to be the fastest round the moat.'], play: ['ဆိုင်ကယ်ပြိုင်ပွဲ', 'A motorbike race'], open: true },
  { id: 'ghost', line: ['ကလေးတွေ ညအိပ်မပျော်အောင် သရဲပုံပြင် ပြောချင်တယ်။', 'I want to tell a ghost story that keeps the children awake.'], play: ['ပုံပြင်ထဲ ဝင်ကစား', 'Play inside the tale'], open: false },
];
export const dreamOf = (id: DreamId) => DREAMS.find((d) => d.id === id)!;

/** What is on each piece of the photograph, and what he says about it. */
export const PIECES: { what: T2; says: Part }[] = [
  { what: ['ရွှံ့တွေပေနေတဲ့ လူငယ်တစ်ယောက်။ ဘေးမှာ သူ့ထက်ကြီးတဲ့ ကောက်လှိုင်းကိုင်ထားတဲ့ လက်တစ်ဖက်။', 'A young man covered in mud. Beside him, a hand holding a bigger sheaf of rice than his.'],
    says: ['thet', '“အဲဒါ… လေတိုက်လို့ ပါလာတဲ့လက်။”', '“That… is a hand the wind blew in.”'] },
];

/** Said in the open, without anyone having to press a key: [who, Burmese, English]. */
export const SPOKEN: Record<string, Part[]> = {
  landing: [
    ['bobo', '၉၉ နှစ်ဆိုတော့ ငါတို့ ထမ်းတင်ရမှာလား။', 'Ninety-nine! Will we have to carry him?'],
    ['bobo', 'သင်္ဘောပေါ်က လူကုန်ပြီ။ …အဖိုးကို မတွေ့ပါဘူး။', 'Everyone’s off the boat. …No sign of any grandpa.'],
  ],
  aboard: [
    ['thet', 'ဘာရပ်ကြည့်နေတာလဲ။ နင်းလေ! ငါ့မှာ တစ်နှစ်ပဲ ကျန်တော့တယ်!', 'What are you two standing there for? Pedal! I’ve only got a year left!'],
    ['thet', 'မင်းက ချစ်ပေါ့။ ငါ့မြေး။ …မင်းအဖေ့နားရွက်ကြီး ပါလာတာပဲ။', 'You’ll be my grandchild. …You’ve got your father’s big ears.'],
    ['bobo', 'လက်ဖက်ရည်ဆိုင်မှာ တွေ့မယ်! ငါ အရင်ရောက်မယ်!', 'See you at the tea table! I’ll be there first!'],
  ],
  bump: [
    ['thet', 'ဟားဟား! နောက်တစ်ခါ!', 'Ha ha! Again!'],
    ['thet', 'မင်းအဖေလည်း ဒီလိုပဲ မောင်းတာ။', 'Your father drove just like this.'],
    ['thet', 'တောင်းပန်ပါတယ်! …မင်းပြောလေ၊ ငါ လက်ပြနေတာ မမြင်ဘူးလား။', 'Sorry! …You say it. Can’t you see I’m busy waving?'],
  ],
  lady: [
    ['lone', 'ဟိုမှာလေ။ …အနီရောင်ထီးနဲ့ အဘွား။', 'There she goes. …The one with the red umbrella.'],
  ],
  astray: [
    ['thet', 'ဒီလမ်း ငါ မမြင်ဖူးဘူး။ ကောင်းတယ်! ဆက်နင်း!', 'I’ve never seen this street. Good! Keep going!'],
  ],
};

/** What he points at on the way through town: each one of the five dreams, before he has named them. */
export const SIGHTS: { at: number; what?: 'river' | 'bell' | 'splat' | 'bikes'; say: Part[] }[] = [
  { at: 0.05, what: 'river', say: [['thet', 'ဟိုဘက်ကမ်းက စပါးခင်းတွေ ကြည့်စမ်း။ …ငါ့မှာ ကိုယ့်လယ် တစ်ကွက်မှ မရှိခဲ့ဘူး။', 'Look at the rice across the river. …I never had one field of my own.']] },
  { at: 0.26, what: 'bell', say: [['thet', 'ရှူး! …ခေါင်းလောင်းသံ။ ငါ့အဖေ လှူတဲ့ဟာက ဒီထက် ပိုကောင်းတယ်။', 'Hush! …A bell. The one my father gave had a finer voice than that.']] },
  { at: 0.44, what: 'splat', say: [
    ['thet', 'ဟေ့! စစ်ဖြစ်နေတာလား!', 'Hey! Is there a war on?'],
    ['you', 'ကစားနေကြတာပါ အဖိုး။', 'They’re only playing, Grandpa.'],
    ['thet', 'ပိုကောင်းတာပေါ့! ငါလည်း ပါမယ်!', 'Even better! I want to play!']] },
  { at: 0.62, say: [['thet', 'ဒီသစ်ပင်ကြီးမှာ သရဲ ရှိတယ်တဲ့။ …ငါ ကိုယ်တိုင် ထွင်ထားတာ။', 'They say that tree has a ghost in it. …I made that up myself.']] },
  { at: 0.76, what: 'bikes', say: [
    ['thet', 'လိုက်! သူတို့ကို လိုက်! …မမီဘူးလား။ ရတယ်။ မှတ်ထားမယ်။', 'After them! …Can’t catch them? All right. I’ll make a note of that.']] },
  { at: 0.93, say: [['thet', 'လက်ဖက်ရည်နံ့ ရပြီ! ရပ်! ရပ်!', 'I smell tea! Stop! Stop!']] },
];

/** At the tea table, before the notebook is opened. */
export const table = (then: () => void): TalkLine => tell([
  ['bobo', '“တွေ့လား! ငါ အရင်ရောက်တယ်!”', '“See? I was here first!”'],
  ['chaw', '“ဆိုက်ကားကို ဆိုင်ကယ်နဲ့ နိုင်တာကို ပြောနေတာလား။”', '“You’re boasting that your motorbike beat a trishaw?”'],
  ['thet', '“ငါ တစ်သက်လုံး သင်္ဘောပေါ်မှာ ထမင်းချက်ခဲ့တယ်။ ဆိပ်ကမ်းတိုင်းက လူတွေ ငါ့ထမင်းကို ကြိုက်ကြတယ်။ ဒါပေမဲ့ ငါ လုပ်ချင်တာတွေက ဒီထဲမှာ ကျန်ခဲ့တယ်။”', '“I cooked on the river steamers all my life. They loved my rice in every port. But the things I wanted to do got left in here.”'],
  ['', 'အဖိုးက စာအုပ်ဟောင်းတစ်အုပ်ကို စားပွဲပေါ် ချတယ်။ အိပ်မက် ငါးကြောင်း။', 'He puts an old notebook on the table. Five dreams, in big handwriting.'],
  ['chaw', '“အဖိုး၊ နောက်ဆုံးဟာက အိပ်မက်လား၊ ဒုစရိုက်လား။”', '“Grandpa, is that last one a dream or a crime?”'],
  ['thet', '“နှစ်ခုလုံးပဲ။”', '“Both.”'],
  ['you', '“မွေးနေ့က ဘယ်နေ့လဲ အဖိုး။ ၁၀၀ ပြည့်တာ ကျင်းပမယ်လေ။”', '“When’s your birthday, Grandpa? We should have a party for the hundredth.”'],
  ['thet', '“ဇာတာ ပျောက်သွားပြီ။ ဒါကြောင့် ငါ့ဘာသာ ရွေးမယ်။ ဒီငါးကြောင်း ပြည့်တဲ့နေ့ဟာ ငါ့မွေးနေ့ပဲ။”', '“I lost the paper with the date. So I’ll choose it myself. The day these five are done is my birthday.”'],
  ['thet', '“ဖြည်းဖြည်းလုပ်။ ငါ ဘယ်မှ မသွားဘူး။ …ကဲ၊ ဘယ်ဟာ အရင်လဲ။”', '“Take your time. I’m not going anywhere. …Well? Which one first?”'],
], [{ my: 'စာအုပ်ကို ကြည့်မယ်', en: 'Look at the notebook', pick: () => { then(); return null; } }]);

/** The dream of the moat: told in place of the first chapter of the racing mood. */
export const MOAT: Chapter = {
  course: 'moat', title: ['ကျုံးကို အမြန်ဆုံး', 'Fastest round the moat'],
  goal: ['အဖိုးကို နောက်မှာတင်ပြီး ပထမဆုံး ဝင်ပါ', 'Come in first, with Grandpa on the back'], prize: 4000,
  field: () => [{ id: 'bobo', skill: 0.76 }, { id: 'chaw', skill: 0.8 }],
  won: (place) => place === 1,
  open: (c) => tell([
    ['thet', '“ကျုံးပတ်ပြိုင်တာ ငါ တစ်ခါ ရှုံးဖူးတယ်။ စက်ဘီးနဲ့။ ကွေ့တစ်ကွေ့ အလိုမှာ… ရေထဲ ရောက်သွားတယ်။”', '“I lost a race round this moat once. On a bicycle. One bend from the end… I went in the water.”'],
    ['bobo', '“ဟား! အဖိုးကြီး နောက်မှာပါရင် လေးမှာပေါ့။ ငါတော့ လမ်းဘေးမှာ စောင့်နေပေးမယ်!”', '“Ha! You’ll be slow with an old man on the back. I’ll wait for you along the way!”'],
    ['thet', '“ဒီကောင်လေး နာမည် ဘယ်လိုခေါ်လဲ။”', '“What’s this boy’s name?”'],
    ['chaw', '“ဘိုဘိုပါ အဖိုး။”', '“Bo Bo, Grandpa.”'],
    ['thet', '“ကောင်းပြီ။ ဘိုဘို့နောက်မီးကို ကြည့်ထား။ …ခဏပဲ မြင်ရမှာ။”', '“Right. Take a good look at Bo Bo’s tail light. …You won’t be seeing it for long.”'],
  ], [
    say('အဖိုး၊ ခါးကို မြဲမြဲဖက်ထား', 'Hold on tight, Grandpa', [
      ['thet', '“မင်းက ဖြည်းဖြည်းမောင်းမှာမို့ ဖက်ရမှာလား။ မဖက်ဘူး! လက်နှစ်ဖက်လုံး မြှောက်ထားမယ်!”', '“Hold on? Are you going to be careful, then? No! I’m putting both hands in the air!”'],
    ], ready(c)),
    say('ရှုံးရင်ရော အဖိုး', 'What if we lose, Grandpa?', [
      ['thet', '“ထပ်ပြိုင်မှာပေါ့။ ငါက ရှုံးတဲ့နေရာမှာ အတွေ့အကြုံ အများကြီးရှိတယ်။”', '“Then we go again. I’m very experienced at losing.”'],
    ], ready(c)),
  ]),
  again: ['thet', '“ထိုင်ခုံ နွေးနေတုန်း! သွားမယ်!”', '“The seat’s still warm! Let’s go!”'],
  grid: [
    ['lone', 'လမ်းကို ငါ့ဦးလေး ယာဉ်ထိန်းရဲက ဆယ်မိနစ် ပိတ်ပေးထားတယ်!', 'My uncle in the traffic police has closed the road for ten minutes!'],
    ['bobo', 'အဖိုးကြီးဆိုင်ကယ်! လမ်းဘေးကပ်!', 'Grandpa’s bike! Pull over!'],
    ['thet', 'အဖိုးကြီး ပါတယ်ကွ! ကျော်နိုင်ရင် ကျော်!', 'Yes, Grandpa’s aboard! Pass us if you can!'],
  ],
  cues: [
    [0.14, 'thet', 'ကျုံးထဲက ငါးတွေ! မင်္ဂလာပါ!', 'You fish in the moat! Good morning!'],
    [0.36, 'bobo', 'အဖိုးက ဘာလို့ သီချင်းဆိုနေတာလဲ! အာရုံနောက်တယ်!', 'Why is he singing! I can’t concentrate!'],
    [0.58, 'thet', 'တောင်ကြီး မလှုပ်သေးဘူး! ငါ ပြန်လာမယ်လို့ ပြောထားတာ စောင့်နေတာပဲ!', 'The hill’s still there! I told it I’d be back, and it waited!'],
    [0.86, 'thet', 'ဒီကွေ့! ငါ ကျသွားတဲ့ကွေ့! မကြည့်နဲ့၊ မောင်း!', 'This bend! This is where I went in! Don’t look, drive!'],
  ],
  after: (c: Teller) => tell([
    ['thet', '“ကျုံးကို တစ်ပတ်။ …နှစ်ရှစ်ဆယ် ကြာတယ်။”', '“Once round the moat. …It took me eighty years.”'],
    ['bobo', '“အဖိုး သီချင်းဆိုလို့ ငါ ရှုံးတာ!”', '“I only lost because he was singing!”'],
    ['chaw', '“သူက အသက် ၉၉ နှစ်။ နင်က ဆင်ခြေ ၉၉ ခု။”', '“He’s ninety-nine years old. You’re ninety-nine excuses old.”'],
    ['', 'အဖိုးက ကျုံးဘေးကို လျှောက်သွားပြီး ရေကို လက်ညှိုးထိုးတယ်။', 'Grandpa walks over to the moat and points a finger at the water.'],
    ['thet', '“မှတ်ထား! ဒီတစ်ခါ ငါ မစိုဘူး!”', '“Take note! This time I am DRY!”'],
    ['lone', '“အော်၊ မေ့တော့မလို့။ ခုနက အဘွားတစ်ယောက်က အဖိုးကို ဒါလေး ပေးခိုင်းသွားတယ်။”', '“Oh, I nearly forgot. An old lady asked me to give Grandpa this.”'],
  ], [{ my: 'ကြည့်မယ်', en: 'Let me see', pick: () => { c.next(); return null; } }]),
  lost: () => [
    ['thet', '“ရှုံးတာ မဟုတ်ဘူး။ လမ်းကို လေ့လာတာ။”', '“We didn’t lose. We were studying the road.”'],
    ['bobo', '“ငါလည်း အဲဒီဆင်ခြေ သုံးဖူးတယ်!”', '“Hey, I’ve used that one!”'],
  ],
};

/** After the piece of the photograph has been looked at. */
export const pieced = (n: number, then: () => void): TalkLine => tell([
  ['you', '“ဒီလက်က ဘယ်သူ့လက်လဲ အဖိုး။”', '“Whose hand is this, Grandpa?”'],
  PIECES[n].says,
  ['chaw', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“Grandpa’s gone red.”'],
  ['thet', '“နေပူလို့! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“It’s the sun! …Well, what’s next?”'],
], then);

/** When the other moods' money comes along into this life. */
export const brought = (kyat: number): T2 => [`အရင်ဘဝတွေက ငွေ ${Math.round(kyat).toLocaleString('en-US')} ကျပ် ပေါင်းပြီး ပါလာတယ်`, `The ${Math.round(kyat).toLocaleString('en-US')} Ks from your other lives came with you`];
