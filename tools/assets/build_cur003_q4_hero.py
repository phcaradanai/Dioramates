"""Dioramates -- CUR-003 Berrybud Q4 (Blender 5.3.0).

Directly opens approved CUR-001-original-curlet-q4/CUR-001-q4-source.blend:
  - SHA-256 LOCKS 11/11 inherited geometry/UV/transform objects & sockets:
      body, eye_l, eye_r, mouth, foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-003 Berrybud palette (#E9AFC0/#F9DDD8/#BD7898)
    with rosy cheeks and 5 plump teardrop berry-seed flank markings
  - Recolors Feet material to soft muted rose (#D890A8) with zero vertex edits
  - Replaces CUR-001 sprout/tail with:
      * Three plump, rounded raspberry-rose berries (#BD7898 -> #D993B0)
      * Two sculpted sage-green pointed-oval cushion leaves (#86B69A -> #A5D1B6)
      * Rounded pink-berry rear tail puff peeking at lower-rear silhouette
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402
import _r2_shared as sh  # noqa: E402

CUR001_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-001-original-curlet-q4" / "CUR-001-q4-source.blend"
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur003-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-003-berrybud-q4"

LOCKED_INHERITED = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
    "CUR-010-Q2_mouth",
    "CUR-010-Q2_foot_l",
    "CUR-010-Q2_foot_r",
    "socket_head_top",
    "socket_crown_l",
    "socket_crown_r",
    "socket_face_center",
    "socket_tail_root",
]
REMOVE_CUR001 = [
    "CUR-001-Q4_sprout_curl",
    "CUR-001-Q4_bud_1",
    "CUR-001-Q4_bud_2",
    "CUR-001-Q4_sprout_leaf",
    "CUR-001-Q4_tail_puff",
]


def swap_materials():
    mat_b = bpy.data.materials["Mat_CUR-010-Q2_Body"]
    nt = mat_b.node_tree
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "BaseColor" in n.image.name or "BaseColor" in n.image.filepath:
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-003-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-003-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = a02.hex_to_linear_rgba("#D890A8")


def build_berry_crown_and_tail(col):
    # Satin-glossy berry material (#BD7898 -> #DB96B2)
    mat_berry = sh.make_vcol_mat("Mat_CUR-003-Q4_Berry", roughness=0.28, coat=0.36)
    bbsdf = next(n for n in mat_berry.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Subsurface Weight" in bbsdf.inputs:
        bbsdf.inputs["Subsurface Weight"].default_value = 0.08
        bbsdf.inputs["Subsurface Scale"].default_value = 0.015

    # Matte-satin sage leaf material (#86B69A -> #A7D2B7)
    mat_leaf = sh.make_vcol_mat("Mat_CUR-003-Q4_Leaf", roughness=0.46, coat=0.14)
    lbsdf = next(n for n in mat_leaf.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Subsurface Weight" in lbsdf.inputs:
        lbsdf.inputs["Subsurface Weight"].default_value = 0.06
        lbsdf.inputs["Subsurface Scale"].default_value = 0.012

    # Tiny nestled stem base
    sh.build_soft_puff(
        "CUR-003-Q4_stem_base", (0.0, 0.008, 0.486), (0.036, 0.036, 0.026),
        mat_leaf, col, "#6F9E83", "#86B69A", segs=18, rings=10,
    )

    # Three plump, rounded berries clustered atop head
    sh.build_soft_puff(
        "CUR-003-Q4_berry_top", (0.0, -0.014, 0.576), (0.074, 0.074, 0.070),
        mat_berry, col, "#A45B7D", "#D48DA9", mid_hex="#BD7898", rot_deg=(-8.0, 0.0, 0.0), segs=26, rings=16,
    )
    sh.build_soft_puff(
        "CUR-003-Q4_berry_l", (-0.062, -0.020, 0.518), (0.066, 0.066, 0.062),
        mat_berry, col, "#A45B7D", "#D089A5", mid_hex="#BD7898", rot_deg=(4.0, -14.0, 0.0), segs=24, rings=14,
    )
    sh.build_soft_puff(
        "CUR-003-Q4_berry_r", (0.062, -0.026, 0.516), (0.064, 0.064, 0.060),
        mat_berry, col, "#A45B7D", "#D089A5", mid_hex="#BD7898", rot_deg=(-4.0, 14.0, 0.0), segs=24, rings=14,
    )

    # Two sculpted sage-green pointed-oval leaves rising in a V behind the berries
    sh.build_plump_leaf(
        "CUR-003-Q4_leaf_l", 0.285, 0.148, 0.052, 0.032, 0.30,
        (26.0, -34.0, 14.0), (-0.018, 0.044, 0.506),
        mat_leaf, col, "#6B9B7E", "#9BC9AC", mid_hex="#86B69A", subsurf=1,
    )
    sh.build_plump_leaf(
        "CUR-003-Q4_leaf_r", 0.280, 0.146, 0.050, 0.030, 0.30,
        (24.0, 34.0, -14.0), (0.018, 0.044, 0.504),
        mat_leaf, col, "#6B9B7E", "#9BC9AC", mid_hex="#86B69A", subsurf=1,
    )

    # Rounded pink-berry rear tail puff peeking cleanly at lower-rear silhouette
    mat_t = sh.make_vcol_mat("Mat_CUR-003-Q4_Tail", roughness=0.52, coat=0.14, sheen=0.18)
    sh.build_soft_puff(
        "CUR-003-Q4_tail_puff", (0.0, 0.332, 0.168), (0.098, 0.102, 0.098),
        mat_t, col, "#CC7E9A", "#E8A7BD", rot_deg=(12.0, 0.0, 0.0), segs=28, rings=18,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CUR001_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_CUR001)
    swap_materials()
    build_berry_crown_and_tail(col)

    rep = sh.verify_and_save(
        OUT_DIR, "CUR-003-q4-source", LOCKED_INHERITED, before,
        "e5fa897 (CUR-001-original-curlet-q4/CUR-001-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
