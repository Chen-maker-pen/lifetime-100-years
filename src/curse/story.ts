import type { TalkChoice, TalkLine } from '../open/people';
import type { T2 } from '../living/missions';
import { all, count, DOLLS, JARS, POUR, strawDone, waysDone, type CurseState, type Ending, type Gift, type Step } from './rules';

// The words of "The Cursed Village" (ကျိန်စာသင့်ရွာ), Burmese first, then English.
//
// Thirty years ago a fever took eleven people in Thazin. The village blamed
// its healer, Mya Hmaing, called her a witch and burned her house at night.
// She has come back. By day the people live as if nothing had happened, which
// is how they have lived for thirty years; by night they are what they were
// that night. It came through the well at the full-moon feast. The player had
// drunk only toddy, and slept it off on the river bank.

export interface Talker {
  s: CurseState;
  day: number;
  night: boolean;
  name(): string;
  keep(): void;
  go(step: Step): void;
  chime(): void;
  toast(t: T2, good?: boolean): void;
  /** The curse is broken, this way. */
  finish(e: Ending): void;
}

const YOU = 'ကိုယ်တိုင် · You';
const WITCH = 'စုန်းမကြီး · The witch';
const PHOE = 'ဦးဖိုးသာ · U Phoe Thar';
const THET = 'မသက်ထား · Ma Thet Htar';

type Part = [who: string, my: string, en: string];
/** Lines one after another, then the choices, or an end. */
export function tell(parts: Part[], end: TalkChoice[] | (() => void)): TalkLine {
  const [[who, my, en], ...rest] = parts;
  if (rest.length) return { who, my, en, choices: [{ my: 'ဆက်ရန်', en: 'Continue', pick: () => tell(rest, end) }] };
  return { who, my, en, choices: Array.isArray(end) ? end : [{ my: 'ကောင်းပြီ', en: 'All right', pick: () => { end(); return null; } }] };
}

export const GIFT: Record<Gift, T2> = {
  ash: ['ဆီမီးပြာ', 'lamp ash'],
  turmeric: ['နနွင်းတက်', 'turmeric root'],
  palm: ['ထန်းရည်', 'palm toddy'],
};

/** What the turned mutter: they are living that night over again. */
export const MUTTER: T2[] = [
  ['မီးရှို့… မီးရှို့လိုက်…', 'Burn it… burn it…'],
  ['စုန်းမ… စုန်းမ…', 'Witch… witch…'],
  ['ကလေး… ကလေးက အထဲမှာ…', 'The child… the child is inside…'],
  ['မပြောနဲ့… ဘယ်သူ့ကိုမှ မပြောနဲ့…', 'Don’t tell… don’t tell anyone…'],
  ['ငါ မလုပ်ဘူး… ငါ မလုပ်ဘူး…', 'It wasn’t me… it wasn’t me…'],
  ['ရေ… ရေတစ်ခွက်…', 'Water… a cup of water…'],
  ['ဆယ့်တစ်ယောက်… ဆယ့်တစ်ယောက်…', 'Eleven dead… eleven…'],
];

/** By day nobody remembers. */
export const GREET: T2[] = [
  ['ညက အိပ်လို့ ကောင်းလိုက်တာ။ မနက်ကျတော့ ခြေထောက်မှာ ရွှံ့တွေချည်းပဲ။', 'I slept so well. But my feet were all mud this morning.'],
  ['လက်ကောက်ဝတ်မှာ ပြာရာကြီး။ ဆေးလို့လည်း မရဘူး။ ဘာများပါလိမ့်။', 'There’s a mark like ash on my wrist. It won’t wash off. What could it be?'],
  ['မင်း မျက်နှာ ဖြူဖပ်ဖြူရော်နဲ့။ သရဲတွေ့ထားသလိုပဲ။ ဟားဟား။', 'You’re pale as paper. Anyone would think you’d seen a ghost. Ha!'],
  ['ညက ခွေးတွေ တစ်ကောင်မှ မဟောင်ဘူးနော်။ ထူးဆန်းတယ်။', 'Not one dog barked last night. Strange.'],
];

// ---------------------------------------------------------------------------
// The beginning

export const waking = (c: Talker) => tell([
  [YOU, '“အား… ခေါင်းကိုက်လိုက်တာ။ လပြည့်ပွဲညက ထန်းရည်တွေ သောက်လွန်သွားပြီ။ ကမ်းစပ်မှာပဲ အိပ်ပျော်သွားတာကိုး။”', '“Ugh… my head. Too much toddy at the full-moon feast. I must have fallen asleep right here on the river bank.”'],
  [YOU, '“တိတ်လိုက်တာ။ ပွဲက ဆူညံနေတာ… ပြီးတော့ အော်သံတွေ။ အိပ်မက်လား။”', '“It’s so quiet. The feast was loud… and then there was screaming. Did I dream that?”'],
  [YOU, '“လက်ဖက်ရည်ဆိုင်သွားပြီး ဒေါ်အေးကို မေးကြည့်ဦးမယ်။”', '“I’ll go to the tea stall and ask Daw Aye.”'],
], () => c.go('aye'));

