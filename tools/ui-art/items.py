"""A picture of everything that can be bought or carried. python items.py OUT [id …]"""
import sys, time
from lib import *

HERB = lambda: mat('#4f8f2e', .5, vary=.4, sss=.15)
# ------------------------------------------------------------ food
def bowl(c='#f3efe4', rim='#2f5f9e', r=1, h=.62, foot=.45):
    m = china(c); o = lathe([(foot*.92, 0), (foot, .03), (foot, .09), (r*.62, .14), (r*.88, h*.55), (r*.985, h*.93), (r, h), (r*.97, h), (r*.93, h*.9), (r*.82, h*.55), (r*.55, .2), (.01, .17)], m, sub=1)
    tor(r*.992, .014, mat(rim, .2, coat=.5), h-.045); tor(r*.975, .008, mat(rim, .2), h-.10); return o
def tor(R1, r, m, z=0, **k): return tube([(R1*math.cos(tau*i/24), R1*math.sin(tau*i/24), 0) for i in range(24)], r, m, closed=True, loc=(k.pop('x', 0), k.pop('y', 0), z), **k)
def plate(c='#f3efe4', rim='#3d7a55', r=1.15):
    lathe([(r*.55, 0), (r*.58, .05), (r*.72, .07), (r*.97, .17), (r, .185), (r*.96, .19), (r*.7, .10), (.01, .085)], china(c), sub=1); tor(r*.95, .016, mat(rim, .2, coat=.5), .185)
def disc(r, z, m, **k): return lathe([(.01, z), (r*.5, z), (r, z)], m, cap=False, **k)
def noodles(n, r, z, m, w=.022, up=.12):
    for i in range(n):
        a = R.random()*tau; x, y = R.gauss(0, r*.3), R.gauss(0, r*.3); q = []
        for k in range(R.randint(6, 10)):
            a += R.uniform(-1.1, 1.1); x += math.cos(a)*.17; y += math.sin(a)*.17; d = math.hypot(x, y)
            if d > r: x *= r/d; y *= r/d; a += 2
            q.append((x, y, z+R.uniform(-.04, up)*(1-(d/r)**2*.7)))
        tube(q, w, m, 8)
def leaves(n, r, z, m=None, s=.07):
    m = m or HERB()
    for _ in range(n):
        d = r*math.sqrt(R.random()); a = R.random()*tau
        o = shape(spline([(0, -1), (.55, -.2), (.3, .8), (0, 1), (-.3, .8), (-.55, -.2)], 4), .05, m, 0, loc=(d*math.cos(a), d*math.sin(a), z+R.uniform(0, .07)), rot=(R.uniform(-.5, .5), R.uniform(-.5, .5), R.random()*tau), scale=(s, s, s))
def rings(n, r, z):
    m = mat('#7cb648', .4, sss=.2)
    for _ in range(n): d = r*math.sqrt(R.random()); a = R.random()*tau; tor(.038, .012, m, z+R.uniform(.02, .07), x=d*math.cos(a), y=d*math.sin(a), rot=(R.uniform(-.6, .6), R.uniform(-.6, .6), 0))
def chunks(n, r, z, m, s=.16, amp=.35, sq=(1, 1, .7), up=.1):
    for i in range(n):
        d = r*math.sqrt(R.random()); a = R.random()*tau; o = ball(s*R.uniform(.75, 1.2), m, sub=3, loc=(d*math.cos(a), d*math.sin(a), z+R.uniform(0, up)), rot=(R.random()*3, R.random()*3, R.random()*3), scale=sq); rough(o, s*amp, 1.6/s, i+1)
def egg(x, y, z, t=.5, s=.24):
    w = mat('#fbf7ec', .25, sss=.3, coat=.3); o = lathe([(.001, 0), (.3, -.28), (.55, -.5), (.7, -.62), (.72, -.64), (.001, -.64)][::-1], w, sub=1, cap=False, loc=(x, y, z), rot=(t, 0, .6), scale=(s, s*1.25, s))
    o.location.z += s*.65; o.rotation_euler = (t, .1, .6); up = o.rotation_euler.to_matrix() @ Vector((0, 0, 1))
    o.scale = (s, s*1.25, -s); o.location = Vector((x, y, z)); ball(s*.4, mat('#f08a1c', .35, sss=.3, vary=.15), loc=Vector((x, y, z))+up*s*.62, scale=(1, 1.1, .45), rot=(t, .1, .6))
def soup(broth, nood, tops, rim='#2f5f9e', c='#f3efe4', dry=False, w=.022, clear=False):
    bowl(c, rim); 
    if not dry: disc(.86, .43, mat(broth, .12, vary=.25, vscale=7, coat=.8, bump=.05, bscale=9))
    noodles(95 if dry else 70, .68 if dry else .62, .44 if dry else .42, mat(nood, .32, sss=.25, coat=.25), w, .3 if dry else .12)
    tops()
def stick(a, b, m, r=.022): return tube([a, tuple((p+q)/2 for p, q in zip(a, b)), b], r, m)
def chopsticks(): 
    m = mat('#5a2415', .3, coat=.6); stick((-.2, .55, .69), (1.45, .35, .62), m, .025); stick((-.18, .45, .69), (1.45, .2, .62), m, .025)
PORK = lambda: mat('#8a3c1c', .3, vary=.45, vscale=6, coat=.5, sss=.1)
CHICK = lambda: mat('#d8a05a', .38, vary=.35, vscale=7, sss=.2, coat=.2)
NUT = lambda: mat('#c98f4a', .5, vary=.3)
FRIED = lambda c='#c9812e': mat(c, .42, vary=.5, vscale=6, bump=.7, bscale=14, coat=.15)
def i_mohinga(eg=False):
    def t():
        chunks(7, .5, .46, FRIED(), .11, .5); leaves(22, .55, .5); rings(9, .5, .49)
        if eg: egg(-.25, -.2, .5, .25); egg(.3, -.05, .5, -.2)
        else: ball(.001, HERB())
        ph('food_lime_01', .01) if 0 else None
    soup('#b5762a', '#efe6cf', t)
i_mohingaEgg = lambda: i_mohinga(True)
def i_meeshay(): soup('#7a3d1a', '#f1ead8', lambda: (chunks(10, .45, .52, PORK(), .12), leaves(20, .5, .55), rings(12, .5, .52), chunks(14, .5, .55, NUT(), .03)), '#9a2b2b'); chopsticks()
def i_montti(): soup('', '#f3e7bd', lambda: (chunks(11, .5, .66, CHICK(), .12), leaves(20, .5, .7), chunks(20, .5, .7, NUT(), .03)), '#2f7a5a', dry=True, w=.032)
def i_tofuNoodle(): soup('#e7b33a', '#f1e7c6', lambda: (chunks(7, .4, .47, PORK(), .09), leaves(18, .5, .5), chunks(22, .5, .48, NUT(), .028), tube([(-.4, .1, .48), (0, -.25, .48), (.4, .1, .48), (0, .3, .48)], .02, mat('#8a2a12', .2))), '#a9742a')
def i_shan(): soup('#c65a22', '#f4eddc', lambda: (chunks(9, .42, .47, CHICK(), .11), leaves(20, .55, .5), rings(12, .5, .48), chunks(16, .5, .48, NUT(), .03)), '#4a4f9a'); chopsticks()
def i_shanDry(): soup('', '#f2e3c4', lambda: (chunks(9, .42, .68, CHICK(), .1), leaves(16, .5, .7), rings(10, .5, .7), chunks(44, .55, .68, NUT(), .032)), '#4a4f9a', dry=True)
def rice(x=-.25, y=.15, r=.62, h=.42):
    m = mat('#fbf8ef', .45, sss=.3); o = ball(1, m, 48, loc=(x, y, .1), scale=(r, r, h)); rough(o, .05, 5)
    g = ball(.034, m, 8); g.scale = (.6, .6, 1.7); g.location.z = -50; g['bg'] = 1; g.hide_render = True
    for _ in range(620):
        a = R.random()*tau; t = math.acos(R.uniform(.02, 1)); v = (math.sin(t)*math.cos(a), math.sin(t)*math.sin(a), math.cos(t)); q = copy(g, (x+v[0]*r*1.01, y+v[1]*r*1.01, .1+v[2]*h*1.03), (R.random()*3, R.random()*3, R.random()*3), (.6, .6, 1.7)); q.hide_render = False
def curry(c, top, side=None):
    plate('#f3efe4', '#2f5f9e', 1.25); rice(-.3, .25, .68, .45)
    o = disc(.62, .15, mat(c, .15, vary=.4, vscale=6, coat=.8), loc=(.35, -.38, 0), scale=(1, .8, 1)); rough(o, .05, 2)
    for o in top(): pass
    leaves(9, .3, .3)
def at(f, x, y):
    was = set(bpy.data.objects); f()
    for o in bpy.data.objects:
        if o not in was and not o.parent: o.location.x += x; o.location.y += y
    return []
def i_curryChicken(): curry('#b0521a', lambda: at(lambda: chunks(8, .38, .2, mat('#c06a28', .25, vary=.4, coat=.7), .19, .3), .36, -.38)); 
def i_curryPork(): curry('#8f2b16', lambda: at(lambda: chunks(10, .38, .2, mat('#a03a1c', .2, vary=.5, coat=.9), .16, .2, (1, .9, .8)), .36, -.38))
def fish(m, L=1.1, loc=(0, 0, 0), rot=(0, 0, 0), eye=True):
    def f(u, v):
        a = u*tau; x = (v-.5)*L; w = math.sin(pi*min(1, v*1.08+.02))**.75*(1-.35*v) if v < .93 else .12
        return (x, math.cos(a)*w*.10*L, math.sin(a)*w*.20*L)
    b = put(grid(24, 30, f, True), m); t = shape([(0, 0), (.22*L, .17*L), (.17*L, 0), (.22*L, -.17*L)], .02, m, .005); t.rotation_euler = (pi/2, 0, 0); t.location.x = L*.44; t.location.y = .01
    fin = shape([(0, 0), (.34*L, 0), (.3*L, .07*L), (.06*L, .11*L)], .015, m, .004); fin.rotation_euler = (pi/2, 0, 0); fin.location = (-.16*L, .01, .17*L)
    g = bpy.data.objects.new('fish', None); bpy.context.collection.objects.link(g)
    obs = [b, t, fin]
    if eye: obs += [ball(.03*L, mat('#e8e2cc', .2), 12, loc=(-.37*L, -.065*L, .045*L)), ball(.018*L, mat('#111111', .1), 12, loc=(-.375*L, -.088*L, .045*L))]
    for o in obs: o.parent = g
    g.location = loc; g.rotation_euler = rot; return g
def i_curryFish(): curry('#b8651f', lambda: [fish(mat('#a9743c', .3, vary=.5, vscale=9, coat=.5, bump=.3, bscale=30), 1.0, (.3, -.42, .3), (pi/2-.25, 0, .2))] and [])
def i_curryBean(): curry('#d9a02c', lambda: at(lambda: (chunks(26, .42, .17, mat('#e0ac3c', .3, coat=.5), .05, .1)), .36, -.38)); leaves(16, .3, .25, s=.13)
def glasscup(liq, top=None, h=.9, r=.42, tap=.78, saucer=False, fill=.84, straw=None, ice=False):
    b = r*tap; q = lambda t: b+(r-b)*t; lathe([(b*.9, 0), (b, .03)]+[(q(t), h*t) for t in (.1, .5, .9, .96, .985)]+[(r*.985, h), (r*.955, h)]+[(q(t)*.94, h*t) for t in (.985, .96, .9, .5, .12)]+[(b*.9, .09), (.01, .08)], glass(), sub=1)
    w = b+(r-b)*fill; lathe([(.01, .095), (b*.91, .1), (w*.925, h*fill), (.01, h*fill)], liq, cap=False)
    if top: disc(w*.925, h*fill+.006, top)
    if straw: tube([(-.05, .05, .2), (.14, .0, h*.95), (.2, 0, h*1.35)], .03, mat(straw, .3))
    if saucer: lathe([(.3, -.07), (.35, -.05), (.72, .03), (.74, .045), (.7, .04), (.34, -.03), (.01, -.03)], china(), sub=1); stick((.3, -.5, .06), (.66, .25, .12), steel(), .018)
def i_tea(c='#c07a3a', f='#dca768'): glasscup(mat(c, .2, sss=.1), mat(f, .3, vary=.15, vscale=14), .82, .44, .74, True)
def i_teaStrong(): i_tea('#93501e', '#b9783c')
def i_coffee(): i_tea('#2a1409', '#4a2712')
def i_lime(): glasscup(mat('#e6ecb0', .05, trans=.8), None, 1.35, .42, .8, straw='#3aa060', fill=.85); [box(.2, .2, .2, glass('#f4ffff'), .03, loc=(R.uniform(-.15, .15), R.uniform(-.15, .15), 1.0+i*.05), rot=(i, i*2, i)) for i in range(4)]; ph('food_lime_01', .5, loc=(.62, -.35, 0), only=None)
def i_sugarcane():
    glasscup(mat('#b9c254', .15, trans=.35), mat('#dfe3a0', .4, vary=.2, vscale=14), 1.35, .42, .8, straw='#d84a3a'); m = mat('#8fa04a', .45, vary=.3); [(tube([(.55+k*.13, .25, 0), (.58+k*.13, .28, .8), (.62+k*.15, .3, 1.5+k*.06)], .065, m), [tor(.068, .01, mat('#5c6a2c', .6), z, x=.57+k*.13+z*.03, y=.27+z*.02) for z in (.3, .75, 1.2)]) for k in range(3)]
def i_avocado(): glasscup(mat('#a9c46a', .35, sss=.2), mat('#c2d78a', .4, vary=.1), 1.35, .42, .8, straw='#f0f0e6'); ph('food_avocado_01', .75, loc=(.75, -.25, 0))
def scoop(x, y, z, r, c): o = ball(r, mat(c, .55, sss=.3, bump=.5, bscale=10, vary=.1), sub=5, loc=(x, y, z)); rough(o, r*.12, 3/r, 2)
def i_falooda(): glasscup(mat('#f3b3c4', .25, sss=.2), None, 1.45, .46, .66); scoop(0, 0, 1.42, .34, '#fbf0d8'); lathe([(.01, .3), (.3, .3), (.34, .6), (.01, .6)], mat('#c0304a', .15, trans=.3)); chunks(9, .2, 1.68, mat('#c83040', .3), .035, .1); stick((.1, .1, .9), (.55, .2, 2.0), steel())
def i_icecream():
    lathe([(.3, 0), (.34, .04), (.12, .12), (.1, .3), (.4, .5), (.62, .72), (.58, .72), (.36, .53), (.01, .42)], glass(), sub=1); scoop(-.22, -.08, .78, .33, '#f7e3b0'); scoop(.24, -.08, .78, .33, '#6b3a22'); scoop(0, .2, 1.0, .33, '#f2a6b4'); box(.34, .03, .8, FRIED('#d9a35a'), .01, loc=(.35, .25, 1.15), rot=(0, .45, 0))
