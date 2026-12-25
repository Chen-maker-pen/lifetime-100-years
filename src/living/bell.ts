import { cost, ks, later, opt, type Ctx, type Mission, type Say, type T2 } from './missions';
import type { TalkChoice, TalkLine } from '../open/people';

// The main story, "The Bell of Thazin" (သဇင်ခေါင်းလောင်း). Ten years ago the
// pagoda bell vanished on the night the player's elder brother left. The
// truth lies along the road to Mandalay, and the bell can be brought home.
//
// Text and rules only: bellscene.ts draws the frame, the lamps and the crowd.
// Nothing here closes the open world and no step has a time limit.

export const BELL = {
  id: 'bell',
  /** What the dealer asks, and what he asks of someone who has shown their hand. */
  price: 180000, priceKeen: 240000,
  look: 10000,
  brother: 60000,
  gift: 12000, giftFriend: 20000, giftCold: 4000,
  envelope: 10000, envelopes: 10,
  lamps: 9,
};

/** Villagers who will help pay for the bell, and what it once rang for. */
const DONORS: Record<string, T2> = {
  aye: ['ငါ့သားဦး မွေးတဲ့ညက အဲဒီခေါင်းလောင်းကို သုံးချက် ထိုးပေးတယ်။ ဒီမှာ၊ လက်ဖက်ရည်ဆိုင်က စုထားတာလေး။', 'They struck that bell three times the night my first son was born. Here, what the tea stall has put by.'],
  np1: ['ထန်းပင်ထိပ်ကနေ အဲဒီအသံ ကြားရင် ဆင်းချိန်တန်ပြီ။ ဆယ်နှစ်လုံးလုံး အချိန်မှားနေတာ။', 'From the top of a palm, that sound meant time to climb down. Ten years I’ve been late for supper.'],
  kt2: ['မင်္ဂလာဆောင်တုန်းက လေသာရင် ဒီရွာအထိ ကြားရတယ်။ ဒီလုံချည်ဖိုး ယူသွား။', 'On my wedding day the wind carried it as far as this village. Take the price of this longyi.'],
  ko1: ['ရေကြီးတဲ့နှစ်က အဲဒီခေါင်းလောင်းသံနောက် လိုက်ပြီး ကမ်းပေါ် ရောက်ခဲ့တာ။ ငါ့အသက်ဖိုးဆိုရင် နည်းနည်းလေးပါ။', 'In the flood year I rowed home by the sound of that bell. For the price of my life, it’s very little.'],
  zk1: ['အမေက သဇင်သူ။ ဆုံးခါနီးအထိ “ခေါင်းလောင်းသံ ကြားချင်တယ်” တဲ့။', 'My mother was from Thazin. To the end she said, “I’d like to hear the bell.”'],
};
export const DONOR_IDS = Object.keys(DONORS);
const DONOR_NAMES: Record<string, T2> = {
  aye: ['ဒေါ်အေး', 'Daw Aye'], np1: ['ညောင်ပင်က ဦးစံမောင်', 'U San Maung (Nyaung Pin)'], kt2: ['ကျောက်တိုင်က ဒေါ်မြ', 'Daw Mya (Kyauk Taing)'],
  ko1: ['ကန်ဦးက ဦးလှဖေ', 'U Hla Pe (Kan Oo)'], zk1: ['ဇီးကုန်းက ဒေါ်ဥမ္မာ', 'Daw Ohmar (Zee Kone)'],
};
/** Those who have not been asked yet. */
const left = (c: Ctx) => DONOR_IDS.filter((id) => !c.s.flags[`gave_${id}`]);

export const asking = (c: Pick<Ctx, 's'>) => (c.s.flags.bellKeen ? BELL.priceKeen : BELL.price) - (c.s.flags.bellFund ?? 0);
const heard = (c: Pick<Ctx, 's'>) => ['aye', 'tun', 'hla'].filter((id) => c.s.flags[`bell_${id}`]).length;

/** Moves the story on once all three in Thazin have been heard. */
function hear(c: Ctx, id: string) {
  c.s.flags[`bell_${id}`] = 1;
  c.go('bell', heard(c) === 3 ? 'driver' : 'ask');
}

const ok = (my = 'ကောင်းပါပြီ။', en = 'All right.', then?: () => TalkLine | null): TalkChoice => opt(my, en, then ?? (() => null));

