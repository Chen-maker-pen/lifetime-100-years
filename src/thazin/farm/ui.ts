import { clockText, count, dayOf, kyatText, myNum, type Step } from './logic';
import { ITEMS, type ItemId, type ShopItem } from './rules';
import type { PlayerState, Tool, VillageState } from './state';

// The farming HUD: Kyat, clock and Time Wallet along the top, the current
// Activities step, the Bag, short notices and the market stall menu.
// It only displays state and forwards button presses.

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const BAG_ORDER: ItemId[] = ['seedlings', 'yoke', 'pot_empty', 'pot_full', 'sickle', 'hammer', 'plough', 'paddy', 'rice', 'plank', 'post', 'offering', 'floor_boards'];

export interface DialogChoice { my: string; en: string; disabled?: boolean; }
export interface MenuItem { my: string; en: string; ok: boolean; reason?: string; }
export interface MenuView { x: number; y: number; title: string; items: MenuItem[]; }
export interface DialogView { who: string; my: string; en: string; choices: DialogChoice[]; story?: boolean; }

/** The bag list, the same in every chapter. */
export function fillBag(list: HTMLElement, bag: PlayerState['bag']) {
  const items = BAG_ORDER.filter((id) => count(bag, id) > 0);
  list.replaceChildren(...(items.length ? items.map((id) => {
    const li = document.createElement('li');
    const info = ITEMS[id];
    const n = count(bag, id);
    li.innerHTML = '<span class="n"></span><span class="my"></span><span class="en"></span>';
    li.querySelector('.n')!.textContent = info.tool ? '' : `${myNum(n)} ${info.unit}`;
    li.querySelector('.my')!.textContent = info.my;
    li.querySelector('.en')!.textContent = info.en;
    return li;
  }) : [Object.assign(document.createElement('li'), { className: 'empty', textContent: 'အိတ်ထဲ ဘာမှမရှိ · Bag is empty' })]));
}

export class FarmUI {
  private kyat = $('#kyat');
  private clock = $('#clock');
  private wallet = $('#wallet');
  private stepMy = $('#step-my');
  private stepEn = $('#step-en');
  private bag = $('#bag');
  private bagList = $('#bag-list');
  private toasts = $('#toasts');
  private shopPanel = $('#shop');
  private workBar = $('#work');
  private fadeLayer = $('#fade');
  private placeName = $('.place .name');
  private placeSub = $('.place .sub');
  private saved = $('#saved');
  private lastBag = '';
  private newConfirm = 0;
  onSave = () => {};
  onLoad = () => {};
  onNew = () => {};
  onBuy = (_index: number) => {};
  onSkip = (_minutes: number) => {};
  onChoice = (_index: number) => {};
  onTool = (_tool: Tool) => {};
  onDropPots = () => {};
  onChapter2 = () => {};
  onMenu = (_index: number) => {};
  onMenuClose = () => {};
  private ctxmenu = $('#ctxmenu');
  private dialogPanel = $('#dialog');
  private toolbar = $('#toolbar');
  private dropPots = $<HTMLButtonElement>('#drop-pots');
  private cargoPill = $('#cargo');
  private landPill = $('#land');
  private buildBanner = $('#build');
  private floats = $('#float-ks');
  private dialogKey = '';