def i_coconut():
    g = mat('#6f9a3a', .4, vary=.3, vscale=3, coat=.2); o = lathe([(.25, 0), (.6, .12), (.82, .5), (.8, .95), (.55, 1.32), (.42, 1.38)], g, cap=False, sub=1); lathe([(.42, 1.38), (.4, 1.4), (.26, 1.4), (.24, 1.36), (.24, 1.2)], mat('#f6efdd', .6, vary=.1), cap=False); disc(.25, 1.3, mat('#eef0e0', .05, trans=.5)); tube([(0, 0, 1.0), (.1, 0, 1.6), (.35, 0, 2.05)], .04, mat('#e04a3a', .3))
def bottle(m, cap, label=None, h=1.9, r=.36, liq=None, neck=.13):
    lathe([(r*.9, 0), (r, .05), (r, h*.58), (r*.86, h*.68), (neck, h*.84), (neck, h*.93)], m, sub=1, cap=True); lathe([(neck*1.25, h*.91), (neck*1.25, h), (.01, h)], cap)
    if label: lathe([(r*1.012, h*.2), (r*1.012, h*.5)], mat(img=label, rough=.45, uv=True, mapscale=(2, 1, 1)), cap=False)
def lab(name, bg, fg, word, band=None, size=(512, 256)):
    from PIL import ImageFont
    def d(im, p):
        W, H = size; p.rectangle([0, 0, W, H], fill=bg); p.rectangle([0, H*.06, W, H*.12], fill=band or fg); p.rectangle([0, H*.88, W, H*.94], fill=band or fg)
        p.ellipse([W*.5-H*.28, H*.22, W*.5+H*.28, H*.78], fill=band or fg); p.ellipse([W*.5-H*.22, H*.28, W*.5+H*.22, H*.72], fill=bg)
        f = ImageFont.load_default(H*.3*3.2/max(3, len(word))+10); p.text((W/2, H/2), word, fill=fg, anchor='mm', font=f)
    return picture(name, size, d)
def i_water(): bottle(mat('#dff1fb', .03, trans=.92, ior=1.2), mat('#2f7fd0', .35), lab('wat', '#2f7fd0', '#ffffff', 'WATER'))
def i_peanutOil(): bottle(mat('#e8a21c', .05, trans=.75, ior=1.3), mat('#b3202e', .35), lab('oil', '#ffe9a8', '#a3281e', 'OIL'), 2.0, .48)
def i_vitamins(): bottle(mat('#5a2408', .08, trans=.5), mat('#e8e2d0', .35), lab('vit', '#f4efe0', '#b3202e', 'TONIC'), 1.5, .42, neck=.17)
def i_paratha():
    plate(); m = mat('#e2b56a', .45, vary=.5, vscale=7, bump=.5, bscale=9, color2='#9a5a22')
    for k in range(3): o = lathe([(.01, 0), (.78, 0), (.82, .03), (.78, .07), (.01, .08)], m, loc=(.03*k, -.03*k, .12+k*.075), rot=(0, 0, k)); rough(o, .05, 3, k)
    for _ in range(90): a, d = R.random()*tau, .5*math.sqrt(R.random()); box(.02, .02, .02, mat('#ffffff', .2) if _ == 0 else bpy.data.materials[-1], 0, loc=(d*math.cos(a), d*math.sin(a), .37))
def tet(m, s=.42, **k):
    o = put(mesh([(0, 0, .75), (.72, 0, 0), (-.36, .62, 0), (-.36, -.62, 0)], [(0, 1, 2), (0, 2, 3), (0, 3, 1), (3, 2, 1)]), m, scale=(s, s, s), **k); b = o.modifiers.new('b', 'BEVEL'); b.width = .11; b.segments = 3; q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = 3; return o
def i_samosa():
    plate(); m = FRIED('#d79440')
    for x, y, z, r in ((-.4, -.2, .12, .2), (.35, -.35, .12, 1.4), (.05, .4, .12, 2.5), (0, -.02, .42, .9)): tet(m, .62, loc=(x, y, z), rot=(.1, .1, r))
def dough(pts, r, m, seed=1, n=5): o = tube(pts, r, m, 12, taper=[.6]+[1+.15*math.sin(i*2+seed) for i in range(len(pts)-2)]+[.6]); return o
def i_ikyakway():
    plate(); m = FRIED('#cf8c38')
    for k in range(3): z = .25+(k == 2)*.26; y = (-.22, .22, 0)[k]; [dough([(-.95+i*.19, y+s*.07+.02*math.sin(i*2), z+.02*math.sin(i*3)) for i in range(11)], .115, m, k+s) for s in (-1, 1)]
def i_nanbya():
    plate(); m = mat('#ecd09a', .6, vary=.3, color2='#a8642a', vscale=4, bump=.5, bscale=8); o = put(grid(40, 20, lambda u, v: (math.cos(u*tau)*v*.8, math.sin(u*tau)*v*.55*(1+.25*math.cos(u*tau)), .05*(1-v**6)), True), m, loc=(-.2, .2, .2), rot=(.1, .1, .5)); rough(o, .09, 3); o.modifiers.new('s', 'SOLIDIFY').thickness = .06
    at(lambda: bowl('#f3efe4', '#9a2b2b', .5, .34, .24), .5, -.5); at(lambda: [ball(.055, bpy.data.materials.get('pea') or mat('#d9b25a', .35, name='pea', vary=.2), 12, loc=(.36*math.sqrt(R.random())*math.cos(a), .36*math.sqrt(R.random())*math.sin(a), .28+R.random()*.07)) for a in [R.random()*tau for _ in range(70)]], .5, -.5)