function ayeTalk(c: Talker): TalkLine {
  const who = 'ဒေါ်အေး · Daw Aye';
  return tell([
    [who, '“ပွဲ? ဘာပွဲလဲ။ ညက ငါတို့အားလုံး စောစောအိပ်ကြတာလေ။”', '“Feast? What feast? We all went to bed early last night.”'],
    [YOU, 'သူ့လက်ကောက်ဝတ်မှာ မီးသွေးနဲ့ဆွဲထားသလို အမည်းကွင်းတစ်ကွင်း။ ဆိုင်မှာထိုင်နေသူတိုင်းမှာလည်း ရှိတယ်။ မင်းလက်မှာပဲ မရှိဘူး။', 'There is a black ring round her wrist, as if drawn in charcoal. Everyone at the stall has one. Everyone but you.'],
    [who, '“ဪ ဒါလား။ မသိပါဘူးအေ။ မနက်ကတည်းက ပါလာတာ။ ဦးဖိုးသာ မေးကြည့်ပါလား၊ သူက ရှေးဟောင်းတွေ သိတယ်။”', '“This? No idea. It was there when I woke. Ask U Phoe Thar, he knows the old things.”'],
  ], () => c.go('phoe'));
}

function phoeWarns(c: Talker): TalkLine {
  return tell([
    [PHOE, 'သူ မင်းရဲ့ လက်ကောက်ဝတ်ကို ကြည့်ပြီး မျက်နှာပျက်သွားတယ်။\n“မင်း… ညက ရေတွင်းက ရေ မသောက်ဘူးလား။”', 'He looks at your wrist and the colour leaves his face.\n“You… you didn’t drink from the well last night?”'],
    [YOU, '“ထန်းရည်ပဲ သောက်တာ။ ဘာဖြစ်လို့လဲ။”', '“Only toddy. Why?”'],
    [PHOE, '“ဘာမှ မဟုတ်ဘူး။ ဘာမှ မဟုတ်ဘူး။ …နားထောင်။ နေဝင်ရင် စေတီမှာ သွားနေ။ မီးကို မငြိမ်းစေနဲ့။ မင်းသိတဲ့လူ ခေါ်ရင်လည်း မထူးနဲ့။ ငါခေါ်ရင်တောင် မထူးနဲ့။”', '“Nothing. It’s nothing. …Listen. When the sun goes down, be at the pagoda. Keep the flames alive. If someone you know calls you, don’t answer. Not even if it’s me.”'],
    [PHOE, 'သူ့လက်တွေ တုန်နေတယ်။ မီးတုတ်တစ်ချောင်း ထိုးပေးပြီး ဆက်မပြောတော့ဘူး။', 'His hands are shaking. He pushes a torch into yours and will say no more.'],
  ], () => { c.s.torch = true; c.toast(['မီးတုတ် ရပြီ', 'You have a torch']); c.go('well'); });
}

export const drawWell = (c: Talker) => tell([
  [YOU, 'ရေပုံးကို ဆွဲတင်လိုက်တယ်။ ရေက မည်းပြီး ပြာနံ့ ထွက်နေတယ်။ ပုံးထဲမှာ ချည်နီတစ်မျှင်နဲ့ ပတ်ထားတဲ့ ဆံပင်တစ်ခွေ။', 'You haul up the bucket. The water is dark and smells of ash. In it lies a coil of hair wound with red thread.'],
  [YOU, '“ပွဲညက တစ်ရွာလုံး ဒီရေကို သောက်ခဲ့ကြတာ။ ငါကလွဲလို့။”', '“The whole village drank this at the feast. Everyone but me.”'],
  [YOU, 'ရေထဲက အသံတိုးတိုးတစ်ခု — “နေဝင်ရင် တွေ့မယ်…”', 'A small voice from down in the water: “When the sun sets…”'],
], () => c.go('dusk'));

/** The first nightfall, called over the roofs. */
export const FIRST_NIGHT: [string, string, string][] = [
  [WITCH, '“သုံးဆယ်နှစ်။ သုံးဆယ်နှစ်လုံးလုံး နင်တို့ အိပ်ပျော်ခဲ့ကြတယ်။”', '“Thirty years. For thirty years you have all slept soundly.”'],
  [WITCH, '“နေ့ဘက်မှာ မေ့ထားကြ။ ညဘက်မှာတော့ နင်တို့ တကယ့်ရုပ်ကို ပြကြစမ်း။”', '“By day, go on forgetting. By night, show what you really are.”'],
];
export const LAMPS_LIT: [string, string, string][] = [
  [WITCH, '“ဪ… မသောက်တဲ့တစ်ယောက် ကျန်သေးတာကိုး။ ပြေးစမ်း ကလေး။ ပြေးနိုင်သလောက် ပြေး။”', '“Ah… so one of you did not drink. Run, child. Run while you can.”'],
];

function phoeMorning(c: Talker): TalkLine {
  return tell([
    [PHOE, '“ညက? ငါ အိပ်နေတာပဲ…” သူ့လက်သည်းကြားက မြေကြီးတွေကို သူ့ဘာသာ မြင်သွားတယ်။', '“Last night? I was asleep…” Then he sees the dirt under his own nails.'],
    [PHOE, '“…ဒါဆို ပြန်ရောက်လာပြီပေါ့။ မြမှိုင်း… မဟုတ်ဘူး၊ နာမည် မခေါ်ရဘူး။ ဆေးဆရာမ တစ်ယောက်ပါ။”', '“…So she has come back. Mya… no, we don’t say the name. A healer. She was a healer.”'],
    [PHOE, '“ဖျားနာရောဂါနဲ့ ဆယ့်တစ်ယောက် သေတဲ့နှစ်က လူတွေက သူ့ကို စုန်းမလို့ စွပ်စွဲကြတယ်။ သူ ရွာက ထွက်သွားတယ်။ ဒါပဲ။”', '“The year the fever took eleven of us, people called her a witch. She left the village. That is all.”'],
    [YOU, 'သူ မင်းမျက်လုံးကို မကြည့်ဘူး။', 'He does not look you in the eye.'],
    [PHOE, '“သူ့အိမ်ဟောင်းက ရွာတောင်ဘက်အစွန်မှာ။ သွားချင်ရင် နေ့ခင်းသွား။”', '“What’s left of her house is at the south end of the village. If you must go, go by daylight.”'],
  ], () => c.go('hut'));
}

