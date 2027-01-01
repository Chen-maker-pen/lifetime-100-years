// The menu (Esc, or the button at the top left): everything that is not needed
// while walking about, so that the screen can be left to the world.

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

export interface MenuHost {
  /** Before it covers the screen. */
  onOpen(): void;
  /** What there is to do now, and how the player stands. */
  now(): { my: string; en: string; years: string; kyat: string; clock: string };
}

/** The keys the buttons stand for work in here as well. */
const KEYS: Record<string, string> = { KeyN: '#mood', KeyK: '#sleep', Slash: '#guide' };

export class GameMenu {
  private box = $('#menu');
  private nowBox = $('#menu .now');
  private settings = $('#menu .settings');
  private settingsButton = $('#menu [data-go=settings]');
  private sync: (() => void)[] = [];

  constructor(private host: MenuHost) {
    $('#menu-btn').addEventListener('click', () => this.open());
    this.box.querySelectorAll<HTMLButtonElement>('nav button, .first').forEach((b) => b.addEventListener('click', () => {
      const go = b.dataset.go;
      if (go === 'settings') { this.showSettings(this.settings.hidden); return; }
      // these close it and do what their key does; the ones with an id are listened to elsewhere
      this.close();
      if (go?.startsWith('Key')) window.dispatchEvent(new KeyboardEvent('keydown', { code: go }));
    }));
    $('#menu .back').addEventListener('click', () => { this.showSettings(false); this.settingsButton.focus(); });
    this.box.querySelectorAll<HTMLSelectElement>('select').forEach((s) => this.spread(s));
  }

  get isOpen() { return !this.box.hidden; }

  open() {
    this.host.onOpen();
    const n = this.host.now();
    const put = (s: string, t: string) => { this.nowBox.querySelector(s)!.textContent = t; };
    put('.my', n.my); put('.en', n.en); put('.years', n.years); put('dd.kyat', n.kyat); put('.clock', n.clock);
    this.showSettings(false);
    for (const f of this.sync) f();
    this.box.hidden = false;
    document.body.classList.add('menu-open');
    this.box.querySelector<HTMLButtonElement>('.first')!.focus({ preventScroll: true });
  }

  close() {
    this.box.hidden = true;
    document.body.classList.remove('menu-open');
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** True when the key was for the menu. */
  key(code: string): boolean {
    if (!this.isOpen) return false;
    if (code === 'Escape') { if (this.settings.hidden) this.close(); else { this.showSettings(false); this.settingsButton.focus(); } return true; }
    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      const all = [...this.box.querySelectorAll<HTMLButtonElement>('.first, nav button')];
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(at + (code === 'ArrowDown' || code === 'ArrowRight' ? 1 : all.length - 1)) % all.length].focus();
      return true;
    }
    const b = this.box.querySelector<HTMLButtonElement>(KEYS[code] ?? `nav [data-go="${code}"]`);
    b?.click();
    return true;
  }

  private showSettings(on: boolean) {
    this.settings.hidden = !on;
    this.nowBox.hidden = on;
    this.settingsButton.setAttribute('aria-expanded', String(on));
  }

  /** Shows a list's choices side by side. The list itself stays as the one record of what is chosen. */
  private spread(s: HTMLSelectElement) {
    const row = document.createElement('div');
    row.className = 'picks-one';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', s.labels?.[0]?.textContent ?? s.id);
    const show = () => row.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(s.options[i].selected)));
    row.append(...[...s.options].map((o) => {
      const b = document.createElement('button');
      const [my, en] = o.text.split(' · ');
      b.type = 'button';
      b.textContent = my;
      const small = document.createElement('small');
      small.textContent = en;
      b.append(document.createElement('br'), small);
      b.addEventListener('click', () => { s.value = o.value; s.dispatchEvent(new Event('change')); show(); });
      return b;
    }));
    s.after(row);
    this.sync.push(show);
  }
}
