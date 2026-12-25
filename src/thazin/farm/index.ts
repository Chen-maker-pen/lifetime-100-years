import type { EngineContext, Extension } from '../engine';
import type { Work as Pose } from '../avatar';
import { lightFor, type LightName } from '../lighting';
import { FARM_START, PLACES, TARGETS, type Target, type TargetId } from './layout';
import { actionFor, apply, advance, check, currentStep, hourOf, type Command } from './logic';
import { REAL_SECONDS_PER_GAME_MINUTE, SHOP, WORK_SECONDS } from './rules';
import { clearSave, loadPlayer, loadVillage, LOCAL_PLAYER, save } from './save';
import { FarmScene } from './scene';
import { ChapterScene } from './fieldscene';
import { storyController } from './story';
import { assistController } from './assist';
import { landAt } from './land';
import { blocked, surfaceAt } from '../physics';
import { newPlayer, newVillage, type PlayerState, type VillageState } from './state';
import { FarmUI } from './ui';
import { label, talk, Townsfolk, type TalkLine, type Townsman } from '../../open/people';
import { RESIDENTS } from '../../open/residents';
import { GREEN, NORTH_GATE, PAGODA, TEA, THAZIN_HOMES, THAZIN_LANES, WELL } from '../../open/thazin';
import { groundHeight } from '../terrain';

// Glue between the street slice, the farming rules, the 3D farm and the HUD.
// Jobs take real seconds on screen; the rules are applied once, at the end.

interface Task {
  cmd: Command;
  target: Target;
  pose: Pose;
  duration: number;
  t: number;
  label: string;
  beat: number;
}

const POSES: Record<Command['type'], Pose> = {
  pickup: 'hand', fill: 'pour', plant: 'bend', water: 'pour', harvest: 'cut', mill: 'hand', sell: 'hand', buy: 'hand',
  post: 'push', floor: 'bend', sleep: 'none', advance: 'none',
};


/** Distance from the player to a target (a segment for plot rows). */
function distance(t: Target, x: number, z: number) {
  const dx = t.halfX ? Math.max(0, Math.abs(x - t.x) - t.halfX) : x - t.x;
  return Math.hypot(dx, z - t.z);
}

