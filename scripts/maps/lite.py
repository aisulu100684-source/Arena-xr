# Облегчённая сборка карты для слабых телефонов (выполняется внутри pack.py lite).
# Картинка та же, а работы видеочипу меньше: сетка упрощена с погрешностью меньше точки экрана (отдельно для «близко», «средне», «далеко»),
# пятна потёртостей вложены в готовый свет, у каждого места карты есть список того, что оттуда видно.
import base64
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
V = np.load(f'{W}/{NAME}_pvs.npz'); cid = V['cid']; TS = 1.6   # предел оттенка в вершинах
MAC = cv2.imread(f'{OUT}/tex/macro.webp')[..., 2][::-1].astype(np.float32) / 255
def macro(p):   # то же, что в шейдере обычной сборки (mapmat.js)
    q = p * .043
    def s(u, v):
        x, y = u * 256 - .5, v * 256 - .5; x0, y0 = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); fx, fy = x - x0, y - y0; g = lambda i, j: MAC[(y0 + j) % 256, (x0 + i) % 256]
        return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy
    return .80 + .26 * s(q[:, 0] + q[:, 1], q[:, 2] + q[:, 1]) + .14 * s(q[:, 2] * 3.1 + q[:, 0] * 2.3, q[:, 1] * 3.1 + q[:, 0] * 2.3)
# ---------- свет с пятнами ----------
tri = P[I]; R2 = im.shape[0]; MI = np.zeros((R2, R2), np.float32)
for t in np.nonzero(lmT & good)[0]:
    a, b, c = UV2[t] * R2; x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c) - 1.5), 0).astype(int); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c) + 1.5), R2).astype(int)
    den = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(den) < 1e-9 or x1 <= x0 or y1 <= y0: continue
    gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); l1 = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / den; l2 = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / den; l0 = 1 - l1 - l2
    L = [np.linalg.norm(q - r_) / abs(den) for q, r_ in ((b, c), (c, a), (a, b))]; ins = (l0 > -1.5 * L[0]) & (l1 > -1.5 * L[1]) & (l2 > -1.5 * L[2]); core = (l0 >= -.01) & (l1 >= -.01) & (l2 >= -.01)
    sub = MI[y0:y1, x0:x1]; put_ = ins & ((sub == 0) | core)
    if put_.any(): sub[put_] = macro((tri[t][0] * l0[put_][:, None] + tri[t][1] * l1[put_][:, None] + tri[t][2] * l2[put_][:, None]).astype(np.float32))
