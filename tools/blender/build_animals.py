"""
Builds the farm animals in the painted look (public/models/animal-*.glb), headless:

  pip install bpy numpy scikit-image
  python tools/blender/build_animals.py built [--only cow]
  node tools/blender/pack.mjs built public/models

An animal is a handful of soft solids (signed distances) melted together, cut
into triangles, and coloured by rules per point: coat, patches, blush, hooves.
Game space: y up, facing +z, metres.
"""
import math
import os
import sys

import bpy  # noqa: I001
import numpy as np
from skimage import measure

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textures import to_srgb  # noqa: E402

A = np.array


def ease(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ball(p, c, r, turn=None):
    d = p - A(c)
    if turn is not None:
        d = d @ turn
    r = A(r, dtype=float)
    k0 = np.linalg.norm(d / r, axis=-1)
    k1 = np.linalg.norm(d / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def rod(p, a, b, ra, rb):
    a, b = A(a, dtype=float), A(b, dtype=float)
    d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


def chain(p, pts, rs):
    return np.min([rod(p, pts[i], pts[i + 1], rs[i], rs[i + 1]) for i in range(len(pts) - 1)], axis=0)


def curve(pts, n=10):
    """A smooth line through points."""
    pts = A(pts, dtype=float)
    q = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t * t + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    return A([*out, pts[-1]])


def melt(a, b, k):
    h = np.clip(k - np.abs(a - b), 0, None) / k
    return np.minimum(a, b) - h * h * k * 0.25


def carve(a, b, k):
    return -melt(-a, b, k)


def rot(axis, a):
    c, s = math.cos(a), math.sin(a)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    m = np.eye(3)
    m[i, i] = m[j, j] = c
    m[i, j], m[j, i] = -s, s
    return m


def wobble(p, f, seed=0.0):
    """Smooth noise in space, about -1..1."""
    x, y, z = (p[..., k] * f + seed * (k + 1.7) for k in range(3))
    return (np.sin(x * 1.3 + np.sin(y * 1.7)) + np.sin(y * 1.1 + np.sin(z * 1.9 + 1)) + np.sin(z * 1.2 + np.sin(x * 1.5 + 2))) / 3


def mesh(f, low, high, step):
    """The surface of a distance function, looked up in slabs."""
    low, high = A(low), A(high)
    ax = [np.arange(low[k], high[k], step) for k in range(3)]
    g = np.stack(np.meshgrid(*ax, indexing='ij'), axis=-1)
    d = np.concatenate([f(part) for part in np.array_split(g, 12, axis=0)], axis=0)
    v, t, n, _ = measure.marching_cubes(d, 0, spacing=(step,) * 3)
    return v + low, t[:, ::-1]


def mix(c, d, a):
    a = np.clip(a, 0, 1)[..., None]
    return c * (1 - a) + A(d) * a


def put(name, v, t, col, rough, keep=1.0, ao=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x, -z, y) for x, y, z in v], [], [[int(i) for i in f] for f in t])
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    c = np.ones((len(v), 4), dtype=np.float32)
    c[:, :3] = np.clip(col, 0, 1)
    ca.data.foreach_set('color', c.ravel())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    if keep < 1:
        m = o.modifiers.new('d', 'DECIMATE')
        m.ratio = keep
        bpy.ops.object.modifier_apply(modifier='d')
    o.data.shade_smooth()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    n = m.node_tree.nodes.new('ShaderNodeVertexColor')
    n.layer_name = 'Col'
    m.node_tree.links.new(n.outputs['Color'], b.inputs['Base Color'])
    o.data.materials.append(m)
    o.select_set(False)
    return o


def shut(f, v, n, reach=0.16, steps=5):
    """Soft shadow where the surface faces itself."""
    a = np.zeros(len(v))
    for i in range(1, steps + 1):
        h = reach * i / steps
        a += np.clip(h - f(v + n * h), 0, None) / h / steps
    return np.clip(1 - a * 0.95, 0.35, 1)


