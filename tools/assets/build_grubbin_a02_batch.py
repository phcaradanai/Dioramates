"""Dioramates A02 Batch 07 — Modular Grubbin Collection Builder (8 Native Variants, Blender 5.3.0).

Reuses immutable A01 anchor assets/creature/grubbin/grubbin-source.glb (body + 2 feet; noses/ears/crests modular).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

SCRIPT = next((a for a in sys.argv if a.endswith("build_grubbin_a02_batch.py")), os.path.join(os.getcwd(), "tools", "assets", "build_grubbin_a02_batch.py"))
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402
import _a02_common as a02  # noqa: E402

qa_dir = os.path.join(ROOT, ".claude", "skills", "blender-asset-qa", "scripts")
if qa_dir not in sys.path:
    sys.path.insert(0, qa_dir)
import qa_check  # noqa: E402

FAMILY = "grubbin"
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", FAMILY)
PARTS_DIR = os.path.join(ROOT, "assets", "creature", "parts", FAMILY)
VARIANTS_DIR = os.path.join(ROOT, "assets", "creature", "variants", FAMILY)
RECIPES_DIR = os.path.join(ROOT, "assets", "creature", "appearance-recipes", FAMILY)
BOARDS_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", FAMILY)
MARK = "@@JSON@@"

FACE_CFG = dict(eye_x=0.105, eye_z=0.258, eye_r=0.022, eye_h=0.024, chk_x=0.175, chk_z=0.205, chk_r=0.044, m_z=0.23, m_w=0.0, m_drop=0.0, m_r=0.006)

VARIANTS = [
    dict(id="GRU-001", slug="original-grubbin", name="Original Grubbin", rarity="common", palette=["#E5CFB5", "#F1B9BD", "#F3E5D3", "#D2B49C"], body_tex=None, body_hex="#E5CFB5", body_preset="matte_vinyl", feet_hex="#F3E5D3", cheek_hex="#F1B9BD", nose_kind="star", nose_hex="#F1B9BD", top_kind=None, expr="no_mouth"),
    dict(id="GRU-002", slug="mudmunch", name="Mudmunch", rarity="common", palette=["#C3A086", "#A98270", "#EAD8C0", "#DCA6A5"], body_tex="T_Grubbin_GRU-002_BaseColor.png", body_hex="#C3A086", body_preset="matte_vinyl", feet_hex="#EAD8C0", cheek_hex="#DCA6A5", nose_kind="heart", nose_hex="#DCA6A5", top_kind=None, expr="no_mouth"),
    dict(id="GRU-003", slug="truffle", name="Truffle", rarity="common", palette=["#DCC5AE", "#B89780", "#F4E7D5", "#E7B2AA"], body_tex="T_Grubbin_GRU-003_BaseColor.png", body_hex="#DCC5AE", body_preset="velvet_vinyl", feet_hex="#F4E7D5", cheek_hex="#E7B2AA", nose_kind="button", nose_hex="#B89780", top_kind="bear_ears", top_hex="#DCC5AE", expr="happy_arc_nomouth"),
    dict(id="GRU-004", slug="fossilump", name="Fossilump", rarity="uncommon", palette=["#E6C7A4", "#BF9278", "#F3E5CF", "#D7A8A0"], body_tex="T_Grubbin_GRU-004_BaseColor.png", body_hex="#E6C7A4", body_preset="matte_vinyl", feet_hex="#F3E5CF", cheek_hex="#D7A8A0", nose_kind="spiral", nose_hex="#BF9278", top_kind="stone_ridge", top_hex="#BF9278", expr="no_mouth"),
    dict(id="GRU-005", slug="geodekin", name="Geodekin", rarity="uncommon", palette=["#B9B1C9", "#968BAD", "#C9D8E9", "#E6D7F3"], body_tex="T_Grubbin_GRU-005_BaseColor.png", body_hex="#B9B1C9", body_preset="matte_vinyl", feet_hex="#C9D8E9", cheek_hex="#E6A9CA", nose_kind="crystal", nose_hex="#C9D8E9", top_kind="amethyst_ridge", top_hex="#C9D8E9", expr="no_mouth"),
    dict(id="GRU-006", slug="terracotta", name="Terracotta", rarity="rare", palette=["#CF9680", "#E7B79B", "#F2E2CC", "#A8B6A0"], body_tex="T_Grubbin_GRU-006_BaseColor.png", body_hex="#CF9680", body_preset="matte_vinyl", feet_hex="#F2E2CC", cheek_hex="#E7B79B", nose_kind="flower", nose_hex="#E7B79B", top_kind="pottery_ears", top_hex="#CF9680", expr="no_mouth"),
    dict(id="GRU-007", slug="jadeling", name="Jadeling", rarity="epic", palette=["#86B9A4", "#B5D7BF", "#609C89", "#F0E4C9"], body_tex="T_Grubbin_GRU-007_BaseColor.png", body_hex="#86B9A4", body_preset="satin_vinyl", feet_hex="#B5D7BF", cheek_hex="#E8A9B2", nose_kind="flower", nose_hex="#609C89", top_kind="jade_ears", top_hex="#609C89", expr="no_mouth"),
    dict(id="GRU-008", slug="royal-amber", name="Royal Amber", rarity="legendary", palette=["#D9A253", "#F1CD87", "#B77D42", "#F7E6C6"], body_tex="T_Grubbin_GRU-008_BaseColor.png", body_hex="#D9A253", body_preset="satin_vinyl", feet_hex="#F7E6C6", cheek_hex="#F1A896", nose_kind="star", nose_hex="#F1CD87", top_kind="amber_crest", top_hex="#F1CD87", expr="no_mouth"),
]


def make_nose(prefix, kind, col, mat, bvh):
    hit, hn, _, _ = bvh.ray_cast(Vector((0.0, -2.0, 0.242)), Vector((0.0, 1.0, 0.0)))
    pos = hit + hn.normalized() * 0.008 if hit else Vector((0.0, -0.255, 0.242))
    if kind == "star":
        sc = 1.15 if prefix.startswith("GRU-008") else 1.0
        parts = [a02.build_uv_blob(f"{prefix}_nc", pos, (0.022 * sc, 0.020 * sc, 0.022 * sc), (0, 0, 0), mat, col, segs=(10, 8))]
        for i in range(5):
            ang = math.radians(i * 72 - 90)
            parts.append(a02.build_uv_blob(f"{prefix}_np{i}", pos + Vector((math.cos(ang) * 0.026 * sc, -0.004, math.sin(ang) * 0.026 * sc)), (0.015 * sc, 0.016 * sc, 0.015 * sc), (0, 0, 0), mat, col, segs=(8, 6)))
        return parts
    elif kind == "heart":
        return [a02.build_uv_blob(f"{prefix}_n", pos, (0.036, 0.018, 0.022), (0, 0, 0), mat, col, segs=(12, 8))]
    elif kind == "button":
        return [a02.build_uv_blob(f"{prefix}_n", pos, (0.028, 0.020, 0.024), (0, 0, 0), mat, col, segs=(12, 8))]
    elif kind == "spiral":
        pts = [pos + Vector((0.024 * (i / 11.0) * math.cos(i * 0.7), -0.008, 0.024 * (i / 11.0) * math.sin(i * 0.7))) for i in range(12)]
        return [a02.build_watertight_tube(f"{prefix}_n", pts, [0.009] * len(pts), mat, col, n_rad=8, cap_rings=2)]
    elif kind == "crystal":
        return [a02.build_crystal_shard(f"{prefix}_n", pos + Vector((0, 0.005, -0.015)), 0.044, 0.022, (-90, 0, 0), mat, col, sides=6)]
    elif kind == "flower":
        parts = [a02.build_uv_blob(f"{prefix}_nc", pos, (0.016, 0.016, 0.016), (0, 0, 0), mat, col, segs=(10, 8))]
        for i in range(5):
            ang = math.radians(i * 72)
            parts.append(a02.build_uv_blob(f"{prefix}_np{i}", pos + Vector((math.cos(ang) * 0.022, -0.004, math.sin(ang) * 0.022)), (0.015, 0.014, 0.015), (0, 0, 0), mat, col, segs=(8, 6)))
        return parts
    return []


def make_top(prefix, kind, col, mat):
    if kind == "bear_ears":
        return [a02.build_uv_blob(f"{prefix}_e_{sx}", (sx * 0.165, -0.02, 0.398), (0.068, 0.048, 0.056), (0, sx * 20, 0), mat, col, segs=(12, 8)) for sx in (-1, 1)]
    elif kind == "pottery_ears":
        return [a02.build_cupped_petal(f"{prefix}_e_{sx}", (sx * 0.160, -0.02, 0.365), 0.135, 0.118, 0.056, (4, sx * 24, 0), 0.10, mat, col, segs=(12, 8)) for sx in (-1, 1)]
    elif kind == "stone_ridge":
        return [a02.build_uv_blob(f"{prefix}_r{i}", (0.0, -0.04 + i * 0.11, 0.422 - i * 0.025), (0.082, 0.068, 0.048), (0, 0, 0), mat, col, segs=(12, 8)) for i in range(3)]
    elif kind == "amethyst_ridge":
        # 3x fuller, chunky pastel-lavender & ice-blue crystal cluster formations along back ridge!
        return [
            a02.build_rounded_crystal_ear(f"{prefix}_c0", (0.0, -0.05, 0.398), 0.155, 0.108, 0.088, (-8, 0, 12), mat, col, "#968BAD", "#E6D7F3", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_c1", (0.0, 0.06, 0.390), 0.180, 0.122, 0.098, (8, 0, 0), mat, col, "#968BAD", "#C9D8E9", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_c2", (0.0, 0.16, 0.352), 0.145, 0.102, 0.082, (26, 0, 10), mat, col, "#C9D8E9", "#E6D7F3", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_c3", (-0.095, 0.04, 0.378), 0.140, 0.094, 0.076, (10, -28, 6), mat, col, "#968BAD", "#C9D8E9", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_c4", (0.095, 0.05, 0.374), 0.142, 0.096, 0.078, (12, 28, -6), mat, col, "#968BAD", "#E6D7F3", sides=6),
        ]
    elif kind == "jade_ears":
        # LARGE lush swept-back carved-jade leaf ears
        return [a02.build_leaf_blade(f"{prefix}_je_{sx}", (sx * 0.155, -0.01, 0.372), 0.220, 0.135, 0.042, (44, sx * 52, 0), 0.20, 0.22, mat, col) for sx in (-1, 1)]
    elif kind == "amber_crest":
        # 5 LARGE plump translucent golden-amber mineral fan formations creating a radiant halo!
        return [
            a02.build_rounded_crystal_ear(f"{prefix}_ac0", (0.0, 0.04, 0.398), 0.220, 0.175, 0.082, (24, 0, 0), mat, col, "#B77D42", "#F7E6C6", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_ac1", (-0.12, 0.14, 0.365), 0.195, 0.150, 0.072, (36, -36, 0), mat, col, "#D9A253", "#F7E6C6", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_ac2", (0.12, 0.14, 0.365), 0.195, 0.150, 0.072, (36, 36, 0), mat, col, "#D9A253", "#F7E6C6", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_ac3", (-0.17, 0.22, 0.312), 0.165, 0.128, 0.064, (48, -56, 0), mat, col, "#B77D42", "#F1CD87", sides=6),
            a02.build_rounded_crystal_ear(f"{prefix}_ac4", (0.17, 0.22, 0.312), 0.165, 0.128, 0.064, (48, 56, 0), mat, col, "#B77D42", "#F1CD87", sides=6),
        ]
    return []


def build_parts():
    specs = [
        ("tops", "top_bear_ears", lambda c: make_top("p", "bear_ears", c, a02.make_a02_mat("M_Tbe", "#DCC5AE", "velvet_vinyl"))),
        ("tops", "top_pottery_ears", lambda c: make_top("p", "pottery_ears", c, a02.make_a02_mat("M_Tpe", "#CF9680"))),
        ("tops", "top_amethyst_ridge", lambda c: make_top("p", "amethyst_ridge", c, a02.make_vcol_a02_mat("M_Tar", "translucent_frost_crystal"))),
        ("tops", "top_jade_ears", lambda c: make_top("p", "jade_ears", c, a02.make_a02_mat("M_Tje", "#609C89", "satin_vinyl"))),
        ("tops", "top_amber_crest", lambda c: make_top("p", "amber_crest", c, a02.make_vcol_a02_mat("M_Tac", "translucent_amber"))),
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
    np_mat = "translucent_amber" if vid == "GRU-008" else ("translucent_frost_crystal" if v["nose_kind"] == "crystal" else "satin_vinyl")
    parts.extend(make_nose(vid, v["nose_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Nose", v["nose_hex"], np_mat), bvh))
    if v["top_kind"]:
        if v["top_kind"] == "amber_crest":
            parts.extend(make_top(vid, "amber_crest", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Top", "translucent_amber")))
        elif v["top_kind"] == "amethyst_ridge":
            parts.extend(make_top(vid, "amethyst_ridge", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Top", "translucent_frost_crystal")))
        else:
            tp = "satin_vinyl" if v["top_kind"] == "jade_ears" else "matte_vinyl"
            parts.extend(make_top(vid, v["top_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Top", v["top_hex"], tp)))

    sockets = [
        cs.add_socket("socket_head_top", (0, 0, 0.438), root, col),
        cs.add_socket("socket_snout", (0, -0.255, 0.258), root, col),
        cs.add_socket("socket_face_center", (0, -0.255, 0.258), root, col),
        cs.add_socket("socket_tail_root", (0, 0.265, 0.130), root, col),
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

    center = Vector((0.0, 0.0, 0.25))
    dist = 1.98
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
    recipe = {"boardId": vid, "slug": slug, "name": v["name"], "family": FAMILY, "rarity": v["rarity"], "status": "provisional", "baseModel": f"assets/creature/{FAMILY}/{FAMILY}-source.glb", "palette": v["palette"], "materialPreset": v["body_preset"], "bodyTexture": f"assets/creature/materials/textures/{FAMILY}/{v['body_tex']}" if v["body_tex"] else None, "parts": {"nose": v["nose_kind"], "top": v["top_kind"], "expression": v["expr"]}, "sourceBlend": os.path.relpath(blend_p, ROOT).replace("\\", "/"), "sourceGlb": os.path.relpath(glb_p, ROOT).replace("\\", "/")}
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
    variants = a02.merge_qa_report(report_path, FAMILY, "A02-Batch-07", VARIANTS, rebuilt, parts, raw)
    with open(os.path.join(RECIPES_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump({"family": FAMILY, "count": len(variants), "recipes": [r["id"] for r in variants]}, fh, indent=2)
    print(MARK + json.dumps({"ok": True, "family": FAMILY, "parts": len(parts), "rebuilt": len(rebuilt), "variants": [{"id": r["id"], "tris": r["total_tris"], "h_cm": r["bounds"]["height_cm"], "qa_pass": r["qa_pass"], "errs": len(r["qa_errors"])} for r in variants]}))


main()
