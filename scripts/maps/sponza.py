#!/usr/bin/env python3
"""Палаццо Спонза (исходник Khronos glTF) → части для bake.py и текстуры:  python sponza.py <папка исходника> <папка сборки> <куда webp>"""
import sys, json, os
import numpy as np, cv2
S, W, OUT = sys.argv[1:4]; j = json.load(open(f'{S}/Sponza.gltf')); B = open(f'{S}/Sponza.bin', 'rb').read(); K = .00800000037997961
def acc(k):
    a = j['accessors'][k]; v = j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = {5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0) or n * np.dtype(t).itemsize
    return np.stack([np.frombuffer(B, t, a['count'] * st // np.dtype(t).itemsize - (st // np.dtype(t).itemsize - n), o)[i::st // np.dtype(t).itemsize][:a['count']] for i in range(n)], 1)
buf, off, parts, alb = [], 0, [], json.load(open(f'{W}/albedo.json')); spec = {}
def put(a):
    global off
    b = a.tobytes(); buf.append(b); o = off; off += len(b); return [o, a.size]
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
img = lambda t: f"{S}/" + j['images'][j['textures'][t['index']]['source']]['uri']
L0 = [np.inf] * 3
for k, m in enumerate(j['materials']):
    P, N, U, I, b = [], [], [], [], 0
    for q in j['meshes'][0]['primitives']:
        if q['material'] != k: continue
        A = q['attributes']; p = acc(A['POSITION']); P.append(p * K); N.append(acc(A['NORMAL'])); u = acc(A['TEXCOORD_0']).copy(); u[:, 1] = 1 - u[:, 1]; U.append(u); I.append(acc(q['indices']).astype(np.uint32).reshape(-1, 3) + b); b += len(p)
    P, N, U, I = (np.concatenate(x) for x in (P, N, U, I)); t = P[I]; ar = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2
    cut = m.get('alphaMode') == 'MASK'; med = float(ar.sum() / len(ar)); vtx = bool(cut or med < .012); name = f'sp{k}'
    parts.append(dict(mat=name, vtx=vtx, collide=not cut, cast=True, vis=True, far=False, cut=cut, two=bool(m.get('doubleSided')), p=put(P.astype(np.float32)), n=put(N.astype(np.float32)), u=put(U.astype(np.float32)), c=put(np.tile(np.float32([1, 1, 1, 0]), (len(P), 1))), i=put(I.ravel())))
    pb = m['pbrMetallicRoughness']; c = cv2.imread(img(pb['baseColorTexture']), -1); c = c if c.ndim == 3 else cv2.cvtColor(c, cv2.COLOR_GRAY2BGR); rg = m['pbrMetallicRoughness'].get('metallicRoughnessTexture'); rr = cv2.imread(img(rg)) if rg else None
    rough = float(rr[..., 1].mean() / 255) if rr is not None else .9; metal = float(rr[..., 0].mean() / 255) if rr is not None else 0
    a = c[..., 3:4] / 255. if c.shape[2] == 4 else None; col = lin(c[..., :3] / 255.); w = a if a is not None else 1; mean = (col * w).sum((0, 1)) / (w.sum() if a is not None else col.shape[0] * col.shape[1]); alb[name] = [round(float(x), 3) for x in mean[::-1]]
    if a is not None:   # под прозрачным — цвет листа, чтобы не было тёмной каймы
        x = c[..., :3].astype(np.float32) * a; w2 = a.astype(np.float32); o = x.copy(); ow = w2.copy()
        for s in (2, 6, 20, 60): bx = cv2.GaussianBlur(x, (0, 0), s); bw = cv2.GaussianBlur(w2, (0, 0), s)[..., None]; mk = ow < .5; o = np.where(mk, bx / np.maximum(bw, 1e-4), o / np.maximum(ow, 1e-4) * ow + 0 * bx); ow = np.where(mk & (bw > .02), 1, ow)
        c = np.dstack([np.where(a > .5, c[..., :3], np.clip(o, 0, 255)).astype(np.uint8), c[..., 3]])
    n = cv2.imread(img(m['normalTexture'])) if 'normalTexture' in m else None
    for sz, d in ((1024, ''), (512, 's/')):
        r = lambda x: cv2.resize(x, (min(sz, x.shape[1]), min(sz, x.shape[0])), interpolation=cv2.INTER_AREA); cv2.imwrite(f'{OUT}/{d}{name}.webp', r(c), [cv2.IMWRITE_WEBP_QUALITY, 82])
        if n is not None: cv2.imwrite(f'{OUT}/{d}{name}_n.webp', r(n), [cv2.IMWRITE_WEBP_QUALITY, 78])
    s = dict(r=round(rough, 2)); s.update(dict(m=round(metal * .6, 2)) if metal > .1 else {}); s.update(dict(cut=True, two=True) if cut else {}); s.update(dict(nn=None) if n is None else {}); spec[name] = s
    print(name, len(I), 'ср.площадь %.4f' % med, 'вершины' if vtx else 'карта', alb[name], s, P.min(0).round(1), P.max(0).round(1), 'uv', U.min(0).round(1), U.max(0).round(1))
# кованые фонари в галереях обоих этажей и на торцах двора
def frustum(x, z, y0, r0, y1, r1, n=8, turn=0.):
    a = np.arange(n + 1) / n * 2 * np.pi + turn; P, N, I = [], [], []; s = (r0 - r1) / (y1 - y0); m = 0
    for k in range(n):
        q = (a[k], a[k + 1]); v = [(x + np.cos(q[0]) * r0, y0, z + np.sin(q[0]) * r0), (x + np.cos(q[1]) * r0, y0, z + np.sin(q[1]) * r0), (x + np.cos(q[1]) * r1, y1, z + np.sin(q[1]) * r1), (x + np.cos(q[0]) * r1, y1, z + np.sin(q[0]) * r1)]
        P += v; N += [(np.cos(t), s, np.sin(t)) for t in (q[0], q[1], q[1], q[0])]; I += [(m, m + 2, m + 1), (m, m + 3, m + 2)]; m += 4
    for y, r, sg in ((y0, r0, -1), (y1, r1, 1)):
        P += [(x, y, z)] + [(x + np.cos(t) * r, y, z + np.sin(t) * r) for t in a]; N += [(0, sg, 0)] * (n + 2); I += [(m, m + 1 + k, m + 2 + k) if sg < 0 else (m, m + 2 + k, m + 1 + k) for k in range(n)]; m += n + 2
    return P, N, I
def add(mat, L, col):
    P, N, I, b = [], [], [], 0
    for p, n, i in L: P += p; N += n; I += [(x + b, y + b, z + b) for x, y, z in i]; b += len(p)
    P, N, I = np.float32(P), np.float32(N), np.uint32(I); N /= np.linalg.norm(N, axis=1, keepdims=True)
    parts.append(dict(mat=mat, vtx=True, collide=False, cast=mat != 'glow', vis=True, far=False, p=put(P), n=put(N), u=put(np.zeros((len(P), 2), np.float32)), c=put(np.tile(np.float32([*col, 0]), (len(P), 1))), i=put(I.ravel())))
lamps, iron, glow = [], [], []
S0 = [(-9.45 + 2.73 * k, z, y) for y in (3.02, 6.82) for z in (-3.65, 3.05) for k in range(8)] + [(x, -.3, y) for x in (-10.0, 8.9) for y in (3.0, 6.85)]
for x, z, c in S0:
    y = c - .62; iron += [frustum(x, z, y + .36, .006, c + .05, .006, 4), frustum(x, z, y + .27, .115, y + .36, .02, 6), frustum(x, z, y + .255, .125, y + .27, .125, 6), frustum(x, z, y - .02, .07, y, .085, 6), frustum(x, z, y - .06, .012, y - .02, .03, 6)]
    iron += [frustum(x + np.cos(t) * .098, z + np.sin(t) * .098, y, .006, y + .26, .006, 4) for t in np.arange(6) / 6 * 2 * np.pi]; glow.append(frustum(x, z, y + .01, .05, y + .2, .06, 6)); lamps.append(dict(p=[float(x), float(y + .1), float(z)], c=[1, .81, .6], i=3.2))
add('plain', iron, (.045, .04, .035)); add('glow', glow, (1, 1, 1))
# точки обзора: нижний двор, галереи обоих этажей, под крышей
eyes = [[x, y, z] for y in (1.65, 5.0) for x in np.arange(-10.8, 9.8, 1.2) for z in np.arange(-4.6, 4.3, 1.2)] + [[x, y, z] for y in (3.2, 7) for x in np.arange(-9, 9, 2.5) for z in (-1.5, 0, 1)]
json.dump(dict(parts=parts, models=[], eyes=[[float(x) for x in e] for e in eyes], lamps=lamps, cfg=dict(bounce=1.45, lift=.62, sun=[.25, 1, .12], esun=[4.6, 4.15, 3.5], ground=[.3, .27, .22])), open(f'{W}/sponza.json', 'w')); open(f'{W}/sponza.bin', 'wb').write(b''.join(buf)); json.dump(alb, open(f'{W}/albedo.json', 'w'), indent=0)
print('SPEC', json.dumps(spec).replace('"', '').replace('null', 'null'))
