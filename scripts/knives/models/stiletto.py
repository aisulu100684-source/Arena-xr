# Стилет-автомат: узкий клинок, никелированные больстеры с усиками, накладки из тёмного дерева, кнопка и ползунок. Клинок — отдельный узел, ось в нуле.
from kit import *
tip = (128, 1.2)
spine = spl([tip, (112, 3.2), (92, 5.4), (72, 7.2), (52, 8.4), (30, 9.0), (10, 9.0, 1)])
edge = spl([tip, (112, -.9), (92, -2.2), (72, -2.9), (50, -3.1), (24.5, -3.2, 1), (24.2, -4.4, 1), (0, -4.4)])
bl = poly(np.vstack([spine, spl([(10, 9), (2, 7.5), (-5, 4.5), (-6, 0), (-4, -3.6), (0, -4.4)])[1:], edge[::-1][1:-1]]), [circle(17.6, -.4, 1.7)])
cut = edge[edge[:, 0] > 24.6]; grind = spl([(125, 1.2), (110, 2.0), (80, 2.6), (45, 2.9), (30, 2.7), (26, 1.6), (24.6, -3)]); nick = capsule([(38, 7.0), (52, 6.5)], .6); B = Blade(cut, grind, 1.75, [(spine[spine[:, 0] > 66], 2, .35)], .5, .95)
def bp(c): o = B.paint(c, steel(c, '#9ba1a8', .22, 90, 51, .3, 30), steel(c, '#b0b6bc', .2, 90, 52, .1, 30), .16); n = c.sd(np.array(nick.exterior.coords)); o['h'] = o['h'] - .5 * np.clip(n / .5 + 1, 0, 1); return shade(o, np.clip(n * 4 + .6, 0, 1), .7)
P = [B.part('blade', bl, bp, rings=(.35,), inset=.4)]
# --- рукоять ---
X0, X1 = 8.5, -148
topL = lambda a, b: [(x, 10.4 + .5 * math.sin((x + 20) / -130 * math.pi)) for x in np.linspace(a, b, 24)]
botL = lambda a, b: [(x, -9.6 - .5 * math.sin((x + 20) / -130 * math.pi)) for x in np.linspace(a, b, 24)]
bolA = poly(np.vstack([spl([(-22, 10.3), (-8, 9.2), (3, 9.0), (7.4, 7.4), (8.6, 3), (8.6, -4), (7.4, -7.4), (3, -8.6), (-8, -8.8), (-22, -9.4)])]))   # передний больстер
wood = poly(topL(-22.2, -127) + botL(-22.2, -127)[::-1])
bolB = poly(np.vstack([spl([(-127.2, 10.4), (-135, 10.8), (-142, 12.2), (-147.4, 14.2, 1), (-150.6, 6), (-151.2, 0), (-150.4, -6), (-147.4, -13.2, 1), (-142, -11.4), (-135, -10), (-127.2, -9.6)])]))   # «рыбий хвост»
rnd = lambda H, w, lo=.0: (lambda x, y, d: lo + (H - lo) * np.sqrt(np.clip(1 - (1 - np.clip(d / w, 0, 1)) ** 2, 0, 1)))
def cyl(H, y0, w, edge=.6): return lambda x, y, d: np.minimum(H * np.sqrt(np.clip(1 - (np.abs(y - y0) / w) ** 2.4, 0, 1)) + 1.9, 2.2 + 6 * np.sqrt(np.clip(d / 3, 0, 1)))
prof = cyl(5.0, .4, 12.0)
nickel = lambda sd: (lambda c: steel(c, '#a3a9ae', .24, 0, sd, .3, 60, .07))
def bA(c):
    o = nickel(61)(c); 
    for x, y, r, k in ((-6.5, 2.2, 2.2, 'none'), (-14.5, 2.2, 1.35, 'torx')): d = np.hypot(c.x - x, c.y - y); o = shade(o, np.exp(-np.maximum(d - r, 0) / .4) * (d > r * .7), .5); o = over(o, *screw(c, x, y, r, k, '#d3d7da'))
    return shade(o, np.clip(1 - np.abs(c.x + 20.8) / .35, 0, 1), .6)
