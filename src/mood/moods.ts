import { beginCurse, createCurse } from '../curse';
import { beginDreams, createDreams } from '../dreams';
import { createFarmLife } from '../farmlife';
import { beginFree, createFree } from '../free';
import { beginPaint, createPaint } from '../paint';
import { beginRace, createRace } from '../race';
import { mood as current } from './slot';
import type { Mood } from './types';

// The moods on the Game Mood menu, in order.

export const MOODS: Mood[] = [
  {
    id: 'free', stories: 'side', grow: 180, image: 'moods/free.jpg', begin: beginFree, create: createFree,
    title: ['စိတ်ကြိုက်ဘဝ', 'Free Play'],
    line: ['ကိုယ်လုပ်ချင်တာ ကိုယ်လုပ်', 'Do whatever you like'],
    about: [
      'လယ်စိုက်၊ ကားပြိုင်၊ ဈေးရောင်းဈေးဝယ်လုပ်၊ မှင်သေနတ်ပစ်၊ ပိုက်ဆံရှာ။ အားလုံး အစကတည်းက လုပ်လို့ရတယ်။ ဇာတ်လမ်း ကစားချင်တဲ့အချိန် ဝင်၊ မကစားချင်တော့ရင် ပြန်ထွက်။',
      'Farm, race, trade, play paint matches and earn money, all from the first minute. Step into the story when you feel like it, and out again when you do not.'],
  },
  {
    id: 'dreams', stories: 'side', grow: 180, image: 'moods/dreams.jpg', begin: beginDreams, create: createDreams,
    title: ['အဖိုးရဲ့ အိပ်မက် ၅ ခု', 'Grandpa’s Five Dreams'],
    line: ['အသက် ၁၀၀ မွေးနေ့ပွဲကို အတူသွားမယ်', 'All the way to a hundredth birthday'],
    about: [
      'အဖိုးက ၉၉ နှစ်။ မလုပ်ခဲ့ရတဲ့ အိပ်မက် ၅ ခု ရှိတယ်။ သူ့ကို တင်ပြီး မန္တလေးကို ပတ်၊ အိပ်မက်တွေ တစ်ခုချင်း ဖြည့်ပေးပါ။ အမြန်မလိုဘူး။',
      'Grandpa is ninety-nine, with five dreams he never got round to. Take him along, and make them come true one by one. There is no hurry.'],
  },
  {
    id: 'farm', stories: 'side', grow: 180, image: 'moods/farm.jpg', create: createFarmLife,
    title: ['လယ်သမားဘဝ', 'Farming Life'],
    line: ['စိုက်၊ ရိတ်၊ ရောင်း၊ ပျော်', 'Plant it, sell it, enjoy it'],
    about: [
      'စပါးကို ခဏလေးနဲ့ ရိတ်ရမယ်။ ရွာမှာ ဒါမှမဟုတ် မြို့တက်ရောင်း၊ လယ်မြေတွေ ထပ်ဝယ်၊ ညဘက် မန္တလေးမှာ ပျော်။',
      'Rice ripens in minutes. Sell in the village or in town, buy more land, and spend the night out in Mandalay.'],
  },
  {
    id: 'bell', stories: 'all', image: 'moods/bell.jpg',
    title: ['သဇင်ခေါင်းလောင်း', 'The Bell of Thazin'],
    line: ['ရွာရဲ့ ဇာတ်လမ်းကြီး', 'The village’s own story'],
    about: [
      'ပျောက်နေတဲ့ ခေါင်းလောင်းနဲ့ အိမ်က ထွက်သွားတဲ့ အစ်ကို။ မင်းရဲ့ စကားတွေက ဇာတ်သိမ်း ခြောက်မျိုးထဲက တစ်ခုကို ရွေးမယ်။',
      'A silent bell and a brother who left home. What you say decides which of six endings you reach.'],
  },
  {
    id: 'paint', stories: 'none', image: 'moods/paint.jpg', begin: beginPaint, create: createPaint,
    title: ['မှင်ရည်သေနတ်', 'Paint Match'],
    line: ['တစ်ချက်ထိရင် ထွက်၊ နောက်ဆုံးကျန်သူ နိုင်', 'One hit and you’re out'],
    about: [
      'မန္တလေးမြို့ထဲမှာ သူငယ်ချင်းတွေနဲ့ အဖွဲ့ခွဲပြီး မှင်ရည်သေနတ် ပစ်ကြမယ်။ အမိုးပေါ်တွေ တက်၊ စနိုက်ပါ ရှာ၊ ဆိုင်ကယ်နဲ့ ကားနဲ့ လိုက်ဖမ်း။',
      'Split into teams with your friends in the middle of Mandalay. Climb to the rooftops, find the sniper, and give chase by motorbike or car.'],
  },
  {
    id: 'race', stories: 'side', image: 'moods/race.jpg', begin: beginRace, create: createRace,
    title: ['ကျုံးဘုရင်', 'Kings of the Moat Road'],
    line: ['ပြိုင်၊ ငြင်း၊ ရယ်၊ ထပ်ပြိုင်', 'Race, argue, laugh, race again'],
    about: [
      'သူငယ်ချင်းတွေနဲ့ လက်ဖက်ရည်ဖိုး လောင်းပြီး စပြိုင်တာက ဂိုဒေါင်တစ်လုံးလုံးကို ကယ်ရတဲ့ပွဲ ဖြစ်သွားတယ်။ ဆိုင်ကယ်ပွဲ ၃ ပွဲ၊ ကားပွဲ ၃ ပွဲ။ မိုးရေထဲမှာ သူငယ်ချင်းလား၊ အနိုင်လား ရွေးရမယ်။',
      'A race for the tea bill turns into a race to save the garage. Three on motorbikes, three in cars, friends who never stop arguing, and one wet road where you must choose between a friend and the win.'],
  },
  {
    id: 'zombie', stories: 'none', image: 'moods/zombie.jpg', begin: beginCurse, create: createCurse,
    title: ['ကျိန်စာသင့်ရွာ', 'The Cursed Village'],
    line: ['နေ့ခင်း လူကောင်း၊ ညဘက် zombie', 'Kind by day, zombies by night'],
    about: [
      'စုန်းမကြီးရဲ့ ကျိန်စာကနေ မင်းတစ်ယောက်ပဲ လွတ်ခဲ့တယ်။ နေ့ခင်း လက်နက်နဲ့ စွမ်းအားတွေ ရှာ၊ ညဘက် တိုက်၊ ဆရာတော်ကို ကယ်၊ ရွာနဲ့ မြို့က လူတိုင်းကို လူပြန်ဖြစ်စေပြီး တစ်ရွာလုံးနဲ့ စုန်းမကြီးကို ရင်ဆိုင်ပါ။ ၅ ခါ ရှုံးရင် အစကနေ ပြန်စ။',
      'Only you escaped the witch’s curse. Arm yourself by day, fight by night, free the Sayadaw, turn everyone in village and town human again, then face the witch with all of them beside you. Lose five times and it all begins again.'],
  },
];

export const playing = MOODS.find((m) => m.id === current)!;
