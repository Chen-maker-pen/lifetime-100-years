import { count } from '../thazin/farm/logic';
import { ITEMS, type ItemId } from '../thazin/farm/rules';
import type { Bag } from '../thazin/farm/state';
import type { OwnRow } from '../shops';
import { pic } from '../shops/pics';
import { voices } from '../audio/voices';
import { sky, type Season } from '../sky/state';

// The HUD. The farm, the rice trip and the city share its one menu, one
// conversation box and one row of notices. One rule all the way through: hovering shows a thing's
// name and state, clicking shows what can be done with it now, and the
// top line shows only the single next step.

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

export interface MenuItem { my: string; en: string; ok: boolean; reason?: string; }
export interface DialogChoice { my: string; en: string; disabled?: boolean; note?: string; }
export interface DialogView { who: string; my: string; en: string; choices: DialogChoice[]; input?: string; /** Whose voice, for someone without a name; null when nothing is said aloud. */ voice?: string | null; }
export interface RouteCard { key: string; my: string; en: string; rows: { my: string; en: string; value: string }[]; ok: boolean; reason?: string; }

export const kyat = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
const MY_DIGITS = '၀၁၂၃၄၅၆၇၈၉';
export const myNum = (n: number | string) => String(n).replace(/\d/g, (d) => MY_DIGITS[Number(d)]);

