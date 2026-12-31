#!/usr/bin/env python3
"""Что видно из каждого места карты (для облегчённой сборки):  python pvs.py <карта> <папка>
Карта делится на клетки, где может быть камера; из точек каждой клетки пускаются лучи во все стороны и прицельно в мелкие
куски. Итог — <карта>_pvs.npz: клетки и для каждой список видимых кусочков (материал × квадрат 7 м)."""
import sys, json, time
import numpy as np
from multiprocessing import Pool
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
NAME, W = sys.argv[1:3]; T0 = time.time(); log = lambda *a: print('%5.1f' % (time.time() - T0), *a, flush=True)
D = np.load(f'{W}/{NAME}_mesh.npz'); J = json.load(open(f'{W}/{NAME}.json')); parts = J['parts']
P, I, TM, lmT, good, dist = (D[k] for k in ('P', 'I', 'TM', 'lmT', 'good', 'dist')); fl = lambda k: np.array([bool(p.get(k)) for p in parts])[TM]
FAR, CAST = fl('far'), fl('cast'); MATN = [p['mat'] for p in parts]; por = np.array([m in ('leaf', 'leafy', 'sign', 'decal', 'glass', 'water') or bool(p.get('cut')) for m, p in zip(MATN, parts)])[TM]
keep = good & (FAR | (dist < 1e8)); tri = P[I]; cen = tri.mean(1); FINE = 7.
CELL = np.float32([2.5, 2., 2.5]) if NAME in ('sands', 'caravan') else np.float32([1.6, 1.6, 1.6])
ang = np.floor((np.arctan2(cen[:, 2], cen[:, 0]) / 6.2832 + .5) * 8).clip(0, 7).astype(np.int64)
cl = np.where(FAR, 900000 + ang, np.floor((cen[:, 0] + 224) / FINE).astype(np.int64) * 64 + np.floor((cen[:, 2] + 224) / FINE).astype(np.int64)); mode = np.where(FAR, 2, np.where(lmT, 0, 1))
uk, cid = np.unique((TM.astype(np.int64) * 3 + mode) * 1000000 + cl, return_inverse=True); cid = cid.reshape(-1); used = np.zeros(len(uk), bool); used[cid[keep]] = True
sol = np.nonzero(good & ~por & (CAST | FAR))[0]; oth = np.nonzero(keep & (por | ~(CAST | FAR)))[0]
S1 = rtcs.EmbreeScene(); TriangleMesh(S1, tri[sol].astype(np.float32)); S2 = rtcs.EmbreeScene() if len(oth) else None
if S2 is not None: TriangleMesh(S2, tri[oth].astype(np.float32))
EY = np.float32(J['eyes'])
# клетки: вокруг точек обзора, от присяда до прыжка с ящика
c = set()
for e in EY:
    for dx in (-1.1, 0, 1.1):
        for dz in (-1.1, 0, 1.1):
            for dy in (-1.1, 0, 1., 2.4): c.add(tuple(np.floor((e + np.float32([dx, dy, dz])) / CELL).astype(int)))
CELLS = np.array(sorted(c)); g = np.array([[x, y, z] for x in (.01, .5, .99) for y in (.02, .5, .98) for z in (.01, .5, .99)], np.float32)
def los(o, p):   # видно ли точку p из точки o
    v = p - o; L = np.linalg.norm(v, axis=1); return S1.run(o.astype(np.float32), (v / np.maximum(L, 1e-5)[:, None]).astype(np.float32), query='DISTANCE') > L + .02
