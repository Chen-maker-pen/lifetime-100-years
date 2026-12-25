// Browser-local saves. The player record and the village record are stored
// under separate keys, the way a server would keep one village shared by
// many players and one record per player.

import { newPlayer, newVillage, type PlayerState, type VillageState } from './state';

const PREFIX = 'lifetime.v1';
const playerKey = (id: string) => `${PREFIX}.player.${id}`;
const villageKey = (id: string) => `${PREFIX}.village.${id}`;
export const LOCAL_PLAYER = 'solo';
export const VILLAGE = 'thazin';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadPlayer(id: string, fallbackPose: PlayerState['pose']): PlayerState | null {
  const saved = read<PlayerState>(playerKey(id));
  if (!saved) return null;
  const fresh = newPlayer(id, fallbackPose);
  const player = { ...fresh, ...saved, bag: { ...saved.bag }, pose: { ...fresh.pose, ...saved.pose } };
  player.story = { ...fresh.story, ...saved.story, flags: { ...saved.story?.flags } };
  // saves from before chapter 2: a sale already happened if Kyat grew or a post went up
  if (!saved.story && (saved.kyat > fresh.kyat || (saved.bag.post ?? 0) > 0)) player.story.tutorialDone = true;
  return player;
}

export function loadVillage(id: string): VillageState | null {
  const saved = read<VillageState>(villageKey(id));
  if (!saved || saved.version !== 1) return null;
  const fresh = newVillage();
  return {
    ...fresh, ...saved,
    // Keep the layout's row and post counts even if an older save had fewer.
    fields: fresh.fields.map((f) => {
      const old = saved.fields?.find((o) => o.id === f.id);
      return old ? { ...f, ...old, rows: f.rows.map((r, i) => ({ ...r, ...old.rows?.[i] })) } : f;
    }),
    cart: { ...fresh.cart, ...saved.cart },
    own: saved.own ?? [],
    oxen: saved.oxen ?? fresh.oxen,
    plough: saved.plough ?? fresh.plough,
    drops: saved.drops ?? [],
    millOutput: saved.millOutput ?? {},
    familyFloor: saved.familyFloor ?? null,
    houses: fresh.houses.map((h) => {
      const old = saved.houses?.find((o) => o.id === h.id);
      return old ? { ...h, ...old, posts: h.posts.map((p, i) => old.posts?.[i] ?? p) } : h;
    }),
  };
}

export function save(player: PlayerState, village: VillageState) {
  return write(playerKey(player.id), player) && write(villageKey(VILLAGE), village);
}

export function hasSave(id = LOCAL_PLAYER) {
  return read(playerKey(id)) !== null;
}

export function clearSave(id = LOCAL_PLAYER) {
  try {
    localStorage.removeItem(playerKey(id));
    localStorage.removeItem(villageKey(VILLAGE));
    localStorage.removeItem(`${PREFIX}.living.${id}`);
    localStorage.removeItem(`${PREFIX}.garage.${id}`);
    localStorage.removeItem(`${PREFIX}.trip.${id}`);
    localStorage.removeItem(`${PREFIX}.trip.name`);
  } catch { /* storage blocked */ }
}
