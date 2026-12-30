import * as THREE from 'three';
import { audio } from '../audio';
import type { MoodHost } from '../mood/types';
import type { Townsman } from '../open/people';
import type { P2 } from '../trip/layout';
import { at, ease, gripped, Jolt, pose, Puppet, STAND, type Blow, type Key } from './body';
import type { Fort } from './fort';
import { GUARD, MOVES, type MoveName } from './fighter';
import { ALONG, FENCE_R, MATES, SITES, type CurseState, type Role } from './rules';
import { GREEN } from './scene';
import { CROUCH, type Pack, type Prey, type Turned } from './turned';

// Those who have been given back and now stand with the player at night: two
// who fight hand to hand, the smith with his hammer, one with a slingshot, a
// healer by the lamps, and a carpenter who keeps the fences up. By day the
// village's own routine has them.

const HP: Record<Role, number> = { fighter: 4, smith: 6, sling: 3, healer: 3, builder: 4 };
/** Seconds between blows. */
const WAIT: Record<Role, number> = { fighter: 1.5, smith: 2.3, sling: 3, healer: 9, builder: 2 };
/** Seconds on their knees before they are up again by themselves. */
const DOWN = 16;
const DRAW = 0.55;
const shooting: Key[] = [
  { t: 0, p: GUARD },
  { t: DRAW * 0.7, p: pose(STAND, { yaw: -0.9, twist: -0.25, lean: 0.02, l: [-0.12, 1.45, -0.52], ld: [0, 1, 0], r: [0.2, 1.46, -0.02], rd: [0, 0.2, -1], fl: [-0.12, 0, -0.22], fr: [0.16, 0, 0.24] }) },
  { t: DRAW, p: pose(STAND, { yaw: -0.95, twist: -0.3, lean: 0, l: [-0.12, 1.47, -0.54], ld: [0, 1, 0], r: [0.24, 1.48, 0.1], rd: [0, 0.2, -1], fl: [-0.12, 0, -0.22], fr: [0.16, 0, 0.24] }) },
  { t: DRAW + 0.05, hard: true, p: pose(STAND, { yaw: -0.9, twist: -0.4, lean: 0.02, l: [-0.12, 1.45, -0.53], ld: [0, 1, 0], r: [0.36, 1.44, 0.24], rd: [0, 0.2, -1], fl: [-0.12, 0, -0.22], fr: [0.16, 0, 0.24] }) },
  { t: DRAW + 0.5, p: GUARD },
];

export interface Mate extends Prey {
  readonly t: Townsman;
  readonly role: Role;
  hp: number;
  /** Seconds left on their knees. */
  down: number;
}
interface Inner extends Mate {
  cool: number;
  act: { name: MoveName | 'shoot'; t: number; at: Turned; done: boolean } | null;
  next: number;
  jolt: Jolt;
  puppet: Puppet | null;
  tool: THREE.Object3D | null;
  toolOn: THREE.Object3D | null;
  alert: number;
  side: number;
  sideT: number;
  mending: boolean;
  post: P2;
}

export interface BandHost {
  host: MoodHost;
  pack: Pack;
  fort: Fort;
  s: CurseState;
  healed(id: string): boolean;
  /** A companion's blow lands. */
  land(z: Turned, dmg: number, b: Blow): void;
  /** Struck by one of them, over there. */
  hurt(m: Mate, x: number, z: number): void;
  onDown(m: Mate): void;
  /** The siege is on. */
  siege(): boolean;
  /** The lamps are out: there is nowhere to stand back to. */
  broken(): boolean;
}

