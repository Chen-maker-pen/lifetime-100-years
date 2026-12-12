import { clockText, count, dayOf, kyatText, myNum, type Step } from './logic';
import { ITEMS, type ItemId, type ShopItem } from './rules';
import type { PlayerState, VillageState } from './state';

// The farming HUD: Kyat, clock and Time Wallet along the top, the current
// Activities step, the Bag, short notices and the market stall menu.
// It only displays state and forwards button presses.

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const BAG_ORDER: ItemId[] = ['seedlings', 'yoke', 'pot_empty', 'pot_full', 'sickle', 'paddy', 'rice', 'post', 'offering', 'floor_boards'];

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
      const items = BAG_ORDER.filter((id) => count(p.bag, id) > 0);
      this.bagList.replaceChildren(...(items.length ? items.map((id) => {
        const li = document.createElement('li');
        const info = ITEMS[id];
        const n = count(p.bag, id);
        li.innerHTML = '<span class="n"></span><span class="my"></span><span class="en"></span>';
        li.querySelector('.n')!.textContent = info.tool ? '' : `${myNum(n)} ${info.unit}`;
        li.querySelector('.my')!.textContent = info.my;
        li.querySelector('.en')!.textContent = info.en;
        return li;
      }) : [Object.assign(document.createElement('li'), { className: 'empty', textContent: 'အိတ်ထဲ ဘာမှမရှိ · Bag is empty' })]));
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
}
