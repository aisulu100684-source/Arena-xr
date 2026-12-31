"""Брелоки на оружие: свои фигурки, заданные полями расстояний -> сетка с цветом, затенением складок и блеском в вершинах.
python charms.py <куда.glb> [имена…]   нужны: numpy, scipy, scikit-image, fast-simplification
Единицы — миллиметры; (0,0,0) — центр ушка, за которое фигурка висит на кольце; вниз -Y, лицом к +Z."""
import sys, json, struct, numpy as np
from skimage.measure import marching_cubes
import fast_simplification as fs

V = lambda *a: np.array(a, float)
def rot(p, ax, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); x, y, z = p[..., 0], p[..., 1], p[..., 2]
    if ax == 'x': return np.stack([x, c*y + s*z, -s*y + c*z], -1)
    if ax == 'y': return np.stack([c*x - s*z, y, s*x + c*z], -1)
    return np.stack([c*x + s*y, -s*x + c*y, z], -1)
def at(p, *c): return p - V(*c)
L = lambda p: np.sqrt((p * p).sum(-1))
def ell(p, a, b, c): k0 = L(p / V(a, b, c)); k1 = L(p / V(a*a, b*b, c*c)); return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -min(a, b, c))
def sph(p, r): return L(p) - r
def box(p, a, b, c, r=0.): q = np.abs(p) - V(a - r, b - r, c - r); return L(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def cyl(p, r, h, e=0.): d = np.stack([np.hypot(p[..., 0], p[..., 2]) - r + e, np.abs(p[..., 1]) - h + e], -1); return L(np.maximum(d, 0)) + np.minimum(d.max(-1), 0) - e
def cap(p, a, b, r1, r2=None):
    a, b = V(*a), V(*b); r2 = r1 if r2 is None else r2; ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return L(p - a - t[..., None] * ab) - (r1 + (r2 - r1) * t)
def tor(p, R, r, ax='x'): i = 'xyz'.index(ax); o = [k for k in range(3) if k != i]; return np.hypot(np.hypot(p[..., o[0]], p[..., o[1]]) - R, p[..., i]) - r
def U(*d): return np.minimum.reduce(d)
def su(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def sub(a, b, k=.01): h = np.clip(.5 - .5 * (b + a) / k, 0, 1); return a + (-b - a) * h + k * h * (1 - h)
def mx(p): return np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)   # зеркально по X

STEEL = ('#c9ccd2', .24, 1, 0); GOLD = ('#f2b63c', .22, 1, 0); BLACK = ('#0b0b0d', .12, 0, 0); WHITE = ('#ffffff', .2, 0, .05)
loop = lambda p: tor(p, 1.75, .5, 'x')                                       # ушко
def pin(p, y, r=1.15): return U(cyl(at(p, 0, y, 0), r, .45, .2), cyl(at(p, 0, (y - 2) / 2, 0), .55, abs(y + 2) / 2 + .3, .1))   # колпачок с ножкой под ушком
METAL = lambda y, m=STEEL, r=1.15: (lambda p: U(loop(p), pin(p, y, r)), *m)

# фигурка = список деталей (поле, цвет, шероховатость, металл, свечение)
def chick():
    body = lambda p: su(ell(at(p, 0, -19, -.4), 7.6, 7.2, 7.4), ell(at(p, 0, -10, .5), 5.6, 5.4, 5.4), 3.2)
    tail = lambda p: su(cap(p, (0, -17, -6), (0, -12.4, -10.2), 2.2, .9), cap(p, (0, -18, -6.5), (0, -15.4, -11.2), 1.9, .8), .8)
    wing = lambda p: su(su(ell(rot(at(mx(p), 7.1, -18, .2), 'x', -18), 1.5, 3.6, 4.3), ell(rot(at(mx(p), 7.7, -19.6, -2.8), 'x', -30), 1.1, 1.9, 2.6), .8), ell(rot(at(mx(p), 7.6, -17.4, -3.2), 'x', -20), 1., 1.6, 2.4), .7)
    return [(lambda p: su(body(p), tail(p), 1.6), '#fff6e4', .5, 0, .02), (wing, '#ffe2b0', .5, 0, .02),
            (lambda p: su(cap(p, (0, -9.6, 5), (0, -10.4, 8.6), 1.55, .45), ell(at(p, 0, -9.9, 5.6), 1.7, 1.1, 1.5), .5), '#ff9d1e', .28, 0, .03),
            (lambda p: U(su(su(ell(at(p, 0, -4.3, 2.6), 1., 1.8, 1.6), ell(at(p, 0, -3.7, .4), 1., 2.1, 1.7), .5), ell(at(p, 0, -4.4, -1.9), .95, 1.7, 1.6), .5), ell(at(p, 0, -13.1, 5.7), 1., 1.7, .9)), '#e8242c', .3, 0, .03),
            (lambda p: sph(at(mx(p), 2.9, -8.5, 4.7), 1.02), *BLACK), (lambda p: sph(at(p, 2.75, -8.05, 5.55), .33), *WHITE), (lambda p: sph(at(p, -3.25, -8.05, 5.45), .33), *WHITE),
            (lambda p: U(*[cap(mx(p), (3, -25.6, 1.4), (3 + dx, -26.4, 1.4 + dz), .95, .7) for dx, dz in ((-1.5, 3.4), (0, 4), (1.6, 3.3), (0, -1.8))]), '#ff9d1e', .35, 0, .02), METAL(-3)]
def duck():
    head = lambda p: sph(at(p, 0, -8.6, 1.6), 5.5)
    body = lambda p: su(ell(at(p, 0, -18.6, -.6), 7.4, 5.8, 9), cap(p, (0, -17, -7), (0, -12.6, -11), 3., .8), 2.4)
    return [(lambda p: su(head(p), body(p), 1.7), '#ffbe00', .2, 0, .03), (lambda p: su(ell(rot(at(mx(p), 7., -17.6, -1.2), 'x', 14), 1.5, 3.1, 4.9), cap(mx(p), (7.2, -17, -4), (7.4, -14.7, -7), 1.4, .6), 1.), '#f7ae00', .2, 0, .03),
            (lambda p: su(ell(rot(at(p, 0, -9.4, 7.6), 'x', -10), 2.9, .75, 2.5), ell(rot(at(p, 0, -10.4, 7.1), 'x', 12), 2.3, .6, 1.9), .35), '#ff6a13', .2, 0, .04),
            (lambda p: ell(at(mx(p), 2.5, -7.5, 5.95), .95, 1.25, .8), *BLACK), (lambda p: sph(at(p, 2.35, -6.95, 6.65), .33), *WHITE), (lambda p: sph(at(p, -2.65, -6.95, 6.6), .33), *WHITE), METAL(-3.2)]
def skull():
    def bone(p):
        q = mx(p); d = su(ell(at(p, 0, -10.4, -.6), 7.6, 7.3, 8.2), box(at(p, 0, -16.6, 2.2), 4.5, 3.2, 3.8, 1.7), 2.6); d = su(d, ell(at(q, 5.4, -13.6, 3.6), 2.3, 1.5, 2.4), 1.2)
        d = sub(d, ell(rot(at(q, 3.15, -11.6, 7.2), 'z', 12), 2.35, 2.15, 3.2), .9); d = sub(d, cap(p, (0, -14.2, 7.2), (0, -15.9, 7.4), .45, 1.05), .4); d = sub(d, ell(at(q, 7.6, -13, 0), 1.3, 2.6, 2.4), 1.2)
        for x in (-3, -1.5, 0, 1.5, 3): d = sub(d, box(at(p, x, -19, 5.6), .16, 1.7, 1.6, .1), .3)
        return sub(d, box(at(p, 0, -18.5, 5.8), 4, .16, 1.6, .1), .3)
    return [(bone, '#efe6cf', .42, 0, .02), (lambda p: ell(at(mx(p), 3.1, -11.7, 4.6), 1.9, 1.7, .9), '#3df2ff', .3, 0, .9), METAL(-3.6)]
def bomb():
    def body(p): return sub(sph(at(p, 0, -15, 0), 8.6), tor(at(p, 0, -15, 0), 8.75, .35, 'y'), .3)
    fz = [(0, -4.6, 0), (.6, -3.2, .4), (1.9, -2.2, 1.2), (3.4, -2.2, 2.), (4.6, -3, 2.6)]
    rope = lambda p: U(*[cap(p, a, b, .62) for a, b in zip(fz, fz[1:])])
    star = lambda p: U(*[cap(at(p, 5, -3.4, 2.8), (0, 0, 0), tuple(2.3 * np.array(v) / np.linalg.norm(v)), .8, .1) for v in ((1, .2, .3), (-.3, 1, .4), (.4, -1, .2), (.2, .3, 1), (.8, .8, -.2), (.9, -.6, .5), (0, -.3, -1))])
    face = lambda p: np.maximum(U(ell(rot(at(mx(p), 3., -13.4, 7.9), 'z', -14), 1.35, 1.75, 2), sub(tor(at(p, 0, -15.4, 8.), 2.7, .95, 'z'), box(at(p, 0, -13.2, 8), 6, 3.1, 6), .1)), np.abs(sph(at(p, 0, -15, 0), 8.6)) - .16)
    return [(body, '#17191f', .2, .2, 0), (lambda p: cyl(at(p, 0, -6.2, 0), 2.9, 1.2, .35), '#8d939e', .3, 1, 0), (rope, '#c9a36a', .8, 0, 0), (star, '#ffb020', .4, 0, 1.6), (face, '#ffffff', .35, 0, .25), (loop, *STEEL), (lambda p: cyl(at(p, 0, -3.4, 0), .75, 1.9, .2), *STEEL)]
def dice():
    c = lambda p: rot(rot(at(p, 0, -13, 0), 'z', 45), 'x', 0); a = 6.2; e = 3.1
    P = {2: [], 'z+': [(-e, -e), (0, 0), (e, e), (-e, e), (e, -e)], 'z-': [(-e, -e), (e, e)], 'x+': [(-e, -e), (-e, 0), (-e, e), (e, -e), (e, 0), (e, e)], 'x-': [(0, 0)], 'y+': [(-e, -e), (0, 0), (e, e)], 'y-': [(-e, -e), (e, e), (-e, e), (e, -e)]}
    pts = [V(u, v, a if f == 'z+' else -a) for f in ('z+', 'z-') for u, v in P[f]] + [V(a if f == 'x+' else -a, u, v) for f in ('x+', 'x-') for u, v in P[f]] + [V(u, a if f == 'y+' else -a, v) for f in ('y+', 'y-') for u, v in P[f]]
    base = lambda p: np.maximum(box(c(p), a, a, a, 1.1), sph(c(p), 9.5))
    return [(lambda p: sub(base(p), U(*[sph(c(p) - q * 1.045, 1.25) for q in pts]), .12), '#b80014', .1, 0, .04), (lambda p: np.maximum(U(*[sph(c(p) - q * .985, 1.12) for q in pts]), box(c(p), a - .28, a - .28, a - .28, .5)), '#fff8ee', .3, 0, .12), METAL(-3.9, GOLD, 1.7)]
def bullet():
    r = lambda p: np.hypot(p[..., 0], p[..., 2])
    case = lambda p: sub(U(cyl(at(p, 0, -16.6, 0), 3.5, 6.4, .25), np.maximum(r(p) - (3.5 - np.clip((p[..., 1] + 10.4) / 1.8, 0, 1) * .9), np.abs(p[..., 1] + 9.2) - 1.5), cyl(at(p, 0, -23.9, 0), 3.7, .6, .15)), U(tor(at(p, 0, -22.7, 0), 3.75, .5, 'y'), cyl(at(p, 0, -24.6, 0), 1.2, .35)), .2)
    tip = lambda p: np.maximum(L(np.stack([r(p) + 7.2, np.minimum(p[..., 1] + 8.2, 0) * 0 + np.maximum(p[..., 1] + 8.2, 0)], -1)) - 9.75, np.abs(p[..., 1] + 5.4) - 3.6) * .9
    return [(case, *GOLD), (tip, '#d8743a', .26, 1, 0), (lambda p: cyl(at(p, 0, -17, 0), 3.62, 1.2, .1), '#c1121f', .25, 0, .06), (lambda p: U(loop(p), cyl(at(p, 0, -2.4, 0), .7, .9, .1)), *STEEL)]
def heart():
    def h(p):
        q = at(p, 0, -12.2, 0); x, y, z = np.abs(q[..., 0]), q[..., 1], q[..., 2]
        a = ell(rot(at(np.stack([x, y, z], -1), 3.6, 2.2, 0), 'z', -38), 4.9, 7.2, 4.3); b = cap(np.stack([x, y, z], -1), (2.4, .4, 0), (0, -8.2, 0), 4.1, 1.2); return su(a, b, 2.2)
    return [(h, '#c8001f', .07, .1, .05), (lambda p: np.hypot(h(p) - .15, p[..., 2]) - .75, *GOLD), METAL(-6., GOLD, 1.3)]
def snowman():
    snow = lambda p: su(sph(at(p, 0, -20.6, 0), 6.3), sph(at(p, 0, -11.6, 0), 4.7), .7)
    ring = lambda p: su(tor(at(p, 0, -15.1, 0), 4., 1.15, 'y'), cap(p, (2.4, -15.2, 3.6), (3.3, -19.4, 5.6), 1.1, 1.25), .6)
    st = lambda p: np.sin(np.arctan2(p[..., 0], p[..., 2]) * 7) * .5 + np.where(p[..., 1] < -16.4, np.sin(p[..., 1] * 3.2), 0)
    btn = lambda p: U(sph(at(p, 0, -18.4, 5.9), .7), sph(at(p, 0, -21.2, 6.25), .7), sph(at(mx(p), 1.7, -10.6, 4.25), .72))
    arm = lambda p: U(cap(mx(p), (5.4, -18.6, 0), (9.6, -14.8, 1), .5, .36), cap(mx(p), (8.3, -16, .7), (9.9, -16.6, 1.5), .36, .28), cap(mx(p), (8.3, -16, .7), (8.2, -13.7, .9), .34, .26))
    return [(snow, '#f4f9ff', .62, 0, .05), (ring, '#d3152a', .7, 0, .03), (lambda p: np.maximum(ring(p) - .06, .25 - st(p)) , '#f7efe2', .7, 0, .03), (btn, '#101216', .3, 0, 0), (lambda p: cap(p, (0, -11.9, 4.2), (.3, -12.4, 8.4), .95, .2), '#ff7a18', .4, 0, .04), (arm, '#5b3a22', .8, 0, 0),
            (lambda p: U(cyl(rot(at(p, 0, -7.6, 0), 'z', 5), 4.7, .45, .2), cyl(rot(at(p, 0, -5.2, 0), 'z', 5), 3., 2.5, .35)), '#1a1c22', .5, 0, 0), (lambda p: cyl(rot(at(p, 0, -6.6, 0), 'z', 5), 3.14, .65, .1), '#19a45b', .4, 0, .05), METAL(-2.5)]
def crystal():
    def gem(p, r, y0, y1, h0, h1, n=6, tw=0.):
        q = rot(p, 'y', tw); a = np.stack([np.cos(np.arange(n) * 2 * np.pi / n), np.sin(np.arange(n) * 2 * np.pi / n)], 0); s = (q[..., [0, 2]] @ a).max(-1); y = q[..., 1]
        up = (s * h1 / r + (y - y1) - h1) / np.hypot(1, h1 / r); dn = (s * h0 / r - (y - y0) - h0) / np.hypot(1, h0 / r); return np.maximum.reduce([s - r, up, dn])
    g1 = lambda p: gem(at(p, 0, 0, 0), 3.5, -21.4, -10, 4.4, 5.2, 6, 14); g2 = lambda p: gem(rot(at(p, 2.4, -12, .8), 'z', -24), 2., -7.4, 1.4, 2.4, 3.2, 6, 5); g3 = lambda p: gem(rot(at(p, -2.6, -13.4, 1.2), 'z', 22), 1.7, -6., .6, 2.2, 2.8, 6, 24); g4 = lambda p: gem(rot(at(p, .4, -15.5, 3.1), 'x', 16), 1.35, -4.2, .8, 1.6, 2.4, 6, 10)
    return [(lambda p: U(g1(p), g4(p)), '#00b06a', .05, .15, .2), (g2, '#0a86e8', .05, .15, .2), (g3, '#6a30f0', .05, .15, .22), (lambda p: np.maximum(np.abs(sph(at(p, 0, -5.6, 0), 2.5)) - .5, -p[..., 1] - 7.4), *GOLD), METAL(-3.6, GOLD, 1.3)]
def cat():
    fur = lambda p: (lambda q: su(su(su(ell(at(p, 0, -9.6, .6), 6., 5.1, 5.2), cap(q, (3.4, -6.4, .4), (4.7, -2.3, .2), 2., .55), .7), su(ell(at(p, 0, -20, -.6), 5.4, 6.4, 5.4), ell(at(q, 3.9, -24, 1.6), 2.5, 2., 3.6), 1.2), 1.4), cap(q, (2.3, -18, 3.4), (2., -25, 4.6), 1.5, 1.35), .8))(mx(p))
    tail = lambda p: U(*[cap(p, a, b, 1.25, 1.2) for a, b in zip([(2, -25, -4.6), (5.6, -25, -4), (7.8, -23, -2.4), (8.4, -20, -1.6), (7.6, -17.6, -1.8)], [(5.6, -25, -4), (7.8, -23, -2.4), (8.4, -20, -1.6), (7.6, -17.6, -1.8), (8.6, -15.8, -1.6)])])
    return [(lambda p: su(fur(p), tail(p), .8), '#15161c', .3, 0, 0), (lambda p: cap(at(mx(p), 0, 0, 1.45), (3.7, -6.2, .4), (4.5, -3.5, .2), 1.05, .3), '#ff8fa8', .5, 0, .04), (lambda p: ell(at(mx(p), 2.55, -9.3, 4.85), 1.5, 1.6, .9), '#ffd21f', .1, 0, .55), (lambda p: ell(at(mx(p), 2.5, -9.3, 5.6), .42, 1.3, .35), *BLACK),
            (lambda p: su(ell(at(p, 0, -11., 5.75), .75, .5, .55), cap(mx(p), (0, -11.6, 5.55), (1., -12.2, 5.35), .2), .1), '#ff8fa8', .4, 0, .04), (lambda p: tor(rot(at(p, 0, -14.4, .3), 'x', 6), 4.3, .75, 'y'), '#d3152a', .35, 0, .05), (lambda p: sub(sph(at(p, 0, -15.6, 5.2), 1.4), box(at(p, 0, -16.2, 6.), 1.2, .16, 1), .1), *GOLD), (lambda p: U(loop(p), cyl(at(p, 0, -3, 0), .7, 1.9, .2)), *STEEL)]
def ring(): return [(lambda p: tor(p, 4.3, .72, 'z'), *STEEL)]
def lug():   # петля на боку оружия: +Z — от оружия, (0,0,0) — точка, где лежит кольцо
    return [(lambda p: U(tor(at(p, 0, .95, -.35), 1.75, .55, 'x'), cyl(rot(at(p, 0, .95, -2.6), 'x', 90), 2.1, .55, .25), cyl(rot(at(p, 0, .95, -3.6), 'x', 90), 1.2, 1.4, .1)), '#8f949d', .3, 1, 0)]

ART = dict(chick=chick, duck=duck, skull=skull, bomb=bomb, dice=dice, bullet=bullet, heart=heart, snowman=snowman, crystal=crystal, cat=cat, ring=ring, lug=lug)
SHARP = {'crystal', 'dice', 'bullet'}
def lin(h): c = np.array([int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def build(name):
    parts = ART[name](); out = []; allsdf = lambda p: U(*[q[0](p) for q in parts])
    for f, col, ro, me, gl in parts:
        # грубый поиск границ детали, потом подробная сетка только в них
        g = np.stack(np.meshgrid(np.arange(-13, 13.1, .5), np.arange(-28, 6.1, .5), np.arange(-14, 13.1, .5), indexing='ij'), -1); m = f(g) < .9; w = np.argwhere(m); lo, hi = g[tuple(w.min(0))] - .3, g[tuple(w.max(0))] + .3
        s = max(.07, float((hi - lo).max()) / 120); ax = [np.arange(lo[i], hi[i] + s, s) for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
        v, t, _, _ = marching_cubes(f(G).astype(np.float32), 0., spacing=(s, s, s)); v = v + lo
        a = v[t]; area = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1).sum() / 2; want = 420 if gl == 0 and me == 1 and name not in SHARP and area < 60 else int(np.clip(area * 3.6, 100, 1500))
        for agg in (4, 6, 7, 8):
            if len(t) > want * 1.05: v, t = fs.simplify((v * 10).astype(np.float32), t.astype(np.int32), target_reduction=1 - want / len(t), agg=agg); v = v / 10
        e = .03; grad = lambda p: np.stack([f(p + V(*d)) - f(p - V(*d)) for d in ((e, 0, 0), (0, e, 0), (0, 0, e))], -1)
        if name in SHARP:   # гранёное: вершины размножены, нормаль общая у почти плоских соседей
            fn = np.cross(v[t][:, 1] - v[t][:, 0], v[t][:, 2] - v[t][:, 0]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-7; t, fn, ar = t[ok], fn[ok] / ar[ok, None], ar[ok]
            byv = [[] for _ in v]; [byv[i].append(k) for k, tr in enumerate(t) for i in tr]; vn = np.empty((len(t), 3, 3))
            for k, tr in enumerate(t):
                for j, i in enumerate(tr): nb = [q for q in byv[i] if fn[q] @ fn[k] > .88]; vn[k, j] = (fn[nb] * ar[nb, None]).sum(0)
            v = v[t].reshape(-1, 3); n = vn.reshape(-1, 3); t = np.arange(len(v)).reshape(-1, 3)
            key = np.round(np.concatenate([v, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)], 1), 3); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v, n, t = v[ix], n[ix], inv.reshape(-1)[t]
        else: n = grad(v)
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        ao = np.ones(len(v))
        for h, k in ((.5, .30), (1.1, .28), (2.4, .24), (4.5, .18)): ao -= k * np.clip(1 - allsdf(v + n * h) / h, 0, 1)
        c = lin(col)[None] * np.clip(ao, .12, 1)[:, None]
        out.append((v, n, c, np.tile([ro, me, min(gl, 2) / 2], (len(v), 1)) * np.stack([np.ones(len(v)), np.ones(len(v)), np.clip(ao * 1.2, .3, 1)], 1), t))
    o = 0; T = []
    for q in out: T.append(q[4] + o); o += len(q[0])
    return [np.concatenate([q[i] for q in out]) for i in range(4)] + [np.concatenate(T)]
def main(dst, names):
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as ex: res = dict(zip(names, ex.map(build, names)))
    B = bytearray(); views, acc, meshes, nodes = [], [], [], []
    def put(b, tgt, stride=None):
        while len(B) % 4: B.append(0)
        views.append(dict(buffer=0, byteOffset=len(B), byteLength=len(b), target=tgt, **({'byteStride': stride} if stride else {}))); B.extend(b); return len(views) - 1
    for k, (v, n, c, rm, t) in res.items():
        N = len(v); q = np.round(v * 1000).astype(np.int16)                                        # микроны; узел масштабирует в метры
        p4 = lambda a, dt: np.concatenate([a.astype(dt), np.zeros((N, 4 - a.shape[1]), dt)], 1).tobytes()
        acc += [dict(bufferView=put(p4(q, np.int16), 34962, 8), componentType=5122, count=N, type='VEC3', min=q.min(0).tolist(), max=q.max(0).tolist()), dict(bufferView=put(p4(np.round(n * 127), np.int8), 34962, 4), componentType=5120, normalized=True, count=N, type='VEC3'),
                dict(bufferView=put(np.concatenate([np.round(c * 65535), np.full((N, 1), 65535)], 1).astype(np.uint16).tobytes(), 34962, 8), componentType=5123, normalized=True, count=N, type='VEC4'), dict(bufferView=put(p4(np.round(np.clip(rm, 0, 1) * 255), np.uint8), 34962, 4), componentType=5121, normalized=True, count=N, type='VEC3'),
                dict(bufferView=put(t.astype(np.uint16).tobytes(), 34963), componentType=5123, count=t.size, type='SCALAR')]; i = len(acc) - 5
        meshes.append(dict(name=k, primitives=[dict(attributes=dict(POSITION=i, NORMAL=i+1, COLOR_0=i+2, _RM=i+3), indices=i+4, material=0)])); nodes.append(dict(name=k, mesh=len(meshes) - 1, scale=[1e-6] * 3)); print(k, N, len(t), 'вершин/граней')
    while len(B) % 4: B.append(0)
    J = json.dumps(dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=[dict(name='charm', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.4))], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(B))]), separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
    open(dst, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(B)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(B), b'BIN\0') + B); print('всего', (28 + len(J) + len(B)) // 1024, 'КБ')
if __name__ == '__main__': main(sys.argv[1], sys.argv[2:] or list(ART))
