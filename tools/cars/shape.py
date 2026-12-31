"""Sculpting for the cars: a smooth solid from a few profile lines, and tools
to cut windows, lamps, grilles and shut lines out of its skin.

One half of each car is made, x >= 0, in metres: y up, the nose towards -z.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from skimage.measure import marching_cubes
import fast_simplification


def line(pts, soft=0.05):
    """A curve through points (a, b), its corners eased over `soft` metres."""
    p = np.array(sorted(pts), float)
    t = np.linspace(p[0, 0] - 1, p[-1, 0] + 1, 4001)
    f = PchipInterpolator(p[:, 0], p[:, 1])
    v = f(np.clip(t, p[0, 0], p[-1, 0]))
    if soft:
        v = gaussian_filter1d(v, soft / (t[1] - t[0]), mode='nearest')
    return lambda q: np.interp(q, t, v)


def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k / 4


def smin(a, b, k):
    return -smax(-a, -b, k)


def slab(p, q, z, y):
    """Signed distance to the line from p to q in the side view, positive on its left."""
    (z0, y0), (z1, y1) = p, q
    n = np.hypot(z1 - z0, y1 - y0)
    return ((z1 - z0) * (y - y0) - (y1 - y0) * (z - z0)) / n


def polygon(pts, r=0.0):
    """Signed distance to a closed outline in some flat view, corners rounded by r."""
    v = np.array(pts, float)
    if r:  # drawn in by r first, so that rounding brings it back to size
        a = 0.5 * np.sum(v[:, 0] * np.roll(v[:, 1], -1) - np.roll(v[:, 0], -1) * v[:, 1])
        if a < 0:
            v = v[::-1]
        out = []
        for i in range(len(v)):
            e0, e1 = v[i] - v[i - 1], v[(i + 1) % len(v)] - v[i]
            n0, n1 = np.array([-e0[1], e0[0]]) / np.hypot(*e0), np.array([-e1[1], e1[0]]) / np.hypot(*e1)
            out.append(v[i] + (n0 + n1) * r / max(0.3, 1 + n0 @ n1))
        v = np.array(out)

    def f(a, b):
        d = np.full(np.shape(a), 1e9)
        inside = np.zeros(np.shape(a), bool)
        for i in range(len(v)):
            p, q = v[i - 1], v[i]
            e = q - p
            t = np.clip(((a - p[0]) * e[0] + (b - p[1]) * e[1]) / (e @ e + 1e-12), 0, 1)
            d = np.minimum(d, np.hypot(a - p[0] - e[0] * t, b - p[1] - e[1] * t))
            c = (p[1] > b) != (q[1] > b)
            with np.errstate(divide='ignore', invalid='ignore'):
                inside ^= c & (a < (q[0] - p[0]) * (b - p[1]) / (q[1] - p[1]) + p[0])
        return np.where(inside, -d, d) - r
    return f


class Mesh:
    """Triangles with a normal at every corner point."""

    def __init__(self, v, f, n=None):
        self.v, self.f = np.asarray(v, float).reshape(-1, 3), np.asarray(f, int).reshape(-1, 3)
        self.n = np.zeros_like(self.v) if n is None else np.asarray(n, float).reshape(-1, 3)

    def pick(self, keep):
        f = self.f[keep]
        used, inv = np.unique(f, return_inverse=True)
        return Mesh(self.v[used], inv.reshape(-1, 3), self.n[used])

    def copy(self):
        return Mesh(self.v.copy(), self.f.copy(), self.n.copy())

    def flipped(self):
        return Mesh(self.v, self.f[:, ::-1], -self.n)

    def moved(self, d):
        return Mesh(self.v + d, self.f, self.n)

    def mirrored(self):
        m = np.array([-1, 1, 1])
        return Mesh(self.v * m, self.f[:, ::-1], self.n * m)

    def both(self):
        return join([self, self.mirrored()])

    def face_normals(self):
        a, b, c = (self.v[self.f[:, i]] for i in range(3))
        n = np.cross(b - a, c - a)
        return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def join(ms):
    ms = [m for m in ms if m is not None and len(m.f)]
    if not ms:
        return Mesh([], [])
    at = np.cumsum([0] + [len(m.v) for m in ms])
    return Mesh(np.concatenate([m.v for m in ms]), np.concatenate([m.f + o for m, o in zip(ms, at)]), np.concatenate([m.n for m in ms]))


def solidify(sdf, box, step, faces):
    """The surface of a solid as an even mesh of about `faces` triangles, cut at x = 0."""
    ax = [np.arange(a, b + step, step) for a, b in box]
    X, Y, Z = np.meshgrid(*ax, indexing='ij', sparse=False)
    d = sdf(X, Y, Z).astype(np.float32)
    v, f, _, _ = marching_cubes(d, 0, spacing=(step,) * 3)
    v += [a[0] for a in ax]
    f = f[:, ::-1]
    m = Mesh(v, f)
    # outward
    s = np.sum(m.face_normals() * grad(sdf, v[f].mean(1)))
    if s < 0:
        m.f = m.f[:, ::-1]
    if faces < len(f):
        v, f = fast_simplification.simplify(m.v.astype(np.float32), m.f.astype(np.int32), target_count=faces, agg=8 if faces < 3000 else 3)
        m = Mesh(v, f)
    # settle on the true surface
    for _ in range(3):
        g, steep = grad(sdf, m.v, size=True)
        m.v -= g * np.clip(sdf(*m.v.T) / np.maximum(steep, 0.3), -0.02, 0.02)[:, None] * 0.95
    m.n = grad(sdf, m.v)
    _, m = clip(m, lambda x, y, z: x)
    m.v[:, 0] = np.where(np.abs(m.v[:, 0]) < 1e-4, 0, m.v[:, 0])
    m.n = grad(sdf, m.v)
    return m


def finer(m, most, ends, along=None):
    """Splits edges longer than `most`, and than `ends` on the nose and tail, so that no window or grille is lost inside one big flat triangle."""
    for _ in range(4):
        e = np.unique(np.sort(np.concatenate([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]]), 1), axis=0)
        square = np.abs(m.n[e[:, 0], 2] + m.n[e[:, 1], 2]) / 2 > 0.75
        e = e[np.linalg.norm(m.v[e[:, 0]] - m.v[e[:, 1]], axis=1) > np.where(square, ends, most)]
        if along is not None:  # only beside the line where along = 0
            d = np.abs(along(*((m.v[e[:, 0]] + m.v[e[:, 1]]) / 2).T))
            e = e[d < 0.03 + 0.5 * np.linalg.norm(m.v[e[:, 0]] - m.v[e[:, 1]], axis=1)]
        if not len(e):
            break
        mid = {(int(a), int(b)): len(m.v) + i for i, (a, b) in enumerate(e)}
        v = np.concatenate([m.v, (m.v[e[:, 0]] + m.v[e[:, 1]]) / 2])
        n = np.concatenate([m.n, m.n[e[:, 0]] + m.n[e[:, 1]]])
        f = []
        for t in m.f.tolist():
            k = [mid.get((min(t[i], t[(i + 1) % 3]), max(t[i], t[(i + 1) % 3]))) for i in range(3)]
            c = sum(q is not None for q in k)
            if c == 0:
                f.append(t)
            elif c == 3:
                f += [[t[0], k[0], k[2]], [k[0], t[1], k[1]], [k[2], k[1], t[2]], k]
            elif c == 1:
                i = next(i for i in range(3) if k[i] is not None)
                a, b, d = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
                f += [[a, k[i], d], [k[i], b, d]]
            else:
                i = next(i for i in range(3) if k[i] is None)
                a, b, d = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
                p, q = k[(i + 1) % 3], k[(i + 2) % 3]
                f += [[a, b, p], [a, p, q], [q, p, d]]
        m = Mesh(v, f, n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12))
    return m


def grad(sdf, p, e=2e-3, size=False):
    g = np.stack([sdf(*(p + e * np.eye(3)[i]).T) - sdf(*(p - e * np.eye(3)[i]).T) for i in range(3)], 1)
    n = np.linalg.norm(g, axis=1, keepdims=True) + 1e-12
    return (g / n, n[:, 0] / (2 * e)) if size else g / n


def clip(m, fn, only=None):
    """Splits a skin along fn = 0: (where fn < 0, where fn > 0). `only` limits it to some triangles; the rest go outside."""
    if not len(m.f):
        return m, m
    s = fn(*m.v.T)
    s = np.where(np.abs(s) < 1e-5, 0, s)
    fs = s[m.f]
    on = np.ones(len(m.f), bool) if only is None else only
    neg, pos = (fs < 0).any(1), (fs > 0).any(1)
    split = on & neg & pos
    inside = on & neg & ~pos
    outside = ~split & ~inside
    F = m.f[split]
    if not len(F):
        return m.pick(inside), m.pick(outside)
    # a new point on each edge that crosses, shared by the triangles on both sides
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    e = np.unique(e, axis=0)
    e = e[s[e[:, 0]] * s[e[:, 1]] < 0]
    a, b = m.v[e[:, 0]], m.v[e[:, 1]]
    lo, hi, sa, sb = np.zeros(len(e)), np.ones(len(e)), s[e[:, 0]].copy(), s[e[:, 1]].copy()
    for k in range(16):  # by turns the straight-line guess and the middle
        t = np.clip(lo + (hi - lo) * sa / (sa - sb), lo + (hi - lo) * 0.02, hi - (hi - lo) * 0.02) if k % 2 == 0 else (lo + hi) / 2
        st = fn(*(a + (b - a) * t[:, None]).T)
        left = st * sa > 0
        lo, sa = np.where(left, t, lo), np.where(left, st, sa)
        hi, sb = np.where(left, hi, t), np.where(left, sb, st)
    t = np.where(np.abs(sa) < np.abs(sb), lo, hi)
    t = np.clip(t, 1e-4, 1 - 1e-4)
    base = len(m.v)
    V = np.concatenate([m.v, a + (b - a) * t[:, None]])
    n = m.n[e[:, 0]] * (1 - t[:, None]) + m.n[e[:, 1]] * t[:, None]
    N = np.concatenate([m.n, n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)])
    mid = {(int(p), int(q)): base + i for i, (p, q) in enumerate(e)}
    ins, outs = [], []
    for tri in F:
        for sign, into in ((-1, ins), (1, outs)):
            poly = []
            for i in range(3):
                p, q = int(tri[i]), int(tri[(i + 1) % 3])
                if s[p] * sign >= 0:
                    poly.append(p)
                if s[p] * s[q] < 0:
                    poly.append(mid[(min(p, q), max(p, q))])
            for i in range(1, len(poly) - 1):
                into.append([poly[0], poly[i], poly[i + 1]])
    full = Mesh(V, np.concatenate([m.f[inside], m.f[outside], np.array(ins).reshape(-1, 3), np.array(outs).reshape(-1, 3)]), N)
    k = np.zeros(len(full.f), bool)
    k[:inside.sum()] = True
    k[inside.sum() + outside.sum():inside.sum() + outside.sum() + len(ins)] = True
    return full.pick(k), full.pick(~k)


def rim(m):
    """The open edges of a patch, as pairs of points in winding order."""
    e = np.concatenate([m.f[:, [0, 1]], m.f[:, [1, 2]], m.f[:, [2, 0]]])
    seen = {(int(a), int(b)) for a, b in e}
    return np.array([(a, b) for a, b in seen if (b, a) not in seen]).reshape(-1, 2)


def sink(patch, depth, along=None):
    """Presses a patch into the body: (its floor, the walls round it). Edges on the middle line get no wall."""
    push = -patch.n * depth if along is None else np.asarray(along, float) * np.ones((len(patch.v), 1))
    floor = Mesh(patch.v + push, patch.f, patch.n)
    e = rim(patch)
    if not len(e):
        return floor, Mesh([], [])
    e = e[~((patch.v[e[:, 0], 0] < 1e-3) & (patch.v[e[:, 1], 0] < 1e-3))]
    a, b, c, d = patch.v[e[:, 0]], patch.v[e[:, 1]], floor.v[e[:, 1]], floor.v[e[:, 0]]
    v = np.stack([a, b, c, d], 1).reshape(-1, 3)
    i = np.arange(len(e))[:, None] * 4
    f = np.concatenate([i + [0, 1, 2], i + [0, 2, 3]])
    w = Mesh(v, f)
    n = np.cross(b - a, d - a)
    w.n = np.repeat(n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12), 4, 0)
    return floor, w


def pod(at, size, round=3.0, turn=(0, 0, 0), n=(14, 10), taper=0):
    """A soft-cornered block: size is full width, height, length."""
    u, v = np.meshgrid(np.linspace(0, 2 * np.pi, n[0] + 1), np.linspace(-np.pi / 2, np.pi / 2, n[1] + 1), indexing='ij')
    p = lambda c, e: np.sign(c) * np.abs(c) ** e
    e = 2 / round
    P = np.stack([p(np.cos(v), e) * p(np.cos(u), e), p(np.sin(v), e), p(np.cos(v), e) * p(np.sin(u), e)], -1)
    e2 = 2 - e
    N = np.stack([p(np.cos(v), e2) * p(np.cos(u), e2) / size[0], p(np.sin(v), e2) / size[1], p(np.cos(v), e2) * p(np.sin(u), e2) / size[2]], -1)
    P = P * np.array(size) / 2
    if taper:
        P[..., 0] *= 1 + taper * P[..., 1] / size[1]
    R = euler(turn)
    f = []
    w = n[1] + 1
    for i in range(n[0]):
        for j in range(n[1]):  # at its two ends the ring is a point: one triangle, not two
            a = i * w + j
            f += ([[a, a + 1, a + w + 1]] if j < n[1] - 1 else []) + ([[a, a + w + 1, a + w]] if j else [])
    V, N = P.reshape(-1, 3) @ R.T + np.array(at), N.reshape(-1, 3) @ R.T
    m = Mesh(V, f, N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12))
    if np.sum(m.face_normals() * m.n[m.f[:, 0]]) < 0:
        m.f = m.f[:, ::-1]
    return m


def euler(t):
    (a, b, c) = t
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    Y = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return Y @ X @ Z


def flat(m):
    """Every face on its own, lit flat."""
    v = m.v[m.f].reshape(-1, 3)
    n = np.repeat(m.face_normals(), 3, 0)
    return Mesh(v, np.arange(len(v)).reshape(-1, 3), n)


def box(at, size, turn=(0, 0, 0)):
    s = np.array(size) / 2
    c = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * s
    q = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    f = [t for a, b, d, e in q for t in ([a, b, d], [a, d, e])]
    return flat(Mesh(c @ euler(turn).T + np.array(at), f))


def tube(path, r, n=8):
    """A round bar along a path, closed at the ends."""
    p = np.array(path, float)
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    up = np.eye(3)[np.argmin(np.abs(t).max(0))]  # whichever way the bar never runs
    V, N, f = [], [], []
    for i in range(len(p)):
        a = np.cross(up, t[i]); a /= np.linalg.norm(a)
        b = np.cross(t[i], a)
        for k in range(n):
            c = 2 * np.pi * k / n
            d = a * np.cos(c) + b * np.sin(c)
            V.append(p[i] + d * r); N.append(d)
            if i:
                q = (i - 1) * n
                k2 = (k + 1) % n
                f += [[q + k, q + k2, q + n + k2], [q + k, q + n + k2, q + n + k]]
    for i, s in ((0, -1), (len(p) - 1, 1)):
        c = len(V)
        V.append(p[i]); N.append(t[i] * s)
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            f.append([c, b, a] if s < 0 else [c, a, b])
    return Mesh(V, f, N)
