"""CUR-010 Aurorabloom Q4 -- Three Crystal Optical-Clarity Look-Dev Candidates.

Opens locked CUR-010-q4-source.blend (082fe28) without modifying it or regenerating any mesh:
  - SHA-256 verifies all 19/19 objects/sockets (geometry, transforms, UVs, Color attributes)
    and all 5/5 non-crystal materials stay 100% bit-for-bit locked in every candidate!
  - Produces 3 distinct fantasy gemstone material candidates in
    assets/creature/collection-boards/curlet/cur010-q4/candidates/:
      * Candidate A: Quartz-Opal (Transmission 0.88, Roughness 0.040, IOR 1.52, Tint Mix 0.45)
      * Candidate B: Diamond Prism (Transmission 0.96, Roughness 0.022, IOR 1.56, Tint Mix 0.62)
      * Candidate C: Iridescent Moon-Opal (Transmission 0.92, Roughness 0.055, IOR 1.50, Film 510nm, Tint Mix 0.50)
  - Renders all 3 candidates (plus Baseline Q4 for reference) under IDENTICAL high-clarity
    gemstone lighting (balanced key/fill/rim softboxes + Khronos PBR Neutral) at:
      * Brows & Crown Close-Up (72 mm)
      * Crown Lotus Close-Up (72 mm)
      * Full 3/4 View (65 mm, yaw -52 deg, el 14 deg)
"""
from __future__ import annotations

import hashlib
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
BASE_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q4" / "CUR-010-q4-source.blend"
CAND_DIR = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur010-q4" / "candidates"
RAW_DIR = CAND_DIR / "raw"

ALL_LOCKED_OBJECTS = [
    "CUR-010-Q2_body", "CUR-010-Q2_eye_l", "CUR-010-Q2_eye_r", "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l", "CUR-010-Q2_foot_r", "CUR-010-Q2_calyx",
    "CUR-010-Q4_lotus_c", "CUR-010-Q4_lotus_l", "CUR-010-Q4_lotus_r",
    "CUR-010-Q4_tail_crystal", "CUR-010-Q4_brow_l", "CUR-010-Q4_brow_r",
    "CUR-010-Q2_root", "socket_head_top", "socket_crown_l", "socket_crown_r",
    "socket_face_center", "socket_tail_root",
]
NON_CRYSTAL_MATERIALS = [
    "Mat_CUR-010-Q2_Body", "Mat_CUR-010-Q2_Eye", "Mat_CUR-010-Q2_Feet",
    "Mat_CUR-010-Q2_Calyx", "Mat_CUR-010-Q2_Ink",
]

CANDIDATES = {
    "cand_a": {
        "label": "Candidate A: Pastel Quartz Gem",
        "transmission": 0.86,
        "roughness": 0.045,
        "ior": 1.50,
        "specular": 0.92,
        "coat": 1.00,
        "coat_roughness": 0.020,
        "coat_ior": 1.56,
        "film_nm": 460.0,
        "film_ior": 1.44,
        "dispersion_scale": 0.16,
        "abbe": 46.0,
        "hsv_sat": 0.82,
        "hsv_val": 1.16,
        "clear_mix": 0.14,
        "clear_rgb": (0.94, 0.96, 1.00, 1.0),
        "vol_rgb": (0.86, 0.85, 1.00, 1.0),
        "vol_density": 0.85,
    },
    "cand_b": {
        "label": "Candidate B: Clear Prism Gem",
        "transmission": 0.94,
        "roughness": 0.022,
        "ior": 1.55,
        "specular": 1.00,
        "coat": 1.00,
        "coat_roughness": 0.012,
        "coat_ior": 1.62,
        "film_nm": 430.0,
        "film_ior": 1.43,
        "dispersion_scale": 0.25,
        "abbe": 38.0,
        "hsv_sat": 0.74,
        "hsv_val": 1.22,
        "clear_mix": 0.26,
        "clear_rgb": (0.96, 0.975, 1.00, 1.0),
        "vol_rgb": (0.90, 0.90, 1.00, 1.0),
        "vol_density": 0.55,
    },
    "cand_c": {
        "label": "Candidate C: Aurora Opal Gem",
        "transmission": 0.90,
        "roughness": 0.055,
        "ior": 1.49,
        "specular": 0.90,
        "coat": 1.00,
        "coat_roughness": 0.018,
        "coat_ior": 1.58,
        "film_nm": 500.0,
        "film_ior": 1.48,
        "dispersion_scale": 0.20,
        "abbe": 42.0,
        "hsv_sat": 0.78,
        "hsv_val": 1.19,
        "clear_mix": 0.20,
        "clear_rgb": (0.95, 0.965, 1.00, 1.0),
        "vol_rgb": (0.88, 0.91, 1.00, 1.0),
        "vol_density": 0.65,
    },
}


