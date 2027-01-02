import type { T2 } from '../living/missions';
import { called, ready, say, tell, type Chapter, type Part as Told, type Teller } from '../race/story';
import type { TalkChoice, TalkLine } from '../open/people';
import type { DreamId, DreamState, Wish } from './state';

// The words of "Grandpa's Five Dreams" (အဖိုးရဲ့ အိပ်မက် ၅ ခု), Burmese first,
// then English.
//
// Grandpa Thet Shay cooked on river steamers all his life. At ninety-nine he
// comes ashore at Mandalay with one suitcase and a notebook, and meets his
// grandchild for the first time. In the notebook are five things he never got
// round to. What he does not say is that they are the five contests he lost to
// one girl, Khin Lay, eighty years ago, and that she is watching.

/** People of the villages and the town, who are not among the friends. */
const OTHERS = {
  bahla: 'ဦးဘလှ · U Ba Hla', phoe: 'ဦးဖိုးသာ · U Phoe Thar', nay: 'ကိုနေလင်း · Ko Nay Lin',
  myint: 'ဦးမြင့် · U Myint', kyi: 'ဦးအောင်ကြီး · U Aung Gyi', thaung: 'ဦးဘသောင်း · U Ba Thaung',
  toe: 'ငတိုး · Nga Toe', ni: 'နီနီ · Ni Ni', khwar: 'ဖိုးခွား · Phoe Khwar', su: 'မိစု · Mi Su',
  chein: 'ဦးအောင်ချိန် · U Aung Chein', khin: 'ခင်လေး · Khin Lay',
};
export type Who = Told[0] | keyof typeof OTHERS;
export type Part = [who: Who, my: string, en: string];
export const nameOf = (id: Who) => (id in OTHERS ? OTHERS[id as keyof typeof OTHERS] : called(id as Told[0]));
/** As `tell`, for a talk with one of them in it. */
function chat(parts: Part[], end: TalkChoice[] | (() => void)): TalkLine {
  const [[id, my, en], ...rest] = parts;
  const line = { who: nameOf(id), my, en, voice: my.includes('“') ? undefined : null };
  if (rest.length) return { ...line, choices: [{ my: 'ဆက်ရန်', en: 'Continue', pick: () => chat(rest, end) }] };
  return { ...line, choices: Array.isArray(end) ? end : [{ my: 'ကောင်းပြီ', en: 'All right', pick: () => { end(); return null; } }] };
}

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
  { id: 'rice', line: ['ကိုယ့်လယ်က ထမင်း စားချင်တယ်။', 'I want to eat rice from a field of my own.'], play: ['စိုက်၊ ရိတ်၊ ချက်', 'Plant, reap, cook'], open: true },
  { id: 'bell', line: ['အဖေ့ခေါင်းလောင်းသံ ပြန်ကြားချင်တယ်။', 'I want to hear my father’s bell again.'], play: ['ပျောက်နေတဲ့ ခေါင်းလောင်း ရှာ', 'Find the lost bell'], open: true },
  { id: 'mud', line: ['ဟိုကောင်တွေကို တစ်ခါလောက် နိုင်ချင်တယ်။', 'I want to beat those rascals, just once.'], play: ['မှင်ရည်သေနတ်ပွဲ', 'A paint match'], open: true },
  { id: 'moat', line: ['ကျုံးကို အမြန်ဆုံး ပတ်ချင်တယ်။', 'I want to be the fastest round the moat.'], play: ['ဆိုင်ကယ်ပြိုင်ပွဲ', 'A motorbike race'], open: true },
  { id: 'ghost', line: ['ကလေးတွေ ညအိပ်မပျော်အောင် သရဲပုံပြင် ပြောချင်တယ်။', 'I want to tell a ghost story that keeps the children awake.'], play: ['ပုံပြင်ထဲ ဝင်ကစား', 'Play inside the tale'], open: true },
];
export const dreamOf = (id: DreamId) => DREAMS.find((d) => d.id === id)!;

