"""Blender (bpy) helpers for the interface's pictures: materials, simple solids,
Poly Haven models, and a small photo studio. See README.md here for how to run."""
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector, Matrix, noise
from PIL import Image, ImageDraw, ImageFilter

PH = os.environ.get('PH', '/tmp/ph')      # Poly Haven models, 1k glTF
PT = os.environ.get('PT', '/tmp/pt')      # Poly Haven textures, 2k
HDR = os.environ.get('HDR', '/tmp/hdr/studio.hdr')
TMP = os.environ.get('ART_TMP', '/tmp/arttex'); os.makedirs(TMP, exist_ok=True)
pi, tau = math.pi, math.tau
R = random.Random(7)

def hexc(h, a=1):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return (*[(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4) for x in c], a)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    R.seed(7)

# ---------------------------------------------------------------- materials
def mat(color='#888888', rough=.5, metal=0, name='m', *, img=None, bump=0, bscale=20, bdetail=4, trans=0, ior=1.45, sss=0, coat=0, sheen=0, vary=0, vscale=4, emit=0, uv=False, mapscale=(1, 1, 1), normal=None, spec=None, alpha=1, rough_img=None, tint=None, color2=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = hexc(color); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['IOR'].default_value = ior
    b.inputs['Transmission Weight'].default_value = trans; b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .08
    b.inputs['Sheen Weight'].default_value = sheen*.3; b.inputs['Alpha'].default_value = alpha
    if spec is not None: b.inputs['Specular IOR Level'].default_value = spec
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (1, .5, .3); b.inputs['Subsurface Scale'].default_value = .06
    if emit: b.inputs['Emission Color'].default_value = hexc(color); b.inputs['Emission Strength'].default_value = emit
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = mapscale
    L.new(tc.outputs['UV' if uv else 'Object'], mp.inputs[0])
    def image(path, data=False):
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path, check_existing=True)
        if data: t.image.colorspace_settings.name = 'Non-Color'
        if not uv: t.projection = 'BOX'; t.projection_blend = .25
        L.new(mp.outputs[0], t.inputs[0]); return t
    last = None
    if img:
        t = image(img); last = t.outputs[0]
        if tint:
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            L.new(last, mx.inputs[6]); mx.inputs[7].default_value = hexc(tint); last = mx.outputs[2]
        L.new(last, b.inputs['Base Color'])
    elif vary or color2:
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = vscale; n.inputs['Detail'].default_value = 6
        L.new(tc.outputs['Object'], n.inputs['Vector'])
        r = N.new('ShaderNodeValToRGB'); c = hexc(color)
        r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .68
        r.color_ramp.elements[0].color = hexc(color2) if color2 else (*[x*(1-vary) for x in c[:3]], 1); r.color_ramp.elements[1].color = (*[min(1, x*(1+vary*.6)) for x in c[:3]], 1)
        L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], b.inputs['Base Color'])
    if rough_img: L.new(image(rough_img, True).outputs[0], b.inputs['Roughness'])
    if normal:
        nm = N.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = 1; L.new(image(normal, True).outputs[0], nm.inputs[1])
        if uv: L.new(nm.outputs[0], b.inputs['Normal'])
    if bump:
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = bscale; n.inputs['Detail'].default_value = bdetail
        L.new(tc.outputs['Object'], n.inputs['Vector'])
        bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = min(1, bump); bp.inputs['Distance'].default_value = .05*bump
        L.new(n.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    return m

def wood(tex='lacquered_cherry_wood', s=1.2, tint=None, rough=None, coat=.3):
    d = f'{PT}/{tex}'
    return mat('#6a3a20', rough if rough is not None else .45, img=f'{d}/d.jpg', mapscale=(s, s, s), tint=tint, coat=coat, bump=.12, bscale=30)

brass = lambda c='#c8963c', r=.28: mat(c, r, 1, vary=.25, vscale=5, bump=.08, bscale=60)
gold = lambda: mat('#f2b53a', .16, 1)
glass = lambda c='#ffffff', r=.02: mat(c, r, trans=1, ior=1.3)
china = lambda c='#f5f1e6': mat(c, .15, coat=.6, spec=.5)
def steel(): return mat('#c9ccd0', .25, 1)

# ---------------------------------------------------------------- solids
def put(me, m=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, name='o'):
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot; o.scale = scale if hasattr(scale, '__len__') else (scale,)*3
    if m: me.materials.clear(); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
    return o
def copy(o, loc, rot=(0, 0, 0), scale=(1, 1, 1), m=None):
    n = bpy.data.objects.new('c', o.data); bpy.context.collection.objects.link(n)
    n.location = loc; n.rotation_euler = rot; n.scale = scale if hasattr(scale, '__len__') else (scale,)*3
    for mo in o.modifiers:
        q = n.modifiers.new(mo.name, mo.type)
        for p in mo.bl_rna.properties:
            if not p.is_readonly and p.identifier != 'name':
                try: setattr(q, p.identifier, getattr(mo, p.identifier))
                except Exception: pass
    if m: n.material_slots[0].link = 'OBJECT'; n.material_slots[0].material = m
    return n
def mesh(v, f, uv=None):
    me = bpy.data.meshes.new('m'); me.from_pydata(v, [], f); me.update()
    if uv is not None:
        l = me.uv_layers.new(); l.data.foreach_set('uv', np.array([uv[i] for p in me.polygons for i in p.vertices], 'f').ravel())
    return me
def grid(nu, nv, fn, closeu=False, uv=True):
    V = [fn(i/(nu-(0 if closeu else 1)), j/(nv-1)) for j in range(nv) for i in range(nu)]
    F = [(j*nu+i, j*nu+(i+1) % nu, (j+1)*nu+(i+1) % nu, (j+1)*nu+i) for j in range(nv-1) for i in range(nu if closeu else nu-1)]
    return mesh(V, F, [(i/(nu-1), j/(nv-1)) for j in range(nv) for i in range(nu)] if uv else None)
def lathe(prof, m, seg=64, cap=True, sub=0, **k):
    """Turned about z; prof is [(r, z), …] from the bottom."""
    V = [(r*math.cos(tau*i/seg), r*math.sin(tau*i/seg), z) for r, z in prof for i in range(seg)]
    F = [(j*seg+i, j*seg+(i+1) % seg, (j+1)*seg+(i+1) % seg, (j+1)*seg+i) for j in range(len(prof)-1) for i in range(seg)]
    if cap:
        if prof[0][0] > 1e-4: F.append(tuple(range(seg))[::-1])
        if prof[-1][0] > 1e-4: F.append(tuple((len(prof)-1)*seg+i for i in range(seg)))
    o = put(mesh(V, F, [(i/seg, j/(len(prof)-1)) for j in range(len(prof)) for i in range(seg)]), m, **k)
    smooth(o, 40, sub); return o
def smooth(o, deg=35, sub=0):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))
    if sub: o.modifiers.new('s', 'SUBSURF').render_levels = sub; o.modifiers['s'].levels = sub
