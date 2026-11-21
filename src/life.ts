export const YEAR = 365 * 24 * 60 * 60;
export const DAY = 24 * 60 * 60;
export const START = { x: 0, z: 9 };
export const BED = { x: -3, z: -4 };
export const SAVE_KEY = 'lifetime.juniper.v1';

export interface Life {
  x: number;
  z: number;
  remaining: number;
  worldTime: number;
  sleeping: boolean;
  speed: number;
}

const speeds = [1, 3600, 432000];
export function newLife(): Life {
  return { ...START, remaining: 100 * YEAR, worldTime: 8 * 3600, sleeping: false, speed: speeds[2] };
}

export function readLife(raw: string | null): Life {
  try {
    const data = JSON.parse(raw ?? 'null') as Life | null;
    if (data && [data.x, data.z, data.remaining, data.worldTime].every(Number.isFinite)
      && Math.abs(data.x) <= 35 && Math.abs(data.z) <= 35
      && data.remaining >= 0 && data.remaining <= 100 * YEAR && data.worldTime >= 0
      && typeof data.sleeping === 'boolean' && speeds.includes(data.speed)) {
      return data;
    }
  } catch {
    // Start a new life if a local save is unreadable.
  }
  return newLife();
}

export function advance(life: Life, realSeconds: number): void {
  const elapsed = realSeconds * life.speed;
  life.worldTime += elapsed;
  if (!life.sleeping) life.remaining = Math.max(0, life.remaining - elapsed);
}

export function clockLabel(time: number): string {
  const hours = Math.floor(time / 3600) % 24;
  const minutes = Math.floor(time / 60) % 60;
  return `Day ${Math.floor(time / DAY) + 1} · ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