def i_gourd():
    plate(); m = FRIED('#dba243')
    for k in range(9): o = box(.95, .2, .16, m, .07, loc=(R.uniform(-.1, .1), -.5+(k % 5)*.25, .2+(k//5)*.2), rot=(R.uniform(-.1, .1), 0, R.uniform(-.25, .25))); o.modifiers.new('s', 'SUBSURF').render_levels = 2; 
def i_shanTofu():
    plate(); m = mat('#eab53c', .4, vary=.4, color2='#b8741e', vscale=6, bump=.4, bscale=14)
    for k, (x, y, z) in enumerate(heap(9, .24, flat=.7)): shape(spline([(-.28, -.2), (.28, -.2), (0, .3)], 5), .2, m, .05, loc=(x*1.1, y*1.1, z-.06), rot=(R.uniform(-.2, .2), R.uniform(-.2, .2), R.random()*6))
def fritters(n=13, c='#c77a28', s=.24, amp=.55): plate(); m = FRIED(c); [rough(ball(s, m, sub=4, loc=(x, y, z+.06), rot=(R.random()*6, R.random()*6, 0), scale=(1.1, 1, .8)), s*amp, 1.5/s, i) for i, (x, y, z) in enumerate(heap(n, s*.95, flat=.72))]
def i_friedMix(): fritters()
def prawn(m, s=1, **k):
    o = tube([(.5*math.cos(a), .5*math.sin(a), 0) for a in [-.5+i*.42 for i in range(10)]], .17, m, 16, taper=[.35, .8, 1.1, 1.15, 1.05, .9, .75, .6, .42, .25], **k); o.scale = (s,)*3; return o
def i_prawnFried():
    plate(); m = mat('#e8813a', .35, vary=.35, bump=.5, bscale=12, coat=.3); [prawn(m, .62, loc=(x, y, z), rot=(R.uniform(-.4, .4), R.uniform(-.4, .4), R.random()*6)) for x, y, z in heap(9, .27, flat=.7)]; leaves(9, .9, .18, s=.12)
def i_prawns(): at(lambda: bask(.95, .35), 0, 0); m = mat('#e07a4a', .5, vary=.4); [prawn(m, .3, loc=(d*math.cos(a), d*math.sin(a), .32+R.random()*.15+.25*(1-d)), rot=(R.random()*6, R.random()*6, R.random()*6)) for a, d in [(R.random()*tau, .8*math.sqrt(R.random())) for _ in range(110)]]
def i_fishFried(): plate('#f3efe4', '#2f5f9e', 1.3); m = mat('#b06a24', .35, vary=.5, vscale=10, bump=.5, bscale=25, coat=.4); fish(m, 1.6, (-.05, -.28, .28), (pi/2-.2, 0, .1)); fish(m, 1.5, (.05, .25, .33), (pi/2-.2, 0, -.1)); leaves(12, .9, .2, s=.13)
def i_fishDry():
    at(lambda: bask(1.15, .25), 0, 0); m = mat('#a98a5c', .6, vary=.5, vscale=8, bump=.4, bscale=26, color2='#5c4630'); [fish(m, 1.35, (R.uniform(-.1, .1), -.55+k*.22, .3+.05*(k % 2)), (pi/2-.5, 0, R.uniform(-.25, .25))) for k in range(6)]
def bask(r=1, h=.4, c='#b98a4e'):
    m = mat(c, .7, vary=.35, vscale=9, bump=.3); disc(r*.86, .03, m); n = 26
    for k in range(7): z = .03+h*k/6; q = r*(.86+.14*k/6); tube([((q+.025*(1 if (i+k) % 2 else -1))*math.cos(tau*i/n/1), (q+.025*(1 if (i+k) % 2 else -1))*math.sin(tau*i/n), z) for i in range(n)], .036, m, closed=True)
    tor(r*1.02, .055, m, h+.03)
def mix(lst, r, z, s):
    for _ in range(0): pass
def i_bread():
    m = mat('#c98238', .45, vary=.35, vscale=3, color2='#8a4a18', bump=.25, bscale=18, coat=.15); w = mat('#f2dfb8', .8, bump=.8, bscale=30)
    sec = [(-.42, 0), (.42, 0), (.44, .45), (.52, .6), (.42, .86), (0, .98), (-.42, .86), (-.52, .6), (-.44, .45)]
    o = shape(spline(sec, 5), 1.25, m, .09, rot=(pi/2, 0, pi/2)); [shape(spline(sec, 5), .11, m, .015, loc=(1.36+k*.2, 0, 0), rot=(pi/2-0, 0, pi/2)) for k in range(0)]
    for k in range(3): g = shape([(x*.93, y*.95+.025) for x, y in spline(sec, 5)], .11, w, .01, loc=(1.3+k*.24, .02*k, 0), rot=(pi/2, 0, pi/2)); e = shape(spline(sec, 5), .09, m, .01, loc=(1.31+k*.24, .02*k, 0), rot=(pi/2, 0, pi/2)); g.rotation_euler = e.rotation_euler = (pi/2-.0, .12*k+.05, pi/2)
i_bread.view = dict(yaw=35)
def i_cake():
    plate('#f3efe4', '#c2933a', 1.1); ph('carrot_cake', 1.25, loc=(0, 0, .09))
def i_creamBun():
    plate('#f3efe4', '#c2933a', 1.05); m = mat('#c97f34', .3, vary=.25, color2='#8f4e1a', vscale=2, coat=.5); w = mat('#fff8e6', .4, sss=.3)
    for x, y in ((-.42, .1), (.42, -.12)): ball(.42, m, 48, loc=(x, y, .28), scale=(1, 1.1, .5)); o = ball(.4, w, 48, loc=(x, y, .42), scale=(1, 1.1, .35)); rough(o, .05, 5); ball(.42, m, 48, loc=(x, y, .5), scale=(1, 1.1, .75))
def i_cakeBox(): ph('strawberry_chocolate_cake', 1.4)
def tin(c, band, word, r=.9, h=.5, lid=True):
    lathe([(r, 0), (r, h), (.01, h)], mat(img=lab('tin'+word, c, band, word), rough=.3, metal=.3, uv=True, mapscale=(3, 1, 1)), cap=False)
    lathe([(r*1.02, h*.72), (r*1.03, h*.74), (r*1.03, h*1.05), (r*.97, h*1.1), (.01, h*1.1)], mat(c, .3, .4, coat=.5), cap=False)
def i_cookies():
    tin('#1f3f86', '#f2c14a', 'BUTTER'); 
    for k, (x, y, z) in enumerate(((.95, -.75, 0), (1.2, -.35, .0), (.55, -1.0, .0), (.95, -.7, .13))): lathe([(.01, 0), (.25, 0), (.27, .05), (.24, .1), (.1, .12), (.01, .08)], mat('#dba457', .6, vary=.3, color2='#b0742e', vscale=5, bump=.3), loc=(x, y, z)); tor(.14, .035, mat('#e2b068', .6), z+.11, x=x, y=y)
def i_semolina():
    plate(); m = mat('#c98b3e', .5, vary=.3, color2='#8f5620', vscale=8, bump=.4, bscale=30); t = mat('#6e3612', .35, vary=.3, coat=.3)
    for x, y, z in ((-.35, -.28, 0), (.35, -.28, 0), (-.35, .35, 0), (.35, .35, 0), (0, .02, .36)): box(.56, .52, .3, m, .03, loc=(x, y, z+.27)); box(.56, .52, .05, t, .02, loc=(x, y, z+.435)); [ball(.03, mat('#f5eedc', .6) if 0 else NUT(), 8, loc=(x+R.uniform(-.2, .2), y+R.uniform(-.18, .18), z+.47), scale=(1, .5, .4)) for _ in range(5)]
def i_linmayar():
    plate(); m = mat('#f4e6c2', .4, vary=.2, color2='#d09a4a', vscale=5, sss=.2); g = HERB(); e = mat('#f2b53a', .4)
    for x, y, z in heap(10, .25, flat=.75): ball(.25, m, 24, loc=(x, y, z+.08), scale=(1, 1, .8)); tor(.2, .025, mat('#c98a3e', .5), z+.16, x=x, y=y); [ball(.035, e if k % 2 else g, 8, loc=(x+R.uniform(-.1, .1), y+R.uniform(-.1, .1), z+.27)) for k in range(5)]
def i_lonyaybaw():
    bowl('#f3efe4', '#9a2b2b'); m = mat('#fdfaf0', .25, sss=.4, coat=.3); w = mat('#f5f0e2', .8)
    for x, y, z in heap(14, .2, flat=.8): ball(.2, m, 24, loc=(x, y, z+.3))
    for _ in range(140): a, d = R.random()*tau, .6*math.sqrt(R.random()); tube([(0, 0, 0), (.05, .01, .01), (.11, 0, 0)], .01, w, loc=(d*math.cos(a), d*math.sin(a), .85-.45*d*d+R.random()*.06), rot=(R.random(), R.random(), R.random()*6))
def i_paungdin():
    g = mat('#8f9a4e', .5, vary=.35, color2='#5d4a26', vscale=4); r_ = mat('#f3ead6', .5, bump=1, bscale=40, sss=.2)
    for k, (x, z) in enumerate(((-.3, .2), (.15, .2), (-.08, .56))): o = lathe([(.19, 0), (.2, .02), (.2, 1.9), (.17, 1.9), (.17, 1.82)], g, loc=(x, 0, z), rot=(pi/2, 0, .06*(k-1)), cap=True); lathe([(.01, 0), (.165, 0), (.165, 1.915), (.14, 1.95), (.01, 1.96)], r_, loc=(x, 0, z), rot=(pi/2, 0, .06*(k-1))); [tor(.204, .016, mat('#6c7434', .6), 0, x=0) for _ in range(0)]
    lathe([(.0, 0), (.16, 0), (.16, 1.0), (.0, 1.02)], r_, loc=(.65, -1.1, .17), rot=(pi/2, 0, 1.0)); lathe([(.17, 0), (.2, .0), (.2, .55), (.17, .55)], g, loc=(.65, -1.1, .17), rot=(pi/2, 0, 1.0))
i_paungdin.view = dict(yaw=25, pitch=35)
def cob(m=None, loc=(0, 0, 0), rot=(0, 0, 0), L=1.5, char=True, husk=True):
    a = m or mat('#f2bd34', .3, sss=.2, coat=.3); b = mat('#8a4c14', .5) if char else a; g = bpy.data.objects.new('cob', None); bpy.context.collection.objects.link(g); k0 = ball(.06, a, 10); k1 = ball(.06, b, 10); k0.location.z = k1.location.z = 0; k0.hide_render = k1.hide_render = True; k0['bg'] = k1['bg'] = 1
    core = lathe([(.12, 0), (.2, .1), (.2, L*.7), (.08, L)], a); core.parent = g
    for j in range(int(L/.085)):
        t = j*.085/L; r = .225*(1-max(0, t-.55)**2*2.6)*(min(1, .75+t*3))
        for i in range(15): q = copy(k1 if char and R.random() < .22 else k0, (r*math.cos(tau*i/15), r*math.sin(tau*i/15), j*.085+.04), (0, 0, tau*i/15), (.9, .78, .78)); q.hide_render = False; q.parent = g
    if husk:
        h = mat('#a9b45e', .6, vary=.3, sss=.2)
        for i in range(5): u = put(grid(7, 14, lambda u, v: ((.25+.35*v*v)*1, (u-.5)*.34*math.sin(pi*min(1, v*.9+.1)), -.3+v*1.0)), h, rot=(0, 0, tau*i/5+.3)); u.modifiers.new('s', 'SOLIDIFY').thickness = .012; u.parent = g
    g.location = loc; g.rotation_euler = rot; return g
def i_corn(): cob(loc=(-.9, .25, .3), rot=(0, pi/2, .1)); cob(loc=(-.9, -.4, .3), rot=(0, pi/2, -.12))
def i_skewers():
    plate('#f3efe4', '#9a2b2b', 1.25); w = mat('#d9b47a', .7); m = PORK(); m2 = mat('#c98a5a', .35, vary=.4, coat=.5)
    for k in range(5): y = -.5+k*.25; tube([(-1.2, y, .25), (0, y*.9, .27), (1.45, y*.7, .33)], .016, w); [rough(ball(.13, m if (i+k) % 3 else m2, sub=3, loc=(-.85+i*.25, y*.93, .27), scale=(1, 1, .8)), .05, 7, i+k) for i in range(6)]
def i_teaSalad():
    plate('#f3efe4', '#3d7a55', 1.15); g = mat('#35491a', .4, vary=.6, color2='#6b7a2c', vscale=9, coat=.3); o = ball(.5, g, sub=5, loc=(0, 0, .12), scale=(1, 1, .5)); rough(o, .2, 6); leaves(40, .4, .33, g, .09); d = {'n': NUT(), 's': mat('#f2e8cf', .5), 't': mat('#cf2f22', .3, coat=.4), 'y': mat('#e3a93a', .4)}
    for k, c in enumerate('nsty'):
        a = k*tau/4+.4; at(lambda: chunks(16 if c != 's' else 60, .2, .17, d[c], .065 if c != 's' else .022, .15), .72*math.cos(a), .72*math.sin(a))
def i_teaBox():
    l = mat('#7a1420', .2, coat=1, bump=.05); g = mat('#e2ab3c', .3, .8); lathe([(.95, 0), (1, .04), (1, .42), (.95, .42), (.93, .12), (.01, .12)], l, sub=0); [tor(1.005, .018, g, z) for z in (.08, .37)]
    d = (mat('#35491a', .5, vary=.5), NUT(), mat('#f2e8cf', .5), mat('#e3a93a', .4), mat('#8a4a1c', .5))
    [box(.05, .9, .28, l, .01, loc=(.46*math.cos(a), .46*math.sin(a), .25), rot=(0, 0, a-pi/2)) for a in [k*tau/5 for k in range(5)]]
    for k in range(5): a = (k+.5)*tau/5; at(lambda: chunks(70, .33, .2, d[k], .06, .2, up=.15), .56*math.cos(a), .56*math.sin(a))
    lathe([(1.02, 0), (1.03, .2), (.85, .36), (.3, .45), (.01, .46)], l, loc=(.75, .95, .5), rot=(-1.15, .3, 0)); tor(1.03, .02, g, 0, x=.75, y=.95); bpy.data.objects[-1].location = (.75, .95, .5); bpy.data.objects[-1].rotation_euler = (-1.15, .3, 0)
def bowlof(n, s, m, z=.33, h=.35, c='#f3efe4', rim='#3d7a55', sq=(1, 1, .8)):
    bowl(c, rim); ms = m if isinstance(m, list) else [m]; base = [ball(s, q, 12) for q in ms]
    for b in base: b.hide_render = True; b['bg'] = 1
    for _ in range(n): d = .86*math.sqrt(R.random()); a = R.random()*tau; q = copy(R.choice(base), (d*math.cos(a), d*math.sin(a), z+h*(1-d*d)+R.random()*.08), (R.random()*6, R.random()*6, 0), sq); q.hide_render = False
def i_beans(): bowlof(480, .07, [NUT(), mat('#e3b04a', .4), mat('#b5651e', .4)], .4, .3)
def i_chickpeas(): sack(mat('#e6ae36', .45, vary=.15), .05)
def i_jaggery(): bask(1, .35); m = mat('#8a4714', .35, vary=.35, color2='#b8701f', vscale=5, coat=.3, sss=.1); [rough(ball(.2, m, sub=4, loc=(x, y, z+.1), scale=(1, 1, .85)), .03, 6, i) for i, (x, y, z) in enumerate(heap(17, .2))]
def pack(c, c2, word, w=1.1, h=1.5, d=.42, loc=(0, 0, 0), rot=(0, 0, 0)):
    p = lab('pk'+word, c, c2, word, size=(360, 480)); nz = 24
    def f(s): return lambda u, v: ((u-.5)*w*(1-.05*math.sin(pi*v)), s*(d/2*math.sin(pi*min(1, max(0, u)))**.5*math.sin(pi*v)**.45)+.012*math.sin(u*31+v*9), v*h)
    m = mat(img=p, rough=.28, uv=True, coat=.5); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
    for s in (-1, 1): o = put(grid(nz, nz, f(s)), m); rough(o, .05, 3, s); o.parent = g
    g.location = loc; g.rotation_euler = rot
def i_biscuits(): pack('#e9a32b', '#7a2413', 'BISCUIT'); [lathe([(.01, 0), (.28, 0), (.3, .04), (.28, .08), (.01, .09)], mat('#d9a252', .65, vary=.25, bump=.2), loc=(.45+k*.14, -.6-.1*k, k*.085)) for k in range(4)]
def i_candy():
    cs = ['#e0313a', '#f2a31c', '#37a04a', '#3a7fd6', '#d84aa0', '#f4d33a']; 
    for i, (x, y, z) in enumerate(heap(13, .24, flat=.75)):
        m = mat(cs[i % 6], .15, coat=1, trans=.15); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); b = ball(.2, m, 24, scale=(1.15, .85, .85)); b.parent = g
        for s in (-1, 1): q = lathe([(.03, .17), (.07, .22), (.19, .38)], m, cap=False, rot=(0, s*pi/2, 0), seg=18); q.parent = g; [setattr(v, 'co', v.co+Vector((0, 0, .03*math.sin(j*2)))) for j, v in enumerate(q.data.vertices)]
        g.location = (x, y, z); g.rotation_euler = (0, R.uniform(-.3, .3), R.random()*6)
def i_sunflower():
    p = picture('sf', (64, 64), lambda im, d: ([d.rectangle([i*16, 0, i*16+6, 64], fill='#f2ead6') for i in range(4)], [d.rectangle([i*16+7, 0, i*16+15, 64], fill='#23201e') for i in range(4)])[0] and None); bowlof(420, .085, mat(img=p, rough=.5, uv=True, mapscale=(2, 1, 1)), .4, .3, sq=(.55, 1.3, .4))
def i_betel():
    g = mat('#3f8a2c', .28, vary=.25, coat=.5, color2='#2a6420'); lf = spline([(0, -1.0), (.55, -.45), (.75, .2), (.45, .7), (0, .55), (-.45, .7), (-.75, .2), (-.55, -.45)], 6)
    for k in range(3): o = shape(lf, .02, g, .005, loc=(-.2+.25*k, .2*k-.1, .03*k), rot=(.05, .05*k, .5*k-.4)); tube([(0, .5, .03), (0, -.3, .03), (0, -.95, .03)], .014, mat('#79b352', .4), loc=o.location, rot=o.rotation_euler)
    for x, y, r in ((-.3, -.35, .2), (.35, -.25, 1.2)): box(.5, .42, .26, g, .1, 5, loc=(x, y, .22), rot=(.05, 0, r))
    w = mat('#8a5230', .6, vary=.3, color2='#e8d6b0', vscale=9); [lathe([(.01, 0), (.15, 0), (.16, .05), (.01, .09)], w, loc=(.35+.18*k, .45-.1*k, .1)) for k in range(3)]
# ------------------------------------------------------------ household
def i_soap(): m = mat('#8fd0b0', .3, sss=.3, coat=.4); o = box(1.1, .7, .34, m, .14, 6, loc=(0, 0, .2)); box(.8, .45, .02, mat('#7dc2a0', .3), .01, loc=(0, 0, .375)); [ball(R.uniform(.03, .09), glass(), 16, loc=(.5+R.uniform(-.2, .35), -.4+R.uniform(-.2, .2), .05)) for _ in range(9)]; box(1.15, .72, .36, mat(img=lab('soap', '#f4efe0', '#2e8a62', 'SOAP'), rough=.4, uv=False, mapscale=(.8, 1.4, 1)), .03, loc=(-.1, .85, .2), rot=(0, 0, .2))
def i_thanaka():
    b = mat('#a98a58', .8, vary=.5, color2='#5f4a2c', vscale=5, bump=.9, bscale=10); y = mat('#ecd590', .7, vary=.15, vscale=10)
    s = mat('#8d8a84', .7, vary=.2, bump=.3, bscale=40); lathe([(.95, 0), (1, .05), (1, .2), (.94, .22), (.86, .18), (.01, .18)], s, sub=1); disc(.55, .19, mat('#f0dfa4', .4, vary=.1, coat=.4))
    o = lathe([(.01, 0), (.2, 0), (.22, .02), (.2, .5), (.22, 1.1), (.2, 1.35), (.01, 1.36)], b, loc=(-.55, -.1, .36), rot=(0, pi/2, .3)); rough(o, .05, 3); lathe([(.01, 0), (.19, 0)], y, cap=False, loc=(-.555, -.1, .36), rot=(0, pi/2, .3)); o = lathe([(.01, 0), (.19, 0), (.21, .03), (.2, .8), (.01, .81)], b, loc=(1.1, -.75, 0)); rough(o, .05, 3, 2); disc(.18, .815, y, loc=(1.1, -.75, 0))
def i_candles():
    w = mat('#fff3d4', .4, sss=.5); f = mat('#ffb040', .5, emit=14); [(lathe([(.01, 0), (.1, 0), (.1, h), (.08, h+.02), (.01, h)], w, loc=(x, y, 0)), stick((x, y, h), (x+.01, y, h+.1), mat('#222222', .8), .008), lathe([(.01, 0), (.045, .06), (.03, .16), (.003, .27)], f, loc=(x, y, h+.06))) for x, y, h in ((-.3, 0, 1.3), (0, -.15, 1.05), (.28, .05, 1.45), (.02, .25, 1.2))]; lathe([(.5, -.08), (.62, -.03), (.6, .03), (.01, .02)], brass())
def sack(top, s=.03, n=900, c='#c9a873', r=.75, h=1.05, scale=(1, 1, 1)):
    b = mat(c, .9, vary=.2, bump=.5, bscale=60, img=cloth('sack', '#cbb07c'), mapscale=(3, 3, 3)); o = lathe([(r*.85, 0), (r*1.05, .12), (r*1.1, h*.5), (r*.95, h*.85), (r*.9, h*.95)], b, sub=1); rough(o, .09, 2.2); o = tube([((r*.94+.03*math.sin(i*2.3))*math.cos(tau*i/20), (r*.94+.03*math.sin(i*2.3))*math.sin(tau*i/20), h*.93+.03*math.sin(i*1.7)) for i in range(20)], .09, b, closed=True)
    t = ball(r*.88, top, 48, loc=(0, 0, h*.86), scale=(1, 1, .32)); g = ball(s, top, 8); g.hide_render = True; g['bg'] = 1
    for _ in range(n): d = math.sqrt(R.random()); a = R.random()*tau; q = copy(g, (r*.86*d*math.cos(a), r*.86*d*math.sin(a), h*.86+.28*r*.97*math.sqrt(max(0, 1-d*d))+.02), (R.random()*6, R.random()*6, 0), scale); q.hide_render = False
def i_pawsan(): sack(mat('#fbf6e8', .5, sss=.2), .028, 1500, scale=(.6, .6, 1.5))
def i_rice(): i_pawsan()
def i_paddy(): bask(1, .75); at(lambda: grains(mat('#d9a93e', .5, vary=.3), .92, .6, 1600), 0, 0)
def grains(m, r, z, n, s=.032, sc=(.6, .6, 1.6)):
    ball(r, m, 48, loc=(0, 0, z), scale=(1, 1, .4)); g = ball(s, m, 8); g.hide_render = True; g['bg'] = 1
    for _ in range(n): d = math.sqrt(R.random()); a = R.random()*tau; q = copy(g, (r*d*math.cos(a)*.98, r*d*math.sin(a)*.98, z+.4*r*math.sqrt(max(0, 1-d*d))+.015), (R.random()*6, R.random()*6, 0), sc); q.hide_render = False
def i_salt(): pack('#f2f4f6', '#2b62a8', 'SALT', 1, 1.25, .5); at(lambda: grains(mat('#ffffff', .3, sss=.2), .42, -.02, 260, .02, (1, 1, 1)), .6, -.6)
# ------------------------------------------------------------ clothes
def shirt(c, kind='plain', c2='#ffffff', short=True, dress=False, scale=1, btn='#efe6cf'):
    """Laid out flat, seen from above: front with collar, placket and sleeves."""
    img = cloth('sh'+c[1:]+kind, c, kind, c2); m = mat(img=img, rough=.85, sheen=.4, mapscale=(1.2, 1.2, 1.2), bump=.25, bscale=3, bdetail=2); d = mat(c, .85, vary=.1)
    half = [(0, -1.25), (.62, -1.28), (.6, -.3), (.58, .28), (1.08, -.28), (1.32, -.02), (.86, .68), (.5, .92), (.2, 1.02)] if not dress else [(0, -1.5), (.95, -1.42), (.42, .02), (.46, .3), (.8, .05), (.98, .28), (.74, .68), (.45, .88), (.2, .95)]
    pts = [p for p in half]+[(-x, y) for x, y in half[::-1] if x]
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((*p, 0)) for p in pts]); bmesh.ops.triangulate(bm, faces=[f]); 
    for _ in range(5): bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .1], cuts=1, use_grid_fill=True); bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); edge = [(Vector(pts[i]), Vector(pts[(i+1) % len(pts)])) for i in range(len(pts))]
    for v in me.vertices:
        p = v.co.xy; dd = min((p-(a+(b-a)*max(0, min(1, (p-a).dot(b-a)/(b-a).length_squared)))).length for a, b in edge)
        v.co.z = .17*min(1, dd/.16)**.5+.03*noise.fractal(Vector((p.x*2.4, p.y*1.1, 2)), .6, 2, 3)*min(1, dd/.1)+.035*math.sin(p.x*9+noise.noise(Vector((p.x, p.y*2, 1)))*3)*(1 if dress and p.y < 0 else .25)*min(1, dd/.1)
    o = put(me, m); o.modifiers.new('s', 'SUBSURF').render_levels = 1
    if not dress:
        box(.13, 1.95, .02, m, .008, loc=(0, -.25, .2)); [lathe([(.01, 0), (.032, 0), (.03, .015), (.01, .012)], mat(btn, .3), loc=(0, y, .212)) for y in (.45, .1, -.25, -.6, -.95)]; box(.34, .36, .02, m, .01, loc=(.32, .28, .195))
        for s in (-1, 1): shape([(0, 0), (s*.26, .14), (s*.3, -.02), (s*.13, -.24)], .05, m, .012, loc=(0, .86, .19), rot=(.12, 0, 0))
        tube([(-.2, .98, .15), (-.12, 1.07, .22), (.12, 1.07, .22), (.2, .98, .15)], .05, d)
    else: tube([(-.42, .05, .15), (0, .02, .2), (.42, .05, .15)], .035, mat(c2, .6)); [ball(.05, mat(c2, .5), 12, loc=(.04*k, .03, .24)) for k in (-1, 1)]
