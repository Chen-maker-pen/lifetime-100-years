import * as THREE from 'three';
import { rng, type Uv } from './mesh';

// Pictures the town is built with, all painted here at start-up: wall and
// window panels, shop interiors and shutters, sign boards, balcony grilles,
// pavement, yard ground, rusty iron and general grime.

type C2 = CanvasRenderingContext2D;
type Rand = () => number;

function makeCanvas(w: number, h: number) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return { el, c: el.getContext('2d')! };
}
function texture(el: HTMLCanvasElement, color = true, repeat = false) {
  const t = new THREE.CanvasTexture(el);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** Cell i, j (from the top) of a w by h pixel sheet, drawn in a hair so neighbours never bleed. */
const cellUv = (x: number, y: number, w: number, h: number, W: number, H: number, inset = 1.5): Uv =>
  [(x + inset) / W, 1 - (y + h - inset) / H, (x + w - inset) / W, 1 - (y + inset) / H];

// ---------------------------------------------------------------------------
// Walls: one bay wide (about 2.7 m) and one storey high (3.1 m) a panel.
// Alongside the colours go a height map, so frames and shutters catch the
// sun, and a glow map for windows lit after dark.

export type WallKind = 'sliding' | 'door' | 'arch' | 'glass' | 'timber' | 'blank' | 'side' | 'tile';
export const WALL_ROWS: WallKind[] = ['sliding', 'door', 'arch', 'glass', 'timber', 'blank', 'side', 'tile'];
const S = 256;
export const wallUv = (kind: WallKind, variant: number): Uv => cellUv((variant % 8) * S, WALL_ROWS.indexOf(kind) * S, S, S, 2048, 2048);

class WallPainter {
  constructor(public c: C2, public b: C2, public g: C2, public r: Rand) {}
  /** Paints in colour; `h` 0..255 is how far it stands out (128 is the wall face); `glow` lights it at night. */
  rect(x: number, y: number, w: number, h: number, color: string, height?: number, glow?: string) {
    this.c.fillStyle = color;
    this.c.fillRect(x, y, w, h);
    if (height !== undefined) { this.b.fillStyle = `rgb(${height},${height},${height})`; this.b.fillRect(x, y, w, h); }
    if (glow) { this.g.fillStyle = glow; this.g.fillRect(x, y, w, h); }
  }
  shade(x: number, y: number, w: number, h: number, from: string, to: string, across = false) {
    const g = this.c.createLinearGradient(x, y, across ? x + w : x, across ? y : y + h);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    this.c.fillStyle = g;
    this.c.fillRect(x, y, w, h);
  }
  /** Plaster with rain streaks and patches. */
  plaster(base = 238, wear = 1) {
    const { c, r } = this;
    this.rect(0, 0, S, S, `rgb(${base},${base - 3},${base - 9})`, 128);
    for (let i = 0; i < 500; i++) {
      const v = base - 30 + r() * 44;
      c.fillStyle = `rgba(${v},${v - 4},${v - 12},0.22)`;
      c.fillRect(r() * S, r() * S, 2 + r() * 9, 2 + r() * 9);
    }
    // the black-green algae streaks every monsoon leaves under a ledge
    for (let i = 0; i < 16 * wear; i++) {
      const x = r() * S, L = 30 + r() * 130, w = 2 + r() * 9;
      this.shade(x, 0, w, L, `rgba(52,50,40,${0.12 + r() * 0.2 * wear})`, 'rgba(52,50,40,0)');
    }
    this.shade(0, S - 40, S, 40, 'rgba(80,68,50,0)', `rgba(80,68,50,${0.16 * wear})`);
  }
  glass(x: number, y: number, w: number, h: number, tint: [number, number, number] = [74, 92, 100], lit = 0) {
    const { c, r } = this;
    const glow = r() < lit ? `hsl(${34 + r() * 14},${40 + r() * 40}%,${46 + r() * 22}%)` : undefined;
    this.rect(x, y, w, h, `rgb(${tint})`, 84, glow);
    this.shade(x, y, w, h, `rgba(190,215,228,${0.25 + r() * 0.3})`, 'rgba(20,28,34,0.45)');
    // curtains, half drawn
    if (r() < 0.6) {
      const hue = [24, 200, 350, 45, 130][Math.floor(r() * 5)];
      const cw = w * (0.2 + r() * 0.35);
      const left = r() < 0.5;
      for (let k = 0; k < 6; k++) { c.fillStyle = `hsla(${hue},35%,${58 + (k % 2) * 16}%,0.72)`; c.fillRect(left ? x + k * cw / 6 : x + w - cw + k * cw / 6, y + 2, cw / 6, h - 4); }
    }
    c.fillStyle = 'rgba(255,255,255,0.13)';
    c.beginPath();
    c.moveTo(x + w * 0.1, y + h);
    c.lineTo(x + w * 0.5, y);
    c.lineTo(x + w * 0.68, y);
    c.lineTo(x + w * 0.28, y + h);
    c.fill();
  }
  frame(x: number, y: number, w: number, h: number, t: number, color: string, height = 168) {
    this.rect(x, y, w, t, color, height);
    this.rect(x, y + h - t, w, t, color, height);
    this.rect(x, y, t, h, color, height);
    this.rect(x + w - t, y, t, h, color, height);
  }
  bars(x: number, y: number, w: number, h: number, step: number, color = '#2d2f30', flower = false) {
    for (let k = x + step / 2; k < x + w; k += step) this.rect(k, y, 2, h, color, 190);
    for (const t of [0.02, 0.33, 0.66, 0.97]) this.rect(x, y + h * t, w, 2, color, 190);
    if (!flower) return;
    this.c.strokeStyle = color;
    this.c.lineWidth = 2;
    for (let k = x + step; k < x + w - 4; k += step * 2) { this.c.beginPath(); this.c.arc(k, y + h / 2, step * 0.8, 0, 7); this.c.stroke(); }
  }
  shutter(x: number, y: number, w: number, h: number, color: string, dark: string) {
    this.rect(x, y, w, h, color, 176);
    for (let k = y + 6; k < y + h - 6; k += 7) { this.rect(x + 4, k, w - 8, 3, dark, 140); }
    this.frame(x, y, w, h, 3, color, 190);
  }
  aircon(x: number, y: number) {
    this.rect(x - 2, y + 24, 46, 30 + this.r() * 60, 'rgba(70,62,48,0.28)');
    this.rect(x, y, 42, 27, '#dedcd2', 235);
    this.rect(x + 2, y + 25, 38, 2, '#8b887c');
    this.c.fillStyle = '#5c5e5e';
    this.c.beginPath();
    this.c.arc(x + 15, y + 13, 10, 0, 7);
    this.c.fill();
    for (let k = 0; k < 5; k++) this.rect(x + 29, y + 5 + k * 4, 10, 2, '#9c9b92');
  }
  crack() {
    const { c, r } = this;
    c.strokeStyle = 'rgba(60,54,44,0.6)';
    c.lineWidth = 1;
    let x = r() * S, y = r() * S * 0.5;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 26; y += r() * 20; c.lineTo(x, y); }
    c.stroke();
  }
  bricks(x: number, y: number, w: number, h: number) {
    const { c, r } = this;
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    this.rect(x, y, w, h, '#a39a8a', 104);
    for (let j = 0; j * 9 < h; j++) for (let i = -1; i * 24 < w; i++) {
      const v = r();
      this.rect(x + i * 24 + (j % 2) * 12, y + j * 9, 22, 7, `rgb(${150 + v * 45},${82 + v * 28},${60 + v * 18})`);
    }
    c.restore();
  }
}

