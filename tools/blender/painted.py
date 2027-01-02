"""
The painted look: what turns a true-to-life villager into an illustrated one.
Bigger heads and eyes, softer jaws and noses, and skin, eyes, hair and cloth as
if laid on with a brush. Numpy only; used by build_villagers.py --painted.
"""
import math

import numpy as np

import textures as T

# How much bigger each person's head and eyes are drawn.
HEAD = {'man': 1.6, 'farmer': 1.55, 'elder': 1.6, 'woman': 1.6, 'auntie': 1.56, 'grandmother': 1.6}
EYES = {'man': 1.66, 'farmer': 1.55, 'elder': 1.6, 'woman': 1.72, 'auntie': 1.62, 'grandmother': 1.58}
EXP = 'expression/units/asian/'
# A friendlier face at rest, on top of whose face it is.
CHARM = ((EXP + 'mouth-corner-puller', 0.55), (EXP + 'eye-left-opened-up', 0.5), (EXP + 'eye-right-opened-up', 0.5), ('eyes/x-eye-height2-incr', 0.5),
         ('cheek/x-cheek-volume-incr', 0.2), ('cheek/x-cheek-bones-decr', 0.4), ('mouth/mouth-scale-horiz-incr', 0.25), ('ears/x-ear-scale-incr', 0.35), ('neck/neck-scale-horiz-decr', 0.5))


