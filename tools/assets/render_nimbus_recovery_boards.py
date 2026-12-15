"""Render complete inspection suite for the finalized Nimbus recovery candidate:
- Matched-camera 3/4, Front, Side +X, Side -X, Rear
- Neutral matte clay 3/4 & Side +X
- 8-angle 360-degree turntable
- 4 close-ups (lobe valleys, face/mouth/cheek, grounded feet, rear thickness)
- Habitat-like warm daylight render
"""
from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
BLEND = ROOT / "assets" / "creature" / "nimbus" / "recovery" / "nimbus-recovery-source.blend"
RAW_DIR = ROOT / "assets" / "creature" / "nimbus" / "recovery" / "previews" / "raw"


def setup_scene(res_x: int = 720, res_y: int = 560, samples: int = 36, mode: str = "studio"):
    scene = bpy.context.scene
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
    scene.view_settings.exposure = 0.0

    world = bpy.data.worlds.new("LookdevWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")

    bpy.ops.mesh.primitive_plane_add(size=12.0, location=(0.0, 0.0, 0.0))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    fmat = bpy.data.materials.new("StudioFloorMat")
    fbsdf = next(n for n in fmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    fbsdf.inputs["Roughness"].default_value = 0.92
    floor.data.materials.append(fmat)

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

    if mode == "clay":
        bg.inputs["Color"].default_value = (0.72, 0.72, 0.74, 1.0)
        bg.inputs["Strength"].default_value = 0.65
        fbsdf.inputs["Base Color"].default_value = (0.58, 0.58, 0.60, 1.0)
        add_area("Key", (-1.8, -1.7, 1.85), (0.0, 0.0, 0.28), 75.0, 1.35, (1.0, 0.99, 0.97))
        add_area("Fill", (2.0, -1.2, 1.1), (0.0, 0.0, 0.25), 22.0, 1.8, (0.93, 0.96, 1.0))
        add_area("Rim", (0.2, 2.2, 1.5), (0.0, 0.0, 0.30), 60.0, 1.5, (1.0, 1.0, 1.0))
        cmat = bpy.data.materials.new("NeutralClay")
        cbsdf = next(n for n in cmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        cbsdf.inputs["Base Color"].default_value = (0.48, 0.49, 0.51, 1.0)
        cbsdf.inputs["Roughness"].default_value = 0.72
        for ob in bpy.data.objects:
            if ob.type == "MESH" and ob.name != "StudioFloor":
                ob.data.materials.clear()
                ob.data.materials.append(cmat)
    elif mode == "habitat":
        # Cozy warm golden-hour forest meadow daylight
        bg.inputs["Color"].default_value = (0.76, 0.87, 0.96, 1.0)
        bg.inputs["Strength"].default_value = 0.85
        fbsdf.inputs["Base Color"].default_value = (0.44, 0.59, 0.36, 1.0)
        sun_d = bpy.data.lights.new("Sun", type="SUN")
        sun_d.energy = 2.6
        sun_d.angle = math.radians(4.5)
        sun_d.color = (1.0, 0.93, 0.82)
        sun = bpy.data.objects.new("Sun", sun_d)
        scene.collection.objects.link(sun)
        sun.location = Vector((-2.5, -2.2, 3.2))
        sun.rotation_euler = (Vector((0.0, 0.0, 0.25)) - sun.location).to_track_quat("-Z", "Y").to_euler()
        add_area("SkyBounce", (1.8, -1.6, 1.5), (0.0, 0.0, 0.25), 26.0, 2.4, (0.80, 0.91, 1.0))
    else:
        bg.inputs["Color"].default_value = (0.97, 0.94, 0.90, 1.0)
        bg.inputs["Strength"].default_value = 0.92
        fbsdf.inputs["Base Color"].default_value = (0.95, 0.91, 0.86, 1.0)
        add_area("Key", (-1.6, -1.9, 1.9), (0.0, 0.0, 0.28), 66.0, 1.8, (1.0, 0.985, 0.96))
        add_area("Fill", (1.9, -1.6, 1.2), (0.0, 0.0, 0.25), 36.0, 2.2, (0.94, 0.97, 1.0))
        add_area("Rim", (0.0, 2.1, 1.5), (0.0, 0.0, 0.30), 38.0, 1.8, (1.0, 0.99, 0.98))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 85.0
    cam = bpy.data.objects.new("Cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def aim(cam, yaw_deg: float, elev_deg: float, dist: float, target=(0.0, 0.0, 0.28)):
    yaw = math.radians(yaw_deg)
    elev = math.radians(elev_deg)
    tx, ty, tz = target
    cam.location = Vector((
        tx + math.sin(yaw) * math.cos(elev) * dist,
        ty - math.cos(yaw) * math.cos(elev) * dist,
        tz + math.sin(elev) * dist,
    ))
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()


def main():
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Studio color views
    bpy.ops.wm.open_mainfile(filepath=str(BLEND))
    cam = setup_scene(800, 620, samples=42, mode="studio")
    views = [
        ("final_34", -18.0, 7.0, 2.30),
        ("final_front", 0.0, 4.0, 2.30),
        ("final_side_pos", 90.0, 4.0, 2.30),
        ("final_side_neg", -90.0, 4.0, 2.30),
        ("final_rear", 180.0, 6.0, 2.30),
    ]
    for name, yw, el, d in views:
        aim(cam, yw, el, d)
        bpy.context.scene.render.filepath = str(RAW_DIR / f"{name}.png")
        bpy.ops.render.render(write_still=True)

    # 2. 8-angle 360 turntable (compact 520x420 for contact sheet)
    bpy.context.scene.render.resolution_x = 520
    bpy.context.scene.render.resolution_y = 420
    bpy.context.scene.cycles.samples = 24
    for i in range(8):
        ang = i * 45.0
        aim(cam, ang, 10.0, 2.35)
        bpy.context.scene.render.filepath = str(RAW_DIR / f"turn_{i:02d}_{int(ang):03d}.png")
        bpy.ops.render.render(write_still=True)

    # 3. 4 detail close-ups
    bpy.context.scene.render.resolution_x = 640
    bpy.context.scene.render.resolution_y = 500
    bpy.context.scene.cycles.samples = 36
    # Close-up: face (eyes, 0-coplanar smile, ultra-flush cheek)
    aim(cam, -12.0, 4.0, 1.08, target=(0.0, -0.18, 0.27))
    bpy.context.scene.render.filepath = str(RAW_DIR / "close_face.png")
    bpy.ops.render.render(write_still=True)
    # Close-up: upper & mid-shoulder lobe valley
    aim(cam, -32.0, 18.0, 1.25, target=(-0.10, -0.02, 0.42))
    bpy.context.scene.render.filepath = str(RAW_DIR / "close_valleys.png")
    bpy.ops.render.render(write_still=True)
    # Close-up: grounded feet & belly crease
    aim(cam, -16.0, -1.0, 1.25, target=(0.0, -0.02, 0.08))
    bpy.context.scene.render.filepath = str(RAW_DIR / "close_feet.png")
    bpy.ops.render.render(write_still=True)
    # Close-up: rear pillow thickness
    aim(cam, 145.0, 14.0, 1.95, target=(0.0, 0.02, 0.28))
    bpy.context.scene.render.filepath = str(RAW_DIR / "close_rear.png")
    bpy.ops.render.render(write_still=True)

    # 4. Neutral matte clay 3/4 & side
    bpy.ops.wm.open_mainfile(filepath=str(BLEND))
    cam = setup_scene(720, 560, samples=30, mode="clay")
    aim(cam, -18.0, 7.0, 2.30)
    bpy.context.scene.render.filepath = str(RAW_DIR / "final_clay_34.png")
    bpy.ops.render.render(write_still=True)
    aim(cam, 90.0, 4.0, 2.30)
    bpy.context.scene.render.filepath = str(RAW_DIR / "final_clay_side.png")
    bpy.ops.render.render(write_still=True)

    # 5. Habitat-like warm daylight render
    bpy.ops.wm.open_mainfile(filepath=str(BLEND))
    cam = setup_scene(720, 560, samples=36, mode="habitat")
    aim(cam, -18.0, 10.0, 2.30)
    bpy.context.scene.render.filepath = str(RAW_DIR / "final_habitat.png")
    bpy.ops.render.render(write_still=True)

    print("DONE FINAL INSPECTION SUITE")


if __name__ == "__main__":
    main()