export const searchHut = (c: Talker) => tell([
  [YOU, 'မီးလောင်တိုင်တွေ။ “ထွက်သွားတယ်” ဆိုတဲ့အိမ်က အပြင်ကနေ တံခါးကန့်လန့်ထိုးပြီး မီးရှို့ခံထားရတာ။', 'Burnt posts. The house she “left” was barred from the outside, and set on fire.'],
  [YOU, 'ပြာအောက်မှာ ကလေးလက်ကောက် ငွေကွင်းသေးသေးတစ်ကွင်း။ ပြီးတော့ အနားတွေမီးစားထားတဲ့ ဆေးကျမ်းတစ်အုပ်။', 'Under the ash lies a child’s silver bangle, and a book of remedies with scorched edges.'],
  ['ဆေးကျမ်း · The book of remedies', '“ကျိန်စာဆိုတာ ကြိုးသုံးပင်နဲ့ ချည်ထားတာ။ ရေနဲ့ ချည်တယ်။ ကောက်ရိုးနဲ့ ချည်တယ်။ သွေးနဲ့ ချည်တယ်။ သုံးပင်လုံး ပြေမှ အမည်ကို ခေါ်လို့ရတယ်။”', '“A curse is tied with three cords: with water, with straw and with blood. Only when all three are loosed can it be called by its name.”'],
  ['ရေကြိုး · Water', '“ညစ်တဲ့ရေကို ကုရန် — မီး ချန်ထားခဲ့တာ အရင်။ မြေ ဝှက်ထားတာ ဒုတိယ။ ထန်း ငိုတဲ့မျက်ရည် နောက်ဆုံး။”', '“To heal fouled water: first what the fire leaves behind, second what the earth hides, and last the tears the palm tree weeps.”'],
  ['ကောက်ရိုးကြိုး · Straw', '“ကောက်ရိုးရုပ် ငါးရုပ်၊ ရွာကို ဝိုင်းထားတယ်။ နေ့ခင်း မမြင်ရ။ ညမှာ မျက်လုံးနီနဲ့ နိုးတယ်။ မီးနဲ့ပဲ ပြေတယ်။”', '“Five straw figures stand round the village. By day they cannot be seen; by night they wake with red eyes. Only fire undoes them.”'],
  ['သွေးကြိုး · Blood', 'ဒီစာမျက်နှာမှာ လက်ရေးတစ်ကြောင်းတည်း — “သမီးလေး သက်ထား၊ ခုနစ်နှစ်ပြည့်။”\n“ကလေး” အကြောင်း ဦးဖိုးသာ မပြောခဲ့ဘူး။ ညဘက်ကျရင် သူတို့ ဖုံးထားတာတွေ ထွက်လာတတ်တယ်။', 'On this page there is one handwritten line: “My little Thet Htar, seven today.”\nU Phoe Thar never mentioned a child. But at night they say what they hide by day.'],
], () => { c.s.nights = Math.max(1, c.s.nights); c.toast(['ဆေးကျမ်းနဲ့ ငွေလက်ကောက် ရပြီ', 'You have the book and the bangle']); c.go('ways'); });

// ---------------------------------------------------------------------------
// Blood

/** The elder, thrown down at night, says what he has never said. */
export const listen = (c: Talker) => tell([
  [PHOE, '“…တံခါးကို… ငါ… ငါ ကန့်လန့်ထိုးခဲ့တာ…”', '“…The door… it was me… I barred the door…”'],
  [PHOE, '“…ပြီးမှ ပြန်ဝင်တယ်… ကလေးကိုပဲ မိတယ်… မိခင်ကို မမိလိုက်ဘူး…”', '“…Then I went back in… I reached the child… I never reached her mother…”'],
  [PHOE, '“…မန္တလေး… ဘုန်းကြီးကျောင်း… အခု ဦးပိန်တံတားမှာ… ဘယ်သူ့ကိုမှ မပြောရဲဘူး… သုံးဆယ်နှစ်…”', '“…Mandalay… the monastery… she is at U Bein Bridge now… I never dared tell a soul… thirty years…”'],
], () => { c.s.blood = 'daughter'; c.s.follow = 'blood'; c.chime(); c.keep(); });

