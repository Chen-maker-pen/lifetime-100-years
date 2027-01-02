import * as THREE from 'three';
import type { T2 } from '../living/missions';
import { MOODS } from '../mood/moods';
import { keyFor, mood as current, MOOD_IDS } from '../mood/slot';
import type { P2 } from '../trip/layout';
import { DRIVING, FIRST, KEYS, LESSONS, type StepId } from './words';
import './guide.css';

// The guide for someone's first five minutes: a card that teaches one key at a
// time and moves on when it sees it done, an arrow over the place to go, and a
// page with every key and where each game mood begins. It only watches the
// game; the world goes on as it would without it.

const KEY = 'lifetime.v1.guide';
/** Seconds of play the arrow stays for. */
const FIRST_MINUTES = 300;
/** Farther than this the arrow points straight there. */
const NEARBY = 90;
/** How near counts as being there. */
const THERE = 4;

/** Kept in the browser for all moods together: what was learned in one is known in the next. */
interface Record1 { step: number; left: number; }

export interface GuideHost {
  camera: THREE.Camera;
  /** Nothing has been played yet in this mood. */
  fresh: boolean;
  /** Start it whoever is playing (?guide), or never by itself (?dev). */
  force: boolean;
  never: boolean;
  ground(x: number, z: number): number;
  /** Corners to walk by, ending there; null when no way was found. */
  way(to: P2): P2[] | null;
  held(code: string): boolean;
  /** Before the page covers the screen. */
  onOpen(): void;
}

/** What the guide sees of the game each frame. */
export interface Seen {
  x: number; z: number; yaw: number;
  goal: { my: string; en: string; at?: P2 | null; /** Led to by name, however long the player has been playing. */ who?: T2 };
  /** A point of the road a little farther on, while the way to the goal goes by road. */
  ahead: P2 | null;
  mapOpen: boolean;
  journalOpen: boolean;
  /** Talking to someone, choosing from a menu, or at or on the way to a job. */
  engaged: boolean;
  /** The screen belongs to something else: a fight, a race, a ride, a page. */
  away: boolean;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const both = (cls: string, t: T2) => { const p = el('p', cls, t[0]); p.append(el('small', '', t[1])); return p; };
const button = (cls: string, t: T2, go: () => void) => {
  const b = el('button', cls, t[0]);
  b.type = 'button';
  b.append(el('small', '', t[1]));
  b.addEventListener('click', () => { b.blur(); go(); });
  return b;
};
const caps = (list: string[]) => { const s = el('span', 'caps'); s.append(...list.map((k) => el('kbd', '', k))); return s; };

function read(): Record1 | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Record1 | null; } catch { return null; }
}
/** Nobody has played any mood in this browser. */
function newHere() {
  try { return MOOD_IDS.every((id) => localStorage.getItem(keyFor('player.solo', id)) === null); } catch { return true; }
}

export class Guide {
  private card = el('section', 'guide');
  private pin = el('div', 'guide-pin');
  private pinFar = el('b');
  private page = el('section', 'guide-page');
  private capEls: [string, HTMLElement][] = [];
  /** Which lesson; past the last one there is only the arrow, while `left` lasts. */
  private step = LESSONS.length;
  private left = 0;
  private shown = -1;
  /** Seconds the tick of a finished lesson still shows. */
  private tick = 0;
  /** How much of the lesson has been done: radians turned, metres walked, or a page opened. */
  private done = 0;
  private last: { x: number; z: number; yaw: number } | null = null;
  private keepIn = 0;
  /** E or a click since the lesson about it began, while nothing else was going on. */
  private acted = false;
  private engaged = false;
  private v = new THREE.Vector3();
  private path: { to: P2; corners: P2[]; found: boolean; nearest: number; next: number } | null = null;

  constructor(private host: GuideHost) {
    this.card.hidden = this.pin.hidden = this.page.hidden = true;
    this.card.setAttribute('aria-live', 'polite');
    this.page.setAttribute('role', 'dialog');
    this.page.setAttribute('aria-label', 'Guide');
    this.pin.setAttribute('aria-hidden', 'true');
    this.pin.append(el('i'), this.pinFar);
    document.body.append(this.pin, this.card, this.page);
    const act = () => { if (!this.engaged) this.acted = true; };
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyE') act(); }, true);
    document.querySelector('#world')!.addEventListener('pointerdown', act, true);
    const kept = read();
    if (host.force) this.begin();
    else if (host.never) return;
    else if (kept) { this.step = kept.step; this.left = kept.left; } else if (host.fresh && newHere()) this.begin();
  }

  get isOpen() { return !this.page.hidden; }

  /** From the first lesson. */
  begin() {
    this.step = 0;
    this.left = FIRST_MINUTES;
    this.enter();
    this.close();
  }

