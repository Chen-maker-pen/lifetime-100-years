// How briskly farm work goes. Every job on the farm runs at `tempo.value`:
// 1 as usual, quicker while the farm works by itself, and quicker still for a
// moment after each click or tap of Space.

const EACH = 0.28;
const MOST = 1.6;
const AUTO = 1.5;

export const tempo = {
  auto: false,
  /** What the clicks have added; it wears off. */
  push: 0,
  get value() { return (this.auto ? AUTO : 1) + this.push; },
  /** 0..1, for the bar. */
  get share() { return this.push / MOST; },
  /** Quick hands: a harvest cut like this gives a little more. */
  get brisk() { return this.push > MOST * 0.5; },
  tap() { this.push = Math.min(MOST, this.push + EACH); },
  update(dt: number) { this.push = Math.max(0, this.push - dt * 0.55); },
};
