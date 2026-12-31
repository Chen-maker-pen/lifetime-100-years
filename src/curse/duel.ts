import * as THREE from 'three';
import { audio } from '../audio';
import type { MoodHost } from '../mood/types';
import type { Townsman } from '../open/people';
import type { P2 } from '../trip/layout';
import { at as frame, ease, Jolt, pose, Puppet, STAND, type Blow, type Key } from './body';
import type { Grade } from './rules';
import type { CurseScene } from './scene';
import { DUEL } from './story';
import type { Pack } from './turned';

// The last night. The village stands round the ruin with torches. Three
// times the witch takes some of them back and throws the curse at the
// player; each time all of them are themselves again, she comes within reach.

const ROUNDS = 3;
/** Blows she takes before she tears free again, and how long she stays within reach. */
const BLOWS = 3;
const OPEN = 11;
/** Radius of a falling curse, and seconds from the mark to the blow. */
const BLAST = 1.7;
const FUSE = 1.25;

// How she stands: floating with her arms spread, gathering and throwing, and bent over once she is spent.
const FLOAT = pose(STAND, { lean: 0.12, r: [0.46, 1.02, -0.3], rd: [0.5, 0.2, -1], l: [-0.46, 1.02, -0.3], ld: [-0.5, 0.2, -1], fl: [-0.08, -0.06, 0.1], fr: [0.1, -0.1, 0.2], look: [-0.15, 0] });
const GATHER = pose(FLOAT, { hip: [0, 0, 0.08], yaw: -0.3, twist: -0.4, lean: -0.22, r: [0.36, 1.72, 0.14], rd: [0, 1, 0.3], l: [-0.3, 1.3, -0.46], look: [0.1, 0.1] });
const THROW = pose(FLOAT, { hip: [0, -0.06, -0.16], yaw: 0.3, twist: 0.45, lean: 0.5, r: [0.06, 1.3, -0.66], rd: [0, 0, -1], l: [-0.48, 0.95, 0.1], look: [-0.3, 0] });
const SPENT = pose(STAND, { hip: [0, -0.3, 0.06], lean: 0.72, side: 0.1, r: [0.24, 0.55, -0.3], rd: [0, -1, -0.5], l: [-0.16, 1.15, -0.5], ld: [0, 1, -0.4], fl: [-0.15, 0, -0.2], fr: [0.18, 0, 0.26], look: [-0.45, 0.15] });
/** Seconds of gathering before the curse leaves her hand. */
const DRAW = 0.6;
const casting: Key[] = [{ t: 0, p: FLOAT }, { t: DRAW * 0.75, p: GATHER }, { t: DRAW, hard: true, p: THROW }, { t: DRAW + 0.25, p: THROW }, { t: DRAW + 0.8, p: FLOAT }];

export interface DuelHost {
  host: MoodHost;
  pack: Pack;
  place: CurseScene;
  /** Villagers who came. */
  crowd(): Townsman[];
  voice(lines: [string, string, string][]): void;
  /** The player is not where the curse falls, though it looks so: a step at the right instant. */
  clear(): boolean;
  /** Struck by the curse; true when it was once too often. */
  onBurn(last: boolean): void;
  onWon(): void;
  grade(): Grade;
}

