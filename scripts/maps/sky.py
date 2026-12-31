#!/usr/bin/env python3
"""Небо карты из HDR Poly Haven (CC0): поворот под солнце карты, яркость, верхняя полусфера в webp.
  python sky.py <hdr> <имя> <папка> <куда> <sunx,suny,sunz> [яркость рассеянного света сверху] [насыщенность]"""
import sys, numpy as np, cv2
f, name, W, OUT, sd = sys.argv[1:6]; E0 = float(sys.argv[6]) if len(sys.argv) > 6 else 1.05; sat = float(sys.argv[7]) if len(sys.argv) > 7 else 1.0
a = cv2.imread(f, -1)[..., :3][..., ::-1].astype(np.float32); h, w = a.shape[:2]; L = a.mean(2); s = np.float32([float(x) for x in sd.split(',')]); s /= np.linalg.norm(s)
b = cv2.GaussianBlur(L, (0, 0), 3); y, x = np.unravel_index(b[:h // 2].argmax(), (h // 2, w)); want = (np.arctan2(s[2], s[0]) / (2 * np.pi) + .5) * w; a = np.roll(a, int(round(want - x)), 1)
print('солнце в небе %.0f°, в карте %.0f°' % (90 - 180 * y / h, np.degrees(np.arcsin(s[1]))))
g = a.mean(2, keepdims=True); a = np.clip(g + (a - g) * sat, 0, None); med = np.median(L[:h // 2]); lim = med * 9; g = a.max(2, keepdims=True); a = a * np.minimum(1, lim / np.maximum(g, 1e-6))   # само солнце светит отдельно
th = (np.arange(h) + .5) / h * np.pi; up = np.clip(np.cos(th), 0, 1) * np.sin(th) * (np.pi / h) * (2 * np.pi / w); E = (a.mean(2) * up[:, None]).sum(); a *= E0 / E
print('освещённость сверху', ((a * up[:, None, None]).sum((0, 1))).round(2)); d = cv2.resize(a, (512, 256), interpolation=cv2.INTER_AREA); hor = d[118:127].mean((0, 1)); np.save(f'{W}/{name}_sky.npy', d)
t = np.clip(a[:h // 2] / 2.4, 0, 1); t = np.where(t <= .0031308, t * 12.92, 1.055 * t ** (1 / 2.4) - .055); q = lambda n, im: cv2.imwrite(n, (im[..., ::-1] * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
q(f'{OUT}/{name}-sky.webp', t); q(f'{OUT}/{name}-sky-s.webp', cv2.resize(t, (2048, 512), interpolation=cv2.INTER_AREA)); print('горизонт', hor.round(3), t.shape)
