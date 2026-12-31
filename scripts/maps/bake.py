#!/usr/bin/env python3
"""Расчёт света карты: солнце с точными тенями, небо, фонари и отражённый свет (излучательность с перебросом луча).
  python bake.py <карта> <папка> [--res 4096] [--spp 96] [--fast]
Читает <карта>.json/.bin (dump.mjs), пишет <карта>_geo.json/.bin (куски сетки с uv2 и светом в вершинах),
<карта>_sun.png (доля видимого солнца) и <карта>_gi.npy → png (рассеянный свет)."""
import sys, json, time, os
import numpy as np
from multiprocessing import Pool
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
import cv2

A = [a for a in sys.argv[1:] if not a.startswith('--')]; OPT = dict(a[2:].split('=') if '=' in a else (a[2:], '1') for a in sys.argv[1:] if a.startswith('--'))
NAME, W = A[0], A[1]; FAST = 'fast' in OPT
RES = int(OPT.get('res', 2048 if FAST else 4096)); GRES = RES // 2; SPP = int(OPT.get('spp', 24 if FAST else 128)); NP = 4
T0 = time.time(); log = lambda *a: print('%5.1f' % (time.time() - T0), *a, flush=True)
J = json.load(open(f'{W}/{NAME}.json')); BIN = open(f'{W}/{NAME}.bin', 'rb').read(); C = J['cfg']; ALB = json.load(open(f'{W}/albedo.json')) if os.path.exists(f'{W}/albedo.json') else {}
arr = lambda r, t, k: np.frombuffer(BIN, t, r[1], r[0]).reshape(-1, k)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

# ---------- все треугольники одним списком ----------
P, N, U, Cc, I, TM, meta = [], [], [], [], [], [], J['parts']; base = 0
for k, p in enumerate(meta):
    a = arr(p['p'], np.float32, 3); P.append(a); N.append(arr(p['n'], np.float32, 3)); U.append(arr(p['u'], np.float32, 2)); Cc.append(arr(p['c'], np.float32, 4))
    i = arr(p['i'], np.uint32, 3).astype(np.int64) + base; I.append(i); TM.append(np.full(len(i), k)); base += len(a)
P, N, U, Cc, I, TM = map(np.concatenate, (P, N, U, Cc, I, TM))
fl = lambda key: np.array([bool(p.get(key)) for p in meta]); VIS, CAST, FAR, VTX = fl('vis')[TM], fl('cast')[TM], fl('far')[TM], fl('vtx')[TM]
MAT = [p['mat'] for p in meta]; TWO = np.array([m in ('fabric', 'leafy', 'cloth') or bool(p.get('two')) for m, p in zip(MAT, meta)])[TM]
tri = P[I]; e1, e2 = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]; cr = np.cross(e1, e2); area = np.linalg.norm(cr, axis=1) / 2; gn = unit(cr)
good = (area > 1e-7) & VIS; log('треугольников', len(I), 'видимых', good.sum())
SUN = unit(np.float32(C.get('sun', [0.62, 1, 0.42]))); ESUN = np.float32(C.get('esun', [3.6, 3.05, 2.35]))
SKYT, SKYH, GND = (np.float32(C.get(k, d)) for k, d in (('skyTop', [0.24, 0.42, 0.85]), ('skyHor', [0.80, 0.86, 0.92]), ('ground', [0.55, 0.44, 0.30])))
SKYK = C.get('skyK', 1.0)
def sky(d):
    h = np.clip(d[:, 1:2], 0, 1) ** 0.55; c = SKYH * (1 - h) + SKYT * h
    s = np.clip(d @ SUN, 0, 1)[:, None]; c = c + np.float32([1, .82, .6]) * (s ** 8 * 0.5)   # ореол вокруг солнца
    return np.where(d[:, 1:2] < 0, GND, c) * SKYK
if os.path.exists(f'{W}/{NAME}_sky.npy'):
    SKYIMG = np.load(f'{W}/{NAME}_sky.npy').astype(np.float32); sh, sw = SKYIMG.shape[:2]
    def sky(d):
        u = (np.arctan2(d[:, 2], d[:, 0]) / (2 * np.pi) + 0.5) * sw; v = np.arccos(np.clip(d[:, 1], -1, 1)) / np.pi * sh
        return np.where(d[:, 1:2] < 0, GND, SKYIMG[np.clip(v, 0, sh - 1).astype(int), np.clip(u, 0, sw - 1).astype(int)] * SKYK)

