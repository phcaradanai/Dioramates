"""Build all 9 Puddlim R2 variants (PUD-001..009) from c706ba4 baselines."""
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

TEX = ROOT / "assets" / "creature" / "materials" / "textures" / "puddlim" / "r2"
FAM = ROOT / "assets" / "creature" / "variants" / "puddlim"


def open_pud(cid: str, slug: str, open_eyes: bool):
    src = FAM / f"{cid}-{slug}" / f"{cid}-source.blend"
    out = FAM / f"{cid}-{slug}-r2"
    bpy.ops.wm.open_mainfile(filepath=str(src))
    locked = [
        f"{cid}_body", f"{cid}_mouth", f"{cid}_cheek_l", f"{cid}_cheek_r",
        f"{cid}_foot_bl", f"{cid}_foot_br", f"{cid}_foot_fl", f"{cid}_foot_fr",
        "socket_back_center", "socket_face_center", "socket_head_top", "socket_tail_root",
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

    # PUD-001 Original Puddlim
    out, locked, before, col, rev = open_pud("PUD-001", "original-puddlim", True)
    sh.swap_body_basecolor("PUD-001_body", TEX / "T_Puddlim_PUD-001-R2_BaseColor.png", roughness=0.46, coat=0.18)
    sh.remove_objs(["PUD-001_tail"])
    mt = sh.make_vcol_mat("Mat_PUD-001-R2_Tail", 0.44, 0.20)
    sh.build_soft_puff("PUD-001-R2_tail", (0, 0.405, 0.235), (0.118, 0.145, 0.105), mt, col, "#8AC4CE", "#CBEFF4", rot_deg=(18, 0, 0))
    results.append(sh.verify_and_save(out, "PUD-001-r2-source", locked, before, rev))

    # PUD-002 Pebble
    out, locked, before, col, rev = open_pud("PUD-002", "pebble", True)
    sh.swap_body_basecolor("PUD-002_body", TEX / "T_Puddlim_PUD-002-R2_BaseColor.png", roughness=0.56)
    sh.remove_objs(["PUD-002_h-1", "PUD-002_h1", "PUD-002_tail"])
    mp = sh.make_vcol_mat("Mat_PUD-002-R2_Pebble", 0.50, 0.12)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_soft_puff(f"PUD-002-R2_nub_{s}", (sx * 0.195, -0.055, 0.365), (0.055, 0.045, 0.042), mp, col, "#9FA2A8", "#C8C6C2")
    sh.build_soft_puff("PUD-002-R2_tail", (0, 0.408, 0.232), (0.124, 0.142, 0.110), mp, col, "#C2BBB0", "#E4DFD8")
    results.append(sh.verify_and_save(out, "PUD-002-r2-source", locked, before, rev))

    # PUD-003 Lilypad (PRESERVE closed ^ ^)
    out, locked, before, col, rev = open_pud("PUD-003", "lilypad", False)
    sh.swap_body_basecolor("PUD-003_body", TEX / "T_Puddlim_PUD-003-R2_BaseColor.png", roughness=0.50)
    sh.remove_objs(["PUD-003_hl", "PUD-003_hr", "PUD-003_hs", "PUD-003_tail"])
    ml = sh.make_vcol_mat("Mat_PUD-003-R2_Leaf", 0.44, 0.16)
    sh.build_curved_tube("PUD-003-R2_stem", [Vector((0, -0.08, 0.39)), Vector((0, -0.08, 0.47)), Vector((0, -0.08, 0.525))], [0.022, 0.018, 0.020], 10, ml, col, "#72A884", "#98C89E")
    sh.build_plump_leaf("PUD-003-R2_hl", 0.165, 0.105, 0.042, -0.018, 0.0, (6, -68, 0), (-0.008, -0.08, 0.515), ml, col, "#78AC88", "#B4DA9E")
    sh.build_plump_leaf("PUD-003-R2_hr", 0.165, 0.105, 0.042, -0.018, 0.0, (6,  68, 0), ( 0.008, -0.08, 0.515), ml, col, "#78AC88", "#B4DA9E")
    sh.build_plump_leaf("PUD-003-R2_tail", 0.255, 0.225, 0.058, -0.024, 0.0, (-68, 0, 0), (0, 0.295, 0.225), ml, col, "#7AA87E", "#B6DC9C")
    results.append(sh.verify_and_save(out, "PUD-003-r2-source", locked, before, rev))

    # PUD-004 Axolumi (3 pairs plump rose gills + frill tail)
    out, locked, before, col, rev = open_pud("PUD-004", "axolumi", True)
    sh.swap_body_basecolor("PUD-004_body", TEX / "T_Puddlim_PUD-004-R2_BaseColor.png", roughness=0.46, coat=0.16)
    sh.remove_objs([o.name for o in bpy.data.objects if o.name.startswith("PUD-004_g") or o.name == "PUD-004_tail"])
    mg = sh.make_vcol_mat("Mat_PUD-004-R2_Gill", 0.38, 0.28)
    for s, sx in (("l", -1), ("r", 1)):
        for k, (ang_y, zoff, yoff) in enumerate(((122, 0.345, -0.10), (96, 0.280, -0.09), (70, 0.215, -0.08))):
            sh.build_plump_leaf(f"PUD-004-R2_g_{s}_{k}", 0.165, 0.068, 0.044, -0.012, 0.0, (12, sx * ang_y, 0), (sx * 0.235, yoff, zoff), mg, col, "#D088AC", "#F5B8CC")
    for k, rx in enumerate((-40, -20, 0, 20, 40)):
        sh.build_plump_leaf(f"PUD-004-R2_t_{k}", 0.215, 0.088, 0.042, -0.014, 0.0, (-65 + rx * 0.2, rx * 0.8, 0), (rx * 0.0008, 0.345 + (k % 2) * 0.012, 0.215), mg, col, "#D088AC", "#F5C0D2")
    results.append(sh.verify_and_save(out, "PUD-004-r2-source", locked, before, rev))

    # PUD-005 Blue Lagoon
    out, locked, before, col, rev = open_pud("PUD-005", "blue-lagoon", True)
    sh.swap_body_basecolor("PUD-005_body", TEX / "T_Puddlim_PUD-005-R2_BaseColor.png", roughness=0.44, coat=0.22)
    sh.remove_objs(["PUD-005_dfin", "PUD-005_tl", "PUD-005_tr"])
    mf = sh.make_vcol_mat("Mat_PUD-005-R2_Fin", 0.38, 0.28)
    sh.build_plump_leaf("PUD-005-R2_dfin", 0.185, 0.118, 0.046, 0.032, 1.0, (-22, 0, 0), (0, 0.025, 0.390), mf, col, "#58A6B8", "#9ADCD8")
    sh.build_plump_leaf("PUD-005-R2_tl", 0.225, 0.125, 0.052, -0.016, 0.0, (-56, -26, 0), (-0.025, 0.305, 0.215), mf, col, "#58A6B8", "#9ADCD8")
    sh.build_plump_leaf("PUD-005-R2_tr", 0.225, 0.125, 0.052, -0.016, 0.0, (-56,  26, 0), ( 0.025, 0.305, 0.215), mf, col, "#58A6B8", "#9ADCD8")
    results.append(sh.verify_and_save(out, "PUD-005-r2-source", locked, before, rev))

    # PUD-006 Coralfin
    out, locked, before, col, rev = open_pud("PUD-006", "coralfin", True)
    sh.swap_body_basecolor("PUD-006_body", TEX / "T_Puddlim_PUD-006-R2_BaseColor.png", roughness=0.46, coat=0.18)
    sh.remove_objs([o.name for o in bpy.data.objects if o.name.startswith("PUD-006_c") and "cheek" not in o.name] + ["PUD-006_f_-1", "PUD-006_f_1", "PUD-006_tail"])
    mc = sh.make_vcol_mat("Mat_PUD-006-R2_Coral", 0.42, 0.22)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_curved_tube(f"PUD-006-R2_c1_{s}", [Vector((0,0,0)), Vector((sx*0.03,0,0.09)), Vector((sx*0.06,0.01,0.18))], [0.030,0.024,0.018], 10, mc, col, "#D07E74", "#F4A898", loc=(sx*0.145, -0.055, 0.365))
        sh.build_curved_tube(f"PUD-006-R2_c2_{s}", [Vector((0,0,0)), Vector((sx*0.05,0,0.06))], [0.022,0.015], 10, mc, col, "#D07E74", "#F4A898", loc=(sx*0.185, -0.052, 0.445))
        sh.build_plump_leaf(f"PUD-006-R2_fin_{s}", 0.155, 0.092, 0.036, -0.014, 0.0, (12, sx * 96, 0), (sx * 0.205, -0.025, 0.215), mc, col, "#E2A694", "#F8CEBE")
    for k, rx in enumerate((-32, -16, 0, 16, 32)):
        sh.build_plump_leaf(f"PUD-006-R2_tail_{k}", 0.215, 0.072, 0.040, -0.014, 0.0, (-66, rx, 0), (rx * 0.001, 0.352 + (k % 2) * 0.012, 0.215), mc, col, "#D07E74", "#F6B8A8")
    results.append(sh.verify_and_save(out, "PUD-006-r2-source", locked, before, rev))

    # PUD-007 Jellydrop (PRESERVE closed U-eyes, translucent water-drop fins & bubble tail)
    out, locked, before, col, rev = open_pud("PUD-007", "jellydrop", False)
    sh.swap_body_basecolor("PUD-007_body", TEX / "T_Puddlim_PUD-007-R2_BaseColor.png", roughness=0.40, coat=0.35)
    sh.remove_objs(["PUD-007_df_-1", "PUD-007_df_1", "PUD-007_tail", "PUD-007_tb1", "PUD-007_tb2"])
    mj = sh.make_vcol_mat("Mat_PUD-007-R2_Jelly", 0.10, 0.88, transmission=0.28, thin_film=400.0)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_plump_leaf(f"PUD-007-R2_drop_{s}", 0.175, 0.088, 0.046, -0.014, 1.0, (12, sx * 108, 0), (sx * 0.200, -0.045, 0.265), mj, col, "#A6B0E6", "#EAF6F8")
    sh.build_soft_puff("PUD-007-R2_tail", (0, 0.425, 0.265), (0.128, 0.132, 0.128), mj, col, "#C4C6F2", "#F2F8FC")
    results.append(sh.verify_and_save(out, "PUD-007-r2-source", locked, before, rev))

    # PUD-008 Tidehorn (coiled cream ram horns + curled wave-crest tail)
    out, locked, before, col, rev = open_pud("PUD-008", "tidehorn", True)
    sh.swap_body_basecolor("PUD-008_body", TEX / "T_Puddlim_PUD-008-R2_BaseColor.png", roughness=0.46, coat=0.18)
    sh.remove_objs(["PUD-008_nh_l", "PUD-008_nh_r", "PUD-008_ridge", "PUD-008_tail"])
    mh = sh.make_vcol_mat("Mat_PUD-008-R2_Horn", 0.44, 0.20)
    mf = sh.make_vcol_mat("Mat_PUD-008-R2_Wave", 0.40, 0.26)
    for s, sx in (("l", -1), ("r", 1)):
        pts = [Vector((sx*0.02, 0, 0)), Vector((sx*0.09, -0.02, 0.04)), Vector((sx*0.11, 0.02, -0.03)), Vector((sx*0.05, 0.03, -0.05))]
        sh.build_curved_tube(f"PUD-008-R2_horn_{s}", pts, [0.052, 0.046, 0.034, 0.022], 12, mh, col, "#D8C8B0", "#F8F0DE", loc=(sx * 0.145, -0.095, 0.365))
    sh.build_plump_leaf("PUD-008-R2_ridge", 0.165, 0.095, 0.042, 0.028, 1.0, (-28, 0, 0), (0, 0.04, 0.390), mf, col, "#5DA0A4", "#A4DDD6")
    tpts = [Vector((0, 0.34, 0.21)), Vector((0, 0.45, 0.27)), Vector((0, 0.46, 0.36)), Vector((0, 0.38, 0.39))]
    sh.build_curved_tube("PUD-008-R2_tail", tpts, [0.088, 0.078, 0.058, 0.034], 14, mf, col, "#5DA0A4", "#B8E8E0")
    results.append(sh.verify_and_save(out, "PUD-008-r2-source", locked, before, rev))

    # PUD-009 Pearlescent (PRESERVE closed U-eyes, pearl orbs, ribbed shell fins & wide seashell-fan tail!)
    out, locked, before, col, rev = open_pud("PUD-009", "pearlescent", False)
    sh.swap_body_basecolor("PUD-009_body", TEX / "T_Puddlim_PUD-009-R2_BaseColor.png", roughness=0.40, coat=0.28, sheen=0.28)
    sh.remove_objs(["PUD-009_f_-1", "PUD-009_f_1", "PUD-009_pb_-1", "PUD-009_pb_1", "PUD-009_tail"])
    mp = sh.make_vcol_mat("Mat_PUD-009-R2_Pearl", 0.14, 0.85, transmission=0.14, thin_film=480.0, emission=0.03)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_soft_puff(f"PUD-009-R2_orb_{s}", (sx * 0.135, -0.075, 0.415), (0.062, 0.062, 0.062), mp, col, "#D0BCEE", "#F8FCFC")
        sh.build_plump_leaf(f"PUD-009-R2_fin_{s}", 0.185, 0.105, 0.042, -0.016, 0.0, (14, sx * 96, 0), (sx * 0.205, -0.025, 0.220), mp, col, "#B8E0DC", "#E4D4F8")
    # Wide radial sculpted seashell-fan tail (7 staggered overlapping pearl lobes, zero coplanar)
    for k, ang in enumerate((-48, -32, -16, 0, 16, 32, 48)):
        sh.build_plump_leaf(f"PUD-009-R2_shell_{k}", 0.255 - abs(ang) * 0.0012, 0.074, 0.042, -0.018, 0.0, (-62, ang, 0), (ang * 0.0011, 0.305 + k * 0.006, 0.215 + abs(k - 3) * 0.004), mp, col, "#B8E0DC", "#F4D4F6")
    results.append(sh.verify_and_save(out, "PUD-009-r2-source", locked, before, rev))

    print("@@JSON@@" + json.dumps(results))


if __name__ == "__main__":
    main()
