import * as THREE from 'three';
import { openGame } from '../game';
import { Avatar } from '../thazin/avatar';
import { PLAYER_LOOK } from '../thazin/looks';
import { changePlayer } from '../who';
import { createAtmosphere } from '../sky/atmosphere';
import { nextWeather, override, overrideFrom, pickSeason, seasonPicked, SEASONS, sky, type Season } from '../sky/state';
import type { FarmHost } from '../thazin/farm/host';
import './theme.css';
import '../thazin/thazin.css';
import '../thazin/farm/farm.css';
import { HOUSE, START } from '../thazin/terrain';
import { lawnVersion } from '../thazin/lawn';
import { LIGHT_HOURS, lightFor, LIGHTS, Lighting, type LightName } from '../thazin/lighting';
import { STEP_UP } from '../thazin/physics';
import { wind } from '../thazin/world';
import { createTextures } from '../thazin/textures';
import { audio } from '../audio';
import { voices } from '../audio/voices';
import { TripSound } from './audio';
import { createChapter } from './chapter';
import { cameraReach, frontZ, SHAPES, toWorld } from '../open/homefield';
import { BUS_ROUTE, F, homeField, inFarm, toFarm, VILLAGE } from './layout';
import { TripUI } from './ui';
import { createWorld } from './world';
import { DetailCuller } from '../city/detail';
import { placeAll, rememberPlaces } from '../city/still';
import { MIRRORED } from '../mandalay/kit';
import './trip.css';
import './hud.css';
import { GameMenu } from './menu';
import { MoodMenu } from '../mood/menu';
import { playing } from '../mood/moods';
import { Guide } from '../guide';
import { setGrowth } from '../thazin/farm/rules';
import { boot } from '../boot';
import { quality, type QualityName } from './quality';

// The one page of the game: Thazin with the player's farm, five more villages,
// the river and Mandalay on one map, one body, one clock and one save. The
// camera orbits by dragging; a click without a drag is "act on this".

rememberPlaces();

const params = new URLSearchParams(location.search);
const dev = params.has('dev');
const container = document.querySelector<HTMLElement>('#world')!;

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: quality.name !== 'low', powerPreference: 'high-performance' });
} catch {
  boot.fail('ဒီ browser မှာ 3D ဖွင့်လို့မရဘူး။ browser settings မှာ hardware acceleration ဖွင့်ပြီး ပြန်စမ်းပါ', 'WebGL 2 could not start. Turn on hardware acceleration and reload');
  throw new Error('WebGL unavailable');
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const maxRatio = () => Math.min(window.devicePixelRatio || 1, quality.now.most);
let pixelRatio = Math.min(maxRatio(), 1.25);
renderer.setPixelRatio(pixelRatio);
container.append(renderer.domElement);

const scene = new THREE.Scene();
const textures = createTextures();
// a new game begins on the lane by the family house, at half past six in the morning
if (playing.grow) setGrowth(playing.grow);
const game = openGame({ x: START.x, z: START.z, y: 0, heading: START.heading });
if (game.fresh) playing.begin?.(game);
const me = new Avatar(PLAYER_LOOK);
/** Hats taken off for the roof of a car. */
let indoors: THREE.Object3D[] | null = null;
me.who = 'ကိုယ်တိုင်';
Avatar.me = me;
Avatar.eye = new THREE.Vector3();
scene.add(me.root);
const world = createWorld(scene, textures, me);
const lighting = new Lighting(renderer, scene, world.farm.lanterns, world.farm.lanternGlow, world.waterMaterial, { near: 36, far: 230, haze: 0.0019 });
overrideFrom(params);
const sound = new TripSound();
const ui = new TripUI();
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 1800);
const atmosphere = createAtmosphere({ renderer, scene, camera, lighting, lawn: world.lawn, lamps: world.lamps, hide: [me.root] });

// lamps, lights and the sky are seen in the moat and in Taungthaman Lake
for (const o of [atmosphere.lamps.group, lighting.sky, lighting.sun, lighting.wide, lighting.hemi, ...world.farm.lanterns.map((l) => l.light)]) o.traverse((q) => q.layers.enable(MIRRORED));

const player = { x: 0, z: 0, y: 1.2, heading: 0, vx: 0, vz: 0 };
let yaw = -Math.PI / 2;
let pitch = -0.22;
let distance = 4.2;
let lookYaw = 0;
let lookPitch = 0;
let camLift = 0;
let camDist = distance;

/** Stands the player at a spot, on the floor nearest below `feet`. */
function setPose(x: number, z: number, heading: number, feet?: number) {
  player.x = x;
  player.z = z;
  player.y = world.surface(x, z, feet);
  player.vx = player.vz = 0;
  player.heading = heading;
  yaw = heading;
}