def bB(c): o = nickel(63)(c); d = np.hypot(c.x + 139, c.y - 2.5); o = shade(o, np.exp(-np.maximum(d - 1.6, 0) / .4), .5); return over(o, *screw(c, -139, 2.5, 1.6, 'torx', '#d3d7da'))
def wd(c):   # корень ореха: свили, тёмные прожилки, лак
    s = c.shape; w1 = fbm(s, 46, 71, 4, 3.2); w2 = fbm(s, 22, 72, 4, 2); g = np.sin((c.y * 2.1 + w1 * 30 + w2 * 7) * 1.5) * .5 + .5; f = noise(s, 1.2, 73, 22); k = np.clip(g * .55 + w2 * .55 - .1, 0, 1)
    cc = lerp(col(s, '#1c100b'), col(s, '#4a2a19'), k[..., None]); hot = np.clip(fbm(s, 60, 75, 3, 1.6) * 2.6 - 1.45, 0, 1); cc = lerp(cc, col(s, '#7c4526'), (hot * .55)[..., None]) * (1 + (f - .5) * .35)[..., None]
    o = dict(c=cc, r=np.clip(.30 + (f - .5) * .18 + (1 - k) * .1, .1, 1), m=0.0, h=(f - .5) * .012, ao=1.0); o = shade(o, np.exp(-c.d / .5), .55)
    sl = c.sd(np.array(capsule([(-103, 2.6), (-88, 2.6)], .7).exterior.coords)); o = shade(o, np.clip(sl * 4 + 1, 0, 1), .85); o['h'] = o['h'] - np.clip(sl * 2 + 1, 0, 1) * .5
    for x, y, r in ((-29, 2.2, 1.3), (-117, 2.2, 1.3)): d = np.hypot(c.x - x, c.y - y); o = shade(o, np.exp(-np.maximum(d - r, 0) / .4), .5); o = over(o, *screw(c, x, y, r, 'none', '#b9bdc1'))
    for x, y, r in ((-53, 2.2, 4.2), (-106, 2.6, 2.8)): d = np.hypot(c.x - x, c.y - y); o = shade(o, np.exp(-np.maximum(d - r, 0) / .8), .65)
    return o
IN = lambda x, y, d: np.full_like(x, 1.95)
def pair(node, mat, sh, f, pt, **k):
    n = len(P); P.append(Part(node, mat, sh, f, pt, back=IN, **k)); P.append(Part(node, mat, sh, lambda x, y, d: -IN(x, y, d), pt, back=lambda x, y, d: -f(x, y, d), share=n, **k))
pair('body', 'Metal', bolA, lambda x, y, d: prof(x, y, d) + .5, bA, rings=(.4, 1.1, 2.2), res=3.5, step=1, inset=.6, smooth=60)
pair('body', 'Handle', wood, prof, wd, rings=(.5, 1.6, 3.2), res=5, step=1.6, inset=.8, smooth=60)
pair('body', 'Metal', bolB, lambda x, y, d: prof(x, y, d) + .5, bB, rings=(.4, 1.1, 2.2), res=3.5, step=1, inset=.6, smooth=60)
# проставка по спинке, усики, кнопка, ползунок
P.append(Part('body', 'Metal', poly(topL(-10, -146) + [(x, y - 3) for x, y in topL(-10, -146)][::-1]), lambda x, y, d: np.full_like(x, 2.0), nickel(65), res=8, step=4, inset=1))
# лицевая сторона (кнопка) смотрит на −Z: этим боком нож виден в руке
horn = lambda s: poly(np.vstack([spl([(-13, s * 6), (-12.4, s * 10), (-9.5, s * 13.6), (-4.4, s * 15.4), (-1.6, s * 14.6, 1), (-3.4, s * 12.2), (-3.6, s * 9.4), (-2.6, s * 6)])]))
for s in (1, -1): P.append(Part('body', 'Metal', horn(s), rnd(4.4, 3.2, 1.6), nickel(66), rings=(.3, .9, 1.8), res=2, step=.7, inset=.4))
knob = lambda x, y, r, z0, h, sd: [P.append(Part('body', 'Metal', poly(circle(x, y, r)), (lambda x_, y_, d: np.full_like(x_, 2.5 - z0)), nickel(sd), back=lambda x_, y_, d: -(z0 + h * np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1))), rings=(.2, .6, 1.4), res=1.4, step=.9, inset=.3))]
knob(-53, 2.2, 3.9, 6.8, 1.9, 67); knob(-106, 2.6, 2.5, 6.8, 1.7, 68)
