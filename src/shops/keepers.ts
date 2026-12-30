import type { ShopKind } from '../city/atlas';
import type { Body } from '../living/crowd';
import type { T2 } from './goods';

// The people behind the counters: what they are called and what they say.

export interface Keeper { name: T2; body: Body; }

const WOMEN: T2[] = [['ဒေါ်ခင်', 'Daw Khin'], ['မစန်း', 'Ma San'], ['ဒေါ်မြ', 'Daw Mya'], ['မနီလာ', 'Ma Nilar'], ['ဒေါ်တင်', 'Daw Tin'], ['မသီတာ', 'Ma Thida'], ['မဖြူ', 'Ma Phyu'], ['ဒေါ်ညွန့်', 'Daw Nyunt'], ['မဥမ္မာ', 'Ma Ohnmar'], ['မစုစု', 'Ma Su Su']];
const MEN: T2[] = [['ကိုအောင်', 'Ko Aung'], ['ဦးကျော်', 'U Kyaw'], ['ကိုမျိုး', 'Ko Myo'], ['ဦးလှ', 'U Hla'], ['ကိုစိုး', 'Ko Soe'], ['ဦးမောင်', 'U Maung'], ['ကိုဝင်း', 'Ko Win'], ['ကိုလင်း', 'Ko Lin'], ['ဦးသန်း', 'U Than'], ['ကိုဇေယျ', 'Ko Zeya']];
/** Shops named after whoever runs them. */
const NAMED: Record<string, Keeper> = {
  'Daw Aye Rice & Curry': { name: ['ဒေါ်အေး', 'Daw Aye'], body: 'auntie' },
  'Hla Hla Beauty Salon': { name: ['မလှလှ', 'Ma Hla Hla'], body: 'woman' },
  'Ko Tun Barber': { name: ['ကိုထွန်း', 'Ko Tun'], body: 'man' },
};

/** The same place always has the same person in it. */
export function keeperOf(n: number, board?: string): Keeper {
  if (board && NAMED[board]) return NAMED[board];
  const k = (n * 7 + 3) % 20;
  if (k < 10) { const name = WOMEN[k]; return { name, body: name[1].startsWith('Daw') ? 'auntie' : 'woman' }; }
  const name = MEN[k - 10];
  return { name, body: name[1].startsWith('U ') ? 'farmer' : 'man' };
}

export type Trade = ShopKind | 'cart' | 'betel' | 'stall';
export interface Topic { ask: T2; say: T2; }

export const HELLO: Record<Trade, T2> = {
  grocery: ['လာပါ။ ဘာလိုချင်လဲ။ မရှိတာ မရှိဘူး။', 'Come in. What do you need? If we don’t have it, nobody does.'],
  clothing: ['လာပါ၊ ကြည့်ပါ။ ဝတ်ကြည့်လို့လည်း ရတယ်။', 'Come and look. You can try things on.'],
  phone: ['မင်္ဂလာပါ။ ဖုန်းလား၊ ဘေလ်လား။', 'Mingalaba. A phone, or a top-up?'],
  gold: ['ကြွပါ။ မန္တလေးရွှေက အခေါက်ပါ။', 'Please, come in. Mandalay gold is the purest.'],
  pharmacy: ['နေမကောင်းလို့လား။ ဘယ်လိုခံစားရလဲ။', 'Not feeling well? Tell me what’s wrong.'],
  food: ['ထိုင်ပါ ထိုင်ပါ။ ဘာစားမလဲ။ ပူပူလေးပဲ ရှိတယ်။', 'Sit, sit. What will you have? It’s all hot.'],
  tea: ['ဘာသောက်မလဲ။ ပုံမှန်လား၊ ကျစိမ့်လား။', 'What’ll it be? Regular, or strong and creamy?'],
  repair: ['ဘာဖြစ်လို့လဲ။ အသံမမှန်ဘူးလား။', 'What’s wrong with it? Making a noise?'],
  hardware: ['ဘာလုပ်ဖို့လဲ ပြော။ လိုတာ ရွေးပေးမယ်။', 'Tell me the job and I’ll find you the tool.'],
  books: ['ဖြည်းဖြည်းကြည့်ပါ။ ဖတ်ကြည့်လို့လည်း ရတယ်။', 'Take your time. You may read a page or two.'],
  electronics: ['အားလုံး အာမခံပါတယ်။ ဖွင့်ကြည့်မလား။', 'Everything has a warranty. Shall I switch one on?'],
  shoes: ['ဘယ်ဆိုဒ် စီးလဲ။ စီးကြည့်ပါ။', 'What size are you? Try them on.'],
  fabric: ['ဒီအချိတ်က အမရပူရက ရက်တာ။ ကိုင်ကြည့်ပါ။', 'This acheik was woven in Amarapura. Feel it.'],
  salon: ['ထိုင်ပါ။ ဒီနေ့ ဘယ်လိုလုပ်ချင်လဲ။', 'Have a seat. What shall we do today?'],
  bakery: ['မီးဖိုထဲက အခုပဲ ထွက်တာ။ အနံ့လေး ရလား။', 'Just out of the oven. Can you smell it?'],
  monk: ['ဘယ်ကျောင်းမှာ လှူမလို့လဲ။', 'Which monastery is it for?'],
  cart: ['ပူပူလေးနော်! စားသွားပါဦး။', 'Hot and fresh! Have some before you go.'],
  betel: ['ဘာယူမလဲ။ အချိုလေးလား။', 'What’ll you have? A sweet one?'],
  stall: ['လာပါ၊ လတ်လတ်ဆတ်ဆတ်လေးတွေ။', 'Come, everything’s fresh today.'],
};

