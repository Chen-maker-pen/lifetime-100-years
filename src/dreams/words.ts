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
    says: ['thet', '“အဲဒါလား။ …မမှတ်မိတော့ဘူး။”', '“That? …I don’t remember any more.”'] },
  { what: ['ဘုရားနဲ့ ခေါင်းလောင်း။ တစ်ယောက်ယောက်ရဲ့ ဆံထုံးမှာ သဇင်ပန်း။', 'A pagoda and a bell. Thazin flowers in somebody’s hair.'],
    says: ['thet', '“သဇင်ပန်းလေ။ ဒီရာသီဆို ရွာမှာ အများကြီး ပွင့်တာ။”', '“Those are thazin. They used to be all over the village at that time of year.”'] },
  { what: ['ရွှံ့ပေနေတဲ့ ပုဆိုး။ သူ့အရိပ်က ဘေးကလူဘက်ကို ယိုင်နေတယ်။', 'A longyi covered in mud. His shadow leans towards whoever is beside him.'],
    says: ['thet', '“ညနေဘက် ရိုက်ထားတာကိုး။ အရိပ်က ရှည်နေတာပေါ့။”', '“It was taken in the evening, that’s why. The shadows were long.”'] },
  { what: ['ရိတ်ပြီးသားလယ်ပေါ်က အရိပ်ရှည်တစ်ခု။ ကောက်လှိုင်းကြီးကို မြှောက်ထားတယ်။ နောက်ကျောမှာ လက်ရေးနဲ့ — “၁၀၀ ပြည့်တဲ့နေ့ ပြန်တွေ့မယ်။ စာရင်းရှင်းမယ်။ ခ။”', 'A long shadow on the stubble, holding a great sheaf up high. On the back, by hand: “See you the day you turn a hundred. We’ll settle the score. K.”'],
    says: ['', 'အဖိုး ဘာမှ မပြောဘူး။ အိတ်ထဲက ဘီးကို ထုတ်ပြီး ဆံပင် ဖြီးနေတယ်။', 'Grandpa says nothing at all. He takes out a comb and does his hair.'] },
  { what: ['ရယ်နေတဲ့ ကောင်မလေးရဲ့ မျက်နှာ။ ဆံထုံးမှာ သဇင်ပန်း။ လက်ထဲမှာ အကြီးဆုံး ကောက်လှိုင်း။', 'The face of a laughing girl. Thazin flowers in her hair, and the biggest sheaf of all in her hands.'],
    says: ['thet', '“…ခင်လေး။ သူ ဒီလိုပဲ အမြဲ ရယ်နေတာ။”', '“…Khin Lay. She was always laughing like that.”'] },
];

/** Said in the open, without anyone having to press a key: [who, Burmese, English]. */
export const SPOKEN: Record<string, Part[]> = {
  landing: [
    ['bobo', 'အဖိုးက ၉၉ နှစ်နော်။ လမ်းကော လျှောက်နိုင်သေးရဲ့လား။', 'He’s ninety-nine, you know. Can he still walk?'],
    ['bobo', 'လူတွေ ဆင်းကုန်ပြီ။ အဖိုးကို မတွေ့မိဘူးနော်။', 'Everyone’s got off. I didn’t see your grandpa, did you?'],
  ],
  aboard: [
    ['thet', 'ဟေ့ ကလေးတို့၊ ငါ ဒီမှာ။ ရောက်နေတာ ကြာပြီ။', 'Hey, you two, I’m over here. I’ve been here a while.'],
    ['thet', 'မင်းက ငါ့မြေး မဟုတ်လား။ မင်းအဖေနဲ့ တော်တော်တူတာပဲ။', 'You’re my grandchild, aren’t you? You look so much like your father.'],
    ['bobo', 'ငါ ဆိုင်ကယ်နဲ့ အရင်သွားနှင့်မယ်။ လက်ဖက်ရည်ဆိုင်မှာ တွေ့မယ်နော်။', 'I’ll go ahead on the bike. See you at the tea shop.'],
  ],
  bump: [
    ['thet', 'အား… ရတယ် ရတယ်။ ငါ ဘာမှ မဖြစ်ဘူး။', 'Ow… it’s all right. I’m not hurt.'],
    ['thet', 'ဟိုဘက်လမ်းက ကားတွေ သတိထားဦး။', 'Watch out for the cars on the other side.'],
    ['thet', 'တောင်းပန်ပါတယ်ဗျာ။ …ဖြည်းဖြည်းသွားကွာ။', 'Sorry about that! …Take it slower, will you?'],
  ],
  lady: [
    ['lone', 'ဟိုမှာ၊ ထီးနီနဲ့ အဘွား။ သူ ပေးသွားတာ။', 'Over there, the old lady with the red umbrella. She’s the one who gave it to me.'],
  ],
  astray: [
    ['thet', 'ဒီလမ်း ဟုတ်ရဲ့လား။ …ရပါတယ်၊ ငါလည်း မြို့ကို လျှောက်ကြည့်ချင်နေတာ။', 'Is this the right way? …Never mind, I wanted to look round town anyway.'],
  ],
};

/** What he points at on the way through town: each one of the five dreams, before he has named them. */
export const SIGHTS: { at: number; what?: 'river' | 'bell' | 'splat' | 'bikes'; say: Part[] }[] = [
  { at: 0.05, what: 'river', say: [['thet', 'ဟိုဘက်ကမ်းမှာ စပါးခင်းတွေ အများကြီးပဲ။ ငါလည်း လယ်တစ်ကွက်လောက် လုပ်ချင်ခဲ့တာ။', 'Look at all that rice across the river. I always wanted a field of my own.']] },
  { at: 0.26, what: 'bell', say: [['thet', 'ခဏနော်… ခေါင်းလောင်းသံ။ ငါ့အဖေလည်း ရွာမှာ တစ်လုံး လှူခဲ့ဖူးတယ်။', 'Wait… that’s a bell. My father gave one to our village once.']] },
  { at: 0.44, what: 'splat', say: [
    ['thet', 'ဟဲ့၊ ဟိုကလေးတွေ ဘာဖြစ်နေကြတာလဲ။', 'Hey, what’s going on with those kids?'],
    ['you', 'မှင်ရည်သေနတ်နဲ့ ကစားနေကြတာပါ အဖိုး။', 'They’re playing with paint guns, Grandpa.'],
    ['thet', 'ပျော်စရာကြီး။ ငါတို့တုန်းကတော့ ရွှံ့နဲ့ ပစ်ကြတာ။', 'That looks fun. We used to throw mud.']] },
  { at: 0.62, say: [['thet', 'ဒီသစ်ပင်မှာ သရဲရှိတယ်လို့ ကလေးတွေကို ငါ ခြောက်ဖူးတယ်။ တစ်ယောက်မှ မကြောက်ကြဘူး။', 'I used to tell the children there was a ghost in that tree. None of them were ever scared.']] },
  { at: 0.76, what: 'bikes', say: [
    ['thet', 'မြန်လိုက်တာ။ ငါလည်း ဆိုင်ကယ် တစ်ခါလောက် စီးကြည့်ချင်တယ်။', 'They’re so fast. I’d like to ride a motorbike, just once.']] },
  { at: 0.93, say: [['thet', 'လက်ဖက်ရည်ဆိုင် ရောက်ပြီလား။ ရေဆာနေတာနဲ့ အတော်ပဲ။', 'Is that the tea shop? Good, I’m thirsty.']] },
];

/** At the tea table, before the notebook is opened. */
export const table = (then: () => void): TalkLine => tell([
  ['bobo', '“လာကြပြီလား။ ငါ စောင့်နေတာ ကြာပြီ။”', '“There you are. I’ve been waiting ages.”'],
  ['chaw', '“နင်က ဆိုင်ကယ်နဲ့လေ။ သူတို့က ဆိုက်ကားနဲ့။”', '“You had a motorbike. They came by trishaw.”'],
  ['thet', '“ငါက သင်္ဘောပေါ်မှာ ထမင်းချက်လုပ်လာတာ။ တစ်ဆိပ်ပြီး တစ်ဆိပ် သွားရင်းနဲ့ လုပ်ချင်တာတွေ မလုပ်ဖြစ်ခဲ့ဘူး။ ဒီထဲမှာ ရေးထားတယ်။”', '“I was a cook on the river boats. Always off to the next port, so there were things I never got round to. I wrote them down in here.”'],
  ['', 'အဖိုးက စာအုပ်ဟောင်းတစ်အုပ်ကို စားပွဲပေါ် ချတယ်။ အိပ်မက် ငါးကြောင်း။', 'He puts an old notebook on the table. Five dreams, in big handwriting.'],
  ['chaw', '“အဖိုး၊ ကလေးတွေကို တကယ် သွားခြောက်မှာလား။”', '“Grandpa, are you really going to scare the children?”'],
  ['thet', '“ပုံပြင်ပြောရုံပါကွာ။ နည်းနည်းပေါ့။”', '“It’s only a story. Just a little scary.”'],
  ['you', '“အဖိုးမွေးနေ့က ဘယ်တော့လဲ။ ၁၀၀ ပြည့်ရင် ပွဲလုပ်ရအောင်။”', '“When’s your birthday, Grandpa? Let’s have a party when you turn a hundred.”'],
  ['thet', '“ရက်စွဲ အတိအကျ မသိတော့ဘူး၊ ဇာတာက ပျောက်သွားလို့။ ဒီငါးခု ပြီးတဲ့နေ့ကို မွေးနေ့လို့ သတ်မှတ်ရင် မကောင်းဘူးလား။”', '“I don’t know the exact date any more, the paper got lost. How about we call it my birthday the day these five are done?”'],
  ['thet', '“အလျင်မလိုပါဘူး။ မင်း လုပ်ချင်တာကနေ စလေ။”', '“There’s no rush. Start with whichever one you like.”'],
], [{ my: 'စာအုပ်ကို ကြည့်မယ်', en: 'Look at the notebook', pick: () => { then(); return null; } }]);