export const bellStory: Mission = {
  id: 'bell', giver: 'phoe', main: true,
  title: ['သဇင်ခေါင်းလောင်း', 'The Bell of Thazin'],
  teaser: ['ဦးဖိုးသာက မင်းအဖေ မှာခဲ့တဲ့စကား ပြောစရာရှိတယ်', 'U Phoe Thar is keeping your father’s last message'],
  steps: {
    elder: { at: 'phoe', text: ['သဇင်ရွာ လက်ဖက်ရည်ဆိုင်က ဦးဖိုးသာကို စကားပြောပါ။ အဖေ မှာခဲ့တဲ့စကား ရှိတယ်တဲ့', 'Talk to U Phoe Thar at Thazin’s tea stall. He is keeping a message from your father'] },
    board: { at: '@board', text: (c) => (c.mended()
      ? ['မြစ်နားက အိမ်ကို ပြန်ပြီး ဝရန်တာမှာ မင်းတပ်ခဲ့တဲ့ ပျဉ်ကို လှန်ကြည့်ပါ', 'Go home to the house by the river and lift the board you nailed down on the veranda']
      : ['မြစ်နားက အိမ်ကို ပြန်ပြီး ဝရန်တာက ချောင်နေတဲ့ ပျဉ်ကို လှန်ကြည့်ပါ', 'Go home to the house by the river and lift the loose board on the veranda']) },
    ask: {
      at: (c) => (!c.s.flags.bell_aye ? 'aye' : !c.s.flags.bell_tun ? 'tun' : 'hla'),
      text: (c) => [`အဲဒီညက ဘာဖြစ်ခဲ့သလဲ။ ဒေါ်အေး၊ ကိုထွန်းလင်း၊ မလှတို့ကို မေးပါ (${heard(c)}/3)`, `What happened that night? Ask Daw Aye, Ko Tun Lin and Ma Hla in Thazin (${heard(c)} of 3)`],
    },
    driver: { at: 'yt3', text: ['ရွာသစ်က ကားဆရာဟောင်း ဦးမြင့်ကို မေးပါ။ အဲဒီညက နောက်ဆုံးကားကို သူ မောင်းခဲ့တာ', 'Ask U Myint in Ywa Thit. He drove the last bus that night'] },
    carver: { at: 'kt1', text: ['ကျောက်တိုင်ရွာ စေတီက ကျောက်ဆစ်ဆရာ ဦးအောင်ကြီးကို မေးပါ', 'Ask U Aung Gyi, the stone carver at Kyauk Taing’s pagoda'] },
    dealer: { at: 'md9', text: ['မန္တလေး နန်းတော်လမ်းက ရှေးဟောင်းပစ္စည်းဆိုင်ရှင် ဦးဘသောင်းကို ရှာပါ', 'Find U Ba Thaung, the curio dealer on the palace road in Mandalay'] },
    brother: { at: 'md8', text: ['ရွှေဆိုင်းတန်းက ကိုနေလင်းဆီ သွားပါ', 'Go to Ko Nay Lin on the gold beaters’ street'] },
    price: {
      at: (c) => (asking(c) <= c.money() ? 'md9' : left(c)[0] ?? 'md9'),
      text: (c) => [
        `ခေါင်းလောင်းကို ပြန်ရွေးပါ။ ${ks(asking(c))} လိုသေးတယ်${left(c).length ? `။ ကူနိုင်သူများ — ${left(c).map((id) => DONOR_NAMES[id][0]).join('၊ ')}` : '။ ကျန်တာကို ကိုယ်တိုင် ရှာရမယ်'}`,
        `Buy back the bell: ${ks(asking(c))} still to pay U Ba Thaung. ${left(c).length ? `People who remember it may help: ${left(c).map((id) => DONOR_NAMES[id][1]).join(', ')}` : 'The rest is yours to earn'}`],
    },
    carry: {
      at: '@frame',
      text: (c) => (c.s.flags.nlHome
        ? ['ခေါင်းလောင်းကို သဇင်ရွာ စေတီရင်ပြင်က ခေါင်းလောင်းတိုင်ဆီ ပို့ပါ', 'Take the bell home to the empty frame on Thazin’s pagoda green']
        : ['ခေါင်းလောင်းကို သဇင်ရွာ စေတီရင်ပြင်ဆီ ပို့ပါ။ (ကိုနေလင်းကိုလည်း ခေါ်ကြည့်လို့ ရတယ်)', 'Take the bell home to the frame on Thazin’s pagoda green. (You could ask Ko Nay Lin to come)']),
    },
    lamps: { at: '@lamps', text: (c) => [`ညနေစောင်းရင် စေတီပတ်လည်မှာ ဆီမီး ထွန်းပါ (${lampsLit(c)}/${BELL.lamps})`, `At dusk, light the oil lamps round the pagoda (${lampsLit(c)} of ${BELL.lamps})`] },
    tell: { at: '@frame', text: ['တစ်ရွာလုံး စောင့်နေတယ်။ ခေါင်းလောင်းတိုင်နားမှာ ဦးဖိုးသာနဲ့ စကားပြောပါ', 'The whole village is waiting. Speak with U Phoe Thar by the bell'] },
    strike: { at: '@frame', text: (c) => [`ခေါင်းလောင်းကို သုံးချက် ထိုးပြီး အမျှဝေပါ (${c.s.flags.bellStruck ?? 0}/3)`, `Strike the bell three times and share the merit (${c.s.flags.bellStruck ?? 0} of 3)`] },
  },
  ends: {
    truth: ['အမှန်ကို ပြောခဲ့တယ်။ အဖေ့ရဲ့ အမှားနဲ့ အဖေ့ရဲ့ မေတ္တာကို တစ်ရွာလုံး သိသွားပြီ။ ခေါင်းလောင်း ပြန်မြည်ပြီ။', 'You told them everything. The village knows your father’s wrong, and his love. The bell rings again.'],
    truthHome: ['အမှန်ကို ပြောခဲ့တယ်။ ဆယ်နှစ် သူခိုးနာမည်ခံခဲ့တဲ့ ကိုနေလင်း အိမ်ပြန်ရောက်ပြီ။', 'You told them everything. After ten years of being called a thief, Ko Nay Lin is home.'],
    borne: ['ကိုနေလင်းရဲ့ ကတိကို စောင့်ခဲ့တယ်။ ရွာက သူ့ကို ခွင့်လွှတ်လိုက်ပြီ။ အမှန်ကို မင်းတို့နှစ်ယောက်ပဲ သိတယ်။', 'You kept your brother’s promise. The village forgave him for what he never did, and only you two know.'],
    borneHome: ['ကိုနေလင်းရဲ့ ကတိကို စောင့်ခဲ့တယ်။ ခွင့်လွှတ်ခံရတဲ့ သူခိုးအဖြစ်နဲ့ပဲ သူ အိမ်ပြန်ရောက်ပြီ။', 'You kept your brother’s promise. He came home a thief forgiven, and smiled as he bore it.'],
    quiet: ['“အသက်တစ်ချောင်း ကယ်ခဲ့တယ်” လို့ပဲ ပြောခဲ့တယ်။ ဘယ်သူမှ ထပ်မမေးကြတော့ဘူး။', 'You said only that it had saved a life. Nobody asked again.'],
    quietHome: ['“အသက်တစ်ချောင်း ကယ်ခဲ့တယ်” လို့ပဲ ပြောခဲ့တယ်။ ကိုနေလင်း အိမ်ပြန်ရောက်ပြီ။ ရွာက သူတို့ဘာသာ နားလည်သွားကြတယ်။', 'You said only that it had saved a life. Ko Nay Lin is home, and the village has understood in its own way.'],
  },

  talk(c, who, say) {
    const m = c.s.missions.bell;
    const f = c.s.flags;
    const step = m?.end ? 'end' : m?.step;
    if (who === 'phoe' && (!m || step === 'elder')) return [opt('အဖေ ဘာမှာခဲ့လဲ။', 'You have a message from my father?', () => elder(c, say))];
    if (step === 'ask') return askTalk(c, who, say);

    if (who === 'yt3' && step === 'driver') return [opt('ဆယ်နှစ်အရင်က ရေကြီးတဲ့ညကို မှတ်မိလား။', 'Do you remember the night of the high water, ten years ago?', () => say(
      'ကူးတို့မထွက်နိုင်လို့ ငါ့ကားပဲ ရှိတာ။ သဇင်ဂိတ်က လူနှစ်ယောက် တက်တယ်။ စောင်နဲ့ထုပ်ထားတဲ့ဟာကို ကလေးပွေ့သလို ပွေ့ထားကြတာ။ အဖေရယ်၊ သားရယ်။',
      'No ferry could cross, so there was only my bus. Two got on at Thazin, holding something in a blanket the way you’d hold a child. A father and a son.', [
        opt('နှစ်ယောက်လုံးလား။', 'Both of them?', () => {
          c.go('bell', 'carver');
          return say('နှစ်ယောက်လုံး။ ကျောက်တိုင်မှာ ဆင်းပြီး ကျောက်ဆစ်ဆရာအိမ် တံခါးခေါက်ကြတယ်။ ပြန်လာတော့ အဖေကြီးက ငိုထားတဲ့မျက်နှာ။ ဒါကို ငါ ဘယ်သူ့မှ မပြောဖူးဘူး။ ဘယ်သူမှလည်း မမေးဖူးဘူး။',
            'Both. They got down at Kyauk Taing and knocked at the stone carver’s door. When they came back the old man had been weeping. I never told anyone. Nobody ever asked me.');
        })]))];

    if (who === 'kt1' && step === 'carver') return [opt('သဇင်ခေါင်းလောင်းကို ဒီဆီ ယူလာခဲ့ကြလား။', 'Did they bring the bell of Thazin to you?', () => say(
      'မင်းအဖေက ခေါင်းလောင်းပေါ်က အလှူရှင်နာမည်ကို ဖျက်ပေးပါတဲ့။ မင်းရဲ့ ဘေးကြီးနာမည်။ ငါ မလုပ်ဘူး။ “လှူပြီးသားကို ပြန်ယူတာ မဟုတ်လား” လို့ မေးလိုက်တယ်။',
      'Your father asked me to cut the donor’s name off it: your own great-grandfather’s. I refused. “Are you taking back what was given to the pagoda?” I asked him.', [
        opt('အဖေ ဘာပြန်ပြောလဲ။', 'What did he say?', () => say(
          '“ကျွန်တော့်ကလေး မနက်ကို မမီတော့ဘူး ဆရာ” တဲ့။ အဲဒီကလေးက မင်းပဲ။ ငါ ဘာမှ ဆက်မပြောနိုင်တော့ဘူး။ နန်းတော်လမ်းက ဦးဘသောင်းဆိုင်ကို ညွှန်လိုက်တယ်။',
          '“My little one won’t see the morning, Saya.” That was you. After that I had nothing more to say. I told him of U Ba Thaung’s shop, on the palace road.', [
            opt('…ကျွန်တော့်ကြောင့်လား။', '…It was because of me?', () => {
              c.go('bell', 'dealer');
              return say('မင်းကြောင့် မဟုတ်ဘူး။ မင်းအတွက်။ ဒီနှစ်ခု မတူဘူး။ ရော့၊ ခေါင်းလောင်းစာကို ငါ မင်ကူးထားခဲ့တာ။ သဇင်ရဲ့ဟာဆိုတာ သက်သေပဲ။',
                'Not because of you. For you. Those are two different things. Here: I took an ink rubbing of the writing on the bell. It proves whose it is.');
            })]))]))];

    if (who === 'md9') {
      if (step === 'dealer') return dealer(c, say);
      if (step === 'price') {
        const left = asking(c);
        return [cost(c, left, 'ခေါင်းလောင်းကို ရွေးမယ်။', `I’ve come for the bell (${ks(left)}).`, () => {
          if (!c.pay(left, ['သဇင်ခေါင်းလောင်း', 'The bell of Thazin'])) return null;
          c.go('bell', 'carry');
          return say('စာအုပ်ထဲက နာမည်ကို ငါကိုယ်တိုင် ခြစ်လိုက်ပြီ။ ဆယ်နှစ်လုံးလုံး လျှာမပါတဲ့ ခေါင်းလောင်းကို ကြည့်ရတာ စိတ်မကောင်းဘူး။ ယူသွားတော့။ လေးတယ်နော်။',
            'I’ve struck the name from my book myself. Ten years of looking at a bell with no tongue; it made me sad. Take it home. Mind, it’s heavy.');
        })];
      }
    }

    if (who === 'md8' || who === 'nl2') return brotherTalk(c, step, say);

    if (step === 'price' && DONORS[who] && !f[`gave_${who}`]) return [opt('သဇင်ခေါင်းလောင်းကို ပြန်ရွေးမလို့။ ကူနိုင်မလား။', 'I’m bringing the bell of Thazin home. Would you help?', () => {
      const n = c.s.goodwill >= 15 ? BELL.giftFriend : c.s.goodwill <= -8 ? BELL.giftCold : BELL.gift;
      f[`gave_${who}`] = n;
      f.bellFund = (f.bellFund ?? 0) + n;
      c.go('bell', 'price');
      c.toast([`ခေါင်းလောင်းအတွက် +${ks(n)}`, `Given for the bell`]);
      const [my, en] = DONORS[who];
      return c.s.goodwill <= -8
        ? say(`မင်းကို မယုံပေမဲ့ ခေါင်းလောင်းကိုတော့ ယုံတယ်။ ${my}`, `I don’t trust you, but I trust the bell. ${en}`)
        : say(my, en);
    })];
    return [];
  },
};

