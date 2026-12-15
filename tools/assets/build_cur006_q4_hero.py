"""Dioramates -- CUR-006 Frostbud Q4 (Blender 5.3.0).

Directly opens approved CUR-001-original-curlet-q4/CUR-001-q4-source.blend:
  - SHA-256 LOCKS 11/11 inherited geometry/UV/transform objects & sockets:
      body, eye_l, eye_r, mouth, foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-006 Frostbud palette (#CCE7EF/#F8FFFF/#E89BAE)
    with rosy cheeks and 6-pointed frost-white snowflake flank markings
  - Recolors Feet material to cool periwinkle-lavender (#BEB6EA) with zero vertex edits
  - Replaces CUR-001 sprout/tail with:
      * Three volumetric faceted ice crystals reusing Aurorabloom Q4's kite-diamond
        gemstone builder (build_kite_faceted_gem) & crystal shader adapted to Frostbud (#9AC4EC -> #F4FBFF)
      * Rounded lavender rear tail puff (#BEB6EA -> #E6DCFA, mid #E1D5F5)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402
import _r2_shared as sh  # noqa: E402
import build_cur010_q4_hero as c10  # noqa: E402

CUR001_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-001-original-curlet-q4" / "CUR-001-q4-source.blend"
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur006-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-006-frostbud-q4"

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
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-006-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-006-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = a02.hex_to_linear_rgba("#BEB6EA")


def make_icy_crystal_mat():
    mat = c10.make_q4_gemstone_mat("Mat_CUR-006-Q4_Crystal")
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.05
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.46
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.16
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.20
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.95
    if "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = 420.0
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.035
    return mat


def build_ice_crown_and_tail(col):
    mat_ice = make_icy_crystal_mat()

    # Main central-top broad faceted ice crystal (reusing Aurorabloom Q4 kite-faceted gemstone builder)
    c10.build_kite_faceted_gem(
        "CUR-006-Q4_crystal_main",
        [
            Vector((0.0, 0.0, 0.0)),
            Vector((0.0, 0.0, 0.072)),
            Vector((0.0, 0.0, 0.185)),
            Vector((0.0, 0.0, 0.262)),
        ],
        [0.140, 0.178, 0.156, 0.068],
        [0.106, 0.138, 0.118, 0.052],
        (-6.0, 4.0, -8.0),
        (0.002, 0.004, 0.456),
        mat_ice,
        col,
        "#ABA4EA",
        "#9EC8EE",
        "#EAF7FF",
        mid_t=0.44,
    )

    # Left broad faceted ice crystal leaning outward-left
    c10.build_kite_faceted_gem(
        "CUR-006-Q4_crystal_l",
        [
            Vector((0.0, 0.0, 0.0)),
            Vector((0.0, 0.0, 0.056)),
            Vector((0.0, 0.0, 0.142)),
            Vector((0.0, 0.0, 0.202)),
        ],
        [0.112, 0.144, 0.124, 0.054],
        [0.086, 0.112, 0.094, 0.042],
        (-4.0, -26.0, 10.0),
        (-0.056, 0.008, 0.448),
        mat_ice,
        col,
        "#ACA5EC",
        "#A2CCEF",
        "#EDF8FF",
        mid_t=0.44,
    )

    # Right-front faceted shoulder crystal framing the trio
    c10.build_kite_faceted_gem(
        "CUR-006-Q4_crystal_r",
        [
            Vector((0.0, 0.0, 0.0)),
            Vector((0.0, 0.0, 0.048)),
            Vector((0.0, 0.0, 0.124)),
            Vector((0.0, 0.0, 0.176)),
        ],
        [0.100, 0.130, 0.110, 0.048],
        [0.078, 0.100, 0.084, 0.038],
        (12.0, 29.0, -14.0),
        (0.060, -0.022, 0.444),
        mat_ice,
        col,
        "#B0A8EE",
        "#A6CEEF",
        "#EFF9FF",
        mid_t=0.45,
    )

    # Rounded lavender rear tail puff (#A69EE2 -> #E0D6FA, mid #C6BBEF)
    mat_t = sh.make_vcol_mat("Mat_CUR-006-Q4_Tail", roughness=0.52, coat=0.14, sheen=0.18)
    sh.build_soft_puff(
        "CUR-006-Q4_tail_puff",
        (0.0, 0.324, 0.232),
        (0.092, 0.098, 0.102),
        mat_t,
        col,
        "#A69EE2",
        "#E0D6FA",
        mid_hex="#C6BBEF",
        rot_deg=(14.0, 0.0, 0.0),
        segs=28,
        rings=18,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CUR001_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_CUR001)
    swap_materials()
    build_ice_crown_and_tail(col)

    rep = sh.verify_and_save(
        OUT_DIR,
        "CUR-006-q4-source",
        LOCKED_INHERITED,
        before,
        "e5fa897 (CUR-001-original-curlet-q4/CUR-001-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
