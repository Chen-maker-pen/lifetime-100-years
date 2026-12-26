// Game rules for the farming loop. Every change to game state goes through
// `apply`, which takes a plain command and the states it touches. Nothing
// here knows about three.js or the DOM, so the same code can run on a
// multiplayer server later: clients send commands, the server applies them.

import { LOT, type TargetId } from './layout';
import {
  GROW_MINUTES, HOURS, ITEMS, MILL_FEE, MINUTES_PER_DAY, MINUTES_PER_YEAR, PADDY_PER_ROW, RICE_PER_PADDY,
  RICE_PRICE, SHOP, WORK_MINUTES, type ItemId,
} from './rules';
import type { Bag, PlayerState, RowState, VillageState } from './state';

export type Command =
  | { type: 'pickup'; what: 'seedlings' | 'yoke' | 'sickle' }
  | { type: 'fill' }
  | { type: 'plant'; field: string; row: number }
  | { type: 'water'; field: string; row: number }
  | { type: 'harvest'; field: string; row: number }
  | { type: 'mill' }
  | { type: 'sell' }
  | { type: 'buy'; item: ItemId }
  | { type: 'post'; house: string; index: number }
  | { type: 'floor'; house: string }
  | { type: 'sleep' }
  | { type: 'advance'; minutes: number };

export type Work = 'pickup' | 'plant' | 'fill' | 'water' | 'harvest' | 'mill' | 'sell' | 'buy' | 'post' | 'floor' | 'sleep' | 'advance';

export interface Result { ok: boolean; message: string; work: Work; minutes: number; }

const fail = (message: string, work: Work): Result => ({ ok: false, message, work, minutes: 0 });

// ---------------------------------------------------------------------
// Small helpers

export function count(bag: Bag, item: ItemId) { return bag[item] ?? 0; }
function add(bag: Bag, item: ItemId, n: number) {
  const next = count(bag, item) + n;
  if (next <= 0) delete bag[item];
  else bag[item] = next;
}