function lampsLit(c: Pick<Ctx, 's'>) {
  let n = 0;
  for (let i = 0; i < BELL.lamps; i++) if ((c.s.flags.bellLamps ?? 0) >> i & 1) n++;
  return n;
}

// ---------------------------------------------------------------------------
// Part one: the message and the box

function elder(c: Ctx, say: Say): TalkLine {
  return say(
    'မင်းအဖေ ဆုံးတာ သီတင်းကျွတ်ဆို တစ်နှစ်ပြည့်ပြီ။ ဆုံးခါနီးက ငါ့လက်ကို ကိုင်ပြီး “ဝရန်တာက ပျဉ်အောက်မှာ ကြည့်ခိုင်းပါ” တဲ့။ ငါ မပြောဘဲ ထားမိတယ်။ ရှက်လို့။',
    'It will be a year at the festival of lamps since your father died. At the end he held my hand and said, “Have the child look under the board on the veranda.” I kept it from you. I was ashamed to say it.', [
      opt('ဘာကို ရှက်တာလဲ။', 'Ashamed of what?', () => say(
        'ဟိုမှာ ကြည့်။ စေတီဘေးက ခေါင်းလောင်းတိုင်က ဆယ်နှစ် ဗလာ။ မင်းအစ်ကို ကိုနေလင်း ထွက်သွားတဲ့ညကပဲ ခေါင်းလောင်း ပျောက်တာ။ ရွာက သူ့ကို သူခိုးလို့ ခေါ်တယ်။ မင်းရှေ့မှာတော့ ဘယ်သူမှ မပြောရဲဘူး။',
        'Look there. The bell frame by the pagoda has stood empty ten years. The bell went the same night your brother, Ko Nay Lin, left us. The village calls him a thief. Nobody dares say it in front of you.', [
          opt('အိမ်ပြန်ပြီး ကြည့်လိုက်မယ်။', 'I’ll go home and look.', () => {
            if (c.s.missions.bell) c.go('bell', 'board'); else c.start('bell', 'board');
            return null;
          })])),
    ]);
}