function wallTextures() {
  const { el, c } = makeCanvas(2048, 2048);
  const bump = makeCanvas(1024, 1024);
  const glow = makeCanvas(1024, 1024);
  glow.c.fillStyle = '#000';
  glow.c.fillRect(0, 0, 1024, 1024);
  const r = rng(4107);
  const p = new WallPainter(c, bump.c, glow.c, r);
  WALL_ROWS.forEach((kind, j) => {
    for (let i = 0; i < 8; i++) {
      for (const [k, s] of [[c, 1], [bump.c, 0.5], [glow.c, 0.5]] as [C2, number][]) {
        k.save();
        k.scale(s, s);
        k.translate(i * S, j * S);
        k.beginPath();
        k.rect(0, 0, S, S);
        k.clip();
      }
      paintWall(p, kind, i);
      for (const k of [c, bump.c, glow.c]) k.restore();
    }
  });
  return { map: texture(el), bump: texture(bump.el, false), glow: texture(glow.el) };
}

function paintWall(p: WallPainter, kind: WallKind, i: number) {
  const { r } = p;
  const lit = 0.55;
  if (kind === 'sliding') {
    p.plaster();
    const metal = ['#e9e8e2', '#7d5a40', '#50565a', '#e9e8e2'][i % 4];
    const [x, y, w, h] = i % 3 === 0 ? [34, 58, 188, 122] : i % 3 === 1 ? [48, 50, 160, 132] : [26, 62, 204, 112];
    p.rect(x - 8, y - 14, w + 16, 10, '#d7d2c4', 220);
    p.shade(x - 8, y - 4, w + 16, 12, 'rgba(30,26,20,0.4)', 'rgba(30,26,20,0)');
    const n = i % 2 ? 3 : 2;
    for (let k = 0; k < n; k++) p.glass(x + k * w / n, y, w / n, h, [70, 92, 102], lit);
    p.frame(x, y, w, h, 5, metal);
    for (let k = 1; k < n; k++) p.rect(x + k * w / n - 3, y, 6, h, metal, 176);
    p.rect(x - 6, y + h, w + 12, 7, '#cfc9ba', 210);
    if (i % 4 >= 2) p.bars(x, y, w, h, 15, '#3a3c3c', i % 4 === 3);
    if (i === 1 || i === 6) p.aircon(8, 200);
    if (i === 4) p.aircon(200, 196);
  } else if (kind === 'door') {
    // tall doors onto the balcony with a window beside them
    p.plaster();
    const wood = ['#6b432a', '#3f6b5a', '#8a8c8c', '#35506b'][i % 4];
    const left = i % 2 === 0;
    const dx = left ? 22 : 146, wx = left ? 126 : 20;
    p.glass(dx, 44, 88, 206, [52, 56, 58], lit);
    p.frame(dx, 44, 88, 206, 7, wood);
    p.rect(dx + 41, 44, 6, 206, wood, 180);
    p.rect(dx + 7, 170, 74, 74, wood, 170);
    p.frame(dx + 12, 176, 30, 62, 3, '#00000033', 150);
    p.frame(dx + 47, 176, 30, 62, 3, '#00000033', 150);
    p.glass(wx, 62, 108, 104, [66, 84, 92], lit);
    p.frame(wx, 62, 108, 104, 6, wood);
    p.rect(wx + 51, 62, 6, 104, wood, 180);
    if (i % 3 === 0) p.bars(wx, 62, 108, 104, 14);
    p.rect(wx - 4, 166, 116, 6, '#cfc9ba', 205);
    if (i === 2 || i === 5) p.aircon(wx + 32, 24);
  } else if (kind === 'arch') {
    // the old British-period fronts: an arched head, louvred shutters, mouldings
    p.plaster(240, 1.3);
    const paint = [['#2f6b57', '#1d473a'], ['#6e4429', '#4a2d1a'], ['#3d6a8c', '#28485f'], ['#8a3a2a', '#5f261b']][i % 4];
    const { c, b } = p;
    for (const [k, col] of [[c, '#fbf6ea'], [b, 'rgb(205,205,205)']] as [C2, string][]) {
      k.fillStyle = col;
      k.beginPath();
      k.arc(128, 92, 66, Math.PI, 0);
      k.lineTo(194, 214);
      k.lineTo(62, 214);
      k.fill();
    }
    c.fillStyle = '#2f3a3c';
    c.beginPath();
    c.arc(128, 92, 54, Math.PI, 0);
    c.fill();
    c.strokeStyle = '#f1ead9';
    c.lineWidth = 4;
    for (let k = 1; k < 5; k++) { c.beginPath(); c.moveTo(128, 92); c.lineTo(128 - Math.cos(k * Math.PI / 5) * 54, 92 - Math.sin(k * Math.PI / 5) * 54); c.stroke(); }
    p.glass(74, 94, 108, 114, [46, 52, 54], lit);
    if (i % 3 === 2) {
      p.shutter(74, 94, 53, 114, paint[0], paint[1]);
      p.shutter(129, 94, 53, 114, paint[0], paint[1]);
    } else {
      p.shutter(18, 94, 48, 114, paint[0], paint[1]);
      p.shutter(190, 94, 48, 114, paint[0], paint[1]);
      p.rect(126, 94, 4, 114, '#efe7d6', 180);
      p.bars(74, 150, 108, 58, 12);
    }
    p.rect(54, 210, 148, 9, '#efe8d8', 215);
    p.rect(0, 236, S, 8, '#efe8d8', 200);
    p.rect(0, 244, S, 3, 'rgba(60,50,40,0.35)');
  } else if (kind === 'glass') {
    // the reflective blue and green fronts put up since 2010
    const tone: [number, number, number] = i < 4 ? [44, 104, 128] : [52, 112, 98];
    p.rect(0, 0, S, S, '#c9ced0', 150);
    for (let k = 0; k < 2; k++) for (let m = 0; m < 2; m++) {
      p.glass(k * 128 + 4, m * 116 + 5, 120, 108, tone, 0.4);
      p.shade(k * 128 + 4, m * 116 + 5, 120, 108, `rgba(215,235,245,${0.2 + r() * 0.35})`, 'rgba(10,40,60,0.15)');
    }
    p.rect(0, 236, S, 20, i % 2 ? '#d8dbdb' : '#b9302a', 175);
    p.rect(0, 254, S, 2, 'rgba(40,40,40,0.4)');
  } else if (kind === 'timber') {
    // an upstairs of weathered teak boards
    const { c } = p;
    p.rect(0, 0, S, S, '#8a6a4a', 128);
    for (let y = 0; y < S; y += 16) {
      const v = r();
      p.rect(0, y, S, 14, `rgb(${116 + v * 40},${86 + v * 32},${58 + v * 24})`, 150);
      p.rect(0, y + 13, S, 3, '#3d2b1d', 96);
      for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(50,34,22,${0.1 + r() * 0.16})`; c.fillRect(r() * S, y + r() * 12, 20 + r() * 70, 1); }
    }
    for (let k = 0; k < 14; k++) p.shade(r() * S, 0, 3 + r() * 10, 60 + r() * 150, 'rgba(214,206,190,0.2)', 'rgba(214,206,190,0)');
    const paint = [['#4f7f8c', '#335862'], ['#7a5230', '#523419'], ['#5d8a5a', '#3d5f3b'], ['#b0a48c', '#837a66']][i % 4];
    if (i % 4 !== 3) {
      p.rect(66, 66, 124, 122, '#5b3c24', 180);
      p.glass(74, 74, 108, 106, [40, 40, 38], lit);
      if (i % 2) { p.shutter(20, 72, 50, 110, paint[0], paint[1]); p.shutter(186, 72, 50, 110, paint[0], paint[1]); } else {
        p.shutter(74, 74, 53, 106, paint[0], paint[1]);
        p.bars(128, 74, 54, 106, 11);
      }
      p.rect(58, 184, 140, 8, '#6b4a2e', 200);
    } else {
      for (let k = 30; k < 226; k += 14) p.rect(k, 40, 8, 56, '#6b4a2e', 180);
    }
  } else if (kind === 'blank') {
    p.plaster(230, i % 2 ? 1.4 : 0.9);
    if (i === 1 || i === 4) p.bricks(30 + r() * 60, 110 + r() * 50, 70 + r() * 60, 50 + r() * 50);
    if (i === 2) { p.rect(200, 0, 11, S, '#b9b4a6', 220); p.rect(196, 90, 19, 6, '#8a8578', 228); p.shade(192, 0, 30, S, 'rgba(50,50,40,0.25)', 'rgba(50,50,40,0.25)'); }
    if (i === 3) { p.rect(48, 0, 9, S, '#9aa0a0', 220); p.rect(60, 0, 6, S, '#e4e2da', 210); }
    if (i === 5) p.aircon(100, 90);
    if (i === 6) { // a hand-painted wall notice, faded
      p.rect(24, 60, 208, 96, 'rgba(60,96,150,0.5)');
      p.c.fillStyle = 'rgba(255,255,255,0.75)';
      p.c.textAlign = 'center';
      p.c.font = `700 34px ${FONT}`;
      p.c.fillText('အမှိုက်မပစ်ရ', 128, 120);
    }
    p.crack();
    if (i % 2) p.crack();
  } else if (kind === 'side') {
    if (i < 3) { // brick infill in a concrete frame, never plastered
      p.bricks(0, 0, S, S);
      p.rect(0, 0, S, 22, '#b6b0a2', 170);
      p.rect(0, 0, 18, S, '#aea899', 170);
      for (let k = 0; k < 8; k++) p.shade(r() * S, 20, 4 + r() * 12, 40 + r() * 160, 'rgba(40,38,30,0.35)', 'rgba(40,38,30,0)');
      if (i === 1) { p.glass(100, 90, 70, 60, [40, 44, 46], lit); p.frame(100, 90, 70, 60, 5, '#8a7a66'); }
    } else {
      p.plaster(232, 1.1);
      const x = 60 + r() * 60, w = 60 + r() * 50, h = 56 + r() * 40;
      if (i % 2) { // louvre glass
        p.rect(x, 80, w, h, '#54646a', 90);
        for (let k = 0; k < h; k += 9) p.rect(x, 80 + k, w, 5, '#a9bcc0', 150);
      } else p.glass(x, 80, w, h, [66, 84, 90], lit);
      p.frame(x, 80, w, h, 5, '#8d7a62');
      if (i > 5) p.bars(x, 80, w, h, 12);
      p.shade(x - 4, 80 + h, w + 8, 80, 'rgba(50,46,36,0.35)', 'rgba(50,46,36,0)');
      if (i === 4 || i === 7) p.aircon(190, 120);
    }
  } else {
    // small glazed tiles, popular in the nineties
    const hue = [28, 200, 150, 350, 42, 28, 200, 150][i];
    p.rect(0, 0, S, S, `hsl(${hue},14%,78%)`, 128);
    for (let y = 0; y < S; y += 10) for (let x = 0; x < S; x += 20) { p.c.fillStyle = `hsl(${hue},${16 + r() * 12}%,${72 + r() * 14}%)`; p.c.fillRect(x + (y % 20 ? 10 : 0), y, 18.5, 8.5); }
    for (let k = 0; k < 8; k++) p.shade(r() * S, 0, 3 + r() * 9, 50 + r() * 120, 'rgba(60,56,44,0.3)', 'rgba(60,56,44,0)');
    const w = i % 2 ? 176 : 132;
    p.glass((S - w) / 2, 52, w, 134, [58, 78, 88], lit);
    p.frame((S - w) / 2, 52, w, 134, 6, '#6a4a34');
    p.rect(125, 52, 6, 134, '#6a4a34', 176);
    p.rect((S - w) / 2 - 8, 186, w + 16, 8, '#e3ddcf', 212);
    if (i % 3 === 0) p.bars((S - w) / 2, 52, w, 134, 14, '#e8e6df', true);
    if (i === 3) p.aircon(8, 206);
  }
}

// ---------------------------------------------------------------------------
// Shops: what you see through the open front, roller shutters, glass doors.

export const SHOPS = ['grocery', 'clothing', 'phone', 'gold', 'pharmacy', 'food', 'tea', 'repair', 'hardware', 'books', 'electronics', 'shoes', 'fabric', 'salon', 'bakery', 'monk'] as const;
export type ShopKind = typeof SHOPS[number];
export const shopUv = (kind: ShopKind): Uv => { const i = SHOPS.indexOf(kind); return cellUv((i % 4) * 512, Math.floor(i / 4) * 256, 512, 256, 2048, 2048, 2); };
export const shutterUv = (i: number): Uv => cellUv((i % 4) * 512, (4 + Math.floor(i / 4) % 2) * 256, 512, 256, 2048, 2048, 2);
const glassFrontUv = (i: number): Uv => cellUv((i % 4) * 512, (6 + Math.floor(i / 4) % 2) * 256, 512, 256, 2048, 2048, 2);

/** Trades that also come behind glass doors. */
const ROOMS: ShopKind[] = ['phone', 'gold', 'salon', 'electronics', 'bakery', 'clothing', 'pharmacy', 'shoes'];
export const hasGlassFront = (kind: ShopKind) => ROOMS.includes(kind);
export const glassFor = (kind: ShopKind) => glassFrontUv(ROOMS.indexOf(kind));

function goods(c: C2, r: Rand, y0: number, y1: number, rows: number, draw: (x: number, y: number, h: number) => number) {
  const step = (y1 - y0) / rows;
  for (let j = 1; j <= rows; j++) {
    const y = y0 + j * step;
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(10, y - step + 4, 492, 10);
    for (let x = 12; x < 498;) x += draw(x, y, step - 10);
    c.fillStyle = '#8c7454';
    c.fillRect(6, y, 500, 5);
  }
}

function paintShop(c: C2, kind: ShopKind, r: Rand) {
  const W = 512, H = 256;
  const wall: Partial<Record<ShopKind, string>> = { gold: '#7a1420', pharmacy: '#dfe9e4', food: '#cfdcd4', tea: '#a8c4b4', salon: '#e6cfd8', bakery: '#eadcb8', phone: '#e8eaec', repair: '#565049', hardware: '#6a6358', monk: '#caa04a' };
  c.fillStyle = wall[kind] ?? '#8a7a66';
  c.fillRect(0, 0, W, H);
  const hsl = (h: number, s: number, l: number) => `hsl(${h},${s}%,${l}%)`;
  // printed packaging: mostly red, yellow, blue, green and white
  const inks = [[4, 60, 40], [44, 72, 54], [212, 48, 40], [140, 34, 36], [40, 16, 84], [24, 66, 50], [26, 34, 34], [342, 40, 60], [200, 12, 74], [225, 38, 26]];
  const any = () => { const [h, q, l] = inks[Math.floor(r() * inks.length)]; return hsl(h + r() * 12 - 6, q, l + r() * 12 - 6); };
  if (kind === 'grocery') {
    // packets in blocks of one brand, bottles, tins
    goods(c, r, 14, 236, 7, (x, y, h) => {
      const col = any(), n = 2 + Math.floor(r() * 5), w = 5 + r() * 6, k = h * (0.55 + r() * 0.4);
      for (let i = 0; i < n; i++) {
        c.fillStyle = col;
        c.fillRect(x + i * (w + 1), y - k, w, k);
        c.fillStyle = 'rgba(255,255,255,0.6)';
        c.fillRect(x + i * (w + 1) + 1, y - k * 0.65, w - 2, k * 0.24);
      }
      return n * (w + 1) + 3;
    });
    for (let i = 0; i < 22; i++) { c.fillStyle = any(); c.fillRect(20 + i * 22, 2, 14, 24 + r() * 14); } // sachets hanging in strips
  } else if (kind === 'clothing') {
    for (const y of [22, 132]) {
      c.fillStyle = '#c9c9c9';
      c.fillRect(8, y, 496, 3);
      for (let x = 12; x < 490; x += 15 + r() * 6) {
        c.fillStyle = any();
        c.beginPath();
        c.moveTo(x + 9, y + 6);
        c.lineTo(x - 5, y + 24);
        c.lineTo(x + 1, y + 30);
        c.lineTo(x, y + 88 + r() * 14);
        c.lineTo(x + 20, y + 88 + r() * 14);
        c.lineTo(x + 19, y + 30);
        c.lineTo(x + 25, y + 24);
        c.fill();
        c.fillStyle = 'rgba(0,0,0,0.18)';
        c.fillRect(x + 14, y + 26, 5, 62);
      }
    }
  } else if (kind === 'phone') {
    for (let i = 0; i < 4; i++) {
      c.fillStyle = ['#1c4fa0', '#d3352b', '#e78a1e', '#3a8f4c'][i];
      c.fillRect(10 + i * 126, 10, 114, 92);
      c.fillStyle = '#fff';
      c.fillRect(44 + i * 126, 22, 34, 64);
      c.fillStyle = '#222';
      c.fillRect(47 + i * 126, 26, 28, 54);
    }
    for (const y of [122, 178]) {
      c.fillStyle = '#f7f8f8';
      c.fillRect(6, y, 500, 46);
      for (let x = 14; x < 495; x += 17) { c.fillStyle = r() < 0.7 ? '#23262a' : any(); c.fillRect(x, y + 8, 11, 24); c.fillStyle = 'rgba(140,190,240,0.7)'; c.fillRect(x + 1.5, y + 10, 8, 18); }
    }
  } else if (kind === 'gold') {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) {
      const x = 14 + i * 55, y = 12 + j * 52;
      c.fillStyle = '#a81d2c';
      c.fillRect(x, y, 47, 44);
      c.strokeStyle = '#ffd34e';
      c.lineWidth = 3;
      for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + 23, y + 2, 12 + k * 8, 0.4, Math.PI - 0.4); c.stroke(); }
    }
    c.fillStyle = '#f7e3a0';
    c.fillRect(0, 218, W, 10);
  } else if (kind === 'pharmacy') {
    goods(c, r, 8, 232, 6, (x, y, h) => {
      const w = 12 + r() * 16, k = h * (0.5 + r() * 0.45);
      c.fillStyle = r() < 0.55 ? '#fbfbf7' : any();
      c.fillRect(x, y - k, w, k);
      c.fillStyle = hsl([200, 150, 0, 220][Math.floor(r() * 4)], 60, 50);
      c.fillRect(x, y - k * 0.5, w, k * 0.22);
      return w + 2;
    });
  } else if (kind === 'food' || kind === 'tea') {
    // tiles to shoulder height, a calendar, a clock, posters, a glass case or the tea stove
    c.fillStyle = kind === 'tea' ? '#e9e4d2' : '#eef2ee';
    c.fillRect(0, 120, W, 136);
    c.fillStyle = 'rgba(90,110,110,0.3)';
    for (let x = 0; x < W; x += 16) c.fillRect(x, 120, 1, 136);
    for (let y = 120; y < H; y += 16) c.fillRect(0, y, W, 1);
    for (let i = 0; i < 5; i++) { c.fillStyle = any(); c.fillRect(30 + i * 96, 18 + r() * 14, 52, 66); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(36 + i * 96, 60, 40, 14); }
    c.fillStyle = '#5a4630';
    c.fillRect(16, 168, 200, 88);
    c.fillStyle = 'rgba(200,225,230,0.65)';
    c.fillRect(22, 118, 188, 52);
    for (let i = 0; i < 11; i++) { c.fillStyle = hsl(24 + r() * 22, 70, 42 + r() * 20); c.beginPath(); c.arc(34 + i * 16.5, 162, 8, Math.PI, 0); c.fill(); }
    c.fillStyle = '#8f979a';
    c.fillRect(310, 178, 180, 78);
    for (let i = 0; i < 4; i++) { c.fillStyle = '#c8cfd2'; c.fillRect(320 + i * 42, 148, 32, 32); c.fillStyle = '#6d7476'; c.fillRect(320 + i * 42, 145, 32, 5); }
  } else if (kind === 'repair') {
    for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
      c.strokeStyle = '#17181a';
      c.lineWidth = 9;
      c.beginPath();
      c.arc(34 + i * 56, 38 + j * 56, 20, 0, 7);
      c.stroke();
      c.strokeStyle = '#33363a';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(34 + i * 56, 38 + j * 56, 23, 0, 7);
      c.stroke();
    }
    goods(c, r, 132, 244, 2, (x, y, h) => { const w = 14 + r() * 26, k = h * (0.4 + r() * 0.55); c.fillStyle = r() < 0.4 ? any() : `rgb(${90 + r() * 70},${90 + r() * 60},${90 + r() * 60})`; c.fillRect(x, y - k, w, k); return w + 3; });
  } else if (kind === 'hardware') {
    goods(c, r, 8, 150, 4, (x, y, h) => { const w = 9 + r() * 14; c.fillStyle = r() < 0.5 ? '#e6e2d6' : any(); c.fillRect(x, y - h * 0.8, w, h * 0.8); c.fillStyle = any(); c.fillRect(x, y - h * 0.55, w, h * 0.3); return w + 3; });
    for (let i = 0; i < 50; i++) { c.fillStyle = ['#b9bdc0', '#4a78b0', '#c9a24a', '#8a5a3a'][Math.floor(r() * 4)]; c.fillRect(10 + i * 10, 158 + r() * 30, 5, 98); }
  } else if (kind === 'books') {
    goods(c, r, 8, 240, 6, (x, y, h) => { const w = 4 + r() * 6, k = h * (0.7 + r() * 0.3); c.fillStyle = any(); c.fillRect(x, y - k, w, k); return w + 0.8; });
  } else if (kind === 'electronics') {
    goods(c, r, 10, 240, 3, (x, y, h) => {
      const w = 44 + r() * 44, k = h * (0.6 + r() * 0.35), t = r();
      c.fillStyle = t < 0.45 ? '#1b1d20' : '#eceff0';
      c.fillRect(x, y - k, w, k);
      if (t < 0.45) { c.fillStyle = hsl(190 + r() * 60, 60, 50); c.fillRect(x + 4, y - k + 4, w - 8, k - 12); } else { c.fillStyle = '#9fb0b8'; c.beginPath(); c.arc(x + w / 2, y - k / 2, k * 0.32, 0, 7); c.fill(); }
      return w + 5;
    });
  } else if (kind === 'shoes') {
    goods(c, r, 8, 240, 7, (x, y, h) => { c.fillStyle = r() < 0.35 ? '#6d1f1f' : r() < 0.5 ? '#26221f' : any(); c.beginPath(); c.ellipse(x + 11, y - 5, 11, 5, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,230,190,0.6)'; c.fillRect(x + 5, y - 9, 10, 3); return 25; });
  } else if (kind === 'fabric') {
    goods(c, r, 8, 240, 4, (x, y, h) => {
      const w = 15 + r() * 9, hue = r() * 360;
      for (let k = 0; k < 7; k++) { c.fillStyle = hsl(hue + (k % 2) * 24, 58, 34 + (k % 3) * 13); c.fillRect(x, y - h + k * h / 7, w, h / 7); }
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(x + w - 4, y - h, 4, h);
      return w + 1;
    });
  } else if (kind === 'salon') {
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#f6f3ee';
      c.fillRect(20 + i * 124, 24, 100, 130);
      const g = c.createLinearGradient(26 + i * 124, 30, 110 + i * 124, 150);
      g.addColorStop(0, '#d6e6ea');
      g.addColorStop(1, '#8ba2aa');
      c.fillStyle = g;
      c.fillRect(26 + i * 124, 30, 88, 118);
      c.fillStyle = '#a02848';
      c.fillRect(42 + i * 124, 170, 56, 66);
      c.fillStyle = '#7a1c36';
      c.fillRect(36 + i * 124, 208, 68, 20);
    }
  } else if (kind === 'bakery') {
    goods(c, r, 40, 240, 4, (x, y, h) => { const w = 16 + r() * 22; c.fillStyle = hsl(26 + r() * 16, 65, 44 + r() * 26); c.beginPath(); c.ellipse(x + w / 2, y - 8, w / 2, 9, 0, 0, 7); c.fill(); return w + 2; });
  } else {
    // monastery goods: robes, alms bowls, umbrellas, gilded shrines
    for (let i = 0; i < 8; i++) { c.fillStyle = ['#8a2a1c', '#a8431f', '#7a2018'][i % 3]; c.fillRect(14 + i * 62, 12, 50, 84); c.fillStyle = 'rgba(0,0,0,0.2)'; for (let k = 0; k < 4; k++) c.fillRect(20 + i * 62 + k * 12, 12, 4, 84); }
    goods(c, r, 104, 240, 3, (x, y, h) => { c.fillStyle = r() < 0.5 ? '#231e1c' : '#d9ac3a'; c.beginPath(); c.arc(x + 14, y - 10, 12, 0, 7); c.fill(); return 30; });
  }
  // strip lights and the gloom near the floor
  c.fillStyle = 'rgba(255,252,232,0.95)';
  c.fillRect(90, 4, 120, 5);
  c.fillRect(300, 4, 120, 5);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,248,220,0.12)');
  g.addColorStop(0.5, 'rgba(20,14,8,0.12)');
  g.addColorStop(1, 'rgba(14,10,6,0.6)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

function shopTextures() {
  // drawn on a 2048 grid, half as large again so goods stay sharp across the counter
  const { el, c } = makeCanvas(3072, 3072);
  c.scale(1.5, 1.5);
  const glow = makeCanvas(1024, 1024);
  glow.c.fillStyle = '#000';
  glow.c.fillRect(0, 0, 1024, 1024);
  const r = rng(991);
  const cell = (i: number, j: number, draw: () => void) => {
    c.save();
    c.translate(i * 512, j * 256);
    c.beginPath();
    c.rect(0, 0, 512, 256);
    c.clip();
    draw();
    c.restore();
  };
  SHOPS.forEach((k, n) => cell(n % 4, Math.floor(n / 4), () => paintShop(c, k, r)));
  // roller shutters: ribbed, dusty, painted over, a small door in some
  const paint = ['#8d9294', '#4d7da0', '#5f8a6a', '#a7a294', '#b06a3c', '#7c8488', '#466a86', '#9a9c96'];
  paint.forEach((col, n) => cell(n % 4, 4 + Math.floor(n / 4), () => {
    c.fillStyle = col;
    c.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 9) { c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(0, y, 512, 2); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, y + 6, 512, 3); }
    for (let i = 0; i < 26; i++) {
      const x = r() * 512, g = c.createLinearGradient(0, 120, 0, 256);
      g.addColorStop(0, 'rgba(120,66,30,0)');
      g.addColorStop(1, `rgba(120,66,30,${0.1 + r() * 0.35})`);
      c.fillStyle = g;
      c.fillRect(x, 120, 5 + r() * 30, 136);
    }
    for (const x of [0, 252, 504]) { c.fillStyle = '#5c5f60'; c.fillRect(x, 0, 9, 256); }
    if (n % 3 === 0) { c.fillStyle = 'rgba(245,240,225,0.8)'; c.font = `700 40px ${FONT}`; c.textAlign = 'center'; c.fillText(n ? 'ဆိုင်ငှားမည်' : 'ဆိုင်ပိတ်သည်', 130, 110); c.font = `600 24px ${FONT}`; c.fillText('၀၂ - ၅၅၅၀၁၈၂', 130, 150); }
    if (n % 3 === 1) for (let i = 0; i < 9; i++) { c.fillStyle = ['#f0ead8', '#e9c94a', '#d8655a', '#8fc0d8'][i % 4]; c.save(); c.translate(280 + r() * 190, 70 + r() * 90); c.rotate((r() - 0.5) * 0.2); c.fillRect(0, 0, 26, 36); c.fillStyle = 'rgba(40,40,40,0.5)'; for (let k = 0; k < 4; k++) c.fillRect(4, 6 + k * 7, 18, 2); c.restore(); }
  }));
  // aluminium and glass fronts with a bright room behind
  ROOMS.forEach((k, n) => cell(n % 4, 6 + Math.floor(n / 4), () => {
    c.save();
    c.translate(20, 10);
    c.scale(0.92, 0.9);
    paintShop(c, k, r);
    c.restore();
    c.fillStyle = 'rgba(150,195,205,0.26)';
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    for (const x of [30, 190, 330]) { c.beginPath(); c.moveTo(x, 256); c.lineTo(x + 90, 0); c.lineTo(x + 130, 0); c.lineTo(x + 40, 256); c.fill(); }
    c.fillStyle = n % 2 ? '#d9dcdc' : '#8a6a4c';
    for (const x of [0, 124, 250, 380, 502]) c.fillRect(x, 0, 10, 256);
    c.fillRect(0, 0, 512, 10);
    c.fillRect(0, 46, 512, 6);
    c.fillRect(0, 236, 512, 20);
    c.fillStyle = '#333';
    c.fillRect(236, 130, 5, 40);
    c.fillRect(268, 130, 5, 40);
  }));
  // lit at night: open shops and glass fronts, not the shutters
  glow.c.drawImage(el, 0, 0, 3072, 1536, 0, 0, 1024, 512);
  glow.c.drawImage(el, 0, 2304, 3072, 768, 0, 768, 1024, 256);
  return { map: texture(el), glow: texture(glow.el) };
}

// ---------------------------------------------------------------------------
// Signs

export const FONT = "'Noto Sans Myanmar', 'Myanmar Sangam MN', 'Myanmar MN', 'Myanmar Text', Padauk, system-ui, -apple-system, sans-serif";

interface Board { my: string; en: string; shop: ShopKind; }
const B = (shop: ShopKind, my: string, en: string): Board => ({ my, en, shop });
/** Every shop in town has one of these boards. The first three are the shops the story sends you to. */
export const BOARDS: Board[] = [
  B('tea', 'ရွှေမြင့် လက်ဖက်ရည်ဆိုင်', 'Shwe Myint Tea Shop'),
  B('hardware', 'ကိရိယာဆိုင်', 'Tools'),
  B('clothing', 'အဝတ်အထည်ဆိုင်', 'Clothing'),
  B('gold', 'ရွှေမန်း ရွှေဆိုင်', 'Shwe Mann Gold & Jewellery'),
  B('pharmacy', 'အောင်ချမ်းသာ ဆေးဆိုင်', 'Aung Chan Thar Pharmacy'),
  B('phone', 'စိန်ရတု ဖုန်းဆိုင်', 'Sein Yadu Mobile'),
  B('grocery', 'ကြယ်စင် ကုန်စုံဆိုင်', 'Kyal Sin General Store'),
  B('food', 'ဒေါ်အေး ထမင်းဆိုင်', 'Daw Aye Rice & Curry'),
  B('tea', 'မန်းသူ လက်ဖက်ရည်ဆိုင်', 'Mann Thu Tea House'),
  B('food', 'မန္တလေး မြီးရှည်', 'Mandalay Meeshay Noodles'),
  B('food', 'မုန့်ဟင်းခါး', 'Mohinga'),
  B('salon', 'လှလှ အလှပြင်ဆိုင်', 'Hla Hla Beauty Salon'),
  B('salon', 'ကိုထွန်း ဆံသဆိုင်', 'Ko Tun Barber'),
  B('books', 'ပညာအလင်း စာအုပ်ဆိုင်', 'Books & Stationery'),
  B('repair', 'ဆိုင်ကယ် ပြုပြင်ရေး', 'Motorcycle Repair'),
  B('repair', 'တာယာနှင့် ဘက်ထရီ', 'Tyres & Batteries'),
  B('electronics', 'လျှပ်စစ်ပစ္စည်းဆိုင်', 'Electrical Goods'),
  B('hardware', 'အိမ်ဆောက်ပစ္စည်းဆိုင်', 'Building Materials'),
  B('gold', 'ကျောက်စိမ်းနှင့် ရတနာ', 'Jade & Gems'),
  B('fabric', 'ပိုးထည်နှင့် လုံချည်', 'Silk & Longyi'),
  B('shoes', 'အောင်သာ ဖိနပ်ဆိုင်', 'Aung Thar Footwear'),
  B('books', 'မိတ္တူနှင့် ပုံနှိပ်', 'Copy & Print'),
  B('grocery', 'ဖျော်ရည်နှင့် ရေခဲမုန့်', 'Juice & Ice Cream'),
  B('monk', 'ပရိက္ခရာဆိုင်', 'Monastery Supplies'),
  B('bakery', 'ရွှေစပါး မုန့်တိုက်', 'Golden Paddy Bakery'),
  B('pharmacy', 'မေတ္တာ ဆေးခန်း', 'Myitta Clinic'),
  B('electronics', 'ကွန်ပျူတာ အရောင်းပြခန်း', 'Computer Showroom'),
  B('phone', 'ဖုန်းဘေလ်နှင့် ငွေလွှဲ', 'Top-up & Money Transfer'),
  B('grocery', 'ဆန်နှင့် ဆီ အရောင်းဆိုင်', 'Rice & Cooking Oil'),
  B('grocery', 'လက်ဖက်နှင့် အကြော်စုံ', 'Pickled Tea & Fried Beans'),
  B('fabric', 'မြတ်နိုး အထည်ဆိုင်', 'Myat Noe Textiles'),
  B('clothing', 'ကလေးဝတ်စုံ ဆိုင်', "Children's Wear"),
  B('electronics', 'နာရီနှင့် မျက်မှန်', 'Watches & Optical'),
  B('food', 'ရှမ်းခေါက်ဆွဲ', 'Shan Noodles'),
  B('books', 'ကားလက်မှတ် အရောင်းဌာန', 'Bus Tickets'),
  B('repair', 'စက်ဘီး အရောင်းနှင့် အပြင်', 'Bicycle Sales & Repair'),
];
const LOOKS = [
  ['#7a1f1a', '#ffd76a', '#b8860b'], ['#0f5b3f', '#ffffff', '#f2c230'], ['#1d3f86', '#ffe9b0', '#e04a2f'], ['#d8441e', '#ffffff', '#ffd23f'],
  ['#f3c62f', '#8a1713', '#8a1713'], ['#f5f1e6', '#1d3f86', '#c5302a'], ['#5a2a3a', '#ffe0b0', '#d69a4a'], ['#157a8c', '#ffffff', '#ffe25a'],
  ['#2b2b2e', '#f6c64a', '#f6c64a'], ['#e9ecec', '#0f6b46', '#0f6b46'], ['#8a2f78', '#ffffff', '#ffd23f'], ['#c02a2a', '#fff6d8', '#fff6d8'],
];
const BW = 682, BH = 146;
export const signUv = (i: number): Uv => cellUv((i % 3) * BW, Math.floor(i / 3) * BH, BW, BH, 2048, 2048, 1);
/** Square light boxes that hang out over the pavement. */
export const BOXES = 8;
export const boxSignUv = (i: number): Uv => cellUv((i % 8) * 256, 1792, 256, 256, 2048, 2048, 1);

function emblem(c: C2, shop: ShopKind, x: number, y: number, s: number, fg: string, bg: string) {
  c.save();
  c.translate(x, y);
  c.fillStyle = fg;
  c.beginPath();
  c.arc(0, 0, s, 0, 7);
  c.fill();
  c.fillStyle = c.strokeStyle = bg;
  c.lineWidth = s * 0.14;
  const k = s * 0.55;
  if (shop === 'pharmacy') { c.fillRect(-k * 0.3, -k, k * 0.6, k * 2); c.fillRect(-k, -k * 0.3, k * 2, k * 0.6); }
  else if (shop === 'tea' || shop === 'food') { c.beginPath(); c.arc(0, 0, k, 0, Math.PI); c.fill(); c.fillRect(-k * 1.2, -2, k * 2.4, 4); for (const d of [-0.4, 0, 0.4]) c.fillRect(d * k - 1.5, -k, 3, k * 0.7); }
  else if (shop === 'phone' || shop === 'electronics') { c.fillRect(-k * 0.55, -k, k * 1.1, k * 2); c.fillStyle = fg; c.fillRect(-k * 0.4, -k * 0.75, k * 0.8, k * 1.3); }
  else if (shop === 'repair' || shop === 'hardware') { c.beginPath(); c.arc(0, 0, k * 0.7, 0, 7); c.stroke(); for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.fillRect(-3, -k * 1.15, 6, k * 0.4); } }
  else if (shop === 'gold' || shop === 'monk') { c.beginPath(); c.moveTo(0, -k * 1.1); c.lineTo(k, 0); c.lineTo(0, k * 1.1); c.lineTo(-k, 0); c.fill(); }
  else if (shop === 'books') { c.fillRect(-k, -k * 0.7, k * 0.92, k * 1.4); c.fillRect(k * 0.08, -k * 0.7, k * 0.92, k * 1.4); }
  else { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? k * 0.45 : k * 1.05; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); }
  c.restore();
}

function fit(c: C2, text: string, weight: number, size: number, width: number) {
  c.font = `${weight} ${size}px ${FONT}`;
  const w = c.measureText(text).width;
  if (w > width) c.font = `${weight} ${Math.floor(size * width / w)}px ${FONT}`;
}

function signTexture() {
  const { el, c } = makeCanvas(2048, 2048);
  const r = rng(616);
  c.fillStyle = '#888';
  c.fillRect(0, 0, 2048, 2048);
  BOARDS.forEach((b, i) => {
    const [bg, fg, accent] = LOOKS[(i * 5 + Math.floor(i / 12)) % LOOKS.length];
    c.save();
    c.translate((i % 3) * BW, Math.floor(i / 3) * BH);
    c.beginPath();
    c.rect(0, 0, BW, BH);
    c.clip();
    c.fillStyle = bg;
    c.fillRect(0, 0, BW, BH);
    const g = c.createLinearGradient(0, 0, 0, BH);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    c.fillStyle = g;
    c.fillRect(0, 0, BW, BH);
    const style = i % 4;
    c.strokeStyle = c.fillStyle = accent;
    if (style === 0) { c.lineWidth = 5; c.strokeRect(9, 9, BW - 18, BH - 18); } else if (style === 1) c.fillRect(0, BH - 34, BW, 34);
    else if (style === 2) { c.beginPath(); c.moveTo(0, 0); c.lineTo(150, 0); c.lineTo(100, BH); c.lineTo(0, BH); c.fill(); } else { c.fillRect(0, 0, BW, 8); c.fillRect(0, BH - 8, BW, 8); }
    emblem(c, b.shop, 66, style === 1 ? 56 : BH / 2, 40, style === 2 ? bg : accent, style === 2 ? accent : bg);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillStyle = fg;
    const mid = 66 + BW / 2 - 8;
    fit(c, b.my, 700, 58, BW - 170);
    c.fillText(b.my, mid, style === 1 ? 70 : 74);
    c.fillStyle = style === 1 ? (accent === '#f2c230' || accent === '#f6c64a' || accent === '#ffd23f' || accent === '#ffe25a' || accent === '#fff6d8' ? '#222' : '#fff') : fg;
    fit(c, `${b.en}   ·   ဖုန်း ၀၂-၅၅၅${'၀၁၂၃၄၅၆၇၈၉'[i % 10]}${'၀၁၂၃၄၅၆၇၈၉'[(i * 7) % 10]}`, 600, 25, BW - 180);
    c.fillText(`${b.en}   ·   ဖုန်း ၀၂-၅၅၅${'၀၁၂၃၄၅၆၇၈၉'[i % 10]}${'၀၁၂၃၄၅၆၇၈၉'[(i * 7) % 10]}`, mid, style === 1 ? BH - 9 : 124);
    // sun-bleached, streaked with rain and dust
    c.fillStyle = `rgba(232,226,208,${r() * 0.14})`;
    c.fillRect(0, 0, BW, BH);
    for (let k = 0; k < 12; k++) { c.fillStyle = `rgba(70,58,40,${0.05 + r() * 0.12})`; c.fillRect(r() * BW, 0, 2 + r() * 8, 20 + r() * 110); }
    for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(120,70,36,${0.1 + r() * 0.3})`; c.fillRect(r() * BW, r() < 0.5 ? 0 : BH - 6, 6 + r() * 20, 6); }
    c.restore();
  });
  const boxes: [string, string, ShopKind, string, string][] = [
    ['ဆေး', 'PHARMACY', 'pharmacy', '#ffffff', '#0f7a4c'], ['လက်ဖက်ရည်', 'TEA', 'tea', '#7a3a1c', '#ffe7b8'], ['ရွှေ', 'GOLD', 'gold', '#8a1420', '#ffd34e'], ['ဖုန်း', 'MOBILE', 'phone', '#1c57b0', '#ffffff'],
    ['ထမင်း', 'RICE', 'food', '#f0c22a', '#8a1713'], ['ဆံသ', 'BARBER', 'salon', '#ffffff', '#c22a3a'], ['တည်းခိုခန်း', 'GUEST HOUSE', 'books', '#22303a', '#f6e2a8'], ['ဆေးခန်း', 'CLINIC', 'pharmacy', '#e8f2f6', '#1b5fa8'],
  ];
  boxes.forEach(([my, en, shop, bg, fg], i) => {
    c.save();
    c.translate(i * 256, 1792);
    c.fillStyle = bg;
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = fg;
    c.lineWidth = 7;
    c.strokeRect(10, 10, 236, 236);
    emblem(c, shop, 128, 74, 42, fg, bg);
    c.fillStyle = fg;
    c.textAlign = 'center';
    fit(c, my, 700, 60, 210);
    c.fillText(my, 128, 176);
    fit(c, en, 700, 30, 200);
    c.fillText(en, 128, 226);
    c.restore();
  });
  return texture(el);
}

