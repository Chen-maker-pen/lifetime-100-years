import * as THREE from 'three';
import type { MoodHost } from '../mood/types';
import { Avatar } from '../thazin/avatar';
import { LOOKS } from '../thazin/looks';
import { makePlough, makeYoke, Ox, PLOUGH } from '../thazin/farm/rigs';
import { groundHeight } from '../thazin/terrain';
import { F, toFarm } from '../trip/layout';
import type { T2 } from '../living/missions';
import { CROPS, type CropId } from './crops';
import { ripe, ROW_X, rowZ, signAt, weedable, weedy, type Front, type Land, type Plot } from './land';
import type { FarmState, Row } from './state';
import { tempo } from '../auto/tempo';

// Field work, done row by row: someone walks each row from end to end, and
// what they have passed is ploughed, sown, watered, weeded or picked. The
// player works like this, and so do hired neighbours.

export type Task = 'plough' | 'sow' | 'water' | 'weed' | 'harvest';
export const TASKS: Record<Task, { name: T2; doing: T2; pose: Avatar['work'] }> = {
  plough: { name: ['လယ်ထွန်', 'Plough'], doing: ['လယ်ထွန်နေ', 'Ploughing'], pose: 'plough' },
  sow: { name: ['စိုက်ပျိုး', 'Sow'], doing: ['စိုက်နေ', 'Sowing'], pose: 'bend' },
  water: { name: ['ရေလောင်း', 'Water'], doing: ['ရေလောင်းနေ', 'Watering'], pose: 'pour' },
  weed: { name: ['ပေါင်းသင်', 'Weed'], doing: ['ပေါင်းသင်နေ', 'Weeding'], pose: 'bend' },
  harvest: { name: ['ရိတ်သိမ်း', 'Harvest'], doing: ['ရိတ်သိမ်းနေ', 'Harvesting'], pose: 'cut' },
};
const LEAVES: Record<Task, Front['to']> = { plough: 'ploughed', sow: 'sown', water: 'growing', weed: 'weeded', harvest: 'raw' };

/** Kyat a neighbour takes for one row of anything. */
export const HIRE = 700;
const PACE = 3.1;
/** The most neighbours there are to hire at once. */
const HANDS = 2;

/** The rows of a plot that a task can be done to now. */
export function rowsFor(rows: Row[], task: Task, now: number) {
  if (task === 'weed' && !rows.some((r) => weedy(r, now))) return [];
  return rows.flatMap((r, i) => (ready(r, task, now) ? [i] : []));
}
const ready = (r: Row, task: Task, now: number) => (task === 'plough' ? r.s === 'raw' : task === 'sow' ? r.s === 'ploughed' : task === 'water' ? r.s === 'sown' : task === 'weed' ? weedable(r, now) : ripe(r, now));

/** Two oxen, a yoke and a plough, set out ahead of whoever holds the handle at 0,0. */
function makeTeam(materials: { wood: THREE.Material; darkWood: THREE.Material }) {
  const root = new THREE.Group();
  const plough = makePlough(materials);
  plough.position.z = -PLOUGH.grip;
  const yoke = makeYoke(materials.wood);
  yoke.position.set(0, 1.18, -PLOUGH.grip - PLOUGH.yoke);
  const oxen = [new Ox(), new Ox('#b9a48c')];
  oxen.forEach((o, i) => { o.root.position.set(i ? 0.48 : -0.48, 0, -PLOUGH.grip - PLOUGH.oxen); root.add(o.root); });
  root.add(plough, yoke);
  return { root, oxen };
}

interface Job {
  plot: Plot; task: Task; rows: number[]; crop?: CropId; done: number; total: number;
  /** Walking to the start of a row, or along it. */
  front: Front | null;
  /** A day's work on somebody else's rice: nothing of the player's changes. */
  labour?: boolean;
}
/** Whoever is doing it, in the farm's metres. */
interface Body { x: number; z: number; heading: number; }
interface Hand { job: Job; body: Body; avatar: Avatar; leaving: boolean; }

