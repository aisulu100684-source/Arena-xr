# Glock-18 для игры: цельная модель (Denzo082, «Glok_18», Sketchfab, CC-BY 4.0) делится на подвижные детали по несвязным
# кускам сетки; магазин (корпус, патроны) — свой, в исходнике от него только пятка.
# Запуск: blender -b --python scripts/weapons/glock.py -- <исходная модель.glb> <результат.glb>
# Система игры — как у scripts/weapon-import.py: узел Gun, детали (ствол −Z в glTF, верх +Y, метры), начало — на линии прицела.
import bpy, bmesh, sys, math
from mathutils import Vector as V, Matrix
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
src = [o for o in bpy.data.objects if o.type == 'MESH'][0]
me = src.data; me.transform(src.matrix_world); mat = me.materials[0]; mat.name = 'Weapon'; mat.use_backface_culling = True
# вороная сталь и чёрный полимер: исходный цвет — светло-серый, затемняем (белые метки прицела остаются)
import numpy as np
base = mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].links[0].from_node
while base.type != 'TEX_IMAGE': base = next(i.links[0].from_node for i in base.inputs if i.links and i.type == 'RGBA')
im = base.image; px = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(px); px = px.reshape(-1, 4)
lum = px[:, :3].mean(1); print('BASE', [round(float(np.percentile(lum, q)), 3) for q in (5, 25, 50, 75, 95, 99.5)])
k = np.where(lum > 0.5, 1.0, 0.52)[:, None]; px[:, :3] *= k; im.pixels.foreach_set(px.ravel()); im.update(); im.pack()
# исходник: ствол −X, верх +Z. Куда отнести кусок — по его габаритам (x0, x1, z0, z1)
def part(x0, x1, z0, z1):
    if z1 < -0.85: return 'Magazine'
    if x0 > -0.08 and x1 < 0.3 and z0 > 0.18 and z1 < 0.65: return 'Trigger'
    if x0 < -0.29 and x1 < 0.31 and x1 > 0.3 and z0 > 1: return 'Body'         # казённик в окне затвора
    if z0 > 0.9 and not (x0 > -1.8 and x1 < -0.7 and z0 > 0.95 and z1 < 1.25): return 'Slide'   # всё сверху, кроме ствола
    if -1.75 < x0 < -1.735 and z0 < 0.7 and z1 < 0.93 and x1 < -1.6: return 'Slide'              # нижний прилив затвора спереди
    return 'Body'
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
par = list(range(len(bm.verts)))
def f(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
at = {}
for v in bm.verts:
    k = tuple(round(c, 4) for c in v.co)
    if k in at: par[f(v.index)] = f(at[k])
    else: at[k] = v.index
for e in bm.edges: par[f(e.verts[0].index)] = f(e.verts[1].index)
box = {}
for v in bm.verts:
    b = box.setdefault(f(v.index), [9, -9, 9, -9]); c = v.co
    b[0] = min(b[0], c.x); b[1] = max(b[1], c.x); b[2] = min(b[2], c.z); b[3] = max(b[3], c.z)
name = {r: part(*b) for r, b in box.items()}
bm.free()
O = V((0.93, 0, 1.375)); K = 0.202 / 3.547                  # линия прицела над рукоятью; длина 202 мм
M = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(K, 4) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Translation(-O)
parts = {}
for p in ('Body', 'Slide', 'Magazine', 'Trigger'):
    b2 = bmesh.new(); b2.from_mesh(me)
    b2.verts.ensure_lookup_table()
    bmesh.ops.delete(b2, geom=[v for v in b2.verts if name[f(v.index)] != p], context='VERTS')
    m = bpy.data.meshes.new(p); b2.to_mesh(m); b2.free()
    o = bpy.data.objects.new(p, m); bpy.context.scene.collection.objects.link(o); m.materials.append(mat); parts[p] = o
bpy.data.objects.remove(src)

# --- магазин: корпус вдоль рукояти (наклон — по её оси), губки и верхний патрон ---
def pbr(n, col, met, rough):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = rough
    return m
MAG, BRASS, LEAD = pbr('MagBody', (.028, .029, .031), .15, .5), pbr('Brass', (.72, .47, .18), 1, .28), pbr('Copper', (.62, .3, .16), 1, .33)
A, B = V((1.215, 0, -0.95)), V((0.70, 0, 0.62))            # центр низа и верха магазина в рукояти
ax = (B - A).normalized(); fw = V((-ax.z, 0, ax.x)); sd = V((0, 1, 0)); H = (B - A).length
if fw.x > 0: fw = -fw                                      # fw — к стволу
def loft(rings, m):
    bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(R[0])
    for a, b in zip(R, R[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    d = bpy.data.meshes.new('x'); bm.to_mesh(d); bm.free(); d.materials.append(m); d.uv_layers.new(name='UVMap')
    o = bpy.data.objects.new('x', d); bpy.context.scene.collection.objects.link(o); return o
def rbox(c, dx, dy, r, k=5):
    out = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(k):
            a = math.radians(a0 + 90 * i / (k - 1)); out.append(c + fw * (sx * (dx - r) + r * math.cos(a)) + sd * (sy * (dy - r) + r * math.sin(a)))
    return out
hw = .3 * 1.0
prof = [(0, .285, .19), (.80, .285, .19), (.90, .275, .165), (1.0, .262, .118), (1.0, .235, .092), (.965, .23, .088)]
objs = [loft([rbox(A + ax * H * t, dx, dy, min(dx, dy) * .55) for t, dx, dy in prof], MAG)]
for t in (.22, .34, .46, .58, .70):                        # рёбра жёсткости по бокам
    for s in (1, -1):
        c = A + ax * H * t + sd * s * .19
        objs.append(loft([[c + fw * u * .17 + ax * w * .018 + sd * s * d for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for d in (-.01, .008)], MAG))
top = A + ax * H * 1.0 + ax * .035; r9 = .0785               # 9×19: Ø 9.0 мм (в единицах исходника)
def lathe(p, d, pr, m, n=18):
    u = V((0, 1, 0)); w = d.cross(u).normalized()
    return loft([[p + d * y + (u * math.cos(2 * math.pi * i / n) + w * math.sin(2 * math.pi * i / n)) * r for i in range(n)] for y, r in pr], m)
back = top - fw * .245
objs.append(lathe(back, fw, [(0, r9 * .9), (.012, r9), (.02, r9 * .86), (.034, r9 * .86), (.045, r9), (.335, r9 * .97)], BRASS))
objs.append(lathe(back, fw, [(.335, r9 * .92), (.40, r9 * .86), (.455, r9 * .66), (.49, r9 * .36), (.505, .006)], LEAD))
for o in objs:
    if o.data.materials[0] is not MAG:
        for p in o.data.polygons: p.use_smooth = True
bpy.ops.object.select_all(action='DESELECT')
for o in objs + [parts['Magazine']]: o.select_set(True)
bpy.context.view_layer.objects.active = parts['Magazine']; bpy.ops.object.join()

gun = bpy.data.objects.new('Gun', None); bpy.context.scene.collection.objects.link(gun); gun.rotation_euler = (0, 0, -math.pi / 2)
PIV = {'Slide': None, 'Magazine': None, 'Trigger': V((0.13, 0, 0.60))}
for n, o in parts.items():
    o.data.transform(M); o.matrix_world = Matrix.Identity(4)
    if n in PIV:
        c = [v.co for v in o.data.vertices]
        p = M @ PIV[n] if PIV[n] else sum((V((min(v[i] for v in c) if s else max(v[i] for v in c) for i in range(3))) for s in (0, 1)), V()) / 2
        o.data.transform(Matrix.Translation(-p)); o.location = p
    o.parent = gun
for n, p in {'Muzzle': (-1.785, 0, 1.10), 'Ejection': (0.0, 0.25, 1.2), 'GripRight': (1.193, 0, 0.023), 'GripLeft': (0.772, 0, -0.258)}.items():
    e = bpy.data.objects.new('M_' + n, None); bpy.context.scene.collection.objects.link(e); e.location = M @ V(p); e.parent = gun
for o in bpy.data.objects:
    if o.type == 'MESH': print('PART', o.name, len(o.data.polygons), [round(x, 4) for x in o.location], tuple(round(d, 4) for d in o.dimensions))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_apply=True)
