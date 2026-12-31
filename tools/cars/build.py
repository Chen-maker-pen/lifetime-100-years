"""Makes every car of the game (public/models/car-*.glb and src/drive/shapes.json).

    pip install numpy scipy scikit-image fast-simplification
    python3 tools/cars/build.py <folder> [style ...]
    node tools/blender/pack.mjs <folder> public/models      (see that file)

The designs are the game's own and copy no maker's car or badge. styles.py says
how each one is drawn; this turns the drawing into a skin, then cuts it up.
Two meshes of each: a full one to walk round and drive, and a light one, all of
a piece with its wheels, for traffic.
"""
import json
import os
import struct
import sys
from multiprocessing import Pool
import numpy as np
from shape import *
from styles import STYLES
from wheels import RIMS, caliper, wheel

INK, SOOT, RUBBER = '#0a0b0c', '#141517', '#1b1c1e'
CHROME, SILVER = '#d4d8db', '#8f9599'


def rgb(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Car:
    def __init__(self, s, low=False):
        self.s, self.low = s, low
        self.parts = {}
        L, W, H, r = s['L'], s['W'], s['H'], s['r']
        self.h, self.w = L / 2, W / 2
        self.deck = line(s['deck'], s.get('ease', 0.07))
        self.roof = line(s['roof'], 0.12)
        self.nose, self.tail = line(s['nose'], 0.035), line(s['tail'], 0.035)
        self.plan = line(s['plan'], 0.15)
        self.arch = [r * s.get('gap', 1.13)] * 2 if s['axles'] else []
        self.cab = s.get('cab')
        self.skin = solidify(self.solid, [(-0.04, self.w + 0.12), (0.02, H + 0.12), (-self.h - 0.12, self.h + 0.12)], 0.03 if low else 0.02, s.get('low', 2500) if low else s.get('faces', 5200))
        self.skin = finer(self.skin, *((0.45, 0.2) if low else (0.32, 0.14)))

    # ----- the solid
    def side(self, x, y, z):
        """Outside of the flank, before it is rounded into anything."""
        s = self.s
        yc = s['crease'][0] + s['crease'][1] * z
        up, k = y - yc, 0.018
        soft = lambda q: (q + np.sqrt(q * q + k * k)) / 2
        low = s['sill']
        ins = s.get('lean', 0.22) * soft(up) + s.get('tuck', 0.05) * soft(-up) + s.get('scoop', 0.016) * np.exp(-((y - low - 0.42 * (yc - low)) / 0.1) ** 2)
        out = 0
        for a, ra in zip(s['axles'], self.arch):
            q = np.hypot(np.maximum(0, y - s['r']), z - a) - ra
            out = out + s.get('flare', 0.02) * np.exp(-(np.maximum(0, q) / s.get('spread', 0.11)) ** 2) * (1 - 0.0 * y)
        return (x - (self.w - self.plan(z) - ins + out)) / np.sqrt(1 + s.get('lean', 0.22) ** 2 * (up > 0))

    def front(self, x, y, z):
        s, u = self.s, x / self.w
        p, k = s.get('bow', (0.2, 2.6))
        return (-self.h + self.nose(y) + p * np.abs(u) ** k - z) / np.sqrt(1 + (p * k * np.abs(u) ** (k - 1) / self.w) ** 2)

    def rear(self, x, y, z):
        s, u = self.s, x / self.w
        p, k = s.get('stern', (0.13, 3))
        return (z - self.h + self.tail(y) + p * np.abs(u) ** k) / np.sqrt(1 + (p * k * np.abs(u) ** (k - 1) / self.w) ** 2)

    def top(self, x, y, z):
        s, u = self.s, x / self.w
        dome = s.get('dome', 0.035)
        e = 0.02
        slope = (self.deck(z + e) - self.deck(z - e)) / (2 * e)
        ridge = s.get('ridge', 0) * np.exp(-((u - s.get('ridgeAt', 0.55)) / 0.12) ** 2) * (z < (self.cab[0] if self.cab else 0) + 0.2)
        return (y - self.deck(z) - dome * (1 - u * u) - ridge) / np.sqrt(1 + slope ** 2)

    def screen(self, x, y, z):
        c, u = self.cab, x / self.w
        a, b = (c[0], self.deck(c[0]) + 0.0), (c[1], self.s['roofAt'][0])
        return slab(a, b, z - self.s.get('wrap', 0.16) * u * u, y)

    def back(self, x, y, z):
        c, u = self.cab, x / self.w
        a, b = (c[2], self.s['roofAt'][1]), (c[3], self.deck(c[3]) + 0.0)
        return slab(a, b, z + self.s.get('wrapBack', 0.1) * u * u, y)

    def glassSide(self, x, y, z):
        s = self.s
        t = s.get('tumble', 0.42)
        up = y - self.deck(z)
        return (x - (self.w - self.plan(z) * 0.9 - s.get('shelf', 0.085) - t * up - 0.10 * np.maximum(0, up) ** 2)) / np.sqrt(1 + t * t)

    def lid(self, x, y, z):
        u = x / self.w
        e = 0.03
        slope = (self.roof(z + e) - self.roof(z - e)) / (2 * e)
        return (y - self.roof(z) + self.s.get('camber', 0.06) * u * u) / np.sqrt(1 + slope ** 2)

    def solid(self, x, y, z):
        s = self.s
        d = smax(self.top(x, y, z), self.side(x, y, z), s.get('shoulder', 0.1))
        d = smax(d, self.front(x, y, z), s.get('bull', 0.1))
        d = smax(d, self.rear(x, y, z), s.get('bun', 0.09))
        rise = np.maximum(0, np.abs(z) - self.h + 0.75) * 0.1
        d = smax(d, s['sill'] + rise - y, 0.05)
        if self.cab:
            g = smax(self.lid(x, y, z), self.screen(x, y, z), 0.12)
            g = smax(g, self.back(x, y, z), s.get('backRound', 0.12))
            g = smax(g, self.glassSide(x, y, z), s.get('rail', 0.13))
            g = smax(g, self.deck(z) - 0.2 - y, 0.05)
            # the screens' lines run on below the deck: not out through the nose or tail
            g = smax(g, np.maximum(self.cab[0] - 0.08 - z, z - self.cab[3] - 0.08), 0.02)
            d = smin(d, g, s.get('cowl', 0.03))
        return d

    # ----- collecting parts
    def put(self, part, m, color='#ffffff', half=True):
        if m is None or not len(m.f):
            return
        if half:
            m = m.both()
        self.parts.setdefault(part, []).append((m, rgb(color)))

    def cut(self, fn, near=None):
        """Takes a piece out of the skin."""
        only = None
        if near is not None:
            c = self.skin.v[self.skin.f].mean(1)
            only = near(c, self.skin.face_normals())
        hit, self.skin = clip(self.skin, fn, only)
        return hit

    def seam(self, fn, near, wide=0.0035):
        """A shut line where fn = 0: a narrow dark slot."""
        if self.low:
            return
        c = self.skin.v[self.skin.f]
        d = np.abs(fn(*c.reshape(-1, 3).T)).reshape(-1, 3).min(1)
        only = near(c.mean(1), self.skin.face_normals()) & (d < 0.12)
        a, b = clip(self.skin, fn, only)
        self.skin = weld(join([a, b]))
        c = self.skin.v[self.skin.f]
        d = np.abs(fn(*c.reshape(-1, 3).T)).reshape(-1, 3)
        only = near(c.mean(1), self.skin.face_normals()) & (d.min(1) < 1e-3) & (d.max(1) < 0.2)
        hit, self.skin = clip(self.skin, lambda x, y, z: np.abs(fn(x, y, z)) - wide, only)
        self.put('trim', hit, '#070708')

    # ----- the pieces, in the order they are cut
    def build(self):
        s = self.s
        self.arches()
        if s.get('open'):
            self.cockpit()
        if self.cab:
            self.windows()
        if s.get('bed'):
            self.bed()
        self.face()
        self.stern()
        self.seams()
        self.cladding()
        self.extras()
        # what is left is painted, but for the underside
        c = self.skin.v[self.skin.f].mean(1)
        under = (self.skin.face_normals()[:, 1] < -0.75) & (c[:, 1] < s['sill'] + 0.14)
        self.put('trim', self.skin.pick(under), SOOT)
        rest = self.skin.pick(~under)
        self.put('paint', rest)
        if self.cab and not self.low:
            c = rest.v[rest.f].mean(1)
            above = c[:, 1] > self.deck(c[:, 2]) + 0.02
            q = rest.pick(above & (c[:, 2] > self.cab[0]) & (c[:, 2] < self.cab[3] + 0.05))
            # a lid of cloth, a hand's breadth in
            self.put('lining', Mesh(q.v - q.n * 0.03, q.f, q.n).flipped(), '#a9a498')
        return self

    def arches(self):
        s, r = self.s, self.s['r']
        for a, ra in zip(s['axles'], self.arch):
            fn = lambda x, y, z: np.where(y > r, np.hypot(y - r, z - a), np.abs(z - a)) - ra
            hit = self.cut(fn, lambda c, n: (c[:, 0] > self.w * 0.45) & (np.abs(c[:, 2] - a) < ra * 1.6) & (c[:, 1] < r + ra * 1.5))
            _, wall = sink(hit, 0, along=(-0.05, 0, 0))
            self.put('paint', wall)
            # the well: a half drum and its inner wall
            n = 8 if self.low else 18
            t = np.linspace(-0.25, np.pi + 0.25, n)
            x0, x1 = self.w - self.plan(a) - 0.03, self.w - 0.42
            V = np.concatenate([np.stack([np.full(n, x), r + np.sin(t) * ra * 1.01, a + np.cos(t) * ra * 1.01], 1) for x in (x0, x1)])
            f = [q for i in range(n - 1) for q in ([i, i + 1, n + i + 1], [i, n + i + 1, n + i])]
            f2 = [[n, n + i, n + i + 1] for i in range(1, n - 1)]
            m = Mesh(V, f + f2)
            fnm = m.face_normals()
            want = np.array([[0, r, a]]) + [[x0, 0, 0]] - m.v[m.f].mean(1)
            bad = np.sum(fnm * want, 1) < 0
            m.f[bad] = m.f[bad][:, ::-1]
            self.put('trim', flat(m), '#0a0a0b')

    def pillars(self):
        return self.s.get('pillars', [])

    def windows(self):
        s, (c0, c1, c2, c3) = self.s, self.cab
        upper = lambda c, n: c[:, 1] > self.deck(c[:, 2]) - 0.03
        gap, railY = s.get('gapSill', 0.03), s.get('railY', 0.085)
        A, C = s.get('pillarA', 0.055), s.get('pillarC', 0.12)

        def dlo(x, y, z):
            d = smax(y - self.roof(z) + railY, self.deck(z) + gap - y, 0.05)
            d = smax(d, self.screen(x, y, z) + A, 0.03)
            return smax(d, self.back(x, y, z) + C, s.get('dloRound', 0.07))
        lim = s.get('dlo', (-9, 9))
        side = self.cut(dlo, lambda c, n: upper(c, n) & (np.abs(n[:, 0]) > 0.42) & (c[:, 2] > lim[0]))
        # brightwork round the side windows
        if not self.low:
            ring = self.cut(lambda x, y, z: dlo(x, y, z) - 0.011, lambda c, n: upper(c, n) & (np.abs(n[:, 0]) > 0.42) & (dlo(*c.T) < 0.06))
            self.put('chrome' if s.get('bright') else 'trim', ring, CHROME if s.get('bright') else SOOT)
        for z0, z1, slant in self.pillars():
            f = lambda x, y, z: np.abs(z - (z0 + z1) / 2 - slant * (y - 1)) - (z1 - z0) / 2
            c = side.v[side.f].mean(1)
            # give the narrow band an edge down its middle to be cut from
            a, b = clip(side, lambda x, y, z: z - (z0 + z1) / 2 - slant * (y - 1))
            post, side = clip(weld(join([a, b])), f)
            self.put('gloss', post, '#0b0c0d')
        blind = s.get('blind')
        if blind is not None:  # metal where there would be glass
            panel, side = clip(side, lambda x, y, z: blind - z)
            self.put('paint', panel)
        self.pane(side, s.get('tint', None))

        def shield(d, a, b, lo, hi, edge):
            (z0, y0), (z1, y1) = a, b
            n = np.hypot(z1 - z0, y1 - y0)
            along = lambda y, z: ((z - z0) * (z1 - z0) + (y - y0) * (y1 - y0)) / n
            return lambda x, y, z: smax(smax(lo - along(y, z), along(y, z) - n + hi, 0.04), self.glassSide(x, y, z) + edge, 0.05)
        ra = s['roofAt']
        f = shield(self.screen, (c0, self.deck(c0)), (c1, ra[0]), 0.045, 0.05, 0.06)
        self.pane(self.cut(f, lambda c, n: upper(c, n) & (n[:, 2] < -0.12) & (c[:, 2] < c1 + 0.25) & (self.screen(*c.T) > -0.05)), None, frit=f)
        if s.get('rearGlass', True):
            lo, hi, edge = s.get('backCut', (0.06, 0.07, 0.08))
            g = shield(self.back, (c2, ra[1]), (c3, self.deck(c3)), lo, hi, edge)
            self.pane(self.cut(g, lambda c, n: upper(c, n) & (n[:, 2] > 0.12) & (c[:, 2] > c2 - 0.3) & (self.back(*c.T) > -0.06)), s.get('tint', None), frit=g)

    def pane(self, m, tint, frit=None):
        """Glass, let in a few millimetres, black round the edge of the big ones."""
        if self.low:
            self.put('gloss', m, '#0d1216')
            return
        m, wall = sink(m, 0.006)
        self.put('trim', wall, '#070708')
        if frit is not None:
            m, edge = clip(m, lambda x, y, z: frit(x, y, z) + 0.022)
            self.put('gloss', edge, '#060708')
            # the frit's other side, seen from the seats
            self.put('trim', edge.moved(np.array([0, -0.004, 0])).flipped(), '#101113')
        self.put('tinted' if tint else 'glass', m)

    # ----- nose and tail
    def wrapF(self, x, z):
        return x + 0.85 * np.maximum(0, z + self.h - self.s.get('wrapFrom', 0.16))

    def wrapR(self, x, z):
        return x + 0.85 * np.maximum(0, self.h - self.s.get('wrapFromR', 0.12) - z)

    def region(self, pts, r, end):
        """Cuts an outline drawn on the nose (-1) or tail (1): across, then up."""
        p = polygon(pts, r)
        wrap = self.wrapF if end < 0 else self.wrapR
        fn = lambda x, y, z: p(wrap(x, z), y)
        reach = max(q[0] for q in pts)
        a = self.s['axles']
        lim = (a[0] - self.arch[0]) if end < 0 else (a[1] + self.arch[1])
        near = lambda c, n: ((c[:, 2] < lim + 0.35) if end < 0 else (c[:, 2] > lim - 0.35)) & (n[:, 1] > -0.7) & (wrap(c[:, 0], c[:, 2]) < reach + 0.2)
        return self.cut(fn, near), fn

    def mouth(self, q, end=-1):
        """An opening with bars in it. q: pts, r, bars (heights), ring, depth."""
        hit, fn = self.region(q['pts'], q.get('r', 0.03), end)
        if not len(hit.f):
            return
        floor, wall = sink(hit, 0.008 if self.low else q.get('depth', 0.04))
        self.put('trim', floor, q.get('floor', '#060607'))
        self.put('trim', wall, INK)
        tone = q.get('tone', SOOT)
        kind = 'chrome' if tone == CHROME else 'gloss'
        if self.low and kind == 'gloss':
            pass
        else:
            half = q.get('bar', 0.006)
            for y0 in q.get('bars', []):
                a, b = clip(hit, lambda x, y, z: y - y0)
                bar, _ = clip(weld(join([a, b])), lambda x, y, z: np.abs(y - y0) - half)
                self.put(kind, Mesh(bar.v - bar.n * 0.012, bar.f, bar.n), tone)
            for x0 in q.get('posts', []):
                a, b = clip(hit, lambda x, y, z: x - x0)
                bar, _ = clip(weld(join([a, b])), lambda x, y, z: np.abs(x - x0) - half)
                self.put(kind, Mesh(bar.v - bar.n * 0.01, bar.f, bar.n), tone)
        if q.get('ring'):
            near = lambda c, n: ((c[:, 2] < 0) if end < 0 else (c[:, 2] > 0)) & (np.abs(fn(*c.T)) < 0.09)
            ring = self.cut(lambda x, y, z: fn(x, y, z) - q['ring'], near)
            self.put('chrome' if tone == CHROME else 'gloss', Mesh(ring.v + ring.n * 0.004, ring.f, ring.n), tone)

    def lamps(self, q, end):
        hit, fn = self.region(q['pts'], q.get('r', 0.02), end)
        if not len(hit.f):
            return
        glow = 'head' if end < 0 else 'tail'
        depth = 0.006 if self.low else q.get('depth', 0.018)
        floor, wall = sink(hit, depth)
        self.put('trim', wall, INK)
        c = floor.v.mean(0)
        self.at[glow] = [float(c[0]), float(c[1]), float(floor.v[:, 2].min() if end < 0 else floor.v[:, 2].max())]
        if end < 0:
            for strip in q.get('strips', []):
                p = polygon(strip, 0.004)
                on, floor = clip(floor, lambda x, y, z: p(self.wrapF(x, z), y))
                self.put('head', Mesh(on.v + on.n * depth * 0.4, on.f, on.n), '#ffffff')
            self.put('gloss' if self.low else 'trim', floor, q.get('bucket', '#1a1c1f'))
            for t, y0, size in q.get('eyes', []):
                # a projector: a bright ring round a dark, glassy ball
                k = np.argmin(np.hypot(self.wrapF(hit.v[:, 0], hit.v[:, 2]) - t, hit.v[:, 1] - y0))
                at = hit.v[k] - np.array([0, 0, -1]) * depth * 0.9
                if self.low:
                    self.put('head', pod(at - [0, 0, 0.012], (size * 1.5, size * 1.5, 0.02), 2.2, n=(9, 3)), '#cfd6da')
                    continue
                self.put('chrome', ring_at(at - [0, 0, 0.004], size * 0.62, size * 0.12), CHROME)
                self.put('head', pod(at, (size, size, size * 0.7), 2.0, n=(14, 8)), '#dfe8ee')
            if not self.low:
                self.put('lens', hit)
        else:
            for strip in q.get('strips', []):
                p = polygon(strip, 0.004)
                on, floor = clip(floor, lambda x, y, z: p(self.wrapR(x, z), y))
                self.put('tail', Mesh(on.v + on.n * depth * 0.4, on.f, on.n), '#ff2a18')
            for white in q.get('white', []):
                p = polygon(white, 0.004)
                on, floor = clip(floor, lambda x, y, z: p(self.wrapR(x, z), y))
                self.put('gloss', Mesh(on.v + on.n * depth * 0.4, on.f, on.n), '#d9dcdc')
            self.put('gloss', floor, q.get('bucket', '#4a0806'))
            if not self.low:
                self.put('ruby', hit)

    def face(self):
        s = self.s
        self.at = {}
        for q in s.get('headlamps', []):
            self.lamps(q, -1)
        for q in s.get('mouths', []):
            self.mouth(q)
        self.plate(s.get('plateF', (0, s['sill'] + 0.26)), -1)
        if s.get('badge'):
            y = s['badge']
            p = self.hitz(0, y, -1)
            R = euler((np.arctan2(self.hitz(0, y + 0.04, -1) - self.hitz(0, y - 0.04, -1), 0.08), 0, 0))
            for a in (0,) if self.low else (0, 0.55):
                self.put('chrome', turned(ring_at(np.zeros(3), 0.05 - a * 0.035, 0.007, *((8, 3) if self.low else (20, 8))), R, (0, y, p - 0.01)), CHROME, half=False)

    def stern(self):
        s = self.s
        for q in s.get('taillamps', []):
            self.lamps(q, 1)
        for q in s.get('vents', []):
            self.mouth(q, 1)
        self.plate(s.get('plateR', (0, s['sill'] + 0.4)), 1)

    def hitz(self, x, y, end):
        """How far forward or back the skin is at this place."""
        z = np.linspace(0, end * (self.h + 0.1), 600)
        d = self.solid(np.full(600, x), np.full(600, y), z)
        k = np.where(d < 0)[0]
        return float(z[k[-1]]) if len(k) else end * self.h

    def plate(self, at, end):
        x, y = at
        if self.s.get('noPlate', 0) == end:
            return
        z = self.hitz(x, y, end)
        # leans with the panel it is screwed to
        lean = np.arctan2(self.hitz(x, y + 0.05, end) - self.hitz(x, y - 0.05, end), 0.1)
        # flush at its proudest edge
        z = max((self.hitz(x + dx, y + dy, end) * end - dy * lean * end) for dx in (0, 0.18) for dy in (-0.05, 0.05)) * end
        self.put('trim', box((x, y, z + end * 0.008), (0.37, 0.125, 0.014), (lean, 0, 0)), '#cfd2d3', half=False)
        self.put('trim', box((x, y, z + end * 0.013), (0.345, 0.1, 0.01), (lean, 0, 0)), '#17181a', half=False)
        self.plates.append([x, y, z + end * 0.0195, lean, end])

    # ----- lines, handles, plastic
    def seams(self):
        s = self.s
        flank = lambda c, n: (np.abs(n[:, 0]) > 0.4) & (c[:, 1] > s['sill'] + 0.02)
        for d in s.get('doors', []):
            p = polygon(d['pts'], d.get('r', 0.05))
            self.seam(lambda x, y, z: p(z, y), flank)
            hx, hy = d['handle']
            self.handle(hx, hy)
        for d in s.get('flaps', []):
            p = polygon(d, 0.03)
            self.seam(lambda x, y, z: p(z, y), flank, 0.0022)
        # bonnet and boot lid, drawn from above; tailgate from behind
        for q in s.get('lids', []):
            p = polygon(q, 0.05)
            self.seam(lambda x, y, z: p(x, z), lambda c, n: (n[:, 1] > 0.3) & (c[:, 1] > s['sill'] + 0.25) & (c[:, 1] < self.deck(c[:, 2]) + 0.09))
        for q in s.get('gates', []):
            p = polygon(q, 0.05)
            self.seam(lambda x, y, z: p(x, y), lambda c, n: (n[:, 2] > 0.35) & (c[:, 2] > 0.3))
        for q in s.get('gatesF', []):
            p = polygon(q, 0.03)
            self.seam(lambda x, y, z: p(x, y), lambda c, n: (n[:, 2] < -0.35) & (c[:, 2] < -0.3), 0.003)

    def hitx(self, y, z):
        x = np.linspace(0.2, self.w + 0.12, 500)
        d = self.solid(x, np.full(500, y), np.full(500, z))
        k = np.where(d < 0)[0]
        return float(x[k[-1]]) if len(k) else self.w

    def handle(self, z, y):
        x = self.hitx(y, z)
        if not self.low:
            self.put('trim', pod((x - 0.004, y - 0.002, z + 0.005), (0.02, 0.05, 0.1), 2.5, n=(10, 6)), '#0a0a0b')
        self.put('chrome' if self.s.get('bright') else 'paint', pod((x + 0.018, y + 0.004, z), (0.02, 0.026, 0.19), 3, n=(4, 2) if self.low else (8, 6)), CHROME if self.s.get('bright') else '#ffffff')

    def cladding(self):
        s = self.s
        c = s.get('clad')
        if c:
            for a, ra in zip(s['axles'], self.arch):
                fn = lambda x, y, z: np.where(y > s['r'], np.hypot(y - s['r'], z - a), np.abs(z - a)) - ra - c
                self.put('trim', self.puff(self.cut(fn, lambda q, n: (q[:, 0] > self.w * 0.5) & (np.abs(q[:, 2] - a) < ra * 2) & (n[:, 0] > 0.25)), 0.008), RUBBER)
        k = s.get('skirt', 0.07)
        if k:
            rise = lambda z: np.maximum(0, np.abs(z) - self.h + 0.75) * 0.1
            self.put('trim', self.cut(lambda x, y, z: y - s['sill'] - k - rise(z), lambda q, n: q[:, 1] < s['sill'] + k + 0.35), RUBBER)
        if s.get('belly'):  # darker lip across nose and tail
            y0 = s['belly']
            self.put('trim', self.cut(lambda x, y, z: y - y0, lambda q, n: (np.abs(q[:, 2]) > self.h - 0.45) & (q[:, 1] < y0 + 0.3)), RUBBER)

    def puff(self, m, d):
        return Mesh(m.v + m.n * d, m.f, m.n)

    def extras(self):
        s = self.s
        c0, c1 = (self.cab or s['open'])[:2]
        # door mirrors: a shell in body colour on a foot
        zm = s.get('mirrorAt', c0 + (c1 - c0) * 0.55)
        ym = float(self.deck(zm)) + 0.12
        xm = self.hitx(float(self.deck(zm)) - 0.01, zm) + 0.085
        big = s.get('mirrorSize', 1)
        self.put('paint', pod((xm, ym, zm), (0.2 * big, 0.135 * big, 0.12), 3.2, (0, 0.12, 0), n=(8, 4) if self.low else (18, 12)))
        self.put('trim', pod((xm - 0.09, ym - 0.075, zm + 0.01), (0.14, 0.035, 0.07), 3, (0, 0, 0.35), n=(8, 4)), SOOT)
        self.mirror = [xm, ym, zm + 0.057]
        if not self.low:
            self.put('chrome', box((xm, ym, zm + 0.0585), (0.155 * big, 0.095 * big, 0.004), (0, 0.12, 0)), '#aab4ba')
        for q in s.get('bars', []):  # roof rails, wings, bull bars, exhausts...
            self.fit(q)

    def fit(self, q):
        what = q['what']
        part, tone = q.get('part', 'trim'), q.get('tone', SOOT)
        if what == 'rail':
            z = np.linspace(q['z'][0], q['z'][1], 5 if self.low else 12)
            k = (z - z[0]) / (z[-1] - z[0])
            y = self.roof(z) + 0.035 - 0.05 * np.abs(2 * k - 1) ** 6 - self.s.get('camber', 0.06) * (q['x'] / self.w) ** 2
            self.put(part, tube(np.stack([np.full_like(z, q['x']), y, z], 1), 0.014, 5 if self.low else 8), tone)
        elif what == 'fin':
            z = q['z']
            y = float(self.roof(z))
            self.put('paint', pod((0, y + 0.03, z), (0.05, 0.09, 0.17), 2, (0.25, 0, 0), n=(8, 6)), half=False)
        elif what == 'pipe':
            m = tube([(q['x'], q['y'], q['z'] - 0.14), (q['x'], q['y'], q['z'])], q.get('r', 0.038), 8 if self.low else 18)
            self.put('chrome', m, CHROME)
            self.put('trim', pod((q['x'], q['y'], q['z']), (q.get('r', 0.038) * 1.7,) * 2 + (0.01,), 2, n=(12, 4)), '#050505')
        elif what == 'pod':
            self.put(part, pod(q['at'], q['size'], q.get('round', 4), q.get('turn', (0, 0, 0)), n=(8, 4) if self.low else (18, 12)), tone, half=q.get('half', True))
        elif what == 'box':
            self.put(part, box(q['at'], q['size'], q.get('turn', (0, 0, 0))), tone, half=q.get('half', True))
        elif what == 'tube':
            self.put(part, tube(q['path'], q['r'], 6 if self.low else 10), tone, half=q.get('half', True))

    def bed(self):
        """A pickup's load bed: the deck behind the cab, pressed down."""
        s = self.s
        x1, z0, z1, deep = s['bed']
        p = polygon([(-0.3, z0), (x1, z0), (x1, z1), (-0.3, z1)], 0.03)
        hit = self.cut(lambda x, y, z: p(x, z), lambda c, n: (n[:, 1] > 0.5) & (c[:, 1] > s['sill'] + 0.4) & (c[:, 1] < self.deck(c[:, 2]) + 0.1))
        floor, wall = sink(hit, 0, along=(0, -deep, 0))
        floor.v[:, 1] = float(self.deck((z0 + z1) / 2)) - deep
        self.put('trim', flat(floor), '#1d1f21')
        self.put('trim', wall, '#17181a')
        if not self.low:
            for x in np.arange(0.08, x1 - 0.05, 0.13):
                self.put('trim', box((x, float(self.deck((z0 + z1) / 2)) - deep + 0.008, (z0 + z1) / 2), (0.05, 0.014, z1 - z0 - 0.06)), '#26282b')

    def cockpit(self):
        """No roof: the deck is opened over the seats, and a screen stands in front."""
        s = self.s
        c0, c1, x1, z1, deep = s['open']
        w = self.w
        q = [(-0.4, c0 + 0.1), (x1 * 0.72, c0 + 0.12), (x1, c0 + 0.42), (x1, z1 - 0.12), (x1 * 0.86, z1), (-0.4, z1)]
        p = polygon(q, 0.06)
        hit = self.cut(lambda x, y, z: p(x, z), lambda c, n: (n[:, 1] > 0.3) & (c[:, 1] > s['sill'] + 0.35))
        fn = lambda x, y, z: p(x, z)
        lip = self.cut(lambda x, y, z: p(x, z) - 0.03, lambda c, n: (n[:, 1] > 0.3) & (np.abs(fn(*c.T)) < 0.1) & (c[:, 1] > s['sill'] + 0.35))
        self.put('trim', self.puff(lip, 0.004), '#1a1b1d')
        floor, wall = sink(hit, 0, along=(0, -deep, 0))
        floor.v[:, 1] = s['sill'] + 0.1
        self.put('trim', flat(floor), '#1c1b1b')
        self.put('trim', wall, s.get('hide', '#5a2f1c'))
        # the screen: a curved pane in a slim frame
        y0, y1 = float(self.deck(c0)) - 0.0, s['roofAt'][0]
        n, m = (6, 2) if self.low else (16, 6)
        half = lambda t: (w - 0.13) - 0.42 * (y1 - y0) * t * 0.9
        V = []
        for i in range(n + 1):
            for j in range(m + 1):
                u, t = i / n, j / m
                x = half(t) * u
                V.append((x, y0 + 0.012 + (y1 - y0) * t - 0.02 * u * u * t, c0 + (c1 - c0) * t + s.get('wrap', 0.2) * (x / w) ** 2 * 1.2))
        V = np.array(V)
        f = [t for i in range(n) for j in range(m) for a in [i * (m + 1) + j] for t in ([a, a + 1, a + m + 2], [a, a + m + 2, a + m + 1])]
        g = Mesh(V, f)
        N = np.zeros_like(V)
        for t, fnn in zip(g.f, g.face_normals()):
            N[t] += fnn
        N /= np.linalg.norm(N, axis=1, keepdims=True)
        if N[0, 2] > 0:
            g.f, N = g.f[:, ::-1], -N
        g.n = N
        self.put('gloss' if self.low else 'glass', g, '#0d1216' if self.low else '#ffffff')
        P = V.reshape(n + 1, m + 1, 3)
        self.put('trim', tube(np.concatenate([P[n, :], P[::-1, m]]) , 0.016, 6 if self.low else 10), '#101113')


def weld(m, e=1e-6):
    if not len(m.f):
        return m
    _, i, inv = np.unique(np.round(np.concatenate([m.v / 1e-5, m.n * 200], 1)).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    f = inv[m.f]
    ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])
    return Mesh(m.v[i], f[ok], m.n[i])


