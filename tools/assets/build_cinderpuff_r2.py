"""Build all 8 Cinderpuff R2 variants (CIN-001..008) from c706ba4 baselines."""
from __future__ import annotations

import json
import sys
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _r2_shared as sh  # noqa: E402

TEX = ROOT / "assets" / "creature" / "materials" / "textures" / "cinderpuff" / "r2"
FAM = ROOT / "assets" / "creature" / "variants" / "cinderpuff"


def open_cin(cid: str, slug: str, open_eyes: bool, keep_brows: bool = False):
    src = FAM / f"{cid}-{slug}" / f"{cid}-source.blend"
    out = FAM / f"{cid}-{slug}-r2"
    bpy.ops.wm.open_mainfile(filepath=str(src))
    locked = [
        f"{cid}_body", f"{cid}_mouth", f"{cid}_cheek_l", f"{cid}_cheek_r",
        f"{cid}_foot_bl", f"{cid}_foot_br", f"{cid}_foot_fl", f"{cid}_foot_fr",
        "socket_face_center", "socket_head_top", "socket_horn_l", "socket_horn_r", "socket_tail_root",
    ]
    if keep_brows:
        locked += [f"{cid}_brow_l", f"{cid}_brow_r"]
    if not open_eyes:
        locked += [f"{cid}_eye_l", f"{cid}_eye_r"]
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in locked}
    col = bpy.data.objects[f"{cid}_body"].users_collection[0]
    if open_eyes:
        sh.upgrade_to_signature_eyes(cid)
    return out, locked, before, col, f"c706ba4 ({cid}-source.blend)"