def normals(f, v, e=0.004):
    g = np.stack([f(v + A(d) * e) - f(v - A(d) * e) for d in np.eye(3)], axis=-1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)


def eye(name, c, r, aim, iris):
    """A painted eyeball: white, wide iris lit from below, pupil and two lights."""
    nu, nv = 48, 40
    u, w = np.meshgrid(np.linspace(0, 2 * math.pi, nu, endpoint=False), np.linspace(0, 1, nv) ** 1.25 * math.pi * 0.62)
    d = np.stack([np.sin(w) * np.cos(u), np.sin(w) * np.sin(u), np.cos(w)], axis=-1).reshape(-1, 3)
    t = [[a * nu + b, (a + 1) * nu + b, (a + 1) * nu + (b + 1) % nu] for a in range(nv - 1) for b in range(nu)] + \
        [[a * nu + b, (a + 1) * nu + (b + 1) % nu, a * nu + (b + 1) % nu] for a in range(nv - 1) for b in range(nu)]
    x, y = d[:, 0], d[:, 1]
    q = np.hypot(x, y) + (d[:, 2] < 0) * 2
    col = np.ones((len(d), 3)) * A([0.92, 0.9, 0.86])
    col = mix(col, (0.02, 0.012, 0.01), (0.66 - q) / 0.05)
    glow = ease(-y, -0.35, 0.5)[:, None]
    ring = A(iris[0]) * (1 - glow) + A(iris[1]) * glow
    a = np.clip((0.59 - q) / 0.06, 0, 1)[:, None]
    col = col * (1 - a) + ring * a
    col = mix(col, (0.006, 0.005, 0.005), (0.36 - q) / 0.05)
    col = mix(col, (1, 1, 1), (0.16 - np.hypot(x + 0.2, y - 0.24)) / 0.04)
    col = mix(col, (0.9, 0.88, 0.8), (0.075 - np.hypot(x - 0.2, y + 0.22)) / 0.04)
    return put(name, A(c) + (d * r) @ aim.T, t, col, 0.08)


# ---------------------------------------------------------------------------

