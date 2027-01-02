import type { DialogView, MenuView, TripUI } from '../../trip/ui';
import { pic } from '../../shops/pics';
import { count, kyatText, myNum } from './logic';
import { ITEMS, type ShopItem } from './rules';
import type { PlayerState, Tool, VillageState } from './state';

// The parts of the HUD only farming uses: the market stall, the bar of a job
// under way, the tools, the land check. Notices, menus, conversations, the
// bag and the pills along the top are the game's own (src/trip/ui.ts).

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

export class FarmUI {
  private shopPanel = $('#shop');
  private workBar = $('#work');
  private toolbar = $('#toolbar');
  private dropPots = $<HTMLButtonElement>('#drop-pots');
  private landPill = $('#land');
  private buildBanner = $('#build');
  private floats = $('#float-ks');
  onBuy = (_index: number) => {};
  onChoice = (_index: number) => {};
  onTool = (_tool: Tool) => {};
  onDropPots = () => {};
  onMenu = (_index: number) => {};
  onMenuClose = () => {};

  constructor(private shared: TripUI) {
    this.toolbar.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.addEventListener('click', () => { this.onTool(b.dataset.tool as Tool); b.blur(); });
    });
    this.dropPots.addEventListener('click', () => { this.onDropPots(); this.dropPots.blur(); });
  }

  toast(text: string, ok: boolean) { this.shared.toast(text, ok); }
  fade(on: boolean) { this.shared.fade(on); }
  private speaker = { choose: (i: number) => this.onChoice(i) };
  dialog(view: DialogView | null) { this.shared.dialog(view, this.speaker); }
  /** The farm's own conversation is the one on screen. */
  get speaking() { return this.shared.speaker === this.speaker; }
  private owner = { choose: (i: number) => this.onMenu(i), close: () => this.onMenuClose() };
  menu(view: MenuView | null) { this.shared.menu(view, this.owner); }

  progress(k: number | null, label: string) {
    this.workBar.hidden = k === null;
    if (k === null) return;
    this.workBar.querySelector('span')!.textContent = label;
    (this.workBar.querySelector('i') as HTMLElement).style.width = `${Math.round(k * 100)}%`;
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
      button.prepend(pic(s.item));
      button.addEventListener('click', () => this.onBuy(i));
      li.append(button);
      return li;
    }));
    this.shopPanel.querySelector('.have')!.textContent = `လက်ကျန် ${kyatText(kyat)}`;
  }

  chapter(p: PlayerState, view: { toolbar: boolean; pole: boolean; land: { ok: boolean; text: string } | null; build: boolean }) {
    this.toolbar.hidden = !view.toolbar;
    if (view.toolbar) {
      this.toolbar.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        const t = b.dataset.tool as Tool;
        b.classList.toggle('on', p.tool === t);
        b.disabled = t !== 'hand' && !count(p.bag, t === 'seedlings' ? 'seedlings' : t);
      });
    }
    this.dropPots.hidden = !view.pole;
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

/** What is on the ox cart, in one line. */
export function cartText(v: VillageState): string | null {
  const load = v.cart.load;
  const parts: string[] = [];
  const paddy = count(load, 'paddy');
  const rice = count(load, 'rice');
  if (paddy) parts.push(`စပါးအိတ် ${myNum(Math.ceil(paddy / 3))} အိတ်`);
  if (rice) parts.push(`ဆန်အိတ် ${myNum(Math.ceil(rice / 18))} အိတ်`);
  if (count(load, 'plough')) parts.push('ထွန်တုံး');
  return parts.length ? `လှည်းပေါ်မှာ · ${parts.join(' · ')}` : null;
}
