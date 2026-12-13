// Chapter 2, "the first bag of rice from your own field": rules for the oxen,
// the cart, the plough, a field the player lays out row by row, planting by
// hand, watering pot by pot, the harvest, the mill, the sale and the floor
// plank. Like logic.ts this has no three.js and no DOM. Where things stand
// (oxen walking, the cart rolling) is simulated by the client and written to
// the village state; the discrete steps below are the commands a server
// would check.

import type { Bag, Drop, OwnField, OwnRow, PlayerState, VillageState } from './state';
import { GROW_MINUTES, MILL_FEE, OWN, RICE_PER_PADDY, RICE_PRICE, type ItemId } from './rules';

export type OwnCommand =
  | { type: 'startOwn' }
  | { type: 'flag'; name: string }
  | { type: 'callOx'; ox: number }
  | { type: 'takePlough' }
  | { type: 'putPlough'; x: number; z: number; heading: number }
  | { type: 'loadCart'; what: 'plough' | 'paddy' | 'rice' }
  | { type: 'unloadPlough'; x: number; z: number; heading: number }
  | { type: 'hitchCart' }
  | { type: 'unhitchCart' }
  | { type: 'mount' }
  | { type: 'dismount' }
  | { type: 'hitchPlough' }
  | { type: 'unhitchPlough' }
  | { type: 'ploughRow'; x0: number; z0: number; x1: number; z1: number }
  | { type: 'plantHill'; row: number; index: number }
  | { type: 'dropPole'; x: number; z: number; heading: number }
  | { type: 'pickUp'; drop: string }
  | { type: 'pour'; row: number; drop: string }
  | { type: 'harvestOwn'; row: number }
  | { type: 'millCart' }
  | { type: 'collectRice'; toCart: boolean }
  | { type: 'sellCart' }
  | { type: 'dropCargo'; x: number; z: number; heading: number }
  | { type: 'fixFloor' };

export interface OwnResult { ok: boolean; message: string; minutes: number; }

const no = (message: string): OwnResult => ({ ok: false, message, minutes: 0 });
const yes = (minutes = 0, message = ''): OwnResult => ({ ok: true, message, minutes });

const MY = '၀၁၂၃၄၅၆၇၈၉';
const my = (n: number | string) => String(n).replace(/[0-9]/g, (d) => MY[Number(d)]);
const n = (bag: Bag, item: ItemId) => bag[item] ?? 0;
function add(bag: Bag, item: ItemId, k: number) {
  const next = n(bag, item) + k;
  if (next <= 0) delete bag[item];
  else bag[item] = next;
}

export function ownField(v: VillageState, playerId: string) {
  return v.own.find((f) => f.owner === playerId) ?? null;
}

export function hillCount(f: OwnField) {
  return Math.floor(f.length / OWN.hillGap) + 1;
}

/** Centre line of row i. */
export function rowLine(f: OwnField, i: number, side = f.side) {
  const px = -f.dz * side;
  const pz = f.dx * side;
  const x0 = f.x + px * OWN.rowSpacing * i;
  const z0 = f.z + pz * OWN.rowSpacing * i;
  return { x0, z0, x1: x0 + f.dx * f.length, z1: z0 + f.dz * f.length };
}

export function planted(row: OwnRow) {
  let k = 0;
  for (const c of row.hills) if (c === '1') k++;
  return k;
}

export type OwnStage = 'ploughed' | 'planting' | 'planted' | 'growing' | 'ripe' | 'stubble';
export function ownStage(f: OwnField, row: OwnRow, now: number) {
  const total = hillCount(f);
  const share = planted(row) / total;
  if (row.wateredAt !== null) {
    const grown = now - row.wateredAt;
    if (grown >= GROW_MINUTES) return { stage: 'ripe' as OwnStage, growth: 1, left: 0, share };
    return { stage: 'growing' as OwnStage, growth: Math.max(0, grown / GROW_MINUTES), left: GROW_MINUTES - grown, share };
  }
  if (row.plantedAt !== null) return { stage: 'planted' as OwnStage, growth: 0, left: GROW_MINUTES, share };
  if (share > 0) return { stage: 'planting' as OwnStage, growth: 0, left: GROW_MINUTES, share };
  return { stage: (row.stubble ? 'stubble' : 'ploughed') as OwnStage, growth: 0, left: 0, share };
}

