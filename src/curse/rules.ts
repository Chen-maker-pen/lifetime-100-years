// The cursed village: what has happened so far, and every number that decides
// a fight. Plain data and rules, no three.js and no DOM.

/** The main thread of the story. `ways` is the open middle: three ways to loosen the curse, in any order. */
export type Step = 'wake' | 'aye' | 'phoe' | 'well' | 'dusk' | 'lamps' | 'morning' | 'hut' | 'ways' | 'midnight' | 'over';
export type Way = 'water' | 'straw' | 'blood';
/** Blood: hear the elder at night, find the daughter, break the jars in town, go back to her. */
export type BloodStep = 'listen' | 'daughter' | 'jars' | 'return' | 'done';
export type Ending = 'truth' | 'mercy' | 'bind' | 'take';
export type Gift = 'ash' | 'turmeric' | 'palm';

export interface CurseState {
  version: 1;
  step: Step;
  /** Times a zombie has had the better of the player. The fifth ends the mission. */
  falls: number;
  /** Nights lived through: each one makes them bolder. */
  nights: number;
  /** Lamps lit round Thazin's pagoda, one bit each. */
  lamps: number;
  /** Straw dolls burned, one bit each. */
  dolls: number;
  /** Jars broken at the riverside market, one bit each. */
  jars: number;
  /** What is in the bag for the well. */
  gifts: Partial<Record<Gift, true>>;
  /** What has gone into the well so far, in order. */
  poured: Gift[];
  well: boolean;
  blood: BloodStep;
  /** The way the Activities card follows. */
  follow: Way;
  torch: boolean;
  /** Cups of toddy: a while unseen. */
  toddy: number;
  /** U Phoe Thar has promised to say it in front of everyone. */
  truth: boolean;
  /** The daughter will not speak again until this game day. */
  hurt: number;
  end: Ending | null;
}

export const fresh = (): CurseState => ({
  version: 1, step: 'wake', falls: 0, nights: 0, lamps: 0, dolls: 0, jars: 0, gifts: {}, poured: [], well: false, blood: 'listen',
  follow: 'blood', torch: false, toddy: 1, truth: false, hurt: 0, end: null,
});

export const FALLS = 5;
export const LAMPS = 4;
export const DOLLS = 5;
export const JARS = 3;
export const TODDY_MOST = 3;
/** The riddle in the healer's book: what the fire leaves, what the earth hides, what the palm weeps. */
export const POUR: Gift[] = ['ash', 'turmeric', 'palm'];

/** They turn at nightfall and are themselves again at first light. */
export const DUSK = 18.8;
export const DAWN = 5.3;
export const isNight = (hour: number) => hour >= DUSK || hour < DAWN;
/** Minutes from now until the clock next shows this hour. */
export const until = (minutes: number, hour: number) => ((hour * 60 - minutes % 1440) + 1440) % 1440 || 1440;
/** The witch comes to the ruins only in the dead of night. */
export const HAUNT = { from: 21, to: 4 };
export const haunting = (hour: number) => hour >= HAUNT.from || hour < HAUNT.to;

export const count = (bits: number) => { let n = 0; for (let b = bits; b; b >>= 1) n += b & 1; return n; };
export const all = (bits: number, n: number) => bits === (1 << n) - 1;

export const strawDone = (s: CurseState) => all(s.dolls, DOLLS);
export const waysDone = (s: CurseState) => Number(s.well) + Number(strawDone(s)) + Number(s.blood === 'done');

/** Pours one thing into the well. In the wrong order the water throws it all back, and the ash must be gathered again. */
export function pour(s: CurseState, g: Gift): 'good' | 'done' | 'wrong' {
  if (POUR[s.poured.length] !== g) {
    s.poured = [];
    delete s.gifts.ash;
    return 'wrong';
  }
  s.poured.push(g);
  if (s.poured.length < POUR.length) return 'good';
  s.well = true;
  s.gifts = {};
  s.poured = [];
  return 'done';
}

/** One more fall. True when it was the last. */
export function fall(s: CurseState) { s.falls = Math.min(FALLS, s.falls + 1); return s.falls >= FALLS; }

// ---------------------------------------------------------------------------
// The night

/** How the turned move and notice, eased by what the player has undone. The player walks at 2 and jogs at 3.8 m/s. */
export function menace(s: CurseState) {
  const bold = Math.min(6, s.nights);
  return {
    /** How many come near at once. */
    pack: Math.min(9, 4 + bold - (s.well ? 2 : 0)),
    /** How many of those go for the player at the same time; the rest wander. */
    hunt: Math.max(2, 2 + Math.ceil(bold * 0.8) - (s.well ? 2 : 0)),
    speed: (2.55 + bold * 0.07) * (s.well ? 0.85 : 1),
    /** How far off they notice someone walking, metres. */
    sense: (15 + bold) * (strawDone(s) ? 0.6 : 1),
  };
}

export const FIGHT = {
  /** Reach and half angle of the stick. */
  reach: 2.2, arc: 1.25,
  rest: 0.65, cost: 0.2,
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
  update(dt: number, speed: number) {
    this.v += dt * (speed > 2.8 ? -1 / 8 : speed > 0.3 ? 1 / 7 : 1 / 4);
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
  constructor(private nights: number) {}
  press() { this.v = Math.min(1, this.v + 0.085); }
  /** 'free', 'lost', or null while it goes on. */
  update(dt: number): 'free' | 'lost' | null {
    if (this.v >= 1) return 'free';
    this.t += dt;
    this.v -= dt * (0.17 + Math.min(6, this.nights) * 0.012 + this.t * 0.02);
    return this.v <= 0 ? 'lost' : null;
  }
}
