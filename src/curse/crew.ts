import type { Resident, Spot } from '../open/residents';
import type { Look } from '../thazin/avatar';
import type { P2 } from '../trip/layout';

// More of the village and the town, for the mood in which every one of them
// has to be brought home. They live by the same routine as everybody else.

const man = (shirt: string, longyi: string, hat = false): Look => ({ outfit: 'longyi', shirt, longyi, hat });
const woman = (shirt: string, longyi: string): Look => ({ outfit: 'longyi', shirt, longyi, model: 'woman' });
const auntie = (shirt: string, longyi: string): Look => ({ outfit: 'longyi', shirt, longyi, model: 'auntie' });
const HELLO: Record<'thazin' | 'mandalay', [string, string]> = { thazin: ['နေကောင်းလား။', 'Are you well?'], mandalay: ['ဘာကူညီရမလဲ။', 'Can I help you?'] };
const one = (id: string, my: string, en: string, role: [string, string], look: Look, spot: Spot, town = false): Resident =>
  ({ id, name: [my, en], role, look, spot, hello: HELLO[town ? 'mandalay' : 'thazin'], topics: [], ...(town ? { hours: [6, 20] } : {}) });

export const VILLAGERS: Resident[] = [
  one('tz1', 'ကိုမျိုး', 'Ko Myo', ['လက်သမား', 'carpenter'], man('#a8c0d8', '#4a3a2a'), 'walk1'),
  one('tz2', 'မစု', 'Ma Su', ['ပန်းစိုက်သူ', 'grows flowers'], woman('#e8a0b0', '#3a4a6a'), 'yard6'),
  one('tz3', 'ဦးလှမောင်', 'U Hla Maung', ['လှေသမား', 'boatman'], man('#c9d2c0', '#5a3b2a', true), 'walk4'),
  one('tz4', 'ဒေါ်တင်', 'Daw Tin', ['မုန့်သည်', 'sells snacks'], auntie('#d9a066', '#5a2f4a'), 'walk2'),
  one('tz5', 'ကိုဖြိုး', 'Ko Phyo', ['လယ်သမား', 'farmer'], man('#7d93a8', '#3e4f3a', true), 'walk3'),
  one('tz6', 'မဝင်း', 'Ma Win', ['အပ်ချုပ်သူ', 'seamstress'], woman('#f0d9a0', '#7a2a4a'), 'yard12'),
  one('tz7', 'ဒေါ်ကြည်', 'Daw Kyi', ['ဆေးမြစ်သည်', 'sells herbs'], auntie('#8fae7c', '#6a2a3a'), 'yard28'),
  one('tz8', 'ကိုမိုး', 'Ko Moe', ['နွားကျောင်းသား', 'cowherd'], man('#c4462f', '#2f3f5a'), 'walk0'),
  one('tz9', 'ဦးဘိုသက်', 'U Bo Thet', ['ပန်းပဲဆရာ', 'blacksmith'], man('#6b4a3a', '#2c2a2a'), 'walk1'),
];

export const TOWNSPEOPLE: Resident[] = [
  one('mt1', 'ကိုအောင်', 'Ko Aung', ['ဆိုက်ကားဆရာ', 'trishaw driver'], man('#5a7a9a', '#4a3a2a'), 'yard0', true),
  one('mt2', 'မနွယ်', 'Ma Nwe', ['စာရေးမ', 'shop clerk'], woman('#f7f7f2', '#2a5a3a'), 'yard0', true),
  one('mt3', 'ဦးကျော်', 'U Kyaw', ['ကုန်သည်', 'trader'], man('#b89c6a', '#2f2f3f'), 'yard0', true),
  one('mt4', 'ဒေါ်စန်း', 'Daw San', ['ဈေးသည်', 'market seller'], auntie('#c9785e', '#2d3b52'), 'yard0', true),
  one('mt5', 'မခိုင်', 'Ma Khaing', ['သူနာပြု', 'nurse'], woman('#dfe7ea', '#8a2a3a'), 'yard0', true),
];
/** Where the townspeople stand by day, along the streets near the river. */
export const TOWN_AT: P2[] = [{ x: 104, z: 3 }, { x: 118, z: 5.5 }, { x: 134, z: 2 }, { x: 90, z: 2.5 }, { x: 148, z: 5 }];
