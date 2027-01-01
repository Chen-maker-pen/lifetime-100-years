"""Frames and furniture of the screen: python frames.py OUT [name …]"""
import sys
from lib import *
import items
TK = lambda s=.9: mat(img=f'{PT}/rosewood_veneer1/d.jpg', rough=.4, mapscale=(s, s, s), coat=.35, tint=None, bump=.1, bscale=20)
def leafy(x, y, z, a, m, k=1):
    """A curl of carved foliage."""
    c, s = math.cos(a), math.sin(a); f = lambda u, v: (x+(u*c-v*s)*k, y+(u*s+v*c)*k, z)
    tube([f(.0, 0), f(.16, .12), (f(.34, .1)), f(.38, -.05), f(.27, -.1), f(.22, 0)], .032*k, m, taper=[.5, 1, 1.1, 1, .9, .6]); tube([f(.0, 0), f(.16, -.12), f(.3, -.24), f(.44, -.2)], .026*k, m, taper=[.6, 1, .8, .2]); ball(.045*k, m, 16, loc=f(.27, .0))
def ring():
    b, d = brass('#d0a044', .25), brass('#7a5224', .4); lathe([(1.0, 0), (1.0, .12), (1.05, .16), (1.1, .13), (1.12, .08)], b, 128, cap=False, sub=1); lathe([(1.11, .05), (1.13, .1), (1.3, .1), (1.32, .05)], TK(1.2), 128, cap=False); lathe([(1.31, .03), (1.32, .12), (1.37, .15), (1.42, .1), (1.43, 0)], b, 128, cap=False, sub=1)
    for i in range(72): a = tau*i/72; ball(.017, b, 10, loc=(1.155*math.cos(a), 1.155*math.sin(a), .1)); ball(.017, b, 10, loc=(1.275*math.cos(a), 1.275*math.sin(a), .1))
    for i in range(16):
        a = tau*i/16
        if i % 4: [petal(b, .1, .06, a+k*tau/6) for k in range(0)]; o = ball(.04, b, 16, loc=(1.215*math.cos(a), 1.215*math.sin(a), .1), scale=(1.7, .8, .6), rot=(0, 0, a+pi/2))
    for q in range(4):
        a = q*pi/2; x, y = 1.22*math.cos(a), 1.22*math.sin(a); lathe([(.14, .06), (.15, .15), (.12, .2), (.09, .18), (.01, .2)], b, 40, loc=(x, y, 0)); ball(.075, mat('#b3121f' if q == 1 else '#2f9a5c', .08, coat=1, sss=.1), 24, loc=(x, y, .2), scale=(1, 1, .6)); [leafy(x+.1*s*-math.sin(a), y+.1*s*math.cos(a), .15, a+s*pi/2, b, .42) for s in (1, -1)]
def frame():
    """Four sides and corners; cut in nine for a border-image."""
    b, h = brass('#cf9f45', .27), 3.0; w = .3; m = TK(.5)
    for s in (-1, 1): box(2*h, w, .2, m, .05, loc=(0, s*(h-w/2), .1)); box(w, 2*h, .2, m, .05, loc=(s*(h-w/2), 0, .1))
    for r, t, z in ((h-.035, .028, .19), (h-w+.03, .035, .19)): [tube([(-r, s*r, z), (0, s*r, z), (r, s*r, z)], t, b) for s in (-1, 1)]; [tube([(s*r, -r, z), (s*r, 0, z), (s*r, r, z)], t, b) for s in (-1, 1)]
    for sx in (-1, 1):
        for sy in (-1, 1): q = h-w/2; shape(spline([(.17, .17), (.17, -.34), (.05, -.62), (-.17, -.3), (-.3, -.17), (-.62, .05), (-.34, .17)], 6), .05, b, .02, loc=(sx*(q+.0), sy*(q+.0), .2), scale=(sx, sy, 1)); lathe([(.12, 0), (.13, .06), (.1, .1), (.01, .1)], b, 32, loc=(sx*q, sy*q, .22)); ball(.075, mat('#b3121f', .08, coat=1), 24, loc=(sx*q, sy*q, .31), scale=(1, 1, .6)); leafy(sx*(q-.14), sy*q, .25, 0 if sx < 0 else pi, b, .8); leafy(sx*q, sy*(q-.14), .25, -pi/2*sy, b, .8)
