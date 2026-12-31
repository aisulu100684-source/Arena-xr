#!/usr/bin/env python3
"""Карта + просчитанный свет → сжатый файл для игры:  python pack.py <карта> <папка> <куда> [lite]
lite — ещё и облегчённая сборка для слабых телефонов (<карта>-lite.glb, -sun-l, -gi-l): нужна видимость из pvs.py.
<карта>.glb (сетка кусками по 28 м, meshopt), <карта>-sun*.webp (солнце), <карта>-gi*.webp (рассеянный свет)."""
import sys, json, subprocess, os
import numpy as np, cv2
NAME, W, OUT = sys.argv[1:4]; LITE = 'lite' in sys.argv[4:]; HERE = os.path.dirname(os.path.abspath(__file__))
D = np.load(f'{W}/{NAME}_mesh.npz'); J = json.load(open(f'{W}/{NAME}.json')); parts = J['parts']
P, N, U, C, I, TM, UV2, lmT, good, dist, vmap, Ev, Sv = (D[k] for k in ('P', 'N', 'U', 'C', 'I', 'TM', 'UV2', 'lmT', 'good', 'dist', 'vmap', 'Ev', 'Sv'))
if os.path.exists(f'{W}/{NAME}_pvs.npz') and os.path.getmtime(f'{W}/{NAME}_pvs.npz') > os.path.getmtime(f'{W}/{NAME}_mesh.npz'): dist[np.load(f'{W}/{NAME}_pvs.npz')['extra']] = 15   # грани, которые всё-таки видно (pvs.py)
B = C[:, 3] if C.shape[1] > 3 else np.zeros(len(C), np.float32); C = C[:, :3]
FAR = np.array([p['far'] for p in parts])[TM]; COL = np.array([p['collide'] for p in parts])[TM]; # мелочь без текстуры, освещённая по вершинам, — одним материалом: меньше вызовов отрисовки
MAT = np.array(['flat' if p['vtx'] and p['mat'] in ('plain', 'leafy', 'cloth', 'dark', 'glass') else p['mat'] for p in parts])
# ---------- свет: корень из яркости, 8 бит ----------
G = np.load(f'{W}/{NAME}_gi.npz'); gi = G['gi'].astype(np.float32); LIFT = J['cfg'].get('lift', 1.0)
def lift(e):   # тёмные места светлее, как привыкает глаз; оттенок сохраняется
    L = np.maximum(e.max(-1, keepdims=True), 1e-4); return e * np.clip(L, .004, 1.) ** (LIFT - 1) if LIFT != 1 else e
