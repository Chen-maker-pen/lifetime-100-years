import { renderSong, renderTuning } from './music';
import { RENDER } from './sounds';

// Makes the sounds off the main thread, one at a time, so nothing stutters.

export function make(name: string, v: number): Float32Array {
  if (name === 'tuning') return renderTuning();
  return name.startsWith('song.') ? renderSong(name.slice(5)) : RENDER[name](v);
}

if (typeof document === 'undefined') {
  self.onmessage = (e: MessageEvent<{ key: string; name: string; v: number }>) => {
    const data = make(e.data.name, e.data.v);
    (self as unknown as Worker).postMessage({ key: e.data.key, data }, [data.buffer as ArrayBuffer]);
  };
}