/** The next day, faced with what he said. */
function phoeFaced(c: Talker): TalkLine {
  const no = (my: string, en: string) => () => tell([[PHOE, my, en]], () => {});
  const known = c.s.blood !== 'daughter';
  return tell([
    [YOU, '“ခင်ဗျား တံခါးကို ကန့်လန့်ထိုးခဲ့တယ်။ ကလေးကို ခင်ဗျား ကယ်ခဲ့တယ်။”', '“You barred the door. And you carried the child out.”'],
    [PHOE, 'သူ အကြာကြီး တိတ်နေတယ်။ “…မင်း ဘယ်လိုသိလဲ။”', 'He is silent for a long time. “…How do you know that?”'],
  ], [
    { my: '“ခင်ဗျားက လူသတ်သမားပဲ။”', en: '“You are a murderer.”', pick: no('“ဟုတ်တယ်။ ဒါကြောင့် ဘယ်တော့မှ မပြောနိုင်တာ။” သူ မျက်နှာလွှဲသွားတယ်။', '“Yes. That is why I can never say it.” He turns away.') },
    { my: '“မပြောရင် တစ်ရွာလုံး သေမယ်။”', en: '“If you stay silent, the whole village dies.”', pick: no('“ပြောလည်း သေမှာပဲ။ ငါ့ကို လွှတ်ထားပါ။”', '“Speak or not, we die. Leave me be.”') },
    { my: '“သက်ထား အသက်ရှင်နေတယ်။ သူ့အမေအကြောင်း သိချင်နေတယ်။”', en: '“Thet Htar is alive. She wants to know about her mother.”', disabled: !known, note: known ? undefined : 'သူ့ကို အရင်တွေ့ရမယ် · you must meet her first', pick: () => tell([
      [PHOE, 'သူ့မျက်ရည်တွေ မုတ်ဆိတ်ဖြူပေါ် ကျလာတယ်။\n“…ရှင်နေတယ်။ ကောင်းကောင်း ကြီးလာတယ်လား။”', 'Tears run down into his white beard.\n“…Alive. And did she grow up well?”'],
      [PHOE, '“သုံးဆယ်နှစ် ငါ ထမ်းလာတာ လုံလောက်ပြီ။ အဲဒီည ရှိခဲ့တဲ့လူတိုင်းကို ငါ ပြောမယ်။ သူ့အိမ်ဟောင်းရှေ့မှာ ငါတို့ ဒူးထောက်မယ်။”', '“Thirty years is long enough to carry it. I will tell everyone who was there that night. We will kneel in front of her house.”'],
    ], () => { c.s.truth = true; c.toast(['ရွာက အမှန်ကို ဝန်ခံတော့မယ်', 'The village will own the truth']); c.chime(); c.keep(); }) },
    { my: 'ဘာမှ မပြောတော့ဘူး', en: 'Say nothing more', pick: () => null },
  ]);
}

export function daughter(c: Talker): TalkLine {
  const { s } = c;
  const bye = { my: 'သွားတော့မယ်။', en: 'Goodbye.', pick: () => null };
  if (s.end) return tell([[THET, '“အမေ့ကို အိပ်မက်မက်တယ်။ ဒီတစ်ခါ သူ ပြုံးနေတယ်။”', '“I dreamed of my mother. This time she was smiling.”']], () => {});
  if (s.blood === 'listen') return tell([[THET, '“တံတားပေါ် လေတိုက်တာ ကောင်းတယ်နော်။ ရှင် ဘယ်ကလဲ… သဇင်? အဲဒီနာမည် ကြားရင် ကျွန်မ ချမ်းစိမ့်သွားတယ်။ ဘာလို့မှန်း မသိဘူး။”', '“A good wind on the bridge, isn’t it? Where are you from… Thazin? That name always makes me shiver. I never knew why.”']], () => {});
  if (s.blood === 'daughter') {
    if (c.day < s.hurt) return tell([[THET, '“ဒီနေ့တော့ မပြောချင်တော့ဘူး။ ကျေးဇူးပြုပြီး သွားပါ။”', '“I don’t want to talk any more today. Please go.”']], () => {});
    const wrong = (my: string, en: string) => () => { s.hurt = c.day + 1; c.keep(); return tell([[THET, my, en]], () => {}); };
    return tell([[THET, '“တစ်ခုခု ပြောချင်နေတဲ့ မျက်နှာပဲ။ ပြောပါ။”', '“You have the face of someone with something to say. Say it.”']], [
      { my: '“မင်းအမေက စုန်းမကြီးပဲ။”', en: '“Your mother is a witch.”', pick: wrong('သူ့မျက်နှာ တင်းသွားတယ်။ “ကျွန်မမှာ အမေ မရှိဘူး။ သွားပါတော့။”', 'Her face closes. “I have no mother. Go away.”') },
      { my: 'ငွေလက်ကောက်လေးကို ထုတ်ပြတယ်', en: 'Hold out the little silver bangle', pick: () => tell([
        [THET, 'သူ့အင်္ကျီလက်ကို လှန်လိုက်တယ်။ မီးလောင်ဒဏ်ရာဟောင်းရဲ့ဘေးမှာ တစ်ပုံစံတည်း လက်ကောက်တစ်ကွင်း။', 'She turns back her sleeve. Beside an old burn is another bangle, its twin.'],
        [THET, '“ဘုန်းကြီးကျောင်းရှေ့မှာ ကျွန်မကို ထားခဲ့တဲ့လူက ငိုနေတာပဲ မှတ်မိတယ်။ အမေ့သီချင်းတစ်ပိုဒ်ရယ်၊ မီးရောင်ရယ်။”', '“I remember that the man who left me at the monastery was crying. That, and one song of my mother’s, and firelight.”'],
        [THET, '“ကမ်းနားဈေးမှာ ‘သဇင်ရေမန္တန်’ ဆိုပြီး ရေအိုးကြီး သုံးလုံး ရောင်းနေတယ်။ သောက်တဲ့လူတိုင်း ညဘက် တစ်မျိုးဖြစ်ကုန်ပြီ။ အမေ့လက်ရာပဲ။ မန္တလေးပါ ကျတော့မယ်။”', '“They are selling three great jars of ‘Thazin blessed water’ at the riverside market. Everyone who drinks it changes at night. That is her work. Mandalay will fall too.”'],
        [THET, '“နေ့ခင်းမှာ သာမန်ရေအိုးတွေပဲ။ ညကျမှ အာဏာတံဆိပ် ပေါ်တယ်။ အဲဒီအချိန် ခွဲပေးပါ။ ပြီးရင် ကျွန်မ မကြောက်တော့ဘူး။”', '“By day they are just jars. Her seal only shows at night. Break them then. After that I will not be afraid any more.”'],
      ], () => { s.blood = 'jars'; s.follow = 'blood'; c.chime(); c.keep(); }) },
      { my: '“ပိုက်ဆံပေးမယ်။ သဇင်ကို လိုက်ခဲ့ပါ။”', en: '“I’ll pay you. Come to Thazin.”', pick: wrong('“ကျွန်မကို ဘာလို့ထင်နေတာလဲ။ နောက်နေ့မှ လာ။”', '“What do you take me for? Come back another day.”') },
      bye,
    ]);
  }
  if (s.blood === 'jars') return tell([[THET, `“ရေအိုး ${JARS} လုံးမှာ ${count(s.jars)} လုံး ကွဲပြီးပြီ။ ညကျမှ တံဆိပ်ပေါ်မယ်နော်။”`, `“${count(s.jars)} of the ${JARS} jars broken. Remember, the seal only shows at night.”`]], () => {});
  if (s.blood === 'return') return tell([
    [THET, '“မနေ့ညက မြို့က ပထမဆုံးအကြိမ် တိတ်ဆိတ်သွားတယ်။ ရှင်ပဲ မဟုတ်လား။”', '“Last night the town was quiet for the first time. That was you, wasn’t it?”'],
    [THET, '“အမေ့နာမည်က မြမှိုင်း။ လူတွေက မေ့ပစ်ဖို့ ကြိုးစားကြတဲ့ နာမည်။ သီချင်းကိုလည်း ကျွန်မ သင်ပေးမယ်။”', '“My mother’s name is Mya Hmaing. It is the name they tried to forget. And I will teach you her song.”'],
    [THET, '“လမင်းရေ ဆင်းခဲ့ပါ၊ သမီးလေး အိပ်ချင်ပြီ… မီးအိမ်လေး မငြိမ်းစေနဲ့၊ အမေ ပြန်လာမယ်…”', '“Come down, moon, my little girl is sleepy… keep the small lamp burning, Mother is coming home…”'],
  ], () => { s.blood = 'done'; c.toast(['သွေးကြိုး ပြေပြီ · အမည်မှန်နဲ့ သားချော့တေး ရပြီ', 'The cord of blood is loosed: you have her true name and her song']); c.chime(); ripe(c); c.keep(); });
  return tell([[THET, '“ညသန်းခေါင် သူ့အိမ်ဟောင်းမှာ စောင့်နေလိမ့်မယ်။ သူ့ကို… နာနာကျင်ကျင် မဖြစ်စေပါနဲ့။”', '“She will be waiting at her old house in the dead of night. Please… don’t hurt her more.”']], () => {});
}