export const TOPICS: Record<Trade, Topic[]> = {
  grocery: [
    { ask: ['ဘာ အရောင်းရဆုံးလဲ။', 'What sells best?'], say: ['ဆပ်ပြာနဲ့ ဖယောင်းတိုင်။ မီးပျက်ရင် ဖယောင်းတိုင် တန်းစီဝယ်ကြတာ။', 'Soap and candles. When the power goes, they queue for candles.'] },
    { ask: ['သနပ်ခါးက ဘယ်ကလဲ။', 'Where is the thanaka from?'], say: ['ရွှေဘိုကပါ။ အမေတွေ အဖွားတွေ ဒါပဲ ကြိုက်တယ်။', 'From Shwebo. Mothers and grandmothers won’t have any other.'] }],
  clothing: [
    { ask: ['ဘယ်အရောင် လိုက်မလဲ။', 'Which colour suits me?'], say: ['မင်းအသားအရောင်နဲ့ဆို အဖြူ ဒါမှမဟုတ် အပြာ။ အနီက ပွဲတော်ဝတ်။', 'With your skin, white or blue. Red is for festivals.'] },
    { ask: ['ပင်နီ ရှိလား။', 'Do you have pinni shirts?'], say: ['ပင်နီက ပိုးထည်ဆိုင်တွေမှာ မေးကြည့်ပါ။', 'Ask at the silk and textile shops for those.'] }],
  phone: [
    { ask: ['လိုင်းကောင်းလား။', 'Is the signal good here?'], say: ['မြို့ထဲမှာ ကောင်းတယ်။ မြစ်တစ်ဖက်ကမ်းမှာတော့ သစ်ပင်ပေါ် တက်ရတယ်။', 'In town, yes. Across the river you have to climb a tree.'] },
    { ask: ['တစ်ပတ်ရစ် ရှိလား။', 'Any second-hand ones?'], say: ['ကုန်သွားပြီ။ ကျောင်းဖွင့်ချိန်ဆို မကျန်ဘူး။', 'All gone. Nothing is left when school opens.'] }],
  gold: [
    { ask: ['ရွှေဈေး ဘယ်လိုလဲ။', 'How is the gold price?'], say: ['တက်လိုက် ကျလိုက်ပဲ။ ငွေစုချင်ရင် ရွှေဝယ်ထား။ ပြန်ရောင်းရင် ၉၅ ရာခိုင်နှုန်း ပေးတယ်။', 'Up and down. If you want to save, buy gold. I pay back 95 percent.'] },
    { ask: ['ရွှေဆိုင်းက ဘာလုပ်ဖို့လဲ။', 'What is gold leaf for?'], say: ['မဟာမုနိဘုရားမှာ ကပ်လှူကြတာ။ ကိုယ်တော်တွေကိုလည်း လှူနိုင်တယ်။', 'People press it onto the Mahamuni Buddha. You can offer it to the monks too.'] }],
  pharmacy: [
    { ask: ['ခါးနာနေတယ်။', 'My back aches.'], say: ['ကောက်စိုက်လာတာ ထင်တယ်။ ပရုတ်ဆီလိမ်းပြီး တစ်ညနား။', 'You’ve been planting rice, I think. Rub in some balm and rest a night.'] },
    { ask: ['နေပူထဲ လျှောက်ရမှာ။', 'I have to walk in the sun.'], say: ['ဓာတ်ဆား ရေနဲ့ဖျော်သောက်။ ခမောက်လည်း ဆောင်း။', 'Drink rehydration salts in water. And wear a hat.'] }],
  food: [
    { ask: ['ဘာ အကောင်းဆုံးလဲ။', 'What’s best today?'], say: ['အားလုံးကောင်းတယ်။ ဒါပေမဲ့ မနက်က ပထမဆုံးအိုးကို ငါကိုယ်တိုင် ချက်တာ။', 'All of it. But the first pot this morning I cooked myself.'] },
    { ask: ['ဆိုင်ဖွင့်တာ ကြာပြီလား။', 'Have you been here long?'], say: ['အမေ့လက်ထက်ကတည်းက။ ဒီအိုးကလည်း အမေ့အိုးပဲ။', 'Since my mother’s day. This is her pot, too.'] }],
  tea: [
    { ask: ['ကျစိမ့်ဆိုတာ ဘာလဲ။', 'What is “kya seint”?'], say: ['လက်ဖက်ရည်ခါးခါး၊ နို့ဆီများများ။ တစ်ခွက်သောက်ရင် တစ်နေကုန် နိုးတယ်။', 'Strong tea, plenty of condensed milk. One cup and you’re awake all day.'] },
    { ask: ['ဒီမှာ ဘာအကြောင်း ပြောကြလဲ။', 'What do people talk about here?'], say: ['ဘောလုံးပွဲ၊ ရွှေဈေး၊ ပြီးတော့ ဘယ်သူ့သမီး ဘယ်သူနဲ့။', 'Football, the gold price, and whose daughter is seeing whom.'] }],
  repair: [
    { ask: ['ဆိုင်ကယ် ဘယ်လို ထိန်းသိမ်းရမလဲ။', 'How do I look after a motorbike?'], say: ['အင်ဂျင်ဝိုင် ပုံမှန်လဲ။ ဖုန်တောထဲ စီးရင် လေစစ် ဆေး။', 'Change the oil on time. If you ride in dust, wash the filter.'] },
    { ask: ['အလုပ်များလား။', 'Busy?'], say: ['မန္တလေးမှာ လူထက် ဆိုင်ကယ် များတယ်။ ဘယ်တော့မှ မနားရဘူး။', 'Mandalay has more motorbikes than people. I never rest.'] }],
  hardware: [
    { ask: ['ဘုရားပြင်ဖို့ ဘာလှူရမလဲ။', 'What could I give to repair a pagoda?'], say: ['ဘိလပ်မြေ၊ ထုံး၊ ကြွေပြား။ ကိုယ်တော်တွေဆီ ပေးလိုက်ရင် ရပြီ။', 'Cement, whitewash, tiles. Give them to the monks on their round.'] },
    { ask: ['ရွာက လူတွေ ဘာဝယ်ကြလဲ။', 'What do villagers buy?'], say: ['ပေါက်တူး၊ ကြိုး၊ ဓားမ။ ရွာက ဦးလေးတွေ လက်ဆောင်ရရင် ပျော်ကြတယ်။', 'Hoes, rope, a good dah. The uncles are glad of one as a gift.'] }],
  books: [
    { ask: ['ဘာဖတ်ရင် ကောင်းမလဲ။', 'What should I read?'], say: ['စကားပုံစာအုပ်။ တစ်နေ့တစ်ပုဒ်ဆို တစ်သက်စာ။', 'The proverbs. One a day will last your whole life.'] },
    { ask: ['ဘုရင်မင်းတုန်းက ဘယ်သူလဲ။', 'Who was King Mindon?'], say: ['မန္တလေးကို ၁၈၅၇ မှာ စတည်တဲ့ဘုရင်။ ကျောက်စာတွေ ထွင်းပြီး ကမ္ဘာ့အကြီးဆုံးစာအုပ် လုပ်ခဲ့တယ်။', 'He founded Mandalay in 1857, and had the scriptures carved in marble: the largest book in the world.'] }],
  electronics: [
    { ask: ['မီးပျက်ရင် ဘယ်လိုလုပ်လဲ။', 'What do you do in a power cut?'], say: ['မီးစက်နှိုးတယ်။ မရရင် လက်နှိပ်ဓာတ်မီးပဲ။', 'Start the generator. Failing that, a torch.'] },
    { ask: ['ရေဒီယိုက ဘာဖမ်းလို့ရလဲ။', 'What does the radio pick up?'], say: ['သီချင်းလိုင်း လေးခု။ အိတ်ထဲထည့်ပြီး လမ်းလျှောက်ရင်း နားထောင်လို့ရတယ်။', 'Four music stations. Keep it in your bag and listen as you walk.'] }],
  shoes: [
    { ask: ['ကတ္တီပါဖိနပ်က ဘာလို့ နာမည်ကြီးလဲ။', 'Why are velvet slippers famous?'], say: ['မန္တလေးမှာပဲ လက်နဲ့ချုပ်တာ။ မင်္ဂလာဆောင်တိုင်း စီးကြတယ်။', 'They are sewn by hand, here in Mandalay. Everyone wears them to weddings.'] },
    { ask: ['ဘုရားတက်ရင် ဖိနပ်ချွတ်ရမလား။', 'Do I take them off at a pagoda?'], say: ['ချွတ်ရမယ်၊ ခြေအိတ်ပါ ချွတ်ရမယ်။', 'Yes, and your socks too.'] }],
  fabric: [
    { ask: ['အချိတ်ဆိုတာ ဘာလဲ။', 'What is acheik?'], say: ['လွန်းတစ်ရာနဲ့ ရက်တဲ့ လှိုင်းပုံစံ။ တစ်ထည် ရက်ဖို့ လနဲ့ချီ ကြာတယ်။', 'A wave pattern woven with a hundred shuttles. One piece takes months.'] },
    { ask: ['ဘယ်ဟာ ပေါ့ပေါ့ပါးပါး ဖြစ်မလဲ။', 'Which is light to wear?'], say: ['ချည်လုံချည်။ လယ်ထဲဆင်းဖို့ဆို အညိုက မညစ်ဘူး။', 'Cotton. For the fields, brown doesn’t show the mud.'] }],
  salon: [
    { ask: ['ဘယ်ပုံစံ ခေတ်စားလဲ။', 'What’s in fashion?'], say: ['အညိုရောင်ပဲ။ ရုပ်ရှင်မင်းသားလိုပေါ့။', 'Brown. Like the film stars.'] },
    { ask: ['ရပ်ကွက်သတင်း ဘာရှိလဲ။', 'What’s the gossip?'], say: ['ရွှေဆိုင်က သားနဲ့ မုန့်တိုက်က သမီး။ မင်းကို ငါမပြောဘူးနော်။', 'The gold shop’s son and the baker’s girl. You didn’t hear it from me.'] }],
  bakery: [
    { ask: ['ဘယ်အချိန် ဖုတ်လဲ။', 'When do you bake?'], say: ['မနက် သုံးနာရီ။ မြို့က အိပ်နေတုန်း ငါတို့ နိုးပြီ။', 'Three in the morning. We’re up while the town sleeps.'] },
    { ask: ['လက်ဆောင်ပေးဖို့ ဘာကောင်းမလဲ။', 'What makes a good present?'], say: ['ကိတ်တစ်ဘူး ယူသွား။ ကလေးတွေ ခုန်ပေါက်နေလိမ့်မယ်။', 'Take a whole cake. The children will jump for joy.'] }],
  monk: [
    { ask: ['ဘယ်လို လှူရမလဲ။', 'How do I make an offering?'], say: ['မနက်စောစော ကိုယ်တော်တွေ ဆွမ်းခံကြွချိန်မှာ နှစ်ဖက်လက်နဲ့ ကပ်ပါ။', 'Early, when the monks come on their alms round. Offer it with both hands.'] },
    { ask: ['ပရိက္ခရာရှစ်ပါးက ဘာတွေလဲ။', 'What are the eight requisites?'], say: ['သင်္ကန်းသုံးထည်၊ သပိတ်၊ ခါးပန်း၊ သင်တုန်း၊ အပ်၊ ရေစစ်။', 'Three robes, a bowl, a belt, a razor, a needle and a water strainer.'] }],
  cart: [
    { ask: ['ဘယ်အချိန်ထိ ရောင်းလဲ။', 'How late do you sell?'], say: ['ကုန်တဲ့အထိပေါ့။ ကုန်မှ အိမ်ပြန်ရမှာ။', 'Till it’s gone. Then I can go home.'] },
    { ask: ['လုပ်နည်း ပြောပြပါလား။', 'What’s the recipe?'], say: ['ပြောပြရင် ဘေးက လှည်းလည်း လုပ်မှာပေါ့။', 'If I told you, the next cart would have it too.'] }],
  betel: [
    { ask: ['ဘယ်သူတွေ လာဝယ်လဲ။', 'Who are your customers?'], say: ['ဆိုက်ကားသမားတွေ၊ ကားသမားတွေ။ ဒီလမ်းအကြောင်း ငါ အကုန်သိတယ်။', 'Trishaw men and drivers. I know everything about this street.'] }],
  stall: [
    { ask: ['ဘယ်က ယူလာတာလဲ။', 'Where does it come from?'], say: ['မြစ်ဟိုဘက်ကမ်းက။ မနက်လေးနာရီ လှေနဲ့ ရောက်တယ်။', 'Across the river. It comes by boat at four in the morning.'] }],
};

