#!/usr/bin/env python3
"""Доработка Desert Eagle (public/assets/weapons/real/deagle.glb): запуск один раз, повторный — без изменений.
1. Мушка была частью затвора и ездила по стволу при выстреле — теперь это отдельная неподвижная деталь FrontSight.
2. В магазине лежат патроны (узел MagRounds, ребёнок Magazine): видно при перезарядке, сверху и в окошках 4…8."""
import json, struct, sys
import numpy as np

F = sys.argv[1] if len(sys.argv) > 1 else 'public/assets/weapons/real/deagle.glb'
b = open(F, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = bytearray(b[28 + n:])
names = [x.get('name') for x in j['nodes']]
if 'FrontSight' in names: sys.exit('уже доработан')
CT = {5126: '<f4', 5123: '<u2', 5125: '<u4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); k = NC[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', t.itemsize * k)
    return np.stack([np.frombuffer(B, t, a['count'], o + 0) if s == t.itemsize and k == 1 else np.ndarray((a['count'],), t, bytes(B), o + c * t.itemsize, (s,)) for c in range(k)], 1)


def add(a, typ, target=None):
    while len(B) % 4: B.append(0)
    o = len(B); B.extend(a.tobytes()); v = {'buffer': 0, 'byteOffset': o, 'byteLength': a.nbytes}
    if target: v['target'] = target
    j['bufferViews'].append(v)
    c = {'bufferView': len(j['bufferViews']) - 1, 'componentType': {'<f4': 5126, '<u4': 5125}[a.dtype.str], 'count': len(a), 'type': typ}
    if typ == 'VEC3': c['min'] = a.min(0).tolist(); c['max'] = a.max(0).tolist()
    j['accessors'].append(c); return len(j['accessors']) - 1


gun = next(i for i, x in enumerate(j['nodes']) if x.get('name') == 'Gun')
# --- 1. мушка ---
S = j['nodes'][names.index('Slide')]; prim = j['meshes'][S['mesh']]['primitives'][0]
P = read(prim['attributes']['POSITION']).astype(float) + S['translation']; T = read(prim['indices']).reshape(-1, 3).astype(np.uint32)
m = ((P[T][:, :, 2] < -0.19) & (P[T][:, :, 1] > -0.0085)).all(1); print('мушка:', m.sum(), 'треугольников из', len(T))
assert 20 < m.sum() < 600
fs = {**prim, 'attributes': dict(prim['attributes']), 'indices': add(T[m].reshape(-1), 'SCALAR', 34963)}
prim['indices'] = add(T[~m].reshape(-1), 'SCALAR', 34963)
j['meshes'].append({'name': 'FrontSight', 'primitives': [fs]})
j['nodes'].append({'name': 'FrontSight', 'mesh': len(j['meshes']) - 1, 'translation': S['translation']}); j['nodes'][gun]['children'].append(len(j['nodes']) - 1)
# заводская сталь: в игре при ярком небе была почти белой — множитель цвета (extras.steel, применяется только к заводскому виду, skins.js)
for m, k in (('Weapon.002', [.72, .72, .735]), ('Weapon.001', [.9, .9, .91])): next(x for x in j['materials'] if x['name'] == m)['extras'] = {'steel': k}
# --- 2. патроны: профиль (z от донца к пуле, радиус), м ---
CASE = [(0, 0), (0, .0052), (-.0003, .0061), (-.0011, .0061), (-.0013, .0053), (-.0022, .0053), (-.0028, .0058), (-.0285, .0057)]
BUL = [(-.0285, .0054), (-.0315, .0053), (-.0352, .0045), (-.0378, .0032), (-.0386, .0026), (-.0384, .0018), (-.0368, 0)]


def lathe(pr, seg, org):
    pr = np.array(pr); V, N, I = [], [], []
    d = np.diff(pr, axis=0)
    for s in range(len(pr) - 1):            # плоские пояса: у каждого свои вершины и нормаль профиля
        nz, nr = d[s][1], -d[s][0]; l = np.hypot(nz, nr); nz, nr = nz / l, nr / l; o = len(V)
        for k in range(seg + 1):
            a = 2 * np.pi * k / seg; c, q = np.cos(a), np.sin(a)
            for z, r in (pr[s], pr[s + 1]): V.append((r * c, r * q, z)); N.append((nr * c, nr * q, nz))
        for k in range(seg):
            a = o + k * 2; I += [(a, a + 2, a + 1), (a + 1, a + 2, a + 3)]
    V, N, I = np.array(V), np.array(N), np.array(I)
    f = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]]); flip = (f * N[I].mean(1)).sum(1) < 0; I[flip] = I[flip][:, ::-1]
    ar = np.linalg.norm(f, axis=1) > 1e-12
    return V + org, N, I[ar]


M = j['nodes'][names.index('Magazine')]
mats = []
for nm, col, ro in (('Brass', [.72, .47, .18, 1], .28), ('Copper', [.62, .30, .16, 1], .33)):
    j['materials'].append({'name': nm, 'pbrMetallicRoughness': {'baseColorFactor': col, 'metallicFactor': 1, 'roughnessFactor': ro}}); mats.append(len(j['materials']) - 1)
prims = []
for mat, prof in zip(mats, (CASE, BUL)):
    V, N, I, o = [], [], [], 0
    for r in range(7):                      # 7 патронов по наклону магазина (0.17), верхний — под губками
        v, nn, i = lathe(prof if r < 2 else prof[1:] if mat == mats[1] else prof, 20 if r == 0 else 12, (0, -.0342 - .0117 * r, -.0088 + .00199 * r))
        V.append(v); N.append(nn); I.append(i + o); o += len(v)
    V = (np.concatenate(V)).astype('<f4'); N = np.concatenate(N).astype('<f4'); I = np.concatenate(I).astype('<u4').reshape(-1)
    prims.append({'attributes': {'POSITION': add(V, 'VEC3', 34962), 'NORMAL': add(N, 'VEC3', 34962)}, 'indices': add(I, 'SCALAR', 34963), 'material': mat}); print('патроны:', len(I) // 3)
j['meshes'].append({'name': 'MagRounds', 'primitives': prims})
j['nodes'].append({'name': 'MagRounds', 'mesh': len(j['meshes']) - 1, 'translation': [-v for v in M['translation']]}); M.setdefault('children', []).append(len(j['nodes']) - 1)
while len(B) % 4: B.append(0)
j['buffers'][0]['byteLength'] = len(B); J = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); J += b' ' * (-len(J) % 4)
open(F, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(B)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(B), b'BIN\0') + B); print(F, 28 + len(J) + len(B))
