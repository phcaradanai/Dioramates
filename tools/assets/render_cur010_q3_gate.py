"""Identical-rig non-regression gate renderer for CUR-010 Q1, Q2, and Q3.

Renders Q1, Q2, and Q3 under the EXACT same camera, lens (65 mm), warm-cream soft
studio lighting, denoised Cycles, Khronos PBR Neutral color management, and framing:
  - Full 3/4 matched-camera (yaw=-52°, el=14°)
  - Crystal Crown close-up
  - Crystal Tail close-up
  - Q3 Front, Side (+X), Rear, Habitat daylight
"""
from __future__ import annotations

import math
import os
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q3" / "previews" / "raw"

FILES = {
    "q1": ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q1/CUR-010-q1-source.blend",
    "q2": ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q2/CUR-010-q2-source.blend",
    "q3": ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q3/CUR-010-q3-source.blend",
}


def setup_gate_studio(res_x=720, res_y=720, samples=48, habitat=False):
    scene = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.type in ("LIGHT", "CAMERA") or o.name.startswith("_gate_"):
            bpy.data.objects.remove(o, do_unlink=True)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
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
        return lo

    if habitat:
        bg.inputs["Color"].default_value = (0.76, 0.87, 0.96, 1.0)
        bg.inputs["Strength"].default_value = 0.85
        fb.inputs["Base Color"].default_value = (0.45, 0.60, 0.37, 1.0)
        sd = bpy.data.lights.new("Sun", type="SUN")
        sd.energy = 2.6; sd.angle = math.radians(4.5); sd.color = (1.0, 0.93, 0.82)
        so = bpy.data.objects.new("Sun", sd); scene.collection.objects.link(so)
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
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    only_q3 = os.environ.get("ONLY_Q3") == "1"
    for tag, blend in FILES.items():
        if only_q3 and tag != "q3":
            continue
        bpy.ops.wm.open_mainfile(filepath=str(blend))
        cam = setup_gate_studio(680, 680, samples=44, habitat=False)
        # 1. Exact reference-matched 3/4 view (yaw=-52°, el=14°, dist=1.96)
        aim(cam, -52.0, 14.0, 1.96, Vector((0.0, 0.04, 0.35)))
        bpy.context.scene.render.filepath = str(RAW_DIR / f"{tag}_34.png")
        bpy.ops.render.render(write_still=True)

        # 2. Crystal Crown close-up
        bpy.context.scene.render.resolution_x = 560
        bpy.context.scene.render.resolution_y = 560
        bpy.context.scene.cycles.samples = 40
        aim(cam, -42.0, 14.0, 1.02, Vector((0.0, 0.02, 0.57)))
        bpy.context.scene.render.filepath = str(RAW_DIR / f"{tag}_crown.png")
        bpy.ops.render.render(write_still=True)

        # 3. Crystal Tail close-up
        aim(cam, -98.0, 14.0, 1.02, Vector((0.0, 0.34, 0.27)))
        bpy.context.scene.render.filepath = str(RAW_DIR / f"{tag}_tail.png")
        bpy.ops.render.render(write_still=True)

        if tag == "q3":
            for vname, yw, el in (("q3_front", 0.0, 8.0), ("q3_side", -90.0, 8.0), ("q3_rear", 180.0, 10.0)):
                aim(cam, yw, el, 2.02, Vector((0.0, 0.04, 0.35)))
                bpy.context.scene.render.filepath = str(RAW_DIR / f"{vname}.png")
                bpy.ops.render.render(write_still=True)

    # Habitat daylight for Q3
    bpy.ops.wm.open_mainfile(filepath=str(FILES["q3"]))
    cam = setup_gate_studio(640, 640, samples=38, habitat=True)
    aim(cam, -52.0, 14.0, 1.98, Vector((0.0, 0.04, 0.35)))
    bpy.context.scene.render.filepath = str(RAW_DIR / "q3_habitat.png")
    bpy.ops.render.render(write_still=True)
    print("DONE Q1/Q2/Q3 IDENTICAL-RIG GATE RENDERS")


if __name__ == "__main__":
    main()
