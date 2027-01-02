import type { T2 } from '../living/missions';
import { FRIENDS } from '../race/friends';
import type { Look } from '../thazin/avatar';

// Who comes to the paint match: the friends from the garage, and four more.
// Grandpa and the four he lost to as a boy (src/dreams/mud.ts) play only in the
// match that is theirs.

export type ElderId = 'phoe' | 'myint' | 'kyi' | 'thaung';
export type MateId = 'bobo' | 'chaw' | 'lone' | 'thiha' | 'ye' | 'thuzar' | 'zin' | 'yin' | 'toe' | 'thet' | ElderId;
export interface Mate {
  name: T2; look: Look;
  /** What people know them for. */
  way: T2;
  /** How steady their hand is, 0..1. */
  eye: number;
  /** Runs at people, waits for them, likes to be high up, cannot leave a motorbike alone, or never stirs at all. */
  habit: 'rush' | 'wait' | 'roof' | 'ride' | 'still';
  /** A shirt of their own over the team's colours. */
  cloth?: string;
  /** Metres they can see, where that is less than others. */
  near?: number;
  /** Metres a second on foot. */
  legs?: number;
  /** Rides a round of stops, from the first minute to the last. */
  bus?: boolean;
  /** Talks before shooting, once. */
  haggles?: boolean;
}
const old = (id: 'bobo' | 'chaw' | 'lone' | 'thiha' | 'ye') => ({ name: FRIENDS[id].name, look: FRIENDS[id].look });

export const MATES: Record<MateId, Mate> = {
  bobo: { ...old('bobo'), way: ['အော်ရင်း ပြေးဝင်တတ်တယ်', 'runs in shouting'], eye: 0.42, habit: 'rush' },
  chaw: { ...old('chaw'), way: ['လက်အငြိမ်ဆုံး', 'the steadiest hands'], eye: 0.82, habit: 'wait' },
  lone: { ...old('lone'), way: ['ပုံးတွေနောက်မှာ ပုန်းတယ်၊ ဗိုက်တော့ ပေါ်နေတယ်', 'hides behind drums, mostly'], eye: 0.38, habit: 'wait' },
  thiha: { ...old('thiha'), way: ['ဆိုင်ကယ်ပေါ်က မဆင်းဘူး', 'won’t get off the motorbike'], eye: 0.6, habit: 'ride' },
  ye: { ...old('ye'), way: ['အမိုးပေါ်က စောင့်တယ်', 'waits on a roof'], eye: 0.7, habit: 'roof' },
  thuzar: { name: ['မသူဇာ', 'Thuzar'], way: ['ဘယ်က လာမှန်း မသိရဘူး', 'comes from where you aren’t looking'], eye: 0.72, habit: 'rush',
    look: { outfit: 'longyi', model: 'woman', shirt: '#7a3f86', longyi: '#2c3a30', hat: false, skin: '#bb8660', face: { long: 0.5, hair: 1, flower: true, cheer: 0.3 } } },
  zin: { name: ['ကိုဇင်', 'Ko Zin'], way: ['အပြေးသမား', 'quick on their feet'], eye: 0.5, habit: 'rush',
    look: { outfit: 'longyi', model: 'man', shirt: '#4a7a5a', longyi: '#33302c', hat: false, skin: '#9c6846', face: { long: 0.6, hair: 2, cheer: 0.8, tall: 1.03 } } },
  yin: { name: ['မယဉ်', 'Ma Yin'], way: ['အမြင့်ကြိုက်တယ်', 'likes a high place'], eye: 0.66, habit: 'roof',
    look: { outfit: 'longyi', model: 'woman', shirt: '#c9788a', longyi: '#3c4a6a', hat: false, skin: '#a87250', face: { round: 0.7, hair: 3, flower: true, cheer: 1, tall: 0.97 } } },
  toe: { name: ['ကိုတိုး', 'Ko Toe'], way: ['ဆိုင်ကယ်နဲ့ လိုက်ဖမ်းတတ်တယ်', 'gives chase by motorbike'], eye: 0.48, habit: 'ride',
    look: { outfit: 'longyi', model: 'farmer', shirt: '#8a7a3a', longyi: '#2f3f52', hat: false, skin: '#8e5c3d', face: { strong: 0.8, hair: 1, moustache: true, cheer: 0.4 } } },
  thet: { name: FRIENDS.thet.name, look: FRIENDS.thet.look, way: ['ရှစ်ဆယ်နှစ် စောင့်ခဲ့တယ်', 'has waited eighty years for this'], eye: 0.4, habit: 'rush', legs: 2.9 },
  phoe: { name: ['ဦးဖိုးသာ', 'U Phoe Thar'], way: ['ရွာလူကြီး ဆိုတာ မမေ့စေဘူး', 'won’t let you forget who the village elder is'], eye: 0.55, habit: 'rush', legs: 2.7,
    look: { outfit: 'longyi', shirt: '#f1ede2', longyi: '#4b3a2c', jacket: '#b89c6a', old: true, hat: false, skin: '#a06a45', build: 1.08, face: { strong: 0.8, moustache: true, wrap: '#e9a7b4', cheer: 0 } } },
  myint: { name: ['ဦးမြင့်', 'U Myint'], way: ['ဆိုင်ကယ်ပေါ်က မဆင်းဘူး၊ မှတ်တိုင်တိုင်းမှာ ရပ်တယ်', 'never gets off the motorbike, and stops at every stop'], eye: 0.45, habit: 'ride', bus: true,
    look: { outfit: 'longyi', shirt: '#f1ede2', longyi: '#3a2a1a', jacket: '#6a7a8a', old: true, hat: false, skin: '#8e5c3d', build: 0.92, face: { long: 0.9, glasses: true, tall: 1.03, cheer: 0.7 } } },
  kyi: { name: ['ဦးအောင်ကြီး', 'U Aung Gyi'], way: ['ကျောက်ရုပ်လို မလှုပ်ဘူး', 'stands as still as one of the statues he carves'], eye: 0.7, habit: 'still', cloth: '#a8a49a', near: 15,
    look: { outfit: 'longyi', shirt: '#a8a49a', longyi: '#8f8b82', jacket: '#9c988e', old: true, hat: false, skin: '#b08a68', face: { long: 0.4, strong: 0.5, beard: true, moustache: true, cheer: -0.6 } } },
  thaung: { name: ['ဦးဘသောင်း', 'U Ba Thaung'], way: ['မပစ်ခင် ဈေးဆစ်တယ်', 'haggles first, and shoots later'], eye: 0.5, habit: 'wait', legs: 2.7, haggles: true,
    look: { outfit: 'longyi', shirt: '#f1ede2', longyi: '#2f3f5a', jacket: '#5a4a3a', old: true, hat: false, skin: '#b07a55', build: 1.16, face: { round: 1, wrap: '#efd27a', tall: 0.96, cheer: 1 } } },
};
export const ELDERS: ElderId[] = ['phoe', 'myint', 'kyi', 'thaung'];
/** Everyone who comes of an afternoon. */
export const MATE_IDS = (Object.keys(MATES) as MateId[]).filter((id) => id !== 'thet' && !ELDERS.includes(id as ElderId));
export const nameOf = (id: MateId) => MATES[id].name.join(' · ');

