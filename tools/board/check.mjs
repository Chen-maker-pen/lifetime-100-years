// Checks the rules of chess and ကျားကွက်, and plays the opponents against each other.
//
//   node tools/board/check.mjs            everything
//   node tools/board/check.mjs rules      only the rules, in a few seconds
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'board-')), 'm.mjs');
await build({ stdin: { contents: `export * from './board/chess'; export * from './board/checkers'; export * from './board/play'; export { FOES } from './board/foes';`, resolveDir: path.join(root, 'src'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const G = await import(pathToFileURL(out).href);

if (isMainThread) {
// ----- Chess: the number of positions after n moves, against the published counts
const LETTERS = ' pnbrqk';
const fen = (text) => {
  const [rows, turn, castle, ep] = text.split(' ');
  const b = new Int8Array(64);
  rows.split('/').forEach((row, r) => { let c = 0; for (const ch of row) if (/\d/.test(ch)) c += +ch; else { const k = LETTERS.indexOf(ch.toLowerCase()); b[r * 8 + c++] = ch === ch.toLowerCase() ? -k : k; } });
  return { b, turn: turn === 'w' ? 1 : -1, castle: [...'KQkq'].reduce((n, ch, i) => n | (castle.includes(ch) ? 1 << i : 0), 0), ep: ep === '-' ? -1 : (8 - +ep[1]) * 8 + 'abcdefgh'.indexOf(ep[0]), quiet: 0 };
};
const perft = (s, n) => { const l = G.chessMoves(s); return n === 1 ? l.length : l.reduce((t, m) => t + perft(G.chessPlay(s, m), n - 1), 0); };
for (const [name, text, ...counts] of [
  ['start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', 20, 400, 8902],
  ['castling', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', 48, 2039, 97862],
  ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', 14, 191, 2812, 43238],
  ['promotion', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', 6, 264, 9467],
  ['pins', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', 44, 1486, 62379],
]) counts.forEach((n, i) => assert.equal(perft(fen(text), i + 1), n, `${name}, ${i + 1} deep`));
console.log('chess: positions counted right');

const ends = (text, seen = []) => G.over('chess', fen(text), seen);
assert.deepEqual(ends('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq -'), { won: -1, why: 'mate' });
assert.deepEqual(ends('7k/5Q2/6K1/8/8/8/8/8 b - -'), { won: 0, why: 'stalemate' });
assert.deepEqual(ends('7k/8/6K1/8/8/8/8/6B1 b - -'), { won: 0, why: 'bare' });
assert.equal(ends('7k/8/6K1/8/8/8/8/6R1 b - -'), null);
const best = { depth: 4, ms: 4000, slip: 0 };
const name = (m) => m.path.map((q) => 'abcdefgh'[q & 7] + (8 - (q >> 3))).join('');
assert.equal(name(G.think('chess', fen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -'), [], best)), 'd1d8', 'mate in one');
assert.equal(name(G.think('chess', fen('kbK5/pp6/1P6/8/8/8/8/R7 w - -'), [], best)), 'a1a6', 'mate in two');
console.log('chess: endings and mates found');

// ----- ကျားကွက်
const men = (text, turn, rules) => { const b = new Int8Array(64); for (const part of text.split(' ')) { const [, k, sq] = /^([wbWB])(\w\d)$/.exec(part); b[(8 - +sq[1]) * 8 + 'abcdefgh'.indexOf(sq[0])] = { w: 1, W: 2, b: -1, B: -2 }[k]; } return { b, turn, quiet: 0, rules }; };
const moves = (s) => G.checkersMoves(s).map(name).sort();
const count = (s, n) => { const l = G.checkersMoves(s); return n === 1 ? l.length : l.reduce((t, m) => t + count(G.checkersPlay(s, m), n - 1), 0); };
const must = { must: true, flying: false }, free = { must: false, flying: false }, fly = { must: true, flying: true };
[7, 49, 302, 1469, 7361].forEach((n, i) => assert.equal(count(G.checkersStart(must), i + 1), n, `ကျားကွက် ${i + 1} deep`));
assert.deepEqual(moves(men('wc3 bd4', 1, must)), ['c3e5']);
assert.deepEqual(moves(men('wc3 bd4', 1, free)), ['c3b4', 'c3e5']);
assert.deepEqual(moves(men('wc3 bd4 bb4 bd6', 1, must)), ['c3e5c7'], 'the longest line');
assert.deepEqual(moves(men('wc3 bb2 bd2', 1, must)), ['c3b4', 'c3d4'], 'men take forwards only');
assert.deepEqual(moves(men('Wa1 bc3', 1, fly)), ['a1d4', 'a1e5', 'a1f6', 'a1g7', 'a1h8']);
assert.deepEqual(moves(men('Wa1 bc3', 1, must)), ['a1b2']);
{ const s = men('wa7 bc7 bh2', 1, must); const k = G.checkersPlay(s, G.checkersMoves(s).find((m) => name(m) === 'a7b8')); assert.equal(k.b[1], 2, 'crowned'); }
assert.equal(G.over('checkers', men('wa3 bb4 bc5', 1, must), []).why, 'stuck');
console.log('ကျားကွက်: rules right');
}

// ----- The opponents, weakest to strongest: each should beat the one before. Every pair has a thread of its own.
const must = { must: true, flying: false };
const name = (m) => m.path.join('-');
const quick = (f, game) => ({ ...f.skill[game], ms: Math.min(f.skill[game].ms, 120) });
function meet(game, i) {
  let pts = 0, longest = 0;
  const N = 8;
  for (let n = 0; n < N; n++) {
    let s = G.begin(game, must), end = null;
    const seen = [G.RULES[game].key(s)];
    const up = n % 2 ? 1 : -1;
    while (!(end = G.over(game, s, seen)) && seen.length < 240) {
      const m = G.think(game, s, seen, quick(G.FOES[s.turn === up ? i : i - 1], game));
      assert(G.RULES[game].moves(s).some((q) => name(q) === name(m)), 'a move that is allowed');
      s = G.RULES[game].play(s, m);
      seen.push(G.RULES[game].key(s));
    }
    longest = Math.max(longest, seen.length);
    pts += !end || !end.won ? 0.5 : end.won === up ? 1 : 0;
  }
  return { game, who: `${G.FOES[i].name[1]} v ${G.FOES[i - 1].name[1]}`, points: pts, of: N, longest };
}
if (!isMainThread) parentPort.postMessage(meet(...workerData));
else if (process.argv[2] !== 'rules') {
  const pairs = ['chess', 'checkers'].flatMap((game) => G.FOES.slice(1).map((_, i) => [game, i + 1]));
  const table = await Promise.all(pairs.map((workerData) => new Promise((ok, no) => new Worker(fileURLToPath(import.meta.url), { workerData }).on('message', ok).on('error', no))));
  console.table(table);
  for (const t of table) assert(t.points > t.of / 2, `${t.game}: ${t.who}`);
}