def view_flat(f): f.view = dict(yaw=-14, pitch=62); return f
for k, c in dict(shirtWhite='#f1efe6', shirtBlue='#5f86b4', shirtRed='#a8322c', shirtGreen='#5e8a62', shirtBlack='#2b2d32', pinni='#a9713f').items(): globals()['i_'+k] = view_flat(lambda c=c: shirt(c))
i_kidShirt = view_flat(lambda: shirt('#f0b53a', 'stripe', '#d9482e')); i_kidDress = view_flat(lambda: shirt('#e07a96', 'plain', '#fff3dc', dress=True))
def folded(c, kind='plain', c2='#d8b45a', c3='#3a1020', layers=5, silk=False, w=1.5, d=1.05, h=.13):
    img = cloth('fo'+c[1:]+kind, c, kind, c2, c3); m = mat(img=img, rough=.32 if silk else .8, sheen=.5, coat=.15 if silk else 0, mapscale=(.75, .75, .75), bump=.15, bscale=2.5, bdetail=1)
    for k in range(layers):
        o = box(w-R.uniform(0, .03), d-R.uniform(0, .03), h, m, h*.48, 5, loc=(R.uniform(-.012, .012), 0, h*(k+.5)*.96)); o.modifiers.new('s', 'SUBSURF').render_levels = 1
    return m
def i_longyi(c, kind, **k): m = folded(c, kind, layers=6, **k); q = put(grid(30, 24, lambda u, v: (-.75+u*.62, -.53-.01-.02*math.sin(u*9), .74-v*.72) if 0 else (-.72+u*.66, -.56-.05*math.sin(u*pi*3)*v-.1*v, .72-v*.70)), m); q.modifiers.new('s', 'SOLIDIFY').thickness = .03
for k, a in dict(longyiBlue=('#2f4a78', 'check'), longyiBrown=('#6a4630', 'check'), longyiBlack=('#2a2a32', 'check')).items(): globals()['i_'+k] = lambda a=a: i_longyi(*a)
i_silkRed = lambda: i_longyi('#8a2338', 'acheik', silk=True); i_silkGold = lambda: i_longyi('#c2933a', 'acheik', c2='#fbe7a8', c3='#7a2a1c', silk=True); i_silkViolet = lambda: i_longyi('#5f3a78', 'acheik', c2='#d9b6e8', c3='#2a1440', silk=True)
def i_cloth():
    m = mat(img=cloth('bolt', '#2f8a86', 'acheik', '#f2dfae', '#155a58'), rough=.75, sheen=.4, mapscale=(.8, .8, .8)); lathe([(.01, 0), (.34, 0), (.36, .03), (.36, 1.67), (.34, 1.7), (.01, 1.7)], m, loc=(-.85, 0, .36), rot=(0, pi/2, 0)); lathe([(.07, -.06), (.1, -.06), (.1, 1.78), (.07, 1.78)], mat('#b98a4e', .7), loc=(-.85, 0, .36), rot=(0, pi/2, 0)); o = put(grid(30, 24, lambda u, v: (-.82+u*1.64, -.3-v*1.0, .03+.06*(1-v)**4+.025*math.sin(u*14+v*3)*v)), m); o.modifiers.new('s', 'SOLIDIFY').thickness = .02
def i_shawl(): m = mat(img=cloth('shawl', '#d8528a', 'acheik', '#ffe2a8', '#8a1c58'), rough=.35, sheen=.6, mapscale=(.8, .8, .8)); [setattr(put(grid(60, 30, lambda u, v: ((u-.5)*1.5, (v-.5)*1.0+k*.05, .12+k*.15+.07*math.sin(u*17+k)*math.sin(pi*v)+.03*math.sin(v*11+k))), m, rot=(0, 0, k*.12)).modifiers.new('s', 'SOLIDIFY'), 'thickness', .05) for k in range(4)]; f = mat('#ffe2a8', .6); [tube([(-.7+i*.07, -.5, .2), (-.7+i*.07, -.6, .12), (-.7+i*.07+.02, -.72, .02)], .012, f) for i in range(21)]
def i_hatBamboo():
    m = mat('#d2aa62', .65, vary=.3, color2='#a87b3a', vscale=12); pr = lambda t: (1.25*t+.001, .78*(1-t)**1.0+.06*math.sin(pi*t)); lathe([pr(1-i/12) for i in range(13)], m, cap=False)
    for k in range(1, 15): r, z = pr(k/15+.02); tor(r, .016, m, z+.01)
    for i in range(44): a = tau*i/44; tube([(pr(t)[0]*math.cos(a+.25*t), pr(t)[0]*math.sin(a+.25*t), pr(t)[1]+.012) for t in (.04, .3, .6, .99)], .012, m); tube([(pr(t)[0]*math.cos(a-.25*t), pr(t)[0]*math.sin(a-.25*t), pr(t)[1]+.012) for t in (.04, .3, .6, .99)], .012, m)
    tor(1.25, .035, mat('#8a5a2a', .5), .03); ball(.06, mat('#8a5a2a', .5), loc=(0, 0, .8)); tube([(-1, 0, .1), (-.9, -.85, -.0), (-.2, -1.45, .02), (.5, -1.3, .02), (.9, -.7, .02)], .018, mat('#a8322c', .7))
def i_bagShan(): bag()
def bag(c='#a23530'):
    img = cloth('bagc', c, 'acheik', '#f0c050', '#1f4a3a'); m = mat(img=img, rough=.85, sheen=.5, uv=True, mapscale=(1, .7, 1))
    for s in (-1, 1): o = put(grid(30, 30, lambda u, v: ((u-.5)*1.5*(1-.06*math.sin(pi*v)), s*(.2*math.sin(pi*u)**.5*(1-v**3)+.012)+.02*math.sin(u*12+v*5), v*1.35)), m); rough(o, .04, 2, s)
    t = mat(img=cloth('bags', '#3a1a1c', 'stripe', '#f0c050'), rough=.85, uv=True, mapscale=(.3, 6, 1)); o = put(grid(6, 40, lambda u, v: (math.cos(pi*v)*(.72-.15*math.sin(pi*v)), (u-.5)*.16, 1.3+math.sin(pi*v)*1.15)), t); o.modifiers.new('s', 'SOLIDIFY').thickness = .03; f = [mat(x, .8) for x in ('#f0c050', '#a23530', '#2e7a5a')]
    [tube([(-.72+i*.072, 0, .02), (-.72+i*.072, -.02, -.15), (-.72+i*.072+R.uniform(-.03, .03), -.03, -.36)], .022, f[i % 3]) for i in range(21)]
def sole(s=1, n=8): return [(x*s, y) for x, y in spline([(0, -1.0), (.27, -.85), (.27, -.35), (.3, .25), (.36, .65), (.2, 1.0), (-.1, 1.02), (-.3, .7), (-.27, .2), (-.2, -.35), (-.25, -.85)], n)]
def sandals(c, strap, straps='v', base='#1c1c1e', small=1, top=None, heel=.12):
    for s, x, a in ((1, .42, -.12), (-1, -.42, .12)):
        g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); ob = [shape(sole(s), heel, base if not isinstance(base, str) else mat(base, .6), .03)]; t = shape([(p[0]*.95, p[1]*.97) for p in sole(s)], .03, top or mat(c, .7, bump=.2), .012, loc=(0, 0, heel-.005)); ob.append(t); z = heel+.02
        if straps == 'v':
            for q in (-1, 1): ob.append(put(grid(10, 30, lambda u, v: ((1-v)*.02*s+q*(.34*v**1.0)*(1-.1*v), .58-v*.78+(u-.5)*(.1+.12*v), z+.27*math.sin(pi*min(1, v*.97+.06))**.8), ), strap))
            ob.append(tube([(.02*s, .62, z), (.02*s, .58, z+.15), (.02*s, .5, z+.2)], .03, strap))
            for o in ob[2:4]: o.modifiers.new('s', 'SOLIDIFY').thickness = .05
        else:
            for y0, w in straps: o = put(grid(24, 8, lambda u, v: (math.cos(pi*(1-u))*.36, y0+(v-.5)*w, z-.02+.28*math.sin(pi*u)**.7)), strap); o.modifiers.new('s', 'SOLIDIFY').thickness = .05; ob.append(o)
        for o in ob: o.parent = g
        g.location.x = x; g.rotation_euler.z = a; g.scale = (small,)*3
def vflat(f): f.view = dict(yaw=-25, pitch=42); return f
i_sandals = vflat(lambda: sandals('#3c4250', mat('#2c3038', .35), base='#23262c')); i_velvet = vflat(lambda: sandals('#7a1828', mat('#8a1830', .75, sheen=1, bump=.2, bscale=60), base='#2a1a16', top=mat('#c9a15a', .7, bump=.3, bscale=50)))
i_leather = vflat(lambda: sandals('#8a5a34', mat('#6b4226', .45, vary=.25, bump=.3, bscale=40, coat=.2), straps=((.45, .34), (-.45, .16)), base='#33201a')); i_kidShoes = vflat(lambda: sandals('#f4e6c8', mat('#e2506e', .35, coat=.5), straps=((.48, .42), (-.4, .2)), base='#f3f3f0'))
def i_toy():
    r = mat('#c9202a', .25, coat=.7); lathe([(.01, 0), (.45, .03), (.72, .25), (.78, .6), (.66, 1.0), (.5, 1.3), (.42, 1.6), (.3, 1.85), (.01, 1.95)], r, sub=1); g = mat('#f0b93a', .3, .6); ball(.4, mat('#f6dcc0', .35), 32, loc=(0, -.2, 1.42), scale=(.95, .85, .95)); k = mat('#15110f', .3); [ball(.04, k, 12, loc=(s*.13, -.53, 1.46), scale=(1, .4, 1.1)) for s in (-1, 1)]; tube([(-.1, -.51, 1.28), (0, -.545, 1.25), (.1, -.51, 1.28)], .018, mat('#c02030', .3)); [tor(a, .03, g, z) for a, z in ((.79, .55), (.69, .95), (.53, 1.25))]; [ball(.07, g, 12, loc=(.75*math.cos(t), .75*math.sin(t), .75)) for t in [tau*i/12 for i in range(12)]]
    lathe([(.3, 1.78), (.34, 1.82), (.18, 2.0), (.01, 2.15)], k)
# ------------------------------------------------------------ machines
def i_watch(): ph('digital_wrist_watch', 1)
def watchm(metal, face='#f4f1e6'):
    m = metal; lathe([(.5, 0), (.56, .03), (.56, .14), (.5, .19), (.46, .19), (.45, .15), (.01, .15)], m, sub=0); disc(.45, .155, mat(face, .3)); k = mat('#1a1a1a', .3); [box(.02 if i % 3 else .035, .08, .01, m, 0, loc=(.38*math.sin(tau*i/12), .38*math.cos(tau*i/12), .162), rot=(0, 0, -tau*i/12)) for i in range(12)]; box(.03, .26, .01, k, 0, loc=(-.07, .1, .17), rot=(0, 0, .7)); box(.02, .34, .01, k, 0, loc=(.1, .12, .175), rot=(0, 0, -.75)); lathe([(.04, 0), (.05, .02), (.05, .07), (.04, .09)], m, loc=(.56, 0, .09), rot=(0, pi/2, 0)); disc(.45, .19, glass())
    for s in (-1, 1):
        for j in range(9): t = j/8; a = t*2.3; [box(.13 if c else .12, .115, .05, m, .018, loc=(c*.13, s*(.55+.62*math.sin(a)*.9+.02), .09-.0-.62*(1-math.cos(a))*.62), rot=(-s*a*.85, 0, 0)) for c in (-1, 0, 1)]
i_watchGold = lambda: watchm(gold(), '#fbf3da'); i_watchGold.view = dict(yaw=-35, pitch=48); i_watch = lambda: watchm(steel(), '#1d2b44'); i_watch.view = i_watchGold.view
def i_glasses(): ph('round_spectacles', 1)
def i_sunglasses():
    f = mat('#141416', .15, coat=.8); l = mat('#1c1408', .04, coat=1, trans=.2)
    for s in (-1, 1): o = spline([(-.4, .22), (.1, .26), (.42, .2), (.38, -.12), (.05, -.3), (-.3, -.22)], 6); q = [(s*x, y) for x, y in o]; shape(q, .03, l, .005, loc=(s*.5, 0, 0), rot=(pi/2, 0, 0)); tube([(*p, 0) for p in q[::2]], .04, f, closed=True, loc=(s*.5, -.015, 0), rot=(pi/2, 0, 0)); tube([(s*.92, 0, .18), (s*.97, .3, .19), (s*.95, 1.0, .17), (s*.9, 1.35, -.05)], .035, f)
    tube([(-.13, -.02, .1), (0, -.05, .14), (.13, -.02, .1)], .035, f)
def i_wallClock(): ph('wall_clock', 1)
i_wallClock.view = dict(yaw=-20, pitch=12)
def phone(x=0, rot=(-.35, 0, 0), y=0, back=False, c='#1b1d22'):
    def scr(im, d):
        W, H = im.size
        for j in range(H): t = j/H; d.line([(0, j), (W, j)], fill=(int(40+190*t), int(30+90*t), int(90+10*t)))
        d.ellipse([W*.35, H*.5, W*.65, H*.5+W*.3], fill='#ffd27a'); d.polygon([(0, H*.72), (W*.3, H*.6), (W*.6, H*.7), (W, H*.62), (W, H), (0, H)], fill='#2a1a30'); [d.rounded_rectangle([W*(.1+.22*i), H*.86, W*(.1+.22*i)+W*.15, H*.86+W*.15], 9, fill=c) for i, c in enumerate(('#36c46a', '#3a8ff0', '#f2b53a', '#e0405a'))]
    b = box(.78, .09, 1.6, mat(c, .2, .5, coat=.8), .045, 5); s = box(.71, .01, 1.5, mat(img=picture('scr', (300, 640), scr), rough=.08, uv=True), 0); s.data.uv_layers.new(); me = s.data
    for lp in me.loops: v = me.vertices[lp.vertex_index].co; me.uv_layers[0].data[lp.index].uv = (v.x/.71+.5, v.z/1.5+.5)
    s.location = (0, -.046, 0); s.parent = b; b.location = (x, y, .82); b.rotation_euler = rot; return b