/** The dream of the moat: told in place of the first chapter of the racing mood. */
export const MOAT: Chapter = {
  course: 'moat', title: ['ကျုံးကို အမြန်ဆုံး', 'Fastest round the moat'],
  goal: ['အဖိုးကို နောက်မှာတင်ပြီး ပထမဆုံး ဝင်ပါ', 'Come in first, with Grandpa on the back'], prize: 4000,
  field: () => [{ id: 'bobo', skill: 0.76 }, { id: 'chaw', skill: 0.8 }],
  won: (place) => place === 1,
  open: (c) => tell([
    ['thet', '“ငယ်ငယ်က ဒီကျုံးကို စက်ဘီးနဲ့ ပြိုင်ပတ်ဖူးတယ်။ နောက်ဆုံးကွေ့မှာ လဲပြီး ရေထဲ ကျသွားရော။”', '“I raced round this moat on a bicycle when I was young. I came off at the last bend and went in the water.”'],
    ['bobo', '“အဖိုးကို နောက်မှာ တင်ပြီး ပြိုင်မှာလား။ ငါ လျှော့မောင်းပေးရမလား။”', '“You’re racing with Grandpa on the back? Want me to go easy on you?”'],
    ['chaw', '“ကြိုပြောထားမယ်နော်။ နိုင်ရင် ငွေရမယ်၊ ရှုံးရင်တော့ အသက်တစ်နှစ် ပေးရမယ်။”', '“Just so you know: win and you get the money, lose and it costs you a year of life.”'],
    ['thet', '“တစ်နှစ်ဆိုတော့ မနည်းဘူးနော်။ မင်း တကယ် ပြိုင်ချင်တာလား။”', '“A whole year isn’t nothing. Are you sure you want to?”'],
    ['thet', '“ဟိုကောင်လေး နာမည် ဘယ်သူ။”', '“What’s that boy’s name again?”'],
    ['chaw', '“ဘိုဘိုပါ အဖိုး။”', '“Bo Bo, Grandpa.”'],
    ['thet', '“ဘိုဘို၊ လျှော့မောင်းစရာ မလိုဘူးနော်။ ပုံမှန်ပဲ မောင်း။”', '“Bo Bo, no need to go easy. Ride the way you always do.”'],
  ], [
    say('အဖိုး၊ ခါးကို ဖက်ထားနော်', 'Hold on to me, Grandpa', [
      ['thet', '“အေး၊ ဖက်ထားပြီ။ မြန်ချင်လည်း မြန်၊ ငါ့အတွက် မပူနဲ့။”', '“I’ve got you. Go as fast as you like, don’t worry about me.”'],
    ], ready(c)),
    say('ရှုံးရင်ရော အဖိုး', 'What if we lose, Grandpa?', [
      ['thet', '“ရှုံးလည်း ရှုံးပေါ့။ နောက်တစ်ခါ ထပ်စမ်းတာပေါ့ကွာ။”', '“Then we lose. We can always try again.”'],
    ], ready(c)),
  ]),
  again: ['thet', '“ငါ အဆင်သင့်ပဲ။ ထပ်သွားကြစို့။”', '“I’m ready. Let’s go again.”'],
  grid: [
    ['lone', 'လမ်းပိတ်ထားတာ ဆယ်မိနစ်ပဲ ရမယ်။ အားလုံး အဆင်သင့်လား။', 'We’ve only got the road for ten minutes. Everyone ready?'],
    ['bobo', 'အဖိုး၊ မြဲမြဲကိုင်ထားနော်!', 'Hold tight, Grandpa!'],
    ['thet', 'ကိုင်ထားတယ်! စတော့!', 'I am! Get going!'],
  ],
  cues: [
    [0.14, 'thet', 'လေက အေးလိုက်တာ! ကောင်းတယ်!', 'That wind’s so cool! This is great!'],
    [0.36, 'bobo', 'အဖိုး သီချင်းဆိုနေတာလား!', 'Is Grandpa singing?!'],
    [0.58, 'thet', 'မန္တလေးတောင်ကို မြင်ရပြီ! ငယ်ငယ်ကအတိုင်းပဲ!', 'I can see Mandalay Hill! It’s just like when I was young!'],
    [0.86, 'thet', 'ဒီကွေ့မှာ သတိထား! ငါ လဲဖူးတာ ဒီနားပဲ!', 'Careful on this bend! This is where I came off!'],
  ],
  after: (c: Teller) => tell([
    ['thet', '“ပြီးသွားပြီလား။ …တစ်ပတ်လုံး ပတ်လိုက်တာ။ ငါ မလဲဘူးနော်။”', '“Is that it? …We went all the way round. And I didn’t fall off.”'],
    ['bobo', '“တော်တော် မောင်းနိုင်တာပဲ။ ငါ လိုက်လို့ကို မမီဘူး။”', '“You really can ride. I couldn’t catch you at all.”'],
    ['chaw', '“အဖိုး အဆင်ပြေရဲ့လား။ မူးနေလား။”', '“Are you all right, Grandpa? Not dizzy?”'],
    ['', 'အဖိုးက ကျုံးဘေး လျှောက်သွားပြီး ရေကို ခဏ ရပ်ကြည့်နေတယ်။', 'Grandpa walks over to the moat and stands looking at the water for a moment.'],
    ['thet', '“ဟိုတုန်းက ရေစိုပြီး အိမ်ပြန်ခဲ့ရတာ။ အမေ ဆူလိုက်တာမှ။ …ဒီနေ့တော့ မစိုဘူး။”', '“Back then I had to go home soaking wet. My mother was so cross. …Not today, though.”'],
    ['lone', '“အော်၊ အဖိုး။ ခုနက အဘွားတစ်ယောက်က ဒါလေး ပေးပေးပါတဲ့။”', '“Oh, Grandpa. An old lady asked me to give you this just now.”'],
  ], [{ my: 'ကြည့်မယ်', en: 'Let me see', pick: () => { c.next(); return null; } }]),
  lost: () => [
    ['thet', '“ရပါတယ်ကွာ။ လမ်းကို သိသွားပြီပဲ။ နောက်တစ်ခါ ပိုကောင်းမှာပေါ့။”', '“It’s all right. We know the road now. We’ll do better next time.”'],
    ['bobo', '“နောက်ဆုံးကွေ့မှာ နည်းနည်း လျှော့မောင်းကြည့်လေ။”', '“Try slowing down a bit at the last bend.”'],
  ],
};

