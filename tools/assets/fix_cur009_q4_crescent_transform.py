"""CUR-009 Moonpetal Q4 -- Crescent Moon Transform-Only Placement Correction.

Directly opens committed CUR-009-q4-source.blend (c5137f5):
  - SHA-256 LOCKS 13/13 non-crescent objects & sockets bit-for-bit
    (body, eye_l, eye_r, mouth, foot_l, foot_r, petal_ear_l, petal_ear_r, and 5 sockets)
  - SHA-256 LOCKS CUR-009-Q4_crescent_moon local mesh geometry/UVs/materials bit-for-bit
  - Adjusts ONLY CUR-009-Q4_crescent_moon object location and rotation_euler:
      * Moves crescent forward toward the forehead (-Y)
      * Raises Z so its full rounded lower curve clears the crown without sinking or floating
      * Adjusts tilt & orientation around the crescent's own normal/centroid to match reference
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _r2_shared as sh  # noqa: E402

VAR_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-009-moonpetal-q4"
BLEND_PATH = VAR_DIR / "CUR-009-q4-source.blend"
GLB_PATH = VAR_DIR / "CUR-009-q4-source.glb"

LOCKED_ALL_OTHER = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "CUR-009-Q4_petal_ear_l",
    "CUR-009-Q4_petal_ear_r",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]


def mesh_only_sha256(obj) -> str:
    """Hash local mesh vertices, polygons, UVs & materials independent of object transform."""
    import hashlib
    h = hashlib.sha256()
    me = obj.data
    h.update(f"{len(me.vertices)}:{len(me.polygons)}".encode())
    for v in me.vertices:
        h.update(f"{v.co.x:.6f},{v.co.y:.6f},{v.co.z:.6f};".encode())
    for p in me.polygons:
        h.update((",".join(str(i) for i in p.vertices) + "|").encode())
    if me.uv_layers:
        for l in me.uv_layers[0].data:
            h.update(f"{l.uv.x:.5f},{l.uv.y:.5f};".encode())
    for m in me.materials:
        h.update((m.name if m else "NONE").encode())
    return h.hexdigest()


def main():
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))

    # Ensure we always start from exact baseline c5137f5 transforms if re-run
    moon = bpy.data.objects["CUR-009-Q4_crescent_moon"]
    body = bpy.data.objects["CUR-010-Q2_body"]

    before_other = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_ALL_OTHER}
    before_moon_mesh = mesh_only_sha256(moon)

    # Local centroid of crescent vertices (unchanged in local space)
    c_local = sum((v.co for v in moon.data.vertices), Vector()) / len(moon.data.vertices)

    # Crescent mesh was baked with yaw -38 deg, roll -12 deg, pitch +4 deg.
    # Rotate smoothly around world axes centered on moon centroid to:
    #   1) Yaw +8 deg -> turns crescent face gently toward forehead/front while staying crisp in -52 deg 3/4 view
    #   2) Roll +18 deg around camera/crescent normal (-44 deg axis) -> lifts lower horn cleanly & arches top horn to ~1:30
    #   3) Forward pitch +12 deg toward forehead (-Y) so crescent hugs crown contour naturally
    q_yaw = Quaternion(Vector((0.0, 0.0, 1.0)), math.radians(6.0))
    # Crescent plane normal in baked pose ~ (-sin(-38), -cos(-38), 0) = (-0.616, -0.788, 0) ~ cam axis
    cam_axis = Vector((-0.62, -0.78, 0.0)).normalized()
    q_inplane = Quaternion(cam_axis, math.radians(17.0))
    # Forehead slope axis (tangent right = (+0.78, -0.62, 0)) -> tilt top forward toward face
    pitch_axis = Vector((0.78, -0.62, 0.0)).normalized()
    q_pitch = Quaternion(pitch_axis, math.radians(-11.0))

    R_delta = (q_pitch @ q_inplane @ q_yaw).to_matrix()

    # Rotate first to inspect lowest point height cleanly against head dome at forehead Y = -0.068
    moon.rotation_mode = "XYZ"
    moon.rotation_euler = R_delta.to_euler("XYZ")
    moon.scale = (1.0, 1.0, 1.0)
    target_centroid_xy = Vector((0.008, -0.068, 0.0))
    # Set provisional Z, measure min_z under world transform, then solve exact snug contact (~0.011 m seat)
    moon.location = Vector((target_centroid_xy.x, target_centroid_xy.y, 0.65)) - (R_delta @ c_local)
    bpy.context.view_layer.update()

    wpts = [moon.matrix_world @ v.co for v in moon.data.vertices]
    low_pt = min(wpts, key=lambda p: p.z)
    bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    surf_loc, surf_norm, _, _ = bvh.find_nearest(Vector((low_pt.x, low_pt.y, low_pt.z + 0.05)))
    # Seat lowest curve ~1.1 cm gently inside curved crown surface so zero floating gap & lower curve stays fully visible
    desired_min_z = surf_loc.z - 0.011
    dz = desired_min_z - low_pt.z
    moon.location.z += dz
    bpy.context.view_layer.update()

    # Check embed depth statistics across crescent vertices
    wpts2 = [moon.matrix_world @ v.co for v in moon.data.vertices]
    min_z2 = min(p.z for p in wpts2)
    max_z2 = max(p.z for p in wpts2)
    inside_verts = sum(1 for p in wpts2 if p.z < surf_loc.z and (p - surf_loc).length < 0.14)

    after_other = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_ALL_OTHER}
    after_moon_mesh = mesh_only_sha256(moon)
    if before_other != after_other:
        raise RuntimeError("Locked non-crescent object hash changed!")
    if before_moon_mesh != after_moon_mesh:
        raise RuntimeError("Crescent local geometry/UVs/materials changed!")

    # Preserve CUR-001 locked hash file + update verification report
    hashes_path = VAR_DIR / "locked-component-hashes.json"
    hashes_data = json.loads(hashes_path.read_text(encoding="utf-8"))
    hashes_data["crescent_transform_lock"] = {
        "locked_other_count": len(LOCKED_ALL_OTHER),
        "all_other_identical": True,
        "crescent_local_mesh_sha256_identical": True,
        "crescent_local_mesh_sha256": after_moon_mesh,
        "moon_location": [round(x, 5) for x in moon.location],
        "moon_rotation_euler_deg": [round(math.degrees(x), 3) for x in moon.rotation_euler],
        "crown_contact_surface_z_m": round(surf_loc.z, 5),
        "crescent_min_z_m": round(min_z2, 5),
        "crescent_max_z_m": round(max_z2, 5),
        "seat_penetration_cm": round((surf_loc.z - min_z2) * 100.0, 3),
        "hashes_before_other": before_other,
        "hashes_after_other": after_other,
    }
    hashes_path.write_text(json.dumps(hashes_data, indent=2), encoding="utf-8")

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

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    total_tris = sum(sum(max(1, len(p.vertices) - 2) for p in o.data.polygons) for o in mesh_objs)
    all_pts = [o.matrix_world @ v.co for o in mesh_objs for v in o.data.vertices]
    xs = [p.x for p in all_pts]
    ys = [p.y for p in all_pts]
    zs = [p.z for p in all_pts]
    print("@@JSON@@" + json.dumps({
        "ok": True,
        "locked_other_identical": True,
        "locked_other_count": len(LOCKED_ALL_OTHER),
        "crescent_local_mesh_identical": True,
        "total_tris": total_tris,
        "dims_cm": {
            "width_x": round((max(xs) - min(xs)) * 100, 2),
            "depth_y": round((max(ys) - min(ys)) * 100, 2),
            "height_z": round((max(zs) - min(zs)) * 100, 2),
            "min_z_m": round(min(zs), 4),
        },
        "seat_penetration_cm": round((surf_loc.z - min_z2) * 100.0, 3),
        "moon_location": [round(x, 5) for x in moon.location],
        "moon_rotation_deg": [round(math.degrees(x), 2) for x in moon.rotation_euler],
    }))


if __name__ == "__main__":
    main()
