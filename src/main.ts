import * as THREE from 'three';
import { advance, BED, clockLabel, readLife, SAVE_KEY, START, YEAR } from './life';
import { createNeighborhood } from './neighborhood';
import './style.css';

const world = document.querySelector<HTMLElement>('#world')!;
const balance = document.querySelector<HTMLElement>('#balance')!;
const meter = document.querySelector<HTMLProgressElement>('#meter')!;
const status = document.querySelector<HTMLElement>('#state')!;
const clock = document.querySelector<HTMLElement>('#clock')!;
const saveStatus = document.querySelector<HTMLElement>('#save')!;
const prompt = document.querySelector<HTMLElement>('#prompt')!;
const shade = document.querySelector<HTMLElement>('#sleep-shade')!;
const speed = document.querySelector<HTMLSelectElement>('#speed')!;
const view = document.querySelector<HTMLSelectElement>('#view')!;
const cameraHelp = document.querySelector<HTMLElement>('#camera-help')!;
const reticle = document.querySelector<HTMLElement>('#reticle')!;
const views = ['third', 'first', 'drone'] as const;
type View = (typeof views)[number];

function load() {
  try {
    return readLife(localStorage.getItem(SAVE_KEY));
  } catch {
    saveStatus.textContent = 'Local save unavailable';
    return readLife(null);
  }
}

const life = load();
const { scene, player, avatar, legs, marker, walkable } = createNeighborhood();
if (!walkable(life.x, life.z)) Object.assign(life, START);
speed.value = String(life.speed);
const keys = new Set<string>();
const direction = new THREE.Vector2();
const cameraOrigin = new THREE.Vector2();
const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 130);
const cameraGoal = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
let lastFrame: number | undefined;
let lastSave = performance.now();
let stride = 0;
let cameraView: View = 'third';
let heading = 0;
let pitch = 0;
let droneHeight = 22;
let snapCamera = true;

function selectView(next: View) {
  cameraView = next;
  view.value = next;
  cameraHelp.textContent = next === 'first' ? 'V Cycle · Arrow keys Look'
    : next === 'drone' ? 'V Cycle · Q/R Drone altitude'
    : 'V Cycle views';
  snapCamera = true;
}

function input(positive: string, negative: string) {
  return Number(keys.has(positive)) - Number(keys.has(negative));
}

function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(life));
    saveStatus.textContent = 'Saved on this browser';
  } catch {
    saveStatus.textContent = 'Local save unavailable';
  }
}

function nearBed() {
  return Math.hypot(life.x - BED.x, life.z - BED.z) < 2.05;
}

function updateUI() {
  const years = life.remaining / YEAR;
  balance.textContent = years.toFixed(2);
  meter.value = years;
  status.textContent = life.remaining === 0 ? 'Time expired' : life.sleeping ? 'Asleep' : 'Awake';
  clock.textContent = clockLabel(life.worldTime);
  shade.hidden = !life.sleeping;
  const message = life.remaining === 0 ? 'Your Time Wallet is empty.'
    : life.sleeping ? 'Press E to wake · Life Burn paused'
    : nearBed() ? 'Press E to sleep'
    : 'Follow the amber marker to your bed.';
  if (prompt.textContent !== message) prompt.textContent = message;
}

