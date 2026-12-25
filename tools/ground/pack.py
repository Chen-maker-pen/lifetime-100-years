"""Packs CC0 ground scans from polyhaven.com into public/textures/ground.

  python3 tools/ground/pack.py <folder with the 1k jpg maps>

Needs <name>.jpg (colour), <name>_nor_gl.jpg and <name>_disp.jpg for each scan
below. Writes one colour and one detail picture per layer; in the detail
picture red and green are the normal's sideways parts and blue is the height.
The layer order must match LAYERS in src/sky/ground.ts.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

LAYERS = [
    ('grass', 'leafy_grass'),
    ('thin', 'brown_mud_leaves_01'),
    ('earth', 'dirt_floor'),
    ('mud', 'brown_mud_03'),
    ('litter', 'forest_leaves_03'),
    ('rock', 'rock_face_03'),
    ('asphalt', 'asphalt_02'),
    ('paving', 'concrete_pavement_02'),
]

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[2] / 'public/textures/ground'
out.mkdir(parents=True, exist_ok=True)
for name, scan in LAYERS:
    colour = Image.open(src / f'{scan}.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)
    colour.save(out / f'{name}.webp', quality=74, method=6)
    normal = np.asarray(Image.open(src / f'{scan}_nor_gl.jpg').convert('RGB').resize((512, 512), Image.LANCZOS))
    height = np.asarray(Image.open(src / f'{scan}_disp.jpg').convert('L').resize((512, 512), Image.LANCZOS)).astype(np.float32)
    lo, hi = np.percentile(height, (1, 99))
    height = np.clip((height - lo) / max(hi - lo, 1) * 255, 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([normal[..., 0], normal[..., 1], height])).save(out / f'{name}-detail.webp', quality=80, method=6)
    mean = np.asarray(colour).reshape(-1, 3).mean(0).round().astype(int).tolist()
    print(name, mean)
