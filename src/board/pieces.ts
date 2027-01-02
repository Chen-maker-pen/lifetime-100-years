import type { GameId } from './play';

// The pieces as drawings. Chess pieces are cut from one outline each; the men
// of ကျားကွက် are crimped bottle caps, as at a real tea stall.

const FOOT = '<path d="M10.5 40v-3.200c0-1.8 1.8-3 4-3.300h16c2.2.3 4 1.5 4 3.300V40z"/>';
const SHAPE: Record<number, string> = {
  1: '<path d="M22.5 8a5.5 5.5 0 0 1 3.7 9.600c2.3 1.1 2.8 3.7 1.3 6-1.2 2-.8 5 3.3 9.900H14.200c4.1-4.9 4.5-7.9 3.3-9.9-1.5-2.3-1-4.9 1.3-6A5.5 5.5 0 0 1 22.5 8z"/>',
  2: '<path d="M14.5 33.500c-.3-6.2 3.4-8.6 6-11.8-3.7.3-5.3 3.2-8.2 3.8-2.2.4-3.7-2-2.6-4.2 1.9-3.7 3.9-6.4 6.7-9.300L15.8 7l5 2.700c8.4-.5 13.7 5.6 13.7 14 0 3.8-1.2 6.4-1.4 9.800z"/><circle class="in" cx="18.3" cy="14.8" r="1.2"/>',
  3: '<circle cx="22.5" cy="7.3" r="2.4"/><path d="M22.5 9.700c6.3 4.2 9 9.3 6.5 14.3-1 2-2.3 3-2.2 4.700l4 4.800H14.200l4-4.800c.1-1.7-1.2-2.7-2.2-4.7-2.5-5 .2-10.1 6.5-14.300z"/><path class="line" d="M22.5 14.500v7.500M18.8 18h7.4"/>',
  4: '<path d="M12 8.500h5.200v3.700h3V8.500h4.600v3.700h3V8.500H33v8.200l-3.5 2.800v9.300l3.2 4.700H12.300l3.2-4.700v-9.300L12 16.700z"/><path class="line" d="M15.5 19.500h14M15.5 28.800h14"/>',
  5: '<path d="M7.5 13.500l6 9.5 1.3-13.5 6 12.5 1.7-14 1.7 14 6-12.500L31.5 23l6-9.5-4.8 17 .8 3H11.500l.8-3z"/><circle cx="7.5" cy="12.5" r="2"/><circle cx="14.6" cy="8.7" r="2"/><circle cx="22.5" cy="7" r="2"/><circle cx="30.4" cy="8.7" r="2"/><circle cx="37.5" cy="12.5" r="2"/>',
  6: '<path d="M21.2 3.500h2.600v2.700h2.700v2.600h-2.700v3.500h-2.600V8.800h-2.700V6.200h2.700z"/><path d="M22.5 11.800c3.3 0 4.6 2.9 3.3 6.2 4.2-4.4 11.7-3 11.7 3.4 0 4.2-4 6.3-5.6 9.100v3H13.100v-3c-1.6-2.8-5.6-4.9-5.6-9.1 0-6.4 7.5-7.8 11.7-3.4-1.3-3.3 0-6.2 3.3-6.200z"/><path class="line" d="M13.5 30.300c5-1.8 13-1.8 18 0"/>',
};
const CAP = (() => {
  let d = '';
  const n = 42;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = i % 2 ? 16.6 : 18.3; d += `${i ? 'L' : 'M'}${(22.5 + Math.cos(a) * r).toFixed(1)} ${(22.5 + Math.sin(a) * r).toFixed(1)}`; }
  return `<path d="${d}z"/><circle class="top" cx="22.5" cy="22.5" r="13.2"/>`;
})();
const CROWN = '<path class="crown" d="M14 17l4.5 5 4-7.5 4 7.5 4.5-5-2 12H16z"/>';

/** `x` is the piece as the rules hold it: its kind, positive for white. */
export function drawPiece(game: GameId, x: number) {
  const k = Math.abs(x);
  const inside = game === 'chess' ? SHAPE[k] + FOOT : CAP + (k === 2 ? CROWN : '');
  return `<svg viewBox="0 0 45 45" class="${x > 0 ? 'white' : 'black'} ${game}" aria-hidden="true">${inside}</svg>`;
}

const NAMES: Record<GameId, [string, string][]> = {
  chess: [['', ''], ['နယ်', 'pawn'], ['မြင်း', 'knight'], ['ဆင်', 'bishop'], ['ရထား', 'rook'], ['ဘုရင်မ', 'queen'], ['ဘုရင်', 'king']],
  checkers: [['', ''], ['ကျားကောင်', 'man'], ['ကျားဘုရင်', 'king']],
};
export const nameOf = (game: GameId, x: number) => NAMES[game][Math.abs(x)];
