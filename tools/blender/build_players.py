"""
Builds the people: the three players (public/models/player-*.glb), everybody
they meet (folk-*.glb), and the still figures of the crowds (crowd-*.glb). Headless:

  pip install bpy numpy pillow scikit-image
  python tools/blender/build_players.py built [--only boy,man] [--crowd]
  node tools/blender/pack.mjs built public/models

The villagers' cloth is stored without a colour of its own, and the game dyes it;
each of them brings more than one head of hair, whiskers, glasses and a hat, of
which the game shows some (src/thazin/faces.ts).

Sturdy little farmers with big heads, big eyes and round noses, in shirts and
trousers. Each is made of soft solids (signed distances, as in
build_animals.py), cut into triangles and hung on a small skeleton whose bones
carry the names the game drives (src/thazin/avatar.ts). Cloth has a real weave:
woven maps laid round the body and the limbs, folds where the cloth gathers,
and stitches along the seams.

Model space: y up, facing +z, metres; the left hand is at +x.
"""
import math
import os
import sys

import bpy  # noqa: I001
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import textures as T  # noqa: E402
from build_animals import A, ball, carve, chain, curve, ease, melt, mesh, mix, normals, rod, rot, wobble  # noqa: E402

both = lambda p: np.concatenate([np.abs(p[..., :1]), p[..., 1:]], axis=-1)  # noqa: E731


def meet(*ds, k=0.005):
    """What is inside them all, with the edges rounded off."""
    d = ds[0]
    for e in ds[1:]:
        d = -melt(-d, -np.broadcast_to(e, d.shape), k)
    return d


# ---------------------------------------------------------------------------
# The skeleton

LEAN = 0.4  # how far the arms stand off while the model is at rest
SHOULDER = A([0.158, 0.962, -0.005])
ALONG = A([math.sin(LEAN), -math.cos(LEAN), 0.0])
ELBOW, WRIST = SHOULDER + ALONG * 0.185, SHOULDER + ALONG * 0.35
HIP, KNEE, ANKLE = A([0.088, 0.575, 0.0]), A([0.095, 0.33, 0.012]), A([0.1, 0.1, 0.0])
EYE = A([0.083, 1.352, 0.158])

BONES = {  # name: (parent, head, tail)
    'root': (None, (0, 0.6, 0), (0, 0.66, 0)),
    'spine05': ('root', (0, 0.66, 0), (0, 0.72, 0)), 'spine04': ('spine05', (0, 0.72, 0), (0, 0.79, 0)),
    'spine03': ('spine04', (0, 0.79, 0), (0, 0.87, 0)), 'spine02': ('spine03', (0, 0.87, 0), (0, 1.04, 0)),
    'head': ('spine02', (0, 1.07, -0.01), (0, 1.55, 0)), 'jaw': ('head', (0, 1.27, 0.02), (0, 1.16, 0.15)), 'nose': ('head', (0, 1.285, 0.17), (0, 1.285, 0.26)),
}
for _s, _x in (('L', 1), ('R', -1)):
    _m = A([_x, 1, 1])
    BONES |= {
        f'eye.{_s}': ('head', EYE * _m, EYE * _m + A([0, 0, 0.06])), f'orbicularis03.{_s}': ('head', EYE * _m, EYE * _m + A([0, 0.02, 0.06])),
        f'oculi01.{_s}': ('head', A([0.08, 1.33, 0.02]) * _m, A([0.08, 1.44, 0.17]) * _m),
        f'upperarm01.{_s}': ('spine02', SHOULDER * _m, ELBOW * _m), f'lowerarm01.{_s}': (f'upperarm01.{_s}', ELBOW * _m, WRIST * _m),
        f'wrist.{_s}': (f'lowerarm01.{_s}', WRIST * _m, (WRIST + ALONG * 0.1) * _m),
        f'upperleg01.{_s}': ('root', HIP * _m, KNEE * _m), f'lowerleg01.{_s}': (f'upperleg01.{_s}', KNEE * _m, ANKLE * _m),
        f'foot.{_s}': (f'lowerleg01.{_s}', ANKLE * _m, A([0.11, 0.03, 0.12]) * _m),
    }


def share(v, a, b, width):
    """0 before the joint and 1 after it, for points along the way from a to b measured at a."""
    d = (b - a) / np.linalg.norm(b - a)
    return ease((v - a) @ d, -width, width)


def spine(v):
    """Weights up the back."""
    y = v[:, 1]
    at = [0.655, 0.72, 0.79, 0.87]
    k = [ease(y, a - 0.035, a + 0.035) for a in at]
    names = ['root', 'spine05', 'spine04', 'spine03', 'spine02']
    return {n: (k[i - 1] if i else 1) * (1 - k[i] if i < 4 else 1) for i, n in enumerate(names)}


def sides(v, fn):
    """fn gives weights for the left side (x mirrored to plus); the names are finished with .L or .R."""
    out = {}
    w = fn(both(v))
    for s, on in (('L', v[:, 0] >= 0), ('R', v[:, 0] < 0)):
        for n, k in w.items():
            out[f'{n}.{s}'] = k * on
    return out


def arm(q):
    e, w = share(q, ELBOW, WRIST, 0.045), share(q, WRIST, WRIST + ALONG, 0.022)
    return {'upperarm01': 1 - e, 'lowerarm01': e * (1 - w), 'wrist': e * w}


def leg(q):
    k, f = share(q, KNEE, ANKLE, 0.055), share(q, ANKLE + A([0, 0.02, 0]), ANKLE - A([0, 1.0, 0]), 0.035)
    return {'upperleg01': 1 - k, 'lowerleg01': k * (1 - f), 'foot': k * f}


def both_of(a, b, k):
    return {n: a.get(n, 0) * (1 - k) + b.get(n, 0) * k for n in {*a, *b}}


def on_trousers(v):
    low = ease(-v[:, 1], -0.64, -0.5)
    # between the legs both pull
    cross = ease(v[:, 0], -0.03, 0.03)
    w = sides(v, leg)
    mid = ease(v[:, 1], 0.44, 0.52)
    one = {n: k for n, k in leg(both(v)).items()}
    for n, k in one.items():
        w[f'{n}.L'] = w[f'{n}.L'] * (1 - mid) + k * cross * mid
        w[f'{n}.R'] = w[f'{n}.R'] * (1 - mid) + k * (1 - cross) * mid
    return both_of(spine(v), w, low)


def on(bone):
    return lambda v: {bone: np.ones(len(v))}


def on_side(bone):
    return lambda v: sides(v, lambda q: {bone: np.ones(len(q))})


HAT_AT, HAT_TILT = A([0, 1.5, -0.03]), -0.2

# ---------------------------------------------------------------------------
# Cloth, leather and straw

