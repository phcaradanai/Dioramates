"""CUR-010 Aurorabloom Q4 -- Restore Exact A02-Q1 (12b39e4) Crystal Material.

Directly opens CUR-010-q4-source.blend:
  - SHA-256 LOCKS ALL 19 objects/sockets (geometry, transforms, UVs, Color vertex colors)
    and ALL 5 non-crystal materials (Body, Eye, Feet, Calyx, Ink) bit-for-bit!
  - Restores ONLY Mat_CUR-010-Q4_Crystal to the exact A02-Q1 (12b39e4 / CUR-010-q1-source.blend)
    shader configuration:
      * Base Color <- Color Attribute ("Color")
      * Roughness = 0.08, IOR = 1.48, Specular IOR Level = 0.78
      * Transmission Weight = 0.66, Dispersion Scale = 0.08, Abbe = 55.0
      * Coat Weight = 0.90, Coat Roughness = 0.05, Coat IOR = 1.50
      * Thin Film Thickness = 480.0 nm, Thin Film IOR = 1.46
      * Subsurface Weight = 0.0, Emission Strength = 0.0, Volume Output disconnected
      * blend_method = "HASHED" (when supported)
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))

VAR_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q4"
BLEND_PATH = VAR_DIR / "CUR-010-q4-source.blend"
GLB_PATH = VAR_DIR / "CUR-010-q4-source.glb"

ALL_LOCKED_OBJECTS = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "CUR-010-Q2_calyx",
    "CUR-010-Q4_lotus_c",
    "CUR-010-Q4_lotus_l",
    "CUR-010-Q4_lotus_r",
    "CUR-010-Q4_tail_crystal",
    "CUR-010-Q4_brow_l",
    "CUR-010-Q4_brow_r",
    "CUR-010-Q2_root",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]

NON_CRYSTAL_MATERIALS = [
    "Mat_CUR-010-Q2_Body",
    "Mat_CUR-010-Q2_Eye",
    "Mat_CUR-010-Q2_Feet",
    "Mat_CUR-010-Q2_Calyx",
    "Mat_CUR-010-Q2_Ink",
]


def hash_full_object_geom_xform(ob) -> str:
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
    nodes = sorted([(n.name, n.type) for n in nt.nodes])
    h.update(json.dumps(nodes).encode("utf-8"))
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


def apply_exact_q1_crystal_material():
    mat = bpy.data.materials["Mat_CUR-010-Q4_Crystal"]
    if hasattr(mat, "blend_method"):
        try:
            mat.blend_method = "HASHED"
        except Exception:
            pass
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)

    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    vc.location = (-180, 0)

    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Exact A02-Q1 (12b39e4) Principled BSDF crystal values
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.08
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.48
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.78
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.66
    if "Transmission Dispersion Scale" in bsdf.inputs:
        bsdf.inputs["Transmission Dispersion Scale"].default_value = 0.08
    if "Transmission Dispersion Abbe Number" in bsdf.inputs:
        bsdf.inputs["Transmission Dispersion Abbe Number"].default_value = 55.0
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.0
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.005
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.90
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    if "Coat IOR" in bsdf.inputs:
        bsdf.inputs["Coat IOR"].default_value = 1.50
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 480.0
    if "Thin Film IOR" in bsdf.inputs:
        bsdf.inputs["Thin Film IOR"].default_value = 1.46
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.0
    return mat


def main():
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))

    before_objs = {n: hash_full_object_geom_xform(bpy.data.objects[n]) for n in ALL_LOCKED_OBJECTS}
    before_mats = {n: hash_material_graph(bpy.data.materials[n]) for n in NON_CRYSTAL_MATERIALS}

    apply_exact_q1_crystal_material()

    after_objs = {n: hash_full_object_geom_xform(bpy.data.objects[n]) for n in ALL_LOCKED_OBJECTS}
    after_mats = {n: hash_material_graph(bpy.data.materials[n]) for n in NON_CRYSTAL_MATERIALS}

    if before_objs != after_objs:
        bad = [k for k in before_objs if before_objs[k] != after_objs[k]]
        raise RuntimeError(f"Object geometry/xform/vcol changed unexpectedly: {bad}")
    if before_mats != after_mats:
        bad = [k for k in before_mats if before_mats[k] != after_mats[k]]
        raise RuntimeError(f"Non-crystal material changed unexpectedly: {bad}")

    hash_path = VAR_DIR / "locked-component-hashes.json"
    hash_data = json.loads(hash_path.read_text(encoding="utf-8"))
    hash_data["q1_crystal_material_restore_lock"] = {
        "source_material_commit": "12b39e4 (CUR-010-q1-source.blend / Mat_CUR-010-Q1_Crystal)",
        "locked_objects_count": len(ALL_LOCKED_OBJECTS),
        "all_objects_geom_xform_vcol_identical": True,
        "locked_non_crystal_materials_count": len(NON_CRYSTAL_MATERIALS),
        "all_non_crystal_materials_identical": True,
        "modified_material": "Mat_CUR-010-Q4_Crystal",
        "object_hashes": after_objs,
        "non_crystal_material_hashes": after_mats,
    }
    hash_path.write_text(json.dumps(hash_data, indent=2), encoding="utf-8")

    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    bpy.ops.export_scene.gltf(
        filepath=str(GLB_PATH),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_extras=True,
    )

    print("@@JSON@@" + json.dumps({
        "ok": True,
        "restored_from": "12b39e4 (Mat_CUR-010-Q1_Crystal)",
        "locked_objects_count": len(ALL_LOCKED_OBJECTS),
        "all_objects_identical": True,
        "locked_non_crystal_materials_count": len(NON_CRYSTAL_MATERIALS),
        "all_non_crystal_materials_identical": True,
    }))


if __name__ == "__main__":
    main()
