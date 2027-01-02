import { freshFair, type FairState } from '../cartrace/state';
import type { CropId, FruitId, GoodId } from './crops';
import type { Dose, Till, Why } from './wits';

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
  /** Worked by hand and not finished yet: which of its pieces are done, one bit each, and what they have become. */
  /** What the player has settled for this row, step by step (wits.ts). */
  till?: Till;
  dose?: Dose;
  /** Looked over in the middle of its growing. */
  seen?: boolean;
  /** To be cut; with `hold`, not before that minute, unless they change their mind. */
  cut?: boolean;
  hold?: number;
  early?: boolean;
  /** What all that has come to so far. */
  log?: Why[];
  /** What grew here before. */
  was?: CropId;
  part?: { to: Stage | 'weeded'; on: number; crop?: CropId };
}
/** Pieces a row is worked in by hand. */
export const PIECES = 22;
export const WHOLE = 2 ** PIECES - 1;

/** A tree in the orchard. */
export interface Tree {
  kind: FruitId;
  /** Game minute it was first watered; until then it only stands there. */
  at?: number;
  /** Game minute the fruit on it was ripe, or will be. */
  due?: number;
  /** Fruit still hanging, once it is due. */
  left?: number;
}

export type BeastKind = 'buffalo' | 'cow' | 'pig' | 'dog' | 'cat';
export interface Beast {
  kind: BeastKind;
  name: string;
  /** Game minutes: when it came, when it last ate, was washed or brushed, was stroked, and gave milk or a present. */
  born: number; fed: number; clean: number; stroked: number; gave: number;
  /** Game minutes it has lived on a full stomach; that is what it grows by. */
  grown: number;
  /** How fond it is of the player, 0 to 100. */
  love: number;
  /** Walks with the player. */
  along?: boolean;
}

export interface FarmState {
  /** Rows of each plot that has been bought, by plot number. */
  land: Record<number, Row[]>;
  /** Harvest not yet sold. */
  store: Partial<Record<GoodId, number>>;
  /** Everything ever picked, for the journal. */
  picked: Partial<Record<GoodId, number>>;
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
  /** How strong the soil of each plot is, 0 to 100. */
  soil: Record<number, number>;
  /** What has been sold in the village on one day: the more of a thing, the less it fetches. */
  sold: { day: number; n: Partial<Record<GoodId, number>> };
  /** Day up to which the store has aged. */
  aged?: number;
  /** The player would rather keep what is in store: on this day, this much of it. */
  kept?: { day: number; n: number };
  /** The best harvest of each crop so far, in stars. */
  stars: Partial<Record<CropId, number>>;
  /** What the player's own hands sow next. */
  seed: CropId | '';
  /** Pieces of ground the watering can still does. */
  can: number;
  /** Holes in the orchard, by number. */
  trees: Record<number, Tree>;
  beasts: Beast[];
  /** Bundles of grass cut for the animals. */
  grass: number;
  sung: number;
  danced: number;
  best: number;
  /** Things that are only said once. */
  told: Record<string, boolean>;
  /** The cart races at the village festival. */
  fair: FairState;
}

export const fresh = (): FarmState => ({
  land: {}, store: {}, picked: {}, takings: 0, hens: 0, eggs: 0, basket: 0, laid: 0, fed: 0, happy: 0, drunk: 0, order: -1, labour: {}, soil: {}, sold: { day: -1, n: {} }, stars: {}, seed: '', can: 0, trees: { 0: { kind: 'mango', at: -9000, due: 0 }, 1: { kind: 'banana', at: -9000, due: 0 } }, beasts: [], grass: 0, sung: 0, danced: 0, best: 0, told: {}, fair: freshFair(),
});

export const ROWS = 6;
export const newLand = (): Row[] => Array.from({ length: ROWS }, () => ({ s: 'raw' }));
