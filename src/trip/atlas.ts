import { TEMPLES, SUMMIT, UBEIN, LAKE } from '../mandalay/places';
import { MARKETS, TOWN_CLOCK, YANKIN_SUMMIT } from '../mandalay/east';
import { HALFWAY, SUNSET_AT } from '../mandalay/riverside';
import { SPOT, VILLAGES, type P2 } from './layout';
import { LOTS, STORES } from '../estate/lots';
import { myNum } from '../thazin/farm/logic';
import LENS from './atlas.json';
import './atlas.css';

// The big map (M): an old painted sheet on a table, with the land and what
// stands on it raised from the paper. The picture comes from tools/ui-art/map.py;
// atlas.json is the lens it was taken with, so that anything in the world can be
// pointed out on it. A click on a place shows the way there.

export interface Place extends P2 { /** How near counts as being there; 12 m if it is not said. */ r?: number; my: string; en: string; about?: [string, string]; }
export interface AtlasView {
  player: P2 & { heading: number };
  /** The next step of the story, if it has a place. */
  goal: Place | null;
  /** The place the player has asked the way to. */
  mark: Place | null;
  /** The way drawn already leads to the goal. */
  led: boolean;
  route: P2[] | null;
  dots: (P2 & { color: string })[];
  garage: P2[];
}
export interface AtlasHost { view(): AtlasView; /** Show the way there, or stop. */ guide(to: Place | null): void; close(): void; }

interface Spot extends Place { h?: number; /** Shown only when closer in. */ near?: true; about: [string, string]; }
const P = (at: P2, my: string, en: string, about: [string, string], more: Partial<Spot> = {}): Spot => ({ x: at.x, z: at.z, my, en, about, r: more.near ? 12 : 40, ...more });
const PLACES: Spot[] = [
  P({ x: -285, z: -60 }, 'သဇင်ရွာ', 'Thazin Village', ['ကိုယ့်ရွာ၊ လယ်ကွင်းတွေနဲ့ ဈေး', 'Home: the paddies, the market and the mill']),
  P(SPOT.mill, 'ဆန်စက်', 'Rice mill', ['ဦးထွန်းရဲ့ ဆန်စက်', 'U Tun’s mill'], { near: true }),
  P(SPOT.busStop, 'ရွာကားဂိတ်', 'Village bus stop', ['မြို့တက်တဲ့ ကားစီးရမယ့်နေရာ', 'Where the bus to town stops'], { near: true }),
  P({ x: SPOT.villageJetty.x0 - 4, z: 0 }, 'ကူးတို့ဆိပ်', 'Ferry landing', ['မြို့ဘက်ကမ်းကို လှေနဲ့ကူး', 'The boat across to town'], { near: true }),
  P({ x: SPOT.palace.x, z: SPOT.palace.z + SPOT.palace.outer + 12 }, 'မန္တလေးနန်းတော်', 'Mandalay Palace', ['ကျုံးရေပြင်နဲ့ နန်းမြို့ရိုး', 'The moat, the walls and the golden halls']),
  P(SUMMIT, 'မန္တလေးတောင်', 'Mandalay Hill', ['တောင်ထိပ်က မြို့တစ်မြို့လုံးကို မြင်ရတယ်', 'The whole city lies below'], { h: 190 }),
  P(TEMPLES.kyauktawgyi, 'ကျောက်တော်ကြီးဘုရား', 'Kyauktawgyi Pagoda', ['စကျင်ကျောက်ဆင်းတုတော်ကြီး', 'The great marble Buddha'], { near: true, h: 50 }),
  P(TEMPLES.kuthodaw, 'ကုသိုလ်တော်ဘုရား', 'Kuthodaw Pagoda', ['ကမ္ဘာ့အကြီးဆုံးစာအုပ်၊ ကျောက်စာတွေ', 'The largest book in the world, in stone'], { h: 90 }),
  P(UBEIN[0], 'ဦးပိန်တံတား', 'U Bein Bridge', ['တောင်သမန်အင်းပေါ်က ကျွန်းတံတား', 'The teak bridge over the lake'], { r: 12 }),
  P({ x: 82, z: -250 }, 'ဈေးချိုတော်', 'The markets', ['မြို့လယ်ဈေးကြီးတွေ', `${MARKETS.length} great markets in the middle of town`], { h: 20 }),
  P({ x: 205, z: -30 }, 'ကုန်သည်လမ်း', 'Merchant Street', ['ဆိုင်တွေ၊ လက်ဖက်ရည်ဆိုင်တွေ', 'Shops and tea shops'], { near: true }),
  P(SPOT.brokerage, 'ဆန်ပွဲရုံ', 'Rice brokerage', ['ဒေါ်မြင့်က ဆန်ဝယ်တယ်', 'Daw Myint buys rice here'], { near: true }),
  P(SPOT.busStation, 'မြို့ကားဂိတ်', 'Town bus station', ['ရွာပြန်ကားတွေ', 'Buses back to the villages'], { near: true }),
  P(SUNSET_AT, 'နေဝင်ချိန်ကြည့်စင်', 'Sunset Terrace', ['ဧရာဝတီနေဝင်ချိန်', 'The sun going down over the Ayeyarwady'], { near: true }),
  P(HALFWAY, 'လမ်းလယ် လက်ဖက်ရည်ဆိုင်', 'Halfway Tea House', ['ပုသိမ်ကြီးလမ်းပေါ်က နားစခန်း', 'A rest on the road to Pathein Gyi']),
  P(TOWN_CLOCK, 'ပုသိမ်ကြီး', 'Pathein Gyi', ['နာရီစင်ရှိတဲ့ မြို့လေး', 'The little town with the clock tower'], { h: 50 }),
  P(YANKIN_SUMMIT, 'ရန်ကင်းတောင်', 'Yankin Hill', ['ငါးလေးတွေနဲ့ ဘုရားရှိတဲ့တောင်', 'The hill with the pagoda of the fish'], { h: 110 }),
  ...LOTS.map((l) => P(l, l.name[0], l.name[1], l.about, { near: true, r: 18 })),
  // its pin stands tall, clear of the plot next door
  ...STORES.map((s) => P(s, s.name[0], s.name[1], ['ခြံနဲ့ အဆင်သင့်အိမ်တွေ ဝယ်ရန်', 'Land, and finished houses to put on it'], { h: 42 })),
  ...VILLAGES.map((v) => P(v, v.my, v.en, ['ကားလမ်းဘေးက ရွာ', 'A village on the bus road'])),
];

