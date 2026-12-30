// The cursed village: what has happened so far, and every number that decides
// a fight. Plain data and rules, no three.js and no DOM.

/**
 * The thread of the story, in order. By day the player looks for what the
 * night will need; nothing gained is ever lost again, so no night is like the last.
 */
export type Step = 'wake' | 'aye' | 'phoe' | 'well' | 'dusk' | 'lamps' | 'morning' | 'arms' | 'elder' | 'hut' | 'rescue' | 'heal' | 'muster' | 'final' | 'over';
/** What can be found by day: weapons, things to wear and powers. */
export type Find = 'staff' | 'sling' | 'net' | 'armour' | 'sandals' | 'flare' | 'wind';
/** What it takes to free the Sayadaw. */
export type Item = 'turmeric' | 'thread' | 'lotus' | 'beads';
export type Ending = 'truth' | 'mercy' | 'bind' | 'take';

export interface CurseState {
  version: 2;
  step: Step;
  /** Times a zombie has had the better of the player. The fifth ends the mission. */
  falls: number;
  nights: number;
  /** Lamps lit round Thazin's pagoda, one bit each. */
  lamps: number;
  /** Straw dolls burned, one bit each: all of them give the flare. */
  dolls: number;
  /** Bamboo cut for the armour, one bit each. */
  bamboo: number;
  /** Jars broken at the riverside market, one bit each. */
  jars: number;
  finds: Partial<Record<Find, true>>;
  items: Partial<Record<Item, true>>;
  /** Everyone given back to themselves, by resident id. For good. */
  healed: string[];
  /** The find, item or place the Activities card follows, if one was picked in the journal. */
  follow: string;
  torch: boolean;
  /** Cups of toddy: a while unseen. */
  toddy: number;
  /** U Phoe Thar has promised to say it in front of everyone. */
  truth: boolean;
  end: Ending | null;
}

export const fresh = (): CurseState => ({
  version: 2, step: 'wake', falls: 0, nights: 0, lamps: 0, dolls: 0, bamboo: 0, jars: 0, finds: {}, items: {}, healed: [],
  follow: '', torch: false, toddy: 1, truth: false, end: null,
});

/** A game begun before the story had chapters goes on from the nearest place in it. */
export function upgrade(old: { version: number }): CurseState {
  if (old.version === 2) return old as CurseState;
  const o = old as unknown as Partial<Omit<CurseState, 'step'>> & { step: string };
  const early = ['wake', 'aye', 'phoe', 'well', 'dusk', 'lamps', 'morning'];
  return {
    ...fresh(), step: o.end ? 'over' : early.includes(o.step) ? o.step as Step : 'arms',
    falls: o.falls ?? 0, nights: o.nights ?? 0, lamps: o.lamps ?? 0, dolls: o.dolls ?? 0, torch: o.torch ?? false, toddy: o.toddy ?? 1, end: o.end ?? null,
    finds: (o.dolls ?? 0) === 31 ? { flare: true } : {},
  };
}

export const FALLS = 5;
export const LAMPS = 4;
export const DOLLS = 5;
export const BAMBOO = 3;
export const JARS = 3;
export const TODDY_MOST = 3;
/** Finds needed before anyone would dare go looking for the Sayadaw. */
export const ARMED = 3;
export const FINDS: Find[] = ['staff', 'sling', 'net', 'armour', 'sandals', 'wind', 'flare'];
export const ITEMS: Item[] = ['turmeric', 'thread', 'lotus', 'beads'];

const CHAPTERS: Step[][] = [['wake', 'aye', 'phoe', 'well', 'dusk', 'lamps', 'morning'], ['arms'], ['elder', 'hut', 'rescue'], ['heal'], ['muster', 'final', 'over']];
/** 1 to 5. */
export const chapterOf = (step: Step) => CHAPTERS.findIndex((c) => c.includes(step)) + 1;
export const have = (o: object) => Object.keys(o).length;

