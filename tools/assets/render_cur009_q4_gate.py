"""Identical-rig non-regression gate renderer for CUR-009 Moonpetal Q4."""
from __future__ import annotations

import math
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur009-q4" / "raw"
Q4 = ROOT / "assets/creature/variants/curlet/CUR-009-moonpetal-q4/CUR-009-q4-source.blend"
R2 = ROOT / "assets/creature/variants/curlet/CUR-009-moonpetal-r2/CUR-009-r2-source.blend"


def setup_studio(res=840, samples=48, mode="studio"):
    scene = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.type in ("LIGHT", "CAMERA") or o.name.startswith("_gate_"):
            bpy.data.objects.remove(o, do_unlink=True)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.06

    world = bpy.data.worlds.new("_GateWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0.0, 0.0, 0.0))
    fl = bpy.context.active_object
    fl.name = "_gate_floor"
    fm = bpy.data.materials.new("_gate_floor_mat")
    fb = next(n for n in fm.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    fb.inputs["Roughness"].default_value = 0.94
    fl.data.materials.append(fm)

    def add_area(name, loc, target, power, size, color=(1.0, 1.0, 1.0)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = power
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()

    if mode == "habitat":
        bg.inputs["Color"].default_value = (0.76, 0.87, 0.96, 1.0)
        bg.inputs["Strength"].default_value = 0.85
        fb.inputs["Base Color"].default_value = (0.45, 0.60, 0.37, 1.0)
        sd = bpy.data.lights.new("Sun", type="SUN")
        sd.energy = 2.6
        sd.angle = math.radians(4.5)
        sd.color = (1.0, 0.93, 0.82)
        so = bpy.data.objects.new("Sun", sd)
        scene.collection.objects.link(so)
        so.location = Vector((-2.4, -2.2, 3.0))
        so.rotation_euler = (Vector((0, 0, 0.3)) - so.location).to_track_quat("-Z", "Y").to_euler()
        add_area("Bounce", (2.0, -1.5, 1.5), (0, 0, 0.3), 26.0, 2.2, (0.82, 0.92, 1.0))
    else:
        bg.inputs["Color"].default_value = (0.98, 0.95, 0.91, 1.0)
        bg.inputs["Strength"].default_value = 0.92
        fb.inputs["Base Color"].default_value = (0.96, 0.925, 0.88, 1.0)
        add_area("Key", (-2.2, -1.8, 2.1), (0.0, 0.04, 0.36), 72.0, 1.7, (1.0, 0.985, 0.96))
        add_area("Fill", (2.1, -1.6, 1.3), (0.0, 0.04, 0.30), 36.0, 2.2, (0.93, 0.96, 1.0))
        add_area("Rim", (0.2, 2.3, 1.8), (0.0, 0.04, 0.42), 52.0, 1.6, (0.98, 0.97, 1.0))

    if mode == "clay":
        clay = bpy.data.materials.new("_ClayMat")
        cb = next(n for n in clay.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        cb.inputs["Base Color"].default_value = (0.76, 0.72, 0.68, 1.0)
        cb.inputs["Roughness"].default_value = 0.72
        for o in bpy.data.objects:
            if o.type == "MESH" and not o.name.startswith("_gate_"):
                o.data.materials.clear()
                o.data.materials.append(clay)

    cd = bpy.data.cameras.new("_gate_cam")
    cd.lens = 65.0
    cam = bpy.data.objects.new("_gate_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def aim(cam, yaw_deg, el_deg, dist, target):
    yw, el = math.radians(yaw_deg), math.radians(el_deg)
    cam.location = Vector((
        target.x + math.sin(yw) * math.cos(el) * dist,
        target.y - math.cos(yw) * math.cos(el) * dist,
        target.z + math.sin(el) * dist,
    ))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(R2))
    cam = setup_studio(720, 38, "studio")
    aim(cam, -52.0, 14.0, 1.96, Vector((0.0, 0.04, 0.35)))
    bpy.context.scene.render.filepath = str(RAW / "cur009_r2_34.png")
    bpy.ops.render.render(write_still=True)

    bpy.ops.wm.open_mainfile(filepath=str(Q4))
    cam = setup_studio(840, 52, "studio")
    aim(cam, -52.0, 14.0, 1.96, Vector((0.0, 0.04, 0.35)))
    bpy.context.scene.render.filepath = str(RAW / "cur009_q4_34.png")
    bpy.ops.render.render(write_still=True)

    bpy.context.scene.render.resolution_x = 720
    bpy.context.scene.render.resolution_y = 720
    bpy.context.scene.cycles.samples = 48
    aim(cam, -52.0, 14.0, 1.05, Vector((-0.02, 0.0, 0.56)))
    bpy.context.scene.render.filepath = str(RAW / "cur009_q4_crown.png")
    bpy.ops.render.render(write_still=True)

    bpy.context.scene.render.resolution_x = 580
    bpy.context.scene.render.resolution_y = 580
    bpy.context.scene.cycles.samples = 40

    aim(cam, -42.0, 10.0, 1.15, Vector((-0.04, -0.20, 0.24)))
    bpy.context.scene.render.filepath = str(RAW / "cur009_q4_face.png")
    bpy.ops.render.render(write_still=True)

    for vname, yw, el in (("front", 0.0, 8.0), ("side", -90.0, 8.0), ("rear", 180.0, 10.0)):
        aim(cam, yw, el, 2.02, Vector((0.0, 0.04, 0.35)))
        bpy.context.scene.render.filepath = str(RAW / f"cur009_q4_{vname}.png")
        bpy.ops.render.render(write_still=True)

    bpy.ops.wm.open_mainfile(filepath=str(Q4))
    cam = setup_studio(580, 40, "habitat")
    aim(cam, -52.0, 14.0, 1.98, Vector((0.0, 0.04, 0.35)))
    bpy.context.scene.render.filepath = str(RAW / "cur009_q4_habitat.png")
    bpy.ops.render.render(write_still=True)

    bpy.ops.wm.open_mainfile(filepath=str(Q4))
    cam = setup_studio(580, 36, "clay")
    aim(cam, -52.0, 14.0, 1.96, Vector((0.0, 0.04, 0.35)))
    bpy.context.scene.render.filepath = str(RAW / "cur009_q4_clay.png")
    bpy.ops.render.render(write_still=True)
    print("DONE CUR-009 Q4 CYCLES GATE RENDERS")


if __name__ == "__main__":
    main()
