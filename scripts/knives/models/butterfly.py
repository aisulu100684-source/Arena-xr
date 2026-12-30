# Нож-бабочка: клинок-«ятаган» с пиком на обухе, прорезью и когтем; изогнутые рукояти со вставками. Начало координат — середина между осями.
from kit import *
PIN = 6.0    # оси рукоятей: (0, ±PIN)
tip = (113, 8)
def big(P):   # клинок крупнее рисунка: длиннее и выше к середине, у осей — без изменений
    P = np.array(P, float); x, y = P[:, 0].copy(), P[:, 1].copy(); P[:, 0] = x + np.maximum(0, x - 24) * .09; P[:, 1] = y * (1 + .2 * sstep(18, 58, x)); return P
spine = big(spl([tip, (100, 5.7), (88, 5.2), (80, 6.0), (73, 8.6), (64.5, 13.2, 1), (55, 10.7), (45, 9.1), (34, 8.6), (24, 9.6), (14.5, 11.8, 1), (11, 9.6), (8.2, 9.4, 1)]))
edge = big(spl([tip, (109.5, 4.2), (103, -.4), (93, -5.6), (83.5, -8.3), (73.5, -9.1), (63.5, -8.5), (53, -7.4), (43.5, -6.3), (34, -5.4), (24.5, -4.7, 1), (23.4, -6.9), (19.4, -7.1, 1), (18.2, -5.4), (16.6, -5.6, 1), (15.6, -6.9), (14.2, -6.7, 1), (13, -5.2), (11.4, -5.4, 1), (10.4, -6.6), (8.6, -6.4, 1)]))
tangT = np.vstack([arc(0, PIN, 4.7, .55, math.pi * .93), spl([(-5.2, 4.2), (-6.4, 3.0), (-12, 2.6), (-13.2, 1.2), (-13.2, -1.6), (-12.2, -2.9), (-6.6, -3.0), (-5.0, -4.4)])])
spur = spl([(-4.6, -7.2), (-3.0, -11), (-3.2, -14.5), (-5.4, -18.6), (-8.4, -21.6, 1), (-6.6, -23), (-2.6, -21), (.6, -16.8), (2.6, -12), (3.6, -9.2)])
outline = np.vstack([spine, tangT, spur, edge[::-1][:-1]])
slot = capsule(big([(29, 5.5), (48, 5.7), (67, 6.1)]), .8)
blade = poly(outline, [np.array(slot.exterior.coords)[:-1], circle(0, PIN, 1.55), circle(0, -PIN, 1.55), circle(-9.6, -.2, 1.5)])
cut = edge[edge[:, 0] > 24.4]                                        # режущая кромка
grind = big(spl([(110, 6.6), (104, 4.6), (92, 3.2), (70, 2.6), (45, 2.6), (31, 2.7), (27, 1.8), (25, -.6), (24.4, -4.6)]))   # линия спусков и пятка
pk = spine[np.argmax(np.where(spine[:, 0] > 40, spine[:, 1], -99)), 0]   # пик на обухе
B = Blade(cut, grind, 1.75, [(spine[spine[:, 0] > pk - .2], 3.0, .5), (spine[(spine[:, 0] < pk + .2) & (spine[:, 0] > 14.4)], 1.25, .95), (np.vstack([np.array(slot.exterior.coords)]), .75, 1.1)], .9, 1.1, crown=.34)
def bpaint(c):
    o = B.paint(c, steel(c, '#83888f', .3, 90, 11, .25, 60), steel(c, '#a2a8b0', .24, 90, 12, .1, 50)); s = -c.sd(np.array(slot.exterior.coords)); o = shade(o, np.exp(-np.maximum(s, 0) / .35), .55)
    for y in (PIN, -PIN): o = shade(o, np.clip((7.0 - np.hypot(c.x, c.y - y)) * 2, 0, 1), .45)
    return o
P = [B.part('blade', blade, bpaint, res=2.4, step=.6)]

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
H = [(-33.6, at(-33.6), 1.65), (-39.2, at(-39.2), 1.9), (-45, at(-45), 1.65), (-105.2, at(-105.2), 1.8), (-111, at(-111), 1.5)]
inl = lambda a, b, w: capsule(mid[(mid[:, 0] < a) & (mid[:, 0] > b)][::4], w)
BIG, SM = inl(-52, -97.5, 2.9), inl(-14, -26.5, 1.45)
Z0, Z1 = 2.35, 5.3
CH = 1.15    # ширина фаски по краю рукояти
def hh(x, y, d): return Z1 - .95 * np.clip(1 - d / CH, 0, 1) + .22 * np.clip((d - CH) / 4.5, 0, 1)
E1 = np.array([(-10.8, -9), (-9.0, 0), (-10.8, 9)]); T0 = np.array([-113.6, at(-113.6)]); TD = np.array([.42, 1.0]) / np.hypot(.42, 1.0); E2 = np.array([T0 - TD * 9, T0 + TD * 9])
def hpaint(small):
    def f(c):
        o = coated(c, '#1e1f22', .62, .2, 21, .7, 40, mottle=.2)
        met = steel(c, '#8b9097', .3, 90, 23, .5, 60); met['h'] = met['h'] * 1.0
        # накладки у оси и на торце — голый металл, отделены канавкой; вокруг вставок — тонкая металлическая рамка
        sx = np.interp(c.y, E1[:, 1], E1[:, 0]); k1 = np.clip((c.x - sx) * c.ppm + .5, 0, 1); side = (c.x - T0[0]) * TD[1] - (c.y - T0[1]) * TD[0]; k2 = np.clip(-side * c.ppm + .5, 0, 1); o = over(o, met, np.maximum(k1, k2))
        g = np.maximum(np.exp(-((c.x - sx) / .22) ** 2), np.exp(-(side / .22) ** 2)); o = shade(o, g, .72); o['h'] = o['h'] - g * .25
        g = np.maximum(np.exp(-((c.x - sx - .9) / .1) ** 2), np.exp(-((side + .9) / .1) ** 2)); o = shade(o, g, .5); o['h'] = o['h'] - g * .1
        for s in [BIG] + ([SM] if small else []):
            i = -c.sd(np.array(s.exterior.coords)); k = np.clip((.62 - np.abs(i - .5)) * c.ppm * .8, 0, 1) * (i > -.2); o = over(o, met, k); o = shade(o, np.exp(-np.maximum(i, 0) / .16) + np.exp(-((i - 1.2) / .16) ** 2), .55)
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
        P.append(Part(node, 'Handle', sh, fr, hpaint(small), back=bk, rings=(CH,), res=4, step=.8, share=s0, inset=.9, smooth=40, region=(lambda x, y, g=sh: (distance(g.boundary, shp_points(x, y)) < CH * .98).astype(int))))
    k0 = {}
    for name, s, w, t in [('big', BIG, 2.9, 1.25)] + ([('sm', SM, 1.45, .85)] if small else []):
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
