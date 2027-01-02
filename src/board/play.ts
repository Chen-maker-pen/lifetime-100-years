import { bare, chessKey, chessMoves, chessPlay, chessStart, chessWorth, inCheck, WORTH, type ChessMove, type ChessState, type Side } from './chess';
import { checkersKey, checkersMoves, checkersPlay, checkersStart, checkersWorth, type CheckersMove, type CheckersRules, type CheckersState } from './checkers';

// One way to talk about both games, and the thinking that plays either.

export type GameId = 'chess' | 'checkers';
export type State = ChessState | CheckersState;
export type Move = ChessMove & CheckersMove;
export type Why = 'mate' | 'stuck' | 'stalemate' | 'repeat' | 'quiet' | 'bare';
/** How it ended: who won (0 for nobody), and why. */
export interface Over { won: Side | 0; why: Why; }

interface Rules {
  moves(s: State, onlyTakes?: boolean): Move[];
  play(s: State, m: Move): State;
  key(s: State): string;
  worth(s: State): number;
  /** Whose turn it is has nothing to play. */
  stuck(s: State): Over;
  check(s: State): boolean;
  /** Moves without anything happening that make a draw. */
  quiet: number;
}
export const RULES: Record<GameId, Rules> = {
  chess: {
    moves: (s, t) => chessMoves(s as ChessState, t), play: (s, m) => chessPlay(s as ChessState, m), key: (s) => chessKey(s as ChessState), worth: (s) => chessWorth(s as ChessState),
    stuck: (s) => (inCheck(s as ChessState) ? { won: -s.turn as Side, why: 'mate' } : { won: 0, why: 'stalemate' }), check: (s) => inCheck(s as ChessState), quiet: 100,
  },
  checkers: {
    moves: (s, t) => checkersMoves(s as CheckersState, t), play: (s, m) => checkersPlay(s as CheckersState, m), key: (s) => checkersKey(s as CheckersState), worth: (s) => checkersWorth(s as CheckersState),
    stuck: (s) => ({ won: -s.turn as Side, why: 'stuck' }), check: () => false, quiet: 80,
  },
};
export const begin = (game: GameId, rules: CheckersRules): State => (game === 'chess' ? chessStart() : checkersStart(rules));

/** `seen` is every position so far, this one included. */
export function over(game: GameId, s: State, seen: string[]): Over | null {
  const r = RULES[game];
  if (!r.moves(s).length) return r.stuck(s);
  if (game === 'chess' && bare(s as ChessState)) return { won: 0, why: 'bare' };
  if (s.quiet >= r.quiet) return { won: 0, why: 'quiet' };
  const now = r.key(s);
  return seen.filter((k) => k === now).length >= 3 ? { won: 0, why: 'repeat' } : null;
}

// ---------------------------------------------------------------------------
// Thinking

/** How somebody plays: how many moves ahead they look, how long at most, and how far off their judgement can be. */
export interface Skill { depth: number; ms: number; slip: number; }

const MATE = 1e6;
/** Both games: the best move for whoever's turn it is. */
export function think(game: GameId, s: State, seen: string[], skill: Skill, random = Math.random, now = () => performance.now()): Move {
  const rules = RULES[game];
  const until = now() + skill.ms;
  let nodes = 0;
  let late = false;
  const weigh = (m: Move, at: State) => {
    if (game === 'checkers') return m.takes.length * 10;
    const b = at.b;
    return (m.takes.length ? 1000 + WORTH[Math.abs(b[m.takes[0]])] * 10 - WORTH[Math.abs(b[m.path[0]])] / 100 : 0) + (m.up ? WORTH[m.up] : 0);
  };
  const sorted = (list: Move[], at: State) => {
    const w = new Map(list.map((m) => [m, weigh(m, at)]));
    return list.sort((a, b) => w.get(b)! - w.get(a)!);
  };
  /** Goes on while there is something to take, so that no count is made in the middle of an exchange. */
  function calm(at: State, a: number, b: number, left: number): number {
    if ((++nodes & 255) === 0 && now() > until) late = true;
    const list = rules.moves(at, true);
    const forced = game === 'checkers' && (at as CheckersState).rules.must && list.length > 0;
    if (!forced) {
      const still = rules.worth(at) * at.turn;
      if (still >= b || left <= 0) return still;
      a = Math.max(a, still);
    }
    for (const m of sorted(list, at)) {
      const v = -calm(rules.play(at, m), -b, -a, left - 1);
      if (late) return a;
      if (v >= b) return v;
      if (v > a) a = v;
    }
    return a;
  }
  function look(at: State, depth: number, a: number, b: number, ply: number): number {
    if ((++nodes & 255) === 0 && now() > until) late = true;
    if (late) return a;
    const list = rules.moves(at);
    if (!list.length) return rules.stuck(at).won ? ply - MATE : 0;
    if (at.quiet >= rules.quiet) return 0;
    const check = depth <= 1 && rules.check(at);
    if (depth <= 0 && !check) return calm(at, a, b, 8);
    for (const m of sorted(list, at)) {
      const v = -look(rules.play(at, m), check && depth <= 0 ? 0 : depth - 1, -b, -a, ply + 1);
      if (late) return a;
      if (v >= b) return v;
      if (v > a) a = v;
    }
    return a;
  }

  const root = sorted(rules.moves(s), s).map((m) => {
    const at = rules.play(s, m);
    const k = rules.key(at);
    return { m, at, v: 0, again: seen.filter((q) => q === k).length >= 2, off: (random() - 0.5) * 2 * skill.slip };
  });
  if (root.length === 1) return root[0].m;
  let best = root[0];
  for (let depth = 1; depth <= skill.depth; depth++) {
    let top = -Infinity;
    let pick: typeof best | null = null;
    for (const r of root) {
      // with a wandering judgement every move needs its true worth; otherwise only the best one does
      const a = skill.slip ? -Infinity : top;
      const v = r.again ? 0 : -look(r.at, depth - 1, -Infinity, -a, 1);
      if (late) break;
      r.v = v;
      // nobody overlooks a win that is right in front of them
      const felt = v > MATE / 2 ? v : v + r.off;
      if (felt > top) { top = felt; pick = r; }
    }
    // the best so far is looked at first, so a look that was cut short still counts
    if (pick) best = pick;
    if (late || Math.abs(top) > MATE / 2) break;
    root.splice(root.indexOf(best), 1);
    root.unshift(best);
  }
  return best.m;
}
