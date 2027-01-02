import type { P2 } from '../trip/layout';

// Where the farming mood puts its own things in Thazin, in the farm's metres.

export const COOP: P2 = { x: -14, z: 5 };
/** The toddy stall by the path. */
export const STALL: P2 = { x: -7.6, z: 34 };

/** The fruit trees, in rows, west of the path and south of the first field. */
export const ORCHARD = { x0: -29, x1: -13, z0: 25, z1: 39.5 };
export const HOLES: P2[] = [26.6, 31.6, 36.6].flatMap((z) => [-15.2, -19.2, -23.2, -27.2].map((x) => ({ x, z })));
/** The animals' ground beyond it: cattle on the river side, pigs by the path, and the trader at the gate. */
export const PENS = {
  cattle: { x0: -29.5, x1: -20.5, z0: 44, z1: 56 },
  pigs: { x0: -18.5, x1: -12.5, z0: 48.5, z1: 56 },
  /** Where a dog and a cat spend the day. */
  yard: { x0: -19, x1: -11, z0: 40.5, z1: 46.5 },
};
export const TRADER: P2 = { x: -9.2, z: 44.5 };
/** The water jar at the corner of the orchard, by the path. */
export const ORCHARD_JAR: P2 = { x: -11.8, z: 29.2 };
