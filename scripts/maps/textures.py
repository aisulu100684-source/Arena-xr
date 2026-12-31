#!/usr/bin/env python3
"""Материалы карт: фотографии поверхностей Poly Haven (CC0) → цвет и рельеф в webp, общая гамма, средний цвет для расчёта света.
  python textures.py <папка ph/tex> <куда webp> <albedo.json>"""
import sys, json, os
import numpy as np, cv2
SRC, OUT, AJ = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True); os.makedirs(OUT + '/s', exist_ok=True); rg = np.random.default_rng(3)
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, None) ** (1 / 2.4) - .055)
rd = lambda n, k: (cv2.resize(cv2.imread(f'{SRC}/{n}_{k}.jpg'), (1024, 1024), interpolation=cv2.INTER_AREA)[..., ::-1] / 255.).astype(np.float32) if os.path.exists(f'{SRC}/{n}_{k}.jpg') else None
# имя: (источник, средний цвет sRGB, насыщенность от исходной, контраст, сила рельефа, размер)
def blur(a, s):   # гауссово размытие с повтором через край
    h, w = a.shape[:2]; k = np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(h)[:, None] ** 2 + np.fft.rfftfreq(w)[None] ** 2)); k = k[..., None] if a.ndim == 3 else k
    return np.fft.irfft2(np.fft.rfft2(a, axes=(0, 1)) * k, s=(h, w), axes=(0, 1)).astype(np.float32)
M = {
    'plasterA': ('rough_plaster_broken', (203, 180, 143), .62, 1.0, 1.1), 'plasterB': ('preconcrete_wall_001', (214, 198, 170), .6, .9, 1.0), 'plasterC': ('sandstone_cracks', (196, 170, 134), .5, .95, 1.2),
    'ash': ('sandstone_blocks_05', (194, 172, 138), .6, 1.0, 1.0), 'trim': ('sandstone_blocks_04', (208, 192, 164), .6, 1.1, 1.0), 'pave': ('rock_tile_floor', (176, 158, 132), .42, .95, 1.1), 'sand': ('dirt_floor', (200, 175, 138), .55, 1.0, 1.1),
    'rubble': ('medieval_blocks_05', (180, 154, 120), .6, 1.0, 1.0),
    'wood': ('weathered_brown_planks', (128, 96, 70), .8, 1.1, 1.0), 'crate': ('old_planks_02', (150, 118, 84), 1.0, 1.25, 1.0), 'beam': ('rough_wood', (110, 86, 64), .8, 1.1, 1.0),
    'shutG': ('green_rough_planks', (88, 124, 104), .9, 1.0, 1.0), 'shutB': ('blue_painted_planks', (92, 128, 140), .9, 1.0, 1.0), 'gate': ('medieval_wood', (86, 116, 116), .9, 1.1, 1.0), 'gateW': ('medieval_wood', (122, 94, 70), 1.0, 1.1, 1.0),
    'sack': ('hessian_230', (170, 142, 100), .9, 1.0, 1.0), 'bark': ('palm_tree_bark', (138, 114, 88), .9, 1.0, 1.2), 'metal': ('rusty_metal_04', (118, 84, 66), .9, 1.0, 1.0),
    'conc': ('concrete_wall_008', (160, 158, 150), .5, 1.2, 1.0), 'concD': ('concrete_layers_02', (120, 121, 122), .6, 1.1, 1.0), 'floor': ('grey_plaster_02', (122, 120, 114), .4, .8, .8), 'plate': ('metal_plate', (112, 112, 110), .3, .9, 1.0),
    'sheetG': ('box_profile_metal_sheet', (188, 188, 186), .04, .9, 1.0),
    'sheet': ('box_profile_metal_sheet', (158, 92, 60), 1.0, 1.0, 1.0), 'ply': ('plywood', (176, 140, 96), .9, 1.1, 1.0), 'steelB': ('blue_metal_plate', (54, 84, 118), .9, 1.0, 1.0), 'rubber': ('rubber_tiles', (52, 54, 58), .5, 1.0, 1.0),
}
TINTED = {'gate': True}
alb = json.load(open(AJ)) if os.path.exists(AJ) else {}
def save(n, a, q=84, small=512):
    b = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1]; cv2.imwrite(f'{OUT}/{n}.webp', b, [cv2.IMWRITE_WEBP_QUALITY, q])
    cv2.imwrite(f'{OUT}/s/{n}.webp', cv2.resize(b, None, fx=small / b.shape[1], fy=small / b.shape[1], interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q])
def grade(a, mean, sat, con):
    L = lin(a); g = L.mean(2, keepdims=True); L = g + (L - g) * sat; low = blur(L, 90)
    L = L * (.55 * low.mean((0, 1)) / np.maximum(low, 1e-4) + .45)   # крупные пятна приглушаем: при повторе плитки они бросаются в глаза
    m = L.mean((0, 1)); L = m * (np.clip(L, 1e-5, None) / m) ** con; return L * (lin(np.float32(mean) / 255) / L.mean((0, 1)))
def normal(n, k):
    v = rd(n, 'n') * 2 - 1; v[..., :2] *= k; v /= np.linalg.norm(v, axis=2, keepdims=True); return v * .5 + .5