def box(w, d, h, m, bevel=.03, seg=3, **k):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, affect='EDGES', profile=.5)
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); o = put(me, m, **k); smooth(o, 40); return o
def ball(r, m, seg=32, sub=None, **k):
    bm = bmesh.new()
    if sub is None: bm.loops.layers.uv.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg//2, radius=r, calc_uvs=True)
    else: bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); return put(me, m, **k)
def rough(o, amp, scale=2, seed=0):
    """Pushes a solid's surface in and out."""
    me = o.data; n = len(me.vertices)
    for v in me.vertices: v.co += v.normal*amp*noise.fractal(v.co*scale+Vector((seed*9.1, seed*3.3, 0)), .6, 2, 4)
    me.update(); return o
def tube(pts, r, m, seg=8, closed=False, taper=None, **k):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = seg//4; c.use_fill_caps = True
    s = c.splines.new('NURBS'); s.points.add(len(pts)-1)
    for i, (p, q) in enumerate(zip(s.points, pts)): p.co = (*q, 1); p.radius = taper[i] if taper else 1
    s.use_endpoint_u = not closed; s.use_cyclic_u = closed; s.order_u = min(4, len(pts)); s.resolution_u = 8
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); c.materials.append(m)
    o.location = k.get('loc', (0, 0, 0)); o.rotation_euler = k.get('rot', (0, 0, 0)); o.scale = k.get('scale', (1, 1, 1)); return o
def shape(pts, h, m, bevel=.02, **k):
    """A flat outline given thickness h (along z)."""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in pts])
    if f.normal.z < 0: f.normal_flip()
    e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, h), verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z) < 1e-5], offset=bevel, segments=3, affect='EDGES', profile=.5)
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); o = put(me, m, **k); smooth(o, 50)
    l = me.uv_layers.new(); xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    for lp in me.loops: c = me.vertices[lp.vertex_index].co; l.data[lp.index].uv = ((c.x-min(xs))/(max(xs)-min(xs)), (c.y-min(ys))/(max(ys)-min(ys)))
    return o
