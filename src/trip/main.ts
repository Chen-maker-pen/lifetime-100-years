import * as THREE from 'three';
import { Avatar } from '../thazin/avatar';
import { PLAYER_LOOK } from '../thazin/looks';
import { createAtmosphere } from '../sky/atmosphere';
import { nextWeather, override, overrideFrom, sky } from '../sky/state';
import { Lighting, type LightName } from '../thazin/lighting';
import { loadPlayer, LOCAL_PLAYER } from '../thazin/farm/save';
import { createTextures } from '../thazin/textures';
import '../thazin/thazin.css';
import { audio } from '../audio';
import { TripSound } from './audio';
import { createChapter } from './chapter';
import { cameraReach, frontZ, SHAPES, toWorld } from '../open/homefield';
import { BUS_ROUTE, homeField, SPOT } from './layout';
import { TripUI } from './ui';
import { createWorld } from './world';
import { DetailCuller } from '../city/detail';
import './trip.css';

// Chapter 3 page: its own map (village, river, bridge, Mandalay) with the
// same villager, sky and sounds as the street slice. Third-person camera
// that orbits by dragging; a click without a drag is "act on this".

const params = new URLSearchParams(location.search);
const dev = params.has('dev');
const container = document.querySelector<HTMLElement>('#world')!;

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch {
  document.querySelector('#next .my')!.textContent = 'WebGL 2 could not start. Turn on hardware acceleration and reload.';
  throw new Error('WebGL unavailable');
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const maxRatio = Math.min(window.devicePixelRatio || 1, 2);
let pixelRatio = Math.min(maxRatio, 1.25);
renderer.setPixelRatio(pixelRatio);
container.append(renderer.domElement);

const scene = new THREE.Scene();
const textures = createTextures();
const world = createWorld(scene, textures);
const lighting = new Lighting(renderer, scene, world.farm.lanterns, world.farm.lanternGlow, world.waterMaterial, { near: 36, far: 230, haze: 0.0019 });
overrideFrom(params);
const sound = new TripSound();
sound.setMode('day');
const ui = new TripUI();
ui.setPlayer(loadPlayer(LOCAL_PLAYER, { x: 0, z: 0, y: 0, heading: 0 }));
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 1800);
// the same villager as in the farm chapters: same shirt, longyi and hat
const me = new Avatar(PLAYER_LOOK);
scene.add(me.root);
const atmosphere = createAtmosphere({ renderer, scene, camera, lighting, lawn: world.lawn, lamps: world.lamps, hide: [me.root] });

const player = { x: SPOT.cart.x - 3, z: SPOT.cart.z - 3, y: 1.2, heading: 0, vx: 0, vz: 0 };
let yaw = -Math.PI / 2;
let pitch = -0.22;
let distance = 4.2;
let lookYaw = 0;
let lookPitch = 0;
let camLift = 0;
let camDist = distance;

function setPose(x: number, z: number, heading: number) {
  player.x = x;
  player.z = z;
  player.y = world.surface(x, z);
  player.vx = player.vz = 0;
  player.heading = heading;
  yaw = heading;
}

const chapter = createChapter({ scene, camera, world, sound, ui, me, player, dev, params, setPose });

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
resize();
window.addEventListener('resize', resize);

// ---------------------------------------------------------------------------
// Input: drag to look, click to act, WASD to walk.

const canvas = renderer.domElement;
const keys = new Set<string>();
let down: { x: number; y: number; moved: number; id: number } | null = null;
const ndc = (cx: number, cy: number) => [cx / window.innerWidth * 2 - 1, -(cy / window.innerHeight) * 2 + 1] as const;

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  down = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (down && e.pointerId === down.id) {
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    down.moved += Math.abs(dx) + Math.abs(dy);
    down.x = e.clientX;
    down.y = e.clientY;
    if (down.moved > 5) {
      if (chapter.camera().kind === 'eye') {
        lookYaw -= dx * 0.004;
        lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.004, -0.7, 0.6);
      } else {
        yaw -= dx * 0.005;
        pitch = THREE.MathUtils.clamp(pitch - dy * 0.004, -1.2, 0.35);
      }
      canvas.style.cursor = 'grabbing';
    }
    return;
  }
  const [x, y] = ndc(e.clientX, e.clientY);
  const hit = chapter.pointer(x, y, 'move', e.clientX, e.clientY);
  canvas.style.cursor = hit ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => chapter.pointer(9, 9, 'move'));
