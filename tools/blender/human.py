"""
The MakeHuman side of the villager build: the CC0 base mesh, its shape
targets, the default skeleton with weights, and the CC0 system assets (skins,
hair, brows, lashes, eyes), read into plain numpy arrays. No bpy in here.

MakeHuman space: y up, facing +z, 1 unit = 1 decimetre.
"""
import json
import os
from collections import defaultdict

import numpy as np


def load_obj(path):
    verts, uvs, faces, group = [], [], [], None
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
                ti.append(int(parts[1]) - 1)
            faces.append((group, vi, ti))
    return np.array(verts), np.array(uvs), faces


def sides(name):
    folder, leaf = name.rsplit('/', 1)
    return [f'{folder}/l-{leaf[2:]}', f'{folder}/r-{leaf[2:]}'] if leaf.startswith('x-') else [name]


class Human:
    """The base mesh with everything that refers to its vertex numbers."""

    def __init__(self, data):
        self.data = data
        self.base, self.uvs, faces = load_obj(os.path.join(data, '3dobjs', 'base.obj'))
        self.skel = json.load(open(os.path.join(data, 'rigs', 'default.mhskel')))
        weights = json.load(open(os.path.join(data, 'rigs', 'default_weights.mhw')))['weights']
        self.weights = defaultdict(dict)  # vertex -> {bone: weight}
        for bone, pairs in weights.items():
            for i, w in pairs:
                self.weights[i][bone] = w
        self.groups = defaultdict(list)
        for g, vi, ti in faces:
            self.groups[g].append((vi, ti))

    def target(self, name):
        idx, d = [], []
        for line in open(os.path.join(self.data, 'targets', name + '.target')):
            p = line.split()
            if len(p) == 4 and p[0] != '#':
                idx.append(int(p[0]))
                d.append([float(x) for x in p[1:]])
        return np.array(idx, dtype=int), np.array(d).reshape(-1, 3)

    def shape(self, gender, old=0.0, ethnic=(('asian', 1.0),), weight=0.0, muscle=0.0, face=()):
        """
        gender 'male'/'female'; old 0..1 from young to old; ethnic a mix of the
        macro shapes; weight and muscle -1..1 around average; face a list of
        (target, amount), where 'x-name' stands for both 'l-name' and 'r-name'.
        """
        v = self.base.copy()

        def add(name, amount):
            if abs(amount) > 1e-4:
                idx, d = self.target(name)
                v[idx] += d * amount

        def ends(x, low, high):
            return [('average' + low[3:], 1 - abs(x)), (high if x > 0 else low, abs(x))]
        for age, wa in (('young', 1 - old), ('old', old)):
            for eth, we in ethnic:
                add(f'macrodetails/{eth}-{gender}-{age}', wa * we)
            for m, wm in ends(muscle, 'minmuscle', 'maxmuscle'):
                for f, wf in ends(weight, 'minweight', 'maxweight'):
                    add(f'macrodetails/universal-{gender}-{age}-{m}-{f}', wa * wm * wf)
        for name, amount in face:
            for n in sides(name):
                add(n, amount)
        return v

    def moved(self, targets):
        """How far every vertex goes for a list of (target, amount), named as in shape()."""
        d = np.zeros_like(self.base)
        for name, amount in targets:
            for n in sides(name):
                idx, t = self.target(n)
                d[idx] += t * amount
        return d

    def joints(self, verts):
        return {j: verts[idx].mean(axis=0) for j, idx in self.skel['joints'].items()}

    def proxy(self, path, verts):
        """
        A fitted asset (hair, brows, lashes, eyes, a garment): vertex positions,
        faces, per-vertex uvs and per-vertex bone weights.
        """
        j = json.load(open(path))
        scale = np.ones(3)
        for k, axis in enumerate('xyz'):
            s = j['scale'].get(axis)
            if s:
                scale[k] = abs(verts[s[0]][k] - verts[s[1]][k]) / s[2]
        fit = np.array(j['fit'], dtype=float)
        ids = fit[:, :3].astype(int)
        w = fit[:, 3:6]
        pos = (verts[ids] * w[..., None]).sum(axis=1) + fit[:, 6:9] * scale
        rows = []
        for a, b in zip(ids, w):
            acc = defaultdict(float)
            for i, k in zip(a, np.clip(b, 0, None)):
                for bone, bw in self.weights[int(i)].items():
                    acc[bone] += bw * k
            t = sum(acc.values()) or 1
            rows.append({b_: x / t for b_, x in acc.items() if x / t > 0.004})
        m = j['map']
        uv = np.array(j['uv']).reshape(-1, 2)
        quads = np.array(j['quads']).reshape(-1, 4)
        faces, fuv = [], []
        for q in quads:
            f, t = [], []
            for k in q:
                if m[k] not in f:
                    f.append(m[k])
                    t.append(tuple(uv[k]))
            if len(f) > 2:
                faces.append(f)
                fuv.append(t)
        return dict(pos=pos, faces=faces, uv=fuv, weights=rows, hide=j['hide'])
