"""The big map: an old painted sheet on a teak table with the land standing up from it.
python map.py map.json OUT.png WIDTH SAMPLES   (map.json comes from mapdata.ts)
Writes OUT.png and OUT.json: the 3×4 matrix from world metres (x, h, z, 1) to picture shares."""
import sys, json
from lib import *
D = json.load(open(sys.argv[1])); OUT = sys.argv[2]; WID = int(sys.argv[3]); SM = int(sys.argv[4])
X0, X1, Z0, Z1 = -900, 1890, -880, 720; PAD = 62
XA, XB, ZA, ZB = X0-PAD, X1+PAD, Z0-PAD, Z1+PAD
rng = np.random.default_rng(4); S = 1.5            # texture pixels to a metre
TW, TH = int((XB-XA)*S), int((ZB-ZA)*S); SS = 2
px = lambda x, z, s=S: ((x-XA)*s, (z-ZA)*s)
def soft(a, r): return np.asarray(Image.fromarray(np.clip(a*255, 0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(r)), 'f')/255
def clouds(w, h, cell, oct=5, seed=1):
    g = np.random.default_rng(seed); o = np.zeros((h, w), 'f'); amp = 1; tot = 0
    for _ in range(oct):
        n = Image.fromarray((g.random((max(2, int(h/cell)+2), max(2, int(w/cell)+2)))*255).astype('u1')).resize((w, h), Image.BICUBIC); o += np.asarray(n, 'f')/255*amp; tot += amp; amp *= .55; cell = max(2, cell/2)
    return o/tot
def mask(draw, s=S, blur=0):
    im = Image.new('L', (int((XB-XA)*s), int((ZB-ZA)*s)), 0); draw(ImageDraw.Draw(im), s); a = np.asarray(im, 'f')/255; return soft(a, blur*s) if blur else a
xz = lambda ps, s: [px(p['x'], p['z'], s) for p in ps]
def rect(d, s, x0, z0, x1, z1, v=255): d.rectangle([*px(min(x0, x1), min(z0, z1), s), *px(max(x0, x1), max(z0, z1), s)], fill=v)
def ell(d, s, x, z, a, b, v=255): d.ellipse([*px(x-a, z-b, s), *px(x+a, z+b, s)], fill=v)
ROADS = [(r['line'], r['w']) for r in D['roads']]+[([s['a'], s['b']], s['w']) for s in D['streets']]+[(D['bus'], 8)]
LANES = [(l, 3.5) for l in D['lanes']+D['cart']+[D['path']]]+[(l, 3.5) for v in D['villages'] for l in v['lanes']]
Pl = D['spot']['palace']; RV = D['river']; rx0, rx1 = RV['cx']-RV['half'], RV['cx']+RV['half']
def bank(z, s): return 7*math.sin(z*.013+s)+4*math.sin(z*.037+s*2)
def water(d, s):
    zs = range(int(ZA)+40, int(ZB)-38, 6); d.polygon([px(rx0+bank(z, 1)-6, z, s) for z in zs]+[px(rx1+bank(z, 4)+2, z, s) for z in zs][::-1], fill=255)
    for w, f in ((Pl['outer'], 255), (Pl['half']+2, 0)): rect(d, s, Pl['x']-w, Pl['z']-w, Pl['x']+w, Pl['z']+w, f)
    ell(d, s, D['lake']['x'], D['lake']['z'], D['lake']['rx'], D['lake']['rz']); [ell(d, s, p['x'], p['z'], p['rx'], p['rz']) for p in D['ponds']]
def roads(d, s, k=1, v=255, lanes=True):
    for l, w in (LANES if lanes else [])+ROADS: d.line(xz(l, s), fill=v, width=max(1, round(w*k*s)), joint='curve')
# ------------------------------------------------ the lie of the land
hs = .5; HW, HH = int((XB-XA)*hs), int((ZB-ZA)*hs); zz, xx = np.mgrid[0:HH, 0:HW]; xx = XA+xx/hs; zz = ZA+zz/hs
n1 = clouds(HW, HH, 60, 5, 2); n2 = clouds(HW, HH, 26, 5, 9); H = np.zeros((HH, HW), 'f')
ridge = 1-np.abs(n2*2-1)
for x, z, r, h in D['mount']:
    d = np.hypot(xx-x, zz-z)/(r*1.12)+(n1-.5)*.55; t = np.clip(1-d, 0, 1); H = np.maximum(H, h*1.25*t**1.25*(.55+.75*ridge))
near = np.asarray(Image.fromarray((np.clip(mask(lambda d, s: (roads(d, s, 3.2), water(d, s), [ell(d, s, v['x'], v['z'], v['r']+14, v['r']+14) for v in D['villages']]), hs), 0, 1)*255).astype('u1')).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(8)), 'f')/255
edge = np.clip(np.minimum(np.minimum(xx-X0, X1-xx), np.minimum(zz-Z0, Z1-zz))/45, 0, 1); H *= np.clip(1-near*1.5, 0, 1)*edge
def knoll(x, z, a, b, top, h):
    global H
    u = np.hypot((xx-x)/a, (zz-z)/b); t = np.clip((1-u)/(1-top), 0, 1); k = np.where(u > top+.06, .84+.34*ridge, 1); H = np.maximum(H, h*(.5*t+.5*t*t*(3-2*t))*k)