/** Under the veranda board. Called from the world, not from a person. */
export function openBox(c: Ctx): TalkLine {
  const who = 'ပျဉ်အောက်က သံဘူး · A tin box under the board';
  const f = c.s.flags;
  const on = (my: string, en: string, choices: TalkChoice[]): TalkLine => ({ who, my, en, choices });
  const done = () => { c.go('bell', 'ask'); return null; };
  return on(
    'အဖေ့ပုဆိုးစနဲ့ ထုပ်ထားတဲ့ ကြေးတုံးရှည်တစ်ခု။ ခေါင်းလောင်းရဲ့ လျှာ။ အောက်မှာ စာအိတ် ဆယ်အိတ်၊ တစ်နှစ်တစ်အိတ်။ မန္တလေးတံဆိပ်။ တစ်အိတ်မှ မဖွင့်ရသေးဘူး။',
    'Wrapped in a strip of your father’s longyi: a long piece of bronze, the tongue of a bell. Beneath it, ten envelopes, one for every year, postmarked Mandalay. Not one has been opened.', [
      opt('တစ်အိတ် ဖွင့်ကြည့်မယ်။', 'Open one.', () => {
        f.bellOpened = 1;
        return on(
          `${ks(BELL.envelope)} နဲ့ စာတစ်ကြောင်း — “နေကောင်းပါတယ်။ ခေါင်မိုးပြင်ဖို့။ — န”။ စာရွက်မှာ ရွှေမှုန်လေးတွေ ကပ်နေတယ်။`,
          `${ks(BELL.envelope)} and one line: “I am well. This is for the roof. — N.” Specks of gold cling to the paper.`, [ok('အဲဒီညက ဘာဖြစ်ခဲ့တာလဲ။ ရွာထဲ မေးရမယ်။', 'What happened that night? I must ask in the village.', done)]);
      }),
      opt('အဖေ မဖွင့်ခဲ့တာ။ ငါလည်း မဖွင့်ဘူး။', 'Father left them sealed. So will I.', () => on(
        'စာအိတ်တွေကို ပြန်ထုပ်လိုက်တယ်။ ခေါင်းလောင်းလျှာက လက်ထဲမှာ အေးပြီး လေးနေတယ်။ သူခိုးက လျှာကို ဘာလို့ ထားခဲ့မှာလဲ။',
        'You wrap them up again. The bell’s tongue lies cold and heavy in your hand. Why would a thief leave it behind?', [ok('ရွာထဲ မေးရမယ်။', 'I must ask in the village.', done)])),
    ]);
}

// ---------------------------------------------------------------------------
// Part two: what three people saw