// The farm works in its own metres, and lies turned half round in this map.
const ray = new THREE.Raycaster();
const rayAt = new THREE.Vector2();
const farm: Omit<FarmHost, 'goToMandalay'> = {
  game, world: world.farm, avatar: me, sound,
  player: {
    get x() { return VILLAGE.x - player.x; }, set x(v) { player.x = VILLAGE.x - v; },
    get z() { return VILLAGE.z - player.z; }, set z(v) { player.z = VILLAGE.z - v; },
    get y() { return player.y - VILLAGE.y; }, set y(v) { player.y = v + VILLAGE.y; },
    get heading() { return player.heading - Math.PI; }, set heading(v) { player.heading = v + Math.PI; },
    get vx() { return -player.vx; }, set vx(v) { player.vx = -v; },
    get vz() { return -player.vz; }, set vz(v) { player.vz = -v; },
  },
  ray(x, y) {
    ray.setFromCamera(rayAt.set(x, y), camera);
    const { origin: o, direction: d } = ray.ray;
    o.set(VILLAGE.x - o.x, o.y - VILLAGE.y, VILLAGE.z - o.z);
    d.set(-d.x, d.y, -d.z);
    return ray.ray;
  },
  setPose(x, z, heading) { const q = F(x, z); setPose(q.x, q.z, heading + Math.PI); },
  setYaw(v) { yaw = v + Math.PI; },
  get yaw() { return yaw - Math.PI; },
};

const chapter = createChapter({ game, farm, scene, camera, world, sound, ui, me, player, dev, params, setPose });
{
  // back where the game was left, or on the nearest open ground
  const { pose } = game.player;
  const q = F(pose.x, pose.z);
  const feet = pose.y + VILLAGE.y;
  let at = q;
  for (let i = 0; i < 400 && !world.walkable(at.x, at.z, world.surface(at.x, at.z, feet)); i++) {
    const a = i * 2.4;
    at = { x: q.x + Math.cos(a) * i * 0.1, z: q.z + Math.sin(a) * i * 0.1 };
  }
  setPose(at.x, at.z, pose.heading + Math.PI, feet);
  if (dev && params.get('chapter') === '2' && !game.player.story.tutorialDone) chapter.farm.devStart();
  const start = params.get('start');
  if (dev && start) setTimeout(() => chapter.devJump(start), 50);
}

// ---------------------------------------------------------------------------
// Views: over the shoulder, through the eyes, and taking aim

const viewSelect = document.querySelector<HTMLSelectElement>('#view')!;
const lightSelect = document.querySelector<HTMLSelectElement>('#light')!;
const eyeDot = document.querySelector<HTMLElement>('#fp-dot')!;
const reticle = document.querySelector<HTMLElement>('#aim-reticle')!;
const minimap = document.querySelector<HTMLElement>('#minimap')!;
let view: 'first' | 'third' = params.get('view') === 'first' ? 'first' : 'third';
let aimKey = false;
let aimMouse = false;
/** On foot, where these views belong; vehicles bring their own. */
const afoot = () => !chapter.rideKind && !chapter.farm.riding;
const aiming = () => (aimKey || aimMouse) && afoot();
const throughEyes = () => view === 'first' && afoot();

function setView(next: 'first' | 'third') {
  view = next;
  viewSelect.value = next;
}
setView(view);

// With a gun in hand (src/mood/types.ts, Shooter) the mouse is caught and turns the head.
let armed = false;
let viewBefore = view;
let insideBefore = false;
const caught = () => document.pointerLockElement === canvas;
function catchMouse() {
  try { void Promise.resolve(canvas.requestPointerLock() as unknown).catch(() => {}); } catch { /* not allowed here: dragging looks about instead */ }
}
/** Takes the everyday view away while there is a gun, and gives it back after. */
function arm() {
  const on = !!chapter.shooter;
  if (on === armed) return;
  armed = on;
  aimKey = aimMouse = false;
  if (on) { viewBefore = view; insideBefore = chapter.drive.inside; setView('first'); pitch = 0; catchMouse(); } else {
    setView(viewBefore);
    pitch = THREE.MathUtils.clamp(pitch, -0.6, 0.2);
    if (caught()) document.exitPointerLock();
    if (chapter.drive.inside !== insideBefore) chapter.drive.toggleView();
  }
}
viewSelect.addEventListener('change', () => { setView(viewSelect.value === 'first' ? 'first' : 'third'); viewSelect.blur(); });

/** The Light menu: shows the world at that time of day without touching the clock, until the clock's own light changes. */
function pickLight(name: LightName) {
  override.hour = LIGHT_HOURS[name];
  lightSelect.value = name;
}
lightSelect.addEventListener('change', () => { pickLight(lightSelect.value as LightName); lightSelect.blur(); });

