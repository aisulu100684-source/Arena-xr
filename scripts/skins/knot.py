# Своя плетёнка (кельтский узел с разрывами): R — высота нити, G — маска нитей. python3 scripts/skins/knot.py -> assets/skins/knot.webp
import os, sys, numpy as np, cv2
W, H, U = 16, 8, 64; SS = 2; u = U * SS; w, h = W * u, H * u; OV = 4 * u   # поле с запасом по X, чтобы плитка сходилась
hmap = np.zeros((h, w + 2 * OV), np.float32); mask = np.zeros_like(hmap)
R = .30 * u   # полуширина нити
# разрывы: v — нить поворачивает вверх/вниз, h — идёт вдоль; узор симметричен и повторяется
BR = {}
for x in range(0, W, 8):
    for y in (2, 6): BR[(x % W, y)] = 'v'
    BR[((x + 4) % W, 4)] = 'h'; BR[((x + 3) % W, 1)] = BR[((x + 5) % W, 7)] = BR[((x + 5) % W, 1)] = BR[((x + 3) % W, 7)] = None
BR = {k: v for k, v in BR.items() if v}
def kind(i, j):
    if j <= 0 or j >= H: return 'h'
    return BR.get((i % W, j), 'x')
def bez(a, c, b, n=24): t = np.linspace(0, 1, n)[:, None]; a, b, c = map(np.array, (a, b, c)); return (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b
cells = [(i, j) for i in range(-4, W + 5) for j in range(0, H + 1) if (i + j) % 2 == 0]; X = lambda x, y: (OV + x * u, y * u)
prof = lambda d: np.where(d < R, .2 + .8 * np.sqrt(np.clip(1 - (d / R) ** 2, 0, 1)), 0)
lines = np.full(hmap.shape, 255, np.uint8); cross = []
for i, j in cells:
    k = kind(i, j); a, b, c, d = X(i - .5, j - .5), X(i + .5, j - .5), X(i + .5, j + .5), X(i - .5, j + .5); q = .28
    if k == 'x': S = [np.array([a, c], float), np.array([b, d], float)]; cross.append((X(i, j), 1 if j % 2 == 0 else -1))
    elif k == 'v': S = [bez(a, X(i - q, j), d), bez(b, X(i + q, j), c)]
    else: S = [bez(a, X(i, j - q), b), bez(d, X(i, j + q), c)]
    for P in S: cv2.polylines(lines, [np.int32(P * 16)], False, 0, 1, cv2.LINE_8, 4)
hmap = prof(cv2.distanceTransform(lines, cv2.DIST_L2, 5)).astype(np.float32); gap = .11 * u; r = int(.75 * u)
for (cx, cy), s in cross:   # верхняя нить проходит целиком, у нижней по бокам зазор
    x0, y0, x1, y1 = int(max(cx - r, 0)), int(max(cy - r, 0)), int(min(cx + r, hmap.shape[1])), int(min(cy + r, h))
    if x1 <= x0 or y1 <= y0: continue
    Y, XX = np.mgrid[y0:y1, x0:x1]; dx, dy = XX - cx, Y - cy; al = np.abs(dx - s * dy) / 2 ** .5; ac = np.abs(dx + s * dy) / 2 ** .5; m = (ac < R + gap) & (al < R * 1.02); hmap[y0:y1, x0:x1][m] = prof(al * 0 + ac)[m]
mask = (hmap > 0).astype(np.float32)
f = lambda a: cv2.resize(cv2.GaussianBlur(a, (0, 0), 1.2 * SS / 2)[:, OV:OV + w], (W * U, H * U), interpolation=cv2.INTER_AREA)
out = np.dstack([np.zeros((H * U, W * U)), f(mask), f(hmap)]); D = os.path.dirname(os.path.abspath(__file__)) + '/../../public/assets/skins/knot.webp'
cv2.imwrite(D, np.uint8(np.clip(out, 0, 1) * 255), [cv2.IMWRITE_WEBP_QUALITY, 82]); print(os.path.getsize(D) // 1024, 'КБ')
if len(sys.argv) > 1: g = f(hmap); cv2.imwrite(sys.argv[1], np.uint8(np.hstack([g, g]) * 255))
