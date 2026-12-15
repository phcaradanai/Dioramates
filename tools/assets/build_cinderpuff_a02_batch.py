"""Dioramates A02 Batch 04 — Modular Cinderpuff Collection Builder (8 Native Variants, Blender 5.3.0).

Reuses immutable A01 anchor assets/creature/cinderpuff/cinderpuff-source.glb (body + 4 feet).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

SCRIPT = next((a for a in sys.argv if a.endswith("build_cinderpuff_a02_batch.py")), os.path.join(os.getcwd(), "tools", "assets", "build_cinderpuff_a02_batch.py"))
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402
import _a02_common as a02  # noqa: E402

qa_dir = os.path.join(ROOT, ".claude", "skills", "blender-asset-qa", "scripts")
if qa_dir not in sys.path:
    sys.path.insert(0, qa_dir)
import qa_check  # noqa: E402

FAMILY = "cinderpuff"
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", FAMILY)
PARTS_DIR = os.path.join(ROOT, "assets", "creature", "parts", FAMILY)
VARIANTS_DIR = os.path.join(ROOT, "assets", "creature", "variants", FAMILY)
RECIPES_DIR = os.path.join(ROOT, "assets", "creature", "appearance-recipes", FAMILY)
BOARDS_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", FAMILY)
MARK = "@@JSON@@"

FACE_CFG = dict(eye_x=0.118, eye_z=0.312, eye_r=0.025, eye_h=0.026, chk_x=0.188, chk_z=0.258, chk_r=0.044, m_z=0.286, m_w=0.032, m_drop=0.015, m_r=0.0068)

VARIANTS = [
    dict(id="CIN-001", slug="original-cinderpuff", name="Original Cinderpuff", rarity="common", palette=["#F4B49A", "#E98E78", "#F9D6A5", "#FFF0DC"], body_tex=None, body_hex="#F4B49A", body_preset="matte_vinyl", feet_hex="#F4B49A", cheek_hex="#E98E78", horn_kind="soft_coral", horn_hex="#E98E78", crest_kind=None, tail_kind=None, expr="open_smile"),
    dict(id="CIN-002", slug="toastie", name="Toastie", rarity="common", palette=["#E9C39C", "#C99872", "#F8E5C7", "#DFA49B"], body_tex="T_Cinderpuff_CIN-002_BaseColor.png", body_hex="#E9C39C", body_preset="matte_vinyl", feet_hex="#E9C39C", cheek_hex="#DFA49B", horn_kind="bun_nubs", horn_hex="#C99872", crest_kind=None, tail_kind="swirl", tail_hex="#E9C39C", expr="happy_arc"),
    dict(id="CIN-003", slug="sootkin", name="Sootkin", rarity="common", palette=["#777783", "#A5A3AE", "#D1C8CE", "#E5B4AA"], body_tex="T_Cinderpuff_CIN-003_BaseColor.png", body_hex="#777783", body_preset="velvet_vinyl", feet_hex="#777783", cheek_hex="#E5B4AA", horn_kind="tiny_nubs", horn_hex="#595563", crest_kind="smoke_swirl", crest_hex="#D1C8CE", tail_kind="puff_cloud", tail_hex="#D1C8CE", expr="happy_d"),
    dict(id="CIN-004", slug="magmellow", name="Magmellow", rarity="uncommon", palette=["#D99D8B", "#B77973", "#F3C18C", "#F8DEBC"], body_tex="T_Cinderpuff_CIN-004_BaseColor.png", body_hex="#D99D8B", body_preset="matte_vinyl", feet_hex="#D99D8B", cheek_hex="#B77973", horn_kind="rock_chunks", horn_hex="#B77973", crest_kind=None, tail_kind="ember_leaf", tail_hex="#D99D8B", expr="cheeky_brows"),
    dict(id="CIN-005", slug="sunflare", name="Sunflare", rarity="uncommon", palette=["#F4D58C", "#E8B56B", "#FFF0C8", "#E9A89D"], body_tex="T_Cinderpuff_CIN-005_BaseColor.png", body_hex="#F4D58C", body_preset="satin_vinyl", feet_hex="#F4D58C", cheek_hex="#E9A89D", horn_kind=None, crest_kind="flame_lobe3", crest_hex="#E8B56B", tail_kind="flame_tail", tail_hex="#E8B56B", expr="happy_d"),
    dict(id="CIN-006", slug="blue-ember", name="Blue Ember", rarity="rare", palette=["#B5C8ED", "#83BBD8", "#D7CCEF", "#E9F5FF"], body_tex="T_Cinderpuff_CIN-006_BaseColor.png", body_hex="#B5C8ED", body_preset="satin_vinyl", feet_hex="#B5C8ED", cheek_hex="#E4B4CE", horn_kind="flame_crystal", horn_hex="#83BBD8", crest_kind="swept_mane", crest_hex="#83BBD8", tail_kind="flame_crystal_tail", tail_hex="#83BBD8", expr="open_smile"),
    dict(id="CIN-007", slug="obsidian", name="Obsidian", rarity="epic", palette=["#595563", "#81788F", "#C89179", "#D8B9AF"], body_tex="T_Cinderpuff_CIN-007_BaseColor.png", body_hex="#595563", body_preset="satin_vinyl", feet_hex="#595563", cheek_hex="#D8B9AF", horn_kind="curved_copper", horn_hex="#C89179", crest_kind="rock_mane", crest_hex="#81788F", tail_kind="copper_flame_tail", tail_hex="#C89179", expr="open_smile"),
    dict(id="CIN-008", slug="solstice", name="Solstice", rarity="legendary", palette=["#FFF0D5", "#EBC98C", "#F6D5C1", "#E5DDF2"], body_tex="T_Cinderpuff_CIN-008_BaseColor.png", body_hex="#FFF0D5", body_preset="iridescent_pearl", feet_hex="#FFF0D5", cheek_hex="#F6D5C1", horn_kind="curved_gold", horn_hex="#EBC98C", crest_kind="aurora_mane", crest_hex="#F6D5C1", tail_kind="aurora_flame_tail", tail_hex="#EBC98C", expr="sleepy_u"),
]


def make_horns(prefix, kind, col, mat):
    parts = []
    if kind in ("soft_coral", "bun_nubs", "tiny_nubs"):
        r0 = 0.056 if kind == "soft_coral" else (0.048 if kind == "bun_nubs" else 0.036)
        h = 0.145 if kind == "soft_coral" else (0.105 if kind == "bun_nubs" else 0.068)
        for side, sx in (("l", -1), ("r", 1)):
            pts = [Vector((sx * 0.145, 0.0, 0.435)), Vector((sx * 0.165, 0.0, 0.435 + h * 0.5)), Vector((sx * 0.155, 0.0, 0.435 + h))]
            parts.append(a02.build_watertight_tube(f"{prefix}_horn_{side}", pts, [r0, r0 * 0.78, r0 * 0.42], mat, col, n_rad=12, cap_rings=2))
    elif kind == "rock_chunks":
        for side, sx in (("l", -1), ("r", 1)):
            parts.append(a02.build_rounded_crystal_ear(f"{prefix}_horn_{side}", (sx * 0.148, 0.0, 0.438), 0.165, 0.118, 0.098, (4, sx * 18, 12), mat, col, "#9E645E", "#D99D8B", sides=6))
    elif kind in ("flame_crystal", "curved_copper", "curved_gold"):
        for side, sx in (("l", -1), ("r", 1)):
            pts = [Vector((sx * 0.152, 0.0, 0.435)), Vector((sx * 0.198, -0.01, 0.510)), Vector((sx * 0.206, -0.015, 0.585)), Vector((sx * 0.176, -0.012, 0.642))]
            parts.append(a02.build_watertight_tube(f"{prefix}_horn_{side}", pts, [0.068, 0.056, 0.042, 0.022], mat, col, n_rad=14, cap_rings=3))
    return parts


def make_crest(prefix, kind, col, mat):
    if kind == "smoke_swirl":
        # Broader, fluffier billowing 3-lobe sculpted smoke-cloud crown
        return [
            a02.build_uv_blob(f"{prefix}_sm0", (0.0, -0.01, 0.545), (0.125, 0.105, 0.095), (0, 0, 0), mat, col, segs=(14, 10)),
            a02.build_uv_blob(f"{prefix}_sm1", (-0.115, 0.01, 0.515), (0.095, 0.088, 0.082), (0, 0, 0), mat, col, segs=(12, 8)),
            a02.build_uv_blob(f"{prefix}_sm2", (0.115, 0.01, 0.515), (0.095, 0.088, 0.082), (0, 0, 0), mat, col, segs=(12, 8)),
            a02.build_uv_blob(f"{prefix}_sm3", (0.03, -0.02, 0.625), (0.068, 0.062, 0.058), (0, 0, 0), mat, col, segs=(12, 8)),
        ]
    elif kind == "flame_lobe3":
        # Broader 5-lobe overlapping scalloped golden flame-tuft crown
        return [
            a02.build_cupped_petal(f"{prefix}_c0", (0.0, 0.0, 0.495), 0.215, 0.148, 0.066, (6, 0, 0), 0.08, mat, col, segs=(12, 8)),
            a02.build_cupped_petal(f"{prefix}_c1", (-0.095, 0.006, 0.470), 0.175, 0.125, 0.056, (6, -32, 0), 0.08, mat, col, segs=(10, 8)),
            a02.build_cupped_petal(f"{prefix}_c2", (0.095, 0.006, 0.470), 0.175, 0.125, 0.056, (6, 32, 0), 0.08, mat, col, segs=(10, 8)),
            a02.build_cupped_petal(f"{prefix}_c3", (-0.165, 0.018, 0.440), 0.132, 0.098, 0.048, (8, -56, 0), 0.08, mat, col, segs=(10, 8)),
            a02.build_cupped_petal(f"{prefix}_c4", (0.165, 0.018, 0.440), 0.132, 0.098, 0.048, (8, 56, 0), 0.08, mat, col, segs=(10, 8)),
        ]
    elif kind == "swept_mane":
        return [
            a02.build_flowing_flame_wave(f"{prefix}_m0", [Vector((0.0, -0.04, 0.495)), Vector((0.04, 0.02, 0.615)), Vector((0.10, 0.10, 0.655)), Vector((0.16, 0.16, 0.610))], [0.082, 0.070, 0.048, 0.020], mat, col, scale_xy=(0.85, 1.15)),
            a02.build_flowing_flame_wave(f"{prefix}_m1", [Vector((-0.05, 0.0, 0.485)), Vector((-0.02, 0.06, 0.565)), Vector((0.04, 0.14, 0.595))], [0.064, 0.052, 0.020], mat, col, scale_xy=(0.85, 1.15)),
        ]
    elif kind == "aurora_mane":
        # Lush flowing multi-layered 3-ribbon sculpted flame-wave crown/mane
        return [
            a02.build_flowing_flame_wave(f"{prefix}_m0", [Vector((0.0, -0.05, 0.492)), Vector((0.05, 0.02, 0.635)), Vector((0.12, 0.11, 0.680)), Vector((0.20, 0.17, 0.635))], [0.088, 0.076, 0.054, 0.022], mat, col, hex_bot="#F6D5C1", hex_top="#EBC98C", scale_xy=(0.88, 1.18)),
            a02.build_flowing_flame_wave(f"{prefix}_m1", [Vector((-0.07, -0.01, 0.480)), Vector((-0.02, 0.06, 0.590)), Vector((0.06, 0.15, 0.618)), Vector((0.14, 0.21, 0.568))], [0.070, 0.058, 0.040, 0.018], mat, col, hex_bot="#DCCEEB", hex_top="#FFF0D5", scale_xy=(0.88, 1.15)),
            a02.build_flowing_flame_wave(f"{prefix}_m2", [Vector((0.07, -0.01, 0.480)), Vector((0.12, 0.05, 0.575)), Vector((0.19, 0.12, 0.585)), Vector((0.25, 0.18, 0.525))], [0.066, 0.054, 0.036, 0.018], mat, col, hex_bot="#EBC98C", hex_top="#F6D5C1", scale_xy=(0.88, 1.15)),
        ]
    elif kind == "rock_mane":
        return [
            a02.build_rounded_crystal_ear(f"{prefix}_rm0", (0.0, -0.03, 0.488), 0.195, 0.118, 0.092, (24, 0, 12), mat, col, "#595563", "#81788F", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_rm1", (-0.06, 0.05, 0.465), 0.155, 0.096, 0.076, (38, -22, 8), mat, col, "#595563", "#C89179", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_rm2", (0.06, 0.06, 0.465), 0.165, 0.100, 0.080, (42, 22, -8), mat, col, "#595563", "#81788F", sides=6),
        ]
    return []


def make_tail(prefix, kind, col, mat):
    # Global Cinderpuff tail fix: curve gracefully outward to +X/+Y so EVERY tail silhouette shows at yaw=+24 deg!
    if kind == "swirl":
        pts, rads = [], []
        for i in range(18):
            t = i / 17.0
            ang = t * 1.55 * math.pi
            r = 0.088 * (1.0 - 0.36 * t)
            pts.append(Vector((0.18 + r * math.sin(ang) * 0.72, 0.275 + r * math.sin(ang) * 0.65, 0.245 + 0.06 - r * math.cos(ang))))
            rads.append(0.062 * (1.0 - 0.36 * t))
        return [a02.build_watertight_tube(f"{prefix}_tail", pts, rads, mat, col, n_rad=12, cap_rings=2)]
    elif kind == "puff_cloud":
        return [
            a02.build_uv_blob(f"{prefix}_t0", (0.14, 0.275, 0.205), (0.082, 0.076, 0.076), (0, 0, 0), mat, col, segs=(12, 8)),
            a02.build_uv_blob(f"{prefix}_t1", (0.215, 0.315, 0.255), (0.074, 0.068, 0.068), (0, 0, 0), mat, col, segs=(12, 8)),
            a02.build_uv_blob(f"{prefix}_t2", (0.265, 0.345, 0.320), (0.056, 0.052, 0.052), (0, 0, 0), mat, col, segs=(10, 8)),
        ]
    elif kind == "aurora_flame_tail":
        return [
            a02.build_flowing_flame_wave(
                f"{prefix}_tail",
                [Vector((0.08, 0.265, 0.195)), Vector((0.20, 0.325, 0.245)), Vector((0.27, 0.385, 0.335)), Vector((0.24, 0.425, 0.425))],
                [0.078, 0.084, 0.058, 0.022],
                mat, col, hex_bot="#F6D5C1", hex_top="#EBC98C", scale_xy=(0.86, 1.18),
            )
        ]
    elif kind in ("ember_leaf", "flame_tail", "flame_crystal_tail", "copper_flame_tail"):
        return [
            a02.build_flowing_flame_wave(
                f"{prefix}_tail",
                [Vector((0.08, 0.265, 0.195)), Vector((0.18, 0.320, 0.245)), Vector((0.24, 0.375, 0.325)), Vector((0.22, 0.410, 0.395))],
                [0.072, 0.076, 0.052, 0.020],
                mat, col, scale_xy=(0.86, 1.15),
            )
        ]
    return []


def build_parts():
    specs = [
        ("horns", "horns_soft_coral", lambda c: make_horns("p", "soft_coral", c, a02.make_a02_mat("M_Hsc", "#E98E78"))),
        ("horns", "horns_rock_chunks", lambda c: make_horns("p", "rock_chunks", c, a02.make_a02_mat("M_Hrc", "#B77973"))),
        ("horns", "horns_curved_copper", lambda c: make_horns("p", "curved_copper", c, a02.make_a02_mat("M_Hcp", "#C89179", "metallic_copper"))),
        ("horns", "horns_curved_gold", lambda c: make_horns("p", "curved_gold", c, a02.make_a02_mat("M_Hgd", "#EBC98C", "translucent_amber"))),
        ("crests", "crest_smoke_swirl", lambda c: make_crest("p", "smoke_swirl", c, a02.make_a02_mat("M_Css", "#D1C8CE", "velvet_vinyl"))),
        ("crests", "crest_flame_lobe3", lambda c: make_crest("p", "flame_lobe3", c, a02.make_a02_mat("M_Cfl", "#E8B56B", "satin_vinyl"))),
        ("crests", "crest_rock_mane", lambda c: make_crest("p", "rock_mane", c, a02.make_vcol_a02_mat("M_Crm", "satin_vinyl"))),
        ("crests", "crest_aurora_mane", lambda c: make_crest("p", "aurora_mane", c, a02.make_vcol_a02_mat("M_Cam", "iridescent_crystal"))),
        ("tails", "tail_swirl", lambda c: make_tail("p", "swirl", c, a02.make_a02_mat("M_Tsw", "#E9C39C"))),
        ("tails", "tail_aurora_flame", lambda c: make_tail("p", "aurora_flame_tail", c, a02.make_vcol_a02_mat("M_Taf", "iridescent_crystal"))),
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

    if v["horn_kind"] == "rock_chunks":
        parts.extend(make_horns(vid, "rock_chunks", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Horn", "matte_vinyl")))
    elif v["horn_kind"]:
        hp = "metallic_copper" if v["horn_kind"] == "curved_copper" else ("translucent_amber" if v["horn_kind"] == "curved_gold" else ("translucent_frost_crystal" if v["horn_kind"] == "flame_crystal" else "matte_vinyl"))
        parts.extend(make_horns(vid, v["horn_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Horn", v["horn_hex"], hp)))
    if v["crest_kind"] == "aurora_mane":
        parts.extend(make_crest(vid, "aurora_mane", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Crest", "iridescent_crystal")))
    elif v["crest_kind"] == "rock_mane":
        parts.extend(make_crest(vid, "rock_mane", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Crest", "satin_vinyl")))
    elif v["crest_kind"]:
        cp = "translucent_frost_crystal" if v["crest_kind"] == "swept_mane" else ("velvet_vinyl" if v["crest_kind"] == "smoke_swirl" else "satin_vinyl")
        parts.extend(make_crest(vid, v["crest_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Crest", v["crest_hex"], cp)))
    if v["tail_kind"] == "aurora_flame_tail":
        parts.extend(make_tail(vid, "aurora_flame_tail", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Tail", "iridescent_crystal")))
    elif v["tail_kind"]:
        tp = "translucent_frost_crystal" if v["tail_kind"] == "flame_crystal_tail" else ("metallic_copper" if v["tail_kind"] == "copper_flame_tail" else "satin_vinyl")
        parts.extend(make_tail(vid, v["tail_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Tail", v["tail_hex"], tp)))

    sockets = [
        cs.add_socket("socket_head_top", (0, 0, 0.531), root, col),
        cs.add_socket("socket_horn_l", (-0.145, 0, 0.455), root, col),
        cs.add_socket("socket_horn_r", (0.145, 0, 0.455), root, col),
        cs.add_socket("socket_face_center", (0, -0.230, 0.330), root, col),
        cs.add_socket("socket_tail_root", (0, 0.240, 0.180), root, col),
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

    center = Vector((0.0, 0.0, 0.31))
    dist = 2.02
    scene = a02.setup_a02_studio(world_hex="#FAF2E8", center=center, samples=40)
    cd = bpy.data.cameras.new("_cam")
    cd.lens = 72
    cam = bpy.data.objects.new("_cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    yaw = math.radians(24.0)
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
    recipe = {"boardId": vid, "slug": slug, "name": v["name"], "family": FAMILY, "rarity": v["rarity"], "status": "provisional", "baseModel": f"assets/creature/{FAMILY}/{FAMILY}-source.glb", "palette": v["palette"], "materialPreset": v["body_preset"], "bodyTexture": f"assets/creature/materials/textures/{FAMILY}/{v['body_tex']}" if v["body_tex"] else None, "parts": {"horns": v["horn_kind"], "crest": v["crest_kind"], "tail": v["tail_kind"], "expression": v["expr"]}, "sourceBlend": os.path.relpath(blend_p, ROOT).replace("\\", "/"), "sourceGlb": os.path.relpath(glb_p, ROOT).replace("\\", "/")}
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
    variants = a02.merge_qa_report(report_path, FAMILY, "A02-Batch-04", VARIANTS, rebuilt, parts, raw)
    with open(os.path.join(RECIPES_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump({"family": FAMILY, "count": len(variants), "recipes": [r["id"] for r in variants]}, fh, indent=2)
    print(MARK + json.dumps({"ok": True, "family": FAMILY, "parts": len(parts), "rebuilt": len(rebuilt), "variants": [{"id": r["id"], "tris": r["total_tris"], "h_cm": r["bounds"]["height_cm"], "qa_pass": r["qa_pass"], "errs": len(r["qa_errors"])} for r in variants]}))


main()
