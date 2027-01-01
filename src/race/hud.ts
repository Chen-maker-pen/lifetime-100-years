import type { T2 } from '../living/missions';
import { FRIENDS } from './friends';
import './race.css';

// What a race puts on the screen: the order, the clock, the next bend, whoever
// is shouting, and the page at the end.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};
export const lapTime = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
/** Whoever is in the race: a name and a colour. */
export interface Racer { name: T2; color: string; }

export interface Standing { id: string; name: T2; gap: string; hot?: boolean; }
export interface ResultRow { id: string; name: T2; time: string; /** How that time came about. */ how?: string; }
/** Something that has to be done on the way: still to do, done, or paid for. */
export interface Duty { text: string; state: 'due' | 'done' | 'fined'; }

/** `reset` is left out where nobody can lose the road. */
export function createRaceHud(on: { reset?(): void; quit(): void; home(): void }, people: Record<string, Racer> = FRIENDS, homeward: T2 = ['ဂိုဒေါင်ပြန်', 'Back to the garage']) {
  const colour = (id: string) => (id === 'you' ? '#ffd27a' : people[id].color);
  const box = el('div', 'race-hud');
  box.hidden = true;
  const left = el('div', 'order');
  const place = el('b', 'rank');
  const list = el('ol');
  left.append(place, list);
  const top = el('div', 'clock');
  const time = el('b');
  const way = el('div', 'way');
  const bar = el('i');
  way.append(bar);
  const best = el('small');
  const duty = el('div', 'duty');
  top.append(time, way, best, duty);
  const bend = el('div', 'bend');
  const arrow = el('b'), far = el('span');
  bend.append(arrow, far);
  const buttons = el('div', 'race-acts');
  const press = (key: string, my: string, en: string, go: () => void) => {
    const b = el('button');
    b.type = 'button';
    b.append(el('kbd', '', key), el('span', '', my), el('small', '', en));
    b.addEventListener('click', () => { b.blur(); go(); });
    return b;
  };
  if (on.reset) buttons.append(press('R', 'လမ်းပေါ်ပြန်တင်', 'Back on the road', on.reset));
  buttons.append(press('Esc', 'ပွဲရပ်', 'Give up', on.quit));
  box.append(left, top, bend, buttons);

  const shout = el('div', 'race-shout');
  shout.hidden = true;
  const face = el('i'), who = el('b'), my = el('p'), en = el('small');
  const words = el('div');
  words.append(who, my, en);
  shout.append(face, words);
  const big = el('div', 'race-big');
  const note = el('div', 'race-note');
  note.hidden = true;
  const page = el('section', 'race-page');
  page.hidden = true;
  const home = press('G', homeward[0], homeward[1], on.home);
  home.className = 'race-home';
  home.hidden = true;
  document.body.append(box, shout, big, note, page, home);

  const text = (n: Node, v: string) => { if (n.textContent !== v) n.textContent = v; };
  const again = (n: HTMLElement) => { n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); };
  let orderKey = '';
  let picks: (() => void)[] = [];

  return {
    /** Clears the everyday HUD away for the length of a race. */
    racing(on: boolean) { document.body.classList.toggle('racing', on); if (!on) box.hidden = bend.hidden = note.hidden = true; },
    show(o: { place: number; of: number; order: Standing[]; time: number; way: number; best: number | null; lap: string | null; duty?: Duty | null }) {
      box.hidden = false;
      text(place, `${o.place}/${o.of}`);
      text(time, lapTime(o.time));
      bar.style.transform = `scaleX(${Math.max(0, Math.min(1, o.way)).toFixed(3)})`;
      text(best, [o.lap, o.best && `စံချိန် · Best ${lapTime(o.best)}`].filter(Boolean).join(' · '));
      duty.hidden = !o.duty;
      if (o.duty) { duty.dataset.state = o.duty.state; text(duty, o.duty.text); }
      const key = JSON.stringify(o.order);
      if (key === orderKey) return;
      orderKey = key;
      list.replaceChildren(...o.order.map((r, i) => {
        const li = el('li', r.id === 'you' ? 'me' : '');
        const dot = el('i');
        dot.style.background = colour(r.id);
        li.append(el('span', 'n', String(i + 1)), dot, el('span', 'who', `${r.name[0]}${r.hot ? ' 🔥' : ''}`), el('small', '', r.gap));
        return li;
      }));
    },
    bend(o: { left: boolean; sharp: boolean; in: number } | null) {
      bend.hidden = !o;
      if (!o) return;
      bend.classList.toggle('sharp', o.sharp);
      text(arrow, o.left ? '↰' : '↱');
      text(far, `${o.sharp ? 'ချိုးကြီး' : o.left ? 'ဘယ်ကွေ့' : 'ညာကွေ့'} · ${o.sharp ? 'Sharp' : ''} ${o.left ? 'left' : 'right'} · ${Math.round(o.in / 5) * 5} m`.replace(/ {2}/g, ' '));
    },
    /** Someone's face and what they are shouting; null when they have finished. */
    shout(id: string | null, line?: T2) {
      shout.hidden = !id;
      if (!id || !line) return;
      const f = people[id];
      face.style.background = f.color;
      face.textContent = f.name[1][0];
      who.textContent = f.name.join(' · ');
      who.style.color = `color-mix(in srgb, ${f.color} 45%, white)`;
      my.textContent = line[0];
      en.textContent = line[1];
      again(shout);
    },
    /** 3, 2, 1, and other things worth the middle of the screen. */
    big(my: string, en = '', cls = '') {
      big.replaceChildren(el('b', '', my), el('span', '', en));
      big.className = `race-big ${cls}`;
      again(big);
    },
    note(t: T2 | null, calm = false) {
      note.hidden = !t;
      note.classList.toggle('calm', calm);
      if (t) { const s = `${t[0]} · ${t[1]}`; text(note, s); }
    },
    set away(v: boolean) { home.hidden = !v; },
    get paged() { return !page.hidden; },
    close() { page.hidden = true; picks = []; },
    pick(i: number) { picks[i]?.(); },
    page(o: { good: boolean; title: T2; sub: T2; rows: ResultRow[]; facts: string[]; buttons: [T2, () => void][] }) {
      picks = o.buttons.map(([, go]) => () => { page.hidden = true; picks = []; go(); });
      const table = el('ol', 'rows');
      table.append(...o.rows.map((r, i) => {
        const li = el('li', r.id === 'you' ? 'me' : '');
        const dot = el('i');
        dot.style.background = colour(r.id);
        li.append(el('span', 'n', String(i + 1)), dot, el('span', 'who', `${r.name[0]} · ${r.name[1]}`), el('b', '', r.time));
        if (r.how) li.append(el('small', 'how', r.how));
        return li;
      }));
      const acts = el('div', 'acts');
      acts.append(...o.buttons.map(([t], i) => press(String(i + 1), t[0], t[1], () => picks[i]())));
      page.className = `race-page ${o.good ? 'good' : ''}`;
      page.replaceChildren(el('h2', '', o.title[0]), el('h3', '', o.title[1]), el('p', '', o.sub[0]), el('p', 'en', o.sub[1]), table, ...o.facts.map((f) => el('p', 'facts', f)), acts);
      page.hidden = false;
      // the page has the last word on who came where
      box.hidden = true;
    },
  };
}
export type RaceHud = ReturnType<typeof createRaceHud>;
