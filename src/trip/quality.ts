// How much is drawn: the Graphics menu at the foot of the page. Until someone
// picks for themselves, a computer that cannot keep up is taken down a step.

export type QualityName = 'low' | 'medium' | 'high';
export interface Quality {
  /** Most and fewest pixels drawn for each one of the page. */
  most: number; least: number;
  /** See DetailCuller: how eagerly small things in the distance are left out. */
  strict: number;
  /** Beyond this many metres only what is taller than `tall` is drawn. */
  edge: number; tall: number;
  /** People further off than this have their simpler shape. */
  person: number;
  /** The sharp shadows are redrawn every so many frames. */
  shadows: number;
  /** The moat and the lake show what stands beside them. */
  mirror: boolean;
}

export const QUALITY: Record<QualityName, Quality> = {
  high: { most: 2, least: 0.75, strict: 1, edge: Infinity, tall: 0, person: 13, shadows: 1, mirror: true },
  medium: { most: 1.25, least: 0.65, strict: 2, edge: 220, tall: 9, person: 9, shadows: 2, mirror: true },
  low: { most: 1, least: 0.5, strict: 3, edge: 150, tall: 13, person: 6, shadows: 3, mirror: false },
};
const ORDER: QualityName[] = ['high', 'medium', 'low'];
const KEY = 'lifetime.v1.quality';
/** Seconds of slow play before it steps down by itself. */
const PATIENCE = 8;

function read(): { name: QualityName; picked: boolean } {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { name: QualityName; picked: boolean } | null;
    if (kept && kept.name in QUALITY) return { name: kept.name, picked: !!kept.picked };
  } catch { /* storage blocked */ }
  return { name: 'high', picked: false };
}

let { name, picked } = read();
let slow = 0;

export const quality = {
  get name() { return name; },
  get now() { return QUALITY[name]; },
  set(next: QualityName, byHand = true) {
    name = next;
    picked ||= byHand;
    slow = 0;
    try { localStorage.setItem(KEY, JSON.stringify({ name, picked })); } catch { /* storage blocked */ }
  },
  /** Told how long frames take once there are no more pixels to save. True when it has stepped down. */
  watch(dt: number, frame: number, saving: boolean): boolean {
    if (picked || name === 'low') return false;
    slow = frame > 24 && !saving ? slow + dt : Math.max(0, slow - dt * 2);
    if (slow < PATIENCE) return false;
    this.set(ORDER[ORDER.indexOf(name) + 1], false);
    return true;
  },
};
