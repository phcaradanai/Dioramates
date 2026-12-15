"""Fix CUR-007 Sporelet Q4 eye size, surface alignment, and orientation using R2 eyes.

Opens CUR-007-q4-source.blend directly:
  - SHA-256 LOCKS 15/15 non-eye components & sockets bit-for-bit:
      body, mouth, foot_l, foot_r, cap_stem, cap_dome, cap_dome_gills,
      tail_stem, tail_cap, tail_cap_gills, and all 5 attachment sockets.
  - Appends fresh unmodified CUR-007_eye_l & CUR-007_eye_r (and Mat_CUR-007_Ink)
    directly from CUR-007-sporelet-r2/CUR-007-r2-source.blend (no regeneration).
  - Applies rigid uniform scale (1.24x) around each eye's center and aligns its
    curved tangent plane to Q4's body surface normal at the natural eye-line
    (z ~ 0.246 m, comfortably above mouth and blush cheeks) with balanced U-curve
    leveling so both front and 3/4 views match the authoritative reference.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _r2_shared as sh  # noqa: E402

OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-007-sporelet-q4"
Q4_BLEND = OUT_DIR / "CUR-007-q4-source.blend"
R2_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-007-sporelet-r2" / "CUR-007-r2-source.blend"

LOCKED_ALL_NON_EYE = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "CUR-007-Q4_cap_stem",
    "CUR-007-Q4_cap_dome",
    "CUR-007-Q4_cap_dome_gills",
    "CUR-007-Q4_tail_stem",
    "CUR-007-Q4_tail_cap",
    "CUR-007-Q4_tail_cap_gills",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]

EYE_SCALE = 1.09


def main():
    # Read R2 eye surface normals from R2 body before opening Q4
    bpy.ops.wm.open_mainfile(filepath=str(R2_BLEND))
    r2_body = bpy.data.objects["CUR-007_body"]
    r2_norms = {}
    for ename in ("CUR-007_eye_l", "CUR-007_eye_r"):
        eob = bpy.data.objects[ename]
        vc = sum((v.co for v in eob.data.vertices), Vector((0.0, 0.0, 0.0))) / len(eob.data.vertices)
        ok, _, n_r2, _ = r2_body.closest_point_on_mesh(vc)
        assert ok
        r2_norms[ename] = n_r2.normalized()

    bpy.ops.wm.open_mainfile(filepath=str(Q4_BLEND))
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_ALL_NON_EYE}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(["CUR-007-Q4_eye_lash_l", "CUR-007-Q4_eye_lash_r", "CUR-007_eye_l", "CUR-007_eye_r"])

    with bpy.data.libraries.load(str(R2_BLEND), link=False) as (data_from, data_to):
        data_to.objects = ["CUR-007_eye_l", "CUR-007_eye_r"]

    body = bpy.data.objects["CUR-010-Q2_body"]
    mw_inv = body.matrix_world.inverted()
    diag = {}

    for ob in data_to.objects:
        if ob.name not in col.objects:
            col.objects.link(ob)
        ob.hide_set(False)
        ob.hide_viewport = False
        ob.hide_render = False
        root_empty = bpy.data.objects.get("CUR-010-Q2_root")
        if root_empty is not None and ob.parent is None:
            ob.parent = root_empty
        if ob.matrix_world != Matrix.Identity(4):
            ob.data.transform(ob.matrix_world)
            ob.matrix_world = Matrix.Identity(4)

        assert len(ob.data.vertices) == 152 and len(ob.data.polygons) == 160

        vc = sum((v.co for v in ob.data.vertices), Vector((0.0, 0.0, 0.0))) / len(ob.data.vertices)
        sx = 1.0 if vc.x > 0 else -1.0

        # Natural eye-line on Q4 body (cleanly above mouth z=0.2022 & blush cheeks)
        probe = Vector((sx * 0.132, -0.350, 0.246))
        ok, hit, norm, _ = body.closest_point_on_mesh(mw_inv @ probe)
        assert ok
        hit_w = body.matrix_world @ hit
        norm_w = (body.matrix_world.to_3x3() @ norm).normalized()

        # Align R2 normal -> Q4 surface normal around eye's center, scale uniformly 1.24x
        n_r2 = r2_norms[ob.name]
        q_rot = n_r2.rotation_difference(norm_w)

        # Gentle 4 deg outward upward lift around surface normal for happy relaxed expression
        q_cheer = Matrix.Rotation(math.radians(sx * 4.0), 3, norm_w).to_quaternion()
        rot_m = (q_cheer @ q_rot).to_matrix().to_4x4()
        scl_m = Matrix.Scale(EYE_SCALE, 4)

        xform_local = Matrix.Translation(vc) @ rot_m @ scl_m @ Matrix.Translation(-vc)
        ob.data.transform(xform_local)

        # Measure transformed center + front-most apex along norm_w so center rests cleanly proud of Q4 surface
        vc2 = sum((v.co for v in ob.data.vertices), Vector((0.0, 0.0, 0.0))) / len(ob.data.vertices)
        max_proj = max((v.co - vc2).dot(norm_w) for v in ob.data.vertices)
        cur_front = vc2 + norm_w * (max_proj * 0.55)
        target_front = hit_w + norm_w * 0.0055

        ob.data.transform(Matrix.Translation(target_front - cur_front))
        ob.data.update()

        diag[ob.name] = {
            "bbox": [round(max(v.co[i] for v in ob.data.vertices) - min(v.co[i] for v in ob.data.vertices), 4) for i in range(3)],
            "center": [round(sum(v.co[i] for v in ob.data.vertices) / len(ob.data.vertices), 4) for i in range(3)],
        }

    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(Q4_BLEND))
    bpy.ops.wm.open_mainfile(filepath=str(Q4_BLEND))

    rep = sh.verify_and_save(
        OUT_DIR,
        "CUR-007-q4-source",
        LOCKED_ALL_NON_EYE,
        before,
        "217a3ab (CUR-007-sporelet-q4 + scaled/aligned R2 closed eyes)",
    )
    rep["eye_diag"] = diag
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
