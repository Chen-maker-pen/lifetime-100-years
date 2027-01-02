import type { Look } from './avatar';
import { isPlayer, type PlayerModel } from './people';

// The people of Thazin Village, dressed the same in every chapter. The player
// is one of three, picked at the start of a new game, and is the same one
// everywhere until another is picked from the menu.

/** What they are called on the page where one is picked. */
export const PLAYERS: Record<PlayerModel, { my: string; en: string; look: Look }> = {
  boy: { my: 'ကောင်လေး', en: 'The boy', look: { model: 'boy', skin: '#dba57c', shirt: '#b8423a', longyi: '#3f5f8f' } },
  girl: { my: 'ကောင်မလေး', en: 'The girl', look: { model: 'girl', skin: '#dfae86', shirt: '#e2a63a', longyi: '#4f7096' } },
  uncle: { my: 'ဦးလေး', en: 'The uncle', look: { model: 'uncle', skin: '#d49c72', shirt: '#4f8a62', longyi: '#8a6a45' } },
};
const KEY = 'lifetime.v1.player';
const known = (v: string | null): PlayerModel | null => (v && isPlayer(v) ? v : null);
const kept = () => { try { return known(localStorage.getItem(KEY)); } catch { return null; } };
const asked = known(new URLSearchParams(location.search).get('player'));

/** Nobody has been picked in this browser yet. */
export const playerPicked = () => !!(asked ?? kept());
export const playerNow = (): PlayerModel => asked ?? kept() ?? 'boy';
export function pickPlayer(id: PlayerModel) {
  Object.assign(PLAYER_LOOK, PLAYERS[id].look);
  try { localStorage.setItem(KEY, id); } catch { /* storage blocked: it is asked again next time */ }
}

/** How the player looks. The game starts after the picking. */
export const PLAYER_LOOK: Look = { outfit: 'farmer', hat: true, ...PLAYERS[playerNow()].look };

export const LOOKS: Record<string, Look> = {
  player: PLAYER_LOOK,
  man: { outfit: 'longyi', model: 'farmer', shirt: '#7d93a8', longyi: '#5a3b2a', hat: false },
  elder: { outfit: 'longyi', shirt: '#f1ede2', longyi: '#4b3a2c', jacket: '#b89c6a', old: true },
  woman: { outfit: 'longyi', shirt: '#c9785e', longyi: '#2d3b52', model: 'woman' },
  auntie: { outfit: 'longyi', shirt: '#e8d3cf', longyi: '#5b2f3f', model: 'auntie' },
  grandmother: { outfit: 'longyi', shirt: '#eee9de', longyi: '#4a3f4f', old: true, model: 'grandmother' },
};
