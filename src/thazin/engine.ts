import * as THREE from 'three';
import { Sound } from './audio';
import { Avatar } from './avatar';
import { PLAYER_LOOK } from './looks';
import { Hud } from './hud';
import { createAtmosphere } from '../sky/atmosphere';
import { override, overrideFrom, sky } from '../sky/state';
import { farmLawn, lawnVersion } from './lawn';
import { LIGHT_HOURS, lightFor, LIGHTS, Lighting, type LightName } from './lighting';
import { blocked, GATE_CENTER, homeField, setObstacle, STEP_UP, surfaceAt } from './physics';
import { GATE, START } from './terrain';
import { createTextures } from './textures';
import { createWorld, wind } from './world';
import { cameraReach } from '../open/homefield';
import { addMandalayView } from '../trip/backdrop';
import './thazin.css';

type View = 'first' | 'third';

/** Everything an add-on game mode (such as farming) can reach. */
export interface EngineContext {
  scene: THREE.Scene;
  world: ReturnType<typeof createWorld>;
  avatar: Avatar;
  camera: THREE.PerspectiveCamera;
  hud: Hud;
  sound: Sound;
  player: { x: number; z: number; y: number; vy: number; heading: number; vx: number; vz: number };
  /** The mode's own game clock, in minutes since day 1; it sets the light and the weather. */
  setClock(minutes: number): void;
  setPose(x: number, z: number, heading: number): void;
  /** Turns the camera (driving keeps it behind the cart). */
  setYaw(yaw: number): void;
  readonly yaw: number;
}

/** Hooks a game mode plugs into the street slice's loop. */
export interface Extension {
  /** Handles E. Return true when the mode used the key press. */
  interact(): boolean;
  /** Other keys. Return true when used. */
  key(code: string, event: KeyboardEvent): boolean;
  /** Prompt text near something usable, or null. */
  prompt(): string | null;
  update(dt: number, elapsed: number): void;
  /** Multiplies walking speed (carrying loads). */
  speedFactor(): number;
  /** True while the character is busy with a job and should not walk. */
  busy(): boolean;
  /** Key released. */
  keyUp?(code: string): void;
  /**
   * Moves the player itself (driving a cart, ploughing behind oxen).
   * Return true when it did, and the normal walk is skipped this frame.
   */
  move?(dt: number, input: { forward: number; strafe: number; run: boolean; yaw: number }): boolean | 'ride';
  /**
   * A click (or hover) at normalised screen point x,y in -1..1 (the centre
   * while the mouse is captured). Return true when it hit something usable.
   */
  pointer?(x: number, y: number, kind: 'down' | 'move'): boolean;
  /** 0..1: pulls the third-person camera up and back to look over the field. */
  cameraLift?(): number;
  debug?: Record<string, unknown>;
}

export interface EngineOptions {
  /** The Solo lamp hunt with its timer and score. */
  solo?: boolean;
  start?: { x: number; z: number; heading: number };
  extension?: (context: EngineContext) => Extension;
}

