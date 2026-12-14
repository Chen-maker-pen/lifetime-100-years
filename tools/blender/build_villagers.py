"""
Builds the rigged villager models (public/models/villager-*.glb) with Blender
from the CC0 MakeHuman base mesh, its macro targets, default skeleton and
weights. Run headless:

  python3.11 -m pip install bpy
  python3.11 tools/blender/build_villagers.py /path/to/makehuman/makehuman/data public/models
  python3.11 tools/blender/build_villagers.py --crowd /path/to/makehuman/makehuman/data public/models

Each model holds one armature (MakeHuman "default" skeleton) and skinned
meshes named Body, Shirt, Longyi, Shorts, Hair, Eyes, Brows (and Bun); the game recolours their
materials per person and poses the bones itself (src/thazin/villager.ts).
With --crowd it writes still, posed, lighter copies (crowd-stand-man.glb, ...)
without bones, for the instanced crowds (src/trip/people.ts).
"""
import json
import math
import os
import sys

import bpy  # noqa: I001  (bpy must come before bmesh)
import bmesh
import numpy as np
from mathutils import Matrix, Vector

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
DATA, OUT = ARGS[-2], ARGS[-1]
SCALE = 0.1  # MakeHuman units are decimetres


def obj_to_blender(v):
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

# dominant bone per vertex, to cut clothes out of the tights helper
dominant = {}
for bone, pairs in WEIGHTS.items():
    for i, w in pairs:
        if w > dominant.get(i, (None, 0))[1]:
            dominant[i] = (bone, w)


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