def oval(a, b, n=40, p=2):
    f = lambda t: math.copysign(abs(t)**(2/p), t)
    return [(a*f(math.cos(tau*i/n)), b*f(math.sin(tau*i/n))) for i in range(n)]
def spline(pts, n=8):
    """A closed smooth outline through the points."""
    out = []; k = len(pts)
    for i in range(k):
        p0, p1, p2, p3 = (Vector(pts[(i+j) % k]) for j in (-1, 0, 1, 2))
        for s in range(n):
            t = s/n; out.append(tuple(.5*((2*p1)+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t**3)))
    return out

def heap(n, r, spread=None, flat=.8):
    """Places for n balls of radius r in a neat pile: rings stacked like fruit at a stall."""
    out = []; layer = 0; left = n; base = 1
    while sum(1+3*k*(k+1) for k in range(base)) < n: base += 1
    while left > 0 and base-layer > 0:
        k = base-layer; cells = [(0, 0)]+[(q*2*r, a) for q in range(1, k) for a in [i*tau/(6*q) for i in range(6*q)]]
        for d, a in cells:
            if left <= 0: break
            w = d*(1 if (round(a/(tau/12)) % 2 == 0) else .9)
            out.append((w*math.cos(a+layer*.5), w*math.sin(a+layer*.5), r+layer*r*2*flat)); left -= 1
        layer += 1
    return out

# ---------------------------------------------------------------- models and pictures
def ph(a, size=1, rot=(0, 0, 0), loc=(0, 0, 0), only=None, tint=None, skip=None):
    """A Poly Haven model, standing on the ground, its longest side `size`."""
    was = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/{a}/{a}.gltf')
    new = [o for o in bpy.data.objects if o not in was]
    if only or skip:
        for o in list(new):
            if o.type == 'MESH' and ((only and not any(w in o.name for w in only)) or (skip and any(w in o.name for w in skip))): new.remove(o); bpy.data.objects.remove(o)
    root = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(root); bpy.context.view_layer.update()
    P = points([o for o in new if o.type == 'MESH']); lo, hi = P.min(0), P.max(0); k = size/max(hi-lo); c = (lo+hi)/2
    for o in new:
        if o.parent not in new: o.parent = root; o.matrix_parent_inverse = Matrix()
    off = bpy.data.objects.new('off', None); bpy.context.collection.objects.link(off); root.parent = off
    root.location = (-c[0]*k, -c[1]*k, -c[2]*k); root.scale = (k, k, k); off.rotation_euler = rot
    bpy.context.view_layer.update(); P = points([o for o in new if o.type == 'MESH'])
    off.location = (loc[0], loc[1], loc[2]-P[:, 2].min())
    if tint:
        for o in new:
            for s in getattr(o, 'material_slots', []):
                t = s.material.node_tree; b = t.nodes.get('Principled BSDF')
                if b and b.inputs['Base Color'].is_linked:
                    src = b.inputs['Base Color'].links[0].from_socket; mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
                    t.links.new(src, mx.inputs[6]); mx.inputs[7].default_value = hexc(tint); t.links.new(mx.outputs[2], b.inputs['Base Color'])
    return off

def points(obs=None):
    """Every vertex in the world, as built."""
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in obs or [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE') and not o.get('bg')]:
        e = o.evaluated_get(dg); me = e.to_mesh()
        if me and len(me.vertices):
            a = np.empty(len(me.vertices)*3, 'f'); me.vertices.foreach_get('co', a); M = np.array(o.matrix_world)
            out.append(a.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])
        e.to_mesh_clear()
    return np.concatenate(out)

def picture(name, size, draw):
    """A texture drawn with PIL; draw(image, pen)."""
    im = Image.new('RGB', size, '#fff'); im = draw(im, ImageDraw.Draw(im)) or im
    p = f'{TMP}/{name}.png'; im.save(p); return p
