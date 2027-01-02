// What stands in front of the game until it can be played: the loading screen,
// written into index.html so that it is there before anything else has come.

const box = document.querySelector<HTMLElement>('#boot');
const bar = box?.querySelector<HTMLElement>('.bar i');
const line = box?.querySelector<HTMLElement>('.load .my');
const lineEn = box?.querySelector<HTMLElement>('.load .en');
let share = 0;
let over = false;
let ready = false;
let failed = false;
/** The film is on: told when the game is ready, which then waits behind it, or has failed. */
let held: (() => void) | null = null;

export const boot = {
  get over() { return over; },
  /** The game could be played now, though something may still stand in front of it. */
  get ready() { return ready; },
  get failed() { return failed; },
  hold(told: () => void) { held = told; },
  release() { held = null; if (ready) this.open(); },
  /** How far it has come, 0..1. It never goes back. */
  progress(v: number, my?: string, en?: string) {
    share = Math.max(share, Math.min(1, v));
    if (bar) bar.style.transform = `scaleX(${share})`;
    if (my && line) line.textContent = my;
    if (en && lineEn) lineEn.textContent = en;
  },
  done() {
    if (ready) return;
    this.progress(1);
    ready = true;
    if (held) held(); else this.open();
  },
  open() {
    if (over) return;
    over = true;
    box?.classList.add('away');
    setTimeout(() => box?.remove(), 700);
  },
  /** It will not start: says why, and offers to try again. */
  fail(my: string, en: string) {
    if (over || !box) return;
    failed = true;
    box.classList.add('failed');
    this.progress(share, my, en);
    held?.();
  },
};
