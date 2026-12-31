import { lips, revoice, type Timbre } from './timbre';

// The worker that gives each recording the voice of whoever is speaking.

self.onmessage = (e: MessageEvent<{ id: number; x: Float32Array<ArrayBuffer>; sr: number; t: Timbre; seed: number }>) => {
  const { id, x, sr, t, seed } = e.data;
  const y = revoice(x, sr, t, seed);
  const mouth = lips(y, sr);
  (self as unknown as { postMessage(m: unknown, move: Transferable[]): void }).postMessage({ id, y, mouth }, [y.buffer, mouth.buffer]);
};
