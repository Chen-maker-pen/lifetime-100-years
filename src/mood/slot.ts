// Which game mood is being played, and where its save lives. Every mood has a
// save of its own: its own money, clock, fields and stories. Only free play and
// Grandpa's story are one life and share theirs (`lifeOf`). Switching loads
// the page again, so a mood never has to clean up after another one.
// No imports, so anything that saves can use it.

/** Every mood there is. A new one adds its id here and its entry in moods.ts. */
export const MOOD_IDS = ['bell', 'farm', 'race', 'paint', 'zombie', 'dreams', 'free'] as const;
export type MoodId = (typeof MOOD_IDS)[number];

const PREFIX = 'lifetime.v1';
const CHOSEN = `${PREFIX}.mood`;
const known = (id: string | null): id is MoodId => (MOOD_IDS as readonly string[]).includes(id ?? '');

/** Whose save a mood goes on with. Free play is the life that Grandpa's story is told in, with the story left alone. */
export const lifeOf = (id: MoodId): MoodId => (id === 'free' ? 'dreams' : id);
const key = (name: string, id: MoodId) => (id === 'bell' ? `${PREFIX}.${name}` : `${PREFIX}.${lifeOf(id)}.${name}`);

function stored() {
  try { return localStorage.getItem(CHOSEN); } catch { return null; }
}
const asked = new URLSearchParams(location.search).get('mood');
const kept = stored();

/** Nothing has been played in this browser, in any mood. */
function newcomer() {
  try { return MOOD_IDS.every((id) => localStorage.getItem(key('player.solo', id)) === null); } catch { return true; }
}
/** Someone new is free to do as they like from the first minute; someone who played before there were moods goes on with the bell. */
const start = !known(asked) && !known(kept) && newcomer();

/** Begun in Grandpa's story before that choice was written down, and with no life in the bell's. */
const lost = () => { try { return !!localStorage.getItem(key('player.solo', 'dreams')) && !localStorage.getItem(key('player.solo', 'bell')); } catch { return false; } };

/** The mood of this visit. `?mood=farm` in the address wins over the last choice. */
export const mood: MoodId = known(asked) ? asked : known(kept) ? kept : start ? 'free' : lost() ? 'dreams' : 'bell';
/** The festival field and the street that is open at night are there. */
export const farmland = mood === 'farm' || mood === 'free';
/** False until the player has picked a mood once. */
export const moodChosen = known(asked) || known(kept) || start || mood === 'dreams';
// or the next visit would not know where this one began
if (start) rememberMood('free');

/** The storage key for something this mood saves. The first game keeps the keys it always had. */
export const keyFor = (name: string, id: MoodId = mood) => key(name, id);

export function rememberMood(id: MoodId) {
  try { localStorage.setItem(CHOSEN, id); } catch { /* storage blocked */ }
}

/** What each mood writes down. */
const NAMES = ['player.solo', 'village.thazin', 'living.solo', 'garage.solo', 'trip.solo', 'trip.name', 'mood.solo', 'board.solo'];
export function clearMood(id: MoodId = mood) {
  try { for (const n of NAMES) localStorage.removeItem(keyFor(n, id)); } catch { /* storage blocked */ }
}

/** Loads the page again in this mood. */
export function openMood(id: MoodId) {
  rememberMood(id);
  const url = new URL(location.href);
  url.searchParams.delete('mood');
  if (url.href === location.href) location.reload(); else location.href = url.href;
}
