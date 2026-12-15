"""CUR-010 Aurorabloom Q4 -- Restore Candidate C Crown & Minimal Widen/Tilt Only.

Directly opens CUR-010-q4-cand_c.blend:
  - Preserves 100% of Candidate C's gemstone geometry, vertex counts (92/92/92),
    polygon topology (96/98/98), UVs, Color vertex gradients, and exact Candidate C material!
  - SHA-256 LOCKS 16/16 non-crown objects & sockets + ALL 6/6 materials (including Candidate C) bit-for-bit!
  - Applies ONLY minimal adjustments to existing crown meshes:
      * CUR-010-Q4_lotus_c: gentle X-width scale (1.12x) keeping Y/Z/topology/facets preserved
      * CUR-010-Q4_lotus_l / lotus_r: pure rigid-body outward tilt (+/-6.5 deg around Y at calyx root)
        for open reference-aligned lotus silhouette with clean crown seating
"""
from __future__ import annotations

import hashlib
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
CAND_C_BLEND = ROOT / "assets" / "creature" / "collection-boards" / "curlet" / "cur010-q4" / "candidates" / "CUR-010-q4-cand_c.blend"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q4"
OUT_BLEND = OUT_DIR / "CUR-010-q4-source.blend"
OUT_GLB = OUT_DIR / "CUR-010-q4-source.glb"

LOCKED_NON_CROWN_OBJECTS = [
    "CUR-010-Q2_body", "CUR-010-Q2_eye_l", "CUR-010-Q2_eye_r", "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l", "CUR-010-Q2_foot_r", "CUR-010-Q2_calyx",
    "CUR-010-Q4_tail_crystal", "CUR-010-Q4_brow_l", "CUR-010-Q4_brow_r",
    "CUR-010-Q2_root", "socket_head_top", "socket_crown_l", "socket_crown_r",
    "socket_face_center", "socket_tail_root",
]
LOCKED_MATERIALS = [
    "Mat_CUR-010-Q2_Body", "Mat_CUR-010-Q2_Eye", "Mat_CUR-010-Q2_Feet",
    "Mat_CUR-010-Q2_Calyx", "Mat_CUR-010-Q2_Ink", "Mat_CUR-010-Q4_Crystal",
]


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


def hash_crown_topology_vcol_uv(ob) -> str:
    """Hash vertex count, polygon indices, smooth flags, UVs, Color attributes & materials (independent of vertex coords)."""
    h = hashlib.sha256()
    me = ob.data
    h.update(f"{len(me.vertices)}:{len(me.polygons)}".encode("utf-8"))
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
    links = sorted([f"{l.from_node.name}.{l.from_socket.name}->{l.to_node.name}.{l.to_socket.name}" for l in nt.links])
    h.update(json.dumps(links).encode("utf-8"))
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


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CAND_C_BLEND))

    before_objs = {n: hash_full_object(bpy.data.objects[n]) for n in LOCKED_NON_CROWN_OBJECTS}
    before_mats = {n: hash_material_graph(bpy.data.materials[n]) for n in LOCKED_MATERIALS}
    before_crown_topo = {
        nm: hash_crown_topology_vcol_uv(bpy.data.objects[nm])
        for nm in ("CUR-010-Q4_lotus_c", "CUR-010-Q4_lotus_l", "CUR-010-Q4_lotus_r")
    }

    # 1. Widen central crystal slightly (1.12x horizontal X, keeping Y, Z, topology, UVs & vcol untouched)
    lotus_c = bpy.data.objects["CUR-010-Q4_lotus_c"]
    for v in lotus_c.data.vertices:
        v.co.x *= 1.12
    lotus_c.data.update()

    # 2. Tilt both side crystals outward slightly (+/-6.5 deg around Y at calyx root, +0.008 m Z lift to keep clean dome clearance)
    for nm, sx, deg in (("CUR-010-Q4_lotus_l", -1.0, -6.5), ("CUR-010-Q4_lotus_r", 1.0, 6.5)):
        ob = bpy.data.objects[nm]
        pivot = Vector((sx * 0.032, 0.015, 0.492))
        rot_m = Matrix.Rotation(math.radians(deg), 4, "Y")
        lift = Vector((sx * 0.004, 0.0, 0.008))
        xform = Matrix.Translation(pivot + lift) @ rot_m @ Matrix.Translation(-pivot)
        for v in ob.data.vertices:
            v.co = xform @ v.co
        ob.data.update()

    after_objs = {n: hash_full_object(bpy.data.objects[n]) for n in LOCKED_NON_CROWN_OBJECTS}
    after_mats = {n: hash_material_graph(bpy.data.materials[n]) for n in LOCKED_MATERIALS}
    after_crown_topo = {
        nm: hash_crown_topology_vcol_uv(bpy.data.objects[nm])
        for nm in ("CUR-010-Q4_lotus_c", "CUR-010-Q4_lotus_l", "CUR-010-Q4_lotus_r")
    }

    if before_objs != after_objs:
        bad = [k for k in before_objs if before_objs[k] != after_objs[k]]
        raise RuntimeError(f"Non-crown object changed: {bad}")
    if before_mats != after_mats:
        bad = [k for k in before_mats if before_mats[k] != after_mats[k]]
        raise RuntimeError(f"Material changed: {bad}")
    if before_crown_topo != after_crown_topo:
        bad = [k for k in before_crown_topo if before_crown_topo[k] != after_crown_topo[k]]
        raise RuntimeError(f"Crown topology/UV/vcol changed: {bad}")

    hash_path = OUT_DIR / "locked-component-hashes.json"
    hash_data = json.loads(hash_path.read_text(encoding="utf-8"))
    hash_data["cand_c_minimal_crown_lock"] = {
        "restored_from": "CUR-010-q4-cand_c.blend (c66b3ee)",
        "locked_non_crown_objects_count": len(LOCKED_NON_CROWN_OBJECTS),
        "all_non_crown_identical": True,
        "locked_materials_count": len(LOCKED_MATERIALS),
        "all_materials_identical": True,
        "crown_topology_vcol_uv_identical": True,
        "crown_topology_hashes": after_crown_topo,
        "adjustments": {
            "lotus_c_x_scale": 1.12,
            "lotus_l_tilt_deg": -6.5,
            "lotus_r_tilt_deg": 6.5,
            "side_lift_z_m": 0.008,
        },
        "object_hashes": after_objs,
        "material_hashes": after_mats,
    }
    hash_path.write_text(json.dumps(hash_data, indent=2), encoding="utf-8")

    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_extras=True,
    )

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    total_tris = sum(sum(max(1, len(p.vertices) - 2) for p in o.data.polygons) for o in mesh_objs)
    all_pts = [o.matrix_world @ v.co for o in mesh_objs for v in o.data.vertices]
    xs, ys, zs = [p.x for p in all_pts], [p.y for p in all_pts], [p.z for p in all_pts]
    print("@@JSON@@" + json.dumps({
        "ok": True,
        "locked_non_crown_count": len(LOCKED_NON_CROWN_OBJECTS),
        "locked_materials_count": len(LOCKED_MATERIALS),
        "crown_topology_vcol_uv_identical": True,
        "total_tris": total_tris,
        "dims_cm": {
            "width_x": round((max(xs) - min(xs)) * 100, 2),
            "depth_y": round((max(ys) - min(ys)) * 100, 2),
            "height_z": round((max(zs) - min(zs)) * 100, 2),
            "min_z_m": round(min(zs), 5),
        },
    }))


if __name__ == "__main__":
    main()
