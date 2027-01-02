"""
The painted textures of the villagers: skin graded from the CC0 MakeHuman
skins, hair and brows turned to neutral strands, and woven cloth. Everything
is close to neutral so that the game can tint one model for many people.
Colour maps come out as sRGB PNG/WebP-ready arrays (0..1, h x w x 3 or 4),
row 0 at the top.
"""
import math

import numpy as np
from PIL import Image, ImageFilter

# The skin map stores skin / mean skin * SKIN_MID (linear), so a material colour
# of tone / SKIN_MID gives exactly that tone. src/thazin/avatar.ts has the same number.
SKIN_MID = 0.5
# Hair maps are grey with this linear mean.
HAIR_MID = 0.4


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def load(path, size=None, mode='RGB'):
    im = Image.open(path).convert(mode)
    if size and im.width != size:
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255


def blur(a, radius):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) / 255


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(h)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return (n * 0.5 + 0.5).astype(np.float32)


def noise(size, cells, seed):
    """Smooth tiling noise, 0..1."""
    r = np.random.default_rng(seed).random((cells, cells))
    x = np.arange(size) / size * cells
    i = x.astype(int)
    f = x - i
    f = f * f * (3 - 2 * f)
    a = r[i % cells][:, i % cells]
    b = r[i % cells][:, (i + 1) % cells]
    c = r[(i + 1) % cells][:, i % cells]
    d = r[(i + 1) % cells][:, (i + 1) % cells]
    fx, fy = f[None, :], f[:, None]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def raster(size, tris_uv, tris_val):
    """Fills uv triangles with interpolated values: an image of 3D positions."""
    out = np.full((size, size, tris_val.shape[-1]), np.nan, dtype=np.float32)
    for uv, val in zip(tris_uv, tris_val):
        p = np.stack([uv[:, 0] * size, (1 - uv[:, 1]) * size], axis=1)
        x0, y0 = np.floor(p.min(0)).astype(int) - 1
        x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        if x1 <= x0 or y1 <= y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        a, b, c = p
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9:
            continue
        u = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
        v = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
        w = 1 - u - v
        m = (u > -0.08) & (v > -0.08) & (w > -0.08)
        out[y0:y1 + 1, x0:x1 + 1][m] = (u[..., None] * val[0] + v[..., None] * val[1] + w[..., None] * val[2])[m]
    return out


