# Построитель ножей: контур детали (мм) + толщина h(x, y) -> сетка с фасками, текстуры (цвет, AO/шероховатость/металл, рельеф) и .glb
# Ось X — к острию, Y — к обуху, Z — толщина. Нужны numpy, scipy, shapely, opencv-python.
import json, struct, math, numpy as np, cv2
from scipy.spatial import Delaunay, cKDTree
from shapely.geometry import Polygon, LineString
from shapely import contains_xy, distance, points as shp_points
from shapely.ops import unary_union

RNG = np.random.default_rng(7)
lerp = lambda a, b, t: a + (b - a) * t
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------- контуры ----------
def resample(P, step):
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; n = max(2, int(round(d[-1] / step)) + 1); s = np.linspace(0, d[-1], n)
    return np.c_[np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1])]
def spl(pts, step=0.5):
    """Плавная линия через точки; точка (x, y, 1) — острый угол."""
    segs, cur = [], [pts[0][:2]]
    for p in pts[1:]:
        cur.append(p[:2])
        if len(p) > 2 and p is not pts[-1]: segs.append(cur); cur = [p[:2]]
    segs.append(cur); out = []
    for s in segs:
        s = np.array(s, float)
        if len(s) == 2: c = resample(s, step)
        else:
            q = np.vstack([2 * s[0] - s[1], s, 2 * s[-1] - s[-2]]); c = []
            for i in range(1, len(q) - 2):
                a, b, e, f = q[i - 1:i + 3]; ta = 0; tb = ta + np.linalg.norm(b - a) ** .5; te = tb + np.linalg.norm(e - b) ** .5; tf = te + np.linalg.norm(f - e) ** .5
                t = np.linspace(tb, te, 24)[:, None]
                A1 = (tb - t) / (tb - ta) * a + (t - ta) / (tb - ta) * b; A2 = (te - t) / (te - tb) * b + (t - tb) / (te - tb) * e; A3 = (tf - t) / (tf - te) * e + (t - te) / (tf - te) * f
                B1 = (te - t) / (te - ta) * A1 + (t - ta) / (te - ta) * A2; B2 = (tf - t) / (tf - tb) * A2 + (t - tb) / (tf - tb) * A3
                c.append((te - t) / (te - tb) * B1 + (t - tb) / (te - tb) * B2)
            c = resample(np.vstack(c), step)
        out.append(c if not out else c[1:])
    return np.vstack(out)
def circle(x, y, r, n=None): n = n or max(20, int(r * 14)); a = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.c_[x + r * np.cos(a), y + r * np.sin(a)]
def arc(x, y, r, a0, a1, step=0.5): n = max(4, int(abs(a1 - a0) * r / step)); a = np.linspace(a0, a1, n); return np.c_[x + r * np.cos(a), y + r * np.sin(a)]
def ribbon(C, w):
    """Полоса вдоль линии C полушириной w(t) — верхний и нижний край."""
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.c_[-T[:, 1], T[:, 0]]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]; W = np.array([w(v) for v in s])[:, None]
    a, b = C + N * W, C - N * W; return (a, b) if a[:, 1].mean() > b[:, 1].mean() else (b, a)
def capsule(C, w): return LineString(C).buffer(w, quad_segs=12)
def poly(P, holes=()): p = Polygon(P, [h for h in holes]); return p if p.is_valid else p.buffer(0)
def dist_to(line, x, y): return distance(LineString(line), shp_points(x, y))

# ---------- шум и следы ----------
def noise(shape, scale, seed=0, aniso=1.0, ang=0.0):
    r = np.random.default_rng(seed); h, w = shape; big = int(math.hypot(h, w)) + 8
    a = r.random((max(3, int(big / scale)) + 2, max(3, int(big / (scale * aniso))) + 2)).astype(np.float32); a = cv2.resize(a, (big, big), interpolation=cv2.INTER_CUBIC)
    if ang: a = cv2.warpAffine(a, cv2.getRotationMatrix2D((big / 2, big / 2), ang, 1), (big, big), borderMode=cv2.BORDER_REFLECT)
    oy, ox = (big - h) // 2, (big - w) // 2; return a[oy:oy + h, ox:ox + w]
def fbm(shape, scale, seed=0, o=4, aniso=1.0, ang=0.0):
    s = 0; k = .5; n = 0
    for i in range(o): s = s + k * noise(shape, max(1.2, scale / 2 ** i), seed + i * 13, aniso, ang); n += k; k *= .55
    return s / n
