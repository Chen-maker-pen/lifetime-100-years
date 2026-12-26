import type { T2 } from '../living/missions';
import { FALLS } from './rules';
import './curse.css';

// What the cursed village puts on the screen: the five lamps that are the
// player's chances, breath, the fight for one's life, and the two pages that
// end the mission, lost or won.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};

export function createHud(on: { strike(): void; drink(): void; press(): void }) {
  const veil = el('div', 'curse-veil');
  const box = el('div', 'curse-hud');
  const lamps = el('div', 'lamps');
  lamps.append(...Array.from({ length: FALLS }, () => el('i')));
  const breath = el('div', 'breath');
  const bar = el('i');
  breath.append(bar);
  const row = el('div', 'acts');
  const button = (key: string, my: string, en: string, go: () => void) => {
    const b = el('button');
    b.type = 'button';
    b.append(el('kbd', '', key), el('span', '', my), el('small', '', en));
    b.addEventListener('click', () => { b.blur(); go(); });
    row.append(b);
    return b;
  };
  const strike = button('Space', 'ရိုက်', 'Strike', on.strike);
  const drink = button('C', 'ထန်းရည်', 'Toddy', on.drink);
  box.append(lamps, breath, row);

  const fight = el('div', 'curse-fight');
  fight.hidden = true;
  const push = el('div', 'push');
  const pushBar = el('i');
  push.append(pushBar);
  fight.append(el('b', '', 'တွန်းထုတ်! · Push it off!'), push, el('span', '', 'E / Space ကို မြန်မြန် ဆက်တိုက်နှိပ် · Tap E or Space, or the screen, as fast as you can'));
  fight.addEventListener('pointerdown', (e) => { e.stopPropagation(); on.press(); });

  const work = el('div', 'curse-work');
  work.hidden = true;
  const workBar = el('i');
  const workName = el('span');
  work.append(workName, workBar);

  const page = el('section', 'curse-page');
  page.hidden = true;
  document.body.append(veil, box, fight, work, page);

  const text = (n: Node, v: string) => { if (n.textContent !== v) n.textContent = v; };
  const width = (n: HTMLElement, k: number) => { n.style.transform = `scaleX(${k.toFixed(3)})`; };

  return {
    get paged() { return !page.hidden; },
    show(o: { falls: number; breath: number; spent: boolean; night: boolean; toddy: number; hidden: number; fear: number; over: boolean }) {
      box.hidden = o.over;
      lamps.title = `${FALLS - o.falls} / ${FALLS}`;
      [...lamps.children].forEach((c, i) => c.classList.toggle('out', i >= FALLS - o.falls));
      breath.hidden = row.hidden = !o.night;
      width(bar, o.breath);
      breath.classList.toggle('spent', o.spent);
      strike.disabled = o.spent;
      drink.disabled = !o.toddy || o.hidden > 0;
      text(drink.lastChild!, o.hidden > 0 ? `${Math.ceil(o.hidden)} s` : `Toddy ×${o.toddy}`);
      veil.style.opacity = (o.night ? 0.35 + o.fear * 0.65 : 0).toFixed(2);
      veil.classList.toggle('drunk', o.hidden > 0);
    },
    fight(v: number | null) { fight.hidden = v === null; if (v !== null) width(pushBar, v); },
    work(v: number | null, name = '') { work.hidden = v === null; if (v !== null) { width(workBar, v); text(workName, name); } },
    page(kind: 'lost' | 'won', title: T2, body: T2, facts: string, buttons: [T2, () => void][]) {
      page.className = `curse-page ${kind}`;
      const acts = el('div', 'acts');
      for (const [t, go] of buttons) {
        const b = el('button');
        b.type = 'button';
        b.append(el('span', '', t[0]), el('small', '', t[1]));
        b.addEventListener('click', () => { page.hidden = true; go(); });
        acts.append(b);
      }
      page.replaceChildren(el('h2', '', title[0]), el('h3', '', title[1]), el('p', '', body[0]), el('p', 'en', body[1]), el('p', 'facts', facts), acts);
      page.hidden = false;
      acts.querySelector('button')?.focus();
    },
  };
}
export type Hud = ReturnType<typeof createHud>;
