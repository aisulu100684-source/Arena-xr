#!/usr/bin/env python3
"""Текстуры предметов → один атлас 4096×2048 (цвет × затенение и рельеф); сетки → props.json/.bin.
  python props_atlas.py <папка моделей> <папка npz> <куда webp> <куда props.*>"""
import sys, json, os, glob
import numpy as np, cv2
R, NP, OUT, DST = sys.argv[1:5]; W, H = 4096, 2048
info = {}
for f in glob.glob(f'{NP}/part*.json'): info.update(json.load(open(f)))
tex = {}   # картинка → модель
for n, i in info.items():
    for t in i['tex']: tex[t] = i['model']
SMALL = ('ceramic_vase_02', 'wooden_lantern', 'industrial_wall_lamp', 'security_light', 'potted_plant', 'metal_jerrycan', 'metal_tool_chest', 'wicker_basket', 'planter_pot', 'cement_bag', 'antique_ceramic', 'wooden_table_02', 'plastic_monobloc', 'wooden_bucket')
big = [t for t in sorted(tex) if not t.startswith(SMALL)]; small = [t for t in sorted(tex) if t.startswith(SMALL)]; print(len(big), 'больших', len(small), 'малых')
cell = {}; k = 0
for t in big: cell[t] = (k % 8 * 512, k // 8 * 512, 512); k += 1
for j, t in enumerate(small): b = k + j // 4; q = j % 4; cell[t] = (b % 8 * 512 + q % 2 * 256, b // 8 * 512 + q // 2 * 256, 256)
assert k + (len(small) + 3) // 4 <= 32
C = np.full((H, W, 3), 128, np.uint8); N = np.zeros((H, W, 3), np.uint8); N[:] = (255, 128, 128)
def find(d, a, *alts):
    for x in (a, *alts):
        if os.path.exists(f'{d}/{x}'): return cv2.imread(f'{d}/{x}')
for t, m in tex.items():
    d = f'{R}/{m}/textures'; x, y, s = cell[t]; b = t.replace('_opacity_1k', '_diff_1k'); 
    c = find(d, b)
    if '_opacity_' in t: c = np.zeros((1024, 1024, 3), np.uint8); c[:] = (120, 132, 136) if 'rusted' in t else (150, 155, 155); b = 'exterior_aircon_unit' + ('_rusted' if 'rusted' in t else '') + '_02_diff_1k.jpg'
    a = find(d, b.replace('_diff_', '_arm_')); n = find(d, b.replace('_diff_', '_nor_gl_'), b.replace('_explosive_diff_', '_explosive_nor_gl_')); assert c is not None, (m, b, os.listdir(d))
    c = c.astype(np.float32)
    if a is not None: c *= (.35 + .65 * a[..., 2:3] / 255.)
    if '_opacity_' in t: o = cv2.imread(f'{d}/{t}').astype(np.float32) / 255; c = c * o + 14 * (1 - o)   # сетка вентилятора: просветы — тёмные
    C[y:y + s, x:x + s] = cv2.resize(np.clip(c, 0, 255).astype(np.uint8), (s, s), interpolation=cv2.INTER_AREA)
    if n is not None: N[y:y + s, x:x + s] = cv2.resize(n, (s, s), interpolation=cv2.INTER_AREA)
    else: print('нет рельефа', t)
q = [cv2.IMWRITE_WEBP_QUALITY, 84]; h = lambda a: cv2.resize(a, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
for n, a in (('props', C), ('props_n', N)): cv2.imwrite(f'{OUT}/{n}.webp', a, q); cv2.imwrite(f'{OUT}/{n}-s.webp', h(a), q)
J = {}; B = b''
for n, i in sorted(info.items()):
    z = np.load(f'{NP}/{n}.npz'); U = z['U'].copy(); T = np.repeat(z['T'], 3)
    for t in i['tex']:
        x, y, s = cell[t]; m = T == t; u = np.clip(U[m], .002, .998); U[m] = np.stack([(x + u[:, 0] * s) / W, 1 - (y + (1 - u[:, 1]) * s) / H], 1)
    a = np.zeros(len(U), dtype=[('p', '<i2', 3), ('n', 'i1', 4), ('u', '<u2', 2)]); a['p'] = np.round(z['P'] * 5000); a['n'][:, :3] = np.round(z['N'] * 127); a['u'] = np.round(U * 65535)
    u, inv = np.unique(a, return_inverse=True); ix = inv.astype('<u2').tobytes(); vb = u.tobytes(); J[n] = dict(size=i['size'], v=[len(B), len(u)], i=[len(B) + len(vb), len(inv)]); B += vb + ix; B += b'\0' * (-len(B) % 4)
json.dump(J, open(f'{DST}/props.json', 'w')); open(f'{DST}/props.bin', 'wb').write(B); print(len(J), 'предметов', len(B) // 1024, 'КБ')
cv2.imwrite(f'{NP}/atlas.jpg', cv2.resize(C, (1600, 800), interpolation=cv2.INTER_AREA))
