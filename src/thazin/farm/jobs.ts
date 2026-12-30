import { ownField, ownStage, planted, rowLine } from './chapter';
import { PLOT, TARGETS, type TargetId } from './layout';
import { count, dayOf, hourOf, rowStage } from './logic';
import { HOURS, MILL_FEE, SHOP } from './rules';
import type { PlayerState, VillageState } from './state';

// What the family's own rice needs next, in the order that walks least: every
// row that can be done before the mill, the mill before the market, and the
// market's seedlings last. No three.js here; `do` says which hand does it.

export type HomeDo =
  | { by: 'target'; id: TargetId }
  | { by: 'assist'; job: 'water' | 'waterOwn' | 'plantOwn' | 'cutOwn'; row: number }
  | { by: 'seedlings' }
  | { by: 'field' };
export interface HomeJob { my: string; en: string; at?: { x: number; z: number }; reach?: number; do?: HomeDo; wait?: number; }

const spot = (id: TargetId) => { const t = TARGETS.find((x) => x.id === id)!; return { x: t.x + 0.4, z: t.z + 0.4 }; };
const SEED = SHOP.find((s) => s.item === 'seedlings')!;
const PLOT_MID = { x: (PLOT.x0 + PLOT.x1) / 2, z: 17.2 };

/** Minutes until something with these hours is open; 0 while it is. */
function opens(h: { open: number; close: number }, now: number) {
  const hour = hourOf(now);
  if (hour >= h.open && hour < h.close) return 0;
  const today = (dayOf(now) - 1) * 1440 + h.open * 60;
  return (hour < h.open ? today : today + 1440) - now;
}

