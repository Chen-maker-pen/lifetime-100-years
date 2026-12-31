import type { Style } from '../drive/cars';
import { bars, COLOURS, STOCK, type Model, type T2 } from './stock';
import './salon.css';

// The price card at the turntable: every car for sale, its colours, and the
// button that buys it. All clicks; Esc closes it.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const two = <K extends 'button' | 'h3'>(t: T2, tag: K) => { const e = el(tag, '', t[0]); e.append(el('small', '', t[1])); return e; };
const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;

export class Salon {
  private box = el('section', 'salon');
  private sure = false;
  model: Model = STOCK[0];
  colour = COLOURS[0].hex;
  /** Something else was picked: put it on the turntable. */
  onPick: () => void = () => {};
  onBuy: () => void = () => {};
  onClose: () => void = () => {};

  constructor(private money: () => number) {
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', 'Car showroom');
    document.body.append(this.box);
  }

  get isOpen() { return !this.box.hidden; }
  open(style?: Style, colour?: string) {
    this.model = STOCK.find((m) => m.style === style) ?? this.model;
    if (colour) this.colour = colour;
    this.sure = false;
    this.box.hidden = false;
    this.draw();
    this.onPick();
  }
  close() {
    if (!this.isOpen) return;
    this.box.hidden = true;
    this.onClose();
  }

  private pick(change: () => void) { change(); this.sure = false; this.draw(); this.onPick(); }

  private draw() {
    const at = this.box.querySelector('.list')?.scrollTop ?? 0;
    const m = this.model;
    const head = el('header');
    const title = el('h2', '', 'သီဟ ကားပြခန်း');
    title.append(el('small', '', 'Thiha Motors'));
    const shut = two(['ပိတ်', 'Close · Esc'], 'button');
    shut.addEventListener('click', () => this.close());
    head.append(title, el('b', 'money', ks(this.money())), shut);

    const list = el('div', 'list');
    for (const o of STOCK) {
      const b = two(o.name, 'button');
      b.append(el('b', '', ks(o.price)));
      b.setAttribute('aria-pressed', String(o === m));
      b.addEventListener('click', () => this.pick(() => { this.model = o; }));
      list.append(b);
    }

    const card = el('div', 'card');
    const about = el('p', '', m.about[0]);
    about.append(el('br'), m.about[1]);
    card.append(two(m.name, 'h3'), about);
    for (const b of [...bars(m.style), { name: ['ထိုင်ခုံ', 'Seats'] as T2, k: m.seats / 9, text: String(m.seats) }]) {
      const row = el('div', 'bar');
      const i = el('i');
      i.style.setProperty('--k', `${Math.round(Math.min(1, b.k) * 100)}%`);
      row.append(el('span', '', `${b.name[0]} · ${b.name[1]}`), i);
      row.title = b.text || `${Math.round(b.k * 100)}%`;
      card.append(row);
    }
    const colours = el('div', 'colours');
    for (const c of COLOURS) {
      const b = el('button');
      b.style.background = c.hex;
      b.title = c.name.join(' · ');
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(c.hex === this.colour));
      b.addEventListener('click', () => this.pick(() => { this.colour = c.hex; }));
      colours.append(b);
    }
    const short = m.price - this.money();
    const buy = two(this.sure ? ['သေချာတယ်၊ ဝယ်မယ်', `Yes, pay ${ks(m.price)}`] : [`${ks(m.price)} နဲ့ ဝယ်မယ်`, 'Buy this car'], 'button');
    buy.className = this.sure ? 'buy sure' : 'buy';
    buy.disabled = short > 0;
    buy.addEventListener('click', () => { if (this.sure) this.onBuy(); else { this.sure = true; this.draw(); } });
    card.append(colours, buy);
    if (short > 0) card.append(el('p', 'short', `${ks(short)} လိုသေးတယ် · ${ks(short)} short`));

    this.box.replaceChildren(head, list, card);
    for (const b of this.box.querySelectorAll('button')) b.type = 'button';
    list.scrollTop = at;
  }
}