def brushed(shape, seed=0, ang=90): return .6 * noise(shape, 1.0, seed, 60, ang) + .4 * noise(shape, 2.5, seed + 1, 40, ang)
def scratches(shape, n, ppm, seed=0, L=(1, 7), ang=None):
    r = np.random.default_rng(seed); m = np.zeros(shape, np.uint8)
    for _ in range(n):
        x, y = r.random() * shape[1], r.random() * shape[0]; a = r.random() * np.pi if ang is None else math.radians(ang) + r.normal() * .25; l = r.uniform(*L) * ppm
        q = np.array([[x + math.cos(a) * l * t + math.sin(a) * l * .06 * math.sin(3 * t), y + math.sin(a) * l * t] for t in np.linspace(0, 1, 9)]); cv2.polylines(m, [np.int32(q * 16)], False, int(r.uniform(30, 150)), 1, cv2.LINE_AA, 4)
    return m.astype(np.float32) / 255
srgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def col(shape, h): return np.broadcast_to(srgb(h) if isinstance(h, str) else np.array(h, np.float32), shape + (3,)).copy()

class Ctx:
    """Что видит функция росписи: x, y (мм), d — расстояние до края, ppm; рисование фигур в маску."""
    def __init__(s, x, y, d, ppm, box): s.x, s.y, s.d, s.ppm, s.box, s.shape = x, y, d, ppm, box, x.shape
    def px(s, P): P = np.asarray(P, float); return np.int32(np.c_[(P[:, 0] - s.box[0]) * s.ppm, (s.box[3] - P[:, 1]) * s.ppm] * 16)
    def fill(s, P): m = np.zeros(s.shape, np.uint8); cv2.fillPoly(m, [s.px(P)], 255, cv2.LINE_AA, 4); return m.astype(np.float32) / 255
    def dl(s, P):
        """расстояние до линии, мм (быстро: по частым точкам)"""
        return cKDTree(resample(P, .1)).query(np.c_[s.x.ravel(), s.y.ravel()], workers=2)[0].reshape(s.shape)
    def line(s, P, w): return np.clip((w / 2 - s.dl(P)) * s.ppm + .5, 0, 1).astype(np.float32)
    def sd(s, P): """расстояние внутрь замкнутого контура (снаружи < 0)"""; P = np.asarray(P); d = s.dl(np.vstack([P, P[:1]])); return np.where(s.fill(P) > .5, d, -d)

class Part:
    def __init__(s, node, mat, shape, front, paint, back=None, creases=(), rings=(), res=1.6, step=0.5, inset=0.7, q=None, smooth=32, dz=0, mirror=True, share=None, only=None, region=None):
        s.region = region   # region(x, y) -> номер грани: через границу граней нормали не сглаживаются
        s.node, s.mat, s.shape, s.front, s.paint, s.back, s.creases, s.rings, s.res, s.step, s.inset, s.q, s.smooth, s.dz, s.share, s.only = node, mat, shape, front, paint, back, creases, rings, res, step, inset, q, smooth, dz, share, only

def _loops(pg, step):
    out = []; pg = pg.simplify(.012)
    for r in [pg.exterior, *pg.interiors]:
        P = np.array(r.coords)[:-1]; L = []
        for i in range(len(P)):
            a, b = P[i], P[(i + 1) % len(P)]; n = max(1, int(round(np.linalg.norm(b - a) / step))); L += [a + (b - a) * k / n for k in range(n)]
        out.append(np.array(L))
    return out

