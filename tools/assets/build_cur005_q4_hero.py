"""Dioramates -- CUR-005 Bloomie Q4 (Blender 5.3.0).

Directly opens approved CUR-001-original-curlet-q4/CUR-001-q4-source.blend:
  - SHA-256 LOCKS 10/10 inherited geometry/UV/transform objects & sockets:
      body, eye_l, eye_r, foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-005 Bloomie palette (#F8DFAC/#FFF4DE/#E68EA0)
  - Recolors Feet material to warm butter-ochre (#EBC888) with zero vertex edits
  - Replaces CUR-001 sprout/tail/U-smile with:
      * Nestled sage-green calyx base (#8FB284 -> #A6C59A)
      * Five thick, rounded pink flower petals (#ECA7BE) with natural outward drape
      * Rounded golden-yellow flower center cushion (#E6B658 -> #FCE29A)
      * Two sculpted pink side-petal appendages on the upper-mid flanks
      * Cheerful open-mouth smile (dark plum hollow + warm coral inner tongue)
"""
from __future__ import annotations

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

CUR001_BLEND = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-001-original-curlet-q4" / "CUR-001-q4-source.blend"
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur005-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-005-bloomie-q4"

LOCKED_INHERITED = [
    "CUR-010-Q2_body",
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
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
    "CUR-010-Q2_mouth",
]


def swap_materials():
    mat_b = bpy.data.materials["Mat_CUR-010-Q2_Body"]
    nt = mat_b.node_tree
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "BaseColor" in n.image.name or "BaseColor" in n.image.filepath:
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-005-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-005-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = a02.hex_to_linear_rgba("#EBC888")


