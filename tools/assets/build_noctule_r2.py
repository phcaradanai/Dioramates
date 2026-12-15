"""Build all 8 Noctule R2 variants (NOC-001..008) from c706ba4 baselines."""
from __future__ import annotations

import json
import sys
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _r2_shared as sh  # noqa: E402

TEX = ROOT / "assets" / "creature" / "materials" / "textures" / "noctule" / "r2"
FAM = ROOT / "assets" / "creature" / "variants" / "noctule"


def open_noc(cid: str, slug: str, open_eyes: bool, hetero: bool = False, extra_lock=()):
    src = FAM / f"{cid}-{slug}" / f"{cid}-source.blend"
    out = FAM / f"{cid}-{slug}-r2"
    bpy.ops.wm.open_mainfile(filepath=str(src))
    locked = [
        f"{cid}_body", f"{cid}_mouth", f"{cid}_cheek_l", f"{cid}_cheek_r",
        f"{cid}_foot_bl", f"{cid}_foot_br", f"{cid}_foot_fl", f"{cid}_foot_fr",
        "socket_ear_l", "socket_ear_r", "socket_face_center", "socket_head_top",
        "socket_tail_root", "socket_wing_l", "socket_wing_r", *extra_lock,
    ]
    if not open_eyes:
        locked += [f"{cid}_eye_l", f"{cid}_eye_r"]
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in locked}
    col = bpy.data.objects[f"{cid}_body"].users_collection[0]
    if hetero:
        sh.upgrade_to_signature_eyes(cid, TEX / "T_Noctule_NOC-008_Eye_L.png", TEX / "T_Noctule_NOC-008_Eye_R.png")
    elif open_eyes:
        sh.upgrade_to_signature_eyes(cid)
    return out, locked, before, col, f"c706ba4 ({cid}-source.blend)"


def cushion_wings(prefix: str, mat, col, bot_hex: str, top_hex: str, span=0.225, thick=0.058, lobes=3, sx_base=0.220):
    for s, sx in (("l", -1), ("r", 1)):
        for k in range(lobes):
            ang = 76 + k * 20
            ln = span * (1.0 - k * 0.14)
            sh.build_plump_leaf(
                f"{prefix}_wing_{s}_{k}", ln, 0.125 - k * 0.012, thick, -0.016, 0.0,
                (6, sx * ang, 0), (sx * sx_base, 0.03 + k * 0.008, 0.30 - k * 0.038),
                mat, col, bot_hex, top_hex,
            )


