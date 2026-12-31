// Which game mood is being played, and where its save lives. Every mood has a
// save of its own: its own money, clock, fields and stories. Switching loads
// the page again, so a mood never has to clean up after another one.
// No imports, so anything that saves can use it.

/** Every mood there is. A new one adds its id here and its entry in moods.ts. */
export const MOOD_IDS = ['bell', 'farm', 'race', 'paint', 'zombie'] as const;
export type MoodId = (typeof MOOD_IDS)[number];

const PREFIX = 'lifetime.v1';
const CHOSEN = `${PREFIX}.mood`;
const known = (id: string | null): id is MoodId => (MOOD_IDS as readonly string[]).includes(id ?? '');

function stored() {
  try { return localStorage.getItem(CHOSEN); } catch { return null; }
}
const asked = new URLSearchParams(location.search).get('mood');
const kept = stored();

/** The mood of this visit. `?mood=farm` in the address wins over the last choice. */
export const mood: MoodId = known(asked) ? asked : known(kept) ? kept : 'bell';
/** False until the player has picked a mood once. */
export const moodChosen = known(asked) || known(kept);

/** The storage key for something this mood saves. The first game keeps the keys it always had. */
export const keyFor = (name: string, id: MoodId = mood) => (id === 'bell' ? `${PREFIX}.${name}` : `${PREFIX}.${id}.${name}`);

export function rememberMood(id: MoodId) {
  try { localStorage.setItem(CHOSEN, id); } catch { /* storage blocked */ }
}

/** What each mood writes down. */
const NAMES = ['player.solo', 'village.thazin', 'living.solo', 'garage.solo', 'trip.solo', 'trip.name', 'mood.solo'];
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
