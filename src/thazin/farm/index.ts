import type { Work as Pose } from '../avatar';
import { TARGETS, type Target, type TargetId } from './layout';
import { actionFor, apply, check, currentStep, type Command } from './logic';
import { SHOP, WORK_SECONDS } from './rules';
import { FarmScene } from './scene';
import { ChapterScene } from './fieldscene';
import { storyController } from './story';
import { assistController } from './assist';
import { landAt } from './land';
import { blocked } from '../physics';
import type { PlayerState } from './state';
import type { FarmUI } from './ui';
import type { FarmHost } from './host';
import { homeJob, seedlingsWanted, type HomeDo } from './jobs';
import { ownField } from './chapter';
import { tempo } from '../../auto/tempo';

// Glue between the open world, the farming rules, the 3D farm and the HUD.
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

/**
 * Where the player is, as far as farm work goes: on the farm with free hands,
 * out in the country on foot, or carried by something else (a bus, a bicycle,
 * the rice trip), when the farm leaves the body and the hands alone.
 */
export type Whereabouts = 'farm' | 'out' | 'away';

export interface FarmEnv {
  ctx: FarmHost;
  ui: FarmUI;
  scene: FarmScene;
  chapterScene: ChapterScene;
  persist(): void;
  /** Nobody else is speaking and no other panel is open. */
  quiet(): boolean;
  /** The character is about to walk somewhere for the farm. */
  onPlan(): void;
  path(to: { x: number; z: number }): { x: number; z: number }[] | null;
  /** The Auto farm button's work begins. */
  auto(): void;
}

