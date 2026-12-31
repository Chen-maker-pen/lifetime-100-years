import type { CropId } from '../farmlife/crops';
import type { CarterId } from './people';

// What the cart races write down, kept with the farming mood's own record.

export interface FairState {
  /** The race of the story to be run next; 3 once it is told. */
  step: number;
  /** The scene that opens it has been played. */
  opened: boolean;
  /** Lost in a row at it: the others ease off a little each time. */
  tries: number;
  /** Portions the bullocks have been fed since they last raced. */
  fed: number;
  races: number; wins: number;
  best: number | null;
  /** The last day prize money was won in an ordinary race. */
  paid: number;
  /** Laughed at before the race: they drive harder. */
  riled: Partial<Record<CarterId, boolean>>;
}
export const freshFair = (): FairState => ({ step: 0, opened: false, tries: 0, fed: 0, races: 0, wins: 0, best: null, paid: -1, riled: {} });

/** What bullocks like, how much of it makes a portion, and what it is worth to them. */
export const FEED: { crop: CropId; n: number }[] = [{ crop: 'corn', n: 8 }, { crop: 'peanut', n: 2 }, { crop: 'sunflower', n: 2 }, { crop: 'melon', n: 2 }];
export const PORTIONS = 3;
/** Sesame cake from the stall, for whoever has grown nothing yet. */
export const CAKE = 1500;
