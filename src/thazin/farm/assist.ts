import * as THREE from 'three';
import type { FarmHost } from './host';
import { blocked, STEP_UP, surfaceAt } from '../physics';
import { groundHeight } from '../terrain';
import { hillCount, ownStage, planted, rowLine } from './chapter';
import { GHAT_X, GHAT_Z, LOOSE, PLOT, RIVER, riverCenter, TARGETS, type Target, type TargetId } from './layout';
import { actionFor, durationText, myNum, rowStage } from './logic';
import { OWN } from './rules';
import type { Drop, PlayerState, VillageState } from './state';
import type { Story } from './story';
import { tempo } from '../../auto/tempo';
import type { MenuItem } from '../../trip/ui';
import type { FarmUI } from './ui';

// Click to act. Clicking a thing in the world (the water pots, a row, the
// cart, an ox, a stall) opens a menu of everything that makes sense for it
// right now; picking one makes the character walk there and do it, step by
// step, the same jobs the E key does. Any walking key takes control back.

interface PlanStep {
  label: string;
  /** Walk here first. */
  at?: () => { x: number; z: number } | null;
  reach?: number;
  /** Then do this; it may queue more steps in front of the rest. */
  run?: () => PlanStep[] | void;
}

interface Choice extends MenuItem { plan?: () => PlanStep[]; }

type Hit =
  | { kind: 'self' }
  | { kind: 'drop'; drop: Drop }
  | { kind: 'cart' } | { kind: 'ox'; index: number } | { kind: 'plough' } | { kind: 'bahla' }
  | { kind: 'target'; target: Target }
  | { kind: 'ownRow'; row: number }
  | { kind: 'river'; x: number; z: number }
  | { kind: 'loose' };

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export interface AssistEnv {
  ctx: FarmHost;
  ui: FarmUI;
  story: Story;
  player(): PlayerState;
  village(): VillageState;
  /** Runs the tutorial job at a farm target, as E would there. */
  farmAct(id: TargetId): void;
  farmBusy(): boolean;
  speedFactor(): number;
  /** The character is about to walk somewhere for the farm. */
  onPlan(): void;
  /** The way on foot to a spot, round whatever stands between; null when there is none. */
  path(to: { x: number; z: number }): { x: number; z: number }[] | null;
  /** Hands the whole farm over to the Auto farm button's work. */
  auto(): void;
}

