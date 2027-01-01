import type { Ride } from '../drive';
import type { P2 } from '../trip/layout';
import { BASES, GROUND, TEAMS, ZONE, type Arena, type Spot, type TeamId } from './arena';
import { GIFTS, type Present, type Zip } from './extras';
import type { Player } from './match';

// The map of a paint match: who is where, and what there is to hide behind.
// The buildings are drawn once; the people a few times a second.

const PAD = 4;
const W = ZONE.x1 - ZONE.x0 + PAD * 2, H = ZONE.z1 - ZONE.z0 + PAD * 2;
/** Pixels to a metre in the picture that is kept. */
const K = 7;
const GREEN = '#58e08a';

export interface MapPeople {
  you: Player; mates: Player[];
  /** The others that are known of; `age` is 0 for now and 1 for nearly forgotten. */
  foes: { x: number; y: number; z: number; age: number }[];
  rides: Ride[];
  sniper: P2 | null;
  hide: Spot | null;
  presents: Present[];
  /** The way the player looks. */
  yaw: number;
}

export function createPaintMap(arena: Arena, zips: () => Zip[]) {
  const box = document.createElement('div');
  box.className = 'paint-map';
  box.hidden = true;
  const canvas = document.createElement('canvas');
  const legend = document.createElement('p');
  const key = (color: string, my: string, en: string, shape = '') => { const s = document.createElement('span'), i = document.createElement('i'); i.style.background = color; i.className = shape; s.append(i, `${my} · ${en}`); return s; };
  legend.append(key('#ffffff', 'ကိုယ်', 'You'), key(TEAMS.blue.color, 'ကိုယ့်ဘက်', 'Your team'), key(TEAMS.gold.color, 'တစ်ဖက်', 'Other team'), key(GREEN, 'ပုန်းစရာ', 'Cover', 'sq'), key('#ffe08a', 'အမိုးတက်လှေကား', 'Stairs to a roof', 'sq'), key('#7fe3ff', 'ကြိုးစီးဆင်း', 'Zip line', 'bar'), key(GIFTS.shield.color, 'အကာအကွယ်', 'Shield', 'gem'), key(GIFTS.bombs.color, 'မှင်ဗုံး', 'Paint bombs', 'gem'), key(GIFTS.quick.color, 'အမြန်ပြေး', 'Quick shoes', 'gem'));
  const hint = document.createElement('small');
  hint.textContent = 'M မြေပုံချဲ့ · Bigger map';
  box.append(canvas, legend, hint);
  document.body.append(box);
  const c = canvas.getContext('2d')!;
  let back: HTMLCanvasElement | null = null, wait = 0, big = false;

  function ground() {
    const el = document.createElement('canvas');
    el.width = Math.round(W * K); el.height = Math.round(H * K);
    const g = el.getContext('2d')!;
    g.scale(K, K);
    g.translate(PAD - ZONE.x0, PAD - ZONE.z0);
    g.fillStyle = '#26332c'; g.fillRect(ZONE.x0 - PAD, ZONE.z0 - PAD, W, H);
    // where one can walk, then what stands there
    g.fillStyle = '#4b5a50';
    arena.squares((x, z, size) => g.fillRect(x - size / 2 - 0.02, z - size / 2 - 0.02, size + 0.04, size + 0.04));
    for (const q of arena.climbs) {
      g.fillStyle = '#7b8792'; g.fillRect(q.roof.x0, q.roof.z0, q.roof.x1 - q.roof.x0, q.roof.z1 - q.roof.z0);
      g.strokeStyle = '#a9b6c2'; g.lineWidth = 0.35; g.strokeRect(q.roof.x0, q.roof.z0, q.roof.x1 - q.roof.x0, q.roof.z1 - q.roof.z0);
    }
    for (const q of arena.climbs) if (!q.from) { const f = q.path[0]; g.fillStyle = '#ffe08a'; g.fillRect(f.x - 1, f.z - 1, 2, 2); }
    g.strokeStyle = '#7fe3ff80'; g.lineWidth = 0.45;
    for (const q of zips()) { g.beginPath(); g.moveTo(q.a.x, q.a.z); g.lineTo(q.b.x, q.b.z); g.stroke(); g.fillStyle = '#7fe3ff'; g.beginPath(); g.arc(q.a.x, q.a.z, 1, 0, 7); g.fill(); }
    g.fillStyle = GREEN;
    for (const b of arena.cover) g.fillRect(b.x0 - 0.15, b.z0 - 0.15, b.x1 - b.x0 + 0.3, b.z1 - b.z0 + 0.3);
    g.lineWidth = 0.6; g.setLineDash([2, 1.4]); g.strokeStyle = '#fff3d2';
    g.strokeRect(ZONE.x0, ZONE.z0, ZONE.x1 - ZONE.x0, ZONE.z1 - ZONE.z0);
    g.setLineDash([]);
    for (const t of ['blue', 'gold'] as TeamId[]) { g.strokeStyle = TEAMS[t].color; g.lineWidth = 0.7; g.beginPath(); g.arc(BASES[t].at.x, BASES[t].at.z, 3.4, 0, 7); g.stroke(); }
    return el;
  }

  return {
    get big() { return big; },
    /** With the ropes up: the ground is looked at afresh. */
    open() { back = ground(); wait = 0; box.hidden = false; this.grow(false); },
    close() { box.hidden = true; back = null; },
    grow(v: boolean) {
      big = v; wait = 0;
      box.classList.toggle('big', v);
      const w = v ? 1400 : 560;
      canvas.width = w; canvas.height = Math.round(w * H / W);
    },
    cover(v: boolean) { box.classList.toggle('away', v); },
    update(dt: number, time: number, o: () => MapPeople) {
      if (!back || (wait -= dt) > 0) return;
      wait = 0.1;
      const k = canvas.width / W, s = big ? 0.75 : 1.25, q = o();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(back, 0, 0, canvas.width, canvas.height);
      c.setTransform(k, 0, 0, k, (PAD - ZONE.x0) * k, (PAD - ZONE.z0) * k);
      for (const r of q.rides) { c.fillStyle = '#dfe6ea'; c.save(); c.translate(r.body.x, r.body.z); c.rotate(-r.body.h); c.fillRect(-r.spec.hw, -r.spec.hl, r.spec.hw * 2, r.spec.hl * 2); c.restore(); }
      if (q.hide) { const p = 0.5 + 0.5 * Math.sin(time * 5); c.strokeStyle = GREEN; c.lineWidth = 0.55 * s; c.beginPath(); c.arc(q.hide.x, q.hide.z, (1.8 + p * 1.2) * s, 0, 7); c.stroke(); }
      if (q.sniper) { c.fillStyle = '#ffe08a'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = (i % 2 ? 1 : 2.3) * s; c.lineTo(q.sniper.x + Math.cos(a) * r, q.sniper.z + Math.sin(a) * r); } c.fill(); }
      for (const g of q.presents) if (g.away <= 0) { c.fillStyle = GIFTS[g.kind].color; c.strokeStyle = '#0d1510'; c.lineWidth = 0.35 * s; c.beginPath(); c.moveTo(g.x, g.z - 2 * s); c.lineTo(g.x + 1.7 * s, g.z); c.lineTo(g.x, g.z + 2 * s); c.lineTo(g.x - 1.7 * s, g.z); c.closePath(); c.fill(); c.stroke(); }
      // a ring round a dot: up on a roof
      const dot = (x: number, y: number, z: number, color: string, alpha = 1) => { c.globalAlpha = alpha; c.fillStyle = color; c.strokeStyle = '#0d1510'; c.lineWidth = 0.35 * s; c.beginPath(); c.arc(x, z, 1.45 * s, 0, 7); c.fill(); c.stroke(); if (y > GROUND + 2.5) { c.strokeStyle = color; c.beginPath(); c.arc(x, z, 2.2 * s, 0, 7); c.stroke(); } c.globalAlpha = 1; };
      for (const m of q.mates) dot(m.x, m.y, m.z, TEAMS.blue.color);
      for (const f of q.foes) dot(f.x, f.y, f.z, TEAMS.gold.color, 1 - f.age * 0.7);
      if (q.you.out) return;
      c.save();
      c.translate(q.you.x, q.you.z);
      c.rotate(-q.yaw);
      c.fillStyle = '#ffffff2e'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 17, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62); c.fill();
      c.fillStyle = '#fff'; c.strokeStyle = '#0d1510'; c.lineWidth = 0.4 * s;
      c.beginPath(); c.moveTo(0, -2.6 * s); c.lineTo(1.8 * s, 1.9 * s); c.lineTo(0, 1 * s); c.lineTo(-1.8 * s, 1.9 * s); c.closePath(); c.fill(); c.stroke();
      c.restore();
    },
  };
}
export type PaintMap = ReturnType<typeof createPaintMap>;
