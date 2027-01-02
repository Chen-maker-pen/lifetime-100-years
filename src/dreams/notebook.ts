import type { T2 } from '../living/missions';
import { DREAMS, PIECES } from './words';
import type { DreamId, DreamState } from './state';
import './dreams.css';

// The notebook: the only page this story has. On the left the five dreams in
// his handwriting, on the right the photograph as far as it has come. Each
// dream is its own button, so there are no others to look for.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const both = (cls: string, t: T2, tag: 'p' | 'h2' = 'p') => { const e = el(tag, cls, t[0]); e.append(el('small', '', t[1])); return e; };
const NUM = ['၁', '၂', '၃', '၄', '၅'];
const PHOTO = `${import.meta.env.BASE_URL}dreams/photo.jpg`;

/** The torn outline of each piece, as shares of the picture. They fit together exactly. */
const CUT = [
  '0 0, 53% 0, 56% 14%, 51% 27%, 54% 41%, 43% 52%, 30% 49%, 17% 54%, 0 50%',
  '53% 0, 100% 0, 100% 44%, 88% 47%, 79% 41%, 67% 47%, 62% 41.5%, 58% 41%, 54% 41%, 51% 27%, 56% 14%',
  '0 50%, 17% 54%, 30% 49%, 43% 52%, 46% 66%, 41% 79%, 45% 100%, 0 100%',
  '100% 44%, 100% 100%, 76% 100%, 79% 84%, 74% 71%, 79% 41%, 88% 47%',
  '54% 41%, 58% 41%, 62% 41.5%, 67% 47%, 79% 41%, 74% 71%, 79% 84%, 76% 100%, 45% 100%, 41% 79%, 46% 66%, 43% 52%',
];

export interface NotebookHost {
  pick(id: DreamId): void;
  /** Shut without choosing: off to look about. */
  shut(): void;
  /** Begun, and not yet come true. */
  begun(id: DreamId): boolean;
  /** Everything else there is to do: the everyday journal. */
  journal(): void;
}

export function createNotebook(host: NotebookHost) {
  const box = el('section', 'dream-book');
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Grandpa’s notebook');
  document.body.append(box);
  const look = el('section', 'dream-look');
  look.hidden = true;
  document.body.append(look);
  let after: (() => void) | null = null;
  let picks: (() => void)[] = [];

  const photo = (pieces: number, fresh = -1) => {
    const f = el('div', 'photo');
    for (let i = 0; i < CUT.length; i++) {
      const have = i < pieces;
      const bit = el('i', `${have ? 'have' : 'gap'}${i === fresh ? ' new' : ''}`);
      bit.style.clipPath = `polygon(${CUT[i]})`;
      if (have) bit.style.backgroundImage = `url("${PHOTO}")`;
      f.append(bit);
    }
    return f;
  };
  const shut = () => { box.hidden = true; document.body.classList.remove('dreaming-page'); };
  const close = () => { shut(); host.shut(); };

  function open(s: DreamState, fresh: DreamId | null = null) {
    const left = el('div', 'leaf left');
    left.append(both('title', ['လုပ်ချင်တာ ၅ ခု', 'Five things I want to do'], 'h2'));
    const list = el('ol');
    picks = [];
    DREAMS.forEach((d, i) => {
      const done = s.done.includes(d.id), can = d.open;
      const li = el('li'), b = el('button', `dream${done ? ' done' : ''}${!can ? ' later' : ''}${d.id === fresh ? ' new' : ''}`);
      b.type = 'button';
      b.disabled = !can;
      const words = el('span', 'words');
      words.append(el('b', '', d.line[0]), el('small', '', d.line[1]));
      b.append(el('span', 'n', NUM[i]), words, el('span', 'tag', done ? 'ပြီးပြီ ✓' : can ? (host.begun(d.id) ? '▶ ဆက်သွားမယ်' : `▶ ${d.play[0]}`) : 'မကြာမီ · Soon'));
      const go = () => { if (can) { shut(); host.pick(d.id); } };
      b.addEventListener('click', go);
      picks.push(go);
      li.append(b);
      list.append(li);
    });
    left.append(list);
    const right = el('div', 'leaf right');
    right.append(photo(s.pieces), both('under', s.pieces ? [`ဓာတ်ပုံဟောင်း · ${NUM[s.pieces - 1]}/၅`, `The old photograph, ${s.pieces} of 5`] : ['ဒီနေရာမှာ ဓာတ်ပုံတစ်ပုံ ကပ်ထားဖူးတယ်', 'There used to be a photograph here']));
    const foot = el('div', 'foot');
    const link = (t: T2, key: string, go: () => void) => { const b = el('button', 'link'); b.type = 'button'; b.append(el('kbd', '', key), el('span', '', t[0]), el('small', '', t[1])); b.addEventListener('click', go); return b; };
    foot.append(link(['လျှောက်လည်မယ်', 'Just wander'], 'Esc', close), link(['တခြား လုပ်စရာများ', 'Other things to do'], 'J', () => { shut(); host.journal(); }));
    const book = el('div', 'book');
    book.append(left, right, foot);
    box.replaceChildren(book);
    box.hidden = false;
    document.body.classList.add('dreaming-page');
  }

  /** A new piece of the photograph, close to. */
  function reveal(n: number, then: () => void) {
    look.replaceChildren(photo(n + 1, n), both('what', PIECES[n]?.what ?? ['', '']), el('p', 'on', 'Space'));
    look.hidden = false;
    document.body.classList.add('dreaming-page');
    after = then;
  }
  function seen() { if (!after) return; const f = after; after = null; look.hidden = true; document.body.classList.remove('dreaming-page'); f(); }
  look.addEventListener('click', seen);

  return {
    open, close, reveal,
    get isOpen() { return !box.hidden || !look.hidden; },
    /** Takes every key while it is open. */
    key(code: string) {
      if (!look.hidden) { if (['Space', 'Enter', 'KeyE', 'Escape'].includes(code)) seen(); return true; }
      if (box.hidden) return false;
      if (code === 'Escape' || code === 'KeyE') close();
      else if (code === 'KeyJ') { shut(); host.journal(); } else if (/^Digit[1-5]$/.test(code)) picks[Number(code.slice(5)) - 1]();
      return true;
    },
  };
}