/** With all three cords loosed, there is only the witch herself. */
export function ripe(c: Talker) { if (c.s.step === 'ways' && waysDone(c.s) === 3) c.go('midnight'); }

/** What else can be said to someone by day, by who they are. */
export function talk(c: Talker, id: string): TalkChoice[] {
  const { s } = c;
  const out: TalkChoice[] = [];
  const add = (my: string, en: string, pick: () => TalkLine | null) => out.push({ my, en, pick });
  if (id === 'aye' && s.step === 'aye') add('“ညက ပွဲမှာ ဘာဖြစ်သွားတာလဲ။”', '“What happened at the feast last night?”', () => ayeTalk(c));
  if (id === 'phoe') {
    if (s.step === 'phoe') add('လက်ကောက်ဝတ်က အမည်းကွင်းအကြောင်း မေးမယ်', 'Ask about the black rings', () => phoeWarns(c));
    if (s.step === 'morning') add('“ညက ခင်ဗျား ကျွန်တော့်ကို လိုက်တိုက်ခိုက်တယ်။”', '“Last night you came after me.”', () => phoeMorning(c));
    if (s.blood !== 'listen' && !s.truth && !s.end) add('တံခါးအကြောင်း မေးမယ်', 'Speak to him about the door', () => phoeFaced(c));
    if (s.truth && !s.end) add('“အဆင်သင့် ဖြစ်ပြီလား။”', '“Are you ready?”', () => tell([[PHOE, '“ညသန်းခေါင်မှာ ငါတို့ကိုယ် ငါတို့ မထိန်းနိုင်ဘူး။ ဒါပေမဲ့ မင်း သူ့အမည်ကို ခေါ်လိုက်ရင် ငါတို့ ကြားလိမ့်မယ်။”', '“At midnight we are not our own masters. But if you call her by her name, we will hear it.”']], () => {}));
  }
  if (s.step === 'ways' && !s.well) {
    if (id === 'nu' && !s.gifts.turmeric) add('“နနွင်းတက်လေး တစ်တက်လောက် ရမလား။”', '“Could I have a root of turmeric?”', () => tell([['ဒေါ်နု · Daw Nu', '“ယူသွား ယူသွား။ အိမ်နောက်ဖေးမှာ မြေထဲ အများကြီးပဲ။ ဖျားလို့လား။”', '“Take it, take it. The ground behind the house is full of it. Are you ill?”']], () => { s.gifts.turmeric = true; c.toast(['နနွင်းတက် ရပြီ', 'You have turmeric root']); c.chime(); c.keep(); }));
  }
  if (id === 'np1' && (s.step === 'ways' || s.step === 'midnight') && ((!s.well && !s.gifts.palm) || s.toddy < 3)) add('“ထန်းရည် နည်းနည်း ရမလား။”', '“Could I have some toddy?”', () => tell([['ဦးစံမောင် · U San Maung', '“မနက်ကမှ ချတာ။ ယူသွား။ ထန်းရည်သောက်ထားတဲ့လူကို နာနာဘာဝတွေ အနံ့မရဘူးလို့ ငါ့အဖေက ပြောဖူးတယ်။”', '“Tapped this morning. Take it. My father used to say spirits can’t smell a man who has toddy in him.”']], () => {
    if (!s.well) s.gifts.palm = true;
    s.toddy = 3;
    c.toast(['ထန်းရည် ရပြီ · C နဲ့ သောက်', 'You have toddy. Press C to drink a cup']);
    c.chime();
    c.keep();
  }));
  return out;
}

