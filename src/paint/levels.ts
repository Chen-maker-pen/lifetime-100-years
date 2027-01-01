import type { T2 } from '../living/missions';

// Ten steps from a gentle first afternoon to seven against three.

/** How good the other side is. 1 is what the friends can do by themselves. */
export interface Skill {
  /** How wide their paint goes: above 1 they miss more. */
  wild: number;
  /** Seconds more (or fewer) before they fire at someone they have seen. */
  slow: number;
  /** Pause between bursts, and how fast they run. */
  rest: number; run: number;
  /** Metres they see with a marker in their hands. */
  sight: number;
}
/** What helps the player to hit. */
export interface Help {
  /** Radius within which a ball of the player's counts, metres. */
  body: number;
  /** Degrees off within which a shot goes to whoever is nearly in the sights. */
  pull: number;
  /** Seconds the other side stays on the map after someone saw them; Infinity shows them always. */
  shown: number;
  /** A mark over the heads of those who have been seen. */
  marks: boolean;
}
export interface Level extends Skill, Help { n: number; name: T2; /** The player counts among the blue. */ blue: number; gold: number; prize: number; }

const row = (n: number, name: T2, blue: number, gold: number, prize: number, [wild, slow, rest, run, sight]: number[], [body, pull, shown]: number[]): Level =>
  ({ n, name, blue, gold, prize, wild, slow, rest, run, sight, body, pull, shown, marks: n <= 7 });

export const LEVELS: Level[] = [
  row(1, ['အစပြု', 'First splash'], 4, 2, 1500, [2.8, 1.8, 2.4, 0.7, 30], [0.62, 6, Infinity]),
  row(2, ['လွယ်လွယ်', 'Easy'], 4, 3, 2000, [2.3, 1.4, 2, 0.78, 34], [0.58, 5.2, Infinity]),
  row(3, ['လက်တည့်စမ်း', 'Warming up'], 4, 4, 2500, [1.9, 1.05, 1.7, 0.85, 38], [0.54, 4.5, Infinity]),
  row(4, ['ပုံမှန်', 'Normal'], 4, 4, 3000, [1.55, 0.75, 1.4, 0.92, 42], [0.5, 3.8, 12]),
  row(5, ['လူစုံပြီ', 'Full teams'], 5, 5, 3500, [1.35, 0.5, 1.25, 0.96, 46], [0.47, 3.2, 9]),
  row(6, ['သတိထား', 'Watch out'], 4, 5, 4500, [1.2, 0.3, 1.1, 1, 50], [0.44, 2.7, 7]),
  row(7, ['ခက်လာပြီ', 'Getting hard'], 4, 5, 5500, [1.05, 0.12, 1, 1.03, 52], [0.41, 2.2, 5]),
  row(8, ['ကျွမ်းကျင်', 'Skilled'], 4, 6, 7000, [0.95, 0, 0.9, 1.06, 55], [0.38, 1.7, 4]),
  row(9, ['အနိုင်ရခက်', 'Hard to beat'], 3, 6, 9000, [0.85, -0.12, 0.8, 1.1, 58], [0.35, 1.2, 3]),
  row(10, ['ဆရာကြီး', 'Master'], 3, 7, 12000, [0.75, -0.25, 0.7, 1.15, 62], [0.33, 0.8, 2.5]),
];
export const levelOf = (n: number) => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, Math.round(n) - 1))];
