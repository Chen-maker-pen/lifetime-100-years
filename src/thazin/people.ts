// The names of the bodies there are. No three.js here: the page where the player is picked comes up before it.

/** Who the player can be. */
export const PLAYER_MODELS = ['boy', 'girl', 'uncle'] as const;
export type PlayerModel = (typeof PLAYER_MODELS)[number];
export type ModelName = 'man' | 'farmer' | 'elder' | 'woman' | 'auntie' | 'grandmother' | PlayerModel;
export const isPlayer = (name: string): name is PlayerModel => (PLAYER_MODELS as readonly string[]).includes(name);
