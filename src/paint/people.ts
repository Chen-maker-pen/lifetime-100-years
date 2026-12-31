import type { T2 } from '../living/missions';
import { FRIENDS } from '../race/friends';
import type { Look } from '../thazin/avatar';

// Who comes to the paint match: the friends from the garage, and four more.

export type MateId = 'bobo' | 'chaw' | 'lone' | 'thiha' | 'ye' | 'thuzar' | 'zin' | 'yin' | 'toe';
export interface Mate {
  name: T2; look: Look;
  /** What people know them for. */
  way: T2;
  /** How steady their hand is, 0..1. */
  eye: number;
  /** Runs at people, waits for them, likes to be high up, or cannot leave a motorbike alone. */
  habit: 'rush' | 'wait' | 'roof' | 'ride';
}
const old = (id: 'bobo' | 'chaw' | 'lone' | 'thiha' | 'ye') => ({ name: FRIENDS[id].name, look: FRIENDS[id].look });

export const MATES: Record<MateId, Mate> = {
  bobo: { ...old('bobo'), way: ['အော်ရင်း ပြေးဝင်တတ်တယ်', 'runs in shouting'], eye: 0.42, habit: 'rush' },
  chaw: { ...old('chaw'), way: ['လက်အငြိမ်ဆုံး', 'the steadiest hands'], eye: 0.82, habit: 'wait' },
  lone: { ...old('lone'), way: ['ပုံးတွေနောက်မှာ ပုန်းတယ်၊ ဗိုက်တော့ ပေါ်နေတယ်', 'hides behind drums, mostly'], eye: 0.38, habit: 'wait' },
  thiha: { ...old('thiha'), way: ['ဆိုင်ကယ်ပေါ်က မဆင်းဘူး', 'won’t get off the motorbike'], eye: 0.6, habit: 'ride' },
  ye: { ...old('ye'), way: ['အမိုးပေါ်က စောင့်တယ်', 'waits on a roof'], eye: 0.7, habit: 'roof' },
  thuzar: { name: ['မသူဇာ', 'Thuzar'], way: ['ဘယ်က လာမှန်း မသိရဘူး', 'comes from where you aren’t looking'], eye: 0.72, habit: 'rush',
    look: { outfit: 'longyi', model: 'woman', shirt: '#7a3f86', longyi: '#2c3a30', hat: false, skin: '#bb8660' } },
  zin: { name: ['ကိုဇင်', 'Ko Zin'], way: ['အပြေးသမား', 'quick on their feet'], eye: 0.5, habit: 'rush',
    look: { outfit: 'longyi', model: 'man', shirt: '#4a7a5a', longyi: '#33302c', hat: false, skin: '#9c6846' } },
  yin: { name: ['မယဉ်', 'Ma Yin'], way: ['အမြင့်ကြိုက်တယ်', 'likes a high place'], eye: 0.66, habit: 'roof',
    look: { outfit: 'longyi', model: 'woman', shirt: '#c9788a', longyi: '#3c4a6a', hat: false, skin: '#a87250' } },
  toe: { name: ['ကိုတိုး', 'Ko Toe'], way: ['ဆိုင်ကယ်နဲ့ လိုက်ဖမ်းတတ်တယ်', 'gives chase by motorbike'], eye: 0.48, habit: 'ride',
    look: { outfit: 'longyi', model: 'farmer', shirt: '#8a7a3a', longyi: '#2f3f52', hat: false, skin: '#8e5c3d' } },
};
export const MATE_IDS = Object.keys(MATES) as MateId[];
export const nameOf = (id: MateId) => MATES[id].name.join(' · ');

/** Shouted in the middle of it. */
export const CRIES: Record<'go' | 'got' | 'out' | 'near' | 'seen' | 'ride' | 'last' | 'won' | 'lost', T2[]> = {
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