def ease(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smoother(faces, n, w, v, eye, lips):
    """How to iron out a head: (pairs of neighbours, how much each vertex gives in). Lids, lips and ears keep their shape."""
    e = np.array(sorted({(min(a, b), max(a, b)) for f in faces for a, b in zip(f, f[1:] + f[:1])}))
    ax = np.abs(v[:, 0])
    left = np.linalg.norm((v * [-1, 1, 1] - eye) * [1, 1, 0.5], axis=1)
    right = np.linalg.norm((v - eye) * [1, 1, 0.5], axis=1)
    k = w * ease(np.minimum(left, right), 0.24, 0.36)
    k *= ease(np.hypot(ax / 1.7, v[:, 1] - lips), 0.16, 0.34)
    k *= 1 - ease(ax, 0.62, 0.7) * (np.abs(v[:, 1] - eye[1] + 0.2) < 0.55)
    k *= 0.2 + 0.8 * ease(np.linalg.norm(v - [0, eye[1] - 0.33, eye[2] + 0.35], axis=1), 0.2, 0.36)
    return e, k[:, None]


def iron(v, how, times=4):
    e, k = how
    n = np.bincount(e.ravel(), minlength=len(v))[:, None]
    for _ in range(times):
        s = np.zeros_like(v)
        np.add.at(s, e[:, 0], v[e[:, 1]])
        np.add.at(s, e[:, 1], v[e[:, 0]])
        v = np.where(n > 0, v + (s / np.maximum(n, 1) - v) * k * 0.6, v)
    return v


def features(v, w, eye, who, how):
    """Draws the features anew on a head still of natural size; w is how much each vertex belongs to the head."""
    v = v.copy()
    # a smaller jaw under the same cheeks
    low = ease(eye[1] - 0.3 - v[:, 1], 0, 0.75) * w
    v[:, 0] *= 1 - 0.13 * low
    # a small round nose
    tip = np.array([0, eye[1] - 0.33, eye[2] + 0.4])
    d = v - tip
    near = 1 - ease(np.linalg.norm(d * [1, 0.8, 1], axis=1), 0.08, 0.3)
    v -= d * (near * 0.15 * w)[:, None]
    for s in (1, -1):
        c = eye * [s, 1, 1]
        d = v - c
        far = np.linalg.norm(d * [1, 1, 0.8], axis=1)
        near = (1 - ease(far, 0.19, 0.62)) * w
        ball = (1 - ease(far, 0.17, 0.42)) * w  # only the eye itself grows forward, not the cheek under it
        k = EYES[who] - 1
        v += d * (k * near)[:, None] * [1.08, 1, 0] + d * (k * ball)[:, None] * [0, 0, 0.75] + np.array([s * 0.05, 0.0, -0.045]) * near[:, None]
    v = iron(v, how, 9)
    return v


def grow(p, w, pivot, k):
    """Makes the head bigger about the neck."""
    w = np.asarray(w)[..., None]
    return p + (p - pivot) * (k - 1) * w


def eye_map(size):
    """Both eyes: warm white, a wide brown iris lit from below, a big pupil and two lights in it."""
    y, x = np.mgrid[0:size, 0:size] / size * 1024
    c = np.ones((size, size, 3)) * np.array([0.9, 0.87, 0.82])
    for cx, cy in ((724, 305), (297, 727)):
        dx, dy = x - cx, y - cy
        r = np.hypot(dx, dy)
        th = np.arctan2(dy, dx)
        R = 172

        def lay(a, col):
            nonlocal c
            a = np.clip(a, 0, 1)[..., None]
            c = c * (1 - a) + np.asarray(col) * a
        # the upper lid's shadow lies on the white
        lay(ease(-dy, 40, 190) * (r < 330) * 0.5, (0.42, 0.34, 0.36))
        lay((R + 7 - r) / 9, (0.035, 0.014, 0.008))
        glow = ease(dy, -90, 130)[..., None]
        ray = (1 + 0.16 * np.sin(th * 23 + np.sin(th * 7) * 2))[..., None]
        iris = (np.array([0.10, 0.035, 0.012]) * (1 - glow) + np.array([0.36, 0.13, 0.03]) * glow) * ray
        a = np.clip((R - 9 - r) / 12, 0, 1)[..., None]
        c = c * (1 - a) + iris * a
        lay((84 - r) / 8, (0.008, 0.005, 0.005))
        lay((44 - np.hypot(dx + 52, dy + 58)) / 6, (1.0, 1.0, 1.0))
        lay((19 - np.hypot(dx - 55, dy - 58)) / 8, (0.95, 0.88, 0.75))
    return T.to_srgb(c).astype(np.float32)


def skin(ratio, pos, eye, mouth_y, size, age):
    """Brushes over a skin map (skin / mean skin): pores gone, blush on cheeks, nose and ears, soft lips, drawn lids."""
    x, y, z = (np.nan_to_num(pos[..., k], nan=99) for k in range(3))
    flat = np.stack([T.blur(np.clip(ratio[..., k] / 2, 0, 1), size / 150) * 2 for k in range(3)], axis=-1)
    fine = np.stack([T.blur(np.clip(ratio[..., k] / 2, 0, 1), size / 420) * 2 for k in range(3)], axis=-1)
    keep = 0.25 + 0.35 * age
    out = flat * (1 - keep) + fine * keep
    # the light of the photograph goes: the game has its own
    wide = np.stack([T.blur(np.clip(ratio[..., k] / 2, 0, 1), size / 26) * 2 for k in range(3)], axis=-1)
    out = out / np.maximum(wide.mean(-1, keepdims=True), 0.25) ** 0.75
    # colour stays alive in the shadows
    luma = out.mean(-1, keepdims=True)
    out = luma ** 0.5 + (out - luma) * 1.35
    face = np.isfinite(pos[..., 0]) & (z > eye[2] - 1.4)

    def lay(a, tint):
        nonlocal out
        a = (np.clip(a, 0, 1) * face)[..., None]
        out = out * (1 + (np.asarray(tint) - 1) * a)
    ax = np.abs(x)
    front = ease(z, eye[2] - 0.75, eye[2] - 0.2)
    lay(np.exp(-(((ax - 0.47) / 0.22) ** 2 + ((y - eye[1] + 0.42) / 0.17) ** 2)) * front * 0.85, (1.2, 0.78, 0.74))
    lay(np.exp(-((x / 0.13) ** 2 + ((y - eye[1] + 0.36) / 0.12) ** 2)) * front * 0.45, (1.16, 0.8, 0.76))
    lay(ease(ax, 0.68, 0.8) * (np.abs(y - eye[1] + 0.15) < 0.5) * 0.6, (1.15, 0.78, 0.72))
    lay(np.exp(-(((x / 0.27) ** 2) ** 2 + ((y - mouth_y) / 0.085) ** 2)) * front * 0.75, (1.08, 0.62, 0.6))
    # a light down the nose and over the brow
    lay(np.exp(-((x / 0.04) ** 2 + ((y - eye[1] + 0.16) / 0.2) ** 2)) * front * 0.6, (1.28, 1.25, 1.2))
    lay(np.exp(-(((ax - 0.2) / 0.3) ** 2 + ((y - eye[1] - 0.55) / 0.2) ** 2)) * front * 0.35, (1.2, 1.18, 1.12))
    return out


def brush(size, seed, stretch=5):
    """Long soft brush strokes, around 1."""
    a = T.noise(size, 9 * stretch, seed)
    b = T.noise(size, 9, seed + 1)
    rows = np.cumsum(a, axis=0)
    n = max(4, size // 14)
    a = (np.roll(rows, -n, 0) - rows)
    a[-n:] = a[-2 * n:-n]
    a = a / n
    return 1 + (a - a.mean()) * 0.5 + (b - 0.5) * 0.16


def strands(a):
    """Hair in broad painted locks with a sheen, from the fine strands of T.strands."""
    g = T.to_linear(a[..., :3].mean(-1))
    size = a.shape[0]
    soft = T.to_linear(T.blur(T.to_srgb(g), size / 190))
    wide = T.to_linear(T.blur(T.to_srgb(g), size / 50))
    lock = np.clip(soft / np.maximum(wide, 1e-3), 0.5, 1.8) ** 1.7
    out = a.copy()
    out[..., :3] = T.to_srgb(np.clip(T.HAIR_MID * lock, 0, 1))[..., None]
    return out


def check(size, seed):
    """Gingham as an illustrator draws it: three tones and a hand that wavers."""
    y, x = np.mgrid[0:size, 0:size] / size
    w = 0.006 * np.sin(2 * math.pi * y * 3)
    bar = lambda t: ease(np.abs((t * 7) % 1 - 0.5), 0.22, 0.27)
    a, b = bar(x + w), bar(y + 0.006 * np.sin(2 * math.pi * x * 2))
    k = 0.92 - 0.2 * a - 0.2 * b
    return T.to_srgb(np.repeat((k * brush(size, seed))[..., None], 3, -1)).astype(np.float32)


def cloth(size, seed):
    k = 0.86 * brush(size, seed)
    return T.to_srgb(np.repeat(k[..., None], 3, -1)).astype(np.float32)