export function hourOf(minutes: number) { return (minutes % MINUTES_PER_DAY) / 60; }
export function dayOf(minutes: number) { return Math.floor(minutes / MINUTES_PER_DAY) + 1; }
export function clockText(minutes: number) {
  const m = Math.floor(minutes % MINUTES_PER_DAY);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export function kyatText(n: number) { return `${Math.round(n).toLocaleString('en-US')} Ks`; }
const MY_DIGITS = '၀၁၂၃၄၅၆၇၈၉';
export function myNum(n: number | string) { return String(n).replace(/[0-9]/g, (d) => MY_DIGITS[Number(d)]); }

function open(kind: 'market' | 'mill', minutes: number) {
  const h = hourOf(minutes);
  return h >= HOURS[kind].open && h < HOURS[kind].close;
}

export type Stage = 'empty' | 'planted' | 'growing' | 'ripe';
export function rowStage(row: RowState, now: number): { stage: Stage; growth: number; left: number } {
  if (row.plantedAt === null) return { stage: 'empty', growth: 0, left: 0 };
  if (row.wateredAt === null) return { stage: 'planted', growth: 0, left: GROW_MINUTES };
  const grown = now - row.wateredAt;
  if (grown >= GROW_MINUTES) return { stage: 'ripe', growth: 1, left: 0 };
  return { stage: 'growing', growth: Math.max(0, grown / GROW_MINUTES), left: GROW_MINUTES - grown };
}

export function durationText(minutes: number) {
  const total = Math.ceil(minutes);
  const days = Math.floor(total / MINUTES_PER_DAY);
  const hours = Math.floor((total % MINUTES_PER_DAY) / 60);
  const mins = total % 60;
  const my: string[] = [];
  const en: string[] = [];
  if (days) { my.push(`${myNum(days)} ရက်`); en.push(`${days} d`); }
  if (hours) { my.push(`${myNum(hours)} နာရီ`); en.push(`${hours} h`); }
  if (!days && mins) { my.push(`${myNum(mins)} မိနစ်`); en.push(`${mins} min`); }
  return { my: my.join(' ') || 'ခဏ', en: en.join(' ') || 'now' };
}

/** Moves the shared clock forward; every listed player's Time Wallet pays for it. */
export function advance(village: VillageState, players: PlayerState[], minutes: number) {
  if (minutes <= 0) return;
  village.minutes += minutes;
  for (const p of players) p.timeWallet = Math.max(0, p.timeWallet - minutes / MINUTES_PER_YEAR);
}

function field(v: VillageState, id: string) { return v.fields.find((f) => f.id === id); }
function house(v: VillageState, id: string) { return v.houses.find((h) => h.id === id); }

// ---------------------------------------------------------------------
// Rules

/** Checks a command without changing anything. */
export function check(cmd: Command, p: PlayerState, v: VillageState): Result {
  const ok = (work: Work, message = ''): Result => ({ ok: true, message, work, minutes: work === 'advance' || work === 'sleep' ? 0 : WORK_MINUTES[work] });
  switch (cmd.type) {
    case 'pickup': {
      const key = `pick:${cmd.what}`;
      if (v.taken[key]) return fail('ယူသွားပြီးပါပြီ · Already taken', 'pickup');
      return ok('pickup');
    }
    case 'fill': {
      if (!count(p.bag, 'yoke')) return fail('ထမ်းပိုး မပါသေးပါ · You need the carrying pole', 'fill');
      if (count(p.bag, 'pot_empty') < 1) {
        return fail(count(p.bag, 'pot_full') ? 'ရေအိုးတွေ ပြည့်နေပါပြီ · Pots are already full' : 'ရေအိုး မပါပါ · No pots', 'fill');
      }
      return ok('fill');
    }
    case 'plant': {
      const row = field(v, cmd.field)?.rows[cmd.row];
      if (!row) return fail('No such row', 'plant');
      if (row.plantedAt !== null) return fail('စိုက်ပြီးသား တန်းပါ · Already planted', 'plant');
      if (!count(p.bag, 'seedlings')) return fail('ပျိုးစည်း မရှိပါ · No seedling bundles', 'plant');
      return ok('plant');
    }
    case 'water': {
      const row = field(v, cmd.field)?.rows[cmd.row];
      if (!row) return fail('No such row', 'water');
      const s = rowStage(row, v.minutes).stage;
      if (s === 'empty') return fail('ပျိုးအရင်စိုက်ပါ · Plant this row first', 'water');
      if (s !== 'planted') return fail('ရေလောင်းပြီးပါပြီ · Already watered', 'water');
      if (count(p.bag, 'pot_full') < 2) return fail('ရေပြည့်အိုး ၂ လုံး လိုပါတယ် · Need two full pots', 'water');
      return ok('water');
    }
    case 'harvest': {
      const row = field(v, cmd.field)?.rows[cmd.row];
      if (!row) return fail('No such row', 'harvest');
      const s = rowStage(row, v.minutes);
      if (s.stage !== 'ripe') return fail(`မမှည့်သေးပါ · Not ripe yet (${durationText(s.left).en})`, 'harvest');
      if (!count(p.bag, 'sickle')) return fail('တံစဉ် လိုပါတယ် · You need a sickle', 'harvest');
      return ok('harvest');
    }
    case 'mill': {
      if (!open('mill', v.minutes)) return fail(`ဆန်စက် ပိတ်ထားပါတယ် · Mill opens ${HOURS.mill.open}:00–${HOURS.mill.close}:00`, 'mill');
      const paddy = count(p.bag, 'paddy');
      if (!paddy) return fail('ကြိတ်စရာ စပါး မရှိပါ · No paddy to mill', 'mill');
      if (p.kyat < MILL_FEE * paddy) return fail(`ကြိတ်ခ ${kyatText(MILL_FEE * paddy)} မလောက်ပါ · Not enough for the milling fee`, 'mill');
      return ok('mill');
    }
    case 'sell': {
      if (!open('market', v.minutes)) return fail(`ဈေး ပိတ်ထားပါတယ် · Market opens ${HOURS.market.open}:00–${HOURS.market.close}:00`, 'sell');
      if (!count(p.bag, 'rice')) return fail('ရောင်းစရာ ဆန် မရှိပါ · No rice to sell', 'sell');
      return ok('sell');
    }
    case 'buy': {
      if (!open('market', v.minutes)) return fail(`ဈေး ပိတ်ထားပါတယ် · Market opens ${HOURS.market.open}:00–${HOURS.market.close}:00`, 'buy');
      const offer = SHOP.find((s) => s.item === cmd.item);
      if (!offer) return fail('Not sold here', 'buy');
      if (offer.max !== undefined && count(p.bag, cmd.item) >= offer.max) return fail('ထပ်မသယ်နိုင်တော့ပါ · You cannot carry more', 'buy');
      if (p.kyat < offer.price) return fail(`ငွေ မလောက်ပါ · Need ${kyatText(offer.price)}`, 'buy');
      return ok('buy');
    }
    case 'post': {
      const h = house(v, cmd.house);
      if (!h || cmd.index < 0 || cmd.index >= h.posts.length) return fail('No such post', 'post');
      if (h.posts[cmd.index]) return fail('တိုင် စိုက်ပြီးပါပြီ · Post already up', 'post');
      if (cmd.index !== 0 && !h.posts[0]) return fail('ဦးသျှောင်တိုင်ကို အရင်စိုက်ရပါမယ် · Raise the main post first', 'post');
      if (!count(p.bag, 'post')) return fail('သစ်တိုင် မပါပါ · Buy a post at the market', 'post');
      if (cmd.index === 0 && !count(p.bag, 'offering')) return fail('ဦးသျှောင်တိုင်အတွက် ချိုပွဲ လိုပါတယ် · The main post needs a coconut-and-banana offering', 'post');
      return ok('post');
    }
    case 'floor': {
      const h = house(v, cmd.house);
      if (!h) return fail('No such house', 'floor');
      if (h.floor) return fail('ကြမ်းခင်းပြီးပါပြီ · Floor already laid', 'floor');
      if (h.posts.some((x) => !x)) return fail(`တိုင် ${myNum(LOT.posts.length)} လုံး အရင်စိုက်ပါ · Raise all ${LOT.posts.length} posts first`, 'floor');
      if (!count(p.bag, 'floor_boards')) return fail('ကြမ်းခင်းပျဉ် မပါပါ · Buy floor boards at the market', 'floor');
      return ok('floor');
    }
    case 'sleep': {
      const h = hourOf(v.minutes);
      if (h < HOURS.sleepFrom && h >= HOURS.sleepUntil) return fail(`အိပ်ချိန် မရောက်သေးပါ · You can sleep after ${HOURS.sleepFrom}:00`, 'sleep');
      return ok('sleep');
    }
    case 'advance':
      return ok('advance');
  }
}

/** Applies a command for one player. Returns what happened; state is unchanged when `ok` is false. */
export function apply(cmd: Command, p: PlayerState, v: VillageState): Result {
  const result = check(cmd, p, v);
  if (!result.ok) return result;
  let message = '';
  switch (cmd.type) {
    case 'pickup':
      v.taken[`pick:${cmd.what}`] = p.id;
      if (cmd.what === 'seedlings') { add(p.bag, 'seedlings', 3); message = 'ပျိုးစည်း ၃ စည်း ရပါပြီ · Got 3 seedling bundles'; }
      if (cmd.what === 'yoke') { add(p.bag, 'yoke', 1); add(p.bag, 'pot_empty', 2); message = 'ထမ်းပိုးနဲ့ ရေအိုး ၂ လုံး ရပါပြီ · Got the pole and two pots'; }
      if (cmd.what === 'sickle') { add(p.bag, 'sickle', 1); message = 'တံစဉ် ရပါပြီ · Got the sickle'; }
      break;
    case 'fill': {
      const n = count(p.bag, 'pot_empty');
      add(p.bag, 'pot_empty', -n);
      add(p.bag, 'pot_full', n);
      message = `ရေအိုး ${myNum(n)} လုံး ပြည့်ပါပြီ · Filled ${n} pots`;
      break;
    }
    case 'plant': {
      const row = field(v, cmd.field)!.rows[cmd.row];
      add(p.bag, 'seedlings', -1);
      row.plantedAt = v.minutes + result.minutes;
      row.wateredAt = null;
      row.by = p.id;
      message = `စပါး ${myNum(cmd.row + 1)} တန်း စိုက်ပြီးပါပြီ · Row ${cmd.row + 1} planted`;
      break;
    }
    case 'water': {
      const row = field(v, cmd.field)!.rows[cmd.row];
      add(p.bag, 'pot_full', -2);
      add(p.bag, 'pot_empty', 2);
      row.wateredAt = v.minutes + result.minutes;
      message = `ရေလောင်းပြီးပါပြီ · Row ${cmd.row + 1} watered. Ready in ${durationText(GROW_MINUTES).en}`;
      break;
    }
    case 'harvest': {
      const row = field(v, cmd.field)!.rows[cmd.row];
      row.plantedAt = row.wateredAt = row.by = null;
      add(p.bag, 'paddy', PADDY_PER_ROW);
      message = `စပါး ${myNum(PADDY_PER_ROW)} တင်း ရပါပြီ · Got ${PADDY_PER_ROW} basket of paddy`;
      break;
    }
    case 'mill': {
      const paddy = count(p.bag, 'paddy');
      add(p.bag, 'paddy', -paddy);
      add(p.bag, 'rice', paddy * RICE_PER_PADDY);
      p.kyat -= MILL_FEE * paddy;
      message = `ဆန် ${myNum(paddy * RICE_PER_PADDY)} ပြည် ရပါပြီ · Milled ${paddy * RICE_PER_PADDY} pyi of rice (fee ${kyatText(MILL_FEE * paddy)}, mill keeps the bran)`;
      break;
    }
    case 'sell': {
      const rice = count(p.bag, 'rice');
      add(p.bag, 'rice', -rice);
      p.kyat += rice * RICE_PRICE;
      message = `ဆန် ${myNum(rice)} ပြည် ရောင်းပြီး ${kyatText(rice * RICE_PRICE)} ရပါပြီ · Sold ${rice} pyi`;
      break;
    }
    case 'buy': {
      const offer = SHOP.find((s) => s.item === cmd.item)!;
      p.kyat -= offer.price;
      add(p.bag, cmd.item, 1);
      message = `${ITEMS[cmd.item].my} ဝယ်ပြီးပါပြီ · Bought ${ITEMS[cmd.item].en.toLowerCase()}`;
      break;
    }
    case 'post': {
      const h = house(v, cmd.house)!;
      add(p.bag, 'post', -1);
      if (cmd.index === 0) add(p.bag, 'offering', -1);
      h.posts[cmd.index] = { by: p.id, at: v.minutes + result.minutes };
      h.owner ??= p.id;
      message = cmd.index === 0 ? 'ဦးသျှောင်တိုင် ထူပြီးပါပြီ · The main post is up' : `တိုင် ${myNum(h.posts.filter(Boolean).length)} လုံး ပြီးပါပြီ · Post raised`;
      break;
    }
    case 'floor': {
      const h = house(v, cmd.house)!;
      add(p.bag, 'floor_boards', -1);
      h.floor = { by: p.id, at: v.minutes + result.minutes };
      message = 'ကြမ်းခင်း ခင်းပြီးပါပြီ · The floor is laid';
      break;
    }
    case 'sleep': {
      const h = hourOf(v.minutes);
      const hoursToWake = (HOURS.wake - h + 24) % 24 || 24;
      result.minutes = Math.round(hoursToWake * 60);
      message = 'မနက် ၆ နာရီ ရောက်ပါပြီ · Morning, 06:00';
      break;
    }
    case 'advance':
      result.minutes = cmd.minutes;
      break;
  }
  advance(v, [p], result.minutes);
  return { ...result, message };
}

// ---------------------------------------------------------------------
// What the E key does at each place

export interface Action { cmd: Command | null; label: string; ok: boolean; reason: string; menu?: 'shop'; }

export function actionFor(target: TargetId, p: PlayerState, v: VillageState): Action | null {
  const make = (cmd: Command, label: string): Action => {
    const r = check(cmd, p, v);
    return { cmd, label, ok: r.ok, reason: r.ok ? '' : r.message };
  };
  if (target.startsWith('pick:')) {
    const what = target.slice(5) as 'seedlings' | 'yoke' | 'sickle';
    if (v.taken[target]) return null;
    const label = what === 'seedlings' ? 'ပျိုးစည်း ကောက်ရန် / Pick up seedlings'
      : what === 'yoke' ? 'ထမ်းပိုးနဲ့ ရေအိုး ယူရန် / Take pole and pots' : 'တံစဉ် ယူရန် / Take sickle';
    return make({ type: 'pickup', what }, label);
  }
  if (target.startsWith('row:')) {
    const index = Number(target.slice(4));
    const row = v.fields[0].rows[index];
    const s = rowStage(row, v.minutes);
    const n = myNum(index + 1);
    if (s.stage === 'empty') return make({ type: 'plant', field: 'tutorial', row: index }, `စပါး ${n} တန်း ပျိုးစိုက်ရန် / Plant row ${index + 1}`);
    if (s.stage === 'planted') return make({ type: 'water', field: 'tutorial', row: index }, `စပါး ${n} တန်း ရေလောင်းရန် / Water row ${index + 1}`);
    if (s.stage === 'ripe') return make({ type: 'harvest', field: 'tutorial', row: index }, `စပါး ${n} တန်း ရိတ်ရန် / Cut row ${index + 1}`);
    const left = durationText(s.left);
    return { cmd: null, label: `ရိတ်ရန် ကျန်ချိန် ${left.my} / Ready in ${left.en}`, ok: false, reason: '' };
  }
  if (target === 'river') return make({ type: 'fill' }, 'ရေခပ်ရန် / Fill both pots');
  if (target === 'mill') return make({ type: 'mill' }, `စပါး ကြိတ်ရန် / Mill paddy (${kyatText(MILL_FEE)} a basket)`);
  if (target === 'market:rice') return make({ type: 'sell' }, `ဆန်ရောင်းရန် / Sell rice (${kyatText(RICE_PRICE)} a pyi)`);
  if (target === 'market:supply') {
    const isOpen = open('market', v.minutes);
    return { cmd: null, label: 'ဆိုင်ကြည့်ရန် / Browse the stall', ok: isOpen, reason: isOpen ? '' : `ဈေး ပိတ်ထားပါတယ် · Opens ${HOURS.market.open}:00`, menu: 'shop' };
  }
  if (target.startsWith('post:')) {
    const index = Number(target.slice(5));
    if (v.houses[0].posts[index]) return null;
    return make({ type: 'post', house: 'lot-1', index }, index === 0 ? 'ဦးသျှောင်တိုင် ထူရန် / Raise the main post' : 'တိုင်ထူရန် / Raise this post');
  }
  if (target === 'floor') {
    const h = v.houses[0];
    if (h.floor || h.posts.some((x) => !x)) return null;
    return make({ type: 'floor', house: 'lot-1' }, 'ကြမ်းခင်းရန် / Lay the floor');
  }
  if (target === 'bed') return make({ type: 'sleep' }, 'အိပ်ရန် (မနက်ထိ) / Sleep until morning');
  return null;
}

// ---------------------------------------------------------------------
// Activities: the one step the player should do next

export interface Step { my: string; en: string; target: TargetId | null; detail?: string; }

export function currentStep(p: PlayerState, v: VillageState): Step {
  const rows = v.fields[0].rows.map((r) => rowStage(r, v.minutes));
  const h = v.houses[0];
  const firstRow = (stage: Stage) => rows.findIndex((r) => r.stage === stage);
  const rowTarget = (i: number) => `row:${i}` as TargetId;

  if (count(p.bag, 'rice')) return { my: `ရွာဈေးမှာ ဆန် ${myNum(count(p.bag, 'rice'))} ပြည် ရောင်းပါ`, en: 'Sell your rice at the village market', target: 'market:rice' };
  if (count(p.bag, 'paddy')) return { my: 'ဆန်စက်မှာ စပါးကြိတ်ပါ', en: 'Take the paddy to the rice mill', target: 'mill' };

  const ripe = firstRow('ripe');
  if (ripe >= 0) {
    if (!count(p.bag, 'sickle')) return { my: 'တဲမှာ တံစဉ် ယူပါ', en: 'Take the sickle from the field hut', target: 'pick:sickle' };
    return { my: `စပါး ${myNum(ripe + 1)} တန်းကို ရိတ်ပါ`, en: `Cut row ${ripe + 1}`, target: rowTarget(ripe) };
  }
  const thirsty = firstRow('planted');
  if (thirsty >= 0) {
    if (!count(p.bag, 'yoke')) return { my: 'တဲနားက ထမ်းပိုးနဲ့ ရေအိုး ၂ လုံး ယူပါ', en: 'Take the carrying pole and two pots', target: 'pick:yoke' };
    if (count(p.bag, 'pot_full') < 2) return { my: 'မြစ်ကမ်းမှာ ရေခပ်ပါ', en: 'Fill both pots at the river', target: 'river' };
    return { my: `စပါး ${myNum(thirsty + 1)} တန်းကို ရေလောင်းပါ`, en: `Water row ${thirsty + 1}`, target: rowTarget(thirsty) };
  }
  const empty = firstRow('empty');
  if (empty >= 0 && count(p.bag, 'seedlings')) return { my: `စပါး ${myNum(empty + 1)} တန်းကို ပျိုးစိုက်ပါ`, en: `Plant row ${empty + 1}`, target: rowTarget(empty) };
  if (empty >= 0 && !v.taken['pick:seedlings']) return { my: 'လယ်ကွက်ဘေးက ပျိုးစည်း ကောက်ပါ', en: 'Pick up the seedling bundles by the plot', target: 'pick:seedlings' };

  // House: the main post first, then the other posts, then the floor.
  const postPrice = SHOP.find((s) => s.item === 'post')!.price;
  const offeringPrice = SHOP.find((s) => s.item === 'offering')!.price;
  const nextPost = h.posts.findIndex((x) => !x);
  if (nextPost >= 0) {
    const main = nextPost === 0;
    const needsOffering = main && !count(p.bag, 'offering');
    const hasPost = count(p.bag, 'post') > 0;
    if (hasPost && !needsOffering) {
      return main ? { my: 'အိမ်ကွက်မှာ ဦးသျှောင်တိုင် ထူပါ', en: 'Raise the main post at your house lot', target: 'post:0' }
        : { my: `အိမ်ကွက်မှာ တိုင် ${myNum(nextPost + 1)} ထူပါ`, en: `Raise post ${nextPost + 1} at your house lot`, target: `post:${nextPost}` as TargetId };
    }
    const cost = (hasPost ? 0 : postPrice) + (needsOffering ? offeringPrice : 0);
    if (p.kyat >= cost) {
      return main ? { my: 'ရွာဈေးမှာ သစ်တိုင်နဲ့ ချိုပွဲ ဝယ်ပါ', en: 'Buy a post and the offering at the market', target: 'market:supply' }
        : { my: 'ရွာဈေးမှာ သစ်တိုင် ဝယ်ပါ', en: 'Buy the next post at the market', target: 'market:supply' };
    }
  } else if (!h.floor) {
    if (count(p.bag, 'floor_boards')) return { my: 'အိမ်ကွက်မှာ ကြမ်းခင်းပါ', en: 'Lay the floor at your house lot', target: 'floor' };
    const price = SHOP.find((s) => s.item === 'floor_boards')!.price;
    if (p.kyat >= price) return { my: 'ရွာဈေးမှာ ကြမ်းခင်းပျဉ် ဝယ်ပါ', en: 'Buy floor boards at the market', target: 'market:supply' };
  }

  const growing = rows.filter((r) => r.stage === 'growing');
  if (growing.length) {
    const soonest = Math.min(...growing.map((r) => r.left));
    const left = durationText(soonest);
    return { my: `ရိတ်ရန် ကျန်ချိန် ${left.my}`, en: `Ready to cut in ${left.en}${soonest > 600 ? '. Sleep at home after 19:00 to pass the night' : ''}`, target: null };
  }
  if (empty >= 0) {
    const goal = nextPost >= 0 ? (nextPost === 0 ? 'ဦးသျှောင်တိုင်' : 'နောက်တိုင်') : 'ကြမ်းခင်း';
    return { my: `${goal}အတွက် ငွေစုရန် ရွာဈေးမှာ ပျိုးစည်းဝယ်ပြီး ထပ်စိုက်ပါ`, en: 'Buy more seedlings at the market and grow another crop', target: 'market:supply' };
  }
  return { my: 'အိမ်ရဲ့ တိုင်နဲ့ ကြမ်းခင်း ပြီးပါပြီ', en: 'Posts and floor are done. Walls and roof come next', target: null };
}
