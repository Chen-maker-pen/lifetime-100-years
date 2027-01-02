import type { Look } from './avatar';
import { PAINTED, PLAYER_MODEL } from './villager';

// The people of Thazin Village, dressed the same in every chapter. The player
// keeps one look everywhere: a cream collared shirt, a green checked longyi
// and the bamboo hat.

export const PLAYER_LOOK: Look = { outfit: 'farmer', shirt: PAINTED ? '#3a9a70' : '#e9e2d0', longyi: PAINTED ? '#8f3f2c' : '#3d5a46', hat: true, model: 'man', skin: '#b07a55', ...(PAINTED ? { face: { hair: 2 as const, cheer: 1 } } : {}), ...(PLAYER_MODEL ? { model: PLAYER_MODEL, skin: '#dba57c' } : {}) };

export const LOOKS: Record<string, Look> = {
  player: PLAYER_LOOK,
  man: { outfit: 'longyi', model: 'farmer', shirt: '#7d93a8', longyi: '#5a3b2a', hat: false },
  elder: { outfit: 'longyi', shirt: '#f1ede2', longyi: '#4b3a2c', jacket: '#b89c6a', old: true },
  woman: { outfit: 'longyi', shirt: '#c9785e', longyi: '#2d3b52', model: 'woman' },
  auntie: { outfit: 'longyi', shirt: '#e8d3cf', longyi: '#5b2f3f', model: 'auntie' },
  grandmother: { outfit: 'longyi', shirt: '#eee9de', longyi: '#4a3f4f', old: true, model: 'grandmother' },
};
