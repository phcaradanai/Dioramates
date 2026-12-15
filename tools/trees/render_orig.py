# Blender headless: import an untouched tree GLB and render multi-angle Workbench views (read-only).
import bpy, sys, math, os
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
src, outdir, tag = argv[0], argv[1], argv[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
mn = Vector((1e9,)*3); mx = Vector((-1e9,)*3)
for o in objs:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c); mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
ctr = (mn + mx) / 2; size = (mx - mn)
print('BOUNDS_BLENDER_Z_UP', list(mn), list(mx), 'tris', sum(len(o.data.polygons) for o in objs))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(size) * 1.25
bpy.context.scene.camera = cam
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
sc.render.resolution_x = sc.render.resolution_y = 900
sc.render.film_transparent = False
bpy.context.scene.world = bpy.data.worlds.new('w'); bpy.context.scene.world.color = (0.85, 0.88, 0.92)
d = max(size) * 3
views = {'front': (0, -1, 0.15), 'side': (1, 0, 0.15), 'back': (0, 1, 0.15), 'top': (0, 0, 1.0), 'three_quarter': (1, -1, 0.5)}
for name, v in views.items():
    v = Vector(v).normalized()
    cam.location = ctr + v * d
    cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(outdir, f'{tag}-{name}.png')
    bpy.ops.render.render(write_still=True)
