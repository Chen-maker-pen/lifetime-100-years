"""Makes what has no car's body: two motorbikes, the pedal trishaw and the light
truck (public/models/car-*.glb, low-*.glb and src/drive/built.json).

    python3 tools/cars/bikes.py <folder> [moto|scooter|trishaw|truck ...]
    node tools/blender/pack.mjs <folder> public/models

The same tools and the same materials as the cars (see build.py), and likewise
nobody's make. Parts whose name begins with "front-" turn with the handlebars,
and "wheel-" is one wheel on its own, to be hung wherever there is one.
"""
import json
import os
import sys
from multiprocessing import Pool
import numpy as np
from build import CHROME, INK, RUBBER, SILVER, SOOT, Car, gather, rgb, weld, write
from shape import *
from wheels import lathe, spokes, wheel

WHITE = '#ffffff'
IRON, ALLOY, SEAT = '#2a2c2e', '#9a9fa3', '#151517'
RED, AMBER = '#c2180e', '#e08a1a'


def sweep(pts, k=0.0, p=2.4):
    """A solid drawn along the middle: stations (z, y, half width, half height)."""
    q = np.array(pts, float)

    def f(x, y, z):
        d = None
        for a, b in zip(q[:-1], q[1:]):
            e = b[:2] - a[:2]
            t = np.clip(((z - a[0]) * e[0] + (y - a[1]) * e[1]) / (e @ e), 0, 1)
            w, h = a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t
            u = np.hypot(z - a[0] - e[0] * t, y - a[1] - e[1] * t) / h
            s = ((np.abs(x) / w) ** p + u ** p) ** (1 / p)
            g = (s - 1) * np.minimum(w, h)
            d = g if d is None else (smin(d, g, k) if k else np.minimum(d, g))
        return d
    return f


def plate(outline, wide, r=0.03, soft=0.03):
    """A solid cut out in the side view, (z, y), as wide each way as `wide(y, z)` says."""
    p = polygon(outline, r)
    return lambda x, y, z: smax(p(z, y), np.abs(x) - wide(y, z), soft)


def bench(top, base, wide, z0, z1):
    """A long padded seat: its top and underside along the bike, soft at every edge."""
    def f(x, y, z):
        d = smax(y - top(z) + 0.9 * x * x, base(z) - y, 0.03)
        d = smax(d, np.abs(x) - wide(z), 0.045)
        return smax(d, np.maximum(z0 - z, z - z1) + 1.6 * x * x, 0.04)
    return f


