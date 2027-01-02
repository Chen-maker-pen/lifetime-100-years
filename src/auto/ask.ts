import type { T2 } from '../living/missions';
import './ask.css';

// A question put to the player with the place it is about still in view: what
// can be seen from where they stand, and a few things to do about it. Number
// keys or a click answer it; Esc leaves it for later.

export interface Answer { icon: string; text: T2; /** What it costs, or what it takes. */ note?: T2; off?: boolean; go(): void; }
export interface Question {
  title: T2;
  /** What there is to go by: one picture and a few words each. */
  signs?: { icon: string; text: T2; tone?: 'good' | 'bad' }[];
  says?: T2;
  answers: Answer[];
}

const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const two = (t: T2, tag = 'span') => { const e = el(tag, 'two', t[0]); e.append(el('small', '', t[1])); return e; };

class Ask {
  private box = el('section', 'ask');
  private answers: Answer[] = [];
  constructor() {
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    document.body.append(this.box);
  }
  get isOpen() { return !this.box.hidden; }
  close() {
    this.box.hidden = true;
    this.answers = [];
    document.body.classList.remove('asking');
  }
  answer(i: number) {
    const a = this.answers[i];
    if (!a || a.off) return;
    this.close();
    a.go();
  }
  show(q: Question) {
    this.answers = q.answers;
    this.box.setAttribute('aria-label', `${q.title[0]} · ${q.title[1]}`);
    const shut = el('button', 'shut', '✕') as HTMLButtonElement;
    shut.type = 'button';
    shut.title = 'နောက်မှ · Later (Esc)';
    shut.addEventListener('click', () => this.close());
    const head = el('header');
    head.append(two(q.title, 'h2'), shut);
    const signs = el('ul', 'signs');
    for (const s of q.signs ?? []) { const li = el('li', s.tone ?? ''); li.append(el('i', '', s.icon), two(s.text)); signs.append(li); }
    const list = el('div', 'answers');
    q.answers.forEach((a, i) => {
      const b = el('button') as HTMLButtonElement;
      b.type = 'button';
      b.disabled = !!a.off;
      b.append(el('kbd', '', String(i + 1)), el('i', '', a.icon), two(a.text));
      if (a.note) b.append(two(a.note, 'em'));
      b.addEventListener('click', () => this.answer(i));
      list.append(b);
    });
    this.box.replaceChildren(head, ...(q.signs?.length ? [signs] : []), ...(q.says ? [two(q.says, 'p')] : []), list);
    this.box.hidden = false;
    document.body.classList.add('asking');
  }
  /** Every key is its own while it is open. */
  key(code: string) {
    if (!this.isOpen) return false;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (n) this.answer(Number(n[1]) - 1);
    else if (code === 'Escape') this.close();
    else if ((code === 'Enter' || code === 'Space') && this.answers.length === 1) this.answer(0);
    return true;
  }
}
export const ask = new Ask();
