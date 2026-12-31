import { voices } from '../../audio/voices';
import type { FarmHost } from './host';
import type { Work as Pose } from '../avatar';
import { blocked } from '../physics';
import { groundHeight } from '../terrain';
import { applyOwn, checkOwn, hillCount, ownField, ownStage, planted, rowLine, type OwnCommand, type OwnResult } from './chapter';
import { ChapterScene, type ChapterMotion } from './fieldscene';
import { distances, landAt, stripOk } from './land';
import { LOOSE, MARKET, MILL, RIVER, riverCenter, TARGETS } from './layout';
import { advance, apply, durationText, hourOf, kyatText, myNum, type Step } from './logic';
import { HOURS, MILL_FEE, OWN, RICE_PRICE } from './rules';
import type { OwnField, PlayerState, Tool, VillageState } from './state';
import type { DialogView } from '../../trip/ui';
import type { FarmUI } from './ui';
import type { Whereabouts } from './index';
import { tempo } from '../../auto/tempo';

// Chapter 2 controller: "the first bag of rice from your own field".
// It turns key presses into the commands in chapter.ts, moves the oxen,
// the cart and the plough team, and tells the HUD what to do next.

const dirX = (h: number) => -Math.sin(h);
const dirZ = (h: number) => -Math.cos(h);
const headingTo = (dx: number, dz: number) => Math.atan2(-dx, -dz);
function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const MILL_SPOT = { x: MILL.x1 + 0.9, z: (MILL.z0 + MILL.z1) / 2 };
const RICE_SPOT = { x: MARKET.rice.x + 1.6, z: MARKET.rice.z };
const SUPPLY_SPOT = { x: MARKET.supply.x + 1.6, z: MARKET.supply.z };
const LOOSE_SPOT = { x: (LOOSE.x0 + LOOSE.x1) / 2, z: LOOSE.z, y: LOOSE.y };
const BAHLA = { x: OWN.bahla.x, z: OWN.bahla.z };

interface Task {
  label: string;
  pose: Pose;
  duration: number;
  t: number;
  done: () => void;
  tick?: (k: number, dt: number) => void;
}

interface Candidate { label: string; at: { x: number; z: number }; reach: number; run: () => void; ok?: boolean; reason?: string; /** A hint only: anything real nearby wins. */ hint?: boolean; }

interface Team {
  x: number; z: number; heading: number;
  lowered: boolean;
  start: { x: number; z: number } | null;
  /** Following a guide line for row 2 onward. */
  snap: { x0: number; z0: number; x1: number; z1: number; length: number; travelled: number; line: { x0: number; z0: number; x1: number; z1: number } } | null;
}

export interface StoryEnv {
  ctx: FarmHost;
  ui: FarmUI;
  scene: ChapterScene;
  player(): PlayerState;
  village(): VillageState;
  persist(): void;
  runMill(seconds: number): void;
  openShop(): void;
  farmBusy(): boolean;
  /** Nobody else is speaking and no other panel is open. */
  quiet(): boolean;
}

