import { freshFair, type FairState } from '../cartrace/state';
import type { CropId } from './crops';

// What the farming mood writes down. Money, rice and the clock are the
// game's own (src/game.ts); this is the land, the baskets and the fun.

/** raw earth, ploughed, sown but dry, growing (ripe once its time is up). */
export type Stage = 'raw' | 'ploughed' | 'sown' | 'growing';
export interface Row {
  s: Stage;
  crop?: CropId;
  /** Game minute it was watered. */
  at?: number;
  weeded?: boolean;
}

export interface FarmState {
  /** Rows of each plot that has been bought, by plot number. */
  land: Record<number, Row[]>;
  /** Harvest not yet sold. */
  store: Partial<Record<CropId, number>>;
  /** Everything ever picked, for the journal. */
  picked: Partial<Record<CropId, number>>;
  /** Kyat taken for crops. */
  takings: number;
  hens: number;
  /** In the nest, and in the player's basket. */
  eggs: number;
  basket: number;
  /** Day the hens last laid. */
  laid: number;
  /** Day the hens were last fed. */
  fed: number;
  /** Game minute until which a good night out still shows. */
  happy: number;
  /** How much has been drunk; it wears off. */
  drunk: number;
  /** Day today's order was met. */
  order: number;
  /** Day a day's labour was last done on somebody's field, by plot. */
  labour: Record<number, number>;
  /** What the farm sows when it works by itself; empty for whatever pays best today. */
  sow: CropId | '';
  sung: number;
  danced: number;
  best: number;
  /** Things that are only said once. */
  told: Record<string, boolean>;
  /** The cart races at the village festival. */
  fair: FairState;
}

export const fresh = (): FarmState => ({
  land: {}, store: {}, picked: {}, takings: 0, hens: 0, eggs: 0, basket: 0, laid: 0, fed: 0, happy: 0, drunk: 0, order: -1, labour: {}, sow: '', sung: 0, danced: 0, best: 0, told: {}, fair: freshFair(),
});

export const ROWS = 6;
export const newLand = (): Row[] => Array.from({ length: ROWS }, () => ({ s: 'raw' }));
