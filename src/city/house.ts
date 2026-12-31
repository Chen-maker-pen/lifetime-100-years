import { BOARDS, glassFor, hasGlassFront, railUv, shopUv, signUv, wallUv, type WallKind } from './atlas';
import { at, frame, rgb, shade, type Rgb, type Sheet, Sheets, type Uv, WHITE } from './mesh';
import type { Strip } from './city';
import type { PropKind } from './props';

// One Mandalay building, front to back: an open shop you can see into, its
// board and awning, balconies with washing and air conditioners, party walls
// streaked by the rains, and the clutter on the roof.

export type SheetKind = 'wall' | 'shop' | 'sign' | 'plain' | 'cloth' | 'iron' | 'rail' | 'pave' | 'lamp' | 'spill';
export type HouseStyle = 'modern' | 'colonial' | 'glass' | 'tile' | 'timber' | 'raw';

export interface Lot {
  /** Middle of the front, and the way it faces (0 = +z). */
  x: number; y: number; z: number; angle: number;
  w: number; d: number;
  /** Storeys. */
  k: number;
  style: HouseStyle; color: string;
  /** Sign boards, one per shop on the ground floor. */
  boards: number[];
  front: boolean;
  /** The street side it stands on, and how far along. */
  strip: Strip | null;
  t: number;
  /** The shops on the ground floor, filled in as they are built. */
  units: Unit[];
  /** People go up onto this roof: nothing is put on it. */
  bare?: boolean;
  /** It has a flat roof, once built. */
  flat?: boolean;
}
/** One shop: where it is along the front, whether you can see in or it has glass doors, and where its keeper stands (in the building's own frame). */
export interface Unit { board: number; x: number; w: number; open: boolean; keeper: { x: number; z: number; y: number }; }
type Prop = (kind: PropKind, p: { x: number; z: number }, y: number, angle: number, color?: string, scale?: number, lean?: number) => void;

const GROUND = 4;
const STOREY = 3.1;
const INNER: Partial<Record<HouseStyle, WallKind>> = { colonial: 'arch', glass: 'glass', timber: 'timber', tile: 'tile' };
const CLOTHES = ['#b8323a', '#2f5f9a', '#e2b440', '#3f7f58', '#efe9dc', '#7a3f86', '#d97a3a', '#e8e4da', '#5a86b0'];

