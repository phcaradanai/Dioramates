"""Render head-to-head comparison of Old A01 Nimbus, Approach A, and Approach B
in both full-color matched-camera (Khronos PBR Neutral) and neutral matte clay.
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "assets" / "creature" / "nimbus" / "recovery" / "previews"

MODELS = [
    ("old_a01", ROOT / "assets" / "creature" / "nimbus" / "nimbus-source.blend"),
    ("approach_a", ROOT / "assets" / "creature" / "nimbus" / "recovery" / "approach_a" / "nimbus-approach-a.blend"),
    ("approach_b", ROOT / "assets" / "creature" / "nimbus" / "recovery" / "approach_b" / "nimbus-approach-b.blend"),
]


def setup_studio(res_x: int = 720, res_y: int = 560, samples: int = 40, clay: bool = False):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0

    # Warm-neutral studio world
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")
    if clay:
        bg.inputs["Color"].default_value = (0.72, 0.72, 0.74, 1.0)
        bg.inputs["Strength"].default_value = 0.65
    else:
        bg.inputs["Color"].default_value = (0.97, 0.94, 0.90, 1.0)
        bg.inputs["Strength"].default_value = 0.90

    # Soft studio floor
    bpy.ops.mesh.primitive_plane_add(size=10.0, location=(0.0, 0.0, 0.0))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    fmat = bpy.data.materials.new("StudioFloorMat")
    bsdf = next(n for n in fmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.58, 0.58, 0.60, 1.0) if clay else (0.95, 0.91, 0.86, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.92
    floor.data.materials.append(fmat)

    def add_area(name, loc, target, power, size, color=(1.0, 1.0, 1.0)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = power
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        direction = Vector(target) - lo.location
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lo

    # Soft 3-point product lighting (neutral clay uses stronger side contrast to reveal valleys)
    if clay:
        add_area("Key", (-1.8, -1.7, 1.85), (0.0, 0.0, 0.28), 75.0, 1.35, (1.0, 0.99, 0.97))
        add_area("Fill", (2.0, -1.2, 1.1), (0.0, 0.0, 0.25), 22.0, 1.8, (0.93, 0.96, 1.0))
        add_area("Rim", (0.2, 2.2, 1.5), (0.0, 0.0, 0.30), 60.0, 1.5, (1.0, 1.0, 1.0))
    else:
        add_area("Key", (-1.6, -1.9, 1.9), (0.0, 0.0, 0.28), 65.0, 1.8, (1.0, 0.985, 0.96))
        add_area("Fill", (1.9, -1.6, 1.2), (0.0, 0.0, 0.25), 36.0, 2.2, (0.94, 0.97, 1.0))
        add_area("Rim", (0.0, 2.1, 1.5), (0.0, 0.0, 0.30), 38.0, 1.8, (1.0, 0.99, 0.98))

    # Optionally override creature meshes with neutral 50% matte clay
    if clay:
        cmat = bpy.data.materials.new("NeutralClay")
        bsdf = next(n for n in cmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = (0.48, 0.49, 0.51, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.72
        bsdf.inputs["Metallic"].default_value = 0.0
        for ob in bpy.data.objects:
            if ob.type == "MESH" and ob.name != "StudioFloor":
                ob.data.materials.clear()
                ob.data.materials.append(cmat)

    # 85 mm lens camera framed cleanly to subject
    cd = bpy.data.cameras.new("StudioCam")
    cd.lens = 85.0
    cam = bpy.data.objects.new("StudioCam", cd)
    bpy.context.scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def frame_camera(cam, yaw_deg: float, elev_deg: float, dist: float, target_z: float = 0.29):
    yaw = math.radians(yaw_deg)
    elev = math.radians(elev_deg)
    x = math.sin(yaw) * math.cos(elev) * dist
    y = -math.cos(yaw) * math.cos(elev) * dist
    z = target_z + math.sin(elev) * dist
    cam.location = Vector((x, y, z))
    direction = Vector((0.0, 0.0, target_z)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for tag, blend_path in MODELS:
        # Full-color 3/4 matched camera
        bpy.ops.wm.open_mainfile(filepath=str(blend_path))
        cam = setup_studio(res_x=720, res_y=540, samples=32, clay=False)
        frame_camera(cam, yaw_deg=-18.0, elev_deg=7.0, dist=2.35, target_z=0.29)
        bpy.context.scene.render.filepath = str(OUT_DIR / f"cmp_{tag}_color_34.png")
        bpy.ops.render.render(write_still=True)

        # Side +X color
        frame_camera(cam, yaw_deg=90.0, elev_deg=5.0, dist=2.35, target_z=0.29)
        bpy.context.scene.render.filepath = str(OUT_DIR / f"cmp_{tag}_color_side.png")
        bpy.ops.render.render(write_still=True)

        # Clay 3/4 & side
        bpy.ops.wm.open_mainfile(filepath=str(blend_path))
        cam = setup_studio(res_x=720, res_y=540, samples=28, clay=True)
        frame_camera(cam, yaw_deg=-18.0, elev_deg=7.0, dist=2.35, target_z=0.29)
        bpy.context.scene.render.filepath = str(OUT_DIR / f"cmp_{tag}_clay_34.png")
        bpy.ops.render.render(write_still=True)

        frame_camera(cam, yaw_deg=90.0, elev_deg=5.0, dist=2.35, target_z=0.29)
        bpy.context.scene.render.filepath = str(OUT_DIR / f"cmp_{tag}_clay_side.png")
        bpy.ops.render.render(write_still=True)

    print("DONE RENDERING A/B COMPARISON")


if __name__ == "__main__":
    main()
