import { SHAPES, type Home } from '../open/homefield';
import { PADDY, PAGODA, THAZIN_HOMES, THAZIN_LANES } from '../open/thazin';
import { EAST_BLOCKS, MARKETS, PONDS, TOWN_CLOCK, TOWN_PAGODA, YANKIN, YANKIN_STAIR, YANKIN_SUMMIT } from '../mandalay/east';
import { EAST_TOWERS } from '../open/towers';
import { AVENUE, HILL, LAKE, NEW_ROADS, STAIR, SUMMIT, TEMPLES, UBEIN } from '../mandalay/places';
import { HALFWAY, SUNSET, SUNSET_AT } from '../mandalay/riverside';
import { ROADS } from './roadnames';
import { BRIDGE, BUS_ROUTE, CART_TO_BUS, CART_TO_GHAT, F, FARM_RECT, MOUNTAINS, PADDIES, RIVER, SPOT, STREETS, VILLAGE_LANE, VILLAGES, type P2 } from './layout';

// The drawn map (like the reference sketch): village left, the wide river,
// Mandalay right, the South Bridge far below. Used for the route choice and
// the corner map.

/** The big map: everything, from the hills behind Thazin to Yankin Hill. */
const WHOLE = { x0: -900, x1: 1890, z0: -880, z1: 720 };
/** The canvas that shows it without stretching it. */
export const WHOLE_SIZE = { w: 1150, h: 660 };
const VIEW = { x0: -720, x1: 330, z0: -250, z1: 720 };
/** Width in metres the corner map's zoom is measured against. */
const ZOOM_BASE = 530;

export interface MapOptions {
  player?: P2 & { heading: number };
  highlight?: 'bus' | 'ferry' | null;
  marker?: P2 | null;
  /** The player's own parked vehicles. */
  garage?: P2[];
  /** Small dots: people with something to ask. */
  dots?: (P2 & { color: string })[];
  /** Corner map: centre on the player and zoom in. */
  zoom?: number;
  /** The guide line for a drive, and the name of where it ends. `sure` once it has been agreed on. */
  route?: { line: P2[]; name: [string, string]; sure: boolean } | null;
  /** The whole land instead of the trip's half of it. */
  whole?: boolean;
}

