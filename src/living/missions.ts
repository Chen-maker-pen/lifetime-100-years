import type { TalkChoice, TalkLine } from '../open/people';
import { bellStory } from './bell';
import { JARS, PRICE, STALL, type LivingState } from './state';

// The stories: who has something to ask, what can be answered and what comes
// of it. Every mission is optional, several can be open at once, none has a
// time limit and none closes the open world. Text is Burmese first, then
// English; the engine (index.ts) supplies money, goodwill and the clock.

export type T2 = [string, string];

export interface Ctx {
  readonly s: LivingState;
  name(): string;
  money(): number;
  /** Takes the money if there is enough. */
  pay(n: number, what: T2): boolean;
  /** `from` is whoever hands it over: the notes fly from there into the purse. */
  earn(n: number, what: T2, from?: { x: number; y: number; z: number }): void;
  goodwill(n: number): void;
  toast(text: T2, good?: boolean): void;
  start(id: string, step: string): void;
  go(id: string, step: string): void;
  end(id: string, how: string): void;
  buyBike(papers: boolean): void;
  buyHouse(): void;
  buyStall(keeper: 'fair' | 'cheap'): void;
  /** Writes progress down. */
  keep(): void;
  /** True once the player has mended the veranda floor. */
  mended(): boolean;
  /** Closes the talk for an activity; what `then` returns is said when it is over. */
  play(game: 'gold', then: () => TalkLine | null): void;
}

export interface Mission {
  id: string;
  /** The main story, listed first. */
  main?: boolean;
  title: T2;
  giver: string;
  /** What the journal says before it is taken up. */
  teaser: T2;
  /** Where each step leads: a resident's id, or '@' and a place index.ts knows. */
  steps: Record<string, { at: string | ((c: Ctx) => string); text: T2 | ((c: Ctx) => T2) }>;
  ends: Record<string, T2>;
  /** What can be said to this person about it now. */
  talk(c: Ctx, who: string, say: Say): TalkChoice[];
}

/** A line spoken by the person being talked with. */
export type Say = (my: string, en: string, choices?: TalkChoice[]) => TalkLine;

export const opt = (my: string, en: string, pick: () => TalkLine | null): TalkChoice => ({ my, en, pick });
/** A choice that costs money: greyed out until there is enough. */
export const cost = (c: Ctx, n: number, my: string, en: string, pick: () => TalkLine | null): TalkChoice => ({
  my, en, disabled: c.money() < n, note: c.money() < n ? 'ငွေမလောက်သေး · not enough kyat yet' : undefined, pick,
});
export const later = opt('စဉ်းစားလိုက်ဦးမယ်။', 'Let me think about it.', () => null);
export const ks = (n: number) => `${n.toLocaleString('en-US')} Ks`;

