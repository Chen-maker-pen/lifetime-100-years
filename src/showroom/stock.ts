import { specOf, type Style } from '../drive/cars';

// What is for sale, and for how much, in the game's own money: about what two
// or three good harvests bring for the smallest, and years of work for the
// fastest. Plain data.

export type T2 = [string, string];
export interface Model { style: Style; name: T2; about: T2; price: number; seats: number; }

export const STOCK: Model[] = [
  { style: 'micro', name: ['မြို့တွင်းကား အသေး', 'Micro car'], about: ['ကျဉ်းတဲ့လမ်းထဲ ဝင်လွယ်၊ ရပ်လွယ်', 'Slips down any lane and parks anywhere'], price: 240_000, seats: 4 },
  { style: 'wagon', name: ['ဝက်ဂွန်', 'Station wagon'], about: ['မန္တလေးမှာ အများဆုံးမြင်ရတဲ့ကား။ ပစ္စည်းလည်း ဆံ့တယ်', 'The one every second family in Mandalay drives'], price: 320_000, seats: 5 },
  { style: 'hatch', name: ['ဟက်ချ်ဘက်', 'Hatchback'], about: ['ပေါ့ပါးပြီး အကွေ့ကောင်းတယ်', 'Light, and happy in a bend'], price: 390_000, seats: 5 },
  { style: 'van', name: ['ဗင်ကား', 'Van'], about: ['တစ်ရွာလုံး တင်လို့ရတယ်', 'Room for half the village'], price: 460_000, seats: 9 },
  { style: 'sedan', name: ['ဆလွန်းကား', 'Sedan'], about: ['ငြိမ်ငြိမ်လေး စီးရတဲ့ ရုံးသွားကား', 'Quiet, smooth, right for the office'], price: 540_000, seats: 5 },
  { style: 'pickup', name: ['ပစ်ကပ်', 'Pickup truck'], about: ['ဆန်အိတ်လည်းတင်၊ လမ်းကြမ်းလည်းသွား', 'Carries rice sacks and shrugs at bad roads'], price: 620_000, seats: 5 },
  { style: 'mpv', name: ['မိသားစုကား', 'Family MPV'], about: ['ထိုင်ခုံသုံးတန်း၊ ဘုရားဖူးထွက်ဖို့ အကောင်းဆုံး', 'Three rows of seats, made for pilgrimages'], price: 680_000, seats: 7 },
  { style: 'suv', name: ['SUV', 'SUV'], about: ['မြင့်မြင့်မားမား၊ မြို့ရော တောရော', 'Sits high, in town or out of it'], price: 780_000, seats: 5 },
  { style: 'offroad', name: ['တောတက်ကား', 'Off-roader'], about: ['လမ်းမရှိတဲ့နေရာ သွားဖို့ ဆောက်ထားတာ', 'Built for where the road stops'], price: 950_000, seats: 5 },
  { style: 'coupe', name: ['ကူပေး', 'Coupe'], about: ['တံခါးနှစ်ပေါက်၊ ပုံလှလှ၊ အရှိန်ကောင်းကောင်း', 'Two doors, long nose, quick feet'], price: 1_150_000, seats: 2 },
  { style: 'convertible', name: ['အမိုးဖွင့်ကား', 'Convertible'], about: ['ဧရာဝတီလေကို ခေါင်းပေါ်က ဖြတ်တိုက်ခိုင်းပါ', 'Nothing between you and the river wind'], price: 1_300_000, seats: 2 },
  { style: 'muscle', name: ['မာဆယ်ကား', 'Muscle car'], about: ['အင်ဂျင်ကြီးကြီး၊ နောက်ဘီး လျှောလွယ်တယ်', 'A big engine, and a tail that likes to slide'], price: 1_500_000, seats: 2 },
  { style: 'luxsuv', name: ['ဇိမ်ခံ SUV', 'Luxury SUV'], about: ['လမ်းပေါ်မှာ လူတိုင်း လမ်းဖယ်ပေးတဲ့ကား', 'Everyone makes way for it'], price: 1_800_000, seats: 5 },
  { style: 'limo', name: ['လီမိုဇင်း', 'Limousine'], about: ['မင်္ဂလာဆောင်လည်း ငှားလို့ရတဲ့ အရှည်ကြီး', 'As long as a wedding procession'], price: 2_300_000, seats: 8 },
  { style: 'sport', name: ['စပို့ကား', 'Sports car'], about: ['နိမ့်တယ်၊ ကျယ်တယ်၊ မြန်တယ်', 'Low, wide and very fast'], price: 2_900_000, seats: 2 },
  { style: 'hyper', name: ['ဟိုက်ပါကား', 'Hypercar'], about: ['မြို့ထဲမှာ ဒီထက်မြန်တာ မရှိဘူး', 'There is nothing faster in the city'], price: 5_000_000, seats: 2 },
];

export const COLOURS: { hex: string; name: T2 }[] = [
  { hex: '#f0efea', name: ['အဖြူ', 'White'] },
  { hex: '#17191c', name: ['အနက်', 'Black'] },
  { hex: '#9aa1a6', name: ['ငွေရောင်', 'Silver'] },
  { hex: '#a8181c', name: ['အနီ', 'Red'] },
  { hex: '#17407e', name: ['အပြာ', 'Blue'] },
  { hex: '#1f5a3a', name: ['အစိမ်း', 'Green'] },
  { hex: '#e0a812', name: ['ရွှေဝါ', 'Golden yellow'] },
  { hex: '#c8551a', name: ['လိမ္မော်', 'Orange'] },
];

/** Bars from 0 to 1 for the price card, all measured against the fastest car here. */
export function bars(style: Style): { name: T2; k: number; text: string }[] {
  const s = specOf(style);
  return [
    { name: ['အမြန်ဆုံး', 'Top speed'], k: s.top / 50, text: `${Math.round(s.top * 3.6)} km/h` },
    { name: ['ဆွဲအား', 'Pull'], k: s.pull / 12.4, text: '' },
    { name: ['အကွေ့', 'Cornering'], k: s.corner / 12, text: '' },
    { name: ['လမ်းကြမ်း', 'Rough ground'], k: s.rough / 0.9, text: '' },
  ];
}
