import type { HomeKind } from '../open/homefield';
import { HOUSES, LOTS, PAINTS, resale, type EstateState, type Lot, type Model, type T2 } from './lots';
import '../showroom/salon.css';
import './estate.css';

// The price card at the house store: every house, its colours, and the plot it
// goes on. A plot that is not the player's yet is paid for together with the
// house. It wears the car showroom's card.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const two = <K extends 'button' | 'h3' | 'h4'>(t: T2, tag: K) => { const e = el(tag, '', t[0]); e.append(el('small', '', t[1])); return e; };
const ks = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;

export class HousePanel {
  private box = el('section', 'salon estate');
  private sure = false;
  model: Model = HOUSES[0];
  paint = PAINTS[0].hex;
  lot: Lot = LOTS[0];
  /** Another house or colour was picked: put it on the turntable. */
  onPick: () => void = () => {};
  onBuy: () => void = () => {};

  constructor(private money: () => number, private owned: () => EstateState) {
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', 'House store');
    document.body.append(this.box);
  }

  get isOpen() { return !this.box.hidden; }
  /** What is to be paid for the house on this plot: the land too if it is not owned, less what the house there now brings. */
  get bill() {
    const mine = this.owned()[this.lot.id];
    const land = mine ? 0 : this.lot.price, back = mine?.house ? resale(mine.house.kind) : 0;
    return { land, back, total: this.model.price + land - back };
  }
  open(kind?: HomeKind) {
    const own = this.owned();
    this.model = HOUSES.find((h) => h.kind === kind) ?? this.model;
    // an empty plot of the player's first, then the cheapest still for sale
    this.lot = LOTS.find((l) => own[l.id] && !own[l.id].house) ?? LOTS.find((l) => !own[l.id]) ?? LOTS[0];
    this.sure = false;
    this.box.hidden = false;
    this.draw();
    this.onPick();
  }
  close() { this.box.hidden = true; }

  private pick(change: () => void) { change(); this.sure = false; this.draw(); this.onPick(); }

  private draw() {
    const at = this.box.querySelector('.list')?.scrollTop ?? 0;
    const own = this.owned(), m = this.model, mine = own[this.lot.id];
    const head = el('header');
    const title = el('h2', '', 'ရွှေအိမ် အိမ်ဆိုင်');
    title.append(el('small', '', 'Shwe Ein · land and houses'));
    const shut = two(['ပိတ်', 'Close · Esc'], 'button');
    shut.addEventListener('click', () => this.close());
    head.append(title, el('b', 'money', ks(this.money())), shut);

    const list = el('div', 'list');
    for (const o of HOUSES) {
      const b = two(o.name, 'button');
      b.append(el('b', '', ks(o.price)));
      b.setAttribute('aria-pressed', String(o === m));
      b.addEventListener('click', () => this.pick(() => { this.model = o; }));
      list.append(b);
    }

    const card = el('div', 'card');
    const about = el('p', '', m.about[0]);
    about.append(el('br'), `${m.about[1]}. ${m.floors > 1 ? 'Two floors' : 'One floor'}, ${m.rooms} ${m.rooms > 1 ? 'rooms' : 'room'}, furnished.`);
    card.append(two(m.name, 'h3'), about);
    const colours = el('div', 'colours');
    for (const c of PAINTS) {
      const b = el('button');
      b.style.background = c.hex;
      b.title = c.name.join(' · ');
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(c.hex === this.paint));
      b.addEventListener('click', () => this.pick(() => { this.paint = c.hex; }));
      colours.append(b);
    }
    card.append(colours, two(['ဘယ်ခြံမှာ ဆောက်မလဲ', 'Which plot?'], 'h4'));

    const plots = el('div', 'plots');
    for (const l of LOTS) {
      const o = own[l.id];
      const b = two(l.name, 'button');
      const state = !o ? ks(l.price) : o.house ? 'အိမ်ရှိပြီး · has a house' : 'ကိုယ်ပိုင် · yours';
      b.append(el('b', o ? 'mine' : '', state));
      b.title = l.about.join(' · ');
      b.setAttribute('aria-pressed', String(l === this.lot));
      b.addEventListener('click', () => this.pick(() => { this.lot = l; }));
      plots.append(b);
    }
    const { land, back, total } = this.bill;
    const sum = el('p', 'sum', this.lot.about[0]);
    sum.append(el('br'), this.lot.about[1]);
    if (land) sum.append(el('br'), `အိမ် ${ks(m.price)} + ခြံ ${ks(land)} · house + land`);
    if (back) sum.append(el('br'), `အိမ်ဟောင်း ပြန်ဝယ် −${ks(back)} · the old house is taken back`);
    const short = total - this.money();
    const act: T2 = this.sure ? ['သေချာတယ်၊ ဝယ်မယ်', total >= 0 ? `Yes, pay ${ks(total)}` : `Yes, and get ${ks(-total)} back`]
      : [land ? `${ks(total)} နဲ့ ခြံရောအိမ်ပါ ဝယ်မယ်` : mine?.house ? 'အိမ်အသစ်နဲ့ လဲမယ်' : `${ks(total)} နဲ့ ဝယ်မယ်`, land ? 'Buy the land and the house' : mine?.house ? `Replace the house · ${ks(total)}` : 'Buy this house'];
    const buy = two(act, 'button');
    buy.className = this.sure ? 'buy sure' : 'buy';
    buy.disabled = short > 0;
    buy.addEventListener('click', () => { if (this.sure) this.onBuy(); else { this.sure = true; this.draw(); } });
    card.append(plots, sum, buy);
    if (short > 0) card.append(el('p', 'short', `${ks(short)} လိုသေးတယ် · ${ks(short)} short`));

    this.box.replaceChildren(head, list, card);
    for (const b of this.box.querySelectorAll('button')) b.type = 'button';
    list.scrollTop = at;
  }
}
