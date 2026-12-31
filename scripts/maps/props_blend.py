# Модели предметов Poly Haven (CC0) → упрощённые сетки с развёрткой в общий атлас.
#   blender -b -P props_blend.py -- <папка моделей> <куда> <часть> <частей>
import bpy, sys, json, re, os
import numpy as np
from mathutils import Matrix, Vector
A = sys.argv[sys.argv.index('--') + 1:]; ROOT, OUT, PART, NPART = A[0], A[1], int(A[2]), int(A[3])
# имя: (модель, какие объекты, треугольников, [клетки атласа по материалам])
ITEMS = [
    ('barrelB', 'barrel_03', '.*', 380), ('barrelR', 'Barrel_01', '.*', 420), ('wine', 'wine_barrel_01', '.*', 700), ('chest', 'wooden_crate_01', '.*', 800), ('chest2', 'wooden_crate_02', '.*', 760),
    ('ammo', 'wooden_military_crate', '.*', 900), ('mil', 'old_military_crate', '.*_a$', 800), ('cement', 'cement_bag', '.*', 260), ('vaseA', 'antique_ceramic_vase_01', '.*', 420), ('vaseB', 'ceramic_vase_02', '.*', 420),
    ('cpot', 'ceramic_pot', '.*', 420), ('planter', 'planter_pot_clay', '.*', 180), ('basket', 'wicker_basket_02', '.*_base$', 520), ('acA', 'exterior_aircon_unit', 'exterior_aircon_unit$', 620), ('acB', 'exterior_aircon_unit', '.*rusted$', 620),
    ('ubox', 'utility_box_02', '.*', 620), ('pbox', 'power_box_01', '.*', 420), ('bucket', 'wooden_bucket_01', '.*', 520), ('lantern', 'wooden_lantern_01', '.*', 700), ('tyre', 'old_tyre', '.*', 480), ('ladder', 'wooden_ladder', '.*', 800),
    ('bench', 'painted_wooden_bench', '.*', 420), ('chair', 'plastic_monobloc_chair_01', '.*', 700), ('barrier', 'concrete_road_barrier_02', '.*', 700), ('canA', 'metal_trash_can', 'metal_trash_can(_handle.*)?$', 800), ('canB', 'metal_trash_can', 'metal_trash_can_rust(_handle.*)?$', 800),
    ('slight', 'security_light', '.*', 380), ('wlamp', 'industrial_wall_lamp', '.*', 700), ('table', 'wooden_table_02', '.*', 196), ('succ', 'potted_plant_04', '.*', 1100), ('bench2', 'WoodenTable_01', '.*', 420), ('tools', 'metal_tool_chest', '.*', 900), ('jerry', 'metal_jerrycan', '.*', 600), ('car', 'covered_car', '.*', 2600),
]
res = {}
for k, (name, mod, pat, target) in enumerate(ITEMS):
    if k % NPART != PART: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/{mod}/{mod}.gltf')
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and re.match(pat, o.name)]; tot = sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons)
    P, N, U, T = [], [], [], []; dg = None
    for o in obs:
        t = sum(len(p.vertices) - 2 for p in o.data.polygons); ratio = min(1, target / tot)
        if ratio < 1:
            m = o.modifiers.new('w', 'WELD'); m.merge_threshold = 1e-5; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); me.calc_normals_split(); mw = o.matrix_world; nm = mw.to_3x3().inverted().transposed(); uv = me.uv_layers[0].data
        imgs = []
        for s in o.material_slots:
            f = [n.image for l in s.material.node_tree.links for n in [l.from_node] if n.type == 'TEX_IMAGE' and l.to_socket.name == 'Base Color']; imgs.append(os.path.basename(f[0].filepath))
        for lt in me.loop_triangles:
            for li in lt.loops:
                v = mw @ me.vertices[me.loops[li].vertex_index].co; n = (nm @ Vector(me.loops[li].normal)).normalized(); P.append((v.x, v.z, -v.y)); N.append((n.x, n.z, -n.y)); U.append(tuple(uv[li].uv))
            T.append(imgs[lt.material_index])
        e.to_mesh_clear()
    P = np.float32(P); c = (P.min(0) + P.max(0)) / 2; P -= np.float32([c[0], P[:, 1].min(), c[2]])
    res[name] = dict(size=[round(float(x), 3) for x in np.ptp(P, 0)], tex=sorted(set(T)), model=mod); np.savez(f'{OUT}/{name}.npz', P=P, N=np.float32(N), U=np.float32(U), T=np.array(T)); print('M', name, len(T), res[name]['size'], res[name]['tex'], flush=True)
json.dump(res, open(f'{OUT}/part{PART}.json', 'w'))