/** Where a dream came true, and so who is standing by. */
export type Place = 'town' | 'field' | 'green' | 'yard' | 'fire';
const ASKED: Part[] = [
  ['you', '“ဘေးကလက်က ဘယ်သူ့လက်လဲ အဖိုး။”', '“Whose hand is that beside you, Grandpa?”'],
  ['you', '“ပန်းပန်ထားတာ ဘယ်သူလဲ အဖိုး။”', '“Who’s that with the flowers, Grandpa?”'],
  ['you', '“ဘေးမှာ ရပ်နေတာ ဘယ်သူလဲ အဖိုး။”', '“Who’s standing next to you, Grandpa?”'],
  ['you', '“ဒီ ‘ခ’ ဆိုတာ ဘယ်သူလဲ အဖိုး။”', '“Who’s this K, Grandpa?”'],
  ['you', '“ဒီကောင်မလေးက ဘယ်သူလဲ အဖိုး။”', '“Who is this girl, Grandpa?”'],
];
const BLUSH: Record<Place, [Part, Part]> = {
  town: [['chaw', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“Grandpa’s gone red.”'], ['thet', '“နေပူလို့ပါ။ …ကဲ၊ နောက်တစ်ခု ဘာလုပ်ကြမလဲ။”', '“It’s just the sun. …Well, what shall we do next?”']],
  field: [['bahla', '“သိတဲ့လူနဲ့ တူတယ်။ မျက်နှာတောင် နီသွားပြီ။”', '“It’s somebody you know, isn’t it? You’ve gone red.”'], ['thet', '“မီးဖိုနားမှာ ထိုင်နေရတာကိုး။ …နောက်တစ်ခု ဘာလုပ်ကြမလဲ။”', '“I’ve been sitting by the fire, that’s all. …What shall we do next?”']],
  green: [['phoe', '“ခင်ဗျား သူ့ကို မှတ်မိတယ် မဟုတ်လား။”', '“You remember her, don’t you?”'], ['thet', '“မေ့ကုန်ပါပြီ။ …ကဲ၊ နောက်တစ်ခု ဘာလုပ်ကြမလဲ။”', '“I’ve forgotten it all. …Well, what shall we do next?”']],
  yard: [['bobo', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“Grandpa’s gone red.”'], ['thet', '“မှင်တွေ ပေနေလို့ပါ။ …နောက်တစ်ခု ဘာလုပ်ကြမလဲ။”', '“That’s just the paint. …What shall we do next?”']],
  fire: [['you', '“အဖိုး မျက်နှာ နီနေတယ်။”', '“You’ve gone red, Grandpa.”'], ['thet', '“ခုနက ပြေးလိုက်ရလို့ မောနေတာ။ …နောက်တစ်ခု ဘာလုပ်ကြမလဲ။”', '“I’m out of breath from running. …What shall we do next?”']],
};
/** After the piece of the photograph has been looked at. */
export const pieced = (n: number, where: Place, then: () => void): TalkLine => chat([ASKED[n] ?? ASKED[0], (PIECES[n] ?? PIECES[0]).says, ...(n < 4 ? BLUSH[where] : WHOLE)], then);
/** With the last piece in its place. */
const WHOLE: Part[] = [
  ['you', '“ဒါဆို ဒီငါးခုလုံးက သူနဲ့ ပြိုင်ခဲ့တာတွေလား အဖိုး။”', '“So all five were things you competed with her at, Grandpa?”'],
  ['thet', '“အေး။ …တစ်ခါမှကို မနိုင်ခဲ့ဘူး။”', '“Yes. …I never beat her, not once.”'],
  ['', 'အဖိုးက စာအုပ်ကို ပိတ်လိုက်တယ်။ ငါးကြောင်းလုံး ပြည့်ပြီ။', 'Grandpa closes the notebook. All five lines are ticked.'],
  ['thet', '“ငါးခုလုံး ပြီးသွားပြီ။ …ဒါဆို ဒီနေ့က ငါ့မွေးနေ့ပေါ့။”', '“That’s all five done. …So today’s my birthday, then.”'],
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
    ['thet', '“ဒီနေရာပဲ။ ငယ်ငယ်က ညနေ ခေါင်းလောင်းသံကြားရင် အိမ်ပြန်ရတာ။ …ခေါင်းလောင်း ဘယ်မှာလဲ။”', '“This is the place. When I was small, we had to go home when the evening bell rang. …Where’s the bell?”'],
    ['you', '“မရှိတော့ဘူး အဖိုး။ ပျောက်သွားတာ ဆယ်နှစ်ရှိပြီ။”', '“It’s gone, Grandpa. It went missing ten years ago.”'],
    ['thet', '“ပျောက်တယ်? ဒီလောက် အကြီးကြီးကို ဘယ်သူ ယူသွားတာလဲ။”', '“Missing? A great big thing like that? Who took it?”'],
    ['you', '“မသိဘူး။ မေးရင်လည်း ဘယ်သူမှ သေချာ မဖြေကြဘူး။”', '“I don’t know. When I ask, nobody gives me a proper answer.”'],
    ['thet', '“ဦးဖိုးသာက ရွာလူကြီးဆိုတော့ သိမှာပေါ့။ သူ့ကို သွားမေးရအောင်။”', '“U Phoe Thar’s the village elder, he must know. Let’s go and ask him.”'],
  ], [go, { my: 'အဖိုးရဲ့အဖေက ဘယ်လိုလူလဲ', en: 'What was your father like, Grandpa?', pick: () => chat([
    ['thet', '“ဒီခေါင်းလောင်း လှူဖို့ သူ နွားနှစ်ကောင် ရောင်းလိုက်တာ။ အမေ့ကို မပြောဘဲနဲ့လေ။ အမေ စိတ်ဆိုးလိုက်တာမှ။”', '“He sold both our oxen to pay for this bell. Without telling my mother, too. She was furious.”'],
    ['thet', '“ဒါပေမဲ့ ခေါင်းလောင်း စထိုးတဲ့ညကျတော့ အမေ ထွက်နားထောင်နေတာ ငါ တွေ့လိုက်တယ်။”', '“But the night they first rang it, I saw her standing outside, listening.”'],
  ], [go]) }]);
};

/** What he says, in the open, when the story has come this far. */
export const ALONG: Record<string, Part[]> = {
  board: [['thet', 'မင်းအဖေ ခိုးတယ်လို့ ပြောကြတာလား။ …ငါ မယုံဘူး။ ပျဉ်အောက်မှာ သွားကြည့်ရအောင်။', 'They say your father stole it? …I don’t believe that. Let’s go and look under that board.']],
  driver: [['thet', 'ဆေးဖိုးအတွက်တဲ့လား။ …ငါ့ကို စာရေးပြီး ပြောလိုက်ရင် ရတာကို။', 'It was for medicine? …He could have just written and told me.']],
  carver: [['thet', 'သူ့ကို ဘယ်သူမှ မမေးခဲ့ကြဘူးတဲ့။ …ငါလည်း ငါ့သားကို မမေးခဲ့မိဘူး။', 'He says nobody ever asked him. …I never asked my son either.']],
  brother: [['thet', 'ဆယ်နှစ်လုံး အတိုးဆပ်လာတာတဲ့။ …တစ်ယောက်တည်း ဘယ်လိုများ လုပ်ခဲ့လဲ မသိဘူး။', 'He paid the interest for ten years. …I don’t know how he managed it on his own.']],
  carry: [['thet', 'လေးရင် ခဏချပြီး နားလိုက်။ ငါလည်း တစ်ဖက်က ဝိုင်းမချင်တာ၊ လက်က အားမရှိတော့ဘူး။', 'If it’s heavy, put it down and rest. I’d help you lift, but my arms aren’t up to it any more.']],
  lamps: [['thet', 'ဆီမီး ကိုးတန်း ထွန်းရမှာနော်။ လေမတိုက်ခင် ထွန်းလိုက်ရအောင်။', 'There are nine rows of lamps to light. Let’s do it before the wind gets up.']],
  tell: [['thet', 'မင်း ပြောချင်တဲ့အတိုင်း ပြောလိုက်။ ငါ ဘေးမှာ ရှိတယ်။', 'Just say it the way you want to. I’m right beside you.']],
  strike: [['thet', 'ဖြည်းဖြည်းချင်း ထိုးနော်။', 'Take it slowly.']],
};
/** And when it is worth standing still for. */
const TOLD: Record<string, Part[]> = {
  ask: [
    ['', 'အဖိုးက ခေါင်းလောင်းလျှာကို လက်ထဲ ယူကြည့်တယ်။', 'Grandpa takes the tongue of the bell in his hand.'],
    ['thet', '“ဒါ ငါတို့ခေါင်းလောင်းကပဲ။ ငယ်ငယ်က ကိုင်ကြည့်ရင်း ခြေထောက်ပေါ် ပြုတ်ကျဖူးတယ်။”', '“This is from our bell. I dropped it on my foot once, when I was little.”'],
    ['thet', '“တကယ် ခိုးတာဆိုရင် ဒါကိုပါ ယူသွားမှာပေါ့။ ဘာလို့ ဒီမှာ ထားခဲ့တာလဲ။”', '“If somebody really stole it, they’d have taken this too. Why leave it here?”'],
  ],
  dealer: [
    ['', 'အဖိုးက ခေါင်းလောင်းပေါ်က စာကို လက်နဲ့ထောက်ပြီး ဖတ်တယ်။ သူ့အဖေနာမည်။', 'Grandpa follows the writing on the bell with his finger. It is his father’s name.'],
    ['thet', '“ငါ့အဖေ လှူထားတာ။ …မင်းအဖေက မင်းကို ဆေးကုဖို့ ပေါင်ခဲ့တာပဲ။”', '“My father gave this. …And your father pawned it to get you well.”'],
    ['thet', '“ငါ့အဖေ သိရင်လည်း စိတ်ဆိုးမှာ မဟုတ်ပါဘူး။”', '“My father wouldn’t have been angry. Not if he’d known.”'],
    ['you', '“အဖိုး…”', '“Grandpa…”'],
    ['thet', '“ရပါတယ် မြေးရယ်။ …မင်း နေကောင်းသွားတာပဲ၊ တော်ပြီပေါ့။”', '“It’s all right, my dear. …You got better. That’s what matters.”'],
  ],
  price: [
    ['nay', '“…အဖိုး။ သင်္ဘောက အဖိုး မဟုတ်လား။”', '“…Grandpa? You’re Grandpa from the boat, aren’t you?”'],
    ['thet', '“နေလင်းလား။ ငါ နောက်ဆုံးတွေ့တုန်းက မင်း ငါးနှစ်ပဲ ရှိသေးတာ။”', '“Nay Lin? You were only five when I last saw you.”'],
    ['nay', '“အိမ်မပြန်ဖြစ်တာ ဆယ်နှစ်ရှိပြီ အဖိုး။ …မပြန်ရဲလို့။”', '“I haven’t been home for ten years, Grandpa. …I didn’t dare.”'],
    ['thet', '“ငါလည်း ပြန်မလာဖြစ်တာ ကြာပြီ။ …အခု အတူတူ ပြန်ကြတာပေါ့။”', '“I stayed away a long time too. …Let’s go back together.”'],
    ['', 'ကိုနေလင်း ခေါင်းညိတ်တယ်။ မျက်ရည်တွေ ဝဲနေတယ်။', 'Ko Nay Lin nods. There are tears in his eyes.'],
  ],
};

export const toldAt = (step: string): TalkLine | null => (TOLD[step] ? chat(TOLD[step], () => {}) : null);

/** When the village has had its three strokes. */
export const mayI = (then: () => void): TalkLine => chat([
  ['', 'ခေါင်းလောင်းသံ တိတ်သွားတယ်။ အဖိုးက မလှုပ်ဘဲ ရပ်နေတုန်းပဲ။', 'The sound dies away. Grandpa is still standing there.'],
  ['thet', '“…ငါလည်း တစ်ချက်လောက် ထိုးကြည့်လို့ ရမလား။”', '“…Could I ring it too, just once?”'],
], [{ my: 'ထိုးပါ အဖိုး', en: 'Go on, Grandpa', pick: () => { then(); return null; } }]);
/** Two strokes, a pause, and one. */
export const struck = (then: () => void): TalkLine => chat([
  ['thet', '“…ဒီအသံပဲ။ ငယ်ငယ်က ကြားခဲ့တဲ့အတိုင်းပဲ။”', '“…That’s it. That’s just how it sounded when I was small.”'],
  ['you', '“ဘာလို့ နှစ်ချက်ထိုးပြီး ခဏနေမှ တစ်ချက် ထပ်ထိုးတာလဲ အဖိုး။”', '“Why did you ring it twice, and then once more after a while, Grandpa?”'],
  ['thet', '“ငယ်ငယ်က သူငယ်ချင်းတစ်ယောက်ကို အဲဒီလို ခေါ်တာ။ …ကြားမှာ မဟုတ်တော့ပါဘူး။”', '“It’s how I used to call a friend of mine. …She won’t be around to hear it now.”'],
  ['phoe', '“အော်၊ ဒါနဲ့… အဘွားတစ်ယောက်က ဒါလေး ပေးခိုင်းထားတယ်။ ခင်ဗျား ခေါင်းလောင်းထိုးပြီးမှ ပေးပါတဲ့။”', '“Oh, by the way… an old lady left this with me. To give you once you’d rung the bell, she said.”'],
], [{ my: 'ကြည့်မယ်', en: 'Let me see', pick: () => { then(); return null; } }]);
/** As she goes. */
export const GREEN: Part[] = [['phoe', 'ဟိုမှာ ထွက်သွားပြီ။ ထီးနီနဲ့ အဘွားလေ။', 'There she goes. The old lady with the red umbrella.']];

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
    ['thet', 'နိုင်ပြီဟေ့! ငါတို့ နိုင်ပြီ! တစ်ခါမှ မနိုင်ဖူးဘူး!', 'We won! We won! I’ve never won this before!'],
    ['bobo', 'အဖိုး၊ ဖြည်းဖြည်းနော်! လဲမယ်!', 'Careful, Grandpa! You’ll fall over!'],
  ],
};