export function createBand(o: BandHost) {
  const { host, pack, fort, s } = o;
  const { p, world, folk, scene } = host;
  const list: Inner[] = [];
  let on = false;
  let clock = 0;

  const wood = new THREE.MeshStandardMaterial({ color: '#5a3d22', roughness: 0.8 });
  const iron = new THREE.MeshStandardMaterial({ color: '#4a4d52', roughness: 0.45, metalness: 0.7 });
  function tool(role: Role) {
    const g = new THREE.Group();
    g.quaternion.copy(gripped);
    const stick = (r: number, l: number, y: number, m = wood) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, l, 8), m); q.position.y = y; q.castShadow = true; g.add(q); return q; };
    if (role === 'smith') { stick(0.02, 0.8, 0.26); const h = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.24), iron); h.position.y = 0.66; h.castShadow = true; g.add(h); }
    else if (role === 'sling') { stick(0.014, 0.18, 0.04); for (const k of [-1, 1]) { const q = stick(0.01, 0.13, 0.18); q.position.x = k * 0.035; q.rotation.z = -k * 0.45; } }
    else if (role === 'healer') stick(0.018, 1.15, 0.2);
    else stick(0.024, 0.95, 0.3);
    return g;
  }

  // ----- Stones on their way
  const stones = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 5), new THREE.MeshStandardMaterial({ color: '#8a8478' })); m.visible = false; scene.add(m); return { m, from: new THREE.Vector3(), to: null as Turned | null, t: 0, last: 1 }; });

  const POST: Record<string, [number, number]> = { tz8: [0.15, 9.3], tz9: [Math.PI, 9.6], tz7: [2.2, 6.4], kyaw: [-1.2, 6.8], tz1: [-2.4, 8.6], nl2: [1.75, 9.3] };
  function make(t: Townsman, role: Role): Inner {
    const [a, r] = POST[t.r.id] ?? [0, 9];
    return {
      t, role, hp: HP[role], down: 0, cool: 0, act: null, next: 0, jolt: new Jolt(), puppet: null, tool: null, toolOn: null, alert: 0, side: 1, sideT: 0, mending: false,
      post: host.clear({ x: GREEN.x + Math.cos(a) * r, z: GREEN.z + Math.sin(a) * r }),
      get x() { return t.x; }, get z() { return t.z; }, get y() { return t.y; },
      get up() { return on && this.down <= 0 && !pack.allies.has(t); },
      struck(z) {
        const d = Math.hypot(t.x - z.t.x, t.z - z.t.z) || 1;
        const x = (t.x - z.t.x) / d, y = (t.z - z.t.z) / d;
        this.hp -= z.kind === 'heavy' ? 2 : 1;
        const sn = Math.sin(t.heading), c = Math.cos(t.heading), ahead = -(x * sn + y * c), right = x * c - y * sn;
        this.jolt.push(ahead * 6, right * 6, -right * 5 + 2);
        if (this.act && !this.act.done) this.act = null;
        go(this, x * 0.2, y * 0.2);
        o.hurt(this, x, y);
        if (this.hp <= 0) { this.hp = 0; this.down = DOWN; this.act = null; o.onDown(this); }
      },
    };
  }
  /** Everyone who has been given back and has something to offer. */
  function call() {
    for (const [id, role] of MATES) {
      if (list.some((m) => m.t.r.id === id) || !o.healed(id)) continue;
      const t = folk.all.find((q) => q.r.id === id);
      if (t) list.push(make(t, role));
    }
  }
  const along = () => (s.stay ? [] : list.filter((m) => m.role === 'fighter' || m.role === 'smith' || m.role === 'sling').slice(0, ALONG));

  const ok = (x: number, z: number, y: number) => world.walkable(x, z, y) && Math.abs(world.surface(x, z, y) - y) < 0.7;
  function go(m: Inner, x: number, z: number) { const { t } = m; if (ok(t.x + x, t.z + z, t.y)) { t.x += x; t.z += z; t.y = world.surface(t.x, t.z, t.y); return true; } return false; }
  function put(m: Inner, q: P2) { const c = host.clear(q); m.t.x = c.x; m.t.z = c.z; m.t.y = world.surface(c.x, c.z); m.t.indoors = false; m.t.route = null; m.act = null; }
  const turnTo = (t: Townsman, h: number, k: number) => { t.heading += Math.atan2(Math.sin(h - t.heading), Math.cos(h - t.heading)) * Math.min(1, k); };
  const face = (t: Townsman, q: P2, k: number) => turnTo(t, Math.atan2(-(q.x - t.x), -(q.z - t.z)), k);
  function step(m: Inner, to: P2, speed: number, dt: number) {
    const { t } = m;
    const d = Math.min(speed * dt, Math.hypot(to.x - t.x, to.z - t.z));
    if (d < 1e-4) return 0;
    const want = Math.atan2(-(to.x - t.x), -(to.z - t.z));
    m.sideT -= dt;
    for (const turn of m.sideT > 0 ? [0.9, 1.5, 0, 2.2] : [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const h = want + turn * m.side, x = -Math.sin(h) * d, z = -Math.cos(h) * d;
      if (list.some((q) => q !== m && Math.hypot(q.t.x - t.x - x, q.t.z - t.z - z) < Math.min(0.7, Math.hypot(q.t.x - t.x, q.t.z - t.z)))) continue;
      if (Math.hypot(p.x - t.x - x, p.z - t.z - z) < Math.min(0.9, Math.hypot(p.x - t.x, p.z - t.z))) continue;
      if (!go(m, x, z)) continue;
      if (turn && m.sideT <= 0) { m.side = turn > 0 ? m.side : -m.side; m.sideT = 0.8; }
      turnTo(t, h, dt * 8);
      return d;
    }
    return 0;
  }

  const fair = (z: Turned) => !z.t.indoors && !['down', 'healing', 'turning', 'rise', 'still'].includes(z.mode);
  /** The one to deal with: near this companion, and not too far from where they belong. */
  function foe(m: Inner, home: P2, near: number, range: number) {
    let best: Turned | null = null, k = Infinity;
    for (const z of pack.list) {
      if (!fair(z)) continue;
      const d = Math.hypot(z.t.x - m.x, z.t.z - m.z);
      // whoever holds the player comes first, then those at the lamps
      const lit = z.siege !== null && Math.hypot(z.t.x - GREEN.x, z.t.z - GREEN.z) < FENCE_R;
      const w = d - (z.mode === 'hold' ? 8 : 0) - (z.prey === m ? 2 : 0) - (lit ? 3 : 0);
      if (d < (lit ? 26 : z.mode === 'batter' ? 14 : near) && Math.hypot(z.t.x - home.x, z.t.z - home.z) < range && w < k) { k = w; best = z; }
    }
    return best;
  }

  function think(m: Inner, dt: number, i: number, following: boolean) {
    const { t } = m;
    m.cool = Math.max(0, m.cool - dt);
    m.mending = false;
    if (m.act) {
      const a = m.act;
      a.t += dt;
      face(t, a.at.t, dt * 12);
      const d = Math.hypot(a.at.t.x - t.x, a.at.t.z - t.z) || 1;
      if (a.name === 'shoot') {
        if (!a.done && a.t > DRAW) {
          a.done = true;
          const q = stones.find((k) => !k.to);
          if (q) { q.from.set(t.x - Math.sin(t.heading) * 0.5, t.y + 1.47, t.z - Math.cos(t.heading) * 0.5); q.to = a.at; q.t = 0; q.last = Math.max(0.12, d / 26); q.m.visible = true; }
          audio.play('curse.whoosh', { x: t.x, y: t.y + 1.4, z: t.z }, { rate: 1.6, level: 0.7 });
        }
        if (a.t > DRAW + 0.5) m.act = null;
        return 0;
      }
      const mv = MOVES[a.name];
      let moved = 0;
      if (a.t < mv.to && d > 1.25) { const l = dt * 1.6; if (go(m, (a.at.t.x - t.x) / d * l, (a.at.t.z - t.z) / d * l)) moved = l; }
      if (!a.done && a.t >= (mv.from + mv.to) / 2) {
        a.done = true;
        audio.play('curse.whoosh', { x: t.x, y: t.y + 1.2, z: t.z }, { level: 0.6 });
        if (d < 2.35 && fair(a.at)) {
          const x = (a.at.t.x - t.x) / d, z = (a.at.t.z - t.z) / d, n = Math.hypot(1, mv.drive * 0.6);
          const bx = (x + z * mv.drive * 0.6) / n, bz = (z - x * mv.drive * 0.6) / n;
          o.land(a.at, m.role === 'smith' ? 2 : 1, { x: bx, z: bz, power: m.role === 'smith' ? 4 : 2.6, y: mv.y, up: mv.up });
        }
      }
      if (a.t >= mv.keys[mv.keys.length - 1].t) m.act = null;
      return moved;
    }
    // where this one belongs just now
    const h = p.heading, k = i ? 1 : -1;
    const home: P2 = following ? { x: p.x + Math.sin(h) * 1.5 + Math.cos(h) * k * 1.4, z: p.z + Math.cos(h) * 1.5 - Math.sin(h) * k * 1.4 } : m.post;
    if (following && Math.hypot(t.x - p.x, t.z - p.z) > 26 && host.afoot()) { put(m, { x: p.x + Math.sin(h) * 4 + Math.cos(h) * k, z: p.z + Math.cos(h) * 4 - Math.sin(h) * k }); return 0; }
    if (m.role === 'builder' && o.siege()) {
      const w = fort.worst();
      if (w) {
        const q = SITES[w.i], to = { x: GREEN.x + Math.cos(q.a) * (FENCE_R - 1), z: GREEN.z + Math.sin(q.a) * (FENCE_R - 1) };
        if (Math.hypot(to.x - t.x, to.z - t.z) < 0.7) { face(t, w.at, dt * 6); m.mending = true; s.sound[w.i] = Math.min(1, s.sound[w.i] + dt * 0.025); return 0; }
        return step(m, to, 3, dt);
      }
    }
    const shot = m.role === 'sling';
    // in a siege everyone minds the lamps, those at the player's side too
    const beside = following && !(o.siege() && Math.hypot(p.x - GREEN.x, p.z - GREEN.z) < 20);
    const z = m.role === 'healer' ? foe(m, m, 1.8, 3) : foe(m, beside ? p : GREEN, shot ? 15 : beside ? 8 : 9, shot ? 16 : beside ? 9 : FENCE_R + 3.5);
    m.alert += ((z ? 1 : 0) - m.alert) * Math.min(1, dt * 5);
    if (z) {
      const d = Math.hypot(z.t.x - t.x, z.t.z - t.z);
      if (shot && d > 2.2) {
        face(t, z.t, dt * 7);
        if (m.cool <= 0) { m.act = { name: 'shoot', t: 0, at: z, done: false }; m.cool = 1.4 * WAIT.sling + Math.random(); }
        return 0;
      }
      // through the fence with the end of the stick, if it is close enough
      const cut = fort.between(t, z.t);
      if (d > (cut ? 2.1 : 1.7)) return step(m, fort.way(t, z.t), d > 4 ? 3.6 : 2.7, dt);
      face(t, z.t, dt * 9);
      if (m.cool <= 0) { m.act = { name: m.role === 'smith' ? 'down' : (['across', 'back'] as const)[m.next++ % 2], t: 0, at: z, done: false }; m.cool = 1.3 * WAIT[shot ? 'fighter' : m.role] * (0.85 + Math.random() * 0.4); }
      return 0;
    }
    const d = Math.hypot(home.x - t.x, home.z - t.z);
    if (d > (following ? 1.1 : 0.4)) return step(m, fort.way(t, home), following ? Math.min(5.4, 1.4 + d * 0.9) : d > 5 ? 3 : 1.6, dt);
    turnTo(t, following ? p.heading : Math.atan2(-(m.post.x - GREEN.x), -(m.post.z - GREEN.z)), dt * 2);
    return 0;
  }

  function show(m: Inner, dt: number, moved: number) {
    const a = m.t.avatar!;
    if (m.toolOn !== a.root) { m.tool = tool(m.role); (m.role === 'sling' ? a.leftHand : a.hand).add(m.tool); m.toolOn = a.root; }
    m.tool!.visible = true;
    m.jolt.update(dt);
    a.haunted = 0;
    a.work = m.mending ? 'hand' : 'none';
    a.root.position.set(m.t.x, m.t.y, m.t.z);
    a.root.rotation.set(0, m.t.heading, 0, 'YXZ');
    a.act = (rig) => {
      const q = m.puppet?.rig.root === rig.root ? m.puppet : (m.puppet = new Puppet(rig));
      if (m.down > 0) {
        const base = q.snap();
        q.set(CROUCH);
        q.blend(base, 1 - ease(Math.min((DOWN - m.down) / 0.5, m.down / 0.9)));
      } else if (m.act) {
        const base = q.snap();
        const keys = m.act.name === 'shoot' ? shooting : MOVES[m.act.name].keys;
        q.set(at(keys, m.act.t));
        q.blend(base, 1 - ease(Math.min(m.act.t / 0.1, (keys[keys.length - 1].t - m.act.t) / 0.15)));
      } else if (m.alert > 0.05 && !m.mending) {
        const base = q.snap();
        const v = dt > 0 ? moved / dt : 0;
        q.set(GUARD, v < 0.4);
        q.blend(base, 1 - m.alert, v < 0.4 ? 1 - m.alert : 1);
      }
      if (!m.jolt.still) m.jolt.apply(rig);
    };
    a.update(dt, moved, dt > 0 ? moved / dt : 0, false);
  }

  function dismiss() {
    on = false;
    for (const m of list) {
      pack.mates.delete(m.t);
      const a = m.t.avatar;
      if (a) { a.act = null; a.work = 'none'; }
      if (m.tool) m.tool.visible = false;
      m.act = null;
      m.down = 0;
      m.hp = HP[m.role];
      if (!pack.allies.has(m.t)) folk.release(m.t);
    }
  }

  return {
    list: list as Mate[],
    /** Those at the player's side, who are not to be sent elsewhere. */
    get along() { return on ? along().map((m) => m.t) : []; },
    get following() { return on ? along().length : 0; },
    get able() { return list.some((m) => m.role !== 'healer' && m.role !== 'builder'); },
    has: (role: Role) => list.find((m) => m.role === role && m.up) ?? null,
    /** Joins at once, in the middle of a night. */
    join() { if (on) { call(); for (const m of list) if (!pack.mates.has(m.t)) pack.mates.add(m.t); } },
    /** Helped up. */
    lift(m: Mate) { if (m.down > 0.9) m.down = 0.9; },
    /** `night` while the curse is out; `frozen` while someone is speaking. */
    update(dt: number, night: boolean, frozen: boolean) {
      clock += dt;
      if (night && !on) {
        on = true;
        call();
        const with_ = along();
        for (const m of list) {
          pack.mates.add(m.t);
          m.hp = HP[m.role];
          // those already in sight walk; the rest are where they should be
          if (!m.t.avatar?.root.visible || m.t.indoors) put(m, with_.includes(m) && host.afoot() ? { x: p.x + 3, z: p.z + 3 } : m.post);
          m.t.route = null;
        }
      }
      if (!night && on) dismiss();
      if (!on) return;
      const with_ = along();
      const healer = list.find((m) => m.role === 'healer');
      for (const m of list) {
        if (pack.allies.has(m.t) || pack.list.some((z) => z.t === m.t)) { if (m.tool) m.tool.visible = false; continue; }
        const step_ = frozen ? 0 : dt;
        let moved = 0;
        if (m.down > 0) {
          m.down = Math.max(0, m.down - step_ * (healer && healer.down <= 0 ? 1.8 : 1));
          if (m.down <= 0) m.hp = HP[m.role];
        } else if (step_) {
          moved = think(m, step_, with_.indexOf(m), with_.includes(m));
          // the healer sees to them between one fight and the next
          if (healer && healer.down <= 0) m.hp = Math.min(HP[m.role], m.hp + dt * 0.12);
        }
        if (m.t.avatar?.root.visible) show(m, step_, moved);
      }
      for (const q of stones) {
        if (!q.to) continue;
        q.t += frozen ? 0 : dt;
        const k = Math.min(1, q.t / q.last), z = q.to.t;
        q.m.position.set(q.from.x + (z.x - q.from.x) * k, q.from.y + (z.y + 1.5 - q.from.y) * k + Math.sin(k * Math.PI) * 0.12, q.from.z + (z.z - q.from.z) * k);
        if (k < 1) continue;
        const d = Math.hypot(z.x - q.from.x, z.z - q.from.z) || 1;
        if (fair(q.to)) o.land(q.to, 2, { x: (z.x - q.from.x) / d, z: (z.z - q.from.z) / d, power: 3.4, y: 1.5, up: 0.05 });
        q.to = null;
        q.m.visible = false;
      }
    },
  };
}
export type Band = ReturnType<typeof createBand>;