function askTalk(c: Ctx, who: string, say: Say): TalkChoice[] {
  const f = c.s.flags;
  if (f[`bell_${who}`]) return [];
  const last = () => heard(c) === 3 ? say(
    '…အဲဒီညက နောက်ဆုံးကားကို ဦးမြင့် မောင်းခဲ့တာ။ အခု ရွာသစ်မှာ အငြိမ်းစား။ သူ့ကို မေးကြည့်။', '…U Myint drove the last bus that night. He’s retired now, in Ywa Thit. Ask him.') : null;
  const next = (my: string, en: string) => ok(my, en, last);
  if (who === 'aye') return [opt('ခေါင်းလောင်းပျောက်တဲ့ညက ဘာမြင်ခဲ့လဲ။', 'What did you see, the night the bell went?', () => {
    hear(c, who);
    return say('ညသန်းခေါင် မင်းအစ်ကို စောင်နဲ့ထုပ်ထားတဲ့ လေးလေးပင်ပင်ကြီး ထမ်းသွားတာ မြင်တယ်။ …ရှေ့က မီးအိမ်ကိုင်ပြီး လမ်းပြနေတာက မင်းအဖေ။ ဒါကိုတော့ ငါ တစ်ခါမှ မပြောဖူးဘူး။',
      'At midnight I saw your brother carrying something heavy in a blanket. …And walking ahead with the lamp, showing him the way, was your father. That part I have never told.', [next('အဖေက ရှေ့က?', 'Father was in front?')]);
  })];
  if (who === 'tun') return [opt('မနက်ကျတော့ ဘာဖြစ်လဲ။', 'What happened the next morning?', () => {
    hear(c, who);
    return say('မင်းအဖေက စေတီရှေ့မှာ ရပ်ပြီး “ငါ့သား ယူသွားတာ” လို့ တစ်ရွာလုံးကို ပြောတယ်။ မျက်နှာက သေနေတဲ့သူလိုပဲ။ အဲဒီနေ့ကစပြီး သူ့သားနာမည်ကို တစ်ခါမှ ထပ်မခေါ်တော့ဘူး။',
      'Your father stood before the pagoda and told the whole village, “My son took it.” He had the face of a dead man. He never spoke his son’s name again.', [next('တစ်ခါမှ မခေါ်ဘူး…', 'Never again…')]);
  })];
  if (who === 'hla') return [opt('အဲဒီညကို မှတ်မိလား။', 'Do you remember that night?', () => {
    hear(c, who);
    return say('လူတွေက ခေါင်းလောင်းအကြောင်းပဲ ပြောကြတယ်။ ငါ မှတ်မိတာက မင်း အဖျားကြီးပြီး လေးရက် သတိမရတာ။ မနက်လင်းတော့ မြို့က ရေခဲဘူးနဲ့ ဆေး ရောက်လာတယ်။ အဲဒီဆေးဖိုး ဒီရွာမှာ ဘယ်သူမှ မတတ်နိုင်ဘူး။',
      'Everyone talks about the bell. What I remember is you, four days in a fever, not waking. By morning there was medicine from town, in a box of ice. Nobody in this village could have paid for that.', [next('ဆေးဖိုးက ဘယ်က ရတာလဲ။', 'Then where did the money come from?')]);
  })];
  return [];
}

// ---------------------------------------------------------------------------
// Part three: Mandalay

function dealer(c: Ctx, say: Say): TalkChoice[] {
  const f = c.s.flags;
  const ledger = (keen: boolean) => {
    f.bellKeen = keen ? 1 : 0;
    c.go('bell', 'brother');
    const p = keen ? BELL.priceKeen : BELL.price;
    return say(
      `ဒီမှာ။ “ကြေးခေါင်းလောင်း တစ်လုံး။ အပေါင် — ဦးကျော်ဝင်း၊ သဇင်ရွာ။” မင်းအဖေနာမည် မဟုတ်လား။ အတိုးကို လစဉ် မှန်မှန်ဆပ်နေသူ ရှိလို့ ဆယ်နှစ်လုံးလုံး ရောင်းလို့ မရဘူး။ အရင်းက ${ks(p)}။`,
      `Here. “One bronze bell. Pledged by U Kyaw Win, Thazin.” Your father’s name, isn’t it? Someone has paid the interest every single month, so for ten years I could never sell it. To redeem it: ${ks(p)}.`, [
        opt('ဘယ်သူ ဆပ်နေတာလဲ။', 'Who has been paying?', () => say(
          'ရွှေဆိုင်းတန်းက လူငယ်။ လတိုင်း လက်ချောင်းတွေမှာ ရွှေမှုန်နဲ့ လာတယ်။ စကား မပြောဘူး။ ခေါင်းလောင်းကို ခဏကြည့်ပြီး ပြန်သွားတာပဲ။ ကိုနေလင်းတဲ့။',
          'A fellow from the gold beaters’ street. Every month he comes with gold dust on his fingers. He never talks. He looks at the bell a while and goes. Ko Nay Lin, he’s called.'))]);
  };
  return [opt('ဆယ်နှစ်အရင်က ခေါင်းလောင်းတစ်လုံး ဝယ်ခဲ့ဖူးလား။', 'Did a bell come to you, ten years ago?', () => say(
    'ဒီဆိုင်မှာ စာရင်းတိုင်းက လျှို့ဝှက်ချက်ပဲ။ ဘာကြောင့် မေးတာလဲ။', 'In this shop every line of the book is a secret. Why do you ask?', [
      cost(c, BELL.look, 'စာအုပ်ကြည့်ခ ပေးမယ်။ ဘာကြောင့်လဲတော့ မမေးနဲ့။', `I’ll pay for a look at the book. No questions (${ks(BELL.look)}).`, () => (c.pay(BELL.look, ['စာအုပ်ကြည့်ခ', 'A look at the ledger']) ? ledger(false) : null)),
      ...(c.s.goodwill >= 15 ? [opt('သဇင်ရွာကပါ။ လူတွေ ကျွန်တော့်ကို သိပါတယ်။', 'I’m from Thazin. People will vouch for me.', () => ledger(false))] : []),
      opt('ဒီခေါင်းလောင်းလျှာကို ကြည့်ပါ။', 'Look at this. It’s the bell’s own tongue.', () => {
        c.toast(['သူ့မျက်လုံး တောက်သွားတယ်။ ဈေးတက်ပြီ', 'His eyes light up. The price has just gone up'], false);
        return ledger(true);
      }),
      later]))];
}