export function farmExtension(ctx: EngineContext): Extension {
  const params = new URLSearchParams(location.search);
  const dev = params.has('dev');
  const startPose = { x: FARM_START.x, z: FARM_START.z, y: 0, heading: FARM_START.heading };
  let player: PlayerState = loadPlayer(LOCAL_PLAYER, startPose) ?? newPlayer(LOCAL_PLAYER, startPose);
  let village: VillageState = loadVillage('thazin') ?? newVillage();
  ctx.setPose(player.pose.x, player.pose.z, player.pose.heading);

  const scene = new FarmScene(ctx.world, ctx.avatar);
  const chapterScene = new ChapterScene(ctx.world, ctx.avatar);
  const ui = new FarmUI(dev);
  let task: Task | null = null;
  let shopOpen = false;
  let near: { target: Target; label: string; ok: boolean; reason: string } | null = null;
  let lightBucket: LightName | null = null;
  let saveTimer = 0;
  let uiTimer = 0;
  let sleeping = 0;
  let pendingSleep: Command | null = null;

  function persist(note = false) {
    player.pose = { x: ctx.player.x, z: ctx.player.z, y: ctx.player.y, heading: ctx.player.heading };
    const ok = save(player, village);
    if (note) ui.toast(ok ? 'သိမ်းပြီးပါပြီ · Saved' : 'Save failed: browser storage is blocked', ok);
    else ui.savedPulse(ok);
  }

  function findTarget() {
    let best: typeof near = null;
    let bestDistance = Infinity;
    for (const t of TARGETS) {
      if (t.minY !== undefined && ctx.player.y < t.minY) continue;
      if (t.minY === undefined && ctx.player.y > 1.0) continue;
      const d = distance(t, ctx.player.x, ctx.player.z);
      if (d > t.radius || d >= bestDistance) continue;
      const action = actionFor(t.id, player, village);
      if (!action) continue;
      best = { target: t, label: action.label, ok: action.ok, reason: action.reason };
      bestDistance = d;
    }
    return best;
  }

  function face(t: Target) {
    const tx = t.halfX ? Math.max(t.x - t.halfX, Math.min(t.x + t.halfX, ctx.player.x)) : t.x;
    const dx = tx - ctx.player.x;
    const dz = t.z - ctx.player.z;
    if (Math.hypot(dx, dz) > 0.2) ctx.player.heading = Math.atan2(-dx, -dz);
  }

  function start(cmd: Command, target: Target, label: string) {
    const r = check(cmd, player, village);
    if (!r.ok) {
      ui.toast(r.message, false);
      return;
    }
    const duration = cmd.type === 'sleep' ? WORK_SECONDS.sleep : WORK_SECONDS[cmd.type as keyof typeof WORK_SECONDS] ?? 1;
    task = { cmd, target, pose: POSES[cmd.type], duration, t: 0, label, beat: 0 };
    face(target);
    ctx.avatar.work = task.pose;
    if (cmd.type === 'mill') {
      scene.runMill(duration);
      ctx.sound.engine(duration);
    }
    if (cmd.type === 'water') ctx.sound.pour(duration * 0.8);
    if (cmd.type === 'fill') ctx.sound.gulp();
    if (cmd.type === 'post') scene.raising = { index: (cmd as { index: number }).index, t: 0 };
    if (cmd.type === 'floor') scene.laying = 0;
    if (cmd.type === 'sleep') {
      pendingSleep = cmd;
      ui.fade(true);
    }
  }

  function animate(dt: number) {
    if (!task) return;
    task.t += dt;
    const k = Math.min(1, task.t / task.duration);
    const cmd = task.cmd;
    if (cmd.type === 'plant') scene.rowOverride(cmd.row, k);
    if (cmd.type === 'harvest') scene.rowOverride(cmd.row, 1 - k);
    if (cmd.type === 'water') scene.rowOverride(cmd.row, null, k);
    if (cmd.type === 'post' && scene.raising) scene.raising.t = k;
    if (cmd.type === 'floor') scene.laying = k;
    // little sounds in time with the hands
    task.beat -= dt;
    if (task.beat <= 0) {
      if (cmd.type === 'plant') { ctx.sound.squelch(); task.beat = 0.36; }
      else if (cmd.type === 'harvest') { ctx.sound.swish(); task.beat = 0.48; }
      else if (cmd.type === 'floor') { ctx.sound.thud(0.4); task.beat = 0.5; }
      else task.beat = 99;
    }
    ui.progress(k, task.label);
    if (k < 1) return;
    finish();
  }

  function finish() {
    if (!task) return;
    const { cmd } = task;
    const result = apply(cmd, player, village);
    if (cmd.type === 'plant' || cmd.type === 'harvest' || cmd.type === 'water') scene.rowOverride(cmd.row, null, null);
    scene.raising = null;
    scene.laying = null;
    ctx.avatar.work = 'none';
    task = null;
    ui.progress(null, '');
    if (cmd.type === 'sleep') {
      ui.fade(false);
      pendingSleep = null;
    }
    if (!result.ok) {
      ui.toast(result.message, false);
      return;
    }
    if (cmd.type === 'sell') {
      ctx.sound.coins();
      // the first sale from the tutorial plot opens chapter 2
      player.story.tutorialDone = true;
    }
    if (cmd.type === 'post') ctx.sound.thud(1.2);
    if (cmd.type === 'pickup' || cmd.type === 'buy') ctx.sound.chime();
    ui.toast(result.message, true);
    persist();
  }

  function openShop() {
    shopOpen = true;
    ui.shop(SHOP.map((s) => ({ ...s, ok: check({ type: 'buy', item: s.item }, player, village) })), player.kyat);
  }

  function closeShop() {
    shopOpen = false;
    ui.shop(null, 0);
  }

  function buy(index: number) {
    const offer = SHOP[index];
    if (!offer) return;
    const supply = TARGETS.find((t) => t.id === 'market:supply')!;
    start({ type: 'buy', item: offer.item }, supply, 'ဝယ်နေသည် / Buying');
    closeShop();
  }

  function reloadFromSave() {
    const p = loadPlayer(LOCAL_PLAYER, startPose);
    const v = loadVillage('thazin');
    if (!p || !v) {
      ui.toast('သိမ်းထားတာ မရှိသေးပါ · No save yet', false);
      return;
    }
    player = p;
    village = v;
    ctx.setPose(p.pose.x, p.pose.z, p.pose.heading);
    ui.toast('ပြန်ဖွင့်ပြီးပါပြီ · Loaded', true);
  }

  function newGame() {
    clearSave();
    player = newPlayer(LOCAL_PLAYER, startPose);
    village = newVillage();
    task = null;
    ctx.avatar.work = 'none';
    ctx.setPose(startPose.x, startPose.z, startPose.heading);
    persist();
    ui.toast('ဂိမ်းအသစ် · New game', true);
  }

  function skip(minutes: number) {
    advance(village, [player], minutes);
    persist();
    ui.toast(`Dev: +${minutes >= 1440 ? `${minutes / 1440} day` : `${minutes / 60} h`}`, true);
  }

  const story = storyController({
    ctx, ui, scene: chapterScene,
    player: () => player,
    village: () => village,
    persist: () => persist(),
    runMill: (seconds) => scene.runMill(seconds),
    openShop: () => openShop(),
    farmBusy: () => task !== null,
  });
  if (dev && params.get('chapter') === '2' && !player.story.tutorialDone) story.devStart();

  /** The job at a farm target, exactly as E would start it there. */
  function actAt(target: Target) {
    const action = actionFor(target.id, player, village);
    if (!action) return false;
    if (action.menu === 'shop') {
      if (action.ok) openShop();
      else ui.toast(action.reason, false);
      return true;
    }
    if (!action.cmd) {
      ui.toast(action.label.split(' / ')[0], false);
      return true;
    }
    start(action.cmd, target, action.label.split(' / ')[0]);
    return true;
  }

  // the villagers of the wider Thazin: the same people chapter 3 shows
  const folk = new Townsfolk(ctx.scene, (x, z) => surfaceAt(x, z, groundHeight(x, z)).h);
  folk.add('thazin', RESIDENTS.thazin, { lanes: THAZIN_LANES, homes: THAZIN_HOMES, pagoda: PAGODA, well: WELL, tea: TEA, green: GREEN });

  function talkTo(t: Townsman) {
    folk.talking = t;
    const dx = t.x - ctx.player.x;
    const dz = t.z - ctx.player.z;
    if (Math.hypot(dx, dz) > 0.2) ctx.player.heading = Math.atan2(-dx, -dz);
    const show = (line: TalkLine) => story.internals.say(line.who, line.my, line.en, line.choices.map((c) => ({ my: c.my, en: c.en })), (i) => {
      const next = line.choices[i]?.pick?.() ?? null;
      if (next) show(next); else folk.talking = null;
    });
    show(talk(t));
  }

  /** At the north end of the lane the whole country begins: the bus road, five villages, the bridge and Mandalay. */
  const atNorthGate = () => Math.hypot(ctx.player.x - NORTH_GATE.x, ctx.player.z - NORTH_GATE.z) < 3.6;
  function goOut() {
    persist();
    location.href = './mandalay.html?roam';
  }
  document.querySelector('#to-world')?.addEventListener('click', (e) => { e.preventDefault(); goOut(); });

  const assist = assistController({
    folk, talkTo,
    ctx, ui, story,
    player: () => player,
    village: () => village,
    farmAct: (id) => { const t = TARGETS.find((x) => x.id === id); if (t) actAt(t); },
    farmBusy: () => task !== null,
    speedFactor: () => story.speedFactor() ?? scene.speedFactor(player),
  });

  ui.onSave = () => persist(true);
  ui.onChoice = (i) => story.choose(i);
  ui.onTool = (t) => story.tool(t);
  ui.onDropPots = () => story.dropPole();
  ui.onChapter2 = () => { story.devStart(); ui.toast('Dev: chapter 2 from a finished tutorial', true); };
  ui.onLoad = reloadFromSave;
  ui.onNew = newGame;
  ui.onBuy = buy;
  ui.onSkip = skip;
  window.addEventListener('beforeunload', () => persist());
  document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });

  return {
    interact() {
      if (task || story.busy) return true;
      if (shopOpen) { closeShop(); return true; }
      if (story.interact()) return true;
      const found = findTarget();
      if (found) return actAt(found.target);
      const person = folk.nearest(ctx.player.x, ctx.player.z);
      if (person) { talkTo(person); return true; }
      if (atNorthGate()) { goOut(); return true; }
      return false;
    },

    pointer(x, y, kind) {
      if (task || shopOpen) return false;
      return assist.pointer(x, y, kind);
    },

    key(code, event) {
      if (shopOpen) {
        const n = Number(code.replace('Digit', ''));
        if (code.startsWith('Digit') && n >= 1 && n <= SHOP.length) { buy(n - 1); return true; }
        if (code === 'Escape' || code === 'KeyB') { closeShop(); return true; }
      }
      if (assist.key(code)) return true;
      if (story.key(code)) return true;
      if (code === 'KeyB') { ui.toggleBag(); return true; }
      if (dev && code === 'KeyT') { skip(event.shiftKey ? 1440 : 360); return true; }
      return false;
    },

    keyUp(code) { story.keyUp(code); },
    move(dt, input) { return assist.move(dt) || story.move(dt, input); },
    cameraLift() { return story.cameraLift(); },

    prompt() {
      if (task) return null;
      if (shopOpen) return `1–${SHOP.length} · ဝယ်ရန် / Buy · Esc · ပိတ်ရန် / Close`;
      const helped = assist.prompt();
      if (helped) return helped;
      const own = story.prompt();
      if (own || story.dialogOpen || story.driving || story.team) return own;
      if (!near) {
        const person = folk.nearest(ctx.player.x, ctx.player.z);
        if (person) return `E · စကားပြော / Talk · ${label(person)}`;
        return atNorthGate() ? 'E · ရွာပြင်ထွက် / Walk out to the bus road and the other villages' : null;
      }
      return near.ok ? `E · ${near.label}` : `${near.label.split(' / ')[0]} · ${near.reason || near.label.split(' / ')[1] || ''}`;
    },

    update(dt) {
      if (!task && !pendingSleep) advance(village, [player], dt / REAL_SECONDS_PER_GAME_MINUTE);
      animate(dt);
      near = task ? null : findTarget();
      if (shopOpen && near?.target.id !== 'market:supply') closeShop();

      const hour = hourOf(village.minutes);
      const bucket = lightFor(hour);
      if (bucket !== lightBucket) {
        lightBucket = bucket;
        ctx.setLight(bucket);
      }

      const own = story.step();
      const step = own ?? currentStep(player, village);
      const at = own ? own.at ?? null : null;
      scene.sync(village, player, own ? null : step.target, ctx.player.x, ctx.player.z, dt, at);
      story.update(dt);
      folk.update(dt, ctx.player.x, ctx.player.z);
      assist.update();
      const t = at ?? TARGETS.find((x) => x.id === step.target);
      ctx.hud.markers = t ? [{ x: t.x, z: t.z, color: '#ffd27a' }] : [];

      uiTimer -= dt;
      if (uiTimer <= 0) {
        uiTimer = 0.2;
        const place = PLACES.find((p) => Math.hypot(p.x - ctx.player.x, p.z - ctx.player.z) < p.radius);
        ui.render(player, village, step, place ?? null);
      }
      saveTimer += dt;
      if (saveTimer > 10) {
        saveTimer = 0;
        persist();
      }
    },

    speedFactor() { return story.speedFactor() ?? scene.speedFactor(player); },
    busy() { return task !== null || story.busy || story.dialogOpen; },

    debug: {
      get player() { return player; },
      get village() { return village; },
      get step() { return story.step() ?? currentStep(player, village); },
      get near() { return near?.target.id ?? null; },
      get busy() { return task !== null || story.busy; },
      get story() { return story; },
      get assist() { return assist; },
      get prompt() { return story.prompt(); },
      targets: TARGETS,
      landAt,
      blocked,
      goTo(id: TargetId) {
        const t = TARGETS.find((x) => x.id === id)!;
        ctx.setPose(t.x + (t.halfX ? 0 : 0.3), t.z + (t.halfX ? 0.15 : 0.3), ctx.player.heading);
        if (t.minY) ctx.player.y = 1.62;
      },
      skip,
      save: () => persist(),
      reload: reloadFromSave,
      newGame,
      buy,
    },
  };
}