/** Shouted by all four of them. */
export const CROW: T2[] = [['ငါတို့ နိုင်ပြီ!', 'We win!'], ['ထပ်နိုင်ပြန်ပြီ!', 'We win again!'], ['ဟေး! နိုင်ပြန်ပြီ!', 'Hooray! Another one!']];

/** Under the awning, the first time. */
export const gathered = (c: Fight): TalkLine => chat([
  ['thet', '“သင်္ဘောက ခွင့်ရလို့ ရွာပြန်တိုင်း ကလေးလေးယောက်နဲ့ ရွှံ့ပစ်တမ်း ကစားတယ်။ ခုနစ်နှစ်လုံး ငါ ရှုံးတာချည်းပဲ။”', '“Whenever I had leave from the boat, I’d have a mud fight with four children here. Seven years, and I lost every time.”'],
  ['you', '“အဲဒီကလေးတွေ အခုရော ရှိသေးလား။”', '“Are those children still around?”'],
  ['thet', '“ရှိတာပေါ့။ ဒီမှာ ထိုင်နေကြတာ သူတို့ပဲ။”', '“Of course. That’s them, sitting right here.”'],
  ['phoe', '“ဦးလေးသက်ရှည်၊ မတွေ့တာ ကြာပြီ။ ကျုပ်တို့တောင် အဖိုးကြီးတွေ ဖြစ်ကုန်ပြီ။”', '“Uncle Thet Shay, it’s been so long. We’ve turned into old men ourselves.”'],
  ['myint', '“ကျွန်တော် ဒူးနာနေတာ။ ပြေးမနိုင်တော့ ဆိုင်ကယ်နဲ့ပဲ ကစားမယ်နော်။”', '“My knees are bad. I can’t run, so I’ll play on the motorbike, all right?”'],
  ['thaung', '“ဦးလေး ရှုံးရင် လက်ဖက်ရည် တိုက်ရမယ်နော်။ အရင်ကတည်းက အဲဒီလိုပဲ။”', '“If you lose, Uncle, you buy the tea. That’s how it always was.”'],
  ['bobo', '“ဟိုဘက်က ဦးလေးက စကားမပြောဘူးလား။”', '“Doesn’t that uncle over there talk?”'],
  ['kyi', '“…ပြောပါတယ်။ ဒီလိုပဲ နားထောင်နေတာ။”', '“…I do. I was just listening.”'],
  ['bobo', '“အော်၊ ဟုတ်ကဲ့။ ဆောရီးပါ ဦးလေး။”', '“Oh, right. Sorry, Uncle.”'],
  ['chaw', '“ရွှံ့အစား မှင်ရည်သေနတ်နဲ့ ကစားမယ် အဖိုး။ ထိတဲ့လူ ထွက်ရမယ်။ တစ်ဖက်လုံး ထွက်သွားရင် ရှုံးတာ။”', '“We’ll use paint guns instead of mud, Grandpa. If you’re hit, you’re out. When a whole side is out, it loses.”'],
  ['thet', '“ငါ ဒီသေနတ်မျိုး မကိုင်ဖူးဘူး။ မင်းနောက်ကပဲ လိုက်မယ်နော်။”', '“I’ve never held one of these. I’ll stay behind you, all right?”'],
], [fight(c, 'စမယ် အဖိုး!', 'Let’s go, Grandpa!'), { my: 'ဘာကြောင့် ခုနစ်နှစ်လုံး ရှုံးတာလဲ', en: 'How did you lose seven years in a row?', pick: () => chat([
  ['thet', '“သူတို့က လေးယောက်၊ ငါက တစ်ယောက်တည်းလေ။ ပြီးတော့ လက်ကလည်း တည့်လိုက်တာ။”', '“There were four of them and one of me. And they never missed.”'],
  ['phoe', '“တစ်ခါက ဦးလေး နွားတင်းကုပ်ထဲ ဝင်ပုန်းနေတာ မှတ်မိသေးလား။”', '“Remember the time you hid in the cowshed, Uncle?”'],
  ['thet', '“အေး၊ အဲဒီမှာလည်း မင်းတို့ တွေ့သွားတာပဲ မဟုတ်လား။”', '“Yes, and you found me in there too, didn’t you?”'],
], [fight(c, 'စမယ်!', 'Let’s go!'), later(c)]) }, later(c)]);
/** When they meet again. */
export const rematch = (c: Fight): TalkLine => chat([
  ['thaung', '“လာကြပြီလား။ ထပ်ကစားဦးမလား။”', '“There you are. Another game?”'],
  ['thet', '“ကစားမယ်။ ဒီတစ်ခါ နိုင်ချင်တယ်ကွာ။”', '“Yes. I’d really like to win this time.”'],
], [fight(c, 'စမယ်!', 'Let’s go!'), later(c)]);

