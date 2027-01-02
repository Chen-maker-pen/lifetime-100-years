import * as THREE from 'three';
import type { MoodHost } from '../mood/types';
import { override } from '../sky/state';
import type { Grandpa } from './grandpa';
import type { Captions } from './scenes';
import type { DreamState } from './state';
import { ALONG, empty, mayI, struck, toldAt } from './words';

// The dream of the bell. The search for it is the open world's main story
// (src/living/bell.ts), which begins here at the empty frame with Grandpa
// looking up at it; he comes along, and has something to say at each step.
// When it is home again and the village has had its three strokes, he asks for
// a turn himself: two, a pause, and one. Somebody across the river knows what
// that means, though he says his hand slipped.

/** Seconds from the start at which he strikes, and when the last of it has died away. */
const STROKES = [1.6, 3.5, 7.4], SILENT = 12.5;
const NEAR = 45;

export function createBell(host: MoodHost, grandpa: Grandpa, words: Captions, s: DreamState, keep: () => void, come: () => void, done: () => void) {
  const { world, p } = host;
  const { ctx, bell } = host.tale;
  const story = () => ctx.s.missions.bell;
  let phase: 'off' | 'fade' | 'look' | 'ask' | 'strike' | 'talk' | 'after' = 'off';
  let t = 0, hit = 0, quiet = 0;
  /** The village has been asked to stay. */
  let kept = false;

  // ----- The place, in the frame's own directions: the log is on the +z side, the pagoda towards +x
  const scene = new THREE.Object3D();
  const at = (x: number, z: number, up = 0) => { const q = scene.localToWorld(new THREE.Vector3(x, 0, z)); q.y = world.surface(q.x, q.z) + up; return q; };
  scene.position.set(bell.frame.x, 0, bell.frame.z);
  scene.rotation.y = bell.turn;
  scene.updateMatrixWorld();
  const turned = (x: number, z: number) => Math.atan2(-(bell.frame.x - at(x, z).x), -(bell.frame.z - at(x, z).z));
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), a = new THREE.Vector3();

  function stand(mine: [number, number], his: [number, number]) {
    host.dismount();
    const m = at(...mine), g = at(...his);
    host.setPose(m.x, m.z, turned(...mine));
    grandpa.place(g.x, g.z, turned(...his));
  }
  /** His turn, with the village still there. */
  function turn() {
    phase = 'fade';
    host.behindFade(() => {
      bell.stay(kept = true);
      const h = (host.game.minutes % 1440) / 60;
      if (h < 18.2 || h > 22) override.hour = 19;
      stand([1.15, 2.3], [-0.15, 2.9]);
      phase = 'ask';
      t = 0;
    });
  }
  function start() {
    if (!s.along) come();
    const m = story();
    hit = 0;
    if (!m) {
      phase = 'fade';
      host.behindFade(() => { stand([0.75, 2.6], [-0.35, 2.3]); phase = 'look'; t = 0; });
    } else if (m.end) {
      if (!s.done.includes('bell')) turn();
      else host.behindFade(() => { stand([0.75, 2.6], [-0.35, 2.3]); grandpa.follow(); });
    } else {
      ctx.s.tracked = 'bell';
      ctx.keep();
    }
  }

  return {
    start,
    /** One stroke, the villagers kept there with their lamps, and a place by the frame: facing it, and as a point this high up. */
    strike: () => bell.ring(),
    crowd: (on: boolean) => bell.stay(on),
    spot(x: number, z: number, up = 0) { const v = at(x, z, up); return { x: v.x, z: v.z, h: turned(x, z), v }; },
    get on() { return phase !== 'off'; },
    get begun() { return !!story(); },
    /** The way she goes, past the lamps and away, and where she is watched from. */
    get leaving() { const f = at(-1.5, -6.2), e = at(-9, -7.2), d = Math.hypot(e.x - f.x, e.z - f.z); return { at: { x: f.x, z: f.z }, to: { dx: (e.x - f.x) / d, dz: (e.z - f.z) / d }, eye: at(-2.4, -2.2, 1.75) }; },
    /** Everyone may go home. */
    over() { if (phase === 'off') return; phase = 'off'; bell.stay(kept = false); override.hour = null; grandpa.follow(); },

    update(dt: number, idle: boolean) {
      t += dt;
      if (phase === 'off') {
        const m = story();
        if (!m || !idle || !s.along || !grandpa.here || host.reading() || !host.free() || words.busy) { quiet = 0; return; }
        quiet += dt;
        if (quiet < 0.9) return;
        quiet = 0;
        if (m.end) { if (!s.done.includes('bell') && Math.hypot(p.x - bell.frame.x, p.z - bell.frame.z) < NEAR) turn(); return; }
        if (s.bell.includes(m.step)) return;
        // his own grandson has to be there to be talked to
        if (m.step === 'price' && !host.folk.all.some((f) => (f.r.id === 'md8' || f.r.id === 'nl2') && !f.indoors && Math.hypot(f.x - p.x, f.z - p.z) < 9)) return;
        s.bell.push(m.step);
        keep();
        const told = toldAt(m.step);
        if (told) host.say(told);
        else if (ALONG[m.step]) { grandpa.body.react('talk', 2.2); words.say(ALONG[m.step]); }
        return;
      }
      if (phase === 'look' && t > 1.8) { phase = 'after'; host.say(empty(() => { phase = 'off'; grandpa.follow(); ctx.start('bell', 'elder'); })); }
      if (phase === 'ask' && t > 1) { phase = 'after'; host.say(mayI(() => { phase = 'strike'; t = 0; hit = 0; })); }
      if (phase === 'strike') {
        const next = STROKES[hit];
        // both hands to the log
        grandpa.does = next !== undefined && t > next - 0.7 || hit && t < STROKES[hit - 1] + 0.35 ? 'push' : 'none';
        if (next !== undefined && t > next) { hit++; bell.ring(); }
        if (t > SILENT) { grandpa.does = 'none'; phase = 'after'; host.say(struck(done)); }
      }
    },

    view(cam: THREE.PerspectiveCamera) {
      if (phase === 'fade' || phase === 'off') return;
      // closer as the sound goes out
      const k = phase === 'strike' ? THREE.MathUtils.smoothstep(t, 0, SILENT) : phase === 'after' && hit ? 1 : 0;
      if (phase === 'look' || (phase === 'after' && !hit && !kept)) { eye.copy(at(-3.3, 5, 1.7)); look.copy(at(0, 0.6, 0.75)); } else {
        eye.copy(at(-3.3, -0.9, 1.6)).lerp(a.copy(at(-2.1, 0.5, 1.6)), k);
        look.copy(at(0.1, 1.3, phase === 'strike' ? 1.4 : 1)).lerp(a.copy(at(0.1, 2.2, 1)), k);
      }
      cam.position.copy(eye);
      cam.lookAt(look);
    },
    debug: { get phase() { return phase; }, turn, ctx, at },
  };
}
