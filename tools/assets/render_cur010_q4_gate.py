"""Identical-rig Cycles renderer for CUR-010 Q4 Crown Lotus Geometry + Candidate C Material."""
from __future__ import annotations

import math
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur010-q4" / "raw"
Q4 = ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend"


def setup_gem_studio(res=768, samples=56, mode="studio"):
    scene = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.type in ("LIGHT", "CAMERA") or o.name.startswith("_gate_"):
            bpy.data.objects.remove(o, do_unlink=True)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 16
    scene.cycles.transmission_bounces = 14
    scene.cycles.glossy_bounces = 10
    scene.cycles.transparent_max_bounces = 12
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.04

    world = bpy.data.worlds.new("_GateWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0.0, 0.0, 0.0))
    fl = bpy.context.active_object
    fl.name = "_gate_floor"
    fm = bpy.data.materials.new("_gate_floor_mat")
    fb = next(n for n in fm.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    fb.inputs["Roughness"].default_value = 0.92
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
        bg.inputs["Color"].default_value = (0.86, 0.83, 0.80, 1.0)
        bg.inputs["Strength"].default_value = 0.72
        fb.inputs["Base Color"].default_value = (0.93, 0.90, 0.86, 1.0)
        add_area("KeySoftbox", (-2.05, -2.00, 2.35), (0.0, 0.02, 0.42), 145.0, 1.45, (1.0, 0.985, 0.96))
        add_area("CoolFill", (2.25, -1.55, 1.25), (0.0, 0.02, 0.36), 42.0, 2.30, (0.90, 0.95, 1.0))
        add_area("GemRimStrip", (0.55, 2.30, 1.95), (0.0, 0.02, 0.48), 88.0, 1.15, (1.0, 0.97, 1.0))

    cd = bpy.data.cameras.new("_gate_cam")
    cd.lens = 65.0
    cam = bpy.data.objects.new("_gate_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def aim(cam, yaw_deg, el_deg, dist, target, lens=65.0):
    cam.data.lens = lens
    yw, el = math.radians(yaw_deg), math.radians(el_deg)
    cam.location = Vector((
        target.x + math.sin(yw) * math.cos(el) * dist,
        target.y - math.cos(yw) * math.cos(el) * dist,
        target.z + math.sin(el) * dist,
    ))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()


def look_at(cam, loc, target, lens=72.0):
    cam.data.lens = lens
    cam.location = Vector(loc)
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(Q4))
    cam = setup_gem_studio(840, 56, "studio")
    aim(cam, -52.0, 14.0, 1.98, Vector((0.0, 0.04, 0.35)), lens=65.0)
    bpy.context.scene.render.filepath = str(RAW / "cur010_q4_crown_after_34.png")
    bpy.ops.render.render(write_still=True)

    bpy.context.scene.render.resolution_x = 768
    bpy.context.scene.render.resolution_y = 768
    bpy.context.scene.cycles.samples = 56
    look_at(cam, (-0.52, -0.82, 0.80), (0.0, 0.01, 0.59), lens=72.0)
    bpy.context.scene.render.filepath = str(RAW / "cur010_q4_crown_after_crown.png")
    bpy.ops.render.render(write_still=True)

    look_at(cam, (-0.34, -0.86, 0.62), (0.0, -0.14, 0.44), lens=72.0)
    bpy.context.scene.render.filepath = str(RAW / "cur010_q4_crown_after_brows.png")
    bpy.ops.render.render(write_still=True)

    bpy.context.scene.render.resolution_x = 580
    bpy.context.scene.render.resolution_y = 580
    bpy.context.scene.cycles.samples = 44
    for vname, yw, el in (("front", 0.0, 8.0), ("side", -90.0, 8.0), ("rear", 180.0, 10.0)):
        aim(cam, yw, el, 2.02, Vector((0.0, 0.04, 0.35)), lens=65.0)
        bpy.context.scene.render.filepath = str(RAW / f"cur010_q4_crown_after_{vname}.png")
        bpy.ops.render.render(write_still=True)

    bpy.ops.wm.open_mainfile(filepath=str(Q4))
    cam = setup_gem_studio(580, 48, "habitat")
    aim(cam, -52.0, 14.0, 1.98, Vector((0.0, 0.04, 0.35)), lens=65.0)
    bpy.context.scene.render.filepath = str(RAW / "cur010_q4_crown_after_habitat.png")
    bpy.ops.render.render(write_still=True)
    print("DONE CUR-010 Q4 CROWN GEOMETRY CYCLES RENDERS")


if __name__ == "__main__":
    main()
