import { keyFor, mood as current, moodChosen, openMood, rememberMood, type MoodId } from './slot';
import { MOODS } from './moods';
import type { Mood } from './types';
import './mood.css';

// The Game Mood button and the page of moods it opens.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};

/** How far a mood's save has come, or null when it has none. */
function progress(id: MoodId): { day: number; kyat: number } | null {
  try {
    const p = JSON.parse(localStorage.getItem(keyFor('player.solo', id)) ?? 'null') as { kyat: number } | null;
    const v = JSON.parse(localStorage.getItem(keyFor('village.thazin', id)) ?? 'null') as { minutes: number } | null;
    return p && v ? { day: Math.floor(v.minutes / 1440) + 1, kyat: p.kyat } : null;
  } catch {
    return null;
  }
}

export interface MoodMenuHost {
  /** Writes the present game down. */
  save(): void;
  /** Nothing has been played yet: leave no save behind when another mood is picked. */
  forget(): void;
  fresh: boolean;
  /** Clears the present mood's save and starts it again. */
  restart(): void;
  onOpen(): void;
}

export class MoodMenu {
  private box = el('section', 'moods');
  private button = document.querySelector<HTMLButtonElement>('#mood')!;
  /** The first time, before anything has been chosen. */
  private first = !moodChosen;

  constructor(private host: MoodMenuHost) {
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', 'Game Mood');
    document.body.append(this.box);
    this.button.querySelector('small')!.textContent = MOODS.find((m) => m.id === current)!.title[0];
    this.button.addEventListener('click', () => { this.button.blur(); if (this.isOpen) this.close(); else this.open(); });
    if (this.first) this.open();
  }

  get isOpen() { return !this.box.hidden; }

  open() {
    this.host.onOpen();
    if (!this.first) this.host.save();
    const head = el('header');
    const h = el('h2', '', 'Game Mood');
    h.append(el('small', '', 'ဘယ်လိုဘဝမျိုး နေကြည့်ချင်လဲ · Pick the life you want to play'));
    head.append(h);
    if (!this.first) {
      const x = el('button', 'x', 'Esc · ပိတ် · Close');
      x.addEventListener('click', () => this.close());
      head.append(x);
    }
    const cards = el('div', 'cards');
    cards.append(...MOODS.map((m, i) => this.card(m, i)));
    this.box.replaceChildren(head, cards, el('p', 'foot', 'mood တစ်ခုချင်းစီမှာ သိမ်းထားတာ သီးသန့်ရှိတယ်။ ပြောင်းလည်း မပျက်ဘူး။ · Each mood keeps its own save, so switching loses nothing.'));
    this.box.hidden = false;
  }

  close() {
    if (this.first) return;
    this.box.hidden = true;
  }

  private card(m: Mood, i: number) {
    const here = m.id === current && !this.first;
    const been = progress(m.id);
    const c = el('article', `card${here ? ' here' : ''}`);
    const pic = el('div', 'pic');
    pic.style.backgroundImage = `url("${import.meta.env.BASE_URL}${m.image}")`;
    if (here) pic.append(el('b', 'now', 'အခု ကစားနေ · Playing now'));
    if (this.first && i === 0 && !been) pic.append(el('b', 'now', 'လူသစ်ဆို ဒီက စပါ · New here? Start with this'));
    const go = el('button', 'go');
    const words = here || been ? ['ဆက်ကစား', 'Continue'] : ['စကစား', 'Start'];
    go.append(el('kbd', '', String(i + 1)), el('span', '', words[0]), el('small', '', been ? `${words[1]} · Day ${been.day} · ${Math.round(been.kyat).toLocaleString('en-US')} Ks` : words[1]));
    go.addEventListener('click', () => this.pick(m.id));
    c.append(pic, el('h3', '', m.title[0]), el('p', 'en', `${m.title[1]} · ${m.line[0]}`), el('p', 'about', m.about[0]), el('p', 'about en', m.about[1]), go);
    if (here) {
      const again = el('button', 'again', 'အစကနေ ပြန်စ · Start over');
      let sure = 0;
      again.addEventListener('click', () => {
        if (performance.now() - sure < 4000) { this.host.restart(); return; }
        sure = performance.now();
        again.textContent = 'ဒီ mood ကို ဖျက်ပြီး ပြန်စမလား · Erase this mood and restart?';
      });
      c.append(again);
    }
    return c;
  }

  private pick(id: MoodId) {
    if (id === current) {
      rememberMood(id);
      this.first = false;
      this.close();
      return;
    }
    if (this.first && this.host.fresh) this.host.forget(); else this.host.save();
    openMood(id);
  }

  key(code: string): boolean {
    if (code === 'KeyN' && !this.isOpen) { this.open(); return true; }
    if (!this.isOpen) return false;
    if (code === 'Escape' || code === 'KeyN') this.close();
    const n = Number(code.replace('Digit', ''));
    if (code.startsWith('Digit') && MOODS[n - 1]) this.pick(MOODS[n - 1].id);
    return true;
  }
}
