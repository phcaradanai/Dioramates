"""Dioramates A02 Batch 05 — Modular Nimbus Collection Builder (8 Native Variants, Blender 5.3.0).

Reuses immutable A01 anchor assets/creature/nimbus/nimbus-source.glb (body + 2 feet; replaces mouth with watertight capsule arc!).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Vector

SCRIPT = next((a for a in sys.argv if a.endswith("build_nimbus_a02_batch.py")), os.path.join(os.getcwd(), "tools", "assets", "build_nimbus_a02_batch.py"))
ROOT = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), "..", ".."))
sys.path.insert(0, os.path.dirname(SCRIPT))
import _creature_studio as cs  # noqa: E402
import _a02_common as a02  # noqa: E402

qa_dir = os.path.join(ROOT, ".claude", "skills", "blender-asset-qa", "scripts")
if qa_dir not in sys.path:
    sys.path.insert(0, qa_dir)
import qa_check  # noqa: E402

FAMILY = "nimbus"
TEX_DIR = os.path.join(ROOT, "assets", "creature", "materials", "textures", FAMILY)
PARTS_DIR = os.path.join(ROOT, "assets", "creature", "parts", FAMILY)
VARIANTS_DIR = os.path.join(ROOT, "assets", "creature", "variants", FAMILY)
RECIPES_DIR = os.path.join(ROOT, "assets", "creature", "appearance-recipes", FAMILY)
BOARDS_DIR = os.path.join(ROOT, "assets", "creature", "collection-boards", FAMILY)
MARK = "@@JSON@@"

FACE_CFG = dict(eye_x=0.118, eye_z=0.282, eye_r=0.025, eye_h=0.027, chk_x=0.195, chk_z=0.228, chk_r=0.044, m_z=0.256, m_w=0.032, m_drop=0.015, m_r=0.0068)

VARIANTS = [
    dict(id="NIM-001", slug="original-nimbus", name="Original Nimbus", rarity="common", palette=["#F5F7FA", "#D6EAF5", "#A6CBE7", "#EFB9C8"], body_tex=None, body_vcol=("#BBDDF8", "#F8FAFF"), body_preset="matte_vinyl", feet_hex="#A6CBE7", cheek_hex="#EFB9C8", crown_kind=None, side_kind=None, tail_kind=None, expr="open_smile"),
    dict(id="NIM-002", slug="drizzle", name="Drizzle", rarity="common", palette=["#C2D9ED", "#91B4D4", "#E1EEF7", "#D8B5C8"], body_tex="T_Nimbus_NIM-002_BaseColor.png", body_vcol=None, body_hex="#C2D9ED", body_preset="matte_vinyl", feet_hex="#91B4D4", cheek_hex="#E5B2C8", crown_kind=None, side_kind="rain_ears", side_hex="#E1EEF7", tail_kind=None, expr="open_smile"),
    dict(id="NIM-003", slug="peachsky", name="Peachsky", rarity="common", palette=["#F4D1BB", "#EAB4AC", "#F9E5D1", "#DDA2AE"], body_tex="T_Nimbus_NIM-003_BaseColor.png", body_vcol=None, body_hex="#F4D1BB", body_preset="velvet_vinyl", feet_hex="#EAB4AC", cheek_hex="#DDA2AE", crown_kind="swirl_bun", crown_hex="#F4D1BB", side_kind=None, tail_kind=None, expr="happy_arc"),
    dict(id="NIM-004", slug="breezy", name="Breezy", rarity="uncommon", palette=["#C4E3DA", "#B3D7CA", "#EAF3E9", "#D5E4EF"], body_tex="T_Nimbus_NIM-004_BaseColor.png", body_vcol=None, body_hex="#C4E3DA", body_preset="matte_vinyl", feet_hex="#9ABFE0", cheek_hex="#E8B8CA", crown_kind="wind_crest", crown_hex="#C4E3DA", side_kind=None, tail_kind="swirl_tail", tail_hex="#C4E3DA", expr="open_smile"),
    dict(id="NIM-005", slug="thunderbun", name="Thunderbun", rarity="uncommon", palette=["#9290A9", "#B7B5CB", "#EAD69B", "#DDB0C0"], body_tex="T_Nimbus_NIM-005_BaseColor.png", body_vcol=None, body_hex="#9290A9", body_preset="matte_vinyl", feet_hex="#7A7892", cheek_hex="#DDB0C0", crown_kind="bolt_horns", crown_hex="#EAD69B", side_kind=None, tail_kind=None, expr="cheeky_brows"),
    dict(id="NIM-006", slug="haloft", name="Haloft", rarity="rare", palette=["#F8EEDB", "#E7CEA0", "#FFF8EC", "#E9C3B5"], body_tex="T_Nimbus_NIM-006_BaseColor.png", body_vcol=None, body_hex="#F8EEDB", body_preset="satin_vinyl", feet_hex="#E7CEA0", cheek_hex="#E9C3B5", crown_kind="cloud_halo", crown_hex="#F8EEDB", side_kind=None, tail_kind=None, expr="sleepy_u"),
    dict(id="NIM-007", slug="rainbowisp", name="Rainbowisp", rarity="epic", palette=["#E9BCD4", "#F5DDA5", "#B9DED0", "#C6C1E9"], body_tex="T_Nimbus_NIM-007_BaseColor.png", body_vcol=None, body_hex="#E9BCD4", body_preset="pearl_satin", feet_hex="#C6C1E9", cheek_hex="#E9BCD4", crown_kind=None, side_kind=None, tail_kind="rainbow_tail", tail_hex="#F5DDA5", expr="happy_d"),
    dict(id="NIM-008", slug="nebuloom", name="Nebuloom", rarity="legendary", palette=["#C8C8E8", "#DFC4E8", "#AEDBD9", "#F4E7D6"], body_tex="T_Nimbus_NIM-008_BaseColor.png", body_vcol=None, body_hex="#C8C8E8", body_preset="iridescent_pearl", feet_hex="#C8C8E8", cheek_hex="#DFC4E8", crown_kind="nebula_swirl", crown_hex="#C8C8E8", side_kind="crystal_buds", side_hex="#DFC4E8", tail_kind="wisp_tail", tail_hex="#DFC4E8", expr="sleepy_u"),
]


def make_crown(prefix, kind, col, mat):
    if kind == "swirl_bun":
        # Broad, cozy, low coiled cinnamon-roll cloud curl sitting snugly at z=0.50..0.58
        pts, rads = [], []
        for i in range(18):
            t = i / 17.0
            ang = t * 1.85 * math.pi
            r = 0.105 * (1.0 - 0.56 * t)
            pts.append(Vector((r * math.cos(ang), r * math.sin(ang) * 0.55, 0.515 + 0.048 * t)))
            rads.append(0.070 * (1.0 - 0.36 * t))
        return [a02.build_watertight_tube(f"{prefix}_swirl", pts, rads, mat, col, n_rad=12, cap_rings=2)]
    elif kind == "nebula_swirl":
        # Broad, low, plush spiral nebula cloud-wave crown sweeping horizontally across top
        return [
            a02.build_flowing_flame_wave(
                f"{prefix}_nsw0",
                [Vector((-0.14, -0.02, 0.505)), Vector((-0.06, -0.04, 0.585)), Vector((0.06, -0.02, 0.595)), Vector((0.15, 0.02, 0.535)), Vector((0.12, 0.04, 0.495))],
                [0.074, 0.082, 0.074, 0.056, 0.036],
                mat, col, hex_bot="#CFAEEB", hex_top="#9FDCD6", scale_xy=(1.0, 0.88),
            ),
            a02.build_flowing_flame_wave(
                f"{prefix}_nsw1",
                [Vector((-0.04, 0.02, 0.520)), Vector((0.02, 0.0, 0.618)), Vector((0.10, 0.02, 0.605))],
                [0.056, 0.052, 0.026],
                mat, col, hex_bot="#F4E7D6", hex_top="#CFAEEB", scale_xy=(1.0, 0.85),
            ),
        ]
    elif kind == "wind_crest":
        return [
            a02.build_flowing_flame_wave(
                f"{prefix}_wcrest",
                [Vector((-0.12, -0.02, 0.495)), Vector((-0.02, -0.03, 0.585)), Vector((0.10, -0.01, 0.575)), Vector((0.18, 0.01, 0.515))],
                [0.070, 0.078, 0.062, 0.026],
                mat, col, scale_xy=(1.0, 0.85),
            )
        ]
    elif kind == "bolt_horns":
        # Chunkier, softer-beveled lightning horns tucked closer to crown
        parts = []
        for side, sx in (("l", -1), ("r", 1)):
            pts = [Vector((sx * 0.135, 0.0, 0.460)), Vector((sx * 0.175, 0.0, 0.525)), Vector((sx * 0.132, 0.0, 0.550)), Vector((sx * 0.180, 0.0, 0.605))]
            parts.append(a02.build_watertight_tube(f"{prefix}_bolt_{side}", pts, [0.044, 0.042, 0.036, 0.026], mat, col, n_rad=8, cap_rings=2, smooth=False))
        return parts
    elif kind == "cloud_halo":
        # WIDE, FLATTER, tilted golden-cream floating cloud halo ring (total height ~68 cm!)
        pts = []
        n = 28
        tilt = math.radians(18.0)
        for i in range(n + 1):
            ang = 2.0 * math.pi * i / n
            lx = 0.220 * math.cos(ang)
            ly = 0.145 * math.sin(ang)
            z = 0.605 + ly * math.sin(tilt)
            y = ly * math.cos(tilt)
            pts.append(Vector((lx, y, z)))
        return [a02.build_watertight_tube(f"{prefix}_halo", pts, [0.038] * len(pts), mat, col, n_rad=12, cap_rings=0)]
    return []


def make_sides(prefix, kind, col, mat):
    if kind == "rain_ears":
        # Soft drooping glossy teardrop lobes hugging gently downward along upper sides
        return [a02.build_cupped_petal(f"{prefix}_rain_{sx}", (sx * 0.275, -0.01, 0.425), 0.195, 0.125, 0.072, (10, sx * 156, 0), 0.08, mat, col, segs=(12, 8)) for sx in (-1, 1)]
    elif kind == "crystal_buds":
        # Larger integrated pastel crystal clusters on both upper shoulders
        parts = []
        for sx in (-1, 1):
            parts.append(a02.build_rounded_crystal_ear(f"{prefix}_cb1_{sx}", (sx * 0.245, -0.02, 0.405), 0.145, 0.078, 0.068, (4, sx * 24, 0), mat, col, "#CFAEEB", "#9FDCD6", sides=6))
            parts.append(a02.build_rounded_crystal_ear(f"{prefix}_cb2_{sx}", (sx * 0.295, 0.0, 0.365), 0.100, 0.058, 0.052, (8, sx * 42, 0), mat, col, "#9FDCD6", "#F4E7D6", sides=6))
        return parts
    return []


def make_tail(prefix, kind, col, mat):
    if kind == "swirl_tail":
        pts, rads = [], []
        for i in range(18):
            t = i / 17.0
            ang = t * 1.50 * math.pi
            r = 0.095 * (1.0 - 0.36 * t)
            pts.append(Vector((0.365 + r * math.sin(ang) * 1.15, 0.04, 0.265 + 0.06 - r * math.cos(ang))))
            rads.append(0.066 * (1.0 - 0.38 * t))
        return [a02.build_watertight_tube(f"{prefix}_tail", pts, rads, mat, col, n_rad=12, cap_rings=2)]
    elif kind == "wisp_tail":
        # Large sculpted swirling cloud comet tail extending boldly to +X
        return [
            a02.build_flowing_flame_wave(
                f"{prefix}_tail",
                [Vector((0.34, 0.04, 0.225)), Vector((0.46, 0.05, 0.275)), Vector((0.54, 0.04, 0.365)), Vector((0.48, 0.03, 0.425))],
                [0.090, 0.096, 0.068, 0.026],
                mat, col, hex_bot="#CFAEEB", hex_top="#9FDCD6", scale_xy=(1.0, 0.85),
            )
        ]
    elif kind == "rainbow_tail":
        # Smooth, flowing, 3-strand curved sculpted rainbow ribbon tail!
        parts = []
        strands = [
            ("#E9BCD4", 0.08, 0.14),
            ("#F5DDA5", 0.0, 0.06),
            ("#B9DED0", -0.08, -0.02),
        ]
        for i, (hx, dz0, dz1) in enumerate(strands):
            pts = [
                Vector((0.33, 0.04, 0.265 + dz0 * 0.6)),
                Vector((0.44, 0.05, 0.295 + dz0)),
                Vector((0.52, 0.04, 0.265 + dz1)),
                Vector((0.55, 0.03, 0.195 + dz1 * 0.6)),
            ]
            parts.append(a02.build_watertight_tube(f"{prefix}_rt{i}", pts, [0.052, 0.054, 0.046, 0.032], a02.make_a02_mat(f"{prefix}_rm{i}", hx, "pearl_satin"), col, n_rad=12, cap_rings=2))
        return parts
    return []


def build_parts():
    specs = [
        ("crowns", "crown_swirl_bun", lambda c: make_crown("p", "swirl_bun", c, a02.make_a02_mat("M_Csb", "#F4D1BB", "velvet_vinyl"))),
        ("crowns", "crown_wind_crest", lambda c: make_crown("p", "wind_crest", c, a02.make_a02_mat("M_Cwc", "#C4E3DA"))),
        ("crowns", "crown_bolt_horns", lambda c: make_crown("p", "bolt_horns", c, a02.make_a02_mat("M_Cbh", "#EAD69B"))),
        ("crowns", "crown_cloud_halo", lambda c: make_crown("p", "cloud_halo", c, a02.make_a02_mat("M_Cch", "#F8EEDB", "satin_vinyl"))),
        ("crowns", "crown_nebula_swirl", lambda c: make_crown("p", "nebula_swirl", c, a02.make_vcol_a02_mat("M_Cns", "iridescent_pearl"))),
        ("sides", "side_rain_ears", lambda c: make_sides("p", "rain_ears", c, a02.make_a02_mat("M_Sre", "#E1EEF7", "translucent_frost_crystal"))),
        ("sides", "side_crystal_buds", lambda c: make_sides("p", "crystal_buds", c, a02.make_vcol_a02_mat("M_Scb", "iridescent_crystal"))),
        ("tails", "tail_rainbow", lambda c: make_tail("p", "rainbow_tail", c, None)),
        ("tails", "tail_wisp", lambda c: make_tail("p", "wisp_tail", c, a02.make_vcol_a02_mat("M_Twi", "iridescent_pearl"))),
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
    body.data.materials.clear()
    if v["body_vcol"]:
        a02.paint_vertex_gradient(body, v["body_vcol"][0], v["body_vcol"][1], axis="Z")
        body.data.materials.append(a02.make_vcol_a02_mat(f"Mat_{vid}_Body", v["body_preset"]))
    else:
        tex_p = os.path.join(TEX_DIR, v["body_tex"]) if v["body_tex"] else None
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

    if v["crown_kind"] == "nebula_swirl":
        parts.extend(make_crown(vid, "nebula_swirl", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Crown", "iridescent_pearl")))
    elif v["crown_kind"]:
        cp = "satin_vinyl" if v["crown_kind"] == "cloud_halo" else "matte_vinyl"
        parts.extend(make_crown(vid, v["crown_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Crown", v["crown_hex"], cp)))
    if v["side_kind"] == "crystal_buds":
        parts.extend(make_sides(vid, "crystal_buds", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Side", "iridescent_crystal")))
    elif v["side_kind"]:
        parts.extend(make_sides(vid, v["side_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Side", v["side_hex"], "translucent_frost_crystal")))
    if v["tail_kind"] == "wisp_tail":
        parts.extend(make_tail(vid, "wisp_tail", col, a02.make_vcol_a02_mat(f"Mat_{vid}_Tail", "iridescent_pearl")))
    elif v["tail_kind"]:
        parts.extend(make_tail(vid, v["tail_kind"], col, a02.make_a02_mat(f"Mat_{vid}_Tail", v["tail_hex"], "matte_vinyl")))

    sockets = [
        cs.add_socket("socket_head_top", (0, 0, 0.550), root, col),
        cs.add_socket("socket_crown_side", (0.15, 0, 0.450), root, col),
        cs.add_socket("socket_face_center", (0, -0.208, 0.285), root, col),
        cs.add_socket("socket_tail_root", (0, 0.172, 0.200), root, col),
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
    yaw = math.radians(-18.0)
    renders = {}
    for vn, (rx, ry, smp, loc) in {
        "three-quarter": (720, 720, 40, (dist * math.sin(yaw), -dist * math.cos(yaw), center.z + 0.18)),
        "front": (480, 480, 26, (0.0, -dist, center.z + 0.05)),
        "side": (480, 480, 26, (dist, 0.0, center.z + 0.05)),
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
    recipe = {"boardId": vid, "slug": slug, "name": v["name"], "family": FAMILY, "rarity": v["rarity"], "status": "provisional", "baseModel": f"assets/creature/{FAMILY}/{FAMILY}-source.glb", "palette": v["palette"], "materialPreset": v["body_preset"], "bodyTexture": f"assets/creature/materials/textures/{FAMILY}/{v['body_tex']}" if v["body_tex"] else None, "parts": {"crown": v["crown_kind"], "sides": v["side_kind"], "tail": v["tail_kind"], "expression": v["expr"]}, "sourceBlend": os.path.relpath(blend_p, ROOT).replace("\\", "/"), "sourceGlb": os.path.relpath(glb_p, ROOT).replace("\\", "/")}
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
    variants = a02.merge_qa_report(report_path, FAMILY, "A02-Batch-05", VARIANTS, rebuilt, parts, raw)
    with open(os.path.join(RECIPES_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump({"family": FAMILY, "count": len(variants), "recipes": [r["id"] for r in variants]}, fh, indent=2)
    print(MARK + json.dumps({"ok": True, "family": FAMILY, "parts": len(parts), "rebuilt": len(rebuilt), "variants": [{"id": r["id"], "tris": r["total_tris"], "h_cm": r["bounds"]["height_cm"], "qa_pass": r["qa_pass"], "errs": len(r["qa_errors"])} for r in variants]}))


main()