gi, Ev = lift(gi), lift(Ev); top = float(np.clip(np.percentile(gi[G['ok']], 99.8), .5, 3.5))   # ярче — только у самых фонарей
den = f'{W}/{NAME}_gi_dn.npy'
if os.path.exists(den): gi = np.load(den)
q8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
im = q8(np.sqrt(np.clip(gi / top, 0, 1)))[..., ::-1]; sun = cv2.imread(f'{W}/{NAME}_sun.png', 0); r = im.shape[0]
wq = lambda f, a, q: cv2.imwrite(f, a, [cv2.IMWRITE_WEBP_QUALITY, q])
if not LITE:
    wq(f'{OUT}/{NAME}-gi.webp', im, 90); wq(f'{OUT}/{NAME}-gi-s.webp', cv2.resize(im, (r // 2, r // 2), interpolation=cv2.INTER_AREA), 90)
    wq(f'{OUT}/{NAME}-sun.webp', sun, 82); wq(f'{OUT}/{NAME}-sun-s.webp', cv2.resize(sun, (sun.shape[0] // 2,) * 2, interpolation=cv2.INTER_AREA), 84)
if LITE: exec(compile(open(f'{HERE}/lite.py').read(), 'lite.py', 'exec')); sys.exit()
# ---------- сетка ----------
keep = good & (FAR | (dist < 1e8)); cen = P[I].mean(1); cnt = np.bincount(TM[keep], minlength=len(parts)); big = np.zeros(len(MAT)); [big.__setitem__(MAT == m, cnt[MAT == m].sum()) for m in set(MAT)]
CS = np.where(big[TM] > 9000, 28., 56.); chunk = np.where(FAR, 0, (np.floor((cen[:, 0] + 224) / CS) * 64 + np.floor((cen[:, 2] + 224) / CS)).astype(int))   # крупно поделённые куски — меньше вызовов отрисовки
mode = np.where(FAR, 2, np.where(lmT, 0, 1)); key = TM * 0; mid = np.unique(MAT, return_inverse=True)[1][TM]; key = mid * 1000000 + mode * 100000 + chunk
span = float(max(abs(P[I[good & ~FAR]]).max() * 1.02, 1)); sfar = float(abs(P).max() * 1.02); buf, off, meshes = [], 0, []
def put(a):
    global off
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); buf.append(b); o = off; off += len(b); return o
for k in np.unique(key[keep]):
    t = np.nonzero(keep & (key == k))[0]; vi = I[t].ravel(); m = mode[t[0]]; s = sfar if m == 2 else span; name = str(MAT[TM[t[0]]])
    u = U[vi].reshape(-1, 3, 2).copy(); u -= np.floor(u.mean(1, keepdims=True) + .5) if name not in ('decal', 'sign', 'rug', 'leaf', 'props', 'fabric') else 0; u = u.reshape(-1, 2)
    pos = np.round(P[vi] / s * 32767).astype(np.int16); nor = np.round(N[vi] / np.maximum(np.linalg.norm(N[vi], axis=1, keepdims=True), 1e-9) * 127).astype(np.int8); uv = np.clip(np.round(u * 1024), -32768, 32767).astype(np.int16)
    tint = np.concatenate([q8(C[vi] / 1.25), q8(B[vi])[:, None]], 1)
    if m == 0: ex = np.round(np.clip(UV2[t].reshape(-1, 2), 0, 1) * 65535).astype(np.uint16)
    elif m == 1: vm = vmap[vi]; ex = np.concatenate([q8(np.sqrt(np.clip(Ev[vm] / top, 0, 1))), q8(Sv[vm])[:, None]], 1)
    else: ex = np.zeros((len(vi), 0), np.uint8)
    row = np.concatenate([pos.view(np.uint8).reshape(len(vi), -1), nor.view(np.uint8), uv.view(np.uint8).reshape(len(vi), -1), tint, ex.view(np.uint8).reshape(len(vi), -1)], 1); row = np.ascontiguousarray(row)
    _, f, inv = np.unique(row.view([('', row.dtype, row.shape[1])]).ravel(), return_index=True, return_inverse=True); pad = lambda a, n: np.concatenate([a, np.zeros((len(a), n), a.dtype)], 1)
    e = dict(mat=name, mode=int(m), n=len(f), cast=bool(parts[TM[t[0]]]['cast']), scale=s, pos=put(pad(pos[f], 1)), nor=put(pad(nor[f], 1)), uv=put(uv[f]), tint=put(tint[f]), idx=put(inv.astype(np.uint32)), ni=len(inv))
    if m == 0: e['uv2'] = put(ex[f])
    if m == 1: e['light'] = put(ex[f])
    meshes.append(e)
# столкновения: видимое и невидимое, что останавливает игрока и пули; одинаковые точки склеены
ct = np.nonzero(COL)[0]; pos = np.round(P[I[ct]].reshape(-1, 3) / span * 32767).astype(np.int16); up, inv = np.unique(pos, axis=0, return_inverse=True); tr = inv.reshape(-1, 3); tr = tr[(tr[:, 0] != tr[:, 1]) & (tr[:, 1] != tr[:, 2]) & (tr[:, 0] != tr[:, 2])]
meshes.append(dict(mat='collide', mode=3, n=len(up), scale=span, pos=put(np.concatenate([up, np.zeros((len(up), 1), np.int16)], 1)), idx=put(tr.astype(np.uint32)), ni=tr.size))
json.dump(dict(meshes=meshes, giMax=top), open(f'{W}/{NAME}_pack.json', 'w')); open(f'{W}/{NAME}_pack.bin', 'wb').write(b''.join(buf))
print(NAME, 'сеток', len(meshes), 'треугольников', sum(e['ni'] for e in meshes[:-1]) // 3, 'столкновений', len(tr), 'яркость до %.2f' % top)
subprocess.run(['node', f'{HERE}/pack.mjs', f'{W}/{NAME}_pack', f'{OUT}/{NAME}.glb'], check=True)