export const MISSIONS: Mission[] = [
  bellStory,
  {
    id: 'alms', giver: 'phoe',
    title: ['မနက်ဦး ဆွမ်း', 'Rice at First Light'],
    teaser: ['ဦးဖိုးသာက မနက်စောစောအကြောင်း ပြောစရာရှိတယ်', 'U Phoe Thar has something to say about early mornings'],
    steps: {
      dawn: { at: '@monks', text: ['မနက် ၅:၁၅ နဲ့ ၇:၁၅ ကြား ဆွမ်းခံကြွလာတဲ့ ကိုယ်တော်တွေကို ဆွမ်းလောင်းပါ။ ရွာတိုင်း၊ မြို့ထဲမှာပါ ကြွတယ်', 'Offer rice to the monks on their round, 05:15 to 07:15, in any village or in town. (Sit at a tea stall to pass the time)'] },
      told: { at: 'phoe', text: ['ဦးဖိုးသာကို ပြန်ပြောပြပါ', 'Tell U Phoe Thar about it'] },
    },
    ends: { done: ['မနက်ဦးဆွမ်း လောင်းပြီးပြီ။ ရွာက မင်းကို မှတ်မိသွားပြီ။', 'You offered rice at first light. The village has noticed you.'] },
    talk(c, who, say) {
      const m = c.s.missions.alms;
      if (who !== 'phoe') return [];
      if (!m) return [opt('ရွာမှာ ဘယ်လို နေရမလဲ။', 'How does one belong in a village?', () => say(
        'မနက်လင်းခါစ ကိုယ်တော်တွေ ဆွမ်းခံကြွတယ်။ တစ်ဇွန်းပဲဖြစ်ဖြစ် လောင်းကြည့်။ ရွာက မင်းကို အဲဒီမှာ စမြင်တာ။',
        'At first light the monks walk for alms. Offer even one spoonful. That is where a village first sees you.', [
          opt('မနက်ဖြန် စောစောထမယ်။', 'I’ll be up early.', () => { c.start('alms', 'dawn'); return null; }), later]))];
      if (m.step === 'told') return [opt('ဆွမ်းလောင်းခဲ့ပြီ။', 'I offered rice to the monks.', () => {
        c.goodwill(3);
        c.end('alms', 'done');
        return say('ကိုယ်တော်တွေက ကျေးဇူးတင်စကား မပြောဘူး မဟုတ်လား။ မှန်တယ်။ ကျေးဇူးတင်ရမှာက ပေးခွင့်ရတဲ့သူပဲ။',
          'They didn’t thank you, did they? That’s right. The one to be thankful is the one who got to give.');
      })];
      return [];
    },
  },
  {
    id: 'sister', giver: 'np3',
    title: ['အစ်မဆီ စကားတစ်ခွန်း', 'A Word for My Sister'],
    teaser: ['ညောင်ပင်ရွာက မစန်း ပါးချင်တဲ့စကား ရှိတယ်', 'Ma San in Nyaung Pin wants a message carried'],
    steps: {
      tell: { at: 'hla', text: ['သဇင်ရွာက မလှကို မစန်းရဲ့စကား ပြောပြပါ', 'Give Ma San’s message to Ma Hla in Thazin'] },
      back: { at: 'np3', text: ['မလှပေးလိုက်တဲ့ ဆေးကို ညောင်ပင်က မစန်းဆီ ပို့ပါ', 'Take Ma Hla’s medicine to Ma San in Nyaung Pin'] },
    },
    ends: {
      truth: ['အမှန်အတိုင်း ပြောခဲ့တယ်။ မစန်း ဆေးသောက်ရပြီး သက်သာလာတယ်။', 'You told the truth. Ma San got her medicine and is mending.'],
      comfort: ['ကျန်းမာတယ်လို့ပဲ ပြောခဲ့တယ်။ မလှ စိတ်အေးသွားတယ်။ မစန်းကတော့ ချောင်းဆိုးတုန်းပဲ။', 'You said she was well. Ma Hla was glad; Ma San is still coughing.'],
    },
    talk(c, who, say) {
      const m = c.s.missions.sister;
      if (who === 'np3') {
        if (!m) return [opt('ဘာမှာလိုက်ချင်လဲ။', 'Any message for your sister?', () => say(
          'ကျန်းမာတယ်လို့ပဲ ပြောပေးပါ။ (ချောင်းဆိုးတယ်။) …ဖုန်မှုန့်ကြောင့်ပါ။ မလှတဲ့၊ မနက်ပိုင်း ရေတွင်းနားမှာ ရှိတတ်တယ်။',
          'Just say I’m well. (She coughs.) …It’s only the dust. Her name is Ma Hla; mornings, she’s by the well.', [
            opt('ပြောပေးမယ်။', 'I’ll tell her.', () => { c.start('sister', 'tell'); return null; }), later]))];
        if (m.step === 'back') return [opt('အစ်မက ဒီဆေးကို ပေးလိုက်တယ်။', 'Your sister sent this medicine.', () => {
          c.earn(6000, ['မစန်းရဲ့ ထန်းလျက်ဖိုး', 'Ma San’s thanks']);
          c.goodwill(6);
          c.end('sister', 'truth');
          return say('ပြောလိုက်တာပဲလား… စိတ်ဆိုးချင်ပေမဲ့ မဆိုးနိုင်ပါဘူး။ သုံးညလောက် မအိပ်ရဘူး။ ကျေးဇူးတင်တယ်။',
            'So you told her… I’d like to be cross, but I can’t. I haven’t slept for three nights. Thank you.');
        })];
      }
      if (who === 'hla' && m?.step === 'tell') return [
        opt('ညီမက ကျန်းမာတယ်လို့ မှာလိုက်တယ်။', 'Your sister says she is well.', () => {
          c.earn(2000, ['မလှပေးတဲ့ မုန့်ဖိုး', 'Snack money from Ma Hla']);
          c.goodwill(1);
          c.end('sister', 'comfort');
          return say('တော်ပါသေးရဲ့။ ညတိုင်း သူ့အတွက် ပူနေတာ။ ရော့၊ မုန့်ဖိုး။', 'Thank goodness. I worry about her every night. Here, buy yourself a snack.');
        }),
        opt('ကျန်းမာတယ်လို့ ပြောခိုင်းတယ်။ ဒါပေမဲ့ ချောင်းတော်တော်ဆိုးနေတယ်။', 'She asked me to say she is well. But she has a bad cough.', () => {
          c.go('sister', 'back');
          return say('ငယ်ငယ်ကတည်းက အဲဒီလိုပဲ။ နေမကောင်းရင် ဖွက်ထားတာ။ ဒီဆေးကို သူ့လက်ထဲ ရောက်အောင် ပို့ပေးပါ။',
            'She was like that as a child, hiding it whenever she was ill. Please put this medicine in her own hands.');
        }),
      ];
      return [];
    },
  },
  {
    id: 'bike', giver: 'yt1',
    title: ['စာရွက်စာတမ်းမပါတဲ့ ဆိုင်ကယ်', 'The Motorbike Without Papers'],
    teaser: ['ရွာသစ်က ကိုဇော်ဆီမှာ ရောင်းမယ့် ဆိုင်ကယ်တစ်စီး ရှိတယ်', 'Ko Zaw in Ywa Thit has a motorbike to sell'],
    steps: {
      ask: { at: 'yt3', text: ['ဆိုင်ကယ်ပိုင်ရှင်ကို ရှာပါ။ ရွာသစ်က ဦးမြင့်ကို မေးကြည့်', 'Find the bike’s owner. Ask U Myint in Ywa Thit'] },
      owner: { at: 'md1', text: ['မန္တလေးက ကိုထက်ကို ဆိုင်ကယ်အကြောင်း မေးပါ', 'Ask Ko Htet in Mandalay about the bike'] },
      deal: { at: 'yt1', text: [`ကိုဇော်ဆီ ပြန်သွားပြီး ဆိုင်ကယ်ဝယ်ပါ (${ks(PRICE.bike)})`, `Go back to Ko Zaw and buy the bike (${ks(PRICE.bike)})`] },
      friend: { at: 'yt1', text: [`ကိုဇော်ဆီ ပြန်သွားပါ။ သူ့ကိုယ်ပိုင်ဆိုင်ကယ်ကို ${ks(PRICE.bikeFriend)} နဲ့ ပေးမယ်တဲ့`, `Go back to Ko Zaw: he will let you have his own bike for ${ks(PRICE.bikeFriend)}`] },
    },
    ends: {
      cheap: ['စာရွက်စာတမ်းမပါဘဲ ဝယ်ခဲ့တယ်။', 'You bought it cheap, without papers.'],
      fair: ['ပိုင်ရှင်ဆီက စာရွက်စာတမ်းနဲ့ ဝယ်ခဲ့တယ်။', 'You bought it from its owner, papers and all.'],
      friend: ['ကျောင်းသားကို ဆိုင်ကယ် ပြန်ရအောင် ကူခဲ့တယ်။ ကိုဇော်က သူ့ဆိုင်ကယ်ကို လျှော့ဈေးနဲ့ ပေးတယ်။', 'You got the student his bike back, and Ko Zaw sold you his own for less.'],
    },
    talk(c, who, say) {
      const m = c.s.missions.bike;
      const buy = (price: number, papers: boolean, how: string) => { if (c.pay(price, ['ဆိုင်ကယ်ဖိုး', 'Motorbike'])) { c.buyBike(papers); c.end('bike', how); } };
      if (who === 'yt1') {
        const cheap = (label: T2) => cost(c, PRICE.bikeNoPapers, label[0], label[1], () => {
          buy(PRICE.bikeNoPapers, false, 'cheap');
          return say('သော့ပါ။ ဘယ်ကရလဲလို့ မေးရင် ကိုဇော်ဆီကလို့ မပြောနဲ့။', 'Here’s the key. If anyone asks where you got it, don’t say Ko Zaw.');
        });
        if (!m) return [opt('ဒီဆိုင်ကယ် ရောင်းမှာလား။', 'Is this motorbike for sale?', () => say(
          `ရှစ်လလောက်က လူငယ်တစ်ယောက် ပြင်ခိုင်းပြီး ပြန်မလာတော့ဘူး။ စာရွက်စာတမ်း မရှိဘူး။ ဒီအတိုင်းယူရင် ${ks(PRICE.bikeNoPapers)}။ ပိုင်ရှင်ကို ရှာပေးနိုင်ရင် စာရွက်နဲ့ ${ks(PRICE.bike)}။`,
          `A young fellow left it for repair eight months ago and never came back. No papers. As it stands, ${ks(PRICE.bikeNoPapers)}. Find me the owner and it’s ${ks(PRICE.bike)}, papers and all.`, [
            cheap(['ဒီအတိုင်းပဲ ယူမယ်။', `I’ll take it as it is (${ks(PRICE.bikeNoPapers)}).`]),
            opt('ပိုင်ရှင်ကို ရှာကြည့်မယ်။', 'I’ll look for the owner.', () => {
              c.start('bike', 'ask');
              return say('လက်ဖက်ရည်ဆိုင်က ဦးမြင့်ကို မေးကြည့်။ ဒီလမ်းပေါ်က လူတိုင်းကို သူသိတယ်။', 'Ask U Myint at the tea stall. He knows everyone on this road.');
            }), later]))];
        if (m.step === 'ask' || m.step === 'owner') return [cheap(['မရှာတော့ဘူး။ ဒီအတိုင်းပဲ ယူမယ်။', `Never mind the owner. I’ll take it as it is (${ks(PRICE.bikeNoPapers)}).`])];
        if (m.step === 'deal') return [cost(c, PRICE.bike, 'စာရွက်စာတမ်းနဲ့ ဝယ်မယ်။', `I’ll buy it, with the papers (${ks(PRICE.bike)}).`, () => {
          buy(PRICE.bike, true, 'fair');
          c.goodwill(3);
          return say('ကိုထက်ကို သူ့ဝေစု ပို့လိုက်မယ်။ စာရွက်မှာ မင်းနာမည် ရေးပြီးပြီ။ ဖြည်းဖြည်းမောင်း။', 'I’ll send Ko Htet his part. Your name is on the papers. Ride slowly.');
        })];
        if (m.step === 'friend') return [cost(c, PRICE.bikeFriend, 'ဆိုင်ကယ် ဝယ်မယ်။', `I’ll buy your bike (${ks(PRICE.bikeFriend)}).`, () => {
          buy(PRICE.bikeFriend, true, 'friend');
          return say('ဒါ ငါကိုယ်တိုင် စီးတဲ့ဟာ။ စက်က နာရီလိုပဲ။ မင်းလို လူမျိုးဆီ ရောက်တာ ဝမ်းသာတယ်။', 'I ride this one myself. The engine runs like a clock. I’m glad it goes to someone like you.');
        })];
      }
      if (who === 'yt3') {
        if (m?.step === 'ask') return [opt('ကိုဇော်ဆီက ဆိုင်ကယ်အနီ ဘယ်သူ့ဟာလဲ သိလား။', 'Whose is the red motorbike at Ko Zaw’s?', () => {
          c.go('bike', 'owner');
          return say('ငါ့တူ ကိုထက်ရဲ့ဟာ။ မန္တလေးမှာ ကျောင်းတက်နေတယ်။ ပြင်ခ မပေးနိုင်လို့ ရှက်ပြီး ပြန်မလာတာ။ ကုန်သည်လမ်းမှာ ရှာကြည့်။',
            'My nephew Ko Htet’s. He’s studying in Mandalay. He couldn’t pay for the repair and was ashamed to come back. Look for him on Merchant Street.');
        })];
        if (m?.end === 'cheap' && !c.s.flags.bikeSettled) return [
          cost(c, PRICE.settle, 'ပိုင်ရှင်ကို လျော်ပေးပါ့မယ်။', `Let me make it right with the owner (${ks(PRICE.settle)}).`, () => {
            if (!c.pay(PRICE.settle, ['ဆိုင်ကယ်ပိုင်ရှင်ကို လျော်ကြေး', 'Settled with the bike’s owner'])) return null;
            c.s.flags.bikeSettled = 1;
            if (c.s.owned.motorbike) c.s.owned.motorbike.papers = true;
            c.goodwill(6);
            return say('အဲဒါ ငါ့တူရဲ့ ဆိုင်ကယ်ပဲ။ မင်း လျော်ပေးတာ ကြားရင် သူ ဝမ်းသာမှာ။ စာရွက်တွေ ပို့ခိုင်းလိုက်မယ်။', 'That was my nephew’s bike. He’ll be glad to hear it. I’ll have him send you the papers.');
          }),
          opt('ကျွန်တော် ငွေပေးဝယ်ထားတာပါ။', 'I paid for it. It’s mine.', () => {
            if (c.s.flags.bikeSettled !== 0) c.goodwill(-8);
            c.s.flags.bikeSettled = 0;
            return say('ငါ့တူရဲ့ ဆိုင်ကယ်မှန်း မင်းသိသွားပြီ။ ဒီလမ်းပေါ်မှာ လူတိုင်း သိကြတယ်နော်။', 'Now you know it was my nephew’s. Everyone on this road knows everyone, you’ll find.');
          }),
        ];
      }
      if (who === 'md1' && m?.step === 'owner') return [opt('ရွာသစ်မှာ ထားခဲ့တဲ့ ဆိုင်ကယ်က မင်းဟာလား။', 'Did you leave a motorbike in Ywa Thit?', () => say(
        `…ဟုတ်တယ်။ ပြင်ခ ${ks(PRICE.repairBill)} မပေးနိုင်လို့။ စာမေးပွဲကြေးကလည်း နီးပြီ။ ဝယ်ချင်ရင် စာရွက်တွေ ပေးလိုက်မယ်။`,
        `…Yes. I couldn’t pay the ${ks(PRICE.repairBill)} for the repair, and my exam fees are due. If you want to buy it, I’ll give you the papers.`, [
          opt('စာရွက်စာတမ်းနဲ့ ဝယ်မယ်။', 'I’ll buy it, papers and all.', () => {
            c.go('bike', 'deal');
            return say('ရော့၊ စာရွက်တွေ။ ကိုဇော်ကို ငွေပေးရင် ကျွန်တော့်ဝေစုနဲ့ ကျောင်းလခ သွင်းလို့ရပြီ။', 'Here are the papers. Pay Ko Zaw; my part will cover the fees.');
          }),
          cost(c, PRICE.repairBill, 'ပြင်ခကို ငါပေးမယ်။ မင်းဆိုင်ကယ် ပြန်ယူ။', `I’ll pay the repair. Take your bike back (${ks(PRICE.repairBill)}).`, () => {
            if (!c.pay(PRICE.repairBill, ['ကိုထက်ရဲ့ ပြင်ခ', 'Ko Htet’s repair bill'])) return null;
            c.goodwill(12);
            c.go('bike', 'friend');
            return say('ဘာလို့… ကျွန်တော် မမေ့ပါဘူး။ ကိုဇော်ကို ဖုန်းဆက်လိုက်မယ်။ သူ့မှာ ကိုယ်ပိုင်ဆိုင်ကယ်တစ်စီး ရှိတယ်။', 'Why would you… I won’t forget this. I’ll ring Ko Zaw. He has a bike of his own he might part with.');
          }),
          later]))];
      return [];
    },
  },
  {
    id: 'jam', giver: 'zk1',
    title: ['ဇီးယို ခြောက်ပုလင်း', 'Six Jars of Plum Jam'],
    teaser: ['ဇီးကုန်းက ဒေါ်ဥမ္မာ မြို့ကို ရောင်းခိုင်းစရာ ရှိတယ်', 'Daw Ohmar in Zee Kone has something to sell in town'],
    steps: {
      sell: { at: 'md5', text: ['ဇီးယို ခြောက်ပုလင်း ရောင်းပါ။ ဈေးထဲက ဒေါ်သန်းကို လက်ကား၊ ဒါမှမဟုတ် လမ်းသွားလမ်းလာတွေကို တစ်ပုလင်းချင်း', 'Sell the six jars: all at once to Daw Than in the market, or one by one to people in the street'] },
      home: { at: 'zk1', text: ['ရောင်းရငွေကို ဒေါ်ဥမ္မာဆီ ပြန်ပို့ပါ', 'Take the money back to Daw Ohmar'] },
    },
    ends: {
      honest: ['ရောင်းရငွေအမှန်ကို ပြောခဲ့တယ်။ ဒေါ်ဥမ္မာက တစ်ဝက် ခွဲပေးတယ်။', 'You told Daw Ohmar the true price, and she shared it with you.'],
      lied: ['ဈေးမကောင်းဘူးလို့ ပြောပြီး ပိုတာကို ယူထားခဲ့တယ်။', 'You said the price was poor and kept the difference.'],
    },
    talk(c, who, say) {
      const m = c.s.missions.jam;
      const f = c.s.flags;
      if (who === 'zk1') {
        if (!m) return [opt('မြို့မှာ မရောင်းဘူးလား။', 'Don’t you sell in town?', () => say(
          'ဒူးနာလို့ မသွားနိုင်တော့ဘူး။ ခြောက်ပုလင်း ယူသွားပေးမလား။ ကမ်းနားဈေးက ဒေါ်သန်း လက်ကားယူတတ်တယ်။ လမ်းမှာ တစ်ပုလင်းချင်း ရောင်းရင် ပိုရမယ်။',
          'My knees won’t take me any more. Would you carry six jars? Daw Than at the riverside market buys in bulk. One by one in the street, you’d get more.', [
            opt('ယူသွားပေးမယ်။', 'I’ll take them.', () => { f.jars = JARS; f.jamCash = 0; c.start('jam', 'sell'); return null; }), later]))];
        if (m.step === 'home') {
          const got = f.jamCash;
          return [
            opt(`${ks(got)} ရတယ်။ အကုန်ပါ။`, `I got ${ks(got)}. Here is all of it.`, () => {
              c.earn(Math.round(got / 2), ['ဇီးယိုဝေစု', 'Your half of the jam money']);
              c.goodwill(6);
              f.jamSupply = 1;
              c.end('jam', 'honest');
              return say('တစ်ဝက် မင်းယူ။ မငြင်းနဲ့။ နောက်ဆို မင်းရောင်းချင်သလောက် ငါချက်ပေးမယ်။', 'Half is yours. Don’t argue. From now on I’ll cook as much as you can sell.');
            }),
            opt('ဈေးမကောင်းဘူး။ ၉,၀၀၀ ပဲ ရတယ်။', 'The price was poor. Only 9,000.', () => {
              c.earn(got - 9000, ['ယူထားလိုက်တဲ့ ဇီးယိုငွေ', 'Jam money you kept']);
              c.goodwill(-7);
              c.end('jam', 'lied');
              return say('ဪ… အဲဒီလောက်ပဲလား။ ရပါတယ်။ ပင်ပန်းသွားပြီ။', 'Oh… only that? Never mind. You must be tired.');
            }),
          ];
        }
      }
      if (who === 'md5' && m?.step === 'sell') {
        const n = f.jars;
        return [opt(`ဇီးယို ${n} ပုလင်း ယူမလား။`, `Will you take ${n} jars of plum jam? (${ks(n * PRICE.jarBulk)})`, () => {
          f.jamCash += n * PRICE.jarBulk;
          f.jars = 0;
          c.toast([`ဇီးယိုရောင်းရငွေ ${ks(f.jamCash)}`, `Jam money: ${ks(f.jamCash)}, to take to Daw Ohmar`]);
          c.go('jam', 'home');
          return say('ဥမ္မာ့ဇီးယိုလား။ အကုန်ယူမယ်။ သူ့ကို ကျန်းမာရေး ဂရုစိုက်ဖို့ ပြောပေးပါ။', 'Ohmar’s jam? I’ll take all of it. Tell her to mind her health.');
        })];
      }
      return [];
    },
  },
  {
    id: 'land', giver: 'md3',
    title: ['မြေပုံပေါ်က မျဉ်းတစ်ကြောင်း', 'A Line on the Map'],
    teaser: ['မန္တလေးက ဦးစိုးလွင်မှာ စာတစ်စောင် ပို့ခိုင်းစရာ ရှိတယ်', 'U Soe Lwin at the bank has a letter to deliver'],
    steps: {
      letter: { at: 'zk1', text: ['စာကို ဇီးကုန်းက ဒေါ်ဥမ္မာဆီ ယူသွားပြီး လက်မှတ်ထိုးခိုင်းပါ', 'Take the letter to Daw Ohmar in Zee Kone to be signed'] },
      signed: { at: 'md3', text: ['လက်မှတ်ထိုးပြီးတဲ့စာကို ဦးစိုးလွင်ဆီ ပြန်ပို့ပါ', 'Take the signed letter back to U Soe Lwin'] },
    },
    ends: {
      signed: ['ဇီးပင်လမ်းကို ဂိုဒေါင်ကုမ္ပဏီ ဝယ်သွားပြီ။', 'The warehouse company has bought the plum lane.'],
      warned: ['စာကို အတူဖတ်ပြီး ဒေါ်ဥမ္မာ လက်မှတ်မထိုးတော့ဘူး။ ဇီးပင်လမ်း ကျန်ရစ်တယ်။', 'You read the letter together, and Daw Ohmar did not sign. The plum lane stays.'],
    },
    talk(c, who, say) {
      const m = c.s.missions.land;
      if (who === 'md3') {
        if (!m) return [opt('ကူညီစရာ ရှိလား။', 'Anything I can do for you?', () => say(
          `ဇီးကုန်းက ဒေါ်ဥမ္မာဆီ စာတစ်စောင် ပို့ပေးပါ။ လက်မှတ်တစ်ခုပဲ လိုတာ။ ပြန်ယူလာရင် ${ks(PRICE.letter)}။`,
          `Take a letter to Daw Ohmar in Zee Kone. It only needs a signature. ${ks(PRICE.letter)} when you bring it back.`, [
            opt('ဘာစာလဲ။', 'What is it about?', () => say('ပုံစံစာရွက်ပါ။ မြေပုံပေါ်က မျဉ်းတစ်ကြောင်းအတွက်ပဲ။', 'A form. It’s about a line on a map, nothing more.', [
              opt('ပို့ပေးမယ်။', 'I’ll take it.', () => { c.start('land', 'letter'); return null; }), later])),
            opt('ပို့ပေးမယ်။', 'I’ll take it.', () => { c.start('land', 'letter'); return null; }), later]))];
        if (m.step === 'signed') return [opt('လက်မှတ်ထိုးပြီးပါပြီ။', 'It is signed.', () => {
          c.earn(PRICE.letter, ['ဘဏ်က ပို့ခ', 'Paid by the bank']);
          c.end('land', 'signed');
          return say('မြန်သားပဲ။ လာမယ့်နှစ်ဆို အဲဒီလမ်းမှာ ဂိုဒေါင်ကြီး သုံးလုံး ဆောက်မယ်။', 'Quick work. This time next year there’ll be three warehouses on that lane.');
        })];
      }
      if (who === 'zk1' && m?.step === 'letter') return [opt('ဘဏ်က စာတစ်စောင် ပါလာတယ်။', 'I have a letter from the bank.', () => say(
        'မျက်မှန် ပျောက်နေလို့ မဖတ်နိုင်ဘူး။ ဘာစာလဲ။ လက်မှတ် ဘယ်နားထိုးရမလဲ။', 'I’ve lost my glasses. What does it say? Where do I sign?', [
          opt('ပုံစံစာရွက်ပါ။ ဒီနားမှာ ထိုးလိုက်ပါ။', 'Only a form. Sign here.', () => {
            c.goodwill(-14);
            c.go('land', 'signed');
            return say('မင်းပြောရင် ယုံတာပေါ့။ ရော့။', 'If you say so, I believe you. There.');
          }),
          opt('အတူဖတ်ကြည့်ရအောင်။ …ဇီးပင်လမ်းတစ်ခုလုံး ရောင်းတဲ့စာပဲ။', 'Let’s read it together. …This sells the whole plum lane.', () => {
            c.goodwill(12);
            c.s.flags.neighbour = 1;
            c.end('land', 'warned');
            return say('လမ်းတစ်ခုလုံး… ငါ့အမေ စိုက်ခဲ့တဲ့ ဇီးပင်တွေ။ မင်း မဖတ်ပြရင် ပြီးသွားပြီ။ ကိုမင်းကို ပြောလိုက်မယ်။ ဒီမှာ အိမ်လိုချင်ရင် အိမ်နီးချင်းဈေးနဲ့ ရစေရမယ်။',
              'The whole lane… my mother planted those trees. If you hadn’t read it to me, they’d be gone. I’ll speak to Ko Min. If you ever want a house here, it’ll be at a neighbour’s price.');
          }),
        ]))];
      return [];
    },
  },
];

