"""Build remaining 7 Curlet R2 variants: CUR-001, CUR-004, CUR-005, CUR-006, CUR-007, CUR-008, CUR-009."""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _r2_shared as sh  # noqa: E402

TEX = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "r2"
FAM = ROOT / "assets" / "creature" / "variants" / "curlet"


def cur_base(cid: str, slug: str, open_eyes: bool = True):
    src = FAM / f"{cid}-{slug}" / f"{cid}-source.blend"
    out_dir = FAM / f"{cid}-{slug}-r2"
    bpy.ops.wm.open_mainfile(filepath=str(src))
    locked = [
        f"{cid}_body", f"{cid}_mouth", f"{cid}_cheek_l", f"{cid}_cheek_r",
        f"{cid}_foot_l", f"{cid}_foot_r",
        "socket_head_top", "socket_crown_l", "socket_crown_r", "socket_face_center", "socket_tail_root",
    ]
    if not open_eyes:
        locked += [f"{cid}_eye_l", f"{cid}_eye_r"]
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in locked}
    col = bpy.data.objects[f"{cid}_body"].users_collection[0]
    if open_eyes:
        sh.upgrade_to_signature_eyes(cid)
    return src, out_dir, locked, before, col


def build_cur001():
    src = FAM / "CUR-001-original-curlet" / "CUR-001-source.blend"
    out_dir = FAM / "CUR-001-original-curlet-r2"
    bpy.ops.wm.open_mainfile(filepath=str(src))
    locked = [o.name for o in bpy.data.objects if o.name not in ("CUR-001_eye_l", "CUR-001_eye_r", "CUR-001_eye_hl1_l", "CUR-001_eye_hl1_r", "CUR-001_eye_hl2_l", "CUR-001_eye_hl2_r")]
    before = {n: sh.hash_object(bpy.data.objects[n]) for n in locked}
    sh.upgrade_to_signature_eyes("CUR-001")
    return sh.verify_and_save(out_dir, "CUR-001-r2-source", locked, before, "c706ba4 (CUR-001-source.blend)")


def build_cur004():
    src, out_dir, locked, before, col = cur_base("CUR-004", "cloverkin", True)
    sh.swap_body_basecolor("CUR-004_body", TEX / "T_Curlet_CUR-004-R2_BaseColor.png", roughness=0.56)
    sh.remove_objs(["CUR-004_crown_heart0", "CUR-004_crown_heart1", "CUR-004_crown_heart2", "CUR-004_crown_heart3", "CUR-004_crown_hub", "CUR-004_crown_stem", "CUR-004_side_l", "CUR-004_side_r"])
    mat_g = sh.make_vcol_mat("Mat_CUR-004-R2_Clover", roughness=0.46, coat=0.12)
    sh.build_curved_tube("CUR-004-R2_stem", [Vector((0, 0.01, 0.50)), Vector((0, 0.008, 0.56)), Vector((0, 0.004, 0.625))], [0.026, 0.020, 0.022], 12, mat_g, col, "#639E80", "#82B892")
    # 4 plump heart-shaped clover lobes arranged clearly as a wide 4-leaf clover
    for k in range(4):
        ang = k * 90.0 + 45.0
        rad = math.radians(ang)
        cx, cz = math.cos(rad) * 0.102, 0.678 + math.sin(rad) * 0.102
        sh.build_soft_puff(f"CUR-004-R2_lobe_{k}", (cx, 0.002, cz), (0.082, 0.036, 0.072), mat_g, col, "#72AE8A", "#98CC9E", rot_deg=(0, ang, 0))
    sh.build_soft_puff("CUR-004-R2_hub", (0.0, 0.002, 0.678), (0.034, 0.030, 0.034), mat_g, col, "#639E80", "#88BF96")
    # 2 plush side leaf buds
    sh.build_plump_leaf("CUR-004-R2_bud_l", 0.140, 0.095, 0.042, -0.016, 1.0, (0, -68, -8), (-0.215, 0.005, 0.390), mat_g, col, "#6BA884", "#98CC9E")
    sh.build_plump_leaf("CUR-004-R2_bud_r", 0.140, 0.095, 0.042, -0.016, 1.0, (0,  68,  8), ( 0.215, 0.005, 0.390), mat_g, col, "#6BA884", "#98CC9E")
    return sh.verify_and_save(out_dir, "CUR-004-r2-source", locked, before, "c706ba4 (CUR-004-source.blend)")