def turned(m, R, at):
    return Mesh(m.v @ R.T + np.array(at), m.f, m.n @ R.T)


def ring_at(at, r, t, n=20, k=8):
    """A small bright hoop facing along z."""
    V, N, f = [], [], []
    for i in range(n):
        a = 2 * np.pi * i / n
        for j in range(k):
            b = 2 * np.pi * j / k
            d = np.array([np.cos(a) * np.cos(b), np.sin(a) * np.cos(b), np.sin(b)])
            V.append(np.array([np.cos(a) * r, np.sin(a) * r, 0]) + d * t + at)
            N.append(d)
            p, q, u, v = i * k + j, i * k + (j + 1) % k, (i + 1) % n * k + (j + 1) % k, (i + 1) % n * k + j
            f += [[p, v, u], [p, u, q]]
    return Mesh(V, f, N)


# ---------------------------------------------------------------------------

def write(path, groups):
    """One GLB with a mesh for each part; colours are linear, in the vertices."""
    blob, views, acc, meshes, nodes = b'', [], [], [], []

    def push(a, kind, comp, target, **more):
        nonlocal blob
        blob += b'\0' * (-len(blob) % 4)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, 'target': target})
        blob += a.tobytes()
        acc.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a) if a.ndim > 1 else a.size, 'type': kind, **more})
        return len(acc) - 1
    for name, m, c in groups:
        v = m.v.astype('<f4')
        at = {'POSITION': push(v, 'VEC3', 5126, 34962, min=v.min(0).tolist(), max=v.max(0).tolist()), 'NORMAL': push(m.n.astype('<f4'), 'VEC3', 5126, 34962)}
        at['COLOR_0'] = push(np.concatenate([np.clip(np.round(c * 255), 0, 255), np.full((len(c), 1), 255)], 1).astype('u1'), 'VEC4', 5121, 34962, normalized=True)
        meshes.append({'name': name, 'primitives': [{'attributes': at, 'indices': push(m.f.astype('<u4').reshape(-1), 'SCALAR', 5125, 34963)}]})
        nodes.append({'mesh': len(meshes) - 1, 'name': name})
    blob += b'\0' * (-len(blob) % 4)
    j = json.dumps({'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)


def gather(parts, merge):
    out = {}
    for name, list_ in parts.items():
        out.setdefault(merge.get(name, name), []).extend(list_)
    res = []
    for name, list_ in out.items():
        m = join([a for a, _ in list_])
        c = np.concatenate([np.repeat(c[None], len(a.v), 0) for a, c in list_])
        # weld what is the same in place, light and colour
        key = np.round(np.concatenate([m.v * 1e4, m.n * 100, c * 255], 1)).astype(np.int64)
        _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        f = inv.ravel()[m.f]
        ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])
        res.append((name, Mesh(m.v[i], f[ok], m.n[i]), c[i]))
    return res


