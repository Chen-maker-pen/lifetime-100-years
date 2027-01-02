import type { T2 } from '../living/missions';
import { called, ready, say, tell, type Chapter, type Part as Told, type Teller } from '../race/story';
import type { TalkChoice, TalkLine } from '../open/people';
import type { DreamId } from './state';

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
  { id: 'ghost', line: ['ကလေးတွေ ညအိပ်မပျော်အောင် သရဲပုံပြင် ပြောချင်တယ်။', 'I want to tell a ghost story that keeps the children awake.'], play: ['ပုံပြင်ထဲ ဝင်ကစား', 'Play inside the tale'], open: false },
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
export type Place = 'town' | 'field' | 'green' | 'yard';
const ASKED: Part[] = [
  ['you', '“ဒီလက်က ဘယ်သူ့လက်လဲ အဖိုး။”', '“Whose hand is this, Grandpa?”'],
  ['you', '“ဒီပန်းကို ဘယ်သူ ပန်ထားတာလဲ အဖိုး။”', '“Who is wearing these flowers, Grandpa?”'],
  ['you', '“အရိပ်က ဘယ်သူ့ဆီ ယိုင်နေတာလဲ အဖိုး။”', '“Who is your shadow leaning towards, Grandpa?”'],
  ['you', '“‘ခ’ ဆိုတာ ဘယ်သူလဲ အဖိုး။”', '“Who is K, Grandpa?”'],
];
const BLUSH: Record<Place, [Part, Part]> = {
  town: [['chaw', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“Grandpa’s gone red.”'], ['thet', '“နေပူလို့! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“It’s the sun! …Well, what’s next?”']],
  field: [['bahla', '“ခင်ဗျား မျက်နှာ နီနေတယ်။”', '“You’ve gone red, my friend.”'], ['thet', '“မီးဖိုကြောင့်! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“It’s the fire! …Well, what’s next?”']],
  green: [['phoe', '“အဖိုးကြီး မျက်နှာ နီနေပါလား။”', '“You’re blushing, old man.”'], ['thet', '“ဆီမီးရောင်ပါ! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“It’s the lamps! …Well, what’s next?”']],
  yard: [['bobo', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“Grandpa’s gone red.”'], ['thet', '“မှင်ပေတာ! …ကဲ၊ နောက်တစ်ခု ဘာလဲ။”', '“That’s paint! …Well, what’s next?”']],
};
/** After the piece of the photograph has been looked at. */
export const pieced = (n: number, where: Place, then: () => void): TalkLine => chat([ASKED[n] ?? ASKED[0], (PIECES[n] ?? PIECES[0]).says, ...BLUSH[where]], then);

// ---------------------------------------------------------------------------
// The dream of the rice

/** By the field, before the oxen are led in. */
export const landed = (then: () => void): TalkLine => chat([
  ['bahla', '“ဒီကွက်ကို ခင်ဗျား ဝယ်လိုက်တာလား။ ပိုက်ဆံက ငါးနံ့ နံနေတယ်။”', '“So it’s you who bought this plot? Your money smells of fish.”'],
  ['thet', '“သင်္ဘောမီးဖိုချောင်ထဲမှာ နှစ်လေးဆယ် သိမ်းထားတာကိုး။”', '“I kept it forty years in a ship’s kitchen.”'],
  ['bahla', '“လယ် လုပ်ဖူးလား။”', '“Ever worked a field?”'],
  ['thet', '“မလုပ်ဖူးဘူး။ စားတော့ စားဖူးတယ်။”', '“No. But I have eaten.”'],
], [
  { my: 'နွားတွေ ဘယ်မှာလဲ။ စမယ်!', en: 'Where are the oxen? Let’s start!', pick: () => { then(); return null; } },
  { my: 'အဖိုးကရော ဘာလုပ်မှာလဲ', en: 'And what will you do, Grandpa?', pick: () => chat([
    ['thet', '“ငါက ထိုင်ကြည့်မယ်။ တစ်ယောက်ယောက်တော့ ကြည့်ရမယ်လေ။”', '“I’ll sit and watch. Somebody has to.”'],
  ], [{ my: 'စမယ်', en: 'Let’s start', pick: () => { then(); return null; } }]) },
]);

/** Before the seedlings go in. */
export const seedlings = (then: (down: boolean) => void): TalkLine => chat([
  ['thet', '“ပျိုးပင်ကို ဇောက်ထိုး စိုက်ရတယ် မဟုတ်လား။”', '“The seedlings go in upside down, don’t they?”'],
  ['bahla', '“…ခင်ဗျား တကယ် ထမင်းစားဖူးတာ သေချာလား။”', '“…Are you quite sure you’ve eaten rice?”'],
], [
  { my: 'တစ်ပင်တော့ ဇောက်ထိုး စိုက်ကြည့်မယ်', en: 'Let’s try one of them upside down', pick: () => { then(true); return null; } },
  { my: 'အမြစ်က အောက်မှာပါ အဖိုး', en: 'The roots go at the bottom, Grandpa', pick: () => { then(false); return null; } },
]);

/** Said by the field, while the work goes on by itself. */
export const FIELD: Record<string, Part[]> = {
  plough: [['thet', 'ဖြောင့်ဖြောင့်ထွန်! …နွားတွေကို ပြောတာ။ မင်းက သူတို့နောက် လိုက်ရုံပဲ။', 'Keep it straight! …I’m talking to the oxen. You just follow them.']],
  plough2: [['bahla', 'ကျုပ်နွားတွေ သူ့စကား နားထောင်နေတယ်။ ကျုပ်စကားတောင် နားမထောင်တာ။', 'My oxen are listening to him. They don’t even listen to me.']],
  sow: [['thet', 'တစ်ပင်၊ နှစ်ပင်၊ သုံးပင်… ငါ ရေနေတယ်။ တစ်ပင်မှ မပျောက်စေနဲ့!', 'One, two, three… I’m counting. Don’t lose a single one!']],
  sow2: [['bahla', 'ခင်ဗျား နှစ်ခါ ပြန်ရေနေတာ။', 'You’ve counted those ones twice.'], ['thet', 'သူတို့က လှလို့ပါ။', 'Because they’re pretty.']],
  rain: [['thet', 'မိုးရွာပြီ! ငါ မှာထားတာ! အချိန်မှန်တယ်!', 'Rain! I ordered that! Right on time!']],
  grow: [['thet', 'မင်းအဖေ မွေးတုန်းက ငါ သင်္ဘောပေါ်မှာ။ လမ်းစလျှောက်တော့လည်း သင်္ဘောပေါ်မှာပဲ။', 'When your father was born, I was on the boat. When he learned to walk, I was on the boat.'], ['thet', 'ဒီတစ်ခါတော့ ကြီးလာတာကို ထိုင်ကြည့်ချင်တယ်။', 'This time I want to sit and watch something grow.']],
  flip: [['bahla', 'ဟာ… ဇောက်ထိုးစိုက်တဲ့အပင်က အရှည်ဆုံးပဲ။', 'Well, now… The one you planted upside down is the tallest.'], ['thet', 'ငါ ပြောသားပဲ။', 'I told you so.']],
  reap: [['thet', 'ဒီအနံ့! ဒီအနံ့ကို ဆိပ်ကမ်းတိုင်းမှာ လိုက်ရှာခဲ့တာ။', 'That smell! I looked for that smell in every port.']],
  reap2: [['bahla', 'အဖိုးကြီး ငိုနေတာလား။', 'Are you crying, old man?'], ['thet', 'ဖုန်ဝင်တာ။ …နှစ်ဖက်လုံး။', 'It’s dust. …In both eyes.']],
  fire: [['thet', 'မီးထိန်းတာက လူထိန်းတာနဲ့ အတူတူပဲ။ များလည်း မကောင်း၊ နည်းလည်း မကောင်း။', 'A fire is like a person. Too much is no good, and too little is no good.']],
  low: [['thet', 'မီး အိပ်ပျော်တော့မယ်! ယပ်ခတ်!', 'The fire’s falling asleep! Fan it!']],
  high: [['thet', 'များတယ်! များတယ်! …ငါလည်း တစ်ခါ သင်္ဘောကို မီးလောင်တော့မလို့။', 'Too much! Too much! …I nearly burned a ship down like that once.']],
  done: [['thet', 'ရပြီ။ …ကြားလား။ ထမင်းအိုးက သီချင်းဆိုနေတယ်။', 'It’s ready. …Hear that? The pot is singing.']],
  eat: [['thet', '…မီးနည်းနည်း များသွားတယ်။', '…The fire was a little too high.'], ['bahla', 'သုံးပန်းကန်မြောက်နော်။', 'That’s your third plate.'], ['thet', 'သေချာအောင် စစ်နေတာ။', 'I’m making sure.']],
  own: [['thet', '၉၉ နှစ်။ …ကိုယ့်လယ်က ထမင်း။', 'Ninety-nine years. …Rice from my own field.']],
  lady: [['bahla', 'ဟိုမှာ… အနီရောင်ထီးနဲ့ အဘွား။ တစ်နေ့လုံး ခင်ဗျားကို ကြည့်နေတာ။', 'There. The lady with the red umbrella. She’s been watching you all day.']],
};

/** After the plates are empty. */
export const eaten = (then: () => void): TalkLine => chat([
  ['thet', '“ဒီလယ်က မင်းလယ်။ ငါက ထမင်းပဲ လိုချင်တာ။”', '“The field is yours. I only wanted the rice.”'],
  ['bahla', '“အော်… အဘွားတစ်ယောက်က ဒါလေး ပေးခိုင်းသွားတယ်။ ‘ထမင်းကျက်မှ ပေးပါ’ တဲ့။”', '“Oh, an old lady left this for you. ‘Only when the rice is cooked,’ she said.”'],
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
export const lostAgain = (n: number, years: string, joined: boolean, c: Fight): TalkLine => {
  const line = chat([...LOST[Math.min(LOST.length, Math.max(1, n)) - 1], ...(joined ? [] : [['chaw', '“မင်းလည်း ပစ်ပါဦး! မင်း မပစ်ရင် ငါတို့ မနိုင်ဘူး!”', '“You have to shoot too! We can’t win without you!”'] as Part])], [fight(c, 'ချက်ချင်း ပြန်ကစားမယ်!', 'Again, right now!'), later(c)]);
  return years ? { who: '', my: years.split(' · ').slice(0, 2).join(' · '), en: years.split(' · ').slice(2).join(' · '), voice: null, choices: [{ my: 'ဆက်ရန်', en: 'Continue', pick: () => line }] } : line;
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
