import type { TalkChoice, TalkLine } from '../open/people';
import type { T2 } from '../living/missions';
import { ARMED, BAMBOO, BLADE, chapterOf, count, DOLLS, have, JARS, type CurseState, type Ending, type Find, type Item, type Omen, type Role, type Step } from './rules';

// The words of "The Cursed Village" (ကျိန်စာသင့်ရွာ), Burmese first, then English.
//
// Thirty years ago a fever took eleven people in Thazin. The village blamed
// its healer, Mya Hmaing, called her a witch and burned her house at night.
// She has come back. By day the people live as if nothing had happened, which
// is how they have lived for thirty years; by night they are what they were
// that night. It came through the well at the full-moon feast. The player had
// drunk only toddy, and slept it off on the river bank.
//
// Five chapters: the first night; arming oneself by day; freeing the Sayadaw
// who went to reason with her; giving everyone back to themselves, one by
// one; and the whole village standing up to her together.

export interface Talker {
  s: CurseState;
  day: number;
  night: boolean;
  name(): string;
  keep(): void;
  go(step: Step): void;
  chime(): void;
  toast(t: T2, good?: boolean): void;
  gain(f: Find): void;
  take(i: Item): void;
  /** Asks this much of the purse. False when it is not there. */
  pay(n: number, what: T2): boolean;
  /** Ko Kyaw's shooting lesson. */
  lesson(): void;
  /** How many of a place are themselves again, and how many live there. */
  tally(place: 'thazin' | 'mandalay'): [number, number];
  /** The smith works on the player's weapon. False when there is not iron enough. */
  forge(): boolean;
  /** The curse is broken, this way. */
  finish(e: Ending): void;
}

const YOU = 'ကိုယ်တိုင် · You';
const WITCH = 'စုန်းမကြီး · The witch';
const PHOE = 'ဦးဖိုးသာ · U Phoe Thar';
const THET = 'မသက်ထား · Ma Thet Htar';
const MONK = 'ဆရာတော် ဦးဝိမလ · Sayadaw U Vimala';

type Part = [who: string, my: string, en: string];
/** Lines one after another, then the choices, or an end. */
export function tell(parts: Part[], end: TalkChoice[] | (() => void)): TalkLine {
  const [[who, my, en], ...rest] = parts;
  // without speech marks it is what is seen, not what they say
  const voice = my.includes('“') ? undefined : null;
  if (rest.length) return { who, my, en, voice, choices: [{ my: 'ဆက်ရန်', en: 'Continue', pick: () => tell(rest, end) }] };
  return { who, my, en, voice, choices: Array.isArray(end) ? end : [{ my: 'ကောင်းပြီ', en: 'All right', pick: () => { end(); return null; } }] };
}

export const CHAPTERS: T2[] = [
  ['ပထမဆုံးည', 'The first night'],
  ['လက်နက်နဲ့ အကာအကွယ်', 'Weapons and armour'],
  ['ဆရာတော်ကို ကယ်', 'Free the Sayadaw'],
  ['တစ်ယောက်ချင်း ပြန်ခေါ်', 'Bring them back, one by one'],
  ['တစ်ရွာလုံး တစ်စိတ်တည်း', 'The whole village together'],
];

export const FIND: Record<Find, { name: T2; use: T2; how: T2 }> = {
  staff: { name: ['သစ်မာတုတ်', 'Ironwood staff'], use: ['ပိုရှည်၊ ပိုပြင်း၊ လဲသွားရင် ပိုကြာကြာ လဲနေမယ်', 'Longer, harder, and they stay down longer'], how: ['အနောက်ဘက်ကမ်းစပ် လမ်းဆုံးမှာ လှေသမားတွေ ထားခဲ့တယ်။ နေ့ခင်း ရှာပါ', 'Boatmen left one at the end of the west lane, by the river. Search by day'] },
  sling: { name: ['လေးခွ', 'Slingshot'], use: ['R · အဝေးက ပစ်လှဲ', 'R: knocks one down from afar'], how: ['ကိုကျော်ဆီ သွားသင်ပါ (နေ့ခင်း)', 'Have Ko Kyaw teach you, by day'] },
  net: { name: ['ပိုက်ကွန်', 'Fishing net'], use: ['Q · အရှေ့က အုပ်လိုက် ဖမ်း', 'Q: pins everyone in front of you'], how: ['ရွာဟောင်းနား မြစ်ကမ်းမှာ လှန်းထားတယ်။ နေ့ခင်း ရှာပါ', 'Hung out to dry on the bank by the old village. Search by day'] },
  armour: { name: ['ဝါးချပ်ဝတ်', 'Bamboo armour'], use: ['ညတိုင်း ပထမဆုံး အဖမ်းခံရတာကို ကာပေး', 'Turns aside the first grab of every night'], how: ['ဝါး ၃ စည်း ခုတ်ပြီး ကိုထွန်းလင်းဆီ ယူသွားပါ', 'Cut three bundles of bamboo and take them to Ko Tun Lin'] },
  sandals: { name: ['သားရေဖိနပ်', 'Leather sandals'], use: ['ပိုမြန်၊ ပြေးရင် အမောသက်သာ', 'You move faster and tire less'], how: ['ဒေါ်နုဆီက ဝယ်ပါ · 1,500 ကျပ်', 'Buy a pair from Daw Nu, 1,500 kyat'] },
  wind: { name: ['လေစွမ်းအား', 'The power of breath'], use: ['အသက်ရှူ နှစ်ဆနီးပါး ပြန်မြန်', 'Your breath comes back almost twice as fast'], how: ['စေတီမှာ နေ့ခင်း တရားထိုင်ပါ', 'Sit in meditation at the pagoda, by day'] },
  flare: { name: ['မီးစွမ်းအား', 'The power of fire'], use: ['X · ပတ်ဝန်းကျင်က အားလုံးကို တွန်းလှဲ', 'X: a burst of flame throws down everyone near'], how: [`ညဘက် မျက်လုံးနီနဲ့ ကောက်ရိုးရုပ် ${DOLLS} ရုပ်ကို မီးရှို့ပါ`, `By night, burn the ${DOLLS} red-eyed straw figures`] },
};

