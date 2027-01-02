import type { T2 } from '../living/missions';
import type { MoodId } from '../mood/slot';

// What the guide says. Plain words and keys; index.ts decides when.

export type StepId = 'look' | 'walk' | 'go' | 'use' | 'map' | 'journal';

export interface Lesson {
  id: StepId;
  title: T2;
  text: T2;
  /** Keys to show, by KeyboardEvent.code and what is printed on them. They light up while held. */
  keys?: [code: string, cap: string][];
  /** While the map or the journal it opened is on the screen. */
  shut?: T2;
}

export const LESSONS: Lesson[] = [
  { id: 'look', title: ['ပတ်ကြည့်ပါ', 'Look around'], text: ['mouse ကို ဖိထားပြီး ဘယ်ညာ ဆွဲပါ။ ဘီးလှိမ့်ရင် အနီးအဝေး ပြောင်းမယ်။', 'Hold the mouse button and drag left or right. The wheel zooms.'] },
  { id: 'walk', title: ['လမ်းလျှောက်ပါ', 'Walk'], text: ['ဒီခလုတ်တွေကို ဖိထားပြီး လျှောက်ပါ။ Shift ပါ တွဲဖိရင် ပြေးမယ်။', 'Hold these keys to walk. Hold Shift as well to run.'], keys: [['KeyW', 'W'], ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'], ['ShiftLeft', 'Shift']] },
  { id: 'go', title: ['ရွှေရောင်မြှားဆီ သွားပါ', 'Follow the gold arrow'], text: ['မြှားက အခုသွားရမယ့်နေရာကို ပြတယ်။ ဘာလုပ်ရမလဲကို ညာဘက်အပေါ်မှာ အမြဲရေးထားတယ်။', 'It points to where you are needed. What to do there is always written at the top right.'] },
  { id: 'use', title: ['E နှိပ်ပြီး လုပ်ပါ', 'Press E to do it'], text: ['အနားကပ်ပြီး E နှိပ်ပါ။ လူဆို စကားပြောမယ်၊ ပစ္စည်းဆို ကောက်မယ်၊ သုံးမယ်။ mouse နဲ့ click လုပ်လည်း ရတယ်။', 'Go up close and press E to talk, pick up or use. A click works too.'], keys: [['KeyE', 'E']] },
  { id: 'map', title: ['မြေပုံကြည့်ပါ', 'Open the map'], text: ['M နှိပ်ရင် ရွာတွေ၊ မန္တလေးနဲ့ ကိုယ်ရောက်နေတဲ့နေရာကို မြင်ရမယ်။', 'M shows the villages, Mandalay and where you are.'], shut: ['M ထပ်နှိပ်ပြီး ပိတ်ပါ', 'Press M again to close it'], keys: [['KeyM', 'M']] },
  { id: 'journal', title: ['မှတ်စုစာအုပ် ဖွင့်ပါ', 'Open your journal'], text: ['J ထဲမှာ ဇာတ်လမ်းနဲ့ လုပ်စရာအားလုံး ရှိတယ်။', 'J holds the stories and everything there is to do.'], shut: ['တစ်ခုခုကို click လုပ်ရင် လမ်းပြမယ်။ J ထပ်နှိပ်ပြီး ပိတ်ပါ', 'Click one to be shown the way. Press J again to close'], keys: [['KeyJ', 'J']] },
];

/** Every key worth knowing, for the page. */
export const KEYS: [caps: string[], what: T2][] = [
  [['W', 'A', 'S', 'D'], ['လမ်းလျှောက် (Shift နဲ့ဆို ပြေး)', 'Walk (with Shift, run)']],
  [['Mouse'], ['ဖိဆွဲရင် ပတ်ကြည့်၊ click ရင် လုပ်စရာပေါ်', 'Drag to look, click a thing to act on it']],
  [['E'], ['စကားပြော၊ ကောက်၊ သုံး၊ ယာဉ်ပေါ်ကဆင်း', 'Talk, pick up, use, get off']],
  [['M'], ['မြေပုံကြီး', 'Big map']],
  [['J'], ['မှတ်စုစာအုပ်၊ လုပ်စရာအားလုံး', 'Journal: everything there is to do']],
  [['B'], ['အိတ်', 'Bag']],
  [['V'], ['မြင်ကွင်းပြောင်း', 'Change the view']],
  [['K'], ['အိမ်ပြန်အိပ်', 'Go home and sleep']],
  [['Esc'], ['မီနူး: ဆက်တင်၊ သိမ်း၊ ဘဝပြောင်း', 'Menu: settings, save, Game Mood']],
];

export const DRIVING: { text: T2; keys: [caps: string[], what: T2][] } = {
  text: ['ရပ်ထားတဲ့ ဆိုင်ကယ်၊ ဆိုက်ကား၊ ကားကို click လုပ်ပြီး ယူစီးလို့ရတယ်။ မန္တလေးကို တံတားကနေ မောင်းသွားလို့ရတယ်။', 'Click a parked motorbike, trishaw or car to borrow it. Mandalay is across the bridge.'],
  keys: [
    [['W', 'S'], ['သွား၊ ဘရိတ်', 'Go, brake']],
    [['A', 'D'], ['ကွေ့', 'Steer']],
    [['Space'], ['လက်ဘရိတ်', 'Handbrake']],
    [['T'], ['Taxi ဖွင့်/ပိတ်: ဖွင့်ထားမှ ခရီးသည် ခေါ်မယ်', 'Taxi on or off: passengers ask only while it is on']],
    [['E'], ['ဆင်း', 'Get off']],
  ],
};

/** Where to begin in each game mood. */
export const FIRST: Record<MoodId, T2> = {
  free: ['ကြိုက်တာ လုပ်ပါ။ J နှိပ်ရင် လယ်စိုက်၊ ကားပြိုင်၊ ဈေးရောင်း စတာတွေကို ရွေးပြီး တန်းသွားလို့ရတယ်။', 'Do as you like. Press J to pick farming, racing, trading and more, and go straight there.'],
  dreams: ['အဖိုးကို ဆိုက်ကားပေါ်တင်ပြီး မြှားအတိုင်း နင်းပါ။ J နှိပ်ရင် အိပ်မက်စာအုပ် ဖွင့်မယ်။', 'Take Grandpa in the trishaw and follow the arrows. J opens his notebook of dreams.'],
  farm: ['ပျိုးစည်းကောက်ပြီး စပါးစိုက်ပါ။ O နှိပ်ရင် လယ်က သူ့ဘာသာ အလုပ်လုပ်မယ်။', 'Pick up the seedlings and plant rice. Press O and the farm works by itself.'],
  bell: ['သဇင်ရွာ လက်ဖက်ရည်ဆိုင်က ဦးဖိုးသာနဲ့ စကားပြောပါ။', 'Talk to U Phoe Thar at Thazin’s tea stall.'],
  paint: ['ဦးစိန်ဝင်းနဲ့ စကားပြောပြီး အဖွဲ့ရွေးပါ။ ပွဲထဲမှာ mouse နဲ့ ချိန်၊ click နဲ့ ပစ်။', 'Talk to U Sein Win and pick a side. In the match, aim with the mouse and click to shoot.'],
  race: ['ဂိုဒေါင်က သူငယ်ချင်းတွေနဲ့ စကားပြောပြီး ပြိုင်ပါ။ W သွား၊ Shift အရှိန်တင်၊ ကွေ့ရင်း Space။', 'Talk to your friends at the garage, then race. W to go, Shift for speed, Space in a bend.'],
  zombie: ['နေ့ခင်းမှာ လက်နက်ရှာပါ။ ညဘက် Space နဲ့ ရိုက်၊ F နဲ့ ရှောင်။', 'Look for weapons by day. At night Space strikes and F dodges.'],
};
