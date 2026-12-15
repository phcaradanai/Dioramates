"""Rotate existing CUR-005 Bloomie Q4 flower crown only (no geometry regeneration).

Opens CUR-005-q4-source.blend (from 2b5b3f1) directly:
  - SHA-256 LOCKS 14/14 non-flower components & sockets bit-for-bit:
      body, eye_l, eye_r, foot_l, foot_r, side_petal_l, side_petal_r,
      mouth_outer, mouth_tongue, and all 5 attachment sockets.
  - Preserves exact existing petal_0..4, flower_center, and calyx_base meshes,
    vertex counts, UVs, vertex colors, and materials.
  - Applies rigid orientation transform ONLY to the flower crown so it tilts
    forward toward the creature's face (+46 deg around X) and slightly toward
    the three-quarter view (-14 deg around Z), matching the catalog reference.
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

OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-005-bloomie-q4"
BLEND_PATH = OUT_DIR / "CUR-005-q4-source.blend"

LOCKED_ALL_NON_FLOWER = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "CUR-005-Q4_side_petal_l",
    "CUR-005-Q4_side_petal_r",
    "CUR-005-Q4_mouth_outer",
    "CUR-005-Q4_mouth_tongue",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]

FLOWER_OBJS = [
    "CUR-005-Q4_petal_0",
    "CUR-005-Q4_petal_1",
    "CUR-005-Q4_petal_2",
    "CUR-005-Q4_petal_3",
    "CUR-005-Q4_petal_4",
    "CUR-005-Q4_flower_center",
]


def main():
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_ALL_NON_FLOWER}

    # Exact pivot and orientation of the flower as saved in 2b5b3f1
    p_old = Vector((0.0, -0.012, 0.566))
    r_old = Euler((math.radians(-42.0), 0.0, 0.0), "XYZ").to_matrix().to_4x4()

    # Target orientation: positive X (+46 deg) tilts flower face forward toward creature's face (-Y);
    # negative Z (-14 deg) turns blossom gently toward the 3/4 reference camera (-52 deg yaw)
    p_new = Vector((0.0, -0.022, 0.592))
    r_new = Euler((math.radians(46.0), 0.0, math.radians(-14.0)), "XYZ").to_matrix().to_4x4()

    xform = Matrix.Translation(p_new) @ r_new @ r_old.inverted() @ Matrix.Translation(-p_old)

    flower_pre_counts = {}
    for name in FLOWER_OBJS:
        ob = bpy.data.objects[name]
        flower_pre_counts[name] = (len(ob.data.vertices), len(ob.data.polygons))
        ob.data.transform(xform)
        ob.data.update()

    # Shift calyx slightly to stay centered cleanly beneath the reoriented flower hub
    calyx = bpy.data.objects["CUR-005-Q4_calyx_base"]
    calyx.data.transform(Matrix.Translation(Vector((0.0, -0.008, 0.012))))
    calyx.data.update()

    bpy.context.view_layer.update()

    # Verify zero change to flower topology counts
    for name, (vc, pc) in flower_pre_counts.items():
        ob = bpy.data.objects[name]
        assert len(ob.data.vertices) == vc and len(ob.data.polygons) == pc

    rep = sh.verify_and_save(
        OUT_DIR,
        "CUR-005-q4-source",
        LOCKED_ALL_NON_FLOWER,
        before,
        "2b5b3f1 (CUR-005-bloomie-q4 rigid flower orientation correction only)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
