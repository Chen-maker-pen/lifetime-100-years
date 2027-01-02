"""
Builds the rigged villagers (public/models/villager-*.glb) and the still crowd
figures (crowd-*.glb) with Blender, headless:

  pip install bpy numpy pillow
  # base mesh, targets, skeleton (CC0)
  git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman mh
  (cd mh && git sparse-checkout set makehuman/data/3dobjs makehuman/data/rigs makehuman/data/targets)
  # MakeHuman system assets (CC0): skins, hair, brows, lashes, eyes, shirts, as json + webp
  git clone --depth 1 https://github.com/NastyFFM/HumanGenWeb assets
  python tools/blender/build_villagers.py mh/makehuman/data assets/data built [--crowd] [--only man,elder]
  # then compress what was built into the game's folder
  node tools/blender/pack.mjs built public/models

The system assets are MakeHuman's own CC0 pack
(https://static.makehumancommunity.org/assets/assetpacks.html); that repository
only holds a converted copy that is small enough to clone.

How a person is made:
 1. The MakeHuman body is shaped by age, build and face targets (PEOPLE below).
 2. The clothes start as cut garments in the A-pose: collared shirts and
    blouses, a taikpon jacket, and a longyi as a flat cloth wrapped round the
    waist with an overlap.
 3. Blender's cloth simulation drapes them while the arms are lowered to the
    sides, so folds, hems and sleeves fall the way cloth does. That arms-down
    pose becomes the rest pose, which is also how people stand in the game.
 4. Skin hidden under cloth is removed, soft contact shadow is baked into the
    vertex colours, and it is exported with the MakeHuman "default" skeleton.

Mesh names are what the game goes by (src/thazin/avatar.ts): Body, Eyes, Brows,
Lashes, Teeth, Hair, Shirt, Jacket, Buttons, Longyi, Hat. Skin, Shirt, Jacket
and Longyi maps are near neutral; the game tints them per person.

One model serves many people. The face carries shape keys (MORPHS): a smile and
a surprise for the moment, and Round, Long and Strong for whose face it is. And
each model brings things that only some of its people wear: other hair (Hair2,
Hair3), Moustache, Beard, Glasses, Gaungbaung, Flower, Sandals.
"""
import math
import os
import sys
from collections import defaultdict

import bpy  # noqa: I001  (bpy must come before bmesh)
import bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import painted as D  # noqa: E402
import textures as T  # noqa: E402
from human import Human  # noqa: E402

FLAGS = [a for a in sys.argv[1:] if a.startswith('--')]
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
ONLY = None
if '--only' in sys.argv:
    ONLY = sys.argv[sys.argv.index('--only') + 1].split(',')
    ARGS.remove(','.join(ONLY))
DATA, ASSETS, OUT = ARGS
CROWD = '--crowd' in FLAGS
PAINTED = '--painted' in FLAGS  # the illustrated look (painted.py), written as painted-*.glb
SCALE = 0.1
ARM_OUT = 0.15  # how far the resting arms stand off the body, radians (ARM_REST in avatar.ts)

H = Human(DATA)

EXP = 'expression/units/asian/'
# What a face can do, and whose face it can be. Blended by the game (src/thazin/face.ts).
MORPHS = {
    'Smile': ((EXP + 'mouth-corner-puller', 0.95), (EXP + 'mouth-retraction', 0.25), ('mouth/mouth-laugh-lines-in', 0.35), ('cheek/x-cheek-volume-incr', 0.35),
              (EXP + 'eye-left-slit', 0.22), (EXP + 'eye-right-slit', 0.22)),
    'Wow': ((EXP + 'eyebrows-left-up', 0.8), (EXP + 'eyebrows-right-up', 0.8), (EXP + 'eye-left-opened-up', 0.8), (EXP + 'eye-right-opened-up', 0.8), (EXP + 'mouth-open', 0.45)),
    'Round': (('head/head-round', 0.9), ('cheek/x-cheek-volume-incr', 0.8), ('chin/chin-height-decr', 0.5), ('nose/nose-scale-horiz-incr', 0.5), ('neck/neck-double-incr', 0.3)),
    'Long': (('head/head-rectangular', 0.5), ('head/head-scale-vert-incr', 0.35), ('cheek/x-cheek-volume-decr', 0.9), ('chin/chin-height-incr', 0.7), ('nose/nose-scale-vert-incr', 0.6), ('nose/nose-hump-incr', 0.5),
             ('nose/nose-scale-horiz-decr', 0.5)),
    'Strong': (('head/head-square', 0.8), ('chin/chin-width-incr', 0.7), ('nose/nose-width2-incr', 0.7), ('mouth/mouth-scale-horiz-incr', 0.6), ('mouth/mouth-lowerlip-volume-incr', 0.5),
               ('cheek/x-cheek-bones-incr', 0.7), ('eyes/x-eye-scale-decr', 0.35), ('ears/x-ear-scale-incr', 0.5)),
}
# A face at rest looks out on the world with open eyes and a kindly mouth.
AWAKE = ((EXP + 'eye-left-opened-up', 0.4), (EXP + 'eye-right-opened-up', 0.4), (EXP + 'eyebrows-left-inner-up', 0.3), (EXP + 'eyebrows-right-inner-up', 0.3),
         (EXP + 'mouth-corner-puller', 0.22), ('mouth/mouth-angles-up', 0.35))
# People here are lighter in the shoulder than the base body is.
FRAME = {
    'male': (('measure/measure-shoulder-dist-decr', 0.55), ('torso/torso-scale-horiz-decr', 0.35), ('measure/measure-upperarm-circ-decr', 0.3), ('hip/hip-scale-horiz-decr', 0.35), ('hip/hip-scale-depth-decr', 0.3), ('head/head-scale-horiz-incr', 0.25), ('head/head-scale-vert-incr', 0.2), ('head/head-scale-depth-incr', 0.25)),
    'female': (('measure/measure-shoulder-dist-decr', 0.3), ('head/head-scale-horiz-incr', 0.2), ('head/head-scale-vert-incr', 0.15), ('head/head-scale-depth-incr', 0.2), ('eyes/x-eye-scale-incr', 0.15), (EXP + 'eyebrows-left-inner-up', 0.5), (EXP + 'eyebrows-right-inner-up', 0.5), ('eyebrows/eyebrows-trans-up', 0.3)),
}

# A Burmese face is not one face: broad and narrow noses, fuller lips, flat and
# high cheekbones, single and double eyelids. 'x-' targets move both sides.
PEOPLE = {
    'man': dict(
        gender='male', old=0.08, weight=-0.25, muscle=0.25, ethnic=(('asian', 0.72), ('caucasian', 0.12), ('african', 0.16)),
        face=(('nose/nose-width3-incr', 0.25), ('mouth/mouth-upperlip-volume-incr', 0.2), ('cheek/x-cheek-bones-incr', 0.3),
              ('chin/chin-width-incr', 0.2), ('eyes/x-eye-height2-incr', 0.35), ('head/head-oval', 0.3)),
        skin='young_asian_male', stubble=0.22, hair='short03', more=('short01', 'short02'), brow='eyebrow012', top='shirt', cloth='plain', sleeve=0.82, bottom='check'),
    'farmer': dict(
        gender='male', old=0.42, weight=-0.45, muscle=0.35, ethnic=(('asian', 0.6), ('african', 0.25), ('caucasian', 0.15)),
        face=(('nose/nose-width2-incr', 0.35), ('nose/nose-hump-incr', 0.35), ('cheek/x-cheek-volume-decr', 0.6), ('head/head-rectangular', 0.55),
              ('chin/chin-height-incr', 0.35), ('mouth/mouth-scale-horiz-incr', 0.35), ('eyes/x-eye-eyefold-down', 0.4), ('ears/x-ear-wing-incr', 0.4)),
        skin='middleage_asian_male', stubble=0.4, hair='short02', more=('short04',), brow='eyebrow009', top='shirt', cloth='stripe', sleeve=1.55, bottom='check'),
    'elder': dict(
        gender='male', old=0.85, weight=-0.3, muscle=-0.2, ethnic=(('asian', 0.75), ('caucasian', 0.25)),
        face=(('cheek/x-cheek-volume-decr', 0.5), ('cheek/x-cheek-bones-incr', 0.4), ('head/head-triangular', 0.3), ('nose/nose-width3-incr', 0.3),
              ('ears/x-ear-lobe-incr', 0.7), ('eyes/x-eye-bag-incr', 0.5), ('mouth/mouth-angles-up', 0.4)),
        skin='old_asian_male', stubble=0.0, hair='short04', grey=0.62, brow='eyebrow009', top='taikpon', collar='stand', cloth='plain', sleeve=1.5, bottom='check'),
    'woman': dict(
        gender='female', old=0.05, weight=-0.1, muscle=-0.1, ethnic=(('asian', 0.78), ('caucasian', 0.12), ('african', 0.1)),
        face=(('head/head-oval', 0.5), ('mouth/mouth-upperlip-volume-incr', 0.2), ('mouth/mouth-lowerlip-volume-incr', 0.2),
              ('eyes/x-eye-height2-incr', 0.4), ('nose/nose-width3-incr', 0.15), ('mouth/mouth-angles-up', 0.35)),
        skin='young_asian_female', thanaka=0.8, hair='bun', more=('long01', 'braid01'), brow='eyebrow004', top='blouse', collar='stand', cloth='plain', sleeve=1.35, bottom='flower'),
    'auntie': dict(
        gender='female', old=0.45, weight=0.45, muscle=0.0, ethnic=(('asian', 0.7), ('african', 0.18), ('caucasian', 0.12)),
        face=(('head/head-round', 0.55), ('cheek/x-cheek-volume-incr', 0.45), ('nose/nose-width2-incr', 0.4), ('nose/nose-scale-horiz-incr', 0.25),
              ('mouth/mouth-scale-horiz-incr', 0.3), ('eyes/x-eye-scale-decr', 0.2), ('mouth/mouth-angles-up', 0.4)),
        skin='middleage_asian_female', thanaka=0.55, hair='bun', more=('bob02',), brow='eyebrow007', top='blouse', cloth='print', sleeve=0.86, bottom='flower'),
    'grandmother': dict(
        gender='female', old=0.92, weight=-0.35, muscle=-0.35, ethnic=(('asian', 0.8), ('caucasian', 0.2)),
        face=(('cheek/x-cheek-volume-decr', 0.35), ('nose/nose-width3-incr', 0.35), ('eyes/x-eye-bag-incr', 0.5), ('head/head-triangular', 0.35),
              ('mouth/mouth-scale-horiz-incr', 0.2), ('mouth/mouth-angles-up', 0.3)),
        skin='old_asian_female', hair='bun', grey=0.5, brow='eyebrow007', top='blouse', collar='stand', cloth='plain', sleeve=1.3, bottom='check'),
}
# left out of the baked shadow: mostly see-through, or not worn by everybody
LOOSE = ('Brows', 'Lashes', 'Hat', 'Hair', 'Teeth', 'Moustache', 'Beard', 'Glasses', 'Gaungbaung', 'Flower', 'Sandals')

