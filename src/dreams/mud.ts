import * as THREE from 'three';
import type { MoodHost } from '../mood/types';
import type { PaintRun, Special } from '../paint';
import { TEAMS } from '../paint/arena';
import { CAMP } from '../paint/camp';
import { soak } from '../paint/gear';
import { LEVELS, type Level } from '../paint/levels';
import { ELDERS, nameOf, type ElderId, type MateId } from '../paint/people';
import { override } from '../sky/state';
import type { Avatar } from '../thazin/avatar';
import type { Grandpa } from './grandpa';
import type { Captions } from './scenes';
import type { DreamState } from './state';
import { CROW, drawn, FIGHT, gathered, lostAgain, rematch, victory } from './words';

// The dream of the mud fight. Every time his ship came home he threw mud with
// the village children, and seven years running four of them beat him. They are
// old men now, and it is paint (src/paint) instead of mud: Grandpa, the player
// and two friends against the four. Each time it is lost the four get a little
// slower, so that sooner or later he has his victory.

const AGAIN = 5_000;
/** How long he dances before anyone can get a word in, and how long they crow. */
const DANCE = 7.5, CROWING = 3.6;
const TITLE = FIGHT.title;

/** Gentle from the start, and gentler with every defeat and every year he was given. */
function levelFor(losses: number, help: number): Level {
  const k = Math.min(3, losses);
  return { ...LEVELS[2], blue: 4, gold: 4, wild: 1.8 + k * 0.35 + help * 4, slow: 0.9 + k * 0.25, rest: 1.8 + k * 0.2, run: (0.85 - k * 0.05) * (1 - help), sight: 36 - k * 3, body: 0.56 + k * 0.03, pull: 4.8 + k * 0.6, shown: Infinity, marks: true };
}