export function storyController(env: StoryEnv) {
  const { ctx, ui, scene } = env;
  const sound = ctx.sound;
  let task: Task | null = null;
  let dialog: { view: DialogView; choose: (i: number) => void } | null = null;
  let cartSpeed = 0;
  let creakDistance = 0;
  let jolt = 0;
  let joltWarned = false;
  let team: Team | null = null;
  let planting = false;
  let eHeld = false;
  let build = false;
  let liftTimer = 0;
  let lineTimer = 0;
  let grazeTimer = 30;
  let near: Candidate | null = null;
  let landView: { ok: boolean; text: string } | null = null;
  const trail: { x: number; z: number }[] = [];
  const oxAnim = [0, 1].map(() => ({ speed: 0, grazing: true, delay: 0, wander: 0, tx: 0, tz: 0, bell: Math.random() }));
  const motion: ChapterMotion = {
    oxen: oxAnim, cartRolled: 0, team: null, liveFurrow: null, guides: [], ropes: [false, false],
    buildGhost: false, laying: null, pouring: null, cutting: null,
  };

  const P = () => env.player();
  const V = () => env.village();
  const flags = () => P().story.flags;
  const me = () => ({ x: ctx.player.x, z: ctx.player.z });

  function run(cmd: OwnCommand, quiet = false): OwnResult {
    const r = applyOwn(cmd, P(), V());
    if (r.ok) {
      advance(V(), [P()], r.minutes);
      if (r.message && !quiet) ui.toast(r.message, true);
      env.persist();
    } else if (r.message) {
      ui.toast(r.message, false);
    }
    return r;
  }

  function start(label: string, pose: Pose, duration: number, done: () => void, tick?: Task['tick']) {
    task = { label, pose, duration, t: 0, done, tick };
    ctx.avatar.work = pose;
  }

  function face(at: { x: number; z: number }) {
    const dx = at.x - ctx.player.x;
    const dz = at.z - ctx.player.z;
    if (Math.hypot(dx, dz) > 0.2) ctx.player.heading = headingTo(dx, dz);
  }

  function say(who: string, my: string, en: string, choices: DialogView['choices'] = [{ my: 'ဟုတ်ကဲ့', en: 'OK' }], choose: (i: number) => void = () => {}) {
    dialog = { view: { who, my, en, choices }, choose };
    ui.dialog(dialog.view);
  }

  function closeDialog() {
    dialog = null;
    ui.dialog(null);
  }

  /** A short spoken line, shown like a notice and remembered so it is said once. */
  function remark(key: string, who: string, my: string, en: string) {
    if (flags()[`said:${key}`]) return false;
    flags()[`said:${key}`] = true;
    ui.toast(`${who}: “${my}” · ${en}`, true);
    voices.say(who, `“${my}”`);
    return true;
  }

  // -------------------------------------------------------------------
  // Where things are

  const following = () => V().oxen.filter((o) => o.mode === 'follow').length;
  const cartPts = () => ChapterScene.cartPoints(V().cart.x, V().cart.z, V().cart.heading);
  const driving = () => V().cart.driver === P().id;
  const ploughing = () => V().plough.where === 'hitched' && V().plough.by === P().id;
  const field = () => ownField(V(), P().id);
  const cartNear = (spot: { x: number; z: number }, reach: number) => dist(V().cart, spot) < reach;
  const riverEdge = (x: number, z: number) => Math.abs(x - riverCenter(z)) - RIVER.half;

  /** The nearest row of the player's field to a point, and how far along it. */
  function rowAt(x: number, z: number, reach = 0.65) {
    const f = field();
    if (!f) return null;
    let best: { row: number; along: number; index: number; d: number } | null = null;
    f.rows.forEach((_, i) => {
      const l = rowLine(f, i);
      const ax = x - l.x0;
      const az = z - l.z0;
      const along = ax * f.dx + az * f.dz;
      const across = Math.abs(-ax * f.dz + az * f.dx);
      if (along < -0.4 || along > f.length + 0.4 || across > reach) return;
      if (!best || across < best.d) best = { row: i, along, index: clamp(Math.round(along / OWN.hillGap), 0, hillCount(f) - 1), d: across };
    });
    return best as { row: number; along: number; index: number; d: number } | null;
  }

  /** Lines where the next row may go: one side once the second row is down, either side before. */
  function nextRowLines(f: OwnField) {
    const sides: (1 | -1)[] = f.side !== 0 ? [f.side] : [1, -1];
    return sides.map((side) => rowLine({ ...f, side }, f.rows.length, side));
  }

  function nearestPoleDrop(maxD: number) {
    let best = null;
    let bd = maxD;
    for (const d of V().drops) {
      if (d.kind !== 'pole') continue;
      const k = dist(d, me());
      if (k < bd) { bd = k; best = d; }
    }
    return best;
  }

  // -------------------------------------------------------------------
  // What E does here

  function candidates(): Candidate[] {
    const p = P();
    const v = V();
    const out: Candidate[] = [];
    if (!p.story.tutorialDone) {
      // the pot-drop button works in the tutorial too: pick the pole back up
      for (const d of v.drops) if (d.kind === 'pole') out.push({ label: 'ထမ်းပိုး ပြန်ထမ်းရန် / Shoulder the pole', at: d, reach: 1.6, run: () => pickUp(d.id) });
      return out;
    }
    const f = field();
    const pts = cartPts();

    out.push({ label: 'ဦးဘလှနဲ့ စကားပြောရန် / Talk to U Ba Hla', at: BAHLA, reach: 2.4, run: talkBahla });

    if (p.story.flags.lent) {
      v.oxen.forEach((o, i) => {
        if (o.mode !== 'graze' && o.mode !== 'stand') return;
        out.push({ label: `နွားကို ခေါ်ရန် / Call the ox`, at: o, reach: 2.6, run: () => callOx(i) });
      });
    }

    // the plough on the ground
    if (v.plough.where === 'ground') {
      if (following() >= 2 && p.story.flags.ploughLoaded) {
        out.push({ label: 'နွားတွေကို ထွန်တုံးနဲ့ ချိတ်ရန် / Yoke the oxen to the plough', at: v.plough, reach: 2, run: hitchPlough });
      } else if (p.story.flags.ploughLoaded && v.cart.hitched) {
        // the plough is down at the field: the oxen come off the cart next, not the plough back up
        out.push({ label: 'ထွန်တုံးနဲ့ ချိတ်ရန် / Yoke to the plough', at: v.plough, reach: 2, run: () => {}, ok: false, reason: 'နွားတွေကို လှည်းက အရင်ဖြုတ်ပါ (လှည်းရှေ့မှာ E) · First unyoke the oxen at the front of the cart (E)' });
      } else if (p.story.flags.ploughLoaded && following() < 2) {
        out.push({ label: 'ထွန်တုံးနဲ့ ချိတ်ရန် / Yoke to the plough', at: v.plough, reach: 2, run: () => {}, ok: false, reason: 'နွားနှစ်ကောင်လုံး ခေါ်လာပါ · Call both oxen over first' });
      } else {
        out.push({ label: 'ထွန်တုံးကို လက်နှစ်ဖက်နဲ့ မရန် / Lift the plough', at: v.plough, reach: 1.8, run: takePlough });
      }
    }

    // the cart: rear for loads, front for the yoke, side for the seat
    if (!driving()) {
      const rear = pts.rear;
      if (v.plough.where === 'carried') out.push({ label: 'ထွန်တုံးကို လှည်းပေါ် အလျားလိုက်တင်ရန် / Lay the plough on the cart', at: rear, reach: 1.8, run: () => load('plough') });
      else if (p.bag.paddy) out.push({ label: 'စပါးအိတ်ကို လှည်းပေါ်တင်ရန် / Load the paddy sack', at: rear, reach: 1.8, run: () => load('paddy') });
      else if (p.bag.rice) out.push({ label: 'ဆန်အိတ်ကို လှည်းပေါ်တင်ရန် / Load the rice bag', at: rear, reach: 1.8, run: () => load('rice') });
      else if (v.cart.load.plough) out.push({ label: 'ထွန်တုံးကို လှည်းပေါ်က ချရန် / Unload the plough', at: rear, reach: 1.8, run: unloadPlough });
      if (!v.cart.hitched && following() >= 2 && v.plough.where !== 'carried') out.push({ label: 'နွားတွေကို လှည်းနဲ့ ချိတ်ရန် / Yoke the oxen to the cart', at: pts.front, reach: 2.2, run: hitchCart });
      if (v.cart.hitched) {
        out.push({ label: 'လှည်းပေါ်တက်ပြီး ကြိုးကိုင်ရန် / Sit up front and take the reins', at: pts.seat, reach: 1.9, run: mount });
        out.push({ label: 'နွားတွေကို လှည်းက ဖြုတ်ရန် / Unyoke the oxen', at: pts.front, reach: 1.6, run: () => run({ type: 'unhitchCart' }) });
      }
    }

    for (const d of v.drops) {
      if (d.kind === 'pole') out.push({ label: 'ထမ်းပိုး ပြန်ထမ်းရန် / Shoulder the pole', at: d, reach: 1.4, run: () => pickUp(d.id) });
      if (d.kind === 'sack') out.push({ label: d.item === 'rice' ? 'ဆန်အိတ် ပြန်ကောက်ရန် / Pick up the rice bag' : 'စပါးအိတ် ပြန်ကောက်ရန် / Pick up the sack', at: d, reach: 1.5, run: () => pickUp(d.id) });
    }

    // on a row of the field
    if (f && !ploughing()) {
      const r = rowAt(ctx.player.x, ctx.player.z, 0.9);
      if (r) {
        const row = f.rows[r.row];
        const st = ownStage(f, row, v.minutes);
        const n = myNum(r.row + 1);
        if (st.stage === 'ripe') {
          out.push({ label: `${n} တန်းကို ရိတ်ရန် / Cut row ${r.row + 1}`, at: me(), reach: 1, run: () => harvest(r.row), ok: p.tool === 'sickle', reason: 'တံစဉ် ရွေးပါ (3) · Pick the sickle (3)' });
        } else if ((st.stage === 'planted' || (st.stage === 'growing' && row.water < OWN.potsPerRow)) && row.water < OWN.potsPerRow) {
          const drop = nearestPoleDrop(4);
          if (drop && (drop.full ?? 0) > 0) out.push({ label: `ရေအိုးမပြီး ${n} တန်းကို လောင်းရန် / Lift a pot and water row ${r.row + 1}`, at: me(), reach: 1, run: () => pour(r.row, drop.id) });
          else if (p.bag.yoke) out.push({ label: 'ထမ်းပိုးကို အရင်ချပါ (G) / Put the pole down first (G)', at: me(), reach: 1, run: dropPole });
        } else if ((st.stage === 'ploughed' || st.stage === 'planting' || st.stage === 'stubble') && p.tool !== 'seedlings') {
          out.push({ label: 'ပျိုး ရွေးပါ (2) / Pick seedlings (2)', at: me(), reach: 1, run: () => setTool('seedlings'), ok: !!p.bag.seedlings || planted(row) > 0, reason: 'ပျိုးစည်း မရှိ · Buy seedlings at the market', hint: true });
        } else if (st.stage === 'growing') {
          const left = durationText(st.left);
          out.push({ label: `ရိတ်ရန် ${left.my} / Ready in ${left.en}`, at: me(), reach: 1, run: () => {}, ok: false, reason: '', hint: true });
        }
      }
    }

    // riverbank: crouch and fill the two pots one at a time
    if (p.bag.yoke && p.bag.pot_empty) {
      const e = riverEdge(ctx.player.x, ctx.player.z);
      if (e > -0.6 && e < RIVER.bank + 1.4) out.push({ label: 'ထိုင်ပြီး ရေအိုး ၂ လုံး ခပ်ရန် / Crouch and fill both pots', at: me(), reach: 1, run: fill });
    }

    // the mill
    if (v.cart.load.paddy && cartNear(MILL_SPOT, 10)) {
      out.push({ label: `စပါးအိတ်ကို ဆန်စက်ပိုင်ရှင်ကို ပေးရန် / Hand the sack to the miller (${kyatText(MILL_FEE * (v.cart.load.paddy ?? 0))})`, at: MILL_SPOT, reach: 2.6, run: millCart });
    } else if (v.cart.load.paddy) {
      out.push({ label: 'လှည်းကို ဆန်စက်နား ရပ်ပါ / Park the cart beside the mill', at: MILL_SPOT, reach: 2.6, run: () => {}, ok: false, reason: 'လှည်းကို ဆန်စက်နား ရပ်ပါ · Park the cart beside the mill' });
    }
    if (v.millOutput[p.id]) out.push({ label: 'ကြိတ်ပြီးသား ဆန်အိတ် ယူရန် / Take the rice bag', at: MILL_SPOT, reach: 2.6, run: collectRice });

    // the market
    if (v.cart.load.rice || p.bag.rice) out.push({ label: 'ဆန်ကုန်သည်နဲ့ ဈေးညှိရန် / Talk to the rice trader', at: RICE_SPOT, reach: 2.2, run: sellMenu });
    if (p.story.flags.lent && !p.story.flags.askedPlank) out.push({ label: 'ပျဉ်ပြားဈေး မေးရန် / Ask about a plank', at: SUPPLY_SPOT, reach: 2.2, run: askPlank });

    // the veranda, in Build Mode
    if (build && ctx.player.y > 1.2) out.push({ label: 'ဒီနေရာမှာ ပျဉ်ပြားတပ်ရန် / Fit the plank here', at: LOOSE_SPOT, reach: 1.5, run: fixFloor });
    return out;
  }

  function findCandidate() {
    if (dialog || driving() || ploughing()) return null;
    let best: Candidate | null = null;
    let bd = Infinity;
    for (const c of candidates()) {
      const raw = dist(c.at, me());
      if (raw > c.reach) continue;
      const d = raw + (c.hint ? 3 : 0);
      if (d >= bd) continue;
      best = c;
      bd = d;
    }
    return best;
  }

  // -------------------------------------------------------------------
  // Actions

  function talkBahla() {
    const p = P();
    face(BAHLA);
    if (!p.story.flags.lent) {
      say('ဦးဘလှ · U Ba Hla',
        'ပျဉ်ပြားက ရွာဈေးမှာ ဝယ်လို့ရတယ်။ မင်း မနေ့က စပါးရိတ်တတ်သွားပြီမဟုတ်လား။ ဒီတစ်ခါ မင်းစိုက်တဲ့ဆန်ကို မင်းကိုယ်တိုင် သွားရောင်းကြည့်ပါလား။',
        'You can buy a plank at the village market. You learned to cut paddy yesterday, didn\'t you? This time, why not sell rice you grew yourself?',
        [{ my: 'ကိုယ်ပိုင်လယ်ဖော်မယ်', en: 'Start Your Own Field' }, { my: 'နောက်မှ', en: 'Later' }],
        (i) => {
          if (i !== 0) return;
          if (!run({ type: 'startOwn' }).ok) return;
          setTool('hand');
          sound.chime();
          setTimeout(() => say('ဦးဘလှ · U Ba Hla',
            'ငါ့နွားနှစ်ကောင်က ခြံစည်းရိုးအပြင်ဘက်မှာ စားနေတယ်။ ထွန်တုံးက လယ်တဲဘေးမှာ။ လှည်းကို ယူသွား။ မစိုက်ခင် မြေကို အရင်ရွေးနော်။',
            'My two oxen are grazing outside the fence. The plough is by the field hut. Take the cart. Choose your land before you plant.'), 50);
        });
      return;
    }
    const f = field();
    const v = V();
    if (v.familyFloor) say('ဦးဘလှ · U Ba Hla', 'မနက်က ငါ့လှည်းနဲ့ ထွန်တုံးသယ်သွားတာ။ ညနေကျတော့ မင်းလယ်က ဆန်နဲ့ အိမ်ကြမ်းခင်း ခင်းလိုက်ပြီပေါ့။', 'This morning you took my cart and plough. By evening, rice from your own field has paid for your floor.');
    else if (v.cart.load.paddy || p.bag.paddy) say('ဦးဘလှ · U Ba Hla', 'စပါးရပြီဆို ဆန်စက်ကို သွားဖို့ မမေ့နဲ့။ ခုနစ်နာရီကနေ ငါးနာရီထိ ဖွင့်တယ်။', 'Got your paddy? Don\'t forget the mill. It runs from seven to five.');
    else if (!f) say('ဦးဘလှ · U Ba Hla', 'မစိုက်ခင် မြေကို အရင်ရွေး။ မြစ်နားဆို ရေထမ်းရတာ နီးတယ်။ လမ်းနားဆို ဆန်စက်ကို လှည်းမောင်းရတာ နီးတယ်။', 'Choose the land before you plant. Near the river, the water carry is short. Near the road, the cart trip to the mill is short.');
    else say('ဦးဘလှ · U Ba Hla', 'ဖြည်းဖြည်းလုပ်။ နွားတွေကိုလည်း မြက်ခဏ စားခိုင်းဦး။', 'Take your time. Let the oxen have a bite of grass now and then.');
  }

  function callOx(i: number) {
    if (!run({ type: 'callOx', ox: i }, true).ok) return;
    sound.moo();
    sound.bell(1);
    // the second ox the first time: one more mouthful before it lifts its head
    oxAnim[i].delay = i === 1 && !flags().calledBoth ? 2.2 : 0.4;
    if (i === 1 && !flags().calledBoth) {
      ui.toast('ဒုတိယနွားက မြက်တစ်ငုံ ထပ်စားနေတုန်း · The second ox takes one more mouthful…', true);
      flags().calledBoth = true;
    } else {
      ui.toast('နွားက ခေါင်းမော့ပြီး လိုက်လာပြီ · The ox lifts its head and follows', true);
    }
  }

  function takePlough() {
    const v = V();
    face(v.plough);
    if (!checkOwn({ type: 'takePlough' }, P(), v).ok) { run({ type: 'takePlough' }); return; }
    start('ထွန်တုံး မနေသည် / Lifting the plough', 'bend', 1.2, () => {
      run({ type: 'takePlough' });
      setTool('hand');
    });
  }

  function load(what: 'plough' | 'paddy' | 'rice') {
    face(V().cart);
    start(what === 'plough' ? 'ထွန်တုံး တင်နေသည် / Laying the plough' : 'အိတ် တင်နေသည် / Loading', 'bend', 1.4, () => {
      const firstSack = what === 'paddy' && !flags().firstSack;
      const r = run({ type: 'loadCart', what }, firstSack);
      if (!r.ok) return;
      sound.thud(0.7);
      if (what === 'plough') flags().ploughLoaded = true;
      if (firstSack) {
        flags().firstSack = true;
        sound.chime();
        ui.floatKs(`စပါးအိတ် ${myNum(Math.ceil((V().cart.load.paddy ?? 0) / OWN.basketsPerSack))} အိတ်`);
        ui.toast('ကိုယ့်လယ်က ပထမဆုံး စပါးအိတ် · The first sack from your own field is on the cart', true);
      }
    });
  }

  function unloadPlough() {
    const pts = cartPts();
    const v = V();
    start('ထွန်တုံး ချနေသည် / Unloading the plough', 'bend', 1.4, () => {
      run({ type: 'unloadPlough', x: pts.rear.x + dirX(v.cart.heading + Math.PI / 2) * 0.8, z: pts.rear.z + dirZ(v.cart.heading + Math.PI / 2) * 0.8, heading: v.cart.heading });
      sound.thud(0.6);
    });
  }

  function hitchCart() {
    face(V().cart);
    start('နွားချိတ်နေသည် / Yoking the oxen', 'hand', 2, () => {
      if (run({ type: 'hitchCart' }).ok) placeCartOxen();
      sound.bell(1);
    });
  }

  function mount() {
    if (!run({ type: 'mount' }, true).ok) return;
    cartSpeed = 0;
    trail.length = 0;
    ui.toast('W ရှေ့ · S နောက် · A/D ကွေ့ · E ရပ်ပြီးဆင်း · Drive with W/S, steer with A/D, E to stop and get down', true);
  }

  function dismount() {
    const v = V();
    if (Math.abs(cartSpeed) > 0.25) { cartSpeed *= 0.3; }
    cartSpeed = 0;
    run({ type: 'dismount' }, true);
    // step down on the left of the cart
    const side = v.cart.heading + Math.PI / 2;
    const x = v.cart.x + dirX(side) * 1.25 + dirX(v.cart.heading) * 0.8;
    const z = v.cart.z + dirZ(side) * 1.25 + dirZ(v.cart.heading) * 0.8;
    ctx.setPose(x, z, v.cart.heading);
    ctx.avatar.work = 'none';
    const f = field();
    if (!f && v.cart.load.plough) {
      const c = stripOk(v.cart.x, v.cart.z, v.cart.x + dirX(side) * 4, v.cart.z + dirZ(side) * 4);
      if (c.ok) remark('stopLand', 'ကိုယ်တိုင်', 'ဒီနားမှာ ထွန်မယ်', 'This is the place. Unload the plough at the back of the cart.');
    }
  }

  function hitchPlough() {
    const v = V();
    face(v.plough);
    start('နွားကို ထွန်တုံးနဲ့ ချိတ်နေသည် / Yoking the oxen to the plough', 'hand', 2, () => {
      if (!run({ type: 'hitchPlough' }).ok) return;
      // stand at the handle; the oxen step round in front
      const h = v.plough.heading;
      const x = v.plough.x - dirX(h) * 1.07;
      const z = v.plough.z - dirZ(h) * 1.07;
      ctx.setPose(x, z, h);
      team = { x, z, heading: h, lowered: false, start: null, snap: null };
      sound.bell(1);
      ui.toast(field() ? 'လမ်းညွှန်မျဉ်းရဲ့ ထိပ်ကို ဦးတည်ပြီး E နှိပ်ပါ · Line up on the guide and press E' : 'E · ထွန်တုံးချ · W ရှေ့ · A/D လှည့် · X ဖြုတ် · E lowers the plough, W walks, A/D turns, X unyokes', true);
    });
  }

  function unhitchPlough() {
    if (!team) return;
    if (team.lowered) { ui.toast('ထွန်တုံးကို အရင် မ ပါ (E) · Raise the plough first (E)', false); return; }
    const pl = ChapterScene.teamPoints(team.x, team.z, team.heading).plough;
    Object.assign(V().plough, { x: pl.x, z: pl.z, heading: team.heading });
    run({ type: 'unhitchPlough' }, true);
    for (const o of V().oxen) if (o.mode === 'follow') o.mode = 'stand';
    team = null;
    ctx.avatar.work = 'none';
    ui.toast('နွားတွေကို ထွန်တုံးက ဖြုတ်ပြီး · The oxen are unyoked. Call them when you need them', true);
  }

  function pickUp(id: string) {
    const d = V().drops.find((x) => x.id === id);
    if (d) face(d);
    start('ကောက်နေသည် / Picking up', 'bend', 0.9, () => run({ type: 'pickUp', drop: id }));
  }

  function dropPole() {
    const p = P();
    if (!p.bag.yoke) return;
    const h = ctx.player.heading;
    const x = ctx.player.x + dirX(h) * 0.6;
    const z = ctx.player.z + dirZ(h) * 0.6;
    start('ထမ်းပိုး ချနေသည် / Setting the pots down', 'bend', 1, () => {
      run({ type: 'dropPole', x, z, heading: h + Math.PI / 2 });
      sound.thud(0.4);
    });
  }

  function fill() {
    const p = P();
    face({ x: riverCenter(ctx.player.z), z: ctx.player.z });
    let gulps = 0;
    start('ရေခပ်နေသည် / Filling the pots', 'fill', 4.4, () => {
      const r = apply({ type: 'fill' }, p, V());
      ui.toast(r.message, r.ok);
      if (r.ok) env.persist();
    }, (k) => {
      if (k > gulps * 0.5) { sound.gulp(); gulps++; }
    });
  }

  function pour(row: number, drop: string) {
    const f = field()!;
    const l = rowLine(f, row);
    const along = clamp((ctx.player.x - l.x0) * f.dx + (ctx.player.z - l.z0) * f.dz, 0, f.length);
    face({ x: l.x0 + f.dx * along, z: l.z0 + f.dz * along });
    sound.pour(2.4);
    start('ရေလောင်းနေသည် / Pouring', 'pour', 3, () => {
      motion.pouring = null;
      run({ type: 'pour', row, drop });
    }, (k) => { motion.pouring = { row, t: k }; });
  }

  function harvest(row: number) {
    if (P().tool !== 'sickle') { ui.toast('တံစဉ်ကို ရွေးပါ (3) · Pick the sickle on the toolbar (3)', false); return; }
    let beat = 0;
    start('ရိတ်နေသည် / Cutting', 'cut', 4.5, () => {
      motion.cutting = null;
      run({ type: 'harvestOwn', row });
    }, (k, dt) => {
      motion.cutting = { row, t: k };
      beat -= dt;
      if (beat <= 0) { sound.swish(); beat = 0.48; }
    });
  }

  function millCart() {
    face(MILL_SPOT);
    const r = checkOwn({ type: 'millCart' }, P(), V());
    if (!r.ok) { ui.toast(r.message, false); return; }
    scene.millRunning = 5;
    env.runMill(5);
    ui.toast('စပါးအိတ်ကို ချပြီး ဆန်စက်ပိုင်ရှင်ကို ပေးလိုက်တယ် · You unload the sack and hand it to the miller', true);
    start('ဆန်ကြိတ်နေသည် / Milling', 'hand', 5, () => run({ type: 'millCart' }));
  }

  function collectRice() {
    face(MILL_SPOT);
    start('ဆန်အိတ် ယူနေသည် / Taking the rice', 'bend', 1.2, () => run({ type: 'collectRice', toCart: false }));
  }

  function sellMenu() {
    face(RICE_SPOT);
    const p = P();
    const v = V();
    const pyi = (v.cart.load.rice ?? 0) + (p.bag.rice ?? 0);
    const village = pyi * RICE_PRICE;
    const mandalay = pyi * OWN.mandalay.price;
    const twoSacks = OWN.pyiPerBag * 2;
    const cartOk = !v.cart.load.rice || cartNear(RICE_SPOT, 12);
    say('ဆန်ကုန်သည် · Rice trader', `ဆန် ${myNum(pyi)} ပြည်။ ဘယ်မှာ ရောင်းမလဲ။`, `${pyi} pyi of rice. Where will you sell it?`, [
      { my: `ရွာဈေး · ၀ km · ${kyatText(RICE_PRICE)}/ပြည် · ${kyatText(village)}`, en: cartOk ? 'Village market, here and now' : 'Bring the cart next to the stall first', disabled: !cartOk },
      { my: `မန္တလေး · ${myNum(OWN.mandalay.km)} km · ${kyatText(OWN.mandalay.price)}/ပြည် · ${kyatText(mandalay)}`, en: pyi >= twoSacks ? 'Take two sacks to town yourself, by bus or ferry' : `Needs two full sacks (${twoSacks} pyi)`, disabled: pyi < twoSacks },
      { my: 'နောက်မှ', en: 'Not now' },
    ], (i) => {
      if (i === 1) ctx.goToMandalay();
      if (i !== 0) return;
      const first = !flags().firstOwnSale;
      start('ဆန်အိတ် ချပေးနေသည် / Handing over the rice', 'hand', 1.8, () => {
        const before = P().kyat;
        const r = run({ type: 'sellCart' }, true);
        if (!r.ok) return;
        sound.coins();
        ui.floatKs(`+ ${kyatText(P().kyat - before)}`);
        if (first) {
          say('ဆန်ကုန်သည် · Rice trader', 'ဒီဆန်က မင်းကိုယ်တိုင် ထွန်ပြီး စိုက်ထားတာလား။', 'Did you plough and plant this rice yourself?', [
            { my: 'ဟုတ်ကဲ့၊ ကိုယ်တိုင် ထွန်ပြီး စိုက်ထားတာပါ', en: 'Yes, I ploughed and planted it myself' },
          ], () => setTimeout(() => say('ဆန်ကုန်သည် · Rice trader', 'ဆန်စေ့ လှလိုက်တာ။ နောက်ရာသီလည်း ငါ့ဆီ ယူလာခဲ့။', 'Good clean grains. Bring me next season\'s too.'), 50));
        }
      });
    });
  }

  function askPlank() {
    face(SUPPLY_SPOT);
    flags().askedPlank = true;
    const price = 48000;
    say('ပျဉ်ဆိုင် · Plank seller',
      'မင်းအိမ်ရှေ့မှာ လှုပ်နေတဲ့ ပျဉ်တစ်ချပ်ရှိတယ်ဆို။ ဆန်ရောင်းပြီး ပြန်လာရင် မင်းလိုတဲ့ အတိုင်းအတာနဲ့ တစ်ချပ်ရွေးပေးမယ်။',
      `I hear a board is loose in front of your house. Come back after you sell your rice and I'll pick one to your measure. (${kyatText(price)})`,
      [{ my: 'ဟုတ်ကဲ့ · ပြန်လာခဲ့မယ်', en: 'I\'ll be back' }, { my: 'ဆိုင်ကြည့်မယ်', en: 'Browse the stall' }],
      (i) => { if (i === 1) env.openShop(); });
  }

  function fixFloor() {
    const r = checkOwn({ type: 'fixFloor' }, P(), V());
    if (!r.ok) { ui.toast(r.message, false); return; }
    face(LOOSE_SPOT);
    let beat = 0;
    start('ပျဉ်ချိန်ပြီး သံရိုက်နေသည် / Aligning and nailing the plank', 'bend', 7, () => {
      motion.laying = null;
      build = false;
      const done = run({ type: 'fixFloor' });
      if (!done.ok) return;
      sound.thud(1);
      setTool('hand');
      setTimeout(() => say('ဦးဘလှ · U Ba Hla',
        'မနက်က ငါ့လှည်းနဲ့ ထွန်တုံးသယ်သွားတာ။ ညနေကျတော့ မင်းလယ်က ဆန်နဲ့ အိမ်ကြမ်းခင်း ခင်းလိုက်ပြီပေါ့။',
        'This morning you took my cart and plough. By evening, rice from your own field has paid for your floor.',
        [{ my: 'ကျေးဇူးပါ ဦးဘလှ', en: 'Thank you, U Ba Hla' }]), 400);
    }, (k, dt) => {
      motion.laying = k;
      ctx.avatar.work = k < 0.3 ? 'bend' : 'hammer';
      if (k >= 0.3) {
        beat -= dt;
        if (beat <= 0) { sound.hammer(); beat = 0.42; }
      }
    });
  }

  function setTool(tool: Tool) {
    P().tool = tool;
  }

  function placeCartOxen() {
    const v = V();
    const pts = cartPts();
    v.oxen.forEach((o, i) => {
      if (o.mode !== 'cart') return;
      o.x = pts.oxen[i].x;
      o.z = pts.oxen[i].z;
      o.heading = v.cart.heading;
    });
  }

  /** A strip for three rows near the river, or null. */
  function openLand() {
    for (let z = 26; z < 60; z += 1.5) for (let x = -12; x > -31; x -= 1.5) {
      if ([0, 1, 2].every((i) => stripOk(x - i * OWN.rowSpacing, z, x - i * OWN.rowSpacing, z + 9).ok)) return { x, z };
    }
    return null;
  }
  const canQuickField = () => !!P().story.flags.lent && !field() && V().plough.where === 'ground' && !task;
  /** U Ba Hla ploughs three rows for the player, for whoever would rather not drive the oxen. */
  function quickField() {
    const at = canQuickField() ? openLand() : null;
    if (!at) { ui.toast('ထွန်စရာ မြေ မတွေ့သေးဘူး · No open land to plough just now', false); return; }
    sound.moo();
    start('ဦးဘလှ လယ်ထွန်ပေးနေသည် / U Ba Hla is ploughing', 'none', 3, () => {
      advance(V(), [P()], 60);
      V().own.push({
        id: `own-${P().id}`, owner: P().id, x: at.x, z: at.z, dx: 0, dz: 1, side: 1, length: 9,
        rows: Array.from({ length: OWN.goalRows }, () => ({ plantedAt: null, wateredAt: null, water: 0, hills: '', stubble: false })),
      });
      Object.assign(flags(), { ploughLoaded: true, liftShown: true });
      sound.chime();
      ui.toast('ကိုယ်ပိုင်လယ် ၃ တန်း ရပြီ · Three rows of your own are ploughed and ready to plant', true);
      env.persist();
    });
  }

  // -------------------------------------------------------------------
  // Ploughing

  function lowerOrRaise() {
    if (!team) return;
    const f = field();
    const tp = ChapterScene.teamPoints(team.x, team.z, team.heading).plough;
    if (!team.lowered) {
      if (!f) {
        const c = landAt(tp.x, tp.z);
        if (!c.ok) { ui.toast(`${c.my} · ${c.en}`, false); return; }
        team.lowered = true;
        team.start = { ...tp };
        team.snap = null;
        sound.thud(0.5);
        return;
      }
      // the next row: start at either end of a guide line, facing along it
      for (const l of nextRowLines(f)) {
        for (const [ax, az, bx, bz] of [[l.x0, l.z0, l.x1, l.z1], [l.x1, l.z1, l.x0, l.z0]]) {
          const want = headingTo(bx - ax, bz - az);
          if (Math.hypot(tp.x - ax, tp.z - az) > 1.6 || Math.abs(wrap(team.heading - want)) > 0.7) continue;
          const c = stripOk(l.x0, l.z0, l.x1, l.z1);
          if (!c.ok) { ui.toast(`${c.my} · ${c.en}`, false); return; }
          team.heading = want;
          team.x = ax - dirX(want) * 1.07;
          team.z = az - dirZ(want) * 1.07;
          team.lowered = true;
          team.start = { x: ax, z: az };
          team.snap = { x0: ax, z0: az, x1: bx, z1: bz, length: f.length, travelled: 0, line: l };
          sound.thud(0.5);
          return;
        }
      }
      ui.toast('လမ်းညွှန်မျဉ်းရဲ့ ထိပ်မှာ မျဉ်းအတိုင်း ဦးတည်ပြီး ချပါ · Start at the end of the guide line, facing along it', false);
      return;
    }
    finishFurrow(true);
  }

  /** Raises the plough; a long enough furrow becomes a row. */
  function finishFurrow(byHand: boolean) {
    if (!team || !team.lowered || !team.start) return;
    const tp = ChapterScene.teamPoints(team.x, team.z, team.heading).plough;
    const s = team.start;
    const snap = team.snap;
    team.lowered = false;
    team.start = null;
    team.snap = null;
    motion.liveFurrow = null;
    if (snap) {
      if (snap.travelled < snap.length - 0.5) {
        ui.toast(byHand ? 'အတန်းဆုံးအထိ ထွန်ပါ · Plough to the end of the row' : 'ထွန်လို့မရတဲ့ နေရာ · Cannot plough on', false);
        return;
      }
      const l = snap.line;
      if (run({ type: 'ploughRow', x0: l.x0, z0: l.z0, x1: l.x1, z1: l.z1 }).ok) afterRow();
      return;
    }
    const length = Math.hypot(tp.x - s.x, tp.z - s.z);
    if (length < OWN.minLength) {
      ui.toast(`ထွန်ကြောင်း တိုလွန်းတယ် · A furrow needs at least ${OWN.minLength} m`, false);
      return;
    }
    if (run({ type: 'ploughRow', x0: s.x, z0: s.z, x1: tp.x, z1: tp.z }).ok) afterRow();
  }

  function afterRow() {
    const f = field()!;
    sound.thud(0.5);
    if (f.rows.length === OWN.goalRows && !flags().liftShown) {
      flags().liftShown = true;
      liftTimer = 5;
      ui.toast(`${myNum(f.rows.length)} တန်း ထွန်ပြီး! ကိုယ့်လယ်ကွက် · Your own field: ${f.rows.length} rows. X to unyoke, then plant`, true);
    } else if (f.rows.length === 1) {
      ui.toast('ပထမအတန်းရဲ့ အလျားက လယ်ကွက်အလျား · The first row sets the length. Turn the oxen on the grass and plough alongside', true);
    }
  }

  function moveTeam(dt: number, input: { forward: number; strafe: number; run: boolean }) {
    if (!team) return false;
    const t = team;
    const fx = dirX(t.heading);
    const fz = dirZ(t.heading);
    let speed = 0;
    if (t.lowered) {
      speed = input.forward > 0 ? OWN.ploughSpeed : 0;
      if (t.snap && t.snap.travelled + speed * dt > t.snap.length) speed = Math.max(0, (t.snap.length - t.snap.travelled) / dt);
    } else {
      speed = input.forward > 0 ? (input.run ? 1.35 : 0.95) : input.forward < 0 ? -0.4 : 0;
      t.heading = wrap(t.heading - input.strafe * 1.1 * dt);
    }
    const nx = t.x + dirX(t.heading) * speed * dt;
    const nz = t.z + dirZ(t.heading) * speed * dt;
    const pts = ChapterScene.teamPoints(nx, nz, t.heading);
    // along a guide line the row was checked already; otherwise the oxen must have room
    const hit = !t.snap && [...pts.oxen, { x: nx, z: nz }].some((q) => blocked(q.x, q.z, 0));
    if (!hit) {
      if (t.lowered && !t.snap) {
        const share = pts.plough;
        const c = landAt(share.x, share.z);
        const length = t.start ? Math.hypot(share.x - t.start.x, share.z - t.start.z) : 0;
        if (!c.ok || length > OWN.maxLength) {
          ui.toast(!c.ok ? `${c.my} · ${c.en}` : `အတန်းအရှည်ဆုံး ${OWN.maxLength} m · Longest row`, false);
          finishFurrow(false);
          return true;
        }
      }
      t.x = nx;
      t.z = nz;
      if (t.snap) t.snap.travelled += Math.abs(speed) * dt;
    }
    if (t.lowered && t.start) {
      const share = ChapterScene.teamPoints(t.x, t.z, t.heading).plough;
      motion.liveFurrow = { x0: t.start.x, z0: t.start.z, x1: share.x, z1: share.z };
      if (t.snap && t.snap.travelled >= t.snap.length - 0.01) finishFurrow(false);
    }
    void fx; void fz;
    ctx.player.x = t.x;
    ctx.player.z = t.z;
    ctx.player.y = groundHeight(t.x, t.z);
    ctx.player.heading = t.heading;
    const tp = ChapterScene.teamPoints(t.x, t.z, t.heading);
    V().oxen.forEach((o, i) => {
      if (o.mode !== 'plough') return;
      o.x = tp.oxen[i].x;
      o.z = tp.oxen[i].z;
      o.heading = t.heading;
      oxAnim[i].speed = hit ? 0 : Math.abs(speed);
      oxAnim[i].grazing = false;
    });
    if (Math.abs(speed) > 0.1 && !hit) {
      oxAnim[0].bell -= dt;
      if (oxAnim[0].bell <= 0) { sound.bell(0.6); oxAnim[0].bell = 0.9 + Math.random() * 0.5; }
    }
    // camera follows the team gently
    if (Math.abs(speed) > 0.1) ctx.setYaw(ctx.yaw + wrap(t.heading - ctx.yaw) * Math.min(1, dt * 1.2));
    ctx.avatar.work = 'plough';
    return true;
  }

  // -------------------------------------------------------------------
  // Driving

  function drive(dt: number, input: { forward: number; strafe: number; run: boolean }) {
    const v = V();
    const c = v.cart;
    const target = input.forward > 0 ? (input.run ? 2.2 : 1.3) : input.forward < 0 ? -0.5 : 0;
    cartSpeed += (target - cartSpeed) * Math.min(1, dt * (target === 0 ? 1.6 : 0.8));
    const turn = -input.strafe * 0.7 * dt * clamp(Math.abs(cartSpeed) / 0.7, 0.15, 1) * (cartSpeed < -0.05 ? -1 : 1);
    const heading = wrap(c.heading + turn);
    const nx = c.x + dirX(heading) * cartSpeed * dt;
    const nz = c.z + dirZ(heading) * cartSpeed * dt;
    const pts = ChapterScene.cartPoints(nx, nz, heading);
    const hit = [pts.nose, ...pts.oxen, ...pts.corners].some((q) => blocked(q.x, q.z, 0));
    let rolled = 0;
    if (hit) {
      if (Math.abs(cartSpeed) > 0.3) ui.toast('လမ်းပိတ်နေတယ် · Something is in the way', false);
      cartSpeed = 0;
    } else {
      rolled = Math.hypot(nx - c.x, nz - c.z) * Math.sign(cartSpeed || 1);
      c.x = nx;
      c.z = nz;
      c.heading = heading;
    }
    motion.cartRolled = rolled;
    placeCartOxen();
    oxAnim.forEach((a) => { a.speed = Math.abs(cartSpeed); a.grazing = false; });
    // wheels creak, bells swing
    creakDistance += Math.abs(rolled);
    if (creakDistance > 1.3) { creakDistance = 0; sound.creak(0.8); }
    if (Math.abs(cartSpeed) > 0.2) {
      oxAnim[0].bell -= dt;
      if (oxAnim[0].bell <= 0) { sound.bell(0.5); oxAnim[0].bell = 0.7 + Math.random() * 0.5; }
    }
    // a hard turn at speed shakes the load loose
    const cargo = (c.load.paddy ?? 0) + (c.load.rice ?? 0) + (c.load.plough ?? 0);
    if (cargo && Math.abs(cartSpeed) > 1.6 && input.strafe !== 0) {
      jolt += dt;
      if (jolt > 0.6 && !joltWarned) { joltWarned = true; ui.toast('ဖြည်းဖြည်း · ပစ္စည်းတွေ လှုပ်နေတယ် · Slow down, the load is sliding', false); }
      if (jolt > 1.5) {
        jolt = 0;
        joltWarned = false;
        const rx = c.x - dirX(c.heading) * 2 + dirX(c.heading + Math.PI / 2) * 0.9;
        const rz = c.z - dirZ(c.heading) * 2 + dirZ(c.heading + Math.PI / 2) * 0.9;
        run({ type: 'dropCargo', x: rx, z: rz, heading: c.heading });
        sound.thud(0.8);
      }
    } else {
      jolt = Math.max(0, jolt - dt * 0.6);
    }
    // the driver sits on the front of the bed
    const seat = ChapterScene.cartPoints(c.x, c.z, c.heading).seat;
    ctx.player.x = seat.x;
    ctx.player.z = seat.z;
    ctx.player.y = groundHeight(c.x, c.z) + 0.98 - 0.12 + 0.1;
    ctx.player.heading = c.heading;
    if (Math.abs(cartSpeed) > 0.2) ctx.setYaw(ctx.yaw + wrap(c.heading - ctx.yaw) * Math.min(1, dt * 1.4));
    ctx.avatar.work = 'sit';
    // the land beside the cart while looking for a field
    if (!field() && c.load.plough) {
      const side = c.heading + Math.PI / 2;
      const lx = c.x + dirX(side) * 3;
      const lz = c.z + dirZ(side) * 3;
      const ok = stripOk(lx, lz, lx + dirX(c.heading) * 4, lz + dirZ(c.heading) * 4);
      const d = distances(lx, lz);
      landView = { ok: ok.ok, text: `${ok.ok ? '✓' : '✗'} ${ok.my} · မြစ် ${myNum(Math.round(d.river))} m · ဆန်စက် ${myNum(Math.round(d.mill))} m` };
    }
    return 'ride' as const;
  }

  // -------------------------------------------------------------------
  // Oxen on foot

  function updateOxen(dt: number) {
    const v = V();
    // breadcrumb trail of where the player walked, for the oxen to follow
    const last = trail[trail.length - 1];
    if (!last || dist(last, me()) > 0.3) {
      trail.push(me());
      if (trail.length > 80) trail.shift();
    }
    const behind = (d: number) => {
      let left = d;
      let prev = me();
      for (let i = trail.length - 1; i >= 0; i--) {
        const seg = dist(prev, trail[i]);
        if (seg >= left) {
          const k = left / seg;
          return { x: prev.x + (trail[i].x - prev.x) * k, z: prev.z + (trail[i].z - prev.z) * k };
        }
        left -= seg;
        prev = trail[i];
      }
      return prev;
    };
    const playerMoving = Math.hypot(ctx.player.vx, ctx.player.vz) > 0.3;
    v.oxen.forEach((o, i) => {
      const a = oxAnim[i];
      if (o.mode === 'cart' || o.mode === 'plough') return;
      let speed = 0;
      if (o.mode === 'follow') {
        if (a.delay > 0) {
          a.delay -= dt;
          a.grazing = true;
          a.speed = 0;
          return;
        }
        const goal = behind(1.9 + i * 1.7);
        const dx = goal.x - o.x;
        const dz = goal.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.35) {
          speed = Math.min(2.1, d * 1.3);
          const want = headingTo(dx, dz);
          o.heading = wrap(o.heading + wrap(want - o.heading) * Math.min(1, dt * 4));
          o.x += dirX(o.heading) * speed * dt;
          o.z += dirZ(o.heading) * speed * dt;
        }
        a.grazing = false;
        if (speed > 0.3) {
          a.bell -= dt;
          if (a.bell <= 0) {
            const level = clamp(1 - dist(o, me()) / 20, 0, 1);
            sound.bell(level * 0.8);
            a.bell = 0.8 + Math.random() * 0.6;
          }
        }
      } else {
        // grazing: a slow step now and then, head down otherwise
        a.wander -= dt;
        if (a.wander <= 0) {
          a.wander = 5 + Math.random() * 8;
          const home = OWN.oxen[i];
          const base = o.mode === 'graze' && dist(o, home) > 6 ? home : o;
          a.tx = base.x + (Math.random() - 0.5) * 2.4;
          a.tz = base.z + (Math.random() - 0.5) * 2.4;
          if (blocked(a.tx, a.tz, 0) || riverEdge(a.tx, a.tz) < RIVER.bank) { a.tx = o.x; a.tz = o.z; }
        }
        const dx = a.tx - o.x;
        const dz = a.tz - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.2) {
          speed = 0.35;
          o.heading = wrap(o.heading + wrap(headingTo(dx, dz) - o.heading) * Math.min(1, dt * 2));
          o.x += dirX(o.heading) * speed * dt;
          o.z += dirZ(o.heading) * speed * dt;
        }
        a.grazing = d <= 0.2;
      }
      a.speed = speed;
    });
    // now and then a following ox stops for a mouthful and must be called again
    grazeTimer -= dt;
    if (grazeTimer <= 0) {
      grazeTimer = 35 + Math.random() * 30;
      const f = v.oxen.findIndex((o) => o.mode === 'follow');
      if (f >= 0 && playerMoving && flags().calledBoth && dist(v.cart, me()) > 8 && following() === 2 && Math.random() < 0.5) {
        v.oxen[f].mode = 'graze';
        oxAnim[f].wander = 6;
        oxAnim[f].tx = v.oxen[f].x;
        oxAnim[f].tz = v.oxen[f].z;
        ui.toast('နွားတစ်ကောင် မြက်စားဖို့ ရပ်သွားတယ် · An ox stopped to graze. Go back and call it (E)', false);
      }
    }
    motion.ropes = v.oxen.map((o, i) => o.mode === 'follow' && oxAnim[i].delay <= 0 && !driving() && !ploughing());
  }

  // -------------------------------------------------------------------
  // The one step to do next

  function step(): (Step & { at?: { x: number; z: number; y?: number } }) | null {
    const p = P();
    const v = V();
    if (!p.story.tutorialDone) return null;
    const fl = p.story.flags;
    const f = field();
    const pts = cartPts();
    const mk = (my: string, en: string, at?: { x: number; z: number; y?: number }) => ({ my, en, target: null, at });
    if (!fl.lent) return mk('အိမ်ရှေ့မှာ ဦးဘလှနဲ့ စကားပြောပါ', 'Talk to U Ba Hla in front of the house', BAHLA);
    if (v.familyFloor) return null;

    const callOxen = () => {
      const idle = v.oxen.find((o) => o.mode === 'graze' || o.mode === 'stand');
      return idle ? mk('နွားတွေကို ခေါ်ပါ', 'Call the oxen', idle) : null;
    };
    /** Get the cart rolling to a place, from wherever things stand. */
    const cartTo = (place: string, en: string, spot: { x: number; z: number }, reach: number) => {
      const there = cartNear(spot, reach);
      if (driving()) return there ? mk('လှည်းရပ်ပြီး ဆင်းပါ (E)', 'Stop the cart and get down (E)') : mk(`လှည်းကို ${place}ကို မောင်းပါ`, `Drive the cart to the ${en}`, spot);
      if (there) return null;
      if (ploughing()) return mk('ထွန်တုံးကို ဖြုတ်ပါ (X)', 'Unyoke the plough (X)');
      if (!v.cart.hitched) {
        if (following() < 2) return callOxen() ?? mk('နွားတွေကို ခေါ်ပါ', 'Call the oxen');
        return mk('နွားတွေကို လှည်းနဲ့ ချိတ်ပါ', 'Yoke the oxen to the cart', pts.front);
      }
      return mk('လှည်းရှေ့ပိုင်းမှာ ထိုင်ပြီး ကြိုးကိုင်ပါ', 'Sit at the front of the cart and take the reins', pts.seat);
    };

    if (p.bag.plank) {
      if (!build) return mk('အိမ်ရှေ့ကြမ်းခင်းမှာ Build Mode ဖွင့်ပါ (Q)', 'Go up to the veranda and open Build Mode (Q)', LOOSE_SPOT);
      return mk('လှုပ်နေတဲ့ ပျဉ်နေရာကို ရွေးပြီး တပ်ပါ (E)', 'Choose the loose board and fit the plank (E)', LOOSE_SPOT);
    }
    if (fl.firstOwnSale) return mk('ရောင်းရတဲ့ငွေနဲ့ ပျဉ်ပြားတစ်ချပ် ဝယ်ပါ', 'Buy a plank with the money', SUPPLY_SPOT);
    const dropped = v.drops.find((d) => d.kind === 'sack');
    if (dropped) return mk('ကျသွားတဲ့ အိတ်ကို ပြန်ကောက်ပြီး လှည်းပေါ်တင်ပါ', 'Pick up the fallen sack and load it again', dropped);
    if (p.bag.rice) return mk('ဆန်အိတ်ကို လှည်းနောက်ပိုင်းမှာ တင်ပါ', 'Load the rice bag on the cart', pts.rear);
    if (v.millOutput[p.id]) return mk('ဆန်စက်မှာ ဆန်အိတ်ကို ယူပါ', 'Take the milled rice bag', MILL_SPOT);
    if (v.cart.load.rice) return cartTo('ရွာဈေး', 'village market', RICE_SPOT, 12) ?? mk('ဆန်အိတ်ကို ဆန်ကုန်သည်ကို ရောင်းပါ', 'Sell the rice bag to the trader', RICE_SPOT);
    if (p.bag.paddy && !(f && f.rows.some((r) => ownStage(f, r, v.minutes).stage === 'ripe'))) return mk('စပါးအိတ်ကို လှည်းနောက်ပိုင်းမှာ တင်ပါ', 'Load the paddy sack at the back of the cart', pts.rear);
    if (v.cart.load.paddy && !(f && f.rows.some((r) => ownStage(f, r, v.minutes).stage === 'ripe'))) {
      return cartTo('ဆန်စက်', 'rice mill', MILL_SPOT, 10) ?? mk('စပါးအိတ်ကို ဆန်စက်ပိုင်ရှင်ကို ပေးပါ', 'Hand the paddy sack to the miller', MILL_SPOT);
    }

    // before there is a field
    if (!fl.ploughLoaded) {
      if (v.plough.where === 'carried') return mk('ထွန်တုံးကို လှည်းနောက်ဘက်မှာ တင်ပါ', 'Carry the plough to the back of the cart', pts.rear);
      const call = following() < 2 && !v.cart.hitched ? callOxen() : null;
      if (call) return call;
      return mk('လယ်တဲဘေးက ထွန်တုံးကို ယူပါ', 'Pick up the plough beside the field hut', v.plough);
    }
    if (!f || f.rows.length === 0) {
      if (ploughing()) {
        if (team?.lowered) return mk('W နဲ့ ဖြောင့်ဖြောင့် ထွန်ပါ · ဆုံးရင် E', 'Plough straight with W, E to lift at the end');
        return mk('ထွန်တုံးကို ချပြီး (E) ပထမအတန်းကို ထွန်ပါ', 'Lower the plough (E) and cut the first furrow');
      }
      if (v.plough.where === 'ground') {
        if (v.cart.hitched) return mk('နွားတွေကို လှည်းက ဖြုတ်ပါ', 'Unyoke the oxen from the cart', pts.front);
        if (following() < 2) return callOxen() ?? mk('နွားတွေကို ခေါ်ပါ', 'Call the oxen');
        return mk('နွားတွေကို ထွန်တုံးနဲ့ ချိတ်ပါ', 'Yoke the oxen to the plough', v.plough);
      }
      if (v.plough.where === 'carried') return mk('ဒီမှာထွန်မယ်ဆို G နဲ့ ထွန်တုံးချပါ · လှည်းနဲ့သွားမယ်ဆို လှည်းနောက်ပိုင်းမှာ E', 'G sets the plough down here; E at the back of the cart loads it', pts.rear);
      if (driving()) return mk('ကြိုက်တဲ့ မြေကိုရွေးပြီး လှည်းရပ်ပါ (E)', 'Drive along and stop at land you like (E)');
      const here = stripOk(v.cart.x + dirX(v.cart.heading + Math.PI / 2) * 3, v.cart.z + dirZ(v.cart.heading + Math.PI / 2) * 3,
        v.cart.x + dirX(v.cart.heading + Math.PI / 2) * 3 + dirX(v.cart.heading) * 4, v.cart.z + dirZ(v.cart.heading + Math.PI / 2) * 3 + dirZ(v.cart.heading) * 4);
      if (v.cart.hitched && here.ok && fl['said:stopLand']) return mk('ထွန်တုံးကို လှည်းပေါ်က ချပါ', 'Unload the plough at the back of the cart', pts.rear);
      return cartTo('ထွန်ချင်တဲ့မြေ', 'land you want to plough', { x: 9999, z: 9999 }, 1) ?? null;
    }

    // ploughing more rows
    if (ploughing()) {
      if (team?.lowered) return mk('W နဲ့ အတန်းဆုံးအထိ ထွန်ပါ', 'Plough to the end of the row with W');
      if (f.rows.length < OWN.goalRows) return mk(`နွားတွေကို မြက်ခင်းပေါ်မှာ လှည့်ပြီး ${myNum(f.rows.length + 1)} တန်းမြောက် ထွန်ပါ`, `Turn the oxen on the grass and plough row ${f.rows.length + 1} along the guide`);
      return mk('ထွန်ပြီးပြီ · X နှိပ်ပြီး နွားကို ဖြုတ်ပါ (ထပ်ထွန်ချင်ရင် ထွန်လို့ရ)', 'Done. X to unyoke (or plough more rows)');
    }

    // planting, watering, waiting, harvest
    const stages = f.rows.map((r) => ownStage(f, r, v.minutes));
    const ripe = stages.findIndex((s) => s.stage === 'ripe');
    if (ripe >= 0) {
      if (p.tool !== 'sickle') return mk('ရိတ်လို့ရပြီ · တံစဉ် ရွေးပါ (3)', 'Ready to Harvest. Pick the sickle (3)', lineMid(f, ripe));
      return mk(`ရိတ်လို့ရပြီ · ${myNum(ripe + 1)} တန်းကို ရိတ်ပါ`, `Ready to Harvest: cut row ${ripe + 1}`, lineMid(f, ripe));
    }
    if (p.bag.paddy) return mk('စပါးအိတ်ကို လှည်းနောက်ပိုင်းမှာ တင်ပါ', 'Load the paddy sack at the back of the cart', pts.rear);
    if (v.cart.load.paddy) return cartTo('ဆန်စက်', 'rice mill', MILL_SPOT, 10) ?? mk('စပါးအိတ်ကို ဆန်စက်ပိုင်ရှင်ကို ပေးပါ', 'Hand the paddy sack to the miller', MILL_SPOT);
    const toPlant = stages.findIndex((s) => s.stage === 'ploughed' || s.stage === 'planting' || s.stage === 'stubble');
    if (toPlant >= 0) {
      if (!p.bag.seedlings && planted(f.rows[toPlant]) === 0) return mk('ရွာဈေးမှာ ပျိုးစည်း ဝယ်ပါ', 'Buy seedling bundles at the market', SUPPLY_SPOT);
      if (p.tool !== 'seedlings') return mk('ဘေးက ကိရိယာတန်းမှာ ပျိုး ရွေးပါ (2)', 'Pick the seedlings on the side toolbar (2)', rowStart(f, toPlant));
      if (!fl.firstHill) return mk('အတန်းထိပ်မှာ ကိုင်းပြီး ပထမပျိုးပင် စိုက်ပါ (E)', 'Bend at the row head and plant the first hill (E)', rowStart(f, toPlant));
      return mk(`E ဖိထားပြီး ${myNum(toPlant + 1)} တန်းတလျှောက် လျှောက်ပါ`, `Hold E and walk along row ${toPlant + 1}`, rowStart(f, toPlant));
    }
    const dry = stages.findIndex((s, i) => (s.stage === 'planted' || s.stage === 'growing') && f.rows[i].water < OWN.potsPerRow);
    if (dry >= 0) {
      const drop = nearestPoleDrop(999);
      const n = myNum(dry + 1);
      if (drop && (drop.full ?? 0) > 0) return mk(`ရေအိုးမပြီး ${n} တန်းကို လောင်းပါ (E)`, `Lift a pot and water row ${dry + 1} (E)`, lineMid(f, dry));
      if (p.bag.yoke && p.bag.pot_full) return mk('လယ်ကွက်မှာ ထမ်းပိုးကို ချပါ (G)', 'Put the pole and pots down at the field (G)', lineMid(f, dry));
      if (p.bag.yoke) return mk('မြစ်ကမ်းမှာ ထိုင်ပြီး ရေခပ်ပါ', 'Crouch at the riverbank and fill both pots', { x: riverCenter(f.z) + RIVER.half + 1.6, z: f.z });
      if (drop) return mk('ထမ်းပိုးကို ပြန်ထမ်းပါ', 'Shoulder the pole again', drop);
      if (!v.taken['pick:yoke']) return mk('တဲနားက ထမ်းပိုးနဲ့ ရေအိုး ယူပါ', 'Take the pole and pots by the hut', TARGETS.find((t) => t.id === 'pick:yoke')!);
    }
    const growing = stages.filter((s) => s.stage === 'growing');
    if (growing.length) {
      const left = durationText(Math.min(...growing.map((s) => s.left)));
      if (!fl.askedPlank) return mk(`ရိတ်ရန် ${left.my} · ဈေးမှာ ပျဉ်ပြားဈေး မေးကြည့်ပါ`, `Ready in ${left.en}. Ask the plank price at the market, or rest at home`, SUPPLY_SPOT);
      return mk(`ရိတ်ရန် ${left.my} · အိမ်မှာ နားပါ (၁၉ နာရီနောက်)`, `Ready in ${left.en}. Rest at home after 19:00`);
    }
    return null;
  }

  const lineMid = (f: OwnField, i: number) => {
    const l = rowLine(f, i);
    return { x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2 };
  };
  const rowStart = (f: OwnField, i: number) => {
    const l = rowLine(f, i);
    return { x: l.x0, z: l.z0 };
  };

  // -------------------------------------------------------------------
  // Planting by hand while E is held

  function plantHere(dt: number) {
    const f = field();
    if (!f || !eHeld || P().tool !== 'seedlings') { planting = false; return; }
    const r = rowAt(ctx.player.x, ctx.player.z, 0.6);
    if (!r) return;
    const row = f.rows[r.row];
    if (row.wateredAt !== null) return;
    if (row.hills[r.index] === '1') {
      // fill the hill just behind too, so steady walking leaves no gaps
      const back = r.index - Math.sign((ctx.player.vx * f.dx + ctx.player.vz * f.dz) || 1);
      if (back < 0 || back >= hillCount(f) || row.hills[back] === '1') return;
      r.index = back;
    }
    const res = applyOwn({ type: 'plantHill', row: r.row, index: r.index }, P(), V());
    if (!res.ok) {
      if (res.message) { ui.toast(res.message, false); eHeld = false; planting = false; }
      return;
    }
    advance(V(), [P()], 0.5);
    sound.squelch();
    if (res.message) { ui.toast(res.message, true); env.persist(); }
    void dt;
  }

  // -------------------------------------------------------------------

  /** E held with seedlings on a row: the first hill is a bend, then hills follow the feet. */
  function startPlanting(): boolean {
    const p = P();
    if (p.tool !== 'seedlings' || !field()) return false;
    const r = rowAt(ctx.player.x, ctx.player.z, 0.6);
    const row = r ? field()!.rows[r.row] : null;
    if (!r || !row || row.wateredAt !== null || (row.plantedAt !== null && planted(row) >= hillCount(field()!))) return false;
    eHeld = true;
    if (!p.story.flags.firstHill) {
      start('ကိုင်းပြီး ပျိုးစိုက်နေသည် / Bending to plant', 'bend', 1.6, () => {
        const res = run({ type: 'plantHill', row: r.row, index: r.index }, true);
        if (res.ok) { sound.squelch(); ui.toast('ပထမဆုံး ပျိုးပင် · The first hill. Keep E held and walk along the row', true); }
        planting = eHeld;
      });
    } else {
      planting = true;
    }
    return true;
  }

  function stopPlanting() {
    eHeld = false;
    if (planting) { planting = false; env.persist(); }
  }

  return {
    internals: {
      say, candidates, rowAt, field, nearestPoleDrop, pour, fill, dropPole, pickUp, harvest, setTool, startPlanting, stopPlanting, canQuickField, quickField,
      riverEdge, cartPts, face, toast: (t: string, ok: boolean) => ui.toast(t, ok),
      get planting() { return planting; },
    },
    get busy() { return task !== null; },
    get dialogOpen() { return dialog !== null; },
    get driving() { return driving(); },
    get team() { return team; },
    /** Gets off the cart or leaves the plough where it is, to go somewhere else at once. */
    leaveOff() {
      stopPlanting();
      if (driving()) dismount();
      if (ploughing()) {
        finishFurrow(true);
        unhitchPlough();
      }
    },
    get near() { return near; },
    step,
    dropPole,
    tool: setTool,
    choose(i: number) {
      if (!dialog || dialog.view.choices[i]?.disabled) return;
      const d = dialog;
      closeDialog();
      d.choose(i);
    },
    /** Test hooks: run a chapter command directly. */
    run,

    interact(): boolean {
      if (task) return true;
      if (dialog) {
        const choices = dialog.view.choices;
        const first = choices.findIndex((c) => !c.disabled);
        const d = dialog;
        closeDialog();
        if (first >= 0) d.choose(first);
        return true;
      }
      if (driving()) { dismount(); return true; }
      if (ploughing()) { lowerOrRaise(); return true; }
      if (startPlanting()) return true;
      near = findCandidate();
      if (!near) return false;
      if (near.ok === false) { if (near.reason) ui.toast(near.reason, false); return true; }
      near.run();
      return true;
    },

    keyUp(code: string) {
      if (code === 'KeyE') stopPlanting();
    },

    key(code: string): boolean {
      if (dialog) {
        const n = Number(code.replace('Digit', ''));
        if (code.startsWith('Digit') && n >= 1 && n <= dialog.view.choices.length) {
          const c = dialog.view.choices[n - 1];
          if (c.disabled) return true;
          const d = dialog;
          closeDialog();
          d.choose(n - 1);
          return true;
        }
        if (code === 'Escape') { closeDialog(); return true; }
        return code !== 'KeyB' && code !== 'KeyM' && code !== 'KeyE';
      }
      const p = P();
      if (code === 'KeyG') {
        if (V().plough.where === 'carried' && !task) {
          // set the plough down right here, beam pointing ahead
          const h = ctx.player.heading;
          const x = ctx.player.x + dirX(h) * 1.1;
          const z = ctx.player.z + dirZ(h) * 1.1;
          start('ထွန်တုံး ချနေသည် / Setting the plough down', 'bend', 1, () => { run({ type: 'putPlough', x, z, heading: h }); sound.thud(0.6); });
          return true;
        }
        if (p.bag.yoke && !task && !driving() && !ploughing()) { dropPole(); return true; }
        return false;
      }
      if (code === 'KeyX' && ploughing()) { unhitchPlough(); return true; }
      if (!p.story.tutorialDone || !p.story.flags.lent) return false;
      const tools: Record<string, Tool> = { Digit1: 'hand', Digit2: 'seedlings', Digit3: 'sickle', Digit4: 'hammer' };
      if (tools[code]) {
        const t = tools[code];
        if (t !== 'hand' && !(p.bag[t === 'seedlings' ? 'seedlings' : t] ?? 0) && !(t === 'seedlings' && field()?.rows.some((r) => planted(r) > 0 && r.plantedAt === null))) {
          ui.toast(t === 'seedlings' ? 'ပျိုးစည်း မရှိ · No seedlings' : 'မရှိပါ · You don\'t have it', false);
          return true;
        }
        setTool(t);
        return true;
      }
      if (code === 'KeyQ') {
        if (build) { build = false; return true; }
        if (V().familyFloor) { ui.toast('ကြမ်းခင်း ပြီးပါပြီ · The floor is already fixed', false); return true; }
        if (dist(me(), LOOSE_SPOT) > 12) { ui.toast('အိမ်နားမှာ ဖွင့်ပါ · Open Build Mode at the house', false); return true; }
        if (!p.bag.plank) { ui.toast('ပျဉ်ပြား လိုပါတယ် · You need a plank from the market', false); return true; }
        build = true;
        setTool('hammer');
        return true;
      }
      return false;
    },

    move(dt: number, input: { forward: number; strafe: number; run: boolean }): boolean | 'ride' {
      if (driving()) return drive(dt, input);
      if (ploughing()) {
        if (!team) {
          // after a reload: stand back at the handle
          const pl = V().plough;
          team = { x: pl.x - dirX(pl.heading) * 1.07, z: pl.z - dirZ(pl.heading) * 1.07, heading: pl.heading, lowered: false, start: null, snap: null };
        }
        return moveTeam(dt, input);
      }
      return false;
    },

    cameraLift() {
      return liftTimer > 0 ? Math.min(1, liftTimer / 1.2, (5 - liftTimer) / 1) : 0;
    },

    speedFactor(): number | null {
      if (planting) return 0.42;
      if (V().plough.where === 'carried') return 0.72;
      if (P().bag.plank) return 0.85;
      return null;
    },

    prompt(): string | null {
      if (dialog) return `1–${dialog.view.choices.length} · E ရွေးရန် / Choose`;
      if (task) return null;
      if (driving()) return 'W ရှေ့ · S ရပ်/နောက် · A/D ကွေ့ · E ရပ်ပြီးဆင်း · Drive';
      if (ploughing()) return team?.lowered ? 'W ရှေ့ · E ထွန်တုံး မ / Raise' : 'E ထွန်တုံးချ / Lower · W/A/D နွားလှည့် · X ဖြုတ် / Unyoke';
      if (planting) return 'E ဖိထားပြီး လျှောက်ပါ · Hold E and walk the row';
      if (!near) return null;
      return near.ok === false ? `${near.label.split(' / ')[0]} · ${near.reason ?? ''}` : `E · ${near.label}`;
    },

    /** Runs each frame after the tutorial controller. `seen` is the player as the body shows it, or null when nothing is drawn. */
    update(dt: number, where: Whereabouts, seen: PlayerState | null) {
      const here = where === 'farm';
      const p = P();
      const v = V();
      // the story card, once the tutorial sale is done
      if (here && p.story.tutorialDone && !p.story.flags.intro && !dialog && !env.farmBusy() && env.quiet()) {
        p.story.flags.intro = true;
        say('', 'အိမ်ရှေ့ကြမ်းခင်း မပြီးသေးဘူး။ မနေ့ညက မိုးရွာတော့ ပျိုးခြင်းကို အိမ်ထဲရွှေ့ရင်း ကြမ်းပျဉ်တစ်ချပ် လှုပ်နေတာ သတိထားမိတယ်။',
          'The front floor of the house isn\'t finished. Last night it rained; carrying the seedling basket inside, you noticed a loose floor plank.',
          [{ my: 'ဦးဘလှဆီ သွားမယ်', en: 'Go and see U Ba Hla' }]);
        env.persist();
      }
      // tasks
      if (task) {
        task.t += dt * tempo.value;
        const k = Math.min(1, task.t / task.duration);
        task.tick?.(k, dt);
        ui.progress(k, task.label);
        if (k >= 1) {
          const done = task.done;
          task = null;
          ui.progress(null, '');
          ctx.avatar.work = 'none';
          done();
        }
      }
      if (planting) plantHere(dt);
      // the oxen do not follow a bus, or out of the village
      if (!here) for (const o of v.oxen) if (o.mode === 'follow') o.mode = 'stand';
      if (!here) build = false;
      if (seen) updateOxen(dt);
      if (!driving()) motion.cartRolled = 0;
      if (!ploughing()) { team = null; motion.liveFurrow = null; }
      motion.team = team ? { x: team.x, z: team.z, heading: team.heading, lowered: team.lowered } : null;
      // guides for the next row while the oxen are on the plough
      const f = field();
      motion.guides = [];
      if (ploughing() && f && team && !team.lowered) motion.guides = nextRowLines(f);
      else if (team?.snap) motion.guides = [{ x0: team.snap.x0, z0: team.snap.z0, x1: team.snap.x1, z1: team.snap.z1 }];
      motion.buildGhost = build;
      liftTimer = Math.max(0, liftTimer - dt);

      // what the body is doing when no job runs
      if (where !== 'away' && !task && !env.farmBusy()) {
        if (driving()) ctx.avatar.work = 'sit';
        else if (ploughing()) ctx.avatar.work = 'plough';
        else if (planting) ctx.avatar.work = 'bend';
        else if (ctx.avatar.work === 'sit' || ctx.avatar.work === 'plough' || ctx.avatar.work === 'bend' || ctx.avatar.work === 'lead') ctx.avatar.work = motion.ropes.some(Boolean) ? 'lead' : 'none';
        else if (ctx.avatar.work === 'none' && motion.ropes.some(Boolean)) ctx.avatar.work = 'lead';
      }

      // land check while walking the plough team before the first furrow
      if (!driving()) landView = null;
      if (ploughing() && !f && team && !team.lowered) {
        const tp = ChapterScene.teamPoints(team.x, team.z, team.heading).plough;
        const c = landAt(tp.x, tp.z);
        const d = distances(tp.x, tp.z);
        landView = { ok: c.ok, text: `${c.ok ? '✓' : '✗'} ${c.my} · ${c.en} · မြစ် ${myNum(Math.round(d.river))} m · ဆန်စက် ${myNum(Math.round(d.mill))} m` };
      }

      near = !here || task || dialog ? null : findCandidate();
      if (seen) scene.sync(v, seen, motion, dt);
      if (where !== 'away' && v.plough.where === 'carried') ctx.avatar.hold = 'both';
      else if (where !== 'away' && p.bag.plank && motion.laying === null) ctx.avatar.hold = 'shoulder';
      if (driving() || ploughing()) ctx.avatar.hold = 'none';
      ui.chapter(p, {
        toolbar: here && p.story.tutorialDone && !!p.story.flags.lent,
        pole: here && !!p.bag.yoke && !task && !driving() && !ploughing(),
        land: landView,
        build,
      });

      // sounds of the place
      const hour = hourOf(v.minutes);
      const millOpen = hour >= HOURS.mill.open && hour < HOURS.mill.close;
      sound.mill = scene.millRunning > 0 ? 1 : millOpen ? 0.4 : 0;

      // villagers notice what you have done
      lineTimer -= dt;
      if (here && lineTimer <= 0 && p.story.flags.lent) {
        lineTimer = 1;
        const nearBahla = dist(me(), BAHLA) < 5;
        const nbr = scene.neighbour.root.visible ? { x: scene.neighbour.root.position.x, z: scene.neighbour.root.position.z } : null;
        const nearNbr = nbr ? dist(me(), nbr) < 9 : false;
        if (nearBahla && !f) remark('chooseLand', 'ဦးဘလှ', 'မစိုက်ခင် မြေကို အရင်ရွေးနော်', 'Choose your land before you plant');
        if (f && nearNbr) {
          const wetRow = f.rows.findIndex((r) => r.wateredAt !== null && v.minutes - r.wateredAt > 8 * 60);
          const dryRow = f.rows.findIndex((r) => r.plantedAt !== null && r.water < OWN.potsPerRow);
          if (wetRow >= 0) remark('wetRow', 'အိမ်နီးချင်း ဦးမြ', 'အောက်ဘက်တန်းမှာ ရေစိုနေတာ ကြည့်လို့ကောင်းတယ်', 'The water on the lower row looks good');
          else if (dryRow >= 0 && f.rows.some((r) => r.water > 0)) remark('dryRow', 'အိမ်နီးချင်း ဦးမြ', `${myNum(dryRow + 1)} တန်းက မစိုသေးဘူးနော်`, `Row ${dryRow + 1} isn't wet yet`);
          else if (f.rows.length >= 1 && !f.rows.some((r) => r.plantedAt)) remark('newField', 'အိမ်နီးချင်း ဦးမြ', 'ထွန်ကြောင်း ဖြောင့်လိုက်တာ', 'Straight furrows!');
        }
        if ((v.cart.load.paddy || p.bag.paddy) && (nearBahla || nearNbr)) remark('toMill', nearBahla ? 'ဦးဘလှ' : 'ဦးမြ', 'ဆန်စက်ကို သွားဖို့ မမေ့နဲ့', 'Don\'t forget to go to the mill');
        // the first step on the new board
        if (v.familyFloor && !p.story.flags.steppedFloor && ctx.player.y > 1.2 && dist(me(), LOOSE_SPOT) < 0.5) {
          p.story.flags.steppedFloor = true;
          sound.step('wood', false, 1.4);
          ui.toast('ကြမ်းခင်းအသစ်ပေါ် ပထမဆုံးခြေလှမ်း · Your first step on the new board. Solid.', true);
          env.persist();
        }
      }
    },

    motion,

    /** Dev: jump to the start of the chapter from a finished tutorial. */
    devStart() {
      const p = P();
      p.story.tutorialDone = true;
      p.story.flags = {};
      const v = V();
      if (hourOf(v.minutes) < 6.5 || hourOf(v.minutes) > 15) v.minutes = Math.ceil(v.minutes / 1440) * 1440 + 6.5 * 60;
      ctx.setPose(BAHLA.x + 1.6, BAHLA.z + 0.2, Math.PI / 2);
      env.persist();
    },
  };
}

export type Story = ReturnType<typeof storyController>;
