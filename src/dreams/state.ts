import type { Game } from '../game';
import { keyFor, lifeOf, MOOD_IDS, type MoodId } from '../mood/slot';
import type { FarmState } from '../farmlife/state';
import type { FieldSave } from './field';
import type { PaintState } from '../paint/state';
import type { RaceState } from '../race/state';

// What Grandpa's story writes down, and how a life that was lived in separate
// game moods becomes one: whoever has played the others comes here with the
// money and the vehicles of all of them. Their saves are only read, never
// changed, so every mood goes on just as it was.

/** What the player writes on the blank page. */
export type Wish = 'car' | 'land' | 'paint' | 'cart';

export type DreamId = 'rice' | 'bell' | 'mud' | 'moat' | 'ghost';

export interface DreamState {
  v: 1;
  /** Where the story has come to: the landing, the ride through town, the tea table, and from then on as the player likes. */
  stage: 'jetty' | 'drive' | 'tea' | 'free';
  done: DreamId[];
  /** Pieces of the old photograph, which come in the same order whatever is done first. */
  pieces: number;
  /** Grandpa goes along with the player, and does not wait at the tea table. */
  along: boolean;
  /** The racing that is part of this life. */
  race: Partial<RaceState>;
  /** The land that is part of this life. */
  farm: Partial<FarmState>;
  /** The rice field as it was left, half way through the work. */
  field?: FieldSave;
  /** The paint matches that are part of this life. */
  paint?: Partial<PaintState>;
  /** Years of life left, whole ones; unset until the story is first opened with them in it. */
  years?: number;
  /** Years given to Grandpa, the year of his that is still owed, and how many have been bought in all. */
  gift: number;
  debt: number;
  bought: number;
  /** Steps of the bell's story at which Grandpa has had his say. */
  bell: string[];
  /** Times the mud fight has been lost; unset until the four have been met. */
  mud?: number;
  /** Times the children have fallen asleep over the ghost story; unset until they have sat down to it. */
  ghost?: number;
  /** What was chosen for the birthday, the day it was held, and the picture that was taken. */
  feast?: { cake: 'tower' | 'rice'; light: 'paper' | 'stars'; hat: 'crown' | 'flowers' };
  party?: number;
  album?: string;
  /** The player's own dream, and those that have come true. */
  mine?: Wish;
  lived?: Wish[];
  /** What was last picked from the list of free play (src/free), which shares this life. */
  doing?: string;
  /** What was brought over from the other moods, to be told once. */
  brought: { kyat: number; rides: number; told: boolean } | null;
}

export const fresh = (): DreamState => ({ v: 1, stage: 'jetty', done: [], pieces: 0, along: false, race: {}, farm: {}, gift: 0, debt: 0, bought: 0, bell: [], brought: null });

interface Parked { id: string }
function read<T>(name: string, id: MoodId): T | null {
  try { return JSON.parse(localStorage.getItem(keyFor(name, id)) ?? 'null') as T | null; } catch { return null; }
}
function write(name: string, value: unknown) {
  try { localStorage.setItem(keyFor(name, 'dreams'), JSON.stringify(value)); } catch { /* storage blocked */ }
}

/** Brings the other moods' lives together in this new one. Nothing of theirs is written to. */
export function gather(game: Game): DreamState['brought'] {
  const others = MOOD_IDS.filter((id) => lifeOf(id) !== 'dreams' && read('player.solo', id));
  if (!others.length) return null;
  let kyat = 0, minutes = game.minutes, years = game.player.timeWallet;
  const rides = new Map<string, Parked>();
  const goods: Record<string, number> = {};
  const owned: Record<string, unknown> = {};
  for (const id of others) {
    const p = read<{ kyat?: number; timeWallet?: number }>('player.solo', id)!;
    if (Number.isFinite(p.kyat)) kyat += Math.max(0, p.kyat!);
    if (Number.isFinite(p.timeWallet)) years = Math.max(years, p.timeWallet!);
    const v = read<{ minutes?: number }>('village.thazin', id);
    if (v && Number.isFinite(v.minutes)) minutes = Math.max(minutes, v.minutes!);
    const list = read<Parked[]>('garage.solo', id);
    // the racing machines are handed over at the garage again when they are wanted
    if (Array.isArray(list)) for (const r of list) if (r && typeof r.id === 'string' && !r.id.startsWith('race-') && !rides.has(r.id)) rides.set(r.id, r);
    const l = read<{ goods?: Record<string, number>; owned?: { motorbike?: unknown; house?: true } }>('living.solo', id);
    for (const [k, n] of Object.entries(l?.goods ?? {})) goods[k] = Math.max(goods[k] ?? 0, n);
    if (l?.owned?.motorbike) owned.motorbike = l.owned.motorbike;
    if (l?.owned?.house) owned.house = true;
  }
  game.money = kyat;
  game.player.timeWallet = years;
  // a new morning after the latest day of them all; nothing grows in the meantime
  if (minutes > game.minutes) game.village.minutes = Math.ceil(minutes / 1440) * 1440 + 390;
  if (rides.size) write('garage.solo', [...rides.values()]);
  if (Object.keys(goods).length || Object.keys(owned).length) write('living.solo', { version: 1, goods: { hatBamboo: 1, ...goods }, owned });
  return { kyat, rides: rides.size, told: false };
}

/** Engine, tyres and best times from the racing mood; the story of the races begins anew. */
export function racing(): Partial<RaceState> {
  const r = read<Partial<RaceState>>('mood.solo', 'race');
  return r ? { engine: r.engine ?? 0, tyres: r.tyres ?? 0, best: r.best ?? {} } : {};
}