const LOST: Part[][] = [
  [['phoe', '“ဦးလေး၊ ကျုပ်တို့ နိုင်ပြန်ပြီ။ ထိတာ နာသွားလား။”', '“We win again, Uncle. Did that hurt, when it hit you?”'], ['thet', '“မနာပါဘူး။ …ခဏနားပြီး ထပ်ကစားရအောင်။”', '“No, no. …Let’s get our breath and play again.”']],
  [['myint', '“ကျွန်တော်တော့ မောလာပြီ။ ဦးလေးရော မမောဘူးလား။”', '“I’m getting tired. Aren’t you, Uncle?”'], ['thet', '“မောတာပေါ့။ …ဒါပေမဲ့ တစ်ပွဲလောက်တော့ ထပ်ကစားချင်သေးတယ်။”', '“I am. …But I’d still like one more.”']],
  [['thaung', '“တော်ပါတော့ ဦးလေးရယ်။ ကျွန်တော် အသက်ရှူလို့တောင် မဝတော့ဘူး။”', '“Have mercy, Uncle. I can hardly breathe.”'], ['thet', '“သူတို့ မောနေပြီ။ အခုဆို ငါတို့ နိုင်လောက်တယ်။”', '“They’re worn out. I think we can beat them now.”']],
];
/** What it cost, before anything else is said. */
const withYears = (years: string, line: TalkLine): TalkLine => (years ? { who: '', my: years.split(' · ').slice(0, 2).join(' · '), en: years.split(' · ').slice(2).join(' · '), voice: null, choices: [{ my: 'ဆက်ရန်', en: 'Continue', pick: () => line }] } : line);
export const lostAgain = (n: number, years: string, joined: boolean, c: Fight): TalkLine => {
  const line = chat([...LOST[Math.min(LOST.length, Math.max(1, n)) - 1], ...(joined ? [] : [['chaw', '“နင်လည်း ပစ်ဦးလေ။ ငါတို့ချည်းပဲဆို မနိုင်ဘူး။”', '“You shoot too, will you? We can’t do it by ourselves.”'] as Part])], [fight(c, 'ချက်ချင်း ပြန်ကစားမယ်!', 'Again, right now!'), later(c)]);
  return withYears(years, line);
};
export const drawn = (c: Fight): TalkLine => chat([
  ['kyi', '“…သရေပဲ။”', '“…It’s a draw.”'],
  ['thet', '“သရေတောင် ကျသွားပြီ။ တစ်ပွဲ ထပ်ကစားရင် နိုင်လောက်တယ်။”', '“A draw, for once. One more and we might win.”'],
], [fight(c, 'ပြန်ကစားမယ်!', 'Again!'), later(c)]);
export const victory = (then: () => void): TalkLine => chat([
  ['', 'အဖိုး မောသွားလို့ ရပ်လိုက်တယ်။ ရယ်နေတုန်းပဲ။', 'Grandpa stops to get his breath. He is still laughing.'],
  ['phoe', '“ဦးလေး နိုင်သွားပြီ။ …တော်တော် ပစ်တတ်လာတာပဲ။”', '“You won, Uncle. …You’ve got pretty good at this.”'],
  ['thet', '“မင်းတို့ကရော၊ ငယ်ငယ်ကတည်းက ဘာလို့ အဲဒီလောက် လက်တည့်တာလဲ။”', '“What about you lot? How come you could aim so well when you were so small?”'],
  ['myint', '“အစ်မကြီး သင်ပေးတာလေ။ မခင်လေး။”', '“Our big sister taught us. Ma Khin Lay.”'],
  ['thet', '“…ခင်လေး? သူ သင်ပေးတာလား။”', '“…Khin Lay? It was her who taught you?”'],
  ['kyi', '“…ဟုတ်တယ်။ နိုင်ရင် မုန့်ဝယ်ကျွေးတယ်။”', '“…Yes. She bought us snacks when we won.”'],
  ['', 'အဖိုးက ဘာမှ မပြောတော့ဘူး။ မျက်နှာကို လက်နဲ့အုပ်ပြီး ရယ်နေတယ်။', 'Grandpa says nothing more. He covers his face with his hands, laughing.'],
  ['thaung', '“အော်၊ ဒါနဲ့ ဦးလေး။ အဘွားတစ်ယောက်က ဒါလေး ထားသွားတယ်။ ဦးလေး နိုင်မှ ပေးပါတဲ့။”', '“Oh, Uncle, an old lady left this. She said to give it to you if you won.”'],
  ['phoe', '“မင်း စောစောက ဘာလို့ မပြောတာလဲ။”', '“Why didn’t you say so before?”'],
  ['thaung', '“နိုင်မှ ပေးရမယ်လို့ မှာသွားတာကိုး။”', '“She told me only if he won.”'],
], [{ my: 'ကြည့်မယ်', en: 'Let me see', pick: () => { then(); return null; } }]);
/** As she goes. */
export const YARD: Part[] = [['bobo', 'ဟိုမှာ ထီးနီနဲ့ အဘွား ပြန်သွားပြီ။ ပွဲတစ်ပွဲလုံး ထိုင်ကြည့်နေတာ။', 'There goes the lady with the red umbrella. She sat and watched the whole match.']];

// ---------------------------------------------------------------------------
// The dream of the ghost story. Whatever is said round the fire happens to the
// player, who is in it; the children believe none of it.

/** One thing in the telling: what happens, and what is said. */
export interface Telling { go?: string; say?: Part[]; hold?: number; ask?: Ask }
export interface Ask { who: Part; options: { line: T2; then: Telling[] }[] }

export const TALE: Record<string, Telling[]> = {
  start: [
    { say: [['thet', 'တစ်ခါတုန်းက… လမသာတဲ့ညတစ်ညမှာ… ရွာလယ်မှာ လူတစ်ယောက် တစ်ယောက်တည်း ရောက်နေတယ်။', 'Once upon a time… on a night with no moon… somebody was all alone in the middle of the village.'],
      ['toe', 'အဖိုး၊ အဲဒါ သူလား။', 'Is that them, Grandpa?'],
      ['thet', 'အေး၊ သူပေါ့။ ဆီမီး ငါးလုံး လိုက်ထွန်းရမယ်။ အကုန်လင်းမှ မိုးလင်းမှာ။', 'Yes, that’s them. They’ve five lamps to light. Morning won’t come till they’re all lit.']] },
    { go: 'seven', say: [['thet', 'အဲဒီအချိန်မှာ… ဇွန်ဘီ ခုနစ်ကောင် ထွက်လာတယ်!', 'And just then… seven zombies came out!']], hold: 1.6 },
    { say: [['su', 'မနေ့က နှစ်ကောင်တည်းလို့ ပြောတယ်လေ။', 'Yesterday you said there were only two.']] },
    { go: 'two', say: [['thet', '…ဟုတ်လား။ ဒါဆို နှစ်ကောင်ပဲ ထားလိုက်မယ်။', '…Did I? We’ll say two, then.']] },
  ],
  lamp1: [
    { go: 'feet', say: [['ni', 'အဖိုး၊ ဇွန်ဘီက ဖိနပ် စီးလား။', 'Grandpa, do zombies wear shoes?'], ['thet', 'ဖိနပ်လား… အင်း…', 'Shoes? Well…'], ['su', 'မစီးရင် ဆူးစူးမှာပေါ့။', 'They’d get thorns in their feet if they didn’t.']] },
    { go: 'cross', say: [['thet', 'စီးတယ်! အပြေးဖိနပ် စီးထားတာ! တအား မြန်တယ်!', 'They do! They’ve got running shoes on! They’re really fast!']], hold: 3 },
    { say: [['khwar', 'ဇွန်ဘီက မပြေးတတ်ပါဘူး အဖိုးရဲ့။ ဖြည်းဖြည်းပဲ လျှောက်တာ။', 'Zombies can’t run, Grandpa. They only walk slowly.']] },
    { go: 'calm', say: [['thet', 'အေးပါ အေးပါ။ ဒါဆို ဖြည်းဖြည်း လျှောက်လာတယ်။', 'All right, all right. They came walking slowly, then.']] },
  ],
  lamp2: [
    { go: 'elder', say: [['thet', 'အဲဒီမှာ… ရွာလူကြီး ဇွန်ဘီ ပေါ်လာတယ်!', 'And then… the village elder turned up, and he was a zombie too!'],
      ['phoe', 'ဟာ၊ ကျုပ်ကိုတော့ မထည့်ပါနဲ့ ဦးလေးရာ။', 'Oh, don’t put me in it, Uncle.'],
      ['thet', 'ခဏလေးပါကွာ။ ကလေးတွေ သဘောကျနေတာ။', 'Only for a minute. The children like it.']] },
    { go: 'elderOff', say: [['phoe', 'ကလေးတွေ ကျုပ်ကို ကြောက်ကုန်မှာပေါ့။ ပြန်တော့မယ်ဗျာ။', 'They’ll be scared of me after this. I’m off home.']] },
    { ask: { who: ['toe', 'ဇွန်ဘီတွေက ပြီးတော့ ဘာလုပ်ကြလဲ။', 'What did the zombies do then?'], options: [
      { line: ['ကကြတယ်!', 'They danced!'], then: [{ go: 'dance', say: [['thet', 'ဟုတ်တယ်! ဇွန်ဘီတွေ ထကကြတယ်!', 'That’s right! They all got up and danced!']] }] },
      { line: ['ငါးခြောက်နံ့ရလို့ ပြေးကြတယ်!', 'They smelled dried fish and ran!'], then: [{ go: 'fish', say: [['thet', 'ငါးခြောက်နံ့ရတော့ အကုန် ထပြေးကြရော!', 'They smelled the dried fish, and off they all ran!']] }] },
    ] } },
  ],
  lamp3: [
    { say: [['su', 'သူက ဘာလို့ အိမ်မပြန်တာလဲ။ အမေ ဆူမှာပေါ့။', 'Why don’t they go home? Their mum will be cross.'], ['thet', 'ဆီမီး နှစ်လုံး ကျန်သေးတယ်လေ။ ပြီးမှ ပြန်မှာ။', 'There are two lamps left. They’ll go home after that.']] },
    { go: 'big', say: [['thet', 'အဲဒီအချိန်မှာ… အကြီးကြီးတစ်ကောင် ထွက်လာတယ်! သရက်ပင်လောက်ကို ကြီးတာ!', 'And then… a great big one came out! As big as a mango tree!'], ['khwar', 'မဖြစ်နိုင်တာ။ အဲဒီလောက်ကြီး မရှိပါဘူး။', 'No way. They don’t come that big.']], hold: 3 },
    { ask: { who: ['ni', 'အဲဒီအကြီးကြီးကို ဘယ်လိုလုပ် နိုင်လဲ။', 'How did they beat that great big one?'], options: [
      { line: ['နှာချေလိုက်တာ ကျုံ့သွားတယ်!', 'It sneezed, and shrank!'], then: [{ go: 'tiny', say: [['thet', 'ဟတ်ချိုး! …ဆိုပြီး သေးသေးလေး ဖြစ်သွားရော!', 'Achoo! …And it went all tiny!']] }] },
      { line: ['ကြောင်လေးတစ်ကောင် ကြောက်လို့ ပြေးတယ်!', 'It ran away from a kitten!'], then: [{ go: 'cat', say: [['thet', 'ညောင်! …ဆိုတာနဲ့ အကြီးကြီးက လှည့်ပြေးရော!', 'Miaow! …And the big one turned and ran!']] }] },
    ] } },
  ],
  lamp4: [
    { go: 'dark', say: [['thet', 'ဆီမီး တစ်လုံးပဲ ကျန်တော့တယ်။ …မှောင်နေတာပဲ။ …နောက်က ခြေသံ ကြားရတယ်။', 'Only one lamp left. …It’s pitch dark. …There are footsteps behind.'],
      ['toe', '…ငါ မကြောက်ဘူးနော်။', '…I’m not scared, you know.'],
      ['ni', 'ငါ့လက်ကို အရမ်း မညှစ်နဲ့။ နာတယ်။', 'Don’t squeeze my hand so hard. It hurts.']] },
  ],
  lamp5: [{ go: 'dawn', say: [['thet', 'လင်းသွားပြီ! ဆီမီး အကုန် လင်းပြီ! …မိုးလည်း လင်းပြီ၊ သူလည်း အိမ်ပြန်ရောက်သွားတယ်။', 'It’s light! All the lamps are lit! …Morning came, and they got home safe.']] }],
  missed: [{ say: [['thet', 'မိသွားပြီ… အဲ၊ မမိသေးဘူး။ လွတ်သွားတယ်။', 'They were caught… er, no, not yet. They got away.'], ['su', 'ခုနက မိသွားပြီလို့ ပြောတယ်လေ။', 'You just said they were caught.']] }],
  missed2: [{ say: [['thet', 'ထပ်မိတော့မလို့၊ ကံကောင်းလို့ လွတ်သွားတယ်။ …နောက်တစ်ခါ မိရင်တော့ ပြီးပြီ။', 'That was close. They only just got away. …Once more and that’s the end.'], ['khwar', '…အဖိုး၊ အိပ်ချင်လာပြီ။', '…Grandpa, I’m getting sleepy.']] }],
  over: [{ say: [['thet', '…ပြီးတော့ ဇွန်ဘီက သူ့ကို မိသွားတယ်။ …ပုံပြင်လည်း ပြီးပြီ။', '…And then the zombie caught them. …And that’s the end of the story.']] }],
  scream: [{ say: [['toe', 'အား!! အမေ!!', 'AAAH! Mum!!'], ['ni', 'ငါ့ကို စောင့်ဦးလေ!!', 'Wait for me!!']] }],
  twig: [{ say: [['thet', '…ဘယ်သူလဲ။ …အား!! အမေရေ!!', '…Who’s there? …AAAH! MUM!!']] }],
};

