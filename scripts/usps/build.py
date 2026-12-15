# Сборка USP-S для игры: пистолет USP Tactical .45 (Joche007, «HP USP 45», Sketchfab, CC-BY 4.0) — по деталям,
# плюс свой глушитель (профиль вращения из silencer.json, насечка, развёртка под текстуры textures.py).
# Запуск: blender -b --python build.py -- <исходная модель.glb> <папка текстур> <результат.glb>
# Система игры — как у scripts/weapon-import.py: узел Gun, внутри детали (ствол −Z в glTF, верх +Y, метры),
# начало координат — на линии прицела над рукоятью; маркеры M_Muzzle, M_Ejection, M_GripRight, M_GripLeft.
import bpy, bmesh, sys, json, math, os
from mathutils import Vector as V, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, TEX, OUT = argv[:3]
HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)

# --- исходник: одна сетка с костями по деталям; запекаем позу и делим по главной кости вершины ---
ob = bpy.data.objects['Object_7']
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
me.transform(ob.matrix_world)
dom = [ob.vertex_groups[max(v.groups, key=lambda g: g.weight).group].name if v.groups else '' for v in ob.data.vertices]
mat = ob.data.materials[0]
PARTS = {
    'Body': ['Base_00', 'Safety_09', 'MagRelease_011', '_rootJoint', ''],
    'Slide': ['Slide_01'], 'Barrel': ['Barrel_02'], 'Round': ['Bullet_03'],
    'Magazine': ['Magazine_04', 'Follower_05'], 'MagRounds': ['BulletsMag_06'],
    'Hammer': ['Hammer_07'], 'SlideCatch': ['SlideCatch_08'], 'Trigger': ['Trigger_010'],
}
objs = {}
for part, groups in PARTS.items():
    bm = bmesh.new(); bm.from_mesh(me)
    kill = []
    for f in bm.faces:
        cnt = {}
        for v in f.verts: cnt[dom[v.index]] = cnt.get(dom[v.index], 0) + 1
        if max(cnt, key=cnt.get) not in groups: kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    m = bpy.data.meshes.new(part); bm.to_mesh(m); bm.free()
    while len(m.uv_layers) > 1: m.uv_layers.remove(m.uv_layers[-1])
    o = bpy.data.objects.new(part, m); bpy.context.scene.collection.objects.link(o)
    o.data.materials.clear(); o.data.materials.append(mat)
    objs[part] = o
    print('PART', part, len(m.polygons))
for o in list(bpy.data.objects):
    if o.name not in objs: bpy.data.objects.remove(o)

# --- материал пистолета: «Weapon» (под скины), свои текстуры (гравировка), без отдельной карты бликов ---
mat.name = 'Weapon'
nt = mat.node_tree
for n in nt.nodes:
    if n.type == 'TEX_IMAGE':
        nm = {'Image_0': 'gun_c.png', 'Image_1': 'gun_mr.png', 'Image_2': 'gun_n.png'}.get(n.image.name)
        if nm:
            n.image = bpy.data.images.load(os.path.join(TEX, nm)); n.image.name = 'usps_' + nm.split('.')[0]
            if nm != 'gun_c.png': n.image.colorspace_settings.name = 'Non-Color'
        else:
            nt.nodes.remove(n)

# --- геометрия: ось канала ствола и передний торец затвора ---
bar = [v.co for v in objs['Barrel'].data.vertices if v.co.y < -10.6]
bx = sum(p.x for p in bar) / len(bar); bz = sum(p.z for p in bar) / len(bar)
slide_front = min(v.co.y for v in objs['Slide'].data.vertices)
print('bore', round(bx, 3), round(bz, 3), 'slide front', round(slide_front, 3))

