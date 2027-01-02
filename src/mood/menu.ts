import { keyFor, lifeOf, mood as current, moodChosen, openMood, rememberMood, type MoodId } from './slot';
import { MOODS } from './moods';
import type { Mood } from './types';
import './mood.css';

// The page of moods behind the menu's Game Mood button: one picture at a time
// fills the screen, with the rest in a row along the bottom.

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

/** The story has not been opened yet, though the life it is told in may have been played. */
function untold() {
  try { return ((JSON.parse(localStorage.getItem(keyFor('mood.solo', 'dreams')) ?? '{}') as { stage?: string }).stage ?? 'jetty') === 'jetty'; } catch { return true; }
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
    this.button.addEventListener('click', () => { this.button.blur(); if (this.isOpen) this.close(); else this.open(); });
    // straight into the story from free play, and out again from anywhere
    const other: MoodId = current === 'free' ? 'dreams' : 'free';
    const swap = document.querySelector<HTMLButtonElement>('#story')!;
    if (other === 'free') swap.querySelector('span')!.textContent = 'စိတ်ကြိုက်ကစားမယ်';
    if (other === 'free') swap.querySelector('small')!.textContent = 'Free play';
    swap.addEventListener('click', () => this.pick(other));
    if (this.first) this.open();
  }

  get isOpen() { return !this.box.hidden; }

  open() {
    this.host.onOpen();
    if (!this.first) this.host.save();
    this.at = this.first ? 0 : Math.max(0, MOODS.findIndex((m) => m.id === current));
    const head = el('header');
    head.append(el('h2', '', 'ဘယ်ဘဝကို နေကြည့်မလဲ'), el('p', '', 'Pick the life you want to play'));
    const top = el('div', 'top');
    top.append(head);
    if (!this.first) {
      const x = el('button', 'x', 'ပိတ် · Close ');
      x.append(el('kbd', '', 'Esc'));
      x.addEventListener('click', () => this.close());
      top.append(x);
    }
    const row = el('div', 'row');
    this.small = MOODS.map((m, i) => this.thumb(m, i));
    row.append(...this.small);
    this.box.replaceChildren(this.pic, top, this.words, row);
    this.show(this.at);
    this.box.hidden = false;
    this.small[this.at].focus({ preventScroll: true });
  }

  close() {
    if (this.first) return;
    this.box.hidden = true;
  }

  /** The mood whose picture fills the page. */
  private at = 0;
  private pic = el('div', 'pic');
  private words = el('article', 'words');
  private small: HTMLButtonElement[] = [];

  private thumb(m: Mood, i: number) {
    const b = el('button', 'thumb');
    b.type = 'button';
    const p = el('span', 'p');
    p.style.backgroundImage = `url("${import.meta.env.BASE_URL}${m.image}")`;
    b.append(p, el('b', '', m.title[0]), el('small', '', m.title[1]));
    // once to look at it, once more to play it
    b.addEventListener('click', () => { if (this.at === i && b.classList.contains('on')) this.pick(m.id); else this.show(i); });
    return b;
  }

  /** Puts a mood's picture and words up. */
  private show(i: number) {
    const m = MOODS[i];
    this.at = i;
    this.small.forEach((b, n) => { b.classList.toggle('on', n === i); b.setAttribute('aria-pressed', String(n === i)); });
    this.pic.style.backgroundImage = `url("${import.meta.env.BASE_URL}${m.image}")`;
    this.pic.getAnimations().forEach((a) => a.cancel());
    this.pic.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    const here = m.id === current && !this.first;
    const been = progress(m.id);
    const go = el('button', 'go');
    go.type = 'button';
    const words = here || (been && !(m.id === 'dreams' && untold())) ? ['ဆက်ကစားမယ်', 'Continue'] : ['စကစားမယ်', 'Start'];
    go.append(el('span', '', words[0]), el('small', '', been ? `${words[1]} · Day ${been.day} · ${Math.round(been.kyat).toLocaleString('en-US')} Ks` : words[1]), el('kbd', '', 'Enter'));
    go.addEventListener('click', () => this.pick(m.id));
    const acts = el('div', 'acts');
    acts.append(go);
    if (here) {
      const again = el('button', 'again', 'အစကနေ ပြန်စ · Start over');
      let sure = 0;
      again.addEventListener('click', () => {
        if (performance.now() - sure < 4000) { this.host.restart(); return; }
        sure = performance.now();
        again.textContent = lifeOf(m.id) === 'dreams' ? 'စိတ်ကြိုက်ဘဝရော အဖိုးရဲ့ ဇာတ်လမ်းပါ ပျက်မယ်။ ပြန်စမလား · Erases free play and Grandpa’s story. Restart?' : 'ဒီ mood ကို ဖျက်ပြီး ပြန်စမလား · Erase this mood and restart?';
      });
      acts.append(again);
    }
    const title = el('h3', '', m.title[0]);
    if (here) title.append(el('i', '', 'အခု ကစားနေ'));
    if (this.first && i === 0 && !been) title.append(el('i', '', 'လူသစ်ဆို ဒီက စပါ'));
    this.words.replaceChildren(title, el('p', 'en name', `${m.title[1]} · ${m.line[1]}`), el('p', 'about', m.about[0]), el('p', 'en', m.about[1]), acts);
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
    const n = Number(code.replace('Digit', '')) - 1;
    const step = code === 'ArrowRight' || code === 'KeyD' ? 1 : code === 'ArrowLeft' || code === 'KeyA' ? -1 : 0;
    const to = step ? (this.at + step + MOODS.length) % MOODS.length : code.startsWith('Digit') ? n : -1;
    if (MOODS[to]) { this.show(to); this.small[to].focus({ preventScroll: true }); } else if (code === 'Enter') this.pick(MOODS[this.at].id);
    return true;
  }
}