HK = 1.75; hl, yk = D['hill'], D['yankin']; knoll(hl['x'], hl['z'], hl['rx'], hl['rz'], hl['top'], hl['height']*HK); knoll(yk['x'], yk['z'], yk['r'], yk['r'], yk['top'], yk['height']*HK)
def up(x, z): i, j = int((z-ZA)*hs), int((x-XA)*hs); return float(H[min(HH-1, max(0, i)), min(HW-1, max(0, j))])
# ------------------------------------------------ painting the sheet
def sheet():
    t1, t2, fine = clouds(TW, TH, 420, 6, 3)[..., None], clouds(TW, TH, 90, 5, 5)[..., None], rng.normal(0, .018, (TH, TW, 1)); C = lambda h: np.array(hexpx(h), 'f')/255
    paper = C('#e6cf9c')*(.80+.38*t1)*(1+fine); A = paper.copy()
    def wash(m, c, a): nonlocal A; m = m[..., None]; A = A*(1-m*a)+(C(c)*(.72+.56*t2)*(.9+.2*t1))*(m*a)
    inside = mask(lambda d, s: rect(d, s, X0, Z0, X1, Z1), S, 5); wash(inside, '#8fa65c', .8)
    big = np.asarray(Image.fromarray(H).resize((TW, TH), Image.BICUBIC)); hi = np.clip(big/16, 0, 1); wash(hi, '#5f7a3c', .88); wash(np.clip((big-62)/70, 0, 1), '#8f8256', .8); wash(np.clip((big-130)/70, 0, 1), '#b5a684', .7)
    def pads(d, s):
        for x, z, w, e, _ in D['paddies']: rect(d, s, x-w/2+1, z-e/2+1, x+w/2-1, z+e/2-1)
        a, b = D['paddy']; rect(d, s, a['x'], a['z'], b['x'], b['z'])
    for k, (c, a) in enumerate((('#8ea63a', .85), ('#c9b548', .55))):
        def some(d, s, k=k):
            for i, (x, z, w, e, _) in enumerate(D['paddies']):
                if k == 0 or i*7 % 5 < 2: rect(d, s, x-w/2+1, z-e/2+1, x+w/2-1, z+e/2-1)
        wash(mask(some, S, .6), c, a)
    wash(mask(pads, S, .5)*(np.sin(np.arange(TW)*2*pi/(4.2*S))[None] > .2), '#4f6a22', .35)
    town = mask(lambda d, s: (rect(d, s, 62, -250, 316, 104), [rect(d, s, b['x0'], b['z0'], b['x1'], b['z1']) for b in D['blocks']], [ell(d, s, v['x'], v['z'], v['r']+8, v['r']+8) for v in D['villages']], rect(d, s, D['farm']['x0']+40, D['farm']['z0']+10, D['farm']['x1']-8, D['farm']['z1'])), S, 7); wash(town, '#cfae74', .8)
    [wash(mask(lambda d, s, t=t: rect(d, s, t['x']-t['hx'], t['z']-t['hz'], t['x']+t['hx'], t['z']+t['hz']), S, 1), '#efe6cf', .9) for t in D['temples'].values()]
    W = mask(lambda d, s: water(d, s), S, 1.2); rim = soft(W, 6*S); wash(np.clip(rim*(1-W)*2.4, 0, 1), '#e9d39a', .8); wash(W, '#3f7f86', .95); wash(np.clip(W-soft(W, 16*S), 0, 1)*2, '#a8d0c4', .8)
    wash(mask(lambda d, s: rect(d, s, Pl['x']-Pl['half'], Pl['z']-Pl['half'], Pl['x']+Pl['half'], Pl['z']+Pl['half']), S, 1), '#8fa550', .8)
    o, i_ = mask(lambda d, s: roads(d, s, 1.9), S, .5), mask(lambda d, s: roads(d, s, 1.15), S, .4); wash(o, '#7a4f24', .8); wash(i_, '#f2dca6', .95)
    im = Image.fromarray((np.clip(A, 0, 1)*255).astype('u1')); d = ImageDraw.Draw(im); ink = '#5a3416'
    for g, w in ((20, 3), (26, 1), (38, 2)): d.rectangle([*px(X0-g+8, Z0-g+8), *px(X1+g-8, Z1+g-8)], outline=ink, width=w)
    for k in range(int((X1-X0)/46)+1):
        for z in (Z0-12, Z1+12): x = X0+k*46; d.rectangle([*px(x, z-3), *px(min(X1, x+23), z+3)], fill='#8a2a1e')
    cx, cz = px(-800, 30+0); cx, cz = px(1310, -60+0) if 0 else px(1045, 130)
    for k in range(16): a = k*tau/16; r = (58 if k % 4 == 0 else 40 if k % 2 == 0 else 26)*S; q = .11 if k % 2 == 0 else .07; p = lambda rr, t: (cx+rr*math.sin(t), cz-rr*math.cos(t)); d.polygon([p(r, a), p(12*S, a+q*2.6), (cx, cz)], fill='#8a2a1e' if k % 4 == 0 else '#6a4420'); d.polygon([p(r, a), p(12*S, a-q*2.6), (cx, cz)], fill='#d9a441')
    for r in (34, 37): d.ellipse([cx-r*S, cz-r*S, cx+r*S, cz+r*S], outline=ink, width=2)
    A2 = np.asarray(im, 'f')/255; ex = np.minimum(np.minimum(np.arange(TW)[None]*np.ones((TH, 1)), TW-1-np.arange(TW)[None]), np.minimum(np.arange(TH)[:, None], TH-1-np.arange(TH)[:, None]))/S; burn = np.clip(1-ex/(34+80*(t1[..., 0]-.3)), 0, 1)[..., None]; A2 = A2*(1-burn*.55)+C('#6a3a14')*burn*.28
    for f in range(1, 5): u = np.abs(np.arange(TW)-TW*f/5); A2 *= (1-.10*np.exp(-(u/3.)**2)+.05*np.exp(-((u-6)/5.)**2))[None, :, None]
    for f in (1, 2): u = np.abs(np.arange(TH)-TH*f/3); A2 *= (1-.10*np.exp(-(u/3.)**2)+.05*np.exp(-((u-6)/5.)**2))[:, None, None]
    Image.fromarray((np.clip(A2, 0, 1)*255).astype('u1')).save(f'{TMP}/sheet.png'); Image.fromarray((W*255).astype('u1')).save(f'{TMP}/water.png')
