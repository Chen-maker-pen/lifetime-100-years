import type { T2 } from '../living/missions';
import type { Side } from './chess';
import type { CheckersRules } from './checkers';
import { FOES, TEA, type Foe } from './foes';
import { drawPiece, nameOf } from './pieces';
import type { GameId, Move, State } from './play';
import './board.css';

// Everything drawn for the board games: choosing one, the board with its
// pieces, and how it ended. It knows nothing of rules or money; index.ts says
// what may be played and is told what was picked.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const button = (t: T2, go: () => void, cls = '') => {
  const b = el('button', cls);
  b.type = 'button';
  b.append(el('span', '', t[0]), el('small', '', t[1]));
  b.addEventListener('click', () => { b.blur(); go(); });
  return b;
};
const ks = (n: number) => `${n.toLocaleString('en-US')} Ks`;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface SetupView {
  game: GameId; foe: Foe; rules: CheckersRules;
  /** Games won and lost against this person. */
  score(f: Foe): { won: number; lost: number };
  /** Has paid out for this game today already. */
  paid(f: Foe): boolean;
  pick(change: { game?: GameId; foe?: Foe; rules?: CheckersRules }): void;
  start(): void;
}
export interface TableView {
  game: GameId; foe: Foe; me: Side; state: State;
  /** What may be played now; nothing while it is the other one's turn. */
  moves: Move[];
  last: Move | null;
  /** The king in danger. */
  check: number;
  status: T2;
  /** Pieces taken so far, as the rules hold them. */
  taken: number[];
  says: T2 | null;
  over: { title: T2; text: T2; tone: 'won' | 'lost' | 'draw' } | null;
  canUndo: boolean;
  play(m: Move): void; undo(): void; resign(): void; again(): void; change(): void;
}

export const TITLES: Record<GameId, T2> = { chess: ['စစ်တုရင်', 'Chess'], checkers: ['ကျားကွက်', 'Checkers'] };

export class BoardPanel {
  private box = el('section', 'boardgame');
  private grid = el('div', 'grid');
  private pieces = new Map<number, HTMLElement>();
  private v: TableView | null = null;
  /** The squares clicked so far: where from, and the stops on the way. */
  private way: number[] = [];
  private cursor = 52;
  private keyed = false;
  private sure = false;
  private moving = 0;
  onClose: () => void = () => {};

  constructor() {
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    document.body.append(this.box);
  }

  get isOpen() { return !this.box.hidden; }
  get animating() { return this.moving > 0; }

  private show() {
    this.box.hidden = false;
    document.body.classList.add('at-board');
  }
  close() {
    if (!this.isOpen) return;
    this.box.hidden = true;
    this.v = null;
    document.body.classList.remove('at-board');
    this.onClose();
  }

  private head(title: T2) {
    const h = el('header');
    const t = el('h2', '', title[0]);
    t.append(el('small', '', title[1]));
    h.append(t, button(['ထမယ်', 'Leave · Esc'], () => this.close(), 'leave'));
    this.box.setAttribute('aria-label', title[1]);
    return h;
  }

  // ----- Choosing