function brotherTalk(c: Ctx, step: string | undefined, say: Say): TalkChoice[] {
  const f = c.s.flags;
  if (step === 'brother') return [opt('ကိုနေလင်း…?', 'Ko Nay Lin…?', () => say(
    'အခု မဟုတ်ဘူး။ ရွှေက အချက်ကျမှ ပြားတာ။ ရပ်လိုက်ရင် အစကပြန်ထုရမယ်။ …စကားပြောချင်ရင် ဟိုဘက်က တူကို ယူ။',
    'Not now. Gold only spreads if you keep the count. If I stop I begin again. …If you want to talk, pick up the other hammer.', [
      opt('တူကို ကောက်ယူလိုက်တယ်။', '(Pick up the hammer and beat in time with him.)', () => { c.play('gold', () => { f.bellBeat = 1; return reveal(c, say); }); return null; }),
      opt('တူကို ချပါ အစ်ကို။ ကျွန်တော်ပါ။', 'Put it down, brother. It’s me.', () => reveal(c, say))]))];
  if ((step === 'price' || step === 'carry') && !f.nlHome) return [opt('အိမ်ပြန်ရအောင် အစ်ကို။', 'Come home with me, brother.', () => say(
    'ဆယ်နှစ်လုံးလုံး သူခိုးလို့ ခေါ်ခဲ့ကြတာ။ သူတို့ မေးရင် မင်း ဘာပြောမလဲ။', 'Ten years they’ve called me a thief. When they ask, what will you tell them?', [
      opt('အမှန်အတိုင်း ပြောမယ်။', 'The truth.', () => comeHome(c, say, 1)),
      opt('အစ်ကို့ကတိကို ကျွန်တော် စောင့်မယ်။', 'I’ll keep your promise for you.', () => comeHome(c, say, 2)),
      opt('မသိသေးဘူး။ ဒါပေမဲ့ ဘေးမှာ ရပ်နေမယ်။', 'I don’t know yet. But I’ll be standing beside you.', () => comeHome(c, say, 3)),
      later]))];
  if (step === 'end') return [opt('နေကောင်းလား အစ်ကို။', 'How are you, brother?', () => (f.nlHome
    ? say('ညတိုင်း ခေါင်းလောင်းသံ ကြားမှ အိပ်ပျော်တာ။ အဖေ့လယ်ကို မိုးဦးကျရင် အတူထွန်ကြမယ်။', 'I can’t sleep till I’ve heard the bell. When the rains come we’ll plough Father’s field together.')
    : say('လေသာတဲ့ညဆို ဒီကနေ ကြားရသလိုပဲ။ …နောက်နှစ် သီတင်းကျွတ်ကျရင် လာခဲ့မယ်။', 'On a still night I almost think I hear it from here. …Next festival of lamps, I’ll come.')))];
  return [];
}

function comeHome(c: Ctx, say: Say, promise: number): TalkLine {
  c.s.flags.nlHome = 1;
  c.s.flags.nlPromise = promise;
  c.goodwill(2);
  c.keep();
  return promise === 1 ? say('အဖေ့နာမည် ပျက်လိမ့်မယ်။ …ဒါပေမဲ့ ငါ မောနေပြီ။ သွားနှင့်၊ ငါ လိုက်လာမယ်။', 'It will stain Father’s name. …But I am tired. Go ahead; I’ll follow.')
    : promise === 2 ? say('ကျေးဇူးပဲ။ ဒါဆို ငါ ခေါင်းငုံ့ပြီး ပြန်လာလို့ ရပြီ။ သွားနှင့်။', 'Thank you. Then I can come back with my head bowed. Go ahead.')
      : say('အဲဒါ ငါကြားချင်ဆုံး အဖြေပဲ။ သွားနှင့်၊ ငါ လိုက်လာမယ်။', 'That’s the answer I most wanted. Go ahead; I’ll follow.');
}

/** He does not know yet that their father is dead. */
function reveal(c: Ctx, say: Say): TalkLine {
  const f = c.s.flags;
  const rest = () => say(
    'အဲဒီညက မင်း အသက်ရှူရပ်တော့မလို။ အဖေက ခေါင်းလောင်းကို ဖြုတ်တယ်၊ ငါက ထမ်းတယ်။ မနက်ကျရင် တစ်ယောက်ယောက်က သူခိုး ဖြစ်ရမယ်။ အဖေက မင်းကို ကျွေးမွေးဖို့ ကျန်ရမယ်။ “ကျွန်တော်လို့ ပြောလိုက်ပါ” လို့ ငါ ပြောခဲ့တာ။',
    'That night you had almost stopped breathing. Father took the bell down and I carried it. By morning somebody had to be the thief, and he had you to bring up. “Say it was me,” I told him.', [
      opt('ဆယ်နှစ်လုံးလုံး…', 'For ten years…', () => {
        f.bellFund = (f.bellFund ?? 0) + BELL.brother;
        c.goodwill(3);
        c.go('bell', 'price');
        return say(`မင်း အသက်ရှင်နေတာပဲ။ ဈေးမှန်ပါတယ်။ ဒီမှာ ငါစုထားတာ ${ks(BELL.brother)}။ ခေါင်းလောင်းကို အိမ်ပြန်ပို့ပေးပါ။ ဒါပေမဲ့ ရွာကို မပြောနဲ့နော်။ ငါ အဖေ့ကို ကတိပေးထားတာ။`,
          `You’re alive. It was a fair price. Here is what I’ve saved, ${ks(BELL.brother)}. Take the bell home. But don’t tell the village. I gave Father my word.`);
      })]);
  return say(
    `${f.bellBeat ? 'လက်က အဖေ့လက်လိုပဲ။ …' : ''}မင်းလား။ ဒီလောက်တောင် ကြီးနေပြီလား။ အဖေ လွှတ်လိုက်တာလား။`,
    `${f.bellBeat ? 'You have Father’s hands. …' : ''}Is it you? So tall? Did Father send you?`, [
      opt('အဖေ မရှိတော့ဘူး အစ်ကို။ မနှစ်က သီတင်းကျွတ်မှာ။', 'Father is gone, brother. Last year, at the festival of lamps.', () => say(
        '(တူသံ ရပ်သွားတယ်။ တစ်လမ်းလုံးမှာ သူ့တူတစ်ချောင်းပဲ တိတ်သွားတာ။) …ငါ့အကြောင်း မေးသေးလား။',
        '(His hammer stops. All along the street the others go on.) …Did he ask for me?', [
          opt('အစ်ကိုပို့တဲ့ စာအိတ်တွေ တစ်အိတ်မှ မဖွင့်ခဲ့ဘူး။ ဒါပေမဲ့ အကုန် သိမ်းထားတယ်။', 'He never opened your envelopes. But he kept every one.', () => {
            f.bellTold = 1;
            return say('…မဖွင့်ဘူးပေါ့။ ဖွင့်ရင် သုံးရမယ်။ သုံးရင် ငါ့ကို ခွင့်လွှတ်ရာ ရောက်မယ်။ သူ ခွင့်မလွှတ်နိုင်တာ ငါ့ကို မဟုတ်ဘူး။ သူ့ကိုယ်သူ။', '…No, he wouldn’t. Opened, they’d be spent; spent, it would mean it was over. It wasn’t me he couldn’t forgive. It was himself.', [ok('ဘာဖြစ်ခဲ့တာလဲ အစ်ကို။', 'What happened, brother?', rest)]);
          }),
          opt('နောက်ဆုံးအချိန်မှာ အစ်ကို့နာမည်ကို ခေါ်သွားတယ်။', 'At the end he called your name. (It isn’t true.)', () => {
            f.bellLie = 1;
            return say('…ခေါ်သွားတယ်။ (သူ မျက်နှာကို လက်နဲ့ အုပ်လိုက်တယ်။ လက်ချောင်းရာ ရွှေမှုန်တွေ ပါးပေါ်မှာ ကျန်ခဲ့တယ်။) တော်ပါပြီ။ အဲဒါလေးပဲ လိုချင်တာ။', '…He did. (He covers his face. His fingers leave gold on his cheeks.) That’s enough. That was all I wanted.', [ok('ဘာဖြစ်ခဲ့တာလဲ အစ်ကို။', 'What happened, brother?', rest)]);
          })])),
    ]);
}