def scroll():
    """A strip of handmade paper, rolled at both ends on lacquer rods."""
    im = paper('strip', 1200, 380); W, H = 3.3, .95; m = mat(img=im, rough=.85, uv=True, bump=.15, bscale=14, spec=.2)
    o = put(grid(160, 40, lambda u, v: ((u-.5)*2*W, (v-.5)*2*(H+.022*noise.noise(Vector((u*40, round(v), 1)))+.012*noise.noise(Vector((u*130, round(v), 4)))), .05+.02*noise.noise(Vector((u*9, v*3, 0)))+.13*max(0, abs(u-.5)*2-.93)/.07)), m); o.modifiers.new('s', 'SOLIDIFY').thickness = .012
    for s in (-1, 1): lathe([(.01, -H*1.0), (.1, -H*1.0), (.1, H*1.0), (.01, H*1.0)], m, 32, loc=(s*W, 0, .12), rot=(pi/2, 0, 0)); r = mat('#7a1420', .2, coat=1); [(lathe([(.05, 0), (.085, .02), (.06, .08), (.09, .14), (.01, .2)], brass(), 24, loc=(s*W, q*H, .12), rot=(-q*pi/2, 0, 0)), 0) for q in (-1, 1)]
def paper(name, w, h, seed=3, edge=40):
    g = np.random.default_rng(seed); y, x = np.mgrid[0:h, 0:w]
    def cl(c, o=5):
        a = np.zeros((h, w), 'f'); k = 1; t = 0
        for _ in range(o): n = Image.fromarray((g.random((max(2, h//int(c)+2), max(2, w//int(c)+2)))*255).astype('u1')).resize((w, h), Image.BICUBIC); a += np.asarray(n, 'f')/255*k; t += k; k *= .55; c = max(2, c/2)
        return a/t
    A = np.array(hexpx('#f0d392'), 'f')/255*(.86+.24*cl(260))[..., None]*(1+g.normal(0, .016, (h, w)))[..., None]; e = np.minimum(np.minimum(x, w-1-x), np.minimum(y, h-1-y)); b = np.clip(1-e/(edge*(.5+1.2*cl(70)) ), 0, 1)[..., None]; A = A*(1-b*.45)+np.array(hexpx('#8a5524'), 'f')/255*b*.3
    im = Image.fromarray((np.clip(A, 0, 1)*255).astype('u1')); d = ImageDraw.Draw(im, 'RGBA')
    for _ in range(int(w*h/5200)): a = g.random()*tau; x0, y0 = g.random()*w, g.random()*h; L = g.uniform(5, 26); d.line([(x0, y0), (x0+L*.5*math.cos(a), y0+L*.5*math.sin(a)), (x0+L*math.cos(a+.5), y0+L*math.sin(a+.5))], fill=(110, 70, 30, int(g.uniform(20, 60))), width=1)
    p = f'{TMP}/{name}.png'; im.save(p); return p
def key(): b = brass('#d6a748', .24); lathe([(.8, 0), (1.0, .03), (1.0, .16), (.93, .22), (.86, .2), (.82, .14)], b, 96, cap=False, sub=1); lathe([(.83, .12), (.6, .15), (.01, .16)], mat('#3a0d14', .2, coat=1), 64, cap=False); [ball(.022, b, 10, loc=(.965*math.cos(a), .965*math.sin(a), .2)) for a in [tau*i/40 for i in range(40)]]
def needle(): b = mat('#ffc64a', .2, 1); o = put(mesh([(0, 1, 0), (.42, -.5, 0), (0, -.22, .0), (-.42, -.5, 0), (0, -.1, .26)], [(0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0), (0, 1, 2, 3)]), b, smooth=False); m = o.modifiers.new('b', 'BEVEL'); m.width = .03; m.segments = 2
def button():
    """A lacquer plaque in a brass rim, for the things to press; cut in nine."""
    b = brass('#cf9f45', .26); q = [(x, y) for x, y in oval(1.7, .5, 96, 9)]; shape(q, .1, mat('#8f1826', .18, coat=1, vary=.15, vscale=2, bump=.03), .05); [tube([(x*k, y*(k-j), z) for x, y in q[::2]], t, b, closed=True) for k, j, z, t in ((.985, 0, .09, .035), (.93, -.0, .1, .01))]
DO = dict(ring=(ring, 640, 1, 90), frame=(frame, 720, 1, 90), scroll=(scroll, 300, 3.3, 90), key=(key, 160, 1, 90), needle=(needle, 96, 1, 90), button=(button, 200, 3.2, 90))
if __name__ == '__main__':
    for k in sys.argv[2:] or [*DO]: f, px, asp, pt = DO[k]; reset(); f(); studio(f'{sys.argv[1]}/{k}.png', px, 48, yaw=0, pitch=pt-1.5, margin=.0, aspect=asp, shadow=False); print('OK', k, flush=True)