window.addEventListener('pointerup', (e) => {
  if (!down || e.pointerId !== down.id) return;
  const wasClick = down.moved <= 5;
  down = null;
  canvas.style.cursor = '';
  if (wasClick) {
    const [x, y] = ndc(e.clientX, e.clientY);
    chapter.pointer(x, y, 'down');
  }
});
canvas.addEventListener('wheel', (e) => {
  distance = THREE.MathUtils.clamp(distance * (1 + Math.sign(e.deltaY) * 0.1), 2, 16);
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) {
    if (e.code === 'Enter') chapter.key('Enter');
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  sound.unlock();
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  if (chapter.key(e.code)) return;
  if (e.code === 'KeyP') { stats = !stats; return; }
  if (e.code === 'KeyB') { ui.toggleBag(); return; }
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

const muteButton = document.querySelector<HTMLButtonElement>('#mute')!;
muteButton.addEventListener('click', () => {
  sound.unlock();
  muteButton.textContent = sound.toggleMute() ? 'Sound off' : 'Sound on';
  muteButton.blur();
});
document.querySelector('#home')!.addEventListener('click', () => chapter.leaving());
document.querySelector('#restart')!.addEventListener('click', () => location.reload());
const devPanel = document.querySelector<HTMLElement>('#dev')!;
devPanel.hidden = !dev;
let fast = false;
devPanel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => {
  b.blur();
  const k = b.dataset.dev!;
  if (k === 'fast') { fast = !fast; chapter.setFast(fast); b.textContent = fast ? '×1 time' : '×8 time'; return; }
  if (k === 'weather') { b.textContent = `Weather: ${nextWeather() ?? 'forecast'}`; return; }
  if (k === 'hour') { override.hour = (Math.floor(sky.hour) + 1) % 24; return; }
  chapter.devJump(k);
}));

// ---------------------------------------------------------------------------
// Simulation

const input = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b));

function walk(dt: number) {
  const startX = player.x;
  const startZ = player.z;
  if (chapter.drive.riding) {
    const wheel = !chapter.locked;
    chapter.drive.steer({
      go: wheel ? Math.sign(input('KeyW', 'KeyS') + input('ArrowUp', 'ArrowDown')) : 0,
      turn: wheel ? Math.sign(input('KeyA', 'KeyD') + input('ArrowLeft', 'ArrowRight')) : 0,
      handbrake: keys.has('Space'), push: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    });
    return;
  }
  if (!chapter.locked && !chapter.auto) {
    const f = input('KeyW', 'KeyS') + input('ArrowUp', 'ArrowDown');
    const s = input('KeyD', 'KeyA');
    yaw += input('ArrowLeft', 'ArrowRight') * 1.8 * dt;
    let mx = -Math.sin(yaw) * f + Math.cos(yaw) * s;
    let mz = -Math.cos(yaw) * f - Math.sin(yaw) * s;
    const L = Math.hypot(mx, mz);
    if (L > 0) { mx /= L; mz /= L; }
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const cycling = chapter.cycling;
    const speed = cycling ? (fast ? 9.5 : 6) : fast ? 3.8 : 2.0;
    const k = 1 - Math.exp(-dt * (cycling ? 2.2 : 10));
    player.vx += (mx * speed - player.vx) * k;
    player.vz += (mz * speed - player.vz) * k;
    const nx = player.x + player.vx * dt;
    const nz = player.z + player.vz * dt;
    // walls, trees and people stop a walker; a bicycle does not climb house steps either
    const open = (x: number, z: number) => world.walkable(x, z, player.y) && !chapter.inTheWay(x, z)
      && (!cycling || Math.abs(world.surface(x, z, player.y) - player.y) < 0.35);
    if (open(nx, player.z)) player.x = nx; else player.vx = 0;
    if (open(player.x, nz)) player.z = nz; else player.vz = 0;
    const moved = Math.hypot(player.x - startX, player.z - startZ);
    if (moved / Math.max(dt, 1e-4) > 0.2) {
      const want = Math.atan2(-(player.x - startX), -(player.z - startZ));
      player.heading += Math.atan2(Math.sin(want - player.heading), Math.cos(want - player.heading)) * (1 - Math.exp(-dt * 10));
    }
  }
}