export const ITEM: Record<Item, { name: T2; how: T2 }> = {
  turmeric: { name: ['နနွင်းတက်', 'Turmeric root'], how: ['ဒေါ်နုဆီက တောင်းပါ (နေ့ခင်း)', 'Ask Daw Nu, by day'] },
  thread: { name: ['ပရိတ်ချည်ဖြူ', 'Blessed white thread'], how: ['ဒေါ်အေးဆီက တောင်းပါ (နေ့ခင်း)', 'Ask Daw Aye, by day'] },
  lotus: { name: ['ကြာဖြူ', 'White lotus'], how: ['မန္တလေး ဦးပိန်တံတားက မသက်ထားဆီမှာ (နေ့ခင်း)', 'With Ma Thet Htar at U Bein Bridge in Mandalay, by day'] },
  beads: { name: ['ဆရာတော်ရဲ့ ပုတီး', 'The Sayadaw’s prayer beads'], how: ['ညဘက် ဦးဖိုးသာ ဆုပ်ကိုင်ထားတယ်။ ရိုက်လှဲပြီး ယူပါ', 'U Phoe Thar clutches them at night. Knock him down and take them'] },
};

/** What tonight will bring, said by day so it can be prepared for. */
export const OMEN: Record<Omen['id'], { name: T2; how: T2 }> = {
  first: { name: ['ပထမဆုံး တိုက်ပွဲ', 'The first assault'], how: ['လူနည်းနည်းပဲ တစ်ဖက်တည်းက လာမယ်', 'Only a few, and all from one side'] },
  runners: { name: ['အမြန်ပြေးတဲ့ည', 'The night of runners'], how: ['အပေါက်တွေကို အရင်ဝင်မယ် · ထောင်ချောက်တွေ ဆင်ထားပါ', 'Fast ones make for the ways in. Lay snares there'] },
  wind: { name: ['လေပြင်းတဲ့ည', 'The night of wind'], how: ['မီးတိုင်တွေ ခဏပဲ လောင်မယ် · ခြံစည်းရိုးကို အားကိုးပါ', 'Fires will not burn long. Trust to your fences'] },
  giants: { name: ['ကိုယ်လုံးကြီးတွေရဲ့ည', 'The night of giants'], how: ['ခြံစည်းရိုးကို နှစ်ဆ ဖျက်မယ် · မီးတိုင်နဲ့ သံစည်းခြံ သုံးပါ', 'They break fences twice as fast. Use fire, and bind the fences with iron'] },
  mist: { name: ['မြူဆိုင်းတဲ့ည', 'The night of mist'], how: ['ဝေးဝေးက မမြင်ရဘူး · ဘက်ပေါင်းစုံကို ကာထားပါ', 'You will not see them coming. Guard every side'] },
  around: { name: ['ဝိုင်းရံတဲ့ည', 'The night they come from everywhere'], how: ['လေးဘက်လုံးက တစ်ပြိုင်နက် လာမယ်', 'All four sides at once'] },
};

/** What each of those who stand with the player can do. */
export const HELP: Record<Role, T2> = {
  fighter: ['ညဘက် ဘေးကနေ အတူတိုက်မယ်', 'fights beside you at night'],
  smith: ['ညဘက် တူကြီးနဲ့ တိုက်မယ် · နေ့ဘက် သံနဲ့ လက်နက် မြှင့်ပေးမယ်', 'fights with a hammer at night, and by day makes your weapon stronger with iron'],
  sling: ['လေးခွနဲ့ အဝေးက ပစ်ပေးမယ်', 'shoots from a distance with a slingshot'],
  healer: ['မီးဝိုင်းနားမှာ အမောဖြေပေးမယ် · တစ်ညတစ်ခါ မင်းကို ကယ်မယ်', 'gives your breath back near the lamps, and once a night pulls you free'],
  builder: ['ခြံစည်းရိုး ပျက်ရင် ညတွင်းချင်း ပြင်ပေးမယ်', 'mends the fences while the fight goes on'],
};
export const JOINED: T2[] = [
  ['ငါ မှတ်မိပြီ။ မင်း တစ်ညလုံး ဒီမီးကို ကာထားခဲ့တာ။ ငါလည်း ကူမယ်။', 'I remember now. You kept this light all night. Let me help.'],
];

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

