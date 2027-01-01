import type { T2 } from '../living/missions';
import type { Style } from '../drive/cars';
import type { Look } from '../thazin/avatar';

// Who races, and who only talks about it.

export type FriendId = 'bobo' | 'chaw' | 'lone' | 'sein' | 'thiha' | 'ye' | 'thet';
export interface Friend { name: T2; role: T2; color: string; look: Look; /** What they race in. */ car?: Style; }

export const FRIENDS: Record<FriendId, Friend> = {
  bobo: { name: ['ဘိုဘို', 'Bo Bo'], role: ['ငယ်သူငယ်ချင်း၊ ပါးစပ်အမြန်ဆုံး', 'your oldest friend, fastest mouth in town'], color: '#c8321e', car: 'hatch',
    look: { outfit: 'longyi', model: 'man', shirt: '#c8321e', longyi: '#26364f', hat: false, skin: '#a9714c' } },
  chaw: { name: ['ချောစု', 'Chaw Su'], role: ['စက်ပြင်ဆရာမ', 'the mechanic, and she knows it'], color: '#1f8a8a', car: 'coupe',
    look: { outfit: 'longyi', model: 'woman', shirt: '#1f8a8a', longyi: '#3a2430', hat: false, skin: '#b9835c' } },
  lone: { name: ['ဖိုးလုံး', 'Phoe Lone'], role: ['ဒိုင်လူကြီး (ကိုယ့်ဘာသာ ခန့်ထား)', 'the referee, self-appointed'], color: '#d9a21e', car: 'mpv',
    look: { outfit: 'longyi', model: 'farmer', shirt: '#d9a21e', longyi: '#4a2f1e', hat: false, build: 1.18, skin: '#a06a45' } },
  sein: { name: ['ဦးစိန်ဝင်း', 'U Sein Win'], role: ['ချောစုရဲ့အဖေ၊ ပြိုင်ကားသမားဟောင်း', 'Chaw Su’s father, who used to race'], color: '#8a8f96', car: 'convertible',
    look: { outfit: 'longyi', model: 'elder', shirt: '#dfe3e6', longyi: '#3a4a3c', old: true, hat: false } },
  thiha: { name: ['သီဟ', 'Thiha'], role: ['ကားပြခန်းပိုင်ရှင့်သား', 'the showroom owner’s son'], color: '#e8b80c', car: 'sport',
    look: { outfit: 'longyi', model: 'man', shirt: '#17181c', longyi: '#5a1626', hat: false, skin: '#c1906b' } },
  ye: { name: ['ရဲကြီး', 'Ye Gyi'], role: ['သီဟရဲ့လူ', 'does what Thiha says'], color: '#3b3f46', car: 'muscle',
    look: { outfit: 'longyi', model: 'farmer', shirt: '#3b3f46', longyi: '#22242a', hat: false, skin: '#8f5d3e' } },
  // the player's grandfather, who only comes along in Grandpa's five dreams (src/dreams)
  thet: { name: ['အဖိုးသက်ရှည်', 'Grandpa Thet Shay'], role: ['အသက် ၉၉ နှစ်၊ အိပ်မက် ၅ ခု', 'ninety-nine, with five dreams to go'], color: '#b0703a',
    look: { outfit: 'longyi', model: 'elder', shirt: '#ece4d2', longyi: '#2f4f63', old: true, hat: false, build: 0.94, skin: '#94633f' } },
};