reset()
if not os.path.exists(f'{TMP}/sheet.png') or os.environ.get('PAINT'): sheet()
U = .01; B = lambda x, z, h=0: (x*U, -z*U, h*U)
nx, nz = 820, 470
def land(u, v):
    x, z = XA+u*(XB-XA), ZA+v*(ZB-ZA); e = min(x-XA, XB-x, z-ZA, ZB-z); w = (noise.noise(Vector((x*.02, z*.02, 0)))*7+noise.noise(Vector((x*.07, z*.07, 3)))*3)*(1 if e < 1 else 0)
    cu = max(0, 1-math.hypot(x-XB, z-ZB)/300)**2*46+max(0, 1-math.hypot(x-XA, z-ZA)/260)**2*38+max(0, 1-math.hypot(x-XA, z-ZB)/160)**2*14
    f = 0
    for k in range(1, 5): f += 1.4*math.exp(-((x-XA-(XB-XA)*k/5)/9)**2)
    return (*B(x+(w if min(x-XA, XB-x) < 1 else 0), z+(w if min(z-ZA, ZB-z) < 1 else 0))[:2], (up(x, z)+cu+f+1)*U)
me = grid(nx, nz, land); me.uv_layers[0].data.foreach_set('uv', (np.array([[me.uv_layers[0].data[i].uv[0], 1-me.uv_layers[0].data[i].uv[1]] for i in range(len(me.loops))], 'f')).ravel())
pm = mat(img=f'{TMP}/sheet.png', rough=.86, uv=True, bump=.18, bscale=9, bdetail=8, spec=.25)
# the painted water takes a gloss of its own
t = pm.node_tree; im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(f'{TMP}/water.png'); im.image.colorspace_settings.name = 'Non-Color'; uvn = t.nodes.new('ShaderNodeTexCoord'); t.links.new(uvn.outputs['UV'], im.inputs[0]); mr = t.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .86; mr.inputs[4].default_value = .1; t.links.new(im.outputs[0], mr.inputs[0]); t.links.new(mr.outputs[0], t.nodes['Principled BSDF'].inputs['Roughness'])
put(me, pm).modifiers.new('s', 'SOLIDIFY').thickness = -.012
# ------------------------------------------------ what stands on it
G, WH, RED, BRK, TEAK, THA = gold(), mat('#f3eddc', .5, vary=.06), mat('#8a2a1e', .55, vary=.2), mat('#b0583a', .7, vary=.25), mat('#6a3a1c', .6, vary=.3), mat('#b58f4e', .9, vary=.3, bump=.4, bscale=40)
LATER = []   # set down at the end: Blender's own commands slow down with thousands of things about
def prop(make):
    """Builds one thing, joins it, and returns a function that sets down copies."""
    was = set(bpy.data.objects); make(); new = [o for o in bpy.data.objects if o not in was]; bpy.ops.object.select_all(action='DESELECT'); ok = [o for o in new if o.type in ('MESH', 'CURVE')]
    for o in ok: o.select_set(True)
    bpy.context.view_layer.objects.active = ok[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); o.hide_render = True
    def put_(x, z, s=1, r=0, h=None, sz=None): LATER.append((o, x, z, s, r, h, sz))
    return put_
def set_down():
    for o, x, z, s, r, h, sz in LATER: q = bpy.data.objects.new('p', o.data); bpy.context.collection.objects.link(q); q.location = B(x, z, (up(x, z) if h is None else h)+1); q.rotation_euler.z = r; q.scale = (s*U, s*U, (sz or s)*U)