/** What else can be bought, outside the stories. */
export function shopTalk(c: Ctx, who: string, say: Say): TalkChoice[] {
  if (who === 'zk2' && !c.s.owned.house) {
    const near = !!c.s.flags.neighbour;
    const price = near ? PRICE.houseNeighbour : PRICE.house;
    return [opt('ဒီရွာမှာ ရောင်းမယ့်အိမ် ရှိလား။', 'Is there a house for sale here?', () => say(
      `ရှိတယ်။ ပိုင်ရှင်က ရန်ကုန် ပြောင်းသွားလို့ သော့ ငါ့ဆီမှာ။ ${near ? 'ဒေါ်ဥမ္မာ ပြောထားလို့ ' : ''}${ks(price)}။ ကိုယ့်အိမ်ဆို မိုးလင်းထိ အိပ်လို့ရပြီ။`,
      `There is. The owner moved to Yangon and I hold the key. ${near ? 'Daw Ohmar spoke for you, so ' : ''}${ks(price)}. In your own house you can sleep till morning.`, [
        cost(c, price, 'ဝယ်မယ်။', `I’ll buy it (${ks(price)}).`, () => {
          if (!c.pay(price, ['ဇီးကုန်းက အိမ်', 'House in Zee Kone'])) return null;
          c.buyHouse();
          return say('သော့ပါ။ ခေါင်မိုးကို မနှစ်ကမှ ငါကိုယ်တိုင် မိုးထားတာ။ အိမ်သစ်မှာ ကျန်းမာပါစေ။', 'The key. I laid that roof myself last year. Good health to you in your new home.');
        }), later]))];
  }
  if (who === 'md5' && !c.s.owned.stall) {
    const friend = c.s.goodwill >= 15;
    const price = friend ? PRICE.stallFriend : PRICE.stall;
    return [opt('ဒီဆိုင်ခန်း ရောင်းမှာလား။', 'Are you selling this stall?', () => say(
      `နှစ်သုံးဆယ် ရောင်းလာတာ၊ နားတော့မယ်။ ${friend ? 'မင်းအကြောင်း ကောင်းကောင်းကြားတယ်။ ' : ''}${ks(price)}။ တူမ မခင်က ဆက်ရောင်းပေးချင်တယ်။ သုံးပုံတစ်ပုံလောက် ပေးရမယ်။ ဈေးသက်သာတဲ့ကောင်လေးလည်း ရှိတယ်၊ ဒါပေမဲ့ ပျင်းတယ်။`,
      `Thirty years, and I’m ready to rest. ${friend ? 'I’ve heard good things about you. ' : ''}${ks(price)}. My niece Ma Khin would keep it for 30% of the takings. There’s a boy who’d do it for 15%, but he’s lazy.`, [
        cost(c, price, 'မခင်နဲ့ပဲ ဆက်ရောင်းမယ်။', `I’ll buy it and keep Ma Khin on (${ks(price)}, she takes 30%).`, () => {
          if (!c.pay(price, ['ကမ်းနားဈေး ဆိုင်ခန်း', 'Stall in the riverside market'])) return null;
          c.goodwill(4);
          c.buyStall('fair');
          return say('ဝမ်းသာလိုက်တာ။ သူ့အမေ ဆုံးကတည်းက ဒီဆိုင်က သူ့အိမ်လိုပဲ။', 'I’m so glad. Since her mother died, this stall has been her home.');
        }),
        cost(c, price, 'ကောင်လေးကိုပဲ ငှားမယ်။', `I’ll buy it and hire the boy (${ks(price)}, he takes 15%).`, () => {
          if (!c.pay(price, ['ကမ်းနားဈေး ဆိုင်ခန်း', 'Stall in the riverside market'])) return null;
          c.goodwill(-3);
          c.buyStall('cheap');
          return say('မင်းဆိုင်ပဲ၊ မင်းသဘောပေါ့။ မခင်ကို ငါပြောလိုက်မယ်။', 'It’s your stall, your choice. I’ll tell Ma Khin.');
        }), later]))];
  }
  return [];
}