/** What the traders at the landmarks know, by where they stand. */
export const PLACES: Record<string, Topic[]> = {
  hill: [
    { ask: ['တောင်ပေါ် ဘယ်လို တက်ရမလဲ။', 'How do I get up the hill?'], say: ['အမိုးပါတဲ့ လှေကားက လမ်းလျှောက်တက်။ ဆိုင်ကယ်၊ ကားနဲ့ဆို ကားလမ်းက ကွေ့တက်။', 'Walk up the covered stairway. With a motorbike or a car, take the winding road.'] },
    { ask: ['ဘာ ဝယ်သွားသင့်လဲ။', 'What should I take up?'], say: ['ဘုရားတင်ဖို့ ပန်းနဲ့ ရေတစ်ဘူး။ လှေကားက ရှည်တယ်။', 'Flowers for the Buddha and a bottle of water. It’s a long stair.'] }],
  top: [
    { ask: ['ဘယ်ကနေ ကြည့်ရင် အလှဆုံးလဲ။', 'Where is the best view?'], say: ['လက်ရန်းနားသွား။ တောင်ဘက်မှာ နန်းတော်နဲ့ ကျုံး၊ အနောက်ဘက်မှာ မြစ်။', 'Go to the railing. The palace and the moat are to the south, the river to the west.'] },
    { ask: ['ဘယ်အချိန် လာရင် ကောင်းလဲ။', 'When is the best time to come?'], say: ['နေဝင်ချိန်ပေါ့။ လေလေးကလည်း တဖြူးဖြူးနဲ့။', 'Sunset, of course, with the breeze coming up.'] }],
  zegyo: [
    { ask: ['ဈေးချိုက ဘယ်လောက် ကြီးလဲ။', 'How big is Zegyo?'], say: ['လေးထပ်။ တစ်နေ့တည်းနဲ့ မနှံ့ဘူး။ ပုဆိုးလိုချင်ရင် အပေါ်ထပ် တက်။', 'Four floors. You will not see it all in a day. For a longyi, go upstairs.'] },
  ],
  yadanarbon: [
    { ask: ['ဒီဈေးမှာ ဘာကောင်းလဲ။', 'What is good here?'], say: ['ညနေဆို မုန့်ဆိုင်တွေ စည်တယ်။ ဗိုက်ဟာထားခဲ့။', 'The snack stalls, towards evening. Come hungry.'] },
  ],
  kaingdan: [
    { ask: ['ဒီသစ်သီးတွေ ဘယ်က လာတာလဲ။', 'Where is the fruit from?'], say: ['ရှမ်းပြည်က ကားနဲ့ ညတွင်းချင်း ရောက်တယ်။ မနက်အစောဆုံး လာဝယ်။', 'Down from the Shan hills by truck, overnight. Come first thing in the morning.'] },
  ],
  patheingyi: [
    { ask: ['ရန်ကင်းတောင် ဘယ်လို သွားရမလဲ။', 'How do I get to Yankin Hill?'], say: ['ဒီလမ်းမအတိုင်း အရှေ့ကို တည့်တည့်သွား။ လှေကားလည်း ရှိတယ်၊ ကားလမ်းလည်း ရှိတယ်။', 'Straight on east along the main road. There are stairs, and a road for cars.'] },
  ],
  ubein: [
    { ask: ['တံတားက ဘာနဲ့ ဆောက်ထားတာလဲ။', 'What is the bridge made of?'], say: ['ကျွန်းတိုင်တွေချည်းပဲ။ နန်းတော်ဟောင်းက သစ်တွေလို့ ပြောကြတယ်။ နှစ် ၁၇၀ လောက် ရှိပြီ။', 'All teak. They say it came from an old palace. It’s about 170 years old.'] },
    { ask: ['နေဝင်ချိန် လှလား။', 'Is it pretty at sunset?'], say: ['အလှဆုံးပဲ။ လူရိပ်တွေ တံတားပေါ် တန်းနေတာ ကြည့်ရုံနဲ့ တန်တယ်။', 'There’s nothing like it. The people crossing turn to shadows on the bridge.'] }],
};

