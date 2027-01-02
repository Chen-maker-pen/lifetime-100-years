import type { Gesture } from '../audio/acting';

// What the hands and the head do with a sentence. An arm is
//   [forward, outward, inward twist, elbow, wrist, wrist sideways]
// in radians for the right-hand side; the left is its mirror. `one` is the hand
// the person favours. Burmese manners: hands together for thanks and greeting,
// an open hand rather than a finger to point the way.

export type ArmPose = [number, number, number, number, number?, number?];
interface Pose { one?: ArmPose; other?: ArmPose; both?: ArmPose; /** The shape matters: everybody makes it in full. */ exact?: true; }

const s = Math.sin;
/** Up quickly, held, with a small beat in it. */
const lift = (t: number, rise = 0.35) => Math.min(1, t / rise);

/** `t` runs on at the person's own pace, `open` is the mouth, `at` the seconds into the sentence. */
export const GESTURES: Record<Gesture, (t: number, open: number, at: number) => Pose> = {
  // the forearms keep time with the words, now one hand and now both
  talk: (t, open) => {
    const a = 0.5 + 0.5 * s(t * 2.3);
    const b = 0.5 + 0.5 * s(t * 1.6 + 2);
    return { one: [0.32 + a * 0.22, 0.12, 0.25 - a * 0.45, 1.05 + a * 0.3 + open * 0.25, -0.15, 0.2 * s(t * 3)], other: [0.12 + b * 0.24, 0.14, 0.15, 0.35 + b * 0.75 + open * 0.12] };
  },
  bow: () => ({ both: [0.62, -0.06, 0.62, 1.72, -0.5], exact: true }),
  no: (t) => ({ one: [0.62, 0.1, 0.1 + s(t * 8) * 0.4, 1.5, -0.35, s(t * 8) * 0.3], other: [0.05, 0.14, 0, 0.25] }),
  yes: (t, open) => ({ one: [0.3, 0.1, 0.35, 0.95 + open * 0.3], other: [0.04, 0.14, 0, 0.2] }),
  beckon: (t) => ({ one: [1.05, 0.22, -0.1, 0.75 + Math.max(0, s(t * 6.5)) * 0.55, 0.5 + Math.max(0, s(t * 6.5)) * 0.7], other: [0.05, 0.14, 0, 0.2] }),
  point: (t, open) => ({ one: [0.98 * lift(t), 0.22, -0.1, 0.4 + open * 0.1, -0.1], other: [0.1, 0.14, 0.2, 0.5] }),
  ask: (t, open) => ({ both: [0.38, 0.3 + 0.06 * s(t * 3), -0.55, 1.15 + open * 0.15, -0.35, 0.25] }),
  laugh: (t) => ({ one: [0.42, 0, 0.7, 1.35 + s(t * 14) * 0.06], other: [0.1, 0.25, 0, 0.5] }),
  count: (t) => ({ one: [0.62, 0.05, 0.25, 1.65 + Math.max(0, s(t * 4.5)) * 0.2, -0.2], other: [0.42, 0.02, 0.55, 1.35] }),
  spirited: (t, open) => ({ one: [0.95 + s(t * 6) * 0.28, 0.35, -0.1, 1.1 + open * 0.5], other: [0.65 + s(t * 6 + 1) * 0.25, 0.4, -0.15, 1.1 + open * 0.3] }),
  think: () => ({ one: [0.95, -0.12, 0.5, 2.15, 0.2], other: [0.4, -0.05, 0.95, 1.5] }),
  sad: () => ({ one: [0.45, 0, 0.75, 1.75, 0.2], other: [0.06, 0.1, 0.1, 0.25] }),
  self: (t, open) => ({ one: [0.46, 0.02, 0.72, 1.72 + open * 0.12, 0.25], other: [0.08, 0.14, 0.1, 0.4] }),
  wave: (t) => ({ one: [2.15, 0.3, 0, 0.95, 0, s(t * 9) * 0.5], other: [0.02, 0.14, 0, 0.15] }),
  startle: (t) => ({ both: [1.15 * lift(t, 0.15), 0.35, 0.15, 1.35, -0.6] }),
  // arms up and back after standing too long
  stretch: (t) => { const k = Math.sin(Math.min(1, t / 2.4) * Math.PI); return { one: [0.3 + 2.45 * k, 0.15 + 0.25 * k, 0, 1.3 - 0.9 * k], other: [0.3 + 2.3 * k, 0.15 + 0.3 * k, 0, 1.4 - 0.9 * k], exact: true }; },
  scratch: (t) => ({ one: [2.1, 0.42, 0.35, 2.05 + s(t * 15) * 0.07, 0.2, s(t * 15) * 0.2], other: [0.02, 0.14, 0, 0.2] }),
  away: () => ({ both: [0.42, -0.02, 0.95, 1.5] }),
};

/** The head's own share: [up, turn, tilt, lean back]. */
export const HEADS: Partial<Record<Gesture, (t: number) => [number, number, number, number?]>> = {
  bow: (t) => [-0.24 * s(Math.min(1, t / 1.2) * Math.PI), 0, 0, -0.2 * s(Math.min(1, t / 1.2) * Math.PI)],
  no: (t) => [0, s(t * 7) * 0.2 * Math.max(0, 1 - t / 1.6), 0],
  yes: (t) => [-Math.max(0, s(t * 8)) * 0.2 * Math.max(0, 1 - t / 1.4), 0, 0],
  beckon: () => [0.04, 0, 0.06],
  point: () => [0, -0.25, 0],
  ask: () => [0.06, 0, 0.17, 0.02],
  laugh: (t) => [0.1 + s(t * 14) * 0.05, 0, 0.05, 0.1 + s(t * 14) * 0.02],
  count: () => [-0.08, 0, 0.05],
  spirited: (t) => [s(t * 6) * 0.07, 0, s(t * 3) * 0.06, -0.06],
  think: () => [0.1, 0.18, 0.1],
  sad: () => [-0.28, 0, -0.08, -0.06],
  self: () => [-0.05, 0, 0.06],
  wave: () => [0.05, 0, 0.08],
  startle: (t) => [0.12, 0, 0, 0.16 * lift(t, 0.15)],
  stretch: (t) => [0.3 * Math.sin(Math.min(1, t / 2.4) * Math.PI), 0, 0, 0.12 * Math.sin(Math.min(1, t / 2.4) * Math.PI)],
  scratch: () => [-0.1, -0.12, -0.14],
  away: () => [0.05, 0.85, 0],
};