export function buildHouse(l: Lot, sheets: Sheets<SheetKind>, prop: Prop, r: () => number) {
  const f = frame(l.x, l.y, l.z, l.angle);
  const get = (k: SheetKind) => sheets.get(k, l.x, l.z);
  const wall = get('wall'), plain = get('plain'), iron = get('iron'), rail = get('rail');
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const any = () => Math.floor(r() * 8);
  /** The hand-painted notice (panel 6) turns up on one wall in forty, not one in eight. */
  const blank = () => { const v = any(); return v === 6 && r() < 0.8 ? 0 : v; };
  const tone = rgb(l.color);
  const { w, d, k, style } = l;
  const hw = w / 2;
  const bays = Math.max(1, Math.round((w - 0.35) / 2.65));
  const bw = w / bays;
  const timber = style === 'timber';
  const gh = l.front ? GROUND : STOREY;
  const H = gh + (k - 1) * STOREY;
  const base = (s: number) => (s === 0 ? 0 : gh + (s - 1) * STOREY);

  // the back and the party walls, storey by storey
  const deep = Math.max(2, Math.round(d / 3.2));
  const sideKind = (s: number): WallKind => (timber && (s > 0 || !l.front) ? 'timber' : style === 'raw' ? 'side' : r() < 0.42 && (!l.front || s > 0) ? 'side' : 'blank');
  for (let s = 0; s < k; s++) {
    const y0 = base(s), y1 = s === k - 1 ? H : base(s + 1);
    const low = s === 0 ? shade(tone, 0.6) : tone;
    for (let i = 0; i < deep; i++) {
      const z0 = -d * i / deep, z1 = -d * (i + 1) / deep;
      const right = sideKind(s), left = sideKind(s);
      const v = style === 'raw' ? Math.floor(r() * 3) : right === 'side' ? 3 + Math.floor(r() * 5) : right === 'blank' ? blank() : any();
      wall.quad(f, [hw, y0, z0], [hw, y0, z1], [hw, y1, z1], [hw, y1, z0], wallUv(right, v), tone, low);
      wall.quad(f, [-hw, y0, z1], [-hw, y0, z0], [-hw, y1, z0], [-hw, y1, z1], wallUv(left, style === 'raw' ? Math.floor(r() * 3) : left === 'side' ? 3 + Math.floor(r() * 5) : left === 'blank' ? blank() : any()), tone, low);
    }
    for (let i = 0; i < bays; i++) {
      const x = hw - bw * i;
      const kind: WallKind = timber && (s > 0 || !l.front) ? 'timber' : r() < 0.6 ? 'side' : r() < 0.5 ? 'sliding' : 'blank';
      wall.quad(f, [x, y0, -d], [x - bw, y0, -d], [x - bw, y1, -d], [x, y1, -d], wallUv(kind, style === 'raw' && kind === 'side' ? Math.floor(r() * 3) : kind === 'side' ? 3 + Math.floor(r() * 5) : kind === 'blank' ? blank() : any()), tone, low);
    }
  }
  // a board painted for whoever paid the owner, high on a party wall
  if (l.front && k > 2) for (const e of [-1, 1]) if (r() < 0.3) {
    const y = base(k - 1) + 0.7 + r() * 0.8, sw = Math.min(6, d - 2), z = -1 - r() * (d - 2 - sw), x = e * (hw + 0.09);
    const uv = signUv(3 + Math.floor(r() * (BOARDS.length - 3))), sg = get('sign');
    plain.box(f, e * (hw + 0.04), y - 0.06, z - sw / 2, 0.08, sw / 4.67 + 0.12, sw + 0.12, rgb('#55595c'), e > 0 ? 'l' : 'r');
    if (e > 0) sg.quad(f, [x, y, z], [x, y, z - sw], [x, y + sw / 4.67, z - sw], [x, y + sw / 4.67, z], uv);
    else sg.quad(f, [x, y, z - sw], [x, y, z], [x, y + sw / 4.67, z], [x, y + sw / 4.67, z - sw], uv);
  }
  if (!l.front || l.y > 1.3) plain.box(f, 0, -1.4, -d / 2, w + 0.16, 1.55, d + 0.16, rgb('#8d8778'), 'du');

  // the street front
  if (l.front) shops();
  else for (let i = 0; i < bays; i++) {
    const door = i === Math.floor(bays / 2);
    const kind: WallKind = timber ? 'timber' : door ? 'door' : 'sliding';
    wall.panel(f, -hw + bw * i, 0, 0, bw, gh, wallUv(kind, timber && door ? 3 : any()), tone, shade(tone, 0.62));
    if (timber && door) { // steps and an open doorway
      get('plain').panel(f, -hw + bw * i + bw / 2 - 0.5, 0.05, 0.02, 1, 2.1, [0, 0, 0.2, 0.4], rgb('#2a1f17'), rgb('#120d0a'));
      plain.box(f, -hw + bw * (i + 0.5), 0, 0.3, 1.3, 0.16, 0.6, rgb('#8a7f70'), 'db');
    }
  }
  for (let s = 1; s < k; s++) storey(s);
  roof();
  // rain pipe down one corner
  if (!timber && r() < 0.75) plain.tube(f, (r() < 0.5 ? -1 : 1) * (hw - 0.12), 0.1, 0.07, 0.055, 0.055, H, rgb(pick(['#8a6a4c', '#a9a89f', '#d8d5ca'])), 5);
  return H;

  // -------------------------------------------------------------------
  function shops() {
    const n = l.boards.length;
    const uw = w / n;
    const open = 2.86;
    const sh = get('shop');
    for (let u = 0; u < n; u++) {
      const x0 = -hw + uw * u, x1 = x0 + uw;
      const pier = 0.2;
      const a = x0 + pier, b = x1 - pier;
      const board = BOARDS[l.boards[u]];
      const face = l.boards[0] < 3 ? 0.3 : r();
      const glazed = face >= 0.6 && hasGlassFront(board.shop); // no glass doors on a tea shop
      const isOpen = !glazed;
      let stand = { x: (a + b) / 2, z: -1.1 };
      // piers and the beam over the opening
      for (const x of [x0 + pier / 2, x1 - pier / 2]) plain.box(f, x, 0, -0.1, pier, open, 0.2, tone, 'bdu', 0.4, shade(tone, 0.55));
      plain.box(f, (x0 + x1) / 2, open, -0.1, uw, GROUND - open, 0.2, tone, 'bdlr');
      if (isOpen) {
        // open to the street
        const back = -2.4, floor = 0.24;
        const uv = shopUv(board.shop);
        const third: Uv = [uv[0], uv[1], uv[0] + (uv[2] - uv[0]) * 0.36, uv[3]];
        const dim: Rgb = [0.92, 0.9, 0.86];
        sh.panel(f, a, floor, back, b - a, open - floor, uv, dim);
        sh.quad(f, [a, floor, 0], [a, floor, back], [a, open, back], [a, open, 0], third, dim);
        sh.quad(f, [b, floor, back], [b, floor, 0], [b, open, 0], [b, open, back], third, dim);
        plain.quad(f, [a, floor, 0], [b, floor, 0], [b, floor, back], [a, floor, back], [0, 0, (b - a) * 0.4, 1], rgb('#6f675c'), rgb('#aba294'));
        plain.quad(f, [a, open, back], [b, open, back], [b, open, 0], [a, open, 0], [0, 0, (b - a) * 0.4, 1], rgb('#8c867a'), rgb('#5f594f'));
        plain.panel(f, a, 0, 0.0, b - a, floor, [0, 0, 1, 0.1], rgb('#9b9484'), rgb('#6a6458'));
        // a counter across part of it, glass-topped in the better shops
        if (!['tea', 'food', 'repair', 'clothing', 'fabric'].includes(board.shop)) {
          const cw = (b - a) * (0.42 + r() * 0.2), left = r() < 0.5, cx = left ? a + cw / 2 + 0.05 : b - cw / 2 - 0.05;
          stand = { x: cx, z: -1.2 };
          plain.box(f, cx, floor, -0.62, cw, 0.86, 0.5, rgb(pick(['#8a5c38', '#c9c4b6', '#5d7a86', '#a33a30'])), 'bd');
          sh.panel(f, cx - cw / 2 + 0.05, floor + 0.12, -0.365, cw - 0.1, 0.66, [uv[0] + 0.02, uv[1] + (uv[3] - uv[1]) * 0.3, uv[0] + 0.12, uv[1] + (uv[3] - uv[1]) * 0.62], WHITE);
        } else if (board.shop === 'tea' || board.shop === 'food') {
          stand.z = -1.85;
          for (let x = a + 1; x < b - 0.6; x += 1.9) {
            const p = at(f, x, -1.05);
            prop('teaTable', p, l.y + floor, r());
            for (const dx of [-0.62, 0.62]) prop('stool', at(f, x + dx, -1.05), l.y + floor, r(), pick(['#c8322a', '#2b62b0', '#2f8a52']));
          }
        }
        goods(board.shop, a, b);
        spill(a, b, 1);
        // the shutter's box, rolled up
        plain.box(f, (a + b) / 2, open - 0.24, -0.16, b - a, 0.24, 0.22, rgb('#8f9294'), 'bu');
      } else {
        sh.panel(f, a, 0.1, -0.06, b - a, open - 0.1, glassFor(board.shop));
        plain.panel(f, a, 0, -0.05, b - a, 0.12, [0, 0, 1, 0.1], rgb('#8d8778'));
        spill(a, b, 0.7);
        if (r() < 0.5) for (const x of [a + 0.35, b - 0.35]) prop('pot', at(f, x, 0.3), l.y + 0.15, r() * 6, pick(['#b05a36', '#e9e4d8', '#3f6f8c']), 1.3);
      }
      // a shop with glass doors has its keeper out on the step
      l.units.push({ board: l.boards[u], x: (a + b) / 2, w: b - a, open: isOpen, keeper: isOpen ? { ...stand, y: 0.24 } : { x: a + 0.95, z: 0.5, y: 0.15 } });
      // the board: on a tin box that stands off the wall
      const bh = Math.min(1.02, (uw - 0.3) / 4.67), sw = bh * 4.67;
      const sx = (x0 + x1) / 2, sy = open + 0.06;
      if (sw < uw - 0.9) plain.box(f, sx, sy, 0.05, uw - 0.12, bh, 0.1, rgb(pick(['#8a1d1a', '#1d3f86', '#e3ddcb', '#0f5b3f', '#c9a13a', '#4c4f52'])), 'bd');
      plain.box(f, sx, sy, 0.1, sw, bh, 0.18, rgb('#6c7073'), 'b');
      get('sign').panel(f, sx - sw / 2 + 0.02, sy + 0.02, 0.196, sw - 0.04, bh - 0.04, signUv(l.boards[u]));
      // awning
      if (r() < 0.78) awning(x0 + 0.1, x1 - 0.1, 2.8, 1.35 + r() * 0.5);
    }
  }

  /** After dark the shop's light falls across the pavement and out onto the street. */
  function spill(a: number, b: number, k: number) {
    const sh = get('spill');
    const c: Rgb = [k, k * 0.78, k * 0.52];
    const x0 = a - 1.6, x1 = b + 1.6;
    sh.quad(f, [x0, 0.165, 3.18], [x1, 0.165, 3.18], [x1, 0.165, 0], [x0, 0.165, 0], [0, 0.54, 1, 1], c);
    sh.quad(f, [x0, 0.085, 6.9], [x1, 0.085, 6.9], [x1, 0.085, 3.2], [x0, 0.085, 3.2], [0, 0, 1, 0.54], c);
  }

  function slab(sh: Sheet, xa: number, xb: number, ya: number, za: number, yb: number, zb: number, color: Rgb, per: number) {
    const run = Math.hypot(ya - yb, za - zb);
    sh.quad(f, [xa, yb, zb], [xb, yb, zb], [xb, ya, za], [xa, ya, za], [xa * per, 0, xb * per, run * per], color);
  }

  function awning(xa: number, xb: number, y: number, out: number) {
    const drop = 0.32 + r() * 0.2;
    if (r() < 0.5) {
      slab(iron, xa, xb, y, 0.05, y - drop, out, rgb(pick(['#b9bcbc', '#6f8fa8', '#8fa58a', '#b87a5a', '#a8a59c'])), 0.8);
    } else {
      const cloth = get('cloth');
      const [c1, c2] = pick([['#2f6aa8', '#e8e6dc'], ['#c4462f', '#efe6cf'], ['#2f7d55', '#e8e6dc'], ['#d9a23a', '#c4462f'], ['#5f86a8', '#5f86a8'], ['#8a3f34', '#8a3f34']]);
      const n = Math.max(3, Math.round((xb - xa) / 0.55));
      for (let i = 0; i < n; i++) {
        const a = xa + (xb - xa) * i / n, b = xa + (xb - xa) * (i + 1) / n;
        const c = rgb(i % 2 ? c1 : c2);
        slab(cloth, a, b, y, 0.05, y - drop, out, c, 0.4);
        cloth.panel(f, a, y - drop - 0.2, out, b - a, 0.2, [0, 0, 0.2, 0.1], c, shade(c, 0.8));
      }
    }
    for (const x of [xa + 0.06, xb - 0.06]) {
      plain.box(f, x, y - drop - 0.02, out / 2, 0.035, 0.035, out, rgb('#5a5d60'), 'fb');
      if (l.boards[0] >= 3 && r() < 0.25) plain.tube(f, x, 0.15, out - 0.05, 0.03, 0.03, y - drop - 0.15, rgb('#6d7174'), 5);
    }
  }

  /** What each trade puts out on the pavement, close against the shop. */
  function goods(shop: string, a: number, b: number) {
    const y = l.y + 0.15;
    const row = (n: number, make: (x: number, i: number) => void) => { for (let i = 0; i < n; i++) make(a + 0.35 + (b - a - 0.7) * (n > 1 ? i / (n - 1) : 0.5) + (r() - 0.5) * 0.1, i); };
    const put = (kind: PropKind, x: number, z: number, color = '#ffffff', turn = 0, scale = 1) => prop(kind, at(f, x, z), y, l.angle + turn, color, scale);
    const width = b - a;
    if (shop === 'grocery' || shop === 'bakery') {
      // leave a way in on one side
      const left = r() < 0.5, q0 = left ? a + 0.3 : a + width * 0.42, q1 = left ? b - width * 0.42 : b - 0.3;
      for (let x = q0 + 0.2; x < q1; x += 0.62) {
        const v = r();
        if (v < 0.4) { put('crate', x, 0.26, pick(['#d9a23a', '#3f7fb8', '#c43a2e', '#4c9a56'])); if (r() < 0.5) prop('crate', at(f, x, 0.26), y + 0.32, l.angle, pick(['#d9a23a', '#3f7fb8', '#c43a2e'])); }
        else if (v < 0.6) put('sack', x, 0.28, '#e8e2d0', r() * 0.6);
        else if (v < 0.8) put('basket', x, 0.3, pick(['#d9402c', '#e8b93a', '#6aa83c', '#8a4a2a', '#e8dcc0']));
        else { put('jug', x - 0.12, 0.2, '#8fc4e4'); put('jug', x + 0.17, 0.22, '#8fc4e4'); }
      }
      prop('hanging', at(f, (a + b) / 2 + (r() - 0.5) * 1.5, 0.35), l.y + 2.74, l.angle);
      if (width > 4) prop('hanging', at(f, a + 1, 0.35), l.y + 2.74, l.angle + Math.PI);
    } else if (shop === 'repair') {
      put('tyres', a + 0.35, 0.3); put('tyres', a + 0.95, 0.28, '#ffffff', 1); put('gas', b - 0.35, 0.25, '#7a7d80');
    } else if (shop === 'hardware') {
      row(3, (x, i) => (i === 1 ? undefined : put(i ? 'gas' : 'sack', x, 0.26, i ? '#c8322a' : '#cfd4d6')));
      put('sack', a + 0.8, 0.26, '#cfd4d6', 0.4);
    } else if (shop === 'clothing' || shop === 'fabric' || shop === 'monk') {
      put('rack', a + 0.95, 0.3); if (width > 5) put('rack', b - 0.95, 0.3, '#ffffff', Math.PI);
    } else if (shop === 'food' || shop === 'tea') {
      put('gas', a + 0.25, 0.22, pick(['#2b62b0', '#c8322a'])); put('jug', b - 0.25, 0.2, '#8fc4e4'); put('jug', b - 0.56, 0.2, '#8fc4e4');
    } else if (r() < 0.6) put('pot', r() < 0.5 ? a + 0.3 : b - 0.3, 0.28, pick(['#b05a36', '#e9e4d8', '#3f6f8c']), 0, 1.2);
  }

  // -------------------------------------------------------------------
  function storey(s: number) {
    const y = base(s);
    const inner = INNER[style];
    // each floor is its owner's own: some have balconies, some have caged them in
    const u = r();
    const balcony = l.front ? (style === 'glass' ? 0 : style === 'tile' ? (u < 0.4 ? 1 : 0) : u < 0.72 ? 1 : 0) : u < 0.3 ? 1 : 0;
    const paint = s > 1 && r() < 0.18 ? rgb(pick(['#e6b9a0', '#a9cfc0', '#ecdcae', '#bcd4e2'])) : tone;
    const variant = any();
    for (let i = 0; i < bays; i++) {
      const kind: WallKind = inner ?? (style === 'raw' ? (r() < 0.5 ? 'side' : 'sliding') : balcony && i % 2 === s % 2 ? 'door' : 'sliding');
      // one window pattern along a floor, with the odd replacement
      const v = kind === 'side' ? Math.floor(r() * 3) : r() < 0.75 ? variant : any();
      wall.panel(f, -hw + bw * i, y, 0, bw, STOREY, wallUv(kind, v), kind === 'glass' ? WHITE : paint);
    }
    // the slab edge
    if (!timber) plain.box(f, 0, y - 0.12, 0.05, w + 0.06, 0.24, 0.12, style === 'glass' ? rgb('#d6dada') : shade(paint, 0.92), 'b');
    if (style === 'colonial' || style === 'tile') for (let i = 0; i <= bays; i++) plain.box(f, Math.min(hw - 0.13, Math.max(-hw + 0.13, -hw + bw * i)), y, 0.05, 0.24, STOREY, 0.12, shade(paint, 1.02), 'bdu');
    if (balcony) {
      const out = 0.95, half = hw - 0.05, metal = pick(['#26282a', '#eceae2', '#2f5f8a', '#2f6b4f', '#7a3a26']);
      const pattern = style === 'colonial' ? (r() < 0.6 ? 2 : 1) : Math.floor(r() * 2);
      const cage = style === 'modern' && r() < 0.24;
      const high = cage ? 2.75 : 0.95;
      const p = cage ? 3 : pattern;
      const c = p === 2 ? shade(paint, 1.03) : rgb(metal);
      if (timber) plain.box(f, 0, y - 0.1, out / 2, half * 2, 0.1, out, rgb('#6b4c30'), 'b');
      else plain.box(f, 0, y - 0.14, out / 2, half * 2, 0.16, out, shade(paint, 0.9), 'b', 0.4, shade(paint, 0.7));
      rail.panel(f, -half, y, out - 0.04, half * 2, high, railUv(p, half * 2), c);
      rail.quad(f, [half, y, out - 0.04], [half, y, 0], [half, y + high, 0], [half, y + high, out - 0.04], railUv(p, out), c);
      rail.quad(f, [-half, y, 0], [-half, y, out - 0.04], [-half, y + high, out - 0.04], [-half, y + high, 0], railUv(p, out), c);
      if (timber) for (const x of [-half + 0.06, half - 0.06]) plain.box(f, x, y, out - 0.08, 0.1, STOREY, 0.1, rgb('#6b4c30'), 'du');
      // washing on a line
      if (r() < 0.5) {
        const cloth = get('cloth');
        const x0 = -half + 0.3 + r() * half, n = 3 + Math.floor(r() * 5);
        for (let i = 0; i < n; i++) {
          const x = x0 + i * 0.46;
          if (x > half - 0.4) break;
          const hh = 0.55 + r() * 0.5, cc = rgb(pick(CLOTHES));
          cloth.panel(f, x, y + 2.05 - hh, 0.72, 0.36 + r() * 0.08, hh, [0, 0, 0.16, 0.3], cc, shade(cc, 0.86));
        }
        plain.box(f, 0, y + 2.05, 0.72, half * 2, 0.015, 0.015, rgb('#4a4a48'), 'd');
      }
      if (r() < 0.4) for (let i = 0; i < 2 + r() * 3; i++) prop('pot', at(f, -half + 0.3 + r() * (half * 2 - 0.6), 0.72), l.y + y + 0.02, r() * 6, pick(['#b05a36', '#e9e4d8', '#3f6f8c', '#8a8f8a']), 0.8 + r() * 0.4);
      // a tin or canvas blind tacked over it
      if (r() < 0.3) slab(iron, -half, half, y + 2.95, 0.02, y + 2.5, 1.35, rgb(pick(['#a9adad', '#b87a5a', '#7f9ab0', '#8fa58a'])), 0.8);
    } else if (!timber && style !== 'glass') {
      plain.box(f, 0, y + 2.52, 0.24, w - 0.3, 0.08, 0.48, shade(paint, 0.94), 'b', 0.4, shade(paint, 0.7));
    }
    // air conditioners, each with its own bracket and drip
    if (l.front && !timber) for (let i = 0; i < bays; i++) if (r() < 0.24) {
      const x = -hw + bw * (i + 0.5) + (r() - 0.5) * 0.8, yy = y + (balcony ? 2.1 : 0.12), z = 0.2;
      plain.box(f, x, yy, z, 0.8, 0.55, 0.3, rgb('#d9d7cc'), 'b');
      plain.panel(f, x - 0.32, yy + 0.08, z + 0.156, 0.4, 0.4, [0, 0, 0.1, 0.1], rgb('#3a3d3f'));
    }
  }

  // -------------------------------------------------------------------
  function roof() {
    if (timber || (!l.front && k < 3 && r() < 0.6)) {
      // corrugated iron, ridge along the street, eaves well out
      const rise = 1.1 + d * 0.12, e = 0.7, side = 0.35, ridge = -d / 2;
      const c = rgb(pick(['#b8bbbb', '#a86a48', '#8f9a9c', '#c08a66', '#7f8f86', '#9c4a38']));
      const low = H - rise * e / (d / 2);
      slab(iron, -hw - side, hw + side, H + rise, ridge, low, e, c, 0.8);
      iron.quad(f, [hw + side, low, -d - e], [-hw - side, low, -d - e], [-hw - side, H + rise, ridge], [hw + side, H + rise, ridge], [0, 0, (w + side * 2) * 0.8, d * 0.45], c);
      const g = wallUv(timber ? 'timber' : 'blank', 3);
      wall.quad(f, [hw, H, 0], [hw, H, -d], [hw, H + rise, ridge], [hw, H + rise, ridge], g, tone);
      wall.quad(f, [-hw, H, -d], [-hw, H, 0], [-hw, H + rise, ridge], [-hw, H + rise, ridge], g, tone);
      plain.box(f, 0, H + rise - 0.03, ridge, w + side * 2, 0.08, 0.3, shade(c, 0.8), 'd');
      return;
    }
    const ph = style === 'colonial' ? 1.1 : 0.85;
    const c = shade(tone, 0.96);
    plain.quad(f, [-hw, H + 0.02, 0], [hw, H + 0.02, 0], [hw, H + 0.02, -d], [-hw, H + 0.02, -d], [0, 0, w * 0.3, d * 0.3], rgb('#837d70'));
    plain.box(f, 0, H, -0.02, w + 0.1, ph, 0.18, style === 'glass' ? rgb('#d6dada') : c, 'd', 0.4, shade(c, 0.85));
    plain.box(f, 0, H, -d + 0.08, w, 0.7, 0.16, c, 'd');
    for (const x of [-hw + 0.08, hw - 0.08]) plain.box(f, x, H, -d / 2, 0.16, 0.7, d, c, 'd');
    if (style === 'colonial') {
      // cornice, a stepped gable and urns
      plain.box(f, 0, H - 0.1, 0.12, w + 0.3, 0.2, 0.3, shade(tone, 1.04), 'b');
      plain.box(f, 0, H + ph, -0.02, w * 0.5, 0.45, 0.18, c, 'd');
      plain.box(f, 0, H + ph + 0.45, -0.02, w * 0.28, 0.35, 0.18, c, 'd');
      plain.box(f, 0, H + ph - 0.02, 0.05, w + 0.2, 0.1, 0.32, shade(tone, 1.04), 'b');
      for (const x of [-hw + 0.2, hw - 0.2]) plain.tube(f, x, H + ph, 0, 0.09, 0.17, 0.4, c, 7, true);
    }
    l.flat = true;
    clutter(c);
  }

  /** Sheds, tanks and washing on a flat roof. */
  function clutter(c: Rgb) {
    const free = d - 1.5;
    // on a roof that people use, the same is built out of sight, so that the rest of the town stays as it was
    const away = l.bare ? new Sheets<SheetKind>() : null;
    const got = (k: SheetKind) => (away ? away.get(k, l.x, l.z) : get(k));
    const plain = got('plain'), iron = got('iron'), put: Prop = away ? () => {} : prop;
    // the stair head
    if (k > 2 && r() < 0.7) {
      const x = (r() < 0.5 ? -1 : 1) * (hw - 1.5);
      plain.box(f, x, H, -d + 1.7, 2.4, 2.3, 2.6, c, 'd', 0.4, shade(c, 0.8));
      slab(iron, x - 1.4, x + 1.4, H + 2.6, -d + 0.2, H + 2.3, -d + 3.3, rgb(pick(['#b8bbbb', '#a86a48', '#8f9a9c'])), 0.8);
    }
    // an iron-roofed room or shade put up later
    if (r() < 0.32) {
      const z0 = -1 - r() * free * 0.2, z1 = z0 - free * 0.45;
      const cc = rgb(pick(['#b8bbbb', '#a86a48', '#7f9ab0', '#8fa58a', '#c08a66']));
      for (const x of [-hw + 0.3, hw - 0.3]) for (const z of [z0, z1]) plain.box(f, x, H, z, 0.1, 2.2, 0.1, rgb('#6f7376'), 'd');
      slab(iron, -hw + 0.1, hw - 0.1, H + 2.5, z1 - 0.2, H + 2.15, z0 + 0.3, cc, 0.8);
      if (r() < 0.5) { const cloth = got('cloth'); for (let i = 0; i < 5; i++) { const x = -hw + 0.6 + i * 0.6; if (x < hw - 0.6) { const q = rgb(pick(CLOTHES)); cloth.panel(f, x, H + 1, z0, 0.44, 0.9, [0, 0, 0.2, 0.4], q, shade(q, 0.85)); } } }
    }
    if (r() < 0.8) put('tank', at(f, (r() - 0.5) * (w - 2), -d * (0.35 + r() * 0.3)), l.y + H + 0.02, r() * 3, pick(['#2f62a8', '#22252a', '#2f7a52', '#c9ccce', '#2f62a8']), 0.85 + r() * 0.35);
    if (r() < 0.4) put('dish', at(f, (r() - 0.5) * (w - 1.2), -1), l.y + H, r() * 0.8 + 2, pick(['#e8e8e4', '#d8403a', '#e8e8e4']));
    // columns left sticking up for the storey they mean to add
    if (style === 'raw' || (k < 5 && r() < 0.25)) for (const x of [-hw + 0.2, hw - 0.2]) for (const z of [-0.2, -d / 2, -d + 0.2]) {
      plain.box(f, x, H, z, 0.26, 1.2, 0.26, rgb('#a59f92'), 'd');
      for (const q of [-0.08, 0.08]) plain.tube(f, x + q, H + 1.2, z + q, 0.012, 0.012, 0.8, rgb('#7a4a30'), 3);
    }
  }
}