const eye = new THREE.Vector3();
const pivot = new THREE.Vector3();
const look = new THREE.Vector3();
const back = new THREE.Vector3();
let reach = distance;
let lastFollowHeading = 0;
let lookedAt = 0;
let shownY = player.y;

function updateCamera(dt: number) {
  const mode = chapter.camera();
  if (mode.kind === 'eye') {
    const y = mode.yaw + lookYaw;
    const pch = mode.pitch + lookPitch;
    camera.position.copy(mode.pos);
    look.set(-Math.sin(y) * Math.cos(pch), Math.sin(pch), -Math.cos(y) * Math.cos(pch));
    camera.lookAt(look.add(camera.position));
    me.root.visible = false;
    if (Math.abs(camera.fov - 70) > 0.1) { camera.fov = 70; camera.updateProjectionMatrix(); }
    return;
  }
  lookYaw *= 0.9;
  lookPitch *= 0.9;
  me.root.visible = true;
  if (Math.abs(camera.fov - 60) > 0.1) { camera.fov = 60; camera.updateProjectionMatrix(); }
  // while riding or auto-walking, the camera swings slowly behind the character
  if (chapter.rideKind || chapter.auto || chapter.phase === 'lead') {
    const dh = Math.atan2(Math.sin(player.heading - lastFollowHeading), Math.cos(player.heading - lastFollowHeading));
    yaw += dh * 0.6;
  }
  // behind the wheel it settles straight behind the vehicle, unless you are looking about
  const driven = chapter.drive.riding;
  if (driven) {
    if (down) lookedAt = elapsed;
    if (elapsed - lookedAt > 0.8) yaw += Math.atan2(Math.sin(player.heading - yaw), Math.cos(player.heading - yaw)) * (1 - Math.exp(-dt * Math.min(3, Math.abs(driven.body.v) * 0.5)));
  }
  lastFollowHeading = player.heading;
  camLift += ((mode.lift ?? 0) - camLift) * (1 - Math.exp(-dt * 1.5));
  camDist += ((mode.distance ?? distance) - camDist) * (1 - Math.exp(-dt * 2));
  const p = pitch - camLift * 0.35;
  pivot.set(player.x, shownY + 1.5 + camLift, player.z);
  eye.set(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p));
  // stay on this side of walls and roofs
  back.copy(eye).negate();
  const allowed = chapter.riding ? camDist : cameraReach(world, pivot, back, camDist);
  if (allowed < reach) reach = allowed; else reach += (allowed - reach) * (1 - Math.exp(-dt * 5));
  me.root.visible = reach > 0.8 && driven?.kind !== 'car';
  camera.position.copy(pivot).addScaledVector(eye, -reach);
  const floor = world.surface(camera.position.x, camera.position.z, player.y + 1) + 0.4;
  if (camera.position.y < Math.max(floor, 0.5)) camera.position.y = Math.max(floor, 0.5);
  camera.lookAt(pivot);
}

const detail = new DetailCuller(scene);
let stats = params.has('stats');
const turbo = dev && params.has('turbo') ? Number(params.get('turbo')) || 6 : 1;
const statsEl = document.querySelector<HTMLElement>('#stats')!;
let frameAvg = 16.7;
let resTimer = 0;
let statsTimer = 0;
let last: number | undefined;
let elapsed = 0;
const focus = new THREE.Vector3();
let shownLight: LightName = 'day';