def main():
    results = []

    # 001 Original Cinderpuff (soft rounded-tip coral flame horns fixing A01 pinch)
    out, locked, before, col, rev = open_cin("CIN-001", "original-cinderpuff", True)
    sh.swap_body_basecolor("CIN-001_body", TEX / "T_Cinderpuff_CIN-001-R2_BaseColor.png")
    sh.remove_objs(["CIN-001_horn_l", "CIN-001_horn_r"])
    mh = sh.make_vcol_mat("Mat_CIN-001-R2_Horn", 0.42, 0.22)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_curved_tube(f"CIN-001-R2_horn_{s}", [Vector((0,0,0)), Vector((sx*0.03,0,0.06)), Vector((sx*0.04,0.01,0.125))], [0.056, 0.046, 0.028], 14, mh, col, "#E07862", "#F8A88C", loc=(sx*0.145, -0.02, 0.365))
    results.append(sh.verify_and_save(out, "CIN-001-r2-source", locked, before, rev))

    # 002 Toastie (PRESERVE closed ^ ^)
    out, locked, before, col, rev = open_cin("CIN-002", "toastie", False)
    sh.swap_body_basecolor("CIN-002_body", TEX / "T_Cinderpuff_CIN-002-R2_BaseColor.png")
    sh.remove_objs(["CIN-002_horn_l", "CIN-002_horn_r", "CIN-002_tail"])
    mb = sh.make_vcol_mat("Mat_CIN-002-R2_Bun", 0.56, 0.06)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_soft_puff(f"CIN-002-R2_ear_{s}", (sx*0.155, -0.02, 0.395), (0.058, 0.052, 0.062), mb, col, "#C48E68", "#E6BA8E")
    tpts = [Vector((0,0.22,0.17)), Vector((0,0.34,0.21)), Vector((0,0.37,0.30)), Vector((0,0.31,0.34))]
    sh.build_curved_tube("CIN-002-R2_tail", tpts, [0.072, 0.068, 0.048, 0.026], 14, mb, col, "#C48E68", "#F4DEC0")
    results.append(sh.verify_and_save(out, "CIN-002-r2-source", locked, before, rev))

    # 003 Sootkin (open eyes, curled smoke crest & 3-puff smoke tail)
    out, locked, before, col, rev = open_cin("CIN-003", "sootkin", True)
    sh.swap_body_basecolor("CIN-003_body", TEX / "T_Cinderpuff_CIN-003-R2_BaseColor.png")
    sh.remove_objs([o.name for o in bpy.data.objects if o.name.startswith("CIN-003_sm") or o.name.startswith("CIN-003_t") or o.name.startswith("CIN-003_horn")])
    ms = sh.make_vcol_mat("Mat_CIN-003-R2_Smoke", 0.62, 0.04)
    sh.build_curved_tube("CIN-003-R2_crest", [Vector((-0.06,0.0,0.40)), Vector((0,0.01,0.52)), Vector((0.08,0.02,0.50)), Vector((0.04,0.01,0.44))], [0.068, 0.078, 0.062, 0.036], 14, ms, col, "#ABA8B6", "#E2DCE4")
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_soft_puff(f"CIN-003-R2_nub_{s}", (sx*0.185, -0.02, 0.365), (0.048, 0.046, 0.046), ms, col, "#6F6E7A", "#9896A4")
    for k, (loc, sc) in enumerate((((0,0.24,0.18),(0.078,0.082,0.072)), ((0,0.33,0.23),(0.068,0.072,0.064)), ((0,0.38,0.30),(0.056,0.058,0.052)))):
        sh.build_soft_puff(f"CIN-003-R2_t_{k}", loc, sc, ms, col, "#ABA8B6", "#E2DCE4")
    results.append(sh.verify_and_save(out, "CIN-003-r2-source", locked, before, rev))

    # 004 Magmellow (open eyes + PRESERVE angled brows!)
    out, locked, before, col, rev = open_cin("CIN-004", "magmellow", True, keep_brows=True)
    sh.swap_body_basecolor("CIN-004_body", TEX / "T_Cinderpuff_CIN-004-R2_BaseColor.png")
    sh.remove_objs(["CIN-004_horn_l", "CIN-004_horn_r", "CIN-004_tail"])
    mr = sh.make_vcol_mat("Mat_CIN-004-R2_Rock", 0.62, 0.06)
    for s, sx in (("l", -1), ("r", 1)):
        sp = [Vector((0,0,0)), Vector((sx*0.02,0,0.06)), Vector((sx*0.03,0.01,0.125)), Vector((sx*0.02,0.01,0.155))]
        sh.build_kite_faceted_gem(f"CIN-004-R2_horn_{s}", sp, [0.092, 0.112, 0.092, 0.042], [0.084, 0.098, 0.082, 0.038], (4, sx*16, 0), (sx*0.145, -0.02, 0.360), mr, col, "#9E6460", "#B77973", "#D69484")
    sh.build_plump_leaf("CIN-004-R2_tail", 0.185, 0.118, 0.056, -0.018, 1.0, (-56, 0, 0), (0, 0.225, 0.175), mr, col, "#D98A74", "#F4BA9A")
    results.append(sh.verify_and_save(out, "CIN-004-r2-source", locked, before, rev))

    # 005 Sunflare (3 plump flame crown petals + curved flame tail)
    out, locked, before, col, rev = open_cin("CIN-005", "sunflare", True)
    sh.swap_body_basecolor("CIN-005_body", TEX / "T_Cinderpuff_CIN-005-R2_BaseColor.png")
    sh.remove_objs([o.name for o in bpy.data.objects if o.name.startswith("CIN-005_c") and "cheek" not in o.name] + ["CIN-005_tail"])
    mf = sh.make_vcol_mat("Mat_CIN-005-R2_Flame", 0.34, 0.36, emission=0.06)
    sh.build_plump_leaf("CIN-005-R2_f_c", 0.215, 0.132, 0.068, 0.015, 1.0, (0, 0, 0), (0, 0.0, 0.385), mf, col, "#F09C58", "#FFF0B6")
    sh.build_plump_leaf("CIN-005-R2_f_l", 0.180, 0.112, 0.058, 0.012, 1.0, (4, -38, 0), (-0.095, 0.0, 0.375), mf, col, "#F09C58", "#FFE694")
    sh.build_plump_leaf("CIN-005-R2_f_r", 0.180, 0.112, 0.058, 0.012, 1.0, (4,  38, 0), ( 0.095, 0.0, 0.375), mf, col, "#F09C58", "#FFE694")
    sh.build_curved_tube("CIN-005-R2_tail", [Vector((0,0.22,0.17)), Vector((0,0.34,0.23)), Vector((0,0.37,0.33))], [0.068, 0.058, 0.028], 12, mf, col, "#EE8F4E", "#FFF0B6")
    results.append(sh.verify_and_save(out, "CIN-005-r2-source", locked, before, rev))

    # 006 Blue Ember (cyan-ice curved horns, flame mane & tail)
    out, locked, before, col, rev = open_cin("CIN-006", "blue-ember", True)
    sh.swap_body_basecolor("CIN-006_body", TEX / "T_Cinderpuff_CIN-006-R2_BaseColor.png", roughness=0.46, coat=0.18)
    sh.remove_objs(["CIN-006_horn_l", "CIN-006_horn_r", "CIN-006_m0", "CIN-006_m1", "CIN-006_tail"])
    mh = sh.make_gemstone_mat("Mat_CIN-006-R2_Cyan", transmission=0.22)
    mm = sh.make_vcol_mat("Mat_CIN-006-R2_Mane", 0.38, 0.28, emission=0.04)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_curved_tube(f"CIN-006-R2_horn_{s}", [Vector((0,0,0)), Vector((sx*0.04,0,0.08)), Vector((sx*0.06,0.01,0.155))], [0.058, 0.046, 0.024], 14, mh, col, "#6CA8E2", "#D8F4FF", loc=(sx*0.145, -0.02, 0.365))
    sh.build_curved_tube("CIN-006-R2_mane", [Vector((0,-0.04,0.39)), Vector((0,0.05,0.50)), Vector((0,0.16,0.47))], [0.078, 0.072, 0.042], 14, mm, col, "#9EB4E8", "#E9F5FF")
    sh.build_curved_tube("CIN-006-R2_tail", [Vector((0,0.22,0.17)), Vector((0,0.35,0.24)), Vector((0,0.38,0.35))], [0.072, 0.064, 0.030], 12, mh, col, "#82B4E8", "#E9F5FF")
    results.append(sh.verify_and_save(out, "CIN-006-r2-source", locked, before, rev))

    # 007 Obsidian (metallic satin-copper curved horns + jagged crest)
    out, locked, before, col, rev = open_cin("CIN-007", "obsidian", True)
    sh.swap_body_basecolor("CIN-007_body", TEX / "T_Cinderpuff_CIN-007-R2_BaseColor.png", roughness=0.46, coat=0.22)
    sh.remove_objs(["CIN-007_horn_l", "CIN-007_horn_r", "CIN-007_rm0", "CIN-007_rm1", "CIN-007_rm2", "CIN-007_tail"])
    mcu = sh.make_vcol_mat("Mat_CIN-007-R2_Copper", 0.28, 0.52, metallic=0.58)
    mob = sh.make_vcol_mat("Mat_CIN-007-R2_Obs", 0.32, 0.45)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_curved_tube(f"CIN-007-R2_horn_{s}", [Vector((0,0,0)), Vector((sx*0.045,0,0.085)), Vector((sx*0.070,0.015,0.165))], [0.058, 0.048, 0.024], 14, mcu, col, "#8C523E", "#E6A684", loc=(sx*0.145, -0.02, 0.365))
    for k, (yo, zo, sc) in enumerate(((-0.04, 0.44, 0.135), (0.04, 0.42, 0.115), (0.12, 0.38, 0.095))):
        sh.build_kite_faceted_gem(f"CIN-007-R2_crest_{k}", [Vector((0,0,0)), Vector((0,0.01,sc*0.45)), Vector((0,0.02,sc*0.82)), Vector((0,0.03,sc))], [0.085, 0.105, 0.075, 0.022], [0.055, 0.068, 0.052, 0.018], (-18, 0, 0), (0, yo, zo - 0.05), mob, col, "#4D485A", "#6B647A", "#9288A0")
    sh.build_curved_tube("CIN-007-R2_tail", [Vector((0,0.22,0.17)), Vector((0,0.35,0.24)), Vector((0,0.38,0.35))], [0.070, 0.060, 0.028], 12, mcu, col, "#595563", "#D89878")
    results.append(sh.verify_and_save(out, "CIN-007-r2-source", locked, before, rev))

    # 008 Solstice (PRESERVE closed U-eyes, pearlescent flowing flame mane, gold horns & tail)
    out, locked, before, col, rev = open_cin("CIN-008", "solstice", False)
    sh.swap_body_basecolor("CIN-008_body", TEX / "T_Cinderpuff_CIN-008-R2_BaseColor.png", roughness=0.40, coat=0.28, sheen=0.26)
    sh.remove_objs(["CIN-008_horn_l", "CIN-008_horn_r", "CIN-008_m0", "CIN-008_m1", "CIN-008_m2", "CIN-008_tail"])
    mgd = sh.make_vcol_mat("Mat_CIN-008-R2_Gold", 0.18, 0.80, metallic=0.25, emission=0.05, thin_film=440.0)
    mpl = sh.make_vcol_mat("Mat_CIN-008-R2_Opal", 0.28, 0.65, emission=0.05, thin_film=480.0)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_curved_tube(f"CIN-008-R2_horn_{s}", [Vector((0,0,0)), Vector((sx*0.036,0,0.08)), Vector((sx*0.048,0.01,0.155))], [0.054, 0.042, 0.022], 14, mgd, col, "#E2AC68", "#FFF0B8", loc=(sx*0.145, -0.02, 0.365))
    sh.build_curved_tube("CIN-008-R2_mane0", [Vector((0,-0.04,0.39)), Vector((0,0.06,0.53)), Vector((0,0.18,0.48))], [0.088, 0.082, 0.048], 14, mpl, col, "#F6D5C1", "#E5DDF2", mid_hex="#FFF0D5")
    sh.build_curved_tube("CIN-008-R2_tail", [Vector((0,0.22,0.17)), Vector((0,0.36,0.24)), Vector((0,0.39,0.37)), Vector((0,0.32,0.41))], [0.078, 0.068, 0.048, 0.028], 14, mpl, col, "#EBC98C", "#E5DDF2", mid_hex="#FFF0D5")
    results.append(sh.verify_and_save(out, "CIN-008-r2-source", locked, before, rev))

    print("@@JSON@@" + json.dumps(results))


if __name__ == "__main__":
    main()
