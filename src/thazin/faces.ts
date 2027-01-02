import type { ModelName } from './villager';

// Whose face it is. Six bodies serve the whole country, so each is given a face
// of its own from three shapes (round, long, strong), and its own hair,
// whiskers, glasses or headwrap. The same clothes always give the same person.

export interface Features {
  /** 0 to 1 each. */
  round?: number; long?: number; strong?: number;
  /** Which of the model's heads of hair. */
  hair?: 1 | 2 | 3;
  moustache?: boolean; beard?: boolean; glasses?: boolean;
  /** The silk headwrap (ခေါင်းပေါင်း), by its colour. */
  wrap?: string;
  /** Jasmine in the hair. */
  flower?: boolean;
  sandals?: boolean;
  /** Head to foot, 1 is usual. */
  tall?: number;
  /** -1 to 1: how readily they smile. */
  cheer?: number;
}

export const SILKS = ['#e9a7b4', '#efd27a', '#f2ead8', '#9fc7c9', '#d98a5a'];

/** Everything about a person that nobody has decided, drawn from a number. */
export function featuresOf(model: ModelName, seed: number): Features {
  let s = (seed ^ 0x5bd1e995) >>> 0;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  r();
  const main = Math.floor(r() * 4), much = 0.45 + r() * 0.5, some = r() * 0.35;
  const shape = [0, 0, 0];
  if (main < 3) shape[main] = much;
  shape[(main + 1) % 3] += some;
  const man = model === 'man' || model === 'farmer' || model === 'elder', old = model === 'elder' || model === 'grandmother';
  const hairs = { man: 3, farmer: 2, elder: 1, woman: 3, auntie: 2, grandmother: 1, boy: 1, uncle: 1, girl: 1 }[model];
  const a = r(), b = r(), c = r(), d = r(), e = r(), f = r();
  return {
    round: shape[0], long: shape[1], strong: shape[2],
    hair: (1 + Math.floor(a * hairs)) as 1 | 2 | 3,
    moustache: man && b < (model === 'man' ? 0.18 : 0.45),
    beard: man && c < (old ? 0.3 : 0.1),
    glasses: d < (old ? 0.4 : 0.1),
    wrap: model === 'elder' && e < 0.35 ? SILKS[Math.floor(e / 0.35 * SILKS.length)] : undefined,
    flower: !man && e < 0.55,
    tall: 0.965 + f * 0.07,
    cheer: r() * 2 - 1,
  };
}