def gable(w, d, h, rh, wall, roof, stilt=0, eave=.18):
    box(w, d, h, wall, 0, loc=(0, 0, stilt+h/2)); W2, D2 = w*(1+eave)/2, d*(1+eave)/2; z = stilt+h
    put(mesh([(-W2, -D2, z-.1*rh), (W2, -D2, z-.1*rh), (W2, D2, z-.1*rh), (-W2, D2, z-.1*rh), (-W2, 0, z+rh), (W2, 0, z+rh)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)]), roof, smooth=False)
    if stilt: [box(w*.06, w*.06, stilt, TEAK, 0, loc=(sx*w*.42, sy*d*.42, stilt/2)) for sx in (-1, 0, 1) for sy in (-1, 1)]
def tiers(w, n, z, roof, wall, h=5, top=True, shrink=.76):
    for k in range(n):
        s = w*shrink**k; box(s*.72, s*.72, h*.5, wall, 0, loc=(0, 0, z+h*.25)); z += h*.42
        put(mesh([(-s/2, -s/2, z), (s/2, -s/2, z), (s/2, s/2, z), (-s/2, s/2, z), (-s*.3, -s*.3, z+h*.62), (s*.3, -s*.3, z+h*.62), (s*.3, s*.3, z+h*.62), (-s*.3, s*.3, z+h*.62)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]), roof, smooth=False)
        [lathe([(s*.02, 0), (s*.03, s*.05), (.001, s*.17)], G, 8, loc=(a*s/2, b*s/2, z-.1)) for a in (-1, 1) for b in (-1, 1)]; z += h*.56
    if top: lathe([(w*.09, 0), (w*.06, h*.5), (w*.025, h*.9), (w*.035, h*1.1), (.01, h*2.1)], G, 16, loc=(0, 0, z))
def stupa(m=None, base=None, seg=32): m = m or G; box(1.15, 1.15, .12, base or WH, .02, loc=(0, 0, .06)); box(.95, .95, .12, base or WH, .02, loc=(0, 0, .18)); lathe([(.46, .22), (.44, .3), (.38, .34), (.36, .42), (.3, .46), (.29, .6), (.24, .78), (.13, .92), (.1, .98), (.11, 1.02), (.07, 1.12), (.04, 1.3), (.055, 1.34), (.02, 1.4), (.001, 1.62)], m, seg)
ROOFS = [mat(c, .75, vary=.2) for c in ('#a8492c', '#8a3a26', '#b8693c', '#5f7a86', '#7d8a5a', '#9c8a6a')]; WALLS = [mat(c, .8, vary=.1) for c in ('#eadbb4', '#dcb98a', '#cfd8d0', '#e6c6a8', '#d9cfae')]
pagoda = prop(lambda: stupa()); white = prop(lambda: stupa(WH, WH, 10)); hut = [prop(lambda w=w, r=r: gable(8, 6, 3.2, 4, w, r, 2.4)) for w, r in ((TEAK, THA), (mat('#a9804a', .8, vary=.2), THA), (TEAK, ROOFS[3]))]; shop = [prop(lambda i=i: gable(10, 8, 5+i % 3*2.6, 3.4, WALLS[i % 5], ROOFS[i % 6])) for i in range(9)]
flat = [prop(lambda i=i: (box(11, 9, 8+i*3, WALLS[i], .2, loc=(0, 0, 4+i*1.5)), box(11.4, 9.4, .7, WALLS[(i+1) % 5], .1, loc=(0, 0, 8+i*3)), [box(11.1, 9.1, .5, mat('#5b7480', .3), 0, loc=(0, 0, 2.6+j*3)) for j in range(int((6+i*3)/3))])) for i in range(4)]
LEAF = [mat(c, .75, vary=.45, vscale=6, sss=.1, bump=.6, bscale=12) for c in ('#4f7a2a', '#3c6624', '#6b8a34', '#2f5a2a')]
def tree(i): tube([(0, 0, 0), (.1, 0, .9), (0, 0, 1.6)], .14, TEAK); [rough(ball(R.uniform(.55, .85), LEAF[i % 4], sub=3, loc=(R.uniform(-.55, .55), R.uniform(-.55, .55), 1.8+R.uniform(-.2, .7)), scale=(1, 1, .85)), .28, 2.6, i*7+j) for j in range(5)]
def palm(): tube([(0, 0, 0), (.06, 0, 1.6), (0, .05, 3.2)], .1, TEAK); [put(grid(3, 8, lambda u, v: (1.25*v, (u-.5)*.34*math.sin(pi*min(1, v+.12)), 3.25+.55*math.sin(v*2.3)-.75*v*v-.1*abs(u-.5))), LEAF[1], rot=(0, 0, tau*k/11+k % 2*.2)) for k in range(11)]
TREES = [prop(lambda i=i: tree(i)) for i in range(4)]; toddy = prop(palm)
LK, PD = D['lake'], D['ponds']; busy = mask(lambda d, s: (roads(d, s, 2.3), water(d, s), pads_(d, s), rect(d, s, 62, -250, 316, 104), [rect(d, s, b['x0'], b['z0'], b['x1'], b['z1']) for b in D['blocks']], [rect(d, s, t['x']-t['hx'], t['z']-t['hz'], t['x']+t['hx'], t['z']+t['hz']) for t in D['temples'].values()], ell(d, s, 1045, 130, 66, 66)), hs) if 0 else None
def pads_(d, s): [rect(d, s, x-w/2, z-e/2, x+w/2, z+e/2) for x, z, w, e, _ in D['paddies']]
busy = mask(lambda d, s: (roads(d, s, 2.6), water(d, s), pads_(d, s), rect(d, s, 62, -250, 316, 104), [rect(d, s, b['x0'], b['z0'], b['x1'], b['z1']) for b in D['blocks']], [rect(d, s, t['x']-t['hx']-5, t['z']-t['hz']-5, t['x']+t['hx']+5, t['z']+t['hz']+14) for t in D['temples'].values()], ell(d, s, 1045, 130, 66, 66), ell(d, s, hl['x'], hl['z'], 40, 40), ell(d, s, yk['x'], yk['z'], 36, 36), d.line([px(STX := D['stair']['x'], -360, s), px(STX, -640, s)], fill=255, width=int(18*s)), d.line([px(1600, -234, s), px(1730, -234, s)], fill=255, width=int(16*s))), hs, 2.5)
free = lambda x, z: busy[min(HH-1, max(0, int((z-ZA)*hs))), min(HW-1, max(0, int((x-XA)*hs)))] < .12
wood_ = clouds(HW, HH, 90, 3, 31); placed = []
def plant(x, z, s): (toddy if R.random() < .13 and up(x, z) < 12 else R.choice(TREES))(x, z, s*(.8 if 0 else 1), R.random()*6)
n = 0
while n < 6000:
    x, z = R.uniform(X0+14, X1-14), R.uniform(Z0+14, Z1-14); h = up(x, z); w = wood_[int((z-ZA)*hs), int((x-XA)*hs)]
    if not free(x, z) or R.random() > (.95 if 10 < h < 110 else (.05+max(0, w-.48)*7)): continue
    plant(x, z, R.uniform(5.2, 9)); n += 1
