# Нож-бабочка: клинок-«ятаган» с пиком на обухе, прорезью и когтем; изогнутые рукояти со вставками. Начало координат — середина между осями.
from kit import *
PIN = 6.0    # оси рукоятей: (0, ±PIN)
tip = (113, 8)
spine = spl([tip, (100, 5.7), (88, 5.2), (80, 6.0), (73, 8.6), (64.5, 13.2, 1), (55, 10.7), (45, 9.1), (34, 8.6), (24, 9.6), (14.5, 11.8, 1), (11, 9.6), (8.2, 9.4, 1)])
edge = spl([tip, (109.5, 4.2), (103, -.4), (93, -5.6), (83.5, -8.3), (73.5, -9.1), (63.5, -8.5), (53, -7.4), (43.5, -6.3), (34, -5.4), (24.5, -4.7, 1), (23.4, -6.9), (19.4, -7.1, 1), (18.2, -5.4), (16.6, -5.6, 1), (15.6, -6.9), (14.2, -6.7, 1), (13, -5.2), (11.4, -5.4, 1), (10.4, -6.6), (8.6, -6.4, 1)])
tangT = np.vstack([arc(0, PIN, 4.7, .55, math.pi * .93), spl([(-5.2, 4.2), (-6.4, 3.0), (-12, 2.6), (-13.2, 1.2), (-13.2, -1.6), (-12.2, -2.9), (-6.6, -3.0), (-5.0, -4.4)])])
spur = spl([(-4.6, -7.2), (-3.0, -11), (-3.2, -14.5), (-5.4, -18.6), (-8.4, -21.6, 1), (-6.6, -23), (-2.6, -21), (.6, -16.8), (2.6, -12), (3.6, -9.2)])
outline = np.vstack([spine, tangT, spur, edge[::-1][:-1]])
slot = capsule([(29, 5.3), (68, 5.9)], .62)
blade = poly(outline, [np.array(slot.exterior.coords)[:-1], circle(0, PIN, 1.55), circle(0, -PIN, 1.55), circle(-9.6, -.2, 1.5)])
cut = edge[edge[:, 0] > 24.4]                                        # режущая кромка
grind = spl([(110, 6.6), (104, 4.6), (92, 3.3), (70, 2.9), (45, 2.9), (31, 3.0), (27, 2.0), (25, -.6), (24.4, -4.6)])   # линия спусков и пятка
B = Blade(cut, grind, 1.65, [(spine[spine[:, 0] > 64.4], 2.2, .55), (spine[(spine[:, 0] < 64.6) & (spine[:, 0] > 14.4)], .55, 1.2)], .8, 1.1)
def bpaint(c):
    o = B.paint(c, steel(c, '#7b8089', .34, 90, 11, .25, 60), steel(c, '#9298a1', .28, 90, 12, .1, 50)); s = -c.sd(np.array(slot.exterior.coords)); o = shade(o, np.exp(-np.maximum(s, 0) / .35), .55)
    for y in (PIN, -PIN): o = shade(o, np.clip((7.0 - np.hypot(c.x, c.y - y)) * 2, 0, 1), .45)
    return o
P = [B.part('blade', blade, bpaint)]