MI[MI == 0] = 1; TOPL = top * 1.2
wq(f'{OUT}/{NAME}-gi-l.webp', q8(np.sqrt(np.clip(cv2.resize(np.clip(gi, 0, top) * MI[..., None], (R2 // 2,) * 2, interpolation=cv2.INTER_AREA) / TOPL, 0, 1)))[..., ::-1], 92)
wq(f'{OUT}/{NAME}-sun-l.webp', q8(cv2.resize(sun, (R2, R2), interpolation=cv2.INTER_AREA).astype(np.float32) / 255 * MI / 1.25), 88)
# ---------- куски ----------
keep = good & (FAR | (dist < 1e8)); cen = tri.mean(1); mode = np.where(FAR, 2, np.where(lmT, 0, 1)); mid = np.unique(MAT, return_inverse=True)[1][TM]
CSV, CSL = (float(x) for x in os.environ.get('CS', '28,56').split(',')); cs = np.where(mode == 1, CSV, CSL)
gridk = lambda c_: (np.floor((cen[:, 0] + 224) / c_) * 64 + np.floor((cen[:, 2] + 224) / c_)).astype(np.int64)
chunk = np.where(FAR, np.floor((np.arctan2(cen[:, 2], cen[:, 0]) / 6.2832 + .5) * 8).clip(0, 7).astype(np.int64) // 2, gridk(cs)); key = mid.astype(np.int64) * 1000000 + mode * 100000 + chunk
# редкие мелкие куски — к соседям покрупнее, чтобы не плодить вызовы отрисовки
for k in np.unique(key[keep & (mode == 1)]):
    q = key == k
    if (q & keep).sum() < 150: key[q] = mid[q].astype(np.int64) * 1000000 + 100000 + 50000 + gridk(np.full(len(cen), 28.))[q]
# листья: отдельные ромбы из двух треугольников — их упрощать нечем, идут как есть
_, wl = np.unique(np.round(P / .002).astype(np.int64), axis=0, return_inverse=True); T3 = wl.reshape(-1)[I]
_, cp = connected_components(coo_matrix((np.ones(len(T3) * 2), (np.r_[T3[:, 0], T3[:, 1]], np.r_[T3[:, 1], T3[:, 2]])), shape=(T3.max() + 1,) * 2)); cp = cp[T3[:, 0]]
LEAFY = np.array([p['mat'] == 'leafy' for p in parts])[TM] & (np.bincount(cp, minlength=cp.max() + 1)[cp] == 2)
span = float(max(abs(P[I[good & ~FAR]]).max() * 1.02, 1)); sfar = float(abs(P).max() * 1.02); buf, off, meshes, sets = [], 0, [], []
def put(a):
    global off
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); buf.append(b); o = off; off += len(b); return o
def rows(t, m, s, name):
    if not len(t): return np.zeros((0, 17 if m == 2 else 21), np.uint8)
    vi = I[t].ravel(); u = U[vi].reshape(-1, 3, 2).copy(); u -= np.floor(u.mean(1, keepdims=True) + .5) if name not in ('decal', 'sign', 'rug', 'leaf', 'props', 'fabric') else 0; u = u.reshape(-1, 2); p = P[vi].copy()
    pos = np.round(p / s * 32767).astype(np.int16); nor = np.round(N[vi] / np.maximum(np.linalg.norm(N[vi], axis=1, keepdims=True), 1e-9) * 127).astype(np.int8); uv = np.clip(np.round(u * 1024), -32768, 32767).astype(np.int16)
    k_ = macro(np.round(P[vi] * 2) / 2)[:, None] if m == 1 else 1.; tint = np.concatenate([q8(C[vi] * k_ / TS), q8(B[vi])[:, None]], 1)
    if m == 0: ex = np.round(np.clip(UV2[t].reshape(-1, 2), 0, 1) * 65535).astype(np.uint16)
    elif m == 1: vm = vmap[vi]; ex = np.concatenate([q8(np.sqrt(np.clip(Ev[vm] / TOPL, 0, 1))), q8(Sv[vm])[:, None]], 1); ex = ((ex.astype(np.int32) + 1) // 2 * 2).clip(0, 254).astype(np.uint8)   # 128 ступеней: файл меньше
    else: ex = np.zeros((len(vi), 0), np.uint8)
    b = lambda a: np.ascontiguousarray(a).view(np.uint8).reshape(len(vi), -1); return np.concatenate([b(pos), b(nor), b(uv), b(tint)] + ([b(ex)] if ex.shape[1] else []), 1)
for k in np.unique(key[keep]):
    t = np.nonzero(keep & (key == k))[0]; m = int(mode[t[0]]); s = sfar if m == 2 else span; name = str(MAT[TM[t[0]]]); lf = LEAFY[t]
    G_ = [rows(t[~lf], m, s, name), rows(t[lf], m, s, name)]; nn = [len(g_) for g_ in G_]
    row = np.ascontiguousarray(np.concatenate(G_)); _, f, inv = np.unique(row.view([('', row.dtype, row.shape[1])]).ravel(), return_index=True, return_inverse=True); q_ = row[f]; pad = lambda a, n_: np.concatenate([a, np.zeros((len(a), n_), np.uint8)], 1)
    e = dict(mat=name, mode=m, n=len(f), cast=False, scale=s, pos=put(pad(q_[:, :6], 2)), nor=put(pad(q_[:, 6:9], 1)), uv=put(q_[:, 9:13]), tint=put(q_[:, 13:17]), idx=put(inv.astype(np.uint32)), ni=nn[0], leaf=nn[1])
    if m == 0: e['uv2'] = put(q_[:, 17:21])
    if m == 1: e['light'] = put(q_[:, 17:21])
    meshes.append(e); sets.append(np.unique(cid[t]))
ct = np.nonzero(COL)[0]; pos = np.round(P[I[ct]].reshape(-1, 3) / span * 32767).astype(np.int16); up, inv = np.unique(pos, axis=0, return_inverse=True); tr = inv.reshape(-1, 3); tr = tr[(tr[:, 0] != tr[:, 1]) & (tr[:, 1] != tr[:, 2]) & (tr[:, 0] != tr[:, 2])]
meshes.append(dict(mat='collide', mode=3, n=len(up), scale=span, pos=put(np.concatenate([up, np.zeros((len(up), 1), np.int16)], 1)), idx=put(tr.astype(np.uint32)), ni=tr.size))
# ---------- что откуда видно ----------
vis = np.unpackbits(V['vis'], axis=1)[:, :int(V['n'])].astype(bool); see = np.stack([vis[:, s_].any(1) for s_ in sets], 1); bits = np.packbits(see, axis=1, bitorder='little'); ub, ui = np.unique(bits, axis=0, return_inverse=True); cl = V['cells']; lo = cl.min(0); dim = cl.max(0) - lo + 1
code = ((cl[:, 0] - lo[0]) * dim[1] + cl[:, 1] - lo[1]) * dim[2] + cl[:, 2] - lo[2]; tab = np.zeros(int(dim.prod()), np.uint16); tab[code] = ui.reshape(-1) + 1; b64 = lambda a: base64.b64encode(a.tobytes()).decode()
json.dump(dict(meshes=meshes, giMax=TOPL, extras=dict(lite=1, tint=TS, pvs=dict(size=[float(x) for x in V['size']], lo=lo.tolist(), dim=dim.tolist(), n=len(sets), tab=b64(tab), sets=b64(ub)))), open(f'{W}/{NAME}_lite.json', 'w')); open(f'{W}/{NAME}_lite.bin', 'wb').write(b''.join(buf))
print(NAME, 'облегчённая: сеток', len(sets), 'видно из клетки в среднем', '%.0f' % see.sum(1).mean(), 'наборов', len(ub)); subprocess.run(['node', f'{HERE}/pack.mjs', f'{W}/{NAME}_lite', f'{OUT}/{NAME}-lite.glb'], check=True)
