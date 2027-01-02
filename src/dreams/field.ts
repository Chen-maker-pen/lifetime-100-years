import { CUT, PLANTED, RAW, TILLED, type Patch, type Plot } from '../farmlife/land';

// The field of the rice dream, in pieces of sixty centimetres. Whatever the
// player goes over with the plough, a bunch of seedlings or the sickle changes
// there and nowhere else, in any order, a corner or the whole of it.

export { CUT, PLANTED, RAW, TILLED };
const SIZE = 0.6, NX = 24, NZ = 24;
/** Pieces of ripe rice in one sheaf. */
export const SHEAF = 40;
/** A strip one person works along. */
export const LANE = 1.2;
export const LANES = NZ * SIZE / LANE;

/** What is written down of it. */
export interface FieldSave { plot: number; s: string; g: string; wet: number; sheaves: [number, number][]; mat: number; grain: number; logs: number; loose: number; told: string[]; tended?: boolean }

export function createField(plot: Plot, from?: FieldSave) {
  const n = NX * NZ;
  const patch: Patch = { plot: plot.id, x0: 8.1, z0: plot.z - NZ * SIZE / 2, nx: NX, nz: NZ, size: SIZE, s: new Uint8Array(n), g: new Float32Array(n), wet: from?.wet ?? 0 };
  if (from) for (let i = 0; i < n; i++) { patch.s[i] = Number(from.s[i] ?? 0); patch.g[i] = parseInt(from.g[i] ?? '0', 36) / 35; }
  const { s, g, x0, z0 } = patch;
  const mid = (i: number) => ({ x: x0 + (i % NX + 0.5) * SIZE, z: z0 + (Math.floor(i / NX) + 0.5) * SIZE });
  const ripe = (i: number) => s[i] === PLANTED && g[i] >= 1;
  /** Pieces that can be made into this now. */
  const can = (i: number, to: number) => (to === TILLED ? s[i] === RAW : to === PLANTED ? s[i] === TILLED : ripe(i));
  return {
    patch, mid, ripe, can,
    x1: x0 + NX * SIZE, z1: z0 + NZ * SIZE,
    /** Changes what is within reach of here; how many pieces that was. */
    brush(x: number, z: number, r: number, to: number) {
      let c = 0;
      const i0 = Math.floor((x - r - x0) / SIZE), i1 = Math.floor((x + r - x0) / SIZE), k0 = Math.floor((z - r - z0) / SIZE), k1 = Math.floor((z + r - z0) / SIZE);
      for (let k = Math.max(0, k0); k <= Math.min(NZ - 1, k1); k++) for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) {
        const q = k * NX + i, m = mid(q);
        if (Math.hypot(m.x - x, m.z - z) > r || !can(q, to)) continue;
        s[q] = to;
        g[q] = 0;
        c++;
      }
      return c;
    },
    /** Whether there is any of that to do within reach. */
    near(x: number, z: number, r: number, to: number) { for (let i = 0; i < n; i++) if (can(i, to)) { const m = mid(i); if (Math.hypot(m.x - x, m.z - z) < r) return true; } return false; },
    count() {
      let tilled = 0, planted = 0, ripened = 0, cut = 0, sum = 0;
      for (let i = 0; i < n; i++) { if (s[i] === TILLED) tilled++; else if (s[i] === CUT) cut++; else if (s[i] === PLANTED) { planted++; sum += g[i]; if (g[i] >= 1) ripened++; } }
      return { n, raw: n - tilled - planted - cut, tilled, planted, ripe: ripened, cut, grown: planted ? sum / planted : 0 };
    },
    grow(by: number) { let c = 0; for (let i = 0; i < n; i++) if (s[i] === PLANTED && g[i] < 1) { g[i] = Math.min(1, g[i] + by); c++; } return c; },
    /** The two ends of what is left to do along one strip, or null. */
    strip(lane: number, to: number): { a: number; b: number; z: number } | null {
      let a = Infinity, b = -Infinity, c = 0;
      for (let k = lane * 2; k < lane * 2 + 2; k++) for (let i = 0; i < NX; i++) if (can(k * NX + i, to)) { const x = x0 + (i + 0.5) * SIZE; a = Math.min(a, x); b = Math.max(b, x); c++; }
      return c ? { a, b, z: z0 + (lane + 0.5) * LANE } : null;
    },
    write: () => ({ plot: plot.id, s: [...s].join(''), g: [...g].map((v) => Math.floor(v * 35).toString(36)).join(''), wet: patch.wet }),
  };
}
export type Field = ReturnType<typeof createField>;
