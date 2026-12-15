"""Standardized Cycles studio renderer for all Puddlim Q4 variants (matching approved PUD-009 R03)."""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from textures import VARIANT_META  # noqa: E402


def setup_studio(res: int = 768, samples: int = 48):
    scene = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.type in ("LIGHT", "CAMERA") or o.name.startswith("_gate_"):
            bpy.data.objects.remove(o, do_unlink=True)

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 12
    scene.cycles.transmission_bounces = 8
    scene.cycles.glossy_bounces = 8
    scene.cycles.transparent_max_bounces = 8
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.52

    world = bpy.data.worlds.new("_GateWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.985, 0.955, 0.912, 1.0)
    bg.inputs["Strength"].default_value = 0.62

    bpy.ops.mesh.primitive_plane_add(size=30.0, location=(0.0, 0.0, 0.0))
    fl = bpy.context.active_object
    fl.name = "_gate_floor"
    fm = bpy.data.materials.new("_gate_floor_mat")
    fb = next(n for n in fm.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    fb.inputs["Base Color"].default_value = (0.99, 0.96, 0.918, 1.0)
    fb.inputs["Roughness"].default_value = 0.94
    fb.inputs["Emission Color"].default_value = (1.0, 0.962, 0.905, 1.0)
    fb.inputs["Emission Strength"].default_value = 0.14
    fl.data.materials.append(fm)

    def add_area(name, loc, target, power, size, color=(1.0, 1.0, 1.0)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = "DISK"
        ld.energy = power
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()

    add_area("KeySoftbox", (2.05, -2.10, 2.35), (0.0, 0.04, 0.24), 84.0, 1.50, (1.0, 0.986, 0.968))
    add_area("PearlCatchlight", (1.42, -1.85, 2.32), (0.0, -0.02, 0.30), 86.0, 0.62, (1.0, 1.0, 1.0))
    add_area("CoolFill", (-2.25, -1.45, 1.35), (0.0, 0.04, 0.24), 34.0, 2.30, (0.92, 0.96, 1.0))
    add_area("PearlRim", (0.55, 2.25, 1.95), (0.0, 0.12, 0.28), 58.0, 0.98, (1.0, 0.972, 1.0))

    cd = bpy.data.cameras.new("_gate_cam")
    cd.lens = 65.0
    cam = bpy.data.objects.new("_gate_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def aim(cam, yaw_deg: float, el_deg: float, dist: float, target: Vector, lens: float = 65.0):
    cam.data.lens = lens
    yw, el = math.radians(yaw_deg), math.radians(el_deg)
    cam.location = Vector(
        (
            target.x + math.sin(yw) * math.cos(el) * dist,
            target.y - math.cos(yw) * math.cos(el) * dist,
            target.z + math.sin(el) * dist,
        )
    )
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()


def render_variant(vid: str, draft: bool) -> None:
    meta = VARIANT_META[vid]
    blend_path = ROOT / "assets/creature/variants/puddlim" / f"{vid}-{meta['slug']}-q4" / f"{vid}-q4-source.blend"
    out_dir = ROOT / "reports/art-production/puddlim-q4-candidates" / vid / "cycles"
    out_dir.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.open_mainfile(filepath=str(blend_path))
    cam = setup_studio(res=512 if draft else 768, samples=16 if draft else 48)
    scene = bpy.context.scene

    shots = [
        ("34.png", 52.0, 12.0, 1.94, Vector((0.0, 0.06, 0.25)), 65.0, 512 if draft else 768),
        ("front.png", 0.0, 10.0, 1.92, Vector((0.0, -0.04, 0.24)), 65.0, 448 if draft else 640),
        ("side.png", 90.0, 8.0, 2.10, Vector((0.0, 0.08, 0.25)), 65.0, 448 if draft else 640),
        ("rear.png", 155.0, 14.0, 2.02, Vector((0.0, 0.10, 0.26)), 65.0, 448 if draft else 640),
    ]
    if vid == "PUD-007":
        shots.extend([
            ("close_bubble.png", 124.0, 16.0, 0.92, Vector((0.0, 0.36, 0.27)), 75.0, 480 if draft else 680),
            ("close_fin.png", 62.0, 10.0, 0.92, Vector((0.17, -0.14, 0.17)), 75.0, 480 if draft else 680),
        ])
    if draft:
        if vid == "PUD-007":
            shots = [shots[0], shots[4], shots[5]]
        else:
            shots = [shots[0], shots[1]]

    for suffix, yaw, el, dist, tgt, lens, res in shots:
        fname = f"{vid.lower().replace('-', '')}_q4_{suffix}"
        scene.render.resolution_x = res
        scene.render.resolution_y = res
        aim(cam, yaw, el, dist, tgt, lens)
        scene.render.filepath = str(out_dir / fname)
        bpy.ops.render.render(write_still=True)
        print(f"[{vid}] Rendered {fname}")


def main() -> None:
    raw = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--variants", nargs="+", required=True)
    ap.add_argument("--draft", action="store_true")
    args = ap.parse_args(raw)
    targets = [f"PUD-{i:03}" for i in range(1, 9)] if args.variants == ["all"] else args.variants
    for vid in targets:
        render_variant(vid, args.draft)


if __name__ == "__main__":
    main()
