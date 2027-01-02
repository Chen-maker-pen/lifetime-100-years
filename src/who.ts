import { pickPlayer, playerNow, playerPicked, PLAYERS } from './thazin/looks';
import { PLAYER_MODELS, type PlayerModel } from './thazin/people';
import './who.css';

// Who do you want to be? Asked once, before the game is loaded, so that the
// world is built round the right person; and again whenever the menu is asked for it.

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

function ask(now: PlayerModel | null): Promise<PlayerModel | null> {
  return new Promise((done) => {
    const box = el('section', 'who-page');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'who-title');
    const title = el('h2', '', 'ဘယ်သူ ဖြစ်ချင်လဲ');
    title.id = 'who-title';
    const row = el('div', 'row');
    const end = (id: PlayerModel | null) => { removeEventListener('keydown', key, true); box.remove(); done(id); };
    const cards = PLAYER_MODELS.map((id, i) => {
      const b = el('button', 'card'), p = PLAYERS[id], pic = el('img', '');
      b.type = 'button';
      pic.src = `${import.meta.env.BASE_URL}players/${id}.webp`;
      pic.alt = '';
      b.append(pic, el('b', '', p.my), el('small', '', p.en), el('kbd', '', String(i + 1)));
      if (id === now) b.append(el('i', '', 'အခု · Now'));
      b.addEventListener('click', () => end(id));
      return b;
    });
    row.append(...cards);
    box.append(title, el('p', 'en', 'Who do you want to be?'), row, el('p', 'later', 'နောက်မှ မီနူးထဲမှာ ပြောင်းလို့ရတယ် · You can change this later in the menu'));
    if (now) {
      const x = el('button', 'x', 'ပိတ် · Close');
      x.type = 'button';
      x.addEventListener('click', () => end(null));
      box.append(x);
    }
    function key(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopPropagation();
      const n = Number(e.code.replace(/^(Digit|Numpad)/, '')) - 1;
      const step = e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : 0;
      if (PLAYER_MODELS[n]) { e.preventDefault(); end(PLAYER_MODELS[n]); } else if (step) {
        e.preventDefault();
        const at = cards.indexOf(document.activeElement as HTMLButtonElement);
        cards[at < 0 ? 0 : (at + step + cards.length) % cards.length].focus();
      } else if (e.code === 'Escape' && now) end(null);
    }
    addEventListener('keydown', key, true);
    document.body.append(box);
    cards[Math.max(0, PLAYER_MODELS.indexOf(now ?? 'boy'))].focus({ preventScroll: true });
  });
}

/** Before the game: asks only somebody who has not been asked. */
export async function choosePlayer() {
  if (playerPicked()) return;
  const id = await ask(null);
  if (id) pickPlayer(id);
}

/** From the menu. Somebody else means the world is built again, from where it was left; `save` writes that down first. */
export async function changePlayer(save: () => void) {
  const was = playerNow(), id = await ask(was);
  if (!id || id === was) return;
  save();
  pickPlayer(id);
  const url = new URL(location.href);
  url.searchParams.delete('player');
  if (url.href === location.href) location.reload(); else location.href = url.href;
}
