# Переводит модель оружия (Sketchfab/glTF) в формат игры — как public/assets/weapons/real/*.glb:
#  узел Gun (повёрнут так, что ствол смотрит по +X в three.js), внутри — детали в «системе Godot»
#  (ствол −Z, верх +Y, метры): Body, Slide/Bolt/Magazine/Hammer/Trigger, стекло прицела Glass,
#  маркеры M_Muzzle, M_Ejection, M_GripRight, M_GripLeft.
# Запуск: blender -b --python scripts/weapon-import.py -- config.json
# В config координаты — в исходной модели (Blender, Z вверх), ствол вдоль −Y.
import bpy, sys, json, math, mathutils, re
cfg = json.load(open(sys.argv[sys.argv.index('--') + 1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=cfg['src'])
for o in bpy.data.objects:
    if o.type == 'MESH' and o.parent:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in list(bpy.data.objects):
    if o.type != 'MESH' or any(re.search(p, o.name) for p in cfg.get('delete', [])): bpy.data.objects.remove(o)
meshes = [o for o in bpy.data.objects]
for o in meshes:
    o.rotation_mode = 'XYZ'
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
V = mathutils.Vector
# стекло прицела: диски у окуляра и объектива по вершинам трубы
lens = None
if cfg.get('scope'):
    sc = bpy.data.objects[cfg['scope']['object']]
    vs = [v.co.copy() for v in sc.data.vertices]
    y0, y1 = min(v.y for v in vs), max(v.y for v in vs)
    lens = bpy.data.materials.new('Lens')
    for end, yy in (('rear', y1), ('front', y0)):
        band = [v for v in vs if abs(v.y - yy) < cfg['scope'].get('band', 0.25)]
        cx = cfg['scope'].get('x', sum(v.x for v in band) / len(band)); cz = cfg['scope']['z']
        r = sorted(math.hypot(v.x - cx, v.z - cz) for v in band)
        r = r[int(len(r) * 0.5)] * cfg['scope'].get('rk', 0.85)
        bpy.ops.mesh.primitive_circle_add(vertices=24, radius=r, fill_type='NGON', location=(cx, yy + (-0.02 if end == 'rear' else 0.02), cz), rotation=(math.pi / 2, 0, 0))
        g = bpy.context.active_object; g.name = 'Glass_' + end; g.data.materials.append(lens)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# группы деталей
groups = cfg['parts']   # имя детали -> список регулярок по именам объектов; остальное -> Body
assigned = {}
for o in list(bpy.data.objects):
    if o.name.startswith('Glass_'): continue
    part = next((p for p, pats in groups.items() if any(re.search(x, o.name) for x in pats)), 'Body')
    assigned.setdefault(part, []).append(o)
parts = {}
for part, objs in assigned.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.name = part; ob.data.name = part
    parts[part] = ob
gl = [o for o in bpy.data.objects if o.name.startswith('Glass_')]
if gl:
    bpy.ops.object.select_all(action='DESELECT')
    for o in gl: o.select_set(True)
    bpy.context.view_layer.objects.active = gl[0]; bpy.ops.object.join()
    g = bpy.context.view_layer.objects.active; g.name = 'Glass'; g.data.name = 'Glass'
# материалы: с текстурой — под скины (Weapon / Scope), имена по config
for m in bpy.data.materials:
    for pat, nm in cfg.get('materials', {}).items():
        if re.search(pat, m.name): m.name = nm; break
# система игры: начало координат в O, ствол −Y → +Y (Blender +Y = three −Z), масштаб k
O = V(cfg['origin']); k = cfg['length'] / cfg['srcLength']
# preRotZ (градусы): повернуть исходник так, чтобы ствол смотрел в −Y (точки в config — в исходных координатах)
R0 = mathutils.Matrix.Rotation(math.radians(cfg.get('preRotZ', 0)), 4, 'Z')
M = mathutils.Matrix.Rotation(math.pi, 4, 'Z') @ mathutils.Matrix.Scale(k, 4) @ R0 @ mathutils.Matrix.Translation(-O)
for o in bpy.data.objects:
    if o.type == 'MESH': o.data.transform(M); o.matrix_world = mathutils.Matrix.Identity(4)
# точки вращения деталей (затвор — по оси канала ствола)
for part, piv in cfg.get('pivots', {}).items():
    ob = parts.get(part)
    if not ob: continue
    p = M @ V(piv) if piv != 'center' else sum((V(b) for b in ob.bound_box), V()) / 8
    ob.data.transform(mathutils.Matrix.Translation(-p)); ob.location = p
gun = bpy.data.objects.new('Gun', None); bpy.context.scene.collection.objects.link(gun)
gun.rotation_euler = (0, 0, -math.pi / 2)
for o in list(bpy.data.objects):
    if o.type == 'MESH': o.parent = gun
for name, p in cfg['markers'].items():
    e = bpy.data.objects.new('M_' + name, None); bpy.context.scene.collection.objects.link(e)
    e.location = M @ V(p); e.parent = gun
for img in bpy.data.images:
    w, h = img.size; mx = cfg.get('tex', 1024)
    if w > mx or h > mx: img.scale(mx, mx)
for o in bpy.data.objects:
    if o.type == 'MESH': print('PART', o.name, len(o.data.polygons), [round(x, 3) for x in o.location], tuple(round(d, 3) for d in o.dimensions))
bpy.ops.export_scene.gltf(filepath=cfg['out'], export_format='GLB', export_image_format='JPEG', export_jpeg_quality=85, export_apply=True)