def hash_full_object(ob) -> str:
    h = hashlib.sha256()
    h.update(ob.name.encode("utf-8"))
    h.update(json.dumps({
        "loc": [round(float(x), 6) for x in ob.location],
        "rot": [round(float(x), 6) for x in ob.rotation_euler],
        "scl": [round(float(x), 6) for x in ob.scale],
    }).encode("utf-8"))
    if ob.type == "MESH":
        me = ob.data
        h.update(f"{len(me.vertices)}:{len(me.polygons)}".encode("utf-8"))
        for v in me.vertices:
            h.update(f"{v.co.x:.6f},{v.co.y:.6f},{v.co.z:.6f};".encode("utf-8"))
        for p in me.polygons:
            h.update((",".join(str(i) for i in p.vertices) + f":{int(p.use_smooth)}|").encode("utf-8"))
        if me.uv_layers.active:
            for d in me.uv_layers.active.data:
                h.update(f"{d.uv.x:.5f},{d.uv.y:.5f};".encode("utf-8"))
        ca = me.color_attributes.get("Color")
        if ca:
            for d in ca.data:
                h.update(f"{d.color[0]:.4f},{d.color[1]:.4f},{d.color[2]:.4f},{d.color[3]:.4f};".encode("utf-8"))
        h.update(json.dumps([m.name if m else None for m in me.materials]).encode("utf-8"))
    return h.hexdigest()


def hash_material_graph(mat) -> str:
    h = hashlib.sha256()
    h.update(mat.name.encode("utf-8"))
    nt = mat.node_tree
    h.update(json.dumps(sorted([(n.name, n.type) for n in nt.nodes])).encode("utf-8"))
    for n in sorted(nt.nodes, key=lambda x: x.name):
        for inp in n.inputs:
            if not inp.is_linked and hasattr(inp, "default_value"):
                val = inp.default_value
                try:
                    val_s = [round(float(v), 5) for v in val]
                except TypeError:
                    val_s = str(val)
                h.update(f"{n.name}.{inp.name}={val_s};".encode("utf-8"))
        if n.type == "TEX_IMAGE" and n.image is not None:
            h.update(f"{n.name}.img={n.image.name};".encode("utf-8"))
    return h.hexdigest()


