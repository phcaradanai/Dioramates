"""Dioramates A02 Batch 02 — Modular Pipkin Collection Builder (9 Native Variants, Blender 5.3.0).

Reuses immutable A01 anchor assets/creature/pipkin/pipkin-source.glb (body + feet; ears replaced per variant).
Run headless:
  python .claude/skills/blender-core/scripts/run_in_blender.py tools/assets/build_pipkin_a02_batch.py
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

SCRIPT = next((a for a in sys.argv if a.endswith("build_pipkin_a02_batch.py")), os.path.join(os.getcwd(), "tools", "assets", "build_pipkin_a02_batch.py"))
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402
import _a02_common as a02  # noqa: E402

qa_dir = os.path.join(ROOT, ".claude", "skills", "blender-asset-qa", "scripts")
if qa_dir not in sys.path:
    sys.path.insert(0, qa_dir)
import qa_check  # noqa: E402

FAMILY = "pipkin"
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", FAMILY)
PARTS_DIR = os.path.join(ROOT, "assets", "creature", "parts", FAMILY)
VARIANTS_DIR = os.path.join(ROOT, "assets", "creature", "variants", FAMILY)
RECIPES_DIR = os.path.join(ROOT, "assets", "creature", "appearance-recipes", FAMILY)
BOARDS_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", FAMILY)
MARK = "@@JSON@@"

FACE_CFG = dict(eye_x=0.118, eye_z=0.312, eye_r=0.025, eye_h=0.029, chk_x=0.175, chk_z=0.252, chk_r=0.036, m_z=0.278, m_w=0.032, m_drop=0.015, m_r=0.0068)

VARIANTS = [
    dict(id="PIP-001", slug="pipkin", name="Pipkin", rarity="common", palette=["#EEDAC5", "#FFF5EA", "#F2B5B0", "#C9A68E", "#86D29A"], body_tex="T_Pipkin_PIP-001_BaseColor.png", body_hex="#EEDAC5", body_preset="matte_vinyl", feet_hex="#C9A68E", ear_kind="upright", ear_hex="#EEDAC5", ear_in="#F2B5B0", tail_kind="bob", tail_hex="#FFF5EA", cheek_hex="#F2B5B0", crown_kind="sprout", crown_hex="#86D29A", expr="open_smile", whiskers=True),
    dict(id="PIP-002", slug="coco", name="Coco", rarity="common", palette=["#BC947C", "#F1DCC6", "#926C5D", "#E9B7B2"], body_tex="T_Pipkin_PIP-002_BaseColor.png", body_hex="#BC947C", body_preset="matte_vinyl", feet_hex="#926C5D", ear_kind="asym_fold", ear_hex="#BC947C", ear_in="#F1DCC6", tail_kind="bob", tail_hex="#926C5D", cheek_hex="#E9B7B2", crown_kind=None, expr="open_smile", whiskers=False),
    dict(id="PIP-003", slug="peachlop", name="Peachlop", rarity="common", palette=["#F4C5B5", "#FFF0DE", "#DA94A0", "#E8AD91"], body_tex=None, body_hex="#F4C5B5", body_preset="matte_vinyl", feet_hex="#E8AD91", ear_kind="lop", ear_hex="#F4C5B5", ear_in="#E8AD91", tail_kind="bob", tail_hex="#FFF0DE", cheek_hex="#DA94A0", crown_kind=None, expr="happy_arc_heart_cheeks", whiskers=False),
    dict(id="PIP-004", slug="mossbun", name="Mossbun", rarity="uncommon", palette=["#C5D6AD", "#8EA77A", "#F0E7CE", "#B6C68E"], body_tex="T_Pipkin_PIP-004_BaseColor.png", body_hex="#C5D6AD", body_preset="velvet_vinyl", feet_hex="#8EA77A", ear_kind="leaf", ear_hex="#8EA77A", ear_in="#C5D6AD", tail_kind="clover_tail", tail_hex="#8EA77A", cheek_hex="#E8B2AA", crown_kind=None, expr="open_smile", whiskers=False),
    dict(id="PIP-005", slug="petalop", name="Petalop", rarity="uncommon", palette=["#E8C5D9", "#CB96B7", "#FFF0E0", "#A4C6A2"], body_tex="T_Pipkin_PIP-005_BaseColor.png", body_hex="#E8C5D9", body_preset="satin_vinyl", feet_hex="#CB96B7", ear_kind="petal", ear_hex="#E8C5D9", ear_in="#CB96B7", tail_kind="flower_puff", tail_hex="#E8C5D9", cheek_hex="#E5A2BE", crown_kind="collar_leaves", crown_hex="#A4C6A2", expr="happy_d", whiskers=False),
    dict(id="PIP-006", slug="snowdrop", name="Snowdrop", rarity="rare", palette=["#E8F1F5", "#B6D7E6", "#C5C5E5", "#FFFFFF"], body_tex="T_Pipkin_PIP-006_BaseColor.png", body_hex="#E8F1F5", body_preset="pearl_satin", feet_hex="#C5C5E5", ear_kind="crystal", ear_hex="#B6D7E6", ear_in="#C5C5E5", tail_kind="bob", tail_hex="#FFFFFF", cheek_hex="#E4B8CE", crown_kind=None, expr="sleepy_u", whiskers=False),
    dict(id="PIP-007", slug="honeyhop", name="Honeyhop", rarity="rare", palette=["#F3D397", "#D7AA65", "#FFF1C9", "#BD9274"], body_tex="T_Pipkin_PIP-007_BaseColor.png", body_hex="#F3D397", body_preset="matte_vinyl", feet_hex="#BD9274", ear_kind="honey", ear_hex="#F3D397", ear_in="#D7AA65", tail_kind="honey_drop", tail_hex="#D7AA65", cheek_hex="#F0B19E", crown_kind=None, expr="open_smile", whiskers=False),
    dict(id="PIP-008", slug="dreamlop", name="Dreamlop", rarity="epic", palette=["#C8BCE7", "#A5AEDC", "#F0DDEC", "#FFF0CD"], body_tex="T_Pipkin_PIP-008_BaseColor.png", body_hex="#C8BCE7", body_preset="pearl_satin", feet_hex="#A5AEDC", ear_kind="swirl", ear_hex="#C8BCE7", ear_in="#A5AEDC", tail_kind="swirl_tail", tail_hex="#C8BCE7", cheek_hex="#F0B6D0", crown_kind=None, expr="sleepy_u", whiskers=False),
    dict(id="PIP-009", slug="celestip", name="Celestip", rarity="legendary", palette=["#E4EAF5", "#B9DFD5", "#DCC6F0", "#F5DDA5"], body_tex="T_Pipkin_PIP-009_BaseColor.png", body_hex="#E4EAF5", body_preset="iridescent_pearl", feet_hex="#DCC6F0", ear_kind="aurora_crystal", ear_hex="#E4EAF5", ear_in="#B9DFD5", tail_kind="crystal_tail", tail_hex="#DCC6F0", cheek_hex="#F0BCD6", crown_kind="mini_crystals", crown_hex="#B9DFD5", expr="open_smile", whiskers=False),
]


def make_ears(prefix, kind, col, mat_a, mat_b):
    parts = []
    if kind == "upright":
        for side, sx in (("l", -1), ("r", 1)):
            e = a02.build_uv_blob(f"{prefix}_ear_{side}", (sx * 0.118, 0.01, 0.598), (0.068, 0.052, 0.145), (4, sx * 8, 0), mat_a, col, segs=(16, 12))
            inn = a02.build_uv_blob(f"{prefix}_earin_{side}", (sx * 0.118, -0.028, 0.596), (0.036, 0.018, 0.098), (4, sx * 8, 0), mat_b, col, segs=(12, 8))
            parts.extend([e, inn])
    elif kind == "asym_fold":
        e_l = a02.build_uv_blob(f"{prefix}_ear_l", (-0.118, 0.01, 0.598), (0.068, 0.052, 0.145), (4, -8, 0), mat_a, col, segs=(16, 12))
        in_l = a02.build_uv_blob(f"{prefix}_earin_l", (-0.118, -0.028, 0.596), (0.036, 0.018, 0.098), (4, -8, 0), mat_b, col, segs=(12, 8))
        e_r = a02.build_cupped_petal(f"{prefix}_ear_r", (0.125, -0.005, 0.530), 0.220, 0.132, 0.068, (18, 128, -10), 0.10, mat_a, col, segs=(14, 10))
        parts.extend([e_l, in_l, e_r])
    elif kind == "lop":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_cupped_petal(f"{prefix}_ear_{side}", (sx * 0.165, -0.01, 0.505), 0.305, 0.162, 0.076, (12, sx * 144, -sx * 10), 0.14, mat_a, col, segs=(14, 10)))
    elif kind == "leaf":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_leaf_blade(f"{prefix}_ear_{side}", (sx * 0.118, 0.01, 0.495), 0.280, 0.175, 0.044, (6, sx * 24, 0), 0.20, 0.24, mat_a, col))
    elif kind == "petal":
        for side, sx in (("l", -1), ("r", 1)):
            e = a02.build_cupped_petal(f"{prefix}_ear_{side}", (sx * 0.118, 0.01, 0.495), 0.305, 0.185, 0.052, (8, sx * 28, 0), 0.24, mat_a, col)
            inn = a02.build_cupped_petal(f"{prefix}_earin_{side}", (sx * 0.118, -0.018, 0.505), 0.220, 0.115, 0.028, (8, sx * 28, 0), 0.16, mat_b, col, segs=(12, 8))
            parts.extend([e, inn])
    elif kind == "crystal":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_rounded_crystal_ear(f"{prefix}_ear_{side}", (sx * 0.120, 0.01, 0.492), 0.315, 0.162, 0.088, (4, sx * 16, 0), mat_a, col, "#C5C5E5", "#E8F1F5"))
    elif kind == "honey":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_uv_blob(f"{prefix}_ear_{side}", (sx * 0.118, 0.01, 0.592), (0.068, 0.052, 0.142), (4, sx * 10, 0), mat_a, col, segs=(16, 12)))
            parts.append(a02.build_uv_blob(f"{prefix}_eartip_{side}", (sx * 0.126, 0.004, 0.678), (0.068, 0.056, 0.072), (4, sx * 10, 0), mat_b, col, segs=(14, 10)))
            parts.append(a02.build_uv_blob(f"{prefix}_eardrip1_{side}", (sx * 0.155, -0.032, 0.640), (0.022, 0.020, 0.038), (0, 0, 0), mat_b, col, segs=(10, 8)))
            parts.append(a02.build_uv_blob(f"{prefix}_eardrip2_{side}", (sx * 0.105, -0.038, 0.652), (0.018, 0.018, 0.028), (0, 0, 0), mat_b, col, segs=(10, 8)))
    elif kind == "swirl":
        for side, sx in (("l", -1), ("r", 1)):
            pts, rads = [], []
            for i in range(20):
                t = i / 19.0
                ang = math.radians(170 - t * 285)
                cx = sx * (0.145 + 0.115 * math.cos(ang) * (1.0 - 0.28 * t) + 0.04 * t)
                cz = 0.575 + 0.115 * math.sin(ang) * (1.0 - 0.22 * t)
                pts.append(Vector((cx, 0.01, cz)))
                rads.append(0.066 * (1.0 - 0.50 * t))
            parts.append(a02.build_watertight_tube(f"{prefix}_ear_{side}", pts, rads, mat_a, col, n_rad=12, cap_rings=2, scale_xy=(1.0, 0.78)))
    elif kind == "aurora_crystal":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_rounded_crystal_ear(f"{prefix}_ear_{side}", (sx * 0.125, 0.01, 0.490), 0.355, 0.185, 0.100, (4, sx * 22, 0), mat_a, col, "#CFAEEB", "#9ADEC8"))
    return parts


def make_tail(prefix, kind, col, mat):
    if kind == "bob":
        return [a02.build_uv_blob(f"{prefix}_tail", (0.0, 0.268, 0.195), (0.088, 0.082, 0.086), (0, 0, 0), mat, col, segs=(16, 12))]
    elif kind == "clover_tail":
        return [
            a02.build_leaf_blade(f"{prefix}_t0", (-0.14, 0.28, 0.195), 0.165, 0.102, 0.036, (58, -28, 0), 0.18, 0.18, mat, col),
            a02.build_leaf_blade(f"{prefix}_t1", (-0.165, 0.28, 0.185), 0.132, 0.082, 0.030, (66, -58, 0), 0.15, 0.15, mat, col),
            a02.build_leaf_blade(f"{prefix}_t2", (-0.115, 0.28, 0.185), 0.132, 0.082, 0.030, (66, 8, 0), 0.15, 0.15, mat, col),
        ]
    elif kind == "flower_puff":
        parts = [a02.build_uv_blob(f"{prefix}_tc", (-0.14, 0.29, 0.205), (0.072, 0.068, 0.072), (0, 0, 0), mat, col, segs=(12, 8))]
        for i in range(5):
            ang = math.radians(i * 72)
            parts.append(a02.build_uv_blob(f"{prefix}_tp{i}", (-0.14 + math.cos(ang) * 0.058, 0.305, 0.205 + math.sin(ang) * 0.058), (0.046, 0.042, 0.046), (0, 0, 0), mat, col, segs=(10, 8)))
        return parts
    elif kind == "honey_drop":
        return [a02.build_uv_blob(f"{prefix}_tail", (-0.14, 0.29, 0.215), (0.095, 0.105, 0.116), (-22, -20, 0), mat, col, segs=(16, 12))]
    elif kind == "swirl_tail":
        pts, rads = [], []
        for i in range(18):
            t = i / 17.0
            ang = t * 1.48 * math.pi
            r = 0.084 * (1.0 - 0.36 * t)
            pts.append(Vector((-0.14 - r * math.sin(ang) * 0.55, 0.29 + r * math.sin(ang) * 0.85, 0.205 + 0.05 - r * math.cos(ang) * 0.85)))
            rads.append(0.060 * (1.0 - 0.40 * t))
        return [a02.build_watertight_tube(f"{prefix}_tail", pts, rads, mat, col, n_rad=12, cap_rings=2)]
    elif kind == "crystal_tail":
        return [
            a02.build_rounded_crystal_ear(f"{prefix}_t0", (-0.15, 0.27, 0.195), 0.295, 0.165, 0.082, (48, -32, 16), mat, col, "#CFAEEB", "#9ADEC8"),
            a02.build_rounded_crystal_ear(f"{prefix}_t1", (-0.20, 0.27, 0.175), 0.210, 0.120, 0.062, (58, -54, 18), mat, col, "#E4EAF5", "#CFAEEB"),
            a02.build_rounded_crystal_ear(f"{prefix}_t2", (-0.11, 0.28, 0.180), 0.200, 0.115, 0.058, (56, -8, -8), mat, col, "#9ADEC8", "#F8E0A0"),
        ]
    return []


def build_parts():
    specs = [
        ("ears", "ears_upright", lambda c: make_ears("p", "upright", c, a02.make_a02_mat("M_Eu", "#EEDAC5"), a02.make_a02_mat("M_Eui", "#F2B5B0"))),
        ("ears", "ears_asym_fold", lambda c: make_ears("p", "asym_fold", c, a02.make_a02_mat("M_Ea", "#BC947C"), a02.make_a02_mat("M_Eai", "#F1DCC6"))),
        ("ears", "ears_lop", lambda c: make_ears("p", "lop", c, a02.make_a02_mat("M_El", "#F4C5B5"), a02.make_a02_mat("M_Eli", "#E8AD91"))),
        ("ears", "ears_leaf", lambda c: make_ears("p", "leaf", c, a02.make_a02_mat("M_Elf", "#8EA77A", "velvet_vinyl"), a02.make_a02_mat("M_Elfi", "#C5D6AD"))),
        ("ears", "ears_petal", lambda c: make_ears("p", "petal", c, a02.make_a02_mat("M_Ep", "#E8C5D9", "satin_vinyl"), a02.make_a02_mat("M_Epi", "#CB96B7", "satin_vinyl"))),
        ("ears", "ears_crystal", lambda c: make_ears("p", "crystal", c, a02.make_vcol_a02_mat("M_Ec", "translucent_frost_crystal"), None)),
        ("ears", "ears_honey", lambda c: make_ears("p", "honey", c, a02.make_a02_mat("M_Eh", "#F3D397"), a02.make_a02_mat("M_Eht", "#D7AA65", "translucent_amber"))),
        ("ears", "ears_swirl", lambda c: make_ears("p", "swirl", c, a02.make_a02_mat("M_Es", "#C8BCE7", "pearl_satin"), None)),
        ("ears", "ears_aurora_crystal", lambda c: make_ears("p", "aurora_crystal", c, a02.make_vcol_a02_mat("M_Eau", "iridescent_crystal"), None)),
        ("tails", "tail_clover", lambda c: make_tail("p", "clover_tail", c, a02.make_a02_mat("M_Tcl", "#8EA77A"))),
        ("tails", "tail_flower_puff", lambda c: make_tail("p", "flower_puff", c, a02.make_a02_mat("M_Tfp", "#E8C5D9", "satin_vinyl"))),
        ("tails", "tail_honey_drop", lambda c: make_tail("p", "honey_drop", c, a02.make_a02_mat("M_Thd", "#D7AA65", "translucent_amber"))),
        ("tails", "tail_swirl", lambda c: make_tail("p", "swirl_tail", c, a02.make_a02_mat("M_Tsw", "#C8BCE7", "pearl_satin"))),
        ("tails", "tail_crystal", lambda c: make_tail("p", "crystal_tail", c, a02.make_vcol_a02_mat("M_Tcr", "iridescent_crystal"))),
    ]
    return [a02.export_standalone_part(PARTS_DIR, cat, name, fn) for cat, name, fn in specs]


def build_variant(v):
    cs.clean_scene()
    vid, slug = v["id"], v["slug"]
    out_dir = os.path.join(VARIANTS_DIR, f"{vid}-{slug}")
    prev_dir = os.path.join(out_dir, "previews")
    os.makedirs(prev_dir, exist_ok=True)
    os.makedirs(RECIPES_DIR, exist_ok=True)
    col = bpy.data.collections.new(vid)
    bpy.context.scene.collection.children.link(col)
    root = bpy.data.objects.new(f"{vid}_root", None)
    col.objects.link(root)

    base = a02.import_a01_family_base(FAMILY, col, vid, ("body", "foot"))
    body = base["body"]
    a02.apply_spherical_body_uv(body)
    tex_p = os.path.join(TEX_DIR, v["body_tex"]) if v["body_tex"] else None
    mat_body = a02.make_a02_mat(f"Mat_{vid}_Body", v["body_hex"], v["body_preset"], tex_p)
    mat_feet = a02.make_a02_mat(f"Mat_{vid}_Feet", v["feet_hex"], "matte_vinyl")
    mat_chk = a02.make_a02_mat(f"Mat_{vid}_Cheek", v["cheek_hex"], "matte_vinyl")
    mat_ink = a02.make_a02_mat(f"Mat_{vid}_Ink", "#3D2520", "glossy_eye_ink")
    mat_w = a02.make_a02_mat(f"Mat_{vid}_White", "#FFFFFF", "eye_catchlight")
    body.data.materials.clear()
    body.data.materials.append(mat_body)
    parts = [body]
    for k, o in base.items():
        if k.startswith("foot"):
            o.data.materials.clear()
            o.data.materials.append(mat_feet)
            parts.append(o)

    bpy.context.view_layer.update()
    bvh = cs.make_body_bvh(body)
    parts.extend(a02.build_face(vid, bvh, col, mat_ink, mat_w, mat_chk, FACE_CFG, v["expr"]))
    if v["whiskers"]:
        for side, sx in (("l", 1), ("r", -1)):
            for dz in (-0.008, 0.008):
                wh = a02.build_watertight_tube(f"{vid}_wh_{side}_{int(dz*1000)}", [Vector((sx * 0.215, -0.145, 0.265 + dz)), Vector((sx * 0.265, -0.125, 0.268 + dz * 2.2))], [0.004, 0.003], mat_ink, col, n_rad=6, cap_rings=1)
                parts.append(wh)

    # Ears
    ek = v["ear_kind"]
    if ek == "crystal":
        mat_ea, mat_eb = a02.make_vcol_a02_mat(f"Mat_{vid}_Ear", "translucent_frost_crystal"), None
    elif ek == "aurora_crystal":
        mat_ea, mat_eb = a02.make_vcol_a02_mat(f"Mat_{vid}_Ear", "iridescent_crystal"), None
    elif ek == "honey":
        mat_ea, mat_eb = a02.make_a02_mat(f"Mat_{vid}_Ear", v["ear_hex"]), a02.make_a02_mat(f"Mat_{vid}_EarTip", v["ear_in"], "translucent_amber")
    else:
        ep = "pearl_satin" if ek == "swirl" else ("satin_vinyl" if ek == "petal" else ("velvet_vinyl" if ek == "leaf" else "matte_vinyl"))
        mat_ea, mat_eb = a02.make_a02_mat(f"Mat_{vid}_Ear", v["ear_hex"], ep), a02.make_a02_mat(f"Mat_{vid}_EarIn", v["ear_in"], ep)
    parts.extend(make_ears(vid, ek, col, mat_ea, mat_eb))

    # Tail
    tk = v["tail_kind"]
    if tk == "crystal_tail":
        mat_t = a02.make_vcol_a02_mat(f"Mat_{vid}_Tail", "iridescent_crystal")
    elif tk == "honey_drop":
        mat_t = a02.make_a02_mat(f"Mat_{vid}_Tail", v["tail_hex"], "translucent_amber")
    else:
        mat_t = a02.make_a02_mat(f"Mat_{vid}_Tail", v["tail_hex"], v["body_preset"] if v["body_preset"] != "iridescent_pearl" else "pearl_satin")
    parts.extend(make_tail(vid, tk, col, mat_t))

    # Optional crown accent
    if v["crown_kind"] == "sprout":
        mc = a02.make_a02_mat(f"Mat_{vid}_Sprout", v["crown_hex"])
        parts.append(a02.build_leaf_blade(f"{vid}_spr_l", (-0.008, -0.02, 0.548), 0.095, 0.056, 0.018, (8, -44, 0), 0.16, 0.14, mc, col))
        parts.append(a02.build_leaf_blade(f"{vid}_spr_r", (0.008, -0.02, 0.548), 0.095, 0.056, 0.018, (8, 44, 0), 0.16, 0.14, mc, col))
    elif v["crown_kind"] == "collar_leaves":
        mc = a02.make_a02_mat(f"Mat_{vid}_ColLeaf", v["crown_hex"])
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_leaf_blade(f"{vid}_colleaf_{side}", (sx * 0.135, -0.02, 0.495), 0.115, 0.068, 0.022, (8, sx * 76, 0), 0.18, 0.14, mc, col))
    elif v["crown_kind"] == "mini_crystals":
        mc = a02.make_a02_mat(f"Mat_{vid}_MiniC", v["crown_hex"], "iridescent_crystal")
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_crystal_shard(f"{vid}_mc_{side}", (sx * 0.045, -0.055, 0.542), 0.088, 0.026, (-14, sx * 16, 0), mc, col))

    sockets = [
        cs.add_socket("socket_head_top", (0, 0, 0.568), root, col),
        cs.add_socket("socket_ear_l", (-0.118, 0.008, 0.506), root, col),
        cs.add_socket("socket_ear_r", (0.118, 0.008, 0.506), root, col),
        cs.add_socket("socket_face_center", (0, -0.270, 0.324), root, col),
        cs.add_socket("socket_tail_root", (0, 0.270, 0.190), root, col),
    ]
    for p in parts:
        p.parent = root
    bpy.context.view_layer.update()
    bounds = cs.compute_bounds(parts)

    blend_p = os.path.join(out_dir, f"{vid}-source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_p)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for o in parts + sockets:
        o.select_set(True)
    glb_p = os.path.join(out_dir, f"{vid}-source.glb")
    bpy.ops.export_scene.gltf(filepath=glb_p, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_extras=True, export_materials="EXPORT")

    center = Vector((0.0, 0.0, 0.38))
    dist = 2.08
    scene = a02.setup_a02_studio(world_hex="#FAF2E8", center=center, samples=42)
    cd = bpy.data.cameras.new("_cam")
    cd.lens = 72
    cam = bpy.data.objects.new("_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    yaw = math.radians(-28.0)
    renders = {}
    for vn, (rx, ry, smp, loc) in {
        "three-quarter": (720, 720, 42, (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.20)),
        "front": (480, 480, 28, (0.0, -dist, center.z + 0.05)),
        "side": (480, 480, 28, (dist, 0.0, center.z + 0.05)),
        "rear": (480, 480, 28, (0.0, dist, center.z + 0.08)),
    }.items():
        scene.render.resolution_x, scene.render.resolution_y, scene.cycles.samples = rx, ry, smp
        cam.location = loc
        cam.rotation_euler = (center - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        op = os.path.join(prev_dir, f"{vid}-render-{vn}.png")
        scene.render.filepath = op
        bpy.ops.render.render(write_still=True)
        renders[vn] = os.path.relpath(op, ROOT).replace("\\", "/")

    cs.clean_scene()
    bpy.ops.import_scene.gltf(filepath=glb_p)
    mnames = [o.name for o in bpy.data.objects if o.type == "MESH"]
    qa = qa_check.run(objects=mnames, profile="game", uv=True)
    tris = sum(val["tris"] for val in qa["objects"].values())

    recipe = {"boardId": vid, "slug": slug, "name": v["name"], "family": FAMILY, "rarity": v["rarity"], "status": "provisional", "baseModel": f"assets/creature/{FAMILY}/{FAMILY}-source.glb", "palette": v["palette"], "materialPreset": v["body_preset"], "bodyTexture": f"assets/creature/materials/textures/{FAMILY}/{v['body_tex']}" if v["body_tex"] else None, "parts": {"ears": ek, "tail": tk, "crown": v["crown_kind"], "expression": v["expr"]}, "sourceBlend": os.path.relpath(blend_p, ROOT).replace("\\", "/"), "sourceGlb": os.path.relpath(glb_p, ROOT).replace("\\", "/")}
    with open(os.path.join(RECIPES_DIR, f"{vid}.json"), "w", encoding="utf-8") as fh:
        json.dump(recipe, fh, indent=2)
    return {"id": vid, "slug": slug, "name": v["name"], "rarity": v["rarity"], "palette": v["palette"], "blend": recipe["sourceBlend"], "glb": recipe["sourceGlb"], "glb_bytes": os.path.getsize(glb_p), "bounds": bounds, "total_tris": tris, "mesh_count": len(mnames), "socket_count": len(sockets), "qa_pass": qa["pass"], "qa_errors": qa["errors"], "ground_z": qa["ground_z"], "renders": renders, "recipe": recipe}


def main():
    import addon_utils
    addon_utils.enable("io_scene_gltf2", default_set=False)
    only = a02.parse_only_arg(sys.argv)
    parts = build_parts()
    raw = a02.render_parts_showcase(FAMILY, parts, os.path.join(BOARDS_DIR, f"{FAMILY}-modular-parts-raw.png"))
    rebuilt = {}
    for v in VARIANTS:
        if only and v["id"] not in only:
            continue
        rebuilt[v["id"]] = build_variant(v)
    os.makedirs(VARIANTS_DIR, exist_ok=True)
    report_path = os.path.join(VARIANTS_DIR, f"{FAMILY}-a02-qa-report.json")
    variants = a02.merge_qa_report(report_path, FAMILY, "A02-Batch-02", VARIANTS, rebuilt, parts, raw)
    with open(os.path.join(RECIPES_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump({"family": FAMILY, "count": len(variants), "recipes": [r["id"] for r in variants]}, fh, indent=2)
    print(MARK + json.dumps({"ok": True, "family": FAMILY, "parts": len(parts), "rebuilt": len(rebuilt), "variants": [{"id": r["id"], "tris": r["total_tris"], "h_cm": r["bounds"]["height_cm"], "qa_pass": r["qa_pass"], "errs": len(r["qa_errors"])} for r in variants]}))


main()