def build_cur005():
    src, out_dir, locked, before, col = cur_base("CUR-005", "bloomie", True)
    sh.swap_body_basecolor("CUR-005_body", TEX / "T_Curlet_CUR-005-R2_BaseColor.png", roughness=0.56)
    old = [o.name for o in bpy.data.objects if o.name.startswith("CUR-005_crown") or o.name.startswith("CUR-005_petal") or o.name.startswith("CUR-005_side")]
    sh.remove_objs(old)
    mat_p = sh.make_vcol_mat("Mat_CUR-005-R2_Petal", roughness=0.44, coat=0.14)
    mat_c = sh.make_vcol_mat("Mat_CUR-005-R2_Center", roughness=0.42, coat=0.18)
    for k in range(5):
        ang = math.radians(k * 72.0)
        sh.build_soft_puff(f"CUR-005-R2_petal_{k}", (math.cos(ang) * 0.112, math.sin(ang) * 0.112, 0.565), (0.088, 0.068, 0.044), mat_p, col, "#E696B2", "#F5C0D2", rot_deg=(12 * math.sin(ang), -12 * math.cos(ang), k * 72.0))
    sh.build_soft_puff("CUR-005-R2_center", (0.0, 0.0, 0.578), (0.056, 0.056, 0.044), mat_c, col, "#E9BE72", "#FFF0B6")
    # 2 blush petal ears
    sh.build_plump_leaf("CUR-005-R2_ear_l", 0.165, 0.105, 0.044, -0.020, 1.0, (6, -74, -10), (-0.215, 0.004, 0.395), mat_p, col, "#E492AE", "#F5C0D2")
    sh.build_plump_leaf("CUR-005-R2_ear_r", 0.165, 0.105, 0.044, -0.020, 1.0, (6,  74,  10), ( 0.215, 0.004, 0.395), mat_p, col, "#E492AE", "#F5C0D2")
    return sh.verify_and_save(out_dir, "CUR-005-r2-source", locked, before, "c706ba4 (CUR-005-source.blend)")


def build_cur006():
    src, out_dir, locked, before, col = cur_base("CUR-006", "frostbud", True)
    sh.swap_body_basecolor("CUR-006_body", TEX / "T_Curlet_CUR-006-R2_BaseColor.png", roughness=0.50, coat=0.14)
    old = [o.name for o in bpy.data.objects if o.name.startswith("CUR-006_crown") or o.name.startswith("CUR-006_crys")]
    sh.remove_objs(old)
    mat_cr = sh.make_gemstone_mat("Mat_CUR-006-R2_Ice", transmission=0.22)
    c_sp = [Vector((0, 0, 0)), Vector((0, 0.004, 0.070)), Vector((0, 0.010, 0.160)), Vector((0, 0.014, 0.242))]
    sh.build_kite_faceted_gem("CUR-006-R2_ice_c", c_sp, [0.080, 0.168, 0.198, 0.030], [0.060, 0.098, 0.106, 0.020], (0, 0, 0), (0, 0.008, 0.492), mat_cr, col, "#CBE6F8", "#9EC2EC", "#D8C9F6")
    s_sp = [Vector((0, 0, 0)), Vector((0.012, 0.004, 0.060)), Vector((0.028, 0.010, 0.132)), Vector((0.042, 0.014, 0.198))]
    sh.build_kite_faceted_gem("CUR-006-R2_ice_l", [Vector((-p.x, p.y, p.z)) for p in s_sp], [0.068, 0.138, 0.162, 0.026], [0.050, 0.080, 0.086, 0.018], (4, -44, 0), (-0.026, 0.016, 0.490), mat_cr, col, "#C2E2F8", "#A5C6EE", "#DFD2F8")
    sh.build_kite_faceted_gem("CUR-006-R2_ice_r", s_sp, [0.068, 0.138, 0.162, 0.026], [0.050, 0.080, 0.086, 0.018], (4,  44, 0), ( 0.026, 0.016, 0.490), mat_cr, col, "#C2E2F8", "#A5C6EE", "#DFD2F8")
    return sh.verify_and_save(out_dir, "CUR-006-r2-source", locked, before, "c706ba4 (CUR-006-source.blend)")


