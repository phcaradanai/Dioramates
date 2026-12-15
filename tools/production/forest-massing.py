"""Editable metric proxy scenes, not production art or collision proxies."""
import json
import math
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

source = Path(sys.argv[sys.argv.index('--') + 1])
data = json.loads(source.read_text(encoding='utf8'))
bpy.ops.wm.read_factory_settings(use_empty=True)


def coords(p):
    return Vector((p[0], -p[2], p[1]))


def mesh(name, create):
    bm = bmesh.new()
    create(bm)
    assert all(e.is_manifold for e in bm.edges)
    assert all(f.calc_area() > 0 for f in bm.faces)
    result = bpy.data.meshes.new(name)
    bm.to_mesh(result)
    bm.free()
    result.update()
    return result


meshes = {
    'box': mesh('Unit block', lambda bm: bmesh.ops.create_cube(bm, size=1)),
    'oval': mesh('Unit rounded mass', lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=0.5)),
}
yaw, pitch = (math.radians(data['view'][key]) for key in ('yaw', 'pitch'))
back = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
rotation = (-back).to_track_quat('-Z', 'Y')
right, up = rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))
# Frame all layouts once: never zoom an individual design to fill its panel.
xs, ys, depths = [], [], []
scenes = []
for i, layout in enumerate(data['layouts']):
    scene = bpy.context.scene if not i else bpy.data.scenes.new(layout['label'])
    scene.name = layout['label']
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x, scene.render.resolution_y = data['width'], data['height']
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(source.with_name(f"{layout['id']}.png"))
    view = scene.display.shading
    view.color_type = 'OBJECT'
    view.show_cavity = True
    view.cavity_type = 'BOTH'
    view.background_type = 'WORLD'
    scene.world = bpy.data.worlds.new(f"{layout['id']} Workbench")
    scene.world.color = (0.09, 0.10, 0.11)
    for mass in layout['masses']:
        obj = bpy.data.objects.new(mass['name'], meshes[mass['shape']])
        scene.collection.objects.link(obj)
        obj.location = coords(mass['at'])
        sx, sy, sz = mass['size']
        assert min(sx, sy, sz) > 0
        obj.scale = (sx, sz, sy)
        obj.rotation_euler.z = mass.get('yaw', 0)
        obj.color = (*mass['color'], 1)
        for corner in obj.bound_box:
            point = obj.location + obj.rotation_euler.to_matrix() @ Vector(tuple(v * s for v, s in zip(corner, obj.scale)))
            xs.append(point.dot(right))
            ys.append(point.dot(up))
            depths.append(point.dot(back))
    scenes.append(scene)

aspect = data['width'] / data['height']
span = max(max(xs) - min(xs), (max(ys) - min(ys)) * aspect) * 1.15
center = right * ((min(xs) + max(xs)) / 2) + up * ((min(ys) + max(ys)) / 2)
for scene in scenes:
    cam = bpy.data.objects.new('Matched composition lens', bpy.data.cameras.new('Massing'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.rotation_euler = rotation.to_euler()
    cam.location = center + back * (max(depths) + span)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = span

bpy.ops.wm.save_as_mainfile(filepath=str(source.with_suffix('.blend')))
for scene in scenes:
    bpy.ops.render.render(write_still=True, scene=scene.name)
    print(f'{scene.name}: {len(scene.objects) - 1} closed proxy meshes; {scene.render.filepath}', flush=True)
