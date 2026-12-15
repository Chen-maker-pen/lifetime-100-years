"""
Builds the rigged villager models (public/models/villager-*.glb) with Blender
from the CC0 MakeHuman base mesh, its macro targets, default skeleton and
weights. Run headless:

  python3.11 -m pip install bpy
  git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman mh
  (cd mh && git sparse-checkout set makehuman/data/3dobjs makehuman/data/rigs makehuman/data/targets/macrodetails)
  python3.11 tools/blender/build_villagers.py mh/makehuman/data public/models
  python3.11 tools/blender/build_villagers.py --crowd mh/makehuman/data public/models

Each model holds one armature (MakeHuman "default" skeleton) and skinned
meshes named Body, Shirt, Jacket, Buttons, Longyi, Hair, Bun, Eyes, Brows and
Lashes; the game recolours their materials per person and poses the bones
itself (src/thazin/villager.ts).

The clothes are cut from MakeHuman's tights and skirt helpers and then made
into real garments: a loose shirt with a straight hem that hangs over the
longyi, a band-and-fold collar, buttons down the placket and clean sleeve
ends; the elder wears a collarless taikpon jacket over a white eingyi; the
longyi has a checked weave, a rolled waist and the knot (paso) at the front.
The hair is a shaped cap with volume that thins out at the hairline, the face
has brows, lashes, darker lips and a little colour, and the fingers rest in a
relaxed curl instead of the flat T-pose hand.

With --crowd it writes still, posed, lighter copies (crowd-stand-man.glb, ...)
without bones, for the instanced crowds (src/trip/people.ts).
"""
import json
import math
import os
import sys
from collections import defaultdict

import bpy  # noqa: I001  (bpy must come before bmesh)
import bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
DATA, OUT = ARGS[-2], ARGS[-1]
SCALE = 0.1  # MakeHuman units are decimetres


def to_blender(v):
    # MakeHuman is y-up, facing +z. Blender is z-up; glTF export turns it back.
    return Vector((v[0] * SCALE, -v[2] * SCALE, v[1] * SCALE))


def load_obj(path):
    verts, uvs, faces = [], [], []
    group = None
    for line in open(path):
        if line.startswith('v '):
            verts.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '):
            uvs.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g '):
            group = line[2:].strip()
        elif line.startswith('f '):
            vi, ti = [], []
            for t in line.split()[1:]:
                parts = t.split('/')
                vi.append(int(parts[0]) - 1)
                ti.append(int(parts[1]) - 1 if len(parts) > 1 and parts[1] else -1)
            faces.append((group, vi, ti))
    return np.array(verts), uvs, faces


def load_target(name):
    path = os.path.join(DATA, 'targets', 'macrodetails', name)
    idx, d = [], []
    for line in open(path):
        if not line.strip() or line.startswith('#'):
            continue
        p = line.split()
        idx.append(int(p[0]))
        d.append([float(p[1]), float(p[2]), float(p[3])])
    return np.array(idx, dtype=int), np.array(d).reshape(-1, 3)


BASE, UVS, FACES = load_obj(os.path.join(DATA, '3dobjs', 'base.obj'))
SKEL = json.load(open(os.path.join(DATA, 'rigs', 'default.mhskel')))
WEIGHTS = json.load(open(os.path.join(DATA, 'rigs', 'default_weights.mhw')))['weights']

VW = defaultdict(dict)  # vertex -> {bone: weight}
for bone, pairs in WEIGHTS.items():
    for i, w in pairs:
        VW[i][bone] = w
DOMINANT = {i: max(ws.items(), key=lambda kv: kv[1])[0] for i, ws in VW.items()}
GROUP_FACES = defaultdict(list)
for g, vi, ti in FACES:
    GROUP_FACES[g].append((vi, ti))


def shape(gender, old, ethnic='asian', weight='averageweight', muscle='averagemuscle'):
    """Macro targets: gender 'male'/'female', old 0..1 blends young to old."""
    v = BASE.copy()
    for age, w in (('young', 1 - old), ('old', old)):
        if w <= 0:
            continue
        for name in (f'universal-{gender}-{age}-{muscle}-{weight}.target', f'{ethnic}-{gender}-{age}.target'):
            idx, d = load_target(name)
            v[idx] += d * w
    return v


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def normals_of(verts, faces):
    """Area-weighted vertex normals of a face list over the full vertex array."""
    n = np.zeros_like(verts)
    for vi in faces:
        p = verts[vi]
        if len(vi) == 4:
            fn = np.cross(p[2] - p[0], p[3] - p[1])
        else:
            fn = np.cross(p[1] - p[0], p[2] - p[0])
        n[vi] += fn
    ln = np.linalg.norm(n, axis=1)
    ln[ln == 0] = 1
    return n / ln[:, None]


# ---------------------------------------------------------------------------
# Materials and images

