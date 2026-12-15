"""Batch 5 — CINDERPUFF A02-R Recovery (CIN-001 .. CIN-008).

FULL REBUILD via exact SDF polynomial smooth-union quad cage:
- Taller plump rounded onigiri dome (eliminating the flattened onion bulge!)
- Smooth thick outward-curving coral horns (eliminating the pinched cone tip!)
- 4 smoothly blended cylindrical-dome legs
- Crafts all 8 native variants individually.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import recovery_core as rc  # noqa: E402

FAM = "cinderpuff"
OUT_ROOT = rc.VARIANTS_REC_DIR / FAM


def build_cinderpuff_body(col, name: str = "cinderpuff_body"):
    def sdf(p: Vector) -> float:
        # Soft plump rounded onigiri triangle-dome (~58 cm W, ~48 cm D, ~46 cm body H)
        d_base = rc.sd_ellipsoid(p, (0.0, 0.0, 0.195), (0.285, 0.238, 0.165))
        d_mid = rc.sd_ellipsoid(p, (0.0, 0.0, 0.285), (0.228, 0.205, 0.175))
        d_top = rc.sd_ellipsoid(p, (0.0, 0.005, 0.365), (0.148, 0.155, 0.130))
        d = rc.smin(d_base, d_mid, 0.072)
        return rc.smin(d, d_top, 0.072)

    return rc.build_sdf_quad_body(
        name, sdf, Vector((0.0, 0.0, 0.255)), ground_z_body=0.055,
        col=col, cuts=6, subsurf_levels=2, smooth_factor=0.18, smooth_iters=2, max_ray=0.60,
    )


def _cinder_grad(c_body, c_belly, c_top, pat=None, pat_hex="#FFFFFF"):
    cb = np.array(rc.hex_to_rgb255(c_body), dtype=np.float32)
    cl = np.array(rc.hex_to_rgb255(c_belly), dtype=np.float32)
    ct = np.array(rc.hex_to_rgb255(c_top), dtype=np.float32)
    cp = np.array(rc.hex_to_rgb255(pat_hex), dtype=np.float32)

    def fn(wx, wy, wz, nx, ny, nz, b):
        xn = (wx - b["cx"]) / b["hw"]
        yn = (wy - b["cy"]) / b["hd"]
        zn = np.clip((wz - b["zmin"]) / b["hh"], 0.0, 1.0)
        # Soft vertical gradient: cream lower belly -> body -> toasted/warm top
        top_t = rc.smoothstep(0.50, 0.96, zn)[:, None]
        bot_t = (1.0 - rc.smoothstep(0.10, 0.42, zn))[:, None]
        rgb = cb * (1 - top_t * 0.45) + ct * (top_t * 0.45)
        rgb = rgb * (1 - bot_t * 0.55) + cl * (bot_t * 0.55)

        if pat == "crumb_spots":
            for sx, sz, sr in ((0.46, 0.42, 0.058), (0.62, 0.34, 0.045), (0.56, 0.52, 0.036)):
                m = ((xn - sx) ** 2 + (zn - sz) ** 2) < sr * sr
                rgb = np.where((m & (ny < 0.25))[:, None], cp, rgb)
        elif pat == "scallop_belly":
            wave = 0.28 + 0.06 * np.cos(xn * 9.5)
            m = zn < wave
            rgb = np.where(m[:, None], cp, rgb)
        elif pat == "lava_wave":
            w = np.abs(zn - (0.32 + 0.065 * np.sin(xn * 7.0))) < 0.052
            rgb = np.where(w[:, None], cp, rgb)
        elif pat == "sun_rays":
            for sx, sz, sr in ((0.48, 0.38, 0.075), (0.64, 0.48, 0.055)):
                m = ((xn - sx) ** 2 + (zn - sz) ** 2) < sr * sr
                rgb = np.where((m & (ny < 0.25))[:, None], cp, rgb)
        elif pat == "flame_wave":
            w = np.abs(zn - (0.38 + 0.09 * np.sin((xn - 0.1) * 6.0))) < 0.042
            rgb = np.where((w & (np.abs(xn) > 0.22))[:, None], cp, rgb)
        elif pat == "diamond_wave":
            w = np.abs(zn - (0.34 + 0.07 * np.sin(xn * 6.2))) < 0.032
            dx, dz = np.abs(xn - 0.56), np.abs(zn - 0.46)
            dia = (dx + dz) < 0.09
            rgb = np.where(((w | dia) & (ny < 0.25))[:, None], cp, rgb)
        return rgb

    return fn


def add_curved_horn(name, side, mat, col, scale: float = 1.0):
    pts = rc.sample_cubic_bezier(
        Vector((side * 0.13, -0.01, 0.41)),
        Vector((side * 0.19, -0.01, 0.47)),
        Vector((side * 0.21,  0.00, 0.52)),
        Vector((side * 0.17,  0.02, 0.56 * (0.94 + 0.06 * scale))),
        steps=14,
    )
    rads = [0.040 * scale * (1.0 - 0.60 * (i / 14)) for i in range(15)]
    return rc.create_swept_curve_mesh(name, pts, rads, mat, col, ring_segs=14, cap_rings=3)


def add_flame_tail(name, mat, col, scale: float = 1.0):
    pts = rc.sample_cubic_bezier(
        Vector((0.0, 0.20, 0.20)),
        Vector((0.0, 0.30, 0.24)),
        Vector((0.0, 0.36, 0.33 * scale)),
        Vector((0.0, 0.32, 0.44 * scale)),
        steps=16,
    )
    rads = [0.048 * scale * math.sin(max(0.18, min(0.95, (i / 16) * 0.92 + 0.08)) * math.pi) for i in range(17)]
    return rc.create_swept_curve_mesh(name, pts, rads, mat, col, ring_segs=14, cap_rings=3)


VARIANTS = [
    dict(id="CIN-001", slug="original-cinderpuff", name="Original Cinderpuff", rarity="common",
         palette=["#F4B49A", "#E98E78", "#F9D6A5", "#FFF0DC"], c_body="#F9D6B5", c_belly="#FFF0DC", c_top="#F4C2A6",
         horn="#E98E78", cheek="#F0A298", foot="#F2B89A", finish="matte_vinyl", expr="open_smile", pat=None, pat_hex="#FFFFFF"),
    dict(id="CIN-002", slug="toastie", name="Toastie", rarity="common",
         palette=["#E9C39C", "#C99872", "#F8E5C7", "#DFA49B"], c_body="#E9C39C", c_belly="#F8E5C7", c_top="#C99872",
         horn="#C99872", cheek="#DFA49B", foot="#CCA27E", finish="matte_vinyl", expr="happy_arc", pat="crumb_spots", pat_hex="#F8E5C7"),
    dict(id="CIN-003", slug="sootkin", name="Sootkin", rarity="common",
         palette=["#777783", "#A5A3AE", "#D1C8CE", "#E5B4AA"], c_body="#888796", c_belly="#D1C8CE", c_top="#6E6D7A",
         horn="#6E6D7A", cheek="#E5B4AA", foot="#777783", finish="velvet_cloud", expr="happy_d", pat="scallop_belly", pat_hex="#D1C8CE"),
    dict(id="CIN-004", slug="magmellow", name="Magmellow", rarity="uncommon",
         palette=["#D99D8B", "#B77973", "#F3C18C", "#F8DEBC"], c_body="#D99D8B", c_belly="#F3C18C", c_top="#C48276",
         horn="#B77973", cheek="#E5988C", foot="#C48276", finish="satin_vinyl", expr="cheeky_brows", pat="lava_wave", pat_hex="#F8DEBC"),
    dict(id="CIN-005", slug="sunflare", name="Sunflare", rarity="uncommon",
         palette=["#F4D58C", "#E8B56B", "#FFF0C8", "#E9A89D"], c_body="#F4D58C", c_belly="#FFF0C8", c_top="#E8B56B",
         horn="#F2C864", cheek="#E9A89D", foot="#E8B56B", finish="satin_vinyl", expr="happy_d", pat="sun_rays", pat_hex="#FFF4D2"),
    dict(id="CIN-006", slug="blue-ember", name="Blue Ember", rarity="rare",
         palette=["#B5C8ED", "#83BBD8", "#D7CCEF", "#E9F5FF"], c_body="#B5C8ED", c_belly="#E9F5FF", c_top="#9AB4E6",
         horn="#83BBD8", cheek="#E2B2CE", foot="#8EAEDB", finish="pearl_opal", expr="open_smile", pat="flame_wave", pat_hex="#E9F5FF"),
    dict(id="CIN-007", slug="obsidian", name="Obsidian", rarity="epic",
         palette=["#595563", "#81788F", "#C89179", "#D8B9AF"], c_body="#595563", c_belly="#7A7284", c_top="#4A4552",
         horn="#C89179", cheek="#D8B9AF", foot="#4A4552", finish="satin_vinyl", expr="open_smile", pat="diamond_wave", pat_hex="#C89179"),
    dict(id="CIN-008", slug="solstice", name="Solstice", rarity="legendary",
         palette=["#FFF0D5", "#EBC98C", "#F6D5C1", "#E5DDF2"], c_body="#FFF4DF", c_belly="#FFFFFF", c_top="#F6E2C0",
         horn="#EBC98C", cheek="#F6C8B8", foot="#EBC98C", finish="iridescent", expr="sleepy_u", pat="diamond_wave", pat_hex="#EBC98C"),
]


def build_variant(v: dict):
    rc.clear_scene()
    col = rc.ensure_collection(f"Cinderpuff_{v['id']}")
    body = build_cinderpuff_body(col, "cinderpuff_body")
    bvh = rc.build_body_bvh(body)

    out_dir = OUT_ROOT / f"{v['id']}-{v['slug']}"
    tex_dir = out_dir / "textures"
    c_path, o_path = rc.bake_body_textures(
        body, tex_dir, v["id"],
        _cinder_grad(v["c_body"], v["c_belly"], v["c_top"], v["pat"], v["pat_hex"]),
        tex_size=1024, rough_base=rc.FINISH_PRESETS[v["finish"]]["rough"],
    )
    eye_path = rc.generate_bead_eye_texture(tex_dir / "eye.png", "#4A332B")

    body_mat = rc.make_textured_material(f"mat_{v['id']}_body", c_path, o_path, v["finish"])
    eye_mat = rc.make_eye_material(f"mat_{v['id']}_eye", eye_path)
    mouth_mat = rc.make_solid_finish_material(f"mat_{v['id']}_mouth", "#4B342D", "satin_vinyl")
    cheek_mat = rc.make_solid_finish_material(f"mat_{v['id']}_cheek", v["cheek"], "matte_vinyl")
    foot_mat = rc.make_solid_finish_material(f"mat_{v['id']}_foot", v["foot"], v["finish"])
    body.data.materials.clear()
    body.data.materials.append(body_mat)

    rc.create_face_expression(
        bvh, v["id"].lower(), v["expr"],
        z_eye=0.255, eye_x=0.088, eye_r=0.021,
        eye_mat=eye_mat, mouth_mat=mouth_mat, cheek_mat=cheek_mat, col=col,
        cheek_x=0.145, cheek_z=0.215, cheek_rx=0.040, cheek_rz=0.032,
        mouth_z=0.228, mouth_w=0.028,
    )
    for tag, fx, fy in (("fl", -0.14, -0.10), ("fr", 0.14, -0.10), ("bl", -0.14, 0.11), ("br", 0.14, 0.11)):
        rc.create_grounded_foot(f"cinder_foot_{tag}", fx, fy, 0.056, 0.058, 0.105, foot_mat, col)

    vid = v["id"]
    horn_finish = "copper_metallic" if vid == "CIN-007" else ("crystal" if vid == "CIN-006" else ("pearl_opal" if vid == "CIN-008" else "satin_vinyl"))
    hmat = rc.make_solid_finish_material(f"mat_{vid}_horn", v["horn"], horn_finish)
    if vid == "CIN-001":
        add_curved_horn("cin001_hl", -1.0, hmat, col)
        add_curved_horn("cin001_hr",  1.0, hmat, col)
    elif vid == "CIN-002":
        add_curved_horn("cin002_hl", -1.0, hmat, col, scale=0.72)
        add_curved_horn("cin002_hr",  1.0, hmat, col, scale=0.72)
        pts = [Vector((0, 0.21, 0.21)), Vector((0.02, 0.31, 0.26)), Vector((0, 0.32, 0.34)), Vector((-0.02, 0.27, 0.32))]
        rc.create_swept_curve_mesh("cin002_tail", pts, [0.048, 0.046, 0.036, 0.024], hmat, col)
    elif vid == "CIN-003":
        sm = rc.make_solid_finish_material("mat_smoke", "#C4BFD0", "velvet_cloud")
        for idx, (ox, oy, oz, rr) in enumerate(((0, -0.02, 0.49, 0.088), (-0.07, 0.01, 0.44, 0.068), (0.07, 0.02, 0.45, 0.064))):
            sbm = bmesh.new(); bmesh.ops.create_uvsphere(sbm, u_segments=16, v_segments=12, radius=rr)
            m = bpy.data.meshes.new(f"cin003_puff_{idx}"); sbm.to_mesh(m); sbm.free()
            so = bpy.data.objects.new(f"cin003_puff_{idx}", m); rc.link_only(so, col); so.location = Vector((ox, oy, oz))
            rc.assign_simple_planar_uv(so); so.data.materials.append(sm); rc.set_smooth(so)
        add_flame_tail("cin003_tail", sm, col, scale=0.95)
    elif vid == "CIN-004":
        for side in (-1.0, 1.0):
            rc.create_faceted_crystal(f"cin004_rock_{'l' if side<0 else 'r'}",
                [Vector((side * 0.13, -0.01, 0.41)), Vector((side * 0.17, 0.0, 0.52))], [0.048, 0.032], hmat, col, sides=5)
        add_flame_tail("cin004_tail", hmat, col, scale=0.95)
    elif vid == "CIN-005":
        for i in range(5):
            ang = math.radians(-52.0 + i * 26.0)
            rc.create_sculpted_leaf_or_petal(f"cin005_tuft_{i}", Vector((math.sin(ang) * 0.10, -0.01, 0.44)),
                                             (0, math.degrees(ang), 0), 0.14 if i == 2 else 0.11, 0.078, 0.044, 0.015, hmat, col)
        add_flame_tail("cin005_tail", hmat, col, scale=1.05)
    elif vid == "CIN-006":
        add_curved_horn("cin006_hl", -1.0, hmat, col, scale=1.08)
        add_curved_horn("cin006_hr",  1.0, hmat, col, scale=1.08)
        cm = rc.make_solid_finish_material("mat_blue_mane", "#C8E8FF", "pearl_opal")
        for i, ox in enumerate((-0.05, 0.0, 0.05)):
            rc.create_sculpted_leaf_or_petal(f"cin006_mane_{i}", Vector((ox, 0.02, 0.44)), (18, 0, 0), 0.15 if i == 1 else 0.11, 0.072, 0.046, 0.03, cm, col)
        add_flame_tail("cin006_tail", cm, col, scale=1.10)
    elif vid == "CIN-007":
        add_curved_horn("cin007_hl", -1.0, hmat, col, scale=1.08)
        add_curved_horn("cin007_hr",  1.0, hmat, col, scale=1.08)
        om = rc.make_solid_finish_material("mat_obs_crest", "#6B6478", "satin_vinyl")
        for i, oy in enumerate((-0.03, 0.04, 0.11)):
            rc.create_faceted_crystal(f"cin007_c_{i}", [Vector((0, oy, 0.43)), Vector((0, oy + 0.03, 0.54 - i * 0.03))], [0.042, 0.018], om, col, sides=5)
        add_flame_tail("cin007_tail", hmat, col, scale=1.05)
    elif vid == "CIN-008":
        add_curved_horn("cin008_hl", -1.0, hmat, col, scale=0.88)
        add_curved_horn("cin008_hr",  1.0, hmat, col, scale=0.88)
        sm = rc.make_solid_finish_material("mat_sol_mane", "#F6E8D8", "iridescent")
        for i, ox in enumerate((-0.07, 0.0, 0.07)):
            rc.create_sculpted_leaf_or_petal(f"cin008_mane_{i}", Vector((ox, 0.01, 0.44)), (22, ox * 160, 0), 0.16 if i == 1 else 0.12, 0.088, 0.056, 0.04, sm, col)
        add_flame_tail("cin008_tail", hmat, col, scale=1.12)

    rc.add_sockets(body, col)
    meta = rc.save_export_and_render_variant(
        out_dir, vid, yaw_deg=-26.0, elev_deg=10.0, dist_mult=3.15,
        render_multiview=(vid in ("CIN-001", "CIN-008")),
    )
    meta["name"] = v["name"]
    meta["rarity"] = v["rarity"]
    meta["palette"] = v["palette"]
    meta["finish"] = v["finish"]
    (out_dir / "build-meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def main():
    results = [build_variant(v) for v in VARIANTS]
    print("@@JSON@@" + json.dumps({"family": FAM, "count": len(results), "ids": [r["id"] for r in results]}))


if __name__ == "__main__":
    main()
