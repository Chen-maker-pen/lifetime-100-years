"""
Builds the animals of the farm in the painted look for the game: the cow of build_animals.py, lighter,
and a buffalo, a pig, a dog and a cat made of the same pieces (public/models/herd-*.glb).

  python tools/blender/build_herd.py built [--only pig,cat]
  node tools/blender/pack.mjs built public/models

There are no bones in the files: src/thazin/farm/herd.ts bends them by where each point lies.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
import build_animals as B  # noqa: E402
from build_animals import A, ball, carve, chain, curve, ease, eye, melt, mesh, mix, normals, rod, rot, shut, wobble  # noqa: E402

# how much of each part is kept, for a whole animal of about 15k triangles
KEEP = {'Coat': 0.34, 'Hoofs': 0.22, 'Udder': 0.35, 'Horns': 0.3, 'Lids': 0.16, 'Tuft': 0.35, 'Brush': 0.3, 'Smile': 0.35, 'Collar': 0.25, 'Bell': 0.14, 'Eye': 0.3, 'Lash': 0.4}
plain_put = B.put


def put(name, v, t, col, rough, keep=1.0, ao=None):
    k = next((KEEP[p] for p in KEEP if name.startswith(p)), 1) if LIGHT[0] else 1
    return plain_put(name, v, t, col, rough, keep * k)


LIGHT = [True]
B.put = put


def both(p):
    return np.concatenate([np.abs(p[..., :1]), p[..., 1:]], axis=-1)


def unit(v):
    v = A(v, dtype=float)
    return v / np.linalg.norm(v)


class Beast:
    """What every one of them has: a skin, eyes with lids and lashes, and a smile."""

    def __init__(self, whole, k, lashes=True):
        self.whole, self.k = whole, k

    def add(self, name, f, low, high, step, col, rough, keep):
        v, t = mesh(f, low, high, step)
        n = normals(f, v)
        v = v - n * f(v)[:, None]
        c = col(v, n) if callable(col) else np.broadcast_to(A(col, dtype=float), v.shape)
        a = shut(self.whole, v + n * 0.002, n, 0.16 * self.k)[:, None]
        put(name, v, t, c * a ** A([0.8, 1.05, 1.15]), rough, keep)


def lids(at, r, up=0.05, low=0.078):
    """The lids of an eye. `up` and `low` say how far open they are, for an eye of 0.108."""
    k, hi = r / 0.108, unit([0.1, 0.84, -0.42])

    def f(p):
        q = both(p)
        d = np.linalg.norm(q - at, axis=-1)
        shell = np.maximum(d - r * 1.13, r * 0.9 - d)
        top = -((q - at) @ hi) + up * k
        bottom = (q - at) @ unit([0.1, 1, 0.3]) + low * k
        return np.minimum(np.maximum(shell, top), np.maximum(shell, bottom)) - 0.004 * k
    return f


def eyes(b, at, r, iris, skin, look=0.1, up=0.05, lash=4):
    at = A(at, dtype=float)
    k, f, hi = r / 0.108, lids(at, r, up), unit([0.1, 0.84, -0.42])
    dark = A(skin) * 0.22
    lo, top = at - r * 1.3, at + r * 1.3
    b.add('Lids', f, (-top[0], lo[1], lo[2]), (top[0], top[1], top[2]), 0.0065 * k,
          lambda v, n: mix(np.broadcast_to(A(skin), v.shape), dark, ease(-np.abs(np.linalg.norm(both(v) - at, axis=-1) - r) / k, -0.006, -0.001)), 0.6, 0.5)
    for s in (1, -1):
        eye(f'Eye{"L" if s > 0 else "R"}', at * [s, 1, 1], r, rot('y', look * s) @ rot('x', 0.02), iris)
        across = -np.cross(hi, A([0, 0, 1.0]))
        across = unit(across) * np.sign(across[0])
        ahead = np.cross(across, hi)
        ahead *= np.sign(ahead[2])
        for j in range(lash):
            a = 1.05 - j * 0.3
            w = across * math.cos(a) + ahead * math.sin(a)
            o = at + hi * (up + 0.004) * k + w * math.sqrt((r * 1.1) ** 2 - ((up + 0.004) * k) ** 2)
            long = (0.045 + 0.008 * j) * k
            line = curve([o, o + w * long * 0.55 + hi * 0.006 * k, o + w * long * 0.9 + hi * (0.03 + 0.004 * j) * k], 5) * [s, 1, 1]
            g = (lambda line: lambda p: chain(p, line, np.linspace(0.0085, 0.0015, len(line)) * k))(line)
            c = o * [s, 1, 1]
            v, t = mesh(g, c - 0.1 * k, c + 0.12 * k, 0.0055 * k)
            put(f'Lash{s}{j}', v, t, np.broadcast_to(A([0.02, 0.01, 0.006]), v.shape), 0.7, 0.5)


def smile(head, pts, n=6):
    """A line on the face: the points are drawn onto the skin of `head`."""
    line = curve(pts, n)
    for _ in range(14):
        line = line - normals(head, line, 0.002) * head(line)[:, None]
    line[0, 0] = 0
    return lambda p: chain(both(p), line, [0.0] * len(line))


def blush(c, q, at, r, col=(0.95, 0.38, 0.3), a=0.55):
    return mix(c, col, np.exp(-(np.linalg.norm(q - A(at), axis=-1) / r) ** 2) * a)


# ---------------------------------------------------------------------------

def buffalo():
    """A water buffalo (ကျွဲ): slate grey and broad, with a great pair of horns swept back."""
    neck = ((0, 1.0, 0.46), (0, 1.22, 0.86))
    horn = curve([(0.12, 1.46, 0.92), (0.33, 1.52, 0.86), (0.55, 1.58, 0.7), (0.63, 1.7, 0.47), (0.55, 1.85, 0.28)], 7)
    at, r = A([0.145, 1.37, 1.14]), 0.102
    tail = curve([(0, 1.1, -0.86), (0.02, 1.13, -1.0), (0.06, 0.9, -1.1), (0.09, 0.6, -1.1), (0.12, 0.45, -1.12)], 6)
    turn = rot('z', 0.25) @ rot('y', 0.4)

    def trunk(p):
        q = both(p)
        d = ball(p, (0, 0.95, -0.08), (0.4, 0.37, 0.72))
        d = melt(d, ball(p, (0, 0.82, -0.12), (0.43, 0.34, 0.55)), 0.14)
        d = melt(d, ball(p, (0, 0.95, 0.36), (0.33, 0.38, 0.3)), 0.14)
        d = melt(d, ball(q, (0.14, 1.0, -0.62), (0.24, 0.28, 0.25)), 0.14)
        d = melt(d, rod(p, *neck, 0.27, 0.2), 0.16)
        front = chain(q, [(0.21, 0.8, 0.36), (0.215, 0.44, 0.38), (0.215, 0.33, 0.37), (0.215, 0.1, 0.37)], [0.17, 0.11, 0.112, 0.094])
        back = chain(q, [(0.23, 0.86, -0.56), (0.24, 0.55, -0.52), (0.235, 0.38, -0.62), (0.235, 0.1, -0.6)], [0.22, 0.14, 0.105, 0.095])
        return melt(d, melt(front, back, 0.02), 0.1)

    def head(p):
        q = both(p)
        d = ball(p, (0, 1.36, 0.97), (0.235, 0.22, 0.23))
        d = melt(d, rod(p, (0, 1.32, 1.04), (0, 1.14, 1.32), 0.17, 0.15), 0.09)
        d = melt(d, ball(p, (0, 1.12, 1.35), (0.215, 0.14, 0.14)), 0.08)
        d = melt(d, ball(p, (0, 1.03, 1.28), (0.15, 0.08, 0.13)), 0.04)
        d = carve(d, ball(q, at, (r * 0.97,) * 3), 0.02)
        return carve(d, ball(q, (0.1, 1.17, 1.475), (0.04, 0.028, 0.03), rot('z', 0.5)), 0.03)

    def ears(q):
        d = ball(q, (0.37, 1.33, 0.86), (0.17, 0.085, 0.04), turn)
        return carve(d, ball(q, (0.375, 1.33, 0.91), (0.125, 0.055, 0.035), turn), 0.03)

    grin = smile(head, [(0, 1.055, 1.5), (0.07, 1.045, 1.49), (0.15, 1.07, 1.44), (0.21, 1.14, 1.33)])
    skin = lambda p: melt(melt(melt(trunk(p), carve(head(p), grin(p) - 0.004, 0.02), 0.06), ears(both(p)), 0.035), chain(p, tail, np.linspace(0.05, 0.024, len(tail))), 0.06)
    horns = lambda p: chain(both(p) * [1, 1, 1], horn, 0.078 * np.sin(np.linspace(1.5, 2.95, len(horn))) + 0.006)

    def hoofs(p):
        q, d = both(p), 9.0
        for z, x in ((0.385, 0.215), (-0.585, 0.235)):
            h = np.maximum(rod(q, (x, 0.13, z - 0.005), (x, 0.0, z + 0.025), 0.098, 0.132), 0.002 - q[..., 1])
            d = np.minimum(d, carve(h, rod(q, (x, 0.15, z + 0.17), (x, -0.02, z + 0.18), 0.014, 0.026), 0.02))
        return d

    def brush(p):
        d = 9.0
        for a, c in ((0, 0), (0.05, 0.02), (-0.04, 0.03), (0.01, -0.05)):
            line = curve([(0.11, 0.5, -1.11), (0.12 + a * 0.7, 0.4, -1.13 + c), (0.13 + a, 0.24, -1.1 + c)], 5)
            d = melt(d, chain(p, line, 0.008 + 0.042 * np.sin(np.linspace(0.45, 3.1, len(line)))), 0.018)
        return d

    def tuft(p):
        d = 9.0
        for x0, x1, y1, z1 in ((0, 0.05, 1.5, 1.2), (-0.05, -0.05, 1.49, 1.19), (0.06, 0.12, 1.53, 1.15), (-0.08, -0.13, 1.54, 1.14), (0.0, -0.01, 1.63, 1.06)):
            line = curve([(x0, 1.55, 0.9), ((x0 + x1) / 2, 1.62, 1.03), (x1, y1, z1)], 5)
            d = melt(d, chain(p, line, 0.004 + 0.036 * np.sin(np.linspace(0.7, 3.1, len(line)))), 0.015)
        return d

    GREY, PALE, ROSE = A([0.1, 0.1, 0.125]), A([0.36, 0.33, 0.34]), A([0.52, 0.3, 0.29])

    def coat(p, n):
        q = both(p)
        c = GREY * (1 + 0.55 * ease(n[:, 1], -0.2, 1) + 0.13 * wobble(p * [1, 2, 1], 14, 4))[:, None]
        c = mix(c, PALE * 0.8, ease(-n[:, 1], 0.3, 1) * (p[:, 1] > 0.3) * 0.6)
        # the pale chevron on the chest, and pale socks
        c = mix(c, PALE * 1.25, ease(0.05 - np.abs(p[:, 1] - 0.82 - q[:, 0] * 0.9) + wobble(p, 25) * 0.012, 0, 0.02) * ease(p[:, 2], 0.45, 0.56) * ease(-q[:, 0], -0.3, -0.24) * (p[:, 1] < 1.05))
        c = mix(c, PALE, ease(-p[:, 1] + wobble(p, 21) * 0.02, -0.33, -0.27) * 0.75 * (p[:, 2] > -0.9))
        c = mix(c, ROSE, ease(-ball(p, (0, 1.1, 1.38), (0.24, 0.14, 0.17)) + wobble(p, 15) * 0.008, -0.01, 0.05) * 0.95)
        c = blush(c, q, (0.2, 1.24, 1.14), 0.065, (0.7, 0.3, 0.27), 0.5)
        c = mix(c, (0.1, 0.04, 0.04), ease(-ball(q, (0.1, 1.17, 1.475), (0.04, 0.028, 0.04), rot('z', 0.5)), -0.012, 0.004))
        return mix(c, ROSE, ease(-ball(q, (0.38, 1.33, 0.905), (0.125, 0.056, 0.042), turn), -0.012, 0.012) * (q[:, 0] > 0.25))

    b = Beast(lambda p: np.min([skin(p), hoofs(p), horns(p)], axis=0), 1.1)
    b.add('Coat', skin, (-0.62, 0.0, -1.24), (0.62, 1.66, 1.55), 0.0125, coat, 0.62, 0.24)
    b.add('Hoofs', hoofs, (-0.42, -0.02, -0.8), (0.42, 0.26, 0.62), 0.012, lambda v, n: np.broadcast_to(A([0.045, 0.038, 0.04]), v.shape) * (1 + n[:, 1:2]), 0.45, 0.4)
    b.add('Horns', horns, (-0.76, 1.3, 0.16), (0.76, 1.95, 1.06), 0.0105, lambda v, n: A([0.17, 0.13, 0.115]) * (1 + 0.3 * np.sin(np.linalg.norm(v, axis=-1) * 95) * (np.abs(v[:, 0]) < 0.6) + 0.5 * ease(v[:, 1], 1.65, 1.88))[:, None], 0.4, 0.5)
    b.add('Tuft', tuft, (-0.24, 1.4, 0.8), (0.24, 1.74, 1.28), 0.0095, lambda v, n: A([0.045, 0.036, 0.04]) * (1 + ease(n[:, 1], -0.3, 1))[:, None], 0.5, 0.45)
    b.add('Brush', brush, (-0.02, 0.12, -1.28), (0.3, 0.64, -0.98), 0.0105, (0.04, 0.034, 0.038), 0.55, 0.45)
    b.add('Smile', lambda p: grin(p) - 0.005, (-0.28, 0.95, 1.2), (0.28, 1.22, 1.56), 0.005, (0.07, 0.025, 0.025), 0.8, 0.3)
    eyes(b, at, r, ((0.1, 0.045, 0.012), (0.48, 0.24, 0.07)), GREY * 1.7, up=0.04)


def pig():
    """A pig (ဝက်): a pink barrel on short legs, a round snout and a curl of a tail."""
    at, r = A([0.09, 0.6, 0.565]), 0.062
    turn = rot('z', -0.35) @ rot('x', 0.75)
    curl = A([(0.035 * math.sin(a) * (1 - a / 30), 0.5 + 0.035 * math.cos(a), -0.43 - a * 0.0075) for a in np.linspace(0, 10.5, 44)])
    snout = rot('x', 0.1)

    def trunk(p):
        q = both(p)
        d = ball(p, (0, 0.415, -0.06), (0.265, 0.255, 0.385))
        d = melt(d, ball(p, (0, 0.36, -0.04), (0.27, 0.22, 0.3)), 0.08)
        d = melt(d, ball(q, (0.09, 0.42, -0.24), (0.165, 0.2, 0.17)), 0.09)
        d = melt(d, rod(p, (0, 0.43, 0.2), (0, 0.5, 0.36), 0.2, 0.175), 0.1)
        front = chain(q, [(0.13, 0.33, 0.17), (0.135, 0.17, 0.18), (0.135, 0.07, 0.175)], [0.1, 0.066, 0.052])
        back = chain(q, [(0.14, 0.34, -0.27), (0.145, 0.18, -0.28), (0.145, 0.07, -0.29)], [0.125, 0.072, 0.053])
        return melt(d, melt(front, back, 0.02), 0.05)

    def head(p):
        q = both(p)
        d = ball(p, (0, 0.535, 0.43), (0.185, 0.178, 0.18))
        d = melt(d, ball(q, (0.085, 0.47, 0.475), (0.105, 0.1, 0.105)), 0.05)
        d = melt(d, rod(p, (0, 0.52, 0.5), (0, 0.495, 0.635), 0.1, 0.075), 0.05)
        disc = (p - A([0, 0.497, 0.67])) @ snout
        d = melt(d, np.maximum(np.linalg.norm(disc[..., :2] * [0.86, 1], axis=-1) - 0.072, np.abs(disc[..., 2]) - 0.02) - 0.014, 0.022)
        d = carve(d, ball(q, at, (r * 0.97,) * 3), 0.012)
        return carve(d, ball(q, (0.031, 0.503, 0.709), (0.0155, 0.024, 0.02)), 0.012)

    def ears(q):
        # leaves that fold forward
        d = ball(q, (0.15, 0.715, 0.45), (0.072, 0.03, 0.115), turn)
        return carve(d, ball(q, (0.153, 0.697, 0.465), (0.05, 0.022, 0.09), turn), 0.018)

    grin = smile(head, [(0, 0.405, 0.6), (0.05, 0.4, 0.6), (0.1, 0.42, 0.575), (0.145, 0.475, 0.53)])
    skin = lambda p: melt(melt(melt(trunk(p), carve(head(p), grin(p) - 0.0025, 0.012), 0.04), ears(both(p)), 0.02), chain(p, curl, np.linspace(0.019, 0.011, len(curl))), 0.02)

    def hoofs(p):
        q, d = both(p), 9.0
        for z, x in ((0.18, 0.135), (-0.288, 0.145)):
            h = np.maximum(rod(q, (x, 0.065, z), (x, 0.0, z + 0.01), 0.055, 0.066), 0.002 - q[..., 1])
            d = np.minimum(d, carve(h, rod(q, (x, 0.07, z + 0.082), (x, -0.02, z + 0.085), 0.008, 0.015), 0.012))
        return d

    PINK, DEEP, SPOT = A([0.9, 0.45, 0.37]), A([0.82, 0.27, 0.24]), A([0.13, 0.075, 0.07])

    def coat(p, n):
        q = both(p)
        c = PINK * (1 + 0.12 * ease(n[:, 1], -0.6, 1) + 0.035 * wobble(p, 30, 2))[:, None]
        c = mix(c, (0.96, 0.66, 0.54), ease(-n[:, 1], 0, 0.9) * 0.5)
        spot = np.min([ball(p, (0.16, 0.56, -0.14), (0.15, 0.13, 0.13)), ball(p, (-0.2, 0.5, 0.06), (0.1, 0.1, 0.1)), ball(p, (-0.12, 0.56, -0.3), (0.12, 0.12, 0.09)), ball(p, (0.13, 0.66, 0.42), (0.1, 0.13, 0.17))], axis=0) + wobble(p, 30) * 0.012
        c = mix(c, SPOT, ease(-spot, -0.004, 0.005))
        c = mix(c, DEEP, ease(-ball(p, (0, 0.497, 0.69), (0.105, 0.09, 0.035)), -0.005, 0.01) * 0.75)
        c = mix(c, (0.3, 0.05, 0.05), ease(-ball(q, (0.031, 0.503, 0.709), (0.0155, 0.024, 0.026)), -0.006, 0.002))
        c = blush(c, q, (0.13, 0.5, 0.57), 0.04, (0.96, 0.24, 0.22), 0.65)
        c = mix(c, DEEP, ease(-ball(q, (0.153, 0.694, 0.468), (0.052, 0.026, 0.092), turn), -0.008, 0.008) * 0.8)
        return mix(c, (0.34, 0.2, 0.13), ease(-p[:, 1], -0.15, -0.05) * 0.5)

    b = Beast(lambda p: np.minimum(skin(p), hoofs(p)), 0.6)
    b.add('Coat', skin, (-0.33, 0, -0.56), (0.33, 0.88, 0.76), 0.0066, coat, 0.5, 0.3)
    b.add('Hoofs', hoofs, (-0.23, -0.015, -0.38), (0.23, 0.14, 0.28), 0.0065, (0.2, 0.1, 0.085), 0.45, 0.4)
    b.add('Smile', lambda p: grin(p) - 0.003, (-0.19, 0.35, 0.48), (0.19, 0.52, 0.66), 0.0032, (0.35, 0.06, 0.05), 0.8, 0.3)
    eyes(b, at, r, ((0.05, 0.1, 0.16), (0.2, 0.44, 0.62)), PINK * 0.9)


def dog():
    """A village dog (ခွေး): tan and cream, ears up, tongue out, tail over its back."""
    at, r = A([0.062, 0.645, 0.395]), 0.043
    turn = rot('z', -0.3) @ rot('x', -0.1)
    tail = curve([(0, 0.44, -0.23), (0, 0.53, -0.32), (0.01, 0.65, -0.34), (0.02, 0.72, -0.26), (0.03, 0.7, -0.18)], 7)

    def trunk(p):
        q = both(p)
        d = ball(p, (0, 0.385, -0.03), (0.105, 0.11, 0.24))
        d = melt(d, ball(p, (0, 0.38, 0.12), (0.115, 0.14, 0.12)), 0.06)
        d = melt(d, ball(q, (0.045, 0.385, -0.17), (0.082, 0.11, 0.09)), 0.05)
        d = melt(d, rod(p, (0, 0.44, 0.15), (0, 0.58, 0.27), 0.09, 0.075), 0.06)
        front = chain(q, [(0.068, 0.34, 0.135), (0.072, 0.18, 0.13), (0.072, 0.035, 0.135)], [0.058, 0.034, 0.029])
        back = chain(q, [(0.075, 0.34, -0.18), (0.08, 0.21, -0.15), (0.078, 0.14, -0.215), (0.078, 0.035, -0.205)], [0.075, 0.046, 0.032, 0.029])
        d = melt(d, melt(front, back, 0.01), 0.035)
        for z, x in ((0.158, 0.072), (-0.182, 0.078)):
            d = melt(d, ball(q, (x, 0.026, z), (0.037, 0.027, 0.05)), 0.02)
        return np.maximum(d, -p[..., 1] + 0.001)

    def head(p):
        q = both(p)
        d = ball(p, (0, 0.635, 0.305), (0.118, 0.11, 0.112))
        d = melt(d, ball(q, (0.05, 0.595, 0.34), (0.065, 0.06, 0.065)), 0.03)
        d = melt(d, rod(p, (0, 0.6, 0.37), (0, 0.582, 0.47), 0.058, 0.044), 0.035)
        d = melt(d, ball(q, (0.018, 0.568, 0.465), (0.036, 0.032, 0.04)), 0.02)
        return carve(d, ball(q, at, (r * 0.97,) * 3), 0.008)

    def ears(q):
        d = np.maximum(ball(q, (0.088, 0.75, 0.275), (0.05, 0.1, 0.024), turn), -9)
        return carve(d, ball(q, (0.09, 0.745, 0.297), (0.032, 0.075, 0.02), turn), 0.012)

    grin = smile(head, [(0, 0.545, 0.49), (0.03, 0.54, 0.48), (0.062, 0.55, 0.44), (0.088, 0.58, 0.385)])
    skin = lambda p: melt(melt(melt(trunk(p), carve(head(p), grin(p) - 0.002, 0.008), 0.03), ears(both(p)), 0.014), chain(p, tail, 0.012 + 0.03 * np.sin(np.linspace(0.5, 2.9, len(tail)))), 0.03)
    nose = lambda p: melt(ball(p, (0, 0.617, 0.508), (0.027, 0.02, 0.02)), ball(p, (0, 0.6, 0.508), (0.01, 0.014, 0.012)), 0.01)
    tongue = lambda p: np.maximum(chain(p * [0.62, 1, 1], curve([(0.004, 0.543, 0.45), (0.004, 0.53, 0.495), (0.005, 0.49, 0.508)], 5), np.linspace(0.011, 0.014, 11)), -9)
    TAN, CREAM, DARK = A([0.62, 0.285, 0.085]), A([0.93, 0.76, 0.54]), A([0.09, 0.04, 0.025])

    def coat(p, n):
        q = both(p)
        e = wobble(p, 45) * 0.008 + wobble(p, 90, 3) * 0.004
        c = TAN * (1 + 0.3 * ease(n[:, 1], -0.2, 1) + 0.1 * wobble(p * [1, 2, 1], 40, 3))[:, None]
        pale = np.min([ball(p, (0, 0.3, 0.2), (0.085, 0.2, 0.11)), ball(p, (0, 0.27, -0.02), (0.085, 0.07, 0.26)), ball(p, (0, 0.55, 0.46), (0.09, 0.055, 0.12)), ball(p, (0, 0.53, 0.34), (0.1, 0.06, 0.12)),
                       ball(p, (0.02, 0.71, -0.2), (0.07, 0.05, 0.07)), np.abs(p[:, 0]) - 0.016 + 9 * (p[:, 2] < 0.36)], axis=0) + e
        c = mix(c, CREAM, ease(-pale, -0.006, 0.008))
        c = mix(c, CREAM, ease(-p[:, 1] + e, -0.12, -0.1))
        c = mix(c, DARK * 2.2, ease(ball(q, (0.088, 0.75, 0.275), (0.06, 0.12, 0.05), turn) * -1, 0, 0.01) * ease(p[:, 1], 0.78, 0.82) * 0.7)
        c = mix(c, (0.85, 0.42, 0.34), ease(-ball(q, (0.09, 0.745, 0.299), (0.032, 0.073, 0.022), turn), -0.006, 0.006) * (p[:, 1] > 0.68) * 0.8)
        return blush(c, q, (0.088, 0.592, 0.39), 0.025, a=0.5)

    b = Beast(lambda p: np.minimum(skin(p), nose(p)), 0.4)
    b.add('Coat', skin, (-0.18, -0.005, -0.4), (0.18, 0.88, 0.54), 0.0046, coat, 0.7, 0.26)
    b.add('Nose', nose, (-0.04, 0.57, 0.47), (0.04, 0.65, 0.545), 0.0035, (0.02, 0.014, 0.014), 0.2, 0.35)
    b.add('Tongue', tongue, (-0.05, 0.45, 0.42), (0.05, 0.57, 0.54), 0.0035, (0.86, 0.2, 0.22), 0.35, 0.35)
    b.add('Smile', lambda p: grin(p) - 0.0024, (-0.12, 0.52, 0.36), (0.12, 0.61, 0.52), 0.0026, (0.06, 0.02, 0.016), 0.8, 0.3)
    eyes(b, at, r, ((0.1, 0.045, 0.012), (0.5, 0.24, 0.06)), TAN * 0.9, lash=0)


def cat():
    """A ginger cat (ကြောင်): stripes, green eyes, whiskers and a long tail."""
    at, r = A([0.047, 0.392, 0.245]), 0.036
    turn = rot('z', -0.32)
    tail = curve([(0, 0.26, -0.15), (0, 0.29, -0.23), (0.01, 0.4, -0.28), (0.03, 0.5, -0.25), (0.06, 0.55, -0.27), (0.09, 0.53, -0.31)], 7)

    def trunk(p):
        q = both(p)
        d = ball(p, (0, 0.225, -0.02), (0.078, 0.08, 0.16))
        d = melt(d, ball(p, (0, 0.215, 0.085), (0.072, 0.085, 0.075)), 0.04)
        d = melt(d, ball(q, (0.03, 0.225, -0.11), (0.062, 0.078, 0.065)), 0.04)
        d = melt(d, rod(p, (0, 0.25, 0.09), (0, 0.33, 0.145), 0.062, 0.056), 0.04)
        front = chain(q, [(0.042, 0.19, 0.09), (0.045, 0.03, 0.095)], [0.036, 0.021])
        back = chain(q, [(0.05, 0.2, -0.115), (0.054, 0.12, -0.095), (0.05, 0.03, -0.125)], [0.05, 0.032, 0.021])
        d = melt(d, melt(front, back, 0.01), 0.022)
        for z, x in ((0.11, 0.045), (-0.108, 0.05)):
            d = melt(d, ball(q, (x, 0.02, z), (0.027, 0.021, 0.034)), 0.012)
        return np.maximum(d, -p[..., 1] + 0.001)

    def head(p):
        q = both(p)
        d = ball(p, (0, 0.385, 0.18), (0.101, 0.088, 0.088))
        d = melt(d, ball(q, (0.04, 0.358, 0.205), (0.052, 0.045, 0.05)), 0.025)
        d = melt(d, ball(q, (0.015, 0.351, 0.258), (0.025, 0.02, 0.024)), 0.018)
        return carve(d, ball(q, at, (r * 0.97,) * 3), 0.006)

    def ears(q):
        # a cone pressed flat
        k = (q - A([0.068, 0.45, 0.165])) @ turn
        y = k[..., 1]
        d = (np.hypot(k[..., 0], (k[..., 2]) * 2.6) - 0.042 * (1 - (y + 0.01) / 0.1)) * 0.62
        d = np.maximum(d, np.maximum(-y - 0.03, y - 0.082)) - 0.005
        hole = (np.hypot(k[..., 0], (k[..., 2] - 0.02) * 1.6) - 0.032 * (1 - (y + 0.005) / 0.085)) * 0.6
        return carve(d, hole, 0.008)

    grin = smile(head, [(0, 0.347, 0.285), (0.012, 0.337, 0.283), (0.028, 0.337, 0.272), (0.042, 0.348, 0.255)])
    skin = lambda p: melt(melt(melt(trunk(p), carve(head(p), grin(p) - 0.0015, 0.005), 0.022), ears(both(p)), 0.012), chain(p, tail, np.linspace(0.022, 0.019, len(tail))), 0.02)
    nose = lambda p: ball(p, (0, 0.364, 0.28), (0.0095, 0.0065, 0.007))

    def whiskers(p):
        q, d = both(p), 9.0
        for j, (y, z) in enumerate(((0.372, 0.21), (0.352, 0.215), (0.334, 0.205))):
            d = np.minimum(d, chain(q, curve([(0.03, 0.352 + 0.003 * (1 - j), 0.268), (0.075, (0.352 + y) / 2 + 0.006, 0.255), (0.125, y, z)], 4), np.linspace(0.0021, 0.0011, 9)))
        return d
    GOLD, RUST, CREAM = A([0.86, 0.4, 0.09]), A([0.5, 0.15, 0.03]), A([0.97, 0.84, 0.66])

    def coat(p, n):
        q = both(p)
        e = wobble(p, 60) * 0.005
        c = GOLD * (1 + 0.15 * ease(n[:, 1], -0.2, 1))[:, None]
        # stripes: hoops down the back and the tail, three on the brow
        hoop = np.sin(p[:, 2] * 105 + wobble(p, 30) * 1.4) * (p[:, 2] < 0.1) * ease(p[:, 1], 0.17, 0.22)
        tailed = (p[:, 2] < -0.19)
        hoop = np.where(tailed, np.sin((p[:, 1] - p[:, 0]) * 95), hoop)
        brow = np.sin(p[:, 0] * 190 + 1.57) * ease(p[:, 1], 0.425, 0.435) * (p[:, 2] > 0.12)
        cheek = np.sin(p[:, 1] * 190) * (q[:, 0] > 0.078) * (p[:, 2] > 0.1) * (p[:, 1] < 0.43)
        c = mix(c, RUST, ease(np.maximum(np.maximum(hoop, brow), cheek), 0.25, 0.6) * 0.85)
        pale = np.min([ball(p, (0, 0.2, 0.14), (0.055, 0.1, 0.07)), ball(p, (0, 0.15, -0.02), (0.06, 0.035, 0.17)), ball(p, (0, 0.335, 0.26), (0.055, 0.035, 0.06)), ball(p, (0.09, 0.535, -0.3), (0.045, 0.05, 0.05))], axis=0) + e
        c = mix(c, CREAM, ease(-pale, -0.004, 0.006))
        c = mix(c, CREAM, ease(-p[:, 1] + e, -0.075, -0.06))
        k = (q - A([0.068, 0.45, 0.165])) @ turn
        c = mix(c, (0.92, 0.45, 0.38), ease(0.026 * (1 - k[:, 1] / 0.08) - np.abs(k[:, 0]), 0, 0.006) * (k[:, 2] > 0.0) * (k[:, 1] > 0.005) * ease(n[:, 2], 0.1, 0.5) * 0.9)
        return blush(c, q, (0.066, 0.35, 0.245), 0.018, a=0.55)

    b = Beast(lambda p: np.minimum(skin(p), nose(p)), 0.3)
    b.add('Coat', skin, (-0.14, -0.004, -0.36), (0.14, 0.58, 0.31), 0.0032, coat, 0.7, 0.26)
    b.add('Nose', nose, (-0.015, 0.35, 0.268), (0.015, 0.376, 0.292), 0.0018, (0.85, 0.25, 0.24), 0.3, 0.4)
    b.add('Whiskers', whiskers, (-0.135, 0.32, 0.19), (0.135, 0.385, 0.28), 0.0016, (0.98, 0.94, 0.86), 0.5, 0.25)
    b.add('Smile', lambda p: grin(p) - 0.0016, (-0.055, 0.325, 0.235), (0.055, 0.36, 0.296), 0.0017, (0.3, 0.07, 0.04), 0.8, 0.3)
    eyes(b, at, r, ((0.06, 0.2, 0.05), (0.45, 0.72, 0.18)), GOLD * 0.9, lash=0)


HERD = {'cow': B.cow, 'buffalo': buffalo, 'pig': pig, 'dog': dog, 'cat': cat}

if __name__ == '__main__':
    out = sys.argv[1]
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else HERD
    os.makedirs(out, exist_ok=True)
    for who in only:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        HERD[who]()
        tris = {o.name: len(o.data.polygons) for o in bpy.data.objects}
        print(who, sum(tris.values()), tris)
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, f'herd-{who}.glb'), export_format='GLB', export_yup=True, export_apply=True,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False)