homes = D['homes']+[h for v in D['villages'] for h in v['homes']]
for i, h in enumerate(homes):
    if i % 2 == 0 or len(homes) < 60: hut[i % 3](h['x'], h['z'], 1.75, h['r'])
for v in D['villages']: pagoda(v['pagoda']['x'], v['pagoda']['z'], 27); [toddy(v['x']+R.gauss(0, v['r']*.7), v['z']+R.gauss(0, v['r']*.7), 7, R.random()*6) for _ in range(7)]
pagoda(D['pagoda']['x'], D['pagoda']['z'], 34); [toddy(-300+R.uniform(-25, 90), R.uniform(-215, 30), 7.5, R.random()*6) for _ in range(20)]
m_ = D['spot']['mill']; prop(lambda: (gable(16, 11, 7, 5, mat('#9c4a30', .7, vary=.2), ROOFS[3]), lathe([(1.2, 0), (.9, 17)], BRK, 16, loc=(5, 3, 0))))(m_['x'], m_['z'], 1.9, 1.57)
# town houses line the streets
rmask = mask(lambda d, s: (roads(d, s, 1.5), water(d, s)), hs, 0); taken = []
def town(x0, z0, x1, z1, step, keep=.86, big=.25):
    x = x0
    while x < x1:
        z = z0
        while z < z1:
            a, b = x+R.uniform(-3, 3), z+R.uniform(-3, 3); i, j = int((b-ZA)*hs), int((a-XA)*hs)
            if rmask[i-5:i+6, j-5:j+6].max() < .5 and R.random() < keep and not any(abs(a-t[0]) < t[2] and abs(b-t[1]) < t[3] for t in taken): (R.choice(flat) if R.random() < big else R.choice(shop))(a, b, R.uniform(1.15, 1.5), R.choice((0, pi/2, pi)))
            elif R.random() < .25 and rmask[i, j] < .5: R.choice(TREES)(a, b, 4.5)
            z += step
        x += step
for t in D['towers']: taken.append((t['x'], t['z'], t['w']/2+10, t['d']/2+10))
for m in D['markets']: taken.append((m['x'], m['z'], m['hx']+9, m['hz']+9))
c = D['clock']; taken += [(c['x'], c['z'], 16, 16), (D['tpagoda']['x'], D['tpagoda']['z'], 20, 20)]
LM = 1.25; town(66, -246, 312, 102, 17); [town(b['x0']+4, b['z0']+4, b['x1']-3, b['z1']-3, 19) for b in D['blocks']]
for t in D['towers']:
    g = mat(t['tint'], .25, .1, coat=.4); h = t['floors']*3.6*.95; prop(lambda: (box(t['w'], t['d'], h, g, .4, loc=(0, 0, h/2)), [box(t['w']*1.015, t['d']*1.015, 1.5, mat('#2c4450', .12, .3), 0, loc=(0, 0, 3+k*4.9)) for k in range(int(h/4.9))], box(t['w']*.5, t['d']*.5, 4, g, .2, loc=(0, 0, h+2))))(t['x'], t['z'], 1)