/** Those who have been given back remember all of it. */
export const KNOWS: T2[] = [
  ['အကုန် မှတ်မိတယ်။ မင်း ငါ့ကို မစွန့်ပစ်ခဲ့ဘူး။', 'I remember all of it. You didn’t give up on me.'],
  ['ညဘက် အပြင်ထွက်ရဲပြီ။ မင်း လိုရင် ခေါ်လိုက်။', 'I dare go out at night again. Call me when you need me.'],
  ['သူမဆီ သွားမယ့်ည ငါလည်း လိုက်မယ်။', 'The night you go to face her, I’m coming too.'],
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
    [PHOE, '“ဒီည ပြန်ဖြစ်ဦးမှာပဲ။ မီးတုတ်တစ်ချောင်းနဲ့ မလောက်ဘူး။ နေ့ခင်းမှာ ငါတို့ လူကောင်းတွေ။ လက်နက်ရှာ၊ အကာအကွယ်ရှာ။ ရွာထဲကလူတွေ ကူပေးလိမ့်မယ်။”', '“It will happen again tonight, and a torch is not enough. By day we are ourselves. Find weapons, find something to protect you. People here will help.”'],
    [PHOE, '“စေတီပတ်လည်မှာ ခြံစည်းရိုး ကာထား။ ဝါးက အရှေ့တန်း လမ်းဆုံးတွေမှာ ရှိတယ်။ ညကျရင် မောင်းကို ထုလိုက်၊ သူတို့ မီးဆီ လာလိမ့်မယ်။ မိုးလင်းအထိ မီးကို ကာနိုင်ရင် တစ်ယောက်ယောက် နိုးလာလိမ့်မယ်။”', '“And put a stockade round the pagoda. There is bamboo where the lanes end, on the east side. At night strike the gong and they will come to the light. Keep it burning to the end, and one of us will wake.”'],
  ], () => { c.toast(['နေ့ဘက် စေတီနားမှာ E နဲ့ ဆောက်ပါ · ဝါး ၆ စည်း ရှိပြီ', 'By day, press E near the pagoda to build. You have 6 bundles of bamboo'], true); c.go('arms'); });
}

/** Once armed: where the Sayadaw went. */
function phoeMonk(c: Talker): TalkLine {
  return tell([
    [PHOE, 'သူ မင်းလက်ထဲက ပစ္စည်းတွေကို ကြည့်ပြီး ခေါင်းညိတ်တယ်။ “မင်း အဆင်သင့် ဖြစ်နေပြီ။”', 'He looks over what you carry and nods. “You are ready now.”'],
    [PHOE, '“ဆရာတော် ဦးဝိမလ လပြည့်ပွဲညကတည်းက ပျောက်နေတယ်။ သူ့ကို မေတ္တာနဲ့ ဖျောင်းဖျမယ်ဆိုပြီး မီးလောင်အိမ်ဘက် ကြွသွားတာ။”', '“The Sayadaw has been missing since the feast. He went to the burnt house, to reason with her in loving-kindness.”'],
    [PHOE, '“ဒီကျိန်စာကို ရိုက်လို့ မပြေဘူး။ ပြေအောင်လုပ်နိုင်တာ သူတစ်ပါးပဲ။ ရွာတောင်ဘက်အစွန်မှာ သွားရှာပေးပါ။”', '“You cannot beat this curse out of anyone. If anybody can undo it, he can. Look for him at the south end of the village.”'],
  ], () => c.go('hut'));
}

export const searchHut = (c: Talker) => tell([
  [YOU, 'မီးလောင်တိုင်တွေ။ “ထွက်သွားတယ်” ဆိုတဲ့အိမ်က အပြင်ကနေ တံခါးကန့်လန့်ထိုးပြီး မီးရှို့ခံထားရတာ။', 'Burnt posts. The house she “left” was barred from the outside, and set on fire.'],
  [YOU, 'ပြာထဲမှာ သင်္ကန်းဝတ် ကိုယ်တော်တစ်ပါး မျက်စိမှိတ် ထိုင်နေတယ်။ ချည်နီတွေက သူ့ကို တိုင်နဲ့ ရစ်ပတ်ထားတယ်။', 'Among the ashes a monk sits with his eyes closed. Red thread binds him to a post.'],
  [MONK, '“…မင်း မကြောက်ဘူးလား ဒကာလေး။ ဒီချည်ကို လက်နဲ့ ဖြေလို့ မရဘူး။ ပစ္စည်းလေးမျိုး လိုတယ်။”', '“…Are you not afraid, child? No hand can untie this thread. It takes four things.”'],
  [MONK, '“အဆိပ်ဖြေဖို့ နနွင်း။ ချည်နီကို လဲဖို့ ပရိတ်ချည်ဖြူ။ စိတ်ငြိမ်ဖို့ ကြာဖြူ။ ပြီးတော့ ငါ့ပုတီး… အဲဒါကို ဖိုးသာ ယူသွားတယ်။ ညဘက် သူ ဆုပ်ကိုင်ထားတတ်တယ်။”', '“Turmeric against the poison. Blessed white thread in place of the red. A white lotus for a quiet mind. And my beads… Phoe Thar took those. At night he holds them tight.”'],
  [YOU, 'ပြာအောက်မှာ ကလေးလက်ကောက် ငွေကွင်းသေးသေးတစ်ကွင်း တွေ့တယ်။ “သက်ထား” လို့ ထွင်းထားတယ်။', 'Under the ash you find a child’s silver bangle. A name is cut into it: Thet Htar.'],
], () => { c.toast(['ငွေလက်ကောက်လေး ရပြီ', 'You have the little silver bangle']); c.go('rescue'); });