export function greeting(c: Talker, id: string): T2 | null {
  if (c.s.end) return ['ညက အိပ်မက်မမက်ဘဲ အိပ်ပျော်သွားတယ်။ ကျေးဇူးတင်တယ်။', 'I slept without a single dream. Thank you.'];
  if (c.s.step === 'wake' || c.s.step === 'aye') return null;
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return GREET[(h + c.day) % GREET.length];
}

// ---------------------------------------------------------------------------
// Midnight

export const facingHer = (then: () => void) => tell([
  [WITCH, 'ပြာတွေထဲက မတ်တတ်ရပ်လာတယ်။ “ငါ့အိမ်ကို လာပြန်ပြီ။ မီးတုတ်နဲ့ပဲ။ သူတို့လိုပဲ။”', 'She rises out of the ash. “Here you come to my house. With fire in your hand. Just like them.”'],
  [YOU, '“မီးရှို့ဖို့ မဟုတ်ဘူး။ မီးထွန်းဖို့။”', '“Not to burn it. To light the way.”'],
  [WITCH, '“ဒါဆို ထွန်းစမ်း။ မီးဖိုသုံးဖို တစ်ပြိုင်တည်း လင်းအောင် ထွန်းနိုင်ရင် ငါ နားထောင်မယ်။ …ထကြ! နင်တို့ရဲ့ ညပဲ!”', '“Then light it. If you can keep three hearths burning together, I will listen. …Rise! This is your night!”'],
], then);

export function judgement(c: Talker): TalkLine {
  const { s } = c;
  return tell([
    [WITCH, 'မီးဖိုသုံးဖို လင်းလာတယ်။ ရွာသားတွေ ရပ်သွားတယ်။ စုန်းမကြီးရဲ့ မျက်နှာမှာ မီးလောင်ဒဏ်ရာတွေကို ပထမဆုံးအကြိမ် မြင်ရတယ်။', 'The three hearths burn. The villagers stop where they stand. For the first time you see the burns on her face.'],
    [YOU, '“မြမှိုင်း။”', '“Mya Hmaing.”'],
    [WITCH, '“…သုံးဆယ်နှစ် ဘယ်သူမှ မခေါ်တဲ့ နာမည်။ ပြော။ ဘာလိုချင်လဲ။”', '“…No one has called that name in thirty years. Speak. What do you want?”'],
  ], [
    { my: 'ရွာကို အမှန်အတိုင်း ဝန်ခံခိုင်းမယ်', en: 'Let the village speak the truth', disabled: !s.truth, note: s.truth ? undefined : 'ဦးဖိုးသာ မဝန်ခံသေးဘူး · U Phoe Thar has not agreed to speak', pick: () => tell([
      [PHOE, 'သူ ရှေ့ထွက်ပြီး ဒူးထောက်တယ်။ “တံခါးကို ငါ ကန့်လန့်ထိုးခဲ့တယ်။ ငါ့နာမည် ဖိုးသာ။”', 'He comes forward and kneels. “I barred the door. My name is Phoe Thar.”'],
      ['ရွာသူရွာသားများ · The villagers', 'တစ်ယောက်ပြီးတစ်ယောက် ဒူးထောက်ကြတယ်။ “ငါ မီးတုတ် ကိုင်ခဲ့တယ်။” “ငါ ရပ်ကြည့်နေခဲ့တယ်။” “ငါ ဘာမှ မပြောခဲ့ဘူး။”', 'One after another they kneel. “I held a torch.” “I stood and watched.” “I said nothing.”'],
      ['မသက်ထား · Ma Thet Htar', 'အမှောင်ထဲက သီချင်းသံ။ “လမင်းရေ ဆင်းခဲ့ပါ…” သူ လိုက်လာခဲ့တယ်။', 'A song out of the dark: “Come down, moon…” She has followed you after all.'],
      ['မြမှိုင်း · Mya Hmaing', '“သမီးလေး… ကြီးလာလိုက်တာ။ …ငါ လိုချင်တာ ဒါပဲ။ လက်စားချေတာ မဟုတ်ဘူး။ ငါ့နာမည်ပဲ။”', '“My little girl… how you’ve grown. …This was all I wanted. Not revenge. Only my name.”'],
    ], () => c.finish('truth')) },
    { my: 'သားချော့တေးကို ဆိုပြီး လက်ကောက်ကို ပေးမယ်', en: 'Sing her song and give her the bangle', pick: () => tell([
      [YOU, '“လမင်းရေ ဆင်းခဲ့ပါ၊ သမီးလေး အိပ်ချင်ပြီ…”', '“Come down, moon, my little girl is sleepy…”'],
      ['မြမှိုင်း · Mya Hmaing', '“…သူ မသေဘူးလား။ သုံးဆယ်နှစ်လုံး ငါ… သူ့အတွက်…” လက်ကောက်ကို ရင်ဘတ်မှာ အပ်ထားတယ်။', '“…She didn’t die? For thirty years I… it was for her…” She holds the bangle to her breast.'],
      ['မြမှိုင်း · Mya Hmaing', '“သူတို့ကို မပြောနဲ့။ မေ့ပါစေတော့။ ငါလည်း မေ့ချင်ပြီ။”', '“Don’t tell them. Let them forget. I should like to forget too.”'],
    ], () => c.finish('mercy')) },
    { my: 'ချည်နီနဲ့ သူ့ကို ချည်နှောင်မယ်', en: 'Bind her with the red thread', pick: () => tell([
      [WITCH, 'ချည်နီက မီးလို လောင်တယ်။ “နင်လည်း သူတို့လိုပဲ…”', 'The red thread burns like fire. “You are the same as them after all…”'],
      [YOU, 'တိတ်ဆိတ်သွားတယ်။ ဒါပေမဲ့ ရေတွင်းထဲက ရယ်သံသဲ့သဲ့ကို ကြားလိုက်သလိုပဲ။', 'Silence. But you could swear there is a faint laugh from down the well.'],
    ], () => c.finish('bind')) },
    { my: '“သူတို့ကို လွှတ်။ ကျိန်စာကို ငါ ယူမယ်။”', en: '“Let them go. I will carry the curse.”', pick: () => tell([
      [WITCH, '“…နင့်အပြစ် မဟုတ်ဘဲနဲ့လား။”', '“…Though it was never your doing?”'],
      [YOU, 'လက်ကောက်ဝတ်မှာ အမည်းကွင်းတစ်ကွင်း ပေါ်လာတယ်။ ရွာသားတွေရဲ့ လက်တွေက ကွင်းတွေ ပျောက်သွားတယ်။', 'A black ring appears on your wrist. The rings on theirs fade away.'],
    ], () => c.finish('take')) },
  ]);
}