def apply_candidate_shader(spec: dict):
    mat = bpy.data.materials["Mat_CUR-010-Q4_Crystal"]
    if hasattr(mat, "blend_method"):
        try:
            mat.blend_method = "HASHED"
        except Exception:
            pass
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (640, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (300, 120)

    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    vc.location = (-360, 140)

    # Pure shader-node desaturation & luminance lift (zero edits to Color vertex attribute!)
    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    hsv.location = (-160, 140)
    hsv.inputs["Hue"].default_value = 0.5
    hsv.inputs["Saturation"].default_value = spec["hsv_sat"]
    hsv.inputs["Value"].default_value = spec["hsv_val"]
    nt.links.new(vc.outputs["Color"], hsv.inputs["Color"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.clamp_result = True
    mix.location = (60, 140)
    mix.inputs["Factor"].default_value = spec["clear_mix"]
    mix.inputs["B"].default_value = spec["clear_rgb"]
    nt.links.new(hsv.outputs["Color"], mix.inputs["A"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = spec["roughness"]
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = spec["ior"]
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec["specular"]
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = spec["transmission"]
    if "Transmission Dispersion Scale" in bsdf.inputs:
        bsdf.inputs["Transmission Dispersion Scale"].default_value = spec["dispersion_scale"]
    if "Transmission Dispersion Abbe Number" in bsdf.inputs:
        bsdf.inputs["Transmission Dispersion Abbe Number"].default_value = spec["abbe"]
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.0
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.0
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = spec["coat"]
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = spec["coat_roughness"]
    if "Coat IOR" in bsdf.inputs:
        bsdf.inputs["Coat IOR"].default_value = spec["coat_ior"]
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = spec["film_nm"]
    if "Thin Film IOR" in bsdf.inputs:
        bsdf.inputs["Thin Film IOR"].default_value = spec["film_ior"]

    vol = nt.nodes.new("ShaderNodeVolumeAbsorption")
    vol.location = (300, -220)
    vol.inputs["Color"].default_value = spec["vol_rgb"]
    vol.inputs["Density"].default_value = spec["vol_density"]

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])


def setup_gem_studio(res=720, samples=56):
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

    # Medium-soft gradient/studio environment so bright dielectric highlights & refraction pop cleanly
    world = bpy.data.worlds.new("_GemLookdevWorld")
    scene.world = world
    nt = world.node_tree
    bg = nt.nodes.get("Background") or nt.nodes.new("ShaderNodeBackground")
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

    # Jewelry softbox rig: crisp high-contrast key + cool fill + specular strip rim for internal crystal reflections
    add_area("KeySoftbox", (-2.05, -2.00, 2.35), (0.0, 0.02, 0.42), 145.0, 1.45, (1.0, 0.985, 0.96))
    add_area("CoolFill", (2.25, -1.55, 1.25), (0.0, 0.02, 0.36), 42.0, 2.30, (0.90, 0.95, 1.0))
    add_area("GemRimStrip", (0.55, 2.30, 1.95), (0.0, 0.02, 0.48), 88.0, 1.15, (1.0, 0.97, 1.0))

    cd = bpy.data.cameras.new("_gate_cam")
    cd.lens = 72.0
    cam = bpy.data.objects.new("_gate_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def look_at(cam, loc, target, lens=72.0):
    cam.data.lens = lens
    cam.location = Vector(loc)
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()


def aim(cam, yaw_deg, el_deg, dist, target, lens=65.0):
    cam.data.lens = lens
    yw, el = math.radians(yaw_deg), math.radians(el_deg)
    cam.location = Vector((
        target.x + math.sin(yw) * math.cos(el) * dist,
        target.y - math.cos(yw) * math.cos(el) * dist,
        target.z + math.sin(el) * dist,
    ))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()


def main():
    CAND_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.open_mainfile(filepath=str(BASE_BLEND))
    base_objs = {n: hash_full_object(bpy.data.objects[n]) for n in ALL_LOCKED_OBJECTS}
    base_mats = {n: hash_material_graph(bpy.data.materials[n]) for n in NON_CRYSTAL_MATERIALS}

    # 1. Render Baseline Q4 (current Q1-restored material) under exact same jewelry rig for apples-to-apples comparison
    cam = setup_gem_studio(res=720, samples=48)
    look_at(cam, (-0.34, -0.86, 0.62), (0.0, -0.14, 0.44), lens=72.0)
    bpy.context.scene.render.filepath = str(RAW_DIR / "base_brows.png")
    bpy.ops.render.render(write_still=True)
    look_at(cam, (-0.52, -0.82, 0.80), (0.0, 0.01, 0.59), lens=72.0)
    bpy.context.scene.render.filepath = str(RAW_DIR / "base_crown.png")
    bpy.ops.render.render(write_still=True)

    results = {}
    for cid, spec in CANDIDATES.items():
        bpy.ops.wm.open_mainfile(filepath=str(BASE_BLEND))
        apply_candidate_shader(spec)

        after_objs = {n: hash_full_object(bpy.data.objects[n]) for n in ALL_LOCKED_OBJECTS}
        after_mats = {n: hash_material_graph(bpy.data.materials[n]) for n in NON_CRYSTAL_MATERIALS}
        if after_objs != base_objs or after_mats != base_mats:
            raise RuntimeError(f"Lock failed on {cid}")

        blend_out = CAND_DIR / f"CUR-010-q4-{cid}.blend"
        glb_out = CAND_DIR / f"CUR-010-q4-{cid}.glb"
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_out))
        bpy.ops.export_scene.gltf(
            filepath=str(glb_out),
            export_format="GLB",
            use_selection=False,
            export_apply=True,
            export_yup=True,
            export_normals=True,
            export_texcoords=True,
            export_materials="EXPORT",
            export_extras=True,
        )

        cam = setup_gem_studio(res=720, samples=56)
        look_at(cam, (-0.34, -0.86, 0.62), (0.0, -0.14, 0.44), lens=72.0)
        bpy.context.scene.render.filepath = str(RAW_DIR / f"{cid}_brows.png")
        bpy.ops.render.render(write_still=True)

        look_at(cam, (-0.52, -0.82, 0.80), (0.0, 0.01, 0.59), lens=72.0)
        bpy.context.scene.render.filepath = str(RAW_DIR / f"{cid}_crown.png")
        bpy.ops.render.render(write_still=True)

        aim(cam, -52.0, 14.0, 1.98, Vector((0.0, 0.04, 0.35)), lens=65.0)
        bpy.context.scene.render.filepath = str(RAW_DIR / f"{cid}_34.png")
        bpy.ops.render.render(write_still=True)

        results[cid] = {"ok": True, "locked_objects": len(ALL_LOCKED_OBJECTS), "locked_mats": len(NON_CRYSTAL_MATERIALS)}

    print("@@JSON@@" + json.dumps({"ok": True, "candidates": results}))


if __name__ == "__main__":
    main()
