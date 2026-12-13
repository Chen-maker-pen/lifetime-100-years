// Whether a patch of ground can become a field, and how far it is from the
// river and the mill. Reads the terrain only; no three.js objects.

import { blocked } from '../physics';
import { fieldFactor, FENCE, groundHeight, HOUSE, pathDistance, PATH_HALF, plotOutside } from '../terrain';
import { MILL, PADS, RIVER, riverCenter, GHAT_X, GHAT_Z } from './layout';
import type { OwnField } from './state';
import { OWN } from './rules';

export interface LandCheck { ok: boolean; my: string; en: string; }

const yes: LandCheck = { ok: true, my: 'ဒီမြေ ထွန်လို့ရတယ်', en: 'This land can be ploughed' };

/** One point of ground. */
export function landAt(x: number, z: number): LandCheck {
  if (Math.abs(x - riverCenter(z)) < RIVER.half + RIVER.bank + 0.6) return { ok: false, my: 'မြစ်ကမ်းပါး · ပြိုနိုင်တယ်', en: 'Riverbank: too soft' };
  if (pathDistance(x, z) < PATH_HALF + 0.9) return { ok: false, my: 'ရွာလမ်းပေါ်', en: 'This is the village road' };
  if (fieldFactor(x, z) > 0.02) return { ok: false, my: 'တခြားသူ့လယ်', en: 'Someone else\'s paddy' };
  if (plotOutside(x, z) < 1.2) return { ok: false, my: 'စမ်းလယ်ကွက်', en: 'The tutorial plot' };
  if (x > FENCE.westX - 0.8 && x < FENCE.x + 0.8 && z > FENCE.z0 - 0.8 && z < FENCE.z1 + 0.8) return { ok: false, my: 'အိမ်ခြံထဲ', en: 'Inside the house yard' };
  if (x > HOUSE.x0 - 1 && x < HOUSE.x1 + 1 && z > HOUSE.z0 - 1 && z < HOUSE.z1 + 1) return { ok: false, my: 'အိမ်နား', en: 'Too close to the house' };
  for (const p of PADS) {
    if (x > p.x0 - 1.2 && x < p.x1 + 1.2 && z > p.z0 - 1.2 && z < p.z1 + 1.2) return { ok: false, my: 'အဆောက်အဦ နေရာ', en: 'Building ground' };
  }
  if (blocked(x, z, 0)) return { ok: false, my: 'သစ်ပင် သို့ ခြံစည်းရိုး', en: 'A tree or fence is in the way' };
  const slope = Math.max(Math.abs(groundHeight(x + 0.6, z) - groundHeight(x - 0.6, z)), Math.abs(groundHeight(x, z + 0.6) - groundHeight(x, z - 0.6)));
  if (slope > 0.16) return { ok: false, my: 'မြေ စောင်းလွန်းတယ်', en: 'Too steep' };
  return yes;
}

/** A furrow strip from (x0,z0) to (x1,z1), checked every half metre, a row's width wide. */
export function stripOk(x0: number, z0: number, x1: number, z1: number, others: OwnField | null = null): LandCheck {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(1, Math.ceil(length / 0.5));
  const px = length > 0 ? -(z1 - z0) / length * 0.4 : 0;
  const pz = length > 0 ? (x1 - x0) / length * 0.4 : 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    for (const s of [-1, 0, 1]) {
      const c = landAt(x + px * s, z + pz * s);
      if (!c.ok) return c;
    }
  }
  void others;
  return yes;
}

/** Walking distances that make a field easy or hard to look after. */
export function distances(x: number, z: number) {
  const river = Math.max(0, Math.hypot(x - GHAT_X, z - GHAT_Z) - 1);
  const riverEdge = Math.max(0, Math.abs(x - riverCenter(z)) - RIVER.half - RIVER.bank);
  const mill = Math.hypot(x - (MILL.x1 + 1), z - (MILL.z0 + MILL.z1) / 2);
  const road = Math.max(0, pathDistance(x, z) - PATH_HALF);
  return { river: Math.min(river, riverEdge + 2), mill, road };
}

export const ROW_LIMIT = OWN.maxLength;