/** The elder, thrown down at night, says what he has never said. */
export const listen = (c: Talker) => tell([
  [PHOE, 'သူ့လက်ထဲက ပုတီးကို ဖြုတ်ယူလိုက်တယ်။ “…တံခါးကို… ငါ… ငါ ကန့်လန့်ထိုးခဲ့တာ…”', 'You work the beads out of his fingers. “…The door… it was me… I barred the door…”'],
  [PHOE, '“…ပြီးမှ ပြန်ဝင်တယ်… ကလေးကိုပဲ မိတယ်… မိခင်ကို မမိလိုက်ဘူး… ဘယ်သူ့ကိုမှ မပြောရဲဘူး… သုံးဆယ်နှစ်…”', '“…Then I went back in… I reached the child… I never reached her mother… I never dared tell a soul… thirty years…”'],
], () => c.take('beads'));

/** All four things in hand. */
export const release = (c: Talker) => tell([
  [YOU, 'နနွင်းရည် ဖျန်းတယ်။ ချည်နီတွေ မည်းပြီး ကြွေကျတယ်။ ချည်ဖြူကို လက်ကောက်ဝတ်မှာ ချည်ပေးပြီး ကြာဖြူနဲ့ ပုတီးကို ကပ်လှူတယ်။', 'You sprinkle the turmeric water. The red threads blacken and fall. You tie the white thread at his wrist, and offer the lotus and the beads.'],
  [MONK, 'မျက်စိဖွင့်လာတယ်။ “သာဓု… သာဓု… သာဓု။ မင်း သူတို့ကို ရိုက်ခဲ့တာ မုန်းလို့ မဟုတ်ဘူး။ ဒါကြောင့် ဒီအစွမ်းကို မင်း ကိုင်နိုင်မယ်။”', 'He opens his eyes. “Well done… well done… well done. You never struck them out of hate. So you can carry this.”'],
  [MONK, 'သူ့လက်ဖဝါးက ရွှေရောင်အလင်း မင်းလက်ထဲ ကူးလာတယ်။ “မေတ္တာစွမ်းအား။ ဒီအလင်းနဲ့ ထိရင် သူတို့ကိုယ် သူတို့ ပြန်ဖြစ်မယ်။ ပြန်လည်း မပြောင်းတော့ဘူး။”', 'A golden light passes from his palm into yours. “The power of loving-kindness. Whoever this light touches is themselves again, and will not turn back.”'],
  [MONK, '“ရွာမှာရော မြို့မှာရော တစ်ယောက်မကျန် ပြန်ခေါ်ပါ။ အားလုံး ပြန်ရောက်မှ သူမကို ရင်ဆိုင်နိုင်မယ်။ တစ်ယောက်တည်းတော့ မရဘူး။”', '“In the village and in the town, bring back every one of them. Only when all are here can she be faced. Nobody can do it alone.”'],
], () => { c.toast(['မေတ္တာစွမ်းအား ရပြီ · အလင်းရှိတုန်း ရိုက်ရင် လူပြန်ဖြစ်မယ်', 'You have the power of loving-kindness. While the light lasts, a blow turns them human']); c.go('heal'); });

/** What the newly woken say. */
export const THANKS: T2[] = [
  ['ငါ… ငါ ဘယ်ရောက်နေတာလဲ…', 'I… where am I…?'],
  ['အိပ်မက်ဆိုးကြီး မက်နေတာ… ကျေးဇူးပဲ', 'Such a long nightmare… thank you'],
  ['လက်က အမည်းကွင်း ပျောက်သွားပြီ!', 'The black ring on my wrist is gone!'],
  ['မင်း ငါ့ကို ပြန်ခေါ်လာတာ… မမေ့ဘူး', 'You brought me back… I won’t forget it'],
];

/** U Phoe Thar, himself again, before the last night. */
function phoeFaced(c: Talker): TalkLine {
  const [a, b] = [c.tally('thazin'), c.tally('mandalay')];
  return tell([
    [PHOE, `“အားလုံး ပြန်ရောက်ပြီ။ ရွာက ${a[1]} ယောက်၊ မြို့က ${b[1]} ယောက်။ တစ်ယောက်မှ မကျန်ဘူး။”`, `“They are all back. ${a[1]} in the village, ${b[1]} in the town. Not one missing.”`],
    [PHOE, '“ဒီည တစ်ရွာလုံး မီးတုတ်ကိုင်ပြီး မီးလောင်အိမ်ကို လိုက်ခဲ့မယ်။ …မသွားခင် ပြောစရာ ရှိသေးလား။”', '“Tonight the whole village will take torches and come with you to the burnt house. …Is there anything you want to say first?”'],
  ], [
    { my: '“ခင်ဗျား တံခါးကို ကန့်လန့်ထိုးခဲ့တာ ပြောပြပါ။ သက်ထား အသက်ရှင်နေတယ်။”', en: '“Tell them you barred the door. Thet Htar is alive.”', pick: () => tell([
      [PHOE, 'သူ့မျက်ရည်တွေ မုတ်ဆိတ်ဖြူပေါ် ကျလာတယ်။ “…ရှင်နေတယ်။ ကောင်းကောင်း ကြီးလာတယ်လား။”', 'Tears run down into his white beard. “…Alive. And did she grow up well?”'],
      [PHOE, '“သုံးဆယ်နှစ် ငါ ထမ်းလာတာ လုံလောက်ပြီ။ ဒီည အားလုံးရှေ့မှာ ငါ ပြောမယ်။”', '“Thirty years is long enough to carry it. Tonight I will say it in front of everyone.”'],
    ], () => { c.s.truth = true; c.toast(['ရွာက အမှန်ကို ဝန်ခံတော့မယ်', 'The village will own the truth']); c.go('final'); }) },
    { my: '“ဘာမှ မရှိဘူး။ ညကျရင် တွေ့မယ်။”', en: '“Nothing. See you tonight.”', pick: () => { c.go('final'); return null; } },
  ]);
}