export function runThazin(options: EngineOptions = {}) {
  const solo = options.solo !== false;
  const startPose = options.start ?? START;

  const container = document.querySelector<HTMLElement>('#world')!;
  const viewSelect = document.querySelector<HTMLSelectElement>('#view')!;
  const lightSelect = document.querySelector<HTMLSelectElement>('#light')!;
  const muteButton = document.querySelector<HTMLButtonElement>('#mute')!;
  const aimButton = document.querySelector<HTMLButtonElement>('#aim')!;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    document.querySelector('#prompt')!.textContent = 'WebGL 2 could not start. Turn on hardware acceleration and reload.';
    throw new Error('WebGL unavailable');
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const maxRatio = Math.min(window.devicePixelRatio || 1, 2);
  let pixelRatio = Math.min(maxRatio, 1.5);
  renderer.setPixelRatio(pixelRatio);
  container.append(renderer.domElement);

  const textures = createTextures();
  for (const t of Object.values(textures)) {
    const list = 'map' in t ? [t.map, t.bump] : [t];
    for (const tex of list) tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  const world = createWorld(textures, { soloSpots: solo });
  const { scene } = world;
  addMandalayView(scene);
  const params = new URLSearchParams(location.search);
  const initialLight = (LIGHTS as string[]).includes(params.get('light') ?? '') ? params.get('light') as LightName : 'sunset';
  const lighting = new Lighting(renderer, scene, world.lanterns, world.lanternGlow, world.waterMaterial, { turn: Math.PI });
  overrideFrom(params);
  /** Minutes on the game clock; the street slice has none and stays at the chosen light. */
  let minutes = LIGHT_HOURS[initialLight] * 60;
  let shownLight = initialLight;
  lightSelect.value = initialLight;
  const sound = new Sound();
  sound.setMode(initialLight);
  const hud = new Hud(world.spots, solo);
  const avatar = new Avatar(PLAYER_LOOK);
  scene.add(avatar.root);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 1500);
  let extension: Extension | undefined;
  const raycaster = new THREE.Raycaster();
  const player = { x: startPose.x, z: startPose.z, y: 0, vy: 0, heading: startPose.heading, vx: 0, vz: 0 };
  player.y = surfaceAt(player.x, player.z, 0).h;
  let view: View = params.get('view') === 'first' ? 'first' : 'third';
  let yaw = startPose.heading;
  let pitch = view === 'first' ? -0.05 : -0.18;
  let aimKey = false;
  let aimMouse = false;
  let aimTouch = false;
  let fov = 64;
  let cameraDistance = 3.6;
  let lift = 0;
  const keys = new Set<string>();
  const gate = { value: 0, target: 0, wasMoving: false };
  let showStats = params.has('stats');

  function setPose(x: number, z: number, heading: number) {
    player.x = x;
    player.z = z;
    player.y = surfaceAt(x, z, 3).h;
    player.vx = player.vz = player.vy = 0;
    player.heading = yaw = heading;
  }
  extension = options.extension?.({
    scene, world, avatar, camera, hud, sound, player,
    setClock(now) {
      minutes = now;
      const light = lightFor(sky.hour = (now % 1440) / 60);
      if (light === shownLight) return;
      // a light picked by hand lasts until the clock reaches the next one
      shownLight = light;
      if (!params.has('hour')) override.hour = null;
      lightSelect.value = light;
      sound.setMode(light);
    },
    setPose,
    setYaw(next) { yaw = next; },
    get yaw() { return yaw; },
  });

  /** The Light menu: shows the world at that time of day without touching the clock. */
  function pickLight(name: LightName) {
    override.hour = LIGHT_HOURS[name];
    lightSelect.value = name;
    sound.setMode(name);
  }
  const atmosphere = createAtmosphere({
    renderer, scene, camera, lighting, lawn: farmLawn, lamps: world.lamps, hide: [avatar.root],
  });
  let lawnSeen = lawnVersion.n;

  function aiming() {
    return aimKey || aimMouse || aimTouch;
  }

  function setView(next: View) {
    view = next;
    viewSelect.value = next;
    pitch = THREE.MathUtils.clamp(pitch, -0.6, 0.6);
  }
  viewSelect.value = view;

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  resize();
  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------------
  // Input
  const canvas = renderer.domElement;
  // Mouse and trackpad, as in chapter 3: press and drag to look around; a
  // press without a drag is a click on whatever is under the pointer (the
  // menu of what can be done there). The pointer is never captured or hidden.
  let dragging = false;
  let press: { x: number; y: number; moved: number } | null = null;
  canvas.addEventListener('mousedown', (event) => {
    sound.unlock();
    if (document.pointerLockElement) document.exitPointerLock();
    if (event.button === 2) {
      aimMouse = true;
      return;
    }
    if (event.button === 0) press = { x: event.clientX, y: event.clientY, moved: 0 };
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 2) aimMouse = false;
    if (event.button !== 0) return;
    const p = press;
    press = null;
    const wasDrag = dragging;
    dragging = false;
    canvas.style.cursor = '';
    if (!p || wasDrag || event.target !== canvas) return;
    extension?.pointer?.(event.clientX / window.innerWidth * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1, 'down');
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('mousemove', (event) => {
    if (press) {
      press.moved += Math.abs(event.movementX) + Math.abs(event.movementY);
      if (!dragging && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
        dragging = true;
        canvas.style.cursor = 'grabbing';
      }
    }
    if (!dragging) {
      if (event.target === canvas && extension?.pointer) {
        const hit = extension.pointer(event.clientX / window.innerWidth * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1, 'move');
        canvas.style.cursor = hit ? 'pointer' : '';
      }
      if (!aimMouse) return;
    }
    const sensitivity = aiming() ? 0.0011 : 0.0035;
    yaw -= event.movementX * sensitivity;
    pitch -= event.movementY * sensitivity;
  });
  aimButton.addEventListener('pointerdown', (event) => {
    sound.unlock();
    aimTouch = true;
    aimButton.setPointerCapture(event.pointerId);
  });
  aimButton.addEventListener('pointerup', () => { aimTouch = false; });
  aimButton.addEventListener('pointercancel', () => { aimTouch = false; });

  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLSelectElement || event.metaKey || event.ctrlKey || event.altKey) return;
    sound.unlock();
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    if (extension?.key(event.code, event)) return;
    switch (event.code) {
      case 'KeyV': setView(view === 'first' ? 'third' : 'first'); return;
      case 'KeyF': aimKey = true; return;
      case 'KeyL': pickLight(LIGHTS[(LIGHTS.indexOf(lightSelect.value as LightName) + 1) % LIGHTS.length]); return;
      case 'KeyM': muteButton.textContent = sound.toggleMute() ? 'Sound off' : 'Sound on'; return;
      case 'KeyP': showStats = !showStats; return;
      case 'KeyR': if (solo) hud.restart(); return;
      case 'KeyE': if (!extension?.interact()) interact(); return;
    }
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    extension?.keyUp?.(event.code);
    if (event.code === 'KeyF') aimKey = false;
  });
  window.addEventListener('blur', () => {
    keys.clear();
    aimKey = aimMouse = aimTouch = false;
  });
  viewSelect.addEventListener('change', () => {
    setView(viewSelect.value === 'first' ? 'first' : 'third');
    viewSelect.blur();
  });
  lightSelect.addEventListener('change', () => {
    pickLight(lightSelect.value as LightName);
    lightSelect.blur();
  });
  muteButton.addEventListener('click', () => {
    sound.unlock();
    muteButton.textContent = sound.toggleMute() ? 'Sound off' : 'Sound on';
    muteButton.blur();
  });

  function input(positive: string, negative: string) {
    return Number(keys.has(positive)) - Number(keys.has(negative));
  }

  function nearGate() {
    return player.y < 1 && Math.hypot(player.x - GATE_CENTER.x, player.z - GATE_CENTER.z) < 2.3;
  }

  function inGateway() {
    return Math.abs(player.x - GATE_CENTER.x) < 0.5 && player.z > GATE.z0 - 0.3 && player.z < GATE.z1 + 0.3;
  }

  function interact() {
    if (!nearGate()) return;
    if (gate.target === 1 && inGateway()) return;
    gate.target = gate.target === 1 ? 0 : 1;
    const remaining = Math.abs(gate.target - gate.value) * GATE_SWING;
    sound.gate(remaining, gate.target === 1);
    gate.wasMoving = true;
  }
  const GATE_SWING = 0.9;

  // ---------------------------------------------------------------------
  // Simulation
  const forward = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const pivot = new THREE.Vector3();
  const target = new THREE.Vector3();
  const focus = new THREE.Vector3();

  function updatePlayer(dt: number) {
    const look = 1.9 * dt * (aiming() ? 0.5 : 1);
    yaw += input('ArrowLeft', 'ArrowRight') * look;
    pitch += input('ArrowUp', 'ArrowDown') * look * 0.75;
    pitch = THREE.MathUtils.clamp(pitch, view === 'first' ? -1.2 : -0.75, view === 'first' ? 1.15 : 0.55);

    const busy = extension?.busy() ?? false;
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    {
      const startX = player.x;
      const startZ = player.z;
      const moving = extension?.move?.(dt, { forward: busy ? 0 : input('KeyW', 'KeyS'), strafe: busy ? 0 : input('KeyD', 'KeyA'), run, yaw });
      if (moving) {
        // riding: the body moves with the cart, the legs stay still
        const moved = moving === 'ride' ? 0 : Math.hypot(player.x - startX, player.z - startZ);
        const actualSpeed = dt > 0 ? moved / dt : 0;
        const under = surfaceAt(player.x, player.z, player.y + 0.3);
        const planted = avatar.update(dt, moved, actualSpeed, false);
        for (const _ of planted) sound.step(under.kind, false, 1);
        avatar.root.position.set(player.x, player.y, player.z);
        avatar.root.rotation.y = player.heading;
        return;
      }
    }
    const forwardInput = busy ? 0 : input('KeyW', 'KeyS');
    const strafe = busy ? 0 : input('KeyD', 'KeyA');
    let mx = -Math.sin(yaw) * forwardInput + Math.cos(yaw) * strafe;
    let mz = -Math.cos(yaw) * forwardInput - Math.sin(yaw) * strafe;
    const length = Math.hypot(mx, mz);
    if (length > 0) {
      mx /= length;
      mz /= length;
    }
    const here = surfaceAt(player.x, player.z, player.y);
    let speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.6 : 1.9;
    if (aiming()) speed = 1.2;
    if (here.kind === 'water') speed *= 0.55;
    if (here.stairs) speed *= 0.8;
    speed *= extension?.speedFactor() ?? 1;
    const response = 1 - Math.exp(-dt * 10);
    player.vx += (mx * speed - player.vx) * response;
    player.vz += (mz * speed - player.vz) * response;

    const startX = player.x;
    const startZ = player.z;
    const nx = player.x + player.vx * dt;
    const nz = player.z + player.vz * dt;
    const sx = surfaceAt(nx, player.z, player.y);
    if (!blocked(nx, player.z, player.y) && sx.h <= player.y + STEP_UP) player.x = nx;
    else player.vx = 0;
    const sz = surfaceAt(player.x, nz, player.y);
    if (!blocked(player.x, nz, player.y) && sz.h <= player.y + STEP_UP) player.z = nz;
    else player.vz = 0;

    const under = surfaceAt(player.x, player.z, player.y);
    if (under.h >= player.y) {
      player.y += (under.h - player.y) * (1 - Math.exp(-dt * 20));
      player.vy = 0;
    } else {
      player.vy -= 9.8 * dt;
      player.y = Math.max(under.h, player.y + player.vy * dt);
      if (player.y === under.h) player.vy = 0;
    }

    const moved = Math.hypot(player.x - startX, player.z - startZ);
    const actualSpeed = dt > 0 ? moved / dt : 0;
    if (view === 'first' || aiming()) {
      player.heading = yaw;
    } else if (actualSpeed > 0.2) {
      const desired = Math.atan2(-(player.x - startX), -(player.z - startZ));
      let delta = desired - player.heading;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      player.heading += delta * (1 - Math.exp(-dt * 10));
    }
    const planted = avatar.update(dt, moved, actualSpeed, under.stairs);
    for (const _ of planted) sound.step(under.kind, under.stairs, actualSpeed > 2.8 ? 1.25 : 1);
    avatar.root.position.set(player.x, player.y, player.z);
    avatar.root.rotation.y = player.heading;

    for (const spot of world.spots) {
      if (!solo || spot.taken || hud.finished) continue;
      if (Math.hypot(spot.position.x - player.x, spot.position.z - player.z) < 1 && Math.abs(spot.position.y - player.y) < 0.8) {
        spot.taken = true;
        spot.group.visible = false;
        hud.found++;
        sound.chime();
      }
    }
  }

  function updateGate(dt: number) {
    if (gate.value === gate.target) return;
    const step = dt / GATE_SWING;
    gate.value = gate.target > gate.value ? Math.min(gate.target, gate.value + step) : Math.max(gate.target, gate.value - step);
    const t = gate.value;
    const eased = t * t * (3 - 2 * t);
    world.gatePivot.rotation.y = -1.62 * eased;
    setObstacle('gate', gate.value < 0.55);
    if (gate.value === gate.target && gate.wasMoving) {
      gate.wasMoving = false;
      sound.gateStop();
    }
  }

  function updateCamera(dt: number) {
    const aim = aiming();
    const goalLift = view === 'third' && !aim ? extension?.cameraLift?.() ?? 0 : 0;
    lift += (goalLift - lift) * (1 - Math.exp(-dt * 1.5));
    const p = pitch - lift * 0.6;
    forward.set(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p));
    const goalFov = view === 'first' ? (aim ? 56 : 74) : (aim ? 50 : 64);
    fov += (goalFov - fov) * (1 - Math.exp(-dt * 12));
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    if (view === 'first') {
      eye.set(player.x, player.y + 1.58 + avatar.bob * 0.5, player.z);
      eye.x += -Math.sin(yaw) * (aim ? 0.18 : 0.08);
      eye.z += -Math.cos(yaw) * (aim ? 0.18 : 0.08);
      camera.position.copy(eye);
      avatar.root.visible = false;
    } else {
      const shoulder = aim ? 0.55 : 0.32;
      pivot.set(player.x + Math.cos(yaw) * shoulder, player.y + (aim ? 1.6 : 1.5) + lift * 2, player.z - Math.sin(yaw) * shoulder);
      const wanted = aim ? 1.7 : 3.6 + lift * 9;
      // Pull the camera in front of walls, roof and floor so it never clips through.
      raycaster.set(pivot, target.copy(forward).negate());
      raycaster.far = wanted + 0.3;
      const hits = raycaster.intersectObjects(world.occluders, false);
      const allowed = Math.min(hits.length ? Math.max(0.35, hits[0].distance - 0.3) : wanted, cameraReach(homeField, pivot, target, wanted));
      if (allowed < cameraDistance) cameraDistance = allowed;
      else cameraDistance += (Math.min(allowed, wanted) - cameraDistance) * (1 - Math.exp(-dt * 4));
      camera.position.copy(pivot).addScaledVector(forward, -cameraDistance);
      const floor = surfaceAt(camera.position.x, camera.position.z, player.y + 1.2).h + 0.3;
      if (camera.position.y < floor) camera.position.y = floor;
      avatar.root.visible = cameraDistance > 0.7;
    }
    camera.lookAt(target.copy(camera.position).add(forward));
    hud.setMode(view, aim);
  }

  function updatePrompt() {
    const own = extension?.prompt() ?? null;
    if (own) {
      hud.setPrompt(own);
    } else if (solo && hud.finished) {
      const all = hud.found === world.spots.length;
      hud.setPrompt(all ? `Solo ပြီးပါပြီ · ${hud.found} / ${world.spots.length} · R နဲ့ ပြန်စရန် / Press R to restart`
        : `အချိန်ကုန်ပါပြီ · Time up · R နဲ့ ပြန်စရန် / Press R to restart`);
    } else if (nearGate()) {
      hud.setPrompt(gate.target === 1 ? 'E · တံခါးပိတ်ရန် / Close gate' : 'E · ဝါးတံခါးဖွင့်ရန် / Open gate');
    } else {
      hud.setPrompt('');
    }
  }

  // Dynamic resolution keeps Safari near 60 fps on Retina screens.
  let frameAverage = 16.7;
  let resolutionTimer = 0;
  let statsTimer = 0;
  function adaptResolution(ms: number, dt: number) {
    frameAverage += (ms - frameAverage) * 0.05;
    resolutionTimer += dt;
    if (resolutionTimer < 2) return;
    resolutionTimer = 0;
    let next = pixelRatio;
    if (frameAverage > 21 && pixelRatio > 1) next = Math.max(1, pixelRatio - 0.25);
    else if (frameAverage < 13 && pixelRatio < maxRatio) next = Math.min(maxRatio, pixelRatio + 0.25);
    if (next !== pixelRatio) {
      pixelRatio = next;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  let last: number | undefined;
  let elapsed = 0;
  renderer.setAnimationLoop((now) => {
    const raw = last === undefined ? 16.7 : now - last;
    last = now;
    const dt = Math.min(raw / 1000, 0.05);
    elapsed += dt;
    wind.value = elapsed;
    updatePlayer(dt);
    updateGate(dt);
    updateCamera(dt);
    focus.set(player.x, player.y, player.z);
    extension?.update(dt, elapsed);
    if (lawnSeen !== lawnVersion.n) { lawnSeen = lawnVersion.n; atmosphere.grass.replant(); }
    sky.sheltered = homeField.room(player.x, player.y + 1, player.z) ? 1 : 0;
    atmosphere.update(dt, elapsed, focus, minutes);
    sound.village(dt, { x: player.x, y: player.y, z: player.z, yaw });
    if (solo) hud.tick(dt);
    hud.render(player.x, player.z, yaw);
    updatePrompt();
    for (const spot of world.spots) spot.group.rotation.y = elapsed * 0.8;
    world.waterMaterial.normalMap!.offset.set(elapsed * 0.006, elapsed * 0.004);
    renderer.render(scene, camera);
    adaptResolution(raw, dt);
    statsTimer += dt;
    if (statsTimer > 0.25) {
      statsTimer = 0;
      const info = renderer.info.render;
      hud.setStats(showStats
        ? `${Math.round(1000 / frameAverage)} fps · ${frameAverage.toFixed(1)} ms · ${info.calls} draws · ${Math.round(info.triangles / 1000)}k tris · ${pixelRatio.toFixed(2)}×`
        : null);
    }
  });

  document.addEventListener('visibilitychange', () => {
    keys.clear();
    last = undefined;
  });

  // For automated checks: window.__thazin exposes read-only state.
  (window as unknown as { __thazin: unknown }).__thazin = {
    get extension() { return extension?.debug; },
    get player() { return { ...player }; },
    get camera() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov: camera.fov }; },
    get gate() { return { ...gate }; },
    setPose(x: number, z: number, nextYaw: number, nextPitch = 0) {
      player.x = x;
      player.z = z;
      player.y = surfaceAt(x, z, 3).h;
      yaw = nextYaw;
      pitch = nextPitch;
    },
    setYaw(nextYaw: number, nextPitch = pitch) { yaw = nextYaw; pitch = nextPitch; },
    setView, interact,
    setLight: pickLight,
    sky, override, renderer, scene, lighting,
    setAim(on: boolean) { aimKey = on; },
    hold(code: string, on: boolean) { if (on) keys.add(code); else keys.delete(code); },
  };
}
