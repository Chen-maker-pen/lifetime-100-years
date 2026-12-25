import type { T2 } from './missions';

// One small game of timing, used for everything done by hand to a rhythm: a
// ring closes on a circle, and the player strikes (Space, E or a click) as it
// lands. What it stands for (a hammer, a cane ball, a fish) is up to the caller.

export interface RingOptions {
  title: T2;
  how: T2;
  /** Seconds from one beat to the next; null ends the game. */
  gap(i: number): number | null;
  /** Seconds the ring takes to close, and how far off still counts. */
  lead?: number;
  window?: number;
  /** Misses that end it early. */
  misses?: number;
  onNote?(i: number, quality: number): void;
  onEnd(r: RingResult): void;
}
export interface RingResult { hits: number; notes: number; /** Mean quality, 0 to 1. */ score: number; quit: boolean; }

export class RingGame {
  private box = document.createElement('div');
  private ring!: HTMLElement;
  private note!: HTMLElement;
  private count!: HTMLElement;
  private o: RingOptions | null = null;
  private i = 0;
  private left = 0;
  private wait = 0;
  private sum = 0;
  private hits = 0;
  private missed = 0;
  private flash = 0;

  constructor() {
    this.box.className = 'ringgame';
    this.box.hidden = true;
    this.box.innerHTML = '<div class="panel"><b class="title"></b><div class="dial"><i class="aim"></i><i class="ring"></i><span class="note"></span></div><span class="how"></span><span class="count"></span><button type="button">Esc · တော်ပြီ · Stop</button></div>';
    this.ring = this.box.querySelector('.ring')!;
    this.note = this.box.querySelector('.note')!;
    this.count = this.box.querySelector('.count')!;
    this.box.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (!(e.target instanceof HTMLButtonElement)) this.strike();
    });
    const stop = this.box.querySelector('button')!;
    stop.addEventListener('click', () => { stop.blur(); this.finish(true); });
    document.body.append(this.box);
  }

  get on() { return !!this.o; }
  /** How far along the present beat is, 0 to 1, for moving things in the world with it. */
  get beat() { return this.o ? Math.max(0, Math.min(1, 1 - this.left / this.wait)) : 0; }
  get index() { return this.i; }

  start(o: RingOptions) {
    this.o = o;
    this.i = this.sum = this.hits = this.missed = 0;
    this.box.querySelector('.title')!.textContent = `${o.title[0]} · ${o.title[1]}`;
    this.box.querySelector('.how')!.textContent = `${o.how[0]} · ${o.how[1]}`;
    this.note.textContent = '';
    this.wait = this.left = (o.gap(0) ?? 1) + 1;
    this.box.hidden = false;
    this.show();
  }

  key(code: string) {
    if (!this.o) return false;
    if (code === 'Space' || code === 'KeyE' || code === 'Enter') this.strike();
    else if (code === 'Escape') this.finish(true);
    return true;
  }

  strike() {
    const o = this.o;
    if (!o) return;
    // long before the ring is even there: nothing to strike yet
    if (this.left > (o.lead ?? 0.8)) return;
    const w = o.window ?? 0.16;
    const off = Math.abs(this.left);
    this.mark(off < w * 0.45 ? 1 : off < w ? 0.6 : 0);
  }

  private mark(q: number) {
    const o = this.o!;
    const i = this.i++;
    this.sum += q;
    if (q) this.hits++; else this.missed++;
    this.note.textContent = q === 1 ? 'ကွက်တိ · Perfect' : q ? 'ကောင်း · Good' : 'လွဲသွားပြီ · Missed';
    this.note.dataset.q = q === 1 ? 'best' : q ? 'good' : 'miss';
    this.flash = 0.5;
    o.onNote?.(i, q);
    if (this.o !== o) return;
    const gap = this.missed >= (o.misses ?? Infinity) ? null : o.gap(this.i);
    if (gap === null) { this.finish(false); return; }
    // the beat keeps time with the ring, not with the hand
    this.left += gap;
    this.wait = gap;
    this.show();
  }

  private finish(quit: boolean) {
    const o = this.o;
    if (!o) return;
    this.o = null;
    this.box.hidden = true;
    o.onEnd({ hits: this.hits, notes: this.i, score: this.i ? this.sum / this.i : 0, quit });
  }

  update(dt: number) {
    const o = this.o;
    if (!o) return;
    this.left -= dt;
    this.flash -= dt;
    if (this.flash <= 0) this.note.textContent = '';
    if (this.left < -(o.window ?? 0.16)) this.mark(0);
    if (this.o) this.show();
  }

  private show() {
    const k = this.left / (this.o!.lead ?? 0.8);
    this.ring.style.opacity = k > 1 ? '0' : String(Math.min(1, (1 - k) * 3));
    this.ring.style.transform = `scale(${(1 + Math.max(-0.15, Math.min(1, k)) * 1.6).toFixed(3)})`;
    const text = `${this.hits} / ${this.i}`;
    if (this.count.textContent !== text) this.count.textContent = text;
  }
}
