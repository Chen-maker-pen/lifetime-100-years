import './drive.css';

// Speed and the driver's buttons, for whoever plays with the mouse alone.

export type DriveButton = 'off' | 'horn' | 'view';

export class DriveHud {
  private el = document.createElement('div');
  private n = document.createElement('b');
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
    for (const [k, my, en] of [['horn', 'ဟွန်း', 'Horn · H'], ['view', 'မြင်ကွင်း', 'View · V'], ['off', 'ဆင်း', 'Get off · E']] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = my;
      const s = document.createElement('small');
      s.textContent = en;
      b.append(s);
      b.addEventListener('click', () => { this.onPress(k); b.blur(); });
      this.el.append(b);
    }
    document.body.append(this.el);
  }

  show(speed: number | null) {
    this.el.hidden = speed === null;
    if (speed === null) return;
    const k = Math.round(Math.abs(speed) * 3.6);
    if (k !== this.shown) { this.shown = k; this.n.textContent = String(k); }
  }
}