/** Round the fire, before he begins. */
export const fireside = (c: Fight): TalkLine => chat([
  ['toe', '“အဖိုး၊ ဒီည ပုံပြင်က ကြောက်စရာလား။”', '“Is it a scary story tonight, Grandpa?”'],
  ['thet', '“နည်းနည်း ကြောက်စရာကောင်းတယ်။ နားထောင်ရဲလား။”', '“A bit scary. Are you brave enough?”'],
  ['su', '“ရဲတယ်။ ဟိုတစ်ခါက သမီးတို့ အိပ်တောင် ပျော်သွားတာ။”', '“Yes. Last time we fell asleep.”'],
  ['thet', '“ဟုတ်လား။ …ဒါဆို ငါ့မြေးကို ပုံပြင်ထဲ ထည့်ပြောမယ်။ ရတယ်မလား မြေး။”', '“Did you? …Then I’ll put my grandchild in the story. You don’t mind, do you, dear?”'],
  ['', 'ဆီမီး ၅ လုံးကို လိုက်ထွန်းပါ။ ဇွန်ဘီတွေ မမိစေနဲ့။ သုံးခါ မိရင် ကလေးတွေ အိပ်ပျော်သွားမယ်။', 'Light the five lamps, and don’t let the zombies catch you. Three times caught, and the children fall asleep.'],
], [fight(c, 'ပုံပြင်ထဲ ဝင်မယ်!', 'Into the story!'), later(c)]);
export const retold = (c: Fight): TalkLine => chat([
  ['ni', '“အဖိုး၊ ဇွန်ဘီပုံပြင် ထပ်ပြောပါဦး။”', '“Tell us the zombie one again, Grandpa.”'],
  ['thet', '“အေး၊ လာလာ၊ မီးနားကို တိုးထိုင်ကြ။”', '“All right. Come on, sit in closer to the fire.”'],
], [fight(c, 'ပုံပြင်ထဲ ဝင်မယ်!', 'Into the story!'), later(c)]);
/** The story has ended too soon, and they have dropped off one by one. */
export const asleep = (years: string, c: Fight): TalkLine => withYears(years, chat([
  ['', 'ကလေးလေးယောက်လုံး အိပ်ပျော်ကုန်ပြီ။', 'All four children have fallen asleep.'],
  ['thet', '“အိပ်ကုန်ကြပြီ။ …ပုံပြင်က တိုသွားတယ် ထင်တယ်။ ထပ်ပြောရမလား။”', '“They’ve all dropped off. …I think it was too short. Shall I tell it again?”'],
], [fight(c, 'ချက်ချင်း ပြန်စမယ်!', 'Again, right now!'), later(c)]));
export const boo = {
  proud: (then: () => void): TalkLine => chat([
    ['thet', '“အော်ပြီး ပြေးကုန်ကြပြီ။ …တစ်ယောက်မှ မအိပ်ဘူးနော်၊ တွေ့လား။”', '“Off they ran, screaming. …Not one of them fell asleep, did you see?”'],
    ['thet', '“အရင်က ငါ ပုံပြင်ပြောရင် အကုန် အိပ်ပျော်ကုန်တာ။ ခင်လေးတစ်ယောက်ပဲ အဆုံးထိ နားထောင်တယ်။”', '“They always used to fall asleep when I told one. Only Khin Lay ever listened to the end.”'],
    ['', 'အဖိုးနောက်က ခြုံထဲမှာ သစ်ကိုင်းကျိုးသံ ကြားလိုက်တယ်။', 'A twig snaps in the bushes behind Grandpa.'],
  ], then),
  left: (first: boolean, then: () => void): TalkLine => chat([
    ['', 'အဖိုးလည်း ထပြေးသွားတယ်။ ကလေးတွေထက်တောင် မြန်သေးတယ်။', 'Grandpa gets up and runs too. He is even faster than the children.'],
    first ? ['', 'ခြုံထဲက ထွက်လာတာက ထီးနီနဲ့ အဘွားပါ။ သစ်တုံးပေါ်မှာ စက္ကူလေးတစ်စ တင်ပြီး ပြုံးပြုံးလေး ထွက်သွားတယ်။', 'It is the old lady with the red umbrella who comes out of the bushes. She lays a scrap of paper on the log and walks off, smiling.']
      : ['', 'ခြုံထဲက ထွက်လာတာက ကြောင်လေးတစ်ကောင်ပါ။', 'It is only a cat that comes out of the bushes.'],
    ['thet', '“…သွားပြီလား။ ငါ တကယ် လန့်သွားတာ။”', '“…Has it gone? That really gave me a fright.”'],
  ], then),
};
/** As she goes. */
export const DARK: Part[] = [['thet', 'ခုနက ထီးနီနဲ့ တစ်ယောက်ယောက် တွေ့လိုက်သလားလို့။', 'I thought I saw somebody with a red umbrella just now.']];

// ---------------------------------------------------------------------------
// The birthday

type Plan = NonNullable<DreamState['feast']>;
/** What the day is to look like: three easy choices, and it begins. */
export const planned = (go: (f: Plan) => void, later: () => void): TalkLine => {
  const wait: TalkChoice = { my: 'နောက်မှ လုပ်မယ်', en: 'Another day', pick: () => { later(); return null; } };
  const f: Plan = { cake: 'tower', light: 'paper', hat: 'crown' };
  const hat = () => chat([['bobo', '“အဖိုးကို ခေါင်းမှာ ဘာဆောင်ပေးရင် ကောင်းမလဲ။ အဖိုးကို မပြောနဲ့ဦးနော်။”', '“What should we give Grandpa to wear on his head? Don’t tell him yet, all right?”']], [
    { my: '👑 ရွှေစက္ကူ သရဖူ', en: 'A gold paper crown', pick: () => { f.hat = 'crown'; go(f); return null; } },
    { my: '🌼 ပန်းခွေ', en: 'A ring of flowers', pick: () => { f.hat = 'flowers'; go(f); return null; } },
  ]);
  const light = () => chat([['chaw', '“မီးတွေ ငါ ဆင်ပေးမယ်။ ဘယ်ဟာ ပိုကြိုက်လဲ။”', '“I’ll put up the lights. Which do you like better?”']], [
    { my: '🏮 စက္ကူမီးပုံး', en: 'Paper lanterns', pick: () => { f.light = 'paper'; return hat(); } },
    { my: '✨ ရောင်စုံမီးလုံးလေးတွေ', en: 'Strings of coloured bulbs', pick: () => { f.light = 'stars'; return hat(); } },
  ]);
  return chat([['chaw', '“ဒီည အဖိုးမွေးနေ့ပွဲ လုပ်မယ်လေ။ ခေါင်းလောင်းနားမှာ။ အားလုံးကို ဖိတ်ပြီးပြီ။ ကိတ်မုန့် လုပ်မလား၊ ထမင်းလား။”', '“Grandpa’s party is tonight, by the bell. I’ve asked everybody. Shall we have a cake, or rice?”']], [
    { my: '🎂 ဖယောင်းတိုင် ၁၀၀ နဲ့ ကိတ်မုန့်', en: 'A cake with a hundred candles', pick: () => { f.cake = 'tower'; return light(); } },
    { my: '🍚 ကိုယ့်လယ်က ထမင်းတောင်ကြီး', en: 'A mountain of rice from your own field', pick: () => { f.cake = 'rice'; return light(); } },
    wait,
  ]);
};