/** The Season menu: seasons come round by themselves unless one is picked to stay. The choice is kept in this browser. */
const SEASON_NAMES: Record<Season, [string, string]> = {
  hot: ['နွေရာသီ ရောက်ပြီ', 'The hot season is here'], rainy: ['မိုးရာသီ ရောက်ပြီ', 'The rains are here'], snow: ['ဆောင်းရာသီ ရောက်ပြီ၊ နှင်းတွေ ကျနေပြီ', 'Winter is here, and it is snowing'],
};
const seasonSelect = document.querySelector<HTMLSelectElement>('#season')!;
const SEASON_KEY = 'lifetime.v1.season';
if (!params.has('season')) {
  try {
    const kept = localStorage.getItem(SEASON_KEY) as Season | null;
    if (kept && SEASONS.includes(kept)) pickSeason(kept);
  } catch { /* storage blocked */ }
}
seasonSelect.value = seasonPicked() ?? '';
let shownSeason: Season | null = null;
seasonSelect.addEventListener('change', () => {
  pickSeason((seasonSelect.value || null) as Season | null, true);
  try { localStorage.setItem(SEASON_KEY, seasonSelect.value); } catch { /* storage blocked */ }
  seasonSelect.blur();
});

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

// each button by itself: pointer events only tell of the first one down
canvas.addEventListener('mousedown', (e) => {
  const gun = chapter.shooter;
  if (!gun) return;
  if (!caught()) catchMouse();
  if (e.button === 0) gun.trigger(true);
  if (e.button === 2) gun.sights(true);
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) chapter.shooter?.trigger(false); if (e.button === 2) chapter.shooter?.sights(false); });
function turnHead(dx: number, dy: number) {
  // the odd wild jump some browsers report is not a turn of the head
  if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
  const k = 0.0021 * (chapter.shooter?.steady ?? 1) * Math.tan(camera.fov * Math.PI / 360) / Math.tan(37 * Math.PI / 180);
  yaw -= dx * k;
  pitch = THREE.MathUtils.clamp(pitch - dy * k, -1.45, 1.35);
}
canvas.addEventListener('mousemove', (e) => { if (armed && caught()) turnHead(e.movementX, e.movementY); });

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (armed) { if (e.button === 0 && !caught()) { down = { x: e.clientX, y: e.clientY, moved: 9, id: e.pointerId }; } return; }
  if (e.button === 2) { aimMouse = true; return; }
  down = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (armed) {
    if (down && !caught()) { turnHead(e.clientX - down.x, e.clientY - down.y); down.x = e.clientX; down.y = e.clientY; }
    return;
  }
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
        const slow = aiming() ? 0.3 : 1;
        yaw -= dx * 0.005 * slow;
        pitch = THREE.MathUtils.clamp(pitch - dy * 0.004 * slow, -1.2, throughEyes() ? 1.1 : 0.35);
      }
      canvas.style.cursor = 'grabbing';
    }
    return;
  }
  if (aimMouse) { yaw -= e.movementX * 0.0011; pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0011, -1.2, 0.35); }
  const [x, y] = ndc(e.clientX, e.clientY);
  const hit = chapter.pointer(x, y, 'move', e.clientX, e.clientY);
  canvas.style.cursor = hit ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => chapter.pointer(9, 9, 'move'));
window.addEventListener('pointerup', (e) => {
  if (e.button === 2) aimMouse = false;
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
  if (chapter.shooter) { chapter.shooter.wheel(Math.sign(e.deltaY)); e.preventDefault(); return; }
  distance = THREE.MathUtils.clamp(distance * (1 + Math.sign(e.deltaY) * 0.1), 2, 16);
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement) return;
  if (e.target instanceof HTMLInputElement) {
    if (e.code === 'Enter') chapter.key('Enter');
    return;
  }
  if (!boot.over) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  sound.unlock();
  if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Slash') e.preventDefault();
  if (e.repeat) return;
  if (menu.key(e.code)) return;
  if (!chapter.asleep && !moodMenu.isOpen && guide.key(e.code)) return;
  if (!chapter.asleep && moodMenu.key(e.code)) return;
  if (armed && e.code === 'KeyV') { setView(view === 'first' ? 'third' : 'first'); return; }
  if (armed && e.code === 'KeyF') { chapter.shooter?.sights(true); return; }
  if (chapter.key(e.code)) return;
  if (chapter.asleep) return;
  if (e.code === 'Escape') { if (ui.bagOpen) ui.toggleBag(); else menu.open(); return; }
  if (e.code === 'KeyP') { stats = !stats; return; }
  if (e.code === 'KeyB') { ui.toggleBag(); return; }
  if (e.code === 'KeyV') { setView(view === 'first' ? 'third' : 'first'); return; }
  if (e.code === 'KeyF') { aimKey = true; return; }
  if (e.code === 'KeyL') { pickLight(LIGHTS[(LIGHTS.indexOf(lightSelect.value as LightName) + 1) % LIGHTS.length]); return; }
  if (dev && e.code === 'KeyT') { skip(e.shiftKey ? 1440 : 360); return; }
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyF') { aimKey = false; chapter.shooter?.sights(false); }
  chapter.keyUp(e.code);
});
window.addEventListener('blur', () => { keys.clear(); chapter.shooter?.trigger(false); chapter.shooter?.sights(false); aimKey = aimMouse = false; chapter.keyUp('KeyE'); chapter.keyUp('Space'); });