export function daughter(c: Talker): TalkLine {
  const { s } = c;
  if (s.end) return tell([[THET, '“အမေ့ကို အိပ်မက်မက်တယ်။ ဒီတစ်ခါ သူ ပြုံးနေတယ်။”', '“I dreamed of my mother. This time she was smiling.”']], () => {});
  if (s.step === 'rescue' && !s.items.lotus) return tell([
    [THET, '“ကြာဖြူ? ဒီအင်းထဲက မနက်တိုင်း ကျွန်မ ခူးတယ်။ …ရှင့်လက်ထဲက လက်ကောက်လေး၊ ဘယ်က ရတာလဲ။”', '“White lotus? I pick them from this lake every morning. …That little bangle in your hand. Where did you get it?”'],
    [THET, 'သူ့အင်္ကျီလက်ကို လှန်လိုက်တယ်။ မီးလောင်ဒဏ်ရာဟောင်းရဲ့ဘေးမှာ တစ်ပုံစံတည်း လက်ကောက်တစ်ကွင်း။', 'She turns back her sleeve. Beside an old burn is another bangle, its twin.'],
    [THET, '“မီးရောင်ရယ်၊ အမေ့သီချင်းရယ်ပဲ မှတ်မိတယ်။ ‘လမင်းရေ ဆင်းခဲ့ပါ၊ သမီးလေး အိပ်ချင်ပြီ…’ သူ့နာမည်က မြမှိုင်းတဲ့။”', '“I remember firelight, and my mother’s song. ‘Come down, moon, my little girl is sleepy…’ Her name was Mya Hmaing.”'],
    [THET, '“ကြာဖြူ ယူသွားပါ။ ဆရာတော်ကို ကယ်ပေးပါ။”', '“Take the lotus. Save the Sayadaw.”'],
  ], () => c.take('lotus'));
  if (s.step === 'heal' && count(s.jars) < JARS) return tell([
    [THET, '“ကမ်းနားဈေးမှာ ‘သဇင်ရေမန္တန်’ ဆိုတဲ့ ရေအိုးကြီး သုံးလုံး ရှိတယ်။ အဲဒါကို သောက်လို့ မြို့က လူတွေ ဖြစ်ကုန်တာ။”', '“There are three great jars of ‘Thazin blessed water’ at the riverside market. That is what turned the people of the town.”'],
    [THET, `“ညကျမှ တံဆိပ်ပေါ်တယ်။ အိုးတွေ မခွဲသေးသမျှ မြို့က ဘယ်သူမှ ပြန်မကောင်းနိုင်ဘူး။” (${count(s.jars)}/${JARS})`, `“Her seal only shows at night. Until they are broken, no one in the town can be healed.” (${count(s.jars)}/${JARS})`],
  ], () => {});
  if (chapterOf(s.step) >= 4) return tell([[THET, '“အမေ့ကို… နာနာကျင်ကျင် မဖြစ်စေပါနဲ့။”', '“My mother… please don’t hurt her more than you must.”']], () => {});
  return tell([[THET, '“တံတားပေါ် လေတိုက်တာ ကောင်းတယ်နော်။ ရှင် ဘယ်ကလဲ… သဇင်? အဲဒီနာမည် ကြားရင် ကျွန်မ ချမ်းစိမ့်သွားတယ်။ ဘာလို့မှန်း မသိဘူး။”', '“A good wind on the bridge, isn’t it? Where are you from… Thazin? That name always makes me shiver. I never knew why.”']], () => {});
}

export function sayadaw(c: Talker): TalkLine {
  const [a, b] = [c.tally('thazin'), c.tally('mandalay')];
  if (c.s.end) return tell([[MONK, '“မီးကို မီးနဲ့ ငြိမ်းလို့ မရဘူး။ မင်း ရေနဲ့ ငြိမ်းခဲ့တယ်။”', '“Fire is never put out with fire. You used water.”']], () => {});
  if (c.s.step === 'heal') return tell([[MONK, `“ရွာ ${a[0]}/${a[1]}၊ မြို့ ${b[0]}/${b[1]}။ အလင်းကုန်ရင် ခဏစောင့်၊ ဒါမှမဟုတ် မီးဝိုင်းထဲ ဝင်နေ။ ပြန်ပြည့်လာမယ်။”`, `“Village ${a[0]} of ${a[1]}, town ${b[0]} of ${b[1]}. When the light runs out, wait a little, or stand inside a ring of lamps. It will come back.”`]], () => {});
  return tell([[MONK, '“တစ်ယောက်တည်း အားကိုးတာ မဟုတ်ဘဲ၊ တစ်ရွာလုံး တစ်စိတ်တည်း ရပ်တဲ့အခါ အမှောင်က နေရာ မရှိတော့ဘူး။”', '“When a whole village stands with one heart, the dark has nowhere left to stand.”']], () => {});
}

