import * as THREE from 'three';
import { audio } from '../audio';
import type { T2 } from '../living/missions';
import type { Ground } from '../living/streets';
import { createMess } from '../paint/gear';
import type { MateId } from '../paint/people';
import { MATES } from '../paint/people';
import { Avatar, type Rig } from '../thazin/avatar';
import type { P2 } from '../trip/layout';
import { BARRELS, makeBowl, WALL_TOP, WALLS } from './props';

// Throwing things at each other for fun: water at Thingyan, snowballs in the
// cold season. The friends on the green play by themselves whenever the player
// is near; a bout is the same thing with the player in it and a clock.

export type Load = 'water' | 'snow';

/** The ground it is played on. `at` turns metres of the ground (stage side +z) into the world's. */
export interface Pitch { r: number; at(x: number, z: number): P2; from(x: number, z: number): P2; }

export interface ThrowHost {
  scene: THREE.Object3D;
  camera: THREE.Camera;
  ground: Ground;
  p: { x: number; y: number; z: number; heading?: number };
  /** Room to stand here: nothing of the festival's own is in the way. */
  room(x: number, z: number): boolean;
  shout(at: () => { x: number; y: number; z: number } | null, text: T2, who: string): void;
  /** The player has been hit. */
  onMe(load: Load): void;
}

export interface Bout { load: Load; left: number; /** Hits by the player's side and by the other; at Thingyan, given and taken. */ us: number; them: number; mine: number; water: number; }

const KIND = {
  water: { speed: 9.5, range: 6.2, wait: [1.6, 3.6], size: 0.5, drops: 9 },
  snow: { speed: 14.5, range: 13, wait: [1.5, 3.2], size: 0.36, drops: 1 },
} as const;
/** Bowls of water that can be thrown before going back to a barrel. */
export const BOWLS = 6;
const G = 9.8;
const WATER = new THREE.Color('#cfeaf8');
const WHITE = new THREE.Color('#ffffff');

const CRIES: Record<Load, { hit: T2[]; got: T2[] }> = {
  water: {
    hit: [['အေးလိုက်တာ!', 'So cold!'], ['ရွှဲသွားပြီ!', 'I’m soaked!'], ['ဟေး! ထပ်လောင်းစမ်း!', 'Hey! Do that again!'], ['နှစ်သစ်မှာ အေးချမ်းပါစေ!', 'A cool and peaceful new year!']],
    got: [['ရေစိုပြီ မဟုတ်လား!', 'Wet now, aren’t you!'], ['သင်္ကြန်ပဲ၊ စိတ်မဆိုးနဲ့!', 'It’s Thingyan, no hard feelings!']],
  },
  snow: {
    hit: [['အား! လည်ပင်းထဲ ဝင်သွားပြီ!', 'Ah! Down my neck!'], ['အေးခဲနေပြီ!', 'I’m frozen!'], ['ခဏနေဦး၊ ငါ မလုပ်ရသေးဘူး!', 'Wait, I wasn’t ready!']],
    got: [['ထိပြီ!', 'Got you!'], ['နှင်းလူရုပ် ဖြစ်သွားပြီ!', 'You look like the snowman!']],
  },
};

interface Player {
  id: MateId | 'me'; name: T2; voice: string; av: Avatar | null; side: number; eye: number;
  x: number; y: number; z: number; h: number;
  goal: P2; think: number; cool: number;
  /** Seconds into a throw, or null. The load leaves the hand at LETGO. */
  wind: number | null; aim: Player | null; way: { x: number; z: number } | null;
  daze: number; wet: number; vx: number; vz: number; pace: number;
}
interface Shot { x: number; y: number; z: number; vx: number; vy: number; vz: number; color: THREE.Color; by: Player; t: number; /** Drops of one bowl share this, so that a bowl counts once. */ bowl: { hit: Set<Player> }; }