def build_flower_petal(
    name: str,
    length: float,
    width: float,
    thick: float,
    arch_drop: float,
    rot_deg,
    loc,
    mat,
    col,
):
    """10-station closed volumetric rounded flower petal radiating along +Y with gentle Z drape."""
    bm = bmesh.new()
    n_len, n_ring = 10, 14
    rings = []
    for i in range(1, n_len):
        t = i / n_len
        w_env = (math.sin(t * math.pi) ** 0.50) * (0.82 + 0.34 * math.sin((t - 0.14) * math.pi))
        th_env = math.sin(t * math.pi) ** 0.48
        hw = max(0.008, width * 0.5 * w_env)
        ht = max(0.006, thick * 0.5 * th_env)
        y_pos = t * length
        z_arch = -arch_drop * (t ** 1.55)
        ring = []
        for j in range(n_ring):
            a = (j / n_ring) * 2.0 * math.pi
            px = math.cos(a) * hw
            pz = math.sin(a) * ht
            cup = 0.008 * (1.0 - math.cos(a) ** 2) * (1.0 if math.sin(a) > 0 else 0.25) * math.sin(t * math.pi)
            ring.append(bm.verts.new(Vector((px, y_pos, pz + z_arch + cup))))
        rings.append(ring)

    bot = bm.verts.new(Vector((0.0, 0.0, 0.0)))
    top = bm.verts.new(Vector((0.0, length * 1.02, -arch_drop * 1.02)))
    for j in range(n_ring):
        jn = (j + 1) % n_ring
        bm.faces.new((bot, rings[0][jn], rings[0][j]))
        bm.faces.new((rings[-1][j], rings[-1][jn], top))
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            bm.faces.new((a[j], a[jn], b[jn], b[j]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("Sub", "SUBSURF")
    mod.levels = 1
    mod.render_levels = 1
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)

    sh.paint_gradient(ob, "#D98CA6", "#F8C8D8", "Y", hex_mid="#ECA7BE")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_flower_crown_and_side_petals(col):
    # Calyx base (#8FB284 -> #A6C59A)
    mat_cal = sh.make_vcol_mat("Mat_CUR-005-Q4_Calyx", roughness=0.48, coat=0.12)
    sh.build_soft_puff(
        "CUR-005-Q4_calyx_base", (0.0, 0.002, 0.486), (0.068, 0.068, 0.036),
        mat_cal, col, "#8FB284", "#A6C59A", segs=20, rings=12,
    )

    # Pink flower petal material (#ECA7BE)
    mat_pet = sh.make_vcol_mat("Mat_CUR-005-Q4_Petal", roughness=0.42, coat=0.16)
    pbsdf = next(n for n in mat_pet.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Subsurface Weight" in pbsdf.inputs:
        pbsdf.inputs["Subsurface Weight"].default_value = 0.09
        pbsdf.inputs["Subsurface Scale"].default_value = 0.015

    # Five thick, rounded pink petals radiating evenly every 72 deg, tilted forward (-42 deg)
    flower_loc = Vector((0.0, -0.012, 0.566))
    tilt_eul = Euler((math.radians(-42.0), 0.0, 0.0), "XYZ")
    for idx in range(5):
        ang_deg = idx * 72.0  # idx=0 points up (+Y in local plane -> up-back in tilted frame)
        local_rot = Euler((0.0, 0.0, math.radians(ang_deg)), "XYZ")
        comb_eul = (tilt_eul.to_matrix() @ local_rot.to_matrix()).to_euler("XYZ")
        rot_deg = tuple(math.degrees(a) for a in comb_eul)
        radial_offset = tilt_eul.to_matrix() @ (local_rot.to_matrix() @ Vector((0.0, 0.032, 0.0)))
        build_flower_petal(
            f"CUR-005-Q4_petal_{idx}", 0.245, 0.195, 0.072, 0.024,
            rot_deg, flower_loc + radial_offset, mat_pet, col,
        )

    # Rounded golden-yellow center cushion facing forward with the blossom
    mat_ctr = sh.make_vcol_mat("Mat_CUR-005-Q4_Center", roughness=0.44, coat=0.18)
    sh.build_soft_puff(
        "CUR-005-Q4_flower_center", (0.0, -0.034, 0.584), (0.088, 0.088, 0.056),
        mat_ctr, col, "#E6B658", "#FCE29A", mid_hex="#F8DFAC", rot_deg=(-42.0, 0.0, 0.0), segs=26, rings=16,
    )

    # Two sculpted pink side-petal appendages seated snugly into upper-mid flanks
    sh.build_plump_leaf(
        "CUR-005-Q4_side_petal_l", 0.200, 0.124, 0.054, 0.024, 0.30,
        (6.0, -52.0, 10.0), (-0.268, -0.008, 0.340),
        mat_pet, col, "#DC90AA", "#F6C2D4", mid_hex="#ECA7BE", subsurf=1,
    )
    sh.build_plump_leaf(
        "CUR-005-Q4_side_petal_r", 0.200, 0.124, 0.054, 0.024, 0.30,
        (6.0, 52.0, -10.0), (0.268, -0.008, 0.340),
        mat_pet, col, "#DC90AA", "#F6C2D4", mid_hex="#ECA7BE", subsurf=1,
    )


def build_cheerful_open_mouth(col):
    mat_m = sh.make_vcol_mat("Mat_CUR-005-Q4_Mouth", roughness=0.30, coat=0.25)
    mat_tg = sh.make_vcol_mat("Mat_CUR-005-Q4_Tongue", roughness=0.36, coat=0.20)
    sh.build_soft_puff(
        "CUR-005-Q4_mouth_outer", (0.0, -0.288, 0.202), (0.036, 0.012, 0.024),
        mat_m, col, "#4E2B3E", "#643B4E", segs=22, rings=12,
    )
    sh.build_soft_puff(
        "CUR-005-Q4_mouth_tongue", (0.0, -0.296, 0.193), (0.026, 0.009, 0.014),
        mat_tg, col, "#DE7A84", "#F2A2AA", segs=18, rings=10,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CUR001_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_CUR001)
    swap_materials()
    build_flower_crown_and_side_petals(col)
    build_cheerful_open_mouth(col)

    rep = sh.verify_and_save(
        OUT_DIR, "CUR-005-q4-source", LOCKED_INHERITED, before,
        "e5fa897 (CUR-001-original-curlet-q4/CUR-001-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
