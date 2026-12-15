"""Render every R2 variant (and its previous best) under identical warm-cream Cycles studio rig.

Invoked via run_in_blender.py with FAMILY env var:
  $env:FAMILY='curlet'; python .agents/skills/blender-core/scripts/run_in_blender.py tools/assets/render_family_r2_board.py
"""
from __future__ import annotations

import math
import os
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
FAMILY = os.environ["FAMILY"].lower()
FAM_DIR = ROOT / "assets" / "creature" / "variants" / FAMILY
RAW_OUT = ROOT / "assets" / "creature" / "collection-boards" / FAMILY / "r2" / "raw"


def setup_studio(res=420, samples=26):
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
    bg.inputs["Color"].default_value = (0.98, 0.95, 0.91, 1.0)
    bg.inputs["Strength"].default_value = 0.92

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0.0, 0.0, 0.0))
    fl = bpy.context.active_object
    fl.name = "_gate_floor"
    fm = bpy.data.materials.new("_gate_floor_mat")
    fb = next(n for n in fm.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    fb.inputs["Base Color"].default_value = (0.96, 0.925, 0.88, 1.0)
    fb.inputs["Roughness"].default_value = 0.94
    fl.data.materials.append(fm)

    def add_area(name, loc, target, power, size, color=(1.0, 1.0, 1.0)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = power; ld.size = size; ld.color = color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()

    add_area("Key", (-2.2, -1.8, 2.1), (0.0, 0.04, 0.36), 72.0, 1.7, (1.0, 0.985, 0.96))
    add_area("Fill", (2.1, -1.6, 1.3), (0.0, 0.04, 0.30), 36.0, 2.2, (0.93, 0.96, 1.0))
    add_area("Rim", (0.2, 2.3, 1.8), (0.0, 0.04, 0.42), 52.0, 1.6, (0.98, 0.97, 1.0))

    cd = bpy.data.cameras.new("_gate_cam")
    cd.lens = 62.0
    cam = bpy.data.objects.new("_gate_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def aim(cam, yaw_deg=-50.0, el_deg=14.0, dist=2.08, target=Vector((0.0, 0.03, 0.35))):
    yw, el = math.radians(yaw_deg), math.radians(el_deg)
    cam.location = Vector((
        target.x + math.sin(yw) * math.cos(el) * dist,
        target.y - math.cos(yw) * math.cos(el) * dist,
        target.z + math.sin(el) * dist,
    ))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()


def main():
    RAW_OUT.mkdir(parents=True, exist_ok=True)
    r2_dirs = sorted(d for d in FAM_DIR.iterdir() if d.is_dir() and (d.name.endswith("-r2") or d.name.endswith("-q4")))
    # Use the latest revision per creature ID (e.g. CUR-010 -> q4)
    by_id = {}
    for d in r2_dirs:
        by_id[d.name[:7]] = d
    for cid, d in sorted(by_id.items()):
        blend = next(d.glob("*-source.blend"))
        out_png = RAW_OUT / f"{cid}_r2.png"
        bpy.ops.wm.open_mainfile(filepath=str(blend))
        cam = setup_studio(420, 26)
        dist = 2.28 if FAMILY in ("pipkin", "puddlim", "nimbus") else 2.08
        aim(cam, -50.0, 14.0, dist, Vector((0.0, 0.02, 0.36)))
        bpy.context.scene.render.filepath = str(out_png)
        bpy.ops.render.render(write_still=True)
    print(f"DONE RENDERING {len(by_id)} {FAMILY.upper()} R2 VIEWS")


if __name__ == "__main__":
    main()