only = sys.argv[4:] 
for k, (src, mean, sat, con, nk) in M.items():
    if only and k not in only: continue
    a = rd(src, 'd'); ao = rd(src, 'a'); L = grade(a, mean, sat, con)
    if k == 'gate':   # старая краска облезла: внизу и по краям досок видно дерево
        w = grade(a, (120, 92, 68), 1, 1.1); h = blur(rg.random(a.shape[:2]).astype(np.float32), 5); h = (h - h.mean()) / h.std(); m = np.clip((h - .7) * 3, 0, 1)[..., None]; L = L * (1 - m) + w * m
    if ao is not None: L = L * (.35 + .65 * ao / max(ao.mean(), .3))
    save(k, srgb(np.clip(L, 0, 1))); save(k + '_n', normal(src, nk), 80); alb[k] = [round(float(x), 3) for x in np.clip(L, 0, 1).mean((0, 1))]
# ткань навесов: полосы на льне; две расцветки рядом (u 0..0.5 и 0.5..1)
if not only or 'fabric' in only:
    d = rd('rough_linen', 'd').mean(2); d = d / d.mean(); n = 1024; x = (np.arange(n) + .5) / n; pal = [[(150, 52, 38), (222, 206, 172)], [(64, 104, 92), (206, 168, 92)]]; c = np.zeros((n, n, 3), np.float32)
    for i in range(n): c[:, i] = lin(np.float32(pal[int(x[i] * 2)][int(x[i] * 2 * 5 * 2) % 2]) / 255)
    st = blur(rg.random((n, n)).astype(np.float32), 30); st = (st - st.min()) / np.ptp(st); c = c * (.35 + .65 * d[..., None] ** 1.6) * (.72 + .5 * st[..., None]); c = c * .88 + .12 * lin(np.float32([196, 170, 128]) / 255)
    save('fabric', srgb(c)); save('fabric_n', normal('rough_linen', 1.2), 84); alb['fabric'] = [.3, .2, .12]
# ковёр: узор и ворс
if not only or 'rug' in only:
    W, H = 512, 1024; im = np.zeros((H, W, 3), np.uint8); im[:] = (112, 34, 28); C = dict(b=(30, 42, 74), g=(208, 178, 122), o=(150, 66, 40))
    for m, w, col in ((.05, .05, 'b'), (.11, .02, 'g'), (.17, .04, 'o'), (.22, .012, 'g')): cv2.rectangle(im, (int(m * W), int(m * W)), (int(W - m * W), int(H - m * W)), C[col], int(w * W))
    for k in range(3):
        cy = H * (.27 + k * .23)
        for s, col in ((1, 'b'), (.8, 'g'), (.62, 'o'), (.35, 'b'), (.15, 'g')): cv2.fillPoly(im, [np.int32([[W / 2, cy - H * .11 * s], [W / 2 + W * .2 * s, cy], [W / 2, cy + H * .11 * s], [W / 2 - W * .2 * s, cy]])], C[col], cv2.LINE_AA)
    a = lin(im / 255.); h = cv2.resize(rd('hessian_230', 'd').mean(2), (W, W)); h = np.concatenate([h, h]); a = a * (.5 + .5 * h[..., None] / h.mean()); st = blur(rg.random((H, W)).astype(np.float32), 26); st = (st - st.min()) / np.ptp(st); a = a * (.7 + .5 * st[..., None]) * .9 + .1 * lin(np.float32([196, 170, 128]) / 255)
    save('rug', srgb(a), 88, 256); alb['rug'] = [.2, .08, .05]
# буквы точек и стрелка: краска по стене, облезлая (прозрачность)
if not only or 'sign' in only:
    from PIL import Image, ImageDraw, ImageFont
    C = 256; I = Image.new('L', (C * 3, C)); D = ImageDraw.Draw(I); F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 250)
    for k, t in enumerate('AB'): D.text((k * C + C / 2, C / 2), t, 255, F, anchor='mm')
    D.polygon([(2 * C + x * C, y * C) for x, y in ((.08, .42), (.56, .42), (.56, .22), (.94, .5), (.56, .78), (.56, .58), (.08, .58))], 255); a = np.float32(I) / 255
    p = cv2.resize(rd('rough_plaster_broken', 'd').mean(2), (C * 3, C * 3))[:C]; p = (p - p.mean()) / p.std(); f = rg.random((C, C * 3)).astype(np.float32); f = cv2.GaussianBlur(f, (0, 0), 1.4); f = (f - f.mean()) / f.std()
    a = a * np.clip(1.0 + (p * .9 + f * .35), 0, 1); col = np.zeros((C, C * 3, 4), np.uint8); col[..., :3] = (34, 44, 158); col[..., 3] = np.clip(a * 235, 0, 255); cv2.imwrite(f'{OUT}/sign.webp', col, [cv2.IMWRITE_WEBP_QUALITY, 90]); cv2.imwrite(f'{OUT}/s/sign.webp', col, [cv2.IMWRITE_WEBP_QUALITY, 90])
# пятна, которые разбивают повтор плитки (один канал)
if not only or 'macro' in only:
    n = 256; m = sum(blur(rg.random((n, n)).astype(np.float32), s) * s * 1.0 for s in (3, 7, 16, 32)); m = (m - m.mean()) / m.std(); save('macro', np.repeat((.5 + m * .17)[..., None], 3, 2), 90, 256)
json.dump(alb, open(AJ, 'w'), indent=0); print({k: v for k, v in alb.items()})
