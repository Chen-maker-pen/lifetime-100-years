import { voices } from '../audio/voices';
import * as THREE from 'three';
import type { T2 } from './missions';
import './living.css';

// The journal (J): what is open, who has something to ask, what the player
// owns and what has come of it all. And the short lines people call out,
// shown over their heads.

export interface JournalRow { title: T2; text: T2; track?: () => void; tracked?: boolean; main?: boolean; }
export interface JournalView { standing: T2; goodwill: number; mood: JournalRow[]; open: JournalRow[]; offers: JournalRow[]; doing: JournalRow[]; owned: JournalRow[]; done: JournalRow[]; }

const el = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };

export class Journal {
  private box = el('section', 'journal');
  constructor() {
    this.box.hidden = true;
    this.box.setAttribute('aria-label', 'Journal');
    document.body.append(this.box);
  }
  get isOpen() { return !this.box.hidden; }
  close() { this.box.hidden = true; }

  show(v: JournalView) {
    const part = (my: string, en: string, rows: JournalRow[], none?: T2) => {
      if (!rows.length && !none) return [];
      const list = el('div', 'rows');
      for (const r of rows) {
        const row = document.createElement(r.track ? 'button' : 'div');
        row.className = `row${r.tracked ? ' on' : ''}${r.main ? ' main' : ''}`;
        row.append(el('b', '', `${r.title[0]} · ${r.title[1]}`), el('span', '', r.text[0]), el('small', '', r.text[1]));
        if (r.track) row.addEventListener('click', () => { r.track!(); row.blur(); });
        list.append(row);
      }
      if (!rows.length && none) list.append(el('span', 'none', `${none[0]} · ${none[1]}`));
      return [el('h3', '', `${my} · ${en}`), list];
    };
    const close = el('button', 'close', 'J · ပိတ် · Close');
    close.addEventListener('click', () => this.close());
    this.box.replaceChildren(
      close,
      el('h2', '', 'မှတ်စုစာအုပ် · Journal'),
      el('p', 'standing', `စေတနာ · Goodwill ${v.goodwill} — ${v.standing[0]} · ${v.standing[1]}`),
      ...part('ဒီနေ့', 'Today', v.mood),
      ...part('လုပ်လက်စ', 'Under way (click to follow one)', v.open, ['ဘာမှ မရှိသေး', 'Nothing yet']),
      ...part('တွေ့သင့်သူများ', 'People with something to ask', v.offers),
      ...part('လုပ်စရာများ', 'Things to do any day (click for the way there)', v.doing),
      ...part('ပိုင်ဆိုင်တာ', 'What you own', v.owned),
      ...part('ပြီးခဲ့တာ', 'What came of it', v.done),
    );
    this.box.hidden = false;
  }
}

interface Shown { e: HTMLElement; at: () => { x: number; y: number; z: number } | null; t: number; }

export class Bubbles {
  private list: Shown[] = [];
  private v = new THREE.Vector3();

  /** `who` says it aloud as well: a name, or a body and a number (src/audio/speech.ts). */
  say(at: Shown['at'], text: T2, seconds = 3.2, who = '') {
    if (who) voices.call(who, text[0], at);
    if (this.list.length >= 3) this.list.shift()!.e.remove();
    const e = el('div', 'bark');
    e.append(el('b', '', text[0]), el('small', '', text[1]));
    document.body.append(e);
    this.list.push({ e, at, t: seconds });
  }

  update(dt: number, camera: THREE.Camera) {
    this.list = this.list.filter((b) => {
      b.t -= dt;
      const p = b.at();
      if (b.t <= 0 || !p) { b.e.remove(); return false; }
      const d = this.v.set(p.x, p.y, p.z).distanceTo(camera.position);
      this.v.project(camera);
      const hide = this.v.z > 1 || d > 30;
      b.e.style.visibility = hide ? 'hidden' : 'visible';
      b.e.style.opacity = String(Math.min(1, b.t * 2));
      b.e.style.transform = `translate(-50%, -100%) translate(${(this.v.x + 1) / 2 * window.innerWidth}px, ${(1 - this.v.y) / 2 * window.innerHeight}px)`;
      return true;
    });
  }
}