// ---------------------------------------------------------------------------
// Part four: the festival of lamps

/** Before the whole village, by the bell. */
export function gathering(c: Ctx): TalkLine {
  const f = c.s.flags;
  const home = !!f.nlHome;
  const say = (who: string, my: string, en: string, choices: TalkChoice[]): TalkLine => ({ who, my, en, choices });
  const phoe = 'ဦးဖိုးသာ · U Phoe Thar';
  const nay = 'ကိုနေလင်း · Ko Nay Lin';

  const bless = () => say(phoe,
    '“အသက်တစ်ရာ ရှည်ပါစေ။ ဘေးရန်ကင်းပါစေ။ ရှေ့မှာ နှစ်တွေ အများကြီး ကျန်သေးတယ်။ အဲဒါတွေက တစ်ယောက်ယောက် ပေးသွားတဲ့ နှစ်တွေဆိုတာ မမေ့နဲ့။” ခေါင်းလောင်းကို ထိုးပါတော့။',
    '“May you live a hundred years, and may no harm come near you. You have many years ahead. Never forget that someone gave them to you.” Now, strike the bell.', [
      ok('ခေါင်းလောင်းဆီ သွားမယ်။', '(Go to the bell.)', () => { f.bellStruck = 0; c.go('bell', 'strike'); return null; })]);
  const kneel = () => say('သီတင်းကျွတ် ကန်တော့ပွဲ · The night of paying respects',
    'ဆီမီးတွေကြားမှာ တစ်ရွာလုံး ထိုင်ချလိုက်ကြတယ်။ သီတင်းကျွတ်ညမှာ ငယ်သူက ကြီးသူကို ကန်တော့တယ်။ ကြီးသူက ခွင့်လွှတ်တယ်။',
    'Among the lamps the whole village sits down. On this night the young bow to their elders, and the elders forgive.', [
      ok('ဒူးထောက်ပြီး ကန်တော့မယ်။', '(Kneel, hands together, and bow.)', bless)]);

  /** If the player said what was not true, he has seen the sealed envelopes by now. */
  const reckon = () => (home && f.bellLie ? say(nay,
    '“အိမ်မှာ စာအိတ်တွေ တွေ့ခဲ့တယ်။ တစ်အိတ်မှ အဖေ မဖွင့်ခဲ့ဘူး။ ငါ့နာမည်ကိုလည်း မခေါ်ခဲ့ဘူး မဟုတ်လား။”',
    '“I found the envelopes at the house. Father never opened one. He never called my name either, did he?”', [
      opt('တောင်းပန်ပါတယ် အစ်ကို။ နာမှာ စိုးလို့ပါ။', 'I’m sorry. I was afraid it would hurt you.', () => say(nay, '“နာတယ်။ ဒါပေမဲ့ သူ အကုန် သိမ်းထားတယ်။ အဲဒါ သူ့အဖြေပဲ။” (သူ မင်းပခုံးကို ကိုင်လိုက်တယ်။)', '“It does hurt. But he kept every one. That was his answer.” (He puts a hand on your shoulder.)', [ok('…', '…', kneel)])),
      opt('အစ်ကို ကြားချင်တာကို ပြောခဲ့တာ။', 'I told you what you wanted to hear.', () => {
        f.nlLeaves = 1;
        return say(nay, '“ဟုတ်တယ်။ ဒါပေမဲ့ ဆယ်နှစ်လုံးလုံး လူတွေ ကြားချင်တာကိုပဲ ပြောခဲ့တာ ငါလေ။ မင်းဆီကတော့ မလိုချင်ခဲ့ဘူး။” ပွဲပြီးရင် မြို့ပြန်မယ်တဲ့။', '“You did. But for ten years I was the one who told people what they wanted to hear. I didn’t want it from you.” After tonight, he says, he’ll go back to town.', [ok('…', '…', kneel)]);
      })]) : kneel());

  const end = (how: string) => { f.bellEnd = how === 'truth' ? 1 : how === 'borne' ? 2 : 3; };
  return say(phoe,
    `“ဆယ်နှစ် တိတ်နေခဲ့တာ။ ဒီညတော့ ပြန်လာပြီ။${home ? ' ဟိုမှာ ရပ်နေတာ ကိုနေလင်း မဟုတ်လား။' : ''} ပြောပါ ကလေး။ ဒီခေါင်းလောင်းကို ဘယ်သူ ယူသွားခဲ့တာလဲ။”`,
    `“Ten years silent, and tonight it is back.${home ? ' And is that Ko Nay Lin standing there?' : ''} Tell us, child. Who took this bell away?”`, [
      opt('အဖေပါ။ ကျွန်တော့်အသက်ကို ကယ်ဖို့ ပေါင်ခဲ့တာ။ အစ်ကိုက အပြစ်ကို ခံယူခဲ့တယ်။', 'My father. He pawned it to save my life, and my brother carried the blame.', () => {
        end('truth');
        c.goodwill(6);
        return say(phoe,
          `(အကြာကြီး တိတ်နေတယ်။) “ငါတို့ကို လာပြောခဲ့ရင် တစ်ရွာလုံး ငွေစုပေးခဲ့မှာ။ မပြောရဲအောင် ဖြစ်စေခဲ့တာက ငါတို့အပြစ်။${home ? ' ကိုနေလင်း၊ ငါတို့ကို ခွင့်လွှတ်ပါ။' : ' ကိုနေလင်းကို ပြောလိုက်ပါ။ အိမ်ပြန်လာပါလို့။'}”`,
          `(A long silence.) “Had he come to us, the whole village would have found the money. That he did not dare is our fault.${home ? ' Ko Nay Lin, forgive us.' : ' Tell Ko Nay Lin to come home.'}”`, [ok('…', '…', reckon)]);
      }),
      opt('အစ်ကိုပါ။ အစ်ကိုပဲ ပြန်ယူလာပေးတာ။', 'My brother. And it is my brother who has brought it back.', () => {
        end('borne');
        c.goodwill(3);
        return say(phoe,
          `“သူယူသွားတယ်၊ သူပြန်ပေးတယ်။ ဆယ်နှစ်က ရှည်လှပြီ။ ဒီညမှာ ခွင့်လွှတ်ရမယ်။”${home ? ' (ကိုနေလင်း မင်းကိုကြည့်ပြီး ခေါင်းညိတ်လိုက်တယ်။)' : ''}`,
          `“He took it, and he has given it back. Ten years is long enough. Tonight we forgive.”${home ? ' (Ko Nay Lin meets your eye, and nods.)' : ''}`, [ok('…', '…', reckon)]);
      }),
      opt('အသက်တစ်ချောင်း ကယ်ဖို့ သွားခဲ့တာပါ။ အခု ပြန်လာပြီ။', 'It went to save a life. Now it has come home.', () => {
        end('quiet');
        c.goodwill(4);
        return say(phoe,
          '(ဦးဖိုးသာက မင်းကို ကြာကြာ ကြည့်နေတယ်။) “…အဲဒီအသက်က ဒီမှာ ရပ်နေတာပဲ။ ရပြီ။ ငါတို့ ထပ်မမေးတော့ဘူး။”',
          '(U Phoe Thar looks at you a long time.) “…And there that life stands. Very well. We shall not ask again.”', [ok('…', '…', reckon)]);
      })]);
}

