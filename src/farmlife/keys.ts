import type { T2 } from '../living/missions';
import './hands.css';

// The lines at the bottom right that say what each key would do here and now.

const NAMES = ['Space', 'E', 'Q'] as const;
export type KeyName = (typeof NAMES)[number];
/** Something a key does now. `go` is missing when it only says why not. */
export interface Deed {
  text: T2; go?: () => void;
  /** What kind of thing it is, when the words change as it goes on: a key held down carries on with the same one only. */
  what?: string;
}

export function createKeys() {
  const box = document.createElement('div');
  box.className = 'farm-keys';
  const can = document.createElement('span'), full = document.createElement('i');
  can.className = 'can';
  can.append(full);
  box.append(can);
  const rows = Object.fromEntries(NAMES.map((k) => {
    const p = document.createElement('p'), my = document.createElement('span'), en = document.createElement('small'), kbd = document.createElement('kbd');
    kbd.textContent = k;
    p.append(kbd, my, en);
    box.append(p);
    return [k, { p, my, en }];
  })) as unknown as Record<KeyName, { p: HTMLElement; my: HTMLElement; en: HTMLElement }>;
  document.body.append(box);
  return {
    /** What each key does; `water` from 0 to 1 while there is a can in hand. */
    show(what: Partial<Record<KeyName, T2 | null | undefined>>, water: number | null) {
      let any = false;
      for (const k of NAMES) {
        const t = what[k], r = rows[k];
        r.p.hidden = !t;
        if (!t) continue;
        any = true;
        if (r.my.textContent !== t[0]) { r.my.textContent = t[0]; r.en.textContent = t[1]; }
      }
      can.hidden = water === null;
      if (water !== null) full.style.width = `${water * 100}%`;
      box.classList.toggle('on', any);
    },
  };
}