export function createWork(host: MoodHost, s: FarmState, land: Land, o: {
  now(): number;
  /** One more row done; `mine` when the player did it. */
  finished(task: Task, plot: Plot, row: Row, crop: CropId | undefined, mine: boolean): void;
  over(task: Task, plot: Plot, rows: number, mine: boolean, labour?: boolean): void;
  fast(): boolean;
  /** Bullocks that have won a race plough in half the time. */
  strong(): boolean;
}) {
  const yard = host.world.farmyard;
  const teams = [makeTeam(host.world.materials), makeTeam(host.world.materials)];
  for (const t of teams) { t.root.visible = false; yard.add(t.root); }
  let mine: Job | null = null;
  const hands: Hand[] = [];
  const looks = [LOOKS.man, { ...LOOKS.man, shirt: '#b98a4a', longyi: '#34506a', hat: true }];

  /** Rows in the order that walks least, starting from the nearer side of the field. */
  const order = (rows: number[], plot: Plot, z: number) => (Math.abs(z - rowZ(plot, rows[0])) <= Math.abs(z - rowZ(plot, rows[rows.length - 1])) ? rows : [...rows].reverse());
  const job = (plot: Plot, task: Task, rows: number[], z: number, crop?: CropId): Job => ({ plot, task, rows: order(rows, plot, z), crop, done: 0, total: rows.length, front: null });

  const turn = (body: Body, dx: number, dz: number, dt: number) => {
    const want = Math.atan2(-dx, -dz);
    body.heading += Math.atan2(Math.sin(want - body.heading), Math.cos(want - body.heading)) * (1 - Math.exp(-dt * 9));
  };

  /** Moves whoever it is on by one frame. False when the job is over. */
  function step(j: Job, body: Body, dt: number, pace: number, isMe: boolean): boolean {
    // the plough goes ahead of the one who holds it
    const ahead = j.task === 'plough' ? PLOUGH.grip : 0;
    if (!j.front) {
      const i = j.rows[0];
      if (i === undefined) return false;
      const row = s.land[j.plot.id]?.[i];
      // somebody else may have got there first
      if (!j.labour && (!row || !ready(row, j.task, o.now()) || [...land.fronts].some((f) => f.plot === j.plot.id && f.row === i))) { j.rows.shift(); return true; }
      const z = rowZ(j.plot, i);
      const west = Math.abs(body.x - ROW_X[0]) <= Math.abs(body.x - ROW_X[1]);
      const x = (west ? ROW_X[0] - ahead : ROW_X[1] + ahead);
      const dx = x - body.x, dz = z - body.z, d = Math.hypot(dx, dz);
      if (d > 0.12) {
        const go = Math.min(d, pace * dt);
        body.x += dx / d * go;
        body.z += dz / d * go;
        turn(body, dx, dz, dt);
        return true;
      }
      // seed and wages are paid row by row
      const cost = j.labour ? 0 : (j.task === 'sow' && j.crop ? CROPS[j.crop].seed : 0) + (isMe ? 0 : HIRE);
      if (host.game.money < cost) { host.toast(isMe ? ['မျိုးစေ့ဖိုး မလောက်တော့ဘူး', 'Not enough for more seed'] : ['လုပ်ခ မလောက်တော့လို့ ပြန်သွားပြီ', 'There is no money left for wages'], false); return false; }
      host.game.money -= cost;
      j.front = { plot: j.plot.id, row: i, x: west ? ROW_X[0] : ROW_X[1], dir: west ? 1 : -1, to: LEAVES[j.task], crop: j.crop };
      if (!j.labour) land.fronts.add(j.front);
      return true;
    }
    const f = j.front;
    body.x += f.dir * pace * dt;
    body.z += (rowZ(j.plot, f.row) - body.z) * Math.min(1, dt * 6);
    turn(body, f.dir, 0, dt);
    f.x = body.x + f.dir * ahead;
    if ((f.dir > 0 ? f.x < ROW_X[1] + 0.3 : f.x > ROW_X[0] - 0.3)) return true;
    // the row is done
    land.fronts.delete(f);
    j.front = null;
    j.rows.shift();
    j.done++;
    if (j.labour) return j.rows.length > 0;
    const row = s.land[j.plot.id][f.row];
    const crop = row.crop;
    if (j.task === 'plough') row.s = 'ploughed';
    else if (j.task === 'sow') { row.s = 'sown'; row.crop = j.crop; row.weeded = false; delete row.at; }
    else if (j.task === 'water') { row.s = 'growing'; row.at = o.now(); }
    else if (j.task === 'weed') row.weeded = true;
    o.finished(j.task, j.plot, row, crop, isMe);
    if (j.task === 'harvest') { row.s = 'raw'; delete row.crop; delete row.at; delete row.weeded; }
    land.touch();
    return j.rows.length > 0;
  }

  function showTeam(k: number, j: Job | null, body: Body | null, dt: number) {
    const t = teams[k];
    t.root.visible = !!j && j.task === 'plough' && !!body && body.x > ROW_X[0] - 4;
    if (!t.root.visible || !body) return;
    t.root.position.set(body.x, groundHeight(body.x, body.z), body.z);
    t.root.rotation.y = body.heading;
    for (const ox of t.oxen) ox.update(dt, PACE * 0.6 * (k ? 1 : tempo.value), false);
  }

  let beat = 0;
  function stop(quiet = false) {
    if (!mine) return;
    const j = mine;
    if (j.front) land.fronts.delete(j.front);
    mine = null;
    host.me.work = 'none';
    land.touch();
    teams[0].root.visible = false;
    if (!quiet && j.rows.length) host.toast([`ရပ်ထားတယ်။ ${j.rows.length} တန်း ကျန်သေးတယ်`, `Stopped. ${j.rows.length} rows still to do`]);
  }

  return {
    /** What the player is doing now, for the card on the right. */
    get mine() { return mine && { task: mine.task, done: mine.done, total: mine.total }; },
    get pose(): Avatar['work'] | null { return mine?.front ? TASKS[mine.task].pose : null; },
    stop,
    /** The player goes to the field and starts. */
    start(plot: Plot, task: Task, rows: number[], crop?: CropId, labour = false) {
      stop(true);
      if (!rows.length) return;
      const from = toFarm(host.p.x, host.p.z);
      const j = { ...job(plot, task, rows, from.z, crop), labour };
      const z = rowZ(plot, j.rows[0]);
      const x = Math.abs(from.x - ROW_X[0]) <= Math.abs(from.x - ROW_X[1]) ? ROW_X[0] : ROW_X[1];
      const begin = () => { mine = j; host.p.vx = host.p.vz = 0; };
      if (Math.hypot(from.x - x, from.z - z) < 3) begin();
      else host.walkTo(`${plot.name[0]}ဆီ / To the field`, F(x, z), 0.8, begin);
    },
    /** Are there neighbours free to take on work? */
    get free() { return hands.length < HANDS; },
    /** Who is hired, and for what. */
    get hired() { return hands.filter((h) => !h.leaving).map((h) => ({ plot: h.job.plot, task: h.job.task, done: h.job.done, total: h.job.total })); },
    hire(plot: Plot, task: Task, rows: number[], crop?: CropId) {
      const at = signAt(plot);
      const avatar = new Avatar(looks[hands.length % looks.length]);
      yard.add(avatar.root);
      const body = { x: at.x - 1, z: at.z + 1.4, heading: -Math.PI / 2 };
      hands.push({ job: job(plot, task, rows, body.z, crop), body, avatar, leaving: false });
    },
    update(dt: number) {
      if (mine) {
        if (!host.afoot()) stop();
        else {
          const body = { ...toFarm(host.p.x, host.p.z), heading: host.p.heading - Math.PI };
          const j = mine;
          const on = step(j, body, dt, PACE * (o.fast() ? 1.35 : 1) * (j.task === 'plough' && o.strong() ? 2 : 1) * tempo.value, true);
          const at = F(body.x, body.z);
          host.p.x = at.x;
          host.p.z = at.z;
          host.p.heading = body.heading + Math.PI;
          host.p.vx = host.p.vz = 0;
          showTeam(0, j, body, dt);
          beat -= dt;
          if (j.front && beat <= 0) {
            beat = 0.42 / Math.sqrt(tempo.value);
            if (j.task === 'harvest') host.sound.swish(); else if (j.task === 'water') host.sound.pour(0.4); else host.sound.squelch();
          }
          if (!on && mine === j) { const n = j.done; stop(true); if (n) o.over(j.task, j.plot, n, true, !!j.labour); }
        }
      }
      hands.forEach((h, k) => {
        const { x, z } = h.body;
        const pace = PACE * 0.85;
        if (!h.leaving && !step(h.job, h.body, dt, pace, false)) {
          h.leaving = true;
          o.over(h.job.task, h.job.plot, h.job.done, false);
        }
        if (h.leaving) {
          // off home by the path
          const at = signAt(h.job.plot);
          const dx = at.x - 2.4 - h.body.x, dz = at.z - h.body.z, d = Math.hypot(dx, dz);
          if (d < 0.3) { h.avatar.root.removeFromParent(); hands.splice(k, 1); return; }
          h.body.x += dx / d * Math.min(d, pace * dt);
          h.body.z += dz / d * Math.min(d, pace * dt);
          turn(h.body, dx, dz, dt);
        }
        h.avatar.work = h.job.front && !h.leaving ? TASKS[h.job.task].pose : 'none';
        h.avatar.root.position.set(h.body.x, groundHeight(h.body.x, h.body.z), h.body.z);
        h.avatar.root.rotation.y = h.body.heading;
        if (yard.visible) h.avatar.update(dt, Math.hypot(h.body.x - x, h.body.z - z), pace, false);
      });
      const ploughing = hands.find((h) => h.job.task === 'plough' && !h.leaving);
      showTeam(1, ploughing?.job ?? null, ploughing?.body ?? null, dt);
    },
  };
}
export type Work = ReturnType<typeof createWork>;
