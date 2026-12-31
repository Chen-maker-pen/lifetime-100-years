import type { MateId } from './people';

// What the paint match writes down. Money and the clock are the game's own.

export interface PaintState {
  matches: number; wins: number;
  /** Painted by the player, all told, and the most in one match. */
  got: number; best: number;
  /** Matches lost to nobody's paint: still standing at the end. */
  stood: number;
  /** Players a side, last time. */
  size: number;
  /** Friends asked to be on the player's side. */
  side: MateId[];
}
export const fresh = (): PaintState => ({ matches: 0, wins: 0, got: 0, best: 0, stood: 0, size: 4, side: [] });
/** What the winners share, and what each splash is worth. */
export const PURSE: Record<number, number> = { 3: 2500, 4: 3500, 5: 5000 };
export const EACH = 500;