// ---------------------------------------------------------------------------
// Balcony rails and window cages: a strip per pattern.

export const RAILS = 4;
/** `metres` along the rail; a pattern repeats every 1.6 m. */
export const railUv = (i: number, metres: number): Uv => [0, 1 - (i + 0.985) / RAILS, metres / 1.6, 1 - (i + 0.015) / RAILS];

function railTexture() {
  const { el, c } = makeCanvas(256, 512);
  const bar = (color: string, draw: () => void, y: number) => { c.save(); c.translate(0, y); c.fillStyle = c.strokeStyle = color; draw(); c.restore(); };
  bar('#f4f4f0', () => { c.fillRect(0, 2, 256, 12); c.fillRect(0, 112, 256, 10); for (let x = 0; x < 256; x += 21.33) c.fillRect(x + 8, 2, 6, 118); }, 0);
  bar('#f4f4f0', () => {
    c.fillRect(0, 2, 256, 10);
    c.fillRect(0, 112, 256, 10);
    c.lineWidth = 6;
    for (let x = 0; x < 256; x += 64) { c.fillRect(x, 2, 6, 118); c.beginPath(); c.arc(x + 35, 62, 24, 0, 7); c.stroke(); c.beginPath(); c.moveTo(x + 6, 14); c.lineTo(x + 64, 110); c.moveTo(x + 64, 14); c.lineTo(x + 6, 110); c.stroke(); }
  }, 128);
  bar('#ffffff', () => { // concrete balusters
    c.fillRect(0, 0, 256, 24);
    c.fillRect(0, 104, 256, 24);
    for (let x = 0; x < 256; x += 32) { c.beginPath(); c.ellipse(x + 16, 78, 11, 24, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(x + 16, 44, 7, 24, 0, 0, 7); c.fill(); }
  }, 256);
  bar('#f4f4f0', () => { for (let y = 0; y <= 120; y += 20) c.fillRect(0, y + 1, 256, 5); for (let x = 0; x < 256; x += 32) c.fillRect(x + 12, 0, 6, 128); }, 384);
  const t = texture(el);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------------------
// Repeating surfaces

/** Pale grime for plain painted things; tinted by vertex colour. */
function grimeTexture() {
  const { el, c } = makeCanvas(256, 256);
  const r = rng(52);
  c.fillStyle = '#efece4';
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = 190 + r() * 65; c.fillStyle = `rgba(${v},${v - 4},${v - 12},0.3)`; c.fillRect(r() * 256, r() * 256, 1 + r() * 6, 1 + r() * 6); }
  for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(70,60,44,${0.03 + r() * 0.08})`; c.fillRect(r() * 256, r() * 200, 2 + r() * 9, 30 + r() * 120); }
  return texture(el, true, true);
}

/** Corrugated iron, some of it well rusted. */
function ironTexture() {
  const { el, c } = makeCanvas(256, 256);
  const r = rng(53);
  c.fillStyle = '#e6e8e8';
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${130 + r() * 40},${66 + r() * 26},32,${0.35 + r() * 0.5})`);
    g.addColorStop(1, 'rgba(140,72,36,0)');
    c.save();
    c.translate(r() * 256, r() * 256);
    c.scale(8 + r() * 26, 20 + r() * 70);
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  for (let x = 0; x < 256; x += 16) {
    const g = c.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, 'rgba(20,20,20,0.42)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.24)');
    g.addColorStop(1, 'rgba(20,20,20,0.42)');
    c.fillStyle = g;
    c.fillRect(x, 0, 16, 256);
  }
  c.fillStyle = 'rgba(30,26,22,0.45)';
  c.fillRect(0, 0, 256, 3);
  return texture(el, true, true);
}