/** They turn at nightfall and are themselves again at first light. */
export const DUSK = 18.8;
export const DAWN = 5.3;
export const isNight = (hour: number) => hour >= DUSK || hour < DAWN;
/** Minutes from now until the clock next shows this hour. */
export const until = (minutes: number, hour: number) => ((hour * 60 - minutes % 1440) + 1440) % 1440 || 1440;
/** The witch comes to the ruins only when it is fully dark. */
export const HAUNT = { from: 20, to: 4 };
export const haunting = (hour: number) => hour >= HAUNT.from || hour < HAUNT.to;

export const count = (bits: number) => { let n = 0; for (let b = bits; b; b >>= 1) n += b & 1; return n; };
export const all = (bits: number, n: number) => bits === (1 << n) - 1;

/** One more fall. True when it was the last. */
export function fall(s: CurseState) { s.falls = Math.min(FALLS, s.falls + 1); return s.falls >= FALLS; }

// ---------------------------------------------------------------------------
// The night

/** How the turned move and notice: worse from chapter to chapter, not from night to night. The player walks at 2 and jogs at 3.8 m/s. */
export function menace(s: CurseState) {
  const bold = Math.max(0, chapterOf(s.step) - 1);
  return {
    /** How many come near at once. */
    pack: 4 + bold,
    /** How many of those go for the player at the same time; the rest wander. */
    hunt: 3 + bold,
    /** How many attack at the same moment. */
    bold: bold < 1 ? 1 : 2,
    speed: 2.55 + bold * 0.09,
    /** How far off they notice someone walking, metres. */
    sense: 15 + bold,
  };
}

/** What the player's finds make of them. */
export const kit = (s: CurseState) => ({
  reach: s.finds.staff ? 2.7 : FIGHT.reach,
  /** What a blow is worth, against a plain stick. */
  force: s.finds.staff ? 1.35 : 1,
  down: s.finds.staff ? 7 : FIGHT.down,
  pace: s.finds.sandals ? 1.14 : 1,
  /** Breath won back, and spent running. */
  rest: s.finds.wind ? 1.9 : 1,
  tire: s.finds.sandals ? 0.7 : 1,
});
/** Seconds before each can be used again, and how far it reaches. */
export const TOOLS = {
  sling: { wait: 3.5, reach: 16, down: 4 },
  net: { wait: 22, reach: 6, down: 9 },
  flare: { wait: 35, reach: 8, down: 6 },
};
/** The Sayadaw's gift: blows of loving-kindness, three at a time. */
export const GRACE = { most: 3, wait: 8 };

export const FIGHT = {
  /** Reach and half angle of the stick. */
  reach: 2.2,
  /** Breath knocked out by a swipe. */
  claw: 0.34,
  /** Seconds one stays down. The elder lies long enough to be listened to. */
  down: 5, downElder: 10,
  /** Close enough to lunge, the warning before it, and how near its hands must land. */
  lunge: 1.6, windup: 0.6, grab: 0.95,
  /** Nobody can take hold of a player who has just broken free. */
  grace: 2.5,
};

/** Breath: spent by running and striking, won back by standing or walking. 0 to 1. */
export class Breath {
  v = 1;
  /** Out of breath: no running until some of it is back. */
  spent = false;
  update(dt: number, speed: number, rest = 1, tire = 1) {
    this.v += dt * (speed > 2.8 ? -tire / 8 : speed > 0.3 ? rest / 7 : rest / 4);
    this.clamp();
  }
  use(n: number) { if (this.spent || this.v < n * 0.5) return false; this.v -= n; this.clamp(); return true; }
  private clamp() {
    this.v = Math.max(0, Math.min(1, this.v));
    if (this.v === 0) this.spent = true;
    else if (this.v > 0.35) this.spent = false;
  }
}

/** Held by one of them: press fast enough to push it off before the strength runs out. */
export class Struggle {
  v = 0.45;
  private t = 0;
  constructor(private bold: number) {}
  press() { this.v = Math.min(1, this.v + 0.085); }
  /** 'free', 'lost', or null while it goes on. */
  update(dt: number): 'free' | 'lost' | null {
    if (this.v >= 1) return 'free';
    this.t += dt;
    this.v -= dt * (0.17 + this.bold * 0.012 + this.t * 0.02);
    return this.v <= 0 ? 'lost' : null;
  }
}
