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
  /** Bamboo and iron in hand for building. */
  stock: { bamboo: number; iron: number };
  /** What stands round the pagoda, one number a site (SITES): 0 nothing, 1 built, 2 bound with iron. */
  fort: number[];
  /** How whole each of them is, 0 to 1. */
  sound: number[];
  /** Bamboo clumps already cut today, one bit each. */
  cuts: number;
  /** Nights the pagoda was held, and nights it was not. */
  heldNights: number;
  lostNights: number;
  /** Times the smith has worked on the player's weapon. */
  blade: number;
  /** The companions stay at the pagoda instead of coming along. */
  stay: boolean;
  /** How hard they press, -2 to 2: it follows how the player's nights go (GRADES). */
  ease: number;
}

// ---------------------------------------------------------------------------
// The stockade round Thazin's pagoda

export type SiteKind = 'fence' | 'trap' | 'fire';
export interface Site { kind: SiteKind; /** Bearing from the pagoda: x is cos, z is sin. */ a: number; /** Metres from it. */ r: number; }
/** Radius of the fence, the bearings of its four ways in, and half the angle each fence covers. */
export const FENCE_R = 11.5;
export const GAPS = [0, 1, 2, 3].map((i) => i * Math.PI / 2);
export const HALF = 0.275;
export const SITES: Site[] = [
  // two lengths of fence between each way in and the next
  ...GAPS.flatMap((g): Site[] => [0.51, 1.06].map((d) => ({ kind: 'fence', a: g + d, r: FENCE_R }))),
  ...GAPS.map((a): Site => ({ kind: 'trap', a, r: 14.2 })),
  ...GAPS.map((g): Site => ({ kind: 'fire', a: g - 0.19, r: 12.6 })),
];
export const COST: Record<SiteKind, number> = { fence: 3, trap: 2, fire: 2 };
/** Binding a fence with iron. */
export const BIND = { iron: 1, bamboo: 1 };
/** Bundles from one clump, once a day. */
export const CUT = 6;
/** Iron for each of the smith's three pieces of work on the player's weapon. */
export const BLADE = [2, 3, 4];

/** What the witch sends on a given night. The first is the gentlest; after the last they come round again, more of them. */
export interface Omen { id: 'first' | 'runners' | 'wind' | 'giants' | 'mist' | 'around'; waves: number; more: number; /** Seconds a fire basket burns. */ fire: number; kind?: 'quick' | 'heavy'; /** How many sides they come from at once. */ sides: number; }
export const OMENS: Omen[] = [
  { id: 'first', waves: 2, more: 0, fire: 90, sides: 1 },
  { id: 'runners', waves: 3, more: 1, fire: 80, kind: 'quick', sides: 2 },
  { id: 'wind', waves: 3, more: 1, fire: 28, sides: 2 },
  { id: 'giants', waves: 3, more: 0, fire: 80, kind: 'heavy', sides: 2 },
  { id: 'mist', waves: 3, more: 2, fire: 80, sides: 3 },
  { id: 'around', waves: 4, more: 1, fire: 70, sides: 4 },
];
export const omenOf = (s: CurseState) => OMENS[s.heldNights < OMENS.length ? s.heldNights : 1 + (s.heldNights - 1) % (OMENS.length - 1)];
export const SIEGE = {
  /** In a wave on the first night, and at most. */
  size: 3, most: 9,
  /** Seconds between waves. */
  rest: 9,
  /** Light the lamps win back each second between waves, of 100. */
  mend: 2.2,
  /** Strength a fence loses to one blow: bamboo, and bound with iron. The heavy ones do twice as much. */
  batter: [0, 0.085, 0.045],
  /** Iron and bamboo left behind when the night is held. */
  spoils: { iron: 3, bamboo: 4 },
};

// ---------------------------------------------------------------------------
// Those who stand with the player