/** What else can be said to someone by day, by who they are. */
export function talk(c: Talker, id: string): TalkChoice[] {
  const { s } = c;
  const out: TalkChoice[] = [];
  const add = (my: string, en: string, pick: () => TalkLine | null) => out.push({ my, en, pick });
  const after = chapterOf(s.step) >= 2 && !s.end;
  const wants = (i: Item) => s.step === 'rescue' && !s.items[i];
  if (id === 'aye') {
    const who = 'ဒေါ်အေး · Daw Aye';
    if (s.step === 'aye') add('“ညက ပွဲမှာ ဘာဖြစ်သွားတာလဲ။”', '“What happened at the feast last night?”', () => ayeTalk(c));
    if (wants('thread')) add('“ပရိတ်ချည်ဖြူ ရှိလား။”', '“Do you have any blessed white thread?”', () => tell([[who, '“ဘုရားစင်ပေါ်မှာ ဆရာတော်ကိုယ်တိုင် ရွတ်ပေးထားတဲ့ ချည်ခင် ရှိတယ်။ သူ့အတွက်ဆိုရင် ယူသွားပါ။”', '“There is a skein on my shrine that the Sayadaw blessed himself. If it is for him, take it.”']], () => c.take('thread')));
  }
  if (id === 'phoe') {
    if (s.step === 'phoe') add('လက်ကောက်ဝတ်က အမည်းကွင်းအကြောင်း မေးမယ်', 'Ask about the black rings', () => phoeWarns(c));
    if (s.step === 'morning') add('“ညက ခင်ဗျား ကျွန်တော့်ကို လိုက်တိုက်ခိုက်တယ်။”', '“Last night you came after me.”', () => phoeMorning(c));
    if (s.step === 'elder') add('“ကျိန်စာကို ဘယ်လို ဖြေရမလဲ။”', '“How do we end this curse?”', () => phoeMonk(c));
    if (s.step === 'muster') add('“အားလုံး ပြန်ရောက်ပြီ။ သူမကို သွားတွေ့ကြမယ်။”', '“Everyone is back. Let’s go and face her.”', () => phoeFaced(c));
  }
  if (id === 'nu') {
    const who = 'ဒေါ်နု · Daw Nu';
    if (wants('turmeric')) add('“နနွင်းတက်လေး တစ်တက်လောက် ရမလား။”', '“Could I have a root of turmeric?”', () => tell([[who, '“ယူသွား ယူသွား။ အိမ်နောက်ဖေးမှာ မြေထဲ အများကြီးပဲ။ ဖျားလို့လား။”', '“Take it, take it. The ground behind the house is full of it. Are you ill?”']], () => c.take('turmeric')));
    if (after && !s.finds.sandals) add('သားရေဖိနပ် ဝယ်မယ် · 1,500 ကျပ်', 'Buy the leather sandals · 1,500 kyat', () => {
      if (!c.pay(1500, FIND.sandals.name)) return tell([[who, '“ပိုက်ဆံ မလောက်သေးဘူး ကလေးရယ်။ စောင့်ထားပေးမယ်။”', '“That’s not quite enough, child. I’ll keep them for you.”']], () => {});
      return tell([[who, '“ငါ့ယောက်ျား တောင်တက်တုန်းက စီးတာ။ ခြေချော်မှာ မပူနဲ့တော့။”', '“My husband wore these on the mountain. You won’t slip in them.”']], () => c.gain('sandals'));
    });
  }
  if (id === 'tz9' && s.healed.includes('tz9') && !s.end) {
    const who = 'ဦးဘိုသက် · U Bo Thet';
    const need = BLADE[s.blade];
    if (need === undefined) add('“လက်နက်က ဘယ်လိုလဲ။”', '“How is my weapon?”', () => tell([[who, '“ဒီထက် မကောင်းတော့ဘူး။ ငါ့လက်ရာထဲမှာ အကောင်းဆုံးပဲ။”', '“It won’t get any better. That’s the best work I’ve ever done.”']], () => {}));
    else add(`လက်နက်ကို မြှင့်မယ် · သံ ${s.stock.iron}/${need}`, `Strengthen my weapon · iron ${s.stock.iron}/${need}`, () => (c.forge()
      ? tell([[who, 'မီးပွားတွေ လွင့်နေတယ်။ “သံကွင်းစွပ်ပေးလိုက်ပြီ။ ရိုက်ချက် ပိုပြင်းသွားလိမ့်မယ်။”', 'Sparks fly. “I’ve shod it with iron. It will hit harder now.”']], () => {})
      : tell([[who, `“သံ ${need} ပိဿာ လိုတယ်။ စေတီကို ညဘက် ကာနိုင်ရင် သူတို့ ချန်ထားခဲ့တာတွေ ရလိမ့်မယ်။”`, `“I need ${need} of iron. Hold the pagoda through a night and you’ll find what they leave behind.”`]], () => {})));
  }
  if (id === 'kyaw' && after && !s.finds.sling) add('“လေးခွ ပစ်နည်း သင်ပေးပါ။”', '“Teach me to shoot a slingshot.”', () => tell([['ကိုကျော် · Ko Kyaw', '“ရတယ်။ သရက်သီး သုံးလုံး ထိအောင်ပစ်ပြ။ ထိရင် လေးခွက မင်းအတွက်။”', '“All right. Hit three mangoes for me, and the slingshot is yours.”']], () => c.lesson()));
  if (id === 'tun' && after && !s.finds.armour) add('“ဝါးချပ်ဝတ် လုပ်ပေးနိုင်မလား။”', '“Could you make me bamboo armour?”', () => (count(s.bamboo) < BAMBOO
    ? tell([['ကိုထွန်းလင်း · Ko Tun Lin', `“လုပ်တတ်တာပေါ့။ ဝါး ${BAMBOO} စည်း လိုတယ်။ အရှေ့တန်း လမ်းဆုံးတွေမှာ ပေါက်တယ်။” (${count(s.bamboo)}/${BAMBOO})`, `“I know how. I need ${BAMBOO} bundles of bamboo. It grows where the lanes end, on the east side.” (${count(s.bamboo)}/${BAMBOO})`]], () => { s.follow = 'armour'; c.keep(); })
    : tell([['ကိုထွန်းလင်း · Ko Tun Lin', '“ကောင်းတဲ့ ဝါးတွေပဲ။” ခဏအတွင်း ရင်အုပ်တစ်ခု ယက်ပေးလိုက်တယ်။ “ဘာကို ကာမလို့လဲတော့ မမေးတော့ဘူး။”', '“Good bamboo.” Before long he has woven a breastplate. “I won’t ask what it’s for.”']], () => c.gain('armour'))));
  if (id === 'np1' && after && s.toddy < 3) add('“ထန်းရည် နည်းနည်း ရမလား။”', '“Could I have some toddy?”', () => tell([['ဦးစံမောင် · U San Maung', '“မနက်ကမှ ချတာ။ ယူသွား။ ထန်းရည်သောက်ထားတဲ့လူကို နာနာဘာဝတွေ အနံ့မရဘူးလို့ ငါ့အဖေက ပြောဖူးတယ်။”', '“Tapped this morning. Take it. My father used to say spirits can’t smell a man who has toddy in him.”']], () => {
    s.toddy = 3;
    c.toast(['ထန်းရည် ရပြီ · ညဘက် C နဲ့ သောက်', 'You have toddy. Press C at night to drink a cup']);
    c.chime();
    c.keep();
  }));
  return out;
}

