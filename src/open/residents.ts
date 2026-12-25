import type { P2 } from './homefield';
import { fenceZ, frontZ, SHAPES, toWorld, type Home } from './homefield';
import type { Look } from '../thazin/avatar';

// Who lives in the villages, where they are found and what they talk about.
// Text only (Burmese first, then English); people.ts puts them in the world.

export interface Topic { ask: [string, string]; say: [string, string]; }
/** A place in a village: tea stall seat, well, pagoda, bus stop, a house's yard or veranda, or a walk along a lane. */
export type Spot = 'tea' | 'tea2' | 'keeper' | 'well' | 'pagoda' | 'green' | 'stop' | `yard${number}` | `porch${number}` | `walk${number}`;
export interface Resident {
  id: string;
  name: [string, string];
  role: [string, string];
  look: Look;
  spot: Spot;
  hello: [string, string];
  topics: Topic[];
  /** Town people keep one spot between these hours; villagers follow the routine for theirs (src/living/routines.ts). */
  hours?: [number, number];
}

const L = {
  man: (shirt: string, longyi: string, hat = false): Look => ({ outfit: 'longyi', shirt, longyi, hat }),
  woman: (shirt: string, longyi: string): Look => ({ outfit: 'longyi', shirt, longyi, model: 'woman' }),
  elder: (jacket: string, longyi: string): Look => ({ outfit: 'longyi', shirt: '#f1ede2', longyi, jacket, old: true }),
};
const way = (my: string, en: string): Topic => ({ ask: ['ဒီကနေ ဘယ်သွားလို့ရလဲ။', 'Where can I go from here?'], say: [my, en] });
const about = (my: string, en: string): Topic => ({ ask: ['ဒီရွာအကြောင်း ပြောပြပါ။', 'Tell me about this village.'], say: [my, en] });
const work = (my: string, en: string): Topic => ({ ask: ['ဘာအလုပ် လုပ်နေတာလဲ။', 'What are you working on?'], say: [my, en] });