def i_phone(): phone()
i_phone.view = dict(yaw=-24, pitch=14)
def i_phoneCase():
    for x, c, r in ((-.45, '#e2506e', .2), (.35, '#2f8a86', -.1)): o = box(.82, .13, 1.66, mat(c, .4, coat=.3), .06, 5, loc=(x, x*.4, .83), rot=(-.15, 0, r)); q = box(.3, .03, .32, mat('#16161a', .2, coat=.8), .012, loc=(-.18, -.07, .55)); q.parent = o; [setattr(lathe([(.01, 0), (.07, 0), (.07, .02), (.01, .02)], mat('#2a3550', .05, coat=1), loc=(-.18, -.085, .55+z), rot=(pi/2, 0, 0)), 'parent', o) for z in (-.08, .08)]
i_phoneCase.view = dict(yaw=-24, pitch=14)
def i_earphones():
    w = mat('#f3f3f0', .2, coat=.6); tube([(-.5, -.3, .1), (-.7, .2, .03), (-.2, .6, .03), (.5, .5, .03), (.7, 0, .03), (.3, -.4, .03), (-.1, -.1, .05), (.2, .3, .03), (.6, .6, .03), (1, .3, .04)], .025, w); tube([(.4, -.35, .1), (.0, 0, .03), (-.5, .4, .03), (-.3, .75, .03), (.2, .3, .07)], .025, w)
    for x, y, r in ((-.5, -.35, .5), (.42, -.4, -.4)): lathe([(.01, 0), (.1, .02), (.14, .1), (.12, .2), (.08, .24), (.01, .26)], w, loc=(x, y, .13), rot=(1.3, 0, r)); tube([(x, y, .12), (x+.02, y+.1, .05), (x+.05, y+.3, .04)], .04, w)
    lathe([(.04, 0), (.04, .25), (.02, .26), (.02, .42), (.01, .44)], gold(), loc=(1, .3, .05), rot=(0, pi/2, -.3))
i_earphones.view = dict(pitch=45)
def i_topup(): pack_card()
def pack_card():
    for k, (c, w) in enumerate((('#1f6fc2', '3000'), ('#d8342e', '5000'), ('#e8a020', '1000'))): o = box(1.5, .95, .02, mat(img=lab('tp'+w, c, '#ffffff', w), rough=.3, uv=True, coat=.5), .0, loc=(k*.14-.1, k*.2-.1, .03+k*.05), rot=(0, 0, .25-k*.25)); uvtop(o, 1.5, .95)
pack_card.view = None; i_topup.view = dict(pitch=50)
def uvtop(o, w, d, ax=(0, 1)):
    me = o.data; l = me.uv_layers[0] if me.uv_layers else me.uv_layers.new()
    for lp in me.loops: v = me.vertices[lp.vertex_index].co; l.data[lp.index].uv = (v[ax[0]]/w+.5, v[ax[1]]/d+.5)
def i_radio(): ph('portable_cassette_player', 1)
def i_torch(): ph('small_plastic_torch', 1, rot=(0, 0, .6))
def i_fan():
    b = mat('#3f9ab0', .3, coat=.5); w = steel(); lathe([(.55, 0), (.58, .05), (.5, .14), (.15, .2), (.09, .25), (.08, 1.0), (.01, 1.0)], b, sub=1); lathe([(.15, 0), (.2, .05), (.2, .35), (.1, .42), (.01, .42)], b, loc=(0, .42, 1.25), rot=(pi/2, 0, 0))
    for y in (-.16, .1): [tube([(0, y, 1.25), (.4*math.cos(a), y-(.06 if y < 0 else -.04), 1.25+.4*math.sin(a)), (.78*math.cos(a), -.03, 1.25+.78*math.sin(a))], .009, w) for a in [tau*i/36 for i in range(36)]]
    tor(.79, .025, w, 1.25, y=-.03, rot=(pi/2, 0, 0)); [tor(r, .01, w, 1.25, y=-.2, rot=(pi/2, 0, 0)) for r in (.3, .55)]; p = mat('#9ad6e6', .15, trans=.3, coat=.5)
    for i in range(3): q = put(grid(12, 12, lambda u, v: ((.12+v*.56)*math.cos((u-.5)*(1.5-.2*v)), .09*(u-.5), (.12+v*.56)*math.sin((u-.5)*(1.5-.2*v)))), p, loc=(0, -.05, 1.25), rot=(0, tau*i/3, 0)); q.modifiers.new('s', 'SOLIDIFY').thickness = .012
    lathe([(.01, 0), (.1, 0), (.1, .06), (.01, .08)], b, loc=(0, -.17, 1.25), rot=(pi/2, 0, 0))
i_fan.view = dict(pitch=12)
def i_ricecooker(): w = mat('#f4f0e6', .2, coat=.6); lathe([(.72, 0), (.8, .05), (.88, .3), (.9, .85), (.88, .9)], w, sub=1); lathe([(.9, .9), (.92, .93), (.9, .97), (.7, 1.06), (.2, 1.12), (.01, 1.12)], steel(), sub=1); lathe([(.07, 1.1), (.07, 1.18), (.14, 1.2), (.14, 1.26), (.01, 1.28)], mat('#1c1c1e', .3)); box(.5, .1, .34, mat('#b3202e', .3, coat=.5), .04, loc=(0, -.86, .32)); ball(.035, mat('#ff8030', emit=6), 12, loc=(0, -.92, .4)); [box(.3, .22, .09, mat('#1c1c1e', .4), .04, loc=(s*1.0, 0, .68)) for s in (-1, 1)]
def i_bulb(): ph('lightbulb_01', 1, rot=(0, -.5, 0)) if 0 else (lathe([(.01, 0), (.1, .01), (.17, .06), (.18, .36), (.19, .42)], steel()), lathe([(.18, .4), (.2, .55), (.34, .82), (.44, 1.1), (.4, 1.35), (.22, 1.52), (.01, 1.56)], mat('#fff3d0', .1, sss=.2, emit=1.3, coat=1), sub=1), [tor(.185, .02, steel(), z) for z in (.12, .19, .26, .33)])
def i_laptop(): ph('classic_laptop', 1)
def i_battery(): box(1.3, .8, .85, mat('#1d1f24', .4, bump=.1), .05, loc=(0, 0, .43)); box(1.32, .82, .16, mat('#b3202e', .35), .04, loc=(0, 0, .86)); [lathe([(.1, 0), (.08, .16), (.01, .16)], mat('#9a9a9c', .4, 1), loc=(s*.45, -.2, .93)) for s in (-1, 1)]; [lathe([(.01, 0), (.07, 0), (.07, .05), (.01, .05)], mat('#e8e2d0', .4), loc=(-.35+i*.14, .18, .94)) for i in range(6)]; o = box(.95, .01, .4, mat(img=lab('bat', '#f0b93a', '#1c1f26', '12V'), rough=.4, uv=True), 0, loc=(0, -.405, .4)); uvtop(o, .95, .4, (0, 2))
# ------------------------------------------------------------ medicine, gold
def i_balm(): g = mat('#c98a1c', .1, trans=.5); lathe([(.5, 0), (.56, .05), (.56, .4), (.5, .45)], g, sub=1); lathe([(.57, .42), (.59, .45), (.59, .66), (.55, .7), (.01, .7)], gold()); lathe([(.567, .08), (.567, .38)], mat(img=lab('balm', '#b3202e', '#ffe7a8', 'BALM'), rough=.4, uv=True, mapscale=(2, 1, 1)), cap=False)
def i_orsalt(): [pack('#3aa0c8' if k else '#f0913a', '#ffffff', 'ORS', .85, 1.15, .22, loc=(k*.5-.25, k*.28, 0), rot=(-.12, 0, .15-k*.3)) for k in (1, 0)]
def i_firstAid(): ph('medical_box', 1)
def i_checkup():
    k = mat('#22343e', .35, coat=.3); tube([(-.5, .5, .1), (-.5, .2, .06), (-.1, -.2, .05), (0, -.5, .05), (.3, -.8, .05), (.8, -.6, .05), (.7, -.1, .05), (.4, .15, .08)], .05, k); tube([(.5, .5, .1), (.4, .2, .06), (.08, -.1, .05), (0, -.5, .05)], .05, k); m = steel(); tube([(-.5, .45, .1), (-.55, .8, .2), (-.3, 1.0, .25)], .03, m); tube([(.5, .45, .1), (.55, .8, .2), (.3, 1.0, .25)], .03, m); [ball(.07, mat('#222222', .5), loc=(s*.27, 1.02, .26)) for s in (-1, 1)]; lathe([(.01, 0), (.2, 0), (.24, .04), (.22, .1), (.1, .14), (.08, .2), (.01, .22)], m, loc=(.38, .25, .03)); disc(.2, .145, mat('#e8eef0', .3), loc=(.38, .25, 0))
i_checkup.view = dict(pitch=52)
def ring(m=None, stone=None):
    lathe([(.5, -.07), (.58, -.07), (.62, 0), (.58, .07), (.5, .07), (.48, 0), (.5, -.07)], m or gold(), cap=False, seg=96, loc=(0, 0, .62), rot=(pi/2, 0, 0), sub=1)
    if stone: lathe([(.02, 0), (.12, .08), (.2, .22), (.13, .3), (.01, .3)], stone, seg=8, loc=(0, 0, 1.2)).data.polygons.foreach_set('use_smooth', [False]*40); [tube([(.1*math.cos(a), .1*math.sin(a), 1.18), (.19*math.cos(a), .19*math.sin(a), 1.32), (.16*math.cos(a), .16*math.sin(a), 1.47)], .022, gold()) for a in [pi/4+i*pi/2 for i in range(4)]]
def cushion(): o = box(1.7, 1.3, .36, mat('#4a1020', .8, sheen=1), .17, 6, loc=(0, 0, -.18)); o.modifiers.new('s', 'SUBSURF').render_levels = 2
def i_goldRing(): cushion(); ring(); 
def i_ruby(): cushion(); ring(stone=mat('#e01038', .02, trans=.7, ior=1.7, coat=1))
def chain(m, R1=.75, n=54, r=.035, y=0):
    for i in range(n): a = tau*i/n; x, yy = R1*math.cos(a), R1*.8*math.sin(a); tube([(.07*math.cos(t), .04*math.sin(t), 0) for t in [tau*j/8 for j in range(8)]], .018, m, closed=True, loc=(x, yy, .05), rot=((i % 2)*pi/2, 0, a+pi/2))
def i_goldChain(): cushion2(); m = gold(); chain(m); lathe([(.01, 0), (.14, 0), (.16, .03), (.14, .06), (.01, .07)], m, loc=(0, -.78, .05)); tor(.15, .018, m, .1, y=-.78)
def cushion2(): box(2, 1.9, .12, mat('#4a1020', .8, sheen=1), .05, loc=(0, 0, -.06))
i_goldChain.view = dict(pitch=50)
JADE = lambda: mat('#2f9a5c', .12, vary=.4, color2='#8fd0a0', vscale=3, sss=.35, coat=.8)
def i_jadePendant(): cushion2(); m = gold(); chain(m, .72); o = lathe([(.01, -.05), (.24, -.05), (.3, 0), (.24, .05), (.01, .06)], JADE(), loc=(0, -.72, .1), scale=(1, 1.3, 1), sub=1); tor(.3, .025, m, .1, y=-.72, scale=(1, 1.3, 1))
i_jadePendant.view = dict(pitch=50)
def i_jadeBangle(): cushion2(); tor(.7, .12, JADE(), .12)
i_jadeBangle.view = dict(pitch=40)
def i_goldLeaf(): p = mat('#b3202e', .8); box(1.2, 1.2, .16, mat('#e9dcc0', .8), .01, loc=(0, 0, .08)); o = put(grid(30, 30, lambda u, v: ((u-.5)*1.05, (v-.5)*1.05, .19+.03*math.sin(u*13+v*5)*math.sin(v*11)+.22*max(0, u+v-1.5)**1.5)), mat('#ffbf38', .12, 1, bump=.8, bscale=8)); box(1.22, .25, .17, p, .01, loc=(0, -.2, .087)); box(1.0, 1.0, .1, mat('#e9dcc0', .8), .01, loc=(.55, .75, .05), rot=(0, 0, .4))
i_goldLeaf.view = dict(pitch=40)
# ------------------------------------------------------------ hair
def scissors(loc=(0, 0, 0), rot=0):
    s = steel(); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
    for q in (-1, 1): a = shape([(0, -.05), (.07*q, .1), (.05*q, .7), (0, 1.2), (-.03*q, .6)], .03, s, .006, rot=(0, 0, q*.16), loc=(0, 0, .03*(q+1))); b = tube([(0, 0, .03), (-.1*q, -.3, .03), (-.18*q, -.55, .03)], .035, s); c = tor(.17, .04, mat('#1c1c1e', .3, coat=.5), .03, x=-.26*q, y=-.72, scale=(.9, 1.2, 1)); [setattr(o, 'parent', g) for o in (a, b, c)]
    o = lathe([(.01, 0), (.05, 0), (.05, .1), (.01, .11)], gold()); o.parent = g; g.location = loc; g.rotation_euler.z = rot
def comb(c='#6b2a14', loc=(0, 0, 0), rot=0):
    m = mat(c, .2, coat=.8, vary=.4, color2='#c97a30', vscale=4); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); o = box(.14, 1.5, .06, m, .025); o.parent = g; [setattr(box(.3, .016, .04, m, .005, loc=(.2, -.68+i*.045, 0)), 'parent', g) for i in range(31)]; g.location = loc; g.rotation_euler.z = rot
