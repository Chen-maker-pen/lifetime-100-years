import * as THREE from 'three';

export type Surface = 'asphalt' | 'grass' | 'concrete' | 'wood' | 'shingles' | 'siding' | 'linen';

export function surfaceMap(kind: Surface, repeatX: number, repeatY: number) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const pixels = context.createImageData(size, size);
  let seed = 147;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const coarse = Math.sin(x * .049 + Math.sin(y * .049) * 2) * Math.cos(y * .0736);
      const grain = random() - .5;
      let value = 230 + grain * 30;
      switch (kind) {
        case 'grass': value += coarse * 25 + grain * 34; break;
        case 'asphalt': value += coarse * 8 + grain * 54; break;
        case 'concrete': value += coarse * 12; break;
        case 'wood': value += Math.sin(y * .79 + Math.sin(x * .049) * 1.9) * 14 - (y % 64 < 2 ? 65 : 0); break;
        case 'shingles': value -= y % 32 < 3 || (x + (Math.floor(y / 32) % 2) * 32) % 64 < 2 ? 83 : 12; break;
        case 'siding': value -= y % 32 < 3 ? 55 : 0; break;
        case 'linen': value += (x % 2 === y % 2 ? 10 : -8); break;
      }
      const pixel = (y * size + x) * 4;
      pixels.data[pixel] = pixels.data[pixel + 1] = pixels.data[pixel + 2] = value;
      pixels.data[pixel + 3] = 255;
    }
  }

  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
