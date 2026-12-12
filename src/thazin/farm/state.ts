import type { ItemId } from './rules';
import { START_KYAT, START_MINUTES, START_YEARS } from './rules';
import { LOT, PLOT } from './layout';

// State is split the way a multiplayer server will hold it: one record per
// player (what they carry and own), and one record for the shared village.

export type Bag = Partial<Record<ItemId, number>>;

export interface PlayerState {
  id: string;
  bag: Bag;
  kyat: number;
  /** Remaining lifetime, in years. */
  timeWallet: number;
  /** Where the player last stood, so a reload puts them back. */
  pose: { x: number; z: number; y: number; heading: number };
}

export interface RowState {
  /** Set when seedlings are transplanted, in game minutes. */
  plantedAt: number | null;
  /** Set when the row is watered; growth counts from here. */
  wateredAt: number | null;
  /** Who planted it: the owner gets the harvest prompt first later on. */
  by: string | null;
}

export interface FieldState { id: string; owner: string | null; rows: RowState[]; }

export interface PostState { by: string; at: number; }
export interface HouseState { id: string; owner: string | null; posts: (PostState | null)[]; floor: PostState | null; }

/** Placeholder for the ox cart in a later version (priority 3). */
export interface CartState { x: number; z: number; heading: number; load: Bag; driver: string | null; }

export interface VillageState {
  version: 1;
  /** Game minutes since Day 1 00:00. */
  minutes: number;
  fields: FieldState[];
  houses: HouseState[];
  cart: CartState;
  /** World pickups that one player has already taken. */
  taken: Record<string, string>;
}

export function newPlayer(id: string, pose: PlayerState['pose']): PlayerState {
  return { id, bag: {}, kyat: START_KYAT, timeWallet: START_YEARS, pose };
}

export function newVillage(): VillageState {
  return {
    version: 1,
    minutes: START_MINUTES,
    fields: [{ id: 'tutorial', owner: null, rows: PLOT.rows.map(() => ({ plantedAt: null, wateredAt: null, by: null })) }],
    houses: [{ id: 'lot-1', owner: null, posts: LOT.posts.map(() => null), floor: null }],
    cart: { x: -6, z: -30, heading: 0, load: {}, driver: null },
    taken: {},
  };
}