for m in D['markets']: prop(lambda: (box(m['hx']*2, m['hz']*2, 5*m['floors'], mat(m['wall'], .7), .3, loc=(0, 0, 2.5*m['floors'])), [box(m['hx']*2+2, m['hz']*2+2, .9, mat(m['trim'], .6), .1, loc=(0, 0, 5*k+4.6)) for k in range(m['floors'])], put_loc(lambda: tiers(18, 3, 0, mat(m['trim'], .6), WH, 5), (0, 0, 5*m['floors']))))(m['x'], m['z'], 1.1) if 0 else None
for m in D['markets']: prop(lambda: (box(m['hx']*2, m['hz']*2, 5*m['floors'], mat(m['wall'], .7), .3, loc=(0, 0, 2.5*m['floors'])), [box(m['hx']*2+2, m['hz']*2+2, .9, mat(m['trim'], .6), .1, loc=(0, 0, 5*k+4.6)) for k in range(m['floors'])], tiers(18, 3, 5*m['floors'], mat(m['trim'], .6), WH, 5)))(m['x'], m['z'], 1.1)
# the palace
hf = Pl['half']
def palace():
    for s in (-1, 1): box(hf*2, 3.5, 7, BRK, .2, loc=(0, s*hf, 3.5)); box(3.5, hf*2, 7, BRK, .2, loc=(s*hf, 0, 3.5)); [(box(1.6, 3.6, 2, BRK, 0, loc=(-hf+k*hf/12+2, s*hf, 7.8)), box(3.6, 1.6, 2, BRK, 0, loc=(s*hf, -hf+k*hf/12+2, 7.8))) for k in range(24)]
palace_ = prop(palace); palace_(Pl['x'], Pl['z'], 1, sz=1.5); gate = prop(lambda: tiers(13, 4, 0, RED, TEAK, 4.6)); [gate(Pl['x']+a*hf, Pl['z']+b*hf, 1.25, h=12) for a in (-1, -.5, 0, .5, 1) for b in (-1, 1)]; [gate(Pl['x']+a*hf, Pl['z']+b*hf, 1.25, h=12) for a in (-1, 1) for b in (-.5, 0, .5)]
prop(lambda: (box(70, 52, 3, WH, .3, loc=(0, 0, 1.5)), tiers(34, 7, 3, RED, TEAK, 7.5, shrink=.78)))(Pl['x'], Pl['z']-4, 1.15); hall = prop(lambda: (gable(22, 15, 8, 8, TEAK, RED, 2), gable(13, 9, 15, 7, TEAK, RED, 2), tube([(-11.5, 0, 18), (11.5, 0, 18)], .4, G))); [hall(Pl['x']+a, Pl['z']+b, 1, r) for a, b, r in ((-30, 14, 0), (30, 14, 0), (-30, -24, pi/2), (30, -24, pi/2), (0, 34, 0), (-16, 52, 0), (16, 52, 0))]
[R.choice(TREES)(Pl['x']+R.uniform(-.88, .88)*hf, Pl['z']+R.uniform(-.88, .88)*hf, 6.5) for _ in range(40)]
# temples, the hill and Yankin
T = D['temples']; k = T['kyauktawgyi']; prop(lambda: (box(54, 62, 3, WH, .3, loc=(0, 0, 1.5)), tiers(40, 4, 3, mat('#3f7a5a', .5), WH, 8)))(k['x'], k['z'], 1); [white(k['x']+a*30, k['z']+b*35, 11) for a in (-1, 1) for b in (-1, 1)]
for n_, big in (('sandamuni', 42), ('kuthodaw', 50)):
    t = T[n_]; pagoda(t['x'], t['z'], big*1.25)
    for i in range(-6, 7):
        for j in range(-6, 7):
            if max(abs(i), abs(j)) > 2 and j*1: white(t['x']+i*t['hx']/6.6, t['z']+j*t['hz']/6.6, 8.2)