/** What is on each piece of the photograph, and what he says about it. */
export const PIECES: { what: T2; says: Part }[] = [
  { what: ['ရွှံ့တွေပေနေတဲ့ လူငယ်တစ်ယောက်။ ဘေးမှာ သူ့ထက်ကြီးတဲ့ ကောက်လှိုင်းကိုင်ထားတဲ့ လက်တစ်ဖက်။', 'A young man covered in mud. Beside him, a hand holding a bigger sheaf of rice than his.'],
    says: ['thet', '“အဲဒါ… လေတိုက်လို့ ပါလာတဲ့လက်။”', '“That… is a hand the wind blew in.”'] },
  { what: ['ဘုရားနဲ့ ခေါင်းလောင်း။ တစ်ယောက်ယောက်ရဲ့ ဆံထုံးမှာ သဇင်ပန်း။', 'A pagoda and a bell. Thazin flowers in somebody’s hair.'],
    says: ['thet', '“ပန်းက လှတယ်။ …ပန်းပြောတာနော်။”', '“Pretty. …The flowers, I mean.”'] },
  { what: ['ရွှံ့ပေနေတဲ့ ပုဆိုး။ သူ့အရိပ်က ဘေးကလူဘက်ကို ယိုင်နေတယ်။', 'A longyi covered in mud. His shadow leans towards whoever is beside him.'],
    says: ['thet', '“အရိပ်ဆိုတာ နေရောင်ပို့တဲ့ဘက် သွားတာ။ ငါနဲ့ မဆိုင်ဘူး။”', '“A shadow goes where the sun sends it. Nothing to do with me.”'] },
  { what: ['ရိတ်ပြီးသားလယ်ပေါ်က အရိပ်ရှည်တစ်ခု။ ကောက်လှိုင်းကြီးကို မြှောက်ထားတယ်။ နောက်ကျောမှာ လက်ရေးနဲ့ — “၁၀၀ ပြည့်တဲ့နေ့ ပြန်တွေ့မယ်။ စာရင်းရှင်းမယ်။ ခ။”', 'A long shadow on the stubble, holding a great sheaf up high. On the back, by hand: “See you the day you turn a hundred. We’ll settle the score. K.”'],
    says: ['', 'အဖိုး ဘာမှ မပြောဘူး။ အိတ်ထဲက ဘီးကို ထုတ်ပြီး ဆံပင် ဖြီးနေတယ်။', 'Grandpa says nothing at all. He takes out a comb and does his hair.'] },
  { what: ['ရယ်နေတဲ့ ကောင်မလေးရဲ့ မျက်နှာ။ ဆံထုံးမှာ သဇင်ပန်း။ လက်ထဲမှာ အကြီးဆုံး ကောက်လှိုင်း။', 'The face of a laughing girl. Thazin flowers in her hair, and the biggest sheaf of all in her hands.'],
    says: ['thet', '“…ခင်လေး။ အခုထိ လှောင်နေတုန်းပဲ။”', '“…Khin Lay. Still laughing at me.”'] },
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
    ['chaw', '“ကျုံးမှာ စည်းကမ်းတစ်ခု ရှိတယ်နော်။ နိုင်တဲ့လူက ငွေရတယ်၊ ရှုံးတဲ့လူက အသက်တစ်နှစ် ပေးရတယ်။”', '“The moat has one rule, mind. The winner takes the money. The loser gives a year of life.”'],
    ['thet', '“တစ်နှစ်တည်းလား။ ငါ့တုန်းက ဆိုင်ကယ်လည်း မရှိ၊ ပေးစရာလည်း မရှိဘူး။”', '“Only one? In my day I had no motorbike and nothing to pay with.”'],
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

/** Where a dream came true, and so who is standing by. */
export type Place = 'town' | 'field' | 'green' | 'yard' | 'fire';
const ASKED: Part[] = [
  ['you', '“ဒီလက်က ဘယ်သူ့လက်လဲ အဖိုး။”', '“Whose hand is this, Grandpa?”'],
  ['you', '“ဒီပန်းကို ဘယ်သူ ပန်ထားတာလဲ အဖိုး။”', '“Who is wearing these flowers, Grandpa?”'],
  ['you', '“အရိပ်က ဘယ်သူ့ဆီ ယိုင်နေတာလဲ အဖိုး။”', '“Who is your shadow leaning towards, Grandpa?”'],
  ['you', '“‘ခ’ ဆိုတာ ဘယ်သူလဲ အဖိုး။”', '“Who is K, Grandpa?”'],
  ['you', '“ဒီကောင်မလေးက ဘယ်သူလဲ အဖိုး။”', '“Who is this girl, Grandpa?”'],
];
const BLUSH: Record<Place, [Part, Part]> = {
  town: [['chaw', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“Grandpa’s gone red.”'], ['thet', '“နေပူလို့! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“It’s the sun! …Well, what’s next?”']],
  field: [['bahla', '“ခင်ဗျား မျက်နှာ နီနေတယ်။”', '“You’ve gone red, my friend.”'], ['thet', '“မီးဖိုကြောင့်! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“It’s the fire! …Well, what’s next?”']],
  green: [['phoe', '“အဖိုးကြီး မျက်နှာ နီနေပါလား။”', '“You’re blushing, old man.”'], ['thet', '“ဆီမီးရောင်ပါ! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“It’s the lamps! …Well, what’s next?”']],
  yard: [['bobo', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“Grandpa’s gone red.”'], ['thet', '“မှင်ပေတာ! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“That’s paint! …Well, what’s next?”']],
  fire: [['you', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“You’ve gone red, Grandpa.”'], ['thet', '“ပြေးလို့ မောတာ! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“It’s the running! …Well, what’s next?”']],
};
/** After the piece of the photograph has been looked at. */
export const pieced = (n: number, where: Place, then: () => void): TalkLine => chat([ASKED[n] ?? ASKED[0], (PIECES[n] ?? PIECES[0]).says, ...(n < 4 ? BLUSH[where] : WHOLE)], then);
/** With the last piece in its place. */
const WHOLE: Part[] = [
  ['you', '“အဲဒီပြိုင်ပွဲ ငါးခုလုံး… သူ့ကို ရှုံးခဲ့တာလား အဖိုး။”', '“All five of those contests… you lost them to her?”'],
  ['thet', '“…တစ်ခုမှ မရှုံးဘူး။ အနိုင်မရသေးတာ။”', '“…I never lost one. I just hadn’t won yet.”'],
  ['', 'အဖိုးက စာအုပ်ကို ပိတ်လိုက်တယ်။ ငါးကြောင်းလုံး ပြည့်ပြီ။', 'Grandpa closes the notebook. All five lines are ticked.'],
  ['thet', '“ဒါဆို ဒီနေ့ ငါ့မွေးနေ့ပဲ။ …မုန့် ဘယ်မှာလဲ။”', '“So today is my birthday. …Where’s the cake?”'],
];

// ---------------------------------------------------------------------------
// The dream of the rice. Nobody here is trying to be clever: U Ba Hla says
// what a farmer would say to somebody new at it, and Grandpa what comes into
// his head while he watches or helps.

/** By the field, before anything has been touched. */
export const landed = (then: () => void): TalkLine => {
  const go: TalkChoice = { my: 'ကိုယ့်ဘာသာ စမ်းကြည့်မယ်', en: 'Let me try it myself', pick: () => chat([
    ['thet', '“အေး၊ စမ်းကြည့်။ အဖိုး ဒီနားမှာပဲ ရှိမယ်။”', '“All right, try it. I’ll be right here.”'],
  ], then) };
  return chat([
    ['bahla', '“လာကြပြီလား။ ဒီကွက်ပဲ။ နွားတွေတော့ အစာကျွေးပြီးပြီ။”', '“There you are. This is the plot. The oxen have been fed.”'],
    ['thet', '“ကျေးဇူးပါ ဦးဘလှ။ ငါ့မြေးက လယ်တော့ တစ်ခါမှ မလုပ်ဖူးဘူးနော်။”', '“Thank you, U Ba Hla. My grandchild has never worked a field, mind you.”'],
    ['bahla', '“ရပါတယ်။ မှားလည်း ဘာမှ မဖြစ်ဘူး။ လုပ်ရင်း တတ်သွားမှာပေါ့။”', '“That’s fine. Nothing bad happens if you get it wrong. You pick it up as you go.”'],
  ], [
    go,
    { my: 'ဘယ်ကနေ စရမလဲ', en: 'Where do I start?', pick: () => chat([
      ['bahla', '“မြေအရင် ထွန်။ ပြီးရင် ရေသွင်းပြီး ပျိုးပင်စိုက်။ တစ်ကွက်လုံး မကုန်လည်း ရတယ်၊ လုပ်နိုင်သလောက်ပေါ့။”', '“Plough first. Then let the water in and plant. You don’t have to do the whole plot, just as much as you can.”'],
      ['thet', '“ပင်ပန်းရင်လည်း နားလိုက်။ အလျင်မလိုဘူး။”', '“And rest when you’re tired. There’s no hurry.”'],
    ], then) },
  ]);
};

/** What is said to somebody who comes over and asks. Which answers there are depends on the field. */
export interface Asks { sit?: () => void; join?: () => void; enough?: () => void; home?: () => void }
type Hint = 'plough' | 'water' | 'plant' | 'wait' | 'reap' | 'carry' | 'beat' | 'wood' | 'pot' | 'eat';
const ADVICE: Record<Hint, { thet: Part; bahla: Part }> = {
  plough: {
    thet: ['thet', '“နွားတွေက အဆင်သင့်ပဲ။ သွားကိုင်ကြည့်လေ။”', '“The oxen are ready. Go and take hold of the plough.”'],
    bahla: ['bahla', '“ထွန်လက်ကိုင်ကို ကိုင်ပြီး လျှောက်ရုံပဲ။ ကွေ့ချင်ရင် ဖြည်းဖြည်းကွေ့။”', '“Just hold the handle and walk. When you turn, turn slowly.”'],
  },
  water: {
    thet: ['thet', '“မြေက ခြောက်နေတုန်းပဲနော်။ ရေက ဘယ်က သွင်းရတာလဲ။”', '“The ground’s still dry, isn’t it? Where does the water come in?”'],
    bahla: ['bahla', '“ကန်သင်းပေါ်က ရေတံခါးလေး ဖွင့်လိုက်။ ရေပြည့်ရင် ပြန်ပိတ်။”', '“Open the little gate on the bund. Shut it again when there’s enough.”'],
  },
  plant: {
    thet: ['thet', '“ပျိုးစည်းတွေ ကန်သင်းဘေးမှာ ချထားတယ်။ ကြိုက်တဲ့နေရာက စစိုက်လိုက်။”', '“The seedlings are there by the bund. Start wherever you like.”'],
    bahla: ['bahla', '“ပျိုးတစ်စည်း ကိုင်သွား။ သုံးလေးပင်စီ ခွဲပြီး ထိုးစိုက်သွားရုံပဲ။”', '“Take a bundle. Push them in three or four at a time, that’s all.”'],
  },
  wait: {
    thet: ['thet', '“အခုတော့ လုပ်စရာ မရှိတော့ဘူး။ လာထိုင်ပါဦး။”', '“There’s nothing more to do for now. Come and sit down.”'],
    bahla: ['bahla', '“ကြီးအောင် စောင့်ရုံပဲ။ ရေမခန်းအောင်တော့ ကြည့်ပေး။”', '“Now it just has to grow. Only keep an eye on the water.”'],
  },
  reap: {
    thet: ['thet', '“စပါးတွေ မှည့်နေပြီလေ။ တံစဉ်က ပျိုးစည်းထားတဲ့နားမှာ။”', '“The rice is ripe. The sickle’s over where the seedlings were.”'],
    bahla: ['bahla', '“တံစဉ်ယူပြီး ရိတ်တော့။ ကြိုက်တဲ့ဘက်က စ။”', '“Take the sickle and cut. Start from whichever side you like.”'],
  },
  carry: {
    thet: ['thet', '“ကောက်စည်းတွေ ကျန်နေသေးတယ်။ ဖျာပေါ် သယ်ရအောင်။”', '“The sheaves are still lying there. Let’s get them onto the mat.”'],
    bahla: ['bahla', '“ကောက်စည်းကို ဖျာဆီ သယ်ခဲ့။ တစ်ခါတည်း သုံးစည်းလောက်ထိ ရတယ်။”', '“Bring the sheaves to the mat. You can manage three at a time.”'],
  },
  beat: {
    thet: ['thet', '“ပျဉ်ပြားပေါ် ရိုက်ချရတာ မဟုတ်လား။ ငါ ငယ်ငယ်က မြင်ဖူးတယ်။”', '“You beat them on the board, don’t you? I saw it done when I was small.”'],
    bahla: ['bahla', '“ကောက်စည်းကို ပျဉ်ပေါ် ရိုက်။ စပါးစေ့တွေ ကြွေကျလိမ့်မယ်။”', '“Beat the sheaf on the board. The grain drops off.”'],
  },
  wood: {
    thet: ['thet', '“ထင်းလိုသေးတယ်။ ဒီနားတစ်ဝိုက်မှာ သစ်ကိုင်းခြောက်တွေ တွေ့တယ်။”', '“We need firewood. I saw some dry branches lying about.”'],
    bahla: ['bahla', '“ထင်း သုံးချောင်းလောက် ကောက်ခဲ့။ ဖိုထဲ ထည့်ထား။”', '“Pick up three sticks or so and put them in the hearth.”'],
  },
  pot: {
    thet: ['thet', '“ချက်ကြရအောင်။ ဗိုက်ဆာလာပြီ။”', '“Let’s cook. I’m getting hungry.”'],
    bahla: ['bahla', '“ဆန်က ရပြီ။ အိုးတည်လိုက်တော့။”', '“The rice is ready for the pot. Put it on.”'],
  },
  eat: {
    thet: ['thet', '“ထမင်း ကျက်ပြီလေ။ လာ၊ စားကြမယ်။”', '“The rice is done. Come on, let’s eat.”'],
    bahla: ['bahla', '“ပူတုန်း စားကြပါ။”', '“Eat it while it’s hot.”'],
  },
};
export type RiceHint = Hint;
/** Somebody is spoken to in the middle of the work. */
export function asked(who: 'thet' | 'bahla', about: Hint, can: Asks, helping: boolean): TalkLine {
  const out: TalkChoice[] = [];
  const shut = (f?: () => void) => () => { f?.(); return null; };
  if (can.sit) out.push({ my: 'ခဏ ထိုင်မယ်', en: 'Sit down for a while', pick: shut(can.sit) });
  if (can.join) out.push(who === 'thet'
    ? { my: 'အဖိုးလည်း လာလုပ်ပါလား', en: 'Come and do some too, Grandpa', pick: () => chat([['thet', '“လုပ်မယ်လေ။ ဒါပေမဲ့ ငါ့ကို မစောင့်နဲ့နော်၊ ငါက နှေးတယ်။”', '“All right. Don’t wait for me, though. I’m slow.”']], can.join!) }
    : { my: 'တစ်ဝက်လောက် ကူလုပ်ပေးပါလား', en: 'Could you do some of it with me?', pick: () => chat([['bahla', '“ကူမယ်လေ။ မင်းက ဟိုဘက်က လုပ်လာ၊ ကျုပ် ဒီဘက်က လုပ်မယ်။”', '“Sure. You work from that side and I’ll take this one.”']], can.join!) });
  if (can.enough) out.push(who === 'thet'
    ? { my: 'နားတော့ အဖိုး', en: 'Have a rest, Grandpa', pick: () => chat([['thet', '“အေး၊ ခါးလည်း တောင့်နေပြီ။”', '“Yes. My back’s gone stiff anyway.”']], can.enough!) }
    : { my: 'ရပါပြီ၊ ကျန်တာ ကိုယ်တိုင် လုပ်မယ်', en: 'That’s plenty, I’ll do the rest', pick: () => chat([['bahla', '“အေးအေး။ လိုရင် ခေါ်လိုက်။”', '“Right you are. Call me if you need me.”']], can.enough!) });
  if (can.home) out.push({ my: 'ဒီနေ့တော့ ဒီလောက်ပဲ', en: 'That’s enough for today', pick: () => chat([['thet', '“အေး၊ ပြန်ကြစို့။ လယ်က ဘယ်မှ မပြေးဘူး။ နောက်မှ ဆက်လုပ်တာပေါ့။”', '“Yes, let’s go. The field’s not going anywhere. We’ll carry on another time.”']], can.home!) });
  out.push({ my: 'ဆက်လုပ်လိုက်ဦးမယ်', en: 'Back to work', pick: () => null });
  const said: Part = helping && who === 'thet' ? ['thet', '“ငါ လုပ်တာ မှန်ရဲ့လား။ …တစ်ခုခု မှားရင် ပြော။”', '“Am I doing this right? …Tell me if I’m not.”'] : ADVICE[about][who];
  return chat([said], out);
}
/** Before the pot goes on. */
export const measured = (then: (water: -1 | 0 | 1) => void): TalkLine => {
  const pour = (my: string, en: string, n: -1 | 0 | 1, say: Part): TalkChoice => ({ my, en, pick: () => chat([say], () => then(n)) });
  return chat([['thet', '“ဆန်ဆေးပြီးပြီ။ ရေ ဘယ်လောက် ထည့်မလဲ။”', '“The rice is washed. How much water?”']], [
    pour('လက်တစ်ဆစ်လောက်', 'Up to the first finger joint', 0, ['thet', '“အဲဒါ မှန်တယ်။ ငါ သင်္ဘောပေါ်မှာလည်း အဲဒီလိုပဲ တိုင်းတာ။”', '“That’s it. That’s how I always measured on the boat.”']),
    pour('နည်းနည်းပဲ', 'Just a little', -1, ['thet', '“နည်းမနေဘူးလား။ …ထားပါ၊ မင်းချက်တာပဲ။”', '“Isn’t that too little? …Never mind, you’re the cook.”']),
    pour('များများ', 'Plenty', 1, ['thet', '“ပျော့တော့ ပျော့မယ်။ ငါ့သွားနဲ့တော့ အဆင်ပြေတာပေါ့။”', '“It’ll come out soft. That suits my teeth.”']),
  ]);
};

export type RiceTaste = 'good' | 'burnt' | 'soft' | 'hard';
/** Said out loud while the work goes on, each when there is a reason for it. */
export const FIELD: Record<string, Part[]> = {
  hold: [['bahla', 'လက်ကိုင်ကို မြဲမြဲကိုင်ထား။ နွားတွေက သူတို့ဘာသာ သွားလိမ့်မယ်။', 'Keep a firm hold. The oxen will do the walking.']],
  straight: [['bahla', 'ဖြောင့်သားပဲ။ အရင်က တကယ် မထွန်ဖူးဘူးလား။', 'That’s nice and straight. You’ve really never done this before?']],
  crooked: [['thet', 'ကောက်သွားပြီ၊ ကောက်သွားပြီ။', 'It’s going crooked, it’s going crooked.'], ['bahla', 'ကောက်လည်း ရတယ်။ စပါးက ပေါက်တာပဲ။', 'Crooked’s fine. Rice comes up just the same.']],
  hurry: [['bahla', 'ဟေ့ ဖြည်းဖြည်း။ သူတို့ မောနေပြီ။', 'Hey, easy. They’re getting tired.']],
  some: [['bahla', 'ဒီလောက်ဆို စိုက်လို့ ရပြီ။ ဆက်ထွန်ချင်လည်း ထွန်ပေါ့။', 'That’s enough to start planting. Keep going if you want to.']],
  whole: [['bahla', 'တစ်ကွက်လုံး ပြီးသွားပြီပဲ။ ရေသောက်ပါဦး။', 'You’ve done the whole plot. Have some water.']],
  water: [['thet', 'ရေလာပြီ။ အေးနေတာပဲ။', 'Here comes the water. Oh, that’s cold.']],
  full: [['bahla', 'ရေပြည့်ပြီ။ ပိတ်လို့ ရပြီ။', 'It’s full. You can shut it now.']],
  hardground: [['bahla', 'မြေက မာနေသေးတယ်။ ရေအရင်သွင်းရင် စိုက်ရတာ ပိုလွယ်မယ်။', 'The ground’s still hard. It’s easier if you let the water in first.']],
  plant: [['bahla', 'အဲဒီလိုပဲ။ အမြစ်လေး မြုပ်ရုံ။ အနက်ကြီး မစိုက်နဲ့။', 'Just like that. Only the roots go under. Not too deep.']],
  back: [['thet', 'ခါးမနာဘူးလား။ ခဏဖြစ်ဖြစ် မတ်မတ်ရပ်ပါဦး။', 'Doesn’t your back hurt? Stand up straight for a minute.']],
  pot: [['thet', 'ငါတို့ စားဖို့တော့ လောက်ပြီထင်တယ်။', 'I think that’s enough for the two of us.'], ['bahla', 'လောက်တယ်။ ပိုစိုက်ရင် ပိုတာ ရောင်းလို့ရတယ်။', 'It is. Plant more and you can sell what’s over.']],
  thirsty: [['bahla', 'ပျိုးပင်တွေ ညှိုးနေပြီ။ ရေသွင်းပေးလိုက်ဦး။', 'The seedlings are wilting. Let some water in.']],
  wait: [['bahla', 'ကျန်တာက စောင့်ရုံပဲ။ နားချင်နား၊ ရွာထဲ လျှောက်ချင်လည်း လျှောက်။', 'Now we just wait. Rest, or have a walk round the village if you like.']],
  weeds: [['bahla', 'မြက်တွေ ထွက်လာပြီ။ အားရင် နုတ်ပေးလိုက်။', 'There are weeds coming up. Pull them if you have a moment.']],
  clean: [['bahla', 'ရှင်းသွားပြီ။ တော်တယ်။', 'That’s them gone. Good.']],
  birds: [['thet', 'ဟိုမှာ စာကလေးတွေ စပါး လာစားနေပြီ။ မောင်းလိုက်ဦး။', 'Look, the sparrows are at the rice. Go and chase them off.']],
  flown: [['thet', 'ပြေးပြီ၊ ပြေးပြီ။ …ပြန်လာဦးမှာ။', 'There they go. …They’ll be back.']],
  sit1: [['thet', 'သင်္ဘောပေါ်မှာ ထမင်းချက်လာတာ နှစ်လေးဆယ်ကျော်ပြီ။ ဆန်ကတော့ အမြဲ ဝယ်ရတာ။', 'I cooked rice on that boat for more than forty years. We always had to buy it.'], ['thet', 'ဘယ်သူစိုက်တာလဲလို့ တစ်ခါမှ မတွေးမိဘူး။', 'I never once thought about who grew it.']],
  sit2: [['thet', 'မင်းအဖေ ငယ်ငယ်က လယ်ထဲဆင်းပြီး ငါးဖမ်းတာ ကြိုက်တယ်တဲ့။ စာထဲမှာ ရေးထားတာ။', 'Your father liked catching fish in the paddies when he was small. He wrote to me about it.'], ['thet', 'ငါကတော့ မမြင်လိုက်ရဘူး။', 'I never saw it myself.']],
  sit3: [['thet', 'အခုလို ထိုင်ကြည့်ရတာ ကောင်းတယ်နော်။', 'It’s nice, sitting and looking at it like this.'], ['thet', 'မင်းလည်း လာခဲ့တာ ကောင်းတယ်။', 'I’m glad you came.']],
  rain: [['thet', 'မိုးရွာပြီ။ အထဲမဝင်တော့ဘူးနော်၊ အေးအေးလေး ကောင်းတယ်။', 'It’s raining. Let’s not go in. It’s lovely and cool.']],
  ripe: [['bahla', 'ကြည့်ဦး၊ ဝါနေပြီ။ ရိတ်လို့ ရပြီ။', 'Look at that, it’s turned yellow. You can cut it now.']],
  drain: [['bahla', 'ရေ ဖောက်ချလိုက်ရင် ရိတ်ရတာ ပိုလွယ်တယ်။', 'It’s easier to cut if you let the water out.']],
  reap: [['thet', 'တံစဉ်က ထက်တယ်။ လက်ကို သတိထား။', 'That sickle’s sharp. Mind your hand.']],
  smell: [['thet', 'ဒီအနံ့ကို မှတ်မိတယ်။ ငါ့အမေ လယ်က ပြန်လာရင် ဒီအနံ့ပဲ။', 'I remember this smell. My mother smelled of it when she came home from the fields.']],
  sheaf: [['bahla', 'တစ်စည်းရပြီ။ ဖျာပေါ် သယ်ခဲ့လို့ ရပြီ။', 'That’s one sheaf. You can bring it to the mat.']],
  heavy: [['thet', 'လေးနေပြီ။ တစ်စည်းချင်း သယ်ပါလား။', 'That looks heavy. Why not take them one at a time?']],
  beat: [['bahla', 'အား မစိုက်နဲ့။ ဖြည်းဖြည်းရိုက်လည်း ကြွေတယ်။', 'Don’t strain. It comes off even if you go gently.']],
  grain: [['bahla', 'ဒီစပါးကို ကျုပ် ဆန်ဖွတ်ပေးမယ်။ ထင်းသာ သွားကောက်ထား။', 'I’ll husk this for you. You go and find some firewood.']],
  lit: [['thet', 'မီးတောက်ပြီ။ …မီးခိုးက ငါ့ဘက်ချည်း လာနေတယ်။', 'It’s caught. …Why does the smoke always come my way?']],
  low: [['thet', 'မီးငြိမ်းတော့မယ်။ ယပ်လေး ခတ်လိုက်ဦး။', 'The fire’s going out. Fan it a bit.']],
  high: [['thet', 'မီးကြီးနေပြီ။ ခဏ မခတ်နဲ့ဦး။', 'The fire’s too big. Stop fanning for a moment.']],
  nearly: [['thet', 'အနံ့ ထွက်လာပြီ။ သိပ်မကြာတော့ဘူး။', 'I can smell it. Not long now.']],
  ready: [['thet', 'ကျက်လောက်ပြီ။ အိုးချလို့ ရပြီ။', 'That should be done. You can take it off.']],
  burning: [['bahla', 'တူးနံ့ ထွက်နေပြီ! အိုးချ၊ အိုးချ!', 'It’s burning! Take it off, take it off!']],
  raw: [['thet', 'မာနေသေးတယ်။ ခဏလောက် ပြန်တည်လိုက်။', 'It’s still hard. Put it back for a bit.']],
  good: [['thet', '…ကောင်းတယ်။', '…It’s good.'], ['bahla', 'ဆန်သစ်ဆိုတော့ ချိုတယ်။ ဟင်းတောင် မလိုဘူး။', 'New rice is sweet. You don’t even need curry with it.'], ['thet', 'ထပ်ထည့်ပါဦး။', 'Give me some more.']],
  burnt: [['thet', 'အောက်က နည်းနည်း တူးသွားတယ်။', 'It’s caught a little at the bottom.'], ['bahla', 'ကျုပ်က ထမင်းချိုး ကြိုက်တယ်။ ဒီဘက်ပေး။', 'I like the crust. Pass it here.'], ['thet', 'မပေးဘူး။ ငါလည်း ကြိုက်တယ်။', 'No. I like it too.']],
  soft: [['thet', 'ပျော့တယ်။ ငါ့အတွက်တော့ အနေတော်ပဲ။', 'It’s soft. Just right for me.'], ['bahla', 'ဆန်ပြုတ်နဲ့ သိပ်မကွာဘူးနော်။', 'It’s not far off porridge, you know.'], ['thet', 'ပူပူလေး စားလို့ကောင်းပါတယ်။', 'It’s nice and hot. I like it.']],
  hard: [['thet', 'နည်းနည်း မာတယ်။ …ဝါးနိုင်ပါသေးတယ်။', 'It’s a little hard. …I can still chew it.'], ['bahla', 'နောက်တစ်ခါ ရေ ပိုထည့်ပေါ့။', 'A bit more water next time.'], ['thet', 'ရပါတယ်။ မင်း ချက်ကျွေးတာပဲ။', 'It’s all right. You cooked it for me.']],
  own: [['thet', 'ငါ ဒီလိုထမင်း တစ်ခါလောက် စားဖူးချင်နေတာ… ကြာပြီ။', 'I’ve wanted to eat rice like this, just once… for a long time.'], ['thet', 'ကျေးဇူးပဲ မြေးရယ်။', 'Thank you, my dear.']],
  lady: [['bahla', 'ဟိုမှာ ထီးနီနဲ့ အဘွားတစ်ယောက်။ စောစောကတည်းက ရပ်ကြည့်နေတာ။ သိလား။', 'There’s an old lady over there with a red umbrella. She’s been standing there watching for a while. Do you know her?']],
};

/** After the plates are empty. */
export const eaten = (then: () => void): TalkLine => chat([
  ['thet', '“ဒီလယ်ကို မင်း ယူထားလိုက်။ ငါက ထမင်းတစ်နပ် စားချင်ရုံပဲ။”', '“You keep the field. I only wanted the one meal.”'],
  ['bahla', '“အော်၊ မေ့နေတာ။ အဘွားတစ်ယောက်က ဒါလေး ပေးခိုင်းသွားတယ်။ ခင်ဗျားတို့ ထမင်းစားပြီးမှ ပေးပါတဲ့။”', '“Oh, I nearly forgot. An old lady asked me to give you this. After you’d eaten, she said.”'],
], [{ my: 'ကြည့်မယ်', en: 'Let me see', pick: () => { then(); return null; } }]);

// ---------------------------------------------------------------------------
// The dream of the bell. Its story is the open world's own (src/living/bell.ts);
// these are the things that are only said because Grandpa is there. His father
// gave the bell, his son pawned it, and the life it paid for is the player's.

/** By the empty frame. */
export const empty = (then: () => void): TalkLine => {
  const go: TalkChoice = { my: 'ဦးဖိုးသာကို သွားမေးမယ်', en: 'Let’s ask U Phoe Thar', pick: () => { then(); return null; } };
  return chat([
    ['thet', '“ဒီနေရာပဲ။ ငယ်ငယ်က ညနေတိုင်း ဒီခေါင်းလောင်းသံ ကြားမှ အိမ်ပြန်တာ။ မပြန်ချင်ရင် မကြားဘူးလို့ ပြောတယ်။”', '“This is the place. As a boy I went home every evening when I heard that bell. When I didn’t want to, I said I hadn’t heard it.”'],
    ['you', '“အဖိုး… ခေါင်းလောင်း မရှိတော့တာ ဆယ်နှစ် ရှိပြီ။”', '“Grandpa… the bell has been gone ten years.”'],
    ['thet', '“…ငါ့မျက်စိ မကောင်းတာလို့ ထင်နေတာ။”', '“…I thought it was my eyes.”'],
    ['you', '“ဘယ်ရောက်သွားလဲ မေးရင် ရွာကလူတွေ စကားလွှဲကြတယ်။”', '“When I ask where it went, people here change the subject.”'],
    ['thet', '“စကားလွှဲတာ ငါ့အလုပ်။ သူများ လုပ်ရင် မကြိုက်ဘူး။ သွားမေးမယ်!”', '“Changing the subject is my job. I don’t like it when others do it. Let’s go and ask!”'],
  ], [go, { my: 'အဖိုးရဲ့အဖေက ဘယ်လိုလူလဲ', en: 'What was your father like, Grandpa?', pick: () => chat([
    ['thet', '“ဒီခေါင်းလောင်း လှူဖို့ နွားနှစ်ကောင်လုံး ရောင်းလိုက်တဲ့လူ။ အမေက တစ်လလုံး စကားမပြောဘူး။”', '“A man who sold both his oxen to give this bell. My mother didn’t speak to him for a month.”'],
    ['thet', '“ခေါင်းလောင်းသံ ပထမဆုံးကြားတဲ့ည၊ အမေ ပြန်ပြောတယ်။ ‘…အသံတော့ ကောင်းသားပဲ’ တဲ့။”', '“The night it first rang, she spoke. ‘…It does have a good voice,’ she said.”'],
  ], [go]) }]);
};

/** What he says, in the open, when the story has come this far. */
export const ALONG: Record<string, Part[]> = {
  board: [['thet', 'ငါ့မြေးကို သူခိုးတဲ့လား။ …ပျဉ်အောက်မှာ ဘာရှိလဲ သွားကြည့်မယ်။', 'They call my grandson a thief? …Let’s see what’s under that board.']],
  driver: [['thet', 'ဆေးဖိုးတဲ့။ …ငါ ပို့ပေးနိုင်ခဲ့တာပေါ့။ စာထဲမှာ တစ်ခါမှ မရေးဘူး။', 'Money for medicine. …I could have sent it. He never wrote a word about it.']],
  carver: [['thet', 'ဘယ်သူမှ သူ့ကို မမေးခဲ့ဘူးတဲ့။ …ငါ့သားကိုလည်း ဘယ်သူမှ မမေးခဲ့ဘူး။ ငါတောင် မမေးခဲ့ဘူး။', 'Nobody ever asked him, he says. …Nobody asked my son either. Not even me.']],
  brother: [['thet', 'ဆယ်နှစ်လုံးလုံး လတိုင်း အတိုးဆပ်တာတဲ့။ ခေါင်းမာတာ ငါ့ဆီက ပါတာပဲ။', 'Paying the interest every month for ten years. That stubbornness comes from me.']],
  carry: [['thet', 'လေးလား။ ငါ့အဖေက ဒါကို လှည်းနဲ့ သုံးရက် သယ်လာတာ။ ဟိုတုန်းက နွားရှိသေးတယ်လေ။', 'Heavy? My father brought it here by cart. It took three days. He still had the oxen then.']],
  lamps: [['thet', 'ဆီမီး ကိုးတန်း။ ငါ ရေတွက်မယ်။ မင်း ထွန်း။', 'Nine rows of lamps. I’ll count. You light them.']],
  tell: [['thet', 'ပြောချင်တာ ပြော။ ဘာပဲပြောပြော ငါ ဘေးမှာ ရပ်နေမယ်။', 'Say whatever you want to say. Whatever it is, I’ll be standing beside you.']],
  strike: [['thet', 'ဖြည်းဖြည်း ထိုး။ မင်းအဖေလည်း ကြားပါစေ။', 'Slowly. Let your father hear it too.']],
};
/** And when it is worth standing still for. */
const TOLD: Record<string, Part[]> = {
  ask: [
    ['', 'အဖိုးက ခေါင်းလောင်းလျှာကို လက်ထဲမှာ ချိန်ကြည့်တယ်။', 'Grandpa weighs the tongue of the bell in his hand.'],
    ['thet', '“ခြောက်နှစ်သားတုန်းက ဒါကို ငါ ကိုင်ဖူးတယ်။ ခြေထောက်ပေါ် ကျတာ အခုထိ မှတ်မိတယ်။”', '“I held this when I was six. I dropped it on my foot, and I can still feel it.”'],
    ['thet', '“သူခိုးက ရောင်းလို့ရတာကို ယူတယ်။ ဒီလူက အသံကို ချန်ထားခဲ့တယ်။ …ဒါ သူခိုး မဟုတ်ဘူး။”', '“A thief takes what he can sell. Whoever this was left the voice behind. …That’s no thief.”'],
  ],
  dealer: [
    ['', 'အဖိုးက ခေါင်းလောင်းစာကို လက်ချောင်းနဲ့ ထောက်ဖတ်တယ်။ သူ့အဖေနာမည်။', 'Grandpa reads the writing on the bell with one finger. It is his father’s name.'],
    ['thet', '“ငါ့အဖေ လှူတဲ့ ခေါင်းလောင်း။ ငါ့သား ပေါင်တဲ့ ခေါင်းလောင်း။ …ငါ့မြေး အသက်ရှင်နေတယ်။”', '“The bell my father gave. The bell my son pawned. …And my grandchild is alive.”'],
    ['thet', '“ငါ့အဖေ သိရင် နှစ်လုံး လှူမှာ။”', '“If my father had known, he’d have given two.”'],
    ['you', '“အဖိုး…”', '“Grandpa…”'],
    ['thet', '“မငိုနဲ့ဦး! ငါ အရင်ငိုမှာ။ ငါက အကြီးဆုံးလေ။”', '“No crying yet! I go first. I’m the oldest.”'],
  ],
  price: [
    ['nay', '“…သင်္ဘောအဖိုးလား။”', '“…Grandpa from the boat?”'],
    ['thet', '“ငါ့ဦးထုပ်ကို မြစ်ထဲ ပစ်ချတဲ့ ငါးနှစ်သားလေး။ မှတ်မိတာပေါ့။”', '“The five-year-old who threw my hat in the river. Of course I remember.”'],
    ['nay', '“ဆယ်နှစ်လုံးလုံး အိမ်မပြန်ရဲခဲ့ဘူး အဖိုး။”', '“For ten years I haven’t dared go home, Grandpa.”'],
    ['thet', '“ဆယ်နှစ်တည်းလား။ ငါက နှစ်ရှစ်ဆယ်။ ငါ နိုင်တယ်။”', '“Only ten? I managed eighty. I win.”'],
    ['', 'ကိုနေလင်း ရယ်တယ်။ ပြီးတော့ မျက်ရည် သုတ်တယ်။', 'Ko Nay Lin laughs. Then he wipes his eyes.'],
  ],
};

export const toldAt = (step: string): TalkLine | null => (TOLD[step] ? chat(TOLD[step], () => {}) : null);

/** When the village has had its three strokes. */
export const mayI = (then: () => void): TalkLine => chat([
  ['', 'ခေါင်းလောင်းသံ တိတ်သွားတယ်။ အဖိုးက မလှုပ်ဘဲ ရပ်နေတုန်းပဲ။', 'The sound dies away. Grandpa is still standing there.'],
  ['thet', '“…ငါလည်း တစ်ခါလောက် ထိုးကြည့်လို့ ရမလား။”', '“…Could I have a go, just once?”'],
], [{ my: 'ဒါ အဖိုးရဲ့ ခေါင်းလောင်းပဲ', en: 'It’s your bell, Grandpa', pick: () => { then(); return null; } }]);
/** Two strokes, a pause, and one. */
export const struck = (then: () => void): TalkLine => chat([
  ['thet', '“…ဒီအသံပဲ။ ဘာမှ မပြောင်းဘူး။ ပြောင်းသွားတာက ငါ။”', '“…That’s the voice. It hasn’t changed at all. I’m the one who has.”'],
  ['you', '“နှစ်ချက်၊ ခဏရပ်၊ တစ်ချက်။ ဘာလို့ အဲဒီလို ထိုးတာလဲ အဖိုး။”', '“Two, a pause, and one. Why did you strike it like that, Grandpa?”'],
  ['thet', '“လက်ချော်တာ။”', '“My hand slipped.”'],
  ['phoe', '“လက်ချော်တာက တော်တော် စည်းချက်ကျတာပဲ။ …အော်၊ အဘွားတစ်ယောက်က ဒါလေး ပေးခိုင်းသွားတယ်။ ‘သူ ထိုးပြီးမှ ပေးပါ’ တဲ့။”', '“That hand slips in very good time. …Oh, an old lady left you this. ‘Only after he has struck it,’ she said.”'],
], [{ my: 'ကြည့်မယ်', en: 'Let me see', pick: () => { then(); return null; } }]);
/** As she goes. */
export const GREEN: Part[] = [['phoe', 'ဟိုမှာ… အနီရောင်ထီးနဲ့။ မိုးလည်း မရွာဘဲနဲ့။', 'There she goes… with a red umbrella. And it isn’t even raining.']];

// ---------------------------------------------------------------------------
// The dream of the mud fight. The four he lost to are people of the villages:
// an elder, a bus driver, a stone carver and a dealer in old things.

interface Fight { play(): void; later(): void; wager(): { risk: string; note: string; ok: boolean } | null }
const fight = (c: Fight, my: string, en: string): TalkChoice => { const w = c.wager(); return { my: w ? `${my} · ${w.risk}` : my, en, note: w?.note, disabled: !!w && !w.ok, pick: () => { c.play(); return null; } }; };
const later = (c: Fight): TalkChoice => ({ my: 'နောက်မှ ပြန်လာမယ်', en: 'We’ll come back later', pick: () => { c.later(); return null; } });

export const FIGHT: { title: T2; sub: string; dance: Part[] } = {
  title: ['ရှစ်ဆယ်နှစ်အကြွေး', 'An eighty-year-old score'],
  sub: 'အဖိုး၊ ဘိုဘို၊ ချောစု နဲ့ မင်း · Grandpa, Bo Bo, Chaw Su and you',
  dance: [
    ['thet', 'ငါ နိုင်ပြီ! ငါ နိုင်ပြီ! ရှစ်ဆယ်နှစ် ကြာတယ်၊ ဒါပေမဲ့ ငါ နိုင်ပြီ!', 'I won! I won! It took eighty years, but I WON!'],
    ['bobo', 'အဖိုး… ဒူး သတိထား!', 'Grandpa… mind your knees!'],
  ],
};

/** Shouted by all four of them. */
export const CROW: T2[] = [['ရှစ်နှစ်ဆက်!', 'Eight years running!'], ['ကိုးနှစ်ဆက်!', 'Nine years running!'], ['ဆယ်နှစ်ဆက်! …ရေတောင် မရေနိုင်တော့ဘူး!', 'Ten! …We’re losing count!']];

/** Under the awning, the first time. */
export const gathered = (c: Fight): TalkLine => chat([
  ['thet', '“သင်္ဘောက ခွင့်ရတိုင်း ရွာကကလေးတွေနဲ့ ရွှံ့ပစ်တမ်း ကစားတယ်။ ခုနစ်နှစ်ဆက် ရှုံးတယ်။ ကလေးလေးယောက်ကို။”', '“Every leave from the ship, I had a mud fight with the village children. I lost seven years running. To four children.”'],
  ['you', '“အဲဒီကလေးတွေ အခု ဘယ်မှာလဲ။”', '“Where are those children now?”'],
  ['thet', '“မင်းရှေ့မှာလေ။”', '“Right in front of you.”'],
  ['phoe', '“ရွာလူကြီးကို ‘ကလေး’ လို့ မခေါ်ပါနဲ့။ …ဦးလေးသက်ရှည်၊ ရှုံးဖို့ အသင့်ပဲလား။”', '“Kindly don’t call the village elder a child. …Well, Uncle Thet Shay, ready to lose?”'],
  ['myint', '“ကျုပ်က ဆိုင်ကယ်ပေါ်က မဆင်းဘူး။ ဒူးနာလို့။ မှတ်တိုင်တိုင်း ရပ်မယ်။”', '“I’m not getting off the motorbike. Bad knees. But I’ll call at every stop.”'],
  ['thaung', '“ကျုပ်က ပစ္စည်းဟောင်း ရောင်းတဲ့လူ။ အနိုင်ကိုလည်း ရောင်းတယ်။ ဈေးညှိလို့ ရတယ်။”', '“I deal in old things. I also sell victories. The price is open to discussion.”'],
  ['bobo', '“အဲဒီ ကျောက်ရုပ်က ဘယ်ကလာတာလဲ။”', '“Where did that statue come from?”'],
  ['kyi', '“…ကျောက်ရုပ် မဟုတ်ဘူး။”', '“…Not a statue.”'],
  ['bobo', '“အား!!”', '“AAH!!”'],
  ['chaw', '“ရွှံ့ မဟုတ်တော့ဘူး အဖိုး။ မှင်ရည်သေနတ်။ တစ်ချက်ထိရင် ထွက်၊ တစ်ဖက်လုံး ထွက်ရင် ရှုံး။”', '“It isn’t mud any more, Grandpa. It’s paint guns. One splash and you’re out; lose the whole team and you lose.”'],
  ['thet', '“မြေး၊ ငါ့နောက် လိုက်ခဲ့။ …မဟုတ်ဘူး၊ ငါ မင်းနောက် လိုက်မယ်။”', '“Follow me, child. …No. I’ll follow you.”'],
], [fight(c, 'စမယ် အဖိုး!', 'Let’s go, Grandpa!'), { my: 'ဘာကြောင့် ခုနစ်နှစ်လုံး ရှုံးတာလဲ', en: 'How did you lose seven years in a row?', pick: () => chat([
  ['thet', '“ငါက လူကြီးလေ။ အားနာလို့ အနိုင်ပေးတာ။”', '“I was the grown-up. I let them win, out of kindness.”'],
  ['phoe', '“တစ်နှစ်မှာ ခင်ဗျား နွားတင်းကုပ်ထဲ ဝင်ပုန်းတယ်လေ။”', '“One year you hid in the cowshed.”'],
  ['thet', '“အားနာလို့ ဝင်ပုန်းတာ!”', '“Out of kindness!”'],
], [fight(c, 'စမယ်!', 'Let’s go!'), later(c)]) }, later(c)]);
/** When they meet again. */
export const rematch = (c: Fight): TalkLine => chat([
  ['thaung', '“ပြန်လာပြီလား။ ဒီနေ့ အနိုင်က လျှော့ဈေးနဲ့ ရှိတယ်။”', '“Back again? Victories are on sale today.”'],
  ['thet', '“မဝယ်ဘူး! ကိုယ်တိုင် ယူမယ်!”', '“I’m not buying! I’ll take mine myself!”'],
], [fight(c, 'စမယ်!', 'Let’s go!'), later(c)]);

const LOST: Part[][] = [
  [['phoe', '“ရှစ်နှစ်ဆက်နော် ဦးလေး။ စာရင်းမှတ်ထားတယ်။”', '“Eight in a row, Uncle. I’m keeping a record.”'], ['thet', '“ရှုံးတာ မဟုတ်ဘူး! သူတို့ ဘယ်လောက်မောပြီလဲ စမ်းကြည့်တာ!”', '“We didn’t lose! We were finding out how tired they are!”']],
  [['myint', '“နောက်တစ်ပတ်လည်း ဒီမှတ်တိုင်မှာပဲ ရပ်မယ်။ …ဒါပေမဲ့ ခြေထောက် နည်းနည်း ညောင်းလာပြီ။”', '“Next time round I’ll stop right here again. …My legs are getting a bit stiff, though.”'], ['thet', '“ကြားလား! ညောင်းနေပြီ!”', '“Hear that? They’re stiff!”']],
  [['thaung', '“အနိုင်တွေ များလာတော့ ဈေးကျတယ်။ …အသက်ရှူလို့တောင် မဝတော့ဘူး။”', '“With so many wins, the price is dropping. …I can hardly catch my breath.”'], ['thet', '“အခုပဲ! သူတို့ မောနေတုန်း!”', '“Now! While they’re puffed!”']],
];
/** What it cost, before anything else is said. */
const withYears = (years: string, line: TalkLine): TalkLine => (years ? { who: '', my: years.split(' · ').slice(0, 2).join(' · '), en: years.split(' · ').slice(2).join(' · '), voice: null, choices: [{ my: 'ဆက်ရန်', en: 'Continue', pick: () => line }] } : line);
export const lostAgain = (n: number, years: string, joined: boolean, c: Fight): TalkLine => {
  const line = chat([...LOST[Math.min(LOST.length, Math.max(1, n)) - 1], ...(joined ? [] : [['chaw', '“မင်းလည်း ပစ်ပါဦး! မင်း မပစ်ရင် ငါတို့ မနိုင်ဘူး!”', '“You have to shoot too! We can’t win without you!”'] as Part])], [fight(c, 'ချက်ချင်း ပြန်ကစားမယ်!', 'Again, right now!'), later(c)]);
  return withYears(years, line);
};
export const drawn = (c: Fight): TalkLine => chat([
  ['kyi', '“…သရေ။”', '“…A draw.”'],
  ['thet', '“သရေ ဆိုတာ ငါ့အတွက်တော့ အောင်ပွဲပဲ! …ဒါပေမဲ့ မလောက်သေးဘူး။”', '“For me a draw is a triumph! …But it isn’t enough.”'],
], [fight(c, 'ပြန်ကစားမယ်!', 'Again!'), later(c)]);
export const victory = (then: () => void): TalkLine => chat([
  ['', 'အသက်ရှူ မဝတော့မှ အဖိုး ရပ်လိုက်တယ်။ ရယ်နေတုန်းပဲ။', 'Out of breath, Grandpa stops at last. He is still laughing.'],
  ['phoe', '“…ကောင်းပါပြီ။ ခုနစ်နှစ်မှာ တစ်နှစ်။ ခင်ဗျား နိုင်တယ် ဦးလေး။”', '“…All right. Seven to one. You win this one, Uncle.”'],
  ['thet', '“မင်းတို့ လက်တည့်တာ ဘယ်သူ သင်ပေးတာလဲ။ ငါ ရှစ်ဆယ်နှစ် စဉ်းစားနေတာ။”', '“Who taught you to throw like that? I’ve wondered for eighty years.”'],
  ['myint', '“ဟို အစ်မကြီးလေ။ ခင်—”', '“That big girl, of course. Khin—”'],
  ['thet', '“နာမည် မပြောနဲ့!! …ခုနစ်နှစ်လုံးလုံးလား။”', '“DON’T say the name!! …All seven years?”'],
  ['kyi', '“…မုန့်ဖိုးတောင် ပေးသေးတယ်။”', '“…She even gave us pocket money.”'],
  ['', 'အဖိုးက မျက်နှာကို လက်နဲ့ အုပ်ထားတယ်။ ပုခုံးတွေ လှုပ်နေတယ်။ ငိုတာလား၊ ရယ်တာလား မသိရဘူး။', 'Grandpa hides his face in his hands. His shoulders shake. It is hard to say whether he is laughing or crying.'],
  ['thaung', '“အော်… အဘွားတစ်ယောက်က ဒါလေး ပေးခိုင်းသွားတယ်။ ‘သူ နိုင်မှ ပေးပါ’ တဲ့။ …၂,၀၀၀။”', '“Ah, an old lady left this for you. ‘Only if he wins,’ she said. …Two thousand.”'],
  ['phoe', '“ဘသောင်း!”', '“Ba Thaung!”'],
  ['thaung', '“…အလကားပါ။ အလကား။”', '“…It’s free. It’s free.”'],
], [{ my: 'ကြည့်မယ်', en: 'Let me see', pick: () => { then(); return null; } }]);
/** As she goes. */
export const YARD: Part[] = [['bobo', 'ဟိုမှာ… အနီရောင်ထီးနဲ့။ ပွဲတစ်ပွဲလုံး ထိုင်ကြည့်သွားတာ။ လက်ခုပ်တောင် တီးတယ်။', 'There she goes… the red umbrella. She watched the whole match. She even clapped.']];

// ---------------------------------------------------------------------------
// The dream of the ghost story. Whatever is said round the fire happens to the
// player, who is in it; the children believe none of it.

/** One thing in the telling: what happens, and what is said. */
export interface Telling { go?: string; say?: Part[]; hold?: number; ask?: Ask }
export interface Ask { who: Part; options: { line: T2; then: Telling[] }[] }

export const TALE: Record<string, Telling[]> = {
  start: [
    { say: [['thet', 'တစ်ခါက… လမိုက်ညမှာ… ရွာလယ်မှာ လူတစ်ယောက် တစ်ယောက်တည်း ရပ်နေတယ်။', 'Once… on a night with no moon… somebody stood all alone in the middle of the village.'],
      ['toe', 'အဲဒါ သူလား။', 'Is that them?'],
      ['thet', 'အေး၊ သူပဲ! ဆီမီး ငါးလုံး ထွန်းရမယ်။ မထွန်းနိုင်ရင်… မနက် မလာတော့ဘူး!', 'It is! There are five lamps to light. If they can’t… morning never comes!']] },
    { go: 'seven', say: [['thet', 'ဇွန်ဘီ… ခုနစ်ကောင် ထွက်လာတယ်!', 'And then… SEVEN zombies came out!']], hold: 1.6 },
    { say: [['su', 'မနေ့က နှစ်ကောင်လို့ ပြောတာ။', 'You said two yesterday.']] },
    { go: 'two', say: [['thet', '…အေး။ နှစ်ကောင်။', '…All right. Two.']] },
  ],
  lamp1: [
    { go: 'feet', say: [['ni', 'ဇွန်ဘီက ဖိနပ် စီးလား။', 'Do zombies wear shoes?'], ['thet', '…ဖိနပ်?', '…Shoes?'], ['su', 'မစီးရင် ဆူး စူးမှာပေါ့။', 'If they don’t, they’ll get thorns in their feet.']] },
    { go: 'cross', say: [['thet', 'စီးတယ်! အပြေးဖိနပ်! အမြန်ဆုံးဟာ!', 'They do! Running shoes! The fastest kind!']], hold: 3 },
    { say: [['khwar', 'ဇွန်ဘီက မပြေးနိုင်ဘူး အဖိုး။ ဒူး မကောင်းဘူး။', 'Zombies can’t run, Grandpa. They’ve got bad knees.']] },
    { go: 'calm', say: [['thet', '…ငါ့လိုပဲပေါ့။ ကောင်းပြီ၊ ဖြည်းဖြည်း လျှောက်တယ်။', '…Same as me, then. Fine. They walked. Slowly.']] },
  ],
  lamp2: [
    { go: 'elder', say: [['thet', 'အဲဒီအချိန်… ရွာလူကြီး ဇွန်ဘီ ပေါ်လာတယ်!', 'Just then… the zombie VILLAGE ELDER appeared!'],
      ['phoe', 'ငါ့ကို ဇွန်ဘီ မလုပ်နဲ့လို့ ပြောထားတယ်လေ!', 'I told you not to make me a zombie!'],
      ['thet', 'ပုံပြင်ထဲမှာ ငါက လူကြီး!', 'In this story, I’m the elder!']] },
    { go: 'elderOff', say: [['phoe', 'ကျုပ် အိမ်ပြန်ပြီ!', 'I’m going home!']] },
    { ask: { who: ['toe', 'ပြီးတော့ ဇွန်ဘီတွေ ဘာလုပ်ကြလဲ။', 'Then what did the zombies do?'], options: [
      { line: ['ကကြတယ်!', 'They danced!'], then: [{ go: 'dance', say: [['thet', 'ကတယ်! …ဘာလို့ ကတာလဲ မမေးနဲ့!', 'They danced! …Don’t ask me why!']] }] },
      { line: ['ငါးခြောက်နံ့ရလို့ ပြေးကြတယ်!', 'They smelled dried fish and ran!'], then: [{ go: 'fish', say: [['thet', 'ငါးခြောက်! ငါ့သင်္ဘောက ငါးခြောက်! နံ့က မန္တလေးတိုင်အောင် ရတယ်!', 'Dried fish! From my own ship! You could smell it in Mandalay!']] }] },
    ] } },
  ],
  lamp3: [
    { say: [['su', 'သူက ဘာလို့ အိမ် မပြန်တာလဲ။', 'Why don’t they just go home?'], ['thet', 'အိမ်ပြန်ရင် ပုံပြင် ပြီးသွားမှာပေါ့!', 'Because then the story would be over!']] },
    { go: 'big', say: [['thet', 'အဲဒီမှာ… အကြီးဆုံးကောင် ထွက်လာတယ်! သရက်ပင်လောက် ကြီးတယ်!', 'And then… the BIGGEST one came out! As big as a mango tree!'], ['khwar', 'အဖိုးက အမြဲ ချဲ့ပြောတာ။', 'You always make it bigger.']], hold: 3 },
    { ask: { who: ['ni', 'အဲဒီ ကောင်ကြီးကို ဘယ်လို နိုင်လဲ။', 'How did they beat the big one?'], options: [
      { line: ['နှာချေလိုက်တာ ကျုံ့သွားတယ်!', 'It sneezed, and shrank!'], then: [{ go: 'tiny', say: [['thet', 'ဟတ်ချိုး! …လက်သန်းလောက်ပဲ ကျန်တော့တယ်!', 'Achoo! …And it was no bigger than a thumb!']] }] },
      { line: ['ကြောင်လေးတစ်ကောင် ကြောက်လို့ ပြေးတယ်!', 'It ran away from a kitten!'], then: [{ go: 'cat', say: [['thet', 'ညောင်! …အကြီးဆုံးကောင်က အရင်ဆုံး ပြေးတယ်!', 'Miaow! …And the biggest was the first to run!']] }] },
    ] } },
  ],
  lamp4: [
    { go: 'dark', say: [['thet', 'ဆီမီး တစ်လုံးပဲ ကျန်တော့တယ်။ …လေတိုက်လာတယ်။ …နောက်ကို လှည့်မကြည့်နဲ့။', 'Only one lamp left. …The wind got up. …Don’t look behind you.'],
      ['toe', '…ငါ မကြောက်ဘူးနော်။', '…I’m not scared, you know.'],
      ['ni', 'ဒါဆို ငါ့လက်ကို လွှတ်လေ။', 'Then let go of my hand.']] },
  ],
  lamp5: [{ go: 'dawn', say: [['thet', 'လင်းပြီ! မနက်ရောက်ပြီ! သူ… လွတ်သွားပြီ!', 'Light! Morning came! They… GOT AWAY!']] }],
  missed: [{ say: [['thet', 'မိသွား… မမိဘူး! မမိဘူး! ငါ ပြန်ပြောမယ်!', 'They were caught… no! They weren’t! Let me say that again!'], ['su', 'ခုနက မိသွားပြီလို့ ပြောတာ။', 'You just said they were caught.']] }],
  missed2: [{ say: [['thet', 'အရိပ်ကိုပဲ ဖမ်းမိတာ! …နောက်တစ်ခါဆို တကယ် မိတော့မယ်။', 'It only caught their shadow! …One more and it’ll be the real thing.'], ['khwar', '…အိပ်ချင်လာပြီ။', '…I’m getting sleepy.']] }],
  over: [{ say: [['thet', '…ပြီးတော့ ဇွန်ဘီက သူ့ကို ဖမ်းမိသွားတယ်။ …ပြီးပြီ။', '…And then the zombie caught them. …The end.']] }],
  scream: [{ say: [['toe', 'အား!! အမေ!!', 'AAAH! Mum!!'], ['ni', 'ငါ့ကို စောင့်ဦး!!', 'Wait for me!!']] }],
  twig: [{ say: [['thet', '…ဘယ်သူလဲ။ …အား!! အမေ!!', '…Who’s there? …AAAH! MUM!!']] }],
};

/** Round the fire, before he begins. */
export const fireside = (c: Fight): TalkLine => chat([
  ['toe', '“အဖိုးပုံပြင်က ကြောက်စရာကောင်းလား။”', '“Is your story scary, Grandpa?”'],
  ['thet', '“တစ်ညလုံး အိပ်လို့မရတော့ဘူး!”', '“You won’t sleep all night!”'],
  ['su', '“ဖေဖေက အဖိုးပုံပြင်ဆိုရင် ငါးမိနစ်နဲ့ အိပ်ပျော်တယ်တဲ့။”', '“Dad says your stories put him to sleep in five minutes.”'],
  ['thet', '“…ဒီတစ်ခါ မတူဘူး။ ဒီတစ်ခါ ပုံပြင်ထဲမှာ တကယ့်လူတစ်ယောက် ပါတယ်။ မြေး၊ ဝင်လိုက်စမ်း။”', '“…This time’s different. This time there’s a real person in it. In you go, child.”'],
  ['', 'ဆီမီး ၅ လုံးကို လိုက်ထွန်းပါ။ ဇွန်ဘီတွေ မမိစေနဲ့။ သုံးခါ မိရင် ကလေးတွေ အိပ်ပျော်သွားမယ်။', 'Light the five lamps, and don’t let the zombies catch you. Three times caught, and the children fall asleep.'],
], [fight(c, 'ပုံပြင်ထဲ ဝင်မယ်!', 'Into the story!'), later(c)]);
export const retold = (c: Fight): TalkLine => chat([
  ['ni', '“အဖိုး၊ ဇွန်ဘီပုံပြင် ထပ်ပြောပါ!”', '“Grandpa, tell the zombie one again!”'],
  ['thet', '“ဒီတစ်ခါ ပိုကြောက်စရာကောင်းတယ်။ …မင်းတို့ လက်ကိုင်ထား။”', '“It’s scarier this time. …Hold hands, all of you.”'],
], [fight(c, 'ပုံပြင်ထဲ ဝင်မယ်!', 'Into the story!'), later(c)]);
/** The story has ended too soon, and they have dropped off one by one. */
export const asleep = (years: string, c: Fight): TalkLine => withYears(years, chat([
  ['', 'ကလေးလေးယောက်လုံး အိပ်ပျော်နေတယ်။ တစ်ယောက်က ဟောက်တောင် ဟောက်နေတယ်။', 'All four of the children are asleep. One of them is snoring.'],
  ['thet', '“…ငါ့ပုံပြင်က ဆေးထက် ကောင်းတယ်။ …ထပ်ပြောမယ်! နှိုးလိုက်!”', '“…My stories work better than medicine. …Again! Wake them up!”'],
], [fight(c, 'ချက်ချင်း ပြန်စမယ်!', 'Again, right now!'), later(c)]));
export const boo = {
  proud: (then: () => void): TalkLine => chat([
    ['thet', '“မြင်လား! တစ်ယောက်မှ မအိပ်ဘူး! အိမ်ရောက်လည်း အိပ်မှာ မဟုတ်ဘူး!”', '“See that? Not one of them asleep! They won’t sleep at home either!”'],
    ['thet', '“ငယ်တုန်းက ငါ ပုံပြင် စပြောတာနဲ့ ကလေးတွေ အိပ်ပျော်ရော။ တစ်ယောက်ပဲ မအိပ်တာ။ …သူက ရယ်နေလို့။”', '“When I was young, they dropped off as soon as I began. Only one ever stayed awake. …She was laughing too hard.”'],
    ['', 'အဖိုးနောက်က ခြုံထဲမှာ သစ်ကိုင်းခြောက်တစ်ချောင်း ကျိုးတယ်။ ဖြောက်။', 'In the bushes behind Grandpa, a dry twig breaks. Snap.'],
  ], then),
  left: (first: boolean, then: () => void): TalkLine => chat([
    ['', '၉၉ နှစ်။ ဒီည အမြန်ဆုံး ပြေးတဲ့လူက အဖိုးပဲ။', 'Ninety-nine years old, and the fastest runner of the night.'],
    first ? ['', 'ခြုံထဲက ထွက်လာတာက သရဲ မဟုတ်ဘူး။ အနီရောင်ထီးတစ်ချောင်း။ သစ်တုံးပေါ်မှာ စက္ကူတစ်စ တင်ပြီး၊ ရယ်ရင်း ထွက်သွားတယ်။', 'What comes out of the bushes is no ghost. It is a red umbrella. She lays a scrap of paper on the log, and goes off laughing.']
      : ['', 'ခြုံထဲက ထွက်လာတာက ကြောင်တစ်ကောင်ပါ။', 'What comes out of the bushes is a cat.'],
    ['thet', '“…သူ သွားပြီလား။ …သရဲကို ပြောတာ။”', '“…Has she gone? …The ghost, I mean.”'],
  ], then),
};
/** As she goes. */
export const DARK: Part[] = [['thet', '…ထီးနဲ့ သရဲ ဘယ်မှာ ရှိလို့လဲ။', '…Since when do ghosts carry umbrellas?']];

// ---------------------------------------------------------------------------
// The birthday

type Plan = NonNullable<DreamState['feast']>;
/** What the day is to look like: three easy choices, and it begins. */
export const planned = (go: (f: Plan) => void, later: () => void): TalkLine => {
  const wait: TalkChoice = { my: 'နောက်မှ လုပ်မယ်', en: 'Another day', pick: () => { later(); return null; } };
  const f: Plan = { cake: 'tower', light: 'paper', hat: 'crown' };
  const hat = () => chat([['bobo', '“အဖိုး ခေါင်းပေါ် ဘာဆောင်ပေးမလဲ။ အဖိုးကို မပြောနဲ့ဦး။”', '“What shall we put on his head? Don’t tell him yet.”']], [
    { my: '👑 ရွှေစက္ကူ သရဖူ', en: 'A gold paper crown', pick: () => { f.hat = 'crown'; go(f); return null; } },
    { my: '🌼 ပန်းခွေ', en: 'A ring of flowers', pick: () => { f.hat = 'flowers'; go(f); return null; } },
  ]);
  const light = () => chat([['chaw', '“မီးတွေ ငါ ဆင်မယ်။ ဘယ်လို ကြိုက်လဲ။”', '“I’ll do the lights. What would you like?”']], [
    { my: '🏮 စက္ကူမီးပုံး', en: 'Paper lanterns', pick: () => { f.light = 'paper'; return hat(); } },
    { my: '✨ ရောင်စုံမီးလုံးလေးတွေ', en: 'Strings of coloured bulbs', pick: () => { f.light = 'stars'; return hat(); } },
  ]);
  return chat([['chaw', '“ဒီည ခေါင်းလောင်းကွင်းမှာ မွေးနေ့ပွဲ လုပ်မယ်။ အားလုံးကို ဖိတ်ပြီးပြီ။ စားပွဲပေါ် ဘာတင်မလဲ။”', '“The party’s tonight, on the green by the bell. Everyone’s invited. What goes on the table?”']], [
    { my: '🎂 ဖယောင်းတိုင် ၁၀၀ နဲ့ ကိတ်မုန့်', en: 'A cake with a hundred candles', pick: () => { f.cake = 'tower'; return light(); } },
    { my: '🍚 ကိုယ့်လယ်က ထမင်းတောင်ကြီး', en: 'A mountain of rice from your own field', pick: () => { f.cake = 'rice'; return light(); } },
    wait,
  ]);
};

export const FEAST: { title: T2; end: T2 } & Record<'car' | 'hello' | 'elders' | 'kids' | 'leaf' | 'judge' | 'tick' | 'wish' | 'hundred' | 'askBell' | 'early' | 'pause' | 'silence' | 'heard' | 'meet' | 'laugh' | 'cheese' | 'turned', Part[]> = {
  title: ['ငါ့မွေးနေ့', 'My birthday'],
  end: ['အဖိုးရဲ့ အိပ်မက် ၅ ခု', 'Grandpa’s five dreams · all of them'],
  car: [['sein', 'လမ်းဖယ်ကြ! မွေးနေ့ရှင် ပါတယ်!', 'Make way! Birthday boy aboard!']],
  hello: [['thet', 'လူတွေ အများကြီးပဲ။ …ဘယ်သူ သေတာလဲ။', 'What a crowd. …Who died?'], ['chaw', 'အဖိုးမွေးနေ့လေ!', 'It’s your birthday, Grandpa!']],
  elders: [['phoe', 'မုန့် ယူလာတယ်။ …မှင်က လျှော်လို့ မပြောင်ဘူး။', 'We brought cakes. …The paint won’t wash out.'], ['thet', 'မပြောင်စေနဲ့! လှတယ်!', 'Leave it in! It suits you!']],
  kids: [['toe', 'ဝူး… ငါတို့က ဇွန်ဘီတွေ!', 'Wooo… we’re zombies!'], ['su', 'ဖိနပ် စီးထားတယ်နော်။', 'With our shoes on.']],
  leaf: [['nay', 'အဖိုးအဖေရဲ့ ခေါင်းလောင်းပေါ်က ရွှေဆိုင်း တစ်ချပ်။ မုန့်ပေါ် တင်ပေးမယ်။', 'One gold leaf, left over from your father’s bell. It goes on top.']],
  judge: [['lone', 'ဒိုင်အနေနဲ့ ကြေညာမယ်! ၁၀၀ မှတ်! အနိုင်ရသူ… အဖိုး!', 'As referee, I hereby announce: one hundred points! The winner… GRANDPA!']],
  tick: [['chein', 'ကျုပ်နာရီတွေက အချိန်မတူကြဘူး။ …ဒီညတော့ အားလုံး တူနေတယ်။', 'No two of my clocks ever agree. …Tonight they all do.']],
  wish: [['thet', 'ဆုတောင်းရမှာလား။ …ငါ့မှာ တောင်းစရာ တစ်ခုပဲ ကျန်တော့တယ်။', 'Do I make a wish? …I’ve only got one left.']],
  hundred: [['thet', 'တစ်ရာ! …ဒူးက တစ်ရာ့ငါးဆယ်။', 'A hundred! …My knees are a hundred and fifty.']],
  askBell: [['thet', 'ချစ်။ …ခေါင်းလောင်း ထိုးပေးစမ်း။ နှစ်ချက်။ ခဏရပ်။ တစ်ချက်။', 'Child. …Ring the bell for me. Twice. Wait a little. Then once.']],
  early: [['thet', 'ခဏရပ်လို့ ပြောတယ်လေ! …ရတယ်၊ နောက်တစ်ချက်။', 'I said wait a little! …Never mind. Now, once more.']],
  pause: [['thet', '…ခဏ။', '…Wait.']],
  silence: [['thet', '…ရပါတယ်။ သူ အသက်ကြီးပြီပဲ။ မေ့နေမှာပေါ့။', '…It’s all right. She’s old now. She’ll have forgotten.']],
  heard: [['bobo', 'အဲဒါ… အိုးဖုံး တီးနေတာလား။', 'Is that… somebody banging a pot lid?'], ['thet', '…နှစ်ချက်။ ခဏရပ်။ တစ်ချက်။', '…Two. A pause. And one.']],
  meet: [
    ['khin', 'ထမင်းစားပြီးပြီလား။', 'Have you eaten?'],
    ['thet', '…နင် နောက်ကျတယ်။', '…You’re late.'],
    ['khin', 'နင်က အနှစ်ရှစ်ဆယ် နောက်ကျတာ။ ငါက ငါးမိနစ်။', 'You’re eighty years late. I’m five minutes.'],
    ['thet', 'ငါ အကုန်နိုင်ပြီ။ ငါးခုလုံး။', 'I won them all. All five.'],
    ['khin', 'သိတယ်။ အကုန် ကြည့်နေတာ။ …ငါ့ကိုတော့ မနိုင်သေးဘူးနော်။', 'I know. I watched every one. …You still haven’t beaten me, though.'],
    ['thet', 'ဘာပြိုင်မလဲ။', 'What’s the contest?'],
    ['khin', 'ဘယ်သူ ပိုအသက်ရှည်မလဲ။', 'Who lives longer.'],
  ],
  laugh: [['bobo', 'ဟားဟား! …သူတို့ မရယ်ဘူး။ တကယ် ပြိုင်နေတာ။', 'Ha ha! …They’re not laughing. They mean it.']],
  cheese: [['lone', 'ဓာတ်ပုံရိုက်မယ်! အားလုံး ဒီဘက်ကြည့်! တစ်… နှစ်…', 'Photograph! Everyone look this way! One… two…']],
  turned: [['chaw', 'ဖိုးလုံး! နင့်မျက်နှာကြီးပဲ ပါတယ်! ကင်မရာ ပြောင်းပြန်ကြီး!', 'Phoe Lone! That’s just your own face! You’ve got it back to front!'], ['khin', 'နောက်တစ်ပုံ။ …ဒီတစ်ခါ ဒီအဖိုးကြီး မျက်လုံး မမှိတ်စေနဲ့။', 'Once more. …And see the old man keeps his eyes open.']],
};

export const WISHES: Record<Wish, { icon: string; line: T2; how: T2; said: T2 }> = {
  car: { icon: '🏎️', line: ['မြို့မှာ အမြန်ဆုံးယာဉ် ပိုင်ချင်တယ်။', 'I want the fastest machine in town.'], how: ['ချောစုဆီမှာ အင်ဂျင်နဲ့ တာယာ အမြင့်ဆုံးထိ မြှင့်ပါ', 'Have Chaw Su bring engine and tyres up to the best there is'], said: ['“ငါ့ကို နောက်မှာ တင်ဖို့ မမေ့နဲ့။ ခါးမဖက်ဘူးနော်။”', '“Don’t forget to take me along. I won’t hold on.”'] },
  land: { icon: '🌾', line: ['လယ်ကွက်တိုင်း ကိုယ်ပိုင် ဖြစ်ချင်တယ်။', 'I want every field to be my own.'], how: ['ရွာက လယ်ကွက်တွေ အကုန် ဝယ်ပါ', 'Buy every plot of land by the village'], said: ['“ထမင်းစားဖို့ ငါ အမြဲ အားတယ်။”', '“I’m always free for dinner.”'] },
  paint: { icon: '🎨', line: ['မှင်ရည်သေနတ် အဆင့် ၁၀ ကို နိုင်ချင်တယ်။', 'I want to win the tenth level at paint.'], how: ['မှင်ရည်သေနတ်ပွဲ အဆင့် ၁၀ အထိ နိုင်ပါ', 'Win paint matches all the way to level 10'], said: ['“နွားတင်းကုပ်ထဲ ပုန်းလို့ ရတယ်။ ငါ့အကြံ။”', '“You can always hide in the cowshed. That’s my advice.”'] },
  cart: { icon: '🐂', line: ['လှည်းပြိုင်ပွဲ ချန်ပီယံ ဖြစ်ချင်တယ်။', 'I want to be the champion of the cart races.'], how: ['ရွာလှည်းပြိုင်ပွဲ သုံးပွဲလုံး နိုင်ပါ', 'Win all three of the village cart races'], said: ['“နွားတွေက မင်းထက် ပိုသိတယ်။ သူတို့စကား နားထောင်။”', '“The oxen know more than you do. Listen to them.”'] },
};
const ALL_WISHES = Object.keys(WISHES) as Wish[];
const wishing = (pick: (w: Wish) => void, lived: Wish[] = []): TalkChoice[] => ALL_WISHES.filter((w) => !lived.includes(w)).map((w) => ({ my: `${WISHES[w].icon} ${WISHES[w].line[0]}`, en: WISHES[w].line[1], pick: () => chat([['thet', ...WISHES[w].said]], () => pick(w)) }));
/** The notebook changes hands. */
export const handed = (pick: (w: Wish) => void): TalkLine => chat([
  ['', 'အဖိုးက စာအုပ်ဟောင်းကို လက်ထဲ ထည့်ပေးတယ်။ နောက်စာမျက်နှာက အလွတ်ကြီး။', 'Grandpa puts the old notebook in your hands. The next page is blank.'],
  ['thet', '“ငါ့အိပ်မက်တွေ ကုန်ပြီ။ …မင်းရဲ့ဟာ ဘာလဲ။”', '“I’m out of dreams. …What’s yours?”'],
], wishing(pick));
/** The player's own dream has come true. */
export const cameTrue = (w: Wish, lived: Wish[], pick: (w: Wish) => void): TalkLine => chat([
  ['', `ကိုယ့်အိပ်မက် ပြည့်ပြီ။ ${WISHES[w].icon} စာအုပ်ထဲမှာ အမှန်ခြစ် ခြစ်လိုက်တယ်။`, `Your own dream has come true. ${WISHES[w].icon} You tick it off in the notebook.`],
  lived.length < ALL_WISHES.length ? ['thet', '“တစ်ခုပြီးရင် နောက်တစ်ခု ရေး။ စာအုပ်က အထူကြီး။”', '“When one’s done, write the next. It’s a thick notebook.”'] : ['thet', '“အကုန်ပြည့်ပြီလား! …ငါ့ထက် အနှစ်ရှစ်ဆယ် မြန်တယ်။”', '“All of them! …You’re eighty years quicker than I was.”'],
], lived.length < ALL_WISHES.length ? wishing(pick, lived) : () => {});

/** What the two of them say when somebody comes by. */
export const BICKER: Part[][] = [
  [['khin', 'နင့်အလှည့်။', 'Your move.'], ['thet', 'စဉ်းစားနေတာ။', 'I’m thinking.'], ['khin', 'မနေ့ကတည်းကလေ။', 'You’ve been thinking since yesterday.']],
  [['thet', 'ဒီနေ့ ငါ အရင်နိုးတယ်။ တစ်မှတ်!', 'I woke up first today. One point!'], ['khin', 'ငါက မအိပ်သေးတာ။', 'I hadn’t been to bed.']],
  [['khin', 'လက်ဖက်ရည် ဘယ်သူ့ခွက်က ပိုပူလဲ။', 'Whose tea is hotter?'], ['thet', 'ငါ့ဟာ! …အား! ပူတယ်!', 'Mine! …OW! It’s hot!']],
  [['thet', 'ငါ့မြေး လာပြီ။ ငါ့ဆီ အရင်လာတာ။', 'Here comes my grandchild. To see me first.'], ['khin', 'ငါ့ကို ပြုံးပြတာ အရင်။', 'The first smile was for me.']],
];
const TODAY: Part[][] = [
  [['khin', '“အသက်ရှူ ဘယ်သူ ပိုအောင့်နိုင်လဲ။ …သူ စကားမပြောဘဲ မနေနိုင်လို့ အမြဲ ရှုံးတယ်။”', '“Who can hold their breath longest. …He always loses, because he can’t stop talking.”']],
  [['khin', '“ကြယ် ဘယ်သူ ပိုရေနိုင်လဲ။ သူက ၄၁ လုံးမှာ အိပ်ပျော်သွားတယ်။”', '“Who can count more stars. He fell asleep at forty-one.”']],
  [['khin', '“ဘယ်သူ ပိုအသက်ရှည်မလဲ။ …ဒီပြိုင်ပွဲကတော့ နှစ်ယောက်လုံး နိုင်နေတုန်းပဲ။”', '“Who lives longer. …So far, we’re both winning that one.”']],
  [['khin', '“ကျားထိုးတာ။ အမှတ်စာရင်းက ၄,၁၁၂ နဲ့ ၇။ …၇ က သူ့ဟာ။”', '“Draughts. The score is four thousand one hundred and twelve to seven. …The seven is his.”']],
];
export const daily = (day: number, alone: boolean): TalkLine => chat(alone ? [['khin', '“သူ့ကို ခဏပဲ ငှားမယ်နော်။ ညနေ ပြိုင်စရာ ရှိသေးတယ်။”', '“You may borrow him for a while. We’ve a contest this evening.”']] : TODAY[day % TODAY.length], () => {});

// ---------------------------------------------------------------------------
// Years of life

export const WATCHMAKER: { name: T2; hello: T2; sold: T2 } = {
  name: ['ဦးအောင်ချိန်', 'U Aung Chein'],
  hello: ['“နာရီတွေက အချိန်မတူကြဘူး။ လူတွေလည်း ဒီလိုပဲ။ …ဘယ်သူ့အတွက် တစ်နှစ်လဲ။”', '“No two of my clocks agree. Nor do people. …A year for whom?”'],
  sold: ['“ကျုပ်လက်ထဲ အချိန် သိပ်မကျန်တော့ဘူး။ ဝယ်လေ ဈေးတက်လေပဲ။”', '“I haven’t much time left on my hands. The more you buy, the dearer it gets.”'],
};
const himself = ([my, en]: T2, then: TalkLine | null = null): TalkLine => ({ who: nameOf('thet'), my, en, choices: [{ my: 'ကောင်းပြီ', en: 'All right', pick: () => then }] });
/** What he says to a year of his own. */
const GIVEN: T2[] = [
  ['“ဟေ့! ငါ့ဒူး အသံမမြည်တော့ဘူး! နောက်တစ်ခါပြိုင်ရင် ဟိုကောင်တွေကို ငါ နောက်ကနေ ဆွဲထားပေးမယ်!”', '“Hey! My knees have stopped creaking! Next race, I’ll hold those rascals back for you!”'],
  ['“တစ်နှစ်တောင်လား။ …ငါ အရင်က ဒီလောက်တန်တာ ဘယ်သူ့ဆီကမှ မရဖူးဘူး။”', '“A whole year? …Nobody ever gave me anything worth as much.”'],
  ['“မင်း ကိုယ့်အတွက်လည်း ချန်ထားဦး။ ငါက အငယ်ဆုံး မဟုတ်ဘူးနော်။”', '“Keep some for yourself. I’m not the youngest here, you know.”'],
];
export const given = (n: number): TalkLine => himself(GIVEN[(n - 1) % GIVEN.length]);
export const repaid = (): TalkLine => himself(['“အကြွေးကျေပြီ။ …တကယ်တော့ ငါ မမှတ်ထားပါဘူး။ စာအုပ်ထဲမှာပဲ ရေးထားတာ။”', '“All square. …Not that I was counting. I only wrote it down in the book.”']);
/** At nothing left. */
export const lent = (then: () => void): TalkLine => chat([
  ['', 'နာရီသံ ရပ်သွားတယ်။ အားလုံး တိတ်နေတယ်။ အဖိုးက ကိုယ့်ကို ကြည့်ပြီး သက်ပြင်းချတယ်။', 'The ticking stops. Nobody says a word. Grandpa looks at you, and sighs.'],
  ['thet', '“ငါ့မှာ တစ်နှစ် ကျန်သေးတယ်။ ယူ။”', '“I’ve one year left. Take it.”'],
  ['you', '“ဒါဆို အဖိုးက…”', '“But then you…”'],
  ['thet', '“ချေးတာ! ပေးတာ မဟုတ်ဘူး။ ငါ့မွေးနေ့မတိုင်ခင် ပြန်ဆပ်။ နာရီဆိုင်မှာ ရောင်းတယ်။”', '“It’s a loan! Not a present. Pay me back before my birthday. The watch stall sells them.”'],
], [{ my: 'ပြန်ဆပ်မယ် အဖိုး', en: 'I’ll pay you back, Grandpa', pick: () => { then(); return null; } }]);

/** When the other moods' money comes along into this life. */
export const brought = (kyat: number): T2 => [`အရင်ဘဝတွေက ငွေ ${Math.round(kyat).toLocaleString('en-US')} ကျပ် ပေါင်းပြီး ပါလာတယ်`, `The ${Math.round(kyat).toLocaleString('en-US')} Ks from your other lives came with you`];