function updatePlayer(dt: number) {
  direction.set(0, 0);
  if (!life.sleeping && life.remaining > 0) {
    direction.set(input('KeyD', 'KeyA'), input('KeyS', 'KeyW')).normalize();
    if (cameraView === 'first') {
      heading += input('ArrowLeft', 'ArrowRight') * dt * 1.85;
      pitch = THREE.MathUtils.clamp(pitch + input('ArrowUp', 'ArrowDown') * dt * 1.45, -1.15, 1.15);
      direction.rotateAround(cameraOrigin, -heading);
    }
    const x = life.x + direction.x * dt * 5.4;
    const z = life.z + direction.y * dt * 5.4;
    if (cameraView === 'first') player.rotation.y = heading;
    else if (direction.lengthSq()) {
      heading = Math.atan2(-direction.x, -direction.y);
      player.rotation.y = heading;
    }
    if (walkable(x, life.z)) life.x = x;
    if (walkable(life.x, z)) life.z = z;
  }
  player.position.set(life.x, 0, life.z);
  avatar.position.set(0, 0, 0);
  avatar.rotation.x = 0;
  if (life.sleeping) {
    player.position.set(BED.x, .86, BED.z + .68);
    player.rotation.y = 0;
    avatar.rotation.x = -Math.PI / 2;
  }
  stride += dt * 12;
  legs.forEach((leg, index) => {
    leg.rotation.x = direction.lengthSq() ? Math.sin(stride) * (index === 0 ? .56 : -.56) : 0;
  });
}

function updateCamera(dt: number) {
  const firstPerson = cameraView === 'first' && !life.sleeping;
  avatar.visible = !firstPerson;
  reticle.hidden = !firstPerson;

  if (firstPerson) {
    camera.position.set(life.x, 1.52, life.z);
    lookTarget.set(
      life.x - Math.sin(heading) * Math.cos(pitch),
      1.52 + Math.sin(pitch),
      life.z - Math.cos(heading) * Math.cos(pitch),
    );
  } else {
    if (cameraView === 'drone') {
      droneHeight = THREE.MathUtils.clamp(droneHeight + input('KeyR', 'KeyQ') * dt * 12, 12, 36);
      cameraGoal.set(player.position.x, droneHeight, player.position.z + droneHeight * .48);
      lookTarget.set(player.position.x, 0, player.position.z);
    } else {
      cameraGoal.set(life.x, 3.7, life.z + 5.7);
    }

    if (snapCamera) camera.position.copy(cameraGoal);
    else camera.position.lerp(cameraGoal, 1 - Math.exp(-dt * 7));

    if (cameraView !== 'drone') {
      lookTarget.set(camera.position.x, 1.13, camera.position.z - 7.8);
    }
  }

  snapCamera = false;
  camera.lookAt(lookTarget);
}

function start() {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    prompt.textContent = 'WebGL 2 could not start. Try a browser with hardware acceleration enabled.';
    return;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  world.append(renderer.domElement);
  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLSelectElement || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'KeyV') {
      if (!event.repeat) selectView(views[(views.indexOf(cameraView) + 1) % views.length]);
      return;
    }
    if (event.code !== 'KeyE') {
      if (cameraView === 'first' && event.code.startsWith('Arrow')) event.preventDefault();
      keys.add(event.code);
      return;
    }
    if (!event.repeat && life.remaining > 0 && (life.sleeping || nearBed())) {
      life.sleeping = !life.sleeping;
      snapCamera = true;
      keys.clear();
      save();
      updateUI();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    keys.clear();
    lastFrame = undefined;
    if (document.hidden) save();
  });
  view.addEventListener('change', () => {
    const selected = views.find((mode) => mode === view.value);
    if (selected) selectView(selected);
    view.blur();
  });
  speed.addEventListener('change', () => {
    life.speed = Number(speed.value);
    speed.blur();
    save();
  });

  renderer.setAnimationLoop((now) => {
    if (document.hidden) return;
    const elapsed = lastFrame === undefined ? 0 : (now - lastFrame) / 1000;
    lastFrame = now;
    advance(life, elapsed);
    const dt = Math.min(elapsed, .05);
    updatePlayer(dt);
    updateCamera(dt);
    marker.rotation.y = now / 820;
    marker.position.y = 1.77 + Math.sin(now / 350) * .13;
    marker.visible = !life.sleeping;
    updateUI();
    renderer.render(scene, camera);
    if (now - lastSave >= 2000) {
      save();
      lastSave = now;
    }
  });
}

start();
