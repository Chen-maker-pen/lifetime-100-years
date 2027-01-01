"""Shrinks what the other scripts made for the web. python pack.py ITEMS FRAMES MAP.png PUBLIC/ui"""
import sys, os, glob, shutil
import numpy as np
from PIL import Image
from lib import PT
import frames
items, fr, mp, out = sys.argv[1:5]; os.makedirs(f'{out}/items', exist_ok=True)
def cut(f):
    """The shadow fades out before it meets the edge of the picture."""
    a = np.asarray(Image.open(f).convert('RGBA')).copy(); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; e = np.clip(np.minimum(np.minimum(x, w-1-x), np.minimum(y, h-1-y))/(w*.17), 0, 1); e = e*e*(3-2*e)
    k = np.clip((a[..., 3]/255.-.62)/.25, 0, 1); k = np.maximum(k, np.clip((a[..., :3].max(-1)/255.-.25)/.15, 0, 1)*(a[..., 3] > 150)); a[..., 3] = (a[..., 3]*(k+(1-k)*e)).astype('u1'); return Image.fromarray(a)
for f in glob.glob(f'{items}/*.png'): cut(f).save(f'{out}/items/{os.path.basename(f)[:-4]}.webp', quality=84, method=4)
for k, w in dict(ring=440, frame=720, scroll=990, key=128, needle=80, button=480).items(): im = Image.open(f'{fr}/{k}.png'); im.resize((w, round(im.height*w/im.width)), Image.LANCZOS).save(f'{out}/{k}.webp', quality=88, method=6)
Image.open(frames.paper('card', 900, 640, 11, 34)).save(f'{out}/paper.webp', quality=80, method=6)
Image.open(f'{PT}/rosewood_veneer1/d.jpg').resize((1024, 1024), Image.LANCZOS).save(f'{out}/teak.webp', quality=78, method=6)
if os.path.exists(mp): Image.open(mp).convert('RGB').save(f'{out}/map.webp', quality=82, method=6)