def build_cur007():
    # PRESERVE sleepy closed U-eyes!
    src, out_dir, locked, before, col = cur_base("CUR-007", "sporelet", False)
    sh.swap_body_basecolor("CUR-007_body", TEX / "T_Curlet_CUR-007-R2_BaseColor.png", roughness=0.58)
    old = [o.name for o in bpy.data.objects if o.name.startswith("CUR-007_crown") or o.name.startswith("CUR-007_cap") or o.name.startswith("CUR-007_spot") or o.name.startswith("CUR-007_tail")]
    sh.remove_objs(old)
    mat_cap = sh.make_vcol_mat("Mat_CUR-007-R2_Cap", roughness=0.50, coat=0.10)
    mat_stem = sh.make_vcol_mat("Mat_CUR-007-R2_Stem", roughness=0.56, coat=0.06)
    mat_spot = sh.make_vcol_mat("Mat_CUR-007-R2_Spot", roughness=0.48, coat=0.10)
    sh.build_curved_tube("CUR-007-R2_stem", [Vector((0, 0.01, 0.49)), Vector((0, 0.01, 0.56)), Vector((0, 0.01, 0.625))], [0.088, 0.078, 0.082], 18, mat_stem, col, "#E8D4BE", "#FFF1DC")
    sh.build_soft_puff("CUR-007-R2_cap", (0.0, 0.010, 0.655), (0.245, 0.230, 0.132), mat_cap, col, "#B87A70", "#D69E92")
    for i, (sx, sy, sz, sr) in enumerate(((0.0, -0.02, 0.778, 0.050), (-0.138, -0.08, 0.715, 0.044), (0.138, -0.07, 0.712, 0.044), (-0.112, 0.10, 0.714, 0.040), (0.116, 0.095, 0.712, 0.040))):
        sh.build_soft_puff(f"CUR-007-R2_spot_{i}", (sx, sy, sz), (sr, sr, sr * 0.52), mat_spot, col, "#F4E5D0", "#FFF6EA")
    # Mini mushroom tail bud
    sh.build_soft_puff("CUR-007-R2_tail_stem", (0.0, 0.275, 0.175), (0.036, 0.048, 0.036), mat_stem, col, "#E8D4BE", "#FFF1DC")
    sh.build_soft_puff("CUR-007-R2_tail_cap", (0.0, 0.318, 0.195), (0.068, 0.046, 0.068), mat_cap, col, "#B87A70", "#D69E92")
    return sh.verify_and_save(out_dir, "CUR-007-r2-source", locked, before, "c706ba4 (CUR-007-source.blend)")