const LETGO = 0.24;
const THROWN = 0.55;
const any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The arms in a throw, `t` seconds in; null is ready and waiting. */
export function swing(rig: Rig, t: number | null, load: Load, time: number) {
  const [left, right] = rig.arms[0].side < 0 ? [rig.arms[0], rig.arms[1]] : [rig.arms[1], rig.arms[0]];
  if (t === null) {
    const b = Math.sin(time * 3) * 0.05;
    right.shoulder.rotation.set(0.55 + b, 0, 0.12);
    right.elbow.rotation.x = 1.25;
    if (load === 'water') { left.shoulder.rotation.set(0.5 + b, 0, -0.1); left.elbow.rotation.x = 1.1; }
    return;
  }
  const back = Math.min(1, t / LETGO), on = Math.max(0, Math.min(1, (t - LETGO) / 0.13)), rest = Math.max(0, (t - 0.4) / 0.15);
  if (load === 'water') {
    // a scoop from low at the side, flung up and out
    right.shoulder.rotation.set(0.55 - back * 0.9 + on * 2.1 - rest * 1.1, 0, 0.2 - on * 0.2);
    right.elbow.rotation.x = 1.25 - back * 0.7 - on * 0.35 + rest * 1;
    rig.upper.rotation.y = -back * 0.5 + on * 0.85 - rest * 0.35;
    rig.upper.rotation.x -= on * (1 - rest) * 0.2;
  } else {
    // over the shoulder
    right.shoulder.rotation.set(0.55 + back * 2.25 - on * 1.9 - rest * 0.3, 0, back * 0.35 - on * 0.3);
    right.elbow.rotation.x = 1.25 + back * 0.4 - on * 1.4 + rest;
    left.shoulder.rotation.set(0.4 + back * 0.9 - on * 1.2, 0, 0);
    rig.upper.rotation.y = -back * 0.6 + on * 1.05 - rest * 0.45;
    rig.upper.rotation.x += back * 0.14 - on * 0.4 * (1 - rest);
  }
}

