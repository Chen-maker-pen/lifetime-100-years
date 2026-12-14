"""
Builds the roadside trees (public/models/tree-*.glb) with Blender: a spreading
broadleaf (rain tree / tamarind shape) in two variants and a toddy palm, the
fan-leaved palm of the dry zone around Mandalay. Branches are tapered tubes;
leaves are cards that carry a painted leaf texture with a cut-out alpha.
Run headless:

  python3.11 tools/blender/build_trees.py public/models

Each file holds two meshes, Wood and Leaves; the game instances them.
"""
import math
import os
import random
import sys

import bpy  # noqa: I001  (bpy must come before bmesh)
import bmesh
import numpy as np
from mathutils import Matrix, Vector

OUT = sys.argv[-1]


def painted(name, size, paint):
    img = bpy.data.images.new(name, size, size, alpha=True)
    px = np.zeros((size, size, 4), dtype=np.float32)
    paint(px, size)
    img.pixels = px.ravel()
    img.pack()
    return img


def leaf_cluster(px, size):
    """A spray of small oval leaves on a transparent ground."""
    rnd = np.random.default_rng(7)
    yy, xx = np.mgrid[0:size, 0:size] / size
    for _ in range(170):
        cx, cy = rnd.uniform(0.08, 0.92, 2)
        if (cx - 0.5) ** 2 + (cy - 0.5) ** 2 > 0.2:
            continue
        a = rnd.uniform(0, math.pi)
        L, W = rnd.uniform(0.05, 0.085), rnd.uniform(0.018, 0.03)
        u = (xx - cx) * math.cos(a) + (yy - cy) * math.sin(a)
        v = -(xx - cx) * math.sin(a) + (yy - cy) * math.cos(a)
        inside = (u / L) ** 2 + (v / W) ** 2 < 1
        g = rnd.uniform(0.75, 1.15)
        shade = 0.8 + 0.25 * (u / L)  # lighter at the tip
        base = np.array([0.22, 0.4, 0.11]) * g
        for k in range(3):
            px[..., k] = np.where(inside, np.clip(base[k] * shade, 0, 1), px[..., k])
        px[..., 3] = np.where(inside, 1.0, px[..., 3])


def fan_leaf(px, size):
    """A toddy-palm fan: stiff radiating segments with split tips."""
    yy, xx = np.mgrid[0:size, 0:size] / size
    dx, dy = xx - 0.5, yy - 0.08
    r = np.hypot(dx, dy)
    ang = np.arctan2(dx, dy)
    seg = np.abs(np.sin(ang * 22))
    inside = (np.abs(ang) < 1.25) & (r < 0.9) & (r > 0.04) & ((seg > 0.18) | (r < 0.45))
    tip = r / 0.9
    g = 0.85 + 0.25 * np.cos(ang * 22)
    px[..., 0] = np.where(inside, 0.26 * g * (1.05 - 0.2 * tip), 0)
    px[..., 1] = np.where(inside, 0.42 * g * (1.0 - 0.15 * tip), 0)
    px[..., 2] = np.where(inside, 0.12 * g, 0)
    px[..., 3] = np.where(inside, 1.0, 0)


def bark(px, size):
    rnd = np.random.default_rng(3)
    yy, xx = np.mgrid[0:size, 0:size] / size
    n = 0.5 + 0.25 * np.sin(xx * 60 + 3 * np.sin(yy * 9)) + 0.15 * rnd.random((size, size))
    px[..., 0] = 0.25 * n
    px[..., 1] = 0.19 * n
    px[..., 2] = 0.13 * n
    px[..., 3] = 1


def material(name, img, cutout):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.85
    tex = m.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = img
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if cutout:
        m.node_tree.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
        try:
            m.blend_method = 'CLIP'
        except AttributeError:
            pass
    return m


def tube(bm, uv, a, b, r0, r1, sides=6, v0=0.0):
    """A tapered tube from a to b."""
    d = (b - a)
    axis = d.normalized()
    side = axis.orthogonal().normalized()
    up = axis.cross(side)
    rings = []
    for t, r in ((0, r0), (1, r1)):
        c = a + d * t
        ring = [bm.verts.new(c + (side * math.cos(i / sides * 2 * math.pi) + up * math.sin(i / sides * 2 * math.pi)) * r) for i in range(sides)]
        rings.append(ring)
    length = d.length
    for i in range(sides):
        j = (i + 1) % sides
        f = bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
        for loop, (u, v) in zip(f.loops, ((i / sides, v0), ((i + 1) / sides, v0), ((i + 1) / sides, v0 + length / 2), (i / sides, v0 + length / 2))):
            loop[uv].uv = (u, v)


def card(bm, uv, c, normal, size, spin, lift=0.0):
    """A square leaf card at c facing roughly along normal."""
    n = normal.normalized()
    s = n.orthogonal().normalized()
    s.rotate(Matrix.Rotation(spin, 3, n))
    t = n.cross(s)
    t = (t + n * lift).normalized()
    h = size / 2
    corners = [c - s * h - t * h, c + s * h - t * h, c + s * h + t * h, c - s * h + t * h]
    vs = [bm.verts.new(p) for p in corners]
    f = bm.faces.new(vs)
    for loop, u in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = u


