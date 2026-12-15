"""Batch 1 — NIMBUS A02-R Recovery (NIM-001 .. NIM-008).

Uses exact SDF polynomial smooth-union 5-lobe cloud foundation (h = 0.036 m crisper
cumulus scallops, tucked sky-blue feet, lush 46 cm pillow depth) and crafts every
single variant individually with sculpted anatomy + surface-conforming vector masks.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "assets"))
import recovery_core as rc  # noqa: E402

FAM = "nimbus"
OUT_ROOT = rc.VARIANTS_REC_DIR / FAM


def build_nimbus_body(col, name: str = "nimbus_body"):
    def sdf(p: Vector) -> float:
        d_top = rc.sd_ellipsoid(p, (0.000, 0.000, 0.405), (0.172, 0.178, 0.172))
        d_ml  = rc.sd_ellipsoid(p, (-0.212, 0.004, 0.296), (0.126, 0.145, 0.118))
        d_mr  = rc.sd_ellipsoid(p, ( 0.212, 0.004, 0.296), (0.126, 0.145, 0.118))
        d_bl  = rc.sd_ellipsoid(p, (-0.292, 0.012, 0.175), (0.132, 0.155, 0.120))
        d_br  = rc.sd_ellipsoid(p, ( 0.292, 0.012, 0.175), (0.132, 0.155, 0.120))
        d_face = rc.sd_ellipsoid(p, (0.000, -0.022, 0.205), (0.195, 0.205, 0.154))
        d_rear = rc.sd_ellipsoid(p, (0.000,  0.046, 0.215), (0.212, 0.196, 0.154))
        d = rc.smin(d_top, d_ml, 0.036)
        d = rc.smin(d, d_mr, 0.036)
        d = rc.smin(d, d_bl, 0.036)
        d = rc.smin(d, d_br, 0.036)
        d = rc.smin(d, d_face, 0.068)
        d = rc.smin(d, d_rear, 0.068)
        return d

    return rc.build_sdf_quad_body(
        name, sdf, Vector((0.0, 0.005, 0.235)), ground_z_body=0.040,
        col=col, cuts=6, subsurf_levels=2, smooth_factor=0.18, smooth_iters=2,
    )


def _cloud_grad_fn(c_top_hex, c_mid_hex, c_rim_hex, pattern: str | None = None, pat_hex: str = "#FFFFFF"):
    ct = np.array(rc.hex_to_rgb255(c_top_hex), dtype=np.float32)
    cm = np.array(rc.hex_to_rgb255(c_mid_hex), dtype=np.float32)
    cr = np.array(rc.hex_to_rgb255(c_rim_hex), dtype=np.float32)
    cp = np.array(rc.hex_to_rgb255(pat_hex), dtype=np.float32)

    def fn(wx, wy, wz, nx, ny, nz, b):
        ax = np.abs(wx - b["cx"]) / b["hw"]
        xn = (wx - b["cx"]) / b["hw"]
        zn = np.clip((wz - b["zmin"]) / b["hh"], 0.0, 1.0)
        front_w = np.clip(-ny * 0.50 + 0.55, 0.0, 1.0)
        dist = np.sqrt((ax * 0.85) ** 2 + ((zn - 0.52) * 1.12) ** 2)
        white_core = rc.smoothstep(0.24, 0.82, dist)
        lower_b = np.clip((0.48 - zn) / 0.44, 0.0, 1.0)
        rim_b = np.clip((ax - 0.36) / 0.56, 0.0, 1.0)
        t = np.clip(white_core * (1.0 - 0.26 * front_w) + lower_b * 0.36 + rim_b * 0.30 - 0.16, 0.0, 1.0)

        low = t < 0.52
        k1 = rc.smoothstep(0.0, 0.52, t)[:, None]
        k2 = rc.smoothstep(0.52, 1.0, t)[:, None]
        rgb = np.where(low[:, None], ct * (1 - k1) + cm * k1, cm * (1 - k2) + cr * k2)

        if pattern == "rainbow":
            # Soft diagonal pastel rainbow gradient across whole cloud + curved flank stripe
            u = np.clip(0.5 + 0.42 * xn + 0.22 * (zn - 0.5), 0.0, 1.0)
            p1 = np.array(rc.hex_to_rgb255("#F5C8D8"), dtype=np.float32)
            p2 = np.array(rc.hex_to_rgb255("#FCE5A8"), dtype=np.float32)
            p3 = np.array(rc.hex_to_rgb255("#B9DED0"), dtype=np.float32)
            p4 = np.array(rc.hex_to_rgb255("#C6C1E9"), dtype=np.float32)
            rgb = np.where((u < 0.33)[:, None], p1 * (1 - u[:, None] * 3) + p2 * (u[:, None] * 3),
                  np.where((u < 0.66)[:, None], p2 * (1 - (u[:, None] - 0.33) * 3) + p3 * ((u[:, None] - 0.33) * 3),
                           p3 * (1 - (u[:, None] - 0.66) * 3) + p4 * ((u[:, None] - 0.66) * 3)))
            # Blend creamy white face center so expression pops
            face_m = (1.0 - rc.smoothstep(0.18, 0.62, np.sqrt((xn * 1.1) ** 2 + ((zn - 0.42) * 1.4) ** 2))) * (ny < -0.2)
            rgb = rgb * (1 - 0.65 * face_m[:, None]) + np.array([252, 248, 250], dtype=np.float32) * (0.65 * face_m[:, None])
        elif pattern == "nebula":
            # Pastel iridescent lavender/mint/pink/cream nebula swirl
            u = np.clip(0.5 + 0.46 * xn + 0.32 * np.sin(zn * 4.5), 0.0, 1.0)
            p1 = np.array(rc.hex_to_rgb255("#F4C8E8"), dtype=np.float32)
            p2 = np.array(rc.hex_to_rgb255("#C8C8E8"), dtype=np.float32)
            p3 = np.array(rc.hex_to_rgb255("#AEDBD9"), dtype=np.float32)
            rgb = np.where((u < 0.5)[:, None], p1 * (1 - u[:, None] * 2) + p2 * (u[:, None] * 2),
                           p2 * (1 - (u[:, None] - 0.5) * 2) + p3 * ((u[:, None] - 0.5) * 2))
            # Golden spiral + tiny 4-point star marks on right flank
            ang = np.arctan2(zn - 0.42, xn - 0.36)
            rad = np.sqrt((xn - 0.36) ** 2 + (zn - 0.42) ** 2)
            spiral = np.abs(rad - (0.04 + 0.022 * ((ang + np.pi) % (2 * np.pi)))) < 0.020
            star1 = (np.abs(xn - 0.58) * np.abs(zn - 0.62) < 0.0005) & (np.abs(xn - 0.58) < 0.06) & (np.abs(zn - 0.62) < 0.06)
            star2 = (np.abs(xn - 0.22) * np.abs(zn - 0.68) < 0.0004) & (np.abs(xn - 0.22) < 0.05) & (np.abs(zn - 0.68) < 0.05)
            m = ((spiral & (rad < 0.28)) | star1 | star2) & (ny < 0.15)
            rgb = np.where(m[:, None], np.array(rc.hex_to_rgb255("#F6E4B0"), dtype=np.float32), rgb)
        elif pattern == "teardrops":
            # Crisp white raindrop marks on upper-right forehead
            d1 = ((xn - 0.24) / 0.052) ** 2 + ((zn - 0.68) / 0.095) ** 2
            d2 = ((xn - 0.40) / 0.045) ** 2 + ((zn - 0.58) / 0.082) ** 2
            m = ((d1 < 1.0) | (d2 < 1.0)) & (ny < -0.15)
            rgb = np.where(m[:, None], cp, rgb)
        elif pattern == "wind_swirls":
            # Two graceful curved white wind ribbons on right flank
            curve1 = np.abs(zn - (0.48 + 0.10 * np.sin((xn - 0.25) * 9.0))) < 0.028
            curve2 = np.abs(zn - (0.34 + 0.08 * np.sin((xn - 0.20) * 10.5))) < 0.024
            m = (curve1 | curve2) & (xn > 0.18) & (xn < 0.88) & (ny < 0.2)
            rgb = np.where(m[:, None], cp, rgb)
        elif pattern == "bolt":
            # Crisp golden flank lightning bolt
            x_rel = xn - 0.46
            z_rel = zn - 0.40
            seg1 = (np.abs(x_rel - (z_rel * 0.45)) < 0.045) & (z_rel > -0.02) & (z_rel < 0.16)
            seg2 = (np.abs(x_rel + 0.02 - ((z_rel + 0.12) * 0.55)) < 0.042) & (z_rel > -0.18) & (z_rel <= 0.02)
            m = (seg1 | seg2) & (ny < -0.05)
            rgb = np.where(m[:, None], cp, rgb)
        elif pattern == "halo_ribbon":
            # Flowing cream arch ribbon across flank
            c1 = np.abs(zn - (0.46 - 0.16 * (xn - 0.32) ** 2)) < 0.032
            c2 = np.abs(zn - (0.36 - 0.14 * (xn - 0.38) ** 2)) < 0.024
            m = (c1 | c2) & (xn > 0.16) & (xn < 0.88) & (ny < 0.15)
            rgb = np.where(m[:, None], cp, rgb)
        return rgb

    return fn


def add_raindrop_ear(name, side, mat, col):
    spine = [
        Vector((side * 0.20, 0.0, 0.40)),
        Vector((side * 0.27, 0.01, 0.37)),
        Vector((side * 0.32, 0.02, 0.30)),
        Vector((side * 0.34, 0.02, 0.24)),
    ]
    rads = [0.026, 0.038, 0.048, 0.036]
    return rc.create_swept_curve_mesh(name, spine, rads, mat, col, ring_segs=16, cap_rings=3, ellip_y=0.72)


def add_swirl_bun(name, zmax, mat, col, scale: float = 1.0):
    pts, rads = [], []
    for i in range(28):
        t = i / 27
        ang = t * math.tau * 1.45
        rr = (0.095 * (1.0 - t * 0.72)) * scale
        pts.append(Vector((math.cos(ang) * rr * 0.45, -0.02 + math.sin(ang) * rr * 0.35, zmax - 0.03 + t * 0.105 * scale)))
        rads.append((0.056 * (1.0 - t * 0.46)) * scale)
    return rc.create_swept_curve_mesh(name, pts, rads, mat, col, ring_segs=16, cap_rings=3)


def add_wind_crest(name, zmax, mat, col):
    pts = rc.sample_cubic_bezier(
        Vector((-0.09, -0.01, zmax - 0.04)),
        Vector((-0.02, -0.02, zmax + 0.08)),
        Vector((0.14, 0.00, zmax + 0.06)),
        Vector((0.22, 0.02, zmax - 0.01)),
        steps=18,
    )
    rads = [0.058 * (1.0 - 0.58 * (i / 18) ** 1.1) for i in range(19)]
    return rc.create_swept_curve_mesh(name, pts, rads, mat, col, ring_segs=16, cap_rings=3, ellip_y=0.78)


def add_swirl_tail(name, loc: Vector, mat, col, scale: float = 1.0):
    pts, rads = [], []
    for i in range(26):
        t = i / 25
        ang = t * math.tau * 1.35 - 0.6
        r_orb = (0.09 * (0.35 + 0.65 * (1.0 - t))) * scale
        pts.append(loc + Vector((math.cos(ang) * r_orb * 0.85, 0.04 * t, math.sin(ang) * r_orb)))
        rads.append((0.048 * (1.0 - 0.48 * t)) * scale)
    return rc.create_swept_curve_mesh(name, pts, rads, mat, col, ring_segs=14, cap_rings=3)


def add_bolt_horn(name, side, zmax, mat, col):
    spine = [
        Vector((side * 0.105, -0.03, zmax - 0.06)),
        Vector((side * 0.135, -0.03, zmax + 0.02)),
        Vector((side * 0.095, -0.03, zmax + 0.04)),
        Vector((side * 0.140, -0.03, zmax + 0.12)),
    ]
    rads = [0.032, 0.028, 0.026, 0.016]
    return rc.create_swept_curve_mesh(name, spine, rads, mat, col, ring_segs=8, cap_rings=2, ellip_y=0.58)


def add_cloud_halo(name, zmax, mat, col):
    pts = []
    for i in range(25):
        ang = (i / 24) * math.tau
        pts.append(Vector((math.cos(ang) * 0.155, math.sin(ang) * 0.085, zmax + 0.035 + math.sin(ang * 2) * 0.008)))
    return rc.create_swept_curve_mesh(name, pts, [0.034] * len(pts), mat, col, ring_segs=14, cap_rings=0, closed_loop=True)


def add_rainbow_tail(col):
    cols = ["#F5C8D8", "#FCE5A8", "#B9DED0", "#C6C1E9"]
    for i, hx in enumerate(cols):
        m = rc.make_solid_finish_material(f"mat_rb_tail_{i}", hx, "velvet_cloud")
        ang = math.radians(38.0 - i * 24.0)
        pts = [
            Vector((0.28, 0.05, 0.24)),
            Vector((0.36 + math.cos(ang) * 0.06, 0.08, 0.26 + math.sin(ang) * 0.11)),
            Vector((0.40 + math.cos(ang) * 0.10, 0.10, 0.29 + math.sin(ang) * 0.16)),
        ]
        rc.create_swept_curve_mesh(f"nim_rb_band_{i}", pts, [0.044, 0.050, 0.038], m, col, ring_segs=14, cap_rings=3)


VARIANTS = [
    dict(id="NIM-001", slug="original-nimbus", name="Original Nimbus", rarity="common",
         palette=["#F5F7FA", "#D6EAF5", "#A6CBE7", "#EFB9C8"], c_top="#FAFCFF", c_mid="#D6EAF5", c_rim="#A6CBE7",
         cheek="#FFB0A6", foot="#96C2E0", finish="velvet_cloud", expr="open_smile", pat=None, pat_hex="#FFFFFF"),
    dict(id="NIM-002", slug="drizzle", name="Drizzle", rarity="common",
         palette=["#C2D9ED", "#91B4D4", "#E1EEF7", "#D8B5C8"], c_top="#DCEBFA", c_mid="#B4D0EA", c_rim="#8CB0D2",
         cheek="#F5B4C2", foot="#8EB2D2", finish="satin_vinyl", expr="open_smile", pat="teardrops", pat_hex="#F4F9FF"),
    dict(id="NIM-003", slug="peachsky", name="Peachsky", rarity="common",
         palette=["#F4D1BB", "#EAB4AC", "#F9E5D1", "#DDA2AE"], c_top="#FCECE0", c_mid="#F4D1BB", c_rim="#EAB4AC",
         cheek="#EB9EA6", foot="#E6ACAE", finish="velvet_cloud", expr="happy_arc", pat=None, pat_hex="#FFFFFF"),
    dict(id="NIM-004", slug="breezy", name="Breezy", rarity="uncommon",
         palette=["#C4E3DA", "#9BCBBF", "#EAF3E9", "#D5E4EF"], c_top="#E8F6F1", c_mid="#C4E3DA", c_rim="#9BCBBF",
         cheek="#F4B2B8", foot="#A4CBE0", finish="velvet_cloud", expr="open_smile", pat="wind_swirls", pat_hex="#F6FFF9"),
    dict(id="NIM-005", slug="thunderbun", name="Thunderbun", rarity="uncommon",
         palette=["#9290A9", "#B7B5CB", "#EAD69B", "#DDB0C0"], c_top="#B7B5CB", c_mid="#9A97B2", c_rim="#7C7996",
         cheek="#E8AAB8", foot="#7E7C98", finish="velvet_cloud", expr="cheeky_brows", pat="bolt", pat_hex="#F2DC96"),
    dict(id="NIM-006", slug="haloft", name="Haloft", rarity="rare",
         palette=["#F8EEDB", "#E7CEA0", "#FFF8EC", "#E9C3B5"], c_top="#FFFBF2", c_mid="#F8EEDB", c_rim="#E8D2A8",
         cheek="#F0B8AE", foot="#E6CCA0", finish="pearl_opal", expr="sleepy_u", pat="halo_ribbon", pat_hex="#FFFDF6"),
    dict(id="NIM-007", slug="rainbowisp", name="Rainbowisp", rarity="epic",
         palette=["#E9BCD4", "#F5DDA5", "#B9DED0", "#C6C1E9"], c_top="#FAF7FA", c_mid="#D6EAF5", c_rim="#C6C1E9",
         cheek="#F5B2C6", foot="#C6C1E9", finish="pearl_opal", expr="happy_d", pat="rainbow", pat_hex="#FFFFFF"),
    dict(id="NIM-008", slug="nebuloom", name="Nebuloom", rarity="legendary",
         palette=["#C8C8E8", "#DFC4E8", "#AEDBD9", "#F4E7D6"], c_top="#F5F2FF", c_mid="#DFC4E8", c_rim="#AEDBD9",
         cheek="#F6B8D6", foot="#C8C4E6", finish="iridescent", expr="sleepy_u", pat="nebula", pat_hex="#F6E4B0"),
]


def build_variant(v: dict):
    rc.clear_scene()
    col = rc.ensure_collection(f"Nimbus_{v['id']}")
    body = build_nimbus_body(col, "nimbus_body")
    bvh = rc.build_body_bvh(body)
    deps = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(deps)
    zmax = max((ev.matrix_world @ pt.co).z for pt in ev.data.vertices)
    ev.to_mesh_clear()

    out_dir = OUT_ROOT / f"{v['id']}-{v['slug']}"
    tex_dir = out_dir / "textures"
    c_path, o_path = rc.bake_body_textures(
        body, tex_dir, v["id"],
        _cloud_grad_fn(v["c_top"], v["c_mid"], v["c_rim"], v["pat"], v["pat_hex"]),
        tex_size=1024, rough_base=rc.FINISH_PRESETS[v["finish"]]["rough"],
    )
    eye_path = rc.generate_bead_eye_texture(tex_dir / "eye.png", "#4A332B")

    body_mat = rc.make_textured_material(f"mat_{v['id']}_body", c_path, o_path, v["finish"])
    eye_mat = rc.make_eye_material(f"mat_{v['id']}_eye", eye_path)
    mouth_mat = rc.make_solid_finish_material(f"mat_{v['id']}_mouth", "#4B342D", "satin_vinyl")
    cheek_mat = rc.make_solid_finish_material(f"mat_{v['id']}_cheek", v["cheek"], "matte_vinyl")
    foot_mat = rc.make_solid_finish_material(f"mat_{v['id']}_foot", v["foot"], "matte_vinyl")

    body.data.materials.clear()
    body.data.materials.append(body_mat)

    rc.create_face_expression(
        bvh, v["id"].lower(), v["expr"],
        z_eye=zmax * 0.515, eye_x=0.098, eye_r=0.0235,
        eye_mat=eye_mat, mouth_mat=mouth_mat, cheek_mat=cheek_mat, col=col,
        cheek_x=0.156, cheek_z=zmax * 0.432, cheek_rx=0.044, cheek_rz=0.039,
        mouth_z=zmax * 0.450, mouth_w=0.030,
    )
    rc.create_grounded_foot("nimbus_foot_l", -0.160, -0.015, 0.066, 0.070, 0.096, foot_mat, col)
    rc.create_grounded_foot("nimbus_foot_r",  0.160, -0.015, 0.066, 0.070, 0.096, foot_mat, col)

    # Variant-specific sculpted native anatomy
    vid = v["id"]
    if vid == "NIM-002":
        drop_mat = rc.make_solid_finish_material("mat_rain_ear", "#95C2E8", "crystal")
        add_raindrop_ear("nim002_ear_l", -1.0, drop_mat, col)
        add_raindrop_ear("nim002_ear_r",  1.0, drop_mat, col)
    elif vid == "NIM-003":
        bun_mat = rc.make_solid_finish_material("mat_swirl_bun", "#F4C5B4", "velvet_cloud")
        add_swirl_bun("nim003_swirl_bun", zmax, bun_mat, col, scale=1.0)
    elif vid == "NIM-004":
        crest_mat = rc.make_solid_finish_material("mat_wind_crest", "#C8EBE0", "velvet_cloud")
        add_wind_crest("nim004_wind_crest", zmax, crest_mat, col)
        add_swirl_tail("nim004_wind_tail", Vector((0.32, 0.05, 0.25)), crest_mat, col, scale=0.95)
    elif vid == "NIM-005":
        bolt_mat = rc.make_solid_finish_material("mat_bolt_horn", "#F2DC96", "satin_vinyl")
        add_bolt_horn("nim005_bolt_l", -1.0, zmax, bolt_mat, col)
        add_bolt_horn("nim005_bolt_r",  1.0, zmax, bolt_mat, col)
    elif vid == "NIM-006":
        halo_mat = rc.make_solid_finish_material("mat_cloud_halo", "#F6E7C8", "pearl_opal")
        add_cloud_halo("nim006_cloud_halo", zmax, halo_mat, col)
    elif vid == "NIM-007":
        add_rainbow_tail(col)
    elif vid == "NIM-008":
        swirl_mat = rc.make_solid_finish_material("mat_nebula_swirl", "#CFC8F0", "iridescent")
        crys_mat = rc.make_solid_finish_material("mat_nebula_crys", "#DFF2FF", "crystal")
        wisp_mat = rc.make_solid_finish_material("mat_nebula_wisp", "#E6C6EE", "iridescent")
        add_swirl_bun("nim008_nebula_crown", zmax, swirl_mat, col, scale=1.22)
        for side in (-1.0, 1.0):
            sp = [Vector((side * 0.20, -0.01, zmax * 0.72)), Vector((side * 0.23, 0.00, zmax * 0.88))]
            rc.create_faceted_crystal(f"nim008_crys_{'l' if side<0 else 'r'}", sp, [0.036, 0.016], crys_mat, col, sides=6)
        add_swirl_tail("nim008_wisp_tail", Vector((0.33, 0.06, 0.25)), wisp_mat, col, scale=1.08)

    rc.add_sockets(body, col)
    meta = rc.save_export_and_render_variant(
        out_dir, vid, yaw_deg=-22.0, elev_deg=9.0, dist_mult=3.15,
        render_multiview=(vid in ("NIM-001", "NIM-008")),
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
