"""Рисует радар из снимка scan.js: python draw.py <папка со снимками> <public/assets/radar>. Печатает строку для js/radar.js."""
import sys, json, base64, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
src, out = sys.argv[1], sys.argv[2]
for m in ('sponza', 'arena', 'sands', 'caravan'):
    d = json.load(open(f'{src}/{m}.json')); W, H, S = d['W'], d['H'], d['S']
    dec = lambda k: np.frombuffer(base64.b64decode(d[k]), np.uint8).reshape(H, W)
    c, h = dec('cls').copy(), dec('hy').astype(float)
    # мелкий мусор: дырки меньше 0,25 м² закрыть, одиночные точки убрать
    any_ = c > 0; lab, n = nd.label(~any_)
    if n: sz = nd.sum(~any_, lab, range(1, n + 1)); fill = np.isin(lab, 1 + np.flatnonzero(sz < 14)); any_ |= fill; c[fill] = 1
    lab, n = nd.label(any_); sz = nd.sum(any_, lab, range(1, n + 1)); any_ &= np.isin(lab, 1 + np.flatnonzero(sz > 200))
    box = (c == 2) & any_; box = nd.binary_opening(box, iterations=1)
    K = 1 if max(W, H) > 400 else 2
    up = lambda a, s: np.clip(nd.zoom(nd.gaussian_filter(a.astype(float), s), K * 1.0, order=1), 0, 1) if K > 1 else nd.gaussian_filter(a.astype(float), s)
    soft = lambda a: np.clip((up(a, 0.9) - 0.5) * 3 + 0.5, 0, 1)
    A, B = soft(any_), soft(box)
    hh = up(nd.gaussian_filter(nd.grey_closing(h, 9), 2) / 100, 0.1)          # выше — светлее
    edge = np.clip(nd.gaussian_gradient_magnitude(A, 0.9) * 2.6, 0, 1) * A
    wall = np.clip(1 - nd.distance_transform_edt(A > 0.5) / (9 * K), 0, 1) ** 2        # у стен темнее — планировка читается
    col = np.array([66, 96, 94.])[None, None] * (1 + 0.42 * hh[..., None]) * (1 - 0.2 * wall[..., None])
    bx = np.array([104, 126, 122.]); be = np.clip(nd.gaussian_gradient_magnitude(B, 0.8) * 2.2, 0, 1)
    col = col * (1 - B[..., None]) + bx * B[..., None]; col *= 1 - 0.45 * be[..., None]
    col = col * (1 - 0.55 * edge[..., None]) + np.array([150, 178, 176.]) * 0.55 * edge[..., None]
    im = Image.fromarray(np.dstack([np.clip(col, 0, 255), A * 255]).astype(np.uint8), 'RGBA')
    if d['meta']:   # точки закладки — оранжевые рамки
        o = Image.new('RGBA', im.size, (0, 0, 0, 0)); g = ImageDraw.Draw(o); q = lambda x, z: ((x - d['x0']) / S * K, (z - d['z0']) / S * K)
        for s in 'AB': b = d['meta']['sites'][s]['box']; g.rectangle([q(b[0], b[1]), q(b[2], b[3])], outline=(226, 124, 58, 255), fill=(226, 124, 58, 46), width=5)
        im = Image.alpha_composite(im, o)
    im.save(f'{out}/{m}.webp', quality=82, method=6)
    print(f"  {m}: {{ x: {d['x0']:.2f}, z: {d['z0']:.2f}, w: {W * S:.2f}, h: {H * S:.2f} }},")