# --- рукоять (ось в нуле, уходит в −X) ---
mid = spl([(0, 0), (-6, -.5), (-12, -.7), (-20, -.2), (-32, .9), (-46, 1.5), (-60, .9), (-74, -1.2), (-88, -4.9), (-101, -9.8), (-113, -15.7), (-122.5, -21.3)])
wt = lambda s: np.interp(s, [0, 6, 11, 17, 24, 33, 48, 90, 118, 130], [5.2, 4.0, 3.1, 3.6, 4.6, 5.3, 5.7, 5.8, 5.9, 6.1])
up, dn = ribbon(mid, wt)
def notch(L, x0, x1, n, dep):   # рифление под палец
    L = L.copy(); T = np.gradient(L, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; k = (L[:, 0] < x0) & (L[:, 0] > x1); a = np.where(k, np.clip(np.sin((L[:, 0] - x1) / (x0 - x1) * n * 2 * np.pi) * 3, 0, 1) * dep, 0); return L + np.c_[T[:, 1], -T[:, 0]] * a[:, None]
def hshape(jimp, extra=()):
    u = resample(up, .5); u = notch(u, -13, -25, 6, -.75) if jimp else u
    body = Polygon(np.vstack([u, dn[::-1]])).buffer(0); end = Polygon([(-140, -60), (-140, 20), (-117.0, 3), (-126.6, -20.5), (-121.4, -29), (-118, -60)]); s = unary_union([body, Polygon(circle(0, 0, 6.4))]).difference(end).buffer(-.35, join_style=1).buffer(.35, join_style=1)
    for x, y, r in extra: s = s.difference(Polygon(circle(x, y, r)))
    return s
at = lambda x: float(np.interp(x, mid[::-1, 0], mid[::-1, 1]))
H = [(-38, at(-38), 1.35), (-43.6, at(-43.6), 1.35), (-105.5, at(-105.5), 1.35), (-111, at(-111), 1.35)]
inl = lambda a, b, w: capsule(mid[(mid[:, 0] < a) & (mid[:, 0] > b)][::4], w)
BIG, SM = inl(-51.5, -98, 3.05), inl(-10.5, -27, 1.7)
Z0, Z1 = 2.35, 5.3
def hh(x, y, d): return Z1 - 1.1 * np.clip(1 - d / 1.1, 0, 1) ** 2 * .9 + .35 * np.clip(d / 5.5, 0, 1)
def hpaint(small):
    def f(c):
        o = coated(c, '#1e1f22', .62, .2, 21, .7, 40, mottle=.2)
        for s in [BIG] + ([SM] if small else []): i = c.sd(np.array(s.exterior.coords)); o = shade(o, np.exp(-np.maximum(-i, 0) / .5), .6)
        for x, y, r in H: d = np.hypot(c.x - x, c.y - y); o = shade(o, np.clip((r + .15 - d) * 4, 0, 1), .75); o['c'] = lerp(o['c'], col(c.shape, '#777b80'), (np.exp(-((d - r - .25) / .16) ** 2) * .5)[..., None])
        for x, y, r in ((0, 0, 3.1), (-117.2, at(-117.2) - 2.6, 1.5)): d = np.hypot(c.x - x, c.y - y); o = shade(o, np.exp(-np.maximum(d - r, 0) / .5), .5); l, k = screw(c, x, y, r); o = over(o, l, k)
        return o
    return f
def inlay(c):
    f = fbm(c.shape, 40, 31, 5); g = noise(c.shape, 1.4, 33); v = np.abs(fbm(c.shape, 46, 37, 4, 3, 20) - .5); vein = np.exp(-v / .012); cc = col(c.shape, '#6f6c65') * (1 + (f - .5) * .9 + (g - .5) * .14)[..., None]
    o = dict(c=lerp(cc, col(c.shape, '#3a3833'), (vein * .7)[..., None]), r=.62 + (g - .5) * .2, m=0.0, h=(g - .5) * .02 - vein * .05, ao=1.0); return shade(o, np.exp(-c.d / .45), .55)
bulge = lambda w, top: (lambda x, y, d: Z1 - .25 + top * np.sqrt(np.clip(1 - (1 - np.clip(d / w, 0, 1)) ** 2, 0, 1)))
back = lambda x, y, d: np.full_like(x, Z0)
for node, small, side in (('safe', False, -1), ('bite', True, 1)):
    sh = hshape(not small, H); n0 = len(P)
    for m in (1, -1):   # две боковины: передняя и её зеркало
        z = lambda f, m=m: (lambda x, y, d: m * f(x, y, d))
        fr, bk = (z(hh), z(back)) if m > 0 else (z(back), z(hh)); s0 = None if m > 0 else n0
        P.append(Part(node, 'Handle', sh, fr, hpaint(small), back=bk, rings=(.4, 1.1), res=7, step=1.0, share=s0, inset=.9, smooth=65))
    k0 = {}
    for name, s, w, t in [('big', BIG, 3.05, 1.35)] + ([('sm', SM, 1.7, .95)] if small else []):
        for m in (1, -1):
            f = bulge(w, t); g = lambda x, y, d: np.full_like(x, Z1 - .6); fr, bk = (f, g) if m > 0 else ((lambda x, y, d, g=g: -g(x, y, d)), (lambda x, y, d, f=f: -f(x, y, d)))
            P.append(Part(node, 'Inlay', s, fr, inlay, back=bk, rings=(.25, .8, 1.7), res=4, step=.7, smooth=60, share=k0.get(name), inset=.5)); k0.setdefault(name, len(P) - 1)
    # проставка между боковинами: клинок прячется с другой стороны
    L = dn if side < 0 else up; L = L[(L[:, 0] < -30) & (L[:, 0] > -119)]; T = np.gradient(L, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.c_[-T[:, 1], T[:, 0]] * -side
    P.append(Part(node, 'Handle', poly(np.vstack([L + N * .5, (L + N * 2.3)[::-1]])), lambda x, y, d: np.full_like(x, Z0 + .1), lambda c: coated(c, '#1d1f22', .6, .5, 41, .2, 5), res=6, step=2.5, inset=.4))
    e = np.array([-117.2, at(-117.2) - 2.6]); P.append(Part(node, 'Pin', poly(circle(*e, 2.2)), lambda x, y, d: np.full_like(x, Z0 + .1), lambda c: steel(c, '#8d9299', .4, 0, 43), res=2))
    P.append(Part(node, 'Pin', poly(circle(0, 0, 3.0)), lambda x, y, d: 5.75 + .35 * np.sqrt(np.clip(d / 3, 0, 1)), lambda c: over(steel(c, '#aeb3b9', .3, 0, 44, .3), *screw(c, 0, 0, 2.9)), rings=(.3, .8), res=1.2, inset=.4))
# защёлка на «кусачей» рукояти
lx, ly = -118.6, at(-118.6) - 4.2
P.append(Part('bite', 'Pin', poly([(lx, ly + .7), (lx - 10.5, ly - 1.2), (lx - 10.6, ly + .4), (lx - 12, ly + .15), (lx - 11.6, ly - 3.6), (lx - 10.2, ly - 3.4), (lx - 10.4, ly - 2.6), (lx + .3, ly - .7)]), lambda x, y, d: .35 + .4 * np.sqrt(np.clip(d / .7, 0, 1)), lambda c: steel(c, '#b4b9bf', .3, 0, 45), rings=(.3,), res=1, inset=.3, step=.4))

PPM = 7.5
