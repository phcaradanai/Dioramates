"""Standardized Cycles studio gate renderer for PUD-009 Pearlescent Q4 Revision 03.

Supports optional `-- --draft`, `--blend <path>`, `--out <dir>`, and `--prefix <name>` so R01,
R02, and R03 can be rendered under strictly identical lighting, camera framing, and scale.
"""

from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BLEND = ROOT / "assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend"
DEFAULT_OUT = ROOT / "reports/art-production/puddlim-q4-candidates/PUD-009/cycles"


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

    def add_area(name, loc, target, power, size, color=(1.0, 1.0, 1.0), shape="RECTANGLE"):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = shape
        ld.energy = power
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()

    # Balanced neutral studio rig + soft broad pure-white pearl diffuser catchlight so polished
    # pearls & mother-of-pearl ridges display plush, unmistakable white specular luster.
    add_area("KeySoftbox", (2.05, -2.10, 2.35), (0.0, 0.04, 0.24), 84.0, 1.50, (1.0, 0.986, 0.968), "DISK")
    add_area("PearlCatchlight", (1.42, -1.85, 2.32), (0.0, -0.02, 0.30), 86.0, 0.62, (1.0, 1.0, 1.0), "DISK")
    add_area("CoolFill", (-2.25, -1.45, 1.35), (0.0, 0.04, 0.24), 34.0, 2.30, (0.92, 0.96, 1.0), "DISK")
    add_area("PearlRim", (0.55, 2.25, 1.95), (0.0, 0.12, 0.28), 58.0, 0.98, (1.0, 0.972, 1.0), "DISK")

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


def resolve_from_root(p: str | Path) -> Path:
    pp = Path(p)
    return pp if pp.is_absolute() else (ROOT / pp).resolve()


def parse_args():
    raw = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    opts = {
        "draft": os.environ.get("GATE_MODE") == "draft",
        "hero_only": os.environ.get("GATE_MODE") == "hero_only",
        "blend": resolve_from_root(os.environ["GATE_BLEND"]) if "GATE_BLEND" in os.environ else DEFAULT_BLEND,
        "out": resolve_from_root(os.environ["GATE_OUT"]) if "GATE_OUT" in os.environ else DEFAULT_OUT,
        "prefix": os.environ.get("GATE_PREFIX", "pud009_q4_"),
    }
    i = 0
    while i < len(raw):
        a = raw[i]
        if a == "draft":
            opts["draft"] = True
        elif a == "hero_only":
            opts["hero_only"] = True
        elif a == "--src" and i + 1 < len(raw):
            opts["blend"] = resolve_from_root(raw[i + 1])
            i += 1
        elif a == "--out" and i + 1 < len(raw):
            opts["out"] = resolve_from_root(raw[i + 1])
            i += 1
        elif a == "--prefix" and i + 1 < len(raw):
            opts["prefix"] = raw[i + 1]
            i += 1
        i += 1
    return opts


def main() -> None:
    opts = parse_args()
    draft = opts["draft"]
    hero_only = opts["hero_only"]
    out_dir: Path = opts["out"]
    prefix: str = opts["prefix"]
    out_dir.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.open_mainfile(filepath=str(opts["blend"]))
    cam = setup_studio(res=512 if draft else 768, samples=16 if draft else 48)
    scene = bpy.context.scene

    # Standardized framing calibrated to Sheet 09 viewing angle, framing, and scale
    shots = [
        ("34.png", 52.0, 12.0, 1.94, Vector((0.0, 0.06, 0.25)), 65.0, 512 if draft else 768),
        ("front.png", 0.0, 10.0, 1.92, Vector((0.0, -0.04, 0.24)), 65.0, 448 if draft else 640),
        ("side.png", 90.0, 8.0, 2.10, Vector((0.0, 0.08, 0.25)), 65.0, 448 if draft else 640),
        ("rear.png", 155.0, 14.0, 2.02, Vector((0.0, 0.10, 0.26)), 65.0, 448 if draft else 640),
        ("close_face.png", 26.0, 8.0, 1.00, Vector((0.02, -0.28, 0.22)), 70.0, 448 if draft else 640),
        ("close_pearls.png", 36.0, 18.0, 0.80, Vector((0.04, -0.17, 0.37)), 72.0, 448 if draft else 640),
        ("close_fin.png", 56.0, 10.0, 0.88, Vector((0.15, -0.16, 0.17)), 72.0, 448 if draft else 640),
        ("close_feet.png", 44.0, 4.0, 0.86, Vector((0.06, -0.03, 0.08)), 72.0, 448 if draft else 640),
        ("tail_front.png", 38.0, 15.0, 1.20, Vector((0.0, 0.30, 0.36)), 70.0, 448 if draft else 640),
        ("tail_side.png", 86.0, 12.0, 1.06, Vector((0.0, 0.34, 0.35)), 70.0, 448 if draft else 640),
        ("tail_rear.png", 162.0, 14.0, 1.12, Vector((0.0, 0.34, 0.35)), 70.0, 448 if draft else 640),
    ]
    if hero_only:
        shots = [shots[0], shots[6], shots[7]]
    elif draft:
        shots = [shots[0], shots[5], shots[6], shots[7], shots[9]]

    for suffix, yaw, el, dist, tgt, lens, res in shots:
        fname = prefix + suffix
        scene.render.resolution_x = res
        scene.render.resolution_y = res
        aim(cam, yaw, el, dist, tgt, lens)
        scene.render.filepath = str(out_dir / fname)
        bpy.ops.render.render(write_still=True)
        print("Rendered:", fname)


if __name__ == "__main__":
    main()