/** One stroke of the bell; the third ends the story. */
export function strike(c: Ctx): TalkLine | null {
  const f = c.s.flags;
  f.bellStruck = (f.bellStruck ?? 0) + 1;
  if (f.bellStruck < 3) { c.keep(); return null; }
  if (f.nlLeaves) f.nlHome = 0;
  const how = ['truth', 'truth', 'borne', 'quiet'][f.bellEnd ?? 1];
  c.goodwill(8);
  c.earn(BELL.envelope * BELL.envelopes, ['အစ်ကို့ စာအိတ်ဆယ်အိတ်', 'Your brother’s ten envelopes']);
  c.end('bell', f.nlHome ? `${how}Home` : how);
  return {
    who: 'သဇင်ခေါင်းလောင်း · The bell of Thazin',
    my: 'အမျှ… အမျှ… အမျှ…။ “သာဓု သာဓု သာဓု”။ အသံက လယ်ကွင်းတွေ၊ မြစ်ကို ဖြတ်ပြီး မန္တလေးဘက် ထွက်သွားတယ်။ စာအိတ်တွေကို ဖွင့်ချိန်တန်ပြီ။ “ခေါင်မိုးပြင်ဖို့” တဲ့။',
    en: 'You share the merit three times, and the village answers, “Well done.” The sound goes out over the fields, over the river, towards Mandalay. It is time to open the envelopes. “For the roof,” they say.',
    choices: [opt('ရှေ့မှာ နှစ်တွေ အများကြီး ကျန်သေးတယ်။', 'There are many years ahead.', () => null)],
  };
}

/** The first morning: a word before the player walks out into the world. */
export function prologue(c: Ctx): TalkLine {
  return {
    who: 'သဇင်ရွာ · Thazin Village',
    my: 'အသက် နှစ်ဆယ်။ မြစ်နားက အိမ်၊ လယ်တစ်ကွက်၊ ငွေ နည်းနည်း။ အဖေ မရှိတော့တာ တစ်နှစ်နီးပြီ။ ဒီမနက် ဦးဖိုးသာက မင်းကို လက်ဖက်ရည်ဆိုင်မှာ စောင့်နေတယ်။ အဖေ မှာခဲ့တဲ့စကား ရှိတယ်တဲ့။',
    en: 'You are twenty. A house by the river, a field, a little money. Your father has been gone almost a year. This morning U Phoe Thar is waiting for you at the tea stall: he is keeping something your father said.',
    choices: [
      opt('သွားတွေ့မယ်။', 'I’ll go and see him.', () => { c.start('bell', 'elder'); return null; }),
      opt('နောက်မှ။ အခုတော့ ကိုယ့်ဘာသာ လျှောက်ကြည့်မယ်။', 'Later. I’d rather find my own way first.', () => { c.s.flags.prologue = 1; c.keep(); return null; }),
    ],
  };
}
