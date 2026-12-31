import { lastOfRains, SEASON_DAYS, sky } from '../sky/state';

// Which festival belongs to this day and hour. Plain rules, no three.js.

export type Feast = 'thingyan' | 'thadingyut' | 'snow';

/** Clock hours each one is held. */
export const HOURS: Record<Feast, [number, number]> = { thingyan: [8, 18], thadingyut: [17.75, 22.5], snow: [7, 21.5] };

/** The festival of this day, whatever the hour, or null on the ordinary days of the rains. */
export function feastOf(day = sky.day): Feast | null {
  if (sky.season === 'hot') return 'thingyan';
  if (sky.season === 'snow') return 'snow';
  return lastOfRains(day) ? 'thadingyut' : null;
}

export const feastOn = (feast: Feast | null, hour = sky.hour) => !!feast && hour >= HOURS[feast][0] && hour < HOURS[feast][1];

/** A number for this turn of the seasons, so that each is announced once. */
export const turnOf = (day = sky.day) => Math.floor((day - 1) / SEASON_DAYS) + 1;
