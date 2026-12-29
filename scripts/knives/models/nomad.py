# «Номад»: складной нож — широкий серый клинок с выступом-упором, рукоять с выемками под пальцы и чёрной накладкой. Клинок — узел blade, ось в нуле.
from kit import *
S = 2.3; C0 = (54.3, 8.8); px = lambda *L: [((C0[0] - p[0]) * S, (C0[1] - p[1]) * S, *p[2:]) for p in L]; pt = lambda x, y: px((x, y))[0]
sp = spl(px((0, 10), (5, 8.4), (12, 6.7), (21, 4.8), (30, 3.4), (37, 2.8), (42, 1.6), (45, .5, 1)))
tt = np.array(px((45.8, .7), (46.4, 1.5), (47.2, 1.0), (47.8, 1.8), (48.6, 1.3), (49.2, 2.1), (50, 1.6), (50.6, 2.3), (51.4, 1.9), (53, 2.4), (57, 4), (58.6, 8), (57.4, 11.5), (55.4, 14)))
edge = spl(px((0, 10), (5, 12.2), (10, 14.2), (15, 15.5), (20, 15.95), (27, 15.6), (35, 14.8), (42, 14.2), (47.4, 14.1, 1)))
spur = spl(px((47.4, 14.1), (48.6, 14.8), (49.8, 16.8), (50.6, 18.9), (51.8, 19.9), (52.9, 18.8), (53.6, 16.6), (55.4, 14)))
bl = poly(np.vstack([sp, tt, spur[::-1][1:], edge[::-1][1:-1]]))
grind = spl(px((.6, 10), (6, 10.1), (14, 9.9), (28, 9.0), (43, 8.2), (45, 8.8), (46.4, 11), (47.4, 14.1)))
B = Blade(edge, grind, lambda x: 1.95 * lerp(.5, 1, np.clip((124 - x) / 40, 0, 1)), [(sp[sp[:, 0] > pt(33, 0)[0]], 4.2, .5)], .7, 1.05)
def bp(c):
    o = B.paint(c, coated(c, '#5a5c60', .38, .85, 151, .5, 40, mottle=.12), coated(c, '#6c6f73', .33, .9, 153, .5, 40, mottle=.12), .25, '#c9cdd1'); k = np.clip((4.2 - c.dl(sp)) * 8, 0, 1) * (c.x > pt(33, 0)[0]); st = steel(c, '#9da2a8', .26, 90, 155); o = over(o, st, k * .8)
    x, y = pt(44.6, 3.9); d = np.hypot(c.x - x, c.y - y); o = shade(o, np.exp(-np.maximum(d - 2.6, 0) / .6), .6); return over(o, *screw(c, x, y, 2.6, 'torx', '#2f3134'))