export function createDuel(o: DuelHost) {
  const { host, pack, place } = o;
  const { p, world, scene } = host;
  const hut = place.hut;
  let on = false;
  let round = 0;
  let mode: 'taking' | 'open' = 'taking';
  let t = 0;
  let blows = 0;
  let burns = 0;
  /** Hits the player can take tonight, and seconds from a mark to its blow. */
  let bear = 4;
  let fuse = FUSE;
  let cast = 3;
  const at = { x: hut.x, z: hut.z };
  let up = 1.5;

  const bolts = Array.from({ length: 4 }, () => {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: '#ff3018', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(BLAST - 0.1, BLAST, 40).rotateX(-Math.PI / 2), m);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(BLAST, 40).rotateX(-Math.PI / 2), m);
    g.add(ring, fill);
    g.visible = false;
    // what she throws, on its way there
    const ball = new THREE.Group();
    ball.add(place.halo('#ff2a10', 1.5, 0.75), place.halo('#ffd9a0', 0.55, 1), ...place.tongues([[0, -0.15, 0, 0.6]]));
    ball.visible = false;
    scene.add(g, ball);
    return { g, fill, t: 0, ball, from: new THREE.Vector3() };
  });
  /** A torch over each villager who came, drawn as flames only. */
  const torches = Array.from({ length: 14 }, () => { const g = new THREE.Group(); g.add(...place.tongues([[0, 0, 0, 0.4]]), place.halo('#ff8a30', 1.6, 0.4)); g.visible = false; scene.add(g); return g; });

  const jolt = new Jolt();
  let slump = 0;
  let puppet: Puppet | null = null;
  place.witch.act = (rig, dt) => {
    puppet ??= new Puppet(rig);
    if (!on) return;
    puppet.set(frame(casting, Math.max(0, cast > DRAW ? sinceThrow + DRAW : DRAW - cast)));
    const thrown = puppet.snap();
    puppet.set(SPENT);
    puppet.blend(thrown, 1 - ease(slump));
    jolt.update(dt, 70, 8);
    jolt.apply(rig);
  };
  let sinceThrow = 9;
  let vx = 0, vz = 0;

  const spot = (i: number, n: number): P2 => {
    const a = i / n * Math.PI * 2 + 0.3;
    return { x: hut.x + Math.cos(a) * 9.5, z: hut.z + Math.sin(a) * 9.5 };
  };
  function gather() {
    const list = o.crowd();
    list.forEach((q, i) => {
      if (pack.allies.has(q)) return;
      pack.allies.add(q);
      const c = host.clear(spot(i, list.length));
      q.route = null;
      q.indoors = false;
      q.x = c.x;
      q.z = c.z;
      q.y = world.surface(c.x, c.z);
      q.heading = Math.atan2(-(hut.x - c.x), -(hut.z - c.z));
    });
  }
  function scatter() {
    const list = [...pack.allies];
    pack.allies.clear();
    for (const q of list) if (!pack.list.some((z) => z.t === q)) { if (q.avatar) { q.avatar.work = 'none'; } host.folk.release(q); }
    for (const g of torches) g.visible = false;
    for (const b of bolts) b.g.visible = b.ball.visible = false;
  }
  function take() {
    mode = 'taking';
    t = 0;
    const free = [...pack.allies].filter((q) => !pack.list.some((z) => z.t === q)).sort(() => Math.random() - 0.5);
    for (const q of free.slice(0, 2 + round)) pack.retake(q);
    audio.play('curse.laugh', null);
    place.burst(hut, 9, '#ff2a14');
  }

  return {
    get on() { return on; },
    get open() { return on && mode === 'open'; },
    at,
    gather, scatter,
    /** What the bar over the fight shows, 0 to 1, and what to do. */
    get state() { return { round, rounds: ROUNDS, left: 1 - (round + blows / BLOWS) / ROUNDS, burns, bear }; },
    start() { on = true; blows = burns = 0; bear = o.grade().bear; fuse = FUSE * o.grade().fuse; cast = 5; at.x = hut.x; at.z = hut.z; take(); },
    stop() { on = false; scatter(); },
    /** The player's blow lands on her. */
    strike(b?: Blow) {
      if (!on || mode !== 'open' || Math.hypot(at.x - p.x, at.z - p.z) > 3.2) return false;
      blows++;
      if (b) {
        const h = place.witch.root.rotation.y, s = Math.sin(h), c = Math.cos(h);
        const ahead = -(b.x * s + b.z * c), right = b.x * c - b.z * s;
        jolt.push(ahead * b.power * 2, right * b.power * 2, -right * b.power * 1.6);
        vx = b.x * b.power * 0.7;
        vz = b.z * b.power * 0.7;
      }
      place.burst(at, 3, '#ffd45e');
      audio.play('curse.hit', { x: at.x, y: p.y + 1.2, z: at.z });
      if (blows < BLOWS) return true;
      blows = 0;
      round++;
      burns = Math.max(0, burns - o.grade().heal); // the village's torches take some of it away
      audio.play('curse.shriek', null);
      if (round >= ROUNDS) { on = false; round = 0; for (const q of bolts) q.g.visible = q.ball.visible = false; o.onWon(); return true; }
      o.voice([DUEL[round - 1]]);
      take();
      return true;
    },
    update(dt: number, time: number, frozen: boolean) {
      // the ones who came stand facing her, or fight what has them
      const list = [...pack.allies];
      list.forEach((q, i) => {
        const g = torches[i];
        const mine = pack.list.some((z) => z.t === q);
        const a = q.avatar;
        if (g) g.visible = !mine && !!a?.root.visible;
        if (mine || !a) return;
        q.heading = Math.atan2(-(at.x - q.x), -(at.z - q.z));
        a.haunted = 0;
        a.work = mode === 'open' && on ? 'reach' : 'hand';
        a.root.position.set(q.x, q.y, q.z);
        a.root.rotation.set(0, q.heading, 0);
        if (a.root.visible) a.update(dt, 0, 0, false);
        if (g) { g.position.set(q.x - Math.sin(q.heading - 0.5) * 0.45, q.y + 1.25, q.z - Math.cos(q.heading - 0.5) * 0.45); place.lick(g, time + i, 1); }
      });
      if (!on || frozen) return;
      t += dt;
      sinceThrow += dt;
      slump += ((mode === 'open' ? 1 : 0) - slump) * Math.min(1, dt * 5);
      at.x += vx * dt;
      at.z += vz * dt;
      vx *= Math.exp(-dt * 6);
      vz *= Math.exp(-dt * 6);
      if (mode === 'taking') {
        up += (1.5 - up) * Math.min(1, dt * 2);
        const a = time * 0.35;
        at.x += (hut.x + Math.cos(a) * 3 - at.x) * Math.min(1, dt);
        at.z += (hut.z + Math.sin(a) * 3 - at.z) * Math.min(1, dt);
        if (t > 2 && !pack.list.length) { mode = 'open'; t = 0; host.toast(['အခုပဲ! သူမကို ရိုက်ပါ', 'Now! Strike her'], true); place.burst(at, 7, '#ffd45e'); }
        if ((cast -= dt) <= 0) {
          cast = (3.4 - round * 0.6) * o.grade().cast;
          sinceThrow = 0;
          audio.play('curse.whoosh', { x: at.x, y: p.y + 1.5, z: at.z }, { rate: 0.55 });
          const b = bolts.find((q) => !q.g.visible);
          if (b) {
            b.t = fuse;
            // a little ahead of someone running in a straight line
            const { lead } = o.grade(), x = p.x + p.vx * lead, z = p.z + p.vz * lead;
            b.g.position.set(x, world.surface(x, z) + 0.08, z);
            b.g.visible = b.ball.visible = true;
            const h = place.witch.root.rotation.y;
            b.from.set(at.x - Math.sin(h) * 0.7, world.surface(at.x, at.z) + up + 1.35, at.z - Math.cos(h) * 0.7);
          }
        }
      } else {
        up += (0.05 - up) * Math.min(1, dt * 4);
        if (t > OPEN) take();
      }
      for (const b of bolts) {
        if (!b.g.visible) continue;
        b.t -= dt;
        b.fill.scale.setScalar(Math.max(0.05, 1 - b.t / fuse));
        const k = 1 - Math.max(0, b.t) / fuse;
        b.ball.position.lerpVectors(b.from, b.g.position, k);
        b.ball.position.y += Math.sin(k * Math.PI) * 1.6 * (1 - k * 0.4);
        place.lick(b.ball, time * 1.7, 1);
        if (b.t > 0) continue;
        b.g.visible = b.ball.visible = false;
        place.burst(b.g.position, BLAST + 1, '#ff3018');
        audio.play('curse.fire', b.g.position);
        if (Math.hypot(b.g.position.x - p.x, b.g.position.z - p.z) < BLAST && !o.clear()) o.onBurn(++burns >= bear);
      }
      place.haunt(at, up);
    },
    /** For checks. */
    bolts,
  };
}
