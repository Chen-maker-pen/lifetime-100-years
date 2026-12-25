import { PADDY, PAGODA, THAZIN_HOMES } from '../open/thazin';
import { SHAPES } from '../open/homefield';
import { BOUNDS, bundX, FENCE, GATE, HOUSE, LANES, PATH_HALF, STAIRS } from './terrain';
import type { Spot } from './world';
import { HUT, LOT, MARKET, MILL, PLOT, RIVER, riverCenter } from './farm/layout';

const PX = 4; // minimap pixels per metre in the prebaked map

function bakeMap() {
  const width = (BOUNDS.x1 - BOUNDS.x0 + 40) * PX;
  const depth = (BOUNDS.z1 - BOUNDS.z0 + 40) * PX;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = depth;
  const c = canvas.getContext('2d')!;
  const ox = BOUNDS.x0 - 20;
  const oz = BOUNDS.z0 - 20;
  const X = (x: number) => (x - ox) * PX;
  const Z = (z: number) => (z - oz) * PX;
  c.fillStyle = '#304626';
  c.fillRect(0, 0, width, depth);
  // paddies
  c.fillStyle = '#3d5d55';
  c.beginPath();
  c.moveTo(X(bundX(PADDY.z0) + 0.5), Z(PADDY.z0));
  for (let z = PADDY.z0; z <= PADDY.z1; z += 1) c.lineTo(X(bundX(z) + 0.5), Z(z));
  c.lineTo(X(PADDY.x1), Z(PADDY.z1));
  c.lineTo(X(PADDY.x1), Z(PADDY.z0));
  c.fill();
  c.strokeStyle = '#8d7d58';
  c.lineWidth = 0.9 * PX;
  c.beginPath();
  for (let z = PADDY.z0; z <= PADDY.z1; z += 1) c.lineTo(X(bundX(z)), Z(z));
  c.stroke();
  c.lineWidth = 0.5 * PX;
  for (let z = -60; z < PADDY.z1; z += 16) {
    c.beginPath();
    c.moveTo(X(bundX(z)), Z(z));
    c.lineTo(X(PADDY.x1), Z(z));
    c.stroke();
  }
  // river
  c.fillStyle = '#3f5f63';
  c.beginPath();
  for (let z = oz; z <= oz + depth / PX; z += 1) c.lineTo(X(riverCenter(z) + RIVER.half + 0.8), Z(z));
  for (let z = oz + depth / PX; z >= oz; z -= 1) c.lineTo(X(riverCenter(z) + RIVER.half - RIVER.width), Z(z));
  c.fill();
  // tutorial plot, field hut, mill, market and house lot
  c.fillStyle = '#4c5a3a';
  c.fillRect(X(PLOT.x0), Z(PLOT.z0), (PLOT.x1 - PLOT.x0) * PX, (PLOT.z1 - PLOT.z0) * PX);
  c.strokeStyle = '#8d7d58';
  c.lineWidth = 0.5 * PX;
  c.strokeRect(X(PLOT.x0), Z(PLOT.z0), (PLOT.x1 - PLOT.x0) * PX, (PLOT.z1 - PLOT.z0) * PX);
  c.fillStyle = '#7b6a4c';
  for (const r of [HUT, MILL, MARKET, LOT]) c.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * PX, (r.z1 - r.z0) * PX);
  // path
  c.strokeStyle = '#c2a27a';
  c.lineWidth = PATH_HALF * 2 * PX;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const lane of LANES) {
    c.beginPath();
    lane.forEach((p, i) => (i ? c.lineTo(X(p.x), Z(p.y)) : c.moveTo(X(p.x), Z(p.y))));
    c.stroke();
  }
  // the houses of the new quarters and their pagoda
  c.fillStyle = '#7b5a3c';
  for (const h of THAZIN_HOMES) {
    const k = SHAPES[h.kind];
    c.save();
    c.translate(X(h.x), Z(h.z));
    c.rotate(-h.r);
    c.fillRect(-k.w / 2 * PX, -k.d / 2 * PX, k.w * PX, (k.d + k.porch) * PX);
    c.restore();
  }
  c.fillStyle = '#d1a640';
  c.beginPath();
  c.arc(X(PAGODA.x), Z(PAGODA.z), 2.6 * PX, 0, Math.PI * 2);
  c.fill();
  // house and stairs
  c.fillStyle = '#7b5a3c';
  c.fillRect(X(HOUSE.x0 - 0.9), Z(HOUSE.z0 - 0.9), (HOUSE.x1 - HOUSE.x0 + 1.8) * PX, (HOUSE.z1 - HOUSE.z0 + 1.8) * PX);
  c.fillStyle = '#a07a50';
  c.fillRect(X(STAIRS.xTop), Z(STAIRS.z0), (STAIRS.xFoot - STAIRS.xTop) * PX, (STAIRS.z1 - STAIRS.z0) * PX);
  // fence
  c.strokeStyle = '#d8c48f';
  c.lineWidth = 0.25 * PX;
  c.beginPath();
  c.moveTo(X(FENCE.westX), Z(FENCE.z1));
  c.lineTo(X(FENCE.x), Z(FENCE.z1));
  c.lineTo(X(FENCE.x), Z(GATE.z1));
  c.moveTo(X(FENCE.x), Z(GATE.z0));
  c.lineTo(X(FENCE.x), Z(FENCE.z0));
  c.lineTo(X(FENCE.westX), Z(FENCE.z0));
  c.stroke();
  return { canvas, X, Z };
}

