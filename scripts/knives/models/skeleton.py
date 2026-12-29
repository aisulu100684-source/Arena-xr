# «Скелет»: обоюдоострый клинок, кольцо под палец, рукоять в чёрной ленте
from kit import *
S = 2.32; px = lambda *L: [((56.8 - p[0]) * S, (8.55 - p[1]) * S, *p[2:]) for p in L]
up = spl(px((0, 8.4), (5, 6.9), (10, 5.5), (15, 4.4), (20, 3.7), (27, 3.0), (36, 2.75), (50.2, 2.7, 1), (51.5, 1.9), (53.4, 1.6), (56, 0, 1), (59.5, 2.4), (62.5, 3.7), (67, 4.3), (72, 4.1), (78, 3.4), (83, 3.2), (88, 3.6), (93, 4.7), (97, 6.2), (99.1, 7.7), (99.8, 9.0)))
dn = spl(px((0, 8.4), (5, 10.1), (10, 11.6), (15, 12.8), (20, 13.6), (27, 14.3), (36, 14.75), (50.2, 15.0, 1), (51.5, 15.8), (53.4, 16.0), (56.4, 17.9, 1), (60, 15.2), (63.5, 13.9), (68, 13.4), (73, 13.8), (78, 14.7), (84, 15.1), (89, 14.8), (94, 13.6), (97.4, 11.9), (99.2, 10.4), (99.8, 9.0)))
cir = lambda x, y, r: circle(*px((x, y))[0], r * S)
body = poly(np.vstack([up, dn[::-1][1:-1]]), [cir(57.6, 8.8, 5.0), cir(36.6, 8.4, .78), cir(40.1, 8.4, .86), cir(44.0, 8.4, .98), cir(47.9, 8.45, 1.22), cir(96, 9.0, 1.35)])
cu, cd = up[up[:, 0] > (56.8 - 50) * S], dn[dn[:, 0] > (56.8 - 50) * S]
gu = spl(px((.5, 8.4), (17, 8.2), (22, 7.6), (32, 6.8), (43, 6.1), (47, 5.4), (49.3, 4.1), (50.3, 2.6))); gd = spl(px((.5, 8.42), (17, 8.6), (22, 9.3), (32, 10.2), (43, 11.0), (47, 11.9), (49.3, 13.4), (50.3, 15.1)))
TH = lambda x: 2.1 * lerp(.3, 1, np.clip((131 - x) / 46, 0, 1)); BB = [Blade(cu, gu, TH, bevel=.7), Blade(cd, gd, TH, bevel=.7)]
two = lambda k, f: (lambda x, y, *d: f(getattr(BB[0], k)(x, y, *d), getattr(BB[1], k)(x, y, *d)))
def bp(c):
    o = steel(c, '#a4a9af', .32, 0, 81, .3, 50)
    for n, b in enumerate(BB): o = b.paint(c, o, steel(c, '#8b9198', .26, 78 - 20 * n, 82 + n, .1, 40), .3)
    o['c'] = lerp(o['c'], col(c.shape, '#d9dcdf'), (np.exp(-c.d / .3) * .5 * (c.x < 16))[..., None]); return o
P = [Part('body', 'Blade', body, two('h', np.minimum), bp, creases=BB[0].creases() + BB[1].creases(), rings=(.45,), res=5, step=.8, q=two('q', np.minimum), region=two('region', lambda a, b: a + 5 * b), smooth=60, inset=.5)]
# --- обмотка: витки ленты с разным наклоном и складками ---
r = np.random.default_rng(5); xs = np.arange(63.4, 92.6, 3.35); L = []
UP = lambda X: np.interp(X, up[::-1, 0], up[::-1, 1]); DN = lambda X: np.interp(X, dn[::-1, 0], dn[::-1, 1])
def wrap(i, x):
    a = (56.8 - x) * S; w = 4.55 * S / 2; t = r.uniform(-1.6, 1.6) + (2.2 if i % 2 else -1.8); k = [a - w + t, a + w + t, a + w - t, a - w - t]
    top = [(k[1], UP(k[1]) + 1.2 + r.uniform(0, .4)), (k[0], UP(k[0]) + 1.2 + r.uniform(0, .4))]; bot = [(k[3], DN(k[3]) - 1.2 - r.uniform(0, .4)), (k[2], DN(k[2]) - 1.2 - r.uniform(0, .4))]
    return poly(np.vstack([resample(top + bot + top[:1], 1.0)[:-1]])).buffer(-.5).buffer(.5, quad_segs=3)
def tape(sd, a):
    def f(c):
        s = c.shape; ang = a; u = c.x * math.cos(ang) + c.y * math.sin(ang); wv = .5 + .5 * np.sin(u * 9) * np.sin((c.y * math.cos(ang) - c.x * math.sin(ang)) * 9); n = fbm(s, 14, sd, 4); fo = fbm(s, 30, sd + 3, 3, 5, 90 + math.degrees(a)); g = noise(s, 1.3, sd + 5)
        v = (.68 + n * .3 + (fo - .5) * .7) * (1 + (wv - .5) * .22 + (g - .5) * .2); o = dict(c=col(s, '#58595c') * v[..., None], r=.82 + (n - .5) * .2, m=0.0, h=(wv - .5) * .05 + fo * .8 + (g - .5) * .03, ao=1.0); return shade(o, np.exp(-c.d / .9), .6)
    return f
for i, x in enumerate(xs):
    lift = .25 * (i % 3) + r.uniform(0, .25); yc = lambda X: (UP(X) + DN(X)) / 2; hw = lambda X: (UP(X) - DN(X)) / 2 + 1.7
    f = lambda x_, y_, d, l=lift: 1.6 + (3.3 + l) * np.sqrt(np.clip(1 - (np.abs(y_ - yc(x_)) / hw(x_)) ** 2.6, .02, 1)) - .55 * np.clip(1 - d / .8, 0, 1) ** 2
    P.append(Part('body', 'Cord', wrap(i, x), f, tape(200 + i * 7, r.uniform(-.12, .12)), rings=(.35, .9), res=3, step=1.4, inset=.6))
