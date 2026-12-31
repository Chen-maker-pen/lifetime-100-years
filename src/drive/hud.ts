import './drive.css';

// Speed and the driver's buttons, for whoever plays with the mouse alone.

export type DriveButton = 'off' | 'horn' | 'view' | 'radio';

export class DriveHud {
  private el = document.createElement('div');
  private n = document.createElement('b');
  private radio: HTMLButtonElement | null = null;
  private shown = -1;
  onPress: (b: DriveButton) => void = () => {};

  constructor() {
    this.el.id = 'drive';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', 'Driving');
    const speed = document.createElement('div');
    speed.className = 'speed';
    const unit = document.createElement('small');
    unit.textContent = 'km/h';
    speed.append(this.n, unit);
    this.el.append(speed);
    for (const [k, my, en] of [['horn', 'ဟွန်း', 'Horn · H'], ['view', 'မြင်ကွင်း', 'View · V'], ['radio', 'ရေဒီယို', 'Radio · 4'], ['off', 'ဆင်း', 'Get off · E']] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = my;
      const s = document.createElement('small');
      s.textContent = en;
      b.append(s);
      b.addEventListener('click', () => { this.onPress(k); b.blur(); });
      if (k === 'radio') this.radio = b;
      this.el.append(b);
    }
    document.body.append(this.el);
    // the bar of keys along the bottom wraps to two rows on narrower windows: stay above it
    const bar = document.querySelector('footer');
    if (bar) new ResizeObserver(() => document.documentElement.style.setProperty('--bar', `${bar.offsetHeight}px`)).observe(bar);
  }

  /** `aside` from behind the wheel, clear of the dials. */
  show(speed: number | null, radio = false, aside = false) {
    this.el.hidden = speed === null;
    this.el.classList.toggle('aside', aside);
    document.body.classList.toggle('at-wheel', aside && speed !== null);
    if (speed === null) return;
    if (this.radio) this.radio.hidden = !radio;
    const k = Math.round(Math.abs(speed) * 3.6);
    if (k !== this.shown) { this.shown = k; this.n.textContent = String(k); }
  }
}