  setup(v: SetupView) {
    this.v = null;
    const at = this.box.querySelector('.choose')?.scrollTop ?? 0;
    const games = el('div', 'games');
    for (const g of ['chess', 'checkers'] as GameId[]) {
      const b = button(TITLES[g], () => v.pick({ game: g }));
      b.insertAdjacentHTML('afterbegin', `<i>${drawPiece(g, g === 'chess' ? 2 : 1)}${drawPiece(g, g === 'chess' ? -6 : -2)}</i>`);
      b.setAttribute('aria-pressed', String(g === v.game));
      games.append(b);
    }
    const foes = el('div', 'foes');
    for (const f of FOES) {
      const b = el('button');
      b.type = 'button';
      const s = v.score(f);
      const n = FOES.indexOf(f) + 1;
      b.append(
        el('b', '', `${f.name[0]} · ${f.name[1]}`), el('span', '', `${f.role[0]} · ${f.role[1]}`),
        el('em', '', `${'●'.repeat(n)}${'○'.repeat(FOES.length - n)} ${f.level[0]} · ${f.level[1]}`),
        el('small', '', `နိုင် · won ${s.won}   ရှုံး · lost ${s.lost}`),
      );
      b.setAttribute('aria-pressed', String(f === v.foe));
      b.addEventListener('click', () => { b.blur(); v.pick({ foe: f }); });
      foes.append(b);
    }
    const parts: HTMLElement[] = [el('h3', '', 'ဘာကစားမလဲ · Which game'), games, el('h3', '', 'ဘယ်သူနဲ့လဲ · Against whom'), foes];
    if (v.game === 'checkers') {
      const two = (on: boolean, a: T2, b: T2, set: (x: boolean) => void) => {
        const r = el('div', 'rule');
        for (const [t, x] of [[a, true], [b, false]] as const) { const q = button(t, () => set(x)); q.setAttribute('aria-pressed', String(x === on)); r.append(q); }
        return r;
      };
      parts.push(el('h3', '', 'စည်းကမ်း · House rules'),
        two(v.rules.must, ['မဖြစ်မနေ စားရမယ်', 'Must capture'], ['စားချင်မှ စား', 'Free capture'], (must) => v.pick({ rules: { ...v.rules, must } })),
        two(!v.rules.flying, ['ဘုရင် တစ်ကွက်ချင်း', 'King moves one step'], ['ဘုရင် အဝေးကြီးသွား', 'King flies any distance'], (one) => v.pick({ rules: { ...v.rules, flying: !one } })));
    }
    const choose = el('div', 'choose');
    choose.append(...parts);
    const prize = v.paid(v.foe)
      ? `ဒီနေ့အတွက် ရပြီးပြီ၊ ပျော်ပျော် ကစားမယ် · You have had today’s prize; this one is for fun`
      : `နိုင်ရင် ${ks(v.foe.prize)}၊ ရှုံးရင် လက်ဖက်ရည်ဖိုး ${ks(TEA)} · Win ${ks(v.foe.prize)}; lose and the tea is ${ks(TEA)}`;
    const foot = el('footer');
    foot.append(el('p', '', prize), button(['စကစားမယ်', 'Play · Enter'], v.start, 'pay'));
    this.box.className = 'boardgame setting';
    this.box.replaceChildren(this.head(['ဘုတ်ဂိမ်း ကစားမယ်', 'Board games']), choose, foot);
    this.show();
    choose.scrollTop = at;
    this.go = v.start;
  }
  /** What Enter does while choosing. */
  private go: () => void = () => {};

  // ----- The board

  /** Draws the table afresh. `move` glides the piece that has just been played. */
  table(v: TableView, move: Move | null = null) {
    const fresh = !this.v || this.v.game !== v.game || this.v.me !== v.me || !this.grid.isConnected;
    this.v = v;
    this.way = [];
    if (fresh || v.over) this.sure = false;
    if (fresh) this.lay();
    this.place(move);
    this.trim();
    this.show();
  }

  /** Where a square is on the screen: its column and row, from the player's side. */
  private spot(s: number) { return this.v!.me === 1 ? [s & 7, s >> 3] : [7 - (s & 7), 7 - (s >> 3)]; }

  private lay() {
    const v = this.v!;
    this.pieces.clear();
    this.cursor = v.me === 1 ? 52 : 11;
    this.grid = el('div', `grid ${v.game}`);
    this.grid.setAttribute('role', 'group');
    for (let i = 0; i < 64; i++) {
      const s = v.me === 1 ? i : 63 - i;
      const b = el('button', ((s >> 3) + s) & 1 ? 'dark' : 'light');
      b.type = 'button';
      b.tabIndex = -1;
      b.dataset.s = String(s);
      if (i >= 56) b.append(el('i', 'file', 'abcdefgh'[s & 7]));
      if (i % 8 === 0) b.append(el('i', 'rank', String(8 - (s >> 3))));
      b.addEventListener('click', () => { this.keyed = false; this.cursor = s; this.touch(s); });
      this.grid.append(b);
    }
    const table = el('div', 'table');
    const wrap = el('div', 'wood');
    wrap.append(this.grid);
    table.append(el('div', 'foe'), wrap);
    this.box.className = 'boardgame playing';
    this.box.replaceChildren(this.head(TITLES[v.game]), table, el('footer'));
  }

