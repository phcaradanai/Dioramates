"""Dioramates -- CUR-002 Beanlet Q4 (Blender 5.3.0).

Directly opens approved CUR-001-original-curlet-q4/CUR-001-q4-source.blend:
  - SHA-256 LOCKS 10/10 inherited geometry/UV/transform objects & sockets:
      body, eye_l, eye_r, foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-002 Beanlet palette (#C7DDA8/#F6E7B0/#AFC78F) + blush + freckles
  - Recolors Feet material to soft sage-olive (#AFC78F) with zero vertex edits
  - Replaces CUR-001 sprout/tail/U-smile with:
      * Plump flared green stem + 2 thick, rounded, outward-curving cotyledon bean leaves
      * Small plump sage-green rear tail puff
      * Tiny open 'o' mouth (dark plum outer hollow + warm coral inner tongue cushion)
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
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur002-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-002-beanlet-q4"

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
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-002-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-002-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = a02.hex_to_linear_rgba("#AFC78F")


def build_curved_bean_leaf(name: str, length: float, width: float, thick: float, arch_drop: float, rot_deg, loc, mat, col):
    """10-station curved-spine thick pillowy cotyledon bean leaf with broad rounded tip."""
    bm = bmesh.new()
    n_len, n_ring = 10, 14
    rings = []
    for i in range(1, n_len):
        t = i / n_len
        # Broad rounded cotyledon silhouette (fuller toward upper-mid & rounded tip!)
        w_env = (math.sin(t * math.pi) ** 0.56) * (0.86 + 0.24 * math.sin((t - 0.12) * math.pi))
        th_env = math.sin(t * math.pi) ** 0.52
        hw = max(0.006, width * 0.5 * w_env)
        ht = max(0.005, thick * 0.5 * th_env)
        # Outward-curving arch along Y/Z
        y_arch = arch_drop * (t ** 1.45)
        z_pos = t * length
        ring = []
        for j in range(n_ring):
            a = (j / n_ring) * 2.0 * math.pi
            px = math.cos(a) * hw
            py = math.sin(a) * ht
            cup = 0.011 * (1.0 - math.cos(a) ** 2) * (1.0 if math.sin(a) < 0 else 0.30) * math.sin(t * math.pi)
            ring.append(bm.verts.new(Vector((px, py + y_arch + cup, z_pos))))
        rings.append(ring)

    bot = bm.verts.new(Vector((0.0, 0.0, 0.0)))
    top = bm.verts.new(Vector((0.0, arch_drop * 1.02, length * 1.02)))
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
    mod.levels = 2
    mod.render_levels = 2
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)

    sh.paint_gradient(ob, "#7BA870", "#A6D296", "Z", hex_mid="#8BB87E")
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_bean_sprout(col):
    mat_sp = sh.make_vcol_mat("Mat_CUR-002-Q4_Sprout", roughness=0.44, coat=0.16)
    fbsdf = next(n for n in mat_sp.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Subsurface Weight" in fbsdf.inputs:
        fbsdf.inputs["Subsurface Weight"].default_value = 0.08
        fbsdf.inputs["Subsurface Scale"].default_value = 0.014

    # Plump flared stem rising cleanly from crown
    stem_pts = [Vector((0.0, 0.005, 0.478)), Vector((0.0, 0.005, 0.520)), Vector((0.0, 0.004, 0.568)), Vector((0.0, 0.004, 0.602))]
    sh.build_curved_tube("CUR-002-Q4_stem", stem_pts, [0.052, 0.036, 0.032, 0.036], 14, mat_sp, col, "#74A06A", "#92BE84", subsurf=1)

    # Two thick, rounded, outward-curving cotyledon bean leaves
    build_curved_bean_leaf("CUR-002-Q4_leaf_l", 0.275, 0.175, 0.072, -0.076, (10.0, -76.0, -14.0), (-0.012, 0.004, 0.580), mat_sp, col)
    build_curved_bean_leaf("CUR-002-Q4_leaf_r", 0.270, 0.172, 0.070, -0.074, (10.0,  76.0,  14.0), ( 0.012, 0.004, 0.580), mat_sp, col)


def build_open_mouth_and_tail(col):
    # Tiny open 'o' mouth with dark plum interior + warm coral tongue cushion
    mat_m = sh.make_vcol_mat("Mat_CUR-002-Q4_Mouth", roughness=0.30, coat=0.25)
    mat_tg = sh.make_vcol_mat("Mat_CUR-002-Q4_Tongue", roughness=0.36, coat=0.20)
    sh.build_soft_puff("CUR-002-Q4_mouth_outer", (0.0, -0.290, 0.200), (0.015, 0.011, 0.020), mat_m, col, "#4E2B3E", "#643B4E", segs=20, rings=12)
    sh.build_soft_puff("CUR-002-Q4_mouth_tongue", (0.0, -0.296, 0.193), (0.010, 0.007, 0.010), mat_tg, col, "#D87C7E", "#EEA09E", segs=16, rings=10)

    # Small plump sage-green rear tail puff peeking cleanly at rear silhouette
    mat_t = sh.make_vcol_mat("Mat_CUR-002-Q4_Tail", roughness=0.62, coat=0.05, sheen=0.22)
    sh.build_soft_puff("CUR-002-Q4_tail_puff", (0.0, 0.310, 0.256), (0.088, 0.092, 0.102), mat_t, col, "#AFC78F", "#CEE3B0", rot_deg=(14.0, 0.0, 0.0), segs=28, rings=18)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CUR001_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_CUR001)
    swap_materials()
    build_bean_sprout(col)
    build_open_mouth_and_tail(col)

    rep = sh.verify_and_save(
        OUT_DIR, "CUR-002-q4-source", LOCKED_INHERITED, before,
        "e5fa897 (CUR-001-original-curlet-q4/CUR-001-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