def i_haircut(): scissors((-.3, 0, .03), .35); comb(loc=(.45, .1, .04), rot=-.25)
i_haircut.view = dict(pitch=55)
def dye(c, n): box(.72, .42, 1.25, mat(img=lab('dy'+n, '#f6efe2', c, n), rough=.35, mapscale=(1, 1, .8)), .02, loc=(-.35, .15, .63)); bpy.data.objects[-1].data.materials.clear(); b = bpy.data.objects[-1]; b.data.materials.append(mat(img=lab('dy'+n, '#f6efe2', c, n, size=(300, 460)), rough=.35, uv=True)); uvtop(b, .72, 1.25, (0, 2)); m = mat(c, .25, sheen=.5, coat=.4); [tube([(.35+R.uniform(-.1, .1), -.1+R.uniform(-.08, .08), .95), (.5+R.uniform(-.1, .1), -.15, .7), (.3+R.uniform(-.12, .12), -.2, .4), (.55+R.uniform(-.16, .16), -.2+R.uniform(-.1, .1), .05)], .018, m) for _ in range(90)]; lathe([(.12, 0), (.14, .05), (.12, .1)], gold(), loc=(.36, -.1, .88))
i_hairBlack = lambda: dye('#17120f', 'BLACK'); i_hairBrown = lambda: dye('#7a3f1c', 'BROWN'); i_hairGold = lambda: dye('#d9992f', 'BLOND')
def i_shave(): s = steel(); tube([(-.7, -.3, .12), (-.1, -.05, .12), (.6, .25, .14)], .06, mat('#6b2a14', .2, coat=.8)); box(.12, .6, .12, s, .03, loc=(.66, .27, .15), rot=(0, .2, .4)); at(lambda: bowl('#f3efe4', '#2f5f9e', .55, .4, .28), -.3, .75); o = ball(.45, mat('#ffffff', .6, sss=.3), sub=5, loc=(-.3, .75, .36), scale=(1, 1, .6)); rough(o, .12, 4); lathe([(.1, 0), (.13, .1), (.08, .35), (.1, .45)], mat('#6b2a14', .2, coat=.8), loc=(.75, .75, 0)); o = ball(.17, mat('#efe3c8', .8), sub=4, loc=(.75, .75, .62), scale=(1, 1, 1.5))
def i_facial(): i_thanaka()
def i_shampoo(): bottle(mat('#3aa07a', .25, coat=.5), mat('#f3f3f0', .3), lab('shm', '#f6efe2', '#2a7a5a', 'HAIR'), 1.6, .4, neck=.17); [ball(R.uniform(.05, .17), mat('#ffffff', .02, trans=1, ior=1.15), 20, loc=(.7+R.uniform(-.25, .35), -.35+R.uniform(-.3, .3), .12+R.random()*.15)) for _ in range(14)]; m = mat('#f6f0e4', .95, sheen=1); [box(1.0, .7, .15, m, .07, 4, loc=(-.15, .75, .08+k*.15)) for k in range(3)]
# ------------------------------------------------------------ paper
def book(c, c2, word, loc=(0, 0, 0), rot=(0, 0, 0), w=1, h=1.4, t=.24):
    g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); o = box(w, h, .03, mat(img=lab('bk'+word, c, c2, word, size=(360, 500)), rough=.4, uv=True, coat=.3), .01, loc=(0, 0, t)); uvtop(o, w, h); q = box(w, h, .03, mat(c, .4), .01, loc=(0, 0, 0)); s = box(.035, h, t+.03, mat(c, .4), .01, loc=(-w/2, 0, t/2)); p = box(w*.95, h*.96, t-.02, mat('#efe3c6', .9, bump=.3, bscale=3), .005, loc=(0, 0, t/2)); [setattr(x, 'parent', g) for x in (o, q, s, p)]; g.location = loc; g.rotation_euler = rot
def i_novel(): book('#1f4a5a', '#f2c96a', 'NOVEL', rot=(0, 0, .2)); book('#8a2338', '#f2d9a0', 'STORY', (.1, .1, .27), (0, 0, -.15))
def i_proverbs(): book('#6a4a1c', '#f5dc9a', 'WISE', rot=(0, 0, -.12), w=1.4, h=.95, t=.3); tube([(-.7, .05, .33), (0, .0, .35), (.7, -.05, .33)], .025, mat('#a8322c', .6))
def i_notebook():
    book('#2f6fa0', '#ffffff', 'NOTES', rot=(0, 0, .12), t=.12); p = mat('#1c1f5a', .2, coat=.7); lathe([(.01, 0), (.03, .1), (.05, .16), (.05, 1.05), (.03, 1.1), (.01, 1.1)], p, loc=(.35, -.5, .22), rot=(-pi/2+.05, 0, -.35)); 
def mapimg():
    def d(im, p):
        W, H = im.size; p.rectangle([0, 0, W, H], fill='#efe0b8'); p.polygon([(0, 0), (W*.2, 0), (W*.26, H*.5), (W*.16, H), (0, H)], fill='#9cc3c4'); p.rectangle([W*.46, H*.12, W*.72, H*.48], outline='#5b93a0', width=10, fill='#dfe3b0'); [p.line([(W*.25, H*y), (W, H*y)], fill='#c98a4a', width=4) for y in (.55, .65, .75, .87)]; [p.line([(W*x, H*.5), (W*x, H)], fill='#c98a4a', width=4) for x in (.35, .47, .6, .72, .86)]; p.ellipse([W*.76, H*.05, W*.92, H*.25], fill='#a9b878'); p.line([(W*.5, H*.3), (W*.6, H*.55), (W*.6, H*.87), (W*.86, H*.87)], fill='#c0262e', width=8); p.ellipse([W*.83, H*.83, W*.89, H*.91], fill='#c0262e')
    return picture('map', (700, 500), d)
def i_cityMap():
    m = mat(img=mapimg(), rough=.8, uv=True); o = put(grid(49, 20, lambda u, v: ((u-.5)*2.0, (v-.5)*1.4, .02+.14*abs(((u*6) % 2)-1))), m); o.data.polygons.foreach_set('use_smooth', [False]*len(o.data.polygons)); o.modifiers.new('s', 'SOLIDIFY').thickness = .01
i_cityMap.view = dict(pitch=50, yaw=-18)
def i_newspaper():
    def d(im, p):
        W, H = im.size; p.rectangle([0, 0, W, H], fill='#ece6d6'); p.rectangle([W*.06, H*.05, W*.94, H*.15], fill='#8a1c24'); p.rectangle([W*.06, H*.2, W*.55, H*.48], fill='#8d8a80'); p.ellipse([W*.2, H*.24, W*.4, H*.44], fill='#5b5850')
        for x0, x1, y0 in ((.6, .94, .2), (.06, .33, .53), (.37, .63, .53), (.67, .94, .53)): [p.line([(W*x0, H*y), (W*(x1-.02*(k % 3)), H*y)], fill='#4a4740', width=3) for k, y in enumerate(np.arange(y0, .94 if y0 > .3 else .48, .022))]
    o = box(1.3, 1.6, .05, mat(img=picture('news', (520, 640), d), rough=.9, uv=True), .02, loc=(0, 0, .03), rot=(0, 0, .15)); uvtop(o, 1.3, 1.6); o = box(1.3, .8, .1, mat(img=picture('news', (520, 640), d), rough=.9, uv=True), .045, loc=(.3, -.35, .1), rot=(0, 0, -.25)); uvtop(o, 1.3, 1.6)
i_newspaper.view = dict(pitch=48)
def i_copies():
    def d(im, p): [p.line([(40, y), (380-30*(k % 4), y)], fill='#3a3a3a', width=5) for k, y in enumerate(range(60, 560, 26))]
    for k in range(7): o = box(1.1, 1.5, .012, mat(img=picture('copy', (420, 594), d), rough=.8, uv=True), 0, loc=(R.uniform(-.05, .05), R.uniform(-.05, .05), .01+k*.02), rot=(0, 0, R.uniform(-.12, .12))); uvtop(o, 1.1, 1.5)
i_copies.view = dict(pitch=48)
def palimg():
    def d(im, p):
        W, H = im.size
        for j in range(H): t = j/H; p.line([(0, j), (W, j)], fill=(int(250-20*t), int(150+70*t), int(90+50*t)))
        for k in range(5): w = W*(.34-.06*k); y = H*(.62-.085*k); p.polygon([(W/2-w, y), (W/2+w, y), (W/2+w*.55, y-H*.075), (W/2-w*.55, y-H*.075)], fill='#6a1f1c')
        p.polygon([(W/2-12, H*.24), (W/2+12, H*.24), (W/2, H*.07)], fill='#d9a23a'); p.rectangle([W*.2, H*.62, W*.8, H*.72], fill='#8a3a22'); p.rectangle([0, H*.72, W, H], fill='#5b8a96'); p.rectangle([0, H*.70, W, H*.74], fill='#9c4a30')
    return picture('pal', (480, 360), d)
def i_photo():
    w = wood(); o = box(1.4, .04, 1.05, mat(img=palimg(), rough=.15, uv=True), 0, loc=(0, 0, .65)); uvtop(o, 1.4, 1.05, (0, 2)); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); o.parent = g
    for a in ((1.66, .12, .13, 0, .07), (1.66, .12, .13, 0, 1.23), ): x = box(a[0], a[1], a[2], w, .03, loc=(a[3], 0, a[4])); x.parent = g
    for s in (-1, 1): x = box(.13, .12, 1.28, w, .03, loc=(s*.77, 0, .65)); x.parent = g
    g.rotation_euler.x = -.15
i_photo.view = dict(pitch=14)
def i_ticket():
    def d(im, p): W, H = im.size; p.rectangle([0, 0, W, H], fill='#f0d9a0'); p.rectangle([10, 10, W-10, H-10], outline='#a3281e', width=6); p.line([(W*.75, 0), (W*.75, H)], fill='#a3281e', width=4); p.rounded_rectangle([W*.1, H*.35, W*.6, H*.68], 16, fill='#a3281e'); [p.rectangle([W*(.13+.11*i), H*.4, W*(.21+.11*i), H*.53], fill='#f0d9a0') for i in range(4)]; [p.ellipse([W*x-16, H*.62, W*x+16, H*.62+32], fill='#3a1410') for x in (.2, .5)]; [p.rectangle([W*.8+i*12, H*.2, W*.8+i*12+5, H*.8], fill='#3a1410') for i in range(9)]
    for k in range(2): o = box(1.7, .75, .015, mat(img=picture('tick', (680, 300), d), rough=.75, uv=True), 0, loc=(k*.1, k*.22-.1, .02+k*.05), rot=(0, 0, .2-k*.35)); uvtop(o, 1.7, .75)
