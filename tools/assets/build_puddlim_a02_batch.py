"""Dioramates A02 Batch 03 — Modular Puddlim Collection Builder (9 Native Variants, Blender 5.3.0).

Reuses immutable A01 anchor assets/creature/puddlim/puddlim-source.glb (body + 4 feet; tails/fins/horns modular).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

SCRIPT = next((a for a in sys.argv if a.endswith("build_puddlim_a02_batch.py")), os.path.join(os.getcwd(), "tools", "assets", "build_puddlim_a02_batch.py"))
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402
import _a02_common as a02  # noqa: E402

qa_dir = os.path.join(ROOT, ".claude", "skills", "blender-asset-qa", "scripts")
if qa_dir not in sys.path:
    sys.path.insert(0, qa_dir)
import qa_check  # noqa: E402

FAMILY = "puddlim"
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", FAMILY)
PARTS_DIR = os.path.join(ROOT, "assets", "creature", "parts", FAMILY)
VARIANTS_DIR = os.path.join(ROOT, "assets", "creature", "variants", FAMILY)
RECIPES_DIR = os.path.join(ROOT, "assets", "creature", "appearance-recipes", FAMILY)
BOARDS_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", FAMILY)
MARK = "@@JSON@@"

FACE_CFG = dict(eye_x=0.105, eye_z=0.222, eye_r=0.022, eye_h=0.026, chk_x=0.155, chk_z=0.175, chk_r=0.036, m_z=0.200, m_w=0.030, m_drop=0.014, m_r=0.0064)

VARIANTS = [
    dict(id="PUD-001", slug="original-puddlim", name="Original Puddlim", rarity="common", palette=["#B5DFE6", "#E1F3F1", "#83BBCB", "#ECA9B4"], body_tex=None, body_hex="#B5DFE6", body_preset="matte_vinyl", feet_hex="#B5DFE6", cheek_hex="#ECA9B4", tail_kind="paddle", tail_hex="#B5DFE6", head_kind=None, side_kind=None, expr="open_smile"),
    dict(id="PUD-002", slug="pebble", name="Pebble", rarity="common", palette=["#D5D0C7", "#B5B9BD", "#F0E5D5", "#DDAE9F"], body_tex="T_Puddlim_PUD-002_BaseColor.png", body_hex="#D5D0C7", body_preset="matte_vinyl", feet_hex="#F0E5D5", cheek_hex="#DDAE9F", tail_kind="paddle", tail_hex="#D5D0C7", head_kind="stone_nubs", head_hex="#B5B9BD", side_kind=None, expr="open_smile"),
    dict(id="PUD-003", slug="lilypad", name="Lilypad", rarity="common", palette=["#BCD8AE", "#87B59A", "#E5F0D6", "#E8B6BA"], body_tex="T_Puddlim_PUD-003_BaseColor.png", body_hex="#BCD8AE", body_preset="matte_vinyl", feet_hex="#E5F0D6", cheek_hex="#E8B6BA", tail_kind="lilypad", tail_hex="#87B59A", head_kind="sprout", head_hex="#87B59A", side_kind=None, expr="happy_arc"),
    dict(id="PUD-004", slug="axolumi", name="Axolumi", rarity="uncommon", palette=["#F1C9D5", "#D99EB5", "#FFF0E9", "#C9B7E5"], body_tex="T_Puddlim_PUD-004_BaseColor.png", body_hex="#F1C9D5", body_preset="satin_vinyl", feet_hex="#FFF0E9", cheek_hex="#D99EB5", tail_kind="frill_tail", tail_hex="#D99EB5", head_kind=None, side_kind="axolotl_gills", side_hex="#D99EB5", expr="happy_d"),
    dict(id="PUD-005", slug="blue-lagoon", name="Blue Lagoon", rarity="uncommon", palette=["#90D5D2", "#65B6C3", "#DDF3ED", "#F2B0A8"], body_tex="T_Puddlim_PUD-005_BaseColor.png", body_hex="#90D5D2", body_preset="satin_vinyl", feet_hex="#DDF3ED", cheek_hex="#F2B0A8", tail_kind="whale_tail", tail_hex="#65B6C3", head_kind="dorsal_fin", head_hex="#65B6C3", side_kind=None, expr="open_smile"),
    dict(id="PUD-006", slug="coralfin", name="Coralfin", rarity="rare", palette=["#F1BEAD", "#DB9089", "#FFF0DB", "#B7D9CF"], body_tex="T_Puddlim_PUD-006_BaseColor.png", body_hex="#F1BEAD", body_preset="matte_vinyl", feet_hex="#FFF0DB", cheek_hex="#DB9089", tail_kind="fan_tail", tail_hex="#DB9089", head_kind="coral_antlers", head_hex="#DB9089", side_kind="fan_fins", side_hex="#F1BEAD", expr="open_smile"),
    dict(id="PUD-007", slug="jellydrop", name="Jellydrop", rarity="rare", palette=["#D1D8EF", "#B5BCE4", "#E9D9EF", "#EAF6F8"], body_tex="T_Puddlim_PUD-007_BaseColor.png", body_hex="#D1D8EF", body_preset="pearl_satin", feet_hex="#B5BCE4", cheek_hex="#E9D9EF", tail_kind="bubble_tail", tail_hex="#EAF6F8", head_kind=None, side_kind="dewdrop_fins", side_hex="#EAF6F8", expr="sleepy_u"),
    dict(id="PUD-008", slug="tidehorn", name="Tidehorn", rarity="epic", palette=["#A4D3CB", "#6CA9AB", "#F2E8D2", "#BDC9E5"], body_tex="T_Puddlim_PUD-008_BaseColor.png", body_hex="#A4D3CB", body_preset="satin_vinyl", feet_hex="#F2E8D2", cheek_hex="#EFAAB0", tail_kind="wave_curl", tail_hex="#6CA9AB", head_kind="nautilus_horns", head_hex="#F2E8D2", side_kind="dorsal_ridge", side_hex="#6CA9AB", expr="open_smile"),
    dict(id="PUD-009", slug="pearlescent", name="Pearlescent", rarity="legendary", palette=["#E7EEF2", "#B6DED8", "#D7C8EB", "#F5E7CD"], body_tex="T_Puddlim_PUD-009_BaseColor.png", body_hex="#E7EEF2", body_preset="iridescent_pearl", feet_hex="#D7C8EB", cheek_hex="#ECC0D8", tail_kind="shell_tail", tail_hex="#D7C8EB", head_kind="pearl_buds", head_hex="#F5E7CD", side_kind="pearl_fins", side_hex="#B6DED8", expr="sleepy_u"),
]


def make_tail(prefix, kind, col, mat):
    # Global Puddlim tail fix: body rear extends to y=+0.325 m, so mount all tails at y=0.325..0.370!
    if kind == "paddle":
        return [a02.build_uv_blob(f"{prefix}_tail", (0.0, 0.365, 0.235), (0.095, 0.125, 0.085), (14, 0, 0), mat, col, segs=(16, 12))]
    elif kind == "lilypad":
        return [a02.build_leaf_blade(f"{prefix}_tail", (0.0, 0.330, 0.220), 0.265, 0.225, 0.048, (68, 0, 0), 0.14, 0.26, mat, col)]
    elif kind == "frill_tail":
        return [a02.build_scalloped_fan(f"{prefix}_tail", (0.0, 0.335, 0.220), 0.265, 0.245, 0.056, 5, (68, 0, 0), mat, col)]
    elif kind == "whale_tail":
        return [
            a02.build_cupped_petal(f"{prefix}_tl", (-0.015, 0.345, 0.235), 0.235, 0.148, 0.054, (64, -36, 0), 0.10, mat, col, segs=(12, 8)),
            a02.build_cupped_petal(f"{prefix}_tr", (0.015, 0.345, 0.235), 0.235, 0.148, 0.054, (64, 36, 0), 0.10, mat, col, segs=(12, 8)),
        ]
    elif kind == "fan_tail":
        return [a02.build_ribbed_seashell(f"{prefix}_tail", (0.0, 0.335, 0.220), 0.285, 0.255, 0.058, 5, (62, 0, 0), mat, col)]
    elif kind == "shell_tail":
        return [a02.build_ribbed_seashell(f"{prefix}_tail", (0.0, 0.335, 0.225), 0.340, 0.300, 0.072, 7, (58, 0, 0), mat, col, "#CFAEEB", "#9ADEC8")]
    elif kind == "bubble_tail":
        return [
            a02.build_uv_blob(f"{prefix}_tail", (0.0, 0.425, 0.275), (0.135, 0.135, 0.135), (0, 0, 0), mat, col, segs=(18, 12)),
            a02.build_uv_blob(f"{prefix}_tb1", (0.095, 0.405, 0.365), (0.052, 0.052, 0.052), (0, 0, 0), mat, col, segs=(12, 8)),
            a02.build_uv_blob(f"{prefix}_tb2", (-0.085, 0.415, 0.350), (0.044, 0.044, 0.044), (0, 0, 0), mat, col, segs=(12, 8)),
        ]
    elif kind == "wave_curl":
        pts, rads = [], []
        for i in range(18):
            t = i / 17.0
            ang = t * 1.52 * math.pi
            r = 0.112 * (1.0 - 0.38 * t)
            pts.append(Vector((0.0, 0.355 + r * math.sin(ang) * 1.15, 0.265 + 0.07 - r * math.cos(ang))))
            rads.append(0.074 * (1.0 - 0.40 * t))
        return [a02.build_watertight_tube(f"{prefix}_tail", pts, rads, mat, col, n_rad=12, cap_rings=2, scale_xy=(1.0, 0.80))]
    return []


def make_head(prefix, kind, col, mat):
    if kind == "stone_nubs":
        return [a02.build_uv_blob(f"{prefix}_h{sx}", (sx * 0.135, -0.14, 0.375), (0.052, 0.044, 0.042), (0, sx * 22, 0), mat, col, segs=(12, 8)) for sx in (-1, 1)]
    elif kind == "sprout":
        s = a02.build_watertight_tube(f"{prefix}_hs", [Vector((0, -0.16, 0.38)), Vector((0, -0.16, 0.49))], [0.020, 0.016], mat, col, n_rad=10, cap_rings=2)
        l1 = a02.build_leaf_blade(f"{prefix}_hl", (-0.01, -0.16, 0.48), 0.155, 0.092, 0.028, (6, -64, 0), 0.20, 0.16, mat, col)
        l2 = a02.build_leaf_blade(f"{prefix}_hr", (0.01, -0.16, 0.48), 0.145, 0.088, 0.026, (6, 62, 0), 0.20, 0.16, mat, col)
        return [s, l1, l2]
    elif kind == "dorsal_fin":
        return [a02.build_cupped_petal(f"{prefix}_dfin", (0.0, -0.02, 0.382), 0.180, 0.185, 0.052, (-28, 0, 90), 0.04, mat, col, segs=(12, 8))]
    elif kind == "coral_antlers":
        parts = []
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_watertight_tube(f"{prefix}_c1_{side}", [Vector((sx * 0.105, -0.14, 0.365)), Vector((sx * 0.150, -0.13, 0.485)), Vector((sx * 0.185, -0.12, 0.575))], [0.036, 0.030, 0.022], mat, col, n_rad=10, cap_rings=2))
            parts.append(a02.build_watertight_tube(f"{prefix}_c2_{side}", [Vector((sx * 0.140, -0.13, 0.455)), Vector((sx * 0.220, -0.12, 0.515))], [0.026, 0.020], mat, col, n_rad=8, cap_rings=2))
            parts.append(a02.build_watertight_tube(f"{prefix}_c3_{side}", [Vector((sx * 0.155, -0.12, 0.505)), Vector((sx * 0.115, -0.12, 0.575))], [0.022, 0.018], mat, col, n_rad=8, cap_rings=2))
        return parts
    elif kind == "nautilus_horns":
        parts = []
        for side, sx in (("l", -1), ("r", 1)):
            pts, rads = [], []
            for i in range(16):
                t = i / 15.0
                ang = t * 1.80 * math.pi
                r = 0.078 * (1.0 - 0.50 * t)
                pts.append(Vector((sx * 0.128, -0.145 + r * math.cos(ang), 0.422 + r * math.sin(ang))))
                rads.append(0.052 * (1.0 - 0.58 * t))
            parts.append(a02.build_watertight_tube(f"{prefix}_nh_{side}", pts, rads, mat, col, n_rad=10, cap_rings=2))
        return parts
    elif kind == "pearl_buds":
        return [a02.build_uv_blob(f"{prefix}_pb_{sx}", (sx * 0.095, -0.16, 0.428), (0.054, 0.054, 0.054), (0, 0, 0), mat, col, segs=(14, 10)) for sx in (-1, 1)]
    return []


def make_sides(prefix, kind, col, mat):
    if kind == "axolotl_gills":
        # 3 distinct feathery horizontal pink gill stalks projecting cleanly to x=+-0.35!
        parts = []
        for side, sx in (("l", -1), ("r", 1)):
            for i, (ang_deg, dz, dy) in enumerate(((24, 0.055, -0.01), (0, 0.0, 0.005), (-24, -0.050, 0.018))):
                ar = math.radians(ang_deg)
                p0 = Vector((sx * 0.210, -0.12 + dy, 0.250 + dz * 0.65))
                p1 = Vector((sx * (0.285 + 0.015 * math.cos(ar)), -0.11 + dy, 0.250 + dz + 0.032 * math.sin(ar)))
                p2 = Vector((sx * (0.345 + 0.010 * math.cos(ar)), -0.10 + dy, 0.250 + dz + 0.060 * math.sin(ar)))
                parts.append(a02.build_watertight_tube(f"{prefix}_g_{side}_{i}", [p0, p1, p2], [0.022, 0.020, 0.014], mat, col, n_rad=10, cap_rings=2))
                parts.append(a02.build_uv_blob(f"{prefix}_gt_{side}_{i}", p2, (0.024, 0.020, 0.022), (0, 0, 0), mat, col, segs=(10, 8)))
        return parts
    elif kind == "fan_fins":
        return [a02.build_ribbed_seashell(f"{prefix}_f_{sx}", (sx * 0.228, -0.08, 0.185), 0.165, 0.155, 0.038, 5, (12, sx * 76, sx * -18), mat, col) for sx in (-1, 1)]
    elif kind == "pearl_fins":
        return [a02.build_ribbed_seashell(f"{prefix}_f_{sx}", (sx * 0.228, -0.08, 0.185), 0.175, 0.165, 0.044, 5, (12, sx * 76, sx * -18), mat, col, "#CFAEEB", "#9ADEC8") for sx in (-1, 1)]
    elif kind == "dewdrop_fins":
        return [a02.build_cupped_petal(f"{prefix}_df_{sx}", (sx * 0.225, -0.06, 0.195), 0.165, 0.105, 0.052, (18, sx * 124, 0), 0.06, mat, col, segs=(12, 8)) for sx in (-1, 1)]
    elif kind == "dorsal_ridge":
        return [a02.build_cupped_petal(f"{prefix}_ridge", (0.0, 0.04, 0.388), 0.115, 0.205, 0.044, (-20, 0, 90), 0.02, mat, col, segs=(12, 8))]
    return []


def build_parts():
    specs = [
        ("tails", "tail_lilypad", lambda c: make_tail("p", "lilypad", c, a02.make_a02_mat("M_Tlp", "#87B59A"))),
        ("tails", "tail_frill", lambda c: make_tail("p", "frill_tail", c, a02.make_a02_mat("M_Tfr", "#D99EB5", "satin_vinyl"))),
        ("tails", "tail_whale", lambda c: make_tail("p", "whale_tail", c, a02.make_a02_mat("M_Twh", "#65B6C3", "satin_vinyl"))),
        ("tails", "tail_fan", lambda c: make_tail("p", "fan_tail", c, a02.make_a02_mat("M_Tfn", "#DB9089"))),
        ("tails", "tail_bubble", lambda c: make_tail("p", "bubble_tail", c, a02.make_a02_mat("M_Tbb", "#EAF6F8", "translucent_frost_crystal"))),
        ("tails", "tail_wave_curl", lambda c: make_tail("p", "wave_curl", c, a02.make_a02_mat("M_Twc", "#6CA9AB", "satin_vinyl"))),
        ("tails", "tail_shell", lambda c: make_tail("p", "shell_tail", c, a02.make_vcol_a02_mat("M_Tsh", "iridescent_crystal"))),
        ("heads", "head_coral_antlers", lambda c: make_head("p", "coral_antlers", c, a02.make_a02_mat("M_Hca", "#DB9089"))),
        ("heads", "head_nautilus_horns", lambda c: make_head("p", "nautilus_horns", c, a02.make_a02_mat("M_Hnh", "#F2E8D2", "satin_vinyl"))),
        ("sides", "side_axolotl_gills", lambda c: make_sides("p", "axolotl_gills", c, a02.make_a02_mat("M_Sag", "#D99EB5", "satin_vinyl"))),
        ("sides", "side_pearl_fins", lambda c: make_sides("p", "pearl_fins", c, a02.make_vcol_a02_mat("M_Spf", "iridescent_crystal"))),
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
    parts = [body]
    for k, o in base.items():
        if k.startswith("foot"):
            o.data.materials.clear()
            o.data.materials.append(mat_feet)
            parts.append(o)

    bpy.context.view_layer.update()
    bvh = cs.make_body_bvh(body)
    parts.extend(a02.build_face(vid, bvh, col, mat_ink, mat_w, mat_chk, FACE_CFG, v["expr"]))

    if v["tail_kind"] == "shell_tail":
        parts.extend(make_tail(vid, "shell_tail", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Tail", "iridescent_crystal")))
    else:
        tp = "translucent_frost_crystal" if v["tail_kind"] == "bubble_tail" else ("satin_vinyl" if v["body_preset"] in ("satin_vinyl", "pearl_satin") else "matte_vinyl")
        parts.extend(make_tail(vid, v["tail_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Tail", v["tail_hex"], tp)))
    if v["head_kind"]:
        hp = "pearl_satin" if v["head_kind"] == "pearl_buds" else ("satin_vinyl" if v["head_kind"] in ("nautilus_horns", "dorsal_fin") else "matte_vinyl")
        parts.extend(make_head(vid, v["head_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Head", v["head_hex"], hp)))
    if v["side_kind"]:
        if v["side_kind"] == "pearl_fins":
            parts.extend(make_sides(vid, "pearl_fins", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Side", "iridescent_crystal")))
        else:
            sp = "translucent_frost_crystal" if v["side_kind"] == "dewdrop_fins" else "satin_vinyl"
            parts.extend(make_sides(vid, v["side_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Side", v["side_hex"], sp)))

    sockets = [
        cs.add_socket("socket_head_top", (0, -0.19, 0.414), root, col),
        cs.add_socket("socket_back_center", (0, -0.04, 0.414), root, col),
        cs.add_socket("socket_face_center", (0, -0.405, 0.214), root, col),
        cs.add_socket("socket_tail_root", (0, 0.285, 0.235), root, col),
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

    center = Vector((0.0, 0.05, 0.24))
    dist = 2.05
    scene = a02.setup_a02_studio(world_hex="#FAF2E8", center=center, samples=40)
    cd = bpy.data.cameras.new("_cam")
    cd.lens = 72
    cam = bpy.data.objects.new("_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    yaw = math.radians(40.0)
    renders = {}
    for vn, (rx, ry, smp, loc) in {
        "three-quarter": (720, 720, 40, (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.28)),
        "front": (480, 480, 26, (0.0, -dist, center.z + 0.08)),
        "side": (480, 480, 26, (dist, 0.0, center.z + 0.08)),
        "rear": (480, 480, 26, (0.0, dist, center.z + 0.12)),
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
    recipe = {"boardId": vid, "slug": slug, "name": v["name"], "family": FAMILY, "rarity": v["rarity"], "status": "provisional", "baseModel": f"assets/creature/{FAMILY}/{FAMILY}-source.glb", "palette": v["palette"], "materialPreset": v["body_preset"], "bodyTexture": f"assets/creature/materials/textures/{FAMILY}/{v['body_tex']}" if v["body_tex"] else None, "parts": {"tail": v["tail_kind"], "head": v["head_kind"], "sides": v["side_kind"], "expression": v["expr"]}, "sourceBlend": os.path.relpath(blend_p, ROOT).replace("\\", "/"), "sourceGlb": os.path.relpath(glb_p, ROOT).replace("\\", "/")}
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
    variants = a02.merge_qa_report(report_path, FAMILY, "A02-Batch-03", VARIANTS, rebuilt, parts, raw)
    with open(os.path.join(RECIPES_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump({"family": FAMILY, "count": len(variants), "recipes": [r["id"] for r in variants]}, fh, indent=2)
    print(MARK + json.dumps({"ok": True, "family": FAMILY, "parts": len(parts), "rebuilt": len(rebuilt), "variants": [{"id": r["id"], "tris": r["total_tris"], "h_cm": r["bounds"]["height_cm"], "qa_pass": r["qa_pass"], "errs": len(r["qa_errors"])} for r in variants]}))


main()
