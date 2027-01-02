import type { ItemId } from './rules';
import { OWN, START_KYAT, START_MINUTES, START_YEARS } from './rules';
import { LOT, PLOT } from './layout';
import type { EstateState } from '../../estate/lots';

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
  story: StoryState;
  /** Tool in hand, chosen on the side toolbar. */
  tool: Tool;
  /** Pyi of rice out on the trip to Mandalay: neither in the bag nor on the cart until it is sold or brought back. */
  sacksOut?: number;
  /** Land and houses bought (src/estate). */
  estate?: EstateState;
}

export type Tool = 'hand' | 'seedlings' | 'sickle' | 'hammer';

export interface StoryState {
  /** The first rice sale in the tutorial plot opens "Start Your Own Field". */
  tutorialDone: boolean;
  /** Chapter 2 flags: intro, lent, firstHill, firstOwnSale, floorFixed and so on. */
  flags: Record<string, boolean>;
}

/** A row of a player's own field: a ploughed strip with three lines of hills. */
export interface OwnRow {
  plantedAt: number | null;
  wateredAt: number | null;
  /** Pots poured on it since planting; one pot wets the whole row. */
  water: number;
  /** '1' for each planted hill position along the row. */
  hills: string;
  /** Cut stalks remain after the harvest, until the row is planted again. */
  stubble: boolean;
}

export interface OwnField {
  id: string;
  owner: string;
  /** Start of the first furrow, its unit direction and which side new rows go. */
  x: number; z: number; dx: number; dz: number; side: 1 | -1 | 0;
  length: number;
  rows: OwnRow[];
}

export interface OxState { id: string; x: number; z: number; heading: number; mode: 'graze' | 'follow' | 'cart' | 'plough' | 'stand'; }

export interface Drop {
  id: string;
  kind: 'pole' | 'plough' | 'sack';
  x: number; z: number; heading: number;
  full?: number; empty?: number;
  item?: ItemId; n?: number;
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

/** Ox cart (လှည်း): where it stands, what is on it, and whether the oxen are yoked. */
export interface CartState { x: number; z: number; heading: number; load: Bag; driver: string | null; hitched?: boolean; }

export interface VillageState {
  version: 1;
  /** Game minutes since Day 1 00:00. */
  minutes: number;
  fields: FieldState[];
  houses: HouseState[];
  cart: CartState;
  /** World pickups that one player has already taken. */
  taken: Record<string, string>;
  /** Chapter 2 */
  own: OwnField[];
  oxen: OxState[];
  plough: { x: number; z: number; heading: number; where: 'ground' | 'carried' | 'cart' | 'hitched'; by: string | null };
  drops: Drop[];
  /** Milled rice waiting at the mill chute, per player. */
  millOutput: Record<string, number>;
  /** The loose board on the family house veranda. */
  familyFloor: { by: string; at: number } | null;
}

export function newPlayer(id: string, pose: PlayerState['pose']): PlayerState {
  return { id, bag: {}, kyat: START_KYAT, timeWallet: START_YEARS, pose, story: { tutorialDone: false, flags: {} }, tool: 'hand' };
}

export function newVillage(): VillageState {
  return {
    version: 1,
    minutes: START_MINUTES,
    fields: [{ id: 'tutorial', owner: null, rows: PLOT.rows.map(() => ({ plantedAt: null, wateredAt: null, by: null })) }],
    houses: [{ id: 'lot-1', owner: null, posts: LOT.posts.map(() => null), floor: null }],
    cart: { x: OWN.cart.x, z: OWN.cart.z, heading: OWN.cart.heading, load: {}, driver: null, hitched: false },
    taken: {},
    own: [],
    oxen: OWN.oxen.map((o, i) => ({ id: `ox-${i}`, ...o, mode: 'graze' as const })),
    plough: { x: OWN.plough.x, z: OWN.plough.z, heading: OWN.plough.heading, where: 'ground', by: null },
    drops: [],
    millOutput: {},
    familyFloor: null,
  };
}