export const FEAST: { title: T2; end: T2 } & Record<'car' | 'hello' | 'elders' | 'kids' | 'leaf' | 'judge' | 'tick' | 'wish' | 'hundred' | 'askBell' | 'early' | 'pause' | 'silence' | 'heard' | 'meet' | 'laugh' | 'cheese' | 'turned', Part[]> = {
  title: ['ငါ့မွေးနေ့', 'My birthday'],
  end: ['အဖိုးရဲ့ အိပ်မက် ၅ ခု', 'Grandpa’s five dreams · all of them'],
  car: [['sein', 'ရောက်ပြီ အဖိုး။ ဖြည်းဖြည်း ဆင်းနော်။', 'Here we are, Grandpa. Mind how you get down.']],
  hello: [['thet', 'လူတွေ အများကြီးပါလား။ ဘာပွဲလဲ။', 'What a lot of people. What’s going on?'], ['chaw', 'အဖိုးမွေးနေ့ပွဲလေ။ အားလုံး အဖိုးကို စောင့်နေကြတာ။', 'It’s your birthday party, Grandpa. Everyone’s been waiting for you.']],
  elders: [['phoe', 'ဦးလေး၊ မွေးနေ့မှာ ပျော်ရွှင်ပါစေ။ မုန့်တွေ ယူလာတယ်။', 'Happy birthday, Uncle. We’ve brought some cakes.'], ['thet', 'ကျေးဇူးပဲကွာ။ ဟာ၊ မှင်တွေတောင် မပြောင်သေးပါလား။', 'Thank you. Oh, you’ve still got paint on you.']],
  kids: [['toe', 'အဖိုး! သားတို့ ဇွန်ဘီ လုပ်လာတယ်!', 'Grandpa! We’ve come as zombies!'], ['su', 'ဖိနပ်လည်း စီးလာတယ်။', 'With shoes on, too.']],
  leaf: [['nay', 'အဖိုးအဖေရဲ့ ခေါင်းလောင်း ရွှေချတုန်းက ကျန်တဲ့ ရွှေဆိုင်းလေး။ အဖိုးအတွက် သိမ်းထားတာ။', 'This gold leaf was left over when we gilded your father’s bell. I kept it for you, Grandpa.']],
  judge: [['lone', 'အားလုံးပဲ၊ အဖိုး အသက် ၁၀၀ ပြည့်ပါပြီ! လက်ခုပ်တီးပေးကြပါ!', 'Everybody, Grandpa is a hundred years old! Give him a hand!']],
  tick: [['chein', 'ကျုပ်လည်း နာရီဆိုင် စောစောပိတ်ပြီး လာခဲ့တာ။ မွေးနေ့မှာ ကျန်းမာပါစေဗျာ။', 'I shut the watch stall early to come. I wish you good health on your birthday.']],
  wish: [['thet', 'ဆုတောင်းရမှာလား။ …တောင်းစရာ တစ်ခုတော့ ကျန်သေးတယ်။', 'Do I make a wish? …There is still one thing I’d ask for.']],
  hundred: [['thet', 'တစ်ရာတောင် ပြည့်သွားပြီ။ …ကျေးဇူးတင်ပါတယ်၊ အားလုံးကို။', 'A hundred already. …Thank you, all of you.']],
  askBell: [['thet', 'မြေး၊ ခေါင်းလောင်းလေး ထိုးပေးပါလား။ နှစ်ချက်ထိုး၊ ခဏနေမှ တစ်ချက် ထပ်ထိုး။', 'My dear, would you ring the bell for me? Twice, then wait a little, then once more.']],
  early: [['thet', 'စောသွားပြီ။ …ရပါတယ်၊ တစ်ချက် ထပ်ထိုးလိုက်။', 'A bit too soon. …Never mind, give it one more.']],
  pause: [['thet', '…ခဏနေဦး။', '…Wait a moment.']],
  silence: [['thet', '…ရပါတယ်။ သူလည်း အသက်ကြီးပြီပဲ။ မမှတ်မိတော့ဘူး ထင်ပါတယ်။', '…It’s all right. She’s old too now. I expect she doesn’t remember.']],
  heard: [['bobo', 'ဟင်၊ ဘာသံလဲ။ အိုးဖုံး တီးနေတာလား။', 'Huh, what’s that? Is somebody banging a pot lid?'], ['thet', '…နှစ်ချက်… ပြီးတော့ တစ်ချက်။ …ခင်လေးပဲ။', '…Two… and then one. …It’s Khin Lay.']],
  meet: [
    ['khin', 'သက်ရှည်။ ထမင်းစားပြီးပြီလား။', 'Thet Shay. Have you eaten?'],
    ['thet', '…ခင်လေး။ နင် လာမယ်လို့ ငါ မထင်ထားဘူး။', '…Khin Lay. I didn’t think you’d come.'],
    ['khin', 'ခေါင်းလောင်းသံ ကြားတာနဲ့ လာတာလေ။ နင် ခေါ်တာ ငါ သိတာပေါ့။', 'I came as soon as I heard the bell. I knew it was you calling.'],
    ['thet', 'ငါးခုလုံး ငါ ပြီးအောင် လုပ်ခဲ့ပြီ။', 'I’ve done all five of them now.'],
    ['khin', 'သိတယ်။ ငါ အကုန် လိုက်ကြည့်နေတာ။ …နင် တော်တယ်။', 'I know. I came and watched every one. …You did well.'],
    ['thet', 'ဒါဆို နောက်တစ်ခု ထပ်ပြိုင်ကြမလား။', 'Then shall we have one more contest?'],
    ['khin', 'ပြိုင်မယ်လေ။ ဘယ်သူ ပိုအသက်ရှည်မလဲ၊ ကြည့်ကြတာပေါ့။', 'Let’s. We’ll see which of us lives longer.'],
  ],
  laugh: [['bobo', 'အဖိုးကို ဒီလို ရယ်တာ တစ်ခါမှ မမြင်ဖူးဘူး။', 'I’ve never seen Grandpa laugh like that.']],
  cheese: [['lone', 'အားလုံး စုကြပါဦး၊ ဓာတ်ပုံရိုက်မယ်! တစ်… နှစ်…', 'Everyone get together, I’m taking a photo! One… two…']],
  turned: [['chaw', 'ဖိုးလုံး၊ ကင်မရာက ပြောင်းပြန်ကြီး။ နင့်မျက်နှာပဲ ပါနေတယ်။', 'Phoe Lone, the camera’s the wrong way round. It only got your face.'], ['khin', 'နောက်တစ်ပုံ ထပ်ရိုက်လေ။ သက်ရှည်၊ မျက်လုံး မမှိတ်နဲ့နော်။', 'Take another one. Thet Shay, don’t shut your eyes.']],
};