const muteButton = document.querySelector<HTMLButtonElement>('#mute')!;
muteButton.addEventListener('click', () => {
  sound.unlock();
  muteButton.setAttribute('aria-checked', String(!sound.toggleMute()));
  muteButton.blur();
});
const voicesButton = document.querySelector<HTMLButtonElement>('#voices')!;
const showVoices = () => { voicesButton.setAttribute('aria-checked', String(voices.on)); };
showVoices();
voicesButton.addEventListener('click', () => {
  sound.unlock();
  voices.toggle();
  showVoices();
  voicesButton.blur();
});
const press = (id: string, fn: (b: HTMLButtonElement) => void) => {
  const b = document.querySelector<HTMLButtonElement>(id)!;
  b.addEventListener('click', () => { fn(b); b.blur(); });
};
press('#sleep', () => { chapter.pause(false); chapter.sleep(); });
press('#wake', () => chapter.wake());
press('#save', () => { chapter.persist(); ui.toast(game.frozen ? 'စမ်းသပ်ဆန်နဲ့ဆို မသိမ်းဘူး · Nothing is saved while testing' : 'သိမ်းပြီးပါပြီ · Saved', !game.frozen); });
// back to the last save: whatever happened since is dropped
press('#load', () => { game.freeze(); location.reload(); });
const menu = new GameMenu({
  onOpen: () => { keys.clear(); if (caught()) document.exitPointerLock(); },
  now: () => ({ ...chapter.seen.goal, ...ui.standing(game.money, game.minutes, game.player.timeWallet) }),
});
const moodMenu = new MoodMenu({
  fresh: game.fresh,
  save: () => chapter.persist(), forget: () => game.freeze(), restart: () => game.restart(),
  onOpen: () => keys.clear(),
});
const guide = new Guide({
  camera, fresh: game.fresh, force: params.has('guide'), never: dev,
  ground: (x, z) => world.surface(x, z),
  way: (to) => chapter.wayTo(to),
  held: (code) => keys.has(code),
  onOpen: () => keys.clear(),
});
press('#guide', () => guide.open());
press('#who', () => void changePlayer(() => chapter.persist()));
let sure = 0;
press('#new', (b) => {
  if (performance.now() - sure < 4000) { game.restart(); return; }
  sure = performance.now();
  const was = b.innerHTML;
  b.textContent = 'အကုန်ဖျက်မလား · Erase and restart?';
  setTimeout(() => { b.innerHTML = was; }, 4000);
});

