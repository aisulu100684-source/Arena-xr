import bpy, sys, math, mathutils
argv = sys.argv[sys.argv.index('--') + 1:]
src, out, rx, ry, rz, length = argv[0], argv[1], *map(float, argv[2:6])
diff = argv[6] if len(argv) > 6 and argv[6] != '-' else None
norm = argv[7] if len(argv) > 7 and argv[7] != '-' else None
if src.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if src.lower().endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
    elif src.lower().endswith(('.glb', '.gltf')): bpy.ops.import_scene.gltf(filepath=src)
    else: bpy.ops.wm.obj_import(filepath=src)
import os, re
keep = os.environ.get('KEEP')   # оставить только меши с подходящим именем (например, один вариант из набора)
# у моделей со Sketchfab меши лежат под узлами с масштабом и поворотом — переносим их в мировые координаты
for o in bpy.data.objects:
    if o.type == 'MESH' and o.parent:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in list(bpy.data.objects):
    if o.type != 'MESH' or (keep and not re.search(keep, o.name)): bpy.data.objects.remove(o)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# rotation (degrees) in Blender space (Z up): glTF export maps Blender (x,y,z) -> three (x,z,-y)
o.rotation_mode = "XYZ"; o.rotation_euler = (math.radians(rx), math.radians(ry), math.radians(rz))
bpy.ops.object.transform_apply(rotation=True)
dims = o.dimensions; s = length / max(dims)
o.scale = (s, s, s); bpy.ops.object.transform_apply(scale=True)
bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
c = sum(bb, mathutils.Vector()) / 8
o.location = -c; bpy.ops.object.transform_apply(location=True)
if diff and diff.startswith('dir:'):
    # по материалу: <dir>/<имя>_albedo.png и <имя>_nm.png (набор M9)
    dd = diff[4:]
    for m in o.data.materials:
        m.use_nodes = True; nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
        for n in [n for n in nt.nodes if n.type == 'TEX_IMAGE']: nt.nodes.remove(n)
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{dd}/{m.name}_albedo.png')
        nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(f'{dd}/{m.name}_nm.png'); tn.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        met = m.name.lower().startswith('knife')
        bsdf.inputs['Metallic'].default_value = 0.85 if met else 0.1; bsdf.inputs['Roughness'].default_value = 0.3 if met else 0.7
elif diff:
    m = bpy.data.materials.new('knife'); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(diff)
    nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    if norm:
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(norm); tn.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Metallic'].default_value = 0.6; bsdf.inputs['Roughness'].default_value = 0.4
    o.data.materials.clear(); o.data.materials.append(m)
dec = float(argv[8]) if len(argv) > 8 else 1.0
if dec < 1:
    md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = dec; bpy.ops.object.modifier_apply(modifier='dec')
for img in bpy.data.images:
    w, h = img.size
    if w > 1024 or h > 1024:
        k = 1024 / max(w, h); img.scale(max(1, int(w * k)), max(1, int(h * k)))
o.name = 'Knife'
print('DIMS', tuple(round(d, 4) for d in o.dimensions), 'polys', len(o.data.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88)