su = D['summit']; temple = prop(lambda: (box(30, 30, 4, WH, .3, loc=(0, 0, 2)), box(24, 24, 5, mat('#4f9a8a', .3, coat=.5), .2, loc=(0, 0, 6)), tiers(20, 3, 8, G, WH, 6))); temple(su['x']-3, su['z'], 1.8, h=hl['height']*HK); ys = D['ysummit']; temple(ys['x']-8, ys['z'], 1.5, h=yk['height']*HK)
st = D['stair']; step = prop(lambda: gable(9, 8, 3.4, 3.4, WH, mat('#8a9a94', .5, .3), 0)); q = 0
while q <= 1: z = -378+(st['z1']+378)*q; step(st['x'], z, 1, pi/2); q += .032
y_ = D['ystair']; q = 0
while q <= 1: step(y_['x0']+(y_['x1']-y_['x0'])*q, y_['z'], .9, 0); q += .075
lion = prop(lambda: (box(6, 6, 3, WH, .3, loc=(0, 0, 1.5)), lathe([(2.6, 3), (3, 6), (2.2, 9), (2.6, 12), (1.6, 15), (.1, 17)], WH, 16))); [lion(st['x']+s*13, -366, 1.5) for s in (-1, 1)]; [lion(y_['x0']-5, y_['z']+s*10, 1) for s in (-1, 1)]
# clock tower and town pagoda
prop(lambda: (box(9, 9, 4, WH, .3, loc=(0, 0, 2)), box(6, 6, 24, mat('#efe6cf', .5), .3, loc=(0, 0, 14)), [lathe([(.01, 0), (2.3, 0), (2.3, .3), (.01, .3)], mat('#1c2a3a', .2), 24, loc=(0, -3, 22), rot=(pi/2, 0, 0)), lathe([(2.3, 0), (2.7, .2), (2.3, .5)], G, 24, loc=(0, -3, 22), rot=(pi/2, 0, 0))], tiers(9, 3, 26, mat('#2f6a5a', .5), WH, 4)))(c['x'], c['z'], 1.6); pagoda(D['tpagoda']['x'], D['tpagoda']['z'], 38)
# bridges
ub = D['ubein']; wd = mat('#7a5230', .8, vary=.35)
def run(pts, step):
    out = []
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b['x']-a['x'], b['z']-a['z']); n = max(1, int(L/step)); out += [(a['x']+(b['x']-a['x'])*i/n, a['z']+(b['z']-a['z'])*i/n, math.atan2(-(b['z']-a['z']), b['x']-a['x'])) for i in range(n)]
    return out+[(pts[-1]['x'], pts[-1]['z'], 0)]
deck = prop(lambda: (box(6.2, 5, .8, wd, 0, loc=(0, 0, 11)), [tube([(0, s*2.1, -1), (0, s*2.1, 13.5)], .42, wd) for s in (-1, 1)], [tube([(-3, s*2.1, 13.2), (3, s*2.1, 13.2)], .2, wd) for s in (-1, 1)], tube([(0, -2.1, 6), (0, 2.1, 6)], .3, wd))); [deck(x, z, 1, a, h=0) for x, z, a in run(ub, 5.6)]; pav = prop(lambda: gable(9, 9, 4, 4, wd, ROOFS[3], 11)); [pav(ub[i]['x'], ub[i]['z'], 1.1, 0, h=0) for i in (1, 2, 4)]
br = D['bridge']; stl = mat('#d9dcd6', .4, .4)
span = prop(lambda: (box(31, 11, 1.2, mat('#8a8d8c', .7), 0, loc=(0, 0, 12)), box(3.5, 9, 13, WH, .3, loc=(0, 0, 5.5)), [(tube([(-15.5, s*5, 12.5), (-8, s*5, 21), (0, s*5, 24.5), (8, s*5, 21), (15.5, s*5, 12.5)], .55, stl), [tube([(x, s*5, 12.5), (x, s*5, 24.3-abs(x)**1.6*.11)], .28, stl) for x in (-12, -8, -4, 0, 4, 8, 12)]) for s in (-1, 1)])); [span(br['x0']+15.5+31*i, br['z'], 1, h=0) for i in range(10)]; ramp = mat('#8a8d8c', .7)
for a, b in (((-318, 538), (-240, 560)), ((70, 560), (112, 528))):
    L = math.hypot(b[0]-a[0], b[1]-a[1]); lo = (1, 12) if a[0] < 0 else (12, 1); w = 5; nx_, nz_ = -(b[1]-a[1])/L*w, (b[0]-a[0])/L*w; put(mesh([B(a[0]+nx_, a[1]+nz_, lo[0]+1), B(a[0]-nx_, a[1]-nz_, lo[0]+1), B(b[0]-nx_, b[1]-nz_, lo[1]+1), B(b[0]+nx_, b[1]+nz_, lo[1]+1), B(a[0]+nx_, a[1]+nz_, 0), B(a[0]-nx_, a[1]-nz_, 0), B(b[0]-nx_, b[1]-nz_, 0), B(b[0]+nx_, b[1]+nz_, 0)], [(0, 1, 2, 3), (0, 3, 7, 4), (1, 5, 6, 2)]), ramp, smooth=False)