export type Role = 'fighter' | 'smith' | 'sling' | 'healer' | 'builder';
/** Who becomes what once given back, in the order the held nights give them back. */
export const MATES: [id: string, role: Role][] = [['tz8', 'fighter'], ['tz9', 'smith'], ['tz7', 'healer'], ['kyaw', 'sling'], ['tz1', 'builder'], ['nl2', 'fighter']];
/** At most this many come along; the rest keep watch at the pagoda. */
export const ALONG = 2;

export const fresh = (): CurseState => ({
  version: 2, step: 'wake', falls: 0, nights: 0, lamps: 0, dolls: 0, bamboo: 0, jars: 0, finds: {}, items: {}, healed: [],
  follow: '', torch: false, toddy: 1, truth: false, end: null,
  stock: { bamboo: 6, iron: 0 }, fort: SITES.map(() => 0), sound: SITES.map(() => 1), cuts: 0, heldNights: 0, lostNights: 0, blade: 0, stay: false, ease: 0,
});

/** A game begun before the story had chapters goes on from the nearest place in it. */
export function upgrade(old: { version: number }): CurseState {
  // what was added since the save was made begins as in a new game
  if (old.version === 2) return { ...fresh(), ...old } as CurseState;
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

/** One step of difficulty. */
export interface Grade {
  /** Chance that one already swinging comes on through a light blow. */ grit: number;
  /** Seconds of rest between its attacks, against 1. */ rest: number;
  /** Seconds before one that was staggered attacks again. */ daze: number;
  /** Breath knocked out by a swipe. */ claw: number;
  /** The warning before an attack, and how fast strength runs out when held, against 1. */ warn: number; drain: number;
  /** More, or fewer, in a wave; light the lamps lose to one blow. */ wave: number; smite: number;
  /** Curses the player can take in the duel, seconds between them and before each falls, against 1. */ bear: number; cast: number; fuse: number;
  /** Hits the village takes away after each round, and seconds she aims ahead of someone running. */ heal: number; lead: number;
}
const GRADES: Grade[] = [
  { grit: 0, rest: 1.6, daze: 0.7, claw: 0.22, warn: 1.3, drain: 0.7, wave: -1, smite: 1.3, bear: 7, cast: 1.5, fuse: 1.4, heal: 4, lead: 0 },
  { grit: 0.2, rest: 1.3, daze: 0.45, claw: 0.27, warn: 1.15, drain: 0.85, wave: 0, smite: 1.7, bear: 6, cast: 1.25, fuse: 1.2, heal: 3, lead: 0.2 },
  { grit: 0.45, rest: 1, daze: 0.25, claw: 0.32, warn: 1, drain: 1, wave: 0, smite: 2.2, bear: 5, cast: 1.15, fuse: 1.1, heal: 2, lead: 0.4 },
  { grit: 0.7, rest: 0.8, daze: 0.1, claw: 0.36, warn: 0.9, drain: 1.08, wave: 1, smite: 2.6, bear: 4, cast: 1, fuse: 1, heal: 1, lead: 0.5 },
  { grit: 0.9, rest: 0.6, daze: 0, claw: 0.4, warn: 0.82, drain: 1.15, wave: 2, smite: 3.6, bear: 4, cast: 0.85, fuse: 0.92, heal: 1, lead: 0.5 },
];
export const grade = (s: CurseState) => GRADES[s.ease + 2];
/** One step harder or easier. */
export function press(s: CurseState, by: number) { s.ease = Math.max(-2, Math.min(2, s.ease + by)); }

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
  force: (s.finds.staff ? 1.35 : 1) + s.blade * 0.35,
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
  constructor(private bold: number, private drain = 1) {}
  press() { this.v = Math.min(1, this.v + 0.085); }
  /** 'free', 'lost', or null while it goes on. */
  update(dt: number): 'free' | 'lost' | null {
    if (this.v >= 1) return 'free';
    this.t += dt;
    this.v -= dt * this.drain * (0.17 + this.bold * 0.012 + this.t * 0.02);
    return this.v <= 0 ? 'lost' : null;
  }
}