class Kit:
    def __init__(self, low):
        self.low, self.parts, self.at = low, {}, 0

    def n(self, fine, coarse):
        return coarse if self.low else fine

    def put(self, part, m, color=WHITE, half=False, at=None):
        if m is None or not len(m.f):
            return
        if at is not None:
            m = m.moved(np.array(at, float))
        if half:
            m = m.both()
        self.parts.setdefault(part, []).append((m, rgb(color)))
        if self.low and os.environ.get('COUNT'):
            import inspect
            q = [f for f in inspect.stack()[1:6] if f.function in MAKES or f.function in ('grips', 'mirrors', 'shock', 'parasol', 'truck')]
            print('n', len(m.f), q[0].lineno if q else '', q[0].code_context[0].strip()[:70] if q else '')

    def bar(self, part, path, r, color, half=False, smooth=True, n=None):
        p = np.array(path, float)
        if smooth and len(p) > 2:  # eased round its corners
            t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
            from scipy.interpolate import PchipInterpolator
            u = np.linspace(0, t[-1], self.n(5, 2) * (len(p) - 1) + 1)
            p = PchipInterpolator(t, p)(u)
        self.put(part, tube(p, r, n or self.n(8, 3)), color, half)

    def leg(self, path):
        """The side stand, down: only the full model has one, and only while it is parked."""
        if not self.low:
            self.bar('stand-trim', path, 0.0095, IRON)

    def pod(self, part, at, size, color, round=3, turn=(0, 0, 0), half=False):
        self.put(part, pod(at, size, round, turn, n=self.n((14, 8), (6, 3))), color, half)

    def box(self, part, at, size, color, turn=(0, 0, 0), half=False):
        self.put(part, box(at, size, turn), color, half)

    def disc(self, part, at, profile, color, n=None, half=False):
        """Spun round an axle that lies across: profile (radius, x)."""
        self.put(part, lathe(profile, n or self.n(28, 9)), color, half, at)

    def spring(self, a, b, r, turns, color, half=True, part='trim'):
        a, b = np.array(a, float), np.array(b, float)
        if self.low:
            self.put(part, tube([a, b], r * 1.05, 4), color, half)
            return
        t = np.linspace(0, 1, turns * 9)
        d = (b - a) / np.linalg.norm(b - a)
        u = np.cross(d, [1, 0, 0]); u /= np.linalg.norm(u)
        v = np.cross(d, u)
        c = 2 * np.pi * turns * t
        self.put(part, tube(a + (b - a) * t[:, None] + r * (np.cos(c)[:, None] * u + np.sin(c)[:, None] * v), r * 0.26, 5), color, half)

    def solid(self, sdf, box, faces, low):
        """Half of a skin (x >= 0), to be cut and coloured."""
        m = solidify(sdf, [(-0.03, box[0]), *box[1:]], self.n(0.008, 0.014), self.n(int(faces * 0.7), low))
        return m if self.low else finer(m, 0.12, 0.08)

    def guard(self, part, centre, r, a0, a1, w, color, drop=0.02):
        """A mudguard: a gutter bent round the tyre, from angle a0 to a1 (0 is behind, 90 above)."""
        n, across = self.n(20, 7), self.n([-1, -0.96, -0.8, -0.4, 0, 0.4, 0.8, 0.96, 1], [-1, -0.7, 0, 0.7, 1])
        rows = []
        for shell in (0, 1):
            for a in np.radians(np.linspace(a0, a1, n)):
                for u in across:
                    q = r + 0.012 - drop * abs(u) ** 4 - shell * 0.006
                    rows.append((u * (w - shell * 0.003), centre[0] + q * np.sin(a), centre[1] + q * np.cos(a)))
        m = len(across)
        f = []
        for shell in (0, 1):
            o = shell * n * m
            for i in range(n - 1):
                for j in range(m - 1):
                    k = o + i * m + j
                    f += [[k, k + 1, k + m + 1], [k, k + m + 1, k + m]] if shell else [[k, k + m + 1, k + 1], [k, k + m, k + m + 1]]
        V = np.array(rows)
        M = Mesh(V, f)
        N = np.zeros_like(V)
        for t, g in zip(M.f, M.face_normals()):
            N[t] += g
        M.n = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)
        out = V[:n * m] - np.array([0, *centre])
        if np.sum(M.n[:n * m, 1:] * out[:, 1:]) < 0:
            M = M.flipped()
        self.put(part, M, color)

    # ----- wheels
    def rolling(self, part, r, w, kind, at=(0, 0, 0)):
        """One wheel, lying across x. part is '' for a wheel on its own."""
        name = (lambda p: 'wheel-' + p) if not self.low else (lambda p: p)
        n = self.n(40, 18 if kind == 'wire' else 14)
        h = w / 2
        rim = r - w * 0.72
        ring = [(rim, h * 0.62), (rim + w * 0.2, h), (r - w * 0.16, h * 0.78), (r, h * 0.3), (r, -h * 0.3), (r - w * 0.16, -h * 0.78), (rim + w * 0.2, -h), (rim, -h * 0.62)]
        if self.low:
            ring = [(rim, h * 0.8), (r - w * 0.2, h * 0.9), (r, 0), (r - w * 0.2, -h * 0.9), (rim, -h * 0.8)]
        else:  # blocks of the tread, as two grooves
            ring[3:5] = [(r, h * 0.42), (r, h * 0.3), (r - 0.004, h * 0.25), (r - 0.004, h * 0.12), (r, h * 0.08), (r, -h * 0.08), (r - 0.004, -h * 0.12), (r - 0.004, -h * 0.25), (r, -h * 0.3), (r, -h * 0.42)]
        self.put(name('trim'), lathe(ring, n), '#17181a', at=at)
        tone = {'wire': CHROME, 'cast': SILVER, 'dark': '#2b2d30'}[kind]
        metal = 'chrome' if kind == 'wire' and not self.low else 'trim'
        t = w * (0.17 if kind == 'wire' else 0.24)
        hoop = [(rim - t, h * 0.5), (rim + 0.002, h * 0.72), (rim + 0.004, h * 0.6)] if self.low else [(rim + 0.004, h * 0.55), (rim + 0.006, h * 0.72), (rim, h * 0.74), (rim - t * 0.6, h * 0.5), (rim - t, h * 0.2), (rim - t, -h * 0.2), (rim - t * 0.6, -h * 0.5), (rim, -h * 0.74), (rim + 0.006, -h * 0.72), (rim + 0.004, -h * 0.55)]
        if self.low:
            hoop = [(rim + 0.003, h * 0.7), (rim - t, 0), (rim + 0.003, -h * 0.7)]
        self.put(name(metal), lathe(hoop[::1], n), tone, at=at)
        hub = 0.05 if kind != 'wire' else 0.028
        self.put(name('trim'), lathe([(0, h * 1.05), (hub * 0.8, h * 1.05), (hub, h * 0.8), (hub, -h * 0.8), (hub * 0.8, -h * 1.05), (0, -h * 1.05)], self.n(20, 5)), ALLOY, at=at)
        if kind == 'wire':
            count = self.n(32, 10)
            for i in range(count):
                a = 2 * np.pi * i / count
                lean = (0.5 if (i // 2) % 2 else -0.5) if not self.low else 0
                x = h * 0.75 * (1 if i % 2 else -1)
                p, q = (x, hub * np.sin(a + lean), hub * np.cos(a + lean)), (0, (rim - t) * np.sin(a), (rim - t) * np.cos(a))
                self.put(name(metal), tube([p, q], self.n(0.0016, 0.0035), 3), CHROME, at=at)
        elif self.low:
            for i in range(5):
                a = 0.4 * np.pi * i
                self.put('trim', tube([(0, hub * np.sin(a), hub * np.cos(a)), (0, (rim - t) * np.sin(a), (rim - t) * np.cos(a))], r * 0.05, 3), tone, at=at)
        else:
            arms = 5
            for side in (1, -1):
                lean = 0.05
                s = join([spokes(r, arms, [(hub / r, 0.045, k * 0.0), ((rim - t) / r * 0.55, 0.028, k * 0.35 * lean * 2), ((rim - t) / r, 0.026, k * lean * 2.6)], lambda v: h * 0.42, h * 0.5, not self.low) for k in ((1, -1) if not self.low else (1,))])
                self.put(name('trim'), s if side > 0 else s.mirrored(), tone, at=at)
            if not self.low:  # a drilled disc on the right
                R = r * 0.42
                self.put(name('chrome'), lathe([(R * 0.62, h * 1.02), (R, h * 1.02), (R, h * 0.9), (R * 0.62, h * 0.9)], 40), '#8d9296', at=at)
                for i in range(9):
                    a, q = i * np.pi / 4.5, R * (0.75 if i % 2 else 0.88)
                    self.put(name('trim'), pod((h * 1.02, q * np.sin(a), q * np.cos(a)), (0.002, 0.012, 0.012), 2, n=(5, 2)), '#101112', at=at)
                for i in range(5):
                    a = i * np.pi * 0.4
                    self.put(name('trim'), box((h * 0.96, R * 0.42 * np.sin(a), R * 0.42 * np.cos(a)), (0.006, 0.016, R * 0.55), (-a, 0, 0)), '#3a3c3e', at=at)

    def close(self, m, fn, size=0.034):
        """Small triangles along a line that is to be cut."""
        return m if self.low else finer(m, size, size, fn)

    def cut(self, m, part, fn, near, color, lift=0.0, size=0.034):
        """Takes a piece out of a skin and puts it in another material; what is left comes back."""
        m = self.close(m, fn, size)
        c = m.v[m.f].mean(1)
        hit, rest = clip(m, fn, near(c, m.face_normals()))
        if lift and len(hit.f):
            hit = Mesh(hit.v + hit.n * lift, hit.f, hit.n)
        self.put(part, hit, color, half=True)
        return rest, hit

    def groove(self, m, fn, near, wide=0.0018):
        """A shut line between two panels."""
        if self.low:
            return m
        m = self.close(m, fn)
        a, b = clip(m, fn, near(m.v[m.f].mean(1), m.face_normals()))
        m = weld(join([a, b]))
        d = np.abs(fn(*m.v[m.f].reshape(-1, 3).T)).reshape(-1, 3)
        hit, rest = clip(m, lambda x, y, z: np.abs(fn(x, y, z)) - wide, near(m.v[m.f].mean(1), m.face_normals()) & (d.min(1) < 1e-3))
        self.put('trim', hit, '#060607', half=True)
        return rest

    def lamp(self, m, fn, near, front, glow, depth=0.014, glass=True, prefix=''):
        """Lets a lamp into a skin: a bright bowl, and glass where the skin was."""
        m = self.close(m, fn)
        c = m.v[m.f].mean(1)
        hit, rest = clip(m, fn, near(c, m.face_normals()))
        if not len(hit.f):
            print('  lamp missed'); return rest
        floor, wall = sink(hit, self.n(depth, 0.001))
        floor.n = floor.n * 0.4 + np.array([0, 0, front]) * 0.6
        floor.n /= np.linalg.norm(floor.n, axis=1, keepdims=True)
        self.put(prefix + 'trim', wall, INK, half=True)
        self.put(prefix + glow, floor, WHITE if glow == 'head' else '#ff3a26', half=True)
        if glass and not self.low:
            self.put(prefix + ('lens' if glow == 'head' else 'ruby'), hit, half=True)
        return rest


FWD = lambda c, n: n[:, 2] < -0.25
AFT = lambda c, n: n[:, 2] > 0.2
ANY = lambda c, n: np.ones(len(c), bool)


def mirrors(k, x, y, z, foot, big=1.0, prefix='front-'):
    k.bar(prefix + 'trim', [foot, (x * 0.93, y - 0.09, z + 0.0), (x, y - 0.03, z)], 0.006, SOOT, half=True)
    k.pod(prefix + 'trim', (x, y, z), (0.125 * big, 0.082 * big, 0.034), SOOT, 3.2, (0.1, 0.12, 0), half=True)
    if not k.low:
        k.pod(prefix + 'chrome', (x, y, z + 0.0135), (0.108 * big, 0.066 * big, 0.01), '#aab4ba', 4, (0.1, 0.12, 0), half=True)


def grips(k, inner, end, r=0.013, prefix='front-'):
    """A handlebar's outer end: chrome tube, rubber, a weight, and the lever before it."""
    a, b = np.array(inner, float), np.array(end, float)
    g = a + (b - a) * 0.4
    k.bar(prefix + 'chrome', [a, b], r * 0.8, CHROME, half=True)
    k.bar(prefix + 'trim', [g, b], r * 1.35, '#121213', half=True, n=k.n(12, 4))
    if k.low:
        return
    k.pod(prefix + 'trim', b + [0.006, 0, 0.001], (0.02, 0.032, 0.032), IRON, 2.4, half=True)
    k.pod(prefix + 'trim', g + [-0.018, 0.001, -0.004], (0.036, 0.046, 0.05), SOOT, 4, half=True)
    k.bar(prefix + 'chrome', [g + [-0.015, -0.004, -0.03], g + [0.03, -0.006, -0.05], b + [-0.012, -0.012, -0.046]], 0.0055, ALLOY, half=True)


def winkers(k, at, size, turn=(0, 0, 0), prefix=''):
    k.pod(prefix + 'gloss', at, size, AMBER, 2.6, turn, half=True)


def shock(k, a, b, r=0.024):
    a, b = np.array(a, float), np.array(b, float)
    k.bar('chrome', [a, b], r * 0.42, CHROME, half=True)
    k.bar('trim', [a, a + (b - a) * 0.3], r * 0.86, SOOT, half=True)
    k.spring(a + (b - a) * 0.22, a + (b - a) * 0.86, r, 7, '#b5241c' if not k.low else '#8a231c')


def moto(low):
    """The underbone every family has: 110 cc, leg shields, a long bench."""
    k = Kit(low)
    R, za, zb = 0.285, -0.62, 0.6
    # leg shields and the spine behind them, one skin
    wide = lambda y, z: 0.085 + 0.095 * np.clip((z + 0.47) / 0.17, 0, 1) ** 0.8 - 0.05 * np.clip((0.55 - y) / 0.2, 0, 1) - 0.035 * np.clip((y - 0.78) / 0.14, 0, 1)
    shield = plate([(-0.455, 0.915), (-0.36, 0.94), (-0.295, 0.84), (-0.265, 0.66), (-0.225, 0.43), (-0.27, 0.36), (-0.325, 0.41), (-0.385, 0.58), (-0.475, 0.72)], wide, 0.03, 0.045)
    spine = sweep([(-0.38, 0.86, 0.055, 0.06), (-0.3, 0.7, 0.05, 0.075), (-0.14, 0.575, 0.048, 0.075), (0.02, 0.555, 0.062, 0.08), (0.12, 0.6, 0.085, 0.09)], 0.04)
    wing = plate([(-0.33, 0.62), (-0.2, 0.55), (0.0, 0.5), (0.05, 0.45), (-0.02, 0.41), (-0.2, 0.42), (-0.3, 0.41)], lambda y, z: 0.092 - 0.1 * np.maximum(0, z + 0.05), 0.02, 0.03)
    hollow = lambda x, y, z: smax(0.045 - np.abs(z + 0.23 - 0.0) * 0 - (0.07 - np.abs(x) * 0.2), 0.0 * x - 1, 0.01)
    tyre = lambda x, y, z: smax(np.hypot(y - R, z - za) - R - 0.035, np.abs(x) - 0.07, 0.02)
    # the shields stand clear of the spine: hollowed from behind, where the knees go
    knees = lambda x, y, z: smax(smax(-0.315 - z - 0.35 * (np.abs(x) - 0.06), 0.052 - np.abs(x), 0.02), 0.43 - y, 0.02)
    front = lambda x, y, z: smax(smin(smax(shield(x, y, z), -knees(x, y, z), 0.02), smin(spine(x, y, z), wing(x, y, z), 0.03), 0.02), -tyre(x, y, z), 0.02)
    m = k.solid(front, (0.24, (0.32, 0.98), (-0.54, 0.24)), 6000, 380)
    # a stripe of another colour down the shield, a dark inner side, and the seam where shield meets spine
    m, _ = k.cut(m, 'trim', lambda x, y, z: knees(x, y, z) - 0.007, ANY, '#1d1e20')
    swoosh = polygon([(-0.44, 0.7), (-0.29, 0.66), (-0.05, 0.47), (0.03, 0.455), (-0.02, 0.435), (-0.2, 0.47), (-0.3, 0.55), (-0.41, 0.64)], 0.008)
    m, _ = k.cut(m, 'gloss', lambda x, y, z: swoosh(z, y), lambda c, n: n[:, 0] > 0.12, '#e9e9e4')
    thin = polygon([(-0.42, 0.62), (-0.3, 0.52), (-0.2, 0.445), (0.0, 0.42), (-0.2, 0.425), (-0.3, 0.485)], 0.003)
    m, _ = k.cut(m, 'gloss', lambda x, y, z: thin(z, y), lambda c, n: n[:, 0] > 0.3, '#17181a')
    # turn signals in the corners of the shield
    m, w = clip(m, lambda x, y, z: polygon([(0.07, 0.83), (0.125, 0.78), (0.14, 0.7), (0.105, 0.7), (0.075, 0.76)], 0.01)(x, y), FWD(m.v[m.f].mean(1), m.face_normals()))[::-1]
    k.put('gloss', w, AMBER, half=True)
    k.put('paint', m, half=True)

    # tail: side covers running up under the seat
    broad = lambda y, z: np.interp(z, [-0.05, 0.1, 0.32, 0.6, 0.8, 0.92], [0.07, 0.1, 0.125, 0.11, 0.08, 0.045]) - 0.03 * np.clip((0.62 - y) / 0.15, 0, 1)
    tail = plate([(-0.03, 0.68), (0.02, 0.53), (0.14, 0.47), (0.32, 0.5), (0.52, 0.6), (0.78, 0.715), (0.91, 0.79), (0.9, 0.835), (0.72, 0.805), (0.42, 0.74), (0.1, 0.71)], broad, 0.03, 0.04)
    m = k.solid(tail, (0.17, (0.42, 0.88), (-0.08, 0.97)), 3400, 230)
    m = k.lamp(m, lambda x, y, z: np.maximum(0.845 - z, 0.735 - y), lambda c, n: c[:, 2] > 0.8, 1, 'tail', 0.01)
    side = polygon([(-0.0, 0.64), (0.06, 0.52), (0.2, 0.5), (0.34, 0.55), (0.36, 0.63), (0.2, 0.67)], 0.02)
    m = k.groove(m, lambda x, y, z: side(z, y), lambda c, n: (n[:, 0] > 0.3) & (np.abs(side(c[:, 2], c[:, 1])) < 0.06))
    dash = polygon([(0.16, 0.66), (0.5, 0.69), (0.82, 0.785), (0.5, 0.715)], 0.004)
    m, _ = k.cut(m, 'gloss', lambda x, y, z: dash(z, y), lambda c, n: n[:, 0] > 0.3, '#e9e9e4', size=0.018)
    k.put('paint', m, half=True)
    top_ = line([(-0.08, 0.72), (0.0, 0.762), (0.12, 0.777), (0.3, 0.782), (0.4, 0.797), (0.48, 0.826), (0.68, 0.844), (0.8, 0.846)], 0.03)
    base = line([(-0.08, 0.69), (0.15, 0.692), (0.42, 0.715), (0.8, 0.79)], 0.03)
    seat = bench(top_, base, lambda z: np.interp(z, [-0.07, 0.05, 0.2, 0.4, 0.6, 0.8], [0.055, 0.092, 0.124, 0.127, 0.11, 0.08]), -0.065, 0.8)
    m = k.solid(seat, (0.16, (0.66, 0.88), (-0.1, 0.83)), 2200, 130)
    band = lambda x, y, z: np.abs(z - 0.45 - 0.0 * x) - 0.012
    m, _ = k.cut(m, 'gloss', band, lambda c, n: (n[:, 1] > 0.1) & (np.abs(c[:, 2] - 0.45) < 0.08), '#3a3b3e')
    k.put('trim', m, SEAT, half=True)

    # what turns: forks, mudguard, and the cowl with the clocks
    cowl = sweep([(-0.505, 0.985, 0.07, 0.058), (-0.44, 1.0, 0.1, 0.075), (-0.35, 1.02, 0.095, 0.052), (-0.3, 1.02, 0.07, 0.028)], 0.03, 2.5)
    ears = lambda x, y, z: smax(np.hypot((y - 1.03) * 1.1, z + 0.365) - 0.034, np.abs(x) - 0.165, 0.02)
    m = k.solid(lambda x, y, z: smin(cowl(x, y, z), ears(x, y, z), 0.04), (0.2, (0.88, 1.12), (-0.6, -0.24)), 2600, 220)
    m = k.lamp(m, lambda x, y, z: (((x / 0.084) ** 2.6 + (np.abs(y - 0.985) / 0.058) ** 2.6) ** (1 / 2.6) - 1) * 0.05, lambda c, n: c[:, 2] < -0.43, -1, 'head', 0.01, prefix='front-')
    m, _ = k.cut(m, 'front-gloss', lambda x, y, z: polygon([(-0.2, -0.435), (0.075, -0.435), (0.085, -0.36), (-0.2, -0.345)], 0.012)(x, z), lambda c, n: n[:, 1] > 0.3, '#0a0b0d')
    k.put('front-paint', m, half=True)
    if not low:
        for x, r in ((-0.035, 0.026), (0.035, 0.026)):  # two dials
            k.put('front-chrome', turned_ring((x, 1.079, -0.395), r), CHROME)
            k.pod('front-gloss', (x, 1.077, -0.395), (r * 1.8, 0.004, r * 1.8), '#e8e8e2', 2)
            k.box('front-gloss', (x + 0.004, 1.081, -0.4), (0.003, 0.001, r), RED, (0, 0.6, 0))
    grips(k, (0.12, 1.03, -0.36), (0.345, 1.075, -0.285))
    mirrors(k, 0.27, 1.19, -0.345, (0.2, 1.055, -0.34))
    top, foot = np.array([0.062, 0.8, -0.445]), np.array([0.062, R, za])
    k.bar('front-chrome', [foot + (top - foot) * 0.35, top], 0.0145, CHROME, half=True)
    k.bar('front-trim', [foot + [0, -0.02, -0.004], foot + (top - foot) * 0.5], 0.021, ALLOY, half=True)
    k.bar('front-trim', [(-0.05, 0.8, -0.42), (0.05, 0.8, -0.42)], 0.02, IRON)
    k.bar('front-trim', [(-0.09, R, za), (0.09, R, za)], 0.011, IRON)
    k.guard('front-paint', (R, za), R + 0.016, -12, 122, 0.052, WHITE, 0.05)
    if not low:
        k.pod('front-trim', (0.052, R + 0.09, za + 0.1), (0.034, 0.075, 0.05), '#c9a02a', 4, (0.7, 0, 0))
        k.bar('front-trim', [(0.075, 0.42, -0.53), (0.09, 0.62, -0.47), (0.08, 0.88, -0.42)], 0.004, INK)

    # engine: a lying cylinder with its fins, two round covers, the pipe
    k.pod('trim', (0, 0.335, 0.02), (0.2, 0.2, 0.34), ALLOY, 3.6)
    for x, r, z in ((0.1, 0.082, 0.07), (0.1, 0.055, -0.07)):
        k.disc('trim', (x, 0.33, z), [(0, 0.03), (r * 0.8, 0.028), (r, 0.012), (r, -0.02)], '#b2b6b9' if x > 0 else ALLOY, half=True)
    k.pod('trim', (0, 0.37, -0.19), (0.12, 0.12, 0.16), '#8b9094', 4)
    for i in range(k.n(8, 2)):
        k.pod('trim', (0, 0.372, -0.14 - i * k.n(0.0165, 0.07)), (0.165, 0.155, k.n(0.006, 0.02)), '#7c8185', 5)
    k.pod('trim', (0, 0.378, -0.275), (0.11, 0.11, 0.05), ALLOY, 4)
    if not low:
        k.pod('trim', (0, 0.49, -0.13), (0.05, 0.07, 0.07), IRON, 3)  # carburettor
        k.bar('trim', [(-0.105, 0.33, 0.16), (-0.15, 0.32, 0.18), (-0.155, 0.45, 0.22), (-0.165, 0.46, 0.23)], 0.008, CHROME)
        k.bar('chrome', [(0.11, 0.3, 0.12), (0.13, 0.295, 0.0), (0.135, 0.3, -0.14), (0.17, 0.302, -0.14)], 0.006, ALLOY)
        k.bar('chrome', [(-0.11, 0.3, 0.12), (-0.13, 0.295, 0.0), (-0.135, 0.3, -0.14), (-0.17, 0.302, -0.14)], 0.006, ALLOY)
    k.bar('chrome', [(0.04, 0.33, -0.29), (0.07, 0.23, -0.3), (0.1, 0.205, -0.14), (0.12, 0.21, 0.1), (0.135, 0.245, 0.26)], 0.0145, '#a9a59c')
    k.bar('trim', [(0.135, 0.245, 0.25), (0.145, 0.27, 0.36), (0.155, 0.325, 0.78)], 0.038, '#1b1c1e', n=k.n(18, 7))
    k.bar('chrome', [(0.155, 0.325, 0.775), (0.156, 0.33, 0.815)], 0.03, CHROME, n=k.n(18, 7))
    if not low:
        k.put('chrome', heat(0.183, [(0.27, 0.33), (0.7, 0.36)], 0.045), '#b9bdc0')
        k.pod('trim', (0.156, 0.331, 0.817), (0.034, 0.034, 0.006), '#030303', 2)
    # swing arm, chain case, shocks, stands, pegs
    k.bar('trim', [(0.075, 0.33, 0.14), (0.075, R, zb)], 0.017, IRON, half=True)
    k.pod('trim', (-0.098, 0.31, 0.38), (0.026, 0.1, 0.5), '#26282a', 5, (0.05, 0, 0))
    k.disc('trim', (0, R, zb), [(0, 0.07), (0.055, 0.066), (0.06, 0.03)], ALLOY, half=True)
    shock(k, (0.115, 0.62, zb - 0.1), (0.115, R + 0.02, zb))
    k.leg([(-0.09, 0.27, 0.1), (-0.17, 0.05, 0.16), (-0.2, 0.035, 0.17)])
    k.bar('trim', [(-0.09, 0.225, 0.24), (-0.12, 0.13, 0.36), (0.12, 0.13, 0.36), (0.09, 0.225, 0.24)], 0.011, IRON, smooth=False)
    k.bar('trim', [(-0.25, 0.292, -0.16), (0.25, 0.292, -0.16)], 0.01, IRON)
    k.pod('trim', (0.2, 0.3, -0.16), (0.11, 0.028, 0.05), '#111112', 4, half=True)
    k.bar('trim', [(0.09, 0.34, 0.3), (0.18, 0.35, 0.36), (0.23, 0.35, 0.36)], 0.011, IRON, half=True)
    # rear guard with the plate, grab rail
    k.guard('trim', (R, zb), R + 0.03, -2, 105, 0.055, '#161718', 0.03)
    k.pod('trim', (0, 0.62, 0.885), (0.2, 0.15, 0.012), '#17181a', 8, (-0.25, 0, 0))
    k.bar('chrome', [(0.105, 0.775, 0.5), (0.12, 0.82, 0.6), (0.11, 0.875, 0.82), (0.07, 0.89, 0.92), (0, 0.892, 0.935)], 0.0095, CHROME, half=True)
    winkers(k, (0.125, 0.71, 0.86), (0.07, 0.04, 0.045))
    k.bar('trim', [(0.05, 0.72, 0.84), (0.11, 0.71, 0.86)], 0.007, SOOT, half=True)
    if not low:  # the basket most of them carry hooks for: here a helmet hook and a tool box under the nose of the seat
        k.box('trim', (0, 0.62, 0.32), (0.16, 0.12, 0.3), '#101112')
    k.box('trim', (0, 0.56, 0.3), (0.15, 0.13, 0.42), '#0d0e0f')
    wheels = [[0, R, za, R, 1], [0, R, zb, R, 0]]
    if low:
        k.rolling('', R, 0.078, 'cast', (0, R, za)); k.rolling('', R, 0.086, 'cast', (0, R, zb))
    else:
        k.rolling('', R, 0.082, 'cast')
    return k, dict(length=1.88, width=0.7, height=1.1, head=[0, 0.985, -0.51], pivot=[0.82, -0.437, 0.31], wheels=wheels, plate=[0, 0.62, 0.893, -0.25])


def turned_ring(at, r):
    from build import ring_at
    m = ring_at(np.zeros(3), r, 0.004, 24, 6)
    q = euler((np.pi / 2, 0, 0))
    return Mesh(m.v @ q.T + np.array(at), m.f, m.n @ q.T)


def heat(x, line_, h):
    """The bright shield along the silencer: a bowed strip."""
    (z0, y0), (z1, y1) = line_
    V, f = [], []
    n = 14
    for i in range(n + 1):
        t = i / n
        r = h * (0.35 + 0.65 * np.sin(np.pi * min(1, 0.12 + 0.88 * t)) ** 0.5) * 0.5
        for j in range(5):
            u = j / 2 - 1
            V.append((x + 0.012 * (1 - u * u) - 0.02 * abs(u) ** 3, y0 + (y1 - y0) * t - 0.02 + u * r, z0 + (z1 - z0) * t))
    for i in range(n):
        for j in range(4):
            a = i * 5 + j
            f += [[a, a + 1, a + 6], [a, a + 6, a + 5]]
    m = Mesh(V, f)
    if m.face_normals()[:, 0].sum() < 0:
        m.f = m.f[:, ::-1]
    N = np.zeros_like(m.v)
    for t, g in zip(m.f, m.face_normals()):
        N[t] += g
    m.n = N / np.linalg.norm(N, axis=1, keepdims=True)
    return m


def scooter(low):
    """The newer kind: small wheels, a flat floor, everything behind plastic."""
    k = Kit(low)
    R, za, zb = 0.255, -0.62, 0.61
    tyre = lambda x, y, z: smax(np.hypot(y - R, z - za) - R - 0.05, np.abs(x) - 0.085, 0.02)
    wide = lambda y, z: 0.07 + 0.13 * np.clip((z + 0.6) / 0.22, 0, 1) ** 0.7 - 0.06 * np.clip((y - 0.72) / 0.2, 0, 1) - 0.03 * np.clip((0.45 - y) / 0.15, 0, 1)
    apron = plate([(-0.5, 0.93), (-0.38, 0.95), (-0.335, 0.8), (-0.325, 0.4), (-0.29, 0.28), (-0.36, 0.25), (-0.42, 0.42), (-0.6, 0.62), (-0.62, 0.69)], wide, 0.035, 0.05)
    floor = plate([(-0.38, 0.305), (0.1, 0.305), (0.16, 0.26), (0.1, 0.2), (-0.34, 0.21)], lambda y, z: 0.16 - 0.25 * np.maximum(0, 0.27 - y), 0.015, 0.03)
    rear = plate([(-0.02, 0.69), (0.02, 0.42), (0.02, 0.24), (0.16, 0.25), (0.4, 0.44), (0.62, 0.545), (0.9, 0.7), (0.97, 0.79), (0.92, 0.82), (0.6, 0.77), (0.1, 0.71)], lambda y, z: np.interp(z, [-0.05, 0.12, 0.4, 0.7, 0.98], [0.1, 0.145, 0.16, 0.12, 0.055]) - 0.02 * np.clip((0.5 - y) / 0.2, 0, 1), 0.04, 0.05)
    body = lambda x, y, z: smax(smin(smin(apron(x, y, z), floor(x, y, z), 0.03), rear(x, y, z), 0.05), -tyre(x, y, z), 0.02)
    m = k.solid(body, (0.24, (0.16, 1.0), (-0.68, 1.02)), 9000, 760)
    lampy = polygon([(-0.3, 0.76), (0.05, 0.76), (0.13, 0.79), (0.125, 0.735), (0.075, 0.69), (0.0, 0.67), (-0.3, 0.67)], 0.012)
    m = k.lamp(m, lambda x, y, z: lampy(x, y), lambda c, n: (n[:, 2] < -0.1) & (c[:, 2] < -0.4), -1, 'head', 0.022)
    if not low:
        for x in (0.045,):
            k.pod('head', (x, 0.715, -0.585), (0.05, 0.05, 0.03), '#fff8e8', 2, half=True)
    m = k.lamp(m, lambda x, y, z: np.maximum(0.88 - z, np.abs(y - 0.755) - 0.035), lambda c, n: c[:, 2] > 0.84, 1, 'tail', 0.012)
    m, _ = k.cut(m, 'trim', lambda x, y, z: np.maximum(x - 0.145, np.maximum(z - 0.015, -0.33 - z)), lambda c, n: (n[:, 1] > 0.6) & (c[:, 1] < 0.36) & (c[:, 1] > 0.25), '#1a1b1d')
    m, _ = k.cut(m, 'trim', lambda x, y, z: np.hypot(np.maximum(0, x - 0.12), np.maximum(0, np.abs(y - 0.62) - 0.24)) - 0.03, lambda c, n: (n[:, 2] > 0.6) & (c[:, 2] < -0.25), '#212224')
    m, _ = k.cut(m, 'trim', lambda x, y, z: y - 0.255, lambda c, n: c[:, 1] < 0.4, '#161718')
    wing = polygon([(-0.55, 0.62), (-0.39, 0.5), (-0.375, 0.42), (-0.43, 0.5), (-0.6, 0.63)], 0.004)
    m, _ = k.cut(m, 'gloss', lambda x, y, z: wing(z, y), lambda c, n: (n[:, 0] > 0.15) & (c[:, 2] < -0.3), '#17181a', size=0.018)
    blade = polygon([(0.05, 0.6), (0.4, 0.56), (0.86, 0.73), (0.5, 0.63), (0.2, 0.635)], 0.006)
    m, _ = k.cut(m, 'gloss', lambda x, y, z: blade(z, y), lambda c, n: (n[:, 0] > 0.3) & (c[:, 2] > 0), '#e9e9e4', size=0.018)
    lower = lambda x, y, z: y - np.interp(z, [0, 0.2, 0.5, 0.95], [0.46, 0.45, 0.56, 0.72])
    m, _ = k.cut(m, 'trim', lambda x, y, z: np.maximum(lower(x, y, z), 0.045 - z), lambda c, n: c[:, 1] < 0.76, '#1c1d1f')
    m, w = clip(m, lambda x, y, z: polygon([(0.13, 0.67), (0.175, 0.62), (0.17, 0.54), (0.14, 0.58)], 0.008)(x, y), (lambda c, n: (n[:, 2] < -0.1) & (c[:, 2] < -0.35))(m.v[m.f].mean(1), m.face_normals()))[::-1]
    k.put('gloss', w, AMBER, half=True)
    k.put('paint', m, half=True)
    top_ = line([(-0.06, 0.735), (0.02, 0.77), (0.14, 0.782), (0.34, 0.786), (0.44, 0.8), (0.52, 0.83), (0.74, 0.846), (0.86, 0.845)], 0.03)
    base = line([(-0.06, 0.69), (0.15, 0.695), (0.5, 0.735), (0.86, 0.79)], 0.03)
    seat = bench(top_, base, lambda z: np.interp(z, [-0.05, 0.08, 0.25, 0.45, 0.65, 0.86], [0.09, 0.128, 0.152, 0.146, 0.12, 0.08]), -0.045, 0.86)
    m = k.solid(seat, (0.18, (0.66, 0.88), (-0.07, 0.89)), 2200, 130)
    m, _ = k.cut(m, 'gloss', lambda x, y, z: np.abs(z - 0.485) - 0.01, lambda c, n: (n[:, 1] > 0.1) & (np.abs(c[:, 2] - 0.485) < 0.08), '#7a2a22')
    k.put('trim', m, '#19191b', half=True)
    # handlebar pod
    cowl = sweep([(-0.5, 0.99, 0.05, 0.03), (-0.43, 1.02, 0.1, 0.045), (-0.35, 1.035, 0.095, 0.04), (-0.3, 1.035, 0.06, 0.02)], 0.03, 2.4)
    ears = lambda x, y, z: smax(np.hypot((y - 1.04) * 1.1, z + 0.355) - 0.032, np.abs(x) - 0.175, 0.02)
    m = k.solid(lambda x, y, z: smin(cowl(x, y, z), ears(x, y, z), 0.04), (0.21, (0.9, 1.12), (-0.6, -0.24)), 2200, 200)
    m, _ = k.cut(m, 'front-gloss', lambda x, y, z: polygon([(-0.2, -0.43), (0.08, -0.43), (0.065, -0.33), (-0.2, -0.33)], 0.015)(x, z), lambda c, n: n[:, 1] > 0.3, '#0a0c10')
    k.put('front-paint', m, half=True)
    if not low:
        k.pod('front-gloss', (0, 1.0765, -0.385), (0.085, 0.004, 0.05), '#2b6f86', 5, (0.05, 0, 0))
    k.bar('front-trim', [(0, 0.88, -0.44), (0, 1.0, -0.4)], 0.035, SOOT, n=k.n(12, 4))
    grips(k, (0.13, 1.04, -0.35), (0.345, 1.08, -0.285))
    mirrors(k, 0.28, 1.2, -0.34, (0.2, 1.06, -0.335), 1.05)
    top, foot = np.array([0.058, 0.62, -0.5]), np.array([0.058, R, za])
    k.bar('front-trim', [foot + [0, -0.018, -0.004], top], 0.018, '#5f6468', half=True)
    k.bar('front-trim', [(-0.08, R, za), (0.08, R, za)], 0.011, IRON)
    k.guard('front-paint', (R, za), R + 0.018, -15, 128, 0.062, WHITE, 0.06)
    if not low:
        k.pod('front-trim', (0.052, R + 0.075, za + 0.1), (0.034, 0.07, 0.05), '#a9241c', 4, (0.7, 0, 0))
    # engine and gearbox beside the wheel, silencer on the right
    k.pod('trim', (-0.1, 0.29, 0.4), (0.075, 0.18, 0.52), '#3b3e41', 4.5, (0.05, 0, 0))
    for z, r in ((0.2, 0.075), (0.56, 0.07)):
        k.disc('trim', (-0.135, 0.29 + (0.2 - z) * 0.05, z), [(0, -0.018), (r * 0.8, -0.016), (r, 0.0)][::-1], ALLOY)
    k.pod('trim', (0.02, 0.29, 0.24), (0.22, 0.2, 0.26), '#6d7175', 4)
    k.bar('chrome', [(0.03, 0.22, 0.14), (0.1, 0.19, 0.24), (0.13, 0.23, 0.38)], 0.014, '#a9a59c')
    k.pod('trim', (0.14, 0.31, 0.6), (0.085, 0.125, 0.42), '#1b1c1e', 3.6, (-0.12, 0, 0))
    k.pod('chrome', (0.182, 0.32, 0.58), (0.012, 0.075, 0.3), '#8e9396', 4, (-0.12, 0, 0))
    k.pod('trim', (0.14, 0.338, 0.81), (0.04, 0.04, 0.02), '#050505', 2.2)
    shock(k, (-0.115, 0.56, zb + 0.03), (-0.115, R + 0.05, zb + 0.02))
    if not low:
        k.spring((0.115, 0.56, zb + 0.03), (0.115, 0.37, zb + 0.02), 0.022, 6, '#b5241c', half=False)
    k.disc('trim', (0, R, zb), [(0, 0.075), (0.045, 0.07), (0.05, 0.03)], ALLOY, half=True)
    k.leg([(-0.1, 0.22, 0.12), (-0.18, 0.05, 0.18), (-0.205, 0.035, 0.19)])
    k.bar('trim', [(0.14, 0.3, 0.2), (0.21, 0.31, 0.28), (0.25, 0.31, 0.28)], 0.012, IRON, half=True)
    k.guard('trim', (R, zb), R + 0.03, -8, 80, 0.062, '#161718', 0.03)
    k.pod('trim', (0, 0.585, 0.925), (0.2, 0.15, 0.012), '#17181a', 8, (-0.3, 0, 0))
    k.bar('trim', [(0, 0.7, 0.88), (0, 0.6, 0.9), (0, 0.47, 0.88)], 0.03, '#161718')
    winkers(k, (0.105, 0.72, 0.925), (0.075, 0.035, 0.04), (0, 0.5, 0))
    k.bar('trim', [(0.115, 0.795, 0.56), (0.12, 0.84, 0.66), (0.1, 0.87, 0.88), (0, 0.878, 0.95)], 0.013, '#2a2c2e', half=True)
    wheels = [[0, R, za, R, 1], [0, R, zb, R, 0]]
    if low:
        k.rolling('', R, 0.09, 'dark', (0, R, za)); k.rolling('', R, 0.1, 'dark', (0, R, zb))
    else:
        k.rolling('', R, 0.095, 'dark')
    return k, dict(length=1.88, width=0.72, height=1.1, head=[0, 0.72, -0.6], pivot=[0.88, -0.44, 0.31], wheels=wheels, plate=[0, 0.585, 0.933, -0.3])


def trishaw(low):
    """A roadster bicycle with a sidecar on its right: two seats, back to back."""
    k = Kit(low)
    R, za, zb, S = 0.335, -0.65, 0.45, 0.3
    bb, post, head0, head1 = (0, 0.32, -0.03), (0, 0.82, 0.17), (0, 0.72, -0.44), (0, 0.93, -0.375)
    t = 0.0165
    for a, b in ((bb, post), (bb, head0), ((0, 0.8, 0.165), (0, 0.9, -0.385)), (head0, head1)):
        k.bar('paint', [a, b], t if a is not head0 else 0.021, WHITE, n=k.n(12, 5))
    for x in (0.055,):
        k.bar('paint', [(0.02, 0.32, -0.01), (x, R, zb)], 0.0105, WHITE, half=True)
        k.bar('paint', [(0.02, 0.8, 0.17), (x, R, zb)], 0.009, WHITE, half=True)
    k.bar('front-paint', [(0.02, 0.71, -0.445), (0.05, 0.66, -0.46), (0.05, 0.45, -0.55), (0.05, R, za)], 0.0125, WHITE, half=True)
    # saddle on springs
    k.bar('chrome', [(0, 0.8, 0.165), (0, 0.9, 0.195)], 0.013, CHROME)
    seat = bench(line([(-0.05, 0.965), (0.1, 0.968), (0.2, 0.978), (0.3, 0.99)], 0.02), line([(-0.05, 0.94), (0.1, 0.925), (0.3, 0.925)], 0.02), lambda z: np.interp(z, [-0.05, 0.06, 0.16, 0.23, 0.31], [0.024, 0.035, 0.09, 0.118, 0.09]), -0.05, 0.31)
    k.put('trim', k.solid(seat, (0.15, (0.88, 1.02), (-0.08, 0.35)), 1100, 90), '#4a2c1a', half=True)
    if not low:
        k.spring((0.055, 0.86, 0.25), (0.055, 0.93, 0.25), 0.02, 4, CHROME, part='chrome')
    # swept-back bars, with a bell, a lamp and rod brakes
    k.bar('front-chrome', [(0, 0.93, -0.375), (0, 1.09, -0.41)], 0.013, CHROME)
    k.bar('front-chrome', [(0, 1.09, -0.41), (0.1, 1.13, -0.47), (0.23, 1.21, -0.47), (0.255, 1.225, -0.38), (0.265, 1.225, -0.25)], 0.011, CHROME, half=True)
    k.bar('front-trim', [(0.256, 1.225, -0.375), (0.265, 1.225, -0.24)], 0.017, '#7a1f1a', half=True)
    k.bar('front-chrome', [(0, 1.08, -0.43), (0.1, 1.12, -0.49), (0.23, 1.17, -0.48), (0.25, 1.18, -0.29)], 0.005, CHROME, half=True)
    k.pod('front-chrome', (-0.13, 1.18, -0.475), (0.055, 0.045, 0.055), CHROME, 2.2)
    k.pod('front-chrome', (0, 1.0, -0.475), (0.1, 0.1, 0.09), CHROME, 2.4)
    k.pod('head', (0, 1.0, -0.516), (0.084, 0.084, 0.02), WHITE, 2.2)
    # mudguards and their stays
    k.guard('front-paint', (R, za), R + 0.02, -15, 118, 0.036, WHITE, 0.02)
    k.guard('paint', (R, zb), R + 0.02, -25, 128, 0.038, WHITE, 0.02)
    k.pod('tail', (0, 0.6, 0.737), (0.045, 0.045, 0.03), '#ff3a26', 2.2)
    if not low:
        for a in (0.1, 2.3):
            k.bar('front-chrome', [(0.05, R, za), (0.036, R + np.sin(a) * 0.35, za + np.cos(a) * 0.35)], 0.003, CHROME, half=True)
            k.bar('chrome', [(0.055, R, zb), (0.038, R + np.sin(a) * 0.35, zb + np.cos(a) * 0.35)], 0.003, CHROME, half=True)
    # chain case (on the left, clear of the sidecar) and rack
    k.pod('paint', (-0.05, 0.325, 0.18), (0.03, 0.13, 0.62), WHITE, 4, (0.03, 0, 0))
    k.disc('trim', (-0.068, 0.32, -0.03), [(0.075, 0.002), (0.075, -0.002), (0, -0.003)], CHROME)
    if low:
        k.bar('trim', [(-0.09, 0.32, -0.03), (-0.095, 0.2, -0.13)], 0.009, CHROME); k.bar('trim', [(0.07, 0.32, -0.03), (0.075, 0.44, 0.07)], 0.009, CHROME)
        k.box('trim', (-0.15, 0.2, -0.13), (0.09, 0.02, 0.07), RUBBER); k.box('trim', (0.13, 0.44, 0.07), (0.09, 0.02, 0.07), RUBBER)
    else:  # the cranks go round by themselves in the game, about bb
        for s, up in ((-1, 1), (1, -1)):
            k.bar('crank-chrome', [(s * 0.075, 0, 0), (s * 0.09, up * 0.16, 0)], 0.009, CHROME)
            k.box('crank-trim', (s * 0.14, up * 0.16, 0), (0.09, 0.022, 0.065), RUBBER)
    k.bar('chrome', [(0.06, 0.73, 0.26), (0.065, 0.735, 0.68), (0, 0.735, 0.72)], 0.007, CHROME, half=True)
    k.bar('chrome', [(0.065, 0.73, 0.62), (0.055, R + 0.01, zb)], 0.006, CHROME, half=True)
    for z in ([0.3, 0.4, 0.5, 0.6] if not low else [0.45]):
        k.bar('chrome', [(-0.062, 0.735, z), (0.062, 0.735, z)], 0.005, CHROME)

    # ----- the sidecar, from x 0.6 to 1.26, its wheel outside
    x0, x1, xw = 0.6, 1.24, 1.335
    iron = '#ffffff'
    low_y, z0, z1 = 0.3, -0.62, 0.92
    k.bar('paint', [(x0, low_y, z0), (x0, low_y, z1)], 0.016, iron); k.bar('paint', [(x1, low_y, z0), (x1, low_y, z1)], 0.016, iron)
    for z in (z0, 0.12, z1):
        k.bar('paint', [(x0, low_y, z), (x1, low_y, z)], 0.014, iron)
    for z, y in ((-0.36, 0.5), (0.12, 0.33), (0.45, 0.36)):  # to the bicycle
        k.bar('paint', [(x0, low_y + 0.01, z), (0.3, low_y + 0.04, z), (0.03 if z < 0.3 else 0.06, y, z)], 0.0145, iron)
    k.bar('trim', [(x1, S + 0.0, 0.12), (xw + 0.05, S, 0.12)], 0.014, IRON)
    k.bar('paint', [(x1, 0.3, -0.12), (xw + 0.065, 0.3, -0.06), (xw + 0.065, 0.3, 0.3), (x1, 0.3, 0.36)], 0.011, iron)
    k.guard('paint', (S, 0.12), S + 0.02, 0, 180, 0.04, WHITE, 0.02)
    at = len(k.parts['paint']) - 1
    g, c = k.parts['paint'][at]
    k.parts['paint'][at] = (g.moved(np.array([xw, 0, 0])), c)
    # floor boards, slatted
    n = k.n(5, 1)
    for i in range(n):
        w = (x1 - x0) / n
        k.box('trim', (x0 + w * (i + 0.5), low_y + 0.022, -0.36), (w - (0.012 if n > 1 else 0), 0.018, 0.54), '#7a5533')
        k.box('trim', (x0 + w * (i + 0.5), low_y + 0.022, 0.78), (w - (0.012 if n > 1 else 0), 0.018, 0.3), '#7a5533')
    # the box of the seats, painted, with a panel on its side; cushions fore and aft; one back between them
    yb, ys = low_y + 0.02, 0.5
    mid = (x0 + x1) / 2
    k.pod('paint', (mid, (yb + ys) / 2, 0.24), (x1 - x0, ys - yb, 0.76), WHITE, 14)
    for s in (x0 - 0.002, x1 + 0.002):
        k.pod('gloss', (s, (yb + ys) / 2, 0.24), (0.008, 0.11, 0.62), '#e8c84a', 9)
        k.pod('gloss', (s + (0.003 if s > 1 else -0.003), (yb + ys) / 2, 0.24), (0.008, 0.085, 0.58), '#2a4f8a', 9)
        if not low:
            for z in (0.02, 0.24, 0.46):  # flowers painted on it
                for a in range(6):
                    q = a * np.pi / 3
                    k.pod('gloss', (s + (0.007 if s > 1 else -0.007), 0.41 + 0.018 * np.sin(q), z + 0.018 * np.cos(q)), (0.004, 0.02, 0.02), '#f2e6d8' if z != 0.24 else '#e86a5a', 2)
                k.pod('gloss', (s + (0.009 if s > 1 else -0.009), 0.41, z), (0.004, 0.016, 0.016), '#e8b92a', 2)
    for z, d in ((0.06, 0.4), (0.5, 0.34)):
        k.pod('trim', (mid, ys + 0.028, z), (x1 - x0 - 0.02, 0.075, d), '#8a1f1c', 5)
    k.pod('trim', (mid, 0.76, 0.27), (x1 - x0 - 0.03, 0.4, 0.075), '#8a1f1c', 6, (0.08, 0, 0))
    if not low:
        for x in np.linspace(x0 + 0.12, x1 - 0.12, 4):
            for z in (0.2, 0.345):
                k.pod('chrome', (x, 0.78, 0.27 + (0.036 if z > 0.3 else -0.036)), (0.014, 0.014, 0.012), CHROME, 2)
    # hoops of bright pipe: arm rests, back, and a rail round the feet
    for x in (x0, x1):
        k.bar('chrome', [(x, low_y, -0.12), (x, 0.7, -0.14), (x, 0.745, -0.06), (x, 0.76, 0.2), (x, 0.99, 0.3)], 0.0115, CHROME)
        k.bar('chrome', [(x, 0.76, 0.24), (x, 0.745, 0.6), (x, 0.69, 0.68), (x, low_y, 0.68)], 0.0115, CHROME)
        k.bar('chrome', [(x, 0.5, 0.3), (x, 0.99, 0.3)], 0.0115, CHROME)
        k.bar('chrome', [(x, low_y, z0), (x, 0.5, z0 - 0.02), (x, 0.53, z0 + 0.04), (x, 0.5, -0.15)], 0.0105, CHROME)
    k.bar('chrome', [(x0, 0.99, 0.3), (x0 + 0.05, 1.015, 0.302), (x1 - 0.05, 1.015, 0.302), (x1, 0.99, 0.3)], 0.0115, CHROME)
    k.bar('chrome', [(x0, 0.5, z0 - 0.02), (x1, 0.5, z0 - 0.02)], 0.0105, CHROME)
    # a Pathein parasol over the front seat, on a pole behind it
    top = (mid + 0.02, 1.98, 0.02)
    k.bar('trim', [(mid, 0.55, 0.32), (mid, 1.35, 0.3), top], 0.0125, '#8a5a30')
    parasol(k, np.array(top), 0.62, 0.2)
    wheels = [[0, R, za, R, 1], [0, R, zb, R, 0], [xw, S, 0.12, S, 0]]
    if low:
        for x, y, z, r, _ in wheels:
            k.rolling('', r, 0.042, 'wire', (x, y, z))
    else:
        k.rolling('', R, 0.042, 'wire')
    return k, dict(length=2.0, width=1.7, height=2.0, head=[0, 1.0, -0.53], pivot=[0.93, -0.375, 0.31], wheels=wheels, crank=[0.32, -0.03])


def parasol(k, top, r, drop):
    """Oiled cotton over bamboo ribs, bound with rings of another colour."""
    n = k.n(40, 12)
    ribs = n
    rows = [0.0, 0.1, 0.34, 0.4, 0.78, 0.84, 1.0] if not k.low else [0.0, 0.36, 0.8, 1.0]
    y = lambda t: -drop * (0.25 * t + 0.75 * t * t)
    tones = ['#e0b33a', '#a3231c', '#e0b33a', '#a3231c', '#e0b33a', '#8a1a16'] if not k.low else ['#a3231c', '#a3231c', '#8a1a16']
    for j in range(len(rows) - 1):
        V, f = [], []
        for i in range(n):
            for c in (i, i + 1):
                a = 2 * np.pi * c / n
                for t in rows[j:j + 2]:
                    V.append((np.cos(a) * r * t, y(t), np.sin(a) * r * t))
            b = i * 4
            f += [[b, b + 1, b + 3], [b, b + 3, b + 2]]
        m = Mesh(V, f)
        m = weldn(m)
        if m.n[:, 1].sum() < 0:
            m = m.flipped()
        k.put('trim', m, tones[j], at=top)
        k.put('trim', m.flipped(), '#c8875a' if tones[j] != '#e0b33a' else '#d9b060', at=top - [0, 0.01, 0])
    if not k.low:
        for i in range(ribs // 2):
            a = 4 * np.pi * i / ribs
            e = [(np.cos(a) * r * t, y(t) - 0.015, np.sin(a) * r * t) for t in (0.03, 0.5, 0.99)]
            k.put('trim', tube(e, 0.0035, 4), '#b98d55', at=top)
            k.put('trim', tube([(0.012 * np.cos(a), -0.26, 0.012 * np.sin(a)), (np.cos(a) * r * 0.5, y(0.5) - 0.01, np.sin(a) * r * 0.5)], 0.003, 4), '#b98d55', at=top)
    k.pod('trim', top + [0, 0.02, 0], (0.03, 0.08, 0.03), '#e0b33a', 2)


def weldn(m):
    """Joins corners that share a place and smooths across them."""
    _, i, inv = np.unique(np.round(m.v, 5), axis=0, return_index=True, return_inverse=True)
    f = inv.ravel()[m.f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]
    q = Mesh(m.v[i], f)
    N = np.zeros_like(q.v)
    for t, g in zip(q.f, q.face_normals()):
        N[t] += g
    q.n = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
    return q


CAB = dict(  # the truck's cab alone, about its own middle
    L=1.72, W=1.88, H=2.12, r=0.37, tyre=0.22, rim='steel', axles=[-0.12, 40], sill=0.44, ease=0.04, gap=1.17,
    deck=[(-0.86, 1.18), (-0.8, 1.24), (-0.6, 1.27), (0.86, 1.28)],
    roof=[(-0.9, 1.85), (-0.55, 2.05), (-0.2, 2.11), (0.5, 2.12), (0.86, 2.08)],
    cab=(-0.85, -0.6, 0.8, 0.84), roofAt=(2.06, 2.09), backRound=0.07, wrap=0.1, wrapBack=0.02, camber=0.05, rail=0.1, tumble=0.1, shelf=0.03, rearGlass=True, backCut=(0.12, 0.2, 0.3),
    nose=[(0.4, 0.05), (0.5, 0.0), (0.8, 0.0), (1.15, 0.02), (1.27, 0.045)], tail=[(0.4, 0.0), (2.1, 0.0)],
    plan=[(-0.86, 0.02), (-0.5, 0), (0.86, 0)], crease=(1.02, 0), lean=0.06, tuck=0.02, scoop=0.008, shoulder=0.06, bull=0.09, bun=0.04, bow=(0.14, 4), stern=(0.01, 6), flare=0.03, dome=0.01, ridge=0,
    pillarA=0.05, pillarC=0.16, dloRound=0.05, railY=0.15, gapSill=0.035, pillars=[], clad=0.06, skirt=0.09, belly=0.0, mirrorAt=-0.68, mirrorSize=0.01,
    headlamps=[dict(pts=[(0.55, 0.72), (0.84, 0.72), (0.9, 0.75), (0.9, 0.92), (0.55, 0.92)], r=0.02, bucket='#8d9498', eyes=[(0.66, 0.82, 0.115)], strips=[[(0.77, 0.75), (0.86, 0.76), (0.86, 0.89), (0.77, 0.89)]])],
    mouths=[dict(pts=[(-0.5, 0.75), (0.5, 0.75), (0.5, 0.9), (-0.5, 0.9)], r=0.02, bars=[0.79, 0.825, 0.86], bar=0.007, tone=CHROME),
            dict(pts=[(-0.5, 0.48), (0.42, 0.48), (0.42, 0.56), (-0.5, 0.56)], r=0.02, bars=[0.52]), dict(pts=[(0.6, 0.5), (0.8, 0.5), (0.8, 0.58), (0.6, 0.58)], r=0.02)],
    badge=1.04, plateF=(0, 0.655), noPlate=1,
    doors=[dict(pts=[(-0.62, 0.95), (-0.52, 0.86), (0.34, 0.86), (0.42, 0.6), (0.62, 0.52), (0.62, 1.27), (-0.62, 1.27)], handle=(0.46, 1.12), r=0.03)],
    lids=[], gates=[], flaps=[], bars=[],
)


def truck(low):
    """A light truck with its cab over the engine and a timber body full of rice."""
    c = Car({**CAB, 'faces': 5200, 'low': 1500}, low)
    # one axle only: the second drawn far out of the way
    c.s = {**c.s, 'axles': [CAB['axles'][0]]}
    c.arch = c.arch[:1]
    c.plates = []
    region = c.region
    c.s['axles'] = [CAB['axles'][0], CAB['axles'][0]]
    c.arch = c.arch * 2
    c.arches_once = False
    real = c.arches

    def once():
        axles, arch = c.s['axles'], c.arch
        c.s['axles'], c.arch = axles[:1], arch[:1]
        real()
        c.s['axles'], c.arch = axles, arch
    c.arches = once
    clad = c.cladding

    def clad_once():
        axles, arch = c.s['axles'], c.arch
        c.s['axles'], c.arch = axles[:1], arch[:1]
        clad()
        c.s['axles'], c.arch = axles, arch
    c.cladding = clad_once
    c.build()
    shift = np.array([0, 0, -1.84])
    k = Kit(low)
    k.parts = {p: [(m.moved(shift), col) for m, col in list_] for p, list_ in c.parts.items()}
    R, za, zb = 0.37, -1.96, 1.5
    # bumper, step, mirrors on long arms
    k.pod('trim', (0, 0.5, -2.73), (1.86, 0.2, 0.14), '#d8d8d2', 8)
    k.bar('trim', [(0.93, 1.35, -2.56), (1.1, 1.42, -2.62), (1.1, 1.86, -2.62), (0.9, 1.92, -2.45)], 0.011, SOOT, half=True)
    k.pod('trim', (1.1, 1.62, -2.61), (0.17, 0.32, 0.05), SOOT, 5, half=True)
    k.box('chrome', (1.1, 1.62, -2.583), (0.14, 0.28, 0.004), '#aab4ba', half=True)
    # sun visor and marker lamps
    k.pod('trim', (0, 2.05, -2.52), (1.5, 0.03, 0.2), '#1d2a26', 5, (0.25, 0, 0))
    for x in ((0.0, 0.3, 0.6) if not low else (0.6,)):
        k.pod('gloss', (x, 2.125, -2.2), (0.07, 0.035, 0.05), AMBER, 3, half=x > 0)
    # chassis
    k.box('trim', (0.38, 0.62, 0.72), (0.07, 0.16, 3.9), '#202224', half=True)
    for z in (-0.6, 0.6, 2.5):
        k.box('trim', (0, 0.62, z), (0.76, 0.1, 0.08), '#202224')
    k.bar('trim', [(0, 0.5, -1.2), (0, R + 0.02, zb)], 0.045, '#2a2c2e', n=k.n(12, 4))
    k.pod('trim', (0, R, zb), (0.3, 0.3, 0.3), '#26282a', 2.2)
    k.bar('trim', [(-0.85, R, zb), (0.85, R, zb)], 0.06, '#26282a', n=k.n(12, 4))
    for i in range(k.n(4, 1)):  # leaf springs
        w = 0.55 - i * 0.12
        k.bar('trim', [(0.52, R + 0.16 - i * 0.014, zb - w), (0.52, R + 0.09 - i * 0.014, zb), (0.52, R + 0.16 - i * 0.014, zb + w)], 0.012, '#3a3431', half=True)
    k.bar('trim', [(0.6, 0.56, -0.62), (0.6, 0.56, 0.16)], 0.17, '#74797d', n=k.n(20, 8))  # fuel tank
    k.box('trim', (-0.66, 0.56, -0.3), (0.3, 0.28, 0.5), '#26282a')
    k.disc('trim', (0, 0.5, 2.25), [(0.0, 0.08), (0.3, 0.09), (0.34, 0.0), (0.3, -0.09), (0.0, -0.08)], '#17181a', k.n(24, 9))
    # the timber body: bearers, boards, posts with rails in the truck's colour
    x1, z0, z1, y0 = 0.97, -0.92, 2.72, 0.86
    for z in np.linspace(z0 + 0.25, z1 - 0.25, k.n(6, 3)):
        k.box('trim', (0, y0 - 0.05, z), (1.9, 0.09, 0.09), '#5a3f28')
    n = k.n(9, 1)
    for i in range(n):
        w = 2 * x1 / n
        k.box('trim', (-x1 + w * (i + 0.5), y0 + 0.018, (z0 + z1) / 2), (w - (0.008 if n > 1 else 0), 0.036, z1 - z0), ['#8a6440', '#7d5937', '#94704a'][i % 3])
    k.box('paint', (x1 + 0.005, y0 - 0.005, (z0 + z1) / 2), (0.035, 0.12, z1 - z0 + 0.04), WHITE, half=True)
    k.box('paint', (0, y0 - 0.005, z1 + 0.01), (2 * x1 + 0.04, 0.12, 0.035), WHITE)
    rails = [(1.0, 0.17), (1.22, 0.17), (1.44, 0.12)]
    tones = [WHITE, '#e2b43a', WHITE]
    for (y, h), tone in zip(rails, tones):
        part = 'paint' if tone == WHITE else 'gloss'
        k.box(part, (x1, y, (z0 + z1) / 2), (0.03, h, z1 - z0), tone, half=True)
        k.box(part, (0, y, z1), (2 * x1, h, 0.03), tone)
    for z in np.linspace(z0 + 0.03, z1 - 0.03, k.n(7, 5)):
        k.box('trim', (x1 + 0.03, 1.2, z), (0.035, 0.68, 0.07), '#4a3524', half=True)
    for x in (0.0, 0.62):
        k.box('trim', (x, 1.2, z1 + 0.03), (0.07, 0.68, 0.035), '#4a3524', half=x > 0)
    # ladder rack behind the cab
    for y in (1.0, 1.25, 1.5, 1.75, 2.0, 2.2):
        k.box('paint', (0, y, z0), (2 * x1, 0.07 if y < 2.2 else 0.1, 0.035), WHITE)
    for x in (0.0, 0.5, 0.95):
        k.box('trim', (x, 1.55, z0 - 0.03), (0.06, 1.4, 0.04), '#4a3524', half=x > 0)
    # rice, sack on sack, roped down
    rnd = np.random.default_rng(7)
    for layer in range(3):
        rows_ = 7 if layer < 2 else 5
        for i in range(rows_):
            for j in range(3):
                if layer == 0 and j == 1:
                    continue
                at = ((j - 1) * 0.61 + rnd.normal(0, 0.015), y0 + 0.13 + layer * 0.19, -0.62 + (i + (0.5 if layer == 1 else 0) + (0.6 if layer == 2 else 0)) * 0.46 + rnd.normal(0, 0.015))
                if at[2] > 2.55:
                    continue
                tone = ['#d8cfb4', '#e4decd', '#cbbf9d', '#dcd6c4'][rnd.integers(4)]
                k.put('trim', pod(at, (0.63, 0.225, 0.47), 3.4, (rnd.normal(0, 0.03), rnd.normal(0, 0.05), rnd.normal(0, 0.03)), n=k.n((12, 6), (6, 3))), tone)
                if not low and layer:  # sewn mouth, and a stripe
                    k.put('trim', pod((at[0] + 0.0, at[1] + 0.004, at[2]), (0.1, 0.226, 0.46), 3.4, n=(8, 6)), '#5a7a9a')
    for z in (0.1, 1.3):
        k.bar('trim', [(x1 + 0.03, 1.3, z), (0.8, 1.58, z), (0.3, 1.66, z), (-0.3, 1.66, z), (-0.8, 1.58, z), (-x1 - 0.03, 1.3, z)], 0.011, '#9a7a3a')
    # tail lamps, plate, flaps
    k.box('trim', (0, 0.66, z1 + 0.02), (1.8, 0.13, 0.05), '#26282a')
    for x, w, part, tone in ((0.8, 0.14, 'tail', '#ff3a26'), (0.65, 0.12, 'gloss', AMBER), (0.54, 0.08, 'gloss', '#d9dcdc')):
        k.pod(part, (x, 0.66, z1 + 0.05), (w, 0.09, 0.03), tone, 7, half=True)
        if part == 'tail' and not low:
            k.pod('ruby', (x, 0.66, z1 + 0.056), (w + 0.006, 0.096, 0.03), WHITE, 7, half=True)
    k.box('trim', (0, 0.66, z1 + 0.05), (0.36, 0.115, 0.012), '#17181a')
    k.box('trim', (0, 0.66, z1 + 0.055), (0.26, 0.035, 0.012), '#e8e6dc')
    k.box('trim', (0.74, 0.42, zb + 0.55), (0.42, 0.42, 0.012), '#121314', half=True)
    wheels = []
    for z, xs in ((za, (0.8,)), (zb, (0.86, 0.62))):
        for x in xs:
            if low and x == 0.62:  # the inner one of the pair is only a tyre
                k.disc('trim', (x, R, z), [(R * 0.6, 0.08), (R, 0.08), (R, -0.08), (R * 0.6, -0.08)], '#17181a', 10, half=True)
                continue
            wheels.append([x, R, z, R, int(z < 0)]); wheels.append([-x, R, z, R, int(z < 0)])
            for part, m, tone in wheel(R, 0.2, 'steel', low, 0.6):
                m = m.moved(np.array([x, R, z]))
                k.put(part, m, tone if tone != '#8b8f92' else '#c9b98a', half=True)
    return k, dict(length=5.5, width=2.0, height=2.25, head=[0.72, 0.82, -2.7], wheels=wheels)


MAKES = dict(moto=moto, scooter=scooter, trishaw=trishaw, truck=truck)


def least(groups, count):
    """The same again with a few triangles, for the hundreds parked along the kerbs."""
    from fast_simplification import simplify
    from scipy.spatial import cKDTree
    all_, res = sum(len(m.f) for _, m, _ in groups), []
    for part, m, c in groups:
        v, i, inv = np.unique(np.round(m.v, 4), axis=0, return_index=True, return_inverse=True)
        f = inv.ravel()[m.f]
        f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]
        if len(f) > 100:
            v, f = simplify(v.astype(np.float32), f.astype(np.int32), target_count=max(60, int(len(f) * count / all_)), agg=4)
        # every triangle on its own: lit flat, in the colour of what was there
        t = v[f].astype(float)
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        keep = np.linalg.norm(n, axis=1) > 1e-9
        t, n = t[keep], n[keep]
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        near = cKDTree(m.v[m.f].mean(1)).query(t.mean(1))[1]
        res.append((part, Mesh(t.reshape(-1, 3), np.arange(len(t) * 3).reshape(-1, 3), np.repeat(n, 3, 0)), np.repeat(c[m.f[near, 0]], 3, 0)))
    return res


def make(job):
    name, out = job
    hi, d = MAKES[name](False)
    lo, _ = MAKES[name](True)
    # the light one is a single still piece
    flat_ = {}
    for p, l in lo.parts.items():
        flat_.setdefault(p.replace('front-', ''), []).extend(l)
    groups, light = gather(hi.parts, {}), gather(flat_, {'gloss': 'trim', 'chrome': 'trim'})
    write(os.path.join(out, f'car-{name}.glb'), groups)
    write(os.path.join(out, f'low-{name}.glb'), light)
    if name in ('moto', 'scooter'):
        write(os.path.join(out, f'row-{name}.glb'), least(light, 1300))
    print(name, 'full', sum(len(m.f) for _, m, _ in groups), 'light', sum(len(m.f) for _, m, _ in light), {n: len(m.f) for n, m, _ in light}, flush=True)
    return name, d


def main():
    out, names = sys.argv[1], sys.argv[2:] or list(MAKES)
    os.makedirs(out, exist_ok=True)
    book = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/drive/built.json')
    all_ = json.load(open(book)) if os.path.exists(book) else {}
    with Pool() as pool:
        all_.update(pool.map(make, [(n, out) for n in names], chunksize=1))
    json.dump({n: all_[n] for n in MAKES if n in all_}, open(book, 'w'), indent=1)


if __name__ == '__main__':
    main()