# точки, куда может попасть камера: сначала видимые из точек обзора, потом — видимые из уже найденных (так заходим за углы)
rg0 = np.random.default_rng(7); NP_ = len(g) + 110; PT = np.concatenate([np.repeat(g[None], len(CELLS), 0), (.5 - .5 * np.cos(np.pi * rg0.random((len(CELLS), 110, 3)))).astype(np.float32)], 1); PT = ((CELLS[:, None] + PT) * CELL).astype(np.float32).reshape(-1, 3); PC = np.repeat(np.arange(len(CELLS)), NP_)
from scipy.spatial import cKDTree
OKP = np.zeros(len(PT), bool); src = EY
for hop in range(4):
    rest = np.nonzero(~OKP)[0]; dd, ix = cKDTree(src).query(PT[rest], k=min(16 if hop else 24, len(src)), distance_upper_bound=5.5 if not hop else 2.6); q, w = np.nonzero(np.isfinite(dd)); ok = los(src[ix[q, w]], PT[rest[q]]); new = np.unique(rest[q[ok]]); OKP[new] = True; src = PT[OKP]
    if not len(new): break
def views(k): return PT[k * NP_:(k + 1) * NP_][OKP[k * NP_:(k + 1) * NP_]]
n = 2600; i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** .5) * i; FIB = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1).astype(np.float32)
# прицельные точки: у каждого кусочка до 40 точек на его треугольниках
rg = np.random.default_rng(5); TP, TC = [], []; ordr = np.argsort(cid[keep], kind='stable'); kt = np.nonzero(keep)[0][ordr]; st = np.searchsorted(cid[kt], np.arange(len(uk))); en = np.searchsorted(cid[kt], np.arange(len(uk)), side='right')
GN = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); ar = np.linalg.norm(GN, axis=1); GN = GN / np.maximum(ar, 1e-12)[:, None]
for q in np.nonzero(used)[0]:
    t = kt[st[q]:en[q]]; w = ar[t] ** .5; t = rg.choice(t, 40, p=w / w.sum()); b = rg.dirichlet((1, 1, 1), 40).astype(np.float32); TP.append((tri[t] * b[..., None]).sum(1)); TC.append(np.full(40, q))
TP, TC = np.concatenate(TP).astype(np.float32), np.concatenate(TC); TFAR = uk[TC] % 1000000 >= 900000
def cell(k):
    v = views(k)
    if not len(v): return None
    r = np.random.default_rng(1000 + k); s = np.zeros(len(uk), bool); lost = []; a = r.random() * 6.28; ca, sa = np.cos(a), np.sin(a)
    for j, p in enumerate(v):
        a += 2.4; R = np.float32([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]); d = np.ascontiguousarray(FIB @ R, np.float32); o = np.tile(p, (n, 1)).astype(np.float32)
        h = S1.run(o, d, output=1); hp, hd = h['primID'], np.where(h['primID'] < 0, 1e9, h['tfar']); ht = sol[hp[hp >= 0]]; s[cid[ht]] = True; q = ~keep[ht]
        if q.any(): q &= (GN[ht] * d[hp >= 0]).sum(1) < -1e-3; lost.append(ht[q])   # видна, но при сборке была выброшена как невидимая
        if S2 is not None:
            m = np.arange(n); base = np.zeros(n, np.float32)
            for _ in range(3):
                h2 = S2.run(o[m] + d[m] * base[m][:, None], d[m], output=1); q = (h2['primID'] >= 0) & (h2['tfar'] + base[m] < hd[m] + .06)
                if not q.any(): break
                s[cid[oth[h2['primID'][q]]]] = True; base[m[q]] += h2['tfar'][q] + .01; m = m[q]
    for rep in range(26):
        t = np.nonzero(~s[TC])[0]; o = v[r.integers(0, len(v), len(t))]; w = TP[t] - o; L = np.linalg.norm(w, axis=1); f = (L < 130) | TFAR[t]; t, o, w, L = t[f], o[f], w[f], L[f]
        if not len(t): break
        h = S1.run(o.astype(np.float32), (w / np.maximum(L, 1e-4)[:, None]).astype(np.float32), query='DISTANCE'); s[TC[t[h > L - .04]]] = True
    return np.packbits(s), np.unique(np.concatenate(lost)) if lost else np.zeros(0, np.int64)
