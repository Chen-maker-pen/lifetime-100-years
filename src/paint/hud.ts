import type { T2 } from '../living/missions';
import { TEAMS, type TeamId } from './arena';
import type { GunKind } from './gear';
import { LEVELS } from './levels';
import '../race/race.css';
import './paint.css';

// What a paint match puts on the screen: who is left, the clock, the sights,
// the scope, who painted whom, and the page at the end.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};
export interface Row { name: T2; team: TeamId; got: number; out: boolean; you: boolean }
export const MY = (n: number) => String(n).replace(/\d/g, (d) => '၀၁၂၃၄၅၆၇၈၉'[Number(d)]);

export function createPaintHud(on: { quit(): void; next(): void; faster(): void; chart(): void }) {
  const box = el('div', 'paint-hud');
  box.hidden = true;
  const top = el('div', 'score');
  const side = (t: TeamId) => { const d = el('div', `team ${t}`), n = el('b'), pips = el('span', 'pips'); d.style.setProperty('--team', TEAMS[t].color); d.append(n, el('small', '', TEAMS[t].name[0]), pips); return { d, n, pips }; };
  const blue = side('blue'), gold = side('gold'), clock = el('div', 'time'), count = el('b'), step = el('small');
  clock.append(count, step);
  top.append(blue.d, clock, gold.d);
  const feed = el('ol', 'feed');
  const gun = el('div', 'gun'), rounds = el('b'), kind = el('span'), help = el('small');
  gun.append(kind, rounds, help);
  const cross = el('div', 'cross');
  cross.append(el('i'), el('i'), el('i'), el('i'), el('u'));
  const scope = el('div', 'scope'), zoom = el('span');
  scope.append(el('i', 'h'), el('i', 'v'), zoom);
  scope.hidden = true;
  const state = el('div', 'state'), stateMy = el('b'), stateEn = el('small');
  state.append(stateMy, stateEn);
  const bag = el('div', 'bag'), bombs = el('span'), armour = el('span', 'armour', '🛡');
  bag.append(armour, bombs);
  const edge = el('div', 'edge');
  edge.hidden = true;
  const mess = el('canvas', 'mess');
  mess.hidden = true;
  const acts = el('div', 'race-acts');
  const press = (key: string, my: string, en: string, go: () => void) => {
    const b = el('button');
    b.type = 'button';
    b.append(el('kbd', '', key), el('span', '', my), el('small', '', en));
    b.addEventListener('click', () => { b.blur(); go(); });
    return b;
  };
  const watch = [press('Space', 'နောက်တစ်ယောက်', 'Next player', on.next), press('Enter', 'မြန်မြန်ကြည့်', 'Speed up', on.faster)];
  acts.append(...watch, press('M', 'မြေပုံ', 'Map', on.chart), press('Esc', 'ပွဲကထွက်', 'Leave the match', on.quit));
  box.append(top, feed, gun, cross, scope, state, bag, edge, mess, acts);
  const shout = el('div', 'race-shout'), face = el('i'), who = el('b'), my = el('p'), en = el('small'), words = el('div');
  words.append(who, my, en);
  shout.append(face, words);
  shout.hidden = true;
  const big = el('div', 'race-big');
  const note = el('div', 'race-note');
  note.hidden = true;
  const page = el('section', 'race-page paint-page');
  page.hidden = true;
  document.body.append(box, shout, big, note, page);

  const text = (n: Node, v: string) => { if (n.textContent !== v) n.textContent = v; };
  const again = (n: HTMLElement) => { n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); };
  let picks: (() => void)[] = [];
  let shoutFor = 0, pips = '';

  return {
    playing(v: boolean) { document.body.classList.toggle('painting', v); box.hidden = !v; if (!v) { note.hidden = shout.hidden = mess.hidden = edge.hidden = scope.hidden = true; feed.replaceChildren(); pips = ''; } },
    show(o: { title?: T2; left: Record<TeamId, number>; size: Record<TeamId, number>; level: number; time: number; extra: boolean; watching: boolean }) {
      const key = `${o.left.blue}/${o.left.gold}/${o.level}/${o.size.blue}/${o.size.gold}`;
      text(step, o.title ? o.title[0] : `အဆင့် ${MY(o.level)} · Level ${o.level}`);
      if (key !== pips) {
        pips = key;
        for (const [t, s] of [['blue', blue], ['gold', gold]] as const) { text(s.n, String(o.left[t])); s.pips.replaceChildren(...Array.from({ length: o.size[t] }, (_, i) => el('i', i < o.left[t] ? '' : 'out'))); again(s.n); }
      }
      const t = Math.max(0, Math.ceil(o.time));
      text(count, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
      clock.classList.toggle('late', o.time < 30 || o.extra);
      for (const b of watch) b.hidden = !o.watching;
      gun.hidden = bag.hidden = o.watching;
      if (o.watching) state.hidden = true;
      cross.hidden = o.watching || !scope.hidden;
    },
    gun(o: { kind: GunKind; rounds: number; load: number; loading: boolean; other: boolean; spread: number; marked: boolean }) {
      cross.classList.toggle('marked', o.marked);
      text(kind, o.kind === 'sniper' ? 'စနိုက်ပါ · Sniper' : 'မှင်သေနတ် · Marker');
      text(rounds, o.loading ? '…' : `${o.rounds}/${o.load}`);
      gun.classList.toggle('low', !o.loading && o.rounds <= o.load * 0.2);
      text(help, o.loading ? 'မှင်လုံးဖြည့်နေတယ် · Reloading' : `R ဖြည့် · Reload${o.other ? ' · 1 / 2 ပြောင်း' : ''}`);
      cross.style.setProperty('--gap', `${o.spread.toFixed(1)}px`);
    },
    /** Magnification, or null with the eye off the glass. */
    scope(x: number | null) { scope.hidden = x === null; if (x !== null) text(zoom, `${x}×`); },
    hit() { again(cross); },
    /** Seen or not, or what there is to do about it. */
    state(kind: 'hidden' | 'seen' | 'near' | 'up' | 'down' | 'zip' | null) {
      state.hidden = !kind;
      if (!kind) return;
      state.className = `state ${kind}`;
      const [my, en] = { hidden: ['✓ ပုန်းနေတယ် — click နှိပ်ရင် ထပစ်မယ်', 'Hidden. Click to lean out and shoot, walk to leave'], seen: ['👁 သူတို့ မြင်နေရတယ်!', 'They can see you!'], up: ['E အမိုးပေါ် တက်မယ် ⬆', 'Press E to climb to the roof'], down: ['E အောက်ဆင်းမယ် ⬇', 'Press E to go down'], zip: ['E ကြိုးစီးမယ်! ⚡', 'Press E to ride the zip line'], near: ['X ဒီမှာ ကပ်ပုန်းမယ်', 'Press X to take cover here'] }[kind];
      text(stateMy, my); text(stateEn, en);
    },
    bag(n: number, shield: boolean) { text(bombs, `🎈 ${n} · G မှင်ဗုံးပစ် · Bomb`); bombs.classList.toggle('none', !n); armour.hidden = !shield; },
    feed(by: { name: string; team: TeamId } | null, whom: { name: string; team: TeamId }, how: string) {
      const li = el('li');
      const tag = (o: { name: string; team: TeamId }) => { const s = el('b', '', o.name); s.style.color = TEAMS[o.team].color; return s; };
      if (by) li.append(tag(by));
      li.append(el('i', '', how), tag(whom));
      feed.append(li);
      while (feed.children.length > 5) feed.firstChild!.remove();
      setTimeout(() => li.remove(), 9000);
    },
    /** Outside the ropes: seconds left to get back in. */
    edge(left: number | null) { edge.hidden = left === null; if (left !== null) text(edge, `နယ်မြေထဲ ပြန်ဝင်ပါ! ${Math.ceil(left)} · Get back inside the ropes!`); },
    /** The player's own goggles, painted. */
    mess(color: string | null) {
      mess.hidden = !color;
      if (!color) return;
      mess.width = 640; mess.height = 360;
      const c = mess.getContext('2d')!;
      c.fillStyle = color;
      const blot = (x: number, y: number, r: number) => {
        // a round middle, and arms that end in drops
        c.beginPath(); c.arc(x, y, r * 0.78, 0, 7); c.fill();
        for (let i = 0; i < 13; i++) {
          const a = (i + Math.random() * 0.7) / 13 * Math.PI * 2, k = r * (0.85 + Math.random() * 0.75), w = r * (0.1 + Math.random() * 0.16), cx = Math.cos(a), cy = Math.sin(a);
          c.beginPath(); c.moveTo(x - cy * w * 2 + cx * r * 0.5, y + cx * w * 2 + cy * r * 0.5); c.lineTo(x + cx * k - cy * w * 0.5, y + cy * k + cx * w * 0.5); c.lineTo(x + cx * k + cy * w * 0.5, y + cy * k - cx * w * 0.5); c.lineTo(x + cy * w * 2 + cx * r * 0.5, y - cx * w * 2 + cy * r * 0.5); c.fill();
          c.beginPath(); c.arc(x + cx * k, y + cy * k, w, 0, 7); c.fill();
        }
      };
      blot(330, 150, 95);
      for (let i = 0; i < 9; i++) blot(Math.random() * 640, Math.random() * 300, 8 + Math.random() * 34);
      for (let i = 0; i < 12; i++) { const x = 250 + Math.random() * 170, w = 4 + Math.random() * 8, h = 70 + Math.random() * 150; c.beginPath(); c.roundRect(x, 170, w, h, w / 2); c.fill(); c.beginPath(); c.arc(x + w / 2, 170 + h, w * 0.8, 0, 7); c.fill(); }
      again(mess);
    },
    shout(name: T2, color: string, line: T2) {
      face.style.background = color;
      face.textContent = name[1].replace(/^(Ko|Ma) /, '')[0];
      who.textContent = name.join(' · ');
      my.textContent = line[0];
      en.textContent = line[1];
      shout.hidden = false;
      shoutFor = 2.6;
      again(shout);
    },
    big(b: string, small = '', cls = '') { big.replaceChildren(el('b', '', b), el('span', '', small)); big.className = `race-big ${cls}`; again(big); },
    note(t: T2 | null, calm = true) { note.hidden = !t; note.classList.toggle('calm', calm); if (t && note.textContent !== t.join('')) note.replaceChildren(el('span', '', t[0]), el('small', '', t[1])); },
    update(dt: number) { if (shoutFor > 0 && (shoutFor -= dt) <= 0) shout.hidden = true; },
    get paged() { return !page.hidden; },
    pick(i: number) { picks[i]?.(); },
    close() { page.hidden = true; picks = []; },
    /** All ten, to choose from. */
    levels(o: { at: number; beaten: number[]; go(n: number): void }) {
      const shut = () => { page.hidden = true; picks = []; };
      picks = LEVELS.map((l) => () => { shut(); o.go(l.n); });
      const grid = el('div', 'levels');
      for (const l of LEVELS) {
        const b = el('button', `${o.beaten.includes(l.n) ? 'won' : ''} ${l.n === o.at ? 'next' : ''}`);
        b.type = 'button';
        b.style.setProperty('--heat', `hsl(${140 - (l.n - 1) * 15} 60% 52%)`);
        b.append(el('b', '', MY(l.n)), el('span', '', l.name[0]), el('small', '', l.name[1]), el('em', '', `${MY(l.blue)} ယောက် – ${MY(l.gold)} ယောက်`), el('small', '', `${l.prize.toLocaleString('en-US')} Ks`));
        b.addEventListener('click', () => picks[l.n - 1]?.());
        grid.append(b);
      }
      const row = el('div', 'acts');
      row.append(press('Esc', 'ခဏနေဦး', 'Not just yet', shut));
      page.className = 'race-page paint-page';
      page.replaceChildren(el('h2', '', 'အဆင့် ရွေးပါ'), el('h3', '', 'Choose a level'), el('p', '', 'နံပါတ်ကြီးလေ တစ်ဖက်က လူများပြီး ပိုတော်လေ။ ✓ က အောင်ပြီးသား။'), el('p', 'en', 'The higher the number, the more of them there are and the better they shoot. ✓ is already won.'), grid, row);
      page.hidden = false;
    },
    page(o: { won: boolean; title: T2; sub: T2; rows: Row[]; facts: string[]; buttons: [T2, () => void][] }) {
      picks = o.buttons.map(([, go]) => () => { page.hidden = true; picks = []; go(); });
      const teams = el('div', 'teams');
      for (const t of ['blue', 'gold'] as const) {
        const col = el('ol', 'rows');
        col.style.setProperty('--team', TEAMS[t].color);
        col.append(el('h4', '', TEAMS[t].name.join(' · ')), ...o.rows.filter((r) => r.team === t).sort((a, b) => b.got - a.got).map((r) => { const li = el('li', `${r.you ? 'me' : ''} ${r.out ? 'gone' : ''}`); li.append(el('i'), el('span', 'who', r.name.join(' · ')), el('b', '', r.got ? `💥 ${r.got}` : '')); return li; }));
        teams.append(col);
      }
      const row = el('div', 'acts');
      row.append(...o.buttons.map(([t], i) => press(String(i + 1), t[0], t[1], () => picks[i]())));
      page.className = `race-page paint-page ${o.won ? 'good' : ''}`;
      page.replaceChildren(el('h2', '', o.title[0]), el('h3', '', o.title[1]), el('p', '', o.sub[0]), el('p', 'en', o.sub[1]), teams, ...o.facts.map((f) => el('p', 'facts', f)), row);
      page.hidden = false;
    },
  };
}
export type PaintHud = ReturnType<typeof createPaintHud>;
