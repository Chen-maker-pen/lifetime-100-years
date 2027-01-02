import type * as THREE from 'three';
import { Painted } from '../thazin/farm/herd';
import type { BeastKind } from './state';

/** An animal of the farm. Every one faces −z. */
export interface Body {
  root: THREE.Group;
  /** Height of the back at full size, for sitting on and for stroking. */
  back: number;
  /** `speed` in metres a second; `down` for a head at the ground; `glad` wags the tail. */
  update(dt: number, speed: number, down: boolean, glad: boolean): void;
}
export const makeBeast = (kind: BeastKind): Body => new Painted(kind);