def skin_maps(path, size, face_uv, face_pos, eye, thanaka=0.0, stubble=0.0, mouth_y=None, brows=False, seed=1, hair=None, paint=None):
    """(colour, normal) for one skin; face_uv/face_pos are the head's triangles, eye the left eye's centre."""
    img = to_linear(load(path, size))
    pos = raster(size, face_uv, face_pos)
    on_face = np.isfinite(pos[..., 0]) & (pos[..., 2] > eye[2] - 0.3) & (pos[..., 1] < eye[1] + 0.5) & (pos[..., 1] > eye[1] - 1.2)
    mean = np.median(img[on_face], axis=0)
    ratio = img / mean
    # the photographs are lit softly from the front: keep detail, take some red out of the limbs
    luma = ratio.mean(axis=-1, keepdims=True)
    ratio = luma + (ratio - luma) * np.where(on_face[..., None], 1.0, 0.7)
    x, y, z = (np.nan_to_num(pos[..., k], nan=99) for k in range(3))
    if paint is not None:
        import painted
        ratio = painted.skin(ratio, pos, eye, mouth_y, size, paint)
        stubble *= 0.5
    if stubble:
        n = noise(size, size // 4, seed + 5)
        lip = np.exp(-((x / 0.3) ** 4 + ((y - mouth_y) / 0.13) ** 4))
        beard = np.exp(-((y - (mouth_y - 0.2)) / 0.38) ** 4) * (np.abs(x) < 0.72) * (z > eye[2] - 0.75)
        beard = blur(np.clip(beard, 0, 1), size / 170) * (1 - lip)
        ratio *= 1 - (stubble * beard * (0.55 + 0.45 * n))[..., None] * np.array([1, 0.86, 0.72])
    if thanaka:
        # သနပ်ခါး: ground bark brushed onto the cheeks, the nose and a little on the forehead
        streak = 0.62 + 0.38 * noise(size, size // 5, seed) * noise(size, size // 40, seed + 1) * 2
        ey = eye[1]
        r = np.hypot((np.abs(x) - 0.47) / 0.15, (y - (ey - 0.4)) / 0.16)
        # brushed round and round
        cheek = np.exp(-(r ** 2) ** 4) * (0.86 + 0.14 * np.sin(r * 15))
        nose = 0.55 * np.exp(-(((x / 0.06) ** 2 + ((y - (ey - 0.22)) / 0.24) ** 2) ** 2))
        brow = 0.3 * np.exp(-(((x / 0.3) ** 2 + ((y - (ey + 0.52)) / 0.12) ** 2) ** 2))
        a = np.clip((cheek + nose + brow) * np.clip((z - eye[2] + 0.75) / 0.3, 0, 1), 0, 1) * np.clip(streak, 0, 1) * thanaka
        paste = np.array([0.72, 0.58, 0.36]) / np.array([0.434, 0.195, 0.091])
        ratio = ratio * (1 - a[..., None]) + paste * a[..., None]
    if hair is not None:
        # a hairline is not an edge: the scalp darkens under the first strands
        near = np.isfinite(pos[..., 0]) & (pos[..., 1] > eye[1] - 0.5)
        pts = pos[near]
        d = np.full(len(pts), np.inf)
        for k in range(0, len(hair), 200):
            part = hair[k:k + 200]
            for j in range(0, len(pts), 40000):
                d[j:j + 40000] = np.minimum(d[j:j + 40000], np.sqrt(((pts[j:j + 40000, None] - part[None]) ** 2).sum(-1)).min(axis=1))
        a = np.zeros(on_face.shape, dtype=np.float32)
        a[near] = np.clip(1 - (d - 0.05) / 0.12, 0, 1) ** 1.5 * 0.5
        ratio *= 1 - blur(a, size / 260)[..., None]
    if brows:  # the crowd has no separate brow hair
        t = (np.abs(x) - eye[0]) / 0.26
        arch = y - (eye[1] + 0.25 - 0.05 * t * t)
        a = np.clip(1.5 - np.abs(arch) / 0.03, 0, 1) * np.clip((1.15 - np.abs(t)) * 4, 0, 1) * (z > eye[2] - 0.5)
        ratio *= 1 - 0.8 * a[..., None]
    grey = to_srgb(np.clip(luma[..., 0] * 0.35, 0, 1)).astype(np.float32)
    height = grey - blur(grey, size / 220)
    pores = noise(size, size // 3, seed + 9) - 0.5
    return to_srgb(ratio * SKIN_MID).astype(np.float32), normal_from_height(height * 5.5 + pores * 0.05, 1.6)


def whiskers(beard, lip_top, lip_low, seed):
    """Strands of a moustache or beard, white with alpha: three layers side by side, thinner further out; v up from the bottom."""
    h, w = 256, 256
    rng = np.random.default_rng(seed)
    out = np.ones((h, w * 3, 4), dtype=np.float32)
    y, x = np.mgrid[0:h, 0:w]
    u, v = x / w * 2 - 1, 1 - y / h
    if beard:
        edge = lip_low - 0.01
        shape = np.clip((edge + 0.5 * np.clip(np.abs(u) - 0.45, 0, 1) - v) / 0.07, 0, 1) * np.clip((0.86 - np.abs(u)) / 0.2, 0, 1)
    else:
        arch = lip_top + 0.16 - 0.3 * np.abs(u) ** 1.6
        shape = np.clip(1.5 - np.abs(v - arch) / (0.11 * (1.15 - 0.8 * np.abs(u)) + 1e-3), 0, 1) * np.clip((0.95 - np.abs(u)) / 0.1, 0, 1) * np.clip(np.abs(u) / 0.05 + 0.35, 0, 1)
    for k in range(3):
        # combed outward and down
        lean = (u * 0.55 if beard else np.sign(u) * 0.9 * np.abs(u) ** 0.5) * (1 - v) * w * 0.5
        col = np.clip(x - lean, 0, w - 1).astype(int)
        line = rng.random(w)
        line = np.convolve(np.concatenate([line[-1:], line, line[:1]]), (0.25, 0.5, 0.25), 'valid')
        s = line[col]
        out[:, k * w:(k + 1) * w, 3] = np.clip((shape * (1.15 - 0.2 * k) - s * (0.55 + 0.25 * k)) * 4, 0, 1)
        out[:, k * w:(k + 1) * w, :3] = (0.95 - 0.35 * s)[..., None]
    return out


def strands(path, size, contrast=1.0):
    """Hair as neutral grey strands with alpha; the material colour dyes it."""
    a = load(path, size, 'RGBA')
    g = to_linear(a[..., :3]).mean(axis=-1)
    solid = a[..., 3] > 0.5
    # flatten the painted light and keep the strands
    low = blur(np.where(solid, to_srgb(g), 0).astype(np.float32), size / 60)
    cover = blur(solid.astype(np.float32), size / 60)
    low = to_linear(np.where(cover > 0.02, low / np.maximum(cover, 0.02), 0.5))
    r = np.clip(g / np.maximum(low, 1e-3), 0.25, 1.9) ** contrast
    r *= HAIR_MID / max(np.median(r[solid]), 1e-3)
    out = np.empty(a.shape, dtype=np.float32)
    out[..., :3] = to_srgb(r)[..., None]
    out[..., 3] = a[..., 3]
    return out


def threads(size, seed):
    """Plain weave seen close up, with slubs: a height map around 0.5 and a tone around 1."""
    i = np.arange(size)
    over = ((i[:, None] // 2 + i[None, :] // 2) % 2).astype(float)
    rng = np.random.default_rng(seed)
    warp = np.repeat(rng.normal(0, 1, size // 2), 2)
    weft = np.repeat(rng.normal(0, 1, size // 2), 2)
    slub = warp[None, :] * 0.5 + weft[:, None] * 0.5
    big = noise(size, 5, seed + 2) - 0.5
    tone = 1 + (over - 0.5) * 0.07 + slub * 0.035 + big * 0.07
    return over * 0.6 + slub * 0.12 + noise(size, 24, seed + 3) * 0.6, tone


def check_cloth(size, seed):
    """
    The man's longyi: a fine two-tone check. Base threads stay near white (they
    take the material colour), stripes go darker and a few lighter.
    """
    rng = np.random.default_rng(seed)
    n = size // 2  # threads
    line = np.ones((n, 3))
    period = n // 4
    motif = np.ones((period, 3))
    at = 0
    for width, shade in ((3, (0.32, 0.3, 0.3)), (5, (1, 1, 1)), (1, (1.9, 1.75, 1.45)), (5, (1, 1, 1)), (3, (0.32, 0.3, 0.3)),
                         (period // 4, (1, 1, 1)), (2, (0.55, 0.52, 0.5)), (4, (1, 1, 1)), (2, (0.55, 0.52, 0.5))):
        motif[at:at + width] = shade
        at += width
    for k in range(4):
        line[k * period:(k + 1) * period] = motif
    line *= 1 + rng.normal(0, 0.03, (n, 1))
    t = np.repeat(line, 2, axis=0)
    height, tone = threads(size, seed)
    over = ((np.arange(size)[:, None] // 2 + np.arange(size)[None, :] // 2) % 2)[..., None]
    c = np.where(over, t[None, :, :], t[:, None, :]) * tone[..., None]
    return to_srgb(c * 0.5).astype(np.float32), normal_from_height(height, 0.5)


def flower_cloth(size, seed):
    """The woman's htamein: small woven sprigs between fine wavy acheik lines."""
    y, x = np.mgrid[0:size, 0:size] / size
    height, tone = threads(size, seed)
    c = np.ones((size, size, 3)) * tone[..., None]
    # three acheik (အချိတ်) waves per tile
    for k, (shade, amount) in enumerate((((2.2, 1.9, 1.35), 0.75), ((0.42, 0.4, 0.42), 0.7), ((1.7, 1.35, 1.2), 0.6))):
        wave = 0.18 + 0.022 * k + 0.018 * np.sin(2 * math.pi * 4 * x + k * 0.6) + 0.006 * np.sin(2 * math.pi * 12 * x)
        a = np.clip(1.6 - np.abs(y - wave) / 0.0042, 0, 1) * amount
        c = c * (1 - a[..., None]) + np.array(shade) * a[..., None]
    for row in range(2):
        for col in range(3):
            cx, cy = (col + 0.5 * row + 0.25) / 3, 0.48 + row * 0.3
            dx = (x - cx + 0.5) % 1 - 0.5
            dy = y - cy
            r, th = np.hypot(dx, dy), np.arctan2(dy, dx)
            petal = np.clip((0.036 * (0.66 + 0.34 * np.cos(5 * th + row)) - r) / 0.004, 0, 1)
            heart = np.clip((0.011 - r) / 0.003, 0, 1)
            leaf = np.clip((0.011 - np.hypot(dx - 0.045, (dy - 0.03) * 2.2)) / 0.003, 0, 1)
            for a, shade in ((leaf, (0.5, 0.72, 0.5)), (petal, (2.1, 1.7, 1.6)), (heart, (1.6, 0.9, 0.5))):
                a = (a * 0.8)[..., None]
                c = c * (1 - a) + np.array(shade) * a
    return to_srgb(c * 0.42).astype(np.float32), normal_from_height(height, 0.5)


def plain_cloth(size, seed):
    height, tone = threads(size, seed)
    return to_srgb(np.repeat((tone * 0.88)[..., None], 3, axis=-1)).astype(np.float32), normal_from_height(height, 0.5)


def printed_cloth(size, seed):
    """A cotton blouse print: small scattered blossoms on a light ground."""
    rng = np.random.default_rng(seed)
    c = np.full((size, size, 3), 0.8)
    y, x = np.mgrid[0:size, 0:size] / size
    for k in range(900):
        cx, cy, turn = rng.random(), rng.random(), rng.random() * 6.28
        w = 0.016
        x0, x1 = int(max(0, (cx - w) * size)), int(min(size, (cx + w) * size))
        y0, y1 = int(max(0, (cy - w) * size)), int(min(size, (cy + w) * size))
        dx, dy = x[y0:y1, x0:x1] - cx, y[y0:y1, x0:x1] - cy
        r, th = np.hypot(dx, dy), np.arctan2(dy, dx) + turn
        petal = np.clip((0.0085 * (0.6 + 0.4 * np.cos(5 * th)) - r) * size / 1.5, 0, 1)[..., None]
        heart = np.clip((0.0026 - r) * size / 1.5, 0, 1)[..., None]
        shade = np.array([(0.2, 0.1, 0.13), (0.95, 0.9, 0.86), (0.3, 0.34, 0.2)][k % 3])
        t = c[y0:y1, x0:x1]
        t = t * (1 - petal * 0.85) + shade * petal * 0.85
        c[y0:y1, x0:x1] = t * (1 - heart) + np.array([0.9, 0.7, 0.3]) * heart
    return to_srgb(c).astype(np.float32)


def stripe_cloth(path, size):
    """The pinstripes of the CC0 shirt, taken back to near white so the shirt can be any colour."""
    g = to_linear(load(path, size)).mean(axis=-1)
    r = g / max(np.percentile(g[g > 0.004], 92), 1e-3)
    r = 0.62 + 0.3 * np.clip(r, 0, 1) ** 0.6
    return to_srgb(np.repeat(np.where(g > 0.004, r, 0.8)[..., None], 3, axis=-1)).astype(np.float32)


def bamboo(size, seed):
    """Split bamboo woven over a frame, for the hat; u runs round it, v from the tip to the rim."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size]
    w = size // 32
    cx, cy = x // w, y // w
    over = (cx + cy * 2) % 4 < 2  # a twill
    fx, fy = (x % w) / w - 0.5, (y % w) / w - 0.5
    ridge = np.where(over, 1 - (2 * fy) ** 4, 1 - (2 * fx) ** 4)
    tone_h = rng.normal(0, 0.09, size // w)[cy]
    tone_v = rng.normal(0, 0.09, size // w)[cx]
    grain = np.where(over, rng.random((size, 1)), rng.random((1, size))) * 0.12
    k = (0.55 + 0.45 * np.clip(ridge, 0, 1)) * (0.92 + np.where(over, tone_h, tone_v) + grain)
    c = np.array([0.56, 0.4, 0.2]) * k[..., None]
    c *= (0.8 + 0.3 * noise(size, 6, seed + 1))[..., None]
    return to_srgb(c).astype(np.float32), normal_from_height(ridge * 0.9, 1.0)