def make_material(name, color, rough=0.6, image=None, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    if image is not None:
        tex = m.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = image
        m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    m.use_backface_culling = not double
    return m


def eye_image():
    size = 64
    img = bpy.data.images.new('eye', size, size)
    px = np.ones((size, size, 4), dtype=np.float32)
    for y in range(size):
        for x in range(size):
            d = math.hypot(x / size - 0.5, y / size - 0.5)
            if d < 0.1:
                c = (0.02, 0.015, 0.01)
            elif d < 0.27:
                c = (0.16, 0.08, 0.035)
            else:
                c = (0.74, 0.7, 0.64)
            px[y, x, :3] = c
    img.pixels = px.ravel()
    img.pack()
    return img


def build(name, gender, old, shirt_long, female_hair, pose=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    verts = shape(gender, old)
    # joints: centroids of their reference vertices
    joints = {j: verts[idx].mean(axis=0) for j, idx in SKEL['joints'].items()}

    arm_data = bpy.data.armatures.new('Rig')
    rig = bpy.data.objects.new('Rig', arm_data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for bname, b in SKEL['bones'].items():
        eb = arm_data.edit_bones.new(bname)
        eb.head = obj_to_blender(joints[b['head']])
        eb.tail = obj_to_blender(joints[b['tail']])
        if (eb.tail - eb.head).length < 1e-4:
            eb.tail = eb.head + Vector((0, 0, 0.01))
    for bname, b in SKEL['bones'].items():
        if b['parent']:
            arm_data.edit_bones[bname].parent = arm_data.edit_bones[b['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')

    def tri_center_y(vi):
        return float(np.mean([BASE[i][1] for i in vi]))

    sleeve_stop = {'wrist', 'finger', 'metacarpal'} if shirt_long else {'lowerarm', 'wrist', 'finger', 'metacarpal'}

    def in_shirt(vi):
        if tri_center_y(vi) < 1.0:
            return False
        for i in vi:
            bone = dominant.get(i, ('', 0))[0]
            if any(bone.startswith(s) for s in sleeve_stop) or bone.startswith(('upperleg', 'lowerleg', 'foot', 'toe', 'neck', 'head')):
                return False
        return True

    # scalp: head skin above the brows, and down the back of the skull to the nape
    eye_idx = sorted({i for g, vi, _ in FACES if g in ('helper-l-eye', 'helper-r-eye') for i in vi})
    eye = verts[eye_idx].mean(axis=0)
    head_bones = ('head', 'special', 'temporalis', 'oculi', 'eye', 'levator', 'orbicularis')

    def in_scalp(vi):
        if not all(dominant.get(i, ('', 0))[0].startswith(head_bones) for i in vi):
            return False
        c = verts[list(vi)].mean(axis=0)
        up, back = c[1] - eye[1], eye[2] - c[2]
        side = abs(c[0] - eye[0])
        if up > 0.62:  # crown, above the hairline
            return True
        if up > 0.3 and back > 0.35:  # temples
            return True
        if back > 0.75 and up > -0.85:  # back of the skull down to the nape
            return True
        return back > 0.3 and up > -0.05 and side > 0.5  # above and behind the ears

    def in_shorts(vi):
        if tri_center_y(vi) < -3.2 or tri_center_y(vi) > 1.6:
            return False
        return all(dominant.get(i, ('', 0))[0].startswith(('pelvis', 'upperleg', 'root', 'spine05')) for i in vi)

    parts = {
        'Body': lambda g, vi: g == 'body',
        'Shirt': lambda g, vi: g == 'helper-tights' and in_shirt(vi),
        'Longyi': lambda g, vi: g == 'helper-skirt',
        'Shorts': lambda g, vi: g == 'helper-tights' and in_shorts(vi),
        'Hair': lambda g, vi: g == 'body' and in_scalp(vi),
        'Eyes': lambda g, vi: g in ('helper-l-eye', 'helper-r-eye'),
        'Brows': lambda g, vi: g.startswith('helper-l-eyelashes') or g.startswith('helper-r-eyelashes'),
    }
    skin_c = (0.36, 0.2, 0.12) if gender == 'male' else (0.42, 0.25, 0.15)
    mats = {
        'Body': make_material('Skin', skin_c, 0.55),
        'Shirt': make_material('Shirt', (0.85, 0.83, 0.78), 0.85, double=True),
        'Longyi': make_material('Longyi', (0.12, 0.2, 0.15), 0.8, double=True),
        'Shorts': make_material('Shorts', (0.03, 0.04, 0.06), 0.9, double=True),
        'Hair': make_material('Hair', (0.02, 0.018, 0.015), 0.75, double=True),
        'Eyes': make_material('Eyes', (1, 1, 1), 0.2, image=eye_image()),
        'Brows': make_material('Brows', (0.02, 0.015, 0.01), 0.7, double=True),
    }
    bverts = [obj_to_blender(v) for v in verts]
    for pname, test in parts.items():
        faces = [(vi, ti) for g, vi, ti in FACES if test(g, vi)]
        if not faces:
            continue
        mesh = bpy.data.meshes.new(pname)
        mesh.from_pydata(bverts, [], [vi for vi, _ in faces])
        uv = mesh.uv_layers.new(name='UVMap')
        k = 0
        for poly, (vi, ti) in zip(mesh.polygons, faces):
            for li, t in zip(poly.loop_indices, ti):
                uv.data[li].uv = UVS[t] if t >= 0 else (0, 0)
        mesh.materials.append(mats[pname])
        for p in mesh.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new(pname, mesh)
        bpy.context.scene.collection.objects.link(obj)
        for bone, pairs in WEIGHTS.items():
            vg = obj.vertex_groups.new(name=bone)
            for i, w in pairs:
                vg.add([i], w, 'REPLACE')
        # drop the vertices this part does not use
        bm = bmesh.new()
        bm.from_mesh(mesh)
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.to_mesh(mesh)
        bm.free()
        if pname in ('Shirt', 'Longyi', 'Hair', 'Shorts'):
            # sit a little off the skin so it never pokes through
            for v in mesh.vertices:
                v.co += v.normal * (0.006 if pname != 'Hair' else (0.016 if female_hair else 0.009))
        if pname == 'Body':
            dec = obj.modifiers.new('Decimate', 'DECIMATE')
            dec.ratio = 0.55
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier='Decimate')
        mod = obj.modifiers.new('Armature', 'ARMATURE')
        mod.object = rig
        obj.parent = rig

    if female_hair:
        # a bun at the back of the head, bound to the head bone
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.055)
        bun = bpy.context.active_object
        bun.name = 'Bun'
        head = joints['head____tail'] if 'head____tail' in joints else joints[SKEL['bones']['head']['tail']]
        hb = obj_to_blender(head)
        bun.location = hb + Vector((0, 0.07, -0.06))
        bun.data.materials.append(mats['Hair'])
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        vg = bun.vertex_groups.new(name='head')
        vg.add(list(range(len(bun.data.vertices))), 1.0, 'REPLACE')
        mod = bun.modifiers.new('Armature', 'ARMATURE')
        mod.object = rig
        bun.parent = rig

    os.makedirs(OUT, exist_ok=True)
    if pose:
        bake_pose(rig, pose)
        path = os.path.join(OUT, f'crowd-{name}.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_skins=False, export_animations=False,
                                  export_yup=True, export_apply=False, export_materials='EXPORT')
    else:
        path = os.path.join(OUT, f'villager-{name}.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_skins=True, export_animations=False,
                                  export_yup=True, export_apply=False, export_materials='EXPORT')
    print('wrote', path, os.path.getsize(path))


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
CROWD_KEEP = {'Body': 0.09, 'Shirt': 0.16, 'Longyi': 0.2, 'Hair': 0.3, 'Bun': 0.5}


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
        build(f'{kind}-man', 'male', 0.15, shirt_long=False, female_hair=False, pose=pose)
        build(f'{kind}-woman', 'female', 0.1, shirt_long=True, female_hair=True, pose=pose)
else:
    build('man', 'male', 0.0, shirt_long=False, female_hair=False)
    build('woman', 'female', 0.0, shirt_long=True, female_hair=True)
    build('elder', 'male', 0.55, shirt_long=True, female_hair=False)
