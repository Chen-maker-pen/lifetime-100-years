import type { T2 } from './goods';
import { voices } from '../audio/voices';
import './shops.css';

// The counter: what the keeper says, what is for sale, and what can be asked.
// Everything is a click.

export interface Card {
  my: string; en: string; price: string;
  /** Cloth to look at before buying. */
  swatch?: string;
  /** Small print under the price: already yours, not enough money, what it is good for. */
  note?: T2;
  buttons: { label: T2; off?: boolean; go(): void }[];
}
export interface CounterView {
  shop: T2; keeper: T2; says: T2; money: string;
  cards: Card[];
  asks: { label: T2; go(): void }[];
}

const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const pair = (t: T2) => [el('span', '', t[0]), el('small', '', t[1])];

export class Counter {
  private box = el('section', 'counter');
  onClose = () => {};
  /** What the keeper has just said: the counter is drawn again after every purchase. */
  private heard = '';

  constructor() {
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', 'Shop');
    document.body.append(this.box);
  }

  get isOpen() { return !this.box.hidden; }

  close() {
    if (this.box.hidden) return;
    this.box.hidden = true;
    this.heard = '';
    voices.hush();
    this.onClose();
  }

  show(v: CounterView) {
    const scroll = this.isOpen ? this.box.querySelector('.goods')?.scrollTop ?? 0 : 0;
    const button = (label: T2, go: () => void, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.append(...pair(label));
      b.addEventListener('click', () => { b.blur(); go(); });
      return b;
    };
    const head = el('header', '');
    const title = el('h2', '', v.shop[0]);
    title.append(el('small', '', v.shop[1]));
    head.append(title, el('b', 'money', v.money), button(['ပိတ်', 'Close · Esc'], () => this.close(), 'close'));

    const says = el('div', 'says');
    says.setAttribute('aria-live', 'polite');
    says.append(el('b', '', `${v.keeper[0]} · ${v.keeper[1]}`), el('p', '', v.says[0]), el('small', '', v.says[1]));

    const goods = el('div', 'goods');
    for (const c of v.cards) {
      const card = el('div', 'good');
      if (c.swatch) { const s = el('i', 'swatch'); s.style.background = c.swatch; card.append(s); }
      card.append(el('b', '', c.my), el('small', 'en', c.en), el('span', 'price', c.price));
      if (c.note) card.append(el('small', 'note', `${c.note[0]} · ${c.note[1]}`));
      const row = el('div', 'acts');
      for (const a of c.buttons) { const b = button(a.label, a.go); b.disabled = !!a.off; row.append(b); }
      card.append(row);
      goods.append(card);
    }
    const asks = el('div', 'asks');
    asks.append(...v.asks.map((a) => button(a.label, a.go)));
    if (v.says[0] !== this.heard) { this.heard = v.says[0]; voices.say(v.keeper[0], `“${v.says[0]}”`); }
    this.box.replaceChildren(head, says, goods, asks);
    this.box.hidden = false;
    goods.scrollTop = scroll;
  }
}
