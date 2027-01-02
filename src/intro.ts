import { boot } from './boot';

// The short film in front of the game. It plays while the game loads, so it
// fills the wait and does not add to it, and it can be left at any moment.
// A new player sees it once; after that there is a button for it.

// a new name whenever the film is made anew, so that everyone sees it once
const SEEN = 'lifetime.v1.intro.2';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const seen = () => { try { return !!localStorage.getItem(SEEN); } catch { return true; } };
const remember = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* it will play again next time */ } };

/** Whether the film can come down the line beside the game without holding it up. */
function roomy() {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !c?.saveData && (!c?.effectiveType || c.effectiveType === '4g');
}

let playing = false;

/** `settled` is called once it is seen to run, or has been given up. */
function show(asked: boolean, settled = () => {}) {
  const box = document.querySelector<HTMLElement>('#boot');
  if (!box || playing || boot.over) { settled(); return; }
  playing = true;
  const film = el('div', 'film'), video = el('video', '');
  const skip = el('button', 'skip'), sound = el('button', 'sound'), state = el('p', 'state');
  skip.type = sound.type = 'button';
  video.playsInline = true;
  video.disableRemotePlayback = true;
  // the sharper of the two is also the smaller, where the browser knows how to read it
  for (const [file, type] of [['intro-hd.mp4', 'video/mp4; codecs="av01.0.08M.08, mp4a.40.2"'], ['intro.mp4', 'video/mp4']]) {
    const s = document.createElement('source');
    s.src = `${import.meta.env.BASE_URL}opening/${file}`;
    s.type = type;
    // only the last one says that there is nothing to play
    if (type === 'video/mp4') s.addEventListener('error', () => end());
    video.append(s);
  }
  film.append(video, state, sound, skip);
  box.append(film);

  let begun = false;
  const label = () => {
    sound.textContent = video.muted ? '🔇 အသံဖွင့်မယ် · Sound on' : '🔊 အသံပိတ်မယ် · Sound off';
    skip.textContent = boot.ready ? '▶ ကစားမယ် · Play' : 'ကျော်မယ် · Skip';
    skip.classList.toggle('go', boot.ready);
    state.textContent = boot.ready ? '' : 'ဂိမ်းကို နောက်ကွယ်မှာ ဖွင့်နေတယ် · The game is loading behind this';
  };
  function end() {
    if (!playing) return;
    playing = false;
    clearTimeout(late);
    removeEventListener('keydown', key, true);
    video.pause();
    video.replaceChildren();
    video.load();
    film.remove();
    boot.release();
    settled();
  }
  function key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || !['Escape', 'Space', 'Enter'].includes(e.code)) return;
    // a button that has the focus answers for itself
    if (e.code !== 'Escape' && e.target === sound) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) end();
  }
  // the game does not wait for a film that has not begun, and a fault has to be seen
  boot.hold(() => { if (boot.failed || (!begun && !asked)) end(); else label(); });
  label();
  skip.addEventListener('click', end);
  sound.addEventListener('click', () => { video.muted = !video.muted; label(); });
  addEventListener('keydown', key, true);
  video.addEventListener('ended', end);
  video.addEventListener('error', end);
  video.addEventListener('playing', () => { begun = true; film.classList.add('on'); clearTimeout(late); remember(); requestAnimationFrame(() => requestAnimationFrame(settled)); }, { once: true });
  // a film that has not begun by now is not worth waiting for
  const late = setTimeout(end, asked ? 20000 : 9000);
  // with its sound where the browser allows that, and else without
  video.play().catch((e: unknown) => {
    if (!playing || (e as Error).name !== 'NotAllowedError') return;
    video.muted = true;
    label();
    video.play().catch(end);
  });
}

/**
 * Shows it to a new player. Setting up the world keeps the page too busy to
 * begin a film, though not to go on with one, so the game's code is brought in
 * once this is done: when the film runs, or after START at the latest.
 */
const START = 1500;
export function intro(): Promise<void> {
  document.querySelector<HTMLButtonElement>('#boot .trailer')?.addEventListener('click', () => show(true));
  if (seen() || !roomy() || new URLSearchParams(location.search).has('dev')) return Promise.resolve();
  return new Promise((done) => { setTimeout(done, START); show(false, done); });
}