/** @param ready U Ba Hla can plough a field for the player. */
export function homeJob(p: PlayerState, v: VillageState, ready: boolean): HomeJob | null {
  const now = v.minutes;
  const rows = v.fields[0].rows.map((r) => rowStage(r, now));
  const f = ownField(v, p.id);
  const own = f ? f.rows.map((r) => ownStage(f, r, now)) : [];
  const has = (id: Parameters<typeof count>[1]) => count(p.bag, id);
  const target = (id: TargetId, my: string, en: string): HomeJob => ({ my, en, at: spot(id), reach: 0.7, do: { by: 'target', id } });
  const row = (i: number, my: string, en: string): HomeJob => ({ my, en, at: { x: PLOT_MID.x, z: PLOT.rows[i] + 0.75 }, reach: 0.4, do: { by: 'target', id: `row:${i}` } });
  const ownRow = (i: number, job: 'waterOwn' | 'plantOwn' | 'cutOwn', my: string, en: string): HomeJob => {
    const l = rowLine(f!, i);
    return { my, en, at: { x: l.x0, z: l.z0 }, reach: 2.5, do: { by: 'assist', job, row: i } };
  };

  // cut
  const ripe = rows.findIndex((r) => r.stage === 'ripe');
  const ripeOwn = own.findIndex((r) => r.stage === 'ripe');
  if ((ripe >= 0 || ripeOwn >= 0) && !has('sickle') && !v.taken['pick:sickle']) return target('pick:sickle', 'တံစဉ် ယူနေ', 'Fetching the sickle');
  if (has('sickle')) {
    if (ripe >= 0) return row(ripe, 'စပါး ရိတ်နေ', `Cutting rice row ${ripe + 1}`);
    if (ripeOwn >= 0) return ownRow(ripeOwn, 'cutOwn', 'ကိုယ့်လယ်က စပါး ရိတ်နေ', `Cutting row ${ripeOwn + 1} of your field`);
  }
  // plant
  const empty = rows.findIndex((r) => r.stage === 'empty');
  const bare = own.findIndex((r) => r.stage === 'ploughed' || r.stage === 'planting' || r.stage === 'stubble');
  if (empty >= 0 && has('seedlings')) return row(empty, 'ပျိုးစိုက်နေ', `Planting rice row ${empty + 1}`);
  if (bare >= 0 && (has('seedlings') || planted(f!.rows[bare]) > 0)) return ownRow(bare, 'plantOwn', 'ကိုယ့်လယ်မှာ ပျိုးစိုက်နေ', `Planting row ${bare + 1} of your field`);
  if (empty >= 0 && !v.taken['pick:seedlings']) return target('pick:seedlings', 'ပျိုးစည်း ကောက်နေ', 'Picking up seedlings');
  // water
  const dry = rows.findIndex((r) => r.stage === 'planted');
  const dryOwn = own.findIndex((r) => r.stage === 'planted');
  if (dry >= 0 || dryOwn >= 0) {
    const pole = has('yoke') || v.drops.some((d) => d.kind === 'pole');
    if (!pole && !v.taken['pick:yoke']) return target('pick:yoke', 'ထမ်းပိုးနဲ့ ရေအိုး ယူနေ', 'Fetching the pole and pots');
    if (pole && dry >= 0) return { my: 'ရေထမ်းပြီး လောင်းနေ', en: `Watering rice row ${dry + 1}`, at: PLOT_MID, reach: 12, do: { by: 'assist', job: 'water', row: dry } };
    if (pole) return ownRow(dryOwn, 'waterOwn', 'ကိုယ့်လယ်ကို ရေလောင်းနေ', `Watering row ${dryOwn + 1} of your field`);
  }
  // mill, sell, buy
  const waits: HomeJob[] = [];
  const at = (where: 'mill' | 'market', job: HomeJob, my: string, en: string) => {
    const left = opens(HOURS[where], now);
    if (!left) return job;
    waits.push({ my, en, wait: left });
    return null;
  };
  if (has('paddy') && p.kyat >= MILL_FEE * has('paddy')) {
    const job = at('mill', target('mill', 'ဆန်စက်မှာ စပါးကြိတ်နေ', 'Milling the paddy'), 'ဆန်စက် ဖွင့်ချိန် စောင့်နေ', 'Waiting for the mill to open');
    if (job) return job;
  }
  if (has('rice')) {
    const job = at('market', target('market:rice', 'ဈေးမှာ ဆန်ရောင်းနေ', 'Selling the rice'), 'ဈေးဖွင့်ချိန် စောင့်နေ', 'Waiting for the market to open');
    if (job) return job;
  }
  if (ready && !f) return { my: 'ဦးဘလှကို လယ်ထွန်ခိုင်းနေ', en: 'Asking U Ba Hla to plough a field for you', at: spot('row:0'), reach: 30, do: { by: 'field' } };
  if ((empty >= 0 || bare >= 0) && p.kyat >= SEED.price + MILL_FEE) {
    const job = at('market', { my: 'ဈေးမှာ ပျိုးစည်း ဝယ်နေ', en: 'Buying seedlings', at: spot('market:supply'), reach: 0.7, do: { by: 'seedlings' } }, 'ဈေးဖွင့်ချိန် စောင့်နေ', 'Waiting for the market to open');
    if (job) return job;
  }
  // wait
  const growing = [...rows, ...own].filter((r) => r.stage === 'growing').map((r) => r.left);
  if (growing.length) waits.push({ my: 'စပါး ရင့်လာတာ စောင့်နေ', en: 'Watching the rice ripen', at: { x: PLOT.x1 + 1.6, z: 18 }, reach: 2, wait: Math.min(...growing) });
  return waits.length ? waits.reduce((a, b) => (b.wait! < a.wait! ? b : a)) : null;
}

/** How many bundles are worth carrying home from the market. */
export function seedlingsWanted(p: PlayerState, v: VillageState) {
  const f = ownField(v, p.id);
  const bare = v.fields[0].rows.filter((r) => r.plantedAt === null).length + (f ? f.rows.filter((r) => r.wateredAt === null && planted(r) === 0).length : 0);
  const { price, max } = SEED;
  // something is kept back for the miller
  return Math.min(bare - count(p.bag, 'seedlings'), max! - count(p.bag, 'seedlings'), Math.max(1, Math.floor((p.kyat - 3 * MILL_FEE) / price)));
}