export const stallHours = `${String(STALL.open).padStart(2, '0')}:00–${STALL.close}:00`;

// ---------------------------------------------------------------------------
// Things people say in passing

export const PASSING: Record<'keeper' | 'market' | 'trader' | 'town' | 'village' | 'field' | 'donor', T2[]> = {
  keeper: [['လာပါ၊ ကြည့်ပါ။', 'Come and look.']],
  market: [['ခရမ်းချဉ်သီးတွေ ဒီနေ့ ဈေးတက်ပြန်ပြီ။', 'Tomatoes have gone up again today.'], ['မနက်စောစောလာမှ ငါးလတ်လတ် ရတာ။', 'You have to come early for fresh fish.'], ['ဈေးဆစ်နော်။ မဆစ်ရင် သူတို့တောင် ပျင်းတယ်။', 'Do bargain. They get bored if you don’t.']],
  trader: [['လာပါ၊ ကြည့်ပါ၊ မဝယ်လည်း ရပါတယ်။', 'Come, look, no need to buy.'], ['မနက် လေးနာရီကတည်းက ခင်းထားတာ။', 'I’ve been set up since four this morning.'], ['ညနေ ခြောက်နာရီဆို သိမ်းပြီ။', 'We pack up by six.']],
  town: [['အလုပ်နောက်ကျနေပြီ။ ခွင့်ပြုပါဦး။', 'I’m late for work. Excuse me.'], ['လမ်းကူးရင် ဆိုင်ကယ် သတိထား။', 'Mind the motorbikes when you cross.'], ['ဒီနေ့ ပူလိုက်တာ။ လက်ဖက်ရည်အေးအေးလေး သောက်ချင်တယ်။', 'So hot today. I could do with an iced tea.'], ['ကျုံးဘေးမှာ ညနေ လမ်းလျှောက်ရတာ လေကောင်းတယ်။', 'There’s a good breeze by the moat of an evening.']],
  village: [['လယ်က ပြန်လာတာလား။', 'Back from the fields?'], ['ညနေ စေတီမှာ တွေ့မယ်နော်။', 'See you at the pagoda this evening.'], ['စားပြီးပြီလား။', 'Have you eaten?']],
  field: [['ရေမြုပ်နေတုန်း စိုက်ရမှာ။ ခါးတော့ ကျိုးပြီ။', 'We plant while the water’s up. My back is broken.'], ['ခြေထောက်က ဗွက်တွေ ဂရုစိုက်။', 'Mind the mud.']],
  donor: [['ကိုယ်တော်တွေ ကြွလာပြီ။ ဖိနပ်ချွတ်ထားနော်။', 'The monks are coming. Slip your sandals off.'], ['ဆွမ်းပူပူလေး မနက်လေးနာရီကတည်းက ချက်ထားတာ။', 'Hot rice, on the fire since four.']],
};
export const BARKS: Record<'dodge' | 'bump' | 'horn' | 'hurt', T2[]> = {
  dodge: [['ဟေ့ ဖြည်းဖြည်း!', 'Hey, slow down!'], ['အမလေး! ကြည့်မောင်းပါဟ။', 'Oh! Look where you’re going!'], ['ဘာအလောကြီးနေတာလဲ။', 'What’s the hurry?']],
  bump: [['အာ့! တွန်းသွားပြီ။', 'Ow! You pushed me!'], ['မျက်စိမပါဘူးလား။', 'Have you no eyes?'], ['တောင်းပန်စကားလေးတော့ ပြောဦး။', 'You might at least say sorry.']],
  hurt: [['အမလေး! ခါးကျိုးတော့မလို့။', 'Ow! My poor back!'], ['ဘယ်လို မောင်းနေတာလဲဟ!', 'What sort of driving is that!'], ['လူကို မမြင်ဘူးလား။', 'Didn’t you see me standing here?'], ['တော်ပါသေးရဲ့၊ ဘာမှ မဖြစ်ဘူး။', 'Lucky for you, nothing’s broken.']],
  horn: [['ကြားပါတယ်ဟ။', 'I heard you!'], ['ဟွန်းတီးတာ ဆူလိုက်တာ။', 'All this honking!']],
};
