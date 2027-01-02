import type { Look } from '../thazin/avatar';
import type { T2 } from '../living/missions';
import type { GameId, Skill } from './play';

// Who sits down to a board at the tea stalls, weakest first, how well they play
// and what they say over it. Everything in `says` is spoken aloud
// (tools/voices/lines.mjs reads it from here).

export type Word = 'hello' | 'again' | 'takes' | 'ouch' | 'check' | 'won' | 'lost' | 'draw';
export interface Foe {
  id: string;
  name: T2;
  role: T2;
  level: T2;
  look: Look;
  skill: Record<GameId, Skill>;
  /** What beating them pays, once a day for each game. */
  prize: number;
  says: Record<Word, T2[]>;
}

/** The loser pays for the tea. */
export const TEA = 500;

export const FOES: Foe[] = [
  {
    id: 'toe', name: ['မောင်တိုး', 'Maung Toe'], role: ['ကစားတတ်ခါစ', 'has only just learned'], level: ['လွယ်', 'Easy'], prize: 1000,
    look: { outfit: 'longyi', model: 'man', shirt: '#d8743a', longyi: '#2f4a6a', hat: false },
    skill: { chess: { depth: 1, ms: 400, slip: 130 }, checkers: { depth: 1, ms: 400, slip: 70 } },
    says: {
      hello: [['လာ၊ ကစားကြမယ်။ ကျွန်တော် အခုမှ သင်တာနော်။', 'Come on, let’s play. I’ve only just learned, mind.']],
      again: [['နောက်တစ်ပွဲ ထပ်ကစားမယ်။', 'One more game!']],
      takes: [['ရပြီ။', 'Got one!'], ['ဟေး၊ စားလိုက်ပြီ။', 'Hey, I took it!']],
      ouch: [['ဟာ၊ မမြင်လိုက်ဘူး။', 'Oh! I didn’t see that.'], ['အဲဒါ ဘယ်လိုလုပ်လိုက်တာလဲ။', 'How did you do that?']],
      check: [['ဘုရင်ကို ခွေပြီနော်။', 'Check!']],
      won: [['ကျွန်တော် နိုင်သွားပြီ။ တကယ်ကြီးလား။', 'I won? Really?']],
      lost: [['ရှုံးသွားပြီ။ နောက်တစ်ခါ ပြန်သင်ပေးပါ။', 'I lost. Teach me that next time.']],
      draw: [['သရေပဲ။ မဆိုးဘူးနော်။', 'A draw. Not bad, eh?']],
    },
  },
  {
    id: 'myo', name: ['ကိုမျိုး', 'Ko Myo'], role: ['ဆိုက်ကားဆရာ', 'trishaw driver'], level: ['သာမန်', 'Medium'], prize: 2500,
    look: { outfit: 'longyi', model: 'farmer', shirt: '#4f7a62', longyi: '#5a2a30', hat: false },
    skill: { chess: { depth: 2, ms: 900, slip: 45 }, checkers: { depth: 3, ms: 700, slip: 24 } },
    says: {
      hello: [['ခရီးသည် စောင့်ရင်း တစ်ပွဲလောက် ကစားမလား။', 'How about a game while I wait for a fare?']],
      again: [['ရသေးတယ်၊ ထပ်ကစားမယ်။', 'There’s still time. Again.']],
      takes: [['ဒါလေးတော့ ယူလိုက်မယ်။', 'I’ll have that one.'], ['အလကားရတာပဲ။', 'That one was free.']],
      ouch: [['အေးပါ၊ ယူပါ။', 'All right, take it.'], ['ဒီတစ်ခုတော့ နာတယ်ကွာ။', 'Now that one hurts.']],
      check: [['ဘုရင် သတိထားဦး။', 'Mind your king.']],
      won: [['လက်ဖက်ရည် တစ်ခွက် ရပြီဟေ့။', 'That’s a cup of tea for me!']],
      lost: [['မင်း တော်တယ်။ လက်ဖက်ရည် ငါ တိုက်မယ်။', 'You’re good. The tea is on me.']],
      draw: [['ဘယ်သူမှ မရှုံးဘူး၊ ကောင်းတယ်။', 'Nobody lost. That’s fine by me.']],
    },
  },
  {
    id: 'sanyi', name: ['ဒေါ်စန်းရီ', 'Daw San Yi'], role: ['အငြိမ်းစား ကျောင်းဆရာမ', 'retired schoolteacher'], level: ['ခက်', 'Hard'], prize: 5000,
    look: { outfit: 'longyi', model: 'auntie', shirt: '#f0ead8', longyi: '#2f5a3e' },
    skill: { chess: { depth: 3, ms: 1500, slip: 12 }, checkers: { depth: 5, ms: 1000, slip: 6 } },
    says: {
      hello: [['ထိုင်ပါ။ မလောနဲ့၊ စဉ်းစားပြီးမှ ရွှေ့။', 'Sit down. Don’t rush: think, then move.']],
      again: [['ကောင်းပြီ၊ အစကနေ ပြန်စမယ်။', 'Very well, from the beginning.']],
      takes: [['ဒီအကွက်ကို သတိမထားမိဘူးလား။', 'You didn’t notice that one?'], ['ဒါက သင်ခန်းစာပဲ။', 'Let that be a lesson.']],
      ouch: [['ကောင်းတဲ့ အကွက်ပဲ။', 'That was a good move.'], ['သေချာ စဉ်းစားထားတာပဲ။', 'You thought that through.']],
      check: [['ဘုရင် အန္တရာယ်ရှိတယ်။', 'Your king is in danger.']],
      won: [['ရှုံးတာ မရှက်နဲ့။ ပြန်စဉ်းစားကြည့်။', 'No shame in losing. Go over it again in your head.']],
      lost: [['တော်လိုက်တာ။ ကျောင်းသားဟောင်းတွေထက်တောင် သာတယ်။', 'Well done. You beat even my old pupils.']],
      draw: [['နှစ်ယောက်လုံး ကောင်းကောင်း ကစားခဲ့တယ်။', 'We both played well.']],
    },
  },
  {
    id: 'khet', name: ['ဦးဘခက်', 'U Ba Khet'], role: ['လက်ဖက်ရည်ဆိုင် ချန်ပီယံ', 'champion of the tea stalls'], level: ['အခက်ဆုံး', 'Hardest'], prize: 10000,
    look: { outfit: 'longyi', shirt: '#f1ede2', longyi: '#3a2a4a', jacket: '#6a3a2c', old: true },
    skill: { chess: { depth: 12, ms: 2200, slip: 0 }, checkers: { depth: 20, ms: 1600, slip: 0 } },
    says: {
      hello: [['ငါ့ကို နိုင်ဖို့ မလွယ်ဘူး။ ထိုင်။', 'I am not easy to beat. Sit.']],
      again: [['နောက်တစ်ပွဲ။ ဒီတစ်ခါ ပိုစဉ်းစားမယ်။', 'Another. This time I’ll think harder.']],
      takes: [['ဟင်း၊ စောစောကတည်းက မြင်ထားတာ။', 'Hm. I saw that long ago.'], ['တစ်ကောင် ကျပြီ။', 'One down.']],
      ouch: [['အင်း၊ မဆိုးဘူး။', 'Hm. Not bad.'], ['ယူလိုက်။ ငါ ပေးလိုက်တာ။', 'Take it. I gave it to you.']],
      check: [['ဘုရင် ဘယ်ပြေးမလဲ။', 'Where will your king run?']],
      won: [['နှစ်သုံးဆယ် ကစားလာတာကွ။', 'Thirty years I’ve been playing.']],
      lost: [['ဟေ၊ ငါ ရှုံးတယ်။ တစ်ရွာလုံး ပြောပြရမယ်။', 'What? I lost! The whole village must hear of this.']],
      draw: [['ငါ့ကို သရေကျအောင် ကစားနိုင်တာ မင်းပဲ ရှိတယ်။', 'You’re the only one who ever held me to a draw.']],
    },
  },
];
export const foeOf = (id: string) => FOES.find((f) => f.id === id) ?? FOES[0];
