import type { T2 } from '../living/missions';
import type { P2 } from '../trip/layout';
import { tempo } from './tempo';
import './auto.css';

// The farm that works by itself. One click (or O) and the farmer goes from job
// to job: whatever the fields need next, then the mill, the market and new
// seed. While there is nothing to do but wait, the clock runs ahead so the
// crop can be watched coming up. Any walking key takes the body back.
//
// What the next job is, the farm (src/thazin/farm/jobs.ts) and the game mood
// (MoodRun.job) say; this only walks there, starts it and waits for the end.

export interface AutoJob {
  text: T2;
  /** Stand here first, in the world's metres. A job without a place walks by itself. */
  at?: P2;
  reach?: number;
  /** Starts the job. */
  go?(): void;
  /** Nothing to do for this many game minutes. */
  wait?: number;
}

/** Something to choose for the work, such as what to sow. */
export interface AutoPick { id: string; icon: string; name: T2; on: boolean; }

export interface AutoEnv {
  /** The button is on offer: on foot, at the farm. */
  offered(): boolean;
  /** The body is the farm's to move. */
  able(): boolean;
  /** Somebody is speaking or a page is open: hold on. */
  held(): boolean;
  /** Hands on a job. */
  working(): boolean;
  /** On the way somewhere. */
  walking(): boolean;
  next(): AutoJob | null;
  walkTo(job: AutoJob, then: () => void): void;
  near(at: P2, reach: number): boolean;
  /** Drops whatever was under way. */
  halt(): void;
  toast(text: T2, good?: boolean): void;
  tapped(): void;
  picks(): AutoPick[];
  pick(id: string): void;
  /** May the clock run ahead? Not while something with a time limit is on. */
  mayHurry(): boolean;
}

/** Real seconds a wait should take, and the fastest the clock may run for it. */
const WAIT = 9;
const FASTEST = 90;

export function createAuto(env: AutoEnv) {
  const box = document.querySelector<HTMLElement>('#auto')!;
  const main = box.querySelector<HTMLButtonElement>('.main')!;
  const my = main.querySelector<HTMLElement>('.my')!;
  const en = main.querySelector<HTMLElement>('small')!;
  const bar = box.querySelector<HTMLElement>('.push i')!;
  const list = box.querySelector<HTMLElement>('.picks')!;
  let on = false;
  let line: T2 = ['', ''];
  let hurry = 1;
  let pause = 0;
  /** The same job begun again and again with no work seen in between: it cannot be done. */
  let last = '';
  let tries = 0;
  let shown = '';
  /** Seconds the hands have been on one job. */
  let busyFor = 0;

  function stop(text?: T2) {
    if (!on) return;
    on = false;
    tempo.auto = false;
    hurry = 1;
    if (text) env.toast(text);
  }
  function start() {
    if (on) return;
    if (!env.able()) { env.toast(['လယ်ထဲမှာ လမ်းလျှောက်ရင်း သုံးပါ။ လက်ထဲက ပစ္စည်းကို အရင်ချပါ', 'Use this on foot at the farm, with your hands free'], false); return; }
    on = true;
    tempo.auto = true;
    last = '';
    tries = pause = 0;
    line = ['စလိုက်ပြီ', 'Starting'];
    env.toast(['လယ်အလုပ် အလိုအလျောက် လုပ်နေပြီ။ click နှိပ်ရင် ပိုမြန်မယ်၊ WASD နဲ့ ရပ်', 'The farm works by itself now. Click to work faster, WASD to stop']);
  }
  const halt = () => { env.halt(); stop(['အလိုအလျောက် ရပ်ပြီ', 'Stopped']); };
  main.addEventListener('click', () => { if (on) halt(); else start(); main.blur(); });

  function step(dt: number) {
    if (!env.able()) { stop(['အလိုအလျောက် ရပ်ပြီ', 'Stopped']); return; }
    if (env.working()) {
      tries = 0;
      hurry = 1;
      pause = 0.15;
      if ((busyFor += dt) > 150) { env.halt(); stop(['လမ်းပိတ်နေလို့ ရပ်လိုက်တယ်', `Something is in the way: ${line[1]}`]); }
      return;
    }
    busyFor = 0;
    if (env.held()) { hurry = 1; return; }
    if (env.walking()) { hurry = 1; return; }
    pause -= dt;
    if (pause > 0) return;
    pause = 0.25;
    const job = env.next();
    if (!job) { stop(['လယ်မှာ လုပ်စရာ ကုန်ပြီ', 'Nothing more to do on the farm for now']); return; }
    line = job.text;
    const reach = job.reach ?? 0.6;
    if (job.wait !== undefined) {
      if (job.at && tries < 3 && !env.near(job.at, reach + 1)) { hurry = 1; tries++; env.walkTo(job, () => {}); return; }
      // set once for the whole wait, so the clock does not crawl at the end of it
      if (hurry === 1 && env.mayHurry()) hurry = Math.min(FASTEST, Math.max(1, job.wait / WAIT));
      return;
    }
    hurry = 1;
    const key = job.text[1];
    tries = key === last ? tries + 1 : 0;
    last = key;
    if (tries > 3) { stop(['ဒီအလုပ်ကို လုပ်လို့မရသေးဘူး', `Cannot go on: ${key}`]); return; }
    if (job.at) env.walkTo(job, () => job.go?.()); else job.go?.();
  }

  function draw() {
    const busy = env.working();
    const show = on || env.offered() || busy;
    if (box.hidden === show) box.hidden = !show;
    if (!show) return;
    bar.style.width = `${Math.round(tempo.share * 100)}%`;
    const picks = on ? env.picks() : [];
    const state = JSON.stringify([on, on && line, hurry > 1, busy, picks]);
    if (state === shown) return;
    shown = state;
    box.classList.toggle('on', on);
    document.body.classList.toggle('autofarm', on);
    box.classList.toggle('busy', on || busy);
    my.textContent = on ? `${hurry > 1 ? '⏩ ' : ''}${line[0]}` : '▶ အလိုအလျောက် လယ်လုပ်';
    en.textContent = on ? `${line[1]} · O ရပ် / stop` : 'Auto farm: one click does it all';
    list.replaceChildren(...picks.map((q) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = q.icon;
      b.title = `${q.name[0]} · ${q.name[1]}`;
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(q.on));
      b.addEventListener('click', () => { env.pick(q.id); b.blur(); });
      return b;
    }));
  }

  return {
    get on() { return on; },
    /** What is being done, for the Activities card. */
    get line() { return line; },
    /** How many times faster than usual the clock runs. */
    get hurry() { return on ? hurry : 1; },
    start, halt, stop,
    /** A click or Space while at work. True when it was used. */
    tap() {
      if (!on && !env.working()) return false;
      tempo.tap();
      env.tapped();
      box.classList.remove('tap');
      void box.offsetWidth;
      box.classList.add('tap');
      return true;
    },
    update(dt: number) {
      tempo.update(dt);
      if (on) step(dt);
      draw();
    },
  };
}