def mesh(p):
    """-> треугольники: позиции (n,3,3), нормали, uv в мм (x, y), q"""
    pg = p.shape; loops = _loops(pg, p.step); B = np.vstack(loops); pts = [B]
    inside = lambda P: P[contains_xy(pg, P[:, 0], P[:, 1])]
    bd = pg.boundary
    for r in p.rings:
        g = pg.buffer(-r, join_style=2)
        for h in (g.geoms if hasattr(g, 'geoms') else [g]):
            if not h.is_empty: pts += _loops(h, max(p.step, min(r * 1.2, p.res)))
    for c in p.creases:
        q = inside(resample(c, p.step))
        if len(q): pts.append(q[distance(bd, shp_points(q)) > p.step * .35])
    P = np.vstack(pts); x0, y0, x1, y1 = pg.bounds; r = p.res
    gy = np.arange(y0, y1, r * .866); G = np.vstack([np.c_[np.arange(x0 + (i % 2) * r / 2, x1, r), np.full(len(np.arange(x0 + (i % 2) * r / 2, x1, r)), y)] for i, y in enumerate(gy)]); G = inside(G)
    if len(G): G = G[cKDTree(P).query(G)[0] > r * .55]; P = np.vstack([P, G])
    # слить почти совпавшие точки (контур не трогаем — он первый)
    t = cKDTree(P); kill = {b for a, b in t.query_pairs(p.step * .3)}; keep = np.array([i < len(B) or i not in kill for i in range(len(P))]); P = P[keep]
    T = Delaunay(P).simplices; c = P[T].mean(1); T = T[contains_xy(pg, c[:, 0], c[:, 1])]
    a = P[T]; u, v = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]; ar = u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]; T = T[np.abs(ar) > 1e-5]; ar = ar[np.abs(ar) > 1e-5]; T[ar < 0] = T[ar < 0][:, ::-1]
    d = distance(bd, shp_points(P)); zf = p.front(P[:, 0], P[:, 1], d) + p.dz; zb = (p.back(P[:, 0], P[:, 1], d) if p.back else -p.front(P[:, 0], P[:, 1], d)) - (0 if p.back else p.dz)
    V, UV, I = [], [], []; n = len(P)
    if p.only != 'back': I.append(T); 
    V = np.vstack([np.c_[P, zf], np.c_[P, zb]]); UV = np.vstack([P, P])
    if p.only != 'front': I.append(T[:, ::-1] + n)
    # боковые стенки (свои вершины: у них другая нормаль и uv чуть внутри контура, чтобы не попасть на стёртую кромку)
    W, WU, WI = [], [], []; o = 2 * n; k = 0
    for li, L in enumerate(loops):
        m = len(L); idx = np.arange(k, k + m); k += m
        nx = np.roll(L, -1, 0) - np.roll(L, 1, 0); nx /= np.linalg.norm(nx, axis=1)[:, None] + 1e-9; N = np.c_[-nx[:, 1], nx[:, 0]] * (1 if Polygon(L).exterior.is_ccw else -1) * (1 if li == 0 else -1)
        uv = L + N * p.inset; W += [np.c_[L, zf[idx]], np.c_[L, zb[idx]]]; WU += [uv, uv]
        for i in range(m):
            j = (i + 1) % m; a, b = o + i, o + j; e, f = a + m, b + m; q = [[a, e, b], [b, e, f]]
            WI += q if (Polygon(L).exterior.is_ccw) == (li == 0) else [t[::-1] for t in q]
        o += 2 * m
    V = np.vstack([V, *W]); UV = np.vstack([UV, *WU]); F = np.vstack(I + [np.array(WI)]); wall = np.r_[np.zeros(sum(map(len, I)), bool), np.ones(len(WI), bool)]
    A = V[F]; fn = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-7; F, fn, ar, wall = F[ok], fn[ok], ar[ok], wall[ok]; un = fn / ar[:, None]
    # нормали: усреднение по соседям, если угол меньше порога (острые грани остаются острыми); стенки и лицо не смешиваем
    inc = [[] for _ in range(len(V))]
    for fi, f in enumerate(F):
        for v in f: inc[v].append(fi)
    cc = V[F].mean(1); rg = np.where(wall, -1, p.region(cc[:, 0], cc[:, 1]) if p.region else 0)
    cs = math.cos(math.radians(p.smooth)); N = np.zeros((len(F), 3, 3))
    for vi, L in enumerate(inc):
        if not L: continue
        L = np.array(L); D = (un[L] @ un[L].T > cs) & (rg[L][:, None] == rg[L][None]); S = (D[:, :, None] * fn[L][None]).sum(1); S /= np.linalg.norm(S, axis=1)[:, None] + 1e-12
        for q, fi in enumerate(L): N[fi][F[fi] == vi] = S[q]
    q = np.full(len(V), -1.) if p.q is None else p.q(V[:, 0], V[:, 1])
    return V[F], N, UV[F], q[F]