# --- глушитель: профиль вращения (см), u — угол (0 — верх, 0.25 — левый бок +X), v — длина дуги профиля ---
cfg = json.load(open(os.path.join(HERE, 'silencer.json')))
prof, NS = cfg['profile'], cfg['segments']
k0, k1, kn, kd = cfg['knurl']
seg = [math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(len(prof) - 1)]
S = sum(seg); cum = [0.0]
for s_ in seg: cum.append(cum[-1] + s_)
Y0 = slide_front - 0.25                     # зазор до затвора
bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
rings = []
for i, (r, y) in enumerate(prof):
    ring = []
    for j in range(NS):
        th = 2 * math.pi * j / NS
        rr = r
        # насечка: продольные V-канавки (через вершину), у краёв полосы плавно сходят на нет
        if r > 1.7 and k0 - 0.16 < y < k1 + 0.16:
            w = 1.0 if k0 <= y <= k1 else 0.0
            if j % (NS // kn) == 1: rr = r - kd * w
        if r < 1e-6:
            ring = [bm.verts.new((bx, Y0 - y, bz))]; break
        ring.append(bm.verts.new((bx + rr * math.sin(th), Y0 - y, bz + rr * math.cos(th))))
    rings.append(ring)
for i in range(len(rings) - 1):
    A, B = rings[i], rings[i + 1]
    va, vb = cum[i] / S, cum[i + 1] / S
    for j in range(NS):
        j2 = (j + 1) % NS
        ua, ub = j / NS, (j + 1) / NS
        if len(A) == 1:
            f = bm.faces.new((A[0], B[j2], B[j])); uvs = [((ua + ub) / 2, va), (ub, vb), (ua, vb)]
        elif len(B) == 1:
            f = bm.faces.new((A[j], A[j2], B[0])); uvs = [(ua, va), (ub, va), ((ua + ub) / 2, vb)]
        else:
            f = bm.faces.new((A[j], A[j2], B[j2], B[j])); uvs = [(ua, va), (ub, va), (ub, vb), (ua, vb)]
        for l, uv in zip(f.loops, uvs): l[uvl].uv = uv
bm.normal_update()
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])   # поверхность замкнута — нормали наружу
sm = bpy.data.meshes.new('Silencer'); bm.to_mesh(sm); bm.free()
for p in sm.polygons: p.use_smooth = True
sm.use_auto_smooth = True; sm.auto_smooth_angle = math.radians(32)
sil = bpy.data.objects.new('Silencer', sm); bpy.context.scene.collection.objects.link(sil)
smat = bpy.data.materials.new('Cover'); smat.use_nodes = True
snt = smat.node_tree; bsdf = snt.nodes['Principled BSDF']
def img(nm, noncolor):
    n = snt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(TEX, nm)); n.image.name = 'usps_' + nm.split('.')[0]
    if noncolor: n.image.colorspace_settings.name = 'Non-Color'
    return n
tc = img('sil_c.png', False); snt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
tm = img('sil_mr.png', True); sep = snt.nodes.new('ShaderNodeSeparateColor')
snt.links.new(tm.outputs['Color'], sep.inputs['Color'])
snt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness']); snt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
tn = img('sil_n.png', True); nm_ = snt.nodes.new('ShaderNodeNormalMap')
snt.links.new(tn.outputs['Color'], nm_.inputs['Color']); snt.links.new(nm_.outputs['Normal'], bsdf.inputs['Normal'])
sm.materials.append(smat)
objs['Silencer'] = sil

# --- в систему игры: начало — линия прицела над рукоятью, ствол −Y → +Y (Blender), 1 см → 0.01 м ---
O = V((bx, 7.3, 7.25)); k = 0.01
M = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation(-O)
for o in objs.values(): o.data.transform(M)
T = lambda p: M @ V(p)
# точки вращения деталей (в исходных координатах, см)
PIV = {'Slide': None, 'Barrel': (bx, slide_front - 0.3, bz), 'Hammer': (0.0, 7.8, 3.15), 'Trigger': (0.0, 0.9, 2.2),
       'SlideCatch': (0.0, -0.45, 3.2), 'Magazine': None, 'Round': None, 'MagRounds': None, 'Silencer': (bx, Y0, bz)}
for part, piv in PIV.items():
    o = objs[part]
    if piv is None:
        bb = [V(b) for b in o.bound_box]; p = sum(bb, V()) / 8
    else: p = T(piv)
    o.data.transform(Matrix.Translation(-p)); o.location = p
# иерархия: глушитель на стволе, патроны в магазине
def parent(ch, pa):
    c, p = objs[ch], objs[pa]
    mw = c.matrix_world.copy(); c.parent = p; c.matrix_parent_inverse = p.matrix_world.inverted(); c.matrix_world = mw
bpy.context.view_layer.update()
parent('Silencer', 'Barrel'); parent('MagRounds', 'Magazine')
gun = bpy.data.objects.new('Gun', None); bpy.context.scene.collection.objects.link(gun)
gun.rotation_euler = (0, 0, -math.pi / 2)
for o in objs.values():
    if o.parent is None: o.parent = gun
MARK = {
    'Muzzle': (bx, Y0 - max(y for r, y in prof) - 0.02, bz),     # передний торец глушителя
    'Ejection': (-1.0, -0.7, 6.4),                   # окно выброса (правый бок затвора над патронником)
    'GripRight': (0.0, 7.0, -1.0), 'GripLeft': (0.0, 4.6, -2.6),
}
for name, p in MARK.items():
    e = bpy.data.objects.new('M_' + name, None); bpy.context.scene.collection.objects.link(e)
    e.location = T(p); e.parent = gun
for o in objs.values():
    d = o.dimensions
    print('PART', o.name, len(o.data.polygons), [round(x, 4) for x in o.matrix_world.to_translation()], [round(x, 4) for x in d])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=92,
                          export_apply=True, export_normals=True, export_tangents=False)
print('OUT', OUT, os.path.getsize(OUT))
