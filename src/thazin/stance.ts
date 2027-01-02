import type { ArmPose } from './gestures';

// How people stand when they are only standing: on one leg more than the
// other, hands on a hip or behind the back, and now and then a stretch or a
// scratch of the head. An arm is written as in gestures.ts, left and right.

export interface Stance {
  left: ArmPose; right: ArmPose;
  /** How far over the one leg, and how the head sits: [up, turn, tilt]. */
  lean: number; head?: [number, number, number];
  /** How often, for the old, for women and for other men. */
  often: [number, number, number];
}
const HANG: ArmPose = [0.02, 0.13, 0.1, 0.16];
export const STANCES: Stance[] = [
  { left: HANG, right: [0.1, 0.12, 0.2, 0.34], lean: 1, head: [0, 0, 0.04], often: [1, 2, 3] },
  // a hand on the hip
  { left: [-0.75, 0.72, 0.42, 1.74, 0.15], right: HANG, lean: -1.2, head: [0.02, 0, 0.06], often: [1, 3, 2] },
  // both, like somebody who has seen worse
  { left: [-0.75, 0.72, 0.42, 1.74, 0.15], right: [-0.75, 0.72, 0.42, 1.74, 0.15], lean: 0.3, head: [0.05, 0, 0], often: [1, 1, 2] },
  // behind the back
  { left: [-0.5, 0.1, 0.85, 0.62], right: [-0.55, 0.12, 0.95, 0.72], lean: 0.5, head: [0.05, 0, 0.02], often: [5, 0, 1] },
  // in front, one in the other
  { left: [0.3, 0.03, 0.72, 0.72], right: [0.34, 0.03, 0.72, 0.72], lean: 0.8, head: [-0.02, 0, 0.05], often: [2, 4, 0] },
  // folded
  { left: [0.14, 0.45, 1.3, 1.7], right: [0.26, 0.45, 1.3, 1.72], lean: -0.9, head: [0.02, 0, -0.05], often: [1, 1, 4] },
];

export function pickStance(kind: 0 | 1 | 2, not: number) {
  const w = STANCES.map((s, i) => (i === not ? 0 : s.often[kind]));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  return Math.max(0, w.findIndex((x) => (r -= x) < 0));
}
