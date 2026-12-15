"""Dioramates -- CUR-004 Cloverkin Q4 (Blender 5.3.0).

Directly opens approved CUR-001-original-curlet-q4/CUR-001-q4-source.blend:
  - SHA-256 LOCKS 11/11 inherited geometry/UV/transform objects & sockets:
      body, eye_l, eye_r, mouth, foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-004 Cloverkin palette (#C4E2CE/#F5E3AD/#E8A9A7)
    with rosy cheeks and a four-leaf clover flank marking (#7CB899)
  - Recolors Feet material to warm butter-cream (#F5E3AD) with zero vertex edits
  - Replaces CUR-001 sprout/tail with:
      * Short organic curved stem + four-leaf clover crown with thick, rounded heart-shaped leaves
      * Two sculpted side leaf appendages on the upper-mid flanks
      * No rear tail puff (matching the authoritative Cloverkin reference)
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
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur004-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-004-cloverkin-q4"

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
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-004-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-004-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = a02.hex_to_linear_rgba("#F5E3AD")


def build_heart_clover_leaf(
    name: str,
    length: float,
    width: float,
    thick: float,
    cup: float,
    rot_deg,
    loc,
    mat,
    col,
    bot_hex: str = "#589576",
    mid_hex: str = "#68A88C",
    top_hex: str = "#8DC894",
):
    """Watertight, pillowy heart-shaped clover leaflet with clear central cleft notch."""
    bm = bmesh.new()
    n_th = 24
    n_r = 4
    cz = 0.46 * length

    # Compute star-shaped heart boundary points in XZ
    rim_xz = []
    for j in range(n_th):
        t = (j / n_th) * 2.0 * math.pi
        hx = (math.sin(t) ** 3) * (width * 0.5)
        hz_raw = (13.0 * math.cos(t) - 5.0 * math.cos(2.0 * t) - 2.0 * math.cos(3.0 * t) - math.cos(4.0 * t) + 17.0) / 29.0
        # Soften bottom tip slightly so stem attachment is plump
        hz = max(0.02, hz_raw) * length
        rim_xz.append((hx, hz))

    half_t_max = thick * 0.5
    c_front = bm.verts.new(Vector((0.0, half_t_max, cz)))
    c_back = bm.verts.new(Vector((0.0, -half_t_max, cz)))

    front_rings = []
    back_rings = []
    for ri in range(1, n_r):
        r = ri / n_r
        prof = (1.0 - r * r) ** 0.58
        fr = []
        br = []
        for hx, hz in rim_xz:
            px = hx * r
            pz = cz + (hz - cz) * r
            # Subtle midrib dimple crease along x = 0 on upper half
            midrib = 0.004 * math.exp(-((px / max(1e-4, width * 0.14)) ** 2)) * max(0.0, (pz - cz) / max(1e-4, length - cz))
            y_cup = cup * (r ** 1.4)
            ht = half_t_max * prof
            fr.append(bm.verts.new(Vector((px, y_cup + ht - midrib, pz))))
            br.append(bm.verts.new(Vector((px, y_cup - ht, pz))))
        front_rings.append(fr)
        back_rings.append(br)

    rim_verts = []
    for hx, hz in rim_xz:
        y_cup = cup
        rim_verts.append(bm.verts.new(Vector((hx, y_cup, hz))))

    # Center fan
    for j in range(n_th):
        jn = (j + 1) % n_th
        bm.faces.new((c_front, front_rings[0][j], front_rings[0][jn]))
        bm.faces.new((c_back, back_rings[0][jn], back_rings[0][j]))

    # Interior rings
    for ri in range(len(front_rings) - 1):
        fa, fb = front_rings[ri], front_rings[ri + 1]
        ba, bb = back_rings[ri], back_rings[ri + 1]
        for j in range(n_th):
            jn = (j + 1) % n_th
            bm.faces.new((fa[j], fb[j], fb[jn], fa[jn]))
            bm.faces.new((ba[jn], bb[jn], bb[j], ba[j]))

    # Connect outermost interior ring to shared rim
    fo, bo = front_rings[-1], back_rings[-1]
    for j in range(n_th):
        jn = (j + 1) % n_th
        bm.faces.new((fo[j], rim_verts[j], rim_verts[jn], fo[jn]))
        bm.faces.new((bo[jn], rim_verts[jn], rim_verts[j], bo[j]))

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

    sh.paint_gradient(ob, bot_hex, top_hex, "Z", hex_mid=mid_hex)
    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    return a02.finish_mesh(ob, mat, col, smart_uv=True, smooth=True)


def build_clover_crown_and_side_leaves(col):
    mat_cl = sh.make_vcol_mat("Mat_CUR-004-Q4_Clover", roughness=0.45, coat=0.15)
    cbsdf = next(n for n in mat_cl.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Subsurface Weight" in cbsdf.inputs:
        cbsdf.inputs["Subsurface Weight"].default_value = 0.08
        cbsdf.inputs["Subsurface Scale"].default_value = 0.014

    # Short organic curved stem rising cleanly from crown
    stem_pts = [
        Vector((0.0, 0.004, 0.470)),
        Vector((0.0, 0.006, 0.515)),
        Vector((0.0, 0.008, 0.560)),
        Vector((0.0, 0.006, 0.596)),
    ]
    sh.build_curved_tube(
        "CUR-004-Q4_stem", stem_pts, [0.036, 0.025, 0.022, 0.026],
        14, mat_cl, col, "#4D8768", "#68A88C", subsurf=1,
    )

    # Nestled hub puff at stem top joining the 4 heart leaflets cleanly
    sh.build_soft_puff(
        "CUR-004-Q4_crown_hub", (0.0, 0.006, 0.596), (0.034, 0.034, 0.026),
        mat_cl, col, "#589576", "#74B492", segs=18, rings=10,
    )

    # Four lush, broad, thick heart-shaped clover leaflets spread like a canopy
    # Tilted forward-upward (-52 deg around X) so all 4 broad heart leaves read clearly in 3/4 & front
    hub = (0.0, 0.006, 0.596)
    build_heart_clover_leaf(
        "CUR-004-Q4_clover_tl", 0.215, 0.222, 0.062, -0.022,
        (-56.0, -42.0, 12.0), (hub[0] - 0.008, hub[1] + 0.004, hub[2] + 0.004), mat_cl, col,
    )
    build_heart_clover_leaf(
        "CUR-004-Q4_clover_tr", 0.215, 0.222, 0.062, -0.022,
        (-56.0, 42.0, -12.0), (hub[0] + 0.008, hub[1] + 0.004, hub[2] + 0.004), mat_cl, col,
    )
    build_heart_clover_leaf(
        "CUR-004-Q4_clover_bl", 0.205, 0.212, 0.058, -0.020,
        (-48.0, -128.0, 18.0), (hub[0] - 0.010, hub[1] - 0.004, hub[2] - 0.002), mat_cl, col,
    )
    build_heart_clover_leaf(
        "CUR-004-Q4_clover_br", 0.205, 0.212, 0.058, -0.020,
        (-48.0, 128.0, -18.0), (hub[0] + 0.010, hub[1] - 0.004, hub[2] - 0.002), mat_cl, col,
    )

    # Two sculpted side leaf appendages on upper-mid flanks
    sh.build_plump_leaf(
        "CUR-004-Q4_side_leaf_l", 0.195, 0.124, 0.054, 0.026, 0.30,
        (6.0, -48.0, 12.0), (-0.280, -0.008, 0.344),
        mat_cl, col, "#5D9B7B", "#92CA96", mid_hex="#68A88C", subsurf=1,
    )
    sh.build_plump_leaf(
        "CUR-004-Q4_side_leaf_r", 0.195, 0.124, 0.054, 0.026, 0.30,
        (6.0, 48.0, -12.0), (0.280, -0.008, 0.344),
        mat_cl, col, "#5D9B7B", "#92CA96", mid_hex="#68A88C", subsurf=1,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CUR001_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_CUR001)
    swap_materials()
    build_clover_crown_and_side_leaves(col)

    rep = sh.verify_and_save(
        OUT_DIR, "CUR-004-q4-source", LOCKED_INHERITED, before,
        "e5fa897 (CUR-001-original-curlet-q4/CUR-001-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