export function dropById(v: VillageState, id: string) {
  return v.drops.find((d) => d.id === id) ?? null;
}

let dropSerial = 0;
function newDrop(v: VillageState, drop: Omit<Drop, 'id'>) {
  const d = { id: `d${Date.now().toString(36)}${(dropSerial++).toString(36)}`, ...drop };
  v.drops.push(d);
  return d;
}

export const sacks = (baskets: number) => Math.ceil(baskets / OWN.basketsPerSack);
export const riceBags = (pyi: number) => Math.ceil(pyi / OWN.pyiPerBag);

// ---------------------------------------------------------------------

export function checkOwn(cmd: OwnCommand, p: PlayerState, v: VillageState): OwnResult {
  const f = ownField(v, p.id);
  const following = v.oxen.filter((o) => o.mode === 'follow').length;
  switch (cmd.type) {
    case 'startOwn':
      if (!p.story.tutorialDone) return no('စမ်းလယ်ကွက်က ဆန်ကို အရင်ရောင်းပါ · Sell rice from the tutorial plot first');
      return yes(5);
    case 'flag':
      return yes();
    case 'callOx': {
      const ox = v.oxen[cmd.ox];
      if (!ox) return no('No such ox');
      if (!p.story.flags.lent) return no('ဦးဘလှရဲ့ နွားတွေပါ · These are U Ba Hla\'s oxen. Talk to him first');
      if (ox.mode === 'follow') return no('လိုက်လာနေပါပြီ · Already following');
      if (ox.mode === 'cart' || ox.mode === 'plough') return no('ချိတ်ထားပါတယ် · Yoked');
      return yes(1);
    }
    case 'takePlough':
      if (v.plough.where !== 'ground') return no('ထွန်တုံး ဒီမှာမရှိပါ · The plough is not here');
      if (!p.story.flags.lent) return no('ဦးဘလှနဲ့ အရင်စကားပြောပါ · Talk to U Ba Hla first');
      if (n(p.bag, 'post') || n(p.bag, 'plank')) return no('လက်ထဲမှာ ပစ္စည်းပါနေတယ် · Your hands are full');
      return yes(2);
    case 'putPlough':
      if (v.plough.where !== 'carried' || v.plough.by !== p.id) return no('ထွန်တုံး မကိုင်ထားပါ · You are not carrying the plough');
      return yes(1);
    case 'loadCart': {
      if (cmd.what === 'plough') {
        if (v.plough.where !== 'carried' || v.plough.by !== p.id) return no('ထွန်တုံးကို အရင်ယူပါ · Pick up the plough first');
        return yes(3);
      }
      if (cmd.what === 'paddy') return n(p.bag, 'paddy') ? yes(3) : no('တင်စရာ စပါးမရှိ · No paddy to load');
      return n(p.bag, 'rice') ? yes(3) : no('တင်စရာ ဆန်မရှိ · No rice to load');
    }
    case 'unloadPlough':
      if (n(v.cart.load, 'plough') < 1) return no('လှည်းပေါ်မှာ ထွန်တုံးမရှိ · No plough on the cart');
      if (v.cart.driver) return no('လှည်းပေါ်က အရင်ဆင်းပါ · Get down from the cart first');
      return yes(3);
    case 'hitchCart':
      if (v.cart.hitched) return no('ချိတ်ပြီးသားပါ · Already yoked');
      if (following < 2) return no('နွားနှစ်ကောင်လုံး ခေါ်လာပါ · Bring both oxen');
      if (v.plough.where === 'hitched') return no('နွားတွေ ထွန်တုံးနဲ့ ချိတ်ထားတယ် · The oxen are on the plough');
      return yes(5);
    case 'unhitchCart':
      if (!v.cart.hitched) return no('မချိတ်ရသေးပါ · Not yoked');
      if (v.cart.driver) return no('လှည်းပေါ်က အရင်ဆင်းပါ · Get down first');
      return yes(4);
    case 'mount':
      if (!v.cart.hitched) return no('နွားတွေကို လှည်းနဲ့ အရင်ချိတ်ပါ · Yoke the oxen to the cart first');
      if (v.cart.driver) return no('Someone is driving');
      if (v.plough.where === 'carried') return no('ထွန်တုံးကို လှည်းပေါ် အရင်တင်ပါ · Load the plough first');
      return yes();
    case 'dismount':
      return v.cart.driver === p.id ? yes() : no('Not driving');
    case 'hitchPlough':
      if (v.plough.where !== 'ground') return no('ထွန်တုံးကို မြေပေါ်ချထားမှ ချိတ်လို့ရမယ် · Put the plough on the ground first');
      if (following < 2) return no('နွားနှစ်ကောင်လုံး ခေါ်လာပါ · Bring both oxen');
      return yes(5);
    case 'unhitchPlough':
      return v.plough.where === 'hitched' ? yes(3) : no('Not yoked to the plough');
    case 'ploughRow': {
      if (v.plough.where !== 'hitched') return no('ထွန်တုံးနဲ့ နွားကို ချိတ်ပါ · Yoke the oxen to the plough');
      const length = Math.hypot(cmd.x1 - cmd.x0, cmd.z1 - cmd.z0);
      if (!f) {
        if (length < OWN.minLength) return no(`ထွန်ကြောင်း တိုလွန်းတယ် · A furrow needs at least ${OWN.minLength} m`);
        return yes(Math.round(length * OWN.ploughMinutesPerMetre));
      }
      if (Math.abs(length - f.length) > 0.6) return no('ပထမအတန်းနဲ့ အလျား မတူပါ · Rows must match the first row');
      return yes(Math.round(length * OWN.ploughMinutesPerMetre));
    }
    case 'plantHill': {
      if (!f) return no('လယ်မထွန်ရသေးပါ · Plough a field first');
      const row = f.rows[cmd.row];
      if (!row) return no('No such row');
      if (row.wateredAt !== null) return no('စိုက်ပြီးသားပါ · Already planted');
      if (cmd.index < 0 || cmd.index >= hillCount(f)) return no('Off the row');
      if (row.hills[cmd.index] === '1') return no('');
      if (planted(row) === 0 && !n(p.bag, 'seedlings')) return no('ပျိုးစည်း ကုန်ပြီ · No seedling bundles left. Buy some at the market');
      return yes();
    }
    case 'dropPole':
      if (!n(p.bag, 'yoke')) return no('ထမ်းပိုး မထမ်းထားပါ · You are not carrying the pole');
      return yes(1);
    case 'pickUp': {
      const d = dropById(v, cmd.drop);
      if (!d) return no('');
      if (d.kind === 'pole' && n(p.bag, 'yoke')) return no('ထမ်းပိုးတစ်ချောင်း ထမ်းထားပြီးသား · Already carrying a pole');
      if (d.kind === 'plough' && v.plough.where !== 'ground') return no('');
      return yes(1);
    }
    case 'pour': {
      if (!f) return no('');
      const row = f.rows[cmd.row];
      if (!row) return no('No such row');
      const s = ownStage(f, row, v.minutes);
      if (s.stage === 'ploughed' || s.stage === 'stubble' || s.stage === 'planting') return no('ပျိုးအရင်စိုက်ပါ · Plant this row first');
      if (row.water >= OWN.potsPerRow) return no('ဒီတန်း ရေစိုပြီးပါပြီ · This row is already wet');
      const d = dropById(v, cmd.drop);
      if (!d || !d.full) return no('ရေပြည့်အိုး မရှိတော့ပါ · No full pot left. Carry more water from the river');
      return yes(8);
    }
    case 'harvestOwn': {
      if (!f) return no('');
      const row = f.rows[cmd.row];
      const s = row ? ownStage(f, row, v.minutes) : null;
      if (!s || s.stage !== 'ripe') return no(s?.stage === 'growing' ? 'မမှည့်သေးပါ · Not ripe yet' : '');
      if (!n(p.bag, 'sickle')) return no('တံစဉ် လိုပါတယ် · You need a sickle');
      if (p.tool !== 'sickle') return no('တံစဉ်ကို ရွေးပါ (3) · Pick the sickle on the toolbar (3)');
      return yes(40);
    }
    case 'millCart': {
      const paddy = n(v.cart.load, 'paddy');
      if (!paddy) return no('လှည်းပေါ်မှာ စပါးမရှိ · No paddy on the cart');
      const h = (v.minutes % 1440) / 60;
      if (h < 7 || h >= 17) return no('ဆန်စက် ပိတ်ထားပါတယ် · The mill is open 7:00–17:00');
      if (p.kyat < MILL_FEE * paddy) return no('ကြိတ်ခ မလောက်ပါ · Not enough for the milling fee');
      return yes(30);
    }
    case 'collectRice':
      return (v.millOutput[p.id] ?? 0) > 0 ? yes(3) : no('');
    case 'sellCart': {
      const h = (v.minutes % 1440) / 60;
      if (h < 6 || h >= 18) return no('ဈေး ပိတ်ထားပါတယ် · The market is open 6:00–18:00');
      if (!n(v.cart.load, 'rice') && !n(p.bag, 'rice')) return no('ရောင်းစရာ ဆန်မရှိ · No rice to sell');
      return yes(10);
    }
    case 'dropCargo': {
      const has = n(v.cart.load, 'paddy') || n(v.cart.load, 'rice') || n(v.cart.load, 'plough');
      return has ? yes() : no('');
    }
    case 'fixFloor':
      if (v.familyFloor) return no('ကြမ်းခင်း ပြီးပါပြီ · Already fixed');
      if (!n(p.bag, 'plank')) return no('ပျဉ်ပြား လိုပါတယ် · You need a plank from the market');
      if (!n(p.bag, 'hammer')) return no('တူ လိုပါတယ် · You need a hammer');
      return yes(45);
  }
}