export function createMud(host: MoodHost, grandpa: Grandpa, words: Captions, paint: PaintRun, s: DreamState, keep: () => void, come: () => void, done: () => void) {
  const { world } = host;
  let phase: 'off' | 'fade' | 'meet' | 'match' | 'dance' | 'crow' | 'talk' = 'off';
  let t = 0;
  let crowed = 0;
  let next: (() => void) | null = null;
  let marks: THREE.Group[] = [];

  // ----- Where everyone stands, in the sun in front of the awning
  const four = ELDERS.map((id, i) => ({ id, x: CAMP.x - 1.9 + i * 1.05, z: CAMP.z - 2.9 + (i === 1 || i === 2 ? 0.25 : 0) }));
  const ME = { x: CAMP.x + 3, z: CAMP.z - 4.3 }, HIM = { x: CAMP.x + 1.9, z: CAMP.z - 3.7 };
  const MIDDLE = { x: CAMP.x - 0.3, z: CAMP.z - 3.3 };
  const ground = (x: number, z: number) => world.surface(x, z);
  const turn = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(a.x - b.x, a.z - b.z);
  const body = (id: ElderId) => paint.bodyOf(id);

  function wipe() { for (const m of marks) m.removeFromParent(); marks = []; }
  function splash(b: Avatar, color: string) { for (const [a, h] of [[0.2, 1.3], [-0.7, 1.12], [0.9, 1.2]]) marks.push(soak(b.upper, a, h, color)); }
  /** Everyone to their places, before it or after it. */
  function gather() {
    const h = host.game.minutes % 1440 / 60;
    override.hour = h < 8 || h > 16.5 ? 10 : null;
    host.dismount();
    host.setPose(ME.x, ME.z, turn(ME, MIDDLE));
    // on his own two feet, and not after the player
    grandpa.away();
    grandpa.place(HIM.x, HIM.z, turn(HIM, MIDDLE));
  }
  function leave() { phase = 'off'; wipe(); grandpa.body.act = null; override.hour = null; for (const e of four) body(e.id).root.visible = false; grandpa.follow(); }

  const kind = () => (s.done.includes('mud') ? null : host.stakes ?? null);
  const wager = () => { const k = kind(); return k && { risk: k.risk('dream'), note: k.say('dream', 0), ok: k.enough('dream') }; };
  const choices = { play, later: leave, wager };

  function start() {
    if (phase !== 'off') return;
    phase = 'fade';
    host.behindFade(() => {
      if (!s.along) come();
      gather();
      phase = 'meet';
      t = 0;
    });
  }
  function play() {
    const k = kind();
    if (k && !k.enough('dream')) { host.toast(['အသက်နှစ် မလောက်တော့ဘူး', 'Not enough years left to stake'], false); leave(); return; }
    phase = 'match';
    override.hour = null;
    wipe();
    const mates: MateId[] = ['thet', 'bobo', 'chaw'];
    const x: Special = {
      level: levelFor(s.mud ?? 0, host.stakes?.help() ?? 0),
      teams: { blue: mates, gold: [...ELDERS] },
      title: TITLE, sub: FIGHT.sub,
      over(r) {
        const won = r.won === 'blue';
        let line = '';
        if (won) {
          const prize = kind()?.prize('dream', 0) ?? AGAIN;
          host.earn(prize, ['ရွှံ့ပစ်ပွဲဆု', 'The mud fight prize']);
        } else if (r.won) {
          line = kind()?.lose('dream') ?? '';
          s.mud = (s.mud ?? 0) + 1;
          keep();
        }
        paint.home(() => {
          gather();
          for (const e of four) if (r.painted.includes(e.id)) splash(body(e.id), TEAMS.blue.paint);
          if (r.painted.includes('thet')) splash(grandpa.body, TEAMS.gold.paint);
          t = 0;
          crowed = 0;
          if (won) { phase = 'dance'; next = () => (s.done.includes('mud') ? host.say(rematch(choices)) : host.say(victory(done))); words.say(FIGHT.dance); } else if (r.won) { phase = 'crow'; next = () => host.say(lostAgain(s.mud ?? 1, line, r.joined, choices)); } else { phase = 'crow'; crowed = 9; next = () => host.say(drawn(choices)); }
          host.persist();
        });
      },
      left() {
        const said = kind()?.lose('dream');
        if (said) host.toast(['ပွဲက ထွက်လိုက်တယ်', said], false);
        gather();
        leave();
      },
    };
    grandpa.away();
    paint.play(x);
  }

  /** As an eight-year-old does, with the knees of ninety-nine. */
  const dance: NonNullable<Avatar['act']> = ({ body: b, upper, head, arms, legs }) => {
    const beat = t * 8.2, hop = Math.abs(Math.sin(beat / 2));
    b.position.y += hop * 0.13;
    upper.rotation.z = Math.sin(beat / 2) * 0.16;
    upper.rotation.y = Math.sin(beat / 4) * 0.5;
    head.rotation.z = -Math.sin(beat / 2) * 0.2;
    for (const a of arms) { a.shoulder.rotation.set(2.5 + Math.sin(beat + a.side) * 0.3, 0, a.side * (0.45 + 0.25 * Math.sin(beat / 2 + a.side))); a.elbow.rotation.x = 0.5 + 0.4 * Math.sin(beat + a.side * 1.5); }
    legs.forEach((l, i) => { const k = Math.max(0, Math.sin(beat / 2 + i * Math.PI)); l.hip.rotation.x += k * 0.75; l.knee.rotation.x -= k * 1.1; });
  };

  return {
    start,
    get on() { return phase !== 'off'; },
    /** The scene under the awning, and not the match. */
    get staged() { return phase !== 'off' && phase !== 'match'; },
    get begun() { return s.mud !== undefined; },
    over() { if (phase !== 'off') leave(); },
    /** Along the street behind the awning, and where she is watched from. */
    leaving: { at: { x: CAMP.x + 1.2, z: CAMP.z + 7 }, to: { dx: -1, dz: 0 }, eye: () => new THREE.Vector3(CAMP.x - 0.6, ground(CAMP.x, CAMP.z + 2.4) + 1.6, CAMP.z + 2.3) },

    update(dt: number) {
      if (phase === 'off' || phase === 'match' || paint.on) return;
      t += dt;
      const away = phase === 'fade';
      for (const e of four) {
        const b = body(e.id);
        b.root.visible = !away;
        if (away) continue;
        b.work = 'none';
        // he does not stir here either
        b.act = null;
        b.root.position.set(e.x, ground(e.x, e.z), e.z);
        b.root.rotation.set(0, turn(e, { x: CAMP.x + 0.4, z: CAMP.z - 6 }), 0);
        if (e.id !== 'kyi' || phase !== 'meet') b.update(dt, 0, 0, false); else b.update(dt * 0.02, 0, 0, false);
      }
      grandpa.body.act = phase === 'dance' ? dance : null;
      if (phase === 'meet' && t > 1.3) {
        phase = 'talk';
        const first = s.mud === undefined;
        s.mud ??= 0;
        keep();
        host.say(first ? gathered(choices) : rematch(choices));
      }
      if (phase === 'crow' && crowed < 3 && t > 0.4 + crowed * 0.35) {
        const e = four[[0, 1, 3][crowed++]];
        body(e.id).react('laugh', 3);
        paint.shout(() => new THREE.Vector3(e.x, ground(e.x, e.z) + 2.02, e.z), CROW[Math.min(2, (s.mud ?? 1) - 1)], 3, nameOf(e.id));
      }
      if (next && ((phase === 'dance' && t > DANCE && !words.busy) || (phase === 'crow' && t > (crowed > 3 ? 1.2 : CROWING)))) { const f = next; next = null; phase = 'talk'; f(); }
    },

    view(cam: THREE.PerspectiveCamera) {
      if (phase === 'fade') return;
      const y = ground(CAMP.x, CAMP.z - 3);
      if (phase === 'dance') {
        const k = THREE.MathUtils.smoothstep(t, 0, DANCE);
        // with the four of them behind, who have to watch
        cam.position.set(CAMP.x + 0.9 + k * 0.4, y + 1.5 - k * 0.25, CAMP.z - 7 + k * 0.3);
        cam.lookAt(HIM.x - 0.7, y + 1.1, HIM.z);
        return;
      }
      // low enough that the words under them hide nobody's face
      cam.position.set(CAMP.x - 1.3, y + 1.62, CAMP.z - 6.3);
      cam.lookAt(CAMP.x + 0.35, y + 1, CAMP.z - 2.9);
    },
    debug: { get phase() { return phase; }, play, levelFor },
  };
}