/** Three metres of town pavement: cement slabs, some broken, some patched, betel spit and chewing gum. */
function paveTexture() {
  const { el, c } = makeCanvas(1024, 1024);
  const r = rng(54);
  const n = 6, u = 1024 / n;
  c.fillStyle = '#6d675c';
  c.fillRect(0, 0, 1024, 1024);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = 140 + r() * 24, warm = 4 + r() * 10;
    c.fillStyle = `rgb(${v + warm},${v},${v - 12})`;
    c.fillRect(i * u + 2, j * u + 2, u - 4, u - 4);
    // moulded ridges on the old tiles
    if ((i + j) % 2) { c.fillStyle = 'rgba(70,64,54,0.16)'; for (let k = 1; k < 6; k++) c.fillRect(i * u + 3, j * u + k * u / 6, u - 6, 4); } else { c.fillStyle = 'rgba(70,64,54,0.16)'; for (let k = 1; k < 6; k++) c.fillRect(i * u + k * u / 6, j * u + 3, 4, u - 6); }
    if (r() < 0.12) { const q = 116 + r() * 22; c.fillStyle = `rgba(${q},${q * 0.94},${q * 0.84},0.55)`; c.beginPath(); for (let k = 0; k < 7; k++) c.lineTo(i * u + u / 2 + Math.cos(k * 0.9) * u * (0.2 + r() * 0.28), j * u + u / 2 + Math.sin(k * 0.9) * u * (0.2 + r() * 0.28)); c.fill(); }
    if (r() < 0.4) { c.strokeStyle = 'rgba(50,44,36,0.75)'; c.lineWidth = 2; c.beginPath(); let x = i * u + r() * u, y = j * u; c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 60; y += u / 5; c.lineTo(x, y); } c.stroke(); }
  }
  for (let i = 0; i < 7000; i++) { const v = r() * 255; c.fillStyle = `rgba(${v},${v * 0.95},${v * 0.86},0.1)`; c.fillRect(r() * 1024, r() * 1024, 1 + r() * 4, 1 + r() * 4); }
  for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(60,52,42,${0.05 + r() * 0.12})`; c.beginPath(); c.ellipse(r() * 1024, r() * 1024, 20 + r() * 90, 16 + r() * 60, r() * 3, 0, 7); c.fill(); }
  // betel spit
  for (let i = 0; i < 7; i++) { const x = r() * 1024, y = r() * 1024; c.fillStyle = `rgba(112,42,30,${0.25 + r() * 0.3})`; for (let k = 0; k < 9; k++) { c.beginPath(); c.arc(x + (r() - 0.5) * 34, y + (r() - 0.5) * 34, 1.5 + r() * 6, 0, 7); c.fill(); } }
  return texture(el, true, true);
}

/** Nine metres of yard: trodden earth, cement laid in patches, gravel, tyre marks. */
function yardTexture() {
  const { el, c } = makeCanvas(1024, 1024);
  const r = rng(55);
  c.fillStyle = '#a3937a';
  c.fillRect(0, 0, 1024, 1024);
  const blot = (x: number, y: number, a: number, b: number, color: string) => {
    for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) {
      c.save();
      c.translate(x + dx, y + dy);
      c.scale(a, b);
      const g = c.createRadialGradient(0, 0, 0.2, 0, 0, 1);
      g.addColorStop(0, color);
      g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
  };
  for (let i = 0; i < 46; i++) blot(r() * 1024, r() * 1024, 60 + r() * 200, 50 + r() * 160, r() < 0.5 ? 'rgba(146,128,102,0.4)' : 'rgba(172,158,134,0.4)');
  for (let i = 0; i < 9; i++) { const x = r() * 800, y = r() * 800, w = 120 + r() * 100, h = 90 + r() * 110; c.fillStyle = `rgba(${156 + r() * 20},${150 + r() * 18},${138 + r() * 16},0.7)`; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(70,60,48,0.4)'; c.strokeRect(x, y, w, h); }
  for (let i = 0; i < 16000; i++) { const v = 90 + r() * 110; c.fillStyle = `rgba(${v},${v * 0.92},${v * 0.78},0.4)`; c.fillRect(r() * 1024, r() * 1024, 1 + r() * 4, 1 + r() * 3); }
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${70 + r() * 40},${96 + r() * 40},${44 + r() * 20},0.6)`; c.fillRect(r() * 1024, r() * 1024, 2 + r() * 5, 2 + r() * 5); }
  for (let i = 0; i < 90; i++) { c.fillStyle = ['#d8d4c8', '#c23a30', '#3a72b0', '#e2c23a'][Math.floor(r() * 4)]; c.fillRect(r() * 1024, r() * 1024, 3 + r() * 4, 2 + r() * 3); } // litter
  return texture(el, true, true);
}