const M = LENS.m;
/** Where a point of the world lies on the picture, as shares of its width and height. */
export function onSheet(x: number, z: number, h = 0) {
  const f = (r: number[]) => r[0] * x + r[1] * h + r[2] * z + r[3];
  const w = f(M[2]);
  return { x: f(M[0]) / w, y: f(M[1]) / w };
}
/** "၁၂၀ မီတာ · 120 m" */
export function farText(d: number): [string, string] {
  if (d >= 1000) return [`${myNum((d / 1000).toFixed(1))} ကီလိုမီတာ`, `${(d / 1000).toFixed(1)} km`];
  const n = d < 100 ? Math.round(d / 5) * 5 : Math.round(d / 10) * 10;
  return [`${myNum(n)} မီတာ`, `${n} m`];
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const pair = (b: HTMLElement, my: string, en: string) => { b.replaceChildren(el('span', '', my), el('small', '', en)); return b; };

export class Atlas {
  private box = el('section', 'atlas');
  private stage = el('div', 'stage');
  private ink = el('canvas');
  private card = el('div', 'place-card');
  private goalPin = el('button', 'pin goal');
  private pins: { s: Spot; b: HTMLButtonElement }[] = [];
  private zoom = 1;
  private at = { x: 0.5, y: 0.5 };
  private picked: Place | null = null;
  private frame = 0;
  private aim: { zoom: number; x: number; y: number } | null = null;

  constructor(private host: AtlasHost) {
    this.box.hidden = true;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', 'မြေပုံ · Map');
    const close = pair(el('button', 'close'), 'ပိတ်', 'Close · M');
    close.addEventListener('click', () => { this.host.close(); close.blur(); });
    const hint = pair(el('p', 'hint'), 'နေရာတစ်ခုကို နှိပ်ပါ · ဘီးလှိမ့်ပြီး ချဲ့၊ ဆွဲပြီး ရွှေ့', 'Click a place · wheel to zoom, drag to move');
    for (const s of PLACES) {
      const b = pair(el('button', `pin${s.near ? ' near' : ''}`), s.my, s.en) as HTMLButtonElement;
      b.type = 'button';
      b.addEventListener('click', () => this.pick(s));
      this.pins.push({ s, b });
    }
    this.goalPin.type = 'button';
    this.goalPin.addEventListener('click', () => { const g = this.host.view().goal; if (g) this.pick(g); });
    this.card.hidden = true;
    this.box.append(this.stage, this.ink, ...this.pins.map((p) => p.b), this.goalPin, hint, this.card, close);
    document.body.append(this.box);
    this.listen();
  }

  get isOpen() { return !this.box.hidden; }

  open() {
    // the picture is fetched the first time it is wanted
    if (!this.stage.style.backgroundImage) this.stage.style.backgroundImage = 'url(/ui/map.webp)';
    this.zoom = 1;
    this.at = { x: 0.5, y: 0.5 };
    const v = this.host.view();
    // close in on a way that has been asked for, or on where the player is when the goal is near
    const pts = [v.player, ...v.route ?? (v.goal ? [v.goal] : [])].map((q) => onSheet(q.x, q.z));
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    const wide = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * 0.7, 0.12);
    const z = Math.min(2.4, 0.55 / wide);
    this.aim = z > 1.15 ? { zoom: z, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 } : null;
    this.pick(v.mark ?? (v.led ? v.goal : null));
    this.box.hidden = false;
    document.body.classList.add('atlas-open');
    cancelAnimationFrame(this.frame);
    const loop = (t: number) => { if (!this.isOpen) return; this.draw(t / 1000); this.frame = requestAnimationFrame(loop); };
    this.frame = requestAnimationFrame(loop);
  }

  close() {
    this.box.hidden = true;
    document.body.classList.remove('atlas-open');
    cancelAnimationFrame(this.frame);
  }

  private listen() {
    let drag: { x: number; y: number; id: number } | null = null;
    this.ink.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; this.ink.setPointerCapture(e.pointerId); this.aim = null; });
    this.ink.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const { w, h } = this.size();
      this.at.x -= (e.clientX - drag.x) / (w * this.zoom);
      this.at.y -= (e.clientY - drag.y) / (h * this.zoom);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    for (const k of ['pointerup', 'pointercancel'] as const) this.ink.addEventListener(k, () => { drag = null; });
    this.box.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.aim = null;
      const to = Math.min(3.6, Math.max(1, this.zoom * Math.exp(-e.deltaY * 0.0012)));
      // what is under the pointer stays there
      const { w, h } = this.size();
      const dx = (e.clientX - innerWidth / 2) / w, dy = (e.clientY - innerHeight / 2) / h;
      this.at.x += dx * (1 / this.zoom - 1 / to);
      this.at.y += dy * (1 / this.zoom - 1 / to);
      this.zoom = to;
    }, { passive: false });
  }

  private size() {
    const w = Math.max(innerWidth, innerHeight * 1.25);
    return { w, h: w / LENS.aspect };
  }

  private pick(s: Place | null) {
    this.picked = s;
    this.card.hidden = !s;
    if (!s) return;
    const v = this.host.view();
    const on = !!v.mark && v.mark.x === s.x && v.mark.z === s.z;
    const [my, en] = farText(Math.hypot(s.x - v.player.x, s.z - v.player.z));
    const go = pair(el('button', on ? '' : 'go'), on ? 'လမ်းပြတာ ရပ်' : 'လမ်းပြပါ', on ? 'Stop showing the way' : 'Show me the way');
    go.addEventListener('click', () => { this.host.guide(on ? null : s); this.pick(s); go.blur(); });
    const led = v.led && v.goal?.x === s.x && v.goal.z === s.z;
    const about = s.about;
    this.card.replaceChildren(pair(el('h3'), s.my, s.en), ...(about ? [pair(el('p'), about[0], about[1])] : []), pair(el('p', 'far'), `ဒီကနေ ${my}`, `${en} from here`), led ? pair(el('p'), 'ရွှေရောင်လမ်းအတိုင်း သွားပါ', 'Follow the gold line') : go);
  }

  private draw(t: number) {
    const { w, h } = this.size();
    if (this.aim) {
      const k = 0.09, a = this.aim;
      this.zoom += (a.zoom - this.zoom) * k; this.at.x += (a.x - this.at.x) * k; this.at.y += (a.y - this.at.y) * k;
      if (Math.abs(a.zoom - this.zoom) < 0.004) this.aim = null;
    }
    // never past the edge of the table
    const half = { x: innerWidth / 2 / (w * this.zoom), y: innerHeight / 2 / (h * this.zoom) };
    const keep = (v: number, m: number) => (m >= 0.5 ? 0.5 : Math.min(1 - m, Math.max(m, v)));
    this.at.x = keep(this.at.x, half.x); this.at.y = keep(this.at.y, half.y);
    const left = innerWidth / 2 - this.at.x * w * this.zoom, top = innerHeight / 2 - this.at.y * h * this.zoom;
    Object.assign(this.stage.style, { width: `${w}px`, height: `${h}px`, transform: `translate(${left}px, ${top}px) scale(${this.zoom})` });
    const to = (q: P2, up = 0) => { const s = onSheet(q.x, q.z, up); return { x: left + s.x * w * this.zoom, y: top + s.y * h * this.zoom }; };

    const v = this.host.view();
    this.box.classList.toggle('closer', this.zoom > 1.55);
    for (const { s, b } of this.pins) {
      const q = to(s, s.h);
      b.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
      b.classList.toggle('on', this.picked === s);
    }
    this.goalPin.hidden = !v.goal;
    if (v.goal) {
      const q = to(v.goal);
      this.goalPin.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
      if (this.goalPin.dataset.t !== v.goal.my) { this.goalPin.dataset.t = v.goal.my; pair(this.goalPin, v.goal.my, v.goal.en); }
    }

    const d = Math.min(2, devicePixelRatio);
    if (this.ink.width !== Math.round(innerWidth * d) || this.ink.height !== Math.round(innerHeight * d)) { this.ink.width = Math.round(innerWidth * d); this.ink.height = Math.round(innerHeight * d); }
    const c = this.ink.getContext('2d')!;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, innerWidth, innerHeight);
    c.lineCap = c.lineJoin = 'round';
    const k = Math.sqrt(this.zoom);
    if (v.route) {
      const pts = v.route.map((q) => to(q));
      const run = (color: string, width: number, dash: number[] = [], off = 0) => { c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.strokeStyle = color; c.lineWidth = width * k; c.setLineDash(dash); c.lineDashOffset = off; c.stroke(); c.setLineDash([]); };
      c.shadowColor = '#ffb020'; c.shadowBlur = 14 * k;
      run('#7a1a10', 7);
      c.shadowBlur = 0;
      run('#ffcf4a', 4);
      run('#fffbe6', 2, [6 * k, 16 * k], -t * 34 * k);
      const e = pts[pts.length - 1], r = (9 + Math.sin(t * 4) * 2) * k;
      c.beginPath(); c.arc(e.x, e.y, r, 0, Math.PI * 2); c.strokeStyle = '#ffcf4a'; c.lineWidth = 3 * k; c.stroke();
    }
    for (const q of v.dots) { const s = to(q); c.beginPath(); c.arc(s.x, s.y, 4.5 * k, 0, Math.PI * 2); c.fillStyle = q.color; c.fill(); c.strokeStyle = '#3a1a0c'; c.lineWidth = 1.5; c.stroke(); }
    for (const q of v.garage) { const s = to(q); c.beginPath(); c.roundRect(s.x - 5 * k, s.y - 5 * k, 10 * k, 10 * k, 3); c.fillStyle = '#7fd0ff'; c.fill(); c.strokeStyle = '#10202a'; c.lineWidth = 1.5; c.stroke(); }
    // the player: a red arrowhead with a ring that spreads from it
    const s = to(v.player), ahead = to({ x: v.player.x - Math.sin(v.player.heading) * 10, z: v.player.z - Math.cos(v.player.heading) * 10 });
    const ring = (t * 0.7) % 1;
    c.beginPath(); c.arc(s.x, s.y, (8 + ring * 22) * k, 0, Math.PI * 2); c.strokeStyle = `rgba(255, 70, 40, ${(1 - ring) * 0.8})`; c.lineWidth = 2.5 * k; c.stroke();
    c.save();
    c.translate(s.x, s.y); c.rotate(Math.atan2(ahead.x - s.x, s.y - ahead.y)); c.scale(k * 1.25, k * 1.25);
    c.shadowColor = '#000a'; c.shadowBlur = 6; c.shadowOffsetY = 2;
    c.beginPath(); c.moveTo(0, -11); c.lineTo(8, 8); c.lineTo(0, 4); c.lineTo(-8, 8); c.closePath(); c.fillStyle = '#e02a1c'; c.fill();
    c.shadowColor = 'transparent'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
    c.restore();
  }
}