renderer.setAnimationLoop((now) => {
  const raw = last === undefined ? 16.7 : now - last;
  last = now;
  const dt = Math.min(raw / 1000, 0.05);
  elapsed += dt;
  const sx = player.x;
  const sz = player.z;
  walk(dt);
  let autoWalked = chapter.update(dt, elapsed);
  // ?dev&turbo runs the simulation several steps a frame (for slow test machines)
  for (let i = 1; i < turbo; i++) { elapsed += dt; autoWalked = chapter.update(dt, elapsed) || autoWalked; }
  chapter.setLook(lookYaw, lookPitch);
  const moved = Math.hypot(player.x - sx, player.z - sz);
  const speed = chapter.rideKind ? 0 : moved / Math.max(dt, 1e-4);
  const planted = me.update(dt, chapter.rideKind ? 0 : moved, speed > 20 ? 0 : speed, false);
  for (const _ of planted) sound.step(player.x < -40 && player.x > -66 && Math.abs(player.z) < 1.6 ? 'wood' : 'dirt', false, autoWalked ? 0.8 : 1);
  // steps and door sills are climbed, not jumped
  const rise = player.y - shownY;
  shownY = chapter.riding || Math.abs(rise) > 1.6 ? player.y : shownY + rise * (1 - Math.exp(-dt * 14));
  me.root.position.set(player.x, shownY + chapter.seat, player.z);
  me.root.rotation.set(0, player.heading, 0);
  const saddle = chapter.drive.saddle;
  if (saddle) { me.root.position.copy(saddle.pos); me.root.quaternion.copy(saddle.quat); }
  updateCamera(dt);
  focus.set(player.x, player.y, player.z);
  world.city.update(dt, player.x, player.z);
  // the same light for the hour as on the farm
  const inVehicle = chapter.rideKind === 'bus' || chapter.rideKind === 'coach' || chapter.rideKind === 'boat';
  sky.sheltered = inVehicle || world.room(player.x, player.y + 1, player.z) ? 1 : 0;
  atmosphere.update(dt, elapsed, focus, ui.minutes, inVehicle);
  world.city.setNight(sky.lamps);
  world.city.setWet(sky.wet);
  if (sky.light !== shownLight) { shownLight = sky.light; sound.setMode(sky.light === 'night' ? 'night' : 'day'); }
  world.waterMaterial.normalMap!.offset.set(elapsed * 0.004, -elapsed * 0.02);
  if (shotCam) { camera.position.set(shotCam[0], shotCam[1], shotCam[2]); camera.lookAt(shotCam[3], shotCam[4], shotCam[5]); }
  detail.update(dt, camera.position);
  renderer.render(scene, camera);
  // dynamic resolution keeps Safari near 60 fps
  frameAvg += (raw - frameAvg) * 0.05;
  resTimer += dt;
  if (resTimer > 2) {
    resTimer = 0;
    let next = pixelRatio;
    if (frameAvg > 21 && pixelRatio > 0.75) next = Math.max(0.75, pixelRatio - 0.25);
    else if (frameAvg < 13 && pixelRatio < maxRatio) next = Math.min(maxRatio, pixelRatio + 0.25);
    if (next !== pixelRatio) { pixelRatio = next; renderer.setPixelRatio(pixelRatio); renderer.setSize(window.innerWidth, window.innerHeight); }
  }
  statsTimer += dt;
  if (statsTimer > 0.25) {
    statsTimer = 0;
    statsEl.hidden = !stats;
    if (stats) {
      const info = renderer.info.render;
      statsEl.textContent = `${Math.round(1000 / frameAvg)} fps · ${info.calls} draws · ${Math.round(info.triangles / 1000)}k tris · ${pixelRatio.toFixed(2)}×`;
    }
  }
});

document.addEventListener('visibilitychange', () => { keys.clear(); last = undefined; });

// For automated checks.
let shotCam: number[] | null = null;
(window as unknown as { __trip: unknown }).__trip = {
  get chapter() { return chapter.debug; },
  get player() { return { ...player }; },
  get camera() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z }; },
  hold(code: string, on: boolean) { if (on) keys.add(code); else keys.delete(code); },
  setPose,
  /** Runs the world on by this many seconds without drawing. */
  simulate(seconds: number) { for (let t = 0; t < seconds; t += 0.05) { elapsed += 0.05; chapter.update(0.05, elapsed); } },
  walkable: world.walkable,
  route: BUS_ROUTE,
  /** Stands in front of the n-th roadside house, facing its steps, and says where its middle is. */
  house(n: number) {
    const h = homeField.homes[n];
    const s = SHAPES[h.kind];
    const at = toWorld(h, 0, frontZ(s) + s.steps * s.tread + 1.5);
    setPose(at.x, at.z, Math.atan2(at.x - h.x, at.z - h.z));
    return { ...h, room: homeField.room(h.x, player.y + s.floor + 1, h.z) };
  },
  /** Pins the camera at x,y,z looking at tx,ty,tz (null lets go). */
  shot(v: number[] | null) { shotCam = v; },
  setYaw(y: number, p = pitch) { yaw = y; pitch = p; },
  renderer,
  scene,
  sky,
  override,
  lighting,
  audio,
};