  constructor(dev: boolean) {
    $('#save').addEventListener('click', (e) => { this.onSave(); (e.target as HTMLElement).blur(); });
    $('#load').addEventListener('click', (e) => { this.onLoad(); (e.target as HTMLElement).blur(); });
    const fresh = $<HTMLButtonElement>('#new');
    fresh.addEventListener('click', () => {
      fresh.blur();
      // two presses, no browser dialog
      if (performance.now() - this.newConfirm < 3000) {
        this.newConfirm = 0;
        fresh.textContent = 'New game';
        this.onNew();
      } else {
        this.newConfirm = performance.now();
        fresh.textContent = 'Press again';
        setTimeout(() => { fresh.textContent = 'New game'; }, 3000);
      }
    });
    $('#bag-toggle').addEventListener('click', (e) => { this.toggleBag(); (e.target as HTMLElement).blur(); });
    this.toolbar.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.addEventListener('click', () => { this.onTool(b.dataset.tool as Tool); b.blur(); });
    });
    this.dropPots.addEventListener('click', () => { this.onDropPots(); this.dropPots.blur(); });
    $('#chapter2').addEventListener('click', (e) => { this.onChapter2(); (e.target as HTMLElement).blur(); });
    // a press anywhere outside the open menu closes it
    window.addEventListener('mousedown', (e) => {
      if (!this.ctxmenu.hidden && !this.ctxmenu.contains(e.target as Node)) this.onMenuClose();
    }, true);
    const devPanel = $('#dev');
    devPanel.hidden = !dev;
    if (dev) {
      devPanel.querySelectorAll<HTMLButtonElement>('button[data-skip]').forEach((b) => {
        b.addEventListener('click', () => { this.onSkip(Number(b.dataset.skip)); b.blur(); });
      });
    }
  }

  render(p: PlayerState, v: VillageState, step: Step, place: { name: string; en: string } | null) {
    this.kyat.textContent = kyatText(p.kyat);
    this.clock.textContent = `Day ${dayOf(v.minutes)} · ${clockText(v.minutes)}`;
    this.wallet.textContent = `${p.timeWallet.toFixed(4)} နှစ်`;
    this.wallet.title = `Time Wallet: ${p.timeWallet.toFixed(6)} years of life left`;
    if (this.stepMy.textContent !== step.my) {
      this.stepMy.textContent = step.my;
      this.stepEn.textContent = step.en;
      const panel = this.stepMy.parentElement!;
      panel.classList.remove('flash');
      void panel.offsetWidth;
      panel.classList.add('flash');
    } else if (this.stepEn.textContent !== step.en) {
      this.stepEn.textContent = step.en;
    }
    const name = place?.name ?? 'Thazin Village';
    if (this.placeName.textContent !== name) {
      this.placeName.textContent = name;
      this.placeSub.textContent = place ? `${place.en} · သဇင်ရွာ` : 'သဇင်ရွာ';
    }
    const key = JSON.stringify(p.bag);
    if (key !== this.lastBag) {
      this.lastBag = key;
      fillBag(this.bagList, p.bag);
      this.bag.classList.remove('flash');
      void this.bag.offsetWidth;
      this.bag.classList.add('flash');
    }
  }

  toggleBag() {
    this.bag.classList.toggle('collapsed');
  }

  toast(text: string, ok: boolean) {
    const el = document.createElement('div');
    el.className = `toast ${ok ? 'ok' : 'no'}`;
    el.textContent = text;
    this.toasts.prepend(el);
    while (this.toasts.children.length > 3) this.toasts.lastElementChild!.remove();
    setTimeout(() => el.classList.add('out'), 3800);
    setTimeout(() => el.remove(), 4400);
  }

  savedPulse(ok: boolean) {
    this.saved.textContent = ok ? 'Saved' : 'Not saved';
    this.saved.classList.remove('pulse');
    void this.saved.offsetWidth;
    this.saved.classList.add('pulse');
  }

  progress(k: number | null, label: string) {
    this.workBar.hidden = k === null;
    if (k === null) return;
    this.workBar.querySelector('span')!.textContent = label;
    (this.workBar.querySelector('i') as HTMLElement).style.width = `${Math.round(k * 100)}%`;
  }

  fade(on: boolean) {
    this.fadeLayer.classList.toggle('on', on);
  }

  shop(items: (ShopItem & { ok: { ok: boolean; message: string } })[] | null, kyat: number) {
    this.shopPanel.hidden = !items;
    if (!items) return;
    const list = this.shopPanel.querySelector('ol')!;
    list.replaceChildren(...items.map((s, i) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = !s.ok.ok;
      button.innerHTML = '<kbd></kbd><span class="my"></span><span class="en"></span><span class="price"></span>';
      button.querySelector('kbd')!.textContent = String(i + 1);
      button.querySelector('.my')!.textContent = ITEMS[s.item].my;
      button.querySelector('.en')!.textContent = s.ok.ok ? ITEMS[s.item].en : s.ok.message.split(' · ').pop()!;
      button.querySelector('.price')!.textContent = kyatText(s.price);
      button.addEventListener('click', () => this.onBuy(i));
      li.append(button);
      return li;
    }));
    this.shopPanel.querySelector('.have')!.textContent = `လက်ကျန် ${kyatText(kyat)}`;
  }

  dialog(view: DialogView | null) {
    const key = view ? JSON.stringify(view) : '';
    if (key === this.dialogKey) return;
    this.dialogKey = key;
    this.dialogPanel.hidden = !view;
    if (!view) return;
    this.dialogPanel.classList.toggle('story', !!view.story);
    this.dialogPanel.querySelector('.who')!.textContent = view.who;
    this.dialogPanel.querySelector('.say')!.textContent = view.my;
    this.dialogPanel.querySelector('.say-en')!.textContent = view.en;
    this.dialogPanel.querySelector('ol')!.replaceChildren(...view.choices.map((c, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = !!c.disabled;
      b.innerHTML = '<kbd></kbd><span></span><small></small>';
      b.querySelector('kbd')!.textContent = String(i + 1);
      b.querySelector('span')!.textContent = c.my;
      b.querySelector('small')!.textContent = c.en;
      b.addEventListener('click', () => { b.blur(); this.onChoice(i); });
      li.append(b);
      return li;
    }));
  }

  private hoverTag: HTMLDivElement | null = null;
  /** Name and state of the thing under the mouse, next to the cursor. */
  hover(view: { x: number; y: number; title: string; state: string } | null) {
    if (!this.hoverTag) {
      this.hoverTag = document.createElement('div');
      this.hoverTag.className = 'hover-tag';
      this.hoverTag.append(document.createElement('b'), document.createElement('span'));
      document.body.append(this.hoverTag);
    }
    const tag = this.hoverTag;
    tag.hidden = !view;
    if (!view) return;
    (tag.children[0] as HTMLElement).textContent = view.title;
    (tag.children[1] as HTMLElement).textContent = view.state;
    tag.style.left = `${Math.min(window.innerWidth - 290, view.x + 16)}px`;
    tag.style.top = `${view.y + 18}px`;
  }

  menu(view: MenuView | null) {
    if (view) this.hover(null);
    this.ctxmenu.hidden = !view;
    if (!view) return;
    this.ctxmenu.querySelector('.title')!.textContent = view.title;
    this.ctxmenu.querySelector('ol')!.replaceChildren(...view.items.map((c, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.classList.toggle('off', !c.ok);
      b.innerHTML = '<kbd></kbd><span></span><small></small>';
      b.querySelector('kbd')!.textContent = i < 9 ? String(i + 1) : '';
      b.querySelector('span')!.textContent = c.my;
      b.querySelector('small')!.textContent = c.ok ? c.en : (c.reason || c.en);
      b.addEventListener('mousedown', (e) => e.stopPropagation());
      b.addEventListener('click', () => { b.blur(); this.onMenu(i); });
      li.append(b);
      return li;
    }));
    // place beside the click, kept inside the window
    const w = this.ctxmenu.offsetWidth, h = this.ctxmenu.offsetHeight;
    const x = Math.min(Math.max(8, view.x + 14), window.innerWidth - w - 8);
    const y = Math.min(Math.max(8, view.y - 20), window.innerHeight - h - 8);
    this.ctxmenu.style.left = `${x}px`;
    this.ctxmenu.style.top = `${y}px`;
  }

  get menuOpen() { return !this.ctxmenu.hidden; }

  get dialogOpen() { return !this.dialogPanel.hidden; }

  chapter(p: PlayerState, v: VillageState, view: { toolbar: boolean; pole: boolean; land: { ok: boolean; text: string } | null; build: boolean }) {
    this.toolbar.hidden = !view.toolbar;
    if (view.toolbar) {
      this.toolbar.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        const t = b.dataset.tool as Tool;
        b.classList.toggle('on', p.tool === t);
        b.disabled = t !== 'hand' && !count(p.bag, t === 'seedlings' ? 'seedlings' : t);
      });
    }
    this.dropPots.hidden = !view.pole;
    const load = v.cart.load;
    const parts: string[] = [];
    const paddy = count(load, 'paddy');
    const rice = count(load, 'rice');
    if (paddy) parts.push(`စပါးအိတ် ${myNum(Math.ceil(paddy / 3))} အိတ်`);
    if (rice) parts.push(`ဆန်အိတ် ${myNum(Math.ceil(rice / 18))} အိတ်`);
    if (count(load, 'plough')) parts.push('ထွန်တုံး');
    this.cargoPill.hidden = parts.length === 0;
    const text = `လှည်းပေါ်မှာ · ${parts.join(' · ')}`;
    if (this.cargoPill.textContent !== text) this.cargoPill.textContent = text;
    this.landPill.hidden = !view.land;
    if (view.land) {
      this.landPill.className = view.land.ok ? 'ok' : 'no';
      if (this.landPill.textContent !== view.land.text) this.landPill.textContent = view.land.text;
    }
    this.buildBanner.hidden = !view.build;
  }

  floatKs(text: string) {
    const el = document.createElement('div');
    el.textContent = text;
    this.floats.append(el);
    setTimeout(() => el.remove(), 2700);
  }
}