def make_material(name, color, rough=0.6, image=None, double=False, vcol=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    src = None
    if image is not None:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = image
        src = tex.outputs['Color']
    if vcol:
        attr = nt.nodes.new('ShaderNodeVertexColor')
        attr.layer_name = 'Col'
        src = attr.outputs['Color']
    if src is not None:
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        mix.inputs[6].default_value = (*color, 1)
        nt.links.new(src, mix.inputs[7])
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    m.use_backface_culling = not double
    return m


def image_from(name, px):
    h, w = px.shape[:2]
    img = bpy.data.images.new(name, w, h)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = px
    img.pixels = rgba.ravel()
    img.pack()
    return img


def eye_image():
    size = 128
    y, x = np.mgrid[0:size, 0:size] / size - 0.5
    d = np.hypot(x, y)
    px = np.zeros((size, size, 3), dtype=np.float32)
    sclera = np.array([0.58, 0.55, 0.5])
    iris_out = np.array([0.1, 0.055, 0.03])
    iris_in = np.array([0.2, 0.11, 0.05])
    px[:] = sclera
    t = np.clip((d - 0.08) / 0.24, 0, 1)[..., None]
    iris = iris_in * (1 - t) + iris_out * t
    px = np.where((d < 0.36)[..., None], iris, px)
    px = np.where((d < 0.11)[..., None], np.array([0.01, 0.008, 0.006]), px)
    # a soft catch-light
    px = np.where((np.hypot(x + 0.08, y - 0.08) < 0.035)[..., None], np.array([0.9, 0.9, 0.88]), px)
    return image_from('eye', px)


def check_image(seed, size=256):
    """Longyi check: light ground with a few darker bands both ways, multiplied by the person's colour."""
    rng = np.random.default_rng(seed)
    u = np.arange(size) / size
    bands = np.ones(size)
    for _ in range(3):
        c, w, k = rng.random(), 0.02 + rng.random() * 0.05, 0.55 + rng.random() * 0.25
        dist = np.minimum(abs(u - c), 1 - abs(u - c))
        bands = np.minimum(bands, np.where(dist < w, k, 1))
    thin = np.where((np.arange(size) % 32) < 2, 0.8, 1)
    a = bands * thin
    weave = 0.96 + 0.04 * ((np.arange(size)[:, None] + np.arange(size)[None, :]) % 4 < 2)
    px = np.minimum(a[:, None], a[None, :]) * 0.55 + (a[:, None] * a[None, :]) * 0.45
    px = px * weave
    return image_from(f'check{seed}', np.repeat(px[..., None], 3, axis=2).astype(np.float32))


def cloth_image(seed, size=128):
    """Fine plain weave for shirts, so a flat colour does not read as plastic."""
    rng = np.random.default_rng(seed)
    i = np.arange(size)
    weave = 0.93 + 0.07 * (((i[:, None] // 2) + (i[None, :] // 2)) % 2)
    px = weave * (0.97 + 0.03 * rng.random((size, size)))
    return image_from(f'cloth{seed}', np.repeat(px[..., None], 3, axis=2).astype(np.float32))


# ---------------------------------------------------------------------------
# A garment: vertices that each copy the skin weights of a source vertex.

class Piece:
    def __init__(self):
        self.pos = []
        self.base = []
        self.src = []
        self.faces = []
        self.uv = []  # per face, per corner
        self.weight_override = {}

    def add(self, p, src, weights=None, base=None):
        self.pos.append(np.asarray(p, dtype=float))
        self.base.append(np.asarray(base if base is not None else p, dtype=float))
        self.src.append(src)
        if weights:
            self.weight_override[len(self.pos) - 1] = weights
        return len(self.pos) - 1

    def face(self, idx, uv=None):
        self.faces.append(list(idx))
        self.uv.append(uv or [(0, 0)] * len(idx))

    def weights(self, k):
        return self.weight_override.get(k) or VW[self.src[k]]

    def merge(self, other):
        off = len(self.pos)
        self.pos += other.pos
        self.base += other.base
        self.src += other.src
        for k, w in other.weight_override.items():
            self.weight_override[k + off] = w
        for f, uv in zip(other.faces, other.uv):
            self.faces.append([i + off for i in f])
            self.uv.append(uv)


def cut(verts, faces, keep, fields, offset, normals):
    """Faces kept by `keep` (on their centre), lifted off the skin by `offset(p)` along
    the normal; open edges are moved onto whichever cut `fields` says is closest, so
    hems, cuffs and necklines run straight instead of following the mesh's stairs."""
    sel = [(vi, ti) for vi, ti in faces if keep(verts[vi].mean(axis=0))]
    piece = Piece()
    remap = {}
    edges = defaultdict(int)
    for vi, _ in sel:
        for a, b in zip(vi, vi[1:] + vi[:1]):
            edges[(min(a, b), max(a, b))] += 1
    boundary = {i for e, c in edges.items() if c == 1 for i in e}
    for vi, ti in sel:
        out = []
        for i in vi:
            if i not in remap:
                p = verts[i].copy()
                if i in boundary and fields:
                    vals = [(abs(f(p)[0]), f) for f in fields]
                    _, f = min(vals, key=lambda kv: kv[0])
                    val, grad = f(p)
                    if abs(val) < 0.3:
                        p = p - grad * val
                remap[i] = piece.add(p + normals[i] * offset(p), i, base=p)
            out.append(remap[i])
        piece.face(out, [tuple(UVS[t]) if t >= 0 else (0, 0) for t in ti])
    piece.boundary = {remap[i] for i in boundary if i in remap}
    return piece


def hull_tube(verts, body_faces, top, bottom, ease, hip, gap=0.0, seg=36):
    """The part of a shirt that hangs straight from the waist over the hips: rings
    around the outer outline of the body (both thighs together) at each height."""
    idx = np.array(sorted({i for vi in body_faces for i in vi}))
    P = verts[idx]
    piece = Piece()
    rows = []
    n_rows = max(2, int((top - bottom) / 0.2) + 1)
    prev_r = None
    for r_i in range(n_rows):
        y = top + (bottom - top) * r_i / (n_rows - 1)
        band = P[(abs(P[:, 1] - y) < 0.15) & (abs(P[:, 0]) < 2.4)]
        cz = (band[:, 2].max() + band[:, 2].min()) / 2 if len(band) else hip[2]
        ang = np.arctan2(band[:, 0], band[:, 2] - cz)
        rad = np.hypot(band[:, 0], band[:, 2] - cz)
        row = []
        radii = []
        for k in range(seg):
            th = -math.pi + 2 * math.pi * k / seg
            d = np.abs((ang - th + math.pi) % (2 * math.pi) - math.pi)
            near = rad[d < 0.35]
            radii.append(near.max() if len(near) else 1.2)
        radii = np.array(radii)
        radii = np.maximum(radii, np.roll(radii, 1) * 0.9)
        radii = (radii + np.roll(radii, 1) + np.roll(radii, -1)) / 3
        if prev_r is not None:
            radii = np.maximum(radii, prev_r * 0.985)  # never tighter than the ring above
        prev_r = radii
        for k in range(seg):
            th = -math.pi + 2 * math.pi * k / seg
            r = radii[k] + ease * (0.85 + 0.15 * r_i / (n_rows - 1))
            p = (math.sin(th) * r, y, cz + math.cos(th) * r)
            side = 'pelvis.L' if p[0] > 0 else 'pelvis.R'
            row.append(piece.add(p, 0, {'spine04': 0.35, 'spine05': 0.4, side: 0.25}))
        rows.append(row)
    for r_i in range(n_rows - 1):
        for k in range(seg):
            th = -math.pi + 2 * math.pi * (k + 0.5) / seg
            if gap and abs(math.sin(th)) * 1.6 < gap * 4 and math.cos(th) > 0.9:
                continue
            a, b = rows[r_i][k], rows[r_i][(k + 1) % seg]
            c, d = rows[r_i + 1][(k + 1) % seg], rows[r_i + 1][k]
            piece.face([a, b, c, d], [(k / seg * 4, r_i * 0.3), ((k + 1) / seg * 4, r_i * 0.3), ((k + 1) / seg * 4, (r_i + 1) * 0.3), (k / seg * 4, (r_i + 1) * 0.3)])
    return piece


def ring_from_boundary(piece, pick):
    """Ordered loop of boundary vertices for which `pick(p)` holds."""
    nbr = defaultdict(set)
    edges = defaultdict(int)
    for f in piece.faces:
        for a, b in zip(f, f[1:] + f[:1]):
            edges[(min(a, b), max(a, b))] += 1
    for (a, b), c in edges.items():
        if c == 1 and pick(piece.pos[a]) and pick(piece.pos[b]):
            nbr[a].add(b)
            nbr[b].add(a)
    if not nbr:
        return []
    start = min(nbr, key=lambda k: piece.pos[k][2] * -1)  # front-most
    loop, prev, cur = [start], None, start
    while True:
        nxt = [n for n in nbr[cur] if n != prev]
        if not nxt or nxt[0] == start:
            break
        prev, cur = cur, nxt[0]
        if cur in loop:
            break
        loop.append(cur)
    return loop


def sphere(piece, centre, radii, src, weights=None, seg=10, rings=6, squash=None):
    """A small ellipsoid (buttons, knot, bun) bound like `src`."""
    cx, cy, cz = centre
    ids = []
    for r in range(rings + 1):
        th = math.pi * r / rings
        row = []
        for s in range(seg):
            ph = 2 * math.pi * s / seg
            d = np.array([math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph)])
            if squash:
                d = squash(d)
            row.append(piece.add((cx + d[0] * radii[0], cy + d[1] * radii[1], cz + d[2] * radii[2]), src, weights))
        ids.append(row)
    for r in range(rings):
        for s in range(seg):
            a, b = ids[r][s], ids[r][(s + 1) % seg]
            c, d = ids[r + 1][(s + 1) % seg], ids[r + 1][s]
            piece.face([a, b, c, d])


# ---------------------------------------------------------------------------

STYLE = {
    # shirt: sleeve end along the arm (0 shoulder, 1 elbow, 2 wrist), hem height
    # above the hip joint in dm, collar 'fold' | 'band' | None, buttons
    'man': dict(gender='male', old=0.0, sleeve=0.78, hem=0.05, collar='fold', buttons=5, jacket=False, hair='short', knot='front'),
    'woman': dict(gender='female', old=0.0, sleeve=1.9, hem=0.85, collar=None, buttons=0, jacket=False, hair='bun', knot='side'),
    'elder': dict(gender='male', old=0.55, sleeve=1.95, hem=-0.15, collar='band', buttons=4, jacket=True, hair='short', knot='front'),
}


def build(name, style, pose=None):
    s = STYLE[style]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    verts = shape(s['gender'], s['old'])
    joints = {j: verts[idx].mean(axis=0) for j, idx in SKEL['joints'].items()}

    def J(bone, end='head'):
        return joints[SKEL['bones'][bone][end]]

    body_faces = [vi for vi, _ in GROUP_FACES['body']]
    tights_faces = GROUP_FACES['helper-tights']
    skirt_faces = GROUP_FACES['helper-skirt']
    n_body = normals_of(verts, body_faces)
    n_tights = normals_of(verts, [vi for vi, _ in tights_faces])
    n_skirt = normals_of(verts, [vi for vi, _ in skirt_faces])
    n_hair = normals_of(verts, [vi for vi, _ in GROUP_FACES['helper-hair']])

    neck = J('neck01')
    hip = J('spine05')
    waist_y = J('spine04')[1] + 0.45
    shoulder = {1: J('upperarm01.L'), -1: J('upperarm01.R')}
    elbow = {1: J('lowerarm01.L'), -1: J('lowerarm01.R')}
    wrist = {1: J('wrist.L'), -1: J('wrist.R')}
    eye_c = verts[sorted({i for vi, _ in GROUP_FACES['helper-l-eye'] + GROUP_FACES['helper-r-eye'] for i in vi})].mean(axis=0)
    front_z = verts[[i for vi in body_faces for i in vi]][:, 2]

    def arm_t(p):
        side = 1 if p[0] > 0 else -1
        a, e = shoulder[side], elbow[side]
        axis = e - a
        L = np.linalg.norm(axis)
        t = np.dot(p - a, axis / L) / L
        if t > 1:
            w = wrist[side]
            ax2 = w - e
            L2 = np.linalg.norm(ax2)
            t = 1 + np.dot(p - e, ax2 / L2) / L2
        return t, side

    def is_arm(p):
        # close to the shoulder-to-wrist line and past the armpit
        side = 1 if p[0] > 0 else -1
        a, w = shoulder[side], wrist[side]
        axis = (w - a) / np.linalg.norm(w - a)
        along = np.dot(p - a, axis)
        if along < 0.35:
            return False
        radial = np.linalg.norm((p - a) - axis * along)
        return radial < 0.85

    def neck_plane(p):
        # higher at the back, a little lower at the front: a real neckline
        fz = np.clip((p[2] - neck[2]) / 0.9, -1, 1)
        return neck[1] - 0.12 - 0.28 * max(fz, 0) + 0.1 * max(-fz, 0)

    def f_neck(p):
        return p[1] - neck_plane(p), np.array([0, 1, 0])

    def sleeve_field(limit):
        def f(p):
            if not is_arm(p):
                return 99, np.zeros(3)
            t, side = arm_t(p)
            seg = (elbow[side] - shoulder[side]) if t <= 1 else (wrist[side] - elbow[side])
            L = np.linalg.norm(seg)
            return (t - limit) * L, seg / L
        return f

    def keep_top(limit, low):
        def k(p):
            if p[1] > neck_plane(p):
                return False
            if is_arm(p):
                return arm_t(p)[0] < limit
            return p[1] > low
        return k

    def ease(base, belly=0.0):
        # loose over the chest, looser over the belly, close at the shoulders
        def off(p):
            up = smoothstep(neck[1] - 0.6, neck[1] - 0.05, p[1])
            low = smoothstep(J('spine02')[1], waist_y - 0.3, p[1]) if p[1] < J('spine02')[1] else 0
            arm = 0.6 if is_arm(p) else 1.0
            return (base * (1 - 0.55 * up) + belly * low) * arm * SCALE * 10
        return off

    pieces = {}

    # ---- shirt (or the eingyi under the jacket)
    sleeve = s['sleeve']
    shirt = cut(verts, tights_faces, keep_top(sleeve, waist_y - 0.35), [f_neck, sleeve_field(sleeve)], ease(0.1, 0.08), n_tights)
    hem_y = hip[1] + s['hem']
    hang = hull_tube(verts, body_faces, waist_y + 0.35, hem_y, 0.2 if s['hem'] < 1 else 0.12, hip)
    shirt.merge(hang)
    collar_ring = ring_from_boundary(shirt, lambda p: abs(p[1] - neck_plane(p)) < 0.2 and abs(p[0]) < 1.2)
    print('collar ring', len(collar_ring))
    if s['collar'] and collar_ring:
        centre = np.array([neck[0], 0, neck[2] + 0.1])
        band_h = 0.26
        prev = None
        first = None
        rows = []
        for k in collar_ring:
            p = shirt.pos[k]
            radial = p - np.array([centre[0], p[1], centre[2]])
            radial /= max(np.linalg.norm(radial), 1e-6)
            top = p + np.array([0, band_h, 0]) - radial * 0.05
            fold_ok = s['collar'] == 'fold' and not (p[2] > neck[2] + 0.3 and abs(p[0]) < 0.14)
            out = top + radial * 0.06
            front = smoothstep(neck[2] - 0.2, neck[2] + 0.5, p[2])
            tip = p + radial * ((0.18 + 0.2 * front) if fold_ok else 0.06) + np.array([0, 0.04 if fold_ok else band_h, 0])
            if p[2] > neck[2] + 0.3:
                tip = tip + np.array([0, -0.12, 0.05]) if fold_ok else tip
            src = shirt.src[k]
            rows.append([k, shirt.add(top, src), shirt.add(out, src), shirt.add(tip, src), fold_ok])
        n = len(rows)
        for i in range(n):
            a, b = rows[i], rows[(i + 1) % n]
            if np.linalg.norm(shirt.pos[a[0]] - shirt.pos[b[0]]) > 0.6:
                continue  # the front opening
            shirt.face([a[0], b[0], b[1], a[1]])
            if a[4] and b[4]:
                shirt.face([a[1], b[1], b[2], a[2]])
                shirt.face([a[2], b[2], b[3], a[3]])
    pieces['Shirt'] = shirt

    # buttons down the placket
    buttons = Piece()
    if s['buttons']:
        front = [(k, p) for k, p in enumerate(shirt.pos) if abs(p[0]) < 0.12 and p[2] > neck[2] + 0.2]
        top_y = neck_plane(np.array([0, 0, neck[2] + 1])) - 0.15
        bottom_y = (hem_y if s['hem'] < 1 else waist_y) + 0.35
        for b in range(s['buttons']):
            y = top_y + (bottom_y - top_y) * b / max(1, s['buttons'] - 1)
            k, p = min(front, key=lambda kp: abs(kp[1][1] - y) + abs(kp[1][0]) * 2)
            sphere(buttons, (0, y, p[2] + 0.025), (0.045, 0.045, 0.018), shirt.src[k], shirt.weights(k), seg=8, rings=4)
    pieces['Buttons'] = buttons

    # ---- taikpon jacket for the elder
    if s['jacket']:
        def keep_jacket(p):
            if not keep_top(1.78, waist_y - 0.35)(p):
                return False
            return not (p[2] > neck[2] + 0.1 and abs(p[0]) < 0.14 + 0.25 * smoothstep(neck[1] - 1.6, neck[1], p[1]))
        def f_open(p):
            if p[2] < neck[2] + 0.1:
                return 99, np.zeros(3)
            w = 0.14 + 0.25 * smoothstep(neck[1] - 1.6, neck[1], p[1])
            return abs(p[0]) - w, np.array([np.sign(p[0]) or 1.0, 0, 0])
        jacket = cut(verts, tights_faces, keep_jacket,
                     [lambda p: (p[1] - (neck_plane(p) - 0.12), np.array([0, 1, 0])), sleeve_field(1.78), f_open],
                     ease(0.22, 0.12), n_tights)
        jh = hull_tube(verts, body_faces, waist_y + 0.35, hip[1] - 0.35, 0.34, hip, gap=0.14)
        jacket.merge(jh)
        # cloth knots down the front edge
        knots = [(k, p) for k, p in enumerate(jacket.pos) if p[2] > neck[2] + 0.2 and 0.1 < abs(p[0]) < 0.4]
        for b in range(5):
            y = neck[1] - 0.6 - b * 0.55
            if not knots:
                break
            k, p = min(knots, key=lambda kp: abs(kp[1][1] - y) + abs(abs(kp[1][0]) - 0.2))
            sphere(buttons, (p[0], y, p[2] + 0.03), (0.04, 0.04, 0.03), jacket.src[k], jacket.weights(k), seg=8, rings=4)
        pieces['Jacket'] = jacket

    # ---- longyi: the skirt helper with a rolled waist and the knot
    longyi = cut(verts, skirt_faces, lambda p: True, [], lambda p: 0.06, n_skirt)
    # cylindrical uv for the check
    top = max(p[1] for p in longyi.pos)
    for f_i, f in enumerate(longyi.faces):
        uvs = []
        for k in f:
            p = longyi.pos[k]
            u = (math.atan2(p[0], p[2]) / (2 * math.pi) + 0.5) * 3
            uvs.append((u, (top - p[1]) / 3.0))
        us = [u for u, _ in uvs]
        if max(us) - min(us) > 1.5:
            uvs = [(u + 3 if u < 1.5 else u, v) for u, v in uvs]
        longyi.uv[f_i] = uvs
    roll = [k for k, p in enumerate(longyi.pos) if p[1] > top - 0.22]
    for k in roll:
        p = longyi.pos[k]
        r = np.array([p[0], 0, p[2] - hip[2]])
        r /= max(np.linalg.norm(r), 1e-6)
        longyi.pos[k] = p + r * 0.05
    if s['knot'] == 'front':
        fr = max((p for p in longyi.pos if abs(p[0]) < 0.2 and p[1] > top - 0.4), key=lambda p: p[2])
        k_src = min(range(len(longyi.pos)), key=lambda k: np.linalg.norm(longyi.pos[k] - fr))
        w = {'spine05': 0.6, 'spine04': 0.4}
        sphere(longyi, (0, top - 0.32, fr[2] + 0.12), (0.26, 0.2, 0.16), longyi.src[k_src], w,
               squash=lambda d: d * (1 + 0.15 * math.sin(d[0] * 9)))
        # the tail of the knot tucked down the front
        sphere(longyi, (0.03, top - 0.7, fr[2] + 0.05), (0.13, 0.3, 0.07), longyi.src[k_src], w)
    else:
        side = max((p for p in longyi.pos if p[1] > top - 0.3), key=lambda p: p[0])
        k_src = min(range(len(longyi.pos)), key=lambda k: np.linalg.norm(longyi.pos[k] - side))
        sphere(longyi, (side[0] - 0.05, top - 0.18, side[2] + 0.35), (0.18, 0.1, 0.1), longyi.src[k_src],
               {'spine05': 0.6, 'spine04': 0.4})
    pieces['Longyi'] = longyi

    # ---- hair: a cap that is thick on top and thins out at the hairline
    hair_faces = GROUP_FACES['body']
    head_bones = ('head', 'special', 'temporalis', 'oculi', 'eye', 'levator', 'orbicularis')
    head_v = {i for vi, _ in hair_faces if all(DOMINANT.get(j, '').startswith(head_bones) for j in vi) for i in vi}

    def in_hair(p):
        up, back = p[1] - eye_c[1], eye_c[2] - p[2]
        side = abs(p[0])
        if s['hair'] == 'bun':
            if up > 0.5:
                return True
            if up > 0.2 and back > 0.2:
                return True
            return back > 0.3 and up > -1.05 and (side > 0.5 or back > 0.7)
        if up > 0.6:
            return True
        if up > 0.3 and back > 0.3:
            return True
        if back > 0.75 and up > -0.85:
            return True
        return back > 0.3 and up > -0.08 and side > 0.52

    def hair_off(p):
        up = p[1] - eye_c[1]
        back = eye_c[2] - p[2]
        top = smoothstep(-0.3, 1.1, up)
        return 0.03 + (0.16 if s['hair'] == 'short' else 0.1) * top + 0.03 * smoothstep(0.5, 1.5, back)

    hair_faces = [(vi, ti) for vi, ti in hair_faces if all(i in head_v for i in vi)]
    n_hair = n_body
    hair = cut(verts, hair_faces, in_hair, [lambda p: (p[1] - eye_c[1] - (0.6 if s['hair'] == 'short' else 0.5), np.array([0, 1, 0])) if p[2] > eye_c[2] - 0.3 else (99, np.zeros(3))], hair_off, n_hair)
    # taper: pull the hairline onto the skin, so hair grows out of the head
    nbr = defaultdict(set)
    for f in hair.faces:
        for a, b in zip(f, f[1:] + f[:1]):
            nbr[a].add(b)
            nbr[b].add(a)
    depth = {k: 0 for k in hair.boundary}
    frontier = list(hair.boundary)
    while frontier:
        nxt = []
        for k in frontier:
            for n in nbr[k]:
                if n not in depth:
                    depth[n] = depth[k] + 1
                    nxt.append(n)
        frontier = nxt
    body_idx = np.array(sorted({i for vi in body_faces for i in vi}))
    body_pos = verts[body_idx]
    for k, p in enumerate(hair.pos):
        d = depth.get(k, 9)
        if d >= 3:
            continue
        skin = hair.base[k] + (hair.pos[k] - hair.base[k]) * 0.15
        t = [0.0, 0.5, 0.82][d]
        hair.pos[k] = skin * (1 - t) + p * t
    if s['hair'] == 'bun':
        head_top = J('head', 'tail')
        k_src = min(range(len(hair.pos)), key=lambda k: np.linalg.norm(hair.pos[k] - head_top))
        sphere(hair, (0, head_top[1] - 0.35, head_top[2] - 0.95), (0.42, 0.36, 0.38), hair.src[k_src], {'head': 1.0}, seg=14, rings=8,
               squash=lambda d: d * (1 + 0.06 * math.sin(d[1] * 14 + d[0] * 6)))
    pieces['Hair'] = hair

    # ---- face: real brows, lashes, eyes
    brows = Piece()
    body_idx_all = np.array(sorted({i for vi in body_faces for i in vi}))
    body_all = verts[body_idx_all]
    for side in (1, -1):
        ec = verts[sorted({i for vi, _ in GROUP_FACES['helper-l-eye' if side > 0 else 'helper-r-eye'] for i in vi})].mean(axis=0)
        female = s['gender'] == 'female'
        steps = 14
        rows = []
        for k in range(steps + 1):
            t = k / steps
            dx = -0.2 + 0.58 * t  # from the nose side outward
            arch = 0.25 + 0.075 * math.sin(math.pi * min(1, t * 1.25)) - 0.05 * t - (0.03 if female else 0)
            half = (0.04 if not female else 0.03) * (1 - 0.75 * t ** 1.5) + 0.008
            c = np.array([ec[0] + dx * side, ec[1] + arch, ec[2] + 0.4])
            pts = []
            for off in (half, -half):
                q = c + np.array([0, off, 0])
                # drop onto the skin from the front
                dist = np.linalg.norm(body_all[:, :2] - q[:2], axis=1) + (body_all[:, 2] < ec[2] - 0.3) * 9
                nn = body_idx_all[np.argsort(dist)[:4]]
                z = verts[nn][:, 2].mean()
                nrm = n_body[nn].mean(axis=0)
                pts.append((np.array([q[0], q[1], z]) + nrm * 0.02, nn[0]))
            rows.append([brows.add(p, src) for p, src in pts])
        for k in range(steps):
            a, b = rows[k], rows[k + 1]
            brows.face([a[0], b[0], b[1], a[1]])
    pieces['Brows'] = brows
    lash = Piece()
    for g in GROUP_FACES:
        if 'eyelashes' in g:
            lash.merge(cut(verts, GROUP_FACES[g], lambda p: True, [], lambda p: 0.0, n_body))
    pieces['Lashes'] = lash
    eyes = Piece()
    for g in ('helper-l-eye', 'helper-r-eye'):
        e = cut(verts, GROUP_FACES[g], lambda p: True, [], lambda p: -0.01, normals_of(verts, [vi for vi, _ in GROUP_FACES[g]]))
        # project the eye texture straight from the front, so the iris looks forward
        ep = np.array(e.pos)
        c = ep.mean(axis=0)
        rad = np.abs(ep[:, 0] - c[0]).max()
        for f_i, f in enumerate(e.faces):
            e.uv[f_i] = [(0.5 + (e.pos[k][0] - c[0]) / (2 * rad) * 0.95, 0.5 + (e.pos[k][1] - c[1]) / (2 * rad) * 0.95) if e.pos[k][2] > c[2] else (0.02, 0.5) for k in f]
        eyes.merge(e)
    pieces['Eyes'] = eyes

    # ---- body with a little painted colour (vertex colours, multiplied with the skin tone)
    body = cut(verts, GROUP_FACES['body'], lambda p: True, [], lambda p: 0.0, n_body)
    col = np.full((len(body.pos), 3), 0.93)
    P = np.array(body.pos)
    mouth = np.array([0, (J('oris05')[1] + J('oris06')[1]) / 2 if 'oris06' in SKEL['bones'] else J('oris05')[1] - 0.12, 0])
    mouth_y = J('oris05')[1] - 0.1
    lip = np.exp(-(((P[:, 0]) / 0.26) ** 4 + ((P[:, 1] - mouth_y) / 0.13) ** 4)) * (P[:, 2] > J('oris05')[2] - 0.25)
    col = col * (1 - lip[:, None] * 0.32) + lip[:, None] * np.array([0.62, 0.36, 0.34]) * 0.32
    cheek = sum(np.exp(-(((P[:, 0] - sx * 0.48) / 0.22) ** 2 + ((P[:, 1] - (eye_c[1] - 0.45)) / 0.2) ** 2)) for sx in (1, -1))
    col *= (1 - 0.06 * cheek[:, None] * np.array([0, 0.5, 0.6]))
    if s['gender'] == 'male':
        jaw = np.exp(-((P[:, 1] - (mouth_y - 0.3)) / 0.35) ** 2) * (P[:, 2] > neck[2] + 0.35) * (abs(P[:, 0]) < 0.75)
        jaw *= 1 - lip
        col *= (1 - 0.1 * jaw[:, None] * np.array([1, 0.9, 0.8]))
    # eye sockets a touch darker, palms and soles lighter, nails pale
    for sx in (1, -1):
        sock = np.exp(-(((P[:, 0] - sx * 0.31) / 0.22) ** 2 + ((P[:, 1] - eye_c[1]) / 0.14) ** 2))
        col *= (1 - 0.1 * sock[:, None])
    for k, src in enumerate(body.src):
        bone = DOMINANT.get(src, '')
        if bone.startswith(('finger', 'metacarpal')) and n_body[src][1] < -0.3:
            col[k] = np.minimum(1, col[k] * 1.08)
        if bone.startswith('finger') and bone.endswith(('-3.L', '-3.R')) and n_body[src][1] > 0.3:
            col[k] = [0.98, 0.88, 0.84]
        if bone.startswith(('toe', 'foot')) and n_body[src][1] < -0.5:
            col[k] = np.minimum(1, col[k] * 1.1)
    body.colors = col
    pieces['Body'] = body

    # ---- armature
    arm_data = bpy.data.armatures.new('Rig')
    rig = bpy.data.objects.new('Rig', arm_data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for bname, b in SKEL['bones'].items():
        eb = arm_data.edit_bones.new(bname)
        eb.head = to_blender(joints[b['head']])
        eb.tail = to_blender(joints[b['tail']])
        if (eb.tail - eb.head).length < 1e-4:
            eb.tail = eb.head + Vector((0, 0, 0.01))
    for bname, b in SKEL['bones'].items():
        if b['parent']:
            arm_data.edit_bones[bname].parent = arm_data.edit_bones[b['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')

    skin_c = (0.62, 0.42, 0.29) if s['gender'] == 'male' else (0.68, 0.48, 0.34)
    mats = {
        'Body': make_material('Skin', skin_c, 0.58, vcol=True),
        'Shirt': make_material('Shirt', (0.9, 0.88, 0.83), 0.88, image=cloth_image(3), double=True),
        'Jacket': make_material('Jacket', (0.72, 0.62, 0.45), 0.8, image=cloth_image(5), double=True),
        'Buttons': make_material('Buttons', (0.92, 0.9, 0.85), 0.35),
        'Longyi': make_material('Longyi', (0.25, 0.38, 0.3), 0.82, image=check_image(11), double=True),
        'Hair': make_material('Hair', (0.025, 0.02, 0.018), 0.45, double=True),
        'Eyes': make_material('Eyes', (1, 1, 1), 0.15, image=eye_image()),
        'Brows': make_material('Brows', (0.03, 0.022, 0.018), 0.8, double=True),
        'Lashes': make_material('Lashes', (0.02, 0.015, 0.012), 0.8, double=True),
    }

    for pname, piece in pieces.items():
        if not piece.faces:
            continue
        mesh = bpy.data.meshes.new(pname)
        mesh.from_pydata([to_blender(p) for p in piece.pos], [], piece.faces)
        uv = mesh.uv_layers.new(name='UVMap')
        for poly, fuv in zip(mesh.polygons, piece.uv):
            for li, t in zip(poly.loop_indices, fuv):
                uv.data[li].uv = t
        if getattr(piece, 'colors', None) is not None:
            ca = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
            for k, c in enumerate(piece.colors):
                ca.data[k].color = (*c, 1)
        mesh.materials.append(mats[pname])
        for p in mesh.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new(pname, mesh)
        bpy.context.scene.collection.objects.link(obj)
        groups = {}
        for k in range(len(piece.pos)):
            for bone, w in piece.weights(k).items():
                if bone not in groups:
                    groups[bone] = obj.vertex_groups.new(name=bone)
                groups[bone].add([k], w, 'REPLACE')
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005) if pname in ('Buttons',) else None
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.to_mesh(mesh)
        bm.free()
        if pname == 'Body':
            dec = obj.modifiers.new('Decimate', 'DECIMATE')
            dec.ratio = 0.6
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier='Decimate')
        if pname in ('Shirt', 'Jacket', 'Longyi', 'Hair'):
            # one smoothing pass rounds off the helper meshes' facets
            sm = obj.modifiers.new('Smooth', 'SMOOTH')
            sm.factor = 0.4
            sm.iterations = 2
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier='Smooth')
        mod = obj.modifiers.new('Armature', 'ARMATURE')
        mod.object = rig
        obj.parent = rig

    relax_hands(rig, joints)

    os.makedirs(OUT, exist_ok=True)
    opts = dict(export_format='GLB', export_animations=False, export_yup=True, export_apply=False, export_materials='EXPORT')
    try:
        opts_vc = dict(opts, export_vertex_color='ACTIVE')
        if pose:
            bake_pose(rig, pose)
            path = os.path.join(OUT, f'crowd-{name}.glb')
            bpy.ops.export_scene.gltf(filepath=path, export_skins=False, **opts_vc)
        else:
            path = os.path.join(OUT, f'villager-{name}.glb')
            bpy.ops.export_scene.gltf(filepath=path, export_skins=True, **opts_vc)
    except TypeError:
        raise
    print('wrote', path, os.path.getsize(path))


def relax_hands(rig, joints):
    """Curls the fingers a little and makes that the rest pose, so idle hands look alive."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='POSE')
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    # the palm faces down and toward the body in the rest pose
    for side, sx in (('L', 1), ('R', -1)):
        for f in range(1, 6):
            for seg in (1, 2, 3):
                name = f'finger{f}-{seg}.{side}'
                if name not in rig.pose.bones:
                    continue
                bpy.context.view_layer.update()
                pb = rig.pose.bones[name]
                d = (pb.tail - pb.head).normalized()
                palm = Vector((-0.25 * sx, -0.1, -1)).normalized()  # Blender space: down, a little inward
                axis = d.cross(palm)
                if axis.length < 1e-4:
                    continue
                angle = math.radians((14 if f == 1 else [0, 18, 24, 20][seg]) + (f - 2) * 3)
                r = Quaternion(axis.normalized(), angle).to_matrix().to_4x4()
                m = pb.matrix.copy()
                head = m.to_translation()
                pb.matrix = Matrix.Translation(head) @ r @ Matrix.Translation(-head) @ m
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode='OBJECT')
    for obj in [o for o in bpy.data.objects if o.type == 'MESH']:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier='Armature')
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for obj in [o for o in bpy.data.objects if o.type == 'MESH']:
        mod = obj.modifiers.new('Armature', 'ARMATURE')
        mod.object = rig


# Still poses for the instanced crowds, as bone directions in Blender space
# (x: the figure's left, -y: forward, z: up). Each bone is turned, parents
# first, so that it points along the given direction.
POSES = {
    'stand': {
        'upperarm01.L': (0.16, 0.03, -1), 'upperarm01.R': (-0.16, 0.03, -1),
        'lowerarm01.L': (0.06, -0.28, -1), 'lowerarm01.R': (-0.06, -0.28, -1),
    },
    'sit': {
        'upperleg01.L': (0.16, -1, 0.04), 'upperleg01.R': (-0.16, -1, 0.04),
        'lowerleg01.L': (0.02, -0.12, -1), 'lowerleg01.R': (-0.02, -0.12, -1),
        'foot.L': (0.05, -1, -0.35), 'foot.R': (-0.05, -1, -0.35),
        'upperarm01.L': (0.12, -0.3, -1), 'upperarm01.R': (-0.12, -0.3, -1),
        'lowerarm01.L': (-0.2, -1, -0.55), 'lowerarm01.R': (0.2, -1, -0.55),
    },
}
CROWD_KEEP = {'Body': 0.09, 'Shirt': 0.14, 'Jacket': 0.16, 'Longyi': 0.2, 'Hair': 0.35}


def bake_pose(rig, pose):
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='POSE')
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    for bname, target in pose.items():
        bpy.context.view_layer.update()
        pb = rig.pose.bones[bname]
        cur = (pb.tail - pb.head).normalized()
        rot = cur.rotation_difference(Vector(target).normalized())
        m = pb.matrix.copy()
        head = m.to_translation()
        r = rot.to_matrix().to_4x4()
        pb.matrix = Matrix.Translation(head) @ r @ Matrix.Translation(-head) @ m
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode='OBJECT')
    for obj in list(bpy.data.objects):
        if obj.type != 'MESH':
            continue
        keep = CROWD_KEEP.get(obj.name.split('.')[0])
        if keep is None:
            bpy.data.objects.remove(obj)
            continue
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier='Armature')
        dec = obj.modifiers.new('Decimate', 'DECIMATE')
        dec.ratio = keep
        bpy.ops.object.modifier_apply(modifier='Decimate')
        obj.vertex_groups.clear()
        mw = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = mw
    bpy.data.objects.remove(rig)


if '--crowd' in sys.argv:
    for kind, pose in POSES.items():
        build(f'{kind}-man', 'man', pose=pose)
        build(f'{kind}-woman', 'woman', pose=pose)
elif '--only' in sys.argv:
    which = os.environ.get('ONLY', 'man')
    build(which, which)
else:
    for who in ('man', 'woman', 'elder'):
        build(who, who)