const TIMER_SECONDS = 180;

export class Hud {
  private dot = document.querySelector<HTMLElement>('#fp-dot')!;
  private aimReticle = document.querySelector<HTMLElement>('#aim-reticle')!;
  private minimap = document.querySelector<HTMLCanvasElement>('#minimap')!;
  private timer = document.querySelector<HTMLElement>('#timer');
  private score = document.querySelector<HTMLElement>('#score');
  private prompt = document.querySelector<HTMLElement>('#prompt')!;
  private stats = document.querySelector<HTMLElement>('#stats')!;
  private modeLabel = document.querySelector<HTMLElement>('#mode-label')!;
  private map = bakeMap();
  private context = this.minimap.getContext('2d')!;
  remaining = TIMER_SECONDS;
  found = 0;
  finished = false;
  /** Extra minimap dots, such as the next activity's place. */
  markers: { x: number; z: number; color: string; size?: number }[] = [];

  constructor(private spots: Spot[], private solo = true) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.minimap.width = this.minimap.height = 168 * ratio;
  }

  restart() {
    this.remaining = TIMER_SECONDS;
    this.found = 0;
    this.finished = false;
    for (const s of this.spots) {
      s.taken = false;
      s.group.visible = true;
    }
  }

  tick(dt: number) {
    if (this.finished) return;
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.remaining === 0 || this.found === this.spots.length) this.finished = true;
  }

  setMode(view: 'first' | 'third', aiming: boolean) {
    this.dot.hidden = view !== 'first' || aiming;
    this.aimReticle.hidden = !aiming;
    this.minimap.classList.toggle('hidden', aiming);
    this.modeLabel.textContent = aiming ? 'Aim' : view === 'first' ? 'First Person' : 'Third Person';
  }

  render(x: number, z: number, yaw: number) {
    if (this.solo && this.timer && this.score) {
      const minutes = Math.floor(this.remaining / 60);
      const seconds = Math.floor(this.remaining % 60);
      this.timer.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
      this.timer.classList.toggle('low', this.remaining < 30 && !this.finished);
      this.score.textContent = `${this.found} / ${this.spots.length}`;
    }
    if (this.minimap.classList.contains('hidden')) return;

    const c = this.context;
    const size = this.minimap.width;
    const radius = size / 2;
    const zoom = size / 168 * 0.62; // screen pixels per map pixel
    c.clearRect(0, 0, size, size);
    c.save();
    c.beginPath();
    c.arc(radius, radius, radius - 2, 0, Math.PI * 2);
    c.clip();
    c.translate(radius, radius);
    c.rotate(yaw);
    c.scale(zoom, zoom);
    c.drawImage(this.map.canvas, -this.map.X(x), -this.map.Z(z));
    for (const s of this.spots) {
      if (s.taken) continue;
      c.fillStyle = '#ffd27a';
      c.beginPath();
      c.arc(this.map.X(s.position.x) - this.map.X(x), this.map.Z(s.position.z) - this.map.Z(z), 5, 0, Math.PI * 2);
      c.fill();
    }
    for (const m of this.markers) {
      const mx = this.map.X(m.x) - this.map.X(x);
      const mz = this.map.Z(m.z) - this.map.Z(z);
      const far = Math.hypot(mx, mz);
      const limit = (radius - 10) / zoom;
      const k = far > limit ? limit / far : 1;
      c.fillStyle = m.color;
      c.strokeStyle = '#1a2018';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(mx * k, mz * k, (m.size ?? 7), 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    c.restore();
    // player arrow (always points up: the map turns instead)
    c.fillStyle = '#fff6df';
    c.beginPath();
    c.moveTo(radius, radius - 9 * size / 168);
    c.lineTo(radius + 6 * size / 168, radius + 7 * size / 168);
    c.lineTo(radius, radius + 3 * size / 168);
    c.lineTo(radius - 6 * size / 168, radius + 7 * size / 168);
    c.closePath();
    c.fill();
    // north marker on the rim
    const nx = radius + Math.sin(-yaw) * (radius - 12 * size / 168) * -1;
    const ny = radius - Math.cos(-yaw) * (radius - 12 * size / 168);
    c.fillStyle = '#e9d39a';
    c.font = `${Math.round(12 * size / 168)}px Georgia, serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('N', nx, ny);
  }

  setPrompt(text: string) {
    if (this.prompt.textContent !== text) this.prompt.textContent = text;
    this.prompt.hidden = !text;
  }

  setStats(text: string | null) {
    this.stats.hidden = text === null;
    if (text !== null) this.stats.textContent = text;
  }
}