def cloth(name, base, kind='plain', c2='#d8b45a', c3='#3a1020', n=512):
    """Woven stuff: plain, longyi check, or the waves of acheik silk."""
    b = np.array(hexpx(base), 'f'); A = np.ones((n, n, 3), 'f')*b
    y, x = np.mgrid[0:n, 0:n]/n
    if kind == 'check':
        for p, w, c, a in ((1/6, .012, '#f0ead8', .55), (1/6, .05, '#101018', .35), (1/12, .005, c2, .6)):
            for t in (x, y): A += (np.array(hexpx(c), 'f')-A)*((np.abs((t+.03) % p-p/2) < w/1)[..., None]*a)
    if kind == 'acheik':
        for k, c in enumerate((c2, c3, '#f2e3bd', c2, '#7d9c8a')):
            for r in range(5):
                v = (y*5-r)-(.14+k*.13)-.10*np.sin(x*tau*4+r*1.3)*np.where(np.sin(x*tau*8+r) > 0, 1, .55)
                A += (np.array(hexpx(c), 'f')-A)*((np.abs(v) < (.030 if k % 2 == 0 else .02))[..., None]*.9)
        for r in range(6): A += (np.array(hexpx(c2), 'f')-A)*((np.abs(y*5-r) < .035)[..., None]*.8)
    if kind == 'stripe': A += (np.array(hexpx(c2), 'f')-A)*((np.abs((x*9) % 1-.5) < .08)[..., None]*.8)
    rng = np.random.default_rng(3); weave = .93+.07*np.sin(x*n*pi/1.5)*np.sin(y*n*pi/1.5)+rng.normal(0, .025, (n, n))
    im = Image.fromarray(np.clip(A*weave[..., None], 0, 255).astype('u1')); p = f'{TMP}/{name}.png'; im.save(p); return p
def hexpx(h): h = h.lstrip('#'); return [int(h[i:i+2], 16) for i in (0, 2, 4)]

# ---------------------------------------------------------------- the studio
def studio(out, px=256, samples=40, yaw=-28, pitch=28, margin=.06, warm=1, aspect=1, shadow=True, denoise=True):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = denoise
    sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 8; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THREADS', '4'))
    sc.render.film_transparent = True; sc.cycles.film_transparent_glass = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = .1
    sc.render.resolution_x = int(px*aspect); sc.render.resolution_y = px; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links
    e = N.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(HDR, check_existing=True); mp = N.new('ShaderNodeMapping'); tc = N.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(yaw+60))
    L.new(tc.outputs['Generated'], mp.inputs[0]); L.new(mp.outputs[0], e.inputs[0]); L.new(e.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = .55
    bpy.context.view_layer.update(); P = points(); lo, hi = P.min(0), P.max(0); c = Vector((lo+hi)/2); rad = float(np.linalg.norm(hi-lo))/2
    a, t = math.radians(yaw), math.radians(pitch); back = Vector((math.sin(a)*math.cos(t), -math.cos(a)*math.cos(t), math.sin(t)))
    q = back.to_track_quat('Z', 'Y'); right, up = q @ Vector((1, 0, 0)), q @ Vector((0, 1, 0))
    u, v = P @ np.array(right), P @ np.array(up)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; W, H = u.max()-u.min(), v.max()-v.min(); H *= 1.0
    cam.data.ortho_scale = max(W/aspect, H)*max(1, aspect)*(1+2*margin)
    mid = right*float((u.max()+u.min())/2)+up*float((v.max()+v.min())/2); mid += back*(c.dot(back))
    cam.location = mid+back*rad*6; cam.rotation_euler = q.to_euler(); cam.data.clip_end = rad*20
    def lamp(d, power, col, size):
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); bpy.context.collection.objects.link(l); l.data.energy = power*rad*rad; l.data.color = col; l.data.size = size*rad
        l.location = c+(right*d[0]+up*d[1]+back*d[2]).normalized()*rad*4; l.rotation_euler = (l.location-c).to_track_quat('Z', 'Y').to_euler()
    lamp((-1, 1.1, .7), 190, (1, .86, .66) if warm else (1, 1, 1), 1.4); lamp((1.2, .5, -.8), 130, (1, .72, .45), 1.2); lamp((.8, .2, 1), 26, (.72, .84, 1), 3)
    if shadow:
        g = put(mesh([(c.x-rad*9, c.y-rad*9, lo[2]), (c.x+rad*9, c.y-rad*9, lo[2]), (c.x+rad*9, c.y+rad*9, lo[2]), (c.x-rad*9, c.y+rad*9, lo[2])], [(0, 1, 2, 3)]), mat('#a89078', .9)); g.is_shadow_catcher = True
    sc.render.filepath = out; bpy.ops.render.render(write_still=True)
