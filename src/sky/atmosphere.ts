import * as THREE from 'three';
import type { Lighting } from '../thazin/lighting';
import { Grass, type Lawn } from './grass';
import { updateGround } from './ground';
import { Lamps, updateWindows, type Lamp } from './lamps';
import { Rain } from './rain';
import { Roofs } from './roofs';
import { updateSeasons } from './seasons';
import { Snowfall } from './snowfall';
import { sky, updateSky } from './state';

export interface AtmosphereOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  lighting: Lighting;
  lawn: Lawn;
  lamps: Lamp[];
  /** The player's own figure, which is no roof against the rain. */
  hide: THREE.Object3D[];
}

/** Everything the clock and the weather change, for one page: call `update` once a frame. */
export function createAtmosphere(o: AtmosphereOptions) {
  const grass = new Grass(o.lawn);
  const rain = new Rain();
  const snow = new Snowfall();
  const roofs = new Roofs(o.renderer, o.scene);
  const lamps = new Lamps(o.lamps);
  o.scene.add(grass.group, rain.group, snow.group, lamps.group);
  for (const g of [grass.group, rain.group, snow.group, lamps.group, o.lighting.sky]) g.userData.moves = true;
  const hide = [...o.hide, grass.group, rain.group, snow.group, lamps.group, o.lighting.sky];
  let first = true;
  return {
    grass, rain, lamps,
    /** `minutes` is the page's game clock. Set `sky.sheltered` before calling when the player is indoors or in a bus. */
    update(dt: number, elapsed: number, focus: THREE.Vector3, minutes: number, inVehicle = false) {
      updateSky(minutes, dt);
      updateSeasons();
      updateGround(elapsed);
      updateWindows();
      o.lighting.update(dt, elapsed, focus);
      grass.update(elapsed, o.camera.position.x, o.camera.position.z, first ? 60 : 2);
      lamps.update(dt, focus.x, focus.z);
      roofs.update(dt, o.camera, hide);
      rain.update(elapsed, o.camera, o.lighting.fog.color, inVehicle);
      snow.update(dt, elapsed, o.camera, o.lighting.fog.color, inVehicle);
      first = false;
      return sky;
    },
  };
}
export type Atmosphere = ReturnType<typeof createAtmosphere>;
