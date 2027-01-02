import { think, type GameId, type Skill, type State } from './play';

// The opponent thinks here, off the main thread, so the world goes on smoothly.

export interface Ask { id: number; game: GameId; state: State; seen: string[]; skill: Skill; }

self.onmessage = (e: MessageEvent<Ask>) => {
  const { id, game, state, seen, skill } = e.data;
  (self as unknown as Worker).postMessage({ id, move: think(game, state, seen, skill) });
};