  private enter() {
    this.done = 0;
    this.tick = 0;
    this.shown = -1;
    this.acted = false;
    this.keep();
  }

  private keep() {
    this.keepIn = 10;
    try { localStorage.setItem(KEY, JSON.stringify({ step: this.step, left: Math.round(this.left) } satisfies Record1)); } catch { /* storage blocked */ }
  }

  private next() {
    this.step++;
    this.enter();
    if (this.step >= LESSONS.length) this.open(true);
  }

  /** No more of it: neither the lessons nor the arrow. */
  private stop() {
    this.step = LESSONS.length;
    this.left = 0;
    this.enter();
  }

  open(finished = false) {
    this.host.onOpen();
    const head = el('header');
    head.append(both('title', finished ? ['အခြေခံတွေ တတ်သွားပြီ!', 'You know the basics now'] : ['လမ်းညွှန်', 'Guide']), button('x', ['ကစားမယ်', 'Enter · Play'], () => this.close()));
    const list = (rows: typeof KEYS) => {
      const d = el('div', 'keys');
      d.append(...rows.flatMap(([k, what]) => [caps(k), both('', what)]));
      return d;
    };
    const keys = el('div');
    keys.append(both('h', ['ခလုတ်များ', 'Keys']), list(KEYS));
    const drive = el('div');
    drive.append(both('h', ['ယာဉ်မောင်းရင်', 'On the road']), both('about', DRIVING.text), list(DRIVING.keys));
    const moods = el('div', 'where');
    moods.append(both('h', ['ဘယ်က စရမလဲ', 'Where to begin']), ...MOODS.map((m) => {
      const row = el('div', m.id === current ? 'mood here' : 'mood');
      row.append(both('', m.title), both('', FIRST[m.id]));
      return row;
    }), both('about', ['ဇာတ်လမ်းပြောင်းချင်ရင် Game Mood (N) ကို နှိပ်ပါ။ ကစားထားတာ မပျက်ဘူး။', 'To change to another, press Game Mood (N). Nothing you have played is lost.']));
    const cols = el('div', 'cols');
    cols.append(keys, drive, moods);
    const foot = el('footer', 'foot');
    foot.append(button('', ['တစ်ဆင့်ချင်း ပြန်ပြပါ', 'Show me step by step again'], () => this.begin()), both('about', ['ဒီစာမျက်နှာကို / နှိပ်ပြီး အချိန်မရွေး ပြန်ဖွင့်လို့ရတယ်။', 'Press / to open this page at any time.']));
    const inner = el('div', 'inner');
    inner.append(head, cols, foot);
    this.page.replaceChildren(inner);
    this.page.hidden = false;
    this.page.scrollTop = 0;
  }

  close() { this.page.hidden = true; }

  /** True when the guide used the key. Game Mood's own key goes through. */
  key(code: string): boolean {
    if (!this.isOpen) {
      if (code !== 'Slash') return false;
      this.open();
      return true;
    }
    if (code === 'KeyN') { this.close(); return false; }
    if (['Escape', 'Enter', 'Slash', 'Space', 'KeyE'].includes(code)) this.close();
    return true;
  }

  update(dt: number, s: Seen, paused: boolean) {
    const teaching = this.step < LESSONS.length;
    if (paused || (!teaching && this.left <= 0 && !s.goal.who)) {
      this.card.hidden = this.pin.hidden = true;
      this.last = null;
      return;
    }
    if (!teaching) this.left = Math.max(0, this.left - dt);
    if ((teaching || this.left > 0) && (this.keepIn -= dt) <= 0) this.keep();

    const id = teaching ? LESSONS[this.step].id : null;
    if (id) {
      if (this.tick > 0) { if ((this.tick -= dt) <= 0) { this.next(); return; } } else if (this.learned(id, s)) {
        // one that was done before it was asked is not worth a card
        if (this.shown !== this.step) { this.next(); return; }
        this.tick = 1;
        this.card.classList.add('ok');
      }
    }
    this.last = { x: s.x, z: s.z, yaw: s.yaw };
    this.engaged = s.engaged;

    // its own lesson keeps the card up while the map or the journal is open
    const reading = (id === 'map' && s.mapOpen) || (id === 'journal' && s.journalOpen);
    this.card.hidden = !id || ((s.away || s.engaged || s.mapOpen || s.journalOpen) && !reading && this.tick <= 0);
    if (id && !this.card.hidden && this.shown !== this.step) this.draw();
    this.card.classList.toggle('reading', reading);
    for (const [code, e] of this.capEls) e.classList.toggle('down', this.host.held(code) || (code === 'ShiftLeft' && this.host.held('ShiftRight')));
    this.point(s, id !== 'look' && id !== 'walk' && !s.away && !s.engaged && !s.mapOpen && !s.journalOpen, dt);
  }

