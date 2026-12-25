import type * as THREE from 'three';
import type { Game } from '../../game';
import type { Avatar } from '../avatar';
import type { Sound } from '../audio';
import type { World } from '../world';

// What the farm needs from the world it stands in. Everything here is in the
// farm's own metres: the world turns its positions, headings and rays round.

export interface Body { x: number; z: number; y: number; heading: number; vx: number; vz: number; }

export interface FarmHost {
  game: Game;
  world: World;
  avatar: Avatar;
  sound: Sound;
  player: Body;
  /** The line of sight through a point on the screen (-1..1). */
  ray(x: number, y: number): THREE.Ray;
  setPose(x: number, z: number, heading: number): void;
  /** Turns the camera (driving keeps it behind the cart). */
  setYaw(yaw: number): void;
  readonly yaw: number;
  /** Two full sacks are to go to town: the trip starts at the mill. */
  goToMandalay(): void;
}