i_ticket.view = dict(pitch=50)
# ------------------------------------------------------------ tools
def i_hammerSet(): ph('cross_pein_hammer', 1.5, rot=(0, 0, .5)); s = steel(); [(lathe([(.01, 0), (.012, .05), (.018, .06), (.018, .36), (.05, .365), (.05, .385), (.01, .39)], s, loc=(.3+R.uniform(-.25, .25), -.4+R.uniform(-.15, .2), .03), rot=(pi/2, 0, R.random()*6))) for _ in range(9)]
i_hammerSet.view = dict(pitch=42)
def i_machete(): ph('machete', 1, rot=(0, 0, .5))
i_machete.view = dict(pitch=42)
def i_rope():
    m = mat('#c7a468', .85, vary=.3, color2='#8f6f3c', vscale=20, bump=.8, bscale=30); [tor(.72-.11*(k % 3)+R.uniform(-.02, .02), .075, m, .09+.14*(k//3), x=R.uniform(-.02, .02)) for k in range(12)]; tube([(.72, 0, .5), (.95, -.4, .25), (.9, -.9, .08), (.4, -1.15, .08)], .075, m)
def i_hoe(): w = mat('#a9743c', .55, vary=.35, vscale=3); tube([(-1.0, 0, .1), (0, 0, .12), (1.3, 0, .1)], .07, w); o = shape(spline([(-.28, 0), (.28, 0), (.34, .62), (0, .72), (-.34, .62)], 5), .04, mat('#7c7f84', .4, 1, vary=.4, color2='#5a4030'), .012, loc=(-.95, -.08, .12), rot=(0, 0, pi+.1)); lathe([(.1, -.1), (.12, 0), (.1, .1)], mat('#5a5c60', .5, 1), loc=(-.95, 0, .1), rot=(0, pi/2, 0))
i_hoe.view = dict(pitch=45, yaw=-50)
def i_paint(): s = mat('#c9ccd0', .3, 1, vary=.1); lathe([(.62, 0), (.64, .03), (.64, 1.15), (.67, 1.18), (.64, 1.21), (.56, 1.2), (.56, 1.1)], s, cap=False); disc(.57, 1.1, mat('#fbf8ee', .15, coat=.8)); lathe([(.645, .2), (.645, .95)], mat(img=lab('pnt', '#f6f2e6', '#2f6fa0', 'WHITE'), rough=.4, uv=True, mapscale=(2, 1, 1)), cap=False); tube([(-.65, 0, 1.05), (-.5, -.35, .75), (0, -.72, .6), (.5, -.35, .75), (.65, 0, 1.05)], .018, s); box(.14, .7, .07, mat('#b5743a', .4, coat=.5), .03, loc=(.3, .1, 1.27), rot=(0, 0, -.6)); box(.34, .1, .1, s, .01, loc=(.52, .42, 1.27), rot=(0, 0, -.6)); box(.33, .28, .08, mat('#fbf8ee', .6), .03, loc=(.63, .58, 1.27), rot=(0, 0, -.6))
def i_cement(): ph('cement_bag', 1)
def i_tiles(): 
    def d(im, p): W = im.size[0]; p.rectangle([0, 0, W, W], fill='#f2ead8'); [p.polygon([(W/2, W*.1), (W*.9, W/2), (W/2, W*.9), (W*.1, W/2)], fill='#2f7a6a') and 0, p.ellipse([W*.3, W*.3, W*.7, W*.7], fill='#e8b43c'), p.ellipse([W*.4, W*.4, W*.6, W*.6], fill='#a8322c')]; [p.pieslice([x-W*.25, y-W*.25, x+W*.25, y+W*.25], 0, 360, fill='#1f4a78') for x in (0, W) for y in (0, W)]
    for k in range(6): o = box(1.2, 1.2, .09, mat(img=picture('tile', (300, 300), d), rough=.1, uv=True, coat=1), .015, loc=(R.uniform(-.03, .03), R.uniform(-.03, .03), .05+k*.1), rot=(0, 0, R.uniform(-.05, .05))); uvtop(o, 1.2, 1.2)
    o = box(1.2, 1.2, .09, mat(img=picture('tile', (300, 300), d), rough=.1, uv=True, coat=1), .015, loc=(.55, -.72, .5), rot=(1.15, 0, .15)); uvtop(o, 1.2, 1.2)
def i_bikeService(): ph('oil_tin', 1) 
def i_bikeWash(): m = mat('#3a7fc0', .35, coat=.3); lathe([(.55, 0), (.6, .03), (.75, .95), (.79, .97), (.77, 1.0), (.7, .98), (.68, .9)], m, cap=True); o = ball(.66, mat('#ffffff', .5, sss=.2), sub=5, loc=(0, 0, .92), scale=(1, 1, .35)); rough(o, .15, 4); [ball(R.uniform(.05, .13), mat('#ffffff', .02, trans=1, ior=1.15), 16, loc=(R.uniform(-.5, .5), R.uniform(-.5, .5), 1.1+R.random()*.12)) for _ in range(16)]; tube([(-.76, 0, .9), (-.5, -.45, .55), (0, -.9, .4), (.5, -.45, .55), (.76, 0, .9)], .02, steel()); o = box(.6, .38, .22, mat('#f2c13a', .9, bump=1, bscale=16), .07, 4, loc=(.85, -.75, .12), rot=(0, 0, .5))
def i_tyre(): ph('old_tyre', 1, rot=(0, 0, 0))
def i_pump(): ph('tire_pump', 1)
def i_bell(): s = steel(); lathe([(.72, 0), (.75, .03), (.7, .3), (.5, .55), (.2, .68), (.01, .7)], mat('#d8dbe0', .08, 1), sub=1); lathe([(.09, .68), (.1, .74), (.01, .78)], gold()); lathe([(.5, -.12), (.5, 0), (.01, 0)], mat('#1c1c1e', .4)); box(.5, .12, .05, s, .02, loc=(.75, -.15, -.02), rot=(0, 0, -.3)); tor(.2, .06, s, -.25, rot=(pi/2, 0, 0))
def i_basket(): ph('wicker_basket_01', 1)
# ------------------------------------------------------------ monastery
def i_robe(): folded('#a8441c', 'plain', layers=7, w=1.4, d=1.1); m = mat('#8f3414', .8); box(.16, 1.14, 1.0, m, .03, loc=(-.2, 0, .46)); box(1.44, .16, 1.0, m, .03, loc=(0, 0, .46)); tube([(-.2, 0, .98), (-.45, .2, 1.1), (-.5, -.1, 1.06), (-.2, 0, .98), (.1, .2, 1.1), (.15, -.1, 1.06), (-.2, 0, .98)], .05, m)
def i_bowl(): l = mat('#16100f', .12, coat=1); lathe([(.35, .06), (.75, .2), (.95, .55), (.9, .9), (.72, 1.08), (.68, 1.1), (.68, 1.05)], l, sub=1); lathe([(.72, 1.1), (.7, 1.16), (.3, 1.32), (.08, 1.36), (.08, 1.42), (.01, 1.45)], l, sub=1); m = mat('#b98a4e', .6, vary=.3); [tor(.62-.06*k, .05, m, .05+.07*k) for k in range(2)]; tube([(-.9, 0, .8), (-1.1, -.4, .5), (-.6, -1.1, .05), (.3, -1.2, .05), (1.0, -.5, .3), (.9, 0, .8)], .05, mat('#a8441c', .8))
def i_fanMonk(): m = mat('#d9b878', .65, vary=.2, color2='#b08a4a', vscale=6); o = put(grid(60, 12, lambda u, v: (math.sin(u*tau)*v*.72, .03*(1 if int(u*60) % 2 else -1)*v, 1.35+math.cos(u*tau)*v*.85), True), m); o.modifiers.new('s', 'SOLIDIFY').thickness = .02; tube([(.72*math.sin(tau*i/24), 0, 1.35+.85*math.cos(tau*i/24)) for i in range(24)], .035, mat('#8a2338', .6), closed=True); tube([(0, .03, 1.6), (0, .04, .6), (0, .0, 0)], .04, mat('#6b2a14', .25, coat=.8)); ball(.08, gold(), loc=(0, -.04, 1.35))
i_fanMonk.view = dict(pitch=8, yaw=-15)
def i_incense(): w = mat('#8a4a2a', .9); r = mat('#c8323a', .7); lathe([(.3, 0), (.42, .1), (.45, .35), (.36, .5), (.4, .55), (.36, .55), (.3, .48)], brass(), sub=1); disc(.35, .47, mat('#b9ac98', .9)); [(stick((.2*math.cos(a)*q, .2*math.sin(a)*q, .4), (.32*math.cos(a)*q, .32*math.sin(a)*q, .85), r, .012), stick((.32*math.cos(a)*q, .32*math.sin(a)*q, .85), (.5*math.cos(a)*q, .5*math.sin(a)*q, 1.6), w, .02), ball(.024, mat('#ff6a20', emit=8), 8, loc=(.5*math.cos(a)*q, .5*math.sin(a)*q, 1.6))) for a, q in [(tau*i/9, .6+.4*(i % 2)) for i in range(9)]]
def i_bundle(): at(i_robe, 0, 0); at(lambda: [setattr(o, 'scale', o.scale) for o in ()], 0, 0); was = set(bpy.data.objects); i_bowl(); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); [setattr(o, 'parent', g) for o in bpy.data.objects if o not in was and o is not g]; g.scale = (.55,)*3; g.location = (.35, .1, .93); was = set(bpy.data.objects); i_fanMonk(); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); [setattr(o, 'parent', g) for o in bpy.data.objects if o not in was and o is not g]; g.scale = (.7,)*3; g.location = (-.55, .7, 0); pack('#f4efe0', '#b3202e', 'GIFT', .6, .6, .3, (1.0, -.4, 0))
# ------------------------------------------------------------ market
def petal(m, L=.4, w=.2, curl=.5, rot=(0, 0, 0), loc=(0, 0, 0)):
    o = put(grid(7, 9, lambda u, v: (L*v*math.cos(curl*v), (u-.5)*w*math.sin(pi*min(1, v*.86+.14))**.8*2*.5*2*.5*2, L*v*math.sin(curl*v)+.3*w*(2*u-1)**2*v)), m, rot=rot, loc=loc); return o
def flower(m, loc, rows, core=None, tilt=(0, 0, 0)):
    g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
    for n, L, w, el, curl in rows:
        for i in range(n): o = petal(m, L, w, curl, (0, -el, tau*i/n+el*3)); o.rotation_mode = 'XYZ'; o.parent = g
    if core: c = ball(core[0], core[1], 16, loc=(0, 0, core[0]*.8)); c.parent = g
    g.location = loc; g.rotation_euler = tilt
def i_lotus():
    p = mat('#f08ab0', .45, sss=.3, vary=.25, color2='#fbd6e4', vscale=3); flower(p, (0, 0, .3), ((9, .85, .36, .35, .5), (8, .75, .34, .75, .5), (7, .6, .3, 1.1, .5)), (.13, mat('#e8c43a', .6, bump=.5))); gl = mat('#3f7a3a', .35, vary=.2, coat=.3); o = lathe([(.01, .0), (.5, .02), (1.2, .0)], gl, cap=False); flower(p, (1.0, -.55, .55), ((6, .55, .3, 1.2, .25), (5, .5, .28, 1.35, .2)), None, (.2, .4, 0)); tube([(1.0, -.55, .55), (.95, -.5, .2), (.7, -.3, 0)], .04, gl)
def i_roses():
    m = mat('#b0182a', .5, sheen=.6, sss=.15); g = mat('#2f6a2c', .5, vary=.2); hs = [(-.35, 0, 1.25), (.05, -.2, 1.4), (.42, .05, 1.2), (.05, .25, 1.15), (-.15, -.35, 1.05), (.35, -.33, 1.0)]
    for x, y, z in hs: flower(m, (x, y, z), ((6, .25, .2, .5, 1.1), (6, .22, .18, .95, .9), (5, .18, .15, 1.25, .6)), (.075, m), (y*.6, x*.6, x)); tube([(x, y, z), (x*.5, y*.5, .6), (x*.15, y*.15, 0)], .022, g); shape(spline([(0, 0), (.1, .15), (0, .34), (-.1, .15)], 4), .01, g, 0, loc=(x*.75, y*.75, .85), rot=(.9, 0, R.random()*6))
    p = mat('#f4e6d0', .8); o = put(grid(40, 10, lambda u, v: ((.12+.4*v)*math.cos(u*tau)*(1+.06*math.sin(u*tau*6)), (.12+.4*v)*math.sin(u*tau)*(1+.06*math.sin(u*tau*6)), .1+.72*v+.05*math.sin(u*tau*5)*v), True), p); tor(.24, .03, mat('#e0a83a', .4), .33)
def i_jasmine():
    w = mat('#fffdf2', .5, sss=.4); n = 46; lathe([(.9, -.05), (1.0, 0), (.9, .01), (.01, .0)], mat('#3f7a3a', .4, vary=.3), cap=False)
    for i in range(n): a = tau*i/n; flower(w, (.68*math.cos(a), .6*math.sin(a), .12+.05*(i % 2)), ((5, .15, .11, .2, .7), (4, .1, .08, .7, .5)), (.02, mat('#f2e6a0', .5)), (R.uniform(-.6, .6), R.uniform(-.6, .6), i))
    flower(mat('#c01830', .5, sss=.2), (0, -.68, .2), ((6, .26, .2, .4, .9), (6, .2, .16, .9, .8), (5, .15, .12, 1.2, .6)), (.05, mat('#c01830', .5)), (.3, 0, 0))
i_jasmine.view = dict(pitch=48)
def i_bananas(): ph('bananas', 1, only=['bunch'])
def fruit(c, r, n, c2=None, leaf=True, squash=.94, stem='#4c7a2c', **k):
    m = mat(c, .35, vary=.15, color2=c2, vscale=2.2, bump=k.get('bump', .25), bscale=45, coat=k.get('coat', .3), sss=.1); s = mat(stem, .6)
    for x, y, z in heap(n, r): o = ball(r, m, 40, loc=(x, y, z), scale=(1, 1, squash), rot=(R.uniform(-.6, .6), R.uniform(-.6, .6), R.random()*6)); d = o.rotation_euler.to_matrix() @ Vector((0, 0, r*squash)); lathe([(.01, 0), (r*.12, .0), (r*.08, r*.05), (.01, r*.06)], s, loc=Vector((x, y, z))+d*.99, rot=o.rotation_euler)
    if leaf: lf = mat('#3c7a2a', .35, vary=.2, coat=.3); [shape(spline([(0, 0), (.16, .25), (0, .62), (-.16, .25)], 5), .015, lf, .003, loc=(r*1.4*math.cos(a), r*1.4*math.sin(a), r*.6), rot=(.3, .2, a)) for a in (4.2, 5.2)]
def i_oranges(): fruit('#f07f14', .42, 7)
def i_tomatoes(): fruit('#d2261a', .38, 10, '#e0511e', False, .84, '#3c7a2a', bump=.02, coat=.8)
i_tomato = i_tomatoes
def i_melon():
    def d(im, p): W, H = im.size; p.rectangle([0, 0, W, H], fill='#3f8a36'); [p.line([(x+18*math.sin(j*.05+x)+8*math.sin(j*.21+x*3), j) for j in range(0, H, 6)], fill='#1b4a1e', width=26) for x in range(0, W, 64)]
    t = mat(img=picture('mel', (768, 384), d), rough=.3, uv=True, coat=.4); ball(.85, t, 64, loc=(-.35, .35, .82), scale=(1.1, 1, .98), rot=(.3, 1.2, 0))
    f = spline([(-.75, 0), (.75, 0), (0, -.85)], 1); arc = lambda r: [(r*math.cos(pi+pi*i/30), r*math.sin(pi+pi*i/30)) for i in range(31)]; g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
    for r, c, w in ((.82, '#2f7a2c', .2), (.78, '#eef2d0', .215), (.72, '#e0303a', .23)): o = shape(arc(r), w, mat(c, .35, coat=.3, sss=.15, vary=.1), .005, loc=(0, 0, -w/2)); o.parent = g
    k = mat('#1a0f0c', .25); [setattr(ball(.035, k, 10, loc=(q*math.cos(a), q*math.sin(a), .115), scale=(.7, 1, .4)), 'parent', g) for q, a in [(r, pi+pi*(i+.5)/n) for r, n in ((.35, 4), (.56, 7)) for i in range(n)]]; g.rotation_euler = (pi/2-.15, 0, -.25); g.location = (.55, -.75, .82)
i_melon.view = dict(yaw=-12, pitch=22)
def greens(m2='#f2efdc', c='#3f8f2c'):
    g = mat(c, .4, vary=.35, color2='#2c6a20', vscale=4, sss=.15); s = mat(m2, .4, sss=.2, vary=.1)
    for i in range(13):
        a = R.uniform(-.5, .5); y = R.uniform(-.22, .22); z = .12+R.random()*.28; tube([(-1.0, y*.5, z*.8), (-.3, y, z), (.3, y+a*.4, z+.05)], .055, s, taper=[1.3, 1, .5])
        o = put(grid(12, 14, lambda u, v: (.1+v*1.05, y+a*.4*(.5+v)+(u-.5)*.62*math.sin(pi*min(1, v*.85+.1))**.7, z+.06+.06*math.sin(v*9+i)*abs(u-.5)*2+.12*(2*u-1)**2)), g); o.modifiers.new('s', 'SOLIDIFY').thickness = .012
    [tor(.28, .03, mat('#c9a15a', .7), .24, x=-.5, rot=(0, pi/2, 0)) for _ in range(1)]
i_greens = lambda: greens(); i_mustard = i_greens; i_greens.view = dict(pitch=40)
def i_onion(): fruit('#8a2848', .36, 8, '#c0607c', False, .86, '#c9a878', bump=.05, coat=.5)
def i_cornCrop(): bask(1.05, .4); [cob(loc=(-.75, -.55+.36*k, .5+.12*(k % 2)), rot=(0, pi/2, .05*k-.1), char=False, L=1.4) for k in range(4)]
def i_sunflowerCrop():
    y = mat('#f2b31c', .5, sss=.25, vary=.15); b = mat('#3a2010', .9, bump=1, bscale=40)
    def one(x, yy, z, s, t): 
        was = set(bpy.data.objects); flower(y, (0, 0, 0), ((21, .95, .24, .12, .15), (19, .85, .22, .3, .1)), None); ball(.46, b, 40, loc=(0, 0, .02), scale=(1, 1, .3)); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); [setattr(o, 'parent', g) for o in bpy.data.objects if o not in was and not o.parent and o is not g]; g.location = (x, yy, z); g.rotation_euler = t; g.scale = (s,)*3
    one(0, 0, .95, 1, (1.05, 0, -.3)); one(1.15, .35, .7, .75, (1.0, .2, .1)); st = mat('#4f7a2c', .6); tube([(0, .1, .9), (.1, .3, .4), (.2, .35, 0)], .05, st)
i_sunflowerCrop.view = dict(yaw=-15, pitch=20)
def i_chili(): bask(1, .3); m = mat('#c8141c', .2, coat=.8, vary=.15); s = mat('#4c8a2c', .5); [(tube([(0, 0, 0), (.16, .03, .02), (.36, .02, .0), (.55, -.07, -.02)], .065, m, 10, taper=[.9, 1, .7, .12], loc=(x, y, z), rot=(R.uniform(-.3, .3), R.uniform(-.3, .3), a)), tube([(0, 0, 0), (-.06, 0, .02), (-.14, .03, .03)], .02, s, loc=(x, y, z), rot=(0, 0, a))) for x, y, z, a in [(.65*math.sqrt(R.random())*math.cos(t), .65*math.sqrt(R.random())*math.sin(t), .2+R.random()*.35, R.random()*tau) for t in [R.random()*tau for _ in range(70)]]]
def i_peanut():
    bask(1, .32); m = mat('#d2a262', .8, vary=.25, bump=.8, bscale=18); base = lathe([(.01, 0), (.1, .02), (.13, .12), (.095, .22), (.12, .33), (.09, .43), (.01, .46)], m, 24, sub=1); base.hide_render = True; base['bg'] = 1
    for _ in range(95): d = .8*math.sqrt(R.random()); a = R.random()*tau; q = copy(base, (d*math.cos(a), d*math.sin(a), .25+.35*(1-d)+R.random()*.1), (R.random()*6, R.random()*6, 0)); q.hide_render = False
