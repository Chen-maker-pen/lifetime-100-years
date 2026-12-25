import type * as THREE from 'three';
import type { Sound } from './audio';
import { GATE_CENTER, setObstacle } from './physics';
import { GATE } from './terrain';

/** Seconds the bamboo gate takes to swing. */
const SWING = 0.9;

/** The bamboo gate of the family house, in the farm's metres. */
export function createGate(pivot: THREE.Object3D, sound: Sound) {
  let value = 0;
  let target = 0;
  return {
    get open() { return target === 1; },
    near: (x: number, z: number, y: number) => y < 1 && Math.hypot(x - GATE_CENTER.x, z - GATE_CENTER.z) < 2.3,
    /** Opens or closes it. It never closes on someone standing in the gateway. */
    toggle(x: number, z: number) {
      const inside = Math.abs(x - GATE_CENTER.x) < 0.5 && z > GATE.z0 - 0.3 && z < GATE.z1 + 0.3;
      if (target === 1 && inside) return;
      target = target === 1 ? 0 : 1;
      sound.gate(Math.abs(target - value) * SWING, target === 1);
    },
    update(dt: number) {
      if (value === target) return;
      const step = dt / SWING;
      value = target > value ? Math.min(target, value + step) : Math.max(target, value - step);
      pivot.rotation.y = -1.62 * value * value * (3 - 2 * value);
      setObstacle('gate', value < 0.55);
      if (value === target) sound.gateStop();
    },
  };
}