export const ENDINGS: Record<Ending, { title: T2; text: T2 }> = {
  truth: { title: ['အမှန်တရားရဲ့ အာရုဏ်', 'The dawn of the truth'], text: ['ရွာက သူ့နာမည်ကို ပြန်ခေါ်တယ်။ အိမ်ဟောင်းနေရာမှာ ဆေးခန်းလေးတစ်ခု ဆောက်ပြီး “မြမှိုင်း” လို့ အမည်ပေးကြတယ်။ ညတွေ ပြန်အေးချမ်းသွားပြီ။', 'The village says her name again. Where her house stood they build a small clinic and call it Mya Hmaing. The nights are only nights.'] },
  mercy: { title: ['တိတ်ဆိတ်တဲ့ ခွင့်လွှတ်ခြင်း', 'A quiet mercy'], text: ['သူ ငြိမ်းချမ်းစွာ ထွက်သွားတယ်။ ရွာကတော့ ဘာဖြစ်ခဲ့မှန်း ဘယ်တော့မှ မသိတော့ဘူး။ မင်းတစ်ယောက်ပဲ သိတယ်။', 'She goes in peace. The village will never know what happened. Only you will.'] },
  bind: { title: ['ချည်နီ', 'The red thread'], text: ['ရွာနဲ့ မြို့ လွတ်သွားပြီ။ ဒါပေမဲ့ လပြည့်ညတိုင်း ရေတွင်းက ချည်နီ တစ်ရစ်စီ ပြေနေတယ်။', 'Village and town are free. But every full moon, one more turn of the red thread comes loose in the well.'] },
  take: { title: ['တစ်ယောက်တည်းရဲ့ ည', 'One alone in the night'], text: ['အားလုံး လွတ်မြောက်သွားတယ်။ နေဝင်တိုင်း မင်း ကမ်းစပ်ကို ဆင်းသွားတယ်။ ထန်းရည်အိုးနဲ့ တစ်ယောက်တည်း။', 'Everyone is free. Each sunset you walk down to the river bank alone, with a pot of toddy.'] },
};

// ---------------------------------------------------------------------------
// What to do next, in one line