def i_eggs(): bask(1, .32); m = mat('#e6c096', .4, sss=.2, vary=.1); w = mat('#f6eee0', .4, sss=.2); [lathe([(.01, 0), (.13, .04), (.2, .18), (.19, .32), (.1, .47), (.01, .51)], w if i % 3 == 0 else m, sub=1, loc=(x, y, z+.05), rot=(R.uniform(1, 1.6), 0, R.random()*6)) for i, (x, y, z) in enumerate(heap(19, .21, flat=.8))]
def i_ngapi(): g = lathe([(.55, 0), (.72, .2), (.75, .6), (.6, .85), (.66, .92), (.6, .92), (.55, .8)], mat('#8a4a24', .35, vary=.3, coat=.3), sub=1); o = ball(.58, mat('#6b3a3a', .35, vary=.3, coat=.4, bump=.5), sub=5, loc=(0, 0, .8), scale=(1, 1, .35)); rough(o, .09, 4); tube([(.1, 0, .85), (.5, .05, 1.2), (.95, .1, 1.5)], .05, mat('#a9743c', .5))
def i_puppet():
    r = mat('#a8182a', .6, sheen=.5); g = mat('#f0b93a', .25, .9); f = mat('#f3d3ae', .35, coat=.3); k = mat('#15110f', .3); w = wood()
    lathe([(.5, .55), (.44, .8), (.26, 1.15), (.3, 1.4), (.28, 1.62), (.12, 1.72), (.1, 1.8)], mat(img=cloth('pup', '#a8182a', 'acheik', '#f6cf62', '#3a0a14'), rough=.5, uv=True, mapscale=(2, 1, 1)), sub=1); [tor(a, .03, g, z) for a, z in ((.5, .57), (.29, 1.18), (.31, 1.45))]; [ball(.03, g, 10, loc=(.3*math.cos(t), .3*math.sin(t), 1.32)) for t in [tau*i/14 for i in range(14)]]
    ball(.24, f, loc=(0, 0, 2.02), scale=(.9, .9, 1.1)); [ball(.03, k, 10, loc=(s*.09, -.2, 2.05), scale=(1.3, .4, .8)) for s in (-1, 1)]; ball(.03, mat('#c02030', .3), 10, loc=(0, -.215, 1.93), scale=(1.3, .4, .6)); lathe([(.24, 2.12), (.27, 2.2), (.2, 2.3), (.12, 2.42), (.06, 2.62), (.01, 2.85)], g, sub=1)
    for s in (-1, 1): tube([(s*.28, 0, 1.55), (s*.62, -.15, 1.4), (s*.8, -.3, 1.75)], .065, r); ball(.07, f, 12, loc=(s*.82, -.32, 1.83), scale=(.7, .7, 1.3)); tube([(s*.16, 0, .6), (s*.2, -.03, .3), (s*.2, -.02, .05)], .07, r); ball(.09, k, 12, loc=(s*.2, -.08, .05), scale=(.8, 1.4, .6)); shape(spline([(0, 0), (.25, .12), (.5, .5), (.1, .3)], 5), .03, g, .008, loc=(s*.24, 0, 1.55), rot=(pi/2, 0, 0) if s > 0 else (pi/2, 0, 0), scale=(s, 1, 1))
    th = mat('#e8e0cc', .8); box(1.3, .08, .07, w, .02, loc=(0, 0, 3.45)); box(.08, .7, .07, w, .02, loc=(0, 0, 3.45)); [stick(a, b, th, .006) for a, b in (((-.6, 0, 3.45), (-.82, -.32, 1.85)), ((.6, 0, 3.45), (.82, -.32, 1.85)), ((-.1, 0, 3.45), (-.2, 0, 2.15)), ((.1, 0, 3.45), (.2, 0, 2.15)))]
i_puppet.view = dict(pitch=6, yaw=-18)
def i_marble():
    ph('carved_wooden_elephant', 1); m = mat('#f2efe6', .2, vary=.12, color2='#c9c6bf', vscale=3, sss=.3, coat=.5)
    for o in bpy.data.objects:
        for s in getattr(o, 'material_slots', []): s.material = m
def i_beer(): glasscup(mat('#e8a21c', .05, trans=.6), None, 1.35, .46, .84, fill=.82); o = ball(.43, mat('#fffaf0', .6, sss=.3), sub=5, loc=(0, 0, 1.14), scale=(1, 1, .5)); rough(o, .05, 6); tube([(.44, 0, 1.1), (.78, 0, 1.05), (.8, 0, .5), (.4, 0, .35)], .055, glass())
def i_round(): [at(i_beer, x, y) for x, y in ((-.75, 0), (.55, -.3), (.2, .9))]
def i_ride(): at(i_phone, 0, 0)
def i_song():
    k = mat('#17181c', .3, coat=.4); lathe([(.07, 0), (.09, .02), (.13, 1.1), (.1, 1.15)], k); lathe([(.1, 1.15), (.2, 1.2), (.2, 1.24)], steel()); ball(.26, mat('#b9bcc2', .35, 1, bump=1, bscale=60), 32, loc=(0, 0, 1.42))
i_song.view = dict(pitch=25)
# ------------------------------------------------------------ carried on the farm
def i_seedlings(): g = mat('#6aa62c', .5, vary=.3, sss=.2); [tube([(R.gauss(0, .09), R.gauss(0, .09), 0), (R.gauss(0, .1), R.gauss(0, .1), .5), (x*.6, y*.6, 1.0), (x, y, 1.35)], .022, g, taper=[1, 1, .8, .1]) for x, y in [(R.gauss(0, .38), R.gauss(0, .38)) for _ in range(110)]]; tor(.19, .035, mat('#c9a15a', .8), .33)
def i_yoke(): w = mat('#a9743c', .5, vary=.35, vscale=2); tube([(-1.3, 0, 1.15), (-.6, 0, 1.32), (.6, 0, 1.32), (1.3, 0, 1.15)], .055, w); r = mat('#c7a468', .9); [(at(lambda: bask(.5, .3), s*1.15, 0), [stick((s*1.2, 0, 1.17), (s*1.15+.48*math.cos(a), .48*math.sin(a), .33), r, .018) for a in (0, pi/2, pi, 3*pi/2)]) for s in (-1, 1)]
i_yoke.view = dict(pitch=16)
def pot(full): lathe([(.3, 0), (.68, .2), (.82, .58), (.66, .95), (.38, 1.1), (.36, 1.18), (.48, 1.28), (.44, 1.29), (.32, 1.18), (.34, 1.05)], mat('#a8562c', .6, vary=.3, color2='#7a3a1c', vscale=3, bump=.2), sub=1); full and disc(.36, 1.15, mat('#8fc4d4', .02, coat=1, trans=.3))
i_pot_full = lambda: pot(True); i_pot_empty = lambda: pot(False); i_pot_full.view = dict(pitch=36)
def i_sickle(): s = mat('#aeb2b8', .25, 1, vary=.3); a = [(.75*math.cos(t), .75*math.sin(t)) for t in [-.5+i*.18 for i in range(16)]]; b = [(.62*math.cos(t)-.02, .62*math.sin(t)+.03) for t in [-.45+i*.175 for i in range(15)]]; shape(a+b[::-1], .035, s, .008, loc=(0, 0, .07)); tube([(.66, -.36, .09), (.62, -.7, .09), (.6, -1.15, .09)], .075, mat('#8a5a2c', .5, vary=.3), taper=[.7, 1, 1.15])
i_sickle.view = dict(pitch=48)
def i_post(): w = mat('#8a5a34', .7, vary=.35, vscale=2, bump=.3); [lathe([(.01, 0), (.17, 0), (.17, 2.4), (.01, 2.4)], w, loc=(x, -1.2, z), rot=(-pi/2, 0, 0)) for x, z in ((-.35, .17), (0, .17), (.35, .17), (-.18, .47), (.18, .47))]
def i_offering(): at(i_coconut, 0, .35); ph('bananas', 1.1, loc=(.1, -.65, 0), only=['bunch']); lathe([(1.25, -.1), (1.35, 0), (1.3, .02), (.01, -.02)], mat('#7a1420', .2, coat=1), loc=(0, 0, 0)); tor(1.33, .03, gold(), 0)
def i_floor_boards(n=5): w = mat(img=f'{PT}/oak_wood_planks/d.jpg', rough=.55, mapscale=(.5, .5, .5)); [box(.36, 2.2, .07, w, .01, loc=((k % 3)*.4-.4, R.uniform(-.06, .06), .04+(k//3)*.08), rot=(0, 0, R.uniform(-.03, .03))) for k in range(n*2)]
i_plank = lambda: i_floor_boards(1)
def i_plough(): w = mat('#8a5a2c', .6, vary=.35, vscale=2, bump=.3); tube([(-1.4, 0, .9), (-.4, 0, .8), (.5, 0, .5), (.8, 0, .18)], .06, w); tube([(.8, 0, .1), (.75, 0, .6), (1.0, 0, 1.2), (1.2, 0, 1.3)], .065, w); shape([(-.35, 0), (.25, .16), (.3, 0), (.25, -.16)], .06, mat('#6c6f74', .4, 1), .01, loc=(.62, 0, .05), rot=(0, .1, 0))
i_plough.view = dict(pitch=18)
def i_hammer(): ph('wooden_hammer_01', 1, rot=(0, 0, .5))
# ------------------------------------------------------------ the menu's own
def i_mJournal():
    l = mat(img=f'{PT}/brown_leather/d.jpg', rough=.5, mapscale=(.6, .6, .6), coat=.2, tint='#e0a884', bump=.2); p = mat('#ead9b4', .9, bump=.5, bscale=3)
    box(1.5, 1.95, .05, l, .02, loc=(0, 0, .03)); box(1.38, 1.83, .3, p, .01, loc=(.02, 0, .2)); box(1.5, 1.95, .05, l, .02, loc=(0, 0, .37)); box(.07, 1.95, .36, l, .03, loc=(-.75, 0, .2)); b = brass(); [shape([(0, 0), (x*.3, 0), (0, y*.3)], .03, b, .008, loc=(x*-.755+0, y*-.98, .385)) for x in (1, -1) for y in (1, -1)]; lathe([(.01, 0), (.26, 0), (.28, .02), (.2, .04), (.01, .05)], b, loc=(.05, .15, .395)); [petal(b, .24, .12, .2, (0, -.1, tau*i/8), (.05, .15, .42)) for i in range(8)]; tube([(.76, .1, .2), (.55, -.2, .45), (-.2, -.5, .43), (-.76, -.5, .25)], .03, mat('#a8322c', .6)); tube([(.3, .98, .2), (.33, 1.15, .1), (.28, 1.35, .03)], .03, mat('#a8322c', .6))
i_mJournal.view = dict(pitch=42, yaw=-25)
def i_mMap(): i_cityMap(); ph('seadogs_compass', .6, loc=(.7, -.45, .12))
i_mMap.view = dict(pitch=44, yaw=-18)
def i_mBag(): bag()
i_mBag.view = dict(pitch=14)
def i_mMood(): i_puppet()
i_mMood.view = i_puppet.view
def i_mSleep():
    m = mat(img=cloth('bed', '#8a2338', 'acheik', '#f2c96a', '#3a0a14'), rough=.8, sheen=.5, mapscale=(.6, .6, .6)); w = mat('#f6ecd6', .85, sheen=.4, bump=.15, bscale=3)
    [setattr(box(2.1-k*.04, 1.5, .2, m, .09, 5, loc=(0, 0, .1+k*.19)).modifiers.new('s', 'SUBSURF'), 'render_levels', 1) for k in range(3)]
    for x, y, z, r, q in ((-.25, .1, .78, .1, w), (.15, -.1, 1.06, -.25, mat(img=cloth('pil', '#2f6f78', 'acheik', '#f2dfae', '#123a40'), rough=.75, sheen=.5, mapscale=(.9, .9, .9)))): o = put(grid(40, 40, lambda u, v: ((u-.5)*1.25, (v-.5)*.9, .2*(math.sin(pi*u)*math.sin(pi*v))**.45)), q, loc=(x, y, z), rot=(0, 0, r)); put(grid(40, 40, lambda u, v: ((u-.5)*1.25, (v-.5)*.9, -.16*(math.sin(pi*u)*math.sin(pi*v))**.45)), q, loc=(x, y, z), rot=(0, 0, r))
    was = set(bpy.data.objects); i_candles(); g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g); [setattr(o, 'parent', g) for o in bpy.data.objects if o not in was and o is not g]; g.scale = (.75,)*3; g.location = (1.5, -.35, .08)
def i_mGuide(): ph('Lantern_01', 1)
def i_mSettings():
    b = brass(); k = brass('#a8702c', .35)
    def gear(x, y, z, r, n, m): pts = []; [pts.extend([(q*math.cos(tau*(i+f)/n), q*math.sin(tau*(i+f)/n)) for q, f in ((r*.84, .0), (r*.84, .22), (r, .32), (r, .68), (r*.84, .78))]) for i in range(n)]; shape(pts, .16, m, .012, loc=(x, y, z)); lathe([(r*.52, .155), (r*.55, .2), (r*.2, .2), (r*.18, .25), (.01, .26)], mat('#5a3416', .4, 1) if 0 else k, loc=(x, y, z)); [lathe([(.01, .16), (r*.07, .16), (r*.06, .2), (.01, .21)], steel(), loc=(x+r*.68*math.cos(tau*i/6), y+r*.68*math.sin(tau*i/6), z)) for i in range(6)]
    gear(-.35, .1, 0, .8, 16, b); gear(.78, -.42, 0, .5, 10, k); gear(.5, .62, .05, .38, 9, b)
i_mSettings.view = dict(pitch=50)
def i_mSave(): i_mJournal()
def i_mMoney():
    def d(im, p): W, H = im.size; p.rectangle([0, 0, W, H], fill='#c9b58a'); p.rectangle([12, 12, W-12, H-12], outline='#6a3a5a', width=6); p.ellipse([W*.36, H*.14, W*.64, H*.86], fill='#a8829a'); p.polygon([(W*.5, H*.22), (W*.6, H*.72), (W*.4, H*.72)], fill='#6a3a5a'); p.rectangle([W*.08, H*.15, W*.2, H*.35], fill='#6a3a5a'); p.rectangle([W*.8, H*.65, W*.92, H*.85], fill='#6a3a5a')
    for k in range(9): o = box(1.7, .8, .035, mat(img=picture('note', (680, 320), d), rough=.8, uv=True), .01, loc=(R.uniform(-.03, .03), R.uniform(-.03, .03), .02+k*.04), rot=(0, 0, R.uniform(-.05, .05))); uvtop(o, 1.7, .8)
    box(.3, .84, .4, mat('#a8322c', .7), .02, loc=(0, 0, .2)); g = gold(); [lathe([(.01, 0), (.24, 0), (.26, .02), (.24, .05), (.01, .05)], g, loc=(.75+R.uniform(-.05, .05), -.65+R.uniform(-.05, .05), .01+.055*k)) for k in range(4)]

ALL = [k[2:] for k in list(globals()) if k.startswith('i_') and k != 'i_longyi']
if __name__ == '__main__':
    out = sys.argv[1]; ids = sys.argv[2:] or ALL; px = int(os.environ.get('PX', '256')); sm = int(os.environ.get('SAMPLES', '40'))
    for k in ids:
        p = f'{out}/{k}.png'; t = time.time()
        if os.path.exists(p) and len(sys.argv) < 3: continue
        try:
            reset(); f = globals()['i_'+k]; f(); studio(p, px, sm, **getattr(f, 'view', {})); print('OK', k, round(time.time()-t, 1), flush=True)
        except Exception as e:
            import traceback; print('BAD', k, repr(e), traceback.extract_tb(e.__traceback__)[-1].lineno, flush=True)
