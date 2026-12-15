"""Build all 9 Pipkin R2 variants (PIP-001..009) from c706ba4 baselines."""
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

TEX = ROOT / "assets" / "creature" / "materials" / "textures" / "pipkin" / "r2"
FAM = ROOT / "assets" / "creature" / "variants" / "pipkin"


def open_pip(cid: str, slug: str, open_eyes: bool):
    src = FAM / f"{cid}-{slug}" / f"{cid}-source.blend"
    out = FAM / f"{cid}-{slug}-r2"
    bpy.ops.wm.open_mainfile(filepath=str(src))
    locked = [
        f"{cid}_body", f"{cid}_mouth", f"{cid}_cheek_l", f"{cid}_cheek_r",
        f"{cid}_foot_l", f"{cid}_foot_r",
        "socket_ear_l", "socket_ear_r", "socket_face_center", "socket_head_top", "socket_tail_root",
    ]
    if not open_eyes:
        locked += [f"{cid}_eye_l", f"{cid}_eye_r"]
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in locked}
    col = bpy.data.objects[f"{cid}_body"].users_collection[0]
    if open_eyes:
        sh.upgrade_to_signature_eyes(cid)
    return out, locked, before, col, f"c706ba4 ({cid}-source.blend)"


def main():
    results = []

    # PIP-001 Pipkin (open eyes, plump ears, 2-leaf sprout, tail)
    out, locked, before, col, rev = open_pip("PIP-001", "pipkin", True)
    sh.swap_body_basecolor("PIP-001_body", TEX / "T_Pipkin_PIP-001-R2_BaseColor.png")
    sh.remove_objs(["PIP-001_ear_l", "PIP-001_ear_r", "PIP-001_earin_l", "PIP-001_earin_r", "PIP-001_spr_l", "PIP-001_spr_r", "PIP-001_tail"])
    me = sh.make_vcol_mat("Mat_PIP-001-R2_Ear", 0.50, 0.08)
    mi = sh.make_vcol_mat("Mat_PIP-001-R2_EarIn", 0.48, 0.08)
    ml = sh.make_vcol_mat("Mat_PIP-001-R2_Leaf", 0.44, 0.14)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_plump_leaf(f"PIP-001-R2_ear_{s}", 0.285, 0.148, 0.072, -0.015, 0.0, (4, sx * 12, 0), (sx * 0.118, 0.010, 0.495), me, col, "#E6C7AE", "#F5E2D0")
        sh.build_plump_leaf(f"PIP-001-R2_earin_{s}", 0.185, 0.076, 0.026, -0.010, 0.0, (4, sx * 12, 0), (sx * 0.118, -0.026, 0.525), mi, col, "#ECA2A6", "#F8C4C4")
    sh.build_plump_leaf("PIP-001-R2_spr_l", 0.095, 0.056, 0.028, -0.010, 0.0, (0, -48, 0), (-0.008, 0.0, 0.528), ml, col, "#74A874", "#A0CC92")
    sh.build_plump_leaf("PIP-001-R2_spr_r", 0.095, 0.056, 0.028, -0.010, 0.0, (0,  48, 0), ( 0.008, 0.0, 0.528), ml, col, "#74A874", "#A0CC92")
    sh.build_soft_puff("PIP-001-R2_tail", (0.0, 0.292, 0.175), (0.095, 0.098, 0.092), me, col, "#EFE1D0", "#FFF8F0")
    results.append(sh.verify_and_save(out, "PIP-001-r2-source", locked, before, rev))

    # PIP-002 Coco (open eyes, folded right ear)
    out, locked, before, col, rev = open_pip("PIP-002", "coco", True)
    sh.swap_body_basecolor("PIP-002_body", TEX / "T_Pipkin_PIP-002-R2_BaseColor.png")
    sh.remove_objs(["PIP-002_ear_l", "PIP-002_ear_r", "PIP-002_earin_l", "PIP-002_tail"])
    me = sh.make_vcol_mat("Mat_PIP-002-R2_Ear", 0.52, 0.08)
    mi = sh.make_vcol_mat("Mat_PIP-002-R2_EarIn", 0.48, 0.08)
    sh.build_plump_leaf("PIP-002-R2_ear_l", 0.280, 0.146, 0.072, -0.014, 0.0, (4, -12, 0), (-0.118, 0.010, 0.495), me, col, "#9C745E", "#C49C84")
    sh.build_plump_leaf("PIP-002-R2_earin_l", 0.180, 0.074, 0.026, -0.010, 0.0, (4, -12, 0), (-0.118, -0.026, 0.525), mi, col, "#E2A4A0", "#F4C2BC")
    sh.build_plump_leaf("PIP-002-R2_ear_r", 0.240, 0.142, 0.070, 0.032, 0.0, (18, 108, -14), (0.125, -0.012, 0.500), me, col, "#9C745E", "#C49C84")
    sh.build_soft_puff("PIP-002-R2_tail", (0.0, 0.292, 0.175), (0.092, 0.094, 0.088), me, col, "#9C745E", "#C49C84")
    results.append(sh.verify_and_save(out, "PIP-002-r2-source", locked, before, rev))

    # PIP-003 Peachlop (PRESERVE closed ^ ^ + heart cheeks!)
    out, locked, before, col, rev = open_pip("PIP-003", "peachlop", False)
    sh.swap_body_basecolor("PIP-003_body", TEX / "T_Pipkin_PIP-003-R2_BaseColor.png")
    sh.remove_objs(["PIP-003_ear_l", "PIP-003_ear_r", "PIP-003_tail"])
    me = sh.make_vcol_mat("Mat_PIP-003-R2_Ear", 0.52, 0.08)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_plump_leaf(f"PIP-003-R2_ear_{s}", 0.295, 0.156, 0.076, -0.024, 0.0, (8, sx * 124, -sx * 10), (sx * 0.180, 0.012, 0.455), me, col, "#E8A98E", "#F8CBB8")
    sh.build_soft_puff("PIP-003-R2_tail", (0.0, 0.292, 0.175), (0.092, 0.092, 0.088), me, col, "#E8A98E", "#F8CBB8")
    results.append(sh.verify_and_save(out, "PIP-003-r2-source", locked, before, rev))

    # PIP-004 Mossbun (open eyes, veined leaf ears, 3-leaf tail)
    out, locked, before, col, rev = open_pip("PIP-004", "mossbun", True)
    sh.swap_body_basecolor("PIP-004_body", TEX / "T_Pipkin_PIP-004-R2_BaseColor.png")
    sh.remove_objs(["PIP-004_ear_l", "PIP-004_ear_r", "PIP-004_t0", "PIP-004_t1", "PIP-004_t2"])
    ml = sh.make_vcol_mat("Mat_PIP-004-R2_Leaf", 0.46, 0.14)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_plump_leaf(f"PIP-004-R2_ear_{s}", 0.290, 0.152, 0.062, -0.020, 1.0, (6, sx * 22, 0), (sx * 0.118, 0.008, 0.492), ml, col, "#88A472", "#C4D8A4")
    for k, (rot, ox) in enumerate((((-58, -28, 0), -0.024), ((-64, 0, 0), 0.0), ((-58, 28, 0), 0.024))):
        sh.build_plump_leaf(f"PIP-004-R2_tail_{k}", 0.175, 0.098, 0.044, -0.014, 1.0, rot, (ox, 0.278 + (0.008 if ox == 0 else 0.0), 0.178), ml, col, "#88A472", "#C4D8A4")
    results.append(sh.verify_and_save(out, "PIP-004-r2-source", locked, before, rev))

    # PIP-005 Petalop (open eyes, tulip ears, flower tail)
    out, locked, before, col, rev = open_pip("PIP-005", "petalop", True)
    sh.swap_body_basecolor("PIP-005_body", TEX / "T_Pipkin_PIP-005-R2_BaseColor.png")
    sh.remove_objs(["PIP-005_ear_l", "PIP-005_ear_r", "PIP-005_earin_l", "PIP-005_earin_r", "PIP-005_colleaf_l", "PIP-005_colleaf_r", "PIP-005_tc", "PIP-005_tp0", "PIP-005_tp1", "PIP-005_tp2", "PIP-005_tp3", "PIP-005_tp4"])
    mp = sh.make_vcol_mat("Mat_PIP-005-R2_Petal", 0.44, 0.16)
    mg = sh.make_vcol_mat("Mat_PIP-005-R2_Sepal", 0.46, 0.12)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_plump_leaf(f"PIP-005-R2_ear_{s}", 0.300, 0.162, 0.068, -0.028, 1.0, (10, sx * 28, 0), (sx * 0.125, 0.012, 0.492), mp, col, "#C88CB2", "#F4C2DA")
        sh.build_plump_leaf(f"PIP-005-R2_sep_{s}", 0.125, 0.072, 0.032, -0.014, 1.0, (12, sx * 76, 0), (sx * 0.140, -0.008, 0.495), mg, col, "#84AC84", "#B2D2AE")
    for k in range(5):
        a = math.radians(k * 72.0)
        sh.build_soft_puff(f"PIP-005-R2_tp_{k}", (math.cos(a) * 0.062, 0.315, 0.175 + math.sin(a) * 0.062), (0.052, 0.040, 0.052), mp, col, "#C88CB2", "#F4C2DA")
    sh.build_soft_puff("PIP-005-R2_tc", (0.0, 0.326, 0.175), (0.036, 0.036, 0.036), sh.make_vcol_mat("Mat_PIP-005-R2_TC", 0.42, 0.18), col, "#F2CA86", "#FFF4CE")
    results.append(sh.verify_and_save(out, "PIP-005-r2-source", locked, before, rev))

    # PIP-006 Snowdrop (PRESERVE closed U-eyes, Q4 kite-faceted ice-crystal ears!)
    out, locked, before, col, rev = open_pip("PIP-006", "snowdrop", False)
    sh.swap_body_basecolor("PIP-006_body", TEX / "T_Pipkin_PIP-006-R2_BaseColor.png", roughness=0.48, coat=0.14)
    sh.remove_objs(["PIP-006_ear_l", "PIP-006_ear_r", "PIP-006_tail"])
    mcr = sh.make_gemstone_mat("Mat_PIP-006-R2_Ice", transmission=0.22)
    mt = sh.make_vcol_mat("Mat_PIP-006-R2_Snow", 0.56, 0.08)
    for s, sx in (("l", -1), ("r", 1)):
        sp = [Vector((0, 0, 0)), Vector((sx * 0.012, 0.004, 0.085)), Vector((sx * 0.024, 0.010, 0.195)), Vector((sx * 0.030, 0.012, 0.295))]
        sh.build_kite_faceted_gem(f"PIP-006-R2_ear_{s}", sp, [0.095, 0.158, 0.172, 0.034], [0.068, 0.104, 0.112, 0.022], (4, sx * 16, 0), (sx * 0.125, 0.008, 0.488), mcr, col, "#E0EEF8", "#A8CBE8", "#C8C2EC")
    sh.build_soft_puff("PIP-006-R2_tail", (0.0, 0.292, 0.175), (0.098, 0.098, 0.094), mt, col, "#DCE8F2", "#FFFFFF")
    results.append(sh.verify_and_save(out, "PIP-006-r2-source", locked, before, rev))

    # PIP-007 Honeyhop (open eyes, glossy amber honey-drip ears & tail)
    out, locked, before, col, rev = open_pip("PIP-007", "honeyhop", True)
    sh.swap_body_basecolor("PIP-007_body", TEX / "T_Pipkin_PIP-007-R2_BaseColor.png")
    sh.remove_objs(["PIP-007_ear_l", "PIP-007_ear_r", "PIP-007_eardrip1_l", "PIP-007_eardrip1_r", "PIP-007_eardrip2_l", "PIP-007_eardrip2_r", "PIP-007_eartip_l", "PIP-007_eartip_r", "PIP-007_tail"])
    me = sh.make_vcol_mat("Mat_PIP-007-R2_Ear", 0.50, 0.08)
    mh = sh.make_vcol_mat("Mat_PIP-007-R2_Honey", 0.14, 0.85, transmission=0.22, emission=0.03)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_plump_leaf(f"PIP-007-R2_ear_{s}", 0.285, 0.148, 0.072, -0.015, 0.0, (4, sx * 12, 0), (sx * 0.120, 0.010, 0.492), me, col, "#DFB874", "#F8DAA2")
        sh.build_soft_puff(f"PIP-007-R2_tip_{s}", (sx * 0.168, 0.002, 0.728), (0.064, 0.044, 0.072), mh, col, "#CF9240", "#FAD068")
        sh.build_soft_puff(f"PIP-007-R2_drip_{s}", (sx * 0.195, -0.024, 0.655), (0.024, 0.022, 0.038), mh, col, "#CF9240", "#FAD068")
    sh.build_soft_puff("PIP-007-R2_tail", (0.0, 0.302, 0.175), (0.095, 0.105, 0.098), mh, col, "#CC8A3A", "#F8CE62")
    results.append(sh.verify_and_save(out, "PIP-007-r2-source", locked, before, rev))

    # PIP-008 Dreamlop (PRESERVE closed U-eyes, curly spiral crescent ears & swirl tail)
    out, locked, before, col, rev = open_pip("PIP-008", "dreamlop", False)
    sh.swap_body_basecolor("PIP-008_body", TEX / "T_Pipkin_PIP-008-R2_BaseColor.png", roughness=0.48, coat=0.14)
    sh.remove_objs(["PIP-008_ear_l", "PIP-008_ear_r", "PIP-008_tail"])
    me = sh.make_vcol_mat("Mat_PIP-008-R2_Dream", 0.44, 0.22)
    for s, sx in (("l", -1), ("r", 1)):
        pts = [Vector((0, 0, 0)), Vector((sx * 0.055, 0.008, 0.115)), Vector((sx * 0.075, 0.016, 0.235)), Vector((sx * 0.015, 0.012, 0.315)), Vector((-sx * 0.045, 0.008, 0.285))]
        sh.build_curved_tube(f"PIP-008-R2_ear_{s}", pts, [0.068, 0.076, 0.062, 0.036, 0.020], 14, me, col, "#D8C8F2", "#A49AE0", loc=(sx * 0.118, 0.010, 0.488))
    tpts = [Vector((0, 0.255, 0.165)), Vector((0, 0.345, 0.185)), Vector((0, 0.375, 0.255)), Vector((0, 0.325, 0.285))]
    sh.build_curved_tube("PIP-008-R2_tail", tpts, [0.076, 0.072, 0.052, 0.028], 14, me, col, "#B8A8E4", "#E6DDF8")
    results.append(sh.verify_and_save(out, "PIP-008-r2-source", locked, before, rev))

    # PIP-009 Celestip (open eyes, Q4 kite-faceted aurora-crystal ears, brow buds, 3-petal crystal tail!)
    out, locked, before, col, rev = open_pip("PIP-009", "celestip", True)
    sh.swap_body_basecolor("PIP-009_body", TEX / "T_Pipkin_PIP-009-R2_BaseColor.png", roughness=0.44, coat=0.22, sheen=0.25)
    sh.remove_objs(["PIP-009_ear_l", "PIP-009_ear_r", "PIP-009_mc_l", "PIP-009_mc_r", "PIP-009_t0", "PIP-009_t1", "PIP-009_t2"])
    mcr = sh.make_gemstone_mat("Mat_PIP-009-R2_Aurora", transmission=0.20)
    for s, sx in (("l", -1), ("r", 1)):
        sp = [Vector((0, 0, 0)), Vector((sx * 0.018, 0.005, 0.095)), Vector((sx * 0.036, 0.012, 0.215)), Vector((sx * 0.048, 0.016, 0.315))]
        sh.build_kite_faceted_gem(f"PIP-009-R2_ear_{s}", sp, [0.105, 0.192, 0.218, 0.036], [0.072, 0.118, 0.126, 0.024], (4, sx * 22, 0), (sx * 0.122, 0.010, 0.486), mcr, col, "#B0E6DA", "#C4D6F6", "#D29EF0")
        bp = [Vector((0, 0, 0)), Vector((0, 0, 0.036)), Vector((0, 0, 0.074)), Vector((0, 0, 0.105))]
        sh.build_kite_faceted_gem(f"PIP-009-R2_bud_{s}", bp, [0.062, 0.088, 0.068, 0.020], [0.056, 0.080, 0.060, 0.018], (28, sx * 20, 0), (sx * 0.086, -0.145, 0.485), mcr, col, "#E6E8F8", "#D0B8F0", "#F0CEEA")
    for k, (rot, ox) in enumerate((((-58, -32, 0), -0.026), ((-68, 0, 0), 0.0), ((-58, 32, 0), 0.026))):
        tp = [Vector((0, 0, 0)), Vector((0, 0.032, 0.068)), Vector((0, 0.062, 0.142)), Vector((0, 0.076, 0.205))]
        sh.build_kite_faceted_gem(f"PIP-009-R2_tail_{k}", tp, [0.074, 0.142, 0.162, 0.028], [0.054, 0.086, 0.094, 0.020], rot, (ox, 0.258 + (0.010 if ox == 0 else 0.0), 0.165), mcr, col, "#A8E2DA", "#C6D8F8", "#DC9FF0")
    results.append(sh.verify_and_save(out, "PIP-009-r2-source", locked, before, rev))

    print("@@JSON@@" + json.dumps(results))


if __name__ == "__main__":
    main()