def make(job):
    name, out = job
    s = STYLES[name]
    hi, lo = Car(s), Car(s, True)
    for car in (hi, lo):
        car.plates = []
        car.build()
    r = lambda q: [round(float(v), 3) for v in q]
    wx = lambda z: hi.w - hi.plan(z) - s['tyre'] / 2 - s.get('inset', 0.012) + s.get('flare', 0.02) * 0.6
    track = r([wx(a) for a in s['axles']])
    edge = s.get('rimEdge', 0.7)
    for a, x in zip(s['axles'], track):
        for part, m, c in wheel(s['r'], s['tyre'], s['rim'], True, edge):
            lo.put(part, m.moved(np.array([x, s['r'], a])), c)
        c = RIMS[s['rim']].get('caliper')
        hi.put('trim', caliper(s['r'], s['tyre'], c).moved(np.array([x, s['r'], a])), c or '#3a3c3e')
    # one wheel, to be turned by the game; its name keeps it apart from the body
    for part, m, c in wheel(s['r'], s['tyre'], s['rim'], False, edge):
        hi.put('wheel-' + ('chrome' if part == 'chrome' else 'trim'), m, c, half=False)
    groups, light = gather(hi.parts, {}), gather(lo.parts, {'gloss': 'paint', 'chrome': 'trim'})
    write(os.path.join(out, f'car-{name}.glb'), groups)
    write(os.path.join(out, f'low-{name}.glb'), light)
    cab = s.get('cab') or s['open']
    print(name, 'full', sum(len(m.f) for _, m, _ in groups), 'light', sum(len(m.f) for _, m, _ in light), flush=True)
    return name, {
        'length': s['L'], 'width': s['W'], 'height': s['H'], 'r': s['r'], 'tyre': s['tyre'],
        'axles': s['axles'], 'track': track, 'head': r(hi.at['head']), 'tail': r(hi.at['tail']), 'mirror': r(hi.mirror),
        'plates': [r(p) for p in hi.plates], 'belt': r([hi.deck(cab[0])])[0], 'cab': list(cab[:4]) if s.get('cab') else [cab[0], cab[1], cab[3], cab[3]], 'top': s['roofAt'][0],
        **({'open': True} if s.get('open') else {}), 'rows': s.get('rows', 2),
    }


def main():
    out, names = sys.argv[1], sys.argv[2:] or list(STYLES)
    os.makedirs(out, exist_ok=True)
    book = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/drive/shapes.json')
    shapes = json.load(open(book)) if os.path.exists(book) else {}
    with Pool() as pool:
        shapes.update(pool.map(make, [(n, out) for n in names], chunksize=1))
    json.dump({k: shapes[k] for k in STYLES if k in shapes}, open(book, 'w'), indent=1)


if __name__ == '__main__':
    main()
