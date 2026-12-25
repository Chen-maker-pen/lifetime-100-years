import { MINUTES_PER_YEAR, START_YEARS } from '../thazin/farm/rules';
import type { PlayerState } from '../thazin/farm/state';
import { fillBag } from '../thazin/farm/ui';
// The chapter 3 HUD. One rule all the way through: hovering shows a thing's
// name and state, clicking shows what can be done with it now, and the
// top line shows only the single next step.

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

export interface MenuItem { my: string; en: string; ok: boolean; reason?: string; }
export interface DialogChoice { my: string; en: string; disabled?: boolean; note?: string; }
export interface DialogView { who: string; my: string; en: string; choices: DialogChoice[]; input?: string; }
export interface RouteCard { key: string; my: string; en: string; rows: { my: string; en: string; value: string }[]; ok: boolean; reason?: string; }

export const kyat = (n: number) => `${Math.round(n).toLocaleString('en-US')} Ks`;
const MY_DIGITS = '၀၁၂၃၄၅၆၇၈၉';
export const myNum = (n: number | string) => String(n).replace(/\d/g, (d) => MY_DIGITS[Number(d)]);

export function clock(minutes: number) {
  const day = Math.floor(minutes / 1440) + 1;
  const m = Math.floor(minutes % 1440);
  return `Day ${day} · ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export const hhmm = (minutes: number) => {
  const m = Math.floor(minutes % 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export class TripUI {
  private walletEl = $('#wallet');
  private bagEl = $('#bag');
  private bagList = $('#bag-list');
  private wallet0 = START_YEARS;
  private minutes0: number | null = null;
  /** The chapter clock, as last shown. */
  minutes = 0;
  private kyatEl = $('#kyat');
  private clockEl = $('#clock');
  private nextMy = $('#next .my');
  private nextEn = $('#next .en');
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
  private placeSubEl = $('.place .sub');
  private cargoEl = $('#cargo');
  private dialogKey = '';
  onMenu = (_i: number) => {};
  onMenuClose = () => {};
  onChoice = (_i: number, _input?: string) => {};
  onRoute = (_key: string) => {};
  onRide = (_b: string) => {};
  onSlip = (_b: string) => {};

  constructor() {
    window.addEventListener('mousedown', (e) => {
      if (!this.menuEl.hidden && !this.menuEl.contains(e.target as Node)) this.onMenuClose();
    });
    $('#bag-toggle').addEventListener('click', (e) => { this.toggleBag(); (e.target as HTMLElement).blur(); });
    this.rideEl.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => { this.onRide(b.dataset.b!); b.blur(); }));
  }

  top(k: number, minutes: number) {
    this.kyatEl.textContent = kyat(k);
    this.clockEl.textContent = clock(minutes);
    // the Time Wallet runs on as it does on the farm
    this.minutes = minutes;
    this.minutes0 ??= minutes;
    const years = Math.max(0, this.wallet0 - (minutes - this.minutes0) / MINUTES_PER_YEAR);
    const text = `${years.toFixed(4)} နှစ်`;
    if (this.walletEl.textContent !== text) this.walletEl.textContent = text;
  }

  /** The farm save's Time Wallet and bag, so the HUD matches the farm chapters. */
  setPlayer(p: PlayerState | null) {
    this.wallet0 = p?.timeWallet ?? START_YEARS;
    fillBag(this.bagList, p?.bag ?? {});
  }

  setBag(p: PlayerState) { fillBag(this.bagList, p.bag); }

  toggleBag() {
    this.bagEl.classList.toggle('collapsed');
  }

  place(my: string, en: string) {
    if (this.placeEl.textContent !== en) {
      this.placeEl.textContent = en;
      this.placeSubEl.textContent = my;
    }
  }

  next(my: string, en: string) {
    if (this.nextMy.textContent !== my) this.nextMy.textContent = my;
    if (this.nextEn.textContent !== en) this.nextEn.textContent = en;
  }

  cargo(text: string | null) {
    this.cargoEl.hidden = !text;
    if (text && this.cargoEl.textContent !== text) this.cargoEl.textContent = text;
  }

  hover(view: { x: number; y: number; name: string; state: string } | null) {
    this.hoverEl.hidden = !view;
    if (!view) return;
    this.hoverEl.style.left = `${view.x + 16}px`;
    this.hoverEl.style.top = `${view.y + 14}px`;
    const html = `<b>${view.name}</b><span>${view.state}</span>`;
    if (this.hoverEl.innerHTML !== html) this.hoverEl.innerHTML = html;
  }

  menu(view: { x: number; y: number; title: string; items: MenuItem[] } | null) {
    this.menuEl.hidden = !view;
    if (!view) return;
    this.menuEl.querySelector('.title')!.textContent = view.title;
    this.menuEl.querySelector('ol')!.replaceChildren(...view.items.map((c, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      if (!c.ok) b.classList.add('off');
      b.innerHTML = `<kbd>${i + 1}</kbd><span></span><small></small>`;
      b.querySelector('span')!.textContent = c.my;
      b.querySelector('small')!.textContent = c.ok ? c.en : `${c.en} — ${c.reason ?? ''}`;
      b.addEventListener('click', () => { this.onMenu(i); b.blur(); });
      li.append(b);
      return li;
    }));
    const w = this.menuEl.offsetWidth;
    const h = this.menuEl.offsetHeight;
    this.menuEl.style.left = `${Math.max(8, Math.min(view.x + 8, window.innerWidth - w - 8))}px`;
    this.menuEl.style.top = `${Math.max(8, Math.min(view.y + 8, window.innerHeight - h - 8))}px`;
  }

  get menuOpen() { return !this.menuEl.hidden; }

  dialog(view: DialogView | null) {
    const key = view ? JSON.stringify(view) : '';
    if (key === this.dialogKey) return;
    this.dialogKey = key;
    this.dialogEl.hidden = !view;
    if (!view) return;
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
      b.addEventListener('click', () => { this.onChoice(i, view.input !== undefined ? field.value : undefined); b.blur(); });
      li.append(b);
      return li;
    }));
  }

  get dialogInput() { return this.dialogEl.querySelector<HTMLInputElement>('input')!.value; }

  subtitle(line: { who: string; my: string; en: string } | null) {
    this.subEl.hidden = !line;
    if (!line) return;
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

  ride(view: { sitting: boolean; moving: boolean; getOff: boolean; music: boolean } | null) {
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
    set('music', view.music, view.music ? 'ရေဒီယို ဖွင့်ထား · On' : 'Music · Off');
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

  fade(on: boolean) { this.fadeEl.classList.toggle('on', on); }
}
