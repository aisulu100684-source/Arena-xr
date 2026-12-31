"""Рисунки для клинка ножа-бабочки: python scripts/skins/butterfly.py [папка]
Картинка лежит в плоскости клинка (10 точек на мм, рамка BOX совпадает с FINISH_BOX в skins.js).
RGB — краска, альфа — блеск (1 — полированный металл, 0.4 — матово).
butterfly_tpl.png — клинок сбоку: R — место на спуске (0 — под кромкой, 1/3 — кромка, 2/3 — линия спусков)."""
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import binary_erosion, gaussian_filter, map_coordinates, zoom, distance_transform_edt as edt

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../../public/assets/skins')
W, H = 1380, 420
tpl = np.asarray(Image.open(os.path.join(HERE, 'butterfly_tpl.png')).convert('RGB')).astype(float) / 255
inside = tpl.max(2) > .05
# за контуром клинка место на спуске продолжаем ближайшим значением — на боках и краях нет чёрной каймы
ix = edt(~binary_erosion(inside, iterations=3), return_distances=False, return_indices=True)
Q = (tpl[..., 0] * 3 - 1)[ix[0], ix[1]]
Y, X = np.mgrid[0:H, 0:W].astype(float)

def noise(seed, cell, stretch=1.0):
    """Плавный шум 0…1, cell — размер пятна в точках, stretch — вытянутость вдоль клинка."""
    r = np.random.default_rng(seed); cx, cy = cell * stretch, cell
    g = r.random((int(H / cy) + 6, int(W / cx) + 6))
    return np.clip(map_coordinates(g, [Y / cy + 2, X / cx + 2], order=3), 0, 1)
def fbm(seed, cell, stretch=1.0, n=5, gain=.5):
    s = a = 0; k = 1.0
    for i in range(n): s = s + k * noise(seed * 31 + i, max(cell / 2 ** i, 1.5), stretch); a += k; k *= gain
    return s / a