# ---------- сцена для лучей: всё, кроме листвы; листва — отдельно и дырявая ----------
LEAF = np.array([m == 'leaf' or bool(p.get('cut')) for m, p in zip(MAT, meta)])[TM]
solid = np.nonzero(good & ~LEAF & (CAST | FAR))[0]; leaf = np.nonzero(good & LEAF)[0]
S1 = rtcs.EmbreeScene(); TriangleMesh(S1, tri[solid].astype(np.float32))
S2 = None
if len(leaf): S2 = rtcs.EmbreeScene(); TriangleMesh(S2, tri[leaf].astype(np.float32))
LEAFT = 0.55   # доля света сквозь один лист пальмы
def sunvis(o, d, rng):
    h = S1.run(o, d, query='OCCLUDED') < 0; h = h if h.dtype == bool else h
    if S2 is not None:
        l = S2.run(o, d, query='OCCLUDED') >= 0; h &= ~(l & (rng.random(len(o)) > LEAFT * 0.6))
    return h

# ---------- насколько подробно освещать: по расстоянию до ближайшей точки, откуда грань видно ----------
EY = np.float32(J['eyes']); rg = np.random.default_rng(1)
def seen(ch):
    c = tri[ch].mean(1); best = np.full(len(ch), 1e9, np.float32); r = np.random.default_rng(int(ch[0]))
    for wgt in ((1/3, 1/3, 1/3), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7), (.94, .03, .03), (.03, .94, .03), (.03, .03, .94), (.49, .49, .02), (.02, .49, .49), (.49, .02, .49)):
        if wgt[0] == .94: far_only = best > 1e8
        pt = (tri[ch] * np.float32(wgt)[None, :, None]).sum(1) + gn[ch] * 0.02
        d2 = ((pt[:, None] - EY[None]) ** 2).sum(-1); K = min(48, len(EY)); idx = np.argpartition(d2, K - 1, axis=1)[:, :K]
        far = r.integers(0, len(EY), (len(ch), 40)); idx = np.concatenate([idx, far], 1)
        v = EY[idx] - pt[:, None]; L = np.linalg.norm(v, axis=-1); f = ((v * gn[ch][:, None]).sum(-1) > 0) | TWO[ch][:, None]
        f = f & (L < best[:, None]); f = f & far_only[:, None] if max(wgt) != .7 and wgt[0] != 1/3 else f; a, b = np.nonzero(f)
        if not len(a): continue
        dist = S1.run(pt[a].astype(np.float32), (v[a, b] / L[a, b][:, None]).astype(np.float32), query='DISTANCE'); ok = dist > L[a, b] - 0.05
        np.minimum.at(best, a[ok], L[a[ok], b[ok]])
    return best