  private put(e: HTMLElement, s: number) {
    const [c, r] = this.spot(s);
    e.style.translate = `${c * 100}% ${r * 100}%`;
  }

  private place(move: Move | null) {
    const v = this.v!;
    const { b } = v.state;
    const glide = (path: number[]) => {
      const e = this.pieces.get(path[0]);
      if (!e) return;
      this.pieces.delete(path[0]);
      this.pieces.get(path[path.length - 1])?.remove();
      this.pieces.set(path[path.length - 1], e);
      this.put(e, path[path.length - 1]);
      if (still()) return;
      e.classList.add('going');
      this.moving++;
      const hops = path.length - 1;
      void e.animate(path.map((s) => { const [c, r] = this.spot(s); return { translate: `${c * 100}% ${r * 100}%`, easing: 'ease-in-out' }; }), { duration: 200 + hops * 130 }).finished.catch(() => {}).then(() => { this.moving--; e.classList.remove('going'); });
    };
    if (move) {
      for (const t of move.takes) {
        const e = this.pieces.get(t);
        if (!e) continue;
        this.pieces.delete(t);
        if (still()) e.remove(); else void e.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, scale: 0.6 }], { duration: 380, fill: 'forwards' }).finished.catch(() => {}).then(() => e.remove());
      }
      glide(move.path);
      if (move.also) glide(move.also);
    }
    // whatever does not match by now is put right: a new game, a move taken back, a pawn that became a queen
    for (const [s, e] of this.pieces) if (!b[s]) { e.remove(); this.pieces.delete(s); }
    for (let s = 0; s < 64; s++) {
      if (!b[s]) continue;
      let e = this.pieces.get(s);
      if (!e) { e = el('div', 'piece'); this.pieces.set(s, e); this.grid.append(e); this.put(e, s); }
      if (e.dataset.x !== String(b[s])) { e.dataset.x = String(b[s]); e.innerHTML = drawPiece(v.game, b[s]); }
    }
  }

  /** Moves that begin with what has been clicked so far. */
  private fits() { return this.v!.moves.filter((m) => this.way.every((s, i) => m.path[i] === s)); }

  private touch(s: number) {
    const v = this.v;
    if (!v || !v.moves.length || v.over) return;
    this.sure = false;
    if (this.way.length) {
      const fits = this.fits();
      const next = fits.filter((m) => m.path[this.way.length] === s);
      const ends = fits.filter((m) => m.path[m.path.length - 1] === s);
      const pick = next.length ? next : ends.length === 1 ? ends : [];
      if (pick.length) {
        const whole = pick.filter((m) => m.path[m.path.length - 1] === s && (!next.length || m.path.length === this.way.length + 1));
        if (whole.length > 1 && whole[0].up) { this.crown(whole); return; }
        if (whole.length) { this.commit(whole[0]); return; }
        this.way.push(s);
        // a line that can only go one way from here is played to its end
        const left = this.fits();
        if (left.length === 1) { this.commit(left[0]); return; }
        this.trim();
        return;
      }
    }
    // in the middle of a jump another piece cannot be picked up, but the jump can be let go of
    this.way = s !== this.way[0] && v.moves.some((m) => m.path[0] === s) ? [s] : [];
    this.trim();
  }
  private commit(m: Move) { this.way = []; this.v!.play(m); }

  /** What should the pawn become? */
  private crown(list: Move[]) {
    const ask = el('div', 'crowning');
    ask.append(el('p', '', 'ဘာအဖြစ် ပြောင်းမလဲ · Promote to'));
    for (const m of list) {
      const n = nameOf('chess', m.up!);
      const b = button(n, () => { ask.remove(); this.commit(m); });
      b.insertAdjacentHTML('afterbegin', drawPiece('chess', m.up! * this.v!.me));
      ask.append(b);
    }
    this.grid.append(ask);
  }

  /** The marks on the squares, and everything round the board. */
  private trim() {
    const v = this.v!;
    this.grid.querySelector('.crowning')?.remove();
    const fits = this.way.length ? this.fits() : [];
    const from = new Set(v.moves.map((m) => m.path[0]));
    const to = new Set(fits.map((m) => m.path[this.way.length]));
    for (const e of this.grid.querySelectorAll<HTMLElement>('button[data-s]')) {
      const s = Number(e.dataset.s);
      const on = (c: string, is: boolean) => e.classList.toggle(c, is);
      on('last', !!v.last && v.last.path.includes(s));
      on('way', this.way.includes(s));
      on('to', to.has(s));
      on('hit', to.has(s) && !!v.state.b[s]);
      // where taking is a must, show which pieces have to
      on('can', from.has(s) && v.game === 'checkers' && v.moves.every((m) => m.takes.length) && !this.way.length);
      on('check', s === v.check);
      on('cursor', this.keyed && s === this.cursor);
      const x = v.state.b[s];
      e.setAttribute('aria-label', `${'abcdefgh'[s & 7]}${8 - (s >> 3)}${x ? `, ${x > 0 ? 'white' : 'black'} ${nameOf(v.game, x)[1]}` : ''}`);
    }
    const strip = (side: Side) => {
      const t = el('div', 'taken');
      for (const x of v.taken.filter((x) => Math.sign(x) === -side).sort((a, b) => Math.abs(b) - Math.abs(a))) t.insertAdjacentHTML('beforeend', drawPiece(v.game, x));
      return t;
    };
    const foe = el('div', 'foe');
    const who = el('div', 'who');
    who.append(el('b', '', `${v.foe.name[0]} · ${v.foe.name[1]}`), strip(-v.me as Side));
    const says = el('p', 'paper');
    if (v.says) says.append(`“${v.says[0]}”`, el('small', '', `“${v.says[1]}”`)); else says.append('…');
    foe.append(who, says);
    this.box.querySelector('.foe')!.replaceWith(foe);
    const mine = el('div', 'mine');
    const status = el('p', 'status', v.status[0]);
    status.setAttribute('role', 'status');
    status.append(el('small', '', v.status[1]));
    mine.append(status, strip(v.me));
    const foot = this.box.querySelector('footer')!;
    this.box.classList.toggle('over', !!v.over);
    if (v.over) {
      const end = el('div', `end ${v.over.tone}`);
      end.append(el('b', '', `${v.over.title[0]} · ${v.over.title[1]}`), el('span', '', v.over.text[0]), el('small', '', v.over.text[1]));
      foot.replaceChildren(end, button(['ထပ်ကစားမယ်', 'Play again'], v.again, 'pay'), button(['တခြားသူ၊ တခြားဂိမ်း', 'Change game'], v.change));
    } else {
      const undo = button(['ပြန်ရွှေ့မယ်', 'Take back'], v.undo);
      undo.disabled = !v.canUndo;
      undo.title = 'ပြန်ရွှေ့ရင် ဆုငွေ မရဘူး · No prize once a move is taken back';
      foot.replaceChildren(mine, undo, button(this.sure ? ['သေချာတယ်၊ အရှုံးပေးမယ်', 'Yes, I give up'] : ['အရှုံးပေးမယ်', 'Give up'], () => { if (this.sure) v.resign(); else { this.sure = true; this.trim(); } }, this.sure ? 'sure' : ''));
    }
  }

  /** The keyboard: arrows and Enter on the board; Esc lets go of a piece, then leaves. */
  key(code: string) {
    if (!this.isOpen) return false;
    const v = this.v;
    const asking = this.grid.querySelector('.crowning');
    if (code === 'Escape') {
      if (v && (this.way.length || asking)) { this.way = []; this.trim(); } else this.close();
      return true;
    }
    const press = code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
    // a button reached with Tab is pressed as anywhere else
    const at = document.activeElement;
    if (press && at instanceof HTMLButtonElement && this.box.contains(at)) { at.click(); return true; }
    if (!v) { if (press) this.go(); return true; }
    if (v.over) { if (press) v.again(); return true; }
    const go = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[code];
    if (go) {
      const step = go * v.me;
      const to = this.cursor + step;
      if (to >= 0 && to < 64 && (Math.abs(go) === 8 || to >> 3 === this.cursor >> 3)) this.cursor = to;
      this.keyed = true;
      if (!asking) this.trim();
    } else if (press && !asking) { this.keyed = true; this.touch(this.cursor); }
    return true;
  }
}