def mesh_object(name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def export(name):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'tree-{name}.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_materials='EXPORT',
                              export_image_format='AUTO')
    print('wrote', path, os.path.getsize(path))


def broadleaf(name, seed, height, spread, depth, per_tip):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed)
    wood, leaves = bmesh.new(), bmesh.new()
    wuv, luv = wood.loops.layers.uv.new('UVMap'), leaves.loops.layers.uv.new('UVMap')
    tips = []

    def grow(a, direction, length, radius, level):
        b = a + direction * length
        # a slight bend halfway
        mid = a + direction * length * 0.5 + Vector((random.uniform(-1, 1), random.uniform(-1, 1), 0)) * length * 0.08
        if level < 2:
            tube(wood, wuv, a, mid, radius, radius * 0.85, 7 if level == 0 else 5)
            tube(wood, wuv, mid, b, radius * 0.85, radius * 0.7, 7 if level == 0 else 5)
        else:  # twigs: one thin four-sided tube
            tube(wood, wuv, a, b, radius, radius * 0.7, 4)
        if level >= depth:
            tips.append((b, direction))
            return
        kids = 3 if level == 0 else random.choice((2, 3))
        for k in range(kids):
            turn = k / kids * 2 * math.pi + random.uniform(-0.5, 0.5)
            out = Vector((math.cos(turn), math.sin(turn), 0))
            tilt = random.uniform(0.55, 0.85) if level == 0 else random.uniform(0.25, 0.6)
            d = (direction * (1 - tilt) + out * tilt).normalized()
            d.z = max(d.z, 0.12 if level else 0.3)
            grow(b, d.normalized(), length * random.uniform(0.62, 0.78), radius * 0.62, level + 1)

    # the trunk, then the spreading limbs
    grow(Vector((0, 0, -0.3)), Vector((random.uniform(-0.05, 0.05), random.uniform(-0.05, 0.05), 1)).normalized(), height, 0.32, 0)
    # flare the foot of the trunk with a few roots
    for k in range(4):
        a = k / 4 * 2 * math.pi + 0.4
        tube(wood, wuv, Vector((0, 0, 0.7)), Vector((math.cos(a) * 0.75, math.sin(a) * 0.75, -0.1)), 0.15, 0.05, 5)
    # leaf sprays around every twig tip, flattened into a wide umbrella
    for tip, d in tips:
        for k in range(per_tip):
            off = Vector((random.uniform(-1, 1) * spread, random.uniform(-1, 1) * spread, random.uniform(-0.35, 0.5) * spread))
            c = tip + off
            n = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(0.4, 1.6)))
            card(leaves, luv, c, n, random.uniform(1.3, 1.9) * spread, random.uniform(0, math.pi * 2))
    mesh_object('Wood', wood, material('Bark', painted('bark', 64, bark), False))
    mesh_object('Leaves', leaves, material('Leaves', painted('leaves', 256, leaf_cluster), True))
    export(name)


def toddy_palm(name, seed, height):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed)
    wood, leaves = bmesh.new(), bmesh.new()
    wuv, luv = wood.loops.layers.uv.new('UVMap'), leaves.loops.layers.uv.new('UVMap')
    # a straight, slightly leaning trunk in segments, thicker at the foot
    lean = Vector((random.uniform(-0.04, 0.04), random.uniform(-0.04, 0.04), 1)).normalized()
    a = Vector((0, 0, -0.3))
    segs = 8
    for i in range(segs):
        b = a + lean * (height + 0.3) / segs
        tube(wood, wuv, a, b, 0.3 - 0.1 * i / segs, 0.3 - 0.1 * (i + 1) / segs, 8, v0=i * 0.7)
        a = b
    top = a
    # dead leaf bases under the crown
    tube(wood, wuv, top - lean * 0.9, top + lean * 0.3, 0.32, 0.36, 8)
    # the round crown: fans on stiff stalks, pointing out and up all round
    for k in range(26):
        turn = k * 2.39996
        rise = random.uniform(-0.35, 0.95)
        out = Vector((math.cos(turn), math.sin(turn), rise)).normalized()
        stalk = top + out * random.uniform(1.2, 1.7)
        tube(wood, wuv, top, stalk, 0.05, 0.03, 4)
        # the fan stands across the stalk, opening away from the trunk
        n = Vector((math.cos(turn + math.pi / 2), math.sin(turn + math.pi / 2), 0))
        size = random.uniform(2.0, 2.5)
        h = size / 2
        s = out.copy()
        t = n.cross(s).normalized()
        c = stalk + s * h * 0.84  # the fan opens from the stalk tip
        corners = [c - s * h - t * h, c - s * h + t * h, c + s * h + t * h, c + s * h - t * h]
        vs = [leaves.verts.new(p) for p in corners]
        f = leaves.faces.new(vs)
        for loop, u in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            loop[luv].uv = u
    mesh_object('Wood', wood, material('Bark', painted('palmbark', 64, bark), False))
    mesh_object('Leaves', leaves, material('Fronds', painted('fan', 256, fan_leaf), True))
    export(name)


broadleaf('rain', 11, 3.0, 1.3, 4, 5)
broadleaf('tamarind', 29, 2.8, 1.25, 3, 11)
toddy_palm('toddy', 5, 13)