def build_cur008():
    src, out_dir, locked, before, col = cur_base("CUR-008", "amberhorn", True)
    sh.swap_body_basecolor("CUR-008_body", TEX / "T_Curlet_CUR-008-R2_BaseColor.png", roughness=0.54)
    old = [o.name for o in bpy.data.objects if o.name.startswith("CUR-008_horn") or o.name.startswith("CUR-008_crown")]
    sh.remove_objs(old)
    mat_am = sh.make_vcol_mat("Mat_CUR-008-R2_Amber", roughness=0.14, coat=0.82, transmission=0.22, emission=0.03)
    mat_lf = sh.make_vcol_mat("Mat_CUR-008-R2_Leaf", roughness=0.46, coat=0.12)
    for side, sx in (("l", -1), ("r", 1)):
        pts = [Vector((0, 0, 0)), Vector((sx * 0.042, 0.008, 0.068)), Vector((sx * 0.062, 0.018, 0.142)), Vector((sx * 0.030, 0.014, 0.205))]
        sh.build_curved_tube(f"CUR-008-R2_horn_{side}", pts, [0.056, 0.050, 0.038, 0.022], 14, mat_am, col, "#C87E40", "#F8CE70", loc=(sx * 0.125, -0.025, 0.455), mid_hex="#E9B04E")
    sh.build_plump_leaf("CUR-008-R2_sprout_c", 0.175, 0.085, 0.036, -0.016, 1.0, (0, 0, 0), (0, 0.005, 0.495), mat_lf, col, "#CB854A", "#F2B66A")
    sh.build_plump_leaf("CUR-008-R2_sprout_l", 0.115, 0.065, 0.028, -0.012, 1.0, (0, -44, 0), (-0.014, 0.005, 0.505), mat_lf, col, "#CB854A", "#F2B66A")
    sh.build_plump_leaf("CUR-008-R2_sprout_r", 0.115, 0.065, 0.028, -0.012, 1.0, (0,  44, 0), ( 0.014, 0.005, 0.505), mat_lf, col, "#CB854A", "#F2B66A")
    return sh.verify_and_save(out_dir, "CUR-008-r2-source", locked, before, "c706ba4 (CUR-008-source.blend)")


def build_cur009():
    src, out_dir, locked, before, col = cur_base("CUR-009", "moonpetal", True)
    sh.swap_body_basecolor("CUR-009_body", TEX / "T_Curlet_CUR-009-R2_BaseColor.png", roughness=0.52, coat=0.10)
    sh.remove_objs(["CUR-009_crown_moon", "CUR-009_side_l", "CUR-009_side_r"])
    mat_m = sh.make_vcol_mat("Mat_CUR-009-R2_Moon", roughness=0.34, coat=0.30, emission=0.04)
    mat_e = sh.make_vcol_mat("Mat_CUR-009-R2_PetalEar", roughness=0.46, coat=0.14)
    # Thick sculptural golden crescent moon
    pts, rads = [], []
    for i in range(13):
        t = i / 12.0
        a = math.radians(-118 + t * 236)
        pts.append(Vector((math.sin(a) * 0.115, 0.0, 0.625 - math.cos(a) * 0.115)))
        rads.append(0.016 + 0.036 * math.sin(t * math.pi) ** 0.78)
    sh.build_curved_tube("CUR-009-R2_moon", pts, rads, 14, mat_m, col, "#EBD69C", "#FFF6DC", rot_deg=(0, -18, 0))
    # Plush drooping lavender->rose petal ears
    sh.build_plump_leaf("CUR-009-R2_ear_l", 0.235, 0.128, 0.052, -0.025, 1.0, (8, -112, -12), (-0.215, 0.008, 0.432), mat_e, col, "#E4B2DC", "#C8B8EA")
    sh.build_plump_leaf("CUR-009-R2_ear_r", 0.235, 0.128, 0.052, -0.025, 1.0, (8,  112,  12), ( 0.215, 0.008, 0.432), mat_e, col, "#E4B2DC", "#C8B8EA")
    return sh.verify_and_save(out_dir, "CUR-009-r2-source", locked, before, "c706ba4 (CUR-009-source.blend)")


def main():
    res = [build_cur001(), build_cur004(), build_cur005(), build_cur006(), build_cur007(), build_cur008(), build_cur009()]
    print("@@JSON@@" + json.dumps(res))


if __name__ == "__main__":
    main()