export const RESIDENTS: Record<string, Resident[]> = {
  thazin: [
    { id: 'aye', name: ['ဒေါ်အေး', 'Daw Aye'], role: ['လက်ဖက်ရည်ဆိုင်ရှင်', 'runs the tea stall'], look: L.woman('#c9785e', '#2d3b52'), spot: 'keeper',
      hello: ['လာ၊ ထိုင်။ ရေနွေးကြမ်းက အလကား။', 'Come, sit. The green tea is free.'], topics: [
        about('သဇင်ရွာက အရင်က အိမ်ဆယ်လုံးပဲ ရှိတာ။ အခု တောင်ပိုင်းနဲ့ အရှေ့တန်းပါ ပေါင်းရင် အိမ်ငါးဆယ်ကျော်ပြီ။', 'Thazin was ten houses once. With the south quarter and the east row it is over fifty now.'),
        way('ရွာမြောက်ဘက်ထွက်ရင် ကားလမ်းမကြီး။ ညောင်ပင်ရွာက အနီးဆုံး။', 'Go out the north end to the main road. Nyaung Pin is the nearest village.')] },
    { id: 'phoe', name: ['ဦးဖိုးသာ', 'U Phoe Thar'], role: ['ရွာလူကြီး', 'village elder'], look: L.elder('#b89c6a', '#4b3a2c'), spot: 'tea',
      hello: ['မင်းက မြစ်နားက အိမ်ကလေးပဲ။ ကြီးလာလိုက်တာ။', 'You’re the child from the house by the river. How you’ve grown.'], topics: [
        { ask: ['စေတီက ဘယ်လောက်ကြာပြီလဲ။', 'How old is the pagoda?'], say: ['ငါ့အဖိုးလက်ထက်ကတည်းကပဲ။ လပြည့်နေ့တိုင်း တစ်ရွာလုံး ဆီမီးထွန်းကြတယ်။', 'Since my grandfather’s time. On every full moon the whole village lights oil lamps there.'] },
        { ask: ['အကြံလေး တစ်ခု ပေးပါဦး။', 'Any advice for me?'], say: ['အချိန်က ငွေထက် တန်ဖိုးရှိတယ်။ လူတွေနဲ့ စကားပြောဖို့ အချိန်ချန်ထား။', 'Time is worth more than money. Keep some of it for talking with people.'] }] },
    { id: 'hla', name: ['မလှ', 'Ma Hla'], role: ['ရေခပ်နေ', 'drawing water'], look: L.woman('#8fae7c', '#5a2f4a'), spot: 'well',
      hello: ['ရေတွင်းက နွေမှာတောင် မခန်းဘူး။', 'This well doesn’t run dry even in summer.'], topics: [
        work('အိမ်က ရေအိုးတွေ ဖြည့်မလို့။ ပြီးရင် ကောက်စိုက်ဆင်းမယ်။', 'Filling the pots at home, then I’m going down to plant rice.'),
        { ask: ['ကူသယ်ပေးရမလား။', 'Can I help you carry it?'], say: ['ကျေးဇူးပဲ။ ဒါပေမဲ့ နင့်လယ်ကို အရင် ရေလောင်းဦး။', 'Thank you. But go and water your own field first.'] }] },
    { id: 'kyaw', name: ['ကိုကျော်', 'Ko Kyaw'], role: ['လမ်းလျှောက်နေ', 'out for a walk'], look: L.man('#7d93a8', '#5a3b2a'), spot: 'walk0',
      hello: ['ဘယ်လဲဟေ့။ စားပြီးပြီလား။', 'Where are you off to? Have you eaten?'], topics: [
        way('အရှေ့တန်းဘက် လမ်းလျှောက်ကြည့်။ လယ်ကွင်းကို ပတ်လို့ရတယ်။', 'Walk the east row. You can go right round the paddies.'),
        { ask: ['မြို့ကို ရောက်ဖူးလား။', 'Have you been to town?'], say: ['ရောက်ဖူးတာပေါ့။ တိုက်အမြင့်ကြီးတွေ တိုးလာလိုက်တာ၊ မော့ကြည့်ရင်း လည်ပင်းညောင်းတယ်။', 'Of course. So many tall buildings now, my neck aches from looking up.'] }] },
    // home again once the main story brings him (src/living/bell.ts)
    { id: 'nl2', name: ['ကိုနေလင်း', 'Ko Nay Lin'], role: ['မင်းအစ်ကို', 'your brother'], look: L.man('#c9b27a', '#3a2a3a'), spot: 'green',
      hello: ['ဒီမြေနံ့ကို ဆယ်နှစ်လုံးလုံး လွမ်းခဲ့တာ။', 'Ten years I missed the smell of this earth.'], topics: [] },
    { id: 'nu', name: ['ဒေါ်နု', 'Daw Nu'], role: ['အိမ်ရှေ့မှာ', 'at her gate'], look: L.woman('#e0b84a', '#6a2a3a'), spot: 'yard20',
      hello: ['အိမ်ပေါ် တက်ခဲ့လေ။ တံခါး ဖွင့်ထားတယ်။', 'Go on up into the house. The door is open.'], topics: [
        { ask: ['တကယ် ဝင်လို့ရလား။', 'May I really go in?'], say: ['ရတာပေါ့။ ရွာမှာ တံခါးပိတ်ထားတဲ့အိမ် မရှိပါဘူး။', 'Of course. No house in this village keeps its door shut.'] },
        about('ညနေဆို ကလေးတွေ စေတီရင်ပြင်မှာ ဆော့ကြတယ်။', 'In the evening the children play on the pagoda green.')] },
    { id: 'tun', name: ['ကိုထွန်းလင်း', 'Ko Tun Lin'], role: ['လယ်သမား', 'farmer'], look: L.man('#e9e2d0', '#3e4f3a', true), spot: 'walk6',
      hello: ['ဒီနှစ် စပါး ကောင်းတယ်။ မိုးမှန်လို့။', 'Good rice this year. The rain came on time.'], topics: [
        work('လယ်ကန်သင်းတွေ လိုက်ကြည့်နေတာ။ ပေါက်ရင် ရေကုန်ရော။', 'Checking the bunds. One break and all the water is gone.'),
        { ask: ['ဆန်ကို ဘယ်မှာ ရောင်းလဲ။', 'Where do you sell your rice?'], say: ['ရွာဈေးက လွယ်တယ်။ မန္တလေးက ဈေးပိုကောင်းတယ်။', 'The village market is easy. Mandalay pays better.'] }] },
  ],
  nyaungpin: [
    { id: 'np1', name: ['ဦးစံမောင်', 'U San Maung'], role: ['ထန်းတက်သမား', 'toddy climber'], look: L.man('#d8cdb4', '#3e4f3a'), spot: 'tea',
      hello: ['မောလာပြီလား။ ထန်းရည်ချိုလေး သောက်သွားဦး။', 'Tired? Have a cup of sweet toddy juice.'], topics: [
        work('မနက်တိုင်း ထန်းပင် သုံးဆယ် တက်တယ်။ ပြီးရင် ထန်းလျက်ချက်တယ်။', 'I climb thirty palms every morning, then boil the juice into jaggery.'),
        about('ရွာအဝင်က ညောင်ပင်ကြီးကို စွဲပြီး ညောင်ပင်ရွာလို့ ခေါ်တာ။', 'It’s named after the big banyan that stood at the gate.')] },
    { id: 'np2', name: ['ဒေါ်ခင်စိန်', 'Daw Khin Sein'], role: ['ဆိုင်ရှင်', 'keeps the stall'], look: L.woman('#c97aa0', '#3a5a5a'), spot: 'keeper',
      hello: ['လက်ဖက်သုပ် စားမလား။', 'Will you have some tea-leaf salad?'], topics: [
        way('တောင်ကြားလမ်းအတိုင်း ဆက်သွားရင် ကျောက်တိုင်ရွာ။ ခြေလျင်ဆို ဝေးတယ်။ ဂိတ်မှာ ကားစောင့်။', 'Over the pass is Kyauk Taing. It’s far on foot; take the bus from the stop.'),
        about('ကားဖြတ်တိုင်း ဖုန်ထလွန်းလို့ အိမ်တွေကို လမ်းနဲ့ ဝေးဝေး ရွှေ့ထားကြတာ။', 'The buses raised so much dust that we moved our houses well back from the road.')] },
    { id: 'np3', name: ['မစန်း', 'Ma San'], role: ['ရေခပ်နေ', 'at the well'], look: L.woman('#5a7a9a', '#7a2a4a'), spot: 'well',
      hello: ['သဇင်ရွာကလား။ ငါ့အစ်မ အဲဒီမှာ နေတယ်။', 'From Thazin? My sister lives there.'], topics: [
        way('ရွာလမ်းအတိုင်း ထွက်ရင် ကားမှတ်တိုင်။ သဇင်ရွာက အရှေ့ဘက်မှာ။', 'The lane leads out to the bus stop. Thazin is east along the road.')] },
    { id: 'np4', name: ['ကိုဝင်း', 'Ko Win'], role: ['လမ်းလျှောက်နေ', 'walking the lane'], look: L.man('#b8463a', '#2f3f5a', true), spot: 'walk1',
      hello: ['ရွာထဲ လျှောက်ကြည့်လေ။ ခွေးတွေ မကိုက်ဘူး။', 'Have a wander. The dogs don’t bite.'], topics: [
        way('ရွာနောက်ဘက်က လမ်းကွေ့ကို လိုက်ရင် ဒီကိုပဲ ပြန်ရောက်တယ်။', 'Follow the back lane and it brings you round here again.')] },
  ],
  kyauktaing: [
    { id: 'kt1', name: ['ဦးအောင်ကြီး', 'U Aung Gyi'], role: ['ကျောက်ဆစ်ဆရာ', 'stone carver'], look: L.elder('#8a7a5a', '#4a3a5a'), spot: 'pagoda',
      hello: ['ဖြည်းဖြည်း လျှောက်။ ဒီကျောက်တွေက မင်းထက် အသက်ကြီးတယ်။', 'Walk slowly. These stones are older than you.'], topics: [
        about('တောင်ပေါ်က ကျောက်တိုင်တစ်တိုင်ကို လှည်းခြောက်စီးနဲ့ ချလာပြီး ရွာတည်ခဲ့တာ။', 'The founders brought one stone pillar down the hill on six carts and built the village round it.'),
        work('စေတီခြေရင်းက ကျောက်ပြားတွေ ပြန်ဆစ်နေတာ။', 'Recutting the slabs at the foot of the pagoda.')] },
    { id: 'kt2', name: ['ဒေါ်မြ', 'Daw Mya'], role: ['ယက္ကန်းသည်', 'weaver'], look: L.woman('#efe0f0', '#5e4a7a'), spot: 'yard3',
      hello: ['လက်ယက်လုံချည် ကြည့်မလား။', 'Care to see some handwoven longyi?'], topics: [
        work('လုံချည်တစ်ထည် ယက်ရင် လေးရက်ကြာတယ်။ အကွက်စိပ်ရင် တစ်ပတ်။', 'One longyi takes four days. A week if the checks are fine.')] },
    { id: 'kt3', name: ['ကိုသန့်', 'Ko Thant'], role: ['လက်ဖက်ရည်သောက်နေ', 'having tea'], look: L.man('#f7f7f2', '#2a4a3a'), spot: 'tea',
      hello: ['ထိုင်လေ။ ကားက နာရီဝက်နေမှ လာမှာ။', 'Sit. The bus won’t be here for a while.'], topics: [
        way('ကန်ဦးရွာက ဆင်ခြေလျှောအောက်မှာ။ အဲဒီကလွန်ရင် တံတားကြီး။', 'Kan Oo is down the slope. After that, the big bridge.')] },
    { id: 'kt4', name: ['မသီတာ', 'Ma Thida'], role: ['ဈေးသည်', 'on her way to market'], look: L.woman('#e0b84a', '#7a2a2a'), spot: 'walk0',
      hello: ['ငှက်ပျောသီး ဝယ်မလား။ ဒီမနက်ကမှ ခုတ်တာ။', 'Bananas? Cut only this morning.'], topics: [
        { ask: ['ဒီနေ့ ရောင်းကောင်းလား။', 'Good sales today?'], say: ['ကားတစ်စီး ရပ်ရင် ကုန်သွားတာပဲ။', 'When a bus stops, everything goes.'] }] },
  ],
  kanoo: [
    { id: 'ko1', name: ['ဦးလှဖေ', 'U Hla Pe'], role: ['တံငါ', 'fisherman'], look: L.man('#c9d2c0', '#4a3a5a', true), spot: 'tea',
      hello: ['မြစ်ရေ ကျပြီ။ ငါး ပေါတယ်။', 'The river is falling. Plenty of fish.'], topics: [
        way('တံတားကို လမ်းလျှောက် ဖြတ်လို့ရတယ်။ အလယ်မှာ ရပ်ပြီး မြစ်ကို ကြည့်သွား။', 'You can cross the bridge on foot. Stop in the middle and look at the river.'),
        work('ပိုက်တွေ ဖာနေတာ။ ညနေ လှေထွက်မယ်။', 'Mending nets. The boat goes out this evening.')] },
    { id: 'ko2', name: ['ဒေါ်သိန်း', 'Daw Thein'], role: ['ဆိုင်ရှင်', 'keeps the stall'], look: L.woman('#a8c0d8', '#5a4632'), spot: 'keeper',
      hello: ['ငါးဖယ်ကြော် ပူပူလေး ရှိတယ်။', 'I have hot fried fishcakes.'], topics: [
        about('ကန်ကြီး အစွန်းမှာ တည်လို့ ကန်ဦးလို့ ခေါ်တာ။ အခုတော့ ကန်က လယ်ဖြစ်သွားပြီ။', 'Kan Oo means the head of the lake. The lake is paddies now.')] },
    { id: 'ko3', name: ['မအိ', 'Ma Ei'], role: ['ကျောင်းဆရာမ', 'schoolteacher'], look: L.woman('#f7f7f2', '#2a5a3a'), spot: 'green',
      hello: ['မင်္ဂလာပါ။ ရွာကို လာလည်တာလား။', 'Mingalaba. Are you visiting?'], topics: [
        { ask: ['ကျောင်းသား ဘယ်နှယောက်ရှိလဲ။', 'How many pupils do you have?'], say: ['သုံးဆယ့်ကိုးယောက်။ မိုးတွင်းဆို တဝက်ပဲ လာနိုင်တယ်။', 'Thirty-nine. In the rains only half can get here.'] }] },
  ],
  ywathit: [
    { id: 'yt1', name: ['ကိုဇော်', 'Ko Zaw'], role: ['ဆိုင်ကယ်ပြင်ဆရာ', 'motorbike mechanic'], look: L.man('#3a5a8a', '#2f2f2f'), spot: 'yard2',
      hello: ['ဘီးပေါက်တာလား။', 'Got a puncture?'], topics: [
        about('ရွာသစ်က တံတားဖွင့်မှ တည်တာ။ မြို့နီးတော့ တိုက်အိမ်တွေ များလာတယ်။', 'Ywa Thit was built after the bridge opened. Close to town, so more brick houses every year.'),
        way('မြောက်ဘက်ဆက်သွားရင် ဇီးကုန်း၊ ပြီးရင် မန္တလေး။', 'North is Zee Kone, then Mandalay.')] },
    { id: 'yt2', name: ['ဒေါ်နွယ်', 'Daw Nwe'], role: ['ဆိုင်ရှင်', 'keeps the stall'], look: L.woman('#d9a066', '#3e4f3a'), spot: 'keeper',
      hello: ['လက်ဖက်ရည် ကျဆိမ့်လား၊ ပေါ့ဆိမ့်လား။', 'Tea strong or light?'], topics: [
        { ask: ['မြို့က ဘယ်လိုလဲ။', 'What is town like?'], say: ['ဆူတယ်၊ ပူတယ်၊ ဒါပေမဲ့ ပျင်းစရာ မကောင်းဘူး။', 'Loud, hot and never dull.'] }] },
    { id: 'yt3', name: ['ဦးမြင့်', 'U Myint'], role: ['အငြိမ်းစား ကားဆရာ', 'retired bus driver'], look: L.elder('#6a7a8a', '#3a2a1a'), spot: 'tea',
      hello: ['ဒီလမ်းကို နှစ်သုံးဆယ် မောင်းခဲ့တာ။', 'Thirty years I drove this road.'], topics: [
        { ask: ['ဘာအမှတ်ရဆုံးလဲ။', 'What do you remember best?'], say: ['တောင်ကြားလမ်းက မနက်စောစော မြူထဲ ဆင်းရတာ။', 'Coming down off the pass through the early mist.'] }] },
  ],
  zeekone: [
    { id: 'zk1', name: ['ဒေါ်ဥမ္မာ', 'Daw Ohmar'], role: ['ဇီးယိုသည်', 'makes plum jam'], look: L.woman('#b8463a', '#2f3f5a'), spot: 'keeper',
      hello: ['ဇီးယို မြည်းကြည့်ပါဦး။', 'Taste some plum jam.'], topics: [
        about('ဇီးပင်တွေ ပေါလို့ ဇီးကုန်းတဲ့။ ဆောင်းဆို လမ်းတစ်လျှောက် ဇီးလှန်းထားတာချည်းပဲ။', 'Zee Kone, the plum mound. In winter the whole lane is spread with drying plums.')] },
    { id: 'zk2', name: ['ကိုမင်း', 'Ko Min'], role: ['ပန်းရန်ဆရာ', 'bricklayer'], look: L.man('#d8cdb4', '#5a4632', true), spot: 'walk1',
      hello: ['မနက်ဖြန် မြို့မှာ အထပ်ဆယ့်ငါးထပ်တိုက် ဆက်တက်ရမယ်။', 'Tomorrow I’m back on the fifteen-storey block in town.'], topics: [
        work('မန္တလေးမှာ တိုက်မြင့်တွေ ဆောက်နေတာ။ အပေါ်ဆုံးထပ်ကနေ ဒီရွာကို မြင်ရတယ်။', 'Building towers in Mandalay. From the top floor you can see this village.'),
        way('လမ်းအတိုင်း မြောက်ကိုသွားရင် မြို့ကားဂိတ်။', 'Follow the road north to the town bus station.')] },
    { id: 'zk3', name: ['မနီလာ', 'Ma Nilar'], role: ['ရေခပ်နေ', 'at the well'], look: L.woman('#e8d0da', '#6a2a3a'), spot: 'well',
      hello: ['မြို့သွားမလို့လား။ နေပူတယ်နော်။', 'Going to town? Mind the sun.'], topics: [
        { ask: ['ဒီမှာ နေရတာ ပျော်လား။', 'Do you like living here?'], say: ['ပျော်တယ်။ မြို့နဲ့လည်းနီး၊ ညဆို ကြယ်လည်းမြင်ရ။', 'I do. Close to town, and you still see the stars.'] }] },
  ],
  mandalay: [
    { id: 'md1', name: ['ကိုထက်', 'Ko Htet'], role: ['ကျောင်းသား', 'student'], look: L.man('#f7f7f2', '#2a4a3a'), spot: 'yard0', hours: [6.5, 21],
      hello: ['နန်းတော်ကို ရှာနေတာလား။ ဒီလမ်းအတိုင်း မြောက်ဘက်တည့်တည့်။', 'Looking for the palace? Straight north up this street.'], topics: [
        { ask: ['တိုက်မြင့်တွေက ဘာတွေလဲ။', 'What are the tall buildings?'], say: ['ဘဏ်တွေ၊ ဟိုတယ်တွေ၊ ရုံးခန်းတွေ။ အရှေ့ဘက်မှာ အများဆုံး။', 'Banks, hotels, offices. Most are on the east side.'] }] },
    { id: 'md2', name: ['မဝါဝါ', 'Ma War War'], role: ['ပန်းသည်', 'flower seller'], look: L.woman('#e0b84a', '#7a2a4a'), spot: 'yard1', hours: [5.5, 20],
      hello: ['စံပယ်ပန်းလေး ဝယ်သွားပါ။ မွှေးတယ်။', 'Buy some jasmine. It smells lovely.'], topics: [
        { ask: ['ဒီမြို့မှာ ဘယ်မှာ လည်ရမလဲ။', 'Where should I go in town?'], say: ['မနက်ဆို ကမ်းနားဈေး၊ ညနေဆို ကျုံးဘေး။', 'The riverside market in the morning, the palace moat at dusk.'] }] },
    { id: 'md3', name: ['ဦးစိုးလွင်', 'U Soe Lwin'], role: ['ဘဏ်ဝန်ထမ်း', 'bank clerk'], look: L.man('#a8c0d8', '#2f2f3f'), spot: 'yard2', hours: [8, 18.5],
      hello: ['ရုံးဆင်းချိန်မှ လူသူ ပိုများတယ်။', 'It gets busier when the offices close.'], topics: [
        { ask: ['အလုပ်က ဘယ်တိုက်မှာလဲ။', 'Which building do you work in?'], say: ['ဟိုမှန်တိုက်။ ဆယ့်နှစ်ထပ်မြောက်ကနေ မန္တလေးတောင်ကို မြင်ရတယ်။', 'That glass one. From the twelfth floor I can see Mandalay Hill.'] }] },
    { id: 'md4', name: ['ကိုသူရ', 'Ko Thura'], role: ['ကုန်ပို့ခေါင်းဆောင်', 'runs the parcel porters'], look: L.man('#c4462f', '#2f3f5a'), spot: 'yard0', hours: [5, 20],
      hello: ['ခြေမြန်လား။ ပို့စရာတွေ ပုံနေပြီ။', 'Are you quick on your feet? The parcels are piling up.'], topics: [
        { ask: ['ဘယ်လိုအလုပ်လဲ။', 'What is the work?'], say: ['ဈေးက ပစ္စည်းတွေကို မြို့ထဲ လိုက်ပို့တာ။ ဆိုင်ကယ်ရှိရင် ရွာတွေအထိ ပို့လို့ရတယ်။', 'Taking goods from the market round town. With a motorbike, out to the villages too.'] }] },
    { id: 'md5', name: ['ဒေါ်သန်း', 'Daw Than'], role: ['ဆိုင်ခန်းပိုင်ရှင်', 'keeps a market stall'], look: L.woman('#8fae7c', '#5a2f4a'), spot: 'yard0', hours: [4.5, 18.5],
      hello: ['ကြည့်ပါ၊ ရွေးပါ။ ဒီနှစ်ပြီးရင် နားတော့မယ်။', 'Look, choose. After this year I’m retiring.'], topics: [
        { ask: ['ဈေးက ဘယ်အချိန် အစည်ဆုံးလဲ။', 'When is the market busiest?'], say: ['မနက် ခုနစ်နာရီကနေ ကိုးနာရီခွဲ။ နေ့လယ်ဆို လူကျဲသွားပြီ။', 'Seven to half past nine in the morning. By noon it thins out.'] }] },
    { id: 'md6', name: ['မခင်', 'Ma Khin'], role: ['ကိုယ့်ဆိုင်ခန်းက ဈေးသည်', 'keeps your stall'], look: L.woman('#f0d9a0', '#2a5a3a'), spot: 'yard0', hours: [5, 18.5],
      hello: ['စာရင်း ကြည့်မလား။ ဒီနေ့ ရောင်းကောင်းတယ်။', 'Want to see the book? Good sales today.'], topics: [] },
    { id: 'md7', name: ['မောင်ဖြိုး', 'Maung Phyo'], role: ['ကိုယ့်ဆိုင်ခန်းက ကောင်လေး', 'minds your stall'], look: L.man('#5a7a9a', '#4a3a2a'), spot: 'yard0', hours: [6, 18],
      hello: ['ဪ… အစ်ကို ရောက်လာပြီလား။ အိပ်မနေပါဘူး။', 'Oh… you’re here. I wasn’t asleep.'], topics: [] },
    { id: 'md8', name: ['ကိုနေလင်း', 'Ko Nay Lin'], role: ['ရွှေဆိုင်းခတ်သမား', 'gold beater'], look: L.man('#c9b27a', '#3a2a3a'), spot: 'yard0', hours: [6, 20],
      hello: ['(တူသံ မရပ်ဘူး။) …ပြော။', '(The hammer doesn’t stop.) …Speak.'], topics: [
        { ask: ['ရွှေကို ဘယ်လောက်ကြာကြာ ထုရလဲ။', 'How long do you beat it for?'], say: ['ပထမ နာရီဝက်၊ နောက်တစ်ခါ နာရီဝက်၊ ပြီးရင် ငါးနာရီ။ အသက်ရှူရင် လွင့်သွားတဲ့အထိ။', 'Half an hour, then half an hour again, then five hours. Until a breath would carry it away.'] }] },
    { id: 'md9', name: ['ဦးဘသောင်း', 'U Ba Thaung'], role: ['ရှေးဟောင်းပစ္စည်းဆိုင်ရှင်', 'curio dealer'], look: L.elder('#5a4a3a', '#2f3f5a'), spot: 'yard0', hours: [8, 19.5],
      hello: ['ကြည့်ပါ။ မထိပါနဲ့။ ပစ္စည်းတိုင်းမှာ ပိုင်ရှင်ဟောင်း ရှိတယ်။', 'Look, don’t touch. Everything here belonged to someone.'], topics: [
        { ask: ['ဘာတွေ ရောင်းလဲ။', 'What do you sell?'], say: ['လူတွေ မလိုတော့ဘူးလို့ ထင်တဲ့ဟာတွေ။ တစ်ချို့က နှစ်အတော်ကြာမှ ပြန်လာရှာကြတယ်။', 'Things people thought they no longer needed. Some come back for them, years later.'] }] },
  ],
};

