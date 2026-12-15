"""Build all 8 Grubbin R2 variants (GRU-001..008) from c706ba4 baselines."""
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

TEX = ROOT / "assets" / "creature" / "materials" / "textures" / "grubbin" / "r2"
FAM = ROOT / "assets" / "creature" / "variants" / "grubbin"


def open_gru(cid: str, slug: str, open_eyes: bool):
    src = FAM / f"{cid}-{slug}" / f"{cid}-source.blend"
    out = FAM / f"{cid}-{slug}-r2"
    bpy.ops.wm.open_mainfile(filepath=str(src))
    locked = [
        f"{cid}_body", f"{cid}_cheek_l", f"{cid}_cheek_r",
        f"{cid}_foot_l", f"{cid}_foot_r",
        "socket_face_center", "socket_head_top", "socket_snout", "socket_tail_root",
    ]
    if not open_eyes:
        locked += [f"{cid}_eye_l", f"{cid}_eye_r"]
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in locked}
    col = bpy.data.objects[f"{cid}_body"].users_collection[0]
    if open_eyes:
        sh.upgrade_to_signature_eyes(cid)
    return out, locked, before, col, f"c706ba4 ({cid}-source.blend)"


def star_nose(prefix: str, mat, col, bot_hex: str, top_hex: str, petals=5, y_pos=-0.278, z_pos=0.225):
    sh.build_soft_puff(f"{prefix}_nc", (0, y_pos, z_pos), (0.032, 0.030, 0.032), mat, col, bot_hex, top_hex)
    for k in range(petals):
        a = math.radians(k * 360.0 / petals + 90.0)
        sh.build_soft_puff(f"{prefix}_np{k}", (math.cos(a) * 0.038, y_pos - 0.002, z_pos + math.sin(a) * 0.038), (0.026, 0.024, 0.026), mat, col, bot_hex, top_hex)