/** Shouted in the middle of it. */
export type Cry = 'go' | 'got' | 'out' | 'near' | 'seen' | 'ride' | 'last' | 'won' | 'lost';
export const CRIES: Record<Cry, T2[]> = {
  go: [['အဆင်သင့်ပဲ! သွားမယ်!', 'Ready! Let’s go!'], ['ငါ့နောက် လိုက်ခဲ့!', 'Follow me!'], ['ပုန်းပြီး သွားကြ!', 'Keep your heads down!']],
  got: [['မှန်ပြီ!', 'Got one!'], ['မှင်ဆိုးပေးလိုက်ပြီ!', 'Painted!'], ['အင်္ကျီ လျှော်ပေါ့!', 'Enjoy the laundry!'], ['တစ်ယောက် လျော့ပြီ!', 'One fewer!']],
  out: [['အား! ငါ့အင်္ကျီအသစ်!', 'Ah! My new shirt!'], ['ထိပြီ ထိပြီ! ထွက်ပြီ!', 'I’m hit, I’m hit! I’m out!'], ['အေးစက်နေတာပဲ!', 'Ugh, it’s cold!'], ['မမျှတဘူး! ငါ ဖိနပ်စီးနေတာ!', 'No fair! I was fixing my sandal!'], ['ဒါ မှင်လား၊ ငရုတ်ဆီလား!', 'Is this paint, or chilli oil?']],
  near: [['ဟိတ်! လွဲတယ်!', 'Ha! Missed!'], ['နီးတယ်နော်!', 'That was close!']],
  seen: [['ဟိုမှာ!', 'Over there!'], ['တွေ့ပြီ!', 'I see one!'], ['ရှေ့မှာ ရှိတယ်!', 'Up ahead!']],
  ride: [['ဆိုင်ကယ်နဲ့ ပြေးပြီ!', 'Getting away on the bike!'], ['ဖမ်းနိုင်ရင် ဖမ်း!', 'Catch me if you can!']],
  last: [['ငါတစ်ယောက်ပဲ ကျန်တော့တယ်!', 'I’m the only one left!']],
  won: [['နိုင်ပြီ!', 'We won!']],
  lost: [['နောက်တစ်ပွဲ ထပ်ကစားမယ်!', 'Again! One more!']],
};