/** Light falling out of a shop: bright at the sill (top), gone by the crown of the road, soft at the sides. */
function spillTexture() {
  const { el, c } = makeCanvas(128, 128);
  const px = c.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const u = Math.min(x, 127 - x) / 34, v = 1 - y / 127;
    const side = u >= 1 ? 1 : u * u * (3 - 2 * u);
    const k = 255 * side * v * v;
    px.data.set([k, k, k, 255], (y * 128 + x) * 4);
  }
  c.putImageData(px, 0, 0);
  return texture(el, false);
}

export interface Atlas {
  spill: THREE.Texture;
  wall: THREE.Texture; wallBump: THREE.Texture; wallGlow: THREE.Texture;
  shop: THREE.Texture; shopGlow: THREE.Texture;
  sign: THREE.Texture; rail: THREE.Texture; grime: THREE.Texture; iron: THREE.Texture; pave: THREE.Texture; yard: THREE.Texture;
}
export function createAtlas(): Atlas {
  const w = wallTextures();
  const s = shopTextures();
  return {
    wall: w.map, wallBump: w.bump, wallGlow: w.glow, shop: s.map, shopGlow: s.glow,
    spill: spillTexture(), sign: signTexture(), rail: railTexture(), grime: grimeTexture(), iron: ironTexture(), pave: paveTexture(), yard: yardTexture(),
  };
}