def main():
    results = []

    # 001 Original Grubbin
    out, locked, before, col, rev = open_gru("GRU-001", "original-grubbin", True)
    sh.swap_body_basecolor("GRU-001_body", TEX / "T_Grubbin_GRU-001-R2_BaseColor.png")
    sh.remove_objs(["GRU-001_nc", "GRU-001_np0", "GRU-001_np1", "GRU-001_np2", "GRU-001_np3", "GRU-001_np4"])
    star_nose("GRU-001-R2", sh.make_vcol_mat("Mat_GRU-001-R2_Nose", 0.44, 0.16), col, "#EB9DA4", "#F8C2C6")
    results.append(sh.verify_and_save(out, "GRU-001-r2-source", locked, before, rev))

    # 002 Mudmunch
    out, locked, before, col, rev = open_gru("GRU-002", "mudmunch", True)
    sh.swap_body_basecolor("GRU-002_body", TEX / "T_Grubbin_GRU-002-R2_BaseColor.png")
    sh.remove_objs(["GRU-002_n"])
    mn = sh.make_vcol_mat("Mat_GRU-002-R2_Nose", 0.44, 0.14)
    for k, ox in enumerate((-0.028, 0.0, 0.028)):
        sh.build_soft_puff(f"GRU-002-R2_n{k}", (ox, -0.282, 0.220), (0.028, 0.026, 0.024), mn, col, "#CC8E8C", "#E8B4B0")
    results.append(sh.verify_and_save(out, "GRU-002-r2-source", locked, before, rev))

    # 003 Truffle (PRESERVE closed ^ ^)
    out, locked, before, col, rev = open_gru("GRU-003", "truffle", False)
    sh.swap_body_basecolor("GRU-003_body", TEX / "T_Grubbin_GRU-003-R2_BaseColor.png")
    sh.remove_objs(["GRU-003_e_-1", "GRU-003_e_1", "GRU-003_n"])
    me = sh.make_vcol_mat("Mat_GRU-003-R2_Ear", 0.54, 0.08)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_soft_puff(f"GRU-003-R2_ear_{s}", (sx * 0.195, -0.02, 0.365), (0.058, 0.052, 0.052), me, col, "#B89780", "#E2CEB8")
    sh.build_soft_puff("GRU-003-R2_nose", (0, -0.280, 0.222), (0.044, 0.032, 0.030), sh.make_vcol_mat("Mat_GRU-003-R2_Nose", 0.42, 0.18), col, "#7A5844", "#A47E66")
    results.append(sh.verify_and_save(out, "GRU-003-r2-source", locked, before, rev))

    # 004 Fossilump
    out, locked, before, col, rev = open_gru("GRU-004", "fossilump", True)
    sh.swap_body_basecolor("GRU-004_body", TEX / "T_Grubbin_GRU-004-R2_BaseColor.png")
    sh.remove_objs(["GRU-004_n", "GRU-004_r0", "GRU-004_r1", "GRU-004_r2"])
    mr = sh.make_vcol_mat("Mat_GRU-004-R2_Fossil", 0.56, 0.08)
    sh.build_soft_puff("GRU-004-R2_nose", (0, -0.280, 0.225), (0.038, 0.032, 0.038), mr, col, "#B88A70", "#DFBA98")
    for k, yo in enumerate((-0.05, 0.04, 0.13)):
        sh.build_soft_puff(f"GRU-004-R2_ridge_{k}", (0, yo, 0.435 - k * 0.015), (0.095, 0.042, 0.044), mr, col, "#A87C64", "#D0A688")
    results.append(sh.verify_and_save(out, "GRU-004-r2-source", locked, before, rev))

    # 005 Geodekin (Q4 kite-faceted amethyst dorsal crystals!)
    out, locked, before, col, rev = open_gru("GRU-005", "geodekin", True)
    sh.swap_body_basecolor("GRU-005_body", TEX / "T_Grubbin_GRU-005-R2_BaseColor.png", roughness=0.48, coat=0.14)
    sh.remove_objs(["GRU-005_c0", "GRU-005_c1", "GRU-005_c2", "GRU-005_c3", "GRU-005_c4", "GRU-005_n"])
    mcr = sh.make_gemstone_mat("Mat_GRU-005-R2_Geode", transmission=0.20)
    sh.build_kite_faceted_gem("GRU-005-R2_nose", [Vector((0,0,0)), Vector((0,-0.02,0.02)), Vector((0,-0.03,0.04)), Vector((0,-0.04,0.06))], [0.052, 0.062, 0.042, 0.018], [0.046, 0.056, 0.038, 0.016], (78, 0, 0), (0, -0.265, 0.220), mcr, col, "#8C7AB4", "#C9D8E9", "#E6D7F3")
    for k, (xo, yo, zo, h) in enumerate(((-0.11, 0.0, 0.41, 0.145), (0.0, 0.04, 0.43, 0.175), (0.11, 0.0, 0.41, 0.145))):
        sh.build_kite_faceted_gem(f"GRU-005-R2_c_{k}", [Vector((0,0,0)), Vector((0,0.01,h*0.42)), Vector((0,0.02,h*0.80)), Vector((0,0.02,h))], [0.095, 0.132, 0.105, 0.026], [0.074, 0.098, 0.078, 0.022], (-6, xo * 160, 0), (xo, yo, zo - 0.04), mcr, col, "#8E7CB8", "#C8D6EE", "#E6D7F3")
    results.append(sh.verify_and_save(out, "GRU-005-r2-source", locked, before, rev))

    # 006 Terracotta
    out, locked, before, col, rev = open_gru("GRU-006", "terracotta", True)
    sh.swap_body_basecolor("GRU-006_body", TEX / "T_Grubbin_GRU-006-R2_BaseColor.png", roughness=0.58)
    sh.remove_objs(["GRU-006_e_-1", "GRU-006_e_1", "GRU-006_nc", "GRU-006_np0", "GRU-006_np1", "GRU-006_np2", "GRU-006_np3", "GRU-006_np4"])
    mt = sh.make_vcol_mat("Mat_GRU-006-R2_Clay", 0.56, 0.08)
    star_nose("GRU-006-R2", mt, col, "#B87A68", "#E6B098")
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_plump_leaf(f"GRU-006-R2_ear_{s}", 0.145, 0.098, 0.048, -0.016, 0.0, (0, sx * 38, 0), (sx * 0.135, 0.0, 0.375), mt, col, "#B87A68", "#E6B098")
    results.append(sh.verify_and_save(out, "GRU-006-r2-source", locked, before, rev))

    # 007 Jadeling
    out, locked, before, col, rev = open_gru("GRU-007", "jadeling", True)
    sh.swap_body_basecolor("GRU-007_body", TEX / "T_Grubbin_GRU-007-R2_BaseColor.png", roughness=0.40, coat=0.32)
    sh.remove_objs(["GRU-007_je_-1", "GRU-007_je_1", "GRU-007_nc", "GRU-007_np0", "GRU-007_np1", "GRU-007_np2", "GRU-007_np3", "GRU-007_np4"])
    mj = sh.make_vcol_mat("Mat_GRU-007-R2_Jade", 0.28, 0.55, transmission=0.14)
    star_nose("GRU-007-R2", mj, col, "#588E7E", "#8FC6B2", petals=4)
    for s, sx in (("l", -1), ("r", 1)):
        sh.build_plump_leaf(f"GRU-007-R2_ear_{s}", 0.195, 0.118, 0.052, -0.018, 1.0, (6, sx * 76, 0), (sx * 0.175, 0.0, 0.355), mj, col, "#5A9280", "#BCE0CC")
    results.append(sh.verify_and_save(out, "GRU-007-r2-source", locked, before, rev))

    # 008 Royal Amber (5 large translucent sculpted amber mineral dorsal plates!)
    out, locked, before, col, rev = open_gru("GRU-008", "royal-amber", True)
    sh.swap_body_basecolor("GRU-008_body", TEX / "T_Grubbin_GRU-008-R2_BaseColor.png", roughness=0.40, coat=0.28, sheen=0.22)
    sh.remove_objs(["GRU-008_ac0", "GRU-008_ac1", "GRU-008_ac2", "GRU-008_ac3", "GRU-008_ac4", "GRU-008_nc", "GRU-008_np0", "GRU-008_np1", "GRU-008_np2", "GRU-008_np3", "GRU-008_np4"])
    ma = sh.make_vcol_mat("Mat_GRU-008-R2_Amber", 0.12, 0.88, transmission=0.24, emission=0.04, thin_film=420.0)
    star_nose("GRU-008-R2", ma, col, "#D99438", "#F8D882", petals=5)
    for k, (xo, yo, zo, h, rot) in enumerate((
        (-0.14, 0.02, 0.38, 0.175, (0, -34, 0)),
        ( 0.14, 0.02, 0.38, 0.175, (0,  34, 0)),
        ( 0.00, 0.04, 0.42, 0.215, (-8, 0, 0)),
        (-0.08, 0.16, 0.34, 0.165, (-28, -24, 0)),
        ( 0.08, 0.16, 0.34, 0.165, (-28,  24, 0)),
    )):
        sh.build_kite_faceted_gem(f"GRU-008-R2_plate_{k}", [Vector((0,0,0)), Vector((0,0.01,h*0.44)), Vector((0,0.02,h*0.80)), Vector((0,0.02,h))], [0.105, 0.148, 0.118, 0.028], [0.068, 0.095, 0.076, 0.022], rot, (xo, yo, zo - 0.04), ma, col, "#B77742", "#F1CD87", "#FFF2C0")
    results.append(sh.verify_and_save(out, "GRU-008-r2-source", locked, before, rev))

    print("@@JSON@@" + json.dumps(results))


if __name__ == "__main__":
    main()