export function createThrowing(host: ThrowHost) {
  const { scene, camera, ground, p } = host;
  const mess = { water: createMess(scene, 0.062, true), snow: createMess(scene, 0.085, true) };
  const make = (id: MateId, side: number, i: number): Player => {
    const m = MATES[id];
    return { id, name: m.name, voice: m.name[0], av: null, side, eye: m.eye, x: 0, y: 0, z: 0, h: 0, goal: { x: 0, z: 0 }, think: i * 0.4, cool: 1 + i * 0.7, wind: null, aim: null, way: null, daze: 0, wet: 0, vx: 0, vz: 0, pace: 1.7 + (i % 3) * 0.3 };
  };
  const friends = [make('bobo', 1, 0), make('chaw', -1, 1), make('lone', 1, 2), make('zin', -1, 3), make('thuzar', 1, 4)];
  const me: Player = { ...make('ye', -1, 0), id: 'me', name: ['ကိုယ်', 'You'], voice: '' };
  let shots: Shot[] = [];
  let pitch: Pitch | null = null;
  let load: Load = 'water';
  let shown = false;
  let bout: Bout | null = null;
  let cry = 0;
  let clock = 0;
  const v = new THREE.Vector3();

  const chest = (q: Player) => q.y + 1.15;
  const walk = (x: number, z: number, y: number) => ground.walkable(x, z, y) && host.room(x, z);

  function place(q: Player, i: number) {
    const half = load === 'snow';
    const at = half ? pitch!.at((i % 3 - 1) * 2.7, q.side * 5) : pitch!.at(Math.cos(i * 1.26 + 0.5) * 4.2, Math.sin(i * 1.26 + 0.5) * 3.4);
    Object.assign(q, { x: at.x, z: at.z, y: ground.surface(at.x, at.z), goal: at, wind: null, daze: 0, wet: 0 });
  }

  function show(on: boolean, where: Pitch | null = pitch, what: Load = load) {
    if (on && shown && where === pitch && what === load) return;
    if (!on && !shown) return;
    shown = on;
    shots = [];
    mess.water.show(false);
    mess.snow.show(false);
    if (on) {
      pitch = where;
      load = what;
      mess[load].show(true);
    }
    friends.forEach((q, i) => {
      if (on && !q.av) {
        const av = q.av = new Avatar(MATES[q.id as MateId].look);
        av.act = (rig) => {
          if (q.daze > 0) { rig.upper.rotation.x -= 0.25; for (const a of rig.arms) { a.shoulder.rotation.set(1.5, 0, a.side * -0.35); a.elbow.rotation.x = 1.5; } return; }
          swing(rig, q.wind, load, clock + i);
        };
        av.who = q.voice;
        const bowl = makeBowl();
        bowl.name = 'bowl';
        av.hand.add(bowl);
        scene.add(av.root);
      }
      if (q.av) { q.av.root.visible = on; q.av.hand.getObjectByName('bowl')!.visible = load === 'water'; }
      if (on) place(q, i);
    });
  }

  /** Lets fly at `aim`, or straight along `way`. */
  function release(q: Player) {
    const k = KIND[load];
    const h = q.id === 'me' ? p.heading ?? 0 : q.h;
    const y = q.y + (load === 'snow' ? 1.62 : 1.2);
    const x = q.x - Math.sin(h) * 0.4 + Math.cos(h) * 0.22, z = q.z - Math.cos(h) * 0.4 - Math.sin(h) * 0.22;
    const bowl = { hit: new Set<Player>() };
    let tx: number, tz: number, ty: number;
    if (q.aim) {
      const d = Math.hypot(q.aim.x - x, q.aim.z - z), t = d / k.speed;
      // a throw is off by more the further it goes; the player's own goes where it is meant to
      const off = q.id === 'me' ? 0.1 : (1.05 - q.eye) * d * 0.17;
      const lead = q.id === 'me' ? 0.95 : q.eye;
      tx = q.aim.x + q.aim.vx * t * lead + (Math.random() - 0.5) * 2 * off;
      tz = q.aim.z + q.aim.vz * t * lead + (Math.random() - 0.5) * 2 * off;
      ty = chest(q.aim) + (Math.random() - 0.4) * 0.35;
    } else {
      const w = q.way ?? { x: -Math.sin(h), z: -Math.cos(h) };
      tx = x + w.x * k.range * 0.8; tz = z + w.z * k.range * 0.8; ty = q.y + 0.4;
    }
    const d = Math.max(0.6, Math.hypot(tx - x, tz - z)), t = d / k.speed;
    for (let i = 0; i < k.drops; i++) {
      const s = k.drops > 1 ? 0.75 : 0;
      shots.push({ x, y, z, vx: (tx - x) / t + (Math.random() - 0.5) * s * 2, vz: (tz - z) / t + (Math.random() - 0.5) * s * 2, vy: (ty - y) / t + G * t / 2 + (Math.random() - 0.4) * s * 1.6, color: load === 'water' ? WATER : WHITE, by: q, t: 0, bowl });
    }
    if (load === 'water') mess.water.spray(x, y, z, (tx - x) / d * 2, 0.7, (tz - z) / d * 2, WATER, 12);
    audio.play('curse.whoosh', { x, y, z }, { level: 0.3, rate: load === 'water' ? 0.9 : 1.3 });
    if (q.id === 'me' && bout && load === 'water') bout.water--;
  }

  function struck(q: Player, s: Shot) {
    if (s.bowl.hit.has(q)) return;
    s.bowl.hit.add(q);
    const back = Math.hypot(s.vx, s.vz) || 1;
    mess[load].spray(s.x, s.y, s.z, -s.vx / back * 0.6, 0.8, -s.vz / back * 0.6, s.color, load === 'water' ? 22 : 26);
    audio.play(load === 'water' ? 'fest.water' : 'fest.snow', { x: s.x, y: s.y, z: s.z });
    q.wet = 3;
    const mine = s.by.id === 'me';
    if (q.id === 'me') host.onMe(load);
    // a snowball in the face takes a moment to shake off
    else q.daze = load === 'snow' ? 0.9 : 0.45;
    if (bout) {
      if (mine) bout.mine++;
      if (load === 'snow') { if (s.by.side !== q.side) { if (s.by.side === me.side) bout.us++; else bout.them++; } }
      else if (mine) bout.us++; else if (q.id === 'me') bout.them++;
    }
    if (cry <= 0 && (mine || q.id === 'me' || Math.random() < 0.15)) {
      cry = 2.4;
      const who = q.id === 'me' ? s.by : q;
      if (who.id !== 'me') host.shout(() => (shown ? { x: who.x, y: who.y + 1.9, z: who.z } : null), any(q.id === 'me' ? CRIES[load].got : CRIES[load].hit), who.voice);
    }
  }

  function fly(dt: number) {
    const all = [...friends, me];
    shots = shots.filter((s) => {
      s.t += dt;
      const steps = Math.max(1, Math.ceil(dt * 14 / 0.3)), h = dt / steps;
      for (let i = 0; i < steps; i++) {
        s.vy -= G * h;
        s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
        for (const q of all) {
          if (q === s.by || (load === 'snow' && bout && q.side === s.by.side) || s.y < q.y || s.y > q.y + 1.78) continue;
          if (Math.hypot(q.x - s.x, q.z - s.z) < KIND[load].size) { struck(q, s); if (load === 'snow') return false; if (Math.random() < 0.6) return false; }
        }
        const g = ground.surface(s.x, s.z, s.y);
        const l = pitch!.from(s.x, s.z);
        const wall = load === 'snow' && WALLS.some((w) => Math.abs(l.x - w.x) < w.half && Math.abs(l.z - w.z) < 0.27) && s.y < g + WALL_TOP;
        if (s.y <= g || wall) {
          mess[load].spray(s.x, Math.max(g, s.y) + 0.04, s.z, 0, 0.6, 0, s.color, load === 'water' ? 3 : 8);
          if (load === 'snow' && Math.hypot(s.x - p.x, s.z - p.z) < 14) audio.play('fest.snow', { x: s.x, y: s.y, z: s.z }, { level: 0.25 });
          return false;
        }
      }
      return s.t < 4;
    });
    mess[load].update(dt, shots);
  }

  function think(q: Player, dt: number, inside: boolean) {
    const k = KIND[load];
    q.think -= dt;
    q.cool -= dt;
    q.daze = Math.max(0, q.daze - dt);
    // who to go for: the player gets their share, and more of it once they have joined in
    if (q.think <= 0) {
      q.think = 1.2 + Math.random() * 1.8;
      const foes = friends.filter((o) => o !== q && (load === 'water' ? true : o.side !== q.side));
      const near = foes.reduce((a, b) => (Math.hypot(b.x - q.x, b.z - q.z) < Math.hypot(a.x - q.x, a.z - q.z) ? b : a));
      const atMe = (bout ? load === 'water' || q.side !== me.side : inside) && Math.random() < (bout ? 0.5 : 0.22);
      q.aim = atMe ? me : Math.random() < 0.6 ? near : any(foes);
      for (let n = 0; n < 6; n++) {
        let at: P2;
        if (load === 'snow') {
          // between the shelter of a wall and the open
          const w = Math.random() < 0.55 ? any(WALLS.filter((o) => Math.sign(o.z) === q.side)) : null;
          at = w ? pitch!.at(w.x + (Math.random() - 0.5) * 2, w.z + q.side * (0.85 + Math.random() * 0.4)) : pitch!.at((Math.random() - 0.5) * 9, q.side * (1.6 + Math.random() * 4.6));
        } else {
          const a = Math.random() * 7, d = 1.5 + Math.random() * 3;
          at = Math.random() < 0.25 ? pitch!.at((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 8) : { x: q.aim.x + Math.cos(a) * d, z: q.aim.z + Math.sin(a) * d };
        }
        const l = pitch!.from(at.x, at.z);
        if (Math.hypot(l.x, l.z) < pitch!.r && walk(at.x, at.z, q.y)) { q.goal = at; break; }
      }
    }
    let far = 0;
    const left = Math.hypot(q.goal.x - q.x, q.goal.z - q.z);
    q.vx = q.vz = 0;
    if (left > 0.12 && q.daze <= 0) {
      const go = Math.min(left, q.pace * (bout ? 1.25 : 1) * (q.wind === null ? 1 : 0.35) * dt);
      const dx = (q.goal.x - q.x) / left, dz = (q.goal.z - q.z) / left;
      const x = q.x + dx * go, z = q.z + dz * go;
      const shoved = friends.some((o) => o !== q && Math.hypot(o.x - x, o.z - z) < 0.6 && Math.hypot(o.x - q.x, o.z - q.z) > Math.hypot(o.x - x, o.z - z)) || Math.hypot(p.x - x, p.z - z) < 0.6;
      if (!shoved && walk(x, z, q.y)) { q.x = x; q.z = z; far = go; if (dt) { q.vx = dx * go / dt; q.vz = dz * go / dt; } } else q.think = Math.min(q.think, 0.2);
    }
    q.y = ground.surface(q.x, q.z, q.y);
    const a = q.aim;
    const d = a ? Math.hypot(a.x - q.x, a.z - q.z) : Infinity;
    const want = a && d < k.range + 3 ? Math.atan2(-(a.x - q.x), -(a.z - q.z)) : far ? Math.atan2(-q.vx, -q.vz) : q.h;
    q.h += turn(want - q.h) * Math.min(1, dt * 7);
    if (q.wind === null && q.cool <= 0 && a && d < k.range && q.daze <= 0 && Math.abs(turn(want - q.h)) < 0.4) {
      q.wind = 0;
      q.cool = (k.wait[0] + Math.random() * (k.wait[1] - k.wait[0])) * 1.5;
    }
    wound(q, dt);
    drip(q, dt);
    q.av!.root.position.set(q.x, q.y, q.z);
    q.av!.root.rotation.y = q.h;
    q.av!.update(dt, far, dt ? far / dt : 0, false);
  }
  function wound(q: Player, dt: number) {
    if (q.wind === null) return;
    const before = q.wind;
    q.wind += dt;
    if (before < LETGO && q.wind >= LETGO) release(q);
    if (q.wind >= THROWN) q.wind = null;
  }
  function drip(q: Player, dt: number) {
    if (q.wet <= 0) return;
    q.wet -= dt;
    if (load === 'water' && Math.random() < dt * 9) mess.water.spray(q.x + (Math.random() - 0.5) * 0.4, q.y + 0.5 + Math.random() * 0.8, q.z + (Math.random() - 0.5) * 0.4, 0, -0.5, 0, WATER, 1);
  }

  /** Who the player means: whoever is nearest the pointer (or the middle of the view) and within reach. */
  function mark(x: number, y: number) {
    let best: Player | null = null, score = 0.75;
    for (const q of friends) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d > KIND[load].range + 1 || (load === 'snow' && q.side === me.side)) continue;
      v.set(q.x, chest(q), q.z).project(camera);
      if (v.z > 1) continue;
      const s = Math.hypot((v.x - x) * 0.8, (v.y - y) * 0.45) + d * 0.02;
      if (s < score) { score = s; best = q; }
    }
    return best;
  }

  return {
    friends, me, mark,
    get bout() { return bout; },
    get shown() { return shown; },
    get flying() { return shots.length; },
    show,
    start(what: Load, seconds: number) {
      load = what;
      friends.forEach(place);
      const at = pitch!.at(0, what === 'snow' ? -5 : -1);
      p.x = at.x;
      p.z = at.z;
      const face = pitch!.at(0, 5);
      p.heading = Math.atan2(-(face.x - at.x), -(face.z - at.z));
      bout = { load, left: seconds, us: 0, them: 0, mine: 0, water: BOWLS };
      me.cool = 0;
      me.wind = null;
    },
    stop() { const b = bout; bout = null; me.wind = null; return b; },
    /** Throws towards a point of the view, -1 to 1 each way. False if the bowl is empty or the arm still moving. */
    toss(x = 0, y = 0) {
      if (!bout || me.wind !== null || me.cool > 0 || (load === 'water' && bout.water <= 0)) return false;
      const a = mark(x, y);
      me.aim = a;
      if (a) me.way = null;
      else { v.set(x, 0, 0.5).unproject(camera).sub(camera.position).setY(0).normalize(); me.way = { x: v.x, z: v.z }; }
      const to = a ? { x: a.x - p.x, z: a.z - p.z } : me.way!;
      p.heading = Math.atan2(-to.x, -to.z);
      me.wind = 0;
      me.cool = load === 'water' ? 0.55 : 0.7;
      return true;
    },
    /** The nearest barrel, for whoever has run dry. */
    barrel() { return BARRELS.map(([x, z]) => pitch!.at(x, z)).reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b)); },
    pose: (rig: Rig) => swing(rig, me.wind, load, clock),
    update(dt: number) {
      if (!shown || !pitch) return;
      clock += dt;
      cry -= dt;
      if (dt > 0) { me.vx = (p.x - me.x) / dt; me.vz = (p.z - me.z) / dt; if (Math.hypot(me.vx, me.vz) > 9) me.vx = me.vz = 0; }
      me.x = p.x; me.y = p.y; me.z = p.z;
      me.cool -= dt;
      const l = pitch.from(p.x, p.z);
      const inside = Math.hypot(l.x, l.z) < pitch.r;
      friends.forEach((q) => think(q, dt, inside));
      wound(me, dt);
      drip(me, dt);
      fly(dt);
      if (!bout) return;
      if (load === 'water' && bout.water < BOWLS) {
        const b = this.barrel();
        if (Math.hypot(b.x - p.x, b.z - p.z) < 1.6) { bout.water = BOWLS; audio.play('fest.water', { x: b.x, y: p.y + 0.8, z: b.z }, { level: 0.35, rate: 0.8 }); }
      }
      bout.left -= dt;
    },
  };
}
export type Throwing = ReturnType<typeof createThrowing>;