export function clock(minutes: number) {
  const day = Math.floor(minutes / 1440) + 1;
  const m = Math.floor(minutes % 1440);
  return `Day ${day} · ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
const SEASON: Record<Season, string> = { hot: 'နွေ', rainy: 'မိုး', snow: 'ဆောင်း' };
export const hhmm = (minutes: number) => {
  const m = Math.floor(minutes % 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

const BAG_ORDER: ItemId[] = ['seedlings', 'yoke', 'pot_empty', 'pot_full', 'sickle', 'hammer', 'plough', 'paddy', 'rice', 'plank', 'post', 'offering', 'floor_boards'];

function fillBag(list: HTMLElement, bag: Bag, own: OwnRow[]) {
  const items = BAG_ORDER.filter((id) => count(bag, id) > 0);
  const town = own.map((o) => {
    const li = document.createElement('li');
    li.className = 'own';
    if (o.pic) li.append(pic(o.pic));
    li.append(...([['n', o.n], ['my', o.my], ['en', o.en]].map(([className, textContent]) => Object.assign(document.createElement('span'), { className, textContent }))));
    if (o.act) {
      const { label, go } = o.act;
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label[0], title: label[1] });
      b.addEventListener('click', () => { go(); b.blur(); });
      li.append(b);
    }
    return li;
  });
  list.replaceChildren(...(items.length || town.length ? [...items.map((id) => {
    const li = document.createElement('li');
    const info = ITEMS[id];
    const n = count(bag, id);
    li.className = 'has-pic';
    li.innerHTML = '<span class="n"></span><span class="my"></span><span class="en"></span>';
    li.querySelector('.n')!.textContent = info.tool ? '' : `${myNum(n)} ${info.unit}`;
    li.querySelector('.my')!.textContent = info.my;
    li.querySelector('.en')!.textContent = info.en;
    li.prepend(pic(id));
    return li;
  }), ...town] : [Object.assign(document.createElement('li'), { className: 'empty', textContent: 'အိတ်ထဲ ဘာမှမရှိ · Bag is empty' })]));
}

export interface MenuView { x: number; y: number; title: string; items: MenuItem[]; }
/** Who is speaking, and so who hears the answer and what was typed if there was a box to type in. */
export interface Speaker { choose(i: number, input?: string): void; }
/** Who opened the menu, and so who hears what was picked. */
export interface MenuOwner { choose(i: number): void; close(): void; }

export class TripUI {
  private walletEl = $('#wallet');
  private bagEl = $('#bag');
  private bagList = $('#bag-list');
  private bagKey = '';
  private kyatEl = $('#kyat');
  private clockEl = $('#clock');
  private nextMy = $('#next .my');
  private nextEn = $('#next .en');
  private farEl = $('#next .far');
  private cargoText = '';
  private hoverEl = $('#hover');
  private menuEl = $('#ctxmenu');
  private dialogEl = $('#dialog');
  private subEl = $('#subtitle');
  private routeEl = $('#route');
  private rideEl = $('#ride');
  private slipEl = $('#slip');
  private toastsEl = $('#toasts');
  private fadeEl = $('#fade');
  private placeEl = $('.place .name');
  private roadEl = $('#road');
  private placeSubEl = $('.place .sub');
  private cargoEl = $('#cargo');
  private savedEl = $('#saved');
  private dialogKey = '';
  private speakers: { by: Speaker; view: DialogView }[] = [];
  private menuOwner: MenuOwner | null = null;
  onRoute = (_key: string) => {};
  onRide = (_b: string) => {};
  onSlip = (_b: string) => {};

  constructor() {
    window.addEventListener('mousedown', (e) => {
      if (!this.menuEl.hidden && !this.menuEl.contains(e.target as Node)) this.menuOwner?.close();
    }, true);
    $('#bag-toggle').addEventListener('click', (e) => { this.toggleBag(); (e.target as HTMLElement).blur(); });
    this.rideEl.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => { this.onRide(b.dataset.b!); b.blur(); }));
  }

  private purse: number | null = null;
  private shownKyat = 0;
  private counting: { from: number; at: number } | null = null;
  /** Milliseconds the count holds back for notes that are still in the air. */
  wait = 0;

  /** Notes and coins from a point on the screen into the purse, with a clink for each. */
  fly(from: { x: number; y: number }, clink: (n: number) => void) {
    const pill = this.kyatEl.closest<HTMLElement>('.pill')!;
    const to = pill.getBoundingClientRect();
    const x1 = to.left + 20;
    const y1 = to.top + to.height / 2;
    this.wait = 750;
    for (let i = 0; i < 12; i++) {
      const e = document.createElement('i');
      e.className = i % 3 ? 'fly coin' : 'fly note';
      document.body.append(e);
      const x0 = from.x + (Math.random() - 0.5) * 60;
      const y0 = from.y + (Math.random() - 0.5) * 30;
      const xm = x0 + (Math.random() - 0.5) * 160;
      const ym = y0 - 60 - Math.random() * 90;
      const at = (x: number, y: number, turn: number, k: number) => `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg) scale(${k})`;
      const spin = (Math.random() - 0.5) * 500;
      e.animate([
        { transform: at(from.x, from.y, 0, 0.3), opacity: 0, easing: 'cubic-bezier(.2,.8,.4,1)' },
        { transform: at(xm, ym, spin * 0.5, 1.15), opacity: 1, offset: 0.35, easing: 'cubic-bezier(.6,0,.8,.6)' },
        { transform: at(x1, y1, spin, 0.55), opacity: 1 },
      ], { duration: 850, delay: i * 65, fill: 'both' }).finished.then(() => {
        clink(i);
        pill.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], 160);
      }).catch(() => {}).finally(() => e.remove());
    }
  }

  top(k: number, minutes: number, years: number) {
    if (k !== this.purse) {
      // money coming in counts up as it lands in the purse; money spent is simply gone
      if (this.purse !== null && k > this.purse) this.counting = { from: this.shownKyat, at: performance.now() };
      else { this.counting = null; this.shownKyat = k; }
      this.purse = k;
    }
    if (this.counting) {
      const q = (performance.now() - this.counting.at - this.wait) / 900;
      this.shownKyat = this.counting.from + (k - this.counting.from) * Math.max(0, Math.min(1, q));
      if (q >= 1) { this.counting = null; this.wait = 0; }
    }
    const sum = kyat(this.shownKyat);
    if (this.kyatEl.textContent !== sum) this.kyatEl.textContent = sum;
    this.clockEl.textContent = `${clock(minutes)} · ${SEASON[sky.season]}`;
    const text = `${Number.isInteger(years) ? years : years.toFixed(1)} နှစ်`;
    if (this.walletEl.textContent !== text) this.walletEl.textContent = text;
  }

  /** The same in full, for the menu: every digit of the Time Wallet. */
  standing(k: number, minutes: number, years: number) {
    return { kyat: kyat(k), clock: `${clock(minutes)} · ${SEASON[sky.season]}`, years: `${years.toFixed(4)} နှစ်` };
  }

  /** Shows what is in the bag; it comes up for a moment when that changes. */
  bag(bag: Bag, own: OwnRow[] = []) {
    const key = JSON.stringify([bag, own.map((o) => [o.id, o.n, o.act?.label[1]])]);
    if (key === this.bagKey) return;
    const first = !this.bagKey;
    this.bagKey = key;
    fillBag(this.bagList, bag, own);
    if (first) return;
    this.bagEl.classList.add('peek');
    clearTimeout(this.peek);
    this.peek = window.setTimeout(() => this.bagEl.classList.remove('peek'), 3500);
  }

  saved(ok: boolean) {
    this.savedEl.textContent = ok ? 'သိမ်းပြီး · Saved' : 'Not saved';
    this.savedEl.classList.remove('pulse');
    void this.savedEl.offsetWidth;
    this.savedEl.classList.add('pulse');
  }

  private peek = 0;
  get bagOpen() { return !this.bagEl.classList.contains('collapsed'); }
  toggleBag() {
    this.bagEl.classList.remove('peek');
    this.bagEl.classList.toggle('collapsed');
  }

  /** The plate under the map with the name of the road underfoot. */
  road(name: [string, string] | null) {
    if (name && this.roadEl.firstChild!.textContent !== name[0]) {
      this.roadEl.firstChild!.textContent = name[0];
      this.roadEl.lastChild!.textContent = name[1];
    }
    this.roadEl.hidden = !name;
  }
  place(my: string, en: string) {
    if (this.placeEl.textContent !== en) {
      this.placeEl.textContent = en;
      this.placeSubEl.textContent = my;
    }
  }

  /** The one thing to do now, and how far off it is. */
  next(my: string, en: string, far: [string, string] | null = null) {
    const t = far ? `${far[0]} · ${far[1]}` : '';
    if (this.farEl.textContent !== t) this.farEl.textContent = t;
    if (this.nextMy.textContent !== my) this.nextMy.textContent = my;
    if (this.nextEn.textContent !== en) this.nextEn.textContent = en;
  }

  cargo(text: string | null) {
    this.cargoEl.hidden = !text;
    if (!text || text === this.cargoText) return;
    this.cargoText = text;
    const [key, ...rest] = text.split(' · ');
    const part = (tag: string, t: string) => Object.assign(document.createElement(tag), { textContent: t });
    // the key as a key, then what it does in both languages
    this.cargoEl.replaceChildren(...(/^[A-Z]$/.test(key) ? [part('kbd', key), part('span', rest[0]), ...(rest.length > 1 ? [part('small', rest.slice(1).join(' · '))] : [])] : [part('span', text)]));
  }
  /** Over the head of whoever it is about, or at the foot of the screen. */
  cargoAt(at: { x: number; y: number } | null) {
    this.cargoEl.classList.toggle('over', !!at);
    this.cargoEl.style.translate = at ? `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px` : '';
  }

  hover(view: { x: number; y: number; name: string; state: string } | null) {
    this.hoverEl.hidden = !view;
    if (!view) return;
    this.hoverEl.style.left = `${view.x + 16}px`;
    this.hoverEl.style.top = `${view.y + 14}px`;
    const html = `<b>${view.name}</b><span>${view.state}</span>`;
    if (this.hoverEl.innerHTML !== html) this.hoverEl.innerHTML = html;
  }

  menu(view: MenuView | null, owner: MenuOwner) {
    if (!view) {
      if (this.menuOwner !== owner) return;
      this.menuOwner = null;
      this.menuEl.hidden = true;
      return;
    }
    if (this.menuOwner && this.menuOwner !== owner) this.menuOwner.close();
    this.menuOwner = owner;
    this.menuEl.hidden = false;
    this.hover(null);
    this.menuEl.querySelector('.title')!.textContent = view.title;
    this.menuEl.querySelector('ol')!.replaceChildren(...view.items.map((c, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      if (!c.ok) b.classList.add('off');
      b.innerHTML = `<kbd>${i + 1}</kbd><span></span><small></small>`;
      b.querySelector('span')!.textContent = c.my;
      b.querySelector('small')!.textContent = c.ok ? c.en : `${c.en} — ${c.reason ?? ''}`;
      b.addEventListener('click', () => { owner.choose(i); b.blur(); });
      li.append(b);
      return li;
    }));
    const w = this.menuEl.offsetWidth;
    const h = this.menuEl.offsetHeight;
    this.menuEl.style.left = `${Math.max(8, Math.min(view.x + 8, window.innerWidth - w - 8))}px`;
    this.menuEl.style.top = `${Math.max(8, Math.min(view.y + 8, window.innerHeight - h - 8))}px`;
  }

  get menuOpen() { return !this.menuEl.hidden; }

  /** Shows what someone says, or with null ends it; then whoever was interrupted goes on. */
  dialog(view: DialogView | null, by: Speaker) {
    this.speakers = this.speakers.filter((s) => s.by !== by);
    if (view) this.speakers.push({ by, view });
    this.showDialog();
  }

  /** Whose words are on screen. */
  get speaker(): Speaker | null { return this.speakers[this.speakers.length - 1]?.by ?? null; }

  /** The line last said aloud. */
  private aloud = '';
  private showDialog() {
    const top = this.speakers[this.speakers.length - 1];
    const key = top ? JSON.stringify(top.view) : '';
    if (key === this.dialogKey) return;
    this.dialogKey = key;
    this.dialogEl.hidden = !top;
    if (!top) { this.aloud = ''; voices.hush(); return; }
    const { by, view } = top;
    // only the answers may have changed
    const aloud = `${view.who}|${view.my}`;
    if (aloud !== this.aloud) {
      this.aloud = aloud;
      if (view.voice === null) voices.hush(); else voices.say(view.voice ?? view.who, view.my);
    }
    this.dialogEl.querySelector('.who')!.textContent = view.who;
    this.dialogEl.querySelector('.say')!.textContent = view.my;
    this.dialogEl.querySelector('.say-en')!.textContent = view.en;
    const field = this.dialogEl.querySelector<HTMLInputElement>('input')!;
    field.hidden = view.input === undefined;
    if (view.input !== undefined) {
      field.value = view.input;
      setTimeout(() => field.focus(), 30);
    }
    this.dialogEl.querySelector('ol')!.replaceChildren(...view.choices.map((c, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = !!c.disabled;
      b.innerHTML = `<kbd>${i + 1}</kbd><span></span><small></small>`;
      b.querySelector('span')!.textContent = c.my;
      b.querySelector('small')!.textContent = c.note ? `${c.en} — ${c.note}` : c.en;
      b.addEventListener('click', () => { by.choose(i, view.input !== undefined ? field.value : undefined); b.blur(); });
      li.append(b);
      return li;
    }));
  }

  get dialogInput() { return this.dialogEl.querySelector<HTMLInputElement>('input')!.value; }

  /** A line is shown again every frame, and said once. */
  private subsSaid = new WeakSet<object>();
  subtitle(line: { who: string; my: string; en: string } | null) {
    this.subEl.hidden = !line;
    if (!line) return;
    if (!this.subsSaid.has(line)) {
      this.subsSaid.add(line);
      if (!this.speakers.length) voices.say(line.who, line.my);
    }
    const html = `<p class="who"></p><p class="my"></p><p class="en"></p>`;
    if (!this.subEl.firstChild) this.subEl.innerHTML = html;
    this.subEl.querySelector('.who')!.textContent = line.who;
    this.subEl.querySelector('.my')!.textContent = line.my;
    this.subEl.querySelector('.en')!.textContent = line.en;
  }

  route(cards: RouteCard[] | null, note?: { my: string; en: string }, map?: HTMLCanvasElement) {
    this.routeEl.hidden = !cards;
    if (!cards) return;
    const holder = this.routeEl.querySelector('.map')!;
    if (map && holder.firstChild !== map) holder.replaceChildren(map);
    this.routeEl.querySelector('.cards')!.replaceChildren(...cards.map((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'card';
      b.disabled = !c.ok;
      b.innerHTML = `<h3><kbd>${i + 1}</kbd> <span></span><small></small></h3><dl></dl><p class="why"></p>`;
      b.querySelector('h3 span')!.textContent = c.my;
      b.querySelector('h3 small')!.textContent = c.en;
      b.querySelector('dl')!.replaceChildren(...c.rows.flatMap((r) => {
        const dt = document.createElement('dt');
        dt.innerHTML = `<span></span><small></small>`;
        dt.querySelector('span')!.textContent = r.my;
        dt.querySelector('small')!.textContent = r.en;
        const dd = document.createElement('dd');
        dd.textContent = r.value;
        return [dt, dd];
      }));
      b.querySelector('.why')!.textContent = c.ok ? '' : c.reason ?? '';
      b.addEventListener('click', () => { this.onRoute(c.key); b.blur(); });
      return b;
    }));
    const n = this.routeEl.querySelector('.note')!;
    n.innerHTML = note ? `<span></span><small></small>` : '';
    if (note) {
      n.querySelector('span')!.textContent = note.my;
      n.querySelector('small')!.textContent = note.en;
    }
  }

  get routeOpen() { return !this.routeEl.hidden; }

  ride(view: { sitting: boolean; moving: boolean; getOff: boolean; radio: string | null } | null) {
    this.rideEl.hidden = !view;
    if (!view) return;
    const set = (b: string, on: boolean, label?: string) => {
      const el = this.rideEl.querySelector<HTMLButtonElement>(`[data-b="${b}"]`)!;
      el.classList.toggle('on', on);
      if (label) el.querySelector('small')!.textContent = label;
    };
    set('sit', view.sitting, view.sitting ? 'ထိုင်နေသည် · Seated' : 'Sit');
    set('stand', !view.sitting, view.moving && view.sitting ? 'Stand (when stopped)' : 'Stand');
    set('off', view.getOff, view.getOff ? 'နောက်မှတ်တိုင်တွင် ဆင်းမည်' : 'Get Off');
    set('music', !!view.radio, view.radio ?? 'Radio · Off');
  }

  slip(html: string | null, buttons: { key: string; my: string; en: string }[] = []) {
    this.slipEl.hidden = html === null;
    if (html === null) return;
    this.slipEl.querySelector('.body')!.innerHTML = html;
    this.slipEl.querySelector('.actions')!.replaceChildren(...buttons.map((b, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.innerHTML = `<kbd>${i + 1}</kbd><span></span><small></small>`;
      el.querySelector('span')!.textContent = b.my;
      el.querySelector('small')!.textContent = b.en;
      el.addEventListener('click', () => { this.onSlip(b.key); el.blur(); });
      return el;
    }));
  }

  get slipOpen() { return !this.slipEl.hidden; }

  toast(text: string, good = true) {
    const el = document.createElement('div');
    el.className = `toast ${good ? 'good' : 'bad'}`;
    el.textContent = text;
    this.toastsEl.append(el);
    while (this.toastsEl.children.length > 3) this.toastsEl.firstElementChild!.remove();
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3800);
  }

  /** In bed: the rest of the screen clears, and only waking up is on offer. */
  sleeping(on: boolean, saved = true) {
    const box = $('#sleeping');
    box.hidden = !on;
    box.querySelector<HTMLElement>('.kept')!.hidden = !saved;
    document.body.classList.toggle('asleep', on);
  }

  fade(on: boolean) { this.fadeEl.classList.toggle('on', on); }
}
