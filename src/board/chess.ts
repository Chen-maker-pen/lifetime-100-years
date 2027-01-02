// The rules of chess and how to weigh a position. Squares run 0 to 63, a8 first
// and h1 last, as the board is read. White is positive. No three.js, no DOM:
// the same file serves the board, the opponent's thinking and the tests.

export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export type Side = 1 | -1;

export interface ChessState {
  b: Int8Array;
  turn: Side;
  /** Who may still castle: 1 white short, 2 white long, 4 black short, 8 black long. */
  castle: number;
  /** The square a pawn has just jumped over, or -1. */
  ep: number;
  /** Half moves since a capture or a pawn moved. */
  quiet: number;
}
export interface ChessMove { path: number[]; takes: number[]; /** What a pawn becomes. */ up?: number; /** The rook's own move when castling. */ also?: [number, number]; }

const BACK = [R, N, B, Q, K, B, N, R];
export function chessStart(): ChessState {
  const b = new Int8Array(64);
  for (let i = 0; i < 8; i++) { b[i] = -BACK[i]; b[8 + i] = -P; b[48 + i] = P; b[56 + i] = BACK[i]; }
  return { b, turn: 1, castle: 15, ep: -1, quiet: 0 };
}

const LINES = [[-1, 0], [1, 0], [0, -1], [0, 1]], SLANTS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const JUMPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
/** For every square, the squares along each direction out to the edge. */
const rays = (dirs: number[][], far: number) => Array.from({ length: 64 }, (_, s) => dirs.map(([dr, dc]) => {
  const out: number[] = [];
  for (let k = 1, r = (s >> 3) + dr, c = (s & 7) + dc; k <= far && r >= 0 && r < 8 && c >= 0 && c < 8; k++, r += dr, c += dc) out.push(r * 8 + c);
  return out;
}).filter((l) => l.length));
const ROOK = rays(LINES, 7), BISHOP = rays(SLANTS, 7), QUEEN = rays([...LINES, ...SLANTS], 7);
const KING = rays([...LINES, ...SLANTS], 1).map((l) => l.flat()), KNIGHT = rays(JUMPS, 1).map((l) => l.flat());

/** Whether `by` bears on this square. */
export function attacked(b: Int8Array, s: number, by: Side): boolean {
  for (const q of KNIGHT[s]) if (b[q] === N * by) return true;
  for (const q of KING[s]) if (b[q] === K * by) return true;
  const r = (s >> 3) + by, c = s & 7;
  if (r >= 0 && r < 8 && ((c > 0 && b[r * 8 + c - 1] === P * by) || (c < 7 && b[r * 8 + c + 1] === P * by))) return true;
  for (const [set, piece] of [[ROOK, R], [BISHOP, B]] as const) for (const l of set[s]) for (const q of l) {
    const x = b[q];
    if (!x) continue;
    if (x === piece * by || x === Q * by) return true;
    break;
  }
  return false;
}
export const inCheck = (s: ChessState, side: Side = s.turn) => attacked(s.b, s.b.indexOf(K * side), -side as Side);

/** Moves that obey how the pieces go, before asking whether the king is left open. */
function rough(s: ChessState, onlyTakes: boolean): ChessMove[] {
  const { b, turn } = s;
  const out: ChessMove[] = [];
  const add = (a: number, z: number, at = z) => { out.push({ path: [a, z], takes: b[at] ? [at] : [] }); };
  for (let a = 0; a < 64; a++) {
    const x = b[a] * turn;
    if (x <= 0) continue;
    if (x === P) {
      const row = a >> 3, c = a & 7, on = a - 8 * turn;
      const last = row === (turn === 1 ? 1 : 6);
      const push = (z: number, at = z) => {
        if (last) for (const up of [Q, N, R, B]) out.push({ path: [a, z], takes: b[at] ? [at] : [], up }); else add(a, z, at);
      };
      if (!b[on] && (!onlyTakes || last)) {
        push(on);
        const two = on - 8 * turn;
        if (row === (turn === 1 ? 6 : 1) && !b[two]) add(a, two);
      }
      for (const side of [-1, 1]) {
        if (c + side < 0 || c + side > 7) continue;
        const z = on + side;
        if (b[z] * turn < 0) push(z); else if (z === s.ep) add(a, z, z + 8 * turn);
      }
    } else if (x === N || x === K) {
      for (const z of (x === N ? KNIGHT : KING)[a]) if (b[z] * turn < 0 || (!b[z] && !onlyTakes)) add(a, z);
    } else for (const l of (x === R ? ROOK : x === B ? BISHOP : QUEEN)[a]) for (const z of l) {
      if (b[z] * turn > 0) break;
      if (b[z]) { add(a, z); break; }
      if (!onlyTakes) add(a, z);
    }
  }
  if (!onlyTakes) {
    const home = turn === 1 ? 60 : 4, foe = -turn as Side, can = turn === 1 ? s.castle : s.castle >> 2;
    if (can & 3 && !attacked(b, home, foe)) {
      if (can & 1 && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, foe)) out.push({ path: [home, home + 2], takes: [], also: [home + 3, home + 1] });
      if (can & 2 && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, foe)) out.push({ path: [home, home - 2], takes: [], also: [home - 4, home - 1] });
    }
  }
  return out;
}