/** A few more people in every village, with a word for anyone passing. */
const PASSING: { name: [string, string]; look: Look; spot: Spot; hello: [string, string] }[] = [
  { name: ['ရွာသား', 'A villager'], look: L.man('#8a9a6a', '#4a3a2a', true), spot: 'walk2', hello: ['နေကောင်းလား။ ဒီနေ့ လေလေးတိုက်တော့ နေသာတယ်။', 'How are you? A nice breeze today.'] },
  { name: ['အဘွား', 'Grandmother'], look: { ...L.woman('#e9e2d0', '#5a3b2a'), model: 'grandmother', old: true }, spot: 'yard6', hello: ['ထမင်းစားပြီးပြီလား ကလေး။ အိမ်ပေါ် ဝင်ထိုင်သွားဦး။', 'Have you eaten, child? Come up and sit in the house a while.'] },
  { name: ['လူငယ်', 'A young man'], look: L.man('#c4462f', '#2f3f5a'), spot: 'stop', hello: ['ကားစောင့်နေတာ။ ကားဂိတ်တိုင်ကို နှိပ်ရင် ခရီးစဉ် ရွေးလို့ရတယ်။', 'Waiting for the bus. Click the stop to choose where to ride.'] },
];
for (const [id, list] of Object.entries(RESIDENTS)) {
  if (id === 'mandalay') continue;
  PASSING.forEach((p, i) => {
    if (id === 'thazin' && p.spot === 'stop') return;
    list.push({ id: `${id}-p${i}`, name: p.name, role: ['ရွာသူရွာသား', 'lives here'], look: p.look, spot: p.spot, hello: p.hello, topics: [] });
  });
}