/** What some of them shout in place of that. */
export const OWN: Partial<Record<MateId, Partial<Record<Cry | 'stop' | 'deal' | 'nodeal' | 'sold', T2[]>>>> = {
  thet: {
    go: [['ရှစ်ဆယ်နှစ် စောင့်ခဲ့ရတာ! သွားမယ်!', 'I’ve waited eighty years! Charge!']],
    got: [['ရှစ်ဆယ်နှစ်အကြွေး ကျေပြီ!', 'That’s eighty years paid back!'], ['မြင်လား! ငါ ပစ်တာ! ငါ!', 'Did you see? That was me! Me!']],
    seen: [['ဟိုကောင်! ငယ်ငယ်ကအတိုင်း ပြေးနေတုန်း!', 'There’s the rascal! Runs just as he did at eight!']],
    out: [['အေးစက်နေတာပဲ! …ရွှံ့ထက်တော့ သန့်တယ်!', 'That’s cold! …Cleaner than mud, though!']],
    last: [['ငါတစ်ယောက်ပဲ ကျန်တော့တယ်! …အရင်ကလည်း ဒီလိုပဲ!', 'I’m the only one left! …Just like old times!']],
    won: [['နိုင်ပြီ! နိုင်ပြီ! ငါတို့ နိုင်ပြီ!', 'We won! We won! We WON!']],
  },
  phoe: {
    go: [['ရွာလူကြီးနောက် လိုက်ခဲ့ကြ!', 'Follow your village elder!']],
    seen: [['ငါက ရွာလူကြီးနော်! ပစ်ရဲလား!', 'I am the village elder! You wouldn’t dare!']],
    got: [['လူကြီးကို လေးစားရမယ်ကွ!', 'Respect your elders!']],
    out: [['ငါက ရွာလူကြီးနော်! …အခုတော့ အပြာရောင် ရွာလူကြီး။', 'I’m the village elder! …The blue one, now.']],
    won: [['ရှစ်နှစ်ဆက်!', 'Eight years running!']],
  },
  myint: {
    go: [['ကားထွက်ပြီ! မှတ်တိုင်တိုင်း ရပ်မယ်!', 'Bus leaving! Calling at all stops!']],
    ride: [['ကားထွက်ပြီ! မှတ်တိုင်တိုင်း ရပ်မယ်!', 'Bus leaving! Calling at all stops!']],
    stop: [['မှတ်တိုင်! ဆင်းမယ့်သူ ရှိလား!', 'Bus stop! Anyone getting off?'], ['နောက်ကို တိုး! နောက်ကို တိုး!', 'Move along to the back, please!']],
    got: [['လက်မှတ် ဖြတ်ပြီးပြီ!', 'Ticket punched!']],
    out: [['မဆင်းဘူး! …ကောင်းပြီ၊ ဆုံးမှတ်တိုင် ရောက်ပြီ။', 'I’m not getting off! …All right. Last stop.']],
  },
  kyi: {
    got: [['ကျောက်ရုပ်ကို ကျောမခိုင်းနဲ့!', 'Never turn your back on a statue!']],
    out: [['ငါ မျက်တောင် ခတ်မိတာလား!', 'Was it because I blinked?']],
    last: [['…', '…']],
  },
  thaung: {
    deal: [['မပစ်နဲ့ဦး! အရင်ပစ်ခွင့်ကို ၂,၀၀၀ နဲ့ ရောင်းမယ်!', 'Don’t shoot! I’ll sell you the first shot for 2,000!']],
    nodeal: [['ဈေးတောင် မဆစ်ရသေးဘူး!', 'We hadn’t even agreed a price!']],
    sold: [['ဈေးမတည့်ဘူး! ငါ အရင်ပစ်မယ်!', 'No deal! Then I’ll shoot first!']],
    got: [['ရောင်းပြီးပစ္စည်း ပြန်မလဲပါ!', 'No refunds!']],
    out: [['လျှော်ဖိုး ၅၀၀ ပေးရမယ်!', 'That’ll be 500 for the laundry!']],
  },
  bobo: { seen: [['ဟိုရုပ်တုက မျက်တောင်ခတ်တယ်! …မဟုတ်ဘူးလား။', 'That statue just blinked! …Didn’t it?']] },
};
/** One of theirs, or of everybody's. */
export const cryOf = (id: MateId, what: Cry, own: boolean): T2[] => (own && OWN[id]?.[what]) || CRIES[what];
