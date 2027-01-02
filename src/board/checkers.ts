import type { Side } from './chess';

// The rules of ကျားကွက်, draughts as played in Myanmar: twelve men a side on the
// dark squares of an 8 × 8 board, white first. Before they sit down the players
// agree whether taking is a must or up to them. Where it is a must, the line
// that takes most has to be played. Men go and take forwards only.

export const MAN = 1, KING = 2;
export interface CheckersRules {
  /** Taking is a must, and the longest line at that. */
  must: boolean;
  /** A king goes as far along the diagonal as it likes, instead of one step. */
  flying: boolean;
}
export interface CheckersState { b: Int8Array; turn: Side; /** Moves by kings since anything was taken or a man moved. */ quiet: number; rules: CheckersRules; }
export interface CheckersMove { path: number[]; takes: number[]; }

const dark = (r: number, c: number) => ((r + c) & 1) === 1;
export function checkersStart(rules: CheckersRules): CheckersState {
  const b = new Int8Array(64);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (dark(r, c)) b[r * 8 + c] = r < 3 ? -MAN : r > 4 ? MAN : 0;
  return { b, turn: 1, quiet: 0, rules };
}

/** The diagonals out of every square: up-left, up-right, down-left, down-right. */
const DIAG = Array.from({ length: 64 }, (_, s) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([dr, dc]) => {
  const out: number[] = [];
  for (let r = (s >> 3) + dr, c = (s & 7) + dc; r >= 0 && r < 8 && c >= 0 && c < 8; r += dr, c += dc) out.push(r * 8 + c);
  return out;
}));

export function checkersMoves(s: CheckersState, onlyTakes = false): CheckersMove[] {
  const { b, turn, rules } = s;
  const takes: CheckersMove[] = [];
  const steps: CheckersMove[] = [];
  const ahead = turn === 1 ? [0, 1] : [2, 3];
  for (let a = 0; a < 64; a++) {
    const x = b[a] * turn;
    if (x <= 0) continue;
    const dirs = x === KING ? [0, 1, 2, 3] : ahead;
    const far = x === KING && rules.flying;
    // what has been jumped stays on the board until the end, and cannot be jumped twice
    b[a] = 0;
    const on = (at: number, path: number[], got: number[]) => {
      let more = false;
      for (const d of dirs) {
        const line = DIAG[at][d];
        let i = 0;
        if (far) while (i < line.length && !b[line[i]]) i++;
        const foe = line[i];
        if (foe === undefined || b[foe] * turn >= 0 || got.includes(foe)) continue;
        for (let k = i + 1; k < line.length && !b[line[k]]; k++) {
          more = true;
          on(line[k], [...path, line[k]], [...got, foe]);
          if (!far) break;
        }
      }
      if (!more && got.length) takes.push({ path, takes: got });
    };
    on(a, [a], []);
    b[a] = x * turn;
    if (!onlyTakes) for (const d of dirs) for (const z of DIAG[a][d]) {
      if (b[z]) break;
      steps.push({ path: [a, z], takes: [] });
      if (!far) break;
    }
  }
  if (!rules.must) return [...takes, ...steps];
  if (!takes.length) return steps;
  const most = Math.max(...takes.map((m) => m.takes.length));
  return takes.filter((m) => m.takes.length === most);
}

export function checkersPlay(s: CheckersState, m: CheckersMove): CheckersState {
  const b = s.b.slice();
  const a = m.path[0], z = m.path[m.path.length - 1];
  const x = b[a];
  b[a] = 0;
  for (const t of m.takes) b[t] = 0;
  const crowned = x === MAN * s.turn && (z >> 3) === (s.turn === 1 ? 0 : 7);
  b[z] = crowned ? KING * s.turn : x;
  return { b, turn: -s.turn as Side, quiet: m.takes.length || Math.abs(x) === MAN ? 0 : s.quiet + 1, rules: s.rules };
}

export const checkersKey = (s: CheckersState) => `${s.b.join('')}/${s.turn}`;

/** What a position is worth for white; a man is a hundred. */
export function checkersWorth(s: CheckersState) {
  let v = 0, white = 0, black = 0;
  const king = s.rules.flying ? 300 : 160;
  for (let i = 0; i < 64; i++) {
    const x = s.b[i];
    if (!x) continue;
    const r = i >> 3, c = i & 7;
    const mid = c > 1 && c < 6 ? 3 : 0;
    if (x > 0) white++; else black++;
    // men are worth more the further they have come, and while they guard the last row
    if (x === MAN) v += 100 + (7 - r) * 3 + mid + (r === 7 ? 9 : 0);
    else if (x === -MAN) v -= 100 + r * 3 + mid + (r === 0 ? 9 : 0);
    else v += Math.sign(x) * (king + 8 - Math.abs(r - 3.5) - Math.abs(c - 3.5));
  }
  // whoever is ahead does well to swap
  return v + Math.sign(white - black) * (24 - white - black) * 2;
}
