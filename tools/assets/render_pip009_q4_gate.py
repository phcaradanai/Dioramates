"""Reference-matched Cycles studio renderer + close-ups for PIP-009 Celestip Q4."""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
BLEND_PATH = ROOT / "assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.blend"
RAW_DIR = ROOT / "assets/creature/collection-boards/pipkin/pip009-q4/raw"


def setup_gem_studio(res: int = 768, samples: int = 56):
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
    bg.inputs["Color"].default_value = (0.86, 0.83, 0.80, 1.0)
    bg.inputs["Strength"].default_value = 0.72

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0.0, 0.0, 0.0))
    fl = bpy.context.active_object
    fl.name = "_gate_floor"
    fm = bpy.data.materials.new("_gate_floor_mat")
    fb = next(n for n in fm.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    fb.inputs["Base Color"].default_value = (0.93, 0.90, 0.86, 1.0)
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

    add_area("KeySoftbox", (-2.05, -2.00, 2.35), (0.0, 0.02, 0.42), 145.0, 1.45, (1.0, 0.985, 0.96))
    add_area("CoolFill", (2.25, -1.55, 1.25), (0.0, 0.02, 0.36), 42.0, 2.30, (0.90, 0.95, 1.0))
    add_area("GemRimStrip", (0.55, 2.30, 1.95), (0.0, 0.02, 0.48), 88.0, 1.15, (1.0, 0.97, 1.0))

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


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    cam = setup_gem_studio(res=768, samples=48)
    scene = bpy.context.scene

    shots = [
        ("pip009_q4_34.png", -56.0, 12.0, 2.15, Vector((-0.02, 0.03, 0.35)), 65.0, 768),
        ("pip009_q4_front.png", 0.0, 8.0, 2.15, Vector((0.0, 0.0, 0.35)), 65.0, 640),
        ("pip009_q4_side.png", -90.0, 10.0, 2.15, Vector((0.0, 0.04, 0.35)), 65.0, 640),
        ("pip009_q4_back.png", 150.0, 14.0, 2.15, Vector((0.0, 0.04, 0.35)), 65.0, 640),
        ("pip009_q4_close_ears_buds.png", -32.0, 14.0, 1.18, Vector((0.0, -0.02, 0.52)), 68.0, 640),
        ("pip009_q4_close_face_belly.png", -18.0, 4.0, 1.05, Vector((0.0, -0.24, 0.21)), 68.0, 640),
        ("pip009_q4_close_face_only.png", -14.0, 6.0, 0.92, Vector((0.0, -0.26, 0.24)), 68.0, 640),
        ("pip009_q4_close_tail.png", -115.0, 16.0, 1.05, Vector((0.0, 0.27, 0.20)), 68.0, 640),
    ]
    for fname, yaw, el, dist, tgt, lens, res in shots:
        scene.render.resolution_x = res
        scene.render.resolution_y = res
        aim(cam, yaw, el, dist, tgt, lens)
        scene.render.filepath = str(RAW_DIR / fname)
        bpy.ops.render.render(write_still=True)
        print("Rendered:", fname)


if __name__ == "__main__":
    main()