export function goal(s: CurseState, night: boolean): T2 {
  if (s.end) return ['ရွာက လွတ်မြောက်ပြီ။ လွတ်လွတ်လပ်လပ် နေပါ။', 'The village is free. Go where you like.'];
  switch (s.step) {
    case 'wake': return ['ကမ်းစပ်မှာ နိုးလာတယ်', 'You wake on the river bank'];
    case 'aye': return night ? AWAIT : ['လက်ဖက်ရည်ဆိုင်က ဒေါ်အေးကို မေးပါ', 'Ask Daw Aye at the tea stall'];
    case 'phoe': return night ? AWAIT : ['အမည်းကွင်းအကြောင်း ဦးဖိုးသာကို မေးပါ', 'Ask U Phoe Thar about the black rings'];
    case 'well': return ['ရေတွင်းက ရေကို ကြည့်ပါ', 'Look at the water in the well'];
    case 'dusk': return ['နေမဝင်ခင် စေတီကို သွားပါ', 'Be at the pagoda before the sun sets'];
    case 'lamps': return [`စေတီပတ်လည် ဆီမီးတွေ ထွန်းပါ · ${count(s.lamps)}/4`, `Light the lamps round the pagoda · ${count(s.lamps)}/4`];
    case 'morning': return night ? ['မိုးလင်းအထိ အသက်ရှင်အောင် နေပါ (မီးဝိုင်းထဲ သူတို့ မဝင်နိုင်)', 'Stay alive until dawn. They cannot enter the ring of lamps'] : ['ညကအကြောင်း ဦးဖိုးသာကို ပြောပါ', 'Tell U Phoe Thar about last night'];
    case 'hut': return ['ရွာတောင်ဘက်အစွန်က မီးလောင်အိမ်ကို ရှာပါ', 'Search the burnt house at the south end'];
    case 'midnight': return night ? ['မီးလောင်အိမ်မှာ စုန်းမကြီးနဲ့ ရင်ဆိုင်ပါ (၂၁:၀၀–၀၄:၀၀)', 'Face the witch at the burnt house (21:00–04:00)'] : ['ကြိုးသုံးပင်လုံး ပြေပြီ။ ညကျရင် မီးလောင်အိမ်ကို သွားပါ', 'All three cords are loosed. Go to the burnt house after dark'];
    case 'ways': return way(s, night);
    default: return ['', ''];
  }
}
const AWAIT: T2 = ['စေတီမှာ ဆီမီးတွေ ထွန်းပြီး မိုးလင်းအောင် စောင့်ပါ', 'Light the lamps at the pagoda and wait for daylight'];

function way(s: CurseState, night: boolean): T2 {
  if (s.follow === 'water' && !s.well) {
    const need = POUR.filter((g) => !s.gifts[g] && !s.poured.includes(g));
    if (need.length) return [`ရေတွင်းအတွက် ရှာပါ — ${need.map((g) => GIFT[g][0]).join('၊ ')}`, `For the well, find: ${need.map((g) => GIFT[g][1]).join(', ')}`];
    return ['ရေတွင်းထဲ အစဉ်အတိုင်း ထည့်ပါ (J နဲ့ ကျမ်းကို ပြန်ဖတ်)', 'Put them into the well in the right order (J to read the book again)'];
  }
  if (s.follow === 'straw' && !strawDone(s)) return night ? [`မျက်လုံးနီနဲ့ ကောက်ရိုးရုပ်တွေကို မီးရှို့ပါ · ${count(s.dolls)}/${DOLLS}`, `Burn the red-eyed straw figures · ${count(s.dolls)}/${DOLLS}`] : [`ကောက်ရိုးရုပ်တွေက ညမှ ပေါ်တယ် · ${count(s.dolls)}/${DOLLS}`, `The straw figures only show at night · ${count(s.dolls)}/${DOLLS}`];
  switch (s.blood) {
    case 'listen': return night ? ['zombie ဖြစ်နေတဲ့ ဦးဖိုးသာကို ရိုက်လှဲပြီး သူပြောတာ နားထောင်ပါ', 'Knock down U Phoe Thar while he is turned, and listen to him'] : ['ညကျမှ ဦးဖိုးသာ အမှန်ပြောလိမ့်မယ်', 'U Phoe Thar will only say it at night'];
    case 'daughter': return ['မန္တလေး ဦးပိန်တံတားမှာ မသက်ထားကို ရှာပါ (နေ့ခင်း)', 'Find Ma Thet Htar at U Bein Bridge in Mandalay, by day'];
    case 'jars': return [`ညဘက် ကမ်းနားဈေးက ရေအိုးတွေကို ခွဲပါ · ${count(s.jars)}/${JARS}`, `Break the jars at Mandalay’s riverside market, at night · ${count(s.jars)}/${JARS}`];
    case 'return': return ['မသက်ထားဆီ ပြန်သွားပါ (နေ့ခင်း)', 'Go back to Ma Thet Htar, by day'];
    default: return ['ကျန်တဲ့ကြိုးကို ရွေးပါ (J)', 'Choose one of the cords that are left (J)'];
  }
}

export const waysText = (s: CurseState): { id: 'water' | 'straw' | 'blood'; title: T2; text: T2; done: boolean }[] => [
  { id: 'blood', title: ['သွေးကြိုး', 'The cord of blood'], text: way({ ...s, follow: 'blood' }, true), done: s.blood === 'done' },
  { id: 'straw', title: ['ကောက်ရိုးကြိုး', 'The cord of straw'], text: [`ရုပ် ${count(s.dolls)}/${DOLLS} · ပြေရင် သူတို့ မင်းကို သိပ်မကြားတော့ဘူး`, `${count(s.dolls)} of ${DOLLS} burned. Once loosed, they no longer hear you so well`], done: all(s.dolls, DOLLS) },
  { id: 'water', title: ['ရေကြိုး', 'The cord of water'], text: ['မီး ချန်ထားခဲ့တာ အရင်၊ မြေ ဝှက်ထားတာ ဒုတိယ၊ ထန်း ငိုတဲ့မျက်ရည် နောက်ဆုံး · ပြေရင် သူတို့ နှေးသွားမယ်', 'First what the fire leaves, then what the earth hides, last the tears of the palm. Once loosed, they grow slower and fewer'], done: s.well },
];