/** Dev: lets time pass. */
function skip(minutes: number) {
  game.pass(minutes);
  chapter.persist();
  ui.toast(`Dev: +${minutes / 60} h`, true);
}
const devPanel = document.querySelector<HTMLElement>('#dev')!;
devPanel.hidden = !dev;
let fast = false;
devPanel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => {
  b.blur();
  const k = b.dataset.dev!;
  if (k === 'fast') { fast = !fast; chapter.setFast(fast); b.textContent = fast ? '×1 time' : '×8 time'; return; }
  if (k === 'weather') { b.textContent = `Weather: ${nextWeather() ?? 'forecast'}`; return; }
  if (k === 'hour') { override.hour = (Math.floor(sky.hour) + 1) % 24; return; }
  if (k === 'sixhours') { skip(360); return; }
  if (k === 'day') { skip(1440); return; }
  if (k === 'chapter2') { chapter.farm.devStart(); return; }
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
  const f = input('KeyW', 'KeyS') + input('ArrowUp', 'ArrowDown');
  const s = input('KeyD', 'KeyA');
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  yaw += input('ArrowLeft', 'ArrowRight') * 1.8 * dt * (aiming() ? 0.5 : 1);
  if (chapter.move(dt, { forward: f, strafe: s, run })) return;
  if (!chapter.locked && !chapter.auto) {
    let mx = -Math.sin(yaw) * f + Math.cos(yaw) * s;
    let mz = -Math.cos(yaw) * f - Math.sin(yaw) * s;
    const L = Math.hypot(mx, mz);
    if (L > 0) { mx /= L; mz /= L; }
    const cycling = chapter.cycling;
    let speed = cycling ? (run ? 9.5 : 6) : aiming() ? 1.2 : run ? 3.8 : 2.0;
    const under = world.footing(player.x, player.z, player.y);
    if (under.kind === 'water') speed *= 0.55;
    if (under.stairs) speed *= 0.8;
    speed *= chapter.pace;
    const k = 1 - Math.exp(-dt * (cycling ? 2.2 : 10));
    player.vx += (mx * speed - player.vx) * k;
    player.vz += (mz * speed - player.vz) * k;
    const nx = player.x + player.vx * dt;
    const nz = player.z + player.vz * dt;
    // walls, trees and people stop a walker; a bicycle does not climb house steps either
    const open = (x: number, z: number) => world.walkable(x, z, player.y) && !chapter.inTheWay(x, z)
      && (cycling ? Math.abs(world.surface(x, z, player.y) - player.y) < 0.35 : !inFarm(x, z) || world.surface(x, z, player.y) <= player.y + STEP_UP);
    if (open(nx, player.z)) player.x = nx; else player.vx = 0;
    if (open(player.x, nz)) player.z = nz; else player.vz = 0;
    const moved = Math.hypot(player.x - startX, player.z - startZ);
    if (throughEyes() || aiming() || armed) player.heading = yaw;
    else if (moved / Math.max(dt, 1e-4) > 0.2) {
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
const walls = new THREE.Raycaster();

function setFov(want: number, dt: number) {
  const next = Math.abs(camera.fov - want) < 0.1 ? want : camera.fov + (want - camera.fov) * (1 - Math.exp(-dt * 12));
  if (next === camera.fov) return;
  camera.fov = next;
  camera.updateProjectionMatrix();
}

/** From the driver's seat the view is as wide as it takes to have both door mirrors in it, whatever the window's shape. */
const seat = () => (chapter.drive.riding?.kind === 'car' ? Math.min(84, Math.max(68, 2 * Math.atan(1.3 / camera.aspect) * 180 / Math.PI)) : 68);

/** How fast the player is being driven along, 0..1: the view widens and trembles with it. */
function rush() {
  const st = chapter.drive.state;
  return st && st.kind !== 'trishaw' ? Math.min(1, Math.max(0, Math.abs(st.speed) - 7) / 24 + st.boost * 0.3) : 0;
}
function shudder(share: number) {
  const k = (rush() ** 2 * 0.022 + chapter.drive.jolt * 0.16) * share;
  if (k < 1e-4) return;
  camera.position.x += Math.sin(elapsed * 47) * k;
  camera.position.y += Math.sin(elapsed * 61 + 1.3) * k * 0.8;
  camera.rotateZ(Math.sin(elapsed * 39 + 0.4) * k * 0.25);
}

/**
 * How far back the camera may stand when it would look through the family house's door:
 * in the doorway, or a step behind it, not deep in the room with the wall filling the view.
 */
function doorwayReach() {
  if (chapter.riding || !inFarm(player.x, player.z)) return Infinity;
  const f = toFarm(player.x, player.z);
  if (f.x < HOUSE.x0 || f.x > HOUSE.x1 + 3 || f.z < HOUSE.z0 || f.z > HOUSE.z1) return Infinity;
  // farm coordinates lie turned half round, so the way back from the player is -back.x
  const cross = (HOUSE.wallX - f.x) / -back.x;
  return cross > 0 ? Math.max(1.9, cross - 0.2) : Infinity;
}

/** Behind a gun: through the eyes, or over the shoulder, on foot or on wheels. */
function gunCamera(gun: NonNullable<typeof chapter.shooter>, dt: number) {
  const ride = chapter.drive.riding;
  eyeDot.hidden = reticle.hidden = true;
  minimap.classList.toggle('hidden', gun.fov !== null && gun.fov < 40);
  const sighted = gun.fov !== null;
  const eyes = (view === 'first' && !gun.behind) || (sighted && gun.fov! < 40);
  if (ride && chapter.drive.inside !== eyes) chapter.drive.toggleView();
  // the head turns with the vehicle
  if (ride) yaw += Math.atan2(Math.sin(player.heading - lastFollowHeading), Math.cos(player.heading - lastFollowHeading));
  lastFollowHeading = player.heading;
  setFov(gun.fov ?? (eyes ? 74 : 62), dt);
  look.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  if (eyes) {
    if (ride) camera.position.copy(chapter.drive.eye!); else camera.position.set(player.x - Math.sin(yaw) * 0.08, shownY + 1.58 + me.bob * 0.5 - gun.low, player.z - Math.cos(yaw) * 0.08);
    me.root.visible = false;
  } else {
    const shoulder = ride ? 0 : sighted ? 0.42 : 0.55;
    pivot.set(player.x + Math.cos(yaw) * shoulder, shownY + (ride ? 1.9 : 1.62 - gun.low), player.z - Math.sin(yaw) * shoulder);
    back.copy(look).negate();
    const want = ride ? (ride.kind === 'car' ? 6.2 : 4.4) : sighted ? 1.3 : 2.3;
    reach = Math.min(cameraReach(world, pivot, back, want), reach + dt * 6);
    camera.position.copy(pivot).addScaledVector(back, reach);
    camera.position.y = Math.max(camera.position.y, world.surface(camera.position.x, camera.position.z, player.y + 1) + 0.25);
    me.root.visible = reach > 0.7;
  }
  camera.lookAt(look.add(camera.position));
  if (ride) shudder(0.3);
}

function updateCamera(dt: number) {
  arm();
  if (chapter.shooter) { gunCamera(chapter.shooter, dt); return; }
  const mode = chapter.camera();
  const aim = aiming();
  const eyes = throughEyes() && mode.kind === 'follow';
  eyeDot.hidden = !eyes || aim;
  reticle.hidden = !aim;
  minimap.classList.toggle('hidden', aim);
  if (mode.kind === 'eye') {
    const y = mode.yaw + lookYaw;
    const pch = mode.pitch + lookPitch;
    camera.position.copy(mode.pos);
    look.set(-Math.sin(y) * Math.cos(pch), Math.sin(pch), -Math.cos(y) * Math.cos(pch));
    camera.lookAt(look.add(camera.position));
    me.root.visible = false;
    if (chapter.drive.riding) { setFov(seat() + rush() * 11, dt); shudder(0.4); } else setFov(70, 1);
    return;
  }
  if (mode.kind === 'still') {
    camera.position.copy(mode.pos);
    camera.lookAt(mode.at);
    me.root.visible = true;
    eyeDot.hidden = reticle.hidden = true;
    setFov(50, 1);
    return;
  }
  lookYaw *= 0.9;
  lookPitch *= 0.9;
  me.root.visible = true;
  setFov(eyes ? (aim ? 56 : 74) : aim ? 50 : 60 + rush() * 15, dt);
  if (eyes) {
    const ahead = aim ? 0.18 : 0.08;
    camera.position.set(player.x - Math.sin(yaw) * ahead, shownY + 1.58 + me.bob * 0.5, player.z - Math.cos(yaw) * ahead);
    look.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(look.add(camera.position));
    me.root.visible = false;
    lastFollowHeading = player.heading;
    return;
  }
  // while riding or auto-walking, the camera swings slowly behind the character
  if (chapter.rideKind || chapter.auto || chapter.phase === 'lead') {
    const dh = Math.atan2(Math.sin(player.heading - lastFollowHeading), Math.cos(player.heading - lastFollowHeading));
    yaw += dh * (0.6 - 0.4 * (chapter.drive.riding?.body.drift ?? 0));
  }
  // behind the wheel it settles straight behind the vehicle, unless you are looking about
  const driven = chapter.drive.riding;
  if (driven) {
    if (down) lookedAt = elapsed;
    // in a drift it looks where the vehicle is going, so that its flank comes into view
    const b = driven.body;
    const behind = player.heading - (b.drift > 0.05 ? Math.atan2(b.slide, Math.max(4, b.v)) * 0.75 * b.drift : 0);
    if (elapsed - lookedAt > 0.8) yaw += Math.atan2(Math.sin(behind - yaw), Math.cos(behind - yaw)) * (1 - Math.exp(-dt * Math.min(3, Math.abs(driven.body.v) * 0.5)));
  }
  lastFollowHeading = player.heading;
  camLift += ((mode.lift ?? 0) - camLift) * (1 - Math.exp(-dt * 1.5));
  camDist += ((aim ? 1.7 : Math.min(mode.distance ?? distance, doorwayReach())) - camDist) * (1 - Math.exp(-dt * (aim ? 12 : 2)));
  const p = pitch - camLift * 0.35;
  // taking aim, the camera comes in over the right shoulder
  const shoulder = aim ? 0.55 : 0;
  pivot.set(player.x + Math.cos(yaw) * shoulder, shownY + (aim ? 1.6 : 1.5) + camLift, player.z - Math.sin(yaw) * shoulder);
  eye.set(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p));
  // stay on this side of walls and roofs
  back.copy(eye).negate();
  let allowed = chapter.riding ? camDist : cameraReach(world, pivot, back, camDist);
  if (world.farmyard.visible) {
    // the farm's house, hut, mill and stalls are drawn, not measured: look for their walls and roofs
    walls.set(pivot, back);
    walls.far = allowed + 0.3;
    const hit = walls.intersectObjects(world.farm.occluders, false)[0];
    if (hit) allowed = Math.min(allowed, Math.max(0.35, hit.distance - 0.3));
  }
  if (allowed < reach) reach = allowed; else reach += (allowed - reach) * (1 - Math.exp(-dt * 5));
  me.root.visible = reach > 0.8;
  camera.position.copy(pivot).addScaledVector(eye, -reach);
  const floor = world.surface(camera.position.x, camera.position.z, player.y + 1) + 0.4;
  if (camera.position.y < Math.max(floor, 0.5)) camera.position.y = Math.max(floor, 0.5);
  if (aim) camera.lookAt(look.copy(camera.position).add(eye)); else camera.lookAt(pivot);
  if (driven) shudder(1);
}

const detail = new DetailCuller(scene);
detail.quality = quality.now;
const qualitySelect = document.querySelector<HTMLSelectElement>('#quality')!;
qualitySelect.value = quality.name;
/** Takes up what the Graphics menu says now. */
function requality() {
  detail.quality = quality.now;
  detail.strict = 1;
  qualitySelect.value = quality.name;
  ceilingFor = calm = 0;
  setRatio(Math.min(maxRatio(), 1.25));
}
function setRatio(next: number) {
  pixelRatio = next;
  renderer.setPixelRatio(next);
  renderer.setSize(window.innerWidth, window.innerHeight);
}
qualitySelect.addEventListener('change', () => { quality.set(qualitySelect.value as QualityName); requality(); qualitySelect.blur(); });
let shadowTurn = 0;
let stats = params.has('stats');
const turbo = dev && params.has('turbo') ? Number(params.get('turbo')) || 6 : 1;
const statsEl = document.querySelector<HTMLElement>('#stats')!;
let frameAvg = 16.7;
let resTimer = 0;
/** Turns of two seconds in a row at the screen's full speed. */
let calm = 0;
/** The sharpness that this computer keeps up with, once found, and for how many more turns that holds. */
let ceiling = Infinity;
let ceilingFor = 0;
let statsTimer = 0;
let last: number | undefined;
let elapsed = 0;
const focus = new THREE.Vector3();
let shownLight: LightName | null = null;
let clockLight = lightFor(game.minutes % 1440 / 60);
/** It stays night for whoever is in bed, though the clock is at the morning already. */
let inBed = false;
let lawnSeen = lawnVersion.n;

// The loading screen stays until the models that are asked for at the start have come, but not for ever.
let asked = 0, came = 0, quietSince = 0, shownFrames = 0;
const began = performance.now();
const loads = THREE.DefaultLoadingManager;
loads.onStart = loads.onProgress = (_url, done, all) => { came = done; asked = all; if (done < all) quietSince = 0; };
function settle(now: number) {
  shownFrames++;
  boot.progress(0.55 + 0.45 * (asked ? came / asked : 0), 'ရွာနဲ့ လူတွေကို နေရာချနေတယ်…', 'Setting out the village and its people…');
  if (came < asked) quietSince = 0; else quietSince ||= now;
  if ((shownFrames > 5 && quietSince && now - quietSince > 500) || performance.now() - began > 25000) boot.done();
}

function frame(now: number) {
  // ready, and waiting behind the film: the machine is the film's until it ends
  if (boot.ready && !boot.over) { last = undefined; return; }
  const raw = last === undefined ? 16.7 : now - last;
  last = now;
  const dt = Math.min(raw / 1000, 0.05);
  elapsed += dt;
  wind.value = elapsed;
  chapter.pause(menu.isOpen || moodMenu.isOpen || guide.isOpen || !boot.over);
  const sx = player.x;
  const sz = player.z;
  walk(dt);
  // what people look at when they look at the player
  Avatar.eye!.set(player.x, player.y + (chapter.riding ? 1.3 : 1.55), player.z);
  let autoWalked = chapter.update(dt, elapsed);
  // ?dev&turbo runs the simulation several steps a frame (for slow test machines)
  for (let i = 1; i < turbo; i++) { elapsed += dt; autoWalked = chapter.update(dt, elapsed) || autoWalked; }
  chapter.setLook(lookYaw, lookPitch);
  const moved = Math.hypot(player.x - sx, player.z - sz);
  const speed = chapter.rideKind ? 0 : moved / Math.max(dt, 1e-4);
  const under = world.footing(player.x, player.z, player.y);
  const planted = me.update(dt, chapter.rideKind ? 0 : moved, speed > 20 ? 0 : speed, under.stairs);
  for (const _ of planted) sound.step(under.kind, under.stairs, autoWalked ? 0.8 : speed > 2.8 ? 1.25 : 1);
  // steps and door sills are climbed, not jumped
  const rise = player.y - shownY;
  shownY = chapter.riding || Math.abs(rise) > 1.6 ? player.y : shownY + rise * (1 - Math.exp(-dt * 14));
  me.root.position.set(player.x, shownY + chapter.seat, player.z);
  me.root.rotation.set(0, player.heading, 0);
  const saddle = chapter.bed ?? chapter.drive.saddle;
  if (saddle) { me.root.position.copy(saddle.pos); me.root.quaternion.copy(saddle.quat); }
  const riding = chapter.bed ? null : chapter.drive.saddle;
  me.root.scale.setScalar(riding?.size ?? 1);
  // no room for a hat under the roof of a car
  if (riding?.roof) {
    const off = indoors ??= [];
    me.root.traverse((o) => { if (o.visible && /^(Hat|Brimmed|Kit)/.test(o.name)) { o.visible = false; if (!off.includes(o)) off.push(o); } });
  } else if (indoors) { for (const o of indoors) o.visible = true; indoors = null; }
  updateCamera(dt);
  focus.set(player.x, player.y, player.z);
  world.city.update(dt, player.x, player.z);
  // the same light for the hour as on the farm
  const inVehicle = chapter.rideKind === 'bus' || chapter.rideKind === 'coach' || chapter.rideKind === 'boat';
  sky.sheltered = inVehicle || world.room(player.x, player.y + 1, player.z) ? 1 : 0;
  if (lawnSeen !== lawnVersion.n) { lawnSeen = lawnVersion.n; atmosphere.grass.replant(); }
  // a light picked by hand lasts until the clock reaches the next one
  const due = lightFor(game.minutes % 1440 / 60);
  if (due !== clockLight) { clockLight = due; if (!params.has('hour')) override.hour = null; }
  if (inBed !== !!chapter.bed) {
    inBed = !inBed;
    override.hour = inBed ? 22 : params.has('hour') ? Number(params.get('hour')) : null;
  }
  atmosphere.update(dt, elapsed, focus, game.minutes, inVehicle);
  if (sky.season !== shownSeason) {
    if (shownSeason) ui.toast(SEASON_NAMES[sky.season].join(' · '), true);
    shownSeason = sky.season;
  }
  world.city.setNight(sky.lamps);
  world.city.setWet(sky.wet);
  world.clock.value = game.minutes;
  world.landmarks.setNight(sky.lamps);
  world.landmarks.update(dt, elapsed, player.x, player.z, camera.position);
  // from the hilltop the haze thins, and the whole city is in sight
  lighting.clear = world.landmarks.lofty(camera.position.y);
  if (sky.light !== shownLight) { shownLight = sky.light; lightSelect.value = sky.light; }
  world.waterMaterial.normalMap!.offset.set(elapsed * 0.004, -elapsed * 0.02);
  if (chapter.sway) camera.rotateZ(chapter.sway);
  chapter.view(camera);
  if (shotCam) { camera.position.set(shotCam[0], shotCam[1], shotCam[2]); camera.lookAt(shotCam[3], shotCam[4], shotCam[5]); }
  const lite = chapter.lite;
  detail.lite = lite;
  // the sharp shadows not in every frame, which hardly anybody notices
  const every = Math.max(lite ? 2 : 1, quality.now.shadows);
  lighting.sun.shadow.autoUpdate = every === 1;
  if (every > 1 && ++shadowTurn >= every) { shadowTurn = 0; lighting.sun.shadow.needsUpdate = true; }
  detail.update(dt, camera.position);
  camera.updateMatrixWorld();
  guide.update(dt, { x: player.x, z: player.z, yaw, ...chapter.seen }, menu.isOpen || moodMenu.isOpen || guide.isOpen);
  placeAll(scene);
  // the big map covers everything
  if (chapter.seen.mapOpen && boot.over) return;
  if (!lite && quality.now.mirror) world.landmarks.mirror.render(renderer, scene, camera, elapsed, sky.rain);
  chapter.drive.reflect(renderer, frameAvg > 21);
  renderer.render(scene, camera);
  // dynamic resolution keeps Safari near 60 fps. A hitch, such as something loading, counts as one slow frame, no more.
  frameAvg += (Math.min(raw, 60) - frameAvg) * 0.05;
  resTimer += dt;
  const least = Math.min(lite ? 0.6 : 0.75, quality.now.least);
  if (boot.over && elapsed > 10 && !document.hidden && quality.watch(dt, frameAvg, pixelRatio > least)) {
    requality();
    renderer.render(scene, camera);
    ui.toast('ပိုချောအောင် ရုပ်ထွက်ကို လျှော့ထားတယ်။ Esc ထဲက ဆက်တင်မှာ ပြောင်းလို့ရတယ် · Graphics turned down to run smoothly. Change it in Settings (Esc)', true);
  }
  if (resTimer > (lite ? 1 : 2) && elapsed > 6) {
    resTimer = 0;
    calm = frameAvg < 17.6 ? calm + 1 : 0;
    let next = pixelRatio;
    if (frameAvg > 21) {
      if (pixelRatio > least) next = Math.max(least, pixelRatio - 0.25);
      // still slow a moment later: fewer of the small things in the distance as well
      if (pixelRatio <= 1) detail.strict = 1.7;
      // what turned out too much is not tried again for a good while
      ceiling = next;
      ceilingFor = 45;
    } else if (calm > (frameAvg < 13 ? 0 : 3) && pixelRatio < maxRatio() && (pixelRatio < ceiling || --ceilingFor < 0)) { next = Math.min(maxRatio(), pixelRatio + 0.25); calm = 0; if (next > 1) detail.strict = 1; }
    if (next !== pixelRatio) { setRatio(next); renderer.render(scene, camera); } // resizing empties the canvas
  }
  if (!boot.over) settle(now);
  statsTimer += dt;
  if (statsTimer > 0.25) {
    statsTimer = 0;
    statsEl.hidden = !stats;
    if (stats) {
      const info = renderer.info.render;
      statsEl.textContent = `${Math.round(1000 / frameAvg)} fps · ${info.calls} draws · ${Math.round(info.triangles / 1000)}k tris · ${pixelRatio.toFixed(2)}×`;
    }
  }
}
renderer.setAnimationLoop(frame);

document.addEventListener('visibilitychange', () => { keys.clear(); last = undefined; });

// For automated checks.
let shotCam: number[] | null = null;
(window as unknown as { __trip: unknown }).__trip = {
  get chapter() { return chapter.debug; },
  game,
  setView,
  farmPose(x: number, z: number, heading = 0) { farm.setPose(x, z, heading); },
  key: (code: string) => chapter.key(code),
  keyUp: (code: string) => chapter.keyUp(code),
  get player() { return { ...player }; },
  me,
  get camera() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z }; },
  hold(code: string, on: boolean) { if (on) keys.add(code); else keys.delete(code); },
  setPose,
  /** Runs the world on by this many seconds without drawing. */
  simulate(seconds: number) { for (let t = 0; t < seconds; t += 0.05) { elapsed += 0.05; walk(0.05); chapter.update(0.05, elapsed); } },
  walkable: world.walkable,
  world,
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
  frame,
  renderer,
  scene,
  sky,
  override,
  lighting,
  audio,
  voices,
  ui,
  guide,
};