/** What a village offers people to stand at. */
export interface Places {
  lanes: P2[][];
  homes: Home[];
  pagoda: P2; well: P2; tea: P2 & { r: number };
  green: P2;
  stop?: P2;
}
export interface Standing { x: number; z: number; heading: number; sit: boolean; path: P2[] | null; }

/** Heading that faces from one point to another (a figure faces -z at 0). */
export const facing = (a: P2, b: P2) => Math.atan2(-(b.x - a.x), -(b.z - a.z));

export function standAt(spot: Spot, v: Places): Standing | null {
  const n = Number(spot.replace(/\D/g, '') || 0);
  const near = (p: P2, d: number, a: number, sit = false): Standing => {
    const q = { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d };
    return { ...q, heading: facing(q, p), sit, path: null };
  };
  const stall = (lx: number, lz: number, sit: boolean, lookX: number, lookZ: number): Standing => {
    const c = Math.cos(v.tea.r);
    const s = Math.sin(v.tea.r);
    const w = (x: number, z: number) => ({ x: v.tea.x + x * c + z * s, z: v.tea.z - x * s + z * c });
    const q = w(lx, lz);
    return { ...q, heading: facing(q, w(lookX, lookZ)), sit, path: null };
  };
  if (spot === 'keeper') return stall(0.3, 2.15, false, 0.3, 0);
  if (spot === 'tea') return stall(-1.2 + Math.cos(2.4) * 0.8, -0.7 + Math.sin(2.4) * 0.8, true, -1.2, -0.7);
  if (spot === 'tea2') return stall(1.3 + Math.cos(0.6) * 0.8, -0.7 + Math.sin(0.6) * 0.8, true, 1.3, -0.7);
  if (spot === 'well') return near(v.well, 1.45, 0.7);
  if (spot === 'pagoda') return near(v.pagoda, 4.8, 2.2);
  if (spot === 'green') return { ...near(v.green, 6.5, -0.9) };
  if (spot === 'stop') return v.stop ? { x: v.stop.x + 1.1, z: v.stop.z + 0.9, heading: 0, sit: false, path: null } : null;
  if (spot.startsWith('walk')) {
    const path = v.lanes[n % v.lanes.length];
    // stay off the road end of the lane
    return { x: path[1].x, z: path[1].z, heading: 0, sit: false, path: path.slice(1) };
  }
  const h = v.homes[n % Math.max(1, v.homes.length)];
  if (!h) return null;
  const s = SHAPES[h.kind];
  if (spot.startsWith('porch')) {
    const q = toWorld(h, -1.4, s.d / 2 + s.porch * 0.5);
    return { ...q, heading: facing(q, toWorld(h, -1.4, frontZ(s) + 5)), sit: false, path: null };
  }
  const q = toWorld(h, 0.5, fenceZ(s) + 0.75);
  return { ...q, heading: facing(q, toWorld(h, 0.5, fenceZ(s) + 6)), sit: false, path: null };
}
// ဒေါ် is how an older woman is addressed, မ a younger one
for (const list of Object.values(RESIDENTS)) for (const p of list) if (p.name[1].startsWith('Daw ')) p.look.model = 'auntie';
