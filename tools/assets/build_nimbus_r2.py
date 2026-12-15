"""Build all 8 Nimbus R2 variants (NIM-001..008) on the isolated 5-lobe SDF cumulus base (51408d6).

SHA-256 locks: nimbus_body, nimbus_foot_l, nimbus_foot_r, nimbus_cheek_l, nimbus_cheek_r, and all 6 sockets.
Applies Binding Signature Eye Standard to open-eye variants (001, 002, 004, 005, 007) while preserving
closed/sleeping expressions on 003 (^ ^), 006 (u u), and 008 (u u).
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _r2_shared as sh  # noqa: E402
import _a02_common as a02  # noqa: E402

BASE = ROOT / "assets" / "creature" / "nimbus" / "recovery" / "nimbus-recovery-source.blend"
TEX = ROOT / "assets" / "creature" / "materials" / "textures" / "nimbus" / "r2"
FAM = ROOT / "assets" / "creature" / "variants" / "nimbus"

SLUGS = [
    ("NIM-001", "original-nimbus", True, "smile"),
    ("NIM-002", "drizzle", True, "smile"),
    ("NIM-003", "peachsky", False, "happy_arc"),
    ("NIM-004", "breezy", True, "smile"),
    ("NIM-005", "thunderbun", True, "brows_grin"),
    ("NIM-006", "haloft", False, "sleepy_u"),
    ("NIM-007", "rainbowisp", True, "smile"),
    ("NIM-008", "nebuloom", False, "sleepy_u"),
]


def set_closed_eyes(col, mat_ink):
    sh.remove_objs(["nimbus_eye_l", "nimbus_eye_r"])
    for s, sx in (("l", -1), ("r", 1)):
        pts = [Vector((sx * 0.099 - 0.032, -0.172, 0.298)), Vector((sx * 0.099, -0.178, 0.284)), Vector((sx * 0.099 + 0.032, -0.172, 0.298))]
        sh.build_curved_tube(f"nimbus_eye_closed_{s}", pts, [0.008, 0.009, 0.008], 10, mat_ink, col, "#4A2C4D", "#4A2C4D", subsurf=0)


def set_happy_arc_eyes(col, mat_ink):
    sh.remove_objs(["nimbus_eye_l", "nimbus_eye_r"])
    for s, sx in (("l", -1), ("r", 1)):
        pts = [Vector((sx * 0.099 - 0.032, -0.172, 0.288)), Vector((sx * 0.099, -0.178, 0.308)), Vector((sx * 0.099 + 0.032, -0.172, 0.288))]
        sh.build_curved_tube(f"nimbus_eye_arc_{s}", pts, [0.008, 0.009, 0.008], 10, mat_ink, col, "#4A2C4D", "#4A2C4D", subsurf=0)


def add_angled_brows(col, mat_ink):
    for s, sx in (("l", -1), ("r", 1)):
        pts = [Vector((sx * 0.068, -0.152, 0.342)), Vector((sx * 0.130, -0.140, 0.362))]
        sh.build_curved_tube(f"nimbus_brow_{s}", pts, [0.008, 0.008], 10, mat_ink, col, "#4A2C4D", "#4A2C4D", subsurf=0)


def main():
    results = []
    for cid, slug, open_eyes, expr in SLUGS:
        bpy.ops.wm.open_mainfile(filepath=str(BASE))
        out_dir = FAM / f"{cid}-{slug}-r2"
        locked = [
            "nimbus_body", "nimbus_foot_l", "nimbus_foot_r", "nimbus_cheek_l", "nimbus_cheek_r",
            "socket_crown_side", "socket_crown_side_l", "socket_crown_side_r",
            "socket_face_center", "socket_head_top", "socket_tail_root",
        ]
        before = {n: sh.hash_object(bpy.data.objects[n]) for n in locked}
        col = bpy.data.objects["nimbus_body"].users_collection[0]

        sh.swap_body_basecolor("nimbus_body", TEX / f"T_Nimbus_{cid}-R2_BaseColor.png", roughness=0.68, coat=0.04, sheen=0.35)
        mat_ink = sh.make_vcol_mat(f"Mat_{cid}-R2_Ink", 0.25, 0.35)

        if open_eyes:
            sh.upgrade_to_signature_eyes("nimbus", eye_l_name="nimbus_eye_l", eye_r_name="nimbus_eye_r")
            if expr == "brows_grin":
                add_angled_brows(col, mat_ink)
        elif expr == "happy_arc":
            set_happy_arc_eyes(col, mat_ink)
        elif expr == "sleepy_u":
            set_closed_eyes(col, mat_ink)

        if cid == "NIM-002":
            md = sh.make_vcol_mat("Mat_NIM-002-R2_Drop", 0.10, 0.90, transmission=0.28, thin_film=380.0)
            for s, sx in (("l", -1), ("r", 1)):
                sh.build_plump_leaf(f"NIM-002-R2_drop_{s}", 0.185, 0.098, 0.068, -0.018, 1.0, (12, sx * 126, 0), (sx * 0.225, -0.01, 0.435), md, col, "#7FA8CE", "#E1EEF7")

        elif cid == "NIM-003":
            mc = sh.make_vcol_mat("Mat_NIM-003-R2_Curl", 0.62, 0.06, sheen=0.30)
            sh.build_curved_tube("NIM-003-R2_curl", [Vector((-0.07, 0, 0.50)), Vector((0.02, 0.01, 0.61)), Vector((0.09, 0.02, 0.56)), Vector((0.03, 0.01, 0.51))], [0.068, 0.074, 0.056, 0.032], 14, mc, col, "#EAB4AC", "#F9E5D1")

        elif cid == "NIM-004":
            mw = sh.make_vcol_mat("Mat_NIM-004-R2_Wind", 0.58, 0.08, sheen=0.25)
            sh.build_curved_tube("NIM-004-R2_crest", [Vector((-0.08, 0, 0.50)), Vector((0.04, 0.02, 0.60)), Vector((0.18, 0.04, 0.55))], [0.072, 0.064, 0.032], 14, mw, col, "#9BCBB8", "#EAF3E9")
            sh.build_curved_tube("NIM-004-R2_tail", [Vector((0.22, 0.12, 0.22)), Vector((0.36, 0.14, 0.28)), Vector((0.38, 0.14, 0.38)), Vector((0.30, 0.14, 0.40))], [0.068, 0.058, 0.044, 0.026], 14, mw, col, "#9BCBB8", "#EAF3E9")

        elif cid == "NIM-005":
            mb = sh.make_vcol_mat("Mat_NIM-005-R2_Bolt", 0.34, 0.36, emission=0.05)
            for s, sx in (("l", -1), ("r", 1)):
                pts = [Vector((0,0,0)), Vector((sx*0.035,0,0.065)), Vector((-sx*0.010,0,0.105)), Vector((sx*0.030,0,0.175))]
                sh.build_curved_tube(f"NIM-005-R2_bolt_{s}", pts, [0.042, 0.036, 0.032, 0.020], 10, mb, col, "#DFBC6E", "#FFF2BE", loc=(sx * 0.155, -0.02, 0.445), subsurf=0)

        elif cid == "NIM-006":
            mh = sh.make_vcol_mat("Mat_NIM-006-R2_Halo", 0.32, 0.42, emission=0.04)
            pts = [Vector((math.cos(math.radians(a)) * 0.155, 0.0, 0.495 + math.sin(math.radians(a)) * 0.155)) for a in range(18, 163, 18)]
            sh.build_curved_tube("NIM-006-R2_halo", pts, [0.046] * len(pts), 14, mh, col, "#E7CEA0", "#FFF8EC")

        elif cid == "NIM-007":
            mr = sh.make_vcol_mat("Mat_NIM-007-R2_Rbow", 0.56, 0.08, sheen=0.28)
            for k, (loc, sc, c1, c2) in enumerate((
                ((0.26, 0.10, 0.25), (0.095, 0.088, 0.095), "#E9BCD4", "#F5DDA5"),
                ((0.34, 0.11, 0.34), (0.088, 0.082, 0.088), "#F5DDA5", "#B9DED0"),
                ((0.32, 0.11, 0.44), (0.078, 0.074, 0.078), "#B9DED0", "#C6C1E9"),
            )):
                sh.build_soft_puff(f"NIM-007-R2_t_{k}", loc, sc, mr, col, c1, c2)

        elif cid == "NIM-008":
            mn = sh.make_vcol_mat("Mat_NIM-008-R2_Neb", 0.42, 0.32, sheen=0.28, emission=0.03)
            mcr = sh.make_gemstone_mat("Mat_NIM-008-R2_Crystal", transmission=0.20)
            sh.build_curved_tube("NIM-008-R2_curl", [Vector((-0.07, 0, 0.50)), Vector((0.02, 0.01, 0.62)), Vector((0.10, 0.02, 0.57)), Vector((0.03, 0.01, 0.51))], [0.074, 0.082, 0.062, 0.034], 14, mn, col, "#AEDBD9", "#DFC4E8")
            for s, sx in (("l", -1), ("r", 1)):
                sp = [Vector((0,0,0)), Vector((sx*0.01,0,0.05)), Vector((sx*0.02,0.01,0.11)), Vector((sx*0.03,0.01,0.145))]
                sh.build_kite_faceted_gem(f"NIM-008-R2_c_{s}", sp, [0.072, 0.102, 0.082, 0.022], [0.056, 0.078, 0.064, 0.018], (6, sx * 22, 0), (sx * 0.185, -0.01, 0.435), mcr, col, "#DFC4E8", "#C8C8E8", "#AEDBD9")
            sh.build_curved_tube("NIM-008-R2_tail", [Vector((0.23, 0.12, 0.22)), Vector((0.36, 0.14, 0.29)), Vector((0.39, 0.14, 0.39))], [0.078, 0.068, 0.034], 14, mn, col, "#C8C8E8", "#DFC4E8")

        results.append(sh.verify_and_save(out_dir, f"{cid}-r2-source", locked, before, "51408d6 (nimbus-recovery-source.blend)"))

    print("@@JSON@@" + json.dumps(results))


if __name__ == "__main__":
    main()
