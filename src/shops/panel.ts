import type { T2 } from './goods';
import { voices } from '../audio/voices';
import { pic } from './pics';
import './shops.css';

// The counter: what the keeper says, what is for sale as it lies there, and a
// basket to fill and pay for at the end. Everything is a click.

export interface Card {
  my: string; en: string; price: string;
  /** Its picture, by id (see pics.ts). */
  pic?: string;
  /** Small print under the price: already yours, not enough money, what it is good for. */
  note?: T2;
  /** Into the basket: what a click on the picture does. */
  add?: () => void;
  buttons: { label: T2; off?: boolean; go(): void }[];
}
export interface BasketView {
  lines: { id: string; my: string; en: string; n: number; sum: string; more?: () => void; less(): void }[];
  total: string;
  /** Said under the total when it cannot be paid. */
  short?: T2;
  pay(): void;
}
export interface CounterView {
  shop: T2; keeper: T2; says: T2; money: string;
  cards: Card[];
  asks: { label: T2; go(): void }[];
  basket?: BasketView;
}

const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const pair = (t: T2) => [el('span', '', t[0]), el('small', '', t[1])];
const button = (label: T2, go: () => void, cls = '') => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.append(...pair(label));
  b.addEventListener('click', () => { b.blur(); go(); });
  return b;
};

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
    document.body.classList.remove('at-counter');
    this.heard = '';
    voices.hush();
    this.onClose();
  }

  /** The picture drops into the basket. */
  private toss(img: HTMLElement) {
    const to = this.box.querySelector('.basket .wicker')?.getBoundingClientRect();
    if (!to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = img.getBoundingClientRect();
    const c = img.cloneNode() as HTMLElement;
    c.className = 'toss';
    Object.assign(c.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px` });
    document.body.append(c);
    const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height * 0.4 - from.top - from.height / 2;
    c.animate([{ transform: 'none' }, { transform: `translate(${dx * 0.5}px, ${Math.min(0, dy) - 90}px) scale(.8) rotate(8deg)`, offset: 0.45 }, { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 0.5 }], { duration: 460, easing: 'ease-in-out' }).finished.finally(() => c.remove());
  }

  show(v: CounterView) {
    const scroll = this.isOpen ? this.box.querySelector('.goods')?.scrollTop ?? 0 : 0;
    const head = el('header', '');
    const title = el('h2', '', v.shop[0]);
    title.append(el('small', '', v.shop[1]));
    head.append(title, el('b', 'money', v.money), button(['ပိတ်', 'Close · Esc'], () => this.close(), 'close'));

    const says = el('div', 'says');
    says.setAttribute('aria-live', 'polite');
    says.append(el('b', '', `${v.keeper[0]} · ${v.keeper[1]}`), el('p', '', v.says[0]), el('small', '', v.says[1]));
    const asks = el('div', 'asks');
    asks.append(...v.asks.map((a) => button(a.label, a.go)));
    says.append(asks);

    const goods = el('div', 'goods');
    for (const c of v.cards) {
      const card = el('div', 'good');
      if (c.pic) {
        const img = pic(c.pic);
        const stand = el(c.add ? 'button' : 'div', 'stand');
        stand.append(img, el('span', 'price', c.price));
        if (c.add) {
          (stand as HTMLButtonElement).type = 'button';
          stand.setAttribute('aria-label', `${c.my} · ${c.en} · ${c.price}`);
          stand.addEventListener('click', () => { this.toss(img); c.add!(); });
        }
        card.append(stand);
      }
      card.append(el('b', '', c.my), el('small', 'en', c.en));
      if (!c.pic) card.append(el('span', 'price', c.price));
      if (c.note) card.append(el('small', 'note', `${c.note[0]} · ${c.note[1]}`));
      const row = el('div', 'acts');
      for (const a of c.buttons) { const b = button(a.label, a.go); b.disabled = !!a.off; row.append(b); }
      if (c.add) { const b = button(['＋ ခြင်းထဲ', 'To basket'], () => { const img = card.querySelector<HTMLElement>('.pic'); if (img) this.toss(img); c.add!(); }, 'put'); row.append(b); }
      card.append(row);
      goods.append(card);
    }
    const body = el('div', 'body');
    body.append(goods);
    if (v.basket) body.append(this.basket(v.basket));
    if (v.says[0] !== this.heard) { this.heard = v.says[0]; voices.say(v.keeper[0], `“${v.says[0]}”`); }
    this.box.classList.toggle('has-basket', !!v.basket);
    this.box.replaceChildren(head, says, body);
    this.box.hidden = false;
    document.body.classList.add('at-counter');
    goods.scrollTop = scroll;
  }

  private basket(v: BasketView) {
    const box = el('aside', 'basket');
    const h = el('h3', '', 'ဈေးခြင်း');
    h.append(el('small', '', 'Your basket'));
    box.append(h);
    const list = el('ul', '');
    for (const l of v.lines) {
      const li = el('li', '');
      const name = el('div', 'name', l.my);
      name.append(el('small', '', l.sum));
      const step = (t: string, what: string, go?: () => void) => { const b = el('button', 'step', t) as HTMLButtonElement; b.type = 'button'; b.setAttribute('aria-label', `${what} ${l.en}`); b.disabled = !go; if (go) b.addEventListener('click', go); return b; };
      const n = el('span', 'n');
      n.append(step('−', 'One less', l.less), el('b', '', String(l.n)), step('+', 'One more', l.more));
      li.append(pic(l.id), name, n);
      list.append(li);
    }
    if (!v.lines.length) { const e = el('li', 'empty', 'ပုံကို နှိပ်ပြီး ခြင်းထဲထည့်ပါ'); e.append(el('small', '', 'Click a picture to put it in')); list.append(e); }
    const foot = el('div', 'foot');
    const sum = el('p', 'total', v.total);
    sum.prepend(el('small', '', 'စုစုပေါင်း · Total'));
    const pay = button(['ငွေချေမယ်', 'Pay'], v.pay, 'pay');
    pay.disabled = !v.lines.length || !!v.short;
    foot.append(sum);
    if (v.short) foot.append(el('small', 'short', `${v.short[0]} · ${v.short[1]}`));
    foot.append(pay);
    box.append(pic('basket', 'wicker'), list, foot);
    return box;
  }
}