export function drawMap(canvas: HTMLCanvasElement, o: MapOptions = {}) {
  const c = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  let view = o.whole ? WHOLE : VIEW;
  if (o.zoom && o.player) {
    const half = ZOOM_BASE / 2 / o.zoom;
    view = { x0: o.player.x - half, x1: o.player.x + half, z0: o.player.z - half * H / W, z1: o.player.z + half * H / W };
  }
  if (o.whole && o.route?.sure && o.player) {
    // the big map closes in on the drive
    const xs = [o.player, ...o.route.line].map((q) => q.x);
    const zs = [o.player, ...o.route.line].map((q) => q.z);
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
    const half = Math.max(150, (Math.max(...xs) - Math.min(...xs)) * 0.62, (Math.max(...zs) - Math.min(...zs)) * 0.62);
    view = { x0: mid.x - half, x1: mid.x + half, z0: mid.z - half, z1: mid.z + half };
  }
  const sx = W / (view.x1 - view.x0);
  const sz = H / (view.z1 - view.z0);
  const X = (x: number) => (x - view.x0) * sx;
  const Z = (z: number) => (z - view.z0) * sz;
  const line = (pts: P2[], color: string, width: number, dash: number[] = []) => {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(X(p.x), Z(p.z)) : c.moveTo(X(p.x), Z(p.z))));
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke();
    c.setLineDash([]);
  };
  // land
  c.fillStyle = '#304626';
  c.fillRect(0, 0, W, H);
  // hills and mountains
  for (const [x, z, r, h] of MOUNTAINS) {
    const g = c.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * sx);
    g.addColorStop(0, h > 80 ? '#7d7563' : '#3a5230');
    g.addColorStop(0.35, '#3c552f');
    g.addColorStop(1, '#3a523000');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  // paddies
  c.fillStyle = '#4c5a3a';
  for (const [x, z, w, d] of PADDIES) c.fillRect(X(x - w / 2), Z(z - d / 2), w * sx, d * sz);
  // town and village grounds
  c.fillStyle = '#7b6a4c';
  c.fillRect(X(62), Z(-250), X(316) - X(62), Z(104) - Z(-250));
  for (const b of EAST_BLOCKS) c.fillRect(X(b.x0), Z(b.z0), (b.x1 - b.x0) * sx, (b.z1 - b.z0) * sz);
  c.fillStyle = '#5d5a40';
  c.fillRect(X(FARM_RECT.x0), Z(FARM_RECT.z0), (F(-30, 0).x - FARM_RECT.x0) * sx, (FARM_RECT.z1 - FARM_RECT.z0) * sz);
  c.fillStyle = '#4c5a3a';
  {
    const a = F(PADDY.x1, PADDY.z1);
    const b = F(6, PADDY.z0);
    c.fillRect(X(a.x), Z(a.z), (b.x - a.x) * sx, (b.z - a.z) * sz);
  }
  c.fillStyle = '#6e5e44';
  for (const v of VILLAGES) { c.beginPath(); c.arc(X(v.x), Z(v.z), (v.r + 8) * sx, 0, Math.PI * 2); c.fill(); }
  // palace
  const P = SPOT.palace;
  c.fillStyle = '#3f5f63';
  c.fillRect(X(P.x - P.outer), Z(P.z - P.outer), P.outer * 2 * sx, P.outer * 2 * sz);
  c.fillStyle = '#4c5a3a';
  c.fillRect(X(P.x - P.half), Z(P.z - P.half), P.half * 2 * sx, P.half * 2 * sz);
  c.strokeStyle = '#9c5338';
  c.lineWidth = 3;
  c.strokeRect(X(P.x - P.half), Z(P.z - P.half), P.half * 2 * sx, P.half * 2 * sz);
  c.fillStyle = '#d1a640';
  c.beginPath();
  c.arc(X(P.x), Z(P.z - 6), 6, 0, Math.PI * 2);
  c.fill();
  // Taungthaman Lake, Mandalay Hill and the temples at its foot
  c.fillStyle = '#3f5f63';
  c.beginPath();
  c.ellipse(X(LAKE.x), Z(LAKE.z), LAKE.rx * sx, LAKE.rz * sz, 0, 0, Math.PI * 2);
  c.fill();
  for (const p of PONDS) { c.beginPath(); c.ellipse(X(p.x), Z(p.z), p.rx * sx, p.rz * sz, 0, 0, Math.PI * 2); c.fill(); }
  for (const hill of [HILL, { x: YANKIN.x, z: YANKIN.z, rx: YANKIN.r, rz: YANKIN.r }]) {
    c.save();
    c.translate(X(hill.x), Z(hill.z));
    c.scale(hill.rx * sx, hill.rz * sz);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, '#9a8b62');
    g.addColorStop(0.5, '#5f7040');
    g.addColorStop(1, '#3a523000');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  for (const t of Object.values(TEMPLES)) {
    c.fillStyle = '#e9e6da';
    c.fillRect(X(t.x - t.hx), Z(t.z - t.hz), t.hx * 2 * sx, t.hz * 2 * sz);
    c.fillStyle = '#d1a640';
    c.beginPath();
    c.arc(X(t.x), Z(t.z), Math.max(2.5, 8 * sx), 0, Math.PI * 2);
    c.fill();
  }
  for (const r of NEW_ROADS) line(r.line, '#d8c48f', Math.max(1.5, r.w * sx * 0.7));
  line([AVENUE[0], { x: STAIR.x, z: STAIR.z1 }], '#e6d9b8', Math.max(1, 3 * sx), [5, 4]);
  line([{ x: YANKIN_STAIR.x0, z: YANKIN_STAIR.z }, { x: YANKIN_STAIR.x1, z: YANKIN_STAIR.z }], '#e6d9b8', Math.max(1, 3 * sx), [5, 4]);
  // markets, the big hotels and condominiums
  for (const m of MARKETS) { c.fillStyle = m.trim; c.fillRect(X(m.x - m.hx), Z(m.z - m.hz), m.hx * 2 * sx, m.hz * 2 * sz); }
  c.fillStyle = '#b9c6cc';
  for (const t of EAST_TOWERS) c.fillRect(X(t.x - t.w / 2), Z(t.z - t.d / 2), t.w * sx, t.d * sz);
  c.fillStyle = '#d1a640';
  for (const p of [TOWN_PAGODA, YANKIN_SUMMIT]) { c.beginPath(); c.arc(X(p.x), Z(p.z), Math.max(2.5, 6 * sx), 0, Math.PI * 2); c.fill(); }
  line(UBEIN, '#a8794e', Math.max(2, 2.4 * sx));
  // river
  c.fillStyle = '#3d5d55';
  c.fillRect(X(RIVER.cx - RIVER.half), 0, (RIVER.half * 2) * sx, H);
  c.fillStyle = '#c9b88d55';
  c.fillRect(X(RIVER.cx - RIVER.half - 6), 0, 6 * sx, H);
  c.fillRect(X(RIVER.cx + RIVER.half), 0, 6 * sx, H);
  c.fillStyle = '#e6d9b8';
  c.fillRect(X(SUNSET.x0), Z(SUNSET.z0), (SUNSET.x1 - SUNSET.x0) * sx, (SUNSET.z1 - SUNSET.z0) * sz);
  // streets and lanes
  for (const s of STREETS) line([s.a, s.b], '#d8c48f', Math.max(1.5, s.w * sx * 0.7));
  line([F(3, 46), F(0, 12), F(-3, 2), F(-1.5, -15), F(0, -34), F(-3, -46), F(-6, -66)], '#c2a27a', 2);
  line(VILLAGE_LANE, '#c2a27a', 2);
  for (const l of THAZIN_LANES) line(l.map((p) => F(p.x, p.z)), '#c2a27a', Math.max(1, 2.6 * sx));
  for (const v of VILLAGES) for (const l of v.lanes) line(l, '#c2a27a', Math.max(1, 2.6 * sx));
  // houses and pagodas
  const house = (h: Home, x: number, z: number, turn: number) => {
    const k = SHAPES[h.kind];
    const w = Math.max(2, k.w * sx);
    const d = Math.max(2, (k.d + k.porch) * sz);
    c.save();
    c.translate(X(x), Z(z));
    c.rotate(-turn);
    c.fillRect(-w / 2, -d / 2, w, d);
    c.restore();
  };
  c.fillStyle = '#c08a5a';
  for (const h of THAZIN_HOMES) { const p = F(h.x, h.z); house(h, p.x, p.z, h.r); }
  for (const v of VILLAGES) for (const h of v.homes) house(h, h.x, h.z, h.r);
  c.fillStyle = '#e8c04a';
  for (const p of [F(PAGODA.x, PAGODA.z), ...VILLAGES.map((v) => v.pagoda)]) { c.beginPath(); c.arc(X(p.x), Z(p.z), Math.max(2, 2.6 * sx), 0, Math.PI * 2); c.fill(); }
  line(CART_TO_BUS, '#c2a27a', 2);
  line(CART_TO_GHAT, '#c2a27a', 2);
  // bus route
  line(BUS_ROUTE.slice(1), o.highlight === 'bus' ? '#ffd23f' : '#d8c15f', o.highlight === 'bus' ? 5 : 3);
  // bridge
  c.fillStyle = '#d9dcd9';
  c.fillRect(X(BRIDGE.x0), Z(BRIDGE.z) - 4, (BRIDGE.x1 - BRIDGE.x0) * sx, 8);
  // ferry
  line([{ x: SPOT.villageJetty.x1, z: 0 }, { x: SPOT.cityJetty.x0, z: 0 }], o.highlight === 'ferry' ? '#7ff0ff' : '#9fe0ea', o.highlight === 'ferry' ? 4 : 2.5, [8, 6]);
  if (o.route) {
    const { line: way, sure } = o.route;
    const k = o.zoom ? 1.7 : 1; // the corner map is shown at less than half size
    if (sure) { line(way, '#0b2540', 11 * k); line(way, '#35b6ff', 7 * k); } else line(way, '#ff9a4a', 5 * k, [10 * k, 9 * k]);
  }
  // places
  const dot = (p: P2, color: string, label: string, sub: string, align: CanvasTextAlign = 'left', dy = 0) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(X(p.x), Z(p.z), 5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#1b1b1b';
    c.lineWidth = 1.5;
    c.stroke();
    if (o.zoom && o.zoom > 1.6) return;
    c.textAlign = align;
    const tx = X(p.x) + (align === 'left' ? 9 : align === 'right' ? -9 : 0);
    c.font = "600 13px 'Alegreya Sans', 'Noto Sans Myanmar', 'Myanmar Sangam MN', sans-serif";
    c.lineWidth = 3;
    c.strokeStyle = '#1b2219cc';
    c.strokeText(label, tx, Z(p.z) + 4 + dy);
    c.fillStyle = '#fff6dc';
    c.fillText(label, tx, Z(p.z) + 4 + dy);
    c.font = "11px 'Alegreya Sans', 'Noto Sans Myanmar', 'Myanmar Sangam MN', sans-serif";
    c.strokeText(sub, tx, Z(p.z) + 17 + dy);
    c.fillStyle = '#e8e0c8';
    c.fillText(sub, tx, Z(p.z) + 17 + dy);
  };
  dot(SPOT.mill, '#ffd27a', 'ဆန်စက်', 'Rice Mill', 'right');
  dot(SPOT.busStop, '#4a8cff', 'ရွာကားဂိတ်', 'Village Bus Stop', 'right', 12);
  dot({ x: SPOT.villageJetty.x0, z: 0 }, '#7ff0ff', 'ကူးတို့ဆိပ်', 'Ghat', 'left', -16);
  dot({ x: 60, z: 0 }, '#7ff0ff', 'မြို့ကူးတို့ဆိပ်', 'Town Ghat', 'left', -16);
  dot(SPOT.brokerage, '#ff8a5a', 'ဆန်ပွဲရုံ', 'Rice Brokerage', 'left', 8);
  dot(SPOT.busStation, '#4a8cff', 'မြို့ကားဂိတ်', 'Bus Station', 'left');
  dot({ x: P.x, z: P.z + P.half }, '#d1a640', 'နန်းတော်', 'Palace', 'center', 16);
  dot(SUMMIT, '#d1a640', 'မန္တလေးတောင်', 'Mandalay Hill', 'center', -26);
  dot(UBEIN[4], '#c98a55', 'ဦးပိန်တံတား', 'U Bein Bridge', 'center', -30);
  dot(YANKIN_SUMMIT, '#d1a640', 'ရန်ကင်းတောင်တော်', 'Yankin Hill', 'center', -26);
  dot(TOWN_CLOCK, '#f4f1e6', 'ပုသိမ်ကြီး နာရီစင်', 'Pathein Gyi', 'center', 22);
  if (o.whole || o.zoom) {
    dot({ x: 700, z: YANKIN.z }, '#9fe0ea', 'ကန်လယ်လမ်း', 'Kan Lal Road', 'center', 44);
    dot(SUNSET_AT, '#ffb347', 'နေဝင်ချိန်ကြည့်စင်', 'Sunset Terrace', 'right', 0);
    dot(HALFWAY, '#c98a55', 'လမ်းလယ် လက်ဖက်ရည်ဆိုင်', 'Halfway Tea House', 'center', -26);
    dot({ x: 82, z: -174 }, '#ff8a5a', 'ဈေးချိုတော်', 'Markets', 'right', 0);
  }
  if (o.whole || o.zoom) dot({ x: TEMPLES.kuthodaw.x, z: TEMPLES.kuthodaw.z }, '#f4f1e6', 'ကုသိုလ်တော် · စန္ဒာမုနိ', 'Kuthodaw · Sandamuni', 'center', 16);
  dot({ x: RIVER.cx, z: BRIDGE.z }, '#d9dcd9', 'တောင်တံတား', 'South Bridge', 'center', 14);
  if (!o.zoom || o.zoom < 1.6) for (const v of VILLAGES) dot(v, '#e8d7a8', v.my, v.en, v.x < 0 ? 'right' : 'left');
  if (!o.zoom || o.zoom < 1.6) {
    c.textAlign = 'center';
    c.font = "700 16px 'Alegreya Sans', 'Noto Sans Myanmar', 'Myanmar Sangam MN', sans-serif";
    c.fillStyle = '#fff6dc';
    c.fillText('သဇင်ရွာ · Thazin Village', X(-280), Z(-130));
    c.fillText('မန္တလေး · Mandalay', X(o.whole ? 640 : 170), Z(o.whole ? 70 : -40));
    c.fillText('တောင်တန်း · Hills', X(-760), Z(300));
    c.font = "italic 15px 'Alegreya Sans', 'Noto Sans Myanmar', 'Myanmar Sangam MN', sans-serif";
    c.fillStyle = '#d6eef5';
    c.fillText('ဧရာဝတီ · Ayeyarwady', X(RIVER.cx), Z(o.whole ? 430 : -150));
  }
  // the names of the roads, close to: each beside the player, wherever along it that is
  if (sx > 0.6 && (o.zoom || o.whole)) {
    c.textAlign = 'center';
    // the corner map is shown at less than half size
    const size = o.zoom ? 25 : 14;
    c.lineWidth = size / 4;
    c.strokeStyle = '#1b2219cc';
    c.fillStyle = '#fff6dc';
    c.font = `600 ${size}px 'Alegreya Sans', 'Noto Sans Myanmar', 'Myanmar Sangam MN', sans-serif`;
    const put: { x: number; y: number; my: string }[] = [];
    const mid = { x: (view.x0 + view.x1) / 2, z: (view.z0 + view.z1) / 2 };
    // the corner map is round; the big one is square
    const reach = (view.x1 - view.x0) * 0.4;
    for (const r of ROADS) {
      let best = Infinity, at = { x: 0, z: 0, turn: 0 };
      for (let i = 1; i < r.line.length; i++) {
        const a = r.line[i - 1], b = r.line[i], L = Math.hypot(b.x - a.x, b.z - a.z);
        const n = Math.max(1, Math.round(L / 12));
        for (let k = 0; k <= n; k++) {
          const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n;
          const d = Math.abs(Math.hypot(x - mid.x, z - mid.z) - reach * 0.45);
          if (Math.hypot(x - mid.x, z - mid.z) < reach && d < best) {
            let turn = Math.atan2((b.z - a.z) * sz, (b.x - a.x) * sx);
            if (turn > Math.PI / 2 + 0.01) turn -= Math.PI; else if (turn <= -Math.PI / 2 + 0.01) turn += Math.PI;
            best = d;
            at = { x: X(x), z: Z(z), turn };
          }
        }
      }
      if (best === Infinity || put.some((q) => Math.hypot(q.x - at.x, q.y - at.z) < (q.my === r.my ? size * 10 : size * 2.2))) continue;
      put.push({ x: at.x, y: at.z, my: r.my });
      c.save();
      c.translate(at.x, at.z);
      c.rotate(at.turn);
      c.strokeText(r.my, 0, size / 3);
      c.fillText(r.my, 0, size / 3);
      c.restore();
    }
  }
  for (const d of o.dots ?? []) {
    c.fillStyle = d.color;
    c.strokeStyle = '#1b2219';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(X(d.x), Z(d.z), 5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  if (o.marker) {
    c.strokeStyle = '#ffd27a';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(X(o.marker.x), Z(o.marker.z), 9, 0, Math.PI * 2);
    c.stroke();
  }
  if (o.route?.sure) {
    // a pin where the drive ends; off the corner map's edge it waits on the rim
    const end = o.route.line[o.route.line.length - 1];
    let x = X(end.x);
    let y = Z(end.z);
    if (o.zoom) {
      const far = Math.hypot(x - W / 2, y - H / 2);
      const rim = Math.min(W, H) / 2 - 22;
      if (far > rim) { x = W / 2 + (x - W / 2) * rim / far; y = H / 2 + (y - H / 2) * rim / far; }
    }
    c.fillStyle = '#ff4fa0';
    c.strokeStyle = '#fff';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x, y, 11, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    if (!o.zoom) {
      c.textAlign = 'center';
      c.font = "700 16px 'Alegreya Sans', 'Noto Sans Myanmar', 'Myanmar Sangam MN', sans-serif";
      c.lineWidth = 4;
      c.strokeStyle = '#1b2219';
      c.strokeText(o.route.name[0], x, y - 18);
      c.fillStyle = '#fff';
      c.fillText(o.route.name[0], x, y - 18);
    }
  }
  for (const g of o.garage ?? []) {
    c.fillStyle = '#7fd0ff';
    c.strokeStyle = '#10202a';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(X(g.x) - 6, Z(g.z) - 6, 12, 12, 3);
    c.fill();
    c.stroke();
  }
  if (o.player) {
    const px = X(o.player.x);
    const pz = Z(o.player.z);
    c.save();
    c.translate(px, pz);
    c.rotate(-o.player.heading);
    c.fillStyle = '#ff4a3a';
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(6, 6);
    c.lineTo(0, 3);
    c.lineTo(-6, 6);
    c.closePath();
    c.fill();
    c.strokeStyle = '#fff';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }
}