def twill(size, seed):
    """Denim: a diagonal of blue threads over white, with slubs and a little wear."""
    i = np.arange(size)
    rng = np.random.default_rng(seed)
    slub = np.repeat(rng.normal(0, 1, size // 2), 2)[None, :] * 0.5 + np.repeat(rng.normal(0, 1, size // 4), 4)[None, :] * 0.5
    line = ((i[None, :] + i[:, None]) % 8) / 8
    ridge = np.sin(line * math.pi)
    k = 0.66 + 0.34 * ridge + slub * 0.06 + (T.noise(size, 7, seed) - 0.5) * 0.14
    white = np.clip(0.34 - ridge, 0, 1)[..., None] * 0.8
    return k[..., None] * (1 - white) + A([1.5, 1.4, 1.25]) * white, T.normal_from_height(ridge * 0.9 + slub * 0.14, 0.9)


def gingham(size, seed, squares=6):
    t = (np.arange(size) / size * squares) % 1 < 0.5
    k = np.where(t[None, :] & t[:, None], 0.0, np.where(t[None, :] | t[:, None], 0.5, 1.0))
    h, tone = T.threads(size, seed)
    return k, tone, T.normal_from_height(h, 0.8)


def plaid(size, seed):
    x = np.arange(size) / size
    bar = lambda c, w: np.clip((w - np.abs((x - c + 0.5) % 1 - 0.5)) * size / 3, 0, 1)
    k = 0.62 * (bar(0.25, 0.13) + bar(0.75, 0.13))
    thin = bar(0.5, 0.012) + bar(0.0, 0.012)
    h, tone = T.threads(size, seed)
    return np.maximum(k[None, :], k[:, None]) * 0.55 + (k[None, :] + k[:, None]) * 0.25, np.maximum(thin[None, :], thin[:, None]), tone, T.normal_from_height(h, 0.8)


def woven(kind, colour, other=(0.86, 0.82, 0.74), size=512):
    """(colour map in linear light, normal map) for a cloth."""
    c, o = A(colour), A(other)
    if kind == 'denim':
        k, n = twill(size, 3)
        return c * k, n
    if kind == 'gingham':
        k, tone, n = gingham(size, 5)
        k = k[..., None]
        return (c * (1 - k) + o * k) * tone[..., None], n
    if kind == 'plaid':
        k, thin, tone, n = plaid(size, 6)
        out = c * (1 - k[..., None]) + o * k[..., None]
        out = out * (1 - thin[..., None] * 0.7) + A([0.95, 0.8, 0.4]) * thin[..., None] * 0.7
        return out * tone[..., None], n
    if kind == 'dots':
        y, x = np.mgrid[0:size, 0:size] / size * 4
        r = np.minimum(np.hypot(x % 1 - 0.5, y % 1 - 0.5), np.hypot((x + 0.5) % 1 - 0.5, (y + 0.5) % 1 - 0.5))
        k = np.clip((0.15 - r) * size / 8, 0, 1)[..., None]
        h, tone = T.threads(size, 8)
        return (c * (1 - k) + o * k) * tone[..., None], T.normal_from_height(h, 0.6)
    h, tone = T.threads(size, 9)
    return c * tone[..., None], T.normal_from_height(h, 0.8)


def material(name, rough, cloth=None, strength=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Col'
    if cloth is None:
        nt.links.new(col.outputs['Color'], b.inputs['Base Color'])
        return m

    def picture(suffix, px):
        h, w = px.shape[:2]
        img = bpy.data.images.new(name + suffix, w, h)
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[..., :3] = px[::-1]
        img.pixels.foreach_set(rgba.ravel())
        img.pack()
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        return t
    t = picture('', T.to_srgb(cloth[0]))
    up = nt.nodes.new('ShaderNodeMix')
    up.data_type, up.blend_type = 'RGBA', 'MULTIPLY'
    up.inputs['Factor'].default_value = 1
    nt.links.new(t.outputs['Color'], up.inputs[6])
    nt.links.new(col.outputs['Color'], up.inputs[7])
    nt.links.new(up.outputs[2], b.inputs['Base Color'])
    n = picture('Normal', cloth[1])
    n.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = strength
    nt.links.new(n.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m


# ---------------------------------------------------------------------------

def shut(f, v, n, reach=0.07, steps=4):
    """Soft shadow where things come close."""
    a = np.zeros(len(v))
    for i in range(1, steps + 1):
        h = reach * i / steps
        a += np.clip(h - f(v + n * h), 0, None) / h / steps
    return np.clip(1 - a * 0.95, 0.3, 1)


class Player:
    def __init__(self, look, rough=False):
        self.rough = rough  # a figure for the crowds: few triangles
        self.look = look
        self.objects = []
        self.solids = []
        arm_ = bpy.data.armatures.new('Rig')
        self.rig = bpy.data.objects.new('Rig', arm_)
        bpy.context.scene.collection.objects.link(self.rig)
        bpy.context.view_layer.objects.active = self.rig
        bpy.ops.object.mode_set(mode='EDIT')
        b3 = lambda p: Vector((p[0], -p[2], p[1]))
        for n, (parent, a, b) in BONES.items():
            e = arm_.edit_bones.new(n)
            e.head, e.tail = b3(a), b3(b)
            if parent:
                e.parent = arm_.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')

    def near(self, p):
        """Distance to whatever is there: for the soft shadows."""
        return np.min([f(p) for f in self.solids], axis=0)

    def put(self, name, v, t, col, mat, weights, uv=None, keep=1.0, ao=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x, -z, y) for x, y, z in v], [], [[int(i) for i in f] for f in t])
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        if keep < 1:
            o.modifiers.new('d', 'DECIMATE').ratio = keep
            bpy.ops.object.modifier_apply(modifier='d')
            me = o.data
            v = np.empty(len(me.vertices) * 3)
            me.vertices.foreach_get('co', v)
            v = v.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]
        nb = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('normal', nb)
        n = nb.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]
        c = np.ones((len(v), 4), dtype=np.float32)
        base = col(v, n) if callable(col) else np.broadcast_to(A(col, dtype=float), v.shape)
        if ao is not False:
            base = base * shut(self.near, v + n * 0.004, n)[:, None] ** A([0.85, 1.05, 1.12])
        c[:, :3] = np.clip(base, 0, 1)
        me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
        if uv is not None:
            layer = me.uv_layers.new(name='UVMap').data
            for p in me.polygons:
                ids = list(p.vertices)
                layer.foreach_get  # noqa: B018
                for li, q in zip(p.loop_indices, uv(v[ids], v[ids].mean(axis=0))):
                    layer[li].uv = q
        me.shade_smooth()
        me.materials.clear()
        me.materials.append(mat)
        w = weights(v)
        total = sum(w.values())
        for b, k in w.items():
            k = np.broadcast_to(k, len(v)) / np.maximum(total, 1e-6)
            g = o.vertex_groups.new(name=b)
            for i in np.nonzero(k > 0.01)[0]:
                g.add([int(i)], float(k[i]), 'REPLACE')
        o.parent = self.rig
        o.modifiers.new('Armature', 'ARMATURE').object = self.rig
        o.select_set(False)
        self.objects.append(o)
        return o

    def add(self, name, f, low, high, step, col, mat, weights, keep=0.4, uv=None, ao=None):
        if self.rough:
            step, keep = step * 1.55, keep * 0.42
        v, t = mesh(f, low, high, step)
        n = normals(f, v, 0.002)
        v = v - n * f(v)[:, None]
        return self.put(name, v, t[:, ::-1], col, mat, weights, uv, keep, ao)

    def join(self, first, *rest):
        """Makes one mesh of several, so that the game draws them in one go."""
        a = next(o for o in self.objects if o.name == first)
        more = [o for o in self.objects if o is not a and o.name.startswith(rest)]
        bpy.ops.object.select_all(action='DESELECT')
        for o in (a, *more):
            o.select_set(True)
        bpy.context.view_layer.objects.active = a
        self.objects = [o for o in self.objects if o not in more]
        bpy.ops.object.join()
        me = a.data
        me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), dtype=np.int32))
        while len(me.materials) > 1:
            me.materials.pop(index=len(me.materials) - 1)
        a.select_set(False)

    def line(self, name, pts, r, col, rough, weights, seg=6, flat=1.0, ao=None):
        """A tube along points, thick as r (one number or one a point)."""
        pts = A(pts, dtype=float)
        r = np.broadcast_to(r, len(pts))
        rows = []
        for i, c in enumerate(pts):
            d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
            d = d / max(np.linalg.norm(d), 1e-9)
            a = np.cross(d, (0.13, 0.31, 0.9))
            a /= np.linalg.norm(a)
            b = np.cross(d, a)
            rows.append([c + (a * math.cos(t) + b * math.sin(t) * flat) * r[i] for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
        v = np.concatenate(rows)
        t = [[i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k] for i in range(len(pts) - 1) for k in range(seg)]
        return self.put(name, v, t, col, material(name, rough), weights, ao=ao)

    def stitches(self, name, lines, f, weights, col=(0.78, 0.45, 0.12), lift=0.0012, long=0.0095, gap=0.0055):
        """Dashes of thread along lines, lying on the cloth f."""
        v, t = [], []
        for pts in lines:
            pts = A(pts, dtype=float)
            for _ in range(8):
                pts = pts - normals(f, pts, 0.002) * f(pts)[:, None]
            at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
            s = 0.0
            while s + long < at[-1]:
                ends = A([[np.interp(x, at, pts[:, k]) for k in range(3)] for x in (s, s + long / 2, s + long)])
                n = normals(f, ends, 0.002)
                d = ends[2] - ends[0]
                side = np.cross(n, d / np.linalg.norm(d)) * 0.0019
                base = len(v)
                mid = ends + n * A([0.0003, lift, 0.0003])[:, None]
                for a, b in ((mid - side, 0), (mid, 1), (mid + side, 0)):
                    v += list(a + n * 0.0011 * b)
                for r in range(2):
                    for c in range(2):
                        t.append([base + r * 3 + c, base + r * 3 + c + 1, base + r * 3 + c + 4, base + r * 3 + c + 3])
                s += long + gap
        t = [f_[::-1] for f_ in t]
        return self.put(name, A(v), t, col, material(name, 0.7), weights, ao=False)


def round_uv(tile, sleeve=None):
    """Lays cloth round the body and the limbs: u the way round in metres, v the way down."""
    def uv(v, mid):
        q = both(v)
        m = both(mid[None])[0]
        s = 1 if mid[0] >= 0 else -1
        if sleeve and sleeve(mid[None])[0] > 0.55:  # a sleeve
            side = np.cross(A([0, 0, 1.0]), ALONG)
            d = q - SHOULDER
            x, z, y, r = d @ side, d[:, 2], -(d @ ALONG), 0.07
            a0 = math.atan2((m - SHOULDER) @ side, m[2])
        elif m[1] < 0.5:  # a leg
            x, z, y, r = q[:, 0] - 0.095, q[:, 2], q[:, 1], 0.085
            a0 = math.atan2(m[0] - 0.095, m[2])
        else:
            x, z, y, r = v[:, 0], v[:, 2], v[:, 1], 0.15
            a0 = math.atan2(mid[0], mid[2])
            s = 1
        a = np.arctan2(x, z)
        a = a0 + (a - a0 + math.pi) % (2 * math.pi) - math.pi
        return np.stack([a * s * r / tile, y / tile], axis=1)
    return uv


def flat_uv(tile, k=(0, 1)):
    return lambda v, mid: v[:, list(k)] / tile


def folds(p, where, strength, f=75.0, slant=0.5):
    """Cloth that gathers: a few soft ridges round a limb near the height `where` (centre, reach)."""
    q = both(p)
    k = np.exp(-((p[..., 1] - where[0]) / where[1]) ** 2)
    a = np.arctan2(q[..., 0] - 0.095, p[..., 2])
    return strength * k * np.sin(p[..., 1] * f + np.sin(a * 2 + p[..., 0] * 9) * 1.6 + a * slant)


def build(who, L, rough=False):
    P = Player(L, rough)
    folk = L.get('folk', False)
    big = 256 if rough else 512
    girl, stout = L.get('girl', False), L.get('stout', 0.0)
    SK = A([0.5, 0.5, 0.5])  # the game multiplies in the complexion
    skin = material('Body', 0.5)
    eye_r = 0.072 if girl else 0.067

    # ----- the head
    def skull(p):
        q = both(p)
        d = ball(p, (0, 1.365, -0.012), (0.222, 0.235, 0.212))
        return melt(d, ball(q, (0.085, 1.245, 0.062), (0.128, 0.115, 0.12)), 0.1)

    def head(p):
        q = both(p)
        d = skull(p)
        d = melt(d, ball(p, (0, 1.168, 0.085), (0.088 if girl else 0.108 + 0.02 * stout, 0.066, 0.085)), 0.07)
        d = melt(d, rod(p, (0, 1.0, -0.012), (0, 1.16, 0.0), 0.07 if girl else 0.08, 0.08), 0.05)
        # brow ridge, nose, its wings
        d = melt(d, ball(q, (0.075, 1.435, 0.135), (0.075, 0.03, 0.05)), 0.04)
        r = L['nose']
        d = melt(d, rod(p, (0, 1.335, 0.19), (0, 1.285, 0.225), 0.02, 0.028), 0.035)
        d = melt(d, ball(p, (0, 1.272, 0.235), (r, r * 0.9, r)), 0.016)
        d = melt(d, ball(q, (r * 0.8, 1.262, 0.218), (r * 0.5, r * 0.46, r * 0.6)), 0.012)
        # ears
        turn = rot('y', 0.55) @ rot('z', -0.12)
        e = ball(q, (0.236, 1.315, -0.012), (0.056, 0.074, 0.026), turn)
        e = carve(e, ball(q, (0.243, 1.317, 0.012), (0.034, 0.048, 0.018), turn), 0.02)
        d = melt(d, e, 0.022)
        d = carve(d, np.linalg.norm(q - EYE, axis=-1) - eye_r * 0.985, 0.012)
        return d

    w = L.get('smile', 0.085)
    lift = 0.03
    mouth = lambda x: 1.196 + lift * (np.abs(x) / w) ** 2.0  # noqa: E731

    def slit(p):
        """The mouth: a smile cut into the face."""
        x = p[..., 0]
        open_ = L.get('open', 0.016) * np.clip(1 - (np.abs(x) / w) ** 2, 0, 1) ** 0.7
        d = np.abs(p[..., 1] - mouth(x) + open_ * 0.6) - open_
        d = np.maximum(d, np.abs(x) - w)
        return np.maximum(d, 0.085 - p[..., 2])

    def face(p):
        d = head(p)
        # a lower lip, and cheeks pushed up by the smile
        d = melt(d, ball(p, (0, 1.172, 0.158), (0.042, 0.014, 0.022)), 0.02)
        q = both(p)
        d = melt(d, ball(q, (w + 0.02, 1.243, 0.135), (0.036, 0.034, 0.03)), 0.03)
        return carve(d, slit(p), 0.005)

    def skin_tone(v, n):
        q = both(v)
        c = np.broadcast_to(SK, v.shape) * (1 + 0.035 * wobble(v, 24))[:, None]
        blush = lambda at, r, k: np.exp(-(np.linalg.norm((q - A(at)) / A(r), axis=-1)) ** 2) * k  # noqa: E731
        red = c * A([1.14, 0.66, 0.6])
        for at, r, k in (((0.125, 1.255, 0.15), (0.06, 0.042, 0.09), 0.75), ((0, 1.265, 0.275), (0.055, 0.045, 0.04), 0.6), ((0.25, 1.315, 0.0), (0.045, 0.09, 0.05), 0.6),
                         ((0, 1.18, 0.18), (0.06, 0.018, 0.04), 0.45)):
            a = blush(at, r, k)[:, None]
            c = c * (1 - a) + red * a
        # knuckles and fingertips
        tip = ease((q - WRIST) @ ALONG, 0.07, 0.12)[:, None] * (v[:, 1:2] < 1)
        c = c * (1 - tip * 0.5) + red * tip * 0.5
        inside = ease(-slit(v), -0.002, 0.003) * (v[:, 1] > 1.1) * (v[:, 2] < head_front(v[:, 0]) - 0.006)
        c = mix(c, A([0.09, 0.012, 0.012]), inside)
        if L.get('freckles'):
            rng = np.random.default_rng(2)
            for _ in range(16):
                at = A([rng.uniform(0.045, 0.15), rng.uniform(1.25, 1.3), 0.2])
                c = mix(c, c * A([0.62, 0.5, 0.42]), np.clip((0.0045 - np.hypot(v[:, 0] - at[0] * rng.choice([-1, 1]), v[:, 1] - at[1])) / 0.003, 0, 1) * (v[:, 2] > 0.05) * 0.8)
        return c

    def beard(p):
        q = both(p)
        x, y = q[..., 0], p[..., 1]
        a = np.sin(x * 190 + np.sin(y * 60) * 1.5) * 0.0022
        over = meet(head(p) - 0.02, y - 1.168 - (x / 0.2) ** 2 * 0.15, 0.0 - p[..., 2], k=0.02)
        over = melt(over, ball(p, (0, 1.115, 0.125), (0.088, 0.085, 0.066)), 0.05)
        over = melt(over, ball(p, (0, 1.05, 0.13), (0.045, 0.06, 0.035)), 0.04)
        return carve(over, ball(p, (0, 1.19, 0.2), (w * 1.05, 0.03, 0.09)), 0.015) + a

    zs = np.linspace(0.05, 0.3, 200)

    def front(f, x, y):
        """Where the surface of f is, looking from the front."""
        p = np.stack(np.broadcast_arrays(np.asarray(x)[..., None], np.asarray(y)[..., None], zs), axis=-1)
        s = f(p) < 0
        return zs[s.shape[-1] - 1 - np.argmax(s[..., ::-1], axis=-1)]
    grid = np.linspace(-0.12, 0.12, 49)
    edge = front(head, grid, mouth(grid))
    head_front = lambda x: np.interp(x, grid, edge)  # noqa: E731

    # ----- arms and hands
    side = np.cross(A([0, 0, 1.0]), ALONG)  # away from the body

    def hand(q):
        at = lambda a, b, c: WRIST + ALONG * a + A([0, 0, 1.0]) * b + side * c  # noqa: E731
        frame = np.stack([side, -ALONG, A([0, 0, 1.0])], axis=1)
        d = ball(q, at(0.046, 0.0, 0), (0.027, 0.05, 0.045), frame)
        for k, (b, long) in enumerate(((0.032, 0.05), (0.011, 0.058), (-0.011, 0.054), (-0.031, 0.042))):
            a, m, e = at(0.072, b * 0.9, 0.002), at(0.072 + long * 0.55, b * 1.12, -0.004), at(0.072 + long, b * 1.15, -0.02)
            d = melt(d, chain(q, [a, m, e], [0.0165, 0.0158, 0.0138]), 0.009)
        return melt(d, chain(q, [at(0.02, 0.032, -0.006), at(0.05, 0.061, -0.014), at(0.08, 0.066, -0.022)], [0.021, 0.0175, 0.0145]), 0.014)

    def arms(p):
        q = both(p)
        d = rod(q, SHOULDER + ALONG * 0.13, SHOULDER + ALONG * 0.24, 0.046, 0.046 if not girl else 0.04)
        d = np.minimum(d, rod(q, SHOULDER + ALONG * 0.22, WRIST + ALONG * 0.01, 0.046 if not girl else 0.04, 0.033 if not girl else 0.029))
        return melt(d, hand(q), 0.025)

    # ----- the shirt
    def trunk(p):
        q = both(p)
        slim = 0.9 if girl else 1.0
        d = ball(p, (0, 0.8, 0), (0.158 * slim, 0.25, 0.122))
        d = melt(d, ball(p, (0, 0.67, 0), (0.144 * slim, 0.11, 0.112)), 0.06)
        d = melt(d, rod(q, (0.0, 0.965, -0.008), (0.125 * slim, 0.95, -0.008), 0.074, 0.07 * slim), 0.07)
        if girl:
            d = melt(d, ball(q, (0.055, 0.9, 0.07), (0.062, 0.055, 0.055)), 0.05)
        if stout:
            d = melt(d, ball(p, (0, 0.735, 0.045), (0.172 * stout, 0.155, 0.142 * stout)), 0.09)
        return d

    def sleeve(p):
        """0 on the trunk and 1 on the sleeve: whichever is closer."""
        return ease(trunk(p) - rod(both(p), SHOULDER + ALONG * 0.02, SHOULDER + ALONG * 0.17, 0.064, 0.063), -0.035, 0.03)

    def on_shirt(v):
        return both_of(spine(v), sides(v, arm), sleeve(v))

    def shirt(p):
        q = both(p)
        end = SHOULDER + ALONG * 0.158
        sleeve = rod(q, SHOULDER - ALONG * 0.005, end, 0.064, 0.063)
        h = (q - SHOULDER) @ ALONG
        d = melt(trunk(p), np.maximum(sleeve, h - 0.158), 0.045)
        # gathers at the armpit and the crook of the arm
        d = d + 0.0032 * np.exp(-((h - 0.085) / 0.05) ** 2) * np.sin(h * 190 + np.arctan2((q - SHOULDER) @ side, p[..., 2]) * 1.5) * ease(q[..., 0], 0.14, 0.2)
        d = d + 0.0035 * np.exp(-((p[..., 1] - 0.72) / 0.07) ** 2) * np.sin(p[..., 1] * 105 + np.sin(np.arctan2(p[..., 0], p[..., 2]) * 3) * 1.8)
        # a rolled cuff
        a = q - SHOULDER
        r = np.linalg.norm(a - (a @ ALONG)[..., None] * ALONG, axis=-1)
        cuff = np.hypot(np.clip(np.abs(h - 0.146) - 0.012, 0, None), np.clip(np.abs(r - 0.0615) - 0.003, 0, None)) - 0.0065
        d = np.minimum(d, cuff)
        # the placket
        flap = np.maximum(np.maximum(trunk(p) - 0.005, np.abs(p[..., 0]) - 0.016), 0.02 - p[..., 2])
        return np.maximum(np.minimum(d, flap - 0.001), 0.6 - p[..., 1])

    def collar(p):
        q = both(p)
        r = np.hypot(p[..., 0], p[..., 2] * 1.0 + 0.008)
        y = p[..., 1]
        fall = ease(p[..., 2], -0.03, 0.08)
        ring = np.hypot(np.clip(np.abs(y - (1.036 - 0.014 * fall)) - 0.016, 0, None), np.clip(np.abs(r - 0.092) - 0.002, 0, None)) - 0.0055
        ring = np.maximum(ring, -(q[..., 0] - 0.018 + np.clip(1.04 - y, 0, None) * 0.1) * (p[..., 2] > 0) - (p[..., 2] <= 0) * 1.0)
        # the points of the collar lie on the chest
        x = q[..., 0]
        leaf = meet(0.012 + (1.03 - y) * 0.32 - x, x - 0.088 + (1.03 - y) * 0.12, 0.965 + (0.082 - x) * 0.55 - y, 0.01 - p[..., 2], y - 1.045, k=0.008)
        over = trunk(p) - 0.0135
        leaf = meet(over, -over - 0.007, leaf, k=0.004) - 0.0025
        return melt(ring, leaf, 0.012)

    # ----- trousers
    bib = L.get('bib', False)

    def trousers(p):
        q = both(p)
        r = 0.9 if girl else 1.0
        d = ball(p, (0, 0.625, 0), (0.155 * (0.98 if girl else 1) + 0.014 * stout, 0.125, 0.122 + 0.012 * stout))
        d = np.maximum(melt(d, trunk(p) - 0.012, 0.05), p[..., 1] - 0.705)
        legs = chain(q, [HIP + A([0, 0.01, 0]), KNEE, A([0.1, 0.165, 0.0])], [0.094 * r, 0.078 * r, 0.079 * r])
        d = melt(d, legs, 0.04)
        d = d + folds(p, (0.345, 0.05), 0.0042) + folds(p, (0.215, 0.05), 0.0055, 95) + folds(p, (0.52, 0.035), 0.0028, 80, 1.2)
        d = np.maximum(d, 0.15 - p[..., 1])
        # turned up at the bottom
        c = np.hypot(q[..., 0] - 0.1, p[..., 2])
        up = L.get('turnup', 0.0)
        if up:
            d = np.minimum(d, np.hypot(np.clip(np.abs(p[..., 1] - 0.17) - up, 0, None), np.clip(np.abs(c - 0.082 * r) - 0.004, 0, None)) - 0.0075)
        if bib:
            x, y = q[..., 0], p[..., 1]
            f = ease(p[..., 2], -0.02, 0.02)
            top = 0.915 * f + 0.84 * (1 - f)
            wide = 0.088 + 0.07 * ease(-y, -0.79, -0.69)
            plate = np.maximum(np.maximum(x - wide, y - top), 0.66 - y)
            strap = np.maximum(np.abs(x - (0.071 + 0.018 * ease(y, 0.86, 1.0) - 0.045 * (1 - f) * ease(-y, -0.98, -0.84))) - 0.0175, 0.83 - y)
            shell = trunk(p) - 0.0105
            d = np.minimum(d, np.maximum(shell, np.minimum(plate, strap)) - 0.0035)
            pocket = np.maximum(np.maximum(np.abs(p[..., 0]) - 0.05, np.abs(y - 0.825) - 0.036), -p[..., 2])
            d = np.minimum(d, np.maximum(shell - 0.0045, pocket) - 0.003)
        else:
            band = np.maximum(trunk(p) - 0.0125, np.abs(p[..., 1] - 0.692) - 0.016)
            d = np.minimum(d, np.maximum(band, -1.0))
        for s in (1, -1):  # pockets behind
            z = np.maximum(np.abs(p[..., 0] - s * 0.068) - 0.04, np.abs(p[..., 1] - 0.605) - 0.042)
            d = np.minimum(d, np.maximum(np.maximum(plain(p) - 0.006, z), p[..., 2] + 0.02) - 0.002)
        return d

    def plain(p):
        d = ball(p, (0, 0.625, 0), (0.155 * (0.98 if girl else 1) + 0.014 * stout, 0.125, 0.122 + 0.012 * stout))
        return melt(d, chain(both(p), [HIP + A([0, 0.01, 0]), KNEE, A([0.1, 0.165, 0.0])], [0.094 * (0.9 if girl else 1), 0.078, 0.079]), 0.04)

    # ----- boots
    tall = L.get('boots', 0.2)

    def boots(p):
        q = both(p)
        a = rot('y', 0.14)
        b = (q - A([0.1, 0, 0])) @ a
        shaft = rod(b, (0, 0.06, -0.002), (0, tall, -0.004), 0.058, 0.066)
        foot = ball(b, (0.002, 0.05, 0.045), (0.06, 0.056, 0.118))
        toe = ball(b, (0.004, 0.056, 0.108), (0.066, 0.055, 0.066))
        heel = ball(b, (0, 0.045, -0.03), (0.056, 0.055, 0.056))
        d = melt(melt(foot, toe, 0.035), heel, 0.03)
        d = melt(d, shaft, 0.05)
        d = np.maximum(d, b[..., 1] - tall)
        d = d + 0.0035 * np.exp(-((b[..., 1] - 0.105) / 0.03) ** 2) * np.sin(b[..., 1] * 150 + b[..., 2] * 20)
        welt = np.maximum(melt(foot, toe, 0.035) - 0.006, np.abs(b[..., 1] - 0.016) - 0.014) - 0.002
        welt = np.minimum(welt, np.maximum(heel - 0.005, np.abs(b[..., 1] - 0.016) - 0.014) - 0.002)
        rim = np.hypot(np.hypot(b[..., 0], b[..., 2]) - 0.066, b[..., 1] - tall) - 0.0075
        return np.maximum(np.min([d, welt, rim], axis=0), -p[..., 1])

    P.solids = [face, arms, shirt, collar, trousers, boots]

    # ----- hair
    HAIR = A(L['hair'])

    def strandy(v, n, f=70):
        k = 0.5 + 0.5 * np.sin((np.arctan2(v[:, 0], v[:, 2] + 0.02) + 0.12 * wobble(v, 14)) * f * 0.5)
        k2 = 0.5 + 0.5 * wobble(v * [2.4, 0.7, 2.4], 34, 3)
        sheen = np.exp(-((n[:, 1] - 0.55) / 0.22) ** 2)
        return HAIR * (0.72 + 0.38 * k * k2 + 0.35 * sheen + 0.25 * ease(n[:, 1], -0.2, 1))[:, None]

    def line_of_hair(p, low=0.0):
        return p[..., 1] - (1.262 - low * ease(-p[..., 2], -0.06, 0.04) + (p[..., 2] + 0.2) * 0.56 + 0.012 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 9))

    def cap(p, H):
        a = np.arctan2(p[..., 0], p[..., 2] + 0.02)
        thick = H.get('thick', 0.016) + 0.005 * np.sin(a * 17 + np.sin(p[..., 1] * 22) * 1.2)
        d = np.maximum(skull(p) - thick, -line_of_hair(p, H.get('low', 0)) * 0.85)
        q = both(p)
        d = melt(d, rod(q, (0.208, 1.41, 0.02), (0.203, 1.315, 0.042), 0.022, 0.006), 0.02)
        if H.get('bald'):  # only round the back and over the ears
            d = carve(d, ball(p, (0, 1.62, 0.06), (0.2, 0.2, 0.3)), 0.03)
        return d

    def hair(H, under):
        up_ = rot('x', HAT_TILT) @ A([0, 1.0, 0])
        rng = np.random.default_rng(5)
        curls = []
        for _ in range(4000):
            if len(curls) >= H.get('curls', 0):
                break
            d = rng.normal(0, 1, 3)
            d /= np.linalg.norm(d)
            c = A([0, 1.365, -0.012]) + d * A([0.226, 0.24, 0.216])
            if line_of_hair(c[None])[0] > 0.004 and all(np.linalg.norm(c - o) > 0.05 for o in curls):
                curls.append(c)

        def f(p):
            up = (p - HAT_AT) @ up_ if under else -1
            d = np.maximum(cap(p, H), up - 0.03)  # nothing comes through the hat
            bits = 9.0
            for pts, r in H.get('locks', ()):
                line = curve(pts, 6)
                bits = melt(bits, chain(p, line, 0.003 + r * np.sin(np.linspace(0.75, 3.05, len(line))) ** 0.9), 0.016)
            for c, r in H.get('balls', ()):
                e = p - A(c)
                bits = melt(bits, np.linalg.norm(e, axis=-1) - r - 0.003 * np.sin(np.arctan2(e[..., 0], e[..., 1]) * 9 + np.linalg.norm(e, axis=-1) * 60), 0.012)
            for c in curls:
                e = p - c
                bits = melt(bits, np.linalg.norm(e, axis=-1) - 0.036 - 0.003 * np.sin(np.arctan2(e[..., 1], e[..., 0]) * 3 + np.linalg.norm(e, axis=-1) * 260), 0.01)
            return melt(d, np.maximum(bits, up + 0.02), 0.016)
        return f
    box = (-0.31, 1.0, -0.42), (0.31, 1.74, 0.32)
    if not folk:
        wigs = [('Locks', dict(locks=L['locks']), bool(L.get('hat')))]
    else:
        wigs = [('Hair' + (str(k + 1) if k else ''), H, False) for k, H in enumerate(L['hairs'][:1] if rough else L['hairs'])]
        if rough:
            wigs = [('Hair', L['under'], True)]  # some of them wear hats, and one head of hair has to do
        else:
            wigs.append(('HairUnder', L['under'], True))
    for name, H, under in wigs:
        P.add(name, hair(H, under), *box, 0.0078, strandy, material(name, 0.42), on('head'), 0.2)

    def whisk(p):
        q = both(p)
        line = curve([(0.0, 1.235, 0.222), (0.045, 1.232, 0.222), (0.09, 1.213, 0.196), (0.125, 1.222, 0.165), (0.14, 1.243, 0.15)], 6)
        a = np.sin(p[..., 1] * 480 + q[..., 0] * 90) * 0.0014
        return chain(q, line, 0.004 + 0.0235 * np.sin(np.linspace(1.15, 3.05, len(line)))) + a
    if L.get('moustache') and not rough:
        P.add('Moustache' if folk else 'Whiskers', whisk, (-0.27, 1.0, -0.05), (0.27, 1.36, 0.32), 0.006, strandy, material('Whiskers', 0.5), on('head'), 0.3, ao=False)
    if L.get('beard') and not rough:
        P.add('Beard', beard, (-0.27, 0.94, -0.05), (0.27, 1.36, 0.32), 0.007, strandy, material('Beard', 0.5), on('head'), 0.25, ao=False)

    # brows: one thick stroke each
    bx = L.get('brow', 0.0125)
    line = curve([(0.03, 1.432, 0.2), (0.075, 1.456, 0.19), (0.125, 1.448, 0.15), (0.15, 1.425, 0.12)], 6)
    line[:, 2] = front(head, line[:, 0], line[:, 1]) + 0.006
    brow = lambda p: chain(both(p) * [1, 1, 1], line, 0.003 + bx * np.sin(np.linspace(0.6, 3.0, len(line))) ** 0.8) + np.sin(p[..., 1] * 480 + np.abs(p[..., 0]) * 60) * 0.001  # noqa: E731
    P.add('Strokes', brow, (-0.2, 1.38, 0.06), (0.2, 1.5, 0.26), 0.005, lambda v, n: HAIR * (0.8 + 0.3 * ease(n[:, 1], 0, 1))[:, None], material('Strokes', 0.6), on_side('oculi01'), 0.4)

    # ----- the skin itself
    def on_skin(v):
        q = both(v)
        up = (v[:, 1] > 1.05) | (q[:, 0] < 0.13)  # the neck ends inside the shirt
        # below the smile goes with the jaw
        x = np.abs(v[:, 0])
        under = np.clip((mouth(np.minimum(x, w)) - 0.004 - v[:, 1]) / 0.004, 0, 1) * (x < w) + ease(mouth(w) - v[:, 1], 0.0, 0.05) * (x >= w)
        jaw = under * ease(v[:, 2], 0.0, 0.1) * ease(v[:, 1], 1.09, 1.13) * (1 - ease(x, w, w + 0.06)) * up
        neck = ease(v[:, 1], 1.03, 1.11)
        tip = ease(0.062 - np.linalg.norm((v - A([0, 1.272, 0.235])) * [1, 1, 0.9], axis=1), 0.0, 0.028)
        out = {'nose': tip, 'jaw': jaw * (1 - tip), 'head': (1 - jaw) * neck * up * (1 - tip), 'spine02': (1 - neck) * up}
        for n, k in sides(v, arm).items():
            out[n] = k * ~up
        return out
    P.add('Body', lambda p: np.minimum(face(p), arms(p)), (-0.48, 0.5, -0.27), (0.48, 1.65, 0.32), 0.0068, skin_tone, skin, on_skin, 0.2)

    def glum(v):
        """The smile gone: the corners of the mouth come down, and what is round them follows."""
        x = np.abs(v[:, 0])
        k = np.exp(-((v[:, 1] - mouth(np.minimum(x, w))) / 0.042) ** 2) * (1 - ease(x, w, w + 0.055)) * ease(v[:, 2], 0.03, 0.09)
        return v - np.stack([0 * x, lift * 1.75 * (np.minimum(x, w * 1.15) / w) ** 2 * k, 0 * x], axis=1)

    def key(o, fn):
        o.shape_key_add(name='Basis')
        k = o.shape_key_add(name='Glum')
        co = np.empty(len(o.data.vertices) * 3)
        o.data.vertices.foreach_get('co', co)
        k.data.foreach_set('co', (fn(co.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1])[:, [0, 2, 1]] * [1, -1, 1]).ravel())
    if not rough:
        key(P.objects[-1], glum)

    # teeth, in an arc behind the lips
    rows = []
    for y in (0.006, -0.007):
        rows.append([(x, mouth(x) * 0.6 + mouth(0) * 0.4 + y + 0.0015, head_front(x) - 0.012 - 0.25 * abs(x) * (abs(x) > 0.05)) for x in np.linspace(-w * 0.78, w * 0.78, 17)])
    v = A(rows[0] + rows[1])
    P.put('Teeth', v, [[k + 17, k + 18, k + 1, k] for k in range(16)], (0.82, 0.78, 0.7), material('Teeth', 0.3), on('head'), ao=False)
    if not rough:
        key(P.objects[-1], lambda v: v - np.stack([0 * v[:, 0], lift * 1.0 * (v[:, 0] / w) ** 2, 0 * v[:, 0]], axis=1))

    # ----- eyes and lids
    from build_animals import eye as _eye  # noqa: F401  (same eye as the animals have)
    for s, n in ((1, 'L'), (-1, 'R')):
        nu, nv = (14, 9) if rough else (32, 20)
        u, k = np.meshgrid(np.linspace(0, 2 * math.pi, nu, endpoint=False), np.linspace(0, 1, nv) ** 1.2 * math.pi * 0.6)
        d = np.stack([np.sin(k) * np.cos(u), np.sin(k) * np.sin(u), np.cos(k)], axis=-1).reshape(-1, 3)
        t = [[a * nu + b, (a + 1) * nu + b, (a + 1) * nu + (b + 1) % nu, a * nu + (b + 1) % nu] for a in range(nv - 1) for b in range(nu)]
        x, y = d[:, 0], d[:, 1]
        r = np.hypot(x, y) + (d[:, 2] < 0) * 2
        c = np.ones((len(d), 3)) * A([0.93, 0.91, 0.88])
        c = mix(c, (0.03, 0.016, 0.01), (0.63 - r) / 0.05)
        glow = ease(-y, -0.3, 0.45)[:, None]
        iris = A(L['eye'][0]) * (1 - glow) + A(L['eye'][1]) * glow
        a = np.clip((0.57 - r) / 0.05, 0, 1)[:, None]
        c = c * (1 - a) + iris * a
        c = mix(c, (0.006, 0.005, 0.005), (0.33 - r) / 0.05)
        c = mix(c, (1, 1, 1), (0.14 - np.hypot(x + 0.17, y - 0.2)) / 0.04)
        c = mix(c, (0.85, 0.83, 0.78), (0.065 - np.hypot(x - 0.17, y + 0.2)) / 0.04)
        P.put(f'Eyes{n}', EYE * [s, 1, 1] + (d * eye_r) @ rot('y', 0.06 * s).T, t, c, material(f'Eyes{n}', 0.55), on(f'eye.{n}'), ao=False)
        # the eyes take the light from in front and above, or the brow and the sky turn the whites grey
        me = P.objects[-1].data
        n3 = d @ rot('y', 0.06 * s).T * 0.4 + A([0, 0.45, 0.6])
        me.normals_split_custom_set_from_vertices([(a, -c_, b) for a, b, c_ in n3 / np.linalg.norm(n3, axis=1)[:, None]])

    up_n = A([0.05 if girl else -0.06, 0.93, -0.32])
    up_n /= np.linalg.norm(up_n)
    cut = eye_r * L.get('wide', 0.42)

    def shell(p):
        d = np.linalg.norm(both(p) - EYE, axis=-1)
        return np.maximum(d - eye_r * 1.1, eye_r * 1.0 - d)
    upper = lambda p: meet(shell(p), cut - (both(p) - EYE) @ up_n, k=0.004) - 0.0022  # noqa: E731
    low_n = A([0.0, 0.97, 0.24])
    lower = lambda p: meet(shell(p), (both(p) - EYE) @ low_n + eye_r * 0.66, k=0.004) - 0.0022  # noqa: E731
    edge_dark = lambda v, n: mix(np.broadcast_to(SK * A([0.98, 0.86, 0.82]), v.shape), (0.03, 0.015, 0.012), ease(0.0035 - ((both(v) - EYE) @ up_n - cut), -0.003, 0.002) * (0.95 if girl else 0.8))  # noqa: E731
    for nm, f, c, wt in (('BodyLids', upper, edge_dark, on_side('orbicularis03')), ('BodyUnder', lower, lambda v, n: np.broadcast_to(SK * A([1.0, 0.84, 0.8]), v.shape), on('head'))):
        P.add(nm, f, (-0.18, 1.26, 0.06), (0.18, 1.45, 0.25), 0.0038, c, material(nm, 0.5), wt, 0.13, ao=False)
    if girl and not rough:
        across = np.cross(up_n, A([0, 0, 1.0]))
        across *= np.sign(across[0])
        across /= np.linalg.norm(across)
        ahead = np.cross(up_n, across)
        ahead *= np.sign(ahead[2])
        R = eye_r * 1.1
        for s, n in ((1, 'L'), (-1, 'R')):
            for k in range(4):
                a = 1.15 - k * 0.32
                d = across * math.cos(a) + ahead * math.sin(a)
                o = EYE + up_n * cut + d * math.sqrt(R * R - cut * cut)
                long = 0.021 + 0.004 * k
                pts = curve([o, o + d * long * 0.6 + up_n * 0.003, o + d * long + up_n * (0.014 + 0.002 * k)], 4) * [s, 1, 1]
                P.line(f'Lash{n}{k}', pts, np.linspace(0.0036, 0.0006, len(pts)), (0.02, 0.01, 0.01), 0.7, on(f'orbicularis03.{n}'), 5, ao=False)

    # ----- clothes
    cloth = woven(*L['shirt'], size=big)
    P.add('Top', shirt, (-0.36, 0.58, -0.2), (0.36, 1.06, 0.24), 0.0072, (1, 1, 1), material('Top', 0.85, cloth), on_shirt, 0.3, round_uv(L.get('tile', 0.14), sleeve))
    P.add('TopCollar', collar, (-0.15, 0.95, -0.13), (0.15, 1.08, 0.16), 0.0042, (1.0, 1.0, 1.0), material('TopCollar', 0.85, cloth), on('spine02'), 0.2, flat_uv(L.get('tile', 0.14)))
    jean = woven(*L['trousers'], size=big)
    light = L.get('turnup')

    def worn(v, n):
        k = 1 + 0.35 * np.exp(-((v[:, 1] - 0.36) / 0.07) ** 2) * ease(n[:, 2], 0.3, 1) + 0.12 * wobble(v, 18)
        c = np.broadcast_to(A([1.0, 1.0, 1.0]), v.shape) * k[:, None] * 0.72
        if light:  # the inside of denim is pale
            c = mix(c, c * A([1.6, 1.5, 1.35]) + 0.1, (np.abs(v[:, 1] - 0.17) < light + 0.006) * ease(np.hypot(np.abs(v[:, 0]) - 0.1, v[:, 2]), 0.078, 0.084))
        return c
    P.add('Trousers', trousers, (-0.26, 0.12, -0.22), (0.26, 1.08, 0.26), 0.0068, worn, material('Trousers', 0.88, jean, 0.8), lambda v: both_of(on_trousers(v), spine(v), ease(v[:, 1], 0.62, 0.68)), 0.17, round_uv(0.075))

    hide = A(L['leather'])
    P.add('Boots', boots, (-0.24, -0.006, -0.12), (0.24, tall + 0.03, 0.22), 0.0062,
          lambda v, n: mix(hide * (1 + 0.28 * ease(n[:, 1], 0, 1) + 0.12 * wobble(v, 30) - 0.25 * ease(-v[:, 1], -0.06, -0.02))[:, None], hide * 0.28, ease(0.0315 - v[:, 1], -0.002, 0.002)),
          material('Boots', 0.38), lambda v: sides(v, leg), 0.2)

    # seams
    gold = L.get('thread', (0.75, 0.42, 0.1))
    ys = lambda a, b, n=30: np.linspace(a, b, n)  # noqa: E731
    seams = []
    for s in (1, -1):
        for off in (-0.004, 0.004):
            seams.append([(s * 0.3 if y < 0.55 else s * 0.3, y, off) for y in ys(0.21, 0.66)])
        seams.append([(s * (0.045 + 0.05 * k), 0.672 - 0.045 * k ** 2, 0.2) for k in np.linspace(0.3, 1.8, 14)])
        seams.append([(s * (0.045 + 0.05 * k), 0.664 - 0.045 * k ** 2, 0.2) for k in np.linspace(0.3, 1.8, 14)])
    seams.append([(0.014 * (1 - ease(A(0.6 - y), 0, 0.05)), y, 0.2) for y in ys(0.66, 0.53, 16)])
    if bib:
        seams += [[(x, 0.905, 0.2) for x in np.linspace(-0.082, 0.082, 20)], [(x, 0.898, 0.2) for x in np.linspace(-0.082, 0.082, 20)]]
        seams += [[(s * (0.081 + 0.07 * ease(A(0.79 - y), 0, 0.1)), y, 0.2) for y in ys(0.9, 0.72)] for s in (1, -1)]
        seams += [[(0.045, 0.856, 0.2), (0.045, 0.795, 0.2), (0.0, 0.793, 0.2), (-0.045, 0.795, 0.2), (-0.045, 0.856, 0.2)], [(x, 0.852, 0.2) for x in np.linspace(-0.045, 0.045, 10)]]
        seams.append([(x, 0.7, 0.2) for x in np.linspace(-0.14, 0.14, 30)])
    dense = []
    for s in seams:
        s = A([(float(a), float(b), float(c)) for a, b, c in s])
        t = np.linspace(0, len(s) - 1, len(s) * 3)
        dense.append(np.stack([np.interp(t, np.arange(len(s)), s[:, k]) for k in range(3)], axis=1))
    lay = []
    for s in dense:  # drop each line onto the cloth from outside, straight in
        side_on = abs(s[0][0]) > 0.25
        for _ in range(60):
            d = trousers(s)
            s = s - (np.stack([np.sign(s[:, 0]) * d, 0 * d, 0 * d], axis=1) if side_on else np.stack([0 * d, 0 * d, d], axis=1)) * 0.7
        lay.append(s)
    if not rough:
        P.stitches('Thread', lay, trousers, lambda v: both_of(on_trousers(v), spine(v), ease(v[:, 1], 0.62, 0.68)), gold)

    # buttons
    def disc(name, at, r, col, rough, weights, f):
        at = A(at, dtype=float)
        for _ in range(60):
            at[2] -= f(at[None])[0] * 0.7
        n = normals(f, at[None], 0.003)[0]
        a = np.cross(n, (0, 1, 0))
        a /= np.linalg.norm(a)
        b = np.cross(n, a)
        v, t, seg = [], [], 14
        for rad, h in ((1, 0), (1, 0.0035), (0.82, 0.0052), (0.7, 0.0036), (0.001, 0.0036)):
            v += [at + (a * math.cos(k) + b * math.sin(k)) * r * rad + n * h for k in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
        for i in range(4):
            t += [[i * seg + (k + 1) % seg, i * seg + k, (i + 1) * seg + k, (i + 1) * seg + (k + 1) % seg] for k in range(seg)]
        t = [x[::-1] for x in t]
        P.put(name, A(v), t, col, material(name, rough), weights, ao=False)
    if bib:
        for s in (1, -1):
            disc(f'Brass{s}', (s * 0.072, 0.888, 0.2), 0.0155, (0.85, 0.52, 0.14), 0.25, on('spine02'), trousers)
        for k, y in enumerate((0.955, 0.985)):
            disc(f'Button{k}', (0, y, 0.2), 0.0068, L['button'], 0.4, on('spine02'), shirt)
    else:
        for k, y in enumerate((0.74, 0.79, 0.84, 0.89, 0.94, 0.985)):
            disc(f'Button{k}', (0, y, 0.2), 0.0072, L['button'], 0.4, on_shirt, shirt)
        # a belt with a brass buckle
        belt = lambda p: np.maximum(np.maximum(trunk(p) - 0.019, -(trunk(p) - 0.008)), np.abs(p[..., 1] - 0.692) - 0.0135) - 0.002  # noqa: E731
        P.add('Belt', belt, (-0.24, 0.66, -0.2), (0.24, 0.725, 0.26), 0.006, lambda v, n: hide * 0.75 * (1 + 0.3 * ease(n[:, 1], -0.2, 1))[:, None], material('Belt', 0.4), spine, 0.3)
        z = front(belt, A(0.0), A(0.692))
        fr = [(0.024, 0.016), (-0.024, 0.016), (-0.024, -0.016), (0.024, -0.016)]
        pts = [(a, 0.692 + b, z + 0.005) for a, b in [fr[0], (0, 0.016), fr[1], (-0.024, 0), fr[2], (0, -0.016), fr[3], (0.024, 0), fr[0]]]
        P.line('Buckle', pts, 0.0042, (0.86, 0.55, 0.16), 0.25, spine, 8)

    if L.get('braces'):
        x0 = lambda y: 0.078 - 0.0 * y  # noqa: E731

        def braces(p):
            q = both(p)
            back = ease(-p[..., 2], -0.02, 0.03)
            x = q[..., 0] - (0.078 - back * 0.05 * ease(-p[..., 1], -0.95, -0.75))
            return np.maximum(np.maximum(np.maximum(shirt(p) - 0.0075, -(shirt(p) + 0.006)), np.abs(x) - 0.0145), 0.705 - p[..., 1]) - 0.0015
        del x0
        P.add('Braces', braces, (-0.2, 0.69, -0.2), (0.2, 1.06, 0.24), 0.0062, lambda v, n: A(L['braces']) * (0.9 + 0.2 * ease(n[:, 1], 0, 1))[:, None], material('Braces', 0.7), on_shirt, 0.35)
        for s in (1, -1):
            disc(f'Brass{s}', (s * 0.078, 0.725, 0.25), 0.012, (0.85, 0.52, 0.14), 0.25, spine, lambda p: shirt(p) - 0.009)

    # ----- the hat
    if L.get('hat'):
        h = L['hat']
        tilt = rot('x', HAT_TILT)  # pushed back off the face
        seg = 28 if rough else 64
        crown, brim = h.get('crown', 0.15), h.get('brim', 0.33)
        prof = [(0.001, crown - 0.02), (0.06, crown - 0.012), (0.115, crown), (0.15, crown - 0.016), (0.172, crown - 0.06), (0.195, 0.045), (0.213, 0.008), (0.235, -0.004), (0.27, -0.006), (brim - 0.02, 0.0), (brim, 0.006),
                (brim + 0.003, 0.0), (brim, -0.006), (brim - 0.02, -0.011), (0.27, -0.016), (0.235, -0.014), (0.206, -0.004), (0.19, 0.04)]
        pos, t, uvs = [], [], []
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(A(prof), axis=0), axis=1))])
        at = HAT_AT
        for r, (rad, y) in enumerate(prof):
            for k in range(seg):
                a = 2 * math.pi * k / seg
                out = max(0, (rad - 0.21) / (brim - 0.21))
                wave = out ** 1.5 * (0.055 * h.get('curl', 1) * math.cos(2 * a) * -1 + 0.012 * math.sin(3 * a + 1))
                pinch = 1 - (0.17 if y > crown * 0.6 else 0) * h.get('pinch', 1) * math.cos(a) ** 8 * (math.cos(a) > 0)
                dent = -0.022 * h.get('pinch', 1) * math.exp(-(math.sin(a) * rad / 0.05) ** 2) * (y > crown * 0.7)
                p = A([math.sin(a) * rad * 0.98 * pinch, y + wave + dent, math.cos(a) * rad * 1.06 * pinch])
                pos.append(at + p @ tilt.T)
        for r in range(len(prof) - 1):
            for k in range(seg):
                k2 = (k + 1) % seg
                t.append([r * seg + k, (r + 1) * seg + k, (r + 1) * seg + k2, r * seg + k2])
                uvs.append([(k / seg * 10, run[r] * 9), (k / seg * 10, run[r + 1] * 9), ((k + 1) / seg * 10, run[r + 1] * 9), ((k + 1) / seg * 10, run[r] * 9)])
        pos = A(pos)
        if h['of'] == 'straw':
            c, n = T.bamboo(512, 3)
            mat = material('Brimmed', 0.75, (T.to_linear(c) * A(h['tint']), n), 1.0)
            tone = lambda v, n: np.broadcast_to(A([1.0, 1.0, 1.0]), v.shape)  # noqa: E731
        else:
            mat = material('Brimmed', 0.55)
            tone = lambda v, n: A(h['tint']) * (0.9 + 0.3 * ease(n[:, 1], 0, 1) + 0.1 * wobble(v, 22))[:, None]  # noqa: E731
        o = P.put('Brimmed', pos, t, tone, mat, on('head'), ao=False)
        if h['of'] == 'straw':
            layer = o.data.uv_layers.new(name='UVMap').data
            for poly, u in zip(o.data.polygons, uvs):
                for li, q in zip(poly.loop_indices, u):
                    layer[li].uv = q
        rows = []
        for rad, y in ((0.2135, 0.006), (0.2165, 0.01), (0.2035, 0.036), (0.2005, 0.041), (0.196, 0.04)):
            rows += [at + A([math.sin(a) * rad * 0.985, y, math.cos(a) * rad * 1.065]) @ tilt.T for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
        t = [[i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k] for i in range(4) for k in range(seg)]
        if not (rough and folk):
            P.put('Band', A(rows), t, h['band'], material('Band', 0.6), on('head'), ao=False)

    if L.get('scarf'):
        # a kerchief tied over the hair, with a knot on top
        def kerchief(p):
            h = (p - A([0, 1.365, -0.012])) @ A([0, 0.81, -0.586])
            a = np.arctan2(p[..., 0], p[..., 2])
            over = skull(p) - (0.028 + 0.0016 * np.sin(h * 230 + a))
            return meet(over, -over - 0.016, np.abs(h - 0.036 + 0.004 * np.sin(a * 5)) - 0.034 - 0.006 * np.cos(a)) - 0.002

        def knot(p):
            q = both(p)
            c = A([0.0, 1.548, 0.185])
            d = ball(p, c, (0.024, 0.021, 0.021))
            leaf = ball(q, c + A([0.058, 0.03, 0.0]), (0.056, 0.026, 0.012), rot('z', 0.5))
            leaf = leaf + 0.0022 * np.sin((q[..., 0]) * 120 + q[..., 1] * 260)
            return melt(d, leaf, 0.012)
        mat = material('Kerchief', 0.75, woven(*L['scarf']), 0.5)
        P.add('Kerchief', lambda p: melt(kerchief(p), knot(p), 0.01), (-0.28, 1.1, -0.32), (0.28, 1.72, 0.28), 0.0068, (1, 1, 1), mat, on('head'), 0.3, round_uv(0.16), ao=False)
    if L.get('waistcoat') and not rough:
        def waistcoat(p):
            q = both(p)
            x, y = q[..., 0], p[..., 1]
            front_ = p[..., 2] > 0
            over = trunk(p) - 0.0185
            open_ = np.where(front_, 0.012 + np.clip(y - 0.86, 0, None) * 0.5 - x, -1.0)  # a deep neck in front
            hole = 0.058 - np.linalg.norm((q - A([0.19, 0.93, 0]))[..., :2] * [1, 0.72], axis=-1)
            hem = 0.69 - np.where(front_, np.clip(0.05 - np.abs(x - 0.055), 0, None) * 0.5, 0) - y
            return meet(over, -over - 0.012, open_, hole, hem, y - np.where(front_, 1.03, 1.0), k=0.006) - 0.002
        P.add('Jacket', waistcoat, (-0.26, 0.62, -0.22), (0.26, 1.06, 0.26), 0.0058, (1, 1, 1), material('Jacket', 0.85, woven('plain', (1, 1, 1), size=big)), spine, 0.22, round_uv(0.1))
    if folk and not rough:
        black = (0.02, 0.012, 0.01)
        ring = [(EYE[0] + math.cos(a) * 0.078, EYE[1] - 0.004 + math.sin(a) * 0.07, 0.243 - 0.018 * max(0, math.cos(a))) for a in np.linspace(0, 2 * math.pi, 25)]
        for s in (1, -1):
            P.line(f'Glasses{s}', A(ring) * [s, 1, 1], 0.0058, black, 0.3, on('head'), 6, ao=False)
            P.line(f'Glasses{s}arm', A([(0.158, 1.355, 0.226), (0.205, 1.362, 0.15), (0.232, 1.365, 0.02)]) * [s, 1, 1], 0.005, black, 0.3, on('head'), 6, ao=False)
        P.line('Glasses0', [(-0.012, 1.362, 0.24), (0, 1.368, 0.243), (0.012, 1.362, 0.24)], 0.005, black, 0.3, on('head'), 6, ao=False)
        P.join('Glasses1', 'Glasses')

        def flat_cap(p):  # a flat cap with a peak
            e = (p - A([0, 1.5, -0.012])) @ rot('x', -0.22)
            d = ball(e, (0, 0.03, -0.012), (0.25, 0.095, 0.25))
            d = melt(d, skull(p) - 0.029, 0.03)
            d = np.maximum(d, -e[..., 1] - 0.03)
            return melt(d, ball(e, (0, -0.03, 0.2), (0.135, 0.011, 0.1), rot('x', 0.12)), 0.012)
        P.add('Gaungbaung', flat_cap, (-0.3, 1.36, -0.32), (0.3, 1.7, 0.36), 0.0085, (1, 1, 1), material('Gaungbaung', 0.85, woven('plain', (0.9, 0.9, 0.9), size=256)), on('head'), 0.25, round_uv(0.1), ao=False)
        if girl:
            mid = A([0.212, 1.455, 0.075])

            def bloom(p):
                e = p - mid
                u, v_, n = e @ A([-0.35, 0.1, 0.93]), e @ A([-0.2, 0.97, -0.1]), e @ A([0.91, 0.15, 0.33])
                r_ = np.hypot(u, v_)
                return np.maximum(r_ - 0.03 - 0.012 * np.cos(np.arctan2(v_, u) * 5), np.abs(n - r_ * 0.3) - 0.004) - 0.004
            P.add('Flower', bloom, (0.14, 1.38, 0.0), (0.29, 1.53, 0.16), 0.0042, lambda v, n: mix(np.broadcast_to(A([0.95, 0.9, 0.82]), v.shape), (0.95, 0.5, 0.05), (0.016 - np.linalg.norm(v - mid, axis=1)) / 0.004),
                  material('Flower', 0.6), on('head'), 0.4, ao=False)

    P.join('Body', 'BodyLids', 'BodyUnder')
    P.join('Teeth', 'EyesL', 'EyesR')
    P.join('Top', 'TopCollar')
    kit = ('Belt', 'Buckle', 'Braces', 'Thread', 'Brass', 'Button', 'Lash')
    new = {'Teeth': 'Eyes', 'Top': 'Shirt', 'Trousers': 'Longyi', 'Glasses1': 'Glasses'}
    if folk:
        if rough:
            P.join('Hair', 'Strokes')
        P.join('Boots', *kit)
        new |= {'Brimmed': 'Hat', 'Strokes': 'HairBrows', 'Band': 'HatBand'}
    else:
        P.join('Locks', 'Strokes', 'Whiskers')
        P.join(next(o.name for o in P.objects if o.name.startswith(kit)), *kit, 'Band')
    for o in P.objects:
        o.name = new.get(o.name, 'Kit' if o.name.startswith(kit) else o.name)
    return P


YOUNG = [  # fringe locks that show under a hat
    ([(0.02, 1.56, 0.17), (0.055, 1.52, 0.215), (0.105, 1.462, 0.2)], 0.027), ([(-0.03, 1.56, 0.17), (-0.01, 1.515, 0.222), (0.04, 1.468, 0.225)], 0.027),
    ([(-0.08, 1.55, 0.15), (-0.075, 1.51, 0.2), (-0.035, 1.463, 0.218)], 0.026), ([(-0.13, 1.53, 0.11), (-0.14, 1.49, 0.158), (-0.115, 1.44, 0.18)], 0.025),
    ([(0.1, 1.55, 0.13), (0.14, 1.5, 0.155), (0.168, 1.445, 0.138)], 0.024),
]
TAIL = [  # swept over the brow, and a full ponytail high at the back
    ([(-0.07, 1.525, 0.165), (0.0, 1.512, 0.2), (0.085, 1.48, 0.188), (0.16, 1.42, 0.13)], 0.025), ([(-0.05, 1.525, 0.17), (-0.105, 1.485, 0.175), (-0.158, 1.42, 0.13)], 0.023),
    ([(0.17, 1.44, 0.11), (0.2, 1.36, 0.09), (0.19, 1.27, 0.085)], 0.019), ([(-0.17, 1.44, 0.11), (-0.2, 1.36, 0.09), (-0.19, 1.27, 0.085)], 0.019),
    ([(0, 1.56, -0.17), (0.01, 1.62, -0.25), (0.03, 1.58, -0.34), (0.03, 1.42, -0.37), (0.0, 1.27, -0.33), (0.03, 1.17, -0.36)], 0.066),
    ([(0, 1.56, -0.18), (-0.04, 1.6, -0.27), (-0.05, 1.5, -0.35), (-0.045, 1.36, -0.34), (-0.05, 1.25, -0.37)], 0.05),
    ([(0.02, 1.56, -0.18), (0.07, 1.58, -0.27), (0.08, 1.46, -0.33), (0.07, 1.33, -0.32), (0.09, 1.25, -0.345)], 0.042),
]
BROWN = ((0.06, 0.022, 0.008), (0.34, 0.14, 0.035))

PLAYERS = {
    # a young farmer in dungarees, a checked shirt and a straw hat
    'boy': dict(nose=0.036, hair=(0.055, 0.026, 0.015), eye=BROWN, locks=YOUNG, shirt=('gingham', (0.55, 0.04, 0.035)), trousers=('denim', (0.07, 0.15, 0.32)), bib=True, turnup=0.02, boots=0.175,
                leather=(0.3, 0.095, 0.035), button=(0.9, 0.85, 0.75), hat=dict(of='straw', tint=(1.5, 1.42, 1.25), band=(0.33, 0.045, 0.03))),
    # his uncle: a moustache to be proud of, braces over a plaid shirt, a leather hat
    'uncle': dict(nose=0.05, stout=1.0, hair=(0.05, 0.03, 0.02), eye=BROWN, brow=0.02, wide=0.32, locks=YOUNG[1:4], moustache=True, shirt=('plaid', (0.06, 0.24, 0.13), (0.72, 0.62, 0.36)), tile=0.16,
                  trousers=('denim', (0.36, 0.22, 0.1)), boots=0.16, leather=(0.13, 0.05, 0.025), button=(0.85, 0.75, 0.55), braces=(0.42, 0.06, 0.035), thread=(0.7, 0.5, 0.25),
                  hat=dict(of='felt', tint=(0.27, 0.115, 0.045), band=(0.07, 0.03, 0.02), brim=0.325, crown=0.165, curl=1.25)),
    # a girl with a ponytail, a dotted kerchief and turned-up jeans
    'girl': dict(girl=True, nose=0.027, smile=0.078, hair=(0.1, 0.035, 0.016), eye=BROWN, brow=0.011, wide=0.46, locks=TAIL, freckles=True, shirt=('plain', (0.86, 0.42, 0.06)), trousers=('denim', (0.1, 0.22, 0.42)),
                 turnup=0.017, boots=0.185, leather=(0.26, 0.1, 0.045), button=(0.95, 0.9, 0.8), scarf=('dots', (0.03, 0.27, 0.19))),
}

SWEEP = [([(-0.12, 1.55, 0.1), (-0.06, 1.6, 0.17), (0.05, 1.6, 0.16), (0.15, 1.53, 0.1)], 0.036), ([(-0.13, 1.53, 0.08), (-0.13, 1.53, 0.16), (-0.06, 1.555, 0.2), (0.04, 1.545, 0.19)], 0.03),
         ([(-0.02, 1.6, 0.02), (0.07, 1.62, 0.02), (0.15, 1.57, -0.01)], 0.033), ([(-0.05, 1.6, -0.06), (0.05, 1.62, -0.07), (0.14, 1.56, -0.08)], 0.033)]
TUFTS = YOUNG + [([(x, 1.57, z), (x * 1.25, 1.605, z + 0.03), (x * 1.7 + 0.01, 1.6, z + 0.085)], 0.03) for x, z in ((-0.08, 0.05), (0.0, 0.08), (0.08, 0.04), (-0.05, -0.05), (0.05, -0.06))]
PART = [([(-0.03, 1.585, 0.12), (0.05, 1.575, 0.18), (0.13, 1.5, 0.165), (0.185, 1.4, 0.1)], 0.033), ([(-0.05, 1.58, 0.12), (-0.1, 1.55, 0.155), (-0.155, 1.47, 0.14), (-0.19, 1.39, 0.09)], 0.029)]
BOB = PART + [([(s * 0.205, 1.43, z), (s * 0.235, 1.3, z), (s * 0.19, 1.16, z + 0.02)], 0.046) for s in (1, -1) for z in (0.03, -0.05)] + [
    ([(x, 1.4, -0.19), (x * 1.1, 1.27, -0.215), (x, 1.15, -0.16)], 0.052) for x in (-0.13, -0.045, 0.045, 0.13)]
LOOSE = [([(s * 0.17, 1.44, 0.11), (s * 0.2, 1.36, 0.09), (s * 0.19, 1.27, 0.085)], 0.016) for s in (1, -1)]
BUN = [((0, 1.615, -0.14), 0.078)]
NAPE = [((0, 1.37, -0.25), 0.082)]
BLACK, GREY = (0.03, 0.02, 0.016), (0.42, 0.4, 0.38)
WHITE, PALE = (1, 1, 1), (0.6, 0.6, 0.6)
STRAW = dict(of='straw', tint=(1.5, 1.42, 1.25), band=(0.12, 0.05, 0.03), crown=0.155)
# the game halves the dye for trousers to match this grey (WEAVE_MID in src/thazin/avatar.ts)
_folk = dict(folk=True, eye=BROWN, trousers=('denim', (0.5, 0.5, 0.5)), leather=(0.2, 0.08, 0.035), button=(0.9, 0.86, 0.78), hat=STRAW)

FOLK = {
    'man': _folk | dict(nose=0.038, hair=BLACK, shirt=('gingham', PALE, WHITE), tile=0.16, hairs=[dict(locks=TUFTS), dict(locks=SWEEP), dict(curls=70)], under=dict(locks=YOUNG), moustache=True, beard=True, boots=0.17, turnup=0.017),
    'farmer': _folk | dict(nose=0.05, stout=1.0, hair=(0.045, 0.028, 0.02), brow=0.017, wide=0.34, shirt=('plaid', WHITE, PALE), tile=0.17, hairs=[dict(locks=YOUNG), dict(thick=0.012)], under=dict(locks=YOUNG[1:4]),
                           moustache=True, beard=True, boots=0.19, leather=(0.13, 0.055, 0.028)),
    'elder': _folk | dict(nose=0.053, stout=0.6, hair=GREY, brow=0.019, wide=0.24, smile=0.08, shirt=('plain', WHITE), hairs=[dict(bald=True, thick=0.024)], under=dict(bald=True), moustache=True, beard=True, boots=0.13,
                          leather=(0.1, 0.045, 0.028), waistcoat=True),
    'woman': _folk | dict(girl=True, nose=0.027, smile=0.078, hair=BLACK, brow=0.01, wide=0.5, shirt=('plain', WHITE), hairs=[dict(locks=TAIL), dict(locks=BOB), dict(locks=PART + LOOSE, balls=BUN)], under=dict(locks=LOOSE + TAIL[:2]),
                          turnup=0.015, boots=0.16),
    'auntie': _folk | dict(girl=True, stout=0.75, nose=0.034, smile=0.088, hair=(0.04, 0.024, 0.018), brow=0.0115, wide=0.42, shirt=('dots', WHITE, PALE), hairs=[dict(locks=PART, balls=NAPE), dict(curls=75)],
                           under=dict(locks=LOOSE, balls=NAPE), boots=0.12),
    'grandmother': _folk | dict(girl=True, stout=0.55, nose=0.04, smile=0.07, hair=(0.5, 0.48, 0.46), brow=0.0115, wide=0.3, shirt=('dots', WHITE, (0.75, 0.75, 0.75)), tile=0.1, hairs=[dict(locks=PART, balls=BUN)],
                                under=dict(locks=LOOSE), boots=0.12, leather=(0.12, 0.05, 0.03)),
}


def still(P, sit):
    """Poses the figure for good, arms down or sitting, and writes in the colours' alpha which points are arm."""
    def turned(v, at, axis, a):
        return (v - at) @ rot(axis, a).T + at
    move = {}
    for s, x in (('L', 1), ('R', -1)):
        m = A([x, 1, 1])
        sh, el, hp, kn = SHOULDER * m, ELBOW * m, HIP * m, KNEE * m
        if sit:
            up = lambda v, sh=sh, x=x: turned(turned(v, sh, 'z', -x * (LEAN - 0.1)), sh, 'x', -0.55)  # noqa: E731
            fore = lambda v, el=el, up=up: up(turned(v, el, 'x', -0.75))  # noqa: E731
            th = lambda v, hp=hp: turned(v, hp, 'x', -1.45)  # noqa: E731
            shin = lambda v, kn=kn, th=th: th(turned(v, kn, 'x', 1.4))  # noqa: E731
        else:
            up = lambda v, sh=sh, x=x: turned(v, sh, 'z', -x * (LEAN - 0.16))  # noqa: E731
            fore = lambda v, el=el, up=up: up(turned(v, el, 'x', -0.18))  # noqa: E731
            th = shin = lambda v: v  # noqa: E731
        move |= {f'upperarm01.{s}': up, f'lowerarm01.{s}': fore, f'wrist.{s}': fore, f'upperleg01.{s}': th, f'lowerleg01.{s}': shin, f'foot.{s}': shin}
    down = (0.5 - HIP[1]) if sit else 0
    for o in P.objects:
        me = o.data
        v = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('co', v)
        v = v.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]
        names = {g.index: g.name for g in o.vertex_groups}
        k = {n: np.zeros(len(v)) for n in names.values()}
        for p in me.vertices:
            for g in p.groups:
                k[names[g.group]][p.index] = g.weight
        out, limb, whole = np.zeros_like(v), np.zeros(len(v)), np.zeros(len(v))
        for n, w in k.items():
            out += (move[n](v) if n in move else v) * w[:, None]
            whole += w
            if 'arm' in n or 'wrist' in n:
                limb += w
        whole = np.maximum(whole, 1e-6)
        out /= whole[:, None]
        out[:, 1] += down
        me.vertices.foreach_set('co', (out[:, [0, 2, 1]] * [1, -1, 1]).ravel())
        col = me.color_attributes['Col'].data
        c = np.empty(len(v) * 4, dtype=np.float32)
        col.foreach_get('color', c)
        c[3::4] = 1 - 0.5 * np.clip(limb / whole, 0, 1)
        col.foreach_set('color', c)
        o.modifiers.clear()
        o.vertex_groups.clear()
        o.parent = None
        me.update()
    bpy.data.objects.remove(P.rig)


if __name__ == '__main__':
    out = sys.argv[1]
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else [*PLAYERS, *FOLK]
    os.makedirs(out, exist_ok=True)
    everyone = PLAYERS | FOLK
    crowd = '--crowd' in sys.argv
    for who in only:
        for sit in (False, True) if crowd else ():
            bpy.ops.wm.read_factory_settings(use_empty=True)
            P = build(who, everyone[who], True)
            still(P, sit)
            print('crowd', who, sum(len(p.vertices) - 2 for o in P.objects for p in o.data.polygons))
            bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"crowd-{'sit' if sit else 'stand'}-{who}.glb"), export_format='GLB', export_yup=True, export_skins=False, export_animations=False,
                                      export_image_format='WEBP', export_image_quality=80, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
        if crowd:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        P = build(who, everyone[who])
        tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in P.objects}
        print(who, sum(tris.values()), tris)
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"{'player' if who in PLAYERS else 'folk'}-{who}.glb"), export_format='GLB', export_yup=True, export_skins=True, export_animations=False,
                                  export_image_format='WEBP', export_image_quality=85, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