def reach():   # точки, где камера бывает на самом деле: не выше прыжка с ящика
    p = PT[OKP]; near = cKDTree(EY[:, [0, 2]]).query_ball_point(p[:, [0, 2]], 1.6); top = np.array([EY[q, 1].max() if len(q) else -99 for q in near]); p = p[p[:, 1] < top + 2.6]
    h = S1.run(p.astype(np.float32), np.tile(np.float32([[0, -1, 0]]), (len(p), 1)), query='DISTANCE'); return p[h < 2.7]   # под ногами — пол или ящик, запас на прыжок
def confirm(a):   # видна ли грань хоть из одной такой точки
    ts, LP = a; r = np.random.default_rng(int(ts[0])); tr = cKDTree(LP); see = np.zeros(len(ts), bool); two = np.abs(GN[ts]).sum(1) == 0
    for w in ((1/3, 1/3, 1/3), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8), (.48, .48, .04), (.04, .48, .48), (.48, .04, .48)):
        m = np.nonzero(~see)[0]
        if not len(m): break
        q = (tri[ts[m]] * np.float32(w)[None, :, None]).sum(1) + GN[ts[m]] * .01; ix = np.concatenate([tr.query(q, k=min(60, len(LP)))[1], r.integers(0, len(LP), (len(m), 160))], 1); v = LP[ix] - q[:, None]; f = (v * GN[ts[m]][:, None]).sum(-1) > 0; i, j = np.nonzero(f)
        if len(i): see[m[i[los(q[i], LP[ix[i, j]])]]] = True
    return ts[see]
if __name__ == '__main__' and 'refilter' in sys.argv:   # только перепроверить грани уже готового расчёта
    Z = dict(np.load(f'{W}/{NAME}_pvs.npz')); LP = reach(); e = Z['extra']
    with Pool(4) as p: e2 = np.concatenate(p.map(confirm, [(q, LP) for q in np.array_split(e, max(1, len(e) // 400)) if len(q)]))
    log('граней', len(e), '→', len(e2), 'площадь %.1f м²' % (ar[e2].sum() / 2)); Z['extra'] = e2; np.savez_compressed(f'{W}/{NAME}_pvs.npz', **Z)
elif __name__ == '__main__':
    log('клеток', len(CELLS), 'кусочков', used.sum())
    with Pool(4) as p: R = p.map(cell, range(len(CELLS)), chunksize=8)
    extra = np.unique(np.concatenate([r[1] for r in R if r is not None])); R = [None if r is None else r[0] for r in R]; LP = reach()
    if len(extra):
        with Pool(4) as p: extra = np.concatenate(p.map(confirm, [(q, LP) for q in np.array_split(extra, max(1, len(extra) // 400))]))
    log('граней вернуть', len(extra), 'площадь %.1f м²' % (ar[extra].sum() / 2))
    # мало точек в клетке — добавляем то, что видно соседям
    at = {tuple(c): k for k, c in enumerate(CELLS)}; few = [k for k, r in enumerate(R) if r is not None and len(views(k)) < 24]; R0 = list(R)
    for k in few:
        for d in ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, 1, 0), (0, -1, 0)):
            q = at.get(tuple(CELLS[k] + np.array(d)))
            if q is not None and R0[q] is not None: R[k] = R[k] | R0[q]
    ok = [k for k, r in enumerate(R) if r is not None]; V = np.stack([R[k] for k in ok]); C = CELLS[ok]; u = np.unpackbits(V, axis=1)[:, :len(uk)]; log('клеток с малым числом точек', len(few))
    log('клеток с обзором', len(ok), 'видно в среднем %.0f%% кусочков' % (100 * u.sum(1).mean() / used.sum()))
    np.savez_compressed(f'{W}/{NAME}_pvs.npz', cells=C, size=CELL, vis=V, cid=cid, n=len(uk), used=used, extra=extra)