def warp(img, dx, dy): return map_coordinates(img, [np.clip(Y + dy, 0, H - 1), np.clip(X + dx, 0, W - 1)], order=1, mode='reflect')
def norm(a, lo=2, hi=98): l, h = np.percentile(a[inside], [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
def ramp(t, stops):
    """Плавная шкала цветов; смешивание в линейном свете — середины не грязные."""
    p = [s[0] for s in stops]; c = np.array([rgb(s[1]) ** 2.2 for s in stops])
    return np.stack([np.interp(t, p, c[:, i]) for i in range(3)], -1) ** (1 / 2.2)
def mix(a, b, t): t = np.asarray(t)[..., None]; return a * (1 - t) + b * t

def smoke(seed, cell=150):
    """Клубы дыма: шум, дважды увлечённый самим собой."""
    a, b = fbm(seed, cell, 1.5) - .5, fbm(seed + 1, cell, 1.5) - .5
    f = fbm(seed + 2, cell * .8, 1.4, 6, .55); f = warp(f, a * 420, b * 300)
    c, d = fbm(seed + 3, cell * .5) - .5, fbm(seed + 4, cell * .5) - .5
    return norm(warp(f, c * 190, d * 190)), norm(warp(fbm(seed + 5, cell * .45, 1.3, 6, .6), a * 300, b * 300))

def gem(seed, stops, glow, gloss=.95):
    f, g = smoke(seed); t = np.clip(f * .82 + g * .30 - .06, 0, 1); c = ramp(t, stops)
    wisp = smooth(.0, .05, abs(g - f * .55 - .28)); c = mix(c, c * .72, 1 - wisp)                 # тонкие тёмные прожилки по краям клубов
    c = mix(c, rgb(glow), smooth(.80, 1.0, t) * .55)
    return c, np.full((H, W), gloss) - .12 * (1 - t)

def ruby(): return gem(11, [(0, '#16010a'), (.28, '#4d0214'), (.55, '#b00520'), (.8, '#f01a30'), (1, '#ff4a48')], '#ff8a6a')
def sapphire(): return gem(27, [(0, '#03031f'), (.28, '#0a1270'), (.55, '#1433d8'), (.8, '#2a6cff'), (1, '#4fb4ff')], '#a6ecff')
def emerald(): return gem(43, [(0, '#00150f'), (.28, '#024a35'), (.55, '#049a62'), (.8, '#1fdc8b'), (1, '#6dffbd')], '#d8ffb0')

def matter():
    c, a = gem(58, [(0, '#050409'), (.35, '#120d28'), (.6, '#2b1450'), (.82, '#5a2378'), (1, '#1f6f92')], '#5fc3d6', .92)
    r = np.random.default_rng(5); st = np.zeros((H, W))
    for _ in range(420):                                                                           # звёздная пыль — гуще там, где туманность светлее
        x, y = r.integers(4, W - 4), r.integers(4, H - 4)
        if r.random() < .25 + c[y, x].max(): st[y, x] = r.random() ** 3
    st = gaussian_filter(st, .9) * 5.0 + gaussian_filter(st, 2.6) * 7.0
    return np.clip(c + st[..., None] * np.array([.86, .9, 1.0]), 0, 1), a

def sunset():
    t = (X - 90) / 1210 + (Y - 210) / 420 * .10 + (fbm(71, 260, 1.6, 3) - .5) * .16
    c = ramp(t, [(0, '#ffc02e'), (.22, '#ff9a22'), (.42, '#ff5136'), (.60, '#ec1f78'), (.78, '#8f22c9'), (1, '#2f3df0')])
    return c * (.96 + .08 * noise(72, 9, 26))[..., None], np.full((H, W), .95)

def gamma():
    """Холодный перелив: синий у рукояти, бирюза, зелёный, розовая заря и сиреневый к острию; границы — косые мазки кистью."""
    bx, by = (fbm(145, 220, 1, 2) - .5) * 90, (fbm(146, 220, 1, 2) - .5) * 90; u, v = (X + bx) * .80 + (Y + by) * .60, -(X + bx) * .60 + (Y + by) * .80                                                   # вдоль и поперёк мазка (вниз к острию)
    def strokes(seed, w, l):
        g = np.random.default_rng(seed).random((int(1700 / w) + 8, int(1700 / l) + 8)); return np.clip(map_coordinates(g, [(v + 900) / w + 3, u / l + 3], order=3), 0, 1)
    s1, s2, s3 = strokes(141, 15, 190), strokes(142, 6, 110), strokes(143, 2.6, 60); cloud = fbm(144, 150, 1, 4)
    br = (s1 - .5) * .6 + (s2 - .5) * .4; x = X + br * 62 + (cloud - .5) * 120 - (Y - 190) * .10
    c = ramp(x, [(150, '#2f68ff'), (285, '#3a86ff'), (365, '#1fb0ff'), (415, '#12e4f2'), (468, '#06f59a'), (505, '#00f56a'), (565, '#08f570'), (610, '#3cf8c0'), (655, '#96c4ff'), (715, '#e58ce8'), (860, '#c888ff'), (930, '#8e80ff'), (1130, '#7480ff'), (1340, '#6a9aff')])
    band = smooth(620, 700, x) * (1 - smooth(850, 925, x))                                         # розовая полоса: лососёвые мазки поверх сиреневых
    c = mix(c, rgb('#ff8f7c'), band * smooth(.40, .85, s1 * .50 + s2 * .25 + cloud * .38) * .85); c = mix(c, rgb('#9db8ff'), band * smooth(.50, .80, 1 - s1 * .5 - s3 * .3) * .40)
    c = mix(c, rgb('#8af7ff'), smooth(280, 360, X) * (1 - smooth(400, 470, X)) * smooth(.55, .85, s1 * .5 + s2 * .5) * .45)
    hook = smooth(238, 262, Y) * (1 - smooth(186, 200, X)); c = mix(c, ramp(Y, [(240, '#3f86ff'), (300, '#35b4ff'), (350, '#3ee0ff'), (405, '#5ab4ff')]), hook)
    choil = smooth(222, 240, Y) * smooth(225, 240, X) * (1 - smooth(345, 380, X)); c = mix(c, rgb('#8a78ff'), choil * .85)
    c = c * (.965 + .045 * s3 + .03 * s2)[..., None]
    slot = (X > 425) & (X < 880) & (Y > 85) & (Y < 135) & ~binary_erosion(inside, iterations=1); c[slot] = rgb('#1420b8')   # стенки прорези — тёмно-синие
    return np.clip(c, 0, 1), .96 - .10 * s3

def liquid():
    """Лава и лёд: три цвета перетекают друг в друга крупными языками, внутри каждого — свой дым."""
    f, g = smoke(83, 170); p, q = fbm(81, 210, 1.3, 4, .5) - .5, fbm(82, 210, 1.3, 4, .5) - .5
    t = (X - 60) / 1300 + p * 1.05 + (Y - 200) / 420 * .22 * np.sin(X / 170) + (f - .5) * .16
    hot = ramp(f, [(0, '#230208'), (.35, '#8d0713'), (.7, '#ec1c1f'), (1, '#ff5a3a')]); gold = ramp(f, [(0, '#4a1602'), (.35, '#c25606'), (.7, '#ffb014'), (1, '#ffe46a')]); ice = ramp(f, [(0, '#040628'), (.35, '#0d23a8'), (.7, '#2563ff'), (1, '#7cc8ff')])
    c = mix(gold, hot, smooth(.17, .33, t)); c = mix(c, ice, smooth(.47, .60, t)); c = mix(c, hot, smooth(.80, .92, t))
    edge = np.exp(-((t - .535) / .045) ** 2) + np.exp(-((t - .86) / .04) ** 2); c = mix(c, c * .45, edge * .8)      # на стыке огня и льда — тёмная копоть
    return c, .95 - .12 * (1 - f)

def tiger():
    c = ramp(norm(fbm(91, 200, 2.2, 5)), [(0, '#d8830c'), (.5, '#ffb01e'), (1, '#ffd45a')]) * (.94 + .12 * noise(92, 7, 30))[..., None]
    wob = (fbm(93, 170, 1.3, 2, .35) - .5) * 250; u = X * .92 + (Y - 210) * .95 + wob; P = 74.0
    k = np.floor(u / P); ph = u / P - k; r = np.random.default_rng(9); w = r.random(64)[(k.astype(int) + 8) % 64]; o = r.random(64)[(k.astype(int) + 9) % 64]
    across = np.clip((Y - 40) / 330, 0, 1); flip = (k.astype(int) % 2) == 0                       # полоса сужается: чётные — к кромке, нечётные — к обуху
    taper = np.where(flip, 1.15 - across * (1.0 + .5 * w), .1 + across * (.85 + .5 * w))
    half = np.clip(taper, 0, 1) * (.17 + .13 * w); d = abs(ph - .5 - (o - .5) * .18) - half
    m = 1 - smooth(-.012, .012, d); rim = np.exp(-(d / .035) ** 2) * (half > .02)
    c = mix(c, rgb('#ffe9a0'), rim * .35 * (d > 0)); c = mix(c, ramp(noise(94, 40, 2), [(0, '#2a1004'), (1, '#6b3208')]), m * .93)
    return c, .95 - .35 * m

def web():
    c = ramp(norm(fbm(101, 120, 1.5, 6, .6)), [(0, '#5c0509'), (.5, '#a30d14'), (1, '#d42226')]); c *= (.95 + .1 * noise(102, 8, 20))[..., None]
    line = np.zeros((H, W)); own = np.full((H, W), 1e9); hubs = [(250, 175, 19, 3), (690, 232, 23, 7), (1130, 150, 19, 11), (20, 395, 15, 13), (930, -60, 21, 17)]
    D = [np.hypot(X - x, (Y - y) * 1.12) for x, y, _, _ in hubs]; near = np.argmin(D, 0); second = np.sort(np.array(D), 0)
    for i, (hx, hy, n, sd) in enumerate(hubs):
        r = np.random.default_rng(sd); ang = np.sort((np.arange(n) + .5 + r.uniform(-.28, .28, n)) / n * 2 * np.pi); a = np.arctan2((Y - hy) * 1.12, X - hx) % (2 * np.pi); R = D[i]
        j = np.searchsorted(ang, a.ravel()).reshape(a.shape); a0 = np.where(j == 0, ang[-1] - 2 * np.pi, ang[np.clip(j - 1, 0, n - 1)]); a1 = np.where(j == n, ang[0] + 2 * np.pi, ang[np.clip(j, 0, n - 1)])
        dr = np.minimum(np.sin(np.clip(a - a0, 0, 1.5)), np.sin(np.clip(a1 - a, 0, 1.5))) * R; L = np.exp(-(dr / 2.3) ** 2)      # нити от центра
        f = (a - a0) / (a1 - a0); sag = 1 + .30 * 4 * f * (1 - f) * np.clip((a1 - a0) / .35, .5, 1.5)                               # поперечные нити провисают между ними
        jj = (j % n).astype(int); jit = r.uniform(-.16, .16, (n, 40)); q = np.power(R * sag / 21.0, .80); kk = np.clip(q.round().astype(int), 0, 39)
        dd = abs(q - kk - jit[jj, kk]) * 21.0 / .80 * np.power(np.maximum(q, .3), .25) / sag; T = np.exp(-(dd / 1.9) ** 2) * (kk > 0)
        T *= r.random((n, 40))[jj, kk] > .07; line = np.where(near == i, np.maximum(L, T * .95), line)
    c = mix(c, c * .55, np.clip(gaussian_filter(line, 5) * 1.1, 0, 1)); c = mix(c, rgb('#0b0304'), np.clip(line * 1.15, 0, 1))
    return c, .85 - .4 * np.clip(line, 0, 1)

def temper():
    """Цвета побежалости: температура клинка плавает пятнами, цвет — по настоящей шкале нагрева стали."""
    a, b = fbm(111, 200, 1.4) - .5, fbm(112, 200, 1.4) - .5
    t = norm(warp(fbm(113, 135, 1.35, 6, .5), a * 330, b * 260), 1, 99); t = np.clip(t + (noise(114, 10, 3) - .5) * .07, 0, 1)
    c = ramp(t, [(0, '#c7ccd0'), (.12, '#d9c08a'), (.26, '#d9982e'), (.38, '#a8502a'), (.47, '#7a2c74'), (.58, '#2f38b8'), (.72, '#1f6fe0'), (.86, '#59b0ea'), (1, '#b4cfd9')])
    sp = smooth(.72, .95, norm(fbm(115, 26, 1.2, 4))); c = mix(c, c * np.array([.55, .5, .55]), sp * .55)
    return c, .9 - .25 * sp

def mech():
    red = ramp(norm(fbm(121, 240, 2.5, 4)), [(0, '#8f0610'), (1, '#c80f1c')]); steel = ramp(norm(fbm(122, 90, 2.5, 5)), [(0, '#8d949c'), (1, '#c9cfd5')]) * (.93 + .14 * warp(np.repeat(noise(123, 5, .5).mean(0, keepdims=True), H, 0) * 3.2 - 1.1, Y * .12, Y * 0))[..., None]
    grind = 1 - smooth(.965, .985, Q); grind *= X > 392                                            # спуски — голая шлифованная сталь, остальное — красный анод
    c = mix(red, steel, grind); ln = np.exp(-((Q - .985) / .012) ** 2) * (X > 392); c = mix(c, rgb('#14080a'), ln * .8)
    return c, .9 - .15 * grind

ART = dict(sunset=sunset, ruby=ruby, sapphire=sapphire, emerald=emerald, matter=matter, gamma=gamma, liquid=liquid, tiger=tiger, web=web, temper=temper, mech=mech)
if __name__ == '__main__':
    for n, f in ART.items():
        if len(sys.argv) > 2 and n not in sys.argv[2:]: continue
        c, a = f(); im = np.dstack([np.clip(c, 0, 1), np.clip(a, .4, 1)])
        Image.fromarray((im * 255 + .5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, f'bfly-{n}.webp'), quality=84, method=6, alpha_quality=80)
        print(n, os.path.getsize(os.path.join(OUT, f'bfly-{n}.webp')) // 1024, 'КБ')