/** Things anyone in town can tell you. */
export const TOWN: Topic[] = [
  { ask: ['နန်းတော်က ဘယ်မှာလဲ။', 'Where is the palace?'], say: ['မြောက်ဘက်ကို တည့်တည့်သွား။ ကျုံးရေပြင်ကြီး မြင်ရင် ရောက်ပြီ။', 'Straight north. When you see the wide moat, you’re there.'] },
  { ask: ['ဘယ်မှာ လျှောက်လည်ရမလဲ။', 'What should I see here?'], say: ['မနက်စောစော မြစ်ကမ်းဈေး။ ညနေဆို မန္တလေးတောင်ပေါ်က နေဝင်ချိန်။', 'The riverside market early. In the evening, sunset from Mandalay Hill.'] },
  { ask: ['ဒီမြို့မှာ နေတာ ကြာပြီလား။', 'Have you always lived here?'], say: ['မွေးကတည်းက။ မန္တလေးသားက မန္တလေးမှာပဲ သေတယ်။', 'Since I was born. Mandalay people stay in Mandalay.'] },
  { ask: ['ရောင်းကောင်းလား။', 'How’s business?'], say: ['တစ်နေ့ကောင်း တစ်နေ့ဆိုးပေါ့။ မင်းလာတော့ ကောင်းသွားပြီ။', 'Some days good, some bad. Better now you’re here.'] },
];

export const LATE: T2 = ['ညဉ့်နက်နေပြီ။ ဒါပေမဲ့ မင်းအတွက် ရောင်းပေးမယ်။', 'It’s late. But for you, I’m still open.'];
export const COLD: T2 = ['ဟင်း… ဝယ်မှာလား။ ငွေ အရင်ပြ။', 'Hm… Are you buying? Money first.'];
export const THANKS: T2[] = [['ကျေးဇူးပါ။ နောက်လည်း လာပါဦး။', 'Thank you. Come again.'], ['အဆင်ပြေပါစေ။', 'I hope it serves you well.'], ['ဒီနေ့ ဈေးဦးပေါက်ပဲ။ ကံကောင်းပါစေ။', 'My first sale today. Good luck to you.']];
export const EATING: T2[] = [['ဖြည်းဖြည်းစား။ ပူတယ်နော်။', 'Slowly, it’s hot.'], ['ဘယ်လိုလဲ။ ကောင်းလား။', 'Well? Is it good?'], ['ထပ်ယူဦးမလား။', 'Will you have some more?']];
