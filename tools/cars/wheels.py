"""Wheels: a tyre with a real shoulder and sidewall, and a cast rim with windows
between its spokes over a brake disc. They lie across x, the outside towards +x."""
import numpy as np
from shape import Mesh, join

TYRE, WALL = '#17181a', '#1f2022'
SILVER, DARK, DISC = '#b9bec2', '#26282b', '#6d7074'


def lathe(profile, n):
    """Spins (radius, x) round the axle; the outline runs so that its left is outside."""
    p = np.array(profile, float)
    a = np.linspace(0, 2 * np.pi, n + 1)
    V = np.stack([np.repeat(p[:, 1][None], n + 1, 0), p[:, 0] * np.cos(a)[:, None], p[:, 0] * np.sin(a)[:, None]], -1)
    d = np.gradient(p, axis=0)
    nr, nx = -d[:, 1], d[:, 0]
    N = np.stack([np.repeat(nx[None], n + 1, 0), nr * np.cos(a)[:, None], nr * np.sin(a)[:, None]], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9
    m = len(p)
    f = [t for i in range(n) for j in range(m - 1) for k in [i * m + j] for t in ([k, k + 1, k + m + 1], [k, k + m + 1, k + m])]
    M = Mesh(V.reshape(-1, 3), f, N.reshape(-1, 3))
    fn = M.face_normals()
    bad = np.sum(fn * M.n[M.f].mean(1), 1) < 0
    M.f[bad] = M.f[bad][:, ::-1]
    return M


def spokes(r, n, shape, face, thick, fine):
    """Each spoke is a bar with bevelled edges, drawn by (radius share, half width share) and dished by `face`."""
    out = []
    m = 6 if fine else 2
    ks = np.linspace(0, 1, 7 if fine else 2)
    prof = np.array(shape, float)
    for i in range(n):
        V = []
        for k in ks:
            rr = np.interp(k, [0, 1], [prof[0, 0], prof[-1, 0]])
            w = np.interp(rr, prof[:, 0], prof[:, 1]) * r
            lean = np.interp(rr, prof[:, 0], prof[:, 2]) if prof.shape[1] > 2 else 0
            x = face(rr)
            for sx, sw in ((-thick, -1), (-0.004, -1), (0, -0.72), (0, 0.72), (-0.004, 1), (-thick, 1)) if fine else ((0, -0.9), (0, 0.9)):
                V.append((x + sx, rr * r, lean * r + sw * w))
        V = np.array(V)
        a = 2 * np.pi * i / n
        R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
        f = [t for j in range(len(ks) - 1) for q in range(m - 1) for b in [j * m + q] for t in ([b, b + m, b + m + 1], [b, b + m + 1, b + 1])]
        M = Mesh(V @ R.T, f)
        if np.sum(M.face_normals()[:, 0]) < 0:
            M.f = M.f[:, ::-1]
        v = M.v[M.f].reshape(-1, 3)
        nn = np.repeat(M.face_normals(), 3, 0)
        out.append(Mesh(v, np.arange(len(v)).reshape(-1, 3), nn))
    return join(out)


# spokes: count, [(radius share of the tyre, half width share, sideways lean)], tone
RIMS = {
    'five': dict(sets=[(5, [(0.12, 0.075), (0.45, 0.05), (0.68, 0.075)])], dish=0.02),
    'ten': dict(sets=[(5, [(0.12, 0.028, 0.05), (0.4, 0.024, 0.07), (0.68, 0.032, 0.11)]), (5, [(0.12, 0.028, -0.05), (0.4, 0.024, -0.07), (0.68, 0.032, -0.11)])], dish=0.025),
    'turbine': dict(sets=[(9, [(0.12, 0.03, 0.0), (0.4, 0.028, 0.03), (0.68, 0.04, 0.1)])], dish=0.018),
    'mesh': dict(sets=[(12, [(0.12, 0.02), (0.68, 0.022)])], dish=0.03),
    'steel': dict(sets=[(8, [(0.3, 0.07), (0.6, 0.09)])], dish=-0.02, tone='#8b8f92', cap=0.24),
    'six': dict(sets=[(6, [(0.12, 0.065), (0.4, 0.055), (0.62, 0.085)])], dish=0.0, tone='#3a3d40'),
    'black': dict(sets=[(5, [(0.12, 0.03, 0.05), (0.4, 0.026, 0.07), (0.7, 0.03, 0.12)]), (5, [(0.12, 0.03, -0.05), (0.4, 0.026, -0.07), (0.7, 0.03, -0.12)])], dish=0.03, tone='#1d1e20', caliper='#c22a1c'),
    'sport': dict(sets=[(7, [(0.12, 0.034, 0.0), (0.4, 0.03, 0.0), (0.7, 0.045, 0.0)])], dish=0.035, caliper='#d8a21c'),
    'classic': dict(sets=[(5, [(0.12, 0.09), (0.35, 0.085), (0.6, 0.1)])], dish=0.0, chrome=True),
}


def wheel(r, w, kind, low, edge=0.70):
    """[(part, mesh, colour)] for one wheel."""
    k = RIMS[kind]
    n = 14 if low else 40
    h = w / 2
    lip = edge * r
    tone = k.get('tone', SILVER)
    metal = 'chrome' if k.get('chrome') or not k.get('tone') else 'gloss'
    if low:
        tyre = [(lip, h * 0.9), (r * 0.94, h), (r, h * 0.7), (r, -h * 0.7), (r * 0.94, -h)]
    else:
        g = 0.006
        tyre = [(lip, h * 0.88), (lip + 0.012, h * 0.98), (r * 0.86, h * 1.02), (r * 0.94, h * 0.97), (r * 0.985, h * 0.86), (r, h * 0.7)]
        for x in (0.42, 0, -0.42):  # grooves round the tread
            tyre += [(r, h * (x + 0.06)), (r - g, h * (x + 0.05)), (r - g, h * (x - 0.05)), (r, h * (x - 0.06))]
        tyre += [(r, -h * 0.7), (r * 0.985, -h * 0.86), (r * 0.94, -h * 0.97), (r * 0.8, -h), (lip, -h * 0.9)]
    out = [('trim', lathe(tyre, n), TYRE)]
    d = k['dish']
    face = lambda q: h * 0.86 - d * (1 - ((q - 0.1) / 0.6) ** 2) - (0.015 if d >= 0 else 0.03)
    if low:
        out.append(('trim', lathe([(0.0, h * 0.1), (lip, h * 0.1), (lip, h * 0.9)], n), '#0d0e0f'))
        out.append(('trim', lathe([(lip - 0.02, h * 0.8), (lip - 0.004, h * 0.93), (lip + 0.006, h * 0.9)], n), tone))
    else:
        # barrel, lip, disc and caliper
        out.append(('trim', lathe([(lip - 0.03, -h * 0.8), (lip - 0.03, h * 0.5), (lip - 0.012, h * 0.8)], n), '#55595c' if tone == SILVER else '#1a1b1d'))
        out.append(('trim', lathe([(0.0, -h * 0.55), (lip, -h * 0.55)], n), '#0a0a0b'))
        out.append((metal, lathe([(lip - 0.03, h * 0.5), (lip - 0.016, h * 0.86), (lip - 0.006, h * 0.95), (lip + 0.006, h * 0.94), (lip + 0.008, h * 0.86)], n), tone))
        out.append(('trim', lathe([(0.04, h * 0.05), (r * 0.5, h * 0.05), (r * 0.5, h * -0.1)], n), DISC))
    for count, shape in k['sets']:
        out.append((metal if not low else 'trim', spokes(r, count, shape, face, 0.012 if low else 0.028, not low), tone))
    c = k.get('cap', 0.15)
    out.append((metal if not low else 'trim', lathe([(0.0, face(0.12) + 0.012), (c * r * 0.6, face(0.12) + 0.011), (c * r, face(0.12) - 0.002), (c * r, face(0.12) - 0.03)], 10 if low else 24), tone))
    if not low:
        out.append(('trim', lathe([(0.0, face(0.12) + 0.016), (c * r * 0.5, face(0.12) + 0.015), (c * r * 0.55, face(0.12) + 0.011)], 18), '#0d0e10'))
    return out


def caliper(r, w, colour):
    """Stays still behind the spokes while the wheel turns."""
    from shape import pod
    return pod((w * 0.06, r * 0.1, r * 0.44), (0.07, r * 0.42, r * 0.17), 4, n=(12, 8))
