"""Dioramates A02 Batch 06 — Modular Noctule Collection Builder (8 Native Variants, Blender 5.3.0).

Reuses immutable A01 anchor assets/creature/noctule/noctule-source.glb (body + 4 feet; ears/wings/tails modular).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

SCRIPT = next((a for a in sys.argv if a.endswith("build_noctule_a02_batch.py")), os.path.join(os.getcwd(), "tools", "assets", "build_noctule_a02_batch.py"))
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402
import _a02_common as a02  # noqa: E402

qa_dir = os.path.join(ROOT, ".claude", "skills", "blender-asset-qa", "scripts")
if qa_dir not in sys.path:
    sys.path.insert(0, qa_dir)
import qa_check  # noqa: E402

FAMILY = "noctule"
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", FAMILY)
PARTS_DIR = os.path.join(ROOT, "assets", "creature", "parts", FAMILY)
VARIANTS_DIR = os.path.join(ROOT, "assets", "creature", "variants", FAMILY)
RECIPES_DIR = os.path.join(ROOT, "assets", "creature", "appearance-recipes", FAMILY)
BOARDS_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", FAMILY)
MARK = "@@JSON@@"

FACE_CFG = dict(eye_x=0.105, eye_z=0.292, eye_r=0.023, eye_h=0.024, chk_x=0.165, chk_z=0.242, chk_r=0.036, m_z=0.268, m_w=0.028, m_drop=0.013, m_r=0.0062)

VARIANTS = [
    dict(id="NOC-001", slug="original-noctule", name="Original Noctule", rarity="common", palette=["#C8BCE8", "#82C4C0", "#A99BD4", "#EDB5C9"], body_tex=None, body_hex="#C8BCE8", body_preset="matte_vinyl", feet_hex="#A99BD4", cheek_hex="#EDB5C9", ear_kind="cat", ear_hex="#C8BCE8", ear_in="#EDB5C9", wing_kind="scallop", wing_hex="#82C4C0", tail_kind=None, expr="open_smile", eye_r_hex=None),
    dict(id="NOC-002", slug="duskie", name="Duskie", rarity="common", palette=["#E5B8C8", "#C5ADD8", "#F3D7C7", "#BA8FAB"], body_tex="T_Noctule_NOC-002_BaseColor.png", body_hex="#E5B8C8", body_preset="matte_vinyl", feet_hex="#C5ADD8", cheek_hex="#E296B2", ear_kind="asym_fold", ear_hex="#E5B8C8", ear_in="#C5ADD8", wing_kind="nub", wing_hex="#C5ADD8", tail_kind=None, expr="open_smile", eye_r_hex=None),
    dict(id="NOC-003", slug="mochibat", name="Mochibat", rarity="common", palette=["#F0DDC6", "#BFA18D", "#D8B8A4", "#E9B5AC"], body_tex="T_Noctule_NOC-003_BaseColor.png", body_hex="#F0DDC6", body_preset="matte_vinyl", feet_hex="#D8B8A4", cheek_hex="#E9B5AC", ear_kind="cat", ear_hex="#F0DDC6", ear_in="#E9B5AC", wing_kind="scallop", wing_hex="#BFA18D", tail_kind="bob", tail_hex="#BFA18D", expr="happy_arc", eye_r_hex=None),
    dict(id="NOC-004", slug="mothkin", name="Mothkin", rarity="uncommon", palette=["#C5D4B6", "#F0E5CB", "#C8A47C", "#E8A8AB"], body_tex="T_Noctule_NOC-004_BaseColor.png", body_hex="#C5D4B6", body_preset="velvet_vinyl", feet_hex="#B2C4A2", cheek_hex="#E8A8AB", ear_kind="antennae", ear_hex="#C8A47C", ear_in="#F0E5CB", wing_kind="moth", wing_hex="#F0E5CB", wing_in="#C8A47C", tail_kind=None, expr="sleepy_u", eye_r_hex=None),
    dict(id="NOC-005", slug="vampuff", name="Vampuff", rarity="uncommon", palette=["#947EAD", "#B9829C", "#694F82", "#E4B1BA"], body_tex="T_Noctule_NOC-005_BaseColor.png", body_hex="#947EAD", body_preset="matte_vinyl", feet_hex="#694F82", cheek_hex="#E4B1BA", ear_kind="bat", ear_hex="#947EAD", ear_in="#E4B1BA", wing_kind="bat_web", wing_hex="#694F82", wing_in="#B9829C", tail_kind="swirl_tail", tail_hex="#694F82", expr="fang_smile", eye_r_hex=None),
    dict(id="NOC-006", slug="echowing", name="Echowing", rarity="rare", palette=["#AFC3E8", "#8FCBCB", "#789BBF", "#DAD5F1"], body_tex="T_Noctule_NOC-006_BaseColor.png", body_hex="#AFC3E8", body_preset="satin_vinyl", feet_hex="#789BBF", cheek_hex="#E8B2CA", ear_kind="sonar", ear_hex="#AFC3E8", ear_in="#DAD5F1", wing_kind="wave", wing_hex="#8FCBCB", tail_kind="swirl_tail", tail_hex="#DAD5F1", expr="open_o", eye_r_hex=None),
    dict(id="NOC-007", slug="eclipse", name="Eclipse", rarity="epic", palette=["#555875", "#8384AC", "#D5B486", "#C7B9DD"], body_tex="T_Noctule_NOC-007_BaseColor.png", body_hex="#555875", body_preset="satin_vinyl", feet_hex="#555875", cheek_hex="#C7B9DD", ear_kind="bat", ear_hex="#555875", ear_in="#D5B486", wing_kind="eclipse_bat", wing_hex="#8384AC", wing_in="#D5B486", tail_kind="swirl_tail", tail_hex="#D5B486", expr="sleepy_u", eye_r_hex=None),
    dict(id="NOC-008", slug="nyxora", name="Nyxora", rarity="legendary", palette=["#464561", "#7772A2", "#65A5AD", "#D9C4E6"], body_tex="T_Noctule_NOC-008_BaseColor.png", body_hex="#464561", body_preset="iridescent_pearl", feet_hex="#464561", cheek_hex="#D9C4E6", ear_kind="crystal_horns", ear_hex="#D9C4E6", ear_in="#65A5AD", wing_kind="fairy", wing_hex="#65A5AD", wing_in="#D9C4E6", tail_kind="crystal_drop", tail_hex="#D9C4E6", expr="open_smile", eye_r_hex="#A4E0F0"),
]


def make_ears(prefix, kind, col, mat_a, mat_b):
    parts = []
    if kind in ("cat", "bat"):
        h = 0.145 if kind == "bat" else 0.115
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_cupped_petal(f"{prefix}_ear_{side}", (sx * 0.135, 0.02, 0.455), h, 0.112, 0.052, (4, sx * 12, 0), 0.14, mat_a, col, segs=(12, 8)))
            parts.append(a02.build_cupped_petal(f"{prefix}_ein_{side}", (sx * 0.135, -0.008, 0.462), h * 0.72, 0.068, 0.024, (4, sx * 12, 0), 0.08, mat_b, col, segs=(10, 8)))
    elif kind == "asym_fold":
        parts.append(a02.build_cupped_petal(f"{prefix}_ear_l", (-0.135, 0.02, 0.455), 0.115, 0.112, 0.052, (4, -12, 0), 0.14, mat_a, col, segs=(12, 8)))
        parts.append(a02.build_cupped_petal(f"{prefix}_ein_l", (-0.135, -0.008, 0.462), 0.082, 0.068, 0.024, (4, -12, 0), 0.08, mat_b, col, segs=(10, 8)))
        parts.append(a02.build_cupped_petal(f"{prefix}_ear_r", (0.165, -0.008, 0.465), 0.215, 0.135, 0.062, (16, 148, 0), 0.12, mat_a, col, segs=(12, 8)))
    elif kind == "antennae":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_watertight_tube(f"{prefix}_ant_{side}", [Vector((sx * 0.085, 0.0, 0.468)), Vector((sx * 0.112, -0.015, 0.545)), Vector((sx * 0.128, -0.022, 0.595))], [0.018, 0.015, 0.013], mat_a, col, n_rad=8, cap_rings=2))
            parts.append(a02.build_uv_blob(f"{prefix}_antb_{side}", (sx * 0.130, -0.024, 0.608), (0.036, 0.036, 0.036), (0, 0, 0), mat_b, col, segs=(10, 8)))
    elif kind == "sonar":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_cupped_petal(f"{prefix}_ear_{side}", (sx * 0.145, 0.02, 0.455), 0.210, 0.165, 0.060, (6, sx * 24, 0), 0.24, mat_a, col, segs=(12, 8)))
            parts.append(a02.build_cupped_petal(f"{prefix}_ein_{side}", (sx * 0.145, -0.014, 0.464), 0.155, 0.105, 0.028, (6, sx * 24, 0), 0.18, mat_b, col, segs=(10, 8)))
    elif kind == "crystal_horns":
        # Thicker, gently curved translucent violet crystal horns
        for side, sx in (("l", -1), ("r", 1)):
            pts = [
                Vector((sx * 0.132, -0.015, 0.462)),
                Vector((sx * 0.155, -0.022, 0.525)),
                Vector((sx * 0.142, -0.026, 0.585)),
                Vector((sx * 0.118, -0.022, 0.625)),
            ]
            parts.append(a02.build_watertight_tube(f"{prefix}_ch_{side}", pts, [0.048, 0.040, 0.028, 0.018], mat_a, col, n_rad=8, cap_rings=2, smooth=True))
    return parts


def make_wings(prefix, kind, col, mat_a, mat_b=None):
    parts = []
    if kind == "nub":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_cupped_petal(f"{prefix}_w_{side}", (sx * 0.215, 0.02, 0.305), 0.155, 0.125, 0.054, (8, sx * 96, 0), 0.10, mat_a, col, segs=(12, 8)))
    elif kind == "scallop":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_arched_bat_wing(f"{prefix}_w_{side}", (sx * 0.218, 0.02, 0.295), 0.220, 0.205, 0.048, (8, 0, 0), mat_a, col, side_sign=sx))
    elif kind == "wave":
        # Sculpted curved double-loop C-scroll aqua wave wings
        for side, sx in (("l", -1), ("r", 1)):
            p1 = [Vector((sx * 0.215, 0.02, 0.335)), Vector((sx * 0.335, 0.01, 0.385)), Vector((sx * 0.385, 0.01, 0.315)), Vector((sx * 0.335, 0.01, 0.265)), Vector((sx * 0.285, 0.01, 0.295))]
            p2 = [Vector((sx * 0.215, 0.02, 0.255)), Vector((sx * 0.315, 0.01, 0.225)), Vector((sx * 0.345, 0.01, 0.165)), Vector((sx * 0.285, 0.01, 0.145))]
            parts.append(a02.build_watertight_tube(f"{prefix}_wv1_{side}", p1, [0.042, 0.040, 0.036, 0.028, 0.022], mat_a, col, n_rad=10, cap_rings=2))
            parts.append(a02.build_watertight_tube(f"{prefix}_wv2_{side}", p2, [0.036, 0.032, 0.026, 0.020], mat_a, col, n_rad=10, cap_rings=2))
    elif kind == "moth":
        # Plush rounded double-lobe moth wings with warm tan eye-spots
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_rounded_butterfly_wing(f"{prefix}_w_{side}", (sx * 0.218, 0.02, 0.305), 0.275, 0.195, 0.205, 0.148, 0.048, (8, 0, 0), mat_a, col, side_sign=sx))
            if mat_b:
                parts.append(a02.build_uv_blob(f"{prefix}_wsu_{side}", (sx * 0.335, -0.010, 0.345), (0.048, 0.014, 0.044), (0, 0, 0), mat_b, col, segs=(12, 8)))
                parts.append(a02.build_uv_blob(f"{prefix}_wsl_{side}", (sx * 0.305, -0.010, 0.215), (0.034, 0.012, 0.032), (0, 0, 0), mat_b, col, segs=(10, 8)))
    elif kind == "bat_web":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_arched_bat_wing(f"{prefix}_w_{side}", (sx * 0.218, 0.02, 0.310), 0.300, 0.260, 0.046, (8, 0, 0), mat_a, col, side_sign=sx))
    elif kind == "eclipse_bat":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_arched_bat_wing(f"{prefix}_w_{side}", (sx * 0.218, 0.02, 0.310), 0.310, 0.265, 0.046, (8, 0, 0), mat_a, col, side_sign=sx))
            if mat_b:
                parts.append(a02.build_uv_blob(f"{prefix}_wc_{side}", (sx * 0.355, -0.014, 0.325), (0.038, 0.014, 0.054), (0, 0, 0), mat_b, col, segs=(10, 8)))
                parts.append(a02.build_uv_blob(f"{prefix}_ws_{side}", (sx * 0.315, -0.014, 0.245), (0.022, 0.012, 0.022), (0, 0, 0), mat_b, col, segs=(8, 6)))
    elif kind == "fairy":
        # LARGE rounded soft-curved double-lobe butterfly crystalline wings (Legendary Nyxora!)
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_rounded_butterfly_wing(f"{prefix}_w_{side}", (sx * 0.215, 0.02, 0.310), 0.315, 0.215, 0.215, 0.155, 0.048, (8, 0, 0), mat_a, col, side_sign=sx, hex_bot="#65A5AD", hex_top="#D9C4E6"))
    return parts


def make_tail(prefix, kind, col, mat):
    if kind == "bob":
        return [a02.build_uv_blob(f"{prefix}_tail", (0.0, 0.228, 0.180), (0.068, 0.068, 0.068), (0, 0, 0), mat, col, segs=(12, 8))]
    elif kind == "swirl_tail":
        pts, rads = [], []
        for i in range(16):
            t = i / 15.0
            ang = t * 1.55 * math.pi
            r = 0.068 * (1.0 - 0.36 * t)
            pts.append(Vector((0.0, 0.235 + r * math.sin(ang), 0.205 + 0.05 - r * math.cos(ang))))
            rads.append(0.032 * (1.0 - 0.36 * t))
        return [a02.build_watertight_tube(f"{prefix}_tail", pts, rads, mat, col, n_rad=10, cap_rings=2)]
    elif kind == "crystal_drop":
        pts = [Vector((0.0, 0.215, 0.195)), Vector((0.08, 0.305, 0.215))]
        t = a02.build_watertight_tube(f"{prefix}_tstem", pts, [0.020, 0.014], mat, col, n_rad=8, cap_rings=2)
        d = a02.build_rounded_crystal_ear(f"{prefix}_tdrop", (0.08, 0.315, 0.205), 0.145, 0.082, 0.068, (76, 18, 0), mat, col, "#65A5AD", "#D9C4E6", sides=6)
        return [t, d]
    return []


def build_parts():
    specs = [
        ("ears", "ears_cat", lambda c: make_ears("p", "cat", c, a02.make_a02_mat("M_Ec", "#C8BCE8"), a02.make_a02_mat("M_Eci", "#EDB5C9"))),
        ("ears", "ears_antennae", lambda c: make_ears("p", "antennae", c, a02.make_a02_mat("M_Ea", "#C8A47C"), a02.make_a02_mat("M_Eab", "#F0E5CB"))),
        ("ears", "ears_sonar", lambda c: make_ears("p", "sonar", c, a02.make_a02_mat("M_Es", "#AFC3E8", "satin_vinyl"), a02.make_a02_mat("M_Esi", "#DAD5F1"))),
        ("ears", "ears_crystal_horns", lambda c: make_ears("p", "crystal_horns", c, a02.make_a02_mat("M_Ech", "#D9C4E6", "iridescent_crystal"), None)),
        ("wings", "wings_scallop", lambda c: make_wings("p", "scallop", c, a02.make_a02_mat("M_Ws", "#82C4C0"))),
        ("wings", "wings_moth", lambda c: make_wings("p", "moth", c, a02.make_a02_mat("M_Wm", "#F0E5CB", "velvet_vinyl"), a02.make_a02_mat("M_Wms", "#C8A47C"))),
        ("wings", "wings_bat_web", lambda c: make_wings("p", "bat_web", c, a02.make_a02_mat("M_Wb", "#694F82"))),
        ("wings", "wings_fairy", lambda c: make_wings("p", "fairy", c, a02.make_vcol_a02_mat("M_Wf", "iridescent_crystal"))),
        ("tails", "tail_swirl", lambda c: make_tail("p", "swirl_tail", c, a02.make_a02_mat("M_Tsw", "#8384AC"))),
        ("tails", "tail_crystal_drop", lambda c: make_tail("p", "crystal_drop", c, a02.make_a02_mat("M_Tcd", "#D9C4E6", "iridescent_crystal"))),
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
    body.data.materials.clear()
    body.data.materials.append(a02.make_a02_mat(f"Mat_{vid}_Body", v["body_hex"], v["body_preset"], tex_p))
    mat_feet = a02.make_a02_mat(f"Mat_{vid}_Feet", v["feet_hex"], "matte_vinyl")
    mat_chk = a02.make_a02_mat(f"Mat_{vid}_Cheek", v["cheek_hex"], "matte_vinyl")
    mat_ink = a02.make_a02_mat(f"Mat_{vid}_Ink", "#3D2520", "glossy_eye_ink")
    mat_w = a02.make_a02_mat(f"Mat_{vid}_White", "#FFFFFF", "eye_catchlight")
    mat_er = a02.make_a02_mat(f"Mat_{vid}_EyeR", v["eye_r_hex"], "glossy_eye_ink") if v["eye_r_hex"] else None
    parts = [body]
    for k, o in base.items():
        if k.startswith("foot"):
            o.data.materials.clear()
            o.data.materials.append(mat_feet)
            parts.append(o)

    bpy.context.view_layer.update()
    bvh = cs.make_body_bvh(body)
    parts.extend(a02.build_face(vid, bvh, col, mat_ink, mat_w, mat_chk, FACE_CFG, v["expr"], mat_eye_r=mat_er))

    ep = "iridescent_crystal" if v["ear_kind"] == "crystal_horns" else ("satin_vinyl" if v["ear_kind"] == "sonar" else "matte_vinyl")
    parts.extend(make_ears(vid, v["ear_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Ear", v["ear_hex"], ep), a02.make_a02_mat(f"Mat_{vid}_EarIn", v["ear_in"], "matte_vinyl")))
    if v["wing_kind"] == "fairy":
        parts.extend(make_wings(vid, "fairy", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Wing", "iridescent_crystal")))
    else:
        wp = "velvet_vinyl" if v["wing_kind"] == "moth" else ("satin_vinyl" if v["wing_kind"] in ("wave", "eclipse_bat") else "matte_vinyl")
        mb = a02.make_a02_mat(f"Mat_{vid}_WingIn", v["wing_in"], "satin_vinyl") if "wing_in" in v else None
        parts.extend(make_wings(vid, v["wing_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Wing", v["wing_hex"], wp), mb))
    if v["tail_kind"]:
        tp = "iridescent_crystal" if v["tail_kind"] == "crystal_drop" else "matte_vinyl"
        parts.extend(make_tail(vid, v["tail_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Tail", v["tail_hex"], tp)))

    sockets = [
        cs.add_socket("socket_head_top", (0, 0, 0.502), root, col),
        cs.add_socket("socket_ear_l", (-0.138, -0.055, 0.455), root, col),
        cs.add_socket("socket_ear_r", (0.138, -0.055, 0.455), root, col),
        cs.add_socket("socket_wing_l", (-0.221, 0.02, 0.295), root, col),
        cs.add_socket("socket_wing_r", (0.221, 0.02, 0.295), root, col),
        cs.add_socket("socket_face_center", (0, -0.215, 0.290), root, col),
        cs.add_socket("socket_tail_root", (0, 0.215, 0.180), root, col),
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

    center = Vector((0.0, 0.0, 0.30))
    dist = 2.08
    scene = a02.setup_a02_studio(world_hex="#FAF2E8", center=center, samples=40)
    cd = bpy.data.cameras.new("_cam")
    cd.lens = 72
    cam = bpy.data.objects.new("_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    yaw = math.radians(22.0)
    renders = {}
    for vn, (rx, ry, smp, loc) in {
        "three-quarter": (720, 720, 40, (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.22)),
        "front": (480, 480, 26, (0.0, -dist, center.z + 0.06)),
        "side": (480, 480, 26, (dist, 0.0, center.z + 0.06)),
        "rear": (480, 480, 26, (0.0, dist, center.z + 0.08)),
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
    recipe = {"boardId": vid, "slug": slug, "name": v["name"], "family": FAMILY, "rarity": v["rarity"], "status": "provisional", "baseModel": f"assets/creature/{FAMILY}/{FAMILY}-source.glb", "palette": v["palette"], "materialPreset": v["body_preset"], "bodyTexture": f"assets/creature/materials/textures/{FAMILY}/{v['body_tex']}" if v["body_tex"] else None, "parts": {"ears": v["ear_kind"], "wings": v["wing_kind"], "tail": v["tail_kind"], "expression": v["expr"]}, "sourceBlend": os.path.relpath(blend_p, ROOT).replace("\\", "/"), "sourceGlb": os.path.relpath(glb_p, ROOT).replace("\\", "/")}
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
    variants = a02.merge_qa_report(report_path, FAMILY, "A02-Batch-06", VARIANTS, rebuilt, parts, raw)
    with open(os.path.join(RECIPES_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump({"family": FAMILY, "count": len(variants), "recipes": [r["id"] for r in variants]}, fh, indent=2)
    print(MARK + json.dumps({"ok": True, "family": FAMILY, "parts": len(parts), "rebuilt": len(rebuilt), "variants": [{"id": r["id"], "tris": r["total_tris"], "h_cm": r["bounds"]["height_cm"], "qa_pass": r["qa_pass"], "errs": len(r["qa_errors"])} for r in variants]}))


main()