export function greeting(c: Talker, id: string): T2 | null {
  if (c.s.end) return ['ညက အိပ်မက်မမက်ဘဲ အိပ်ပျော်သွားတယ်။ ကျေးဇူးတင်တယ်။', 'I slept without a single dream. Thank you.'];
  if (c.s.step === 'wake' || c.s.step === 'aye') return null;
  if (c.s.healed.includes(id)) return KNOWS[(id.length + id.charCodeAt(id.length - 1) + c.day) % KNOWS.length];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return GREET[(h + c.day) % GREET.length];
}

// ---------------------------------------------------------------------------
// Midnight

export const facingHer = (then: () => void) => tell([
  [WITCH, 'ပြာတွေထဲက မတ်တတ်ရပ်လာတယ်။ “မီးတုတ်တွေနဲ့ တစ်ရွာလုံး လာကြပြန်ပြီ။ ဟိုညကလိုပဲ။”', 'She rises out of the ash. “The whole village, with torches. Just like that night.”'],
  [YOU, '“ဒီတစ်ခါ မီးရှို့ဖို့ မဟုတ်ဘူး။”', '“This time it is not to burn anything.”'],
  [WITCH, '“ဒါဆို နင်တို့ချင်းပဲ ပြန်ကိုက်ကြ!”', '“Then tear at each other instead!”'],
], then);

/** What she cries as the fight turns. */
export const DUEL: [string, string, string][] = [
  [WITCH, '“နင်တို့ထဲက ဘယ်နှစ်ယောက်က တကယ် မကြောက်တာလဲ!”', '“How many of you are truly unafraid?”'],
  [WITCH, '“ဘာလို့ ပြန်ထနိုင်ကြတာလဲ… ဘာလို့ မပြေးကြတာလဲ!”', '“Why do you keep getting up… why don’t you run?”'],
];

