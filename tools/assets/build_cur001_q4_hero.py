"""Dioramates -- CUR-001 Original Curlet Q4 (Blender 5.3.0).

Directly opens CUR-010-aurorabloom-q4/CUR-010-q4-source.blend as the inherited foundation:
  - SHA-256 LOCKS 11/11 inherited geometry/UV/transform components & sockets:
      body, eye_l, eye_r, mouth, foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-001 apricot-peach matte-satin vinyl + blush
  - Recolors Feet material to warm peach (#E9AD90) without touching a single vertex
  - Removes Aurorabloom crystals & calyx; sculpts bespoke CUR-001 anatomy:
      * Curled fiddlehead sprout stem (20-station parallel-transport tube + hemispherical dome tip)
      * 2 glossy golden-cream dewdrop buds nestled inside the curl
      * Sweeping arched side leaf (10x14 Catmull-Clark cushion with concave midrib cup)
      * Plump cream-vanilla puff tail seated cleanly at rear silhouette
"""
from __future__ import annotations

import hashlib
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import _a02_common as a02  # noqa: E402
import _r2_shared as sh  # noqa: E402

Q4_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-010-aurorabloom-q4" / "CUR-010-q4-source.blend"
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur001-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-001-original-curlet-q4"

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
REMOVE_AURORA = [
    "CUR-010-Q4_lotus_c",
    "CUR-010-Q4_lotus_l",
    "CUR-010-Q4_lotus_r",
    "CUR-010-Q4_brow_l",
    "CUR-010-Q4_brow_r",
    "CUR-010-Q4_tail_crystal",
    "CUR-010-Q2_calyx",
]


def swap_body_and_feet_materials():
    mat_b = bpy.data.materials["Mat_CUR-010-Q2_Body"]
    nt = mat_b.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.60
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.08
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.14
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.06
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.015
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "BaseColor" in n.image.name or "BaseColor" in n.image.filepath:
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-001-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-001-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    # Recolor inherited feet material to warm peach (#E9AD90) without touching vertices!
    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    col_lin = a02.hex_to_linear_rgba("#E9AD90")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = col_lin
    fbsdf.inputs["Roughness"].default_value = 0.56
    if "Coat Weight" in fbsdf.inputs:
        fbsdf.inputs["Coat Weight"].default_value = 0.06


def build_fiddlehead_sprout(col):
    mat_stem = sh.make_vcol_mat("Mat_CUR-001-Q4_Sprout", roughness=0.44, coat=0.16)
    fbsdf = next(n for n in mat_stem.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Subsurface Weight" in fbsdf.inputs:
        fbsdf.inputs["Subsurface Weight"].default_value = 0.08
        fbsdf.inputs["Subsurface Scale"].default_value = 0.014

    # 20-station spine rising cleanly from head top and curling forward-right (-Y, +X)
    # into a graceful coiled fiddlehead hook with rounded dome tip
    pts = []
    rads = []
    # Lower rising neck (stations 0..6)
    neck = [
        (0.000,  0.005, 0.478, 0.056),
        (0.004,  0.000, 0.515, 0.042),
        (0.012, -0.008, 0.565, 0.036),
        (0.024, -0.022, 0.625, 0.035),
        (0.036, -0.042, 0.678, 0.035),
        (0.046, -0.070, 0.714, 0.036),
    ]
    for x, y, z, r in neck:
        pts.append(Vector((x, y, z)))
        rads.append(r)

    # Coiled spiral hook (14 stations sweeping over top & curling inward)
    # Center of coil around (0.048, -0.105, 0.680), oriented in the -52 deg 3/4 silhouette plane!
    dir_x, dir_y = 0.32, -0.95  # mostly forward (-Y) & slightly +X so curl reads boldly in -52° view
    c_pt = Vector((0.046 + dir_x * 0.048, -0.070 + dir_y * 0.048, 0.672))
    for i in range(1, 15):
        t = i / 14.0
        ang = math.radians(115.0 - t * 285.0)
        rad_coil = 0.056 * (1.0 - 0.46 * t)
        p = c_pt + Vector((dir_x * math.cos(ang) * rad_coil, dir_y * math.cos(ang) * rad_coil, math.sin(ang) * rad_coil))
        pts.append(p)
        rads.append(0.036 * (1.0 - 0.34 * t))

    sh.build_curved_tube(
        "CUR-001-Q4_sprout_curl", pts, rads, 16, mat_stem, col,
        "#76A678", "#ABD4A2", mid_hex="#91B98A", subsurf=1, caps=True,
    )

    # Two golden-cream dewdrop buds nestled cleanly inside the concave curl (overlapping stem slightly -> 0 floating!)
    mat_bud = sh.make_vcol_mat("Mat_CUR-001-Q4_Bud", roughness=0.26, coat=0.42)
    b1_pos = c_pt + Vector((dir_x * -0.012, dir_y * -0.012, -0.008))
    b2_pos = c_pt + Vector((dir_x * 0.020, dir_y * 0.020, 0.012))
    sh.build_soft_puff("CUR-001-Q4_bud_1", b1_pos, (0.032, 0.030, 0.038), mat_bud, col, "#E4B254", "#FFEFB0", rot_deg=(18, -12, 0))
    sh.build_soft_puff("CUR-001-Q4_bud_2", b2_pos, (0.026, 0.024, 0.032), mat_bud, col, "#E4B254", "#FFEFB0", rot_deg=(-14, 18, 0))

    # Sweeping arched side leaf emerging from lower stem toward back-left (-X, +Y)
    sh.build_plump_leaf(
        "CUR-001-Q4_sprout_leaf",
        length=0.242, width=0.092, thick=0.038, arch=-0.032, pointed=1.0,
        rot_deg=(-18.0, -56.0, -24.0), loc=(-0.004, 0.012, 0.515),
        mat=mat_stem, col=col, bot_hex="#76A678", top_hex="#A8D29F", subsurf=2,
    )


def build_cream_tail(col):
    mat_tail = sh.make_vcol_mat("Mat_CUR-001-Q4_Tail", roughness=0.68, coat=0.04, sheen=0.30)
    sh.build_soft_puff(
        "CUR-001-Q4_tail_puff",
        (0.0, 0.312, 0.258), (0.092, 0.096, 0.108),
        mat_tail, col, "#EBD8BA", "#FFF8EA", rot_deg=(14.0, 0.0, 0.0), segs=28, rings=18,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(Q4_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_AURORA)
    swap_body_and_feet_materials()
    build_fiddlehead_sprout(col)
    build_cream_tail(col)

    rep = sh.verify_and_save(
        OUT_DIR, "CUR-001-q4-source", LOCKED_INHERITED, before,
        "704d9dc (CUR-010-aurorabloom-q4/CUR-010-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