P = [B.part('blade', bl, bp)]
x, y = pt(44.6, 3.9); P.append(Part('blade', 'Metal', poly(circle(x, y, 2.2)), lambda x_, y_, d: 3.6 + .7 * np.sqrt(np.clip(d / 1.0, 0, 1)), lambda c: over(coated(c, '#232427', .4, .8, 156), *screw(c, x, y, 1.5, 'torx', '#3a3c40')), rings=(.3, .9), res=1.4, inset=.3))
# --- рукоять ---
top = spl(px((52.6, .8), (60, 1.1), (66, 1.5), (73.4, 1.1), (74.2, .6), (80, .3), (87, 1.2), (93, 3.2), (97.2, 5.3), (99.2, 6.4), (99.7, 7.6), (98.6, 9.6), (97.8, 11.5), (97.3, 13.8), (96.1, 14.9, 1)))
bot = spl(px((53.4, 17), (55.5, 14.1), (58, 12.3), (61, 11.5), (65, 11.3), (67.2, 12.4), (69.2, 14.0, 1), (71, 12.9), (73.5, 11.7), (77, 11.2), (80, 12), (82.6, 13.35, 1), (85, 12.5), (88, 12), (91, 12.4), (94, 13.9), (96.1, 14.9)))
left = spl(px((53.4, 17), (52.3, 16.2), (51.8, 13), (50.7, 10), (49, 8.0), (48.3, 6.3, 1), (50, 5.1), (51.7, 3), (52.6, .8)))
H = [pt(58.6, 6.1), pt(61.3, 6.9), pt(64, 7.7), pt(66.8, 8.4)]
hs = poly(np.vstack([top, bot[::-1][1:-1], left[:-1]]), [circle(*pt(98.35, 7.5), 1.15)])
gA = spl(px((55.4, 2.2), (62, 5.0), (72, 6.7), (80, 7.6), (86, 10), (89.6, 12.6))); gB = spl(px((53.4, 2.6), (60, 5.6), (70, 7.9), (78, 10.2), (83.2, 13.6)))
Z0 = 2.15; rn0 = lambda x, y, d: 6.6 * np.sqrt(np.clip(1 - (1 - np.clip(d / 6.5, 0, 1)) ** 2.3, .16, 1)) + .3
rnd = lambda x, y, d: rn0(x, y, distance(hs.exterior, shp_points(x, y))) - .35 * np.clip(1 - d / .5, 0, 1)
front = Polygon(px((40, -2), (56, -2), (57.5, 3), (60, 8), (59.4, 13), (56, 19), (40, 19)))
def hp(c):
    a = coated(c, '#54565a', .46, .6, 161, .6, 50, mottle=.18); b = coated(c, '#36383b', .42, .6, 163, .6, 40); k = c.sd(np.array(front.exterior.coords)[:-1]); o = over(a, b, np.clip(k / 1.2 + .5, 0, 1))
    for g in (gA, gB): d = c.dl(g); m = np.clip((.55 - d) * 4 + .5, 0, 1); o = shade(o, m, .72); o['h'] = o['h'] - m * .5; o['c'] = o['c'] * (1 + .35 * np.exp(-((d - .85) / .2) ** 2))[..., None]
    x, y = pt(*C0); d = np.hypot(c.x - x, c.y - y); o = shade(o, np.exp(-np.maximum(d - 5.0, 0) / .7), .6); o = over(o, coated(c, '#2a2c2f', .34, .85, 165, .4, 10), np.clip((5.0 - d) * 8, 0, 1))
    for r in (4.0, 2.2): o = shade(o, np.exp(-((d - r) / .3) ** 2), .75)
    a4 = np.abs(np.sin(2 * np.arctan2(c.y - y, c.x - x) + .8)); o = shade(o, ((a4 < .16) & (d > 2.4) & (d < 4.6)) * 1., .7); o = over(o, *screw(c, x, y, 1.7, 'torx', '#595c60'))
    for q in H: d = np.hypot(c.x - q[0], c.y - q[1]); o = shade(o, np.clip((1.5 - d) * 6 + .5, 0, 1), .85); o['h'] = o['h'] - np.clip((1.5 - d) * 2 + .5, 0, 1) * .6; o['c'] = o['c'] * (1 + .7 * np.exp(-((d - 1.75) / .18) ** 2))[..., None]
    x, y = pt(69.3, 11.2); d = np.hypot(c.x - x, c.y - y); o = shade(o, np.exp(-np.maximum(d - 1.5, 0) / .4), .5); return over(o, *screw(c, x, y, 1.5, 'torx', '#3a3c40'))
ins = poly(np.vstack([spl(px((74.4, 1.3, 1), (80, 1.0), (87, 1.9), (93, 3.9), (97.0, 6.0), (97.3, 9), (96.9, 12), (95.8, 13.8, 1), (93.4, 12.4), (90.6, 11.4), (86.4, 8.8), (81.2, 6.7), (75.4, 5.6, 1), (74.7, 3.6), (74.4, 1.3)))[:-1]]))
def ip(c):
    g = noise(c.shape, 1.6, 171); f = fbm(c.shape, 20, 172); o = dict(c=col(c.shape, '#1b1c1e') * (1 + (g - .5) * .5 + (f - .5) * .3)[..., None], r=.74 + (g - .5) * .2, m=0., h=(g - .5) * .1, ao=1.); o = shade(o, np.exp(-c.d / .5), .5)
    for q in (pt(76.3, 3.1), pt(95.4, 9.3)): d = np.hypot(c.x - q[0], c.y - q[1]); o = shade(o, np.exp(-np.maximum(d - 1.4, 0) / .4), .5); o = over(o, *screw(c, *q, 1.4, 'torx', '#4a4c50'))
    return o
IN = lambda v: (lambda x, y, d: np.full_like(x, v)); fi = lambda x, y, d: rn0(x, y, distance(hs.exterior, shp_points(x, y))) + .9 * np.sqrt(np.clip(d / 1.0, 0, 1))
for m, sh, f, pp, z in (('Handle', hs, rnd, hp, Z0), ('Inlay', ins, fi, ip, 3.0)):
    n = len(P); k = dict(rings=(.5, 1.6, 3.4), res=5, step=1.1, inset=.8, smooth=60); P.append(Part('body', m, sh, f, pp, back=IN(z), **k)); P.append(Part('body', m, sh, IN(-z), pp, back=lambda x, y, d, f=f: -f(x, y, d), share=n, **k))
bk = top[top[:, 0] < -4]; bk = bk[bk[:, 0] > pt(97, 0)[0]]; P.append(Part('body', 'Metal', poly(np.vstack([bk - [0, .9], (bk - [0, 3.6])[::-1]])), IN(Z0 + .1), lambda c: coated(c, '#1d1e20', .5, .6, 181), res=8, step=3, inset=.8))