# jetties, boats, the tea house, the sunset terrace
jet = prop(lambda: (box(20, 5, .8, wd, 0, loc=(0, 0, 3)), [tube([(x, y, -1), (x, y, 4)], .35, wd) for x in (-8, 0, 8) for y in (-2, 2)])); jet(-219, 0, 1.4, h=0); jet(53, 0, 1.4, h=0)
hull = lambda L, W_, H_, m: put(grid(14, 20, lambda u, v: ((v-.5)*L, math.sin((u-.5)*pi)*W_/2*math.sin(pi*min(1, v*.96+.03))**.6, H_*(1-math.cos((u-.5)*pi))+abs(v-.5)**3*H_*6)), m)
def ship(): setattr(hull(34, 10, 4, mat('#2f6a8a', .4, coat=.4)).modifiers.new('s', 'SOLIDIFY'), 'thickness', .4); box(22, 7.5, 3.2, WH, .3, loc=(0, 0, 4.6)); box(18, 7, 2.6, mat('#e8dcc0', .5), .3, loc=(-1, 0, 7.6)); box(23, 8.4, .5, mat('#b3402e', .5), .1, loc=(-.5, 0, 9.2)); lathe([(.9, 9), (.9, 13)], mat('#b3402e', .5), 16, loc=(-6, 0, 0))
def sampan(): setattr(hull(16, 3.4, 1.7, wd).modifiers.new('s', 'SOLIDIFY'), 'thickness', .25); put(grid(10, 4, lambda u, v: (-3+v*6, math.cos(pi*u)*1.5, 1.4+math.sin(pi*u)*1.9)), THA)
ship_, samp = prop(ship), prop(sampan); ship_(-95, 2, 1.5, 0, h=0); ship_(-60, 330, 1.3, 1.5, h=0); ship_(-120, -520, 1.3, 1.7, h=0); [samp(x, z, 1.5, a, h=0) for x, z, a in ((-160, -140, 1.3), (-30, -250, 1.7), (-130, 190, 1.4), (-20, 120, .4), (-170, 420, 1.2), (-60, -720, 1.5), (300, 240, .3), (390, 180, 2.6), (420, 250, .1), (270, 226, 2), (-150, -380, 1.9), (-40, 620, 1.2))]
hh = D['half']; prop(lambda: (gable(20, 13, 5, 6, TEAK, THA, 1), [lathe([(.01, 2.6), (1.4, 2.5), (.01, 3.6)], RED, 12, loc=(x, 10, 0)) for x in (-7, 0, 7)]))(hh['x'], hh['z'], 1.7); ss = D['sunsetAt']; prop(lambda: (box(16, 26, 2, wd, .2, loc=(0, 0, 5)), [tube([(x, y, -1), (x, y, 5)], .5, wd) for x in (-7, 7) for y in (-11, 0, 11)], tiers(12, 2, 6, RED, TEAK, 5)))(ss['x'], ss['z'], 1.2, h=0)
bs = D['spot']['busStation']; prop(lambda: (gable(26, 14, 6, 4, WH, ROOFS[3])))(bs['x'], bs['z']+14, 1.1)
# ------------------------------------------------ the table and what lies on it
tb = mat(img=f'{PT}/rosewood_veneer1/d.jpg', rough=.38, mapscale=(.09, .09, .09), coat=.35, tint='#8a705c', bump=.15, bscale=2); o = box(64, 52, 2, tb, .1, loc=(5, .8, -1.012))
def lay(f, loc, rot=0):
    was = set(bpy.data.objects); f(); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
    for o in bpy.data.objects:
        if o not in was and not o.parent and o is not g: o.parent = g
    g.location = loc; g.rotation_euler.z = rot
import items
lay(lambda: ph('magnifying_glass_01', 4.2, rot=(pi/2, 0, 0)), (18.2, 9.9, .02), -1.1); lay(lambda: ph('brass_diya_lantern', 2.6), (-8.6, 10.3, .0), .2); lay(items.i_tea, (-4.5, 11.2, .1), .6)
for o in bpy.data.objects:
    if o.name.startswith('g') and abs(o.location.x+4.5) < .01: o.scale = (1.5,)*3
set_down()
# ------------------------------------------------ light and lens
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SM; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 3; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THREADS', '4'))
ASP = 1.6; sc.render.resolution_x = WID; sc.render.resolution_y = int(WID/ASP); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = float(os.environ.get('EXP', '.35'))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .75, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); bpy.context.collection.objects.link(sun); sun.data.energy = 3.3; sun.data.angle = .05; sun.data.color = (1, .83, .6); sun.rotation_euler = (math.radians(40), math.radians(-36), 0)
l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); bpy.context.collection.objects.link(l); l.data.energy = 1500; l.data.size = 9; l.data.color = (1, .68, .36); l.location = (-7, 11, 9); l.rotation_euler = (l.location-Vector((1, 2, 0))).to_track_quat('Z', 'Y').to_euler()
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 70; aim = Vector((4.95, .72, 0)); t_ = math.radians(54); cam.location = aim+Vector((0, -math.cos(t_), math.sin(t_)))*float(os.environ.get('DIST', '59.5')); cam.rotation_euler = (cam.location-aim).to_track_quat('Z', 'Y').to_euler(); cam.data.clip_end = 500
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); PM = np.array(cam.calc_matrix_camera(dg, x=WID, y=int(WID/ASP)))@np.array(cam.matrix_world.inverted())
W2B = np.array([[U, 0, 0, 0], [0, 0, -U, 0], [0, U, 0, .01], [0, 0, 0, 1]]); M = PM@W2B; M = np.array([(M[0]+M[3])/2, (M[3]-M[1])/2, M[3]]); M /= M[2, 3]
json.dump({'aspect': ASP, 'hill': HK, 'm': [[round(float(v), 9) for v in r] for r in M]}, open(OUT.replace('.png', '.json'), 'w'))
for x, z in ((X0, Z0), (X1, Z0), (X1, Z1), (X0, Z1)): q = M@np.array([x, 0, z, 1]); print('corner', round(q[0]/q[2], 3), round(q[1]/q[2], 3))
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