  private learned(id: StepId, s: Seen): boolean {
    const at = this.last ?? s;
    switch (id) {
      case 'look': {
        this.done += Math.abs(Math.atan2(Math.sin(s.yaw - at.yaw), Math.cos(s.yaw - at.yaw)));
        return this.done > 1;
      }
      case 'walk': {
        const d = Math.hypot(s.x - at.x, s.z - at.z);
        if (d < 2) this.done += d;
        return this.done > 5;
      }
      // some stories have nowhere to go just yet
      case 'go': return !s.goal.at || Math.hypot(s.goal.at.x - s.x, s.goal.at.z - s.z) < THERE;
      // a conversation that opened by itself taught nothing
      case 'use': return this.acted && s.engaged;
      case 'map': return this.openedAndShut(s.mapOpen);
      case 'journal': return this.openedAndShut(s.journalOpen);
    }
  }
  private openedAndShut(open: boolean) {
    if (open) this.done = 1;
    return !open && this.done > 0;
  }

  private draw() {
    const l = LESSONS[this.step];
    this.shown = this.step;
    this.card.classList.remove('ok');
    const row = el('div', 'caps');
    this.capEls = (l.keys ?? []).map(([code, cap]) => [code, el('kbd', '', cap)]);
    row.append(...this.capEls.map(([, e]) => e));
    const dots = el('div', 'dots');
    dots.append(...LESSONS.map((_, i) => el('i', i < this.step ? 'past' : i === this.step ? 'now' : '')));
    const acts = el('div', 'acts');
    acts.append(button('', ['ရှေ့ဆက်', 'Next'], () => this.next()), button('', ['လမ်းညွှန် မလိုဘူး', 'No guide'], () => this.stop()));
    this.card.replaceChildren(dots, both('title', l.title), ...(l.keys ? [row] : []), both('text', l.text), ...(l.shut ? [both('shut', l.shut)] : []), acts);
  }

  /** The next corner on the way to `at`, so that the arrow never leads into the side of a house. */
  private corner(s: Seen, at: P2, far: number, dt: number): P2 {
    if (s.ahead) return s.ahead;
    if (far > NEARBY) return at;
    const old = this.path;
    if (old) old.next -= dt;
    // looking for a way takes a moment, so only for a new place or after straying from the last one
    const strayed = !!old && old.next <= 0 && (!old.found || Math.hypot(old.corners[0].x - s.x, old.corners[0].z - s.z) > old.nearest + 4);
    if (!old || strayed || Math.hypot(old.to.x - at.x, old.to.z - at.z) > 2) {
      const corners = this.host.way(at);
      this.path = { to: { x: at.x, z: at.z }, corners: corners ?? [at], found: !!corners, nearest: Infinity, next: corners ? 2 : 8 };
    }
    const now = this.path!;
    const c = now.corners;
    let d = Math.hypot(c[0].x - s.x, c[0].z - s.z);
    while (c.length > 1 && d < 1.5) { c.shift(); now.nearest = Infinity; d = Math.hypot(c[0].x - s.x, c[0].z - s.z); }
    now.nearest = Math.min(now.nearest, d);
    return c.length > 1 ? c[0] : at;
  }

  /** The arrow: over the place itself, or at the edge of the screen on the side to turn to. */
  private point(s: Seen, on: boolean, dt: number) {
    const goal = on ? s.goal.at : null;
    const far = goal ? Math.hypot(goal.x - s.x, goal.z - s.z) : 0;
    this.pin.hidden = !goal || far < 1.5;
    if (!goal || this.pin.hidden) return;
    const at = this.corner(s, goal, far, dt);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const v = this.v.set(at.x, this.host.ground(at.x, at.z) + 2.3, at.z).applyMatrix4(this.host.camera.matrixWorldInverse);
    const behind = v.z > -0.1;
    const side = v.x;
    v.applyMatrix4(this.host.camera.projectionMatrix);
    let x = (v.x + 1) / 2 * W;
    let y = (1 - v.y) / 2 * H;
    // clear of the cards on both sides
    const edge = Math.min(350, W * 0.28);
    let turn = 0;
    if (behind || x < edge || x > W - edge) {
      const right = behind ? side > 0 : x > W / 2;
      x = right ? W - edge : edge;
      y = H * 0.45;
      turn = right ? -90 : 90;
    } else y = Math.max(150, Math.min(H * 0.62, y));
    this.pin.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    this.pin.style.setProperty('--turn', `${turn}deg`);
    const name = s.goal.who ? `${s.goal.who[0]} · ` : '';
    const text = name + (far < 1000 ? `${Math.round(far)} m` : `${(far / 1000).toFixed(1)} km`);
    if (this.pinFar.textContent !== text) this.pinFar.textContent = text;
  }
}