export function judgement(c: Talker): TalkLine {
  const { s } = c;
  return tell([
    [WITCH, 'သူမ ဒူးထောက်ကျသွားတယ်။ ရွာသားတွေ မီးတုတ်တွေကို အောက်ချလိုက်တယ်။ စုန်းမကြီးရဲ့ မျက်နှာမှာ မီးလောင်ဒဏ်ရာတွေကို ပထမဆုံးအကြိမ် မြင်ရတယ်။', 'She falls to her knees. The villagers lower their torches. For the first time you see the burns on her face.'],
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

const AWAIT: T2 = ['စေတီမှာ ဆီမီးတွေ ထွန်းပြီး မိုးလင်းအောင် စောင့်ပါ', 'Light the lamps at the pagoda and wait for daylight'];

/** What there is still to look for in this chapter, in the order to look. */
export const wanted = (s: CurseState): (Find | Item)[] => (s.step === 'rescue' ? (['thread', 'turmeric', 'lotus', 'beads'] as Item[]).filter((i) => !s.items[i])
  : chapterOf(s.step) >= 2 && !s.end ? (['staff', 'sling', 'armour', 'net', 'sandals', 'wind', 'flare'] as Find[]).filter((f) => !s.finds[f]) : []);
export const about = (id: Find | Item) => (id in FIND ? FIND[id as Find] : ITEM[id as Item]);
/** The one the Activities card is on: the player's pick, or the first that can be done at this hour. */
export function following(s: CurseState, night: boolean) {
  const open = wanted(s);
  const dark = (f: string) => f === 'flare' || f === 'beads';
  return open.find((f) => f === s.follow) ?? open.find((f) => dark(f) === night) ?? null;
}

export function goal(c: Pick<Talker, 's' | 'tally'>, night: boolean): T2 {
  const { s } = c;
  if (s.end) return ['ရွာက လွတ်မြောက်ပြီ။ လွတ်လွတ်လပ်လပ် နေပါ။', 'The village is free. Go where you like.'];
  const look = () => { const f = following(s, night); return f && (f in FIND || s.step === 'rescue') ? f : null; };
  switch (s.step) {
    case 'wake': return ['ကမ်းစပ်မှာ နိုးလာတယ်', 'You wake on the river bank'];
    case 'aye': return night ? AWAIT : ['လက်ဖက်ရည်ဆိုင်က ဒေါ်အေးကို မေးပါ', 'Ask Daw Aye at the tea stall'];
    case 'phoe': return night ? AWAIT : ['အမည်းကွင်းအကြောင်း ဦးဖိုးသာကို မေးပါ', 'Ask U Phoe Thar about the black rings'];
    case 'well': return ['ရေတွင်းက ရေကို ကြည့်ပါ', 'Look at the water in the well'];
    case 'dusk': return ['နေမဝင်ခင် စေတီကို သွားပါ', 'Be at the pagoda before the sun sets'];
    case 'lamps': return [`စေတီပတ်လည် ဆီမီးတွေ ထွန်းပါ · ${count(s.lamps)}/4`, `Light the lamps round the pagoda · ${count(s.lamps)}/4`];
    case 'morning': return night ? ['မိုးလင်းအထိ အသက်ရှင်အောင် နေပါ (မီးဝိုင်းထဲ သူတို့ မဝင်နိုင်)', 'Stay alive until dawn. They cannot enter the ring of lamps'] : ['ညကအကြောင်း ဦးဖိုးသာကို ပြောပါ', 'Tell U Phoe Thar about last night'];
    case 'arms': case 'rescue': {
      const f = look();
      const n: T2 = s.step === 'arms' ? [`လက်နက် ${have(s.finds)}/${ARMED}`, `Armed ${have(s.finds)}/${ARMED}`] : [`ပစ္စည်း ${have(s.items)}/4`, `Gathered ${have(s.items)}/4`];
      // the first held night is part of getting ready
      if (s.step === 'arms' && !s.heldNights && (night || have(s.finds) >= ARMED)) return night
        ? ['စေတီက မောင်းကို ထုပြီး မီးဝိုင်းကို ကာကွယ်ပါ', 'Strike the gong at the pagoda and defend the lamps']
        : [`စေတီပတ်လည်မှာ ခံတပ်ဆောက်ပါ · ဝါး ${s.stock.bamboo} စည်း · ညကျရင် မောင်းထုပါ`, `Build defences round the pagoda · ${s.stock.bamboo} bamboo · Strike the gong after dark`];
      if (!f && s.step === 'rescue' && have(s.items) === 4) return ['မီးလောင်အိမ်က ဆရာတော်ကို သွားကယ်ပါ', 'Go and free the Sayadaw at the burnt house'];
      if (!f) return night ? [`${n[0]} · မိုးလင်းအောင် နားပါ`, `${n[1]} · Rest until daylight`] : [`${n[0]} · ညကျမှ ဆက်လုပ်ရမယ်`, `${n[1]} · The rest must wait for night`];
      return [`${n[0]} · ${about(f).name[0]} — ${about(f).how[0]}`, `${n[1]} · ${about(f).name[1]}: ${about(f).how[1]}`];
    }
    case 'elder': return night ? ['မနက်ကျရင် ဦးဖိုးသာနဲ့ စကားပြောပါ', 'Speak with U Phoe Thar in the morning'] : ['ကျိန်စာအကြောင်း ဦးဖိုးသာကို မေးပါ', 'Ask U Phoe Thar how to end the curse'];
    case 'hut': return ['ရွာတောင်ဘက်အစွန်က မီးလောင်အိမ်မှာ ဆရာတော်ကို ရှာပါ', 'Look for the Sayadaw at the burnt house, at the south end'];
    case 'heal': {
      const [a, b] = [c.tally('thazin'), c.tally('mandalay')];
      const n: T2 = [`ရွာ ${a[0]}/${a[1]} · မြို့ ${b[0]}/${b[1]}`, `Village ${a[0]}/${a[1]} · Town ${b[0]}/${b[1]}`];
      if (!night) return [`${n[0]} · ညကျရင် မေတ္တာအလင်းနဲ့ ရိုက်ပြီး လူပြန်ဖြစ်စေပါ`, `${n[1]} · After dark, strike them with the light and bring them back`];
      if (a[0] < a[1]) return [`${n[0]} · အလင်းရှိတုန်း ရိုက်ပါ`, `${n[1]} · Strike while you have the light`];
      if (count(s.jars) < JARS) return [`${n[0]} · မန္တလေး ကမ်းနားဈေးက ရေအိုးတွေ ခွဲပါ ${count(s.jars)}/${JARS}`, `${n[1]} · Break the jars at Mandalay’s riverside market ${count(s.jars)}/${JARS}`];
      return [`${n[0]} · မန္တလေးက လူတွေကို ပြန်ခေါ်ပါ`, `${n[1]} · Bring back the people of Mandalay`];
    }
    case 'muster': return ['အားလုံး ပြန်ရောက်ပြီ။ ဦးဖိုးသာနဲ့ စကားပြောပါ (နေ့ခင်း)', 'Everyone is back. Speak with U Phoe Thar, by day'];
    case 'final': return night ? ['မီးလောင်အိမ်မှာ တစ်ရွာလုံးနဲ့ စုန်းမကြီးကို ရင်ဆိုင်ပါ', 'Face the witch at the burnt house, with the whole village'] : ['ညကျရင် မီးလောင်အိမ်မှာ တစ်ရွာလုံး စောင့်နေမယ် (၂၀:၀၀ နောက်)', 'After dark, the whole village will be waiting at the burnt house (after 20:00)'];
    default: return ['', ''];
  }
}
