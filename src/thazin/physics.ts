import { HomeField } from '../open/homefield';
import { PAGODA, TEA, THAZIN_HOMES, WELL } from '../open/thazin';
import { BOUNDS, deepWater, GATE, groundHeight, groundKind, HOUSE, STAIRS, type Surface } from './terrain';

/** Highest step a walker climbs without help (stair rise is ~0.2 m). */
export const STEP_UP = 0.42;
const RADIUS = 0.28;

interface Obstacle {
  x0: number; z0: number; x1: number; z1: number;
  minY: number; maxY: number;
  id?: string;
  enabled: boolean;
}
const obstacles: Obstacle[] = [];

/** The houses of the new quarters: walls, steps, floors and yard fences. */
export const homeField = new HomeField(THAZIN_HOMES, groundHeight);

/** Blocks the box [x0,x1]×[z0,z1] for walkers whose feet are between minY and maxY. */
export function addObstacle(x0: number, z0: number, x1: number, z1: number,
  options: { minY?: number; maxY?: number; id?: string; pad?: number } = {}) {
  const pad = options.pad ?? RADIUS;
  const obstacle: Obstacle = {
    x0: Math.min(x0, x1) - pad, z0: Math.min(z0, z1) - pad,
    x1: Math.max(x0, x1) + pad, z1: Math.max(z0, z1) + pad,
    minY: options.minY ?? -Infinity, maxY: options.maxY ?? Infinity,
    id: options.id, enabled: true,
  };
  obstacles.push(obstacle);
  return obstacle;
}

export function setObstacle(id: string, enabled: boolean) {
  for (const o of obstacles) if (o.id === id) o.enabled = enabled;
}

export function blocked(x: number, z: number, y: number) {
  if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1) return true;
  if (deepWater(x, z)) return true;
  if (homeField.blocked(x, z, y)) return true;
  for (const o of obstacles) {
    if (o.enabled && y >= o.minY && y <= o.maxY && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) return true;
  }
  return false;
}

const stairFoot = groundHeight(STAIRS.xFoot + 0.2, (STAIRS.z0 + STAIRS.z1) / 2);
export const STAIR_RISE = (HOUSE.floor - stairFoot) / STAIRS.steps;
export const STAIR_FOOT_Y = stairFoot;

export function stairStep(x: number) {
  const s = (STAIRS.xFoot - x) / (STAIRS.xFoot - STAIRS.xTop);
  return Math.min(STAIRS.steps - 1, Math.max(0, Math.floor(s * STAIRS.steps)));
}

export function onStairs(x: number, z: number) {
  return z >= STAIRS.z0 && z <= STAIRS.z1 && x >= STAIRS.xTop && x <= STAIRS.xFoot;
}

/**
 * The walkable surface under (x, z) for a walker whose feet are at y.
 * Surfaces higher than a step above the feet are ignored, so the house
 * floor is reached only by the stairs.
 */
export function surfaceAt(x: number, z: number, y: number): { h: number; kind: Surface; stairs: boolean } {
  let h = groundHeight(x, z);
  let kind = groundKind(x, z);
  let stairs = false;
  if (x > HOUSE.x0 - 0.05 && x < HOUSE.x1 + 0.05 && z > HOUSE.z0 - 0.05 && z < HOUSE.z1 + 0.05
    && HOUSE.floor <= y + STEP_UP) {
    h = HOUSE.floor;
    kind = 'wood';
  }
  if (onStairs(x, z)) {
    const step = stairStep(x);
    const top = stairFoot + step * STAIR_RISE;
    if (step > 0 && top <= y + STEP_UP && top > h) {
      h = top;
      kind = 'wood';
      stairs = true;
    }
  }
  const floor = homeField.surface(x, z, y);
  if (floor > h) {
    h = floor;
    kind = 'wood';
  }
  return { h, kind, stairs };
}

export const GATE_CENTER = { x: -5.6, z: (GATE.z0 + GATE.z1) / 2 };

addObstacle(PAGODA.x - 3, PAGODA.z - 3, PAGODA.x + 3, PAGODA.z + 3);
addObstacle(WELL.x - 0.8, WELL.z - 0.8, WELL.x + 0.8, WELL.z + 0.8);
addObstacle(TEA.x - 1.6, TEA.z + 1, TEA.x + 1.6, TEA.z + 1.7);