ids = np.nonzero(good & ~FAR)[0]; dist = np.full(len(I), 1e9, np.float32)
with Pool(NP) as p: dist[ids] = np.concatenate(p.map(seen, np.array_split(ids, max(1, len(ids) // 1500))))
GR = np.array([m in ('pave', 'sand', 'floor', 'sp9') for m in MAT])[TM]; dist[GR & (dist > 1e8) & good & ~FAR] = 12   # землю не вырезаем
log('не видно никогда: %.0f%% площади' % (100 * area[ids][dist[ids] > 1e8].sum() / area[ids].sum()))

# ---------- развёртка: плоские куски ----------
q = np.round(P / 0.002).astype(np.int64); _, weld = np.unique(q, axis=0, return_inverse=True); weld = weld.reshape(-1); WI = weld[I]
lm = np.nonzero(good & ~VTX & ~FAR)[0]
edge = {}
for t in lm:
    a, b, c = WI[t]
    for x, y in ((a, b), (b, c), (c, a)): edge.setdefault((x, y) if x < y else (y, x), []).append(t)
CELL = 12.0; cen = tri.mean(1); big = np.floor(cen / CELL).astype(int); chart = np.full(len(I), -1, np.int64); CH = []; cosT = np.cos(np.radians(24))
for t in lm:
    if chart[t] >= 0: continue
    k = len(CH); st = [t]; chart[t] = k; mem = []; n0 = gn[t]; tm = TM[t]; b0 = tuple(big[t]) if area[t] < 40 else None
    while st:
        x = st.pop(); mem.append(x); a, b, c = WI[x]
        for e in ((a, b), (b, c), (c, a)):
            for y in edge[(e[0], e[1]) if e[0] < e[1] else (e[1], e[0])]:
                if chart[y] < 0 and TM[y] == tm and gn[y] @ n0 > cosT and (b0 is None or tuple(big[y]) == b0): chart[y] = k; st.append(y)
    CH.append(np.array(mem))
log('кусков', len(CH))
def axes(n):
    a = np.float32([0, 1, 0]) if abs(n[1]) < 0.9 else np.float32([1, 0, 0]); u = np.cross(a, n) if abs(n[1]) < 0.9 else a - n * (a @ n); u = u / np.linalg.norm(u); return u, np.cross(n, u)
CI = []   # (t-список, ось u, ось v, u0, v0, ширина, высота, вес)
for m in CH:
    n = (gn[m] * area[m][:, None]).sum(0); n /= np.linalg.norm(n); u, v = axes(n); p = tri[m].reshape(-1, 3); a, b = p @ u, p @ v
    d = dist[m].min(); w = 0.07 if d > 1e8 else float(np.clip(9.0 / max(d, 1e-3), 0.3, 1.0)) ; CI.append((m, u, v, a.min(), b.min(), np.ptp(a), np.ptp(b), w))
PAD = 4 * RES // 4096 if RES >= 4096 else 3
def pack(D):
    # куски по полкам, от высоких к низким; возвращает положение каждого или None
    sz = []
    for m, u, v, a0, b0, w, h, k in CI: d = D * k; sz.append((max(2, int(np.ceil(w * d)) + 1), max(2, int(np.ceil(h * d)) + 1)))
    o = sorted(range(len(sz)), key=lambda i: -min(sz[i])); x = y = sh = 0; pos = [None] * len(sz); shelves = []
    for i in o:
        w, h = sz[i]; rot = h > w; w, h = (h, w) if rot else (w, h); w += PAD * 2; h += PAD * 2; done = False
        if w > RES: return None
        for s in shelves[-60:] if len(shelves) > 60 else shelves:
            if s[2] + w <= RES and h <= s[1]: pos[i] = (s[2] + PAD, s[0] + PAD, rot); s[2] += w; done = True; break
        if not done:
            if y + h > RES: return None
            shelves.append([y, h, w]); pos[i] = (PAD, y + PAD, rot); y += h
    return pos
lo, hi = 2.0, 400.0
for _ in range(16):
    D = (lo * hi) ** 0.5
    if pack(D): lo = D
    else: hi = D
D = lo; POS = pack(D); log('плотность %.1f точек на метр' % D)
UV2 = np.zeros((len(I), 3, 2), np.float32)   # в точках карты
AXU, AXV = np.zeros((len(I), 3), np.float32), np.zeros((len(I), 3), np.float32)   # шаг в мире на одну точку
small = np.zeros(len(I), bool)
for (m, u, v, a0, b0, w, h, k), (x, y, rot) in zip(CI, POS):
    d = D * k; p = tri[m]; a, b = (p @ u - a0) * d + 0.5, (p @ v - b0) * d + 0.5; UV2[m] = np.stack([x + (b if rot else a), y + (a if rot else b)], -1)
    AXU[m], AXV[m] = (v / d, u / d) if rot else (u / d, v / d)
    if min(w, h) * d < 1.6 and max(w, h) < 1.2: small[m] = True   # тоньше полутора точек — свет в вершины
lmT = np.zeros(len(I), bool); lmT[lm] = True; lmT &= ~small

def raster(res):
    s = res / RES; ID = np.full((res, res), -1, np.int32); BC = np.zeros((res, res, 2), np.float32)
    for t in np.nonzero(lmT)[0]:
        a, b, c = UV2[t] * s; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 0.5).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 0.5).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, res), min(y1, res); gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        den = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(den) < 1e-9: continue
        l1 = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / den; l2 = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / den; l0 = 1 - l1 - l2
        L = [np.linalg.norm(q - r) / abs(den) * 0.75 for q, r in ((b, c), (c, a), (a, b))]   # запас в 3/4 точки: край куска тоже закрашен
        ins = (l0 > -L[0]) & (l1 > -L[1]) & (l2 > -L[2]); core = (l0 >= 0) & (l1 >= 0) & (l2 >= 0); sub = ID[y0:y1, x0:x1]; put = ins & ((sub < 0) | core)
        sub[put] = t; bs = BC[y0:y1, x0:x1]; bs[put] = np.stack([l1, l2], -1)[put]
    return ID, BC
def points(ID, BC):
    ys, xs = np.nonzero(ID >= 0); t = ID[ys, xs]; b = BC[ys, xs]; l = np.clip(np.stack([1 - b.sum(1), b[:, 0], b[:, 1]], 1), 0, 1); l /= l.sum(1, keepdims=True)
    return ys, xs, t, (tri[t] * l[..., None]).sum(1), unit((N[I[t]] * l[..., None]).sum(1))
IDg, BCg = raster(GRES); log('растр рассеянного света'); ygi, xgi, tgi, pgi, ngi = points(IDg, BCg); log('точек', len(tgi))
# вершины, у которых свет хранится в них самих
vT = np.nonzero(good & ~lmT & ~FAR)[0]; vi = np.unique(I[vT]); vmap = np.full(len(P), -1); vmap[vi] = np.arange(len(vi)); vtri = np.zeros(len(P), np.int64); vtri[I[vT].ravel()] = np.repeat(vT, 3)
pv, nv = P[vi] * 0.97 + tri[vtri[vi]].mean(1) * 0.03, unit(N[vi]); log('вершин со светом', len(vi))

# ---------- солнце ----------
SR = np.radians(C.get('sunSize', 0.45)); st, sb = (unit(x) for x in (np.cross(SUN, [0.3, 0.1, 1.0]), np.cross(SUN, np.cross(SUN, [0.3, 0.1, 1.0]))))
def sunjob(a):
    p, n, au, av, two, seed, spp = a; r = np.random.default_rng(seed); s = np.zeros(len(p), np.float32); face = (n @ SUN > 0.0) | two; ix = np.nonzero(face)[0]
    if not len(ix): return s
    for k in range(spp):
        j = r.random((len(ix), 2)) - 0.5; o = p[ix] + (au[ix] * j[:, :1] + av[ix] * j[:, 1:] if au is not None else 0) + n[ix] * 0.004 * np.sign(n[ix] @ SUN)[:, None] + SUN * 0.004
        a_, rr = r.random(len(ix)) * 6.2832, np.sqrt(r.random(len(ix))) * SR; d = SUN + (np.cos(a_) * rr)[:, None] * st + (np.sin(a_) * rr)[:, None] * sb
        s[ix] += sunvis(o.astype(np.float32), unit(d).astype(np.float32), r)
    return s / spp
def psun(p, n, au, av, two, spp, pool):
    L = np.array_split(np.arange(len(p)), max(1, len(p) // 200000)); return np.concatenate(pool.map(sunjob, [(p[l], n[l], None if au is None else au[l], None if av is None else av[l], two[l], k, spp) for k, l in enumerate(L)], chunksize=1))
with Pool(NP) as pool:
    k2 = RES / GRES; Sg = psun(pgi, gn[tgi], AXU[tgi] * k2, AXV[tgi] * k2, TWO[tgi], 8, pool); Sv = psun(pv, gn[vtri[vi]], None, None, TWO[vtri[vi]], 24, pool)
log('солнце (грубо)')
SUNIMG = np.zeros((GRES, GRES), np.float32); SUNIMG[ygi, xgi] = Sg

# ---------- отражённый свет ----------
alb = np.float32([ALB.get(m, {'leaf': [.12, .2, .06], 'pave': [.5, .42, .31], 'sand': [.6, .47, .3], 'wood': [.25, .16, .09], 'crate': [.3, .19, .1], 'metal': [.2, .12, .08]}.get(m, [.55, .43, .28])) for m in MAT])
TINT = np.clip(Cc[:, :3], 0, 1.2); LAMP = J['lamps']; alb = np.minimum(alb * C.get('bounce', 1.0), .85)
def direct(p, n, sunv, two):   # прямой свет в точке: солнце и фонари
    nl = n @ SUN; nl = np.where(two, abs(nl), np.clip(nl, 0, None)); return (sunv * nl)[:, None] * ESUN
def lampjob(a):
    p, n = a; e = np.zeros((len(p), 3), np.float32)
    for L in LAMP:
        v = np.float32(L['p']) - p; d2 = (v ** 2).sum(1); ix = np.nonzero((d2 < 150) & ((v * n).sum(1) > 0))[0]
        if not len(ix): continue
        d = np.sqrt(d2[ix]); vv = v[ix] / d[:, None]; h = S1.run((p[ix] + n[ix] * .004).astype(np.float32), vv.astype(np.float32), query='DISTANCE') > d - 0.17
        e[ix] += (h * (vv * n[ix]).sum(1) * L['i'] / (d2[ix] + .05) * np.clip(1 - d2[ix] / 150, 0, 1))[:, None] * np.float32(L['c'])
    return e
def hitE(tr, u, v, GI, GV):   # освещённость в точке попадания × цвет поверхности
    t = solid[tr]; l = np.stack([1 - u - v, u, v], 1); r = np.zeros((len(t), 3), np.float32); a = lmT[t]
    uv = (UV2[t[a]] * l[a][..., None]).sum(1) * (GRES / RES); r[a] = GI[np.clip(uv[:, 1], 0, GRES - 1).astype(int), np.clip(uv[:, 0], 0, GRES - 1).astype(int)]
    b = ~a & ~FAR[t]; r[b] = (GV[vmap[I[t[b]]]] * l[b][..., None]).sum(1); f = FAR[t]; r[f] = ESUN * np.clip(gn[t[f]] @ SUN, 0, 1)[:, None] + SKYH * .9
    return r * alb[TM[t]] * (TINT[I[t]] * l[..., None]).sum(1) / np.pi
G = {}
def gather(a):
    p, n, two, seed, spp = a; r = np.random.default_rng(seed); E = np.zeros((len(p), 3), np.float32); bad = np.zeros(len(p), np.float32); m = len(p)
    tx = unit(np.cross(n, np.where(abs(n[:, 1:2]) < .9, np.float32([[0, 1, 0]]), np.float32([[1, 0, 0]])))); ty = np.cross(n, tx); r0 = r.random((m, 2))
    o = (p + n * 0.006).astype(np.float32)
    for k in range(spp):
        u1, u2 = (r0[:, 0] + (k + .5) / spp) % 1, (r0[:, 1] + k * 0.6180339887) % 1   # равномерный узор со сдвигом
        q, ph = np.sqrt(u1), u2 * 6.2831853; d = (tx * (q * np.cos(ph))[:, None] + ty * (q * np.sin(ph))[:, None] + n * np.sqrt(1 - u1)[:, None]).astype(np.float32)
        h = S1.run(o, d, output=1); pr = h['primID']; miss = pr < 0; L = np.zeros((m, 3), np.float32); L[miss] = sky(d[miss]); y = np.nonzero(~miss)[0]
        if len(y):
            t = solid[pr[y]]; back = ((gn[t] * d[y]).sum(1) > 0) & ~TWO[t]; bad[y[back]] += 1; f = y[~back]; L[f] = hitE(pr[f], h['u'][f], h['v'][f], G['gi'], G['gv'])
        if S2 is not None:
            lf = S2.run(o, d, query='DISTANCE'); hl = lf < np.where(miss, 1e9, h['tfar']); L[hl] = L[hl] * LEAFT + np.float32([.05, .08, .02]) * (1 - LEAFT)
        E += L
    return E * np.pi / spp, bad / spp
def solve(p, n, two, spp, seed):
    L = np.array_split(np.arange(len(p)), max(1, len(p) // 60000))
    with Pool(NP) as pool: R = pool.map(gather, [(p[l], n[l], two[l], seed + k, spp) for k, l in enumerate(L)], chunksize=1)   # Pool создаётся после обновления G — рабочие видят новый свет
    return np.concatenate([r[0] for r in R]), np.concatenate([r[1] for r in R])
def fill(img, ok, it=24):   # закрасить пустоты и неверные точки соседними
    img = img * ok[..., None]; w = ok.astype(np.float32); K = np.ones((3, 3), np.float32)
    for _ in range(it):
        s = cv2.filter2D(img, -1, K, borderType=cv2.BORDER_CONSTANT); c = cv2.filter2D(w, -1, K, borderType=cv2.BORDER_CONSTANT); e = (w == 0) & (c > 0)
        if not e.any(): break
        img[e] = s[e] / c[e][:, None]; w[e] = 1
    return img
def toimg(E, bad): m = np.zeros((GRES, GRES, 3), np.float32); ok = np.zeros((GRES, GRES), bool); m[ygi, xgi] = E; ok[ygi, xgi] = bad < .35; return fill(m, ok), ok
sm = lambda t, nn: np.where((nn * gn[t]).sum(1)[:, None] > .2, nn, gn[t]).astype(np.float32)
ngi, nv = sm(tgi, ngi), sm(vtri[vi], nv)
with Pool(NP) as pool:
    ch = np.array_split(np.arange(len(pgi)), 32); Lg = np.concatenate(pool.map(lampjob, [(pgi[c], ngi[c]) for c in ch])); Lv = np.concatenate(pool.map(lampjob, [(pv[c], nv[c]) for c in np.array_split(np.arange(len(pv)), 8)]))
Dg, Dv = direct(pgi, ngi, Sg, TWO[tgi]) + Lg, direct(pv, nv, Sv, TWO[vtri[vi]]) + Lv
G['gi'], G['gv'] = toimg(Dg, np.zeros(len(Dg)))[0], Dv; log('фонари и прямой свет')
sub = np.arange(len(pgi))
for b in range(3):   # отражения: грубо, на прореженной сетке
    s = np.nonzero(((ygi + xgi * 3 + b) % 5) == 0)[0]; E, bad = solve(pgi[s], ngi[s], TWO[tgi[s]], 20, 1000 * b); Ev, _ = solve(pv, nv, TWO[vtri[vi]], 24, 5000 + 100 * b)
    m = np.zeros((GRES, GRES, 3), np.float32); ok = np.zeros((GRES, GRES), bool); m[ygi[s], xgi[s]] = E; ok[ygi[s], xgi[s]] = bad < .35; m = fill(m, ok, 6)
    d = np.zeros_like(m); d[ygi, xgi] = Dg; G['gi'], G['gv'] = d + m, Dv + Ev; log('отражение', b + 1, 'средний рассеянный %.2f' % E.mean())
E, bad = solve(pgi, ngi, TWO[tgi], SPP, 9000); Ev, bv = solve(pv, nv, TWO[vtri[vi]], 256 if not FAST else 48, 9900); log('рассеянный свет, лучей на точку', SPP)
E += Lg; Ev += Lv; GI, ok = toimg(E, bad)
if 'raw' not in OPT:
    import pyoidn; GI = np.clip(pyoidn.denoise(np.ascontiguousarray(GI.astype(np.float32)), filter_type='RTLightmap'), 0, None); log('шум убран')
np.savez_compressed(f'{W}/{NAME}_gi.npz', gi=GI.astype(np.float16), ok=ok, inside=IDg >= 0)
ID, BC = raster(RES); y, x, t, p, n = points(ID, BC)
with Pool(NP) as pool: S = psun(p, gn[t], AXU[t], AXV[t], TWO[t], 8 if FAST else 20, pool)
SI = np.zeros((RES, RES, 1), np.float32); SI[y, x, 0] = S
SI = fill(np.repeat(SI, 3, 2), ID >= 0, 6)[..., 0]; cv2.imwrite(f'{W}/{NAME}_sun.png', (np.clip(SI, 0, 1) * 255 + .5).astype(np.uint8)); log('солнце (точно)')
np.savez(f'{W}/{NAME}_mesh.npz', P=P, N=N, U=U, C=Cc, I=I, TM=TM, UV2=UV2 / RES, lmT=lmT, good=good, dist=dist, vmap=vmap, Ev=Ev, Sv=Sv, D=D)
log('готово')