export const WISHES: Record<Wish, { icon: string; line: T2; how: T2; said: T2 }> = {
  car: { icon: '🏎️', line: ['မြို့မှာ အမြန်ဆုံးယာဉ် ပိုင်ချင်တယ်။', 'I want the fastest machine in town.'], how: ['ချောစုဆီမှာ အင်ဂျင်နဲ့ တာယာ အမြင့်ဆုံးထိ မြှင့်ပါ', 'Have Chaw Su bring engine and tyres up to the best there is'], said: ['“ကောင်းတာပေါ့။ ရရင် ငါ့ကိုလည်း တစ်ပတ်လောက် တင်မောင်းဦးနော်။”', '“That’s a good one. Take me for a ride when you get it.”'] },
  land: { icon: '🌾', line: ['လယ်ကွက်တိုင်း ကိုယ်ပိုင် ဖြစ်ချင်တယ်။', 'I want every field to be my own.'], how: ['ရွာက လယ်ကွက်တွေ အကုန် ဝယ်ပါ', 'Buy every plot of land by the village'], said: ['“အများကြီး လုပ်ရမှာနော်။ ဖြည်းဖြည်းချင်း ဝယ်ပေါ့။”', '“That’ll be a lot of work. Buy them a bit at a time.”'] },
  paint: { icon: '🎨', line: ['မှင်ရည်သေနတ် အဆင့် ၁၀ ကို နိုင်ချင်တယ်။', 'I want to win the tenth level at paint.'], how: ['မှင်ရည်သေနတ်ပွဲ အဆင့် ၁၀ အထိ နိုင်ပါ', 'Win paint matches all the way to level 10'], said: ['“ငါ့တုန်းက ခုနစ်နှစ် ရှုံးခဲ့တာ။ မင်းက ငါ့ထက် တော်ပါတယ်။”', '“I lost for seven years. You’re better at it than me.”'] },
  cart: { icon: '🐂', line: ['လှည်းပြိုင်ပွဲ ချန်ပီယံ ဖြစ်ချင်တယ်။', 'I want to be the champion of the cart races.'], how: ['ရွာလှည်းပြိုင်ပွဲ သုံးပွဲလုံး နိုင်ပါ', 'Win all three of the village cart races'], said: ['“နွားတွေကို ကောင်းကောင်း ကျွေးထားဦး။ သူတို့ အားရှိမှ ပြေးနိုင်မှာ။”', '“Feed the oxen well, then. They can’t run if they’re not strong.”'] },
};
const ALL_WISHES = Object.keys(WISHES) as Wish[];
const wishing = (pick: (w: Wish) => void, lived: Wish[] = []): TalkChoice[] => ALL_WISHES.filter((w) => !lived.includes(w)).map((w) => ({ my: `${WISHES[w].icon} ${WISHES[w].line[0]}`, en: WISHES[w].line[1], pick: () => chat([['thet', ...WISHES[w].said]], () => pick(w)) }));
/** The notebook changes hands. */
export const handed = (pick: (w: Wish) => void): TalkLine => chat([
  ['', 'အဖိုးက စာအုပ်ဟောင်းကို လက်ထဲ ထည့်ပေးတယ်။ နောက်စာမျက်နှာက အလွတ်ကြီး။', 'Grandpa puts the old notebook in your hands. The next page is blank.'],
  ['thet', '“ငါ လုပ်ချင်တာတွေတော့ ပြီးသွားပြီ။ …မင်းရော ဘာလုပ်ချင်လဲ။ ဒီမှာ ရေးထားလေ။”', '“I’ve done all the things I wanted to. …What about you? What do you want to do? Write it in here.”'],
], wishing(pick));
/** The player's own dream has come true. */
export const cameTrue = (w: Wish, lived: Wish[], pick: (w: Wish) => void): TalkLine => chat([
  ['', `ကိုယ့်အိပ်မက် ပြည့်ပြီ။ ${WISHES[w].icon} စာအုပ်ထဲမှာ အမှန်ခြစ် ခြစ်လိုက်တယ်။`, `Your own dream has come true. ${WISHES[w].icon} You tick it off in the notebook.`],
  lived.length < ALL_WISHES.length ? ['thet', '“လုပ်နိုင်သွားပြီပဲ။ …နောက်ထပ် ဘာလုပ်ချင်သေးလဲ။”', '“You did it. …What would you like to do next?”'] : ['thet', '“အကုန်လုံး ပြီးသွားပြီလား။ တော်လိုက်တာ မြေးရယ်။”', '“All of them done? Well done, my dear.”'],
], lived.length < ALL_WISHES.length ? wishing(pick, lived) : () => {});

/** What the two of them say when somebody comes by. */
export const BICKER: Part[][] = [
  [['khin', 'နင့်အလှည့်။', 'Your move.'], ['thet', 'စဉ်းစားနေတာ။', 'I’m thinking.'], ['khin', 'မြန်မြန်ရွှေ့လေ။ လက်ဖက်ရည်တောင် အေးကုန်ပြီ။', 'Hurry up and move. The tea’s gone cold.']],
  [['thet', 'ဒီနေ့ နင် နောက်ကျတယ်နော်။', 'You’re late today.'], ['khin', 'ဈေးဝင်ဝယ်နေတာ။ နင်ကြိုက်တဲ့ မုန့် ပါတယ်။', 'I stopped at the market. I got the cakes you like.']],
  [['khin', 'လက်ဖက်ရည် ပူတယ်နော်။ ဖြည်းဖြည်းသောက်။', 'The tea’s hot. Drink it slowly.'], ['thet', 'သိပါတယ်။ …အား၊ ပူလိုက်တာ။', 'I know. …Ow, that’s hot.']],
  [['thet', 'ငါ့မြေး လာနေပြီ။', 'Here comes my grandchild.'], ['khin', 'ထမင်းစားပြီးပြီလား မသိဘူး။ တစ်ခုခု ကျွေးလိုက်ဦး။', 'I wonder if they’ve eaten. Give them something.']],
];
const TODAY: Part[][] = [
  [['khin', '“သက်ရှည်က ဒီမနက် အစောကြီး ထပြီး လမ်းလျှောက်နေတာ။ ကျန်းမာနေတာပဲ။”', '“Thet Shay was up early this morning for a walk. He’s keeping well.”']],
  [['khin', '“မနေ့ညက ကြယ်တွေ ထိုင်ကြည့်ကြတာ။ သူက စကားပြောရင်း အိပ်ပျော်သွားရော။”', '“We sat out looking at the stars last night. He fell asleep in the middle of talking.”']],
  [['khin', '“ဒီအသက်အရွယ်မှ ပြန်တွေ့ရတာတောင် ဝမ်းသာရတယ်။ နေ့တိုင်း စကားပြောစရာ မကုန်ဘူး။”', '“I’m glad we met again, even at our age. We never run out of things to talk about.”']],
  [['khin', '“ခုနကပဲ ကျားထိုးနေကြတာ။ သူ ရှုံးသွားလို့ လက်ဖက်ရည် သွားဝယ်နေတယ်။”', '“We were just playing draughts. He lost, so he owes me a tea.”']],
];
export const daily = (day: number, alone: boolean): TalkLine => chat(alone ? [['khin', '“သွားလေ၊ သွားလေ။ ညနေစာ စားချိန်တော့ ပြန်လာကြဦးနော်။”', '“Go on, off you go. Just be back in time for dinner.”']] : TODAY[day % TODAY.length], () => {});

// ---------------------------------------------------------------------------
// Years of life

export const WATCHMAKER: { name: T2; hello: T2; sold: T2 } = {
  name: ['ဦးအောင်ချိန်', 'U Aung Chein'],
  hello: ['“လာပါ၊ ကြည့်ပါဦး။ သက်တမ်းတစ်နှစ် ဝယ်မလို့လား။ ဘယ်သူ့အတွက်လဲ။”', '“Come and have a look. After a year of life? Who’s it for?”'],
  sold: ['“ကျေးဇူးတင်ပါတယ်။ သိပ်မကျန်တော့လို့ နောက်တစ်ခါဆို ဈေးနည်းနည်း တက်မယ်နော်။”', '“Thank you. I haven’t many left, so the next one will cost a bit more.”'],
};
const himself = ([my, en]: T2, then: TalkLine | null = null): TalkLine => ({ who: nameOf('thet'), my, en, choices: [{ my: 'ကောင်းပြီ', en: 'All right', pick: () => then }] });
/** What he says to a year of his own. */
const GIVEN: T2[] = [
  ['“အမလေး၊ ငါ့အတွက်လား။ …ဒူးတောင် သိပ်မနာတော့ဘူး။ ကျေးဇူးပဲ မြေးရယ်။”', '“Oh, is that for me? …Even my knees don’t hurt so much. Thank you, my dear.”'],
  ['“တစ်နှစ်တောင် ပေးတာလား။ …ဈေးကြီးမှာပေါ့ကွာ။”', '“You’re giving me a whole year? …It must have cost a lot.”'],
  ['“မင်းအတွက်လည်း ချန်ထားဦးနော်။ ငါ့ကိုချည်း မပေးနဲ့။”', '“Keep some for yourself too. Don’t give it all to me.”'],
];
export const given = (n: number): TalkLine => himself(GIVEN[(n - 1) % GIVEN.length]);
export const repaid = (): TalkLine => himself(['“တကယ် ပြန်ဆပ်တာလား။ ငါက မေ့တောင် နေပြီ။ …ကျေးဇူးပဲနော်။”', '“You’re really paying me back? I’d forgotten all about it. …Thank you.”']);
/** At nothing left. */
export const lent = (then: () => void): TalkLine => chat([
  ['', 'နာရီသံ ရပ်သွားတယ်။ အားလုံး တိတ်နေတယ်။ အဖိုးက ကိုယ့်ကို ကြည့်ပြီး သက်ပြင်းချတယ်။', 'The ticking stops. Nobody says a word. Grandpa looks at you, and sighs.'],
  ['thet', '“မြေး၊ ငါ့ဆီက တစ်နှစ် ယူလိုက်။”', '“Here, my dear. Take a year of mine.”'],
  ['you', '“မယူချင်ဘူး အဖိုး။ အဖိုးမှာလည်း သိပ်မကျန်တော့ဘူး မဟုတ်လား။”', '“I don’t want to, Grandpa. You haven’t many left yourself.”'],
  ['thet', '“ယူပါ။ ချေးထားတယ်လို့ပဲ သဘောထား။ နောက်မှ နာရီဆိုင်မှာ ဝယ်ပြီး ပြန်ပေးပေါ့။”', '“Take it. Call it a loan. You can buy one at the watch stall later and give it back.”'],
], [{ my: 'ပြန်ဆပ်မယ် အဖိုး', en: 'I’ll pay you back, Grandpa', pick: () => { then(); return null; } }]);

/** When the other moods' money comes along into this life. */
export const brought = (kyat: number): T2 => [`အရင်ဘဝတွေက ငွေ ${Math.round(kyat).toLocaleString('en-US')} ကျပ် ပေါင်းပြီး ပါလာတယ်`, `The ${Math.round(kyat).toLocaleString('en-US')} Ks from your other lives came with you`];