GARMENT = {  # (asset, how the shirt is told from the trousers or skirt in the same file)
    'shirt': 'male_casualsuit03', 'taikpon': 'male_casualsuit03', 'blouse': 'female_elegantsuit01',
}


def bl(p):
    """MakeHuman (y up, facing +z, dm) to Blender (z up, facing -y, m)."""
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], axis=-1) * SCALE


# ---------------------------------------------------------------------------
# Blender helpers

def select(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def make_object(name, pos, faces, uvs, weights, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in pos], [], faces)
    layer = me.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', np.array([c for f in uvs for c in f], dtype=np.float32).ravel())
    me.materials.append(mat)
    me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    groups = {}
    for i, ws in enumerate(weights):
        for b, w in ws.items():
            if b not in groups:
                groups[b] = o.vertex_groups.new(name=b)
            groups[b].add([i], w, 'REPLACE')
    return o


def parts(faces, n):
    """Connected component id of every vertex."""
    p = list(range(n))

    def find(a):
        while p[a] != a:
            p[a] = p[p[a]]
            a = p[a]
        return a
    for f in faces:
        for b in f[1:]:
            p[find(b)] = find(f[0])
    return np.array([find(i) for i in range(n)])


def keep_faces(q, keep):
    """The proxy with only the faces for which keep(face index) holds, loose vertices dropped."""
    fs = [k for k in range(len(q['faces'])) if keep(k)]
    used = sorted({i for k in fs for i in q['faces'][k]})
    new = {i: n for n, i in enumerate(used)}
    return dict(pos=q['pos'][used], faces=[[new[i] for i in q['faces'][k]] for k in fs], uv=[q['uv'][k] for k in fs],
                weights=[q['weights'][i] for i in used])


def collar_pieces(q):
    """Face numbers of the shirt pattern's two collar pieces: (the fold, the stand)."""
    key, corner = {}, []
    for t in q['uv']:
        corner.append([key.setdefault((round(u, 4), round(v, 4)), len(key)) for u, v in t])
    piece = parts(corner, len(key))
    faces = defaultdict(list)
    for k, c in enumerate(corner):
        faces[piece[c[0]]].append(k)
    top = q['pos'][:, 1].max()
    collar = [fs for fs in faces.values() if min(q['pos'][i][1] for k in fs for i in q['faces'][k]) > top - 1.3]
    collar.sort(key=len)
    return set(collar[-1]), set(collar[0])


def slice_mesh(o, point, normal, pick):
    """Cuts with a plane and removes what lies on the normal's side, among faces whose centre passes pick."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    fs = [f for f in bm.faces if pick(f.calc_center_median())]
    geom = list({*fs, *(e for f in fs for e in f.edges), *(v for f in fs for v in f.verts)})
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=point, plane_no=normal, dist=1e-5)
    n = Vector(normal)
    gone = [f for f in bm.faces if pick(f.calc_center_median()) and (f.calc_center_median() - Vector(point)).dot(n) > 1e-5]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    # scraps that are no longer sewn to anything (the inside of a cut-off cuff) go too
    left, best = set(bm.verts), set()
    while left:
        piece, stack = set(), [left.pop()]
        while stack:
            v = stack.pop()
            piece.add(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in left:
                    left.remove(w)
                    stack.append(w)
        best = max(best, piece, key=len)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in best], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()


def modifier(o, name, kind, **kw):
    m = o.modifiers.new(name, kind)
    for k, v in kw.items():
        setattr(m, k, v)
    return m


def apply_all(o):
    """Replaces the mesh with what its modifiers give on the current frame."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear()
    o.data = me


def coords(o):
    a = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def set_coords(o, a):
    o.data.vertices.foreach_set('co', a.ravel())
    o.data.update()


# ---------------------------------------------------------------------------
# Materials