def main():
    results = []

    # 001 Original Noctule
    out, locked, before, col, rev = open_noc("NOC-001", "original-noctule", True)
    sh.swap_body_basecolor("NOC-001_body", TEX / "T_Noctule_NOC-001-R2_BaseColor.png")
    sh.remove_objs(["NOC-001_w_l", "NOC-001_w_r"])
    cushion_wings("NOC-001-R2", sh.make_vcol_mat("Mat_NOC-001-R2_Wing", 0.46, 0.14), col, "#72B8B4", "#B2E8E2")
    results.append(sh.verify_and_save(out, "NOC-001-r2-source", locked, before, rev))

    # 002 Duskie
    out, locked, before, col, rev = open_noc("NOC-002", "duskie", True)
    sh.swap_body_basecolor("NOC-002_body", TEX / "T_Noctule_NOC-002-R2_BaseColor.png")
    sh.remove_objs(["NOC-002_w_l", "NOC-002_w_r"])
    cushion_wings("NOC-002-R2", sh.make_vcol_mat("Mat_NOC-002-R2_Wing", 0.48, 0.12), col, "#B098C8", "#D6C4E8")
    results.append(sh.verify_and_save(out, "NOC-002-r2-source", locked, before, rev))

    # 003 Mochibat (PRESERVE closed ^ ^)
    out, locked, before, col, rev = open_noc("NOC-003", "mochibat", False)
    sh.swap_body_basecolor("NOC-003_body", TEX / "T_Noctule_NOC-003-R2_BaseColor.png")
    sh.remove_objs(["NOC-003_w_l", "NOC-003_w_r"])
    cushion_wings("NOC-003-R2", sh.make_vcol_mat("Mat_NOC-003-R2_Wing", 0.52, 0.08), col, "#A88872", "#D4B69E")
    results.append(sh.verify_and_save(out, "NOC-003-r2-source", locked, before, rev))

    # 004 Mothkin (PRESERVE closed U-eyes, bulbous antennae + double-lobed moth wings)
    out, locked, before, col, rev = open_noc("NOC-004", "mothkin", False)
    sh.swap_body_basecolor("NOC-004_body", TEX / "T_Noctule_NOC-004-R2_BaseColor.png")
    sh.remove_objs(["NOC-004_w_l", "NOC-004_w_r", "NOC-004_wsl_l", "NOC-004_wsl_r", "NOC-004_wsu_l", "NOC-004_wsu_r"])
    mw = sh.make_vcol_mat("Mat_NOC-004-R2_Wing", 0.52, 0.08)
    ms = sh.make_vcol_mat("Mat_NOC-004-R2_Spot", 0.48, 0.12)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_soft_puff(f"NOC-004-R2_wu_{s}", (sx*0.295, 0.04, 0.345), (0.125, 0.048, 0.105), mw, col, "#DFCCA4", "#F8F0DA", rot_deg=(0, sx*18, 0))
        sh.build_soft_puff(f"NOC-004-R2_wl_{s}", (sx*0.275, 0.045, 0.225), (0.098, 0.046, 0.082), mw, col, "#DFCCA4", "#F8F0DA", rot_deg=(0, -sx*16, 0))
        sh.build_soft_puff(f"NOC-004-R2_spot_{s}", (sx*0.320, -0.004, 0.345), (0.052, 0.022, 0.044), ms, col, "#C48A7C", "#E0A89A")
    results.append(sh.verify_and_save(out, "NOC-004-r2-source", locked, before, rev))

    # 005 Vampuff (open eyes + PRESERVE 2 fangs!)
    out, locked, before, col, rev = open_noc("NOC-005", "vampuff", True, extra_lock=("NOC-005_fang_-1", "NOC-005_fang_1"))
    sh.swap_body_basecolor("NOC-005_body", TEX / "T_Noctule_NOC-005-R2_BaseColor.png")
    sh.remove_objs(["NOC-005_w_l", "NOC-005_w_r"])
    cushion_wings("NOC-005-R2", sh.make_vcol_mat("Mat_NOC-005-R2_Wing", 0.46, 0.14), col, "#694F82", "#B9829C", span=0.265, lobes=3)
    results.append(sh.verify_and_save(out, "NOC-005-r2-source", locked, before, rev))

    # 006 Echowing (open eyes, sonar seafoam wings)
    out, locked, before, col, rev = open_noc("NOC-006", "echowing", True)
    sh.swap_body_basecolor("NOC-006_body", TEX / "T_Noctule_NOC-006-R2_BaseColor.png")
    sh.remove_objs(["NOC-006_wv1_l", "NOC-006_wv1_r", "NOC-006_wv2_l", "NOC-006_wv2_r"])
    cushion_wings("NOC-006-R2", sh.make_vcol_mat("Mat_NOC-006-R2_Wing", 0.42, 0.22), col, "#72B8C2", "#A8E8E6", span=0.235, lobes=3)
    results.append(sh.verify_and_save(out, "NOC-006-r2-source", locked, before, rev))

    # 007 Eclipse (PRESERVE closed U-eyes, twilight scalloped wings)
    out, locked, before, col, rev = open_noc("NOC-007", "eclipse", False)
    sh.swap_body_basecolor("NOC-007_body", TEX / "T_Noctule_NOC-007-R2_BaseColor.png")
    sh.remove_objs(["NOC-007_w_l", "NOC-007_w_r", "NOC-007_wc_l", "NOC-007_wc_r", "NOC-007_ws_l", "NOC-007_ws_r"])
    cushion_wings("NOC-007-R2", sh.make_vcol_mat("Mat_NOC-007-R2_Wing", 0.42, 0.26), col, "#555875", "#8384AC", span=0.265, lobes=3)
    mg = sh.make_vcol_mat("Mat_NOC-007-R2_Gold", 0.24, 0.65, emission=0.04)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_soft_puff(f"NOC-007-R2_acc_{s}", (sx*0.335, 0.002, 0.315), (0.042, 0.022, 0.052), mg, col, "#C8A05C", "#F6E2A8")
    results.append(sh.verify_and_save(out, "NOC-007-r2-source", locked, before, rev))

    # 008 Nyxora (HETEROCHROMATIC Signature Eyes, Q4 crystal horns, iridescent butterfly wings!)
    out, locked, before, col, rev = open_noc("NOC-008", "nyxora", True, hetero=True)
    sh.swap_body_basecolor("NOC-008_body", TEX / "T_Noctule_NOC-008-R2_BaseColor.png", roughness=0.42, coat=0.26, sheen=0.28)
    sh.remove_objs(["NOC-008_ch_l", "NOC-008_ch_r", "NOC-008_w_l", "NOC-008_w_r", "NOC-008_tdrop"])
    mcr = sh.make_gemstone_mat("Mat_NOC-008-R2_Crystal", transmission=0.20)
    mbf = sh.make_vcol_mat("Mat_NOC-008-R2_Bfly", 0.16, 0.85, transmission=0.24, thin_film=500.0, emission=0.04)
    for s, sx in (("l", -1), ("r", 1)):
        sp = [Vector((0,0,0)), Vector((sx*0.014,0,0.055)), Vector((sx*0.028,0.01,0.125)), Vector((sx*0.036,0.01,0.175))]
        sh.build_kite_faceted_gem(f"NOC-008-R2_horn_{s}", sp, [0.072, 0.105, 0.085, 0.022], [0.058, 0.082, 0.068, 0.018], (6, sx*12, 0), (sx*0.145, -0.02, 0.455), mcr, col, "#D9C4E6", "#9A8CE0", "#65A5AD")
        sh.build_plump_leaf(f"NOC-008-R2_wu_{s}", 0.285, 0.168, 0.054, -0.020, 0.0, (8, sx*64, 0), (sx*0.215, 0.035, 0.300), mbf, col, "#65A5AD", "#D9C4E6", mid_hex="#92D6E6")
        sh.build_plump_leaf(f"NOC-008-R2_wl_{s}", 0.215, 0.132, 0.048, -0.016, 0.0, (6, sx*102, 0), (sx*0.215, 0.045, 0.265), mbf, col, "#D9C4E6", "#77B8C8")
    sh.build_kite_faceted_gem("NOC-008-R2_tdrop", [Vector((0,0,0)), Vector((0,0.04,0.03)), Vector((0,0.09,0.08)), Vector((0,0.12,0.13))], [0.048, 0.088, 0.074, 0.020], [0.044, 0.078, 0.064, 0.018], (0, 0, 0), (0, 0.200, 0.175), mcr, col, "#90D2DC", "#B8A2E8", "#EED6F8")
    results.append(sh.verify_and_save(out, "NOC-008-r2-source", locked, before, rev))

    print("@@JSON@@" + json.dumps(results))


if __name__ == "__main__":
    main()
