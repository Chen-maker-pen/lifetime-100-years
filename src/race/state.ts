import type { CourseId } from './courses';
import type { FriendId } from './friends';

// What the racing mood writes down. Money and the clock are the game's own.

export interface RaceState {
  /** The chapter to be raced next; CHAPTERS.length once the story is told. */
  step: number;
  /** The scene that opens this chapter has been played. */
  opened: boolean;
  /** How things stand with the friends, by what has been said to them. */
  trust: Partial<Record<FriendId, number>>;
  /** Rattled before the next race. */
  heat: Partial<Record<FriendId, number>>;
  /** Lost in a row at this chapter: the others ease off a little each time. */
  tries: number;
  /** Stopped for Bo Bo on the Pathein Gyi road. */
  helped: boolean;
  end: 'tea' | 'alone' | null;
  /** Best time over each course, by course and vehicle. */
  best: Partial<Record<CourseId, number>>;
  races: number; wins: number;
  engine: number; tyres: number;
  /** Quarrels already settled, so that a new one comes next. */
  quarrel: number;
  /** The long race: told about it, how often it was lost in a row, and how often it was won. */
  long?: { opened: boolean; tries: number; wins: number };
}

export const fresh = (): RaceState => ({
  step: 0, opened: false, trust: {}, heat: {}, tries: 0, helped: false, end: null, best: {}, races: 0, wins: 0, engine: 0, tyres: 0, quarrel: 0,
});

/** What U Sein Win asks for each better engine and set of tyres. */
export const PRICES = [6000, 14000, 30000];
export const tuneOf = (s: RaceState) => ({ top: 1 + s.engine * 0.022, pull: 1 + s.engine * 0.06, corner: 1 + s.tyres * 0.06 });