export function assistController(env: AssistEnv) {
  const { ctx, ui, story } = env;
  const S = story.internals;
  const P = () => env.player();
  const V = () => env.village();
  const me = () => ({ x: ctx.player.x, z: ctx.player.z });
  const tmp = new THREE.Vector3();
  let plan: PlanStep[] = [];
  let planLabel = '';
  let choices: Choice[] | null = null;
  let stuck = 0;
  let lastD = Infinity;
  let nudge = 0;
  let side = 1;
  let guard = 0;
  /** Corners still to turn on the way to the step under way. */
  let way: { x: number; z: number }[] = [];
  let wayFor: PlanStep | null = null;

  // -------------------------------------------------------------------
  // What is under the mouse

  function pick(x: number, y: number): { hit: Hit; t: number } | null {
    const { origin: o, direction: d } = ctx.ray(x, y);
    let best: { hit: Hit; t: number } | null = null;
    const consider = (hit: Hit, px: number, py: number, pz: number, r: number) => {
      tmp.set(px, py, pz).sub(o);
      const t = tmp.dot(d);
      if (t < 0.5 || t > 45) return;
      const miss = tmp.addScaledVector(d, -t).length();
      if (miss > r) return;
      if (!best || t < best.t) best = { hit, t };
    };
    const v = V();
    const p = P();
    const gy = (px: number, pz: number) => groundHeight(px, pz);
    if (p.bag.yoke || v.plough.where === 'carried' || p.bag.paddy || p.bag.rice || p.bag.plank) consider({ kind: 'self' }, ctx.player.x, ctx.player.y + 1.1, ctx.player.z, 0.55);
    for (const drop of v.drops) consider({ kind: 'drop', drop }, drop.x, gy(drop.x, drop.z) + 0.3, drop.z, 0.9);
    if (p.story.tutorialDone) {
      consider({ kind: 'cart' }, v.cart.x, gy(v.cart.x, v.cart.z) + 1, v.cart.z, 1.5);
      v.oxen.forEach((ox, index) => { if (ox.mode !== 'cart' && ox.mode !== 'plough') consider({ kind: 'ox', index }, ox.x, gy(ox.x, ox.z) + 1, ox.z, 0.95); });
      if (v.plough.where === 'ground') consider({ kind: 'plough' }, v.plough.x, gy(v.plough.x, v.plough.z) + 0.35, v.plough.z, 0.9);
      consider({ kind: 'bahla' }, OWN.bahla.x, gy(OWN.bahla.x, OWN.bahla.z) + 1, OWN.bahla.z, 0.6);
      if (!v.familyFloor) consider({ kind: 'loose' }, (LOOSE.x0 + LOOSE.x1) / 2, LOOSE.y + 0.1, LOOSE.z, 0.6);
    }
    for (const t of TARGETS) {
      if (t.id.startsWith('row:') || t.id === 'river') continue;
      consider({ kind: 'target', target: t }, t.x, (t.minY ? 1.62 : gy(t.x, t.z)) + 0.8, t.z, Math.min(1.3, t.radius));
    }
    // the ground: field rows, tutorial rows, the river bank
    let ground: { x: number; z: number; t: number } | null = null;
    for (let t = 0.5; t < 45; t += 0.25) {
      const px = o.x + d.x * t;
      const py = o.y + d.y * t;
      const pz = o.z + d.z * t;
      if (py <= Math.max(gy(px, pz), RIVER.water)) { ground = { x: px, z: pz, t }; break; }
    }
    const b = best as { hit: Hit; t: number } | null;
    if (b && (!ground || b.t < ground.t + 0.6)) return b;
    if (!ground) return null;
    const r = S.rowAt(ground.x, ground.z, 0.6);
    if (r) return { hit: { kind: 'ownRow', row: r.row }, t: ground.t };
    if (ground.x > PLOT.x0 && ground.x < PLOT.x1) {
      const i = PLOT.rows.findIndex((z) => Math.abs(z - ground!.z) < 0.7);
      if (i >= 0) return { hit: { kind: 'target', target: TARGETS.find((t) => t.id === `row:${i}`)! }, t: ground.t };
    }
    if (Math.abs(ground.x - riverCenter(ground.z)) < RIVER.half + RIVER.bank + 0.5) return { hit: { kind: 'river', x: ground.x, z: ground.z }, t: ground.t };
    return null;
  }

  // -------------------------------------------------------------------
  // Plans

  const go = (label: string, at: () => { x: number; z: number } | null, reach: number, run?: PlanStep['run']): PlanStep => ({ label, at, reach, run });
  const poleDrop = () => S.nearestPoleDrop(999);

  /** A bank point on the village side of the river, level with z. */
  function bankNear(z: number) {
    for (const dz of [0, 2, -2, 4, -4, 6, -6]) {
      const zz = z + dz;
      const x = riverCenter(zz) + RIVER.half + 1.1;
      if (!blocked(x, zz, 0)) return { x, z: zz };
    }
    return { x: GHAT_X, z: GHAT_Z };
  }

  function pickUpPole(): PlanStep[] {
    if (P().bag.yoke) return [];
    const d = poleDrop();
    if (!d) return [];
    return [go('ထမ်းပိုး ပြန်ထမ်း / Shoulder the pole', () => poleDrop(), 0.9, () => { const x = poleDrop(); if (x) S.pickUp(x.id); })];
  }

  function fillPlan(): PlanStep[] {
    return [
      ...pickUpPole(),
      go('မြစ်မှာ ရေခပ် / Fill at the river', () => bankNear(ctx.player.z), 0.5, () => {
        if (P().bag.yoke && P().bag.pot_empty) S.fill();
      }),
    ];
  }

  const fullPots = () => (P().bag.yoke ? P().bag.pot_full ?? 0 : poleDrop()?.full ?? 0);

  function waterOwnRow(row: number): PlanStep[] {
    const mid = () => {
      const f = S.field();
      if (!f) return null;
      const l = rowLine(f, row);
      // stand beside the row, on the side away from the next row
      return { x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2 };
    };
    const steps: PlanStep[] = [];
    if (!fullPots()) steps.push(...fillPlan());
    else steps.push(...pickUpPoleIfFar(mid));
    steps.push(go(`${myNum(row + 1)} တန်းဆီ / To row ${row + 1}`, mid, 0.5, () => { if (P().bag.yoke) S.dropPole(); }));
    steps.push({ label: 'ရေလောင်း / Pour', run: () => {
      const d = S.nearestPoleDrop(4);
      if (d && (d.full ?? 0) > 0) S.pour(row, d.id);
      else S.toast('ရေပြည့်အိုး မရှိ · No full pot here', false);
    } });
    return steps;
  }

  /** If the pole was set down far from where it is needed, carry it along. */
  function pickUpPoleIfFar(where: () => { x: number; z: number } | null): PlanStep[] {
    const d = poleDrop();
    const w = where();
    if (P().bag.yoke || !d || !w || dist(d, w) < 3) return [];
    return pickUpPole();
  }

  function dryOwnRows() {
    const f = S.field();
    if (!f) return [];
    const now = V().minutes;
    return f.rows.map((r, i) => ({ r, i, s: ownStage(f, r, now) }))
      .filter(({ r, s }) => (s.stage === 'planted' || s.stage === 'growing') && r.water < OWN.potsPerRow)
      .map(({ i }) => i);
  }

  function waterAll(): PlanStep[] {
    return [{ label: 'ရေမစိုသေးတဲ့ အတန်းအားလုံး / Every dry row', run: () => {
      const dry = dryOwnRows();
      if (!dry.length || guard++ > 12) { S.toast('အတန်းအားလုံး ရေစိုပြီ · Every row is wet', true); return []; }
      return [...waterOwnRow(dry[0]), ...waterAll()];
    } }];
  }

  function waterTutorialRow(i: number): PlanStep[] {
    const t = TARGETS.find((x) => x.id === `row:${i}`)!;
    const steps: PlanStep[] = [];
    if ((P().bag.pot_full ?? 0) < 2) steps.push(...fillPlan());
    else steps.push(...pickUpPole());
    steps.push(go(`စမ်းလယ် ${myNum(i + 1)} တန်း / Plot row ${i + 1}`, () => ({ x: Math.max(t.x - t.halfX!, Math.min(t.x + t.halfX!, ctx.player.x)), z: t.z + 0.75 }), 0.4, () => env.farmAct(t.id)));
    return steps;
  }

  function plantRow(row: number): PlanStep[] {
    const ends = () => {
      const f = S.field();
      if (!f) return null;
      return rowLine(f, row);
    };
    return [
      { label: 'ပျိုး ကိုင် / Seedlings in hand', run: () => S.setTool('seedlings') },
      go('အတန်းထိပ် / Row head', () => { const l = ends(); return l && { x: l.x0, z: l.z0 }; }, 0.25, () => {
        const l = ends();
        if (l) S.face({ x: l.x1, z: l.z1 });
        if (!S.startPlanting()) S.toast('ဒီအတန်း စိုက်လို့မရ · Nothing to plant here', false);
      }),
      go('အတန်းတလျှောက် စိုက် / Planting along the row', () => { const l = ends(); return l && { x: l.x1, z: l.z1 }; }, 0.2, () => S.stopPlanting()),
    ];
  }

  function cutRow(row: number): PlanStep[] {
    const mid = () => {
      const f = S.field();
      if (!f) return null;
      const l = rowLine(f, row);
      return { x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2 };
    };
    return [
      { label: 'တံစဉ် ကိုင် / Sickle in hand', run: () => S.setTool('sickle') },
      go(`${myNum(row + 1)} တန်း ရိတ် / Cut row ${row + 1}`, mid, 0.5, () => S.harvest(row)),
    ];
  }

  // -------------------------------------------------------------------
  // Menus

  /** Everything about the water pots, wherever they are. */
  function potChoices(): Choice[] {
    const p = P();
    const out: Choice[] = [];
    const drop = poleDrop();
    const carrying = !!p.bag.yoke;
    if (!carrying && !drop) return out;
    const empty = carrying ? p.bag.pot_empty ?? 0 : drop?.empty ?? 0;
    const full = fullPots();
    for (const row of dryOwnRows()) {
      out.push({ my: `${myNum(row + 1)} တန်းကို ရေလောင်း`, en: full ? `Water row ${row + 1}` : `Fetch water, then water row ${row + 1}`, ok: true, plan: () => waterOwnRow(row) });
    }
    if (dryOwnRows().length > 1) out.push({ my: 'ရေမစိုသေးတဲ့ အတန်းအားလုံး လောင်း', en: 'Water every dry row (fetching water as needed)', ok: true, plan: () => { guard = 0; return waterAll(); } });
    const v = V();
    v.fields[0].rows.forEach((r, i) => {
      if (rowStage(r, v.minutes).stage !== 'planted') return;
      out.push({ my: `စမ်းလယ် ${myNum(i + 1)} တန်းကို ရေလောင်း`, en: `Water tutorial row ${i + 1} (needs both pots full)`, ok: true, plan: () => waterTutorialRow(i) });
    });
    out.push({ my: 'မြစ်မှာ ရေဖြည့်', en: empty ? 'Fill the empty pots at the river' : 'The pots are full', ok: empty > 0, reason: 'ရေပြည့်နေပြီ · Already full', plan: fillPlan });
    if (carrying) out.push({ my: 'ဒီမှာ ချထား (G)', en: 'Put the pole and pots down here', ok: true, plan: () => [{ label: 'ချ / Put down', run: () => S.dropPole() }] });
    else if (drop) out.push({ my: 'ထမ်းပိုး ပြန်ထမ်း', en: 'Shoulder the pole again', ok: true, plan: pickUpPole });
    return out;
  }

  const autoChoice: Choice = { my: '▶ လယ်အလုပ် တစ်ဆင့်ချင်း လုပ်မယ်', en: 'Work through the farm, deciding each step (O)', ok: true, plan: () => [{ label: 'လယ်အလုပ် / Farm work', run: env.auto }] };

  /** The same E actions that exist around a spot, as menu lines. */
  function nearbyChoices(at: { x: number; z: number }, radius: number): Choice[] {
    return S.candidates()
      .filter((c) => !c.hint && dist(c.at, at) < radius && !(c.at.x === ctx.player.x && c.at.z === ctx.player.z))
      .map((c) => {
        const [my, en] = c.label.split(' / ');
        const target = c.at;
        return {
          my, en: en ?? '', ok: c.ok !== false, reason: c.reason,
          plan: () => [go(my, () => target, Math.min(1.1, c.reach * 0.6), () => {
            // run it as E would from here, if it is still offered
            const again = S.candidates().find((x) => x.label === c.label);
            (again ?? c).run();
          })],
        };
      });
  }

  function farmChoice(t: Target): Choice | null {
    const a = actionFor(t.id, P(), V());
    if (!a) return null;
    const [my, en] = a.label.split(' / ');
    const upstairs = t.minY !== undefined;
    if (upstairs && ctx.player.y < 1.2) return { my, en: en ?? '', ok: false, reason: 'အိမ်ပေါ် အရင်တက်ပါ · Climb the stairs first' };
    return {
      my, en: en ?? '', ok: a.ok || !!a.menu, reason: a.reason,
      plan: () => [go(my, () => ({ x: t.halfX ? Math.max(t.x - t.halfX, Math.min(t.x + t.halfX, ctx.player.x)) : t.x + 0.4, z: t.z + (t.halfX ? 0.75 : 0.4) }), Math.min(1, t.radius * 0.6), () => env.farmAct(t.id))],
    };
  }

  function choicesFor(hit: Hit): { title: string; items: Choice[] } {
    const v = V();
    switch (hit.kind) {
      case 'self': {
        const items = potChoices();
        if (v.plough.where === 'carried') items.push({ my: 'ထွန်တုံး ဒီမှာချ (G)', en: 'Set the plough down here', ok: true, plan: () => [{ label: 'G', run: () => { story.key('KeyG'); } }] });
        const pts = S.cartPts();
        items.push(...nearbyChoices(pts.rear, 1.2));
        return { title: 'ကိုယ်တိုင် · You', items };
      }
      case 'drop':
        if (hit.drop.kind === 'pole') return { title: 'ရေအိုး · Water pots', items: potChoices() };
        return { title: 'အိတ် · Sack', items: nearbyChoices(hit.drop, 1.2) };
      case 'cart': return { title: 'လှည်း · Cart', items: nearbyChoices(v.cart, 3.2) };
      case 'ox': return { title: 'နွား · Ox', items: nearbyChoices(v.oxen[hit.index], 1.2) };
      case 'plough': return { title: 'ထွန်တုံး · Plough', items: nearbyChoices(v.plough, 1.2) };
      case 'bahla': return { title: 'ဦးဘလှ · U Ba Hla', items: [...nearbyChoices({ x: OWN.bahla.x, z: OWN.bahla.z }, 1), ...(S.canQuickField() ? [{ my: 'ဦးဘလှကို လယ်ထွန်ခိုင်း', en: 'Let U Ba Hla plough a field of three rows for you', ok: true, plan: () => [{ label: 'လယ်ထွန် / Ploughing', run: S.quickField }] }] : [])] };
      case 'loose': return { title: 'လှုပ်နေတဲ့ ပျဉ် · Loose board', items: [{ my: 'ပျဉ်ပြားတပ်', en: 'Fit the plank: open Build Mode (Q) on the veranda, then E', ok: false, reason: P().bag.plank ? 'အိမ်ပေါ်တက်ပြီး Q · Go up and press Q' : 'ပျဉ်ပြား ဝယ်ပါ · Buy a plank first' }] };
      case 'river': return { title: 'မြစ် · River', items: potChoices().filter((c) => c.my.includes('ရေဖြည့်')).concat(P().bag.yoke || poleDrop() ? [] : [{ my: 'ရေခပ်', en: 'You need the pole and pots from the hut', ok: false, reason: 'တဲနားက ထမ်းပိုး ယူပါ · Take the pole and pots by the hut' }]) };
      case 'target': {
        const t = hit.target;
        const items: Choice[] = [];
        if (t.id.startsWith('row:')) {
          const i = Number(t.id.slice(4));
          const st = rowStage(v.fields[0].rows[i], v.minutes).stage;
          if (st === 'planted' && (P().bag.yoke || poleDrop())) items.push(...potChoices().filter((c) => c.my.startsWith(`စမ်းလယ် ${myNum(i + 1)}`)));
          else { const c = farmChoice(t); if (c) items.push(c); }
        } else {
          items.push(...nearbyChoices(t, 2.6));
          const c = farmChoice(t);
          if (c && !items.some((x) => x.my === c.my)) items.push(c);
        }
        if (t.id.startsWith('row:')) items.unshift(autoChoice);
        return { title: t.id.startsWith('row:') ? 'စမ်းလယ် · Tutorial plot' : '', items };
      }
      case 'ownRow': {
        const f = S.field()!;
        const row = f.rows[hit.row];
        const st = ownStage(f, row, v.minutes);
        const items: Choice[] = [autoChoice];
        const n = myNum(hit.row + 1);
        if (st.stage === 'ploughed' || st.stage === 'planting' || st.stage === 'stubble' || (st.stage === 'planted' && planted(row) < hillCount(f))) {
          const can = !!P().bag.seedlings || planted(row) > 0;
          items.push({ my: `${n} တန်းကို ပျိုးစိုက် (အလိုအလျောက်)`, en: 'Plant the whole row: walk along it planting hills', ok: can, reason: 'ပျိုးစည်း မရှိ · Buy seedlings at the market', plan: () => plantRow(hit.row) });
        }
        if ((st.stage === 'planted' || st.stage === 'growing') && row.water < OWN.potsPerRow) {
          const pots = potChoices();
          if (pots.length) items.push(...pots.filter((c) => !c.my.startsWith('စမ်းလယ်')));
          else items.push({ my: `${n} တန်းကို ရေလောင်း`, en: 'You need the pole and pots from the hut', ok: false, reason: 'တဲနားက ထမ်းပိုး ယူပါ · Take the pole and pots by the hut' });
        }
        if (st.stage === 'ripe') items.push({ my: `${n} တန်းကို ရိတ်`, en: `Cut row ${hit.row + 1} with the sickle`, ok: !!P().bag.sickle, reason: 'တံစဉ် လိုတယ် · You need a sickle', plan: () => cutRow(hit.row) });
        if (st.stage === 'growing' && row.water >= OWN.potsPerRow) {
          const left = durationText(st.left);
          items.push({ my: `ရိတ်ရန် ${left.my}`, en: `Ready in ${left.en}`, ok: false, reason: '' });
        }
        return { title: `ကိုယ့်လယ် ${n} တန်း · Your row ${hit.row + 1}`, items };
      }
    }
  }

  // -------------------------------------------------------------------

  /** What a click at this point would offer, how far off it is, or null. */
  function look(x: number, y: number) {
    if (story.dialogOpen || story.driving || story.team || env.farmBusy() || story.busy) return null;
    const found = pick(x, y);
    if (!found) return null;
    const { title, items } = choicesFor(found.hit);
    if (!items.length) return null;
    const ready = items.filter((c) => c.ok);
    return {
      distance: found.t,
      title: title || items[0].my,
      state: ready.length ? `Click · ${ready.slice(0, 2).map((c) => c.my).join(' / ')}${ready.length > 2 ? ' …' : ''}` : (items[0].reason ?? items[0].en),
      open() {
        choices = items;
        ui.menu({ x: (x + 1) / 2 * window.innerWidth, y: (1 - y) / 2 * window.innerHeight, title, items });
      },
    };
  }

  function close() {
    choices = null;
    ui.menu(null);
  }

  function choose(i: number) {
    const c = choices?.[i];
    if (!c) return;
    if (!c.ok) { if (c.reason) ui.toast(c.reason, false); return; }
    close();
    if (!c.plan) return;
    plan = c.plan();
    planLabel = c.my;
    env.onPlan();
    stuck = 0;
    lastD = Infinity;
    ui.toast(`${c.my} · WASD နဲ့ ရပ်နိုင် · Any walking key stops it`, true);
  }

  function cancel(note = true) {
    if (!plan.length) return;
    plan = [];
    if (S.planting) S.stopPlanting();
    ctx.player.vx = ctx.player.vz = 0;
    if (note) ui.toast('အလိုအလျောက် ရပ်ပြီ · Stopped', true);
  }

  ui.onMenu = choose;
  ui.onMenuClose = close;

  return {
    get active() { return plan.length > 0; },
    get menuOpen() { return choices !== null; },

    look,
    close,

    key(code: string): boolean {
      if (choices) {
        const n = Number(code.replace('Digit', ''));
        if (code.startsWith('Digit') && n >= 1 && n <= choices.length) { choose(n - 1); return true; }
        if (code === 'Escape') { close(); return true; }
        if (code === 'KeyE') { const first = choices.findIndex((c) => c.ok); if (first >= 0) choose(first); return true; }
      }
      if (plan.length && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape'].includes(code)) { cancel(); return code === 'Escape'; }
      return false;
    },

    prompt(): string | null {
      if (choices) return `1–${choices.length} · ရွေးရန် / Choose · Esc`;
      if (plan.length) return `→ ${planLabel} · ${plan[0].label.split(' / ')[0]} · WASD ရပ်`;
      return null;
    },

    /** Walks the character toward the current step. */
    move(dt: number): boolean {
      if (!plan.length || story.busy || env.farmBusy() || story.dialogOpen) return false;
      const step = plan[0];
      const goal = step.at?.();
      if (!goal || dist(goal, me()) <= (step.reach ?? 0.5)) return false;
      if (wayFor !== step) {
        wayFor = step;
        // a row is planted in a straight line
        way = S.planting || dist(goal, me()) < 2 ? [] : env.path(goal)?.slice(0, -1) ?? [];
        lastD = Infinity;
      }
      while (way.length && dist(way[0], me()) < 0.3) { way.shift(); lastD = Infinity; }
      const at = way[0] ?? goal;
      const d = dist(at, me());
      const speed = 1.9 * env.speedFactor() * tempo.value;
      let dx = (at.x - ctx.player.x) / d;
      let dz = (at.z - ctx.player.z) / d;
      if (nudge > 0) {
        // step sideways round whatever is in the way
        nudge -= dt;
        [dx, dz] = [-dz * side, dx * side];
      }
      const stepLen = Math.min(d, speed * dt);
      const nx = ctx.player.x + dx * stepLen;
      const nz = ctx.player.z + dz * stepLen;
      const ok = (x: number, z: number) => !blocked(x, z, ctx.player.y) && surfaceAt(x, z, ctx.player.y).h <= ctx.player.y + STEP_UP;
      if (ok(nx, ctx.player.z)) ctx.player.x = nx;
      if (ok(ctx.player.x, nz)) ctx.player.z = nz;
      const under = surfaceAt(ctx.player.x, ctx.player.z, ctx.player.y);
      ctx.player.y += (under.h - ctx.player.y) * Math.min(1, dt * 20);
      ctx.player.vx = dx * speed;
      ctx.player.vz = dz * speed;
      const want = Math.atan2(-dx, -dz);
      let turn = want - ctx.player.heading;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      ctx.player.heading += turn * Math.min(1, dt * 10);
      // stuck: try the other side, then give up
      const after = dist(at, me());
      if (after > lastD - speed * dt * 0.25) stuck += dt; else stuck = Math.max(0, stuck - dt);
      lastD = after;
      if (stuck > 0.8 && nudge <= 0) { nudge = 0.7; side = -side; }
      if (stuck > 4) {
        cancel(false);
        ui.toast('လမ်းပိတ်နေတယ် · Can’t get there from here. Walk closer and try again', false);
      }
      return true;
    },

    update() {
      if (!plan.length) return;
      if (story.busy || env.farmBusy() || story.dialogOpen) return;
      const step = plan[0];
      const at = step.at?.();
      if (step.at && !at) { cancel(false); return; }
      if (at && dist(at, me()) > (step.reach ?? 0.5)) return;
      plan.shift();
      stuck = 0;
      lastD = Infinity;
      ctx.player.vx = ctx.player.vz = 0;
      const more = step.run?.();
      if (more && more.length) plan.unshift(...more);
    },

    cancel,
    /** One of the jobs above, begun without the menu. */
    job(kind: 'water' | 'waterOwn' | 'plantOwn' | 'cutOwn', row: number) {
      close();
      plan = kind === 'water' ? waterTutorialRow(row) : kind === 'waterOwn' ? waterOwnRow(row) : kind === 'plantOwn' ? plantRow(row) : cutRow(row);
      planLabel = plan[0]?.label.split(' / ')[0] ?? '';
      env.onPlan();
      stuck = 0;
      lastD = Infinity;
    },
    get debug() { return { plan: plan.map((s) => s.label), choices: choices?.map((c) => c.my) ?? null }; },
    choose,
  };
}

export type Assist = ReturnType<typeof assistController>;
