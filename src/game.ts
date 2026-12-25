import { advance } from './thazin/farm/logic';
import { clearSave, loadPlayer, loadVillage, LOCAL_PLAYER, save } from './thazin/farm/save';
import { newPlayer, newVillage, type PlayerState, type VillageState } from './thazin/farm/state';

// The one live record of the game: what the player carries and owns, and the
// village with its fields and its clock. The farm, the rice trip, the city and
// the HUD all read and write this, so there is never a second copy to merge.

export type Pose = PlayerState['pose'];

export interface Game {
  readonly player: PlayerState;
  readonly village: VillageState;
  /** Kyat in hand. */
  money: number;
  /** Game minutes since day 1, 00:00. Setting it later lets that time pass; it never runs backwards. */
  minutes: number;
  /** Lets game time pass: the crops grow and the Time Wallet runs down. */
  pass(minutes: number): void;
  /** Writes everything down. False when the browser refuses, or while nothing may be saved. */
  save(): boolean;
  /** From here on nothing is saved (playing with test sacks). */
  freeze(): void;
  readonly frozen: boolean;
  /** Clears the save and starts again from day 1. */
  restart(): void;
  /** True when this visit began a new game. */
  readonly fresh: boolean;
}

/** Opens the save, or begins a new game standing at `start` (in the farm's metres). */
export function openGame(start: Pose): Game {
  const saved = loadPlayer(LOCAL_PLAYER, start);
  const player = saved ?? newPlayer(LOCAL_PLAYER, start);
  const village = loadVillage('thazin') ?? newVillage();
  let frozen = false;

  // the page was closed halfway to town: the sacks are back on the cart
  if (player.sacksOut) {
    village.cart.load.rice = (village.cart.load.rice ?? 0) + player.sacksOut;
    delete player.sacksOut;
  }

  const pass = (minutes: number) => advance(village, [player], minutes);
  return {
    player, village, pass, fresh: !saved,
    get money() { return player.kyat; },
    set money(n) { player.kyat = n; },
    get minutes() { return village.minutes; },
    set minutes(m) { pass(m - village.minutes); },
    save: () => !frozen && save(player, village),
    freeze() { frozen = true; },
    get frozen() { return frozen; },
    restart() {
      frozen = true;
      // last of the page's own goodbyes, so that nothing is written after it
      window.addEventListener('beforeunload', () => clearSave());
      location.reload();
    },
  };
}