def cow():
    """A village cow (နွားမ): a small hump, a dewlap, chestnut and cream, a blue collar and a brass bell."""
    both = lambda p: np.concatenate([np.abs(p[..., :1]), p[..., 1:]], axis=-1)
    tail = curve([(0, 1.0, -0.76), (0.02, 1.07, -0.93), (0.1, 0.9, -1.08), (0.17, 0.62, -1.05), (0.24, 0.45, -1.1)], 6)
    horn = curve([(0.13, 1.66, 0.84), (0.25, 1.7, 0.84), (0.315, 1.79, 0.87), (0.285, 1.9, 0.9)], 6)
    ear_turn = rot('z', -0.3) @ rot('y', 0.35)
    neck = ((0, 0.93, 0.36), (0, 1.3, 0.78))
    eye_at, eye_r = A([0.128, 1.475, 1.055]), 0.108

    def ears(q):
        d = ball(q, (0.345, 1.515, 0.82), (0.155, 0.078, 0.036), ear_turn)
        return carve(d, ball(q, (0.35, 1.515, 0.872), (0.115, 0.05, 0.035), ear_turn), 0.03)

    def trunk(p):
        q = both(p)
        d = ball(p, (0, 0.84, -0.1), (0.315, 0.315, 0.6))
        d = melt(d, ball(p, (0, 0.75, -0.14), (0.33, 0.29, 0.44)), 0.12)
        d = melt(d, ball(p, (0, 0.83, 0.3), (0.265, 0.33, 0.27)), 0.12)
        d = melt(d, ball(q, (0.11, 0.91, -0.55), (0.2, 0.26, 0.23)), 0.12)
        d = melt(d, ball(p, (0, 1.2, 0.17), (0.11, 0.15, 0.17), rot('x', 0.35)), 0.16)
        d = melt(d, rod(p, *neck, 0.215, 0.165), 0.14)
        e = p * [2.6, 1, 1]  # the dewlap is a fold, not a tube
        d = melt(d, rod(e, (0, 0.62, 0.48), (0, 0.88, 0.68), 0.1, 0.07), 0.13)
        front = chain(q, [(0.17, 0.72, 0.32), (0.175, 0.4, 0.34), (0.175, 0.3, 0.335), (0.175, 0.1, 0.33)], [0.135, 0.085, 0.088, 0.074])
        back = chain(q, [(0.185, 0.78, -0.5), (0.2, 0.5, -0.46), (0.195, 0.36, -0.55), (0.195, 0.1, -0.53)], [0.18, 0.115, 0.083, 0.076])
        d = melt(d, melt(front, back, 0.02), 0.09)
        return d

    def hoofs(p):
        q = both(p)
        d = 9.0
        for z, x in ((0.345, 0.175), (-0.515, 0.195)):
            h = np.maximum(rod(q, (x, 0.12, z - 0.005), (x, 0.0, z + 0.025), 0.078, 0.108), 0.0 - q[..., 1] + 0.002)
            h = carve(h, rod(q, (x, 0.14, z + 0.14), (x, -0.02, z + 0.15), 0.012, 0.022), 0.02)
            d = np.minimum(d, h)
        return d

    def head(p):
        q = both(p)
        d = ball(p, (0, 1.47, 0.9), (0.225, 0.235, 0.225))
        d = melt(d, ball(q, (0.1, 1.38, 0.98), (0.13, 0.13, 0.14)), 0.08)
        d = melt(d, rod(p, (0, 1.43, 1.0), (0, 1.3, 1.2), 0.15, 0.13), 0.08)
        d = melt(d, ball(p, (0, 1.285, 1.21), (0.19, 0.128, 0.135)), 0.07)
        d = melt(d, ball(p, (0, 1.205, 1.16), (0.135, 0.075, 0.12)), 0.03)
        # sockets for the eyes, brows over them
        d = carve(d, ball(q, eye_at, (eye_r * 0.97,) * 3), 0.02)
        d = carve(d, ball(q, (0.085, 1.325, 1.335), (0.034, 0.024, 0.03), rot('z', 0.5)), 0.03)
        return d

    # a smile, drawn on the muzzle and pressed in a little
    smile = curve([(0.0, 1.222, 1.4), (0.06, 1.212, 1.4), (0.125, 1.232, 1.36), (0.185, 1.3, 1.25)], 6)
    for _ in range(12):
        smile = smile - normals(head, smile) * head(smile)[:, None]
    smile[0, 0] = 0
    grin = lambda p: chain(both(p), smile, [0.0] * len(smile))

    def face(p):
        return carve(head(p), grin(p) - 0.004, 0.02)

    def lids(p):
        q = both(p)
        d = np.linalg.norm(q - eye_at, axis=-1)
        shell = np.maximum(d - eye_r * 1.13, eye_r * 0.9 - d)
        n = A([0.1, 0.84, -0.42])
        n = n / np.linalg.norm(n)
        top = -((q - eye_at) @ n) + 0.05
        low = (q - eye_at) @ (A([0.1, 1, 0.3]) / np.linalg.norm([0.1, 1, 0.3])) + 0.078
        return np.minimum(np.maximum(shell, top), np.maximum(shell, low)) - 0.004

    def udder(p):
        q = both(p)
        d = ball(p, (0, 0.5, -0.27), (0.17, 0.12, 0.18))
        for z in (-0.19, -0.33):
            d = melt(d, rod(q, (0.075, 0.43, z), (0.08, 0.355, z), 0.026, 0.02), 0.035)
        return d

    def rope(p):
        return chain(p, tail, np.linspace(0.045, 0.022, len(tail)))

    def brush(p):
        d = 9.0
        for k, (a, b) in enumerate(((0, 0), (0.05, 0.02), (-0.04, 0.03), (0.02, -0.05), (-0.01, 0.06))):
            line = curve([(0.2, 0.53, -1.06), (0.245 + a * 0.7, 0.42, -1.11 + b * 0.7), (0.27 + a, 0.28, -1.1 + b), (0.235 + a * 1.4, 0.17 + 0.02 * k, -1.07 + b * 1.3)], 4)
            d = melt(d, chain(p, line, 0.008 + 0.042 * np.sin(np.linspace(0.45, 3.1, len(line)))), 0.018)
        return d

    def tuft(p):
        d = 9.0
        for x0, x1, y1, z1, r in ((0, 0.06, 1.6, 1.13, 0.045), (-0.05, -0.04, 1.58, 1.12, 0.042), (0.06, 0.13, 1.64, 1.07, 0.036), (-0.08, -0.13, 1.66, 1.05, 0.034), (0.0, -0.01, 1.79, 0.98, 0.036), (0.03, 0.09, 1.77, 0.97, 0.03)):
            line = curve([(x0, 1.69, 0.86), ((x0 + x1) / 2, 1.765, 0.97), (x1, y1, z1)], 5)
            d = melt(d, chain(p, line, 0.004 + r * np.sin(np.linspace(0.7, 3.1, len(line)))), 0.015)
        return d

    fur = lambda p: melt(melt(melt(trunk(p), face(p), 0.05), ears(both(p)), 0.035), rope(p), 0.05)
    horns = lambda p: chain(both(p), horn, np.linspace(0.05, 0.014, len(horn)))
    whole = lambda p: np.min([fur(p), hoofs(p), udder(p), horns(p), lids(p)], axis=0)

    CREAM, NUT, DARK, PINK = A([0.86, 0.69, 0.47]), A([0.36, 0.115, 0.038]), A([0.1, 0.035, 0.018]), A([0.84, 0.36, 0.3])

    def coat(p, n):
        q = both(p)
        edge = wobble(p, 11) * 0.03 + wobble(p, 27, 3) * 0.012
        patch = np.min([
            ball(p, (0.2, 1.05, -0.12), (0.33, 0.2, 0.34)), ball(p, (-0.3, 0.72, 0.02), (0.2, 0.17, 0.17)), ball(p, (0.3, 0.72, -0.62), (0.17, 0.22, 0.2)),
            ball(p, (-0.24, 0.98, -0.6), (0.2, 0.2, 0.2)), ball(p, (0.34, 0.68, 0.06), (0.12, 0.1, 0.1)), ball(p, (0, 0.92, 0.5), (0.5, 0.42, 0.24)), ball(p, (0, 1.22, 0.7), (0.5, 0.3, 0.16)),
            ball(p, (0.2, 0.36, 0.36), (0.12, 0.1, 0.14)), ball(p, (-0.22, 0.4, -0.5), (0.12, 0.13, 0.14))], axis=0) + edge
        c = np.broadcast_to(CREAM, p.shape) * (1 + 0.05 * wobble(p, 16, 5))[..., None]
        nut = NUT * (1 + 0.35 * ease(n[..., 1], -0.1, 1) + 0.14 * wobble(p * [1, 2.2, 1], 15, 9))[..., None]
        k = ease(-patch, -0.008, 0.008)[..., None]
        c = c * (1 - k) + nut * k
        # the face: cream down the middle, chestnut round the eyes and ears
        head = ease(p[..., 2] + p[..., 1] * 0.5, 1.36, 1.42)
        blaze = np.abs(p[..., 0]) - (0.055 + 0.1 * ease(-p[..., 1], -1.5, -1.3)) + edge * 0.5
        mask = np.maximum(-blaze, -ball(q, (0.18, 1.52, 0.95), (0.16, 0.185, 0.26)) * -1 * 1.0)
        m = ease(-mask, -0.006, 0.01)
        hc = mix(np.broadcast_to(CREAM * 1.04, p.shape), NUT * 1.15, m)
        c = mix(c, hc, head) if hc.ndim == 1 else c * (1 - head[..., None]) + hc * head[..., None]
        # muzzle, cheeks, ears
        c = mix(c, PINK, ease(-ball(p, (0, 1.275, 1.24), (0.215, 0.125, 0.15)) + edge * 0.25, -0.01, 0.035) * 0.95)
        c = mix(c, (0.9, 0.42, 0.33), np.exp(-(np.linalg.norm(q - A([0.19, 1.37, 1.08]), axis=-1) / 0.06) ** 2) * 0.6)
        c = mix(c, (0.3, 0.07, 0.06), ease(-ball(q, (0.085, 1.325, 1.335), (0.034, 0.024, 0.04), rot('z', 0.5)), -0.012, 0.004))
        ear = ease(-(ball(q, (0.35, 1.515, 0.82), (0.19, 0.11, 0.09), ear_turn)), 0, 0.01) * ease(q[..., 0], 0.215, 0.25)
        c = mix(c, NUT * 1.1, ear)
        c = mix(c, PINK * 0.95, ease(-ball(q, (0.355, 1.515, 0.865), (0.115, 0.052, 0.042), ear_turn), -0.012, 0.012) * ear)
        # dust on the legs, and light from the sky on the back
        c = mix(c, NUT * 0.8, ease(-p[..., 1], -0.24, -0.1) * 0.55 * (p[..., 2] > -0.7))
        tip = ease(-p[..., 2], 0.8, 0.95)
        return mix(c, NUT, tip * 0.85)

    def add(name, f, low, high, step, col, rough, keep):
        v, t = mesh(f, low, high, step)
        n = normals(f, v)
        v = v - n * f(v)[:, None]
        c = col(v, n) if callable(col) else np.broadcast_to(A(col, dtype=float), v.shape)
        a = shut(whole, v + n * 0.003, n)[:, None]
        # shadows are warm
        put(name, v, t, c * a ** A([0.8, 1.05, 1.15]), rough, keep)

    add('Coat', fur, (-0.56, 0.0, -1.2), (0.56, 1.8, 1.42), 0.0105, coat, 0.72, 0.22)
    add('Hoofs', hoofs, (-0.34, -0.02, -0.7), (0.34, 0.24, 0.56), 0.01, lambda v, n: mix(np.broadcast_to(A([0.13, 0.07, 0.045]), v.shape), (0.3, 0.17, 0.1), ease(n[:, 1], 0, 1)), 0.45, 0.4)
    add('Udder', udder, (-0.25, 0.3, -0.52), (0.25, 0.68, 0.0), 0.011, (0.86, 0.4, 0.34), 0.6, 0.5)
    add('Horns', horns, (-0.4, 1.58, 0.74), (0.4, 1.95, 0.98), 0.0085,
        lambda v, n: mix(A([0.3, 0.13, 0.07]) * (1 + 0.28 * np.sin(v[:, 1:2] * 130 + np.abs(v[:, :1]) * 60)), (0.62, 0.45, 0.28), ease(v[:, 1], 1.78, 1.9)), 0.4, 0.5)
    add('Lids', lids, (-0.28, 1.33, 0.9), (0.28, 1.62, 1.2), 0.0065,
        lambda v, n: mix(np.broadcast_to(NUT * 1.35, v.shape), DARK * 0.5, ease(-np.abs(np.linalg.norm(both(v) - eye_at, axis=-1) - eye_r), -0.006, -0.001) + ease(0.062 - ((both(v) - eye_at) @ A([0.1, 0.84, -0.42]) / 0.944), -0.006, 0.003) * (v[:, 1] > 1.46)), 0.6, 0.5)
    add('Tuft', tuft, (-0.24, 1.5, 0.76), (0.24, 1.88, 1.2), 0.0085, lambda v, n: NUT * (0.62 + 0.5 * ease(n[:, 1], -0.3, 1) + 0.25 * wobble(v * [3, 1, 1], 20))[:, None], 0.5, 0.45)
    add('Brush', brush, (-0.0, 0.08, -1.3), (0.45, 0.66, -0.92), 0.0095, lambda v, n: NUT * (0.6 + 0.35 * ease(n[:, 1], -0.5, 1) + 0.25 * wobble(v * [3, 1, 3], 20))[:, None], 0.55, 0.45)
    add('Smile', lambda p: grin(p) - 0.0045, (-0.25, 1.15, 1.1), (0.25, 1.36, 1.45), 0.0045, (0.22, 0.045, 0.035), 0.8, 0.3)
    for s in (1, -1):
        aim = rot('y', 0.1 * s) @ rot('x', 0.02)
        eye(f'Eye{"L" if s > 0 else "R"}', eye_at * [s, 1, 1], eye_r, aim, ((0.12, 0.05, 0.015), (0.5, 0.24, 0.06)))
        # curled lashes along the outer half of the lid's edge
        n = A([0.1, 0.84, -0.42]) / 0.944
        across = np.cross(n, A([0, 0, 1.0])) * -1
        across /= np.linalg.norm(across)
        across *= np.sign(across[0])
        ahead = np.cross(across, n)
        ahead *= np.sign(ahead[2])
        R = eye_r * 1.1
        for k in range(4):
            a = 1.05 - k * 0.3
            w = across * math.cos(a) + ahead * math.sin(a)
            o = eye_at + n * 0.054 + w * math.sqrt(R * R - 0.054 ** 2)
            long = 0.045 + 0.008 * k
            line = curve([o, o + w * long * 0.55 + n * 0.006, o + w * long * 0.9 + n * (0.03 + 0.004 * k)], 5)
            f = (lambda line: lambda p: chain(p, line * [s, 1, 1], np.linspace(0.0085, 0.0015, len(line))))(line)
            c = o * [s, 1, 1]
            v, t = mesh(f, c - 0.1, c + 0.12, 0.0055)
            put(f'Lash{s}{k}', v, t, np.broadcast_to(DARK * 0.3, v.shape), 0.7, 0.5)

    # the collar lies round the neck, the bell hangs from it
    a, b = map(A, neck)
    way = (b - a) / np.linalg.norm(b - a)
    mid = a + (b - a) * 0.72

    def collar(p):
        h = (p - mid) @ way
        r = trunk(p)
        return np.maximum(np.maximum(r - 0.032, -r - 0.01), np.abs(h) - 0.032) - 0.006
    add('Collar', collar, (-0.32, 0.9, 0.35), (0.32, 1.5, 1.0), 0.0095, lambda v, n: A([0.05, 0.25, 0.42]) * (1 + 0.5 * ease(n[:, 1], -0.2, 1) + 0.12 * wobble(v, 30))[:, None], 0.55, 0.5)
    at = None
    for t in np.linspace(0, 0.5, 200):  # straight down the front of the collar
        q = mid + np.cross(A([1.0, 0, 0]), way) * t
        if trunk(q[None])[0] > 0.02:
            at = q
            break
    at = at + A([0, -0.035, 0.03])

    def bell(p):
        q = p - at
        r = np.hypot(q[..., 0], q[..., 2])
        y = -q[..., 1]
        wide = 0.03 + 0.045 * ease(y, 0, 0.11) + 0.018 * ease(y, 0.1, 0.135)
        d = np.maximum(np.maximum((r - wide) * 0.85, y - 0.135), -y)
        d = carve(d, np.maximum(r - wide + 0.012, 0.1 - y), 0.01)
        ring = np.hypot(np.hypot(q[..., 0], q[..., 1] - 0.018) - 0.024, q[..., 2]) - 0.008
        clap = np.linalg.norm(q + A([0, 0.14, 0]), axis=-1) - 0.022
        return np.min([d - 0.003, ring, clap], axis=0)
    add('Bell', bell, at - A([0.12, 0.2, 0.12]), at + A([0.12, 0.07, 0.12]), 0.006, lambda v, n: A([0.78, 0.46, 0.09]) * (0.85 + 0.45 * ease(n[:, 1], -0.5, 1))[:, None], 0.3, 0.4)


ANIMALS = {'cow': cow}

if __name__ == '__main__':
    out = sys.argv[1]
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else ANIMALS
    os.makedirs(out, exist_ok=True)
    for who in only:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        ANIMALS[who]()
        tris = {o.name: len(o.data.polygons) for o in bpy.data.objects}
        print(who, sum(tris.values()), tris)
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, f'animal-{who}.glb'), export_format='GLB', export_yup=True, export_apply=True,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False)