export function applyOwn(cmd: OwnCommand, p: PlayerState, v: VillageState): OwnResult {
  const r = checkOwn(cmd, p, v);
  if (!r.ok) return r;
  let message = '';
  const f = ownField(v, p.id);
  switch (cmd.type) {
    case 'startOwn':
      p.story.flags.lent = true;
      // the seedling basket kept dry indoors last night, and a hammer from the house
      if (!p.story.flags.basket) {
        add(p.bag, 'seedlings', 3);
        add(p.bag, 'hammer', 1);
        if (!n(p.bag, 'sickle')) add(p.bag, 'sickle', 1);
        p.story.flags.basket = true;
      }
      message = 'ဦးဘလှက နွားနှစ်ကောင်နဲ့ လှည်းကို ငှားပေးပါပြီ · U Ba Hla lends you his oxen and cart';
      break;
    case 'flag':
      p.story.flags[cmd.name] = true;
      break;
    case 'callOx':
      v.oxen[cmd.ox].mode = 'follow';
      break;
    case 'takePlough':
      v.plough.where = 'carried';
      v.plough.by = p.id;
      add(p.bag, 'plough', 1);
      message = 'ထွန်တုံး ယူလိုက်ပြီ · You lift the plough';
      break;
    case 'putPlough':
      Object.assign(v.plough, { x: cmd.x, z: cmd.z, heading: cmd.heading, where: 'ground', by: null });
      add(p.bag, 'plough', -1);
      break;
    case 'loadCart':
      if (cmd.what === 'plough') {
        add(p.bag, 'plough', -1);
        add(v.cart.load, 'plough', 1);
        v.plough.where = 'cart';
        v.plough.by = null;
        message = 'ထွန်တုံးကို လှည်းပေါ်တင်ပြီးပါပြီ · The plough is on the cart';
      } else if (cmd.what === 'paddy') {
        const k = n(p.bag, 'paddy');
        add(p.bag, 'paddy', -k);
        add(v.cart.load, 'paddy', k);
        message = `စပါးအိတ် ${my(sacks(n(v.cart.load, 'paddy')))} အိတ် လှည်းပေါ်မှာ · Paddy sacks on the cart: ${sacks(n(v.cart.load, 'paddy'))}`;
      } else {
        const k = n(p.bag, 'rice');
        add(p.bag, 'rice', -k);
        add(v.cart.load, 'rice', k);
        message = 'ဆန်အိတ်ကို လှည်းပေါ်တင်ပြီး · The rice is on the cart';
      }
      break;
    case 'unloadPlough':
      add(v.cart.load, 'plough', -1);
      Object.assign(v.plough, { x: cmd.x, z: cmd.z, heading: cmd.heading, where: 'ground', by: null });
      message = 'ထွန်တုံးကို မြေပေါ်ချပြီး · The plough is on the ground';
      break;
    case 'hitchCart':
      for (const o of v.oxen) if (o.mode === 'follow') o.mode = 'cart';
      v.cart.hitched = true;
      message = 'နွားတွေကို လှည်းနဲ့ ချိတ်ပြီး · The oxen are yoked to the cart';
      break;
    case 'unhitchCart':
      for (const o of v.oxen) if (o.mode === 'cart') o.mode = 'follow';
      v.cart.hitched = false;
      message = 'နွားတွေကို လှည်းက ဖြုတ်ပြီး · The oxen are off the cart';
      break;
    case 'mount':
      v.cart.driver = p.id;
      break;
    case 'dismount':
      v.cart.driver = null;
      break;
    case 'hitchPlough':
      for (const o of v.oxen) if (o.mode === 'follow') o.mode = 'plough';
      v.plough.where = 'hitched';
      v.plough.by = p.id;
      message = 'နွားတွေကို ထွန်တုံးနဲ့ ချိတ်ပြီး · The oxen are on the plough';
      break;
    case 'unhitchPlough':
      for (const o of v.oxen) if (o.mode === 'plough') o.mode = 'follow';
      v.plough.where = 'ground';
      v.plough.by = null;
      break;
    case 'ploughRow': {
      const length = Math.hypot(cmd.x1 - cmd.x0, cmd.z1 - cmd.z0);
      const empty = (): OwnRow => ({ plantedAt: null, wateredAt: null, water: 0, hills: '', stubble: false });
      if (!f) {
        v.own.push({
          id: `own-${p.id}`, owner: p.id, x: cmd.x0, z: cmd.z0,
          dx: (cmd.x1 - cmd.x0) / length, dz: (cmd.z1 - cmd.z0) / length, side: 0,
          length: Math.min(OWN.maxLength, length), rows: [empty()],
        });
        message = `ပထမအတန်း ${length.toFixed(1)} m · First row ploughed. Its length sets the field`;
      } else {
        if (f.side === 0) {
          // the second row decides which side the field grows to
          const mx = (cmd.x0 + cmd.x1) / 2 - f.x;
          const mz = (cmd.z0 + cmd.z1) / 2 - f.z;
          f.side = (-f.dz * mx + f.dx * mz) >= 0 ? 1 : -1;
        }
        f.rows.push(empty());
        message = `${my(f.rows.length)} တန်း ထွန်ပြီး · ${f.rows.length} rows ploughed`;
      }
      break;
    }
    case 'plantHill': {
      const row = f!.rows[cmd.row];
      if (planted(row) === 0) {
        add(p.bag, 'seedlings', -1);
        row.stubble = false;
      }
      const total = hillCount(f!);
      const hills = row.hills.padEnd(total, '0').split('');
      hills[cmd.index] = '1';
      row.hills = hills.join('');
      if (row.plantedAt === null && planted(row) / total >= OWN.plantedShare) {
        row.plantedAt = v.minutes;
        message = `${my(cmd.row + 1)} တန်း စိုက်ပြီး · Row ${cmd.row + 1} planted`;
      }
      p.story.flags.firstHill = true;
      break;
    }
    case 'dropPole':
      newDrop(v, { kind: 'pole', x: cmd.x, z: cmd.z, heading: cmd.heading, full: n(p.bag, 'pot_full'), empty: n(p.bag, 'pot_empty') });
      add(p.bag, 'yoke', -1);
      add(p.bag, 'pot_full', -n(p.bag, 'pot_full'));
      add(p.bag, 'pot_empty', -n(p.bag, 'pot_empty'));
      message = 'ထမ်းပိုးနဲ့ ရေအိုးကို ချထားပြီး · Pole and pots set down';
      break;
    case 'pickUp': {
      const d = dropById(v, cmd.drop)!;
      if (d.kind === 'pole') {
        add(p.bag, 'yoke', 1);
        add(p.bag, 'pot_full', d.full ?? 0);
        add(p.bag, 'pot_empty', d.empty ?? 0);
        message = 'ထမ်းပိုးကို ပြန်ထမ်းပြီး · You shoulder the pole again';
      } else if (d.kind === 'sack') {
        add(p.bag, d.item ?? 'paddy', d.n ?? 1);
        message = 'အိတ်ကို ပြန်ကောက်ပြီး · You pick the sack up';
      }
      v.drops = v.drops.filter((x) => x.id !== d.id);
      break;
    }
    case 'pour': {
      const row = f!.rows[cmd.row];
      const d = dropById(v, cmd.drop)!;
      d.full = (d.full ?? 0) - 1;
      d.empty = (d.empty ?? 0) + 1;
      row.water = Math.min(OWN.potsPerRow, row.water + 1);
      if (row.wateredAt === null) row.wateredAt = v.minutes + r.minutes;
      message = `${my(cmd.row + 1)} တန်း ရေစိုပြီ · Row ${cmd.row + 1} watered. Ready in 2 days`;
      break;
    }
    case 'harvestOwn': {
      const row = f!.rows[cmd.row];
      Object.assign(row, { plantedAt: null, wateredAt: null, water: 0, hills: '', stubble: true });
      add(p.bag, 'paddy', 1);
      message = 'စပါး ၁ တင်း ရိတ်ပြီး · Cut one basket of paddy';
      break;
    }
    case 'millCart': {
      const paddy = n(v.cart.load, 'paddy');
      add(v.cart.load, 'paddy', -paddy);
      p.kyat -= MILL_FEE * paddy;
      v.millOutput[p.id] = (v.millOutput[p.id] ?? 0) + paddy * RICE_PER_PADDY;
      message = `ဆန် ${my(paddy * RICE_PER_PADDY)} ပြည် ကြိတ်ပြီး · Milled ${paddy * RICE_PER_PADDY} pyi`;
      break;
    }
    case 'collectRice': {
      const rice = v.millOutput[p.id] ?? 0;
      delete v.millOutput[p.id];
      if (cmd.toCart) add(v.cart.load, 'rice', rice);
      else add(p.bag, 'rice', rice);
      message = cmd.toCart ? 'ဆန်အိတ်ကို လှည်းပေါ်တင်ပြီး · The rice bag is on the cart' : 'ဆန်အိတ် ယူပြီး · You take the rice bag';
      break;
    }
    case 'sellCart': {
      const rice = n(v.cart.load, 'rice') + n(p.bag, 'rice');
      add(v.cart.load, 'rice', -n(v.cart.load, 'rice'));
      add(p.bag, 'rice', -n(p.bag, 'rice'));
      const price = RICE_PRICE;
      p.kyat += rice * price;
      p.story.flags.firstOwnSale = true;
      message = `+${(rice * price).toLocaleString('en-US')} Ks`;
      break;
    }
    case 'dropCargo': {
      const item: ItemId = n(v.cart.load, 'paddy') ? 'paddy' : n(v.cart.load, 'rice') ? 'rice' : 'plough';
      if (item === 'plough') {
        add(v.cart.load, 'plough', -1);
        Object.assign(v.plough, { x: cmd.x, z: cmd.z, heading: cmd.heading, where: 'ground', by: null });
        message = 'ထွန်တုံး လှည်းပေါ်က ကျသွားပြီ · The plough fell off the cart';
      } else {
        const k = item === 'paddy' ? Math.min(OWN.basketsPerSack, n(v.cart.load, 'paddy')) : n(v.cart.load, 'rice');
        add(v.cart.load, item, -k);
        newDrop(v, { kind: 'sack', item, n: k, x: cmd.x, z: cmd.z, heading: cmd.heading });
        message = 'အိတ်တစ်အိတ် လှည်းပေါ်က ကျသွားပြီ · A sack fell off the cart. Stop and load it again';
      }
      break;
    }
    case 'fixFloor':
      add(p.bag, 'plank', -1);
      v.familyFloor = { by: p.id, at: v.minutes + r.minutes };
      p.story.flags.floorFixed = true;
      message = 'ကြမ်းခင်း တပ်ပြီးပါပြီ · The floor is fixed';
      break;
  }
  return { ...r, message };
}
