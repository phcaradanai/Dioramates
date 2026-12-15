"""Dioramates -- CUR-007 Sporelet Q4 (Blender 5.3.0).

Directly opens approved CUR-001-original-curlet-q4/CUR-001-q4-source.blend:
  - SHA-256 LOCKS 9/9 inherited geometry/UV/transform objects & sockets:
      body, mouth (gentle U-smile), foot_l, foot_r,
      socket_head_top, socket_crown_l, socket_crown_r, socket_face_center, socket_tail_root
  - Swaps Body BaseColor & ORM to CUR-007 Sporelet palette (#EAD8C3/#FFF1DC/#E5A29B)
    with soft rosy cheeks and organic warm-taupe flank spore spots (#CFAFA0)
  - Recolors Feet material to muted oatmeal-tan (#CFAF9A) with zero vertex edits
  - Replaces open Signature Eyes with peaceful closed sleepy curved lashes (U-arcs)
  - Replaces CUR-001 sprout/tail with:
      * Plump cream mushroom stem (#F0DEC8 -> #FFF1DC) rising from the crown
      * Thick, softly rounded mushroom cap dome (#C99185) with cream underside collar
        and crisp azimuthal-UV-mapped distinct #FFF1DC cream spots (zero Z-fighting)
      * Miniature mushroom tail (cream stem + cute spotted miniature cap) at rear silhouette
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
TEX_DIR = ROOT / "assets" / "creature" / "materials" / "textures" / "curlet" / "cur007-q4"
OUT_DIR = ROOT / "assets" / "creature" / "variants" / "curlet" / "CUR-007-sporelet-q4"

LOCKED_INHERITED = [
    "CUR-010-Q2_body",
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
    "CUR-010-Q2_eye_l",
    "CUR-010-Q2_eye_r",
]


def swap_materials():
    mat_b = bpy.data.materials["Mat_CUR-010-Q2_Body"]
    nt = mat_b.node_tree
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            if "BaseColor" in n.image.name or "BaseColor" in n.image.filepath:
                img_c = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-007-Q4_BaseColor.png"), check_existing=False)
                img_c.colorspace_settings.name = "sRGB"
                img_c.pack()
                n.image = img_c
            elif "ORM" in n.image.name or "ORM" in n.image.filepath:
                img_o = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-007-Q4_ORM.png"), check_existing=False)
                img_o.colorspace_settings.name = "Non-Color"
                img_o.pack()
                n.image = img_o

    mat_f = bpy.data.materials["Mat_CUR-010-Q2_Feet"]
    fnt = mat_f.node_tree
    fbsdf = next(n for n in fnt.nodes if n.type == "BSDF_PRINCIPLED")
    for inp in list(fbsdf.inputs["Base Color"].links):
        fnt.links.remove(inp)
    fbsdf.inputs["Base Color"].default_value = a02.hex_to_linear_rgba("#CFAF9A")


def make_cap_texture_mat():
    mat = bpy.data.materials.new("Mat_CUR-007-Q4_Cap")
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.48
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.14
        bsdf.inputs["Coat Roughness"].default_value = 0.25
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.06
        bsdf.inputs["Subsurface Scale"].default_value = 0.012
    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(str(TEX_DIR / "T_Curlet_CUR-007-Q4_Cap.png"), check_existing=False)
    img.colorspace_settings.name = "sRGB"
    img.pack()
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def build_spotted_mushroom_cap(
    name: str,
    radius: float,
    height: float,
    rot_deg,
    loc,
    mat_cap,
    mat_gills,
    col,
    subsurf: int = 1,
):
    """Watertight thick rounded mushroom cap with azimuthal-equidistant UVs + cream underside collar."""
    bm = bmesh.new()
    segs = 32
    # Exterior dome stations (r_frac, z_frac) -> thick plush pillowy cap curve
    ext_profile = [
        (0.22, 0.96),
        (0.45, 0.87),
        (0.68, 0.71),
        (0.87, 0.50),
        (0.98, 0.28),
        (1.00, 0.12),
        (0.92, 0.01),
        (0.76, -0.02),
        (0.50, 0.06),
    ]
    # Compute cumulative arc length for distortion-free top-down UVs on exterior
    arc_s = [0.0]
    for k in range(1, len(ext_profile)):
        dr = ext_profile[k][0] - ext_profile[k - 1][0]
        dz = ext_profile[k][1] - ext_profile[k - 1][1]
        arc_s.append(arc_s[-1] + math.hypot(dr * radius, dz * height))
    # Map rim corner (idx 5: r=1.0, z=0.12) to s=0.98, inner return tuck stays inside rim edge
    rim_arc = arc_s[5]

    rings = []
    ring_s = []
    for k, (rf, zf) in enumerate(ext_profile):
        s_uv = min(0.99, arc_s[k] / max(1e-5, rim_arc))
        ring = []
        for j in range(segs):
            a = (j / segs) * 2.0 * math.pi
            ring.append(bm.verts.new(Vector((math.cos(a) * radius * rf, math.sin(a) * radius * rf, height * zf))))
        rings.append(ring)
        ring_s.append(s_uv)

    top_v = bm.verts.new(Vector((0.0, 0.0, height)))
    bot_v = bm.verts.new(Vector((0.0, 0.0, height * 0.10)))
    for j in range(segs):
        jn = (j + 1) % segs
        bm.faces.new((top_v, rings[0][j], rings[0][jn]))
        bm.faces.new((rings[-1][j], rings[-1][jn], bot_v))
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((a[j], b[j], b[jn], a[jn]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Assign strictly monotonic non-overlapping azimuthal UVs per ring
    # Outer dome rings (0..5): r_uv = 0.045 -> 0.43; return tuck (6..8): r_uv = 0.44 -> 0.47; bot_v: 0.478? Wait: cap center is 0.5,0.5!
    # Keep bot_v at small distinct ring or map underside cleanly to bottom-left cream strip?
    # Better: map rings 0..5 to [0.05..0.44] around (0.5, 0.5) and underside rings 6..8 + bot_v to (0.04, 0.04) solid cream margin!
    uv_lay = bm.loops.layers.uv.new("UVMap")
    vert_uv = {top_v.index: (0.5, 0.5), bot_v.index: (0.05, 0.05)}
    for k, ring in enumerate(rings):
        for j, vtx in enumerate(ring):
            a = (j / segs) * 2.0 * math.pi
            if k <= 5:
                r_uv = 0.06 + (k / 5.0) * 0.37  # 0.06 .. 0.43 cleanly inside dome map
                vert_uv[vtx.index] = (0.5 + r_uv * math.cos(a), 0.5 + r_uv * math.sin(a))
            else:
                # Underside tuck mapped into small distinct non-zero cream island (0.05, 0.05) with tiny circle
                r_un = 0.03 * ((len(rings) - k) / 3.0)
                vert_uv[vtx.index] = (0.05 + r_un * math.cos(a), 0.05 + r_un * math.sin(a))
    for face in bm.faces:
        for loop in face.loops:
            loop[uv_lay].uv = vert_uv[loop.vert.index]

    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if subsurf > 0:
        mod = ob.modifiers.new("Sub", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=mod.name)

    ob.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    ob.location = Vector(loc)
    a02.apply_xform(ob)
    a02.finish_mesh(ob, mat_cap, col, smart_uv=False, smooth=True)

    # Smooth cream underside gill cushion nestled cleanly inside bottom of cap
    gills = sh.build_soft_puff(
        f"{name}_gills",
        (0.0, 0.0, height * 0.08),
        (radius * 0.88, radius * 0.88, height * 0.16),
        mat_gills,
        col,
        "#E6CEB4",
        "#FFF1DC",
        segs=24,
        rings=10,
    )
    gills.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    gills.location = Vector(loc) + Euler([math.radians(a) for a in rot_deg], "XYZ").to_matrix() @ Vector((0.0, 0.0, height * 0.06))
    a02.apply_xform(gills)
    return ob


def build_peaceful_closed_eyes(col):
    """Build expressive dark-plum curved sleepy U-arc lashes hugging the front face surface."""
    mat_lash = sh.make_vcol_mat("Mat_CUR-007-Q4_Lash", roughness=0.28, coat=0.22)
    for side, sx in (("l", -1.0), ("r", 1.0)):
        cx = sx * 0.122
        # Slightly wider, thicker, and positioned cleanly at eye height hugging the curve
        pts = [
            Vector((cx - sx * 0.050, -0.244, 0.242)),
            Vector((cx - sx * 0.026, -0.268, 0.222)),
            Vector((cx,               -0.276, 0.214)),
            Vector((cx + sx * 0.026, -0.265, 0.222)),
            Vector((cx + sx * 0.050, -0.238, 0.242)),
        ]
        sh.build_curved_tube(
            f"CUR-007-Q4_eye_lash_{side}",
            pts,
            [0.0060, 0.0095, 0.0105, 0.0095, 0.0060],
            12,
            mat_lash,
            col,
            "#4A2C3C",
            "#5E384B",
            subsurf=1,
        )


def build_mushroom_crown_and_tail(col):
    mat_cap = make_cap_texture_mat()
    mat_stem = sh.make_vcol_mat("Mat_CUR-007-Q4_Stem", roughness=0.52, coat=0.10, sheen=0.12)
    sbsdf = next(n for n in mat_stem.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Subsurface Weight" in sbsdf.inputs:
        sbsdf.inputs["Subsurface Weight"].default_value = 0.08
        sbsdf.inputs["Subsurface Scale"].default_value = 0.014

    # Plump cream mushroom stem rising cleanly from crown
    crown_stem = [
        Vector((0.0, 0.002, 0.456)),
        Vector((0.0, 0.006, 0.500)),
        Vector((0.0, 0.008, 0.554)),
        Vector((0.0, 0.006, 0.602)),
    ]
    sh.build_curved_tube(
        "CUR-007-Q4_cap_stem", crown_stem, [0.090, 0.074, 0.072, 0.088],
        18, mat_stem, col, "#EAD4BC", "#FFF1DC", mid_hex="#F6E5CF", subsurf=1,
    )

    # Thick, tall, softly rounded mushroom cap dome tilted gently back & left for playful silhouette
    build_spotted_mushroom_cap(
        "CUR-007-Q4_cap_dome",
        radius=0.214,
        height=0.184,
        rot_deg=(-10.0, -5.0, -14.0),
        loc=(0.0, 0.006, 0.572),
        mat_cap=mat_cap,
        mat_gills=mat_stem,
        col=col,
        subsurf=1,
    )

    # Miniature mushroom tail extending clearly at lower-rear silhouette (zero back-to-back with body)
    tail_stem = [
        Vector((0.0, 0.256, 0.200)),
        Vector((0.0, 0.305, 0.222)),
        Vector((0.0, 0.352, 0.244)),
    ]
    sh.build_curved_tube(
        "CUR-007-Q4_tail_stem", tail_stem, [0.048, 0.038, 0.044],
        14, mat_stem, col, "#EAD4BC", "#FFF1DC", subsurf=1,
    )
    build_spotted_mushroom_cap(
        "CUR-007-Q4_tail_cap",
        radius=0.112,
        height=0.092,
        rot_deg=(-64.0, 0.0, 0.0),
        loc=(0.0, 0.344, 0.240),
        mat_cap=mat_cap,
        mat_gills=mat_stem,
        col=col,
        subsurf=1,
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(CUR001_BLEND))

    before = {n: sh.hash_object(bpy.data.objects[n]) for n in LOCKED_INHERITED}
    col = bpy.data.objects["CUR-010-Q2_body"].users_collection[0]

    sh.remove_objs(REMOVE_CUR001)
    swap_materials()
    build_peaceful_closed_eyes(col)
    build_mushroom_crown_and_tail(col)

    rep = sh.verify_and_save(
        OUT_DIR, "CUR-007-q4-source", LOCKED_INHERITED, before,
        "e5fa897 (CUR-001-original-curlet-q4/CUR-001-q4-source.blend)",
    )
    print("@@JSON@@" + json.dumps(rep))


if __name__ == "__main__":
    main()