def build(path, parts, ppm=8, atlas=(2048, 1024), quality=90):
    AW, AH = atlas; C = np.zeros((AH, AW, 3), np.float32); O = np.ones((AH, AW, 3), np.float32) * [1, .5, 0]; H = np.zeros((AH, AW), np.float32); cx = cy = rowh = 0; pad = 8; place = {}
    order = sorted([i for i, p in enumerate(parts) if p.share is None], key=lambda i: -(parts[i].shape.bounds[3] - parts[i].shape.bounds[1]))
    NR = np.zeros((AH, AW, 3), np.float32) + [0, 0, 1]
    for i in order:
        p = parts[i]; b = p.shape.bounds; w, h = int((b[2] - b[0]) * ppm) + 2 * pad, int((b[3] - b[1]) * ppm) + 2 * pad
        if cx + w > AW: cx = 0; cy += rowh; rowh = 0
        if cy + h > AH: raise SystemExit(f'не влезло в атлас: {cy + h} > {AH}')
        place[i] = (cx, cy); box = (b[0] - pad / ppm, 0, 0, b[3] + pad / ppm); xs = box[0] + (np.arange(w) + .5) / ppm; ys = box[3] - (np.arange(h) + .5) / ppm; X, Y = np.meshgrid(xs, ys)
        c = Ctx(X, Y, None, ppm, box); E = np.vstack([resample(np.array(r.coords), .1) for r in [p.shape.exterior, *p.shape.interiors]]); m = c.fill(np.array(p.shape.exterior.coords)[:-1])
        for r in p.shape.interiors: m = m * (1 - c.fill(np.array(r.coords)[:-1]))
        c.d = np.where(m > .5, cKDTree(E).query(np.c_[X.ravel(), Y.ravel()], workers=2)[0].reshape(X.shape), 0); o = p.paint(c); s = np.s_[cy:cy + h, cx:cx + w]
        C[s] = o['c']; O[s] = np.dstack([np.broadcast_to(o.get(k, v), X.shape) for k, v in (('ao', 1), ('r', .5), ('m', 0))])
        hh = np.broadcast_to(o.get('h', 0.0), X.shape).astype(np.float32); gx = cv2.Sobel(hh, cv2.CV_32F, 1, 0, scale=.125) * ppm; gy = cv2.Sobel(hh, cv2.CV_32F, 0, 1, scale=.125) * ppm
        NR[s] = np.dstack([-gx, gy, np.ones_like(gx)]); cx += w; rowh = max(rowh, h)
    NR /= np.linalg.norm(NR, axis=2)[..., None]
    enc = lambda a, quality=quality: cv2.imencode('.webp', cv2.cvtColor((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, quality])[1].tobytes()
    # --- glb ---
    J = dict(asset=dict(version='2.0', generator='arena-xr knives'), extensionsUsed=['EXT_texture_webp', 'KHR_mesh_quantization'], extensionsRequired=['EXT_texture_webp', 'KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)], accessors=[], bufferViews=[])
    B = bytearray()
    def view(b, target=None): 
        while len(B) % 4: B.append(0)
        v = dict(buffer=0, byteOffset=len(B), byteLength=len(b)); B.extend(b)
        if target: v['target'] = target
        J['bufferViews'].append(v); return len(J['bufferViews']) - 1
    def acc(a, ty, ct=5126, mm=False, target=34962, norm=False):
        d = dict(bufferView=view(a.tobytes(), target), componentType=ct, count=len(a), type=ty)
        if norm: d['normalized'] = True
        if ty == 'VEC3' and ct == 5120: J['bufferViews'][-1]['byteStride'] = 4
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        J['accessors'].append(d); return len(J['accessors']) - 1
    for im in (enc(C), enc(O, 80), enc(NR * .5 + .5, 84)): J['images'].append(dict(bufferView=view(im), mimeType='image/webp')); J['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(J['images']) - 1))))
    mats, groups, tris = {}, {}, 0
    for i, p in enumerate(parts):
        V, N, U, Q = mesh(p); j = i if p.share is None else p.share; b = parts[j].shape.bounds; px, py = place[j]
        if p.share is not None: off = np.array([parts[j].shape.bounds[0] - p.shape.bounds[0], parts[j].shape.bounds[1] - p.shape.bounds[1]]); U = U + off
        uv = np.stack([(px + pad + (U[..., 0] - b[0]) * ppm) / AW, (py + pad + (b[3] - U[..., 1]) * ppm) / AH], -1)
        groups.setdefault((p.node, p.mat), []).append((V.reshape(-1, 3) / 1000, N.reshape(-1, 3), uv.reshape(-1, 2), Q.reshape(-1))); tris += len(V)
    byn = {}
    for (node, mat), L in groups.items():
        V, N, U, Q = (np.concatenate([l[k] for l in L]).astype(np.float32) for k in range(4))
        key = np.round(np.c_[V * 1e6, N * 200, U * 8192, Q * 100]).astype(np.int64); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
        if mat not in mats: mats[mat] = len(J['materials']); J['materials'].append(dict(name=mat, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicRoughnessTexture=dict(index=1), metallicFactor=1, roughnessFactor=1), occlusionTexture=dict(index=1), normalTexture=dict(index=2)))
        big = len(ix) > 65535
        byn.setdefault(node, []).append(dict(attributes=dict(POSITION=acc(V[ix], 'VEC3', mm=True), NORMAL=acc(np.round(np.c_[N, N[:, 0] * 0][ix] * 127).astype(np.int8), 'VEC3', 5120, norm=True), TEXCOORD_0=acc(np.round(np.clip(U, 0, 1)[ix] * 65535).astype(np.uint16), 'VEC2', 5123, norm=True), TEXCOORD_1=acc(np.round(np.clip(np.c_[Q + 1, Q * 0][ix] / 3, 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, norm=True)), indices=acc(inv.astype(np.uint32 if big else np.uint16), 'SCALAR', 5125 if big else 5123, target=34963), material=mats[mat]))
    for node, prims in byn.items(): J['meshes'].append(dict(name=node, primitives=prims)); J['nodes'].append(dict(name=node, mesh=len(J['meshes']) - 1)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    while len(B) % 4: B.append(0)
    J['buffers'] = [dict(byteLength=len(B))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(B)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(B), 0x004E4942) + bytes(B))
    print(path.split('/')[-1], 'текстуры', sum(v['byteLength'] for v in J['bufferViews'][:3]) // 1024, 'КБ, всего', f'{(28 + len(js) + len(B)) / 1024:.0f} КБ', tris, 'треуг.', 'атлас занят до', cy + rowh); return C, O, NR

# ---------- готовые поверхности ----------
def steel(c, base='#b9bec5', rough=.3, ang=90, seed=1, wear=.5, scr=45, tone=.05):
    """Шлифованная сталь: риски, лёгкие разводы, царапины, блестящая кромка у края контура."""
    b = brushed(c.shape, seed, ang); f = fbm(c.shape, 14 * c.ppm / 8, seed + 5); s = scratches(c.shape, scr, c.ppm, seed + 9); e = np.exp(-c.d / .22) * wear
    v = 1 + (b - .5) * .09 + (f - .5) * tone * 2 + s * .10 + e * .25
    return dict(c=col(c.shape, base) * v[..., None], r=np.clip(rough + (b - .5) * .12 + (f - .5) * .06 - e * .1 + s * .06, .08, 1), m=1.0, h=(b - .5) * .0014 - s * .006, ao=1.0)
def coated(c, base='#26282b', rough=.5, metal=.55, seed=3, wear=.8, scr=40, under='#a9adb2', grain=.05, edge=.28, mottle=.3):
    """Тёмное покрытие: на рёбрах и царапинах проступает металл."""
    f = fbm(c.shape, 10 * c.ppm / 8, seed); g = noise(c.shape, 1.3, seed + 2); s = scratches(c.shape, scr, c.ppm, seed + 4)
    e = np.clip(np.exp(-c.d / edge) * (.35 + 1.5 * (fbm(c.shape, 9 * c.ppm / 8, seed + 7) - .25)) * wear, 0, 1); k = np.clip(e + s * .55 * wear, 0, 1)
    v = 1 + (f - .5) * mottle + (g - .5) * .16; cc = lerp(col(c.shape, base) * v[..., None], col(c.shape, under), k[..., None])
    return dict(c=cc, r=np.clip(lerp(rough + (f - .5) * mottle * .4, .33, k), .1, 1), m=lerp(metal, 1.0, k), h=(g - .5) * grain * .2 - s * .006, ao=1.0)
def over(a, b, k):
    k3 = k[..., None]; g = lambda o, n, v: np.broadcast_to(o.get(n, v), k.shape)
    return dict(c=lerp(a['c'], b['c'], k3), **{n: lerp(g(a, n, v), g(b, n, v), k) for n, v in (('r', .5), ('m', 0), ('h', 0), ('ao', 1))})
def screw(c, x, y, r, kind='torx', base='#aeb3b9'):
    """Головка винта текстурой: диск, шлиц, тень вокруг. -> (слой, маска)"""
    d = np.hypot(c.x - x, c.y - y); k = np.clip((r - d) * c.ppm + .5, 0, 1); a = np.arctan2(c.y - y, c.x - x)
    slot = d < r * (.42 + .09 * np.cos(6 * a)) if kind == 'torx' else (np.abs((c.x - x) * .6 + (c.y - y) * .8) < r * .13) & (d < r * .85) if kind == 'slot' else d < 0
    s = np.where(slot, 1., 0.); s = cv2.GaussianBlur(s.astype(np.float32), (0, 0), .6)
    dome = -(d / r) ** 2 * .12 * r; l = dict(c=col(c.shape, base) * (1 - .78 * s)[..., None] * (1 - .25 * sstep(r * .8, r, d))[..., None], r=.32 + .3 * s, m=1.0, h=dome - s * .25, ao=1 - .5 * s); return l, k
def shade(o, k, amt): o['c'] = o['c'] * (1 - amt * k)[..., None]; o['ao'] = np.broadcast_to(o.get('ao', 1.), k.shape) * (1 - amt * k); return o

class Blade:
    """Клинок: cut — режущая кромка, grind — линия спусков (обе от острия к пятке), th — полутолщина (число или f(x)), swedge — (линия обуха, ширина, полутолщина на краю), bevel — ширина подвода."""
    def __init__(s, cut, grind, th=1.8, swedge=(), bevel=.8, power=1.05, edge=.03, shoulder=.24, crown=0):
        s.cr = crown   # выпуклость плоскости клинка, мм: иначе ровный металл отражает один цвет и выглядит как пластик
        s.cut, s.grind, s.th, s.sw, s.bw, s.pw, s.e0, s.sh = cut, grind, th if callable(th) else (lambda x: np.full(np.shape(x), float(th))), list(swedge), bevel, power, edge, shoulder
        s.gp = Polygon(np.vstack([cut, grind[::-1]])).buffer(0); s.gp = max(s.gp.geoms, key=lambda g: g.area) if hasattr(s.gp, 'geoms') else s.gp
    def _f(s, x, y): P = shp_points(x, y); return distance(LineString(s.cut), P), distance(LineString(s.grind), P), distance(s.gp, P) < .03, P
    def h(s, x, y, d):
        e, g, i, P = s._f(x, y); T = s.th(x); sh = np.minimum(s.sh, T); h = np.where(i, np.where(e < s.bw, lerp(s.e0, sh, np.clip(e / s.bw, 0, 1)), lerp(sh, T, np.clip((e - s.bw) / np.maximum(e + g - s.bw, 1e-6), 0, 1) ** s.pw)), T - s.cr * np.clip(g / 8, 0, 1.4) ** 2)
        for L, w, t in s.sw: q = distance(LineString(L), P); h = np.minimum(h, np.where(q < w, lerp(np.minimum(t, T), T, q / w), T))
        return h
    def q(s, x, y): e, g, i, P = s._f(x, y); return np.where(i, e / (e + g + 1e-6), 1 + np.minimum(1, g / 8))
    def region(s, x, y):
        e, g, i, P = s._f(x, y); r = np.where(i, np.where(e < s.bw, 1, 2), 0)
        for n, (L, w, t) in enumerate(s.sw): r = np.where((distance(LineString(L), P) < w) & ~i, 10 + n, r)
        return r
    def creases(s):
        off = lambda L, w: [np.array(k.coords) for k in [LineString(L).parallel_offset(w, sd) for sd in ('left', 'right')] if not k.is_empty and k.geom_type == 'LineString']
        return [s.grind, *off(s.cut, s.bw), *[l for L, w, t in s.sw for l in off(L, w)]]
    def paint(s, c, flat, ground, line=.22, edge='#e3e7ea'):
        """flat, ground — слои плоскости и спусков"""
        e, g = c.dl(s.cut), c.dl(s.grind); P = np.array(s.gp.exterior.coords)[:-1]; i = np.clip(c.sd(P) * c.ppm + .5, 0, 1); o = over(flat, ground, i); o['c'] = o['c'] * (1 + line * np.exp(-g / .18))[..., None]
        b = np.clip((s.bw - e) * c.ppm + .5, 0, 1) * (i > .3); o['c'] = lerp(o['c'], col(c.shape, edge), (b * .85)[..., None]); o['r'] = lerp(o['r'], .16, b); o['m'] = np.maximum(o['m'], b)
        for L, w, t in s.sw: k = c.dl(L); o['c'] = o['c'] * (1 + .16 * np.exp(-((k - w) / .16) ** 2) + .06 * (k < w))[..., None]
        return o
    def part(s, node, shape, paint, **k): k = {**dict(rings=(.4,), res=4, step=.8, smooth=60, inset=.5), **k}; return Part(node, 'Blade', shape, s.h, paint, creases=s.creases(), q=s.q, region=s.region, **k)