const KEEPS = new Uint8Array(64).fill(15);
KEEPS[60] = 12; KEEPS[63] = 14; KEEPS[56] = 13; KEEPS[4] = 3; KEEPS[7] = 11; KEEPS[0] = 7;
export function chessPlay(s: ChessState, m: ChessMove): ChessState {
  const b = s.b.slice();
  const [a, z] = m.path;
  const x = b[a];
  for (const t of m.takes) b[t] = 0;
  b[a] = 0;
  b[z] = m.up ? m.up * s.turn : x;
  if (m.also) { b[m.also[1]] = b[m.also[0]]; b[m.also[0]] = 0; }
  const pawn = x === P || x === -P;
  return { b, turn: -s.turn as Side, castle: s.castle & KEEPS[a] & KEEPS[z], ep: pawn && Math.abs(a - z) === 16 ? (a + z) / 2 : -1, quiet: pawn || m.takes.length ? 0 : s.quiet + 1 };
}

export const chessMoves = (s: ChessState, onlyTakes = false) => rough(s, onlyTakes).filter((m) => !inCheck(chessPlay(s, m), s.turn));

/** Positions are the same when the same side can do the same things. */
export function chessKey(s: ChessState) {
  // a jumped-over square only counts if some pawn could really take there
  const ep = s.ep >= 0 && chessMoves(s, true).some((m) => m.path[1] === s.ep && Math.abs(s.b[m.path[0]]) === P) ? s.ep : -1;
  return `${s.b.join('')}/${s.turn}/${s.castle}/${ep}`;
}

/** Neither side has enough left to give mate. */
export function bare(s: ChessState) {
  let minors = 0;
  const colours = new Set<number>();
  for (let i = 0; i < 64; i++) {
    const x = Math.abs(s.b[i]);
    if (x === P || x === R || x === Q) return false;
    if (x === N) { minors++; colours.add(2); }
    if (x === B) { minors++; colours.add((i + (i >> 3)) & 1); }
  }
  // any number of bishops that all stand on one colour cannot mate either
  return minors < 2 || (colours.size === 1 && !colours.has(2));
}

// ---------------------------------------------------------------------------
// What a position is worth, in hundredths of a pawn, for white

export const WORTH = [0, 100, 320, 330, 500, 900, 20000];
// where each kind of piece likes to stand, seen from white's side
const AT: Record<number, number[]> = {
  [P]: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [N]: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [B]: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [R]: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [Q]: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
};
const HIDE = [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20];
const middle = (s: number) => Math.max(Math.abs((s >> 3) - 3.5), Math.abs((s & 7) - 3.5));

export function chessWorth(s: ChessState) {
  const { b } = s;
  let v = 0, white = 0, black = 0, wk = 60, bk = 4;
  for (let i = 0; i < 64; i++) {
    const x = b[i];
    if (!x) continue;
    if (x === K) { wk = i; continue; }
    if (x === -K) { bk = i; continue; }
    if (x > 0) { v += WORTH[x] + AT[x][i]; if (x > P) white += WORTH[x]; } else { v -= WORTH[-x] + AT[-x][i ^ 56]; if (x < -P) black += WORTH[-x]; }
  }
  // with few pieces left the king comes out; before that it hides
  if (white + black > 2600) return v + HIDE[wk] - HIDE[bk ^ 56];
  v += (middle(bk) - middle(wk)) * 12;
  // drive a king that is losing into the edge, and bring one's own up to it
  const ahead = white - black;
  if (Math.abs(ahead) >= 400) {
    const near = 14 - Math.abs((wk >> 3) - (bk >> 3)) - Math.abs((wk & 7) - (bk & 7));
    v += Math.sign(ahead) * (middle(ahead > 0 ? bk : wk) * 20 + near * 8);
  }
  return v;
}