def image(name, px):
    h, w = px.shape[:2]
    alpha = px.shape[2] == 4
    img = bpy.data.images.new(name, w, h, alpha=alpha)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :px.shape[2]] = px[::-1]
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def material(name, colour=(1, 1, 1), rough=0.6, tex=None, normal=None, strength=1.0, alpha=False, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Base Color'].default_value = (*colour, 1)
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Col'
    if tex is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = image(name, tex)
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        mix.inputs[7].default_value = (*colour, 1)
        nt.links.new(t.outputs['Color'], mix.inputs[6])
        nt.links.new(mix.outputs[2], b.inputs['Base Color'])
        if alpha:
            nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if normal is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = image(name + 'Normal', normal)
        t.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = strength
        nt.links.new(t.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    m.use_backface_culling = not double
    return m


# ---------------------------------------------------------------------------
# The person

class Person:
    def __init__(self, name):
        self.name = name
        self.s = s = PEOPLE[name]
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.v = H.shape(s['gender'], s['old'], s['ethnic'], s['weight'], s['muscle'], (*FRAME[s['gender']], *s['face'], *AWAKE, *(D.CHARM if PAINTED else ())))
        self.faces = {} if CROWD else {n: self.v + H.moved(t) for n, t in MORPHS.items()}  # before the legs are turned; only the head is used
        self.j = H.joints(self.v)
        self.size = 512 if CROWD else 1536
        self.eye = self.joint('eye.L')
        self.true = self.v, self.eye, self.joint('oris05')[1], self.joint('oris01')[1]  # what the skin maps are laid on
        self.natural = None
        if PAINTED:
            bones = {n for n in H.skel['bones'] if n == 'head' or self.under(n, 'head')}
            w = np.array([sum(x for b, x in H.weights[i].items() if b in bones) for i in range(len(self.v))])
            eye = self.eye
            how = D.smoother([f for f, _ in H.groups['body']], len(self.v), w, self.v, eye, (self.true[2] + self.true[3]) / 2)
            self.v = D.features(self.v, w, eye, name, how)
            self.faces = {n: D.features(v, w, eye, name, how) for n, v in self.faces.items()}
            self.j = H.joints(self.v)
            self.eye = self.joint('eye.L')
            self.straighten_legs()
            # hats, glasses and beards are made on the head while it is still small (small_head)
            self.grown = np.array([0, self.eye[1] - 0.85, self.eye[2] - 1.1]), D.HEAD[name]
            self.natural = self.v, self.faces, self.j, self.eye
            self.v = D.grow(self.v, w, *self.grown)
            self.faces = {n: D.grow(v, w, *self.grown) for n, v in self.faces.items()}
            self.j = {k: D.grow(p, w[H.skel['joints'][k]].mean(), *self.grown) for k, p in self.j.items()}
            self.eye = self.joint('eye.L')
        else:
            self.straighten_legs()

    def small_head(self, make, *args):
        """Makes something worn on the head at natural size and lets it grow along with a painted head."""
        if not self.natural:
            return make(*args)
        big = self.v, self.faces, self.j, self.eye
        self.v, self.faces, self.j, self.eye = self.natural
        o = make(*args)
        self.v, self.faces, self.j, self.eye = big
        pivot, k = self.grown
        at = bl(pivot)
        set_coords(o, at + (coords(o) - at) * k)
        for a in o.data.attributes:
            if a.name.startswith('k_'):
                d = np.empty(len(a.data) * 3, dtype=np.float32)
                a.data.foreach_get('vector', d)
                a.data.foreach_set('vector', d * k)
        return o

    def joint(self, bone, end='head'):
        return self.j[H.skel['bones'][bone][end]]

    def straighten_legs(self):
        """The base mesh stands with its feet apart; people stand with their legs under them."""
        bones = H.skel['bones']

        def chain(root):
            return {n for n in bones if n == root or self.under(n, root)}
        for side, sx in (('L', 1), ('R', -1)):
            for root, tip, want in ((f'upperleg01.{side}', f'lowerleg01.{side}', (0.0, -1, 0.0)), (f'lowerleg01.{side}', f'foot.{side}', (-sx * 0.02, -1, -0.04))):
                pivot = self.joint(root).copy()
                q = Vector(self.joint(tip) - pivot).rotation_difference(Vector(want))
                m = np.array(q.to_matrix())
                ankle = self.joint(f'foot.{side}').copy()
                shift = pivot + m @ (ankle - pivot) - ankle
                turned, moved = chain(root), chain(f'foot.{side}')
                turned = turned - moved
                for i, ws in H.weights.items():
                    a = sum(w for b, w in ws.items() if b in turned)
                    b = sum(w for n, w in ws.items() if n in moved)
                    if a + b:
                        p = self.v[i]
                        self.v[i] = p * (1 - a - b) + (pivot + m @ (p - pivot)) * a + (p + shift) * b
                done = set()
                for n in turned | moved:  # the feet keep level
                    for end in ('head', 'tail'):
                        k = bones[n][end]
                        if k in done or k == bones[root]['head']:
                            continue
                        done.add(k)
                        at_foot = n in moved or k == bones[f'foot.{side}']['head']
                        self.j[k] = self.j[k] + shift if at_foot else pivot + m @ (self.j[k] - pivot)

    @staticmethod
    def under(bone, root):
        p = H.skel['bones'][bone]['parent']
        while p:
            if p == root:
                return True
            p = H.skel['bones'][p]['parent']
        return False

    def asset(self, kind, name):
        return H.proxy(os.path.join(ASSETS, 'proxies', kind, name + '.json'), self.v)

    def keyed(self, o, at):
        """Keeps how far each vertex goes in every morph, in a layer that survives cutting; at(v) gives the positions for a face v."""
        rest = at(self.v)
        chin = self.joint('head')[1]
        for name, v in self.faces.items():
            p = at(v)
            # the head only: collars do not follow a face
            k = np.clip((rest[:, 1] - chin + 0.35) / 0.5, 0, 1)[:, None]
            a = o.data.attributes.new('k_' + name, 'FLOAT_VECTOR', 'POINT')
            a.data.foreach_set('vector', (bl(p - rest) * k).astype(np.float32).ravel())
        return o

    def keys(self, o):
        """Turns those layers into shape keys."""
        me = o.data
        rest = coords(o)
        layers = {}
        for name in self.faces:
            a = me.attributes.get('k_' + name)
            if a:
                d = np.empty(len(me.vertices) * 3, dtype=np.float32)
                a.data.foreach_get('vector', d)
                layers[name] = d.reshape(-1, 3)
                me.attributes.remove(a)
        if not layers:
            return
        o.shape_key_add(name='Basis', from_mix=False)
        for name, d in layers.items():
            o.shape_key_add(name=name, from_mix=False).data.foreach_set('co', (rest + d).ravel())

    def tex(self, kind, name):
        return os.path.join(ASSETS, 'proxies', kind, name + '.webp')

    # ---- skeleton

    def make_rig(self):
        arm = bpy.data.armatures.new('Rig')
        rig = bpy.data.objects.new('Rig', arm)
        bpy.context.scene.collection.objects.link(rig)
        select(rig)
        bpy.ops.object.mode_set(mode='EDIT')
        for n, b in H.skel['bones'].items():
            e = arm.edit_bones.new(n)
            e.head = bl(self.j[b['head']])
            e.tail = bl(self.j[b['tail']])
            if (e.tail - e.head).length < 1e-4:
                e.tail = e.head + Vector((0, 0, 0.01))
        for n, b in H.skel['bones'].items():
            if b['parent']:
                arm.edit_bones[n].parent = arm.edit_bones[b['parent']]
        bpy.ops.object.mode_set(mode='POSE')
        for pb in rig.pose.bones:
            pb.rotation_mode = 'QUATERNION'
        bpy.ops.object.mode_set(mode='OBJECT')
        self.rig = rig

    def turn(self, bone, r):
        pb = self.rig.pose.bones[bone]
        m = pb.matrix.copy()
        head = m.to_translation()
        pb.matrix = Matrix.Translation(head) @ r.to_matrix().to_4x4() @ Matrix.Translation(-head) @ m
        bpy.context.view_layer.update()

    def aim(self, bone, tip, target):
        """Turns a bone so that the way to the tip bone's head points along target."""
        p = self.rig.pose.bones
        cur = (p[tip].head - p[bone].head).normalized()
        self.turn(bone, cur.rotation_difference(Vector(target).normalized()))

    def lower_arms(self):
        for side, sx in (('L', 1), ('R', -1)):
            out = (sx * math.sin(ARM_OUT), 0.0, -math.cos(ARM_OUT))
            self.aim(f'upperarm01.{side}', f'lowerarm01.{side}', out)
            self.aim(f'lowerarm01.{side}', f'wrist.{side}', (sx * math.sin(ARM_OUT), -0.12, -math.cos(ARM_OUT)))
            p = self.rig.pose.bones
            # turn the forearm until the back of the hand faces outward and a little forward
            along = (p[f'wrist.{side}'].head - p[f'lowerarm01.{side}'].head).normalized()
            across = p[f'finger2-1.{side}'].head - p[f'finger5-1.{side}'].head
            across = (across - along * across.dot(along)).normalized()
            want = Vector((-sx * 0.25, -1, 0))
            want = (want - along * want.dot(along)).normalized()
            angle = math.atan2(along.dot(across.cross(want)), across.dot(want))
            for b, k in ((f'lowerarm01.{side}', 0.35), (f'lowerarm02.{side}', 0.35), (f'wrist.{side}', 0.3)):
                along = (p[f'wrist.{side}'].tail - p[f'wrist.{side}'].head).normalized() if b.startswith('wrist') else along
                self.turn(b, Quaternion(along, angle * k))
            self.aim(f'wrist.{side}', f'finger3-1.{side}', (sx * 0.02, -0.1, -1))
            # relaxed fingers: each joint curls toward the palm
            across = (p[f'finger2-1.{side}'].head - p[f'finger5-1.{side}'].head).normalized()
            for f in range(1, 6):
                for seg in (1, 2, 3):
                    n = f'finger{f}-{seg}.{side}'
                    a = math.radians(4 if f == 1 else (7, 13, 9)[seg - 1] + (f - 2) * 3)
                    self.turn(n, Quaternion(across, -a * sx))

    # ---- parts

    def make_body(self):
        s = self.s
        faces = H.groups['body']
        used = sorted({i for f, _ in faces for i in f})
        new = {i: n for n, i in enumerate(used)}
        self.body_ids = used
        tri_uv, tri_pos = [], []
        flat, eye, lip0, lip1 = self.true
        for f, t in faces:
            c = flat[f]
            if c[:, 1].min() > eye[1] - 1.8:
                for k in range(1, len(f) - 1):
                    tri_uv.append(H.uvs[[t[0], t[k], t[k + 1]]])
                    tri_pos.append(flat[[f[0], f[k], f[k + 1]]])
        mouth = (lip0 + lip1) / 2
        colour, normal = T.skin_maps(os.path.join(ASSETS, 'skins', s['skin'] + '.jpg'), self.size, np.array(tri_uv), np.array(tri_pos), eye,
                                     s.get('thanaka', 0), s.get('stubble', 0), mouth, brows=CROWD, seed=len(self.name),
                                     hair=self.hairline(), paint=s['old'] if PAINTED else None)
        tone = (0.434, 0.195, 0.091)
        mat = material('Skin', tuple(min(1, c / T.SKIN_MID) for c in tone), 0.56, colour, None if CROWD else normal[::2, ::2], 0.1 if PAINTED else 0.32)
        o = make_object('Body', bl(self.v[used]), [[new[i] for i in f] for f, _ in faces], [H.uvs[t] for _, t in faces],
                        [H.weights[i] for i in used], mat)
        return self.keyed(o, lambda v: v[used])

    def make_eyes(self):
        q = H.proxy(os.path.join(ASSETS, 'eye.json'), self.v)
        # leave out the clear cornea shell (its uvs sit on one empty corner of the map)
        q = keep_faces(q, lambda k: max(t[0] for t in q['uv'][k]) < 0.86 or min(t[1] for t in q['uv'][k]) > 0.14)
        px = T.load(os.path.join(ASSETS, 'textures', 'eye_brown.png'), 128 if CROWD else 512)
        lin = T.to_linear(px)
        lin = lin * np.array([0.72, 0.8, 0.8])  # dark brown irises, whites in the shade of the lids
        px = D.eye_map(512) if PAINTED else T.to_srgb(lin).astype(np.float32)
        return make_object('Eyes', bl(q['pos']), q['faces'], q['uv'], q['weights'], material('Eyes', (1, 1, 1), 0.12, px))

    def hairline(self):
        """Where the hair grows, for the soft shade under its edge."""
        name = 'ponytail01' if self.s['hair'] == 'bun' else self.s['hair']
        q = H.proxy(os.path.join(ASSETS, 'proxies', 'hair', name + '.json'), self.true[0])
        a = T.load(self.tex('hair', name), 512, 'RGBA')[..., 3]
        solid = {i for f, t in zip(q['faces'], q['uv']) for i, (u, v) in zip(f, t) if a[int((1 - v) % 1 * 511), int(u % 1 * 511)] > 0.5}
        return q['pos'][sorted(solid)]

    def make_hair(self, style, label):
        s = self.s
        size = 512 if CROWD else 1024
        name = 'ponytail01' if style == 'bun' else style
        q = self.asset('hair', name)
        tone = np.array([0.03, 0.024, 0.02]) / T.HAIR_MID
        if s.get('grey'):
            tone = tone * (1 - s['grey']) + np.array([0.52, 0.5, 0.47]) / T.HAIR_MID * s['grey']
        px = T.strands(self.tex('hair', name), size * 3 // 4)
        if PAINTED:
            px = D.strands(px)
            tone = tone * (1 - s.get('grey', 0)) * np.array([2.3, 1.7, 1.35]) + tone * s.get('grey', 0) * 1.25
        mat = material(label, tuple(np.clip(tone, 0, 1)), 0.5, px, alpha=True, double=True)
        whole = len(q['pos'])
        if style == 'bun':
            comp = parts(q['faces'], len(q['pos']))
            reach = {c: np.ptp(q['pos'][comp == c][:, 2]) * (q['pos'][comp == c][:, 1].min() > self.eye[1] - 1.4) for c in set(comp)}
            cap = max(reach, key=lambda c: (reach[c] > 1.2) * (comp == c).sum())
            stays = np.array(sorted({i for f in q['faces'] if comp[f[0]] == cap for i in f}))
            q = keep_faces(q, lambda k: comp[q['faces'][k][0]] == cap)  # the combed-back cap without the tail
            self.add_bun(q)
        else:
            stays = np.arange(whole)
        o = make_object(label, bl(q['pos']), q['faces'], q['uv'], q['weights'], mat)

        def at(v):  # the knot goes along with the back of the head
            p = H.proxy(os.path.join(ASSETS, 'proxies', 'hair', name + '.json'), v)['pos'][stays]
            return np.vstack([p, q['pos'][len(p):]]) if len(p) < len(q['pos']) else p
        return self.keyed(o, at)

    def add_bun(self, q):
        """A coiled knot of hair (ဆံထုံး) on the back of the head: one thick strand wound into a spiral dome."""
        # where the ponytail was tied: the rearmost point of the cap
        cap = q['pos']
        back = cap[np.argsort(cap[:, 2])[:12]].mean(axis=0)
        out = np.array([0, 0.28, -0.96])
        side = np.array([1.0, 0, 0])
        up = np.cross(side, out) * -1
        centre = back + out * -0.05
        turns, steps, ring = 2.6, 72, 10
        pos, rows = list(q['pos']), []
        rng = np.random.default_rng(5)
        for i in range(steps + 1):
            t = i / steps
            a = turns * 2 * math.pi * t
            r = 0.31 * (1 - t) ** 0.8 + 0.03
            thick = 0.135 * (1 - 0.35 * t) * min(1, 0.5 + t * 6)
            c = centre + (side * math.cos(a) + up * math.sin(a)) * r + out * (0.06 + 0.27 * t)
            radial = side * math.cos(a) + up * math.sin(a)
            row = []
            for k in range(ring):
                b = 2 * math.pi * k / ring
                w = 1 + 0.1 * math.sin(3 * b + a * 1.5) + rng.normal(0, 0.012)
                row.append(len(pos))
                pos.append(c + (radial * math.cos(b) + out * math.sin(b)) * thick * w)
                q['weights'].append({'head': 1.0})
            rows.append(row)
        # the strand map's long lock (u .49 to .53, v .1 to .45) runs along the coil
        for i in range(steps):
            for k in range(ring):
                k2 = (k + 1) % ring
                u = [abs((x / ring) * 2 - 1) * 0.035 + 0.468 for x in (k, k + 1)]
                f0, f1 = (i % 18) / 18, (i % 18 + 1) / 18
                v0, v1 = (0.13 + 0.26 * f for f in (f0, f1))
                q['faces'].append([rows[i][k], rows[i + 1][k], rows[i + 1][k2], rows[i][k2]])
                q['uv'].append([(u[0], v0), (u[0], v1), (u[1], v1), (u[1], v0)])
        q['pos'] = np.array(pos)

    def make_card(self, kind, name, label):
        q = self.asset(kind, name)
        px = T.load(self.tex(kind, name), 256, 'RGBA')
        px[..., :3] = 1
        grey = self.s.get('grey', 0) if label == 'Brows' else 0
        c = (0.02 + grey * 0.35, 0.015 + grey * 0.34, 0.012 + grey * 0.32)
        def at(v):
            p = H.proxy(os.path.join(ASSETS, 'proxies', kind, name + '.json'), v)['pos']
            if PAINTED and label == 'Brows':  # one bold stroke each
                for left in (p[:, 0] > 0, p[:, 0] <= 0):
                    c = p[left].mean(axis=0)
                    p[left] = c + (p[left] - c) * [1.0, 1.25, 1.0] + [0, 0.06, 0.02]
            return p
        if PAINTED and label == 'Lashes':  # drawn on the upper lids only
            q = keep_faces(q, lambda k: q['pos'][q['faces'][k]][:, 1].mean() > self.eye[1] - 0.02)
            stays = [int(np.argmin(((a0 - p) ** 2).sum(1))) for a0 in [self.asset(kind, name)['pos']] for p in q['pos']]
            whole, at = at, lambda v: whole(v)[stays]
        if PAINTED:
            px[..., 3] = np.clip(T.blur(px[..., 3], 2) * 1.7, 0, 1)
        o = make_object(label, bl(at(self.v)), q['faces'], q['uv'], q['weights'], material(label, c, 0.8, px, alpha=True, double=True))
        return self.keyed(o, at)

    def make_teeth(self):
        q = self.asset('teeth', 'teeth_base')
        return make_object('Teeth', bl(q['pos']), q['faces'], q['uv'], q['weights'], material('Teeth', (0.72, 0.68, 0.6), 0.25, T.load(self.tex('teeth', 'teeth_base'), 128)))

    def make_whiskers(self, label, grey):
        """A moustache or a short beard: three thin layers of strands over the skin of the lip or chin, each a little further out."""
        lip = self.joint('oris05')[1], self.joint('oris01')[1]
        top, low = max(lip), min(lip)
        nose = top + 0.3
        skin = [f for f, _ in H.groups['body']]
        p = self.v
        front = self.eye[2] - 1.0
        if label == 'Moustache':
            x1, y0, y1 = 0.42, low - 0.1, nose
        else:
            chin = p[self.body_ids]
            chin = chin[(np.abs(chin[:, 0]) < 0.1) & (chin[:, 2] > self.eye[2] + 0.02) & (chin[:, 1] < low) & (chin[:, 1] > low - 0.75)][:, 1].min()
            x1, y0, y1 = 0.6, chin - 0.1, top + 0.12
            front = self.eye[2] - 0.5
            grey = min(1, grey * 1.4)
        faces = [f for f in skin if (c := p[f].mean(axis=0))[2] > front and abs(c[0]) < x1 and y0 < c[1] < y1]
        # not the inside of the mouth
        mid = [f for f in faces if np.cross(p[f[1]] - p[f[0]], p[f[2]] - p[f[0]])[2] > -0.002]
        used = sorted({i for f in mid for i in f})
        new = {i: n for n, i in enumerate(used)}
        nrm = np.zeros((len(used), 3))
        for f in mid:
            n = np.cross(p[f[1]] - p[f[0]], p[f[2]] - p[f[0]])
            for i in f:
                nrm[new[i]] += n
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
        pos, fs, uv, ws = [], [], [], []
        for k, lift in enumerate((0.012, 0.035, 0.06)):
            off = len(pos)
            pos += list(p[used] + nrm * lift)
            ws += [H.weights[i] for i in used]
            for f in mid:
                fs.append([new[i] + off for i in f])
                # a third of the map for every layer, seen from the front
                uv.append([((k + np.clip((p[i][0] + x1) / (2 * x1), 0.01, 0.99)) / 3, np.clip((p[i][1] - y0) / (y1 - y0), 0.01, 0.99)) for i in f])
        px = T.whiskers(label == 'Beard', (top - y0) / (y1 - y0), (low - y0) / (y1 - y0), 7)
        tone = np.array([0.03, 0.024, 0.02]) * (1 - grey) + np.array([0.6, 0.58, 0.55]) * grey
        o = make_object(label, bl(np.array(pos)), fs, uv, ws, material(label, tuple(tone), 0.75, px, alpha=True, double=True))
        return self.keyed(o, lambda v: np.vstack([v[used] + nrm * h for h in (0.012, 0.035, 0.06)]))

    def solid(self, label, strips, mat, bone='head', uvs=None):
        """A mesh from grids of points (rows of equal length), all on one bone."""
        pos, faces, uv = [], [], []
        for rows in strips:
            off, w = len(pos), len(rows[0])
            pos += [p for r in rows for p in r]
            for r in range(len(rows) - 1):
                for k in range(w - 1):
                    faces.append([off + r * w + k, off + r * w + k + 1, off + (r + 1) * w + k + 1, off + (r + 1) * w + k])
                    uv.append([(x / (w - 1) * 3, y / max(1, len(rows) - 1)) for x, y in ((k, r), (k + 1, r), (k + 1, r + 1), (k, r + 1))])
        names = bone if isinstance(bone, list) else [bone] * len(pos)
        return make_object(label, bl(np.array(pos)), faces, uv, [{b: 1.0} for b in names], mat)

    @staticmethod
    def tube(line, r, seg=6):
        """Rings round a line of points."""
        line = np.array(line, dtype=float)
        rows = []
        for i, c in enumerate(line):
            d = line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]
            d /= np.linalg.norm(d)
            a = np.cross(d, (0.13, 0.9, 0.31))
            a /= np.linalg.norm(a)
            b = np.cross(d, a)
            rows.append([c + (a * math.cos(t) + b * math.sin(t)) * r for t in np.linspace(0, 2 * math.pi, seg + 1)])
        return rows

    def make_glasses(self):
        e = self.eye
        bridge = self.v[self.body_ids]
        bridge = bridge[(np.abs(bridge[:, 0]) < 0.06) & (np.abs(bridge[:, 1] - e[1]) < 0.12)][:, 2].max()
        z = bridge + 0.04
        r, strips = 0.28 if PAINTED else 0.235, []
        z += 0.05 * PAINTED
        side = np.abs(self.v[self.body_ids][np.abs(self.v[self.body_ids][:, 1] - e[1]) < 0.15][:, 0]).max()
        ear = e[2] - 0.95
        for sx in (1, -1):
            c = np.array([sx * (abs(e[0]) + 0.01), e[1] - 0.03, z])
            ring = [c + np.array([math.cos(a) * r * 1.06, math.sin(a) * r * 0.92, -0.05 * sx * math.cos(a)]) for a in np.linspace(0, 2 * math.pi, 25)]
            strips.append(self.tube(ring, 0.014))
            out = c + np.array([sx * r * 1.06, 0.06, -0.05])
            strips.append(self.tube([out, (sx * (side - 0.06), out[1] + 0.02, out[2] - 0.2), (sx * (side - 0.03), out[1] + 0.02, ear + 0.35), (sx * (side - 0.06), out[1] - 0.08, ear)], 0.013))
        gap = abs(e[0]) + 0.01 - r * 1.06
        strips.append(self.tube([(gap, e[1] + 0.03, z), (0, e[1] + 0.07, z + 0.03), (-gap, e[1] + 0.03, z)], 0.013))
        return self.solid('Glasses', strips, material('Glasses', (0.035, 0.022, 0.016), 0.25, double=True))

    def make_gaungbaung(self):
        """ခေါင်းပေါင်း: a length of silk wound round the head, with the loose end standing out over the right ear."""
        e = self.eye
        crown = self.v[self.body_ids][:, 1].max()
        seg = 48
        strips, rows = [], []
        y0, y1 = e[1] + 0.46, crown - 0.1
        levels = [(0.0, 0.1), (0.0, 0.17), (0.12, 0.22), (0.3, 0.24), (0.5, 0.22), (0.7, 0.22), (0.9, 0.2), (1.0, 0.14)]
        band = None
        for t, pad in levels:
            th, rad, cz = self.outline(y0 + (y1 - y0) * t, pad, seg)
            # wound, not fitted: it goes up nearly straight from the brow
            band = rad if band is None else np.maximum(rad, band * (0.995 if t < 0.95 else 0.96))
            rad = band
            row = []
            for k in range(seg + 1):
                a = th[k % seg]
                back = 0.5 - 0.5 * math.cos(a)  # lower behind
                fold = (0.04 * math.sin(a * 3 + t * 11) + 0.02 * math.sin(a * 5 - t * 14)) * (1 if pad > 0.18 else 0)
                r = rad[k % seg] + fold
                row.append([math.sin(a) * r, y0 + (y1 - y0) * t - 0.2 * back * (1 - t) + 0.05 * math.sin(a * 2 + 0.5) * t, cz + math.cos(a) * r])
            rows.append(row)
        last = np.array(rows[-1])
        mid = last.mean(axis=0)
        for s_, up in ((0.8, 0.09), (0.45, 0.16), (0.02, 0.19)):
            rows.append([mid + (q - mid) * np.array([s_, 0, s_]) + np.array([0, q[1] - mid[1] + up, 0]) for q in last])
        strips.append(rows)
        # the loose end: a folded leaf of cloth
        root = np.array([min(q[0] for q in rows[3]) + 0.06, y0 + 0.25, mid[2] + 0.1])
        leaf = []
        for i in range(9):
            t = i / 8
            w = 0.5 * math.sin(math.pi * min(1, 0.2 + t * 0.72)) ** 0.8
            c = root + np.array([-0.5 * t, 0.7 * t - 0.25 * t * t, -0.3 * t])
            leaf.append([c + np.array([0.05 * math.cos(3 * u), 0.28 * u * (1 - 0.5 * t), w * u]) for u in np.linspace(-1, 1, 7)])
        strips.append(leaf)
        colour, normal = T.plain_cloth(256, 5)
        return self.solid('Gaungbaung', strips, material('Gaungbaung', (1, 1, 1), 0.42, colour, normal, 0.5, double=True))

    def make_flower(self):
        """A spray of jasmine and a red blossom beside the knot."""
        cap = self.asset('hair', 'ponytail01')['pos']
        back = self.v[self.body_ids]
        head = back[back[:, 1] > self.eye[1]]
        at = np.array([-0.62, self.eye[1] + 0.35, self.eye[2] - 1.35])
        tree = BVHTree.FromPolygons([tuple(x) for x in self.v], [f for f, _ in H.groups['body']])
        del cap, head
        rng = np.random.default_rng(4)
        strips = []
        for i in range(9):
            c = at + np.array([rng.normal(0, 0.05), 0.24 - i * 0.075, -0.02 - 0.03 * (i % 3)])
            hit, n, _, _ = tree.find_nearest(Vector(c))
            n = np.array(n)
            c = np.array(hit) + n * 0.17
            u = np.cross(n, (0, 1, 0))
            u /= np.linalg.norm(u)
            w = np.cross(n, u)
            for k in range(5):
                a = 2 * math.pi * k / 5 + i
                d = u * math.cos(a) + w * math.sin(a)
                e = np.cross(n, d)
                r = 0.085
                strips.append([[c - e * 0.01, c, c + e * 0.01], [c + d * r * 0.6 + n * 0.02 - e * 0.04, c + d * r * 0.6 + n * 0.035, c + d * r * 0.6 + n * 0.02 + e * 0.04], [c + d * r + n * 0.05 - e * 0.008, c + d * r + n * 0.05, c + d * r + n * 0.05 + e * 0.008]])
        return self.solid('Flower', strips, material('Flower', (0.9, 0.87, 0.78), 0.7, double=True))

    def make_sandals(self):
        """ညှပ်ဖိနပ်: a flat sole cut to the foot, and the two straps from between the toes."""
        strips, bones = [], []
        for side, sx in (('L', 1), ('R', -1)):
            ids = [i for i in self.body_ids if self.v[i][0] * sx > 0 and any(b.startswith(('foot', 'toe')) for b in H.weights[i])]
            p = self.v[ids]
            floor = p[:, 1].min()
            low = p[p[:, 1] < floor + 0.35]
            c = np.array([(low[:, 0].max() + low[:, 0].min()) / 2, 0, (low[:, 2].max() + low[:, 2].min()) / 2])
            q = low[:, [0, 2]] - c[[0, 2]]
            th = np.linspace(0, 2 * math.pi, 29)
            d = np.stack([np.sin(th), np.cos(th)], axis=1)
            sup = (q @ d.T).max(axis=0) + 0.05
            cs = d @ d.T
            with np.errstate(divide='ignore', invalid='ignore'):
                r = np.where(cs > 0.05, sup[None, :] / cs, np.inf).min(axis=1)
            edge = lambda k, y: [np.array([c[0] + d[i][0] * r[i] * k, y, c[2] + d[i][1] * r[i] * k]) for i in range(29)]
            sole = [edge(0.01, floor + 0.01), edge(0.97, floor + 0.01), edge(1.0, floor - 0.01), edge(1.0, floor - 0.13), edge(0.96, floor - 0.15), edge(0.01, floor - 0.15)]
            strips.append(sole)
            tree = BVHTree.FromPolygons([tuple(x) for x in self.v], [f for f, _ in H.groups['body']])
            toe = np.array([c[0] - sx * 0.12, 0, c[2] + (low[:, 2].max() - c[2]) * 0.62])
            for s2 in (1, -1):
                end = np.array([c[0] + s2 * sx * 0.42, 0, c[2] - 0.1])
                line = []
                for t in np.linspace(0, 1, 8):
                    g = toe * (1 - t) + end * t
                    hit = tree.ray_cast(Vector((g[0], floor + 1.2, g[2])), Vector((0, -1, 0)))[0]
                    y = max(hit[1] if hit else floor, floor) + 0.02
                    line.append((g[0], floor if t == 1 else y, g[2]))
                strips.append([[np.array(a) + np.array([0, 0, -0.045]), np.array(a) + np.array([0, 0.018, 0]), np.array(a) + np.array([0, 0, 0.045])] for a in line])
            n = len(sole) * 29 + 2 * 8 * 3
            bones += [f'foot.{side}'] * n
        return self.solid('Sandals', strips, material('Sandals', (0.06, 0.035, 0.03), 0.7, double=True), bones)

    def make_top(self):
        """The shirt, blouse or tee: cut from the CC0 garment, eased, sleeves at the wanted length."""
        s = self.s
        kind = s['top']
        q = self.asset('clothes', GARMENT[kind])
        comp = parts(q['faces'], len(q['pos']))
        upper = max(set(comp), key=lambda c: q['pos'][comp == c][:, 1].max())
        q = keep_faces(q, lambda k: comp[q['faces'][k][0]] == upper)
        fold, stand = collar_pieces(q)
        if s.get('collar') == 'stand':
            # a Burmese eingyi (အင်္ကျီ) has a small standing collar, no fold
            q = keep_faces(q, lambda k: k not in fold)
        file = self.tex('clothes', GARMENT[kind])
        size = 1024
        if s['cloth'] == 'stripe':
            colour = T.stripe_cloth(file, size)
        elif s['cloth'] == 'print':
            colour = T.printed_cloth(size, 7)
        else:
            colour = np.clip(0.9 + (T.noise(size, 340, 4)[..., None] - 0.5) * 0.07, 0, 1).repeat(3, -1).astype(np.float32)
        if PAINTED and s['cloth'] != 'print':
            colour = D.check(size, 4) if kind == 'shirt' else D.cloth(size, 4)
        folds = None if CROWD else T.load(file.replace('.webp', '_normal.webp'), size // 2)
        mat = material('Shirt', (1, 1, 1), 0.86, None if CROWD and s['cloth'] == 'plain' else colour, folds, 0.8, double=True)
        o = make_object('Shirt', bl(q['pos']), q['faces'], q['uv'], q['weights'], mat)
        self.ease(o, 0.007 if kind in ('shirt', 'taikpon') else 0.004)
        self.cut_sleeves(o, s['sleeve'])
        return o

    def make_jacket(self, shirt):
        """Taikpon (တိုက်ပုံ): a straight collarless jacket, open down the front, over the shirt."""
        o = shirt.copy()
        o.data = shirt.data.copy()
        o.name = o.data.name = 'Jacket'
        bpy.context.scene.collection.objects.link(o)
        size = 1024
        colour, _ = T.plain_cloth(256, 8)
        o.data.materials.clear()
        o.data.materials.append(material('Jacket', (1, 1, 1), 0.72, None if CROWD else colour, double=True))
        uv = o.data.uv_layers[0].data
        for u in uv:
            u.uv = u.uv * (size / 256 * 3)
        neck = bl(self.joint('neck01'))
        slice_mesh(o, (0, 0, neck[2] + 0.004), (0, -0.4, 1), lambda c: c.z > neck[2] - 0.12 and abs(c.x) < 0.14)
        self.ease(o, 0.01)
        front = neck[1] - 0.02
        for sx in (1, -1):
            slice_mesh(o, (sx * 0.034, 0, neck[2] - 0.1), (-sx, 0, 0.13), lambda c: c.y < front and -0.0001 < c.x * sx < 0.09)
        self.cut_sleeves(o, 1.88)
        self.sew_sleeves(o, 1.84)
        # cut longer than the shirt
        p = coords(o)
        low = p[:, 2].min()
        p[:, 2] -= 0.04 * np.clip((low + 0.2 - p[:, 2]) / 0.2, 0, 1) * (np.abs(p[:, 0]) < 0.2)
        set_coords(o, p)
        return o

    def ease(self, o, by):
        """Lets a garment out along its normals, less near the neck so the collar stays put."""
        p = coords(o)
        n = np.empty(len(o.data.vertices) * 3)
        o.data.vertices.foreach_get('normal', n)
        n = n.reshape(-1, 3)
        neck = bl(self.joint('neck01'))
        d = np.linalg.norm(p - neck, axis=1)
        k = np.clip((d - 0.09) / 0.08, 0, 1)
        set_coords(o, p + n * (by * k)[:, None])

    def cut_sleeves(self, o, length):
        """length 0 at the shoulder, 1 at the elbow, 2 at the wrist (as sewn)."""
        if length >= 2:
            return
        for side, sx in (('L', 1), ('R', -1)):
            a, b, c = (bl(self.joint(f'{n}.{side}')) for n in ('upperarm01', 'lowerarm01', 'wrist'))
            p, d = (a + (b - a) * length, b - a) if length < 1 else (b + (c - b) * (length - 1), c - b)
            d = d / np.linalg.norm(d)
            slice_mesh(o, tuple(p), tuple(d), lambda f: f.x * sx > a[0] * sx + 0.03)

    def sew_sleeves(self, o, end):
        """Closes the slit that a shirt sleeve has above its cuff."""
        bm = bmesh.new()
        bm.from_mesh(o.data)
        for side, sx in (('L', 1), ('R', -1)):
            b, c = (Vector(bl(self.joint(f'{n}.{side}'))) for n in ('lowerarm01', 'wrist'))
            d = c - b
            vs = [v for v in bm.verts if v.is_boundary and v.co.x * sx > b.x * sx - 0.05 and (v.co - b).dot(d) / d.length_squared < end - 1]
            bmesh.ops.remove_doubles(bm, verts=vs, dist=0.014)
        bm.to_mesh(o.data)
        bm.free()

    def outline(self, y, pad, seg):
        """The convex outline of the body at a height (dm), as radii by angle, and its centre depth."""
        ids = self.body_ids
        p = self.v[ids]
        x_max = 2.6
        reach = 0.18
        while True:  # the shins have few edge loops
            band = p[(abs(p[:, 1] - y) < reach) & (abs(p[:, 0]) < x_max)][:, [0, 2]]
            if len(band) >= 16:
                break
            reach += 0.1
        cz = (band[:, 1].max() + band[:, 1].min()) / 2
        q = band - np.array([0, cz])
        th = np.linspace(-math.pi, math.pi, seg, endpoint=False)
        d = np.stack([np.sin(th), np.cos(th)], axis=1)
        support = (q @ d.T).max(axis=0) + pad  # support function of the hull
        # radius of the hull along each direction
        cosines = d @ d.T
        with np.errstate(divide='ignore', invalid='ignore'):
            r = np.where(cosines > 0.05, support[None, :] / cosines, np.inf).min(axis=1)
        return th, r, cz

    def make_longyi(self):
        """
        One wide cloth wrapped round the waist with an overlap, held at the waist
        and let fall. Men fold the spare cloth in front, women tuck it at the side.
        """
        s = self.s
        man = s['gender'] == 'male'
        hip = self.joint('upperleg01.L')[1]
        top = hip + (0.95 if man else 1.35)
        bottom = self.joint('foot.L')[1] + (0.34 if man else 0.12)
        cols, rows = 140, 52
        wrap = 2 * math.pi + 1.9
        start = -0.85 if man else 1.0  # where the outer edge lies, from the front
        flare = 0.3 if man else 0.08
        pos, grid = [], []
        widest = None
        for r in range(rows):
            t = r / (rows - 1)
            y = top + (bottom - top) * t
            th, rad, cz = self.outline(max(y, bottom + 0.4), 0.16, 90)
            widest = rad if widest is None or y > hip - 1.2 else np.maximum(widest * 0.985, rad)
            use = widest if y < hip + 0.2 else rad
            row = []
            for c in range(cols):
                a = start - wrap * c / (cols - 1)
                lay = 1 - c / (cols - 1)  # 1 on the outer end
                base = np.interp((a + math.pi) % (2 * math.pi) - math.pi, np.append(th, math.pi), np.append(use, use[0]))
                fall = min(1, max(0, (t - 0.02) / 0.55))
                pleat = 0.0
                if man:
                    near = math.exp(-(((a + math.pi) % (2 * math.pi) - math.pi) / 0.75) ** 2)
                    pleat = 0.13 * near * math.sin(a * 11) * (0.35 + 0.65 * fall)
                pleat += 0.035 * fall * math.sin(a * 7 + 1.3) + 0.03 * fall * math.sin(a * 13 + 0.4)
                rr = base + 0.11 * lay * (1 if lay > 0.5 else 0.6) + flare * fall * (0.55 + 0.45 * math.cos(a) ** 2) + pleat
                pos.append([math.sin(a) * rr, y, cz + math.cos(a) * rr])
                row.append(len(pos) - 1)
            grid.append(row)
        pos = np.array(pos)
        # cloth width in metres along the hip row, so that the pattern keeps its size
        hp = pos[grid[12]]
        along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(hp, axis=0), axis=1))]) * SCALE
        tile = 0.3 if s['bottom'] == 'check' else 0.36
        faces, uv = [], []
        for r in range(rows - 1):
            for c in range(cols - 1):
                faces.append([grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]])  # facing out
                h0, h1 = ((bottom - top) * SCALE * x / (rows - 1) for x in (r, r + 1))
                uv.append([(along[c] / tile, h0 / tile), (along[c + 1] / tile, h0 / tile), (along[c + 1] / tile, h1 / tile), (along[c] / tile, h1 / tile)])
        size = 256 if CROWD else 512
        colour, normal = (T.check_cloth if s['bottom'] == 'check' else T.flower_cloth)(size, sum(map(ord, self.name)))
        mat = material('Longyi', (1, 1, 1), 0.82, colour, None if CROWD else normal, 0.6, double=True)
        o = make_object('Longyi', bl(pos), faces, uv, [{}] * len(pos), mat)
        pin = o.vertex_groups.new(name='pin')
        for r in range(4):
            pin.add(grid[r], (1, 1, 0.7, 0.3)[r], 'REPLACE')
        self.longyi_y = (top, bottom)
        return o

    def longyi_weights(self, o):
        """Pelvis at the waist, then the two legs, shared smoothly across the front and back."""
        hip = self.joint('upperleg01.L')
        knee = self.joint('lowerleg01.L')
        o.vertex_groups.clear()
        g = {n: o.vertex_groups.new(name=n) for n in ('spine05', 'pelvis.L', 'pelvis.R', 'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R')}
        for i, p in enumerate(coords(o)):
            x, y = p[0] / SCALE, p[2] / SCALE
            leg = np.clip((hip[1] + 0.35 - y) / 1.7, 0, 1)
            leg = leg * leg * (3 - 2 * leg)
            shin = np.clip((knee[1] + 0.7 - y) / 1.6, 0, 1)
            shin = 0.8 * shin * shin * (3 - 2 * shin)
            left = np.clip(0.5 + x / 2.3, 0, 1)
            left = left * left * (3 - 2 * left)
            w = {'spine05': (1 - leg) * 0.5, 'pelvis.L': (1 - leg) * 0.5 * left, 'pelvis.R': (1 - leg) * 0.5 * (1 - left)}
            for side, k in (('L', left), ('R', 1 - left)):
                w[f'upperleg01.{side}'] = leg * k * (1 - shin)
                w[f'lowerleg01.{side}'] = leg * k * shin
            for n, k in w.items():
                if k > 0.002:
                    g[n].add([i], float(k), 'REPLACE')

    def make_hat(self):
        """ခမောက်: a wide cone of split bamboo with a bound rim and a cloth tie under the chin."""
        top = self.joint('head', 'tail')
        cx, cz = 0.0, self.eye[2] - 0.95
        crown = max(self.v[self.body_ids][:, 1].max(), top[1]) - 0.22 + 0.13 * PAINTED
        seg = 48
        prof = [(0.02, 0.62), (0.3, 0.5), (0.7, 0.3), (1.2, 0.06), (1.8, -0.2), (2.4, -0.43), (2.85, -0.58), (2.9, -0.64), (2.84, -0.66)]
        prof += [(2.4, -0.5), (1.8, -0.27), (1.2, -0.02), (0.7, 0.2), (0.02, 0.5)]
        if PAINTED:  # a smaller brim, or it is an umbrella on a head this size
            prof = [(a * 0.8, b) for a, b in prof]
        pos, faces, uv = [], [], []
        for r, (rad, h) in enumerate(prof):
            for k in range(seg):
                a = 2 * math.pi * k / seg
                wob = 0.012 * math.sin(a * 3 + 1) * rad
                pos.append([cx + math.sin(a) * rad, crown + h + wob - 0.05, cz + math.cos(a) * rad])
        for r in range(len(prof) - 1):
            for k in range(seg):
                k2 = (k + 1) % seg
                faces.append([r * seg + k, (r + 1) * seg + k, (r + 1) * seg + k2, r * seg + k2])
                a, b = prof[r][0] * 0.9, prof[r + 1][0] * 0.9
                uv.append([(k / seg * 8, -a), (k / seg * 8, -b), ((k + 1) / seg * 8, -b), ((k + 1) / seg * 8, -a)])
        colour, normal = T.bamboo(256 if CROWD else 512, 3)
        o = make_object('Hat', bl(np.array(pos)), faces, uv, [{'head': 1.0}] * len(pos),
                        material('Hat', (1, 1, 1), 0.78, colour, None if CROWD else normal, 0.9, double=True))
        return o

    def make_tie(self):
        """The hat's cotton tie: from the hat over the cheeks, in front of the ears, to a knot under the chin."""
        p = self.v[self.body_ids]
        face = p[(np.abs(p[:, 0]) < 0.12) & (p[:, 2] > self.eye[2] - 0.3) & (p[:, 1] > self.eye[1] - 2)]
        chin_y = face[:, 1].min()
        pts = []
        ear_z = self.eye[2] - 0.95
        tree = BVHTree.FromPolygons([tuple(x) for x in self.v], [f for f, _ in H.groups['body']])
        for k in range(29):
            a = math.pi * (k / 28)  # over one cheek, under the chin, up the other
            y = self.eye[1] + 1.0 - math.sin(a) * (self.eye[1] + 1.0 - chin_y + 0.06)
            x = math.cos(a) * 1.4
            z = ear_z + 0.2 + 0.55 * math.sin(a)
            centre = Vector((0, max(y, chin_y + 0.4), z))
            d = Vector((x, min(0, y - centre.y) - 1e-3, 0)).normalized()
            hit = tree.ray_cast(centre + d * (0.9 + 1.6 * abs(d.x)), -d)[0]
            pts.append(np.array(hit if hit else centre + d * 0.75) + np.array(d) * 0.03)
        for _ in range(3):
            pts = [pts[0]] + [(pts[i - 1] + 2 * pts[i] + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
        pos, faces, uv = [], [], []
        for i, c in enumerate(pts):
            for w in (-0.045, 0.045):
                pos.append(c + np.array([0, 0, w]))
            if i:
                b = 2 * i
                faces.append([b - 2, b, b + 1, b - 1])
                uv.append([(0, 0)] * 4)
        ids = self.body_ids
        near = [ids[int(np.argmin(((p - c) ** 2).sum(axis=1)))] for c in pos]
        head = [{'head': 1.0} if i < 12 or i > 46 else H.weights[n] for i, n in enumerate(near)]
        return make_object('HatTie', bl(np.array(pos)), faces, uv, head, material('HatTie', (0.16, 0.05, 0.035), 0.9, double=True))

    def make_buttons(self, garment, rows, dark):
        """Buttons (or the taikpon's cloth knots) down the front edge."""
        tree = BVHTree.FromObject(garment, bpy.context.evaluated_depsgraph_get())
        neck = bl(self.joint('neck01'))
        p = coords(garment)
        front = p[(np.abs(p[:, 0]) < 0.06) & (p[:, 1] < neck[1])]
        hi, lo = front[:, 2].max() - 0.05, front[:, 2].min() + 0.06
        pos, faces, uv, weights = [], [], [], []
        groups = {g.index: g.name for g in garment.vertex_groups}
        for z in np.linspace(hi, lo, rows):
            for x in ((0.0,) if not dark else (0.034, -0.034)):
                hit, nrm, face, _ = tree.ray_cast(Vector((x + (0.012 if not dark else 0), -1, z)), Vector((0, 1, 0)))
                if hit is None:
                    continue
                vi = garment.data.polygons[face].vertices[0]
                w = {groups[g.group]: g.weight for g in garment.data.vertices[vi].groups if g.group in groups}
                if nrm.y > 0:
                    nrm = -nrm
                e1 = nrm.orthogonal().normalized()
                e2 = nrm.cross(e1)
                base = len(pos)
                size = 0.0055 if not dark else 0.0065
                seg = 10
                for rad, h in ((1.0, 0.0), (1.0, 0.45), (0.75, 0.6), (0.0, 0.5 if not dark else 0.95)):
                    for k in range(seg):
                        a = 2 * math.pi * k / seg
                        pos.append(np.array(hit + (e1 * math.cos(a) + e2 * math.sin(a)) * size * rad + nrm * size * h))
                        weights.append(w)
                for r in range(3):
                    for k in range(seg):
                        k2 = (k + 1) % seg
                        faces.append([base + r * seg + k, base + r * seg + k2, base + (r + 1) * seg + k2, base + (r + 1) * seg + k])
                        uv.append([(0, 0)] * 4)
        c = (0.7, 0.66, 0.58) if not dark else (0.09, 0.06, 0.04)
        return make_object('Buttons', np.array(pos), faces, uv, weights, material('Buttons', c, 0.35 if not dark else 0.8))

    # ---- draping

    def drape(self, jobs, frames=75, lower=38):
        frames = 3 if '--quick' in FLAGS else frames  # for a look at the face
        """
        Runs the cloth simulation while the arms come down. jobs is a list of
        (object, pin group, settings); everything collides with the body and with
        the garments listed before it.
        """
        sc = bpy.context.scene
        sc.frame_start, sc.frame_end = 1, frames
        sc.render.fps = 25
        for o, pin, kw in jobs:
            m = o.modifiers.new('Cloth', 'CLOTH')
            c = m.settings
            c.quality = kw.get('quality', 7)
            c.mass = kw.get('mass', 0.2)
            c.air_damping = 1.5
            c.tension_stiffness = kw.get('stretch', 18)
            c.compression_stiffness = kw.get('stretch', 18) * 0.7
            c.shear_stiffness = kw.get('shear', 5)
            c.bending_stiffness = kw.get('bend', 0.12)
            c.tension_damping = c.compression_damping = 8
            c.shear_damping = 6
            c.bending_damping = 0.6
            c.vertex_group_mass = pin
            c.pin_stiffness = 4
            m.collision_settings.collision_quality = 3
            m.collision_settings.distance_min = 0.0035
            m.collision_settings.use_self_collision = kw.get('self', False)
            m.collision_settings.self_distance_min = 0.003
            m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
            if kw.get('collide'):
                k = modifier(o, 'Collision', 'COLLISION')
                o.collision.thickness_outer = 0.003
                o.collision.cloth_friction = 3
                del k
        for f in range(1, frames + 1):
            sc.frame_set(f)
        for o, _, _ in jobs:
            apply_all(o)

    def finish_pose(self, objects):
        """Makes the lowered arms the rest pose for the skeleton and every mesh."""
        for o in objects:
            if any(m.type == 'ARMATURE' for m in o.modifiers):
                for m in [m for m in o.modifiers if m.type != 'ARMATURE']:
                    o.modifiers.remove(m)
                apply_all(o)
        self.rig.animation_data_clear()
        select(self.rig)
        bpy.ops.object.mode_set(mode='POSE')
        bpy.ops.pose.armature_apply(selected=False)
        bpy.ops.object.mode_set(mode='OBJECT')

    def push_out(self, o, inner, gap):
        """Moves cloth that ended up inside a layer below back outside it."""
        dg = bpy.context.evaluated_depsgraph_get()
        tree = BVHTree.FromObject(inner, dg)
        p = coords(o)
        for i in range(len(p)):
            q = Vector(p[i])
            hit, n, _, d = tree.find_nearest(q, 0.05)
            if hit is None:
                continue
            s = (q - hit).dot(n)
            if s < gap and (s > 0 or d < 0.03):
                p[i] = np.array(hit + n * gap)
        set_coords(o, p)

    def hang_over(self, o, inner, gap):
        """Starts a shirt's skirt outside the longyi's waist, whatever the two sizes are."""
        q = coords(inner)
        top = q[:, 2].max()
        cy = (q[:, 1].max() + q[:, 1].min()) / 2
        a = np.arctan2(q[:, 0], q[:, 1] - cy)
        r = np.hypot(q[:, 0], q[:, 1] - cy)
        p, new = coords(o), []
        for i in range(len(p)):
            x, y, z = p[i]
            k = min(1, (top + 0.05 - z) / 0.05)
            if k <= 0 or abs(x) > 0.24:
                continue
            here = math.atan2(x, y - cy)
            near = (np.abs(q[:, 2] - min(z, top)) < 0.025) & (np.abs((a - here + math.pi) % (2 * math.pi) - math.pi) < 0.12)
            if not near.any():
                continue
            rad = math.hypot(x, y - cy)
            want = r[near].max() + gap
            if rad < want:
                new.append((i, want, rad, here, k))
        # layers of the same garment (the button placket) keep their distance from each other
        if new:
            z = np.array([p[i][2] for i, *_ in new])
            an = np.array([n[3] for n in new])
            ra = np.array([n[2] for n in new])
            for i, want, rad, here, k in new:
                m = (np.abs(z - p[i][2]) < 0.03) & (np.abs(an - here) < 0.12)
                g = 1 + ((want + rad - ra[m].min()) / rad - 1) * k
                p[i][0], p[i][1] = p[i][0] * g, cy + (p[i][1] - cy) * g
        set_coords(o, p)

    def smooth(self, o, factor, times):
        """Relaxes a garment; hems and cuffs only along their own line, so they stay long but lose their notches."""
        waist = bl(self.joint('upperleg01.L'))[2] + 0.12
        neck = Vector(bl(self.joint('neck01')))
        bm = bmesh.new()
        bm.from_mesh(o.data)
        vs = [v for v in bm.verts if not v.is_boundary]
        for _ in range(times):
            bmesh.ops.smooth_vert(bm, verts=vs, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        rim = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in bm.verts if v.is_boundary}
        for _ in range(8 if times else 0):
            new = {v: v.co.lerp((n[0].co + n[1].co) / 2, 0.5) for v, n in rim.items()
                   if len(n) == 2 and (n[0].co - v.co).angle(n[1].co - v.co, 0) > (1.9 if (v.co - neck).length < 0.2 and v.co.z > waist else 0.25)}
            for v, c in new.items():
                v.co = c
        bm.to_mesh(o.data)
        bm.free()

    def hem(self, o, width, thick):
        """Turns the open edges in, so hems, cuffs and necklines have a thickness."""
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.normal_update()
        layer = bm.loops.layers.uv.active
        edges = [e for e in bm.edges if e.is_boundary]
        inward = defaultdict(Vector)
        for e in edges:
            p, q = e.verts
            axis = (q.co - p.co).normalized()
            d = e.link_faces[0].calc_center_median() - (p.co + q.co) / 2
            d = (d - axis * d.dot(axis)).normalized()
            for v in e.verts:
                inward[v] += d
        rows = {}
        for v, d in inward.items():
            under = v.co - v.normal * thick
            rows[v] = [v, bm.verts.new(under, v), bm.verts.new(under + d.normalized() * width, v)]
        for e in edges:
            loop = e.link_loops[0]
            face, p, q = loop.face, loop.vert, loop.link_loop_next.vert
            up, uq = loop[layer].uv.copy(), loop.link_loop_next[layer].uv.copy()
            for k in (0, 1):
                f = bm.faces.new((rows[q][k], rows[p][k], rows[p][k + 1], rows[q][k + 1]), face)
                f.smooth = True
                for lp, uv in zip(f.loops, (uq, up, up, uq)):
                    lp[layer].uv = uv + Vector((0.004, 0.004)) * k
        bm.to_mesh(o.data)
        bm.free()

    # ---- finishing

    def along_arm(self, p):
        """How far down the lowered arm a point is: 0 at the shoulder, 1 at the elbow, 2 at the wrist."""
        side = 'L' if p.x > 0 else 'R'
        a, b, c = (self.rig.data.bones[f'{n}.{side}'].head_local for n in ('upperarm01', 'lowerarm01', 'wrist'))
        t = (p - a).dot(b - a) / (b - a).length_squared
        return t if t < 1 else 1 + max(0, (p - b).dot(c - b) / (c - b).length_squared)

    def hide_lining(self, shirt, jacket):
        """Drops the shirt where the jacket hides it, all but a margin at the openings."""
        tree = BVHTree.FromObject(jacket, bpy.context.evaluated_depsgraph_get())
        bm = bmesh.new()
        bm.from_mesh(shirt.data)
        arm = abs(bl(self.joint('upperarm01.L'))[0]) - 0.01
        show = {v for v in bm.verts if abs(v.co.x) < arm and tree.ray_cast(v.co - v.normal * 0.004, v.normal, 0.08)[0] is None}
        for _ in range(4):
            show |= {e.other_vert(v) for v in show for e in v.link_edges}
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in show], context='VERTS')
        bm.to_mesh(shirt.data)
        bm.free()

    def hide_covered_skin(self, body, cloths):
        """Deletes skin that is well under cloth, so it can never poke through."""
        dg = bpy.context.evaluated_depsgraph_get()
        trees = [BVHTree.FromObject(c, dg) for c in cloths]
        me = body.data
        covered = np.zeros(len(me.vertices), dtype=bool)
        names = {g.index: g.name for g in body.vertex_groups}
        for v in me.vertices:
            bone = names[max(v.groups, key=lambda g: g.weight).group]
            if bone.startswith(('wrist', 'finger', 'metacarpal')):
                continue  # the palms face the longyi
            reach = 0.16
            if bone.startswith(('upperarm', 'lowerarm')):
                if self.along_arm(v.co) > self.s['sleeve'] - 0.12:
                    continue  # bare, and only near the shirt because the arm hangs by the side
                reach = 0.035
            for t in trees:
                if t.ray_cast(v.co + v.normal * -0.002, v.normal, reach)[0] is not None:
                    covered[v.index] = True
                    break
        neck = bl(self.joint('neck01'))[2] + 0.005
        ankle = bl(self.joint('foot.L'))[2]
        co = coords(body)
        covered &= co[:, 2] < neck
        covered &= co[:, 2] > ankle + 0.17
        grow = ~covered
        edges = np.empty(len(me.edges) * 2, dtype=int)
        me.edges.foreach_get('vertices', edges)
        edges = edges.reshape(-1, 2)
        normals = np.array([v.normal for v in me.vertices])
        for depth in (0.005, 0.01, 0.013, 0.013):  # keep a margin of skin inside the openings, sunk so a lifted arm can't push it out
            ring = grow.copy()
            hit = grow[edges[:, 0]] | grow[edges[:, 1]]
            ring[edges[hit].ravel()] = True
            co[ring & ~grow] -= normals[ring & ~grow] * depth
            grow = ring
        set_coords(body, co)
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(~grow)[0]], context='VERTS')
        bm.to_mesh(me)
        bm.free()

    def tuck(self, o, cover, depth):
        """Draws the part of a garment that another one hides a little inwards."""
        tree = BVHTree.FromObject(cover, bpy.context.evaluated_depsgraph_get())
        co = coords(o)
        for v in o.data.vertices:
            if tree.ray_cast(v.co - v.normal * 0.004, v.normal, 0.05)[0] is not None:
                co[v.index] -= np.array(v.normal) * depth
        set_coords(o, co)

    def shade(self, objects, rays=28, reach=0.22):
        """Bakes soft contact shadow into vertex colours: under collars, in armpits, folds and eye sockets."""
        verts, faces = [], []
        for o in objects:
            if o.name.startswith(LOOSE):  # cards are mostly see-through
                continue
            off = len(verts)
            verts += [v.co.copy() for v in o.data.vertices]
            faces += [[i + off for i in p.vertices] for p in o.data.polygons]
        tree = BVHTree.FromPolygons(verts, faces)
        k = np.arange(rays) + 0.5
        phi = k * math.pi * (3 - math.sqrt(5))
        r = np.sqrt(k / rays)
        dirs = [Vector((a, b, c)) for a, b, c in zip(r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - k / rays))]
        for o in objects:
            me = o.data
            for a in list(me.color_attributes):
                me.color_attributes.remove(a)
            ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
            amount = {'Eyes': 0.9, 'Body': 0.85}.get(o.name.split('.')[0], 0.8)
            for v in me.vertices:
                q = v.normal.to_track_quat('Z', 'Y')
                start = v.co + v.normal * 0.0025
                shut = 0.0
                if not o.name.startswith(LOOSE):
                    for d in dirs:
                        dist = tree.ray_cast(start, q @ d, reach)[3]
                        if dist is not None:
                            shut += (1 - dist / reach) ** 0.7
                    shut /= rays
                a = max(0.3, 1 - shut * amount * 1.05)
                ca.data[v.index].color = (a, a * (0.985 if a < 0.9 else 1), a * (0.97 if a < 0.9 else 1), 1)

    def build(self, pose=None):
        s = self.s
        self.make_rig()
        body = self.make_body()
        extras = [self.make_eyes(), self.make_hair(s['hair'], 'Hair')]
        if not CROWD:
            extras.append(self.make_card('eyebrows', s['brow'], 'Brows'))
            extras.append(self.make_card('eyelashes', 'eyelashes03' if s['gender'] == 'female' else 'eyelashes01', 'Lashes'))
            extras.append(self.make_teeth())
            extras += [self.make_hair(h, f'Hair{i + 2}') for i, h in enumerate(s.get('more', ()))]
            extras += [self.small_head(self.make_glasses), self.make_sandals()]
            if s['gender'] == 'male':
                extras += [self.small_head(self.make_whiskers, 'Moustache', s.get('grey', 0) and 0.9), self.small_head(self.make_whiskers, 'Beard', s.get('grey', 0) and 0.9), self.small_head(self.make_gaungbaung)]
            else:
                extras.append(self.small_head(self.make_flower))
        longyi = self.make_longyi()
        shirt = self.make_top()
        jacket = self.make_jacket(shirt) if s['top'] == 'taikpon' else None
        hat = [self.small_head(self.make_hat), *([] if PAINTED else [self.make_tie()])] if not CROWD else [self.make_hat()]

        # the longyi falls first, over the still legs
        sc = bpy.context.scene
        modifier(body, 'Collision', 'COLLISION')
        body.collision.thickness_outer = 0.003
        body.collision.cloth_friction = 6
        self.drape([(longyi, 'pin', dict(bend=0.35 if s['gender'] == 'male' else 0.25, stretch=25, mass=0.3, self=True))], frames=60)
        body.modifiers.clear()
        self.push_out(longyi, body, 0.004)
        if not CROWD:
            self.push_out(extras[2], body, 0.0007)
        self.smooth(longyi, 0.4, 2)

        self.hang_over(shirt, longyi, 0.008)
        if jacket:
            self.hang_over(jacket, longyi, 0.02)

        # then the arms come down inside the sleeves
        for o in [body, shirt, *extras, *hat, *([jacket] if jacket else [])]:
            modifier(o, 'Armature', 'ARMATURE').object = self.rig
        for o in (shirt, jacket):
            if o:
                pin = o.vertex_groups.new(name='pin')
                neck = Vector(bl(self.joint('neck01')))
                shoulder = abs(bl(self.joint('upperarm01.L'))[0]) + 0.04
                for v in o.data.vertices:
                    k = 1 - min(1, max(0, ((v.co - neck).length - 0.075) / 0.05))
                    if o is shirt and v.co.y < neck.y - 0.02 and abs(v.co.x) < 0.045:
                        k = max(k, 0.97 * min(1, (0.045 - abs(v.co.x)) / 0.02))  # buttoned down the front
                    if o is shirt:  # sleeves are led by the arm, so they don't ride up and bunch
                        k = max(k, 0.2 * min(1, max(0, (abs(v.co.x) - shoulder) / 0.12)))
                    if k > 0.01:
                        pin.add([v.index], k, 'REPLACE')
                if not CROWD:
                    select(o)
                    sub = modifier(o, 'Subsurf', 'SUBSURF', levels=1, render_levels=1)
                    bpy.ops.object.modifier_move_to_index(modifier=sub.name, index=0)
                    bpy.ops.object.modifier_apply(modifier=sub.name)
        bones = [b for b in self.rig.pose.bones if b.name.endswith(('.L', '.R')) and b.name.startswith(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'))]
        for b in bones:
            b.keyframe_insert('rotation_quaternion', frame=1)
        sc.frame_set(1)
        self.lower_arms()
        for b in bones:
            b.keyframe_insert('rotation_quaternion', frame=40)
        sc.frame_set(1)
        for o in (body, longyi):
            modifier(o, 'Collision', 'COLLISION')
            o.collision.thickness_outer = 0.003
            o.collision.cloth_friction = 4
        jobs = [(shirt, 'pin', dict(bend=0.1, stretch=16))]
        if jacket:
            jobs.append((jacket, 'pin', dict(bend=1.2, stretch=30, mass=0.35)))
        self.drape(jobs, frames=72)
        longyi.modifiers.clear()
        self.finish_pose([body, *extras, *hat])
        self.push_out(shirt, body, 0.004)
        self.push_out(shirt, longyi, 0.004)
        self.smooth(shirt, 0.4, 2)
        if jacket:
            self.push_out(jacket, body, 0.009)
            self.push_out(jacket, longyi, 0.009)
            self.push_out(jacket, shirt, 0.005)
            self.smooth(jacket, 0.4, 3)
        self.longyi_weights(longyi)
        buttons = []
        if s['top'] == 'shirt' and s['cloth'] == 'plain':
            buttons = [self.make_buttons(shirt, 6, False)]
        elif jacket:
            buttons = [self.make_buttons(jacket, 5, True)]
        cloths = [c for c in (shirt, jacket, longyi) if c]
        self.hide_covered_skin(body, cloths)
        self.tuck(longyi, jacket or shirt, 0.006)
        objects = [body, *extras, *cloths, *buttons, *hat]
        for o in objects:
            if 'pin' in o.vertex_groups:
                o.vertex_groups.remove(o.vertex_groups['pin'])
        self.shade(objects, rays=16 if CROWD else 28)
        if jacket:
            self.hide_lining(shirt, jacket)
            self.tuck(shirt, jacket, 0.008)
        for c in cloths:  # after the shading, so the turned-in edge is as light as the cloth it belongs to
            self.hem(c, 0.008, 0.0018)
            c.data.shade_smooth()
        for o in objects:
            o.modifiers.clear()
            o.parent = self.rig
            modifier(o, 'Armature', 'ARMATURE').object = self.rig
            if not pose:
                select(o)
                bpy.ops.object.vertex_group_limit_total(limit=4)
                self.keys(o)
        if pose:
            self.bake_pose(pose, objects)
        print(self.name, {o.name: len(o.data.vertices) for o in objects})
        return objects


    # ---- still figures for the crowds

    def bake_pose(self, pose, objects):
        select(self.rig)
        for bone, tip, target in pose:
            for side, sx in (('L', 1), ('R', -1)):
                self.aim(f'{bone}.{side}', f'{tip}.{side}', (target[0] * sx, target[1], target[2]))
        for o in objects:
            apply_all(o)
            keep = CROWD_KEEP.get(o.name.split('.')[0], 1)
            if keep < 1:
                g = o.vertex_groups.new(name='detail')  # spend the triangles on the face
                if o.name.startswith('Body'):
                    top = coords(o)[:, 2].max()
                    for v in o.data.vertices:
                        if v.co.z > top - 0.27:
                            g.add([v.index], 0.75 if v.co.y < self.eye[2] * -SCALE + 0.09 else 0.2, 'REPLACE')
                    modifier(o, 'Decimate', 'DECIMATE', ratio=keep, vertex_group='detail', vertex_group_factor=4, invert_vertex_group=True)
                else:
                    modifier(o, 'Decimate', 'DECIMATE', ratio=keep)
                apply_all(o)
            o.parent = None
            o.vertex_groups.clear()
        bpy.data.objects.remove(self.rig)


# Bones to turn, parents first: (bone, the bone at its far end, where it points on the
# figure's left side in Blender space: x outward, -y forward, z up).
POSES = {
    'stand': [('upperarm01', 'lowerarm01', (0.13, 0.05, -1)), ('lowerarm01', 'wrist', (0.02, -0.34, -1))],
    'sit': [('upperleg01', 'lowerleg01', (0.12, -1, 0.02)), ('lowerleg01', 'foot', (0.0, -0.1, -1)), ('foot', 'toe2-1', (0.05, -1, -0.3)),
            ('upperarm01', 'lowerarm01', (0.16, -0.32, -1)), ('lowerarm01', 'wrist', (-0.24, -1, -0.42))],
}
CROWD_KEEP = {'Body': 0.19, 'Shirt': 0.75, 'Jacket': 0.35, 'Longyi': 0.13, 'Hair': 0.6, 'Eyes': 0.3, 'Hat': 0.45}
CROWD_PEOPLE = ('man', 'farmer', 'woman', 'auntie')


def export(path, skins):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_animations=False, export_yup=True, export_skins=skins,
                              export_apply=not skins, export_image_format='WEBP', export_image_quality=82,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    print('wrote', path, os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for who in ONLY or (CROWD_PEOPLE if CROWD else PEOPLE):
        if CROWD:
            for kind, pose in POSES.items():
                Person(who).build(pose)
                export(os.path.join(OUT, f'crowd-{kind}-{who}.glb'), False)
        else:
            Person(who).build()
            export(os.path.join(OUT, f'{"painted" if PAINTED else "villager"}-{who}.glb'), True)
