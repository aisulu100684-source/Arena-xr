# Текстуры USP-S: своя гравировка на затворе (вместо заводской) и текстуры глушителя.
# Запуск: python textures.py <папка с текстурами исходной модели (img0..img2.png)> <папка для результата>
#   img0 — цвет, img1 — металличность/шероховатость (glTF: G — шероховатость, B — металл), img2 — нормали.
# Глушитель: развёртка цилиндрическая — u = угол (0 — верх, 0.25 — левый бок), v = длина дуги профиля (silencer.json).
import sys, os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONT_C = '/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'
rng = np.random.default_rng(45)


def noise2(h, w, scale, octaves=4, seed=0):
    """Гладкий шум (сумма октав билинейно растянутых случайных сеток), 0..1."""
    r = np.random.default_rng(seed)
    out = np.zeros((h, w)); amp = 1.0; tot = 0.0
    for o in range(octaves):
        gh, gw = max(2, int(h / scale * 2 ** o) + 2), max(2, int(w / scale * 2 ** o) + 2)
        g = Image.fromarray((r.random((gh, gw)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        out += amp * np.asarray(g) / 255.0; tot += amp; amp *= 0.5
    return out / tot


def normals_from_height(H, strength):
    """Карта нормалей (OpenGL: G — вверх по v, т. е. вверх по картинке) из высоты в пикселях."""
    gx = np.zeros_like(H); gy = np.zeros_like(H)
    gx[:, 1:-1] = (H[:, 2:] - H[:, :-2]) / 2
    gy[1:-1, :] = (H[2:, :] - H[:-2, :]) / 2
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(H)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n


def enc(n):
    return np.clip((n * 0.5 + 0.5) * 255 + 0.5, 0, 255).astype(np.uint8)


def dec(img):
    a = np.asarray(img).astype(float)[..., :3] / 255 * 2 - 1
    return a / np.maximum(1e-6, np.linalg.norm(a, axis=2, keepdims=True))


def blend_normals(base, det):
    """Деталь поверх базовой карты нормалей (whiteout)."""
    n = np.dstack([base[..., 0] + det[..., 0], base[..., 1] + det[..., 1], base[..., 2] * det[..., 2]])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def text_mask(lines, size, font=FONT, spacing=1.25, track=0):
    """Маска текста (строки сверху вниз), обрезанная по содержимому; 0..1."""
    f = ImageFont.truetype(font, size)
    W = max(int(f.getlength(t) + track * len(t)) for t in lines) + 8
    Hh = int(size * spacing * len(lines)) + 8
    im = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(im)
    for i, t in enumerate(lines):
        x = 4
        if track:
            for ch in t:
                d.text((x, 4 + i * size * spacing), ch, font=f, fill=255); x += f.getlength(ch) + track
        else:
            d.text((x, 4 + i * size * spacing), t, font=f, fill=255)
    return np.asarray(im.crop(im.getbbox())).astype(float) / 255


def to_slide_space(m):
    """Текст «по-человечески» (читается вправо, верх букв вверх) → как он лежит в развёртке:
    вправо по тексту — вниз по картинке, верх букв — влево (зеркальный остров левого бока затвора)."""
    return m.T.copy()


# ---------------------------------------------------------------- затвор
nrm = Image.open(os.path.join(SRC, 'img2.png')).convert('RGB')
N = dec(nrm)
# старая маркировка (логотип и «USP», «.45 Auto») — на плоской полосе левого бока затвора: x 250..287, y 395..705
N[392:530, 249:289] = [0, 0, 1]
N[598:706, 249:289] = [0, 0, 1]
# новая гравировка: «USP-S» у дула и «TACTICAL .45» посередине (ось полосы x≈267: 1 см ≈ 34.6 px)
H = np.zeros(N.shape[:2])


def engrave(lines, size, cy0, cx, depth, font=FONT, track=0):
    m = to_slide_space(text_mask(lines, size, font, track=track))
    h, w = m.shape
    y0, x0 = int(cy0), int(cx - w / 2)
    H[y0:y0 + h, x0:x0 + w] = np.maximum(H[y0:y0 + h, x0:x0 + w], m * depth)
    return y0 + h


engrave(['USP-S'], 15, 404, 267, 1.0, track=1)
engrave(['TACTICAL  .45'], 11, 606, 267, 1.0, FONT_C, track=1)
Hb = np.asarray(Image.fromarray((H * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))).astype(float) / 255
N2 = blend_normals(N, normals_from_height(-Hb, 2.2))
Image.fromarray(enc(N2)).save(os.path.join(OUT, 'gun_n.png'))
# цвет: гравировка чуть светлее (пыль и смазка в бороздках)
col = np.asarray(Image.open(os.path.join(SRC, 'img0.png')).convert('RGB')).astype(float)
col = col * (1 - 0.22 * Hb[..., None]) + np.array([150, 150, 148]) * 0.22 * Hb[..., None]
Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'gun_c.png'))
Image.open(os.path.join(SRC, 'img1.png')).convert('RGB').save(os.path.join(OUT, 'gun_mr.png'))

# ---------------------------------------------------------------- глушитель
cfg = json.load(open(os.path.join(HERE, 'silencer.json')))
prof = cfg['profile']
seg = [math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(len(prof) - 1)]
S = sum(seg); cum = [0.0]
for s in seg: cum.append(cum[-1] + s)
TS = 1024
v_of_pt = [c / S for c in cum]          # v профильной точки
py_of = lambda v: (1 - v) * TS          # строка картинки

# по оси y (вдоль глушителя) на внешней поверхности → v (берём участки профиля с радиусом > 1.0)
def v_at_y(y):
    for i in range(len(prof) - 1):
        (r0, y0), (r1, y1) = prof[i], prof[i + 1]
        if min(r0, r1) < 1.0 or y1 <= y0: continue
        if y0 <= y <= y1:
            t = (y - y0) / (y1 - y0)
            return (cum[i] + t * seg[i]) / S
    return None

# цвет: тёмное анодирование с лёгкими пятнами, тонкие кольцевые следы токарной обработки, потёртые кромки
base = np.array([40, 41, 43], float)
low = noise2(TS, TS, 300, 4, 1)
streak = noise2(TS, 8, 4, 3, 2)[:, :1] * np.ones((1, TS))   # кольцевые следы: меняются только вдоль оси
C = base[None, None, :] * (0.93 + 0.1 * low[..., None] + 0.05 * (streak[..., None] - 0.5))
rough = 0.5 + 0.08 * (low - 0.5) + 0.05 * (streak - 0.5)
metal = np.full((TS, TS), 0.55)
# износ кромок: на углах профиля (изломы больше ~20°) — светлый металл, по шуму, вдоль всей окружности
wear_n = noise2(TS, TS, 40, 4, 3)
wear = np.zeros((TS, TS))
for i in range(1, len(prof) - 1):
    a0 = math.atan2(prof[i][1] - prof[i - 1][1], prof[i][0] - prof[i - 1][0])
    a1 = math.atan2(prof[i + 1][1] - prof[i][1], prof[i + 1][0] - prof[i][0])
    turn = abs((a1 - a0 + math.pi) % (2 * math.pi) - math.pi)
    if turn < 0.35 or prof[i][0] < 1.0: continue
    yv = py_of(v_of_pt[i]); w = 2.2 if prof[i][0] > 1.5 else 1.6
    rows = np.arange(TS)[:, None]
    band = np.exp(-((rows - yv) / w) ** 2)
    wear = np.maximum(wear, band * np.clip((wear_n - 0.42) * 3.2, 0, 1) * min(1.0, turn / 0.9))
# лёгкие потёртости на ребре насечки и на переднем торце
C = C * (1 - wear[..., None]) + np.array([120, 120, 122])[None, None, :] * wear[..., None]
rough = rough * (1 - wear) + 0.3 * wear
metal = metal * (1 - wear) + 0.95 * wear
# канал ствола внутри — тёмный
vb = v_of_pt[-3]
C[: int(py_of(vb)) + 1] *= 0.35
# торцы (задний и передний) — чуть темнее и глаже (концентрические следы — в нормалях)
Hn = np.zeros((TS, TS))
for i0, i1 in ((0, 3), (28, 32)):
    ya, yb = int(py_of(v_of_pt[i1])), int(py_of(v_of_pt[i0]))
    rows = np.arange(max(0, min(ya, yb)), min(TS, max(ya, yb) + 1))
    Hn[rows] += 0.25 * np.sin(rows * 2.3)[:, None]
# надписи вдоль глушителя на левом боку (u ≈ 0.25), ближе к переднему концу: гравировка, светлее
lines = ['ARENA ARMS  S-45', 'CAL .45 ACP  /  9MM', 'MADE FOR ARENA XR']
m = text_mask(lines, 26, FONT_C, spacing=1.45, track=1)
m = m.T.copy()                                          # вправо по тексту — вниз по картинке, верх букв — влево
v_lo, v_hi = v_at_y(10.6), v_at_y(14.4)
h_px = int((v_hi - v_lo) * TS)
mh, mw = m.shape
sc = h_px / mh
m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((max(1, int(mw * sc)), h_px), Image.LANCZOS)).astype(float) / 255
mh, mw = m.shape
y0 = int(py_of(v_hi)); x0 = int(0.25 * TS - mw / 2)
T = np.zeros((TS, TS)); T[y0:y0 + mh, x0:x0 + mw] = m
C = C * (1 - 0.55 * T[..., None]) + np.array([150, 150, 150])[None, None, :] * 0.55 * T[..., None]
rough = rough * (1 - T) + 0.7 * T
Hn -= T * 0.8
# метки-риски на задней части (выравнивание при накручивании): три короткие продольные риски
for k in range(3):
    u = 0.25 + (k - 1) * 0.012
    ya, yb = int(py_of(v_at_y(4.3))), int(py_of(v_at_y(3.75)))
    x = int(u * TS)
    T2 = np.zeros((TS, TS)); T2[ya:yb, x - 1:x + 2] = 1
    C = C * (1 - 0.5 * T2[..., None]) + np.array([160, 160, 160])[None, None, :] * 0.5 * T2[..., None]
    Hn -= T2 * 0.6
Hn = np.asarray(Image.fromarray(np.clip((Hn + 1) * 127.5, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))).astype(float) / 127.5 - 1
Nsil = normals_from_height(Hn, 2.0)
Image.fromarray(np.clip(C, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'sil_c.png'))
Image.fromarray(enc(Nsil)).save(os.path.join(OUT, 'sil_n.png'))
mr = np.dstack([np.full((TS, TS), 255.0), np.clip(rough, 0, 1) * 255, np.clip(metal, 0, 1) * 255])
Image.fromarray(mr.astype(np.uint8)).save(os.path.join(OUT, 'sil_mr.png'))
print('ok', S, 'v text', round(v_lo, 3), round(v_hi, 3))