export function createFarm(env: FarmEnv) {
  const { ctx, ui, scene, chapterScene, persist } = env;
  const { player, village } = ctx.game;
  let where: Whereabouts = 'farm';
  let task: Task | null = null;
  let shopOpen = false;
  let near: { target: Target; label: string; ok: boolean; reason: string } | null = null;
  let pendingSleep: Command | null = null;

  /** The nearest thing that can be done; only where there is none, the nearest that cannot, which then says why. */
  function findTarget() {
    let best: typeof near = null;
    let bestDistance = Infinity;
    for (const t of TARGETS) {
      if (t.minY !== undefined && ctx.player.y < t.minY) continue;
      if (t.minY === undefined && ctx.player.y > 1.0) continue;
      const d = distance(t, ctx.player.x, ctx.player.z);
      if (d > t.radius || (d >= bestDistance && best?.ok)) continue;
      const action = actionFor(t.id, player, village);
      if (!action || (best && (best.ok === action.ok ? d >= bestDistance : best.ok))) continue;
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
    task.t += dt * tempo.value;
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
    if (cmd.type === 'harvest') ui.floatKs('🌾 +1');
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

  /** Starts one of the jobs that `homeJob` names; the player stands where it is done. */
  function doJob(d: HomeDo) {
    if (d.by === 'target') {
      const t = TARGETS.find((x) => x.id === d.id)!;
      // rice from the player's own field counts for the story however it is sold
      if (d.id === 'market:rice' && ownField(village, player.id)) player.story.flags.firstOwnSale = true;
      actAt(t);
    } else if (d.by === 'assist') assist.job(d.job, d.row);
    else if (d.by === 'field') story.internals.quickField();
    else {
      // the rest go into the basket with the last one
      for (let n = seedlingsWanted(player, village); n > 1; n--) if (!apply({ type: 'buy', item: 'seedlings' }, player, village).ok) break;
      start({ type: 'buy', item: 'seedlings' }, TARGETS.find((x) => x.id === 'market:supply')!, 'ဝယ်နေသည် / Buying');
    }
  }

  const story = storyController({
    ctx, ui, scene: chapterScene, persist,
    player: () => player,
    village: () => village,
    quiet: env.quiet,
    runMill: (seconds) => scene.runMill(seconds),
    openShop: () => openShop(),
    farmBusy: () => task !== null,
  });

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

  const speedFactor = () => story.speedFactor() ?? scene.speedFactor(player);

  const assist = assistController({
    ctx, ui, story,
    player: () => player,
    village: () => village,
    farmAct: (id) => { const t = TARGETS.find((x) => x.id === id); if (t) actAt(t); },
    farmBusy: () => task !== null,
    speedFactor,
    onPlan: env.onPlan,
    auto: env.auto,
    path: env.path,
  });

  ui.onChoice = (i) => story.choose(i);
  ui.onTool = (t) => story.tool(t);
  ui.onDropPots = () => story.dropPole();
  ui.onBuy = buy;

  /** What the hands carry shows on the body, except while something else carries the body. */
  const seen = (): PlayerState => (where === 'away' ? { ...player, bag: {}, tool: 'hand' } : player);
  let farTimer = 0;

  return {
    /** E. True when the farm used it. */
    interact(): boolean {
      if (task || story.busy) return true;
      if (shopOpen) { closeShop(); return true; }
      if (story.interact()) return true;
      const found = findTarget();
      return found ? actAt(found.target) : false;
    },

    key(code: string): boolean {
      if (shopOpen) {
        const n = Number(code.replace('Digit', ''));
        if (code.startsWith('Digit') && n >= 1 && n <= SHOP.length) { buy(n - 1); return true; }
        if (code === 'Escape' || code === 'KeyB') { closeShop(); return true; }
      }
      return assist.key(code) || story.key(code);
    },

    keyUp(code: string) { story.keyUp(code); },
    move(dt: number, input: { forward: number; strafe: number; run: boolean }) { return assist.move(dt) || story.move(dt, input); },
    cameraLift() { return story.cameraLift(); },
    /** The farm's own thing under the pointer, if it has something to offer. */
    look: (x: number, y: number) => (task || shopOpen ? null : assist.look(x, y)),

    prompt(): string | null {
      if (task) return null;
      if (shopOpen) return `1–${SHOP.length} · ဝယ်ရန် / Buy · Esc · ပိတ်ရန် / Close`;
      const helped = assist.prompt();
      if (helped) return helped;
      const own = story.prompt();
      if (own || story.dialogOpen || story.driving || story.team || !near) return own;
      return near.ok ? `E · ${near.label}` : `${near.label.split(' / ')[0]} · ${near.reason || near.label.split(' / ')[1] || ''}`;
    },

    /** The next thing to do for the farm, and where, in the farm's metres. */
    step(): { my: string; en: string; at: { x: number; z: number } | null } {
      const own = story.step();
      const step = own ?? currentStep(player, village);
      const target = TARGETS.find((x) => x.id === step.target);
      return { my: step.my, en: step.en, at: own?.at ?? (target ? { x: target.x, z: target.z } : null) };
    },

    update(dt: number, at: Whereabouts, far: boolean) {
      if (at !== 'farm' && where === 'farm') {
        assist.close();
        assist.cancel(false);
        closeShop();
      }
      where = at;
      animate(dt);
      near = task || where !== 'farm' ? null : findTarget();
      if (shopOpen && near?.target.id !== 'market:supply') closeShop();

      // from far away nothing of the farm is seen but what the hands hold
      farTimer -= dt;
      const draw = !far || farTimer <= 0;
      if (draw) {
        farTimer = 0.5;
        const own = where === 'farm' ? story.step() : null;
        const target = where === 'farm' && !own ? currentStep(player, village).target : null;
        scene.sync(village, seen(), target, ctx.player.x, ctx.player.z, dt, own ? own.at ?? null : null);
      }
      story.update(dt, where, draw ? seen() : null);
      assist.update();
    },

    speedFactor,
    /** Hands full with a job: no walking. */
    get busy() { return task !== null || story.busy; },
    /** A farm conversation, the stall or a farm menu is open. */
    get modal() { return story.dialogOpen || shopOpen || assist.menuOpen; },
    get talking() { return story.dialogOpen; },
    /** What E would do here cannot be done yet; it only says why. */
    get refuses() { return !task && !story.busy && !story.dialogOpen && !shopOpen && !story.driving && !story.team && (story.near ? story.near.ok === false : near ? !near.ok : false); },
    /** On the ox cart or behind the plough: the farm moves the body. */
    get riding() { return story.driving || !!story.team; },
    /** The reins are in the player's hands. */
    get driving() { return story.driving; },
    /** Both hands hold something that cannot be taken onto a vehicle. */
    get laden() { return !!player.bag.yoke || village.plough.where === 'carried'; },
    /** Walking to a job picked from a menu. */
    get auto() { return assist.active; },
    /** While someone sleeps, the night passes at the end of it and not before. */
    get holdsClock() { return pendingSleep !== null || task !== null; },
    cancel: () => { assist.close(); assist.cancel(false); },
    /** What the family's rice needs next, for the Auto farm button. */
    job: () => homeJob(player, village, story.internals.canQuickField()),
    doJob,
    /** Down from the cart, away from the plough and out of the stall, wherever they are. */
    leaveOff() { assist.close(); assist.cancel(false); closeShop(); story.leaveOff(); },
    /** Dev: chapter 2 from a finished tutorial. */
    devStart: () => story.devStart(),

    debug: {
      player, village, story, assist,
      get step() { return story.step() ?? currentStep(player, village); },
      get near() { return near?.target.id ?? null; },
      get busy() { return task !== null || story.busy; },
      get prompt() { return story.prompt(); },
      targets: TARGETS,
      landAt,
      blocked,
      goTo(id: TargetId) {
        const t = TARGETS.find((x) => x.id === id)!;
        ctx.setPose(t.x + (t.halfX ? 0 : 0.3), t.z + (t.halfX ? 0.15 : 0.3), ctx.player.heading);
        if (t.minY) ctx.player.y = 1.62;
      },
      buy,
    },
  };
}

export type Farm = ReturnType<typeof createFarm>;
