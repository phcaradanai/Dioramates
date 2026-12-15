"""Batch 2 — CURLET A02-R Recovery (CUR-001 .. CUR-010).

Frozen curlet-hero.blend stays 100% untouched. Builds a clean all-quad pear body
revision matching Curlet's cozy proportions and crafts all 10 native variants individually.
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

FAM = "curlet"
OUT_ROOT = rc.VARIANTS_REC_DIR / FAM


def build_curlet_body(col, name: str = "curlet_body"):
    def sdf(p: Vector) -> float:
        # Soft plump pear-mochi designer toy body (~50 cm wide, ~49 cm tall body)
        d_low = rc.sd_ellipsoid(p, (0.0, 0.0, 0.215), (0.268, 0.256, 0.228))
        d_top = rc.sd_ellipsoid(p, (0.0, 0.008, 0.345), (0.212, 0.206, 0.195))
        return rc.smin(d_low, d_top, 0.088)

    return rc.build_sdf_quad_body(
        name, sdf, Vector((0.0, 0.0, 0.265)), ground_z_body=0.042,
        col=col, cuts=6, subsurf_levels=2, smooth_factor=0.18, smooth_iters=2,
    )


def _curlet_grad(c_top, c_mid, c_bot, pat=None, pat_hex="#FFFFFF"):
    ct = np.array(rc.hex_to_rgb255(c_top), dtype=np.float32)
    cm = np.array(rc.hex_to_rgb255(c_mid), dtype=np.float32)
    cb = np.array(rc.hex_to_rgb255(c_bot), dtype=np.float32)
    cp = np.array(rc.hex_to_rgb255(pat_hex), dtype=np.float32)

    def fn(wx, wy, wz, nx, ny, nz, b):
        xn = (wx - b["cx"]) / b["hw"]
        yn = (wy - b["cy"]) / b["hd"]
        zn = np.clip((wz - b["zmin"]) / b["hh"], 0.0, 1.0)
        t = np.clip(1.0 - zn, 0.0, 1.0)
        rgb = np.where((t < 0.52)[:, None], ct * (1 - t[:, None] / 0.52) + cm * (t[:, None] / 0.52),
                       cm * (1 - (t[:, None] - 0.52) / 0.48) + cb * ((t[:, None] - 0.52) / 0.48))

        if pat == "freckles":
            for fx, fz, fr in ((0.44, 0.34, 0.045), (0.55, 0.40, 0.036), (0.50, 0.28, 0.030)):
                m = ((xn - fx) ** 2 + (zn - fz) ** 2) < fr * fr
                rgb = np.where((m & (ny < 0.0))[:, None], cp, rgb)
        elif pat == "berry_spots":
            for fx, fz, fr in ((0.52, 0.56, 0.055), (0.64, 0.44, 0.050), (0.48, 0.36, 0.045), (-0.52, 0.52, 0.050)):
                m = (((xn - fx) * 1.1) ** 2 + ((zn - fz) * 0.85) ** 2) < fr * fr
                rgb = np.where((m & (ny < 0.25))[:, None], cp, rgb)
        elif pat == "clover_mark":
            cx, cz = 0.54, 0.38
            d = np.zeros_like(xn, dtype=bool)
            for ang in (0.78, 2.35, 3.92, 5.50):
                lx, lz = cx + math.cos(ang) * 0.055, cz + math.sin(ang) * 0.055
                d |= ((xn - lx) ** 2 + (zn - lz) ** 2) < 0.056 ** 2
            rgb = np.where((d & (ny < 0.2))[:, None], cp, rgb)
        elif pat == "snowflake":
            cx, cz = 0.54, 0.48
            dx, dz = xn - cx, zn - cz
            r = np.sqrt(dx * dx + dz * dz)
            ang = np.arctan2(dz, dx)
            spoke = (np.abs(np.sin(ang * 3.0)) < 0.14) & (r < 0.19)
            ring = (np.abs(r - 0.11) < 0.018) & (np.abs(np.cos(ang * 3.0)) > 0.3)
            m = (spoke | ring) & (ny < 0.25)
            rgb = np.where(m[:, None], cp, rgb)
        elif pat == "shroom_spots":
            for fx, fz, fr in ((0.52, 0.62, 0.075), (0.64, 0.46, 0.058), (0.42, 0.44, 0.048)):
                m = ((xn - fx) ** 2 + (zn - fz) ** 2) < fr * fr
                rgb = np.where((m & (ny < 0.35))[:, None], cp, rgb)
        elif pat == "amber_spots":
            for fx, fz, fr in ((0.50, 0.58, 0.080), (0.64, 0.40, 0.062), (0.40, 0.34, 0.050)):
                m = (((xn - fx) * 1.15) ** 2 + ((zn - fz) * 0.85) ** 2) < fr * fr
                rgb = np.where((m & (ny < 0.30))[:, None], cp, rgb)
        elif pat == "stars":
            for sx, sz, sr in ((0.48, 0.62, 0.075), (0.64, 0.46, 0.055), (-0.42, 0.58, 0.055)):
                dx, dz = np.abs(xn - sx), np.abs(zn - sz)
                m = ((dx + dz) < sr * 1.1) & (dx * dz < sr * sr * 0.16)
                rgb = np.where((m & (ny < 0.15))[:, None], cp, rgb)
        elif pat == "aurora":
            # Flowing mint -> pale-blue -> lavender aurora body waves
            u = np.clip(0.5 + 0.44 * xn + 0.28 * np.sin(zn * 5.0), 0.0, 1.0)
            a1 = np.array(rc.hex_to_rgb255("#A8DCCB"), dtype=np.float32)
            a2 = np.array(rc.hex_to_rgb255("#CFE5F8"), dtype=np.float32)
            a3 = np.array(rc.hex_to_rgb255("#DDBCEB"), dtype=np.float32)
            rgb = np.where((u < 0.5)[:, None], a1 * (1 - u[:, None] * 2) + a2 * (u[:, None] * 2),
                           a2 * (1 - (u[:, None] - 0.5) * 2) + a3 * ((u[:, None] - 0.5) * 2))
            # Soft glowing aurora ribbons sweeping up the flank
            w1 = np.abs(zn - (0.48 + 0.18 * (xn - 0.15) + 0.06 * np.sin(xn * 8.0))) < 0.030
            w2 = np.abs(zn - (0.35 + 0.16 * (xn - 0.20) + 0.05 * np.sin(xn * 8.0))) < 0.022
            rgb = np.where(((w1 | w2) & (xn > 0.15) & (ny < 0.25))[:, None], np.array([250, 248, 255], dtype=np.float32), rgb)
        return rgb

    return fn


def add_puff_tail(name, y_pos, mat, col, radius=0.068):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=radius)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    rc.link_only(ob, col)
    ob.location = Vector((0.0, y_pos, 0.21))
    rc.assign_simple_planar_uv(ob)
    ob.data.materials.append(mat)
    rc.set_smooth(ob)
    return ob


def add_curlet_sprout(zmax, mat, seed_mat, col):
    pts = rc.sample_cubic_bezier(
        Vector((0.0, 0.0, zmax - 0.03)),
        Vector((-0.02, 0.0, zmax + 0.12)),
        Vector((0.08, 0.0, zmax + 0.24)),
        Vector((0.02, 0.0, zmax + 0.16)),
        steps=20,
    )
    rads = [0.024 * (1.0 - 0.45 * (i / 20)) for i in range(21)]
    rc.create_swept_curve_mesh("cur_sprout_stem", pts, rads, mat, col, ring_segs=14, cap_rings=3)
    rc.create_sculpted_leaf_or_petal("cur_sprout_leaf", Vector((-0.02, 0.0, zmax + 0.09)), (0, -56, 0), 0.14, 0.072, 0.024, 0.015, mat, col)
    for k, off in enumerate((Vector((0.02, -0.015, zmax + 0.175)), Vector((0.04, 0.012, zmax + 0.16)))):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=10, radius=0.018)
        m = bpy.data.meshes.new(f"cur_seed_{k}")
        bm.to_mesh(m)
        bm.free()
        ob = bpy.data.objects.new(f"cur_seed_{k}", m)
        rc.link_only(ob, col)
        ob.location = off
        rc.assign_simple_planar_uv(ob)
        ob.data.materials.append(seed_mat)
        rc.set_smooth(ob)


def add_mushroom_cap(loc: Vector, scale: float, cap_mat, stem_mat, spot_mat, col, prefix="shroom"):
    # Thick rounded stem
    rc.create_swept_curve_mesh(f"{prefix}_stem", [loc - Vector((0, 0, 0.04 * scale)), loc + Vector((0, 0, 0.09 * scale))],
                               [0.046 * scale, 0.038 * scale], stem_mat, col, ring_segs=16, cap_rings=2)
    # Plump dome cap
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=26, v_segments=16, radius=1.0)
    for v in bm.verts:
        v.co.x *= 0.148 * scale
        v.co.y *= 0.148 * scale
        v.co.z = (v.co.z * 0.088 if v.co.z >= 0 else v.co.z * 0.025) * scale
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new(f"{prefix}_cap")
    bm.to_mesh(m)
    bm.free()
    cap = bpy.data.objects.new(f"{prefix}_cap", m)
    rc.link_only(cap, col)
    cap.location = loc + Vector((0, 0, 0.082 * scale))
    rc.assign_simple_planar_uv(cap)
    cap.data.materials.append(cap_mat)
    rc.set_smooth(cap)
    # Rounded cream cap spots
    for idx, (sx, sy, sz, sr) in enumerate((
        (0.0, -0.09, 0.045, 0.028), (-0.085, -0.03, 0.036, 0.024),
        (0.085, -0.02, 0.038, 0.024), (0.02, 0.08, 0.042, 0.026), (-0.04, 0.06, 0.048, 0.020),
    )):
        sbm = bmesh.new()
        bmesh.ops.create_uvsphere(sbm, u_segments=12, v_segments=8, radius=sr * scale)
        sm = bpy.data.meshes.new(f"{prefix}_spot_{idx}")
        sbm.to_mesh(sm)
        sbm.free()
        sob = bpy.data.objects.new(f"{prefix}_spot_{idx}", sm)
        rc.link_only(sob, col)
        sob.location = cap.location + Vector((sx * scale, sy * scale, sz * scale))
        rc.assign_simple_planar_uv(sob)
        sob.data.materials.append(spot_mat)
        rc.set_smooth(sob)


def add_aurora_crystal_lotus(zmax, mat_body, mat_tip, col):
    """Multi-tiered curved-spine opalescent crystal-lotus crown + buds + crystal tail."""
    # Center tall crystal petal
    rc.create_faceted_crystal("cur010_lotus_center",
        [Vector((0, 0, zmax - 0.03)), Vector((0, 0.01, zmax + 0.09)), Vector((0, 0.02, zmax + 0.21))],
        [0.056, 0.072, 0.024], mat_tip, col, sides=6)
    # 6 outward-sweeping lotus crystal petals
    for i in range(6):
        ang = (i / 6) * math.tau + 0.3
        dx, dy = math.cos(ang), math.sin(ang)
        sp = [
            Vector((dx * 0.025, dy * 0.025, zmax - 0.03)),
            Vector((dx * 0.095, dy * 0.095, zmax + 0.06)),
            Vector((dx * 0.145, dy * 0.145, zmax + 0.13)),
        ]
        rc.create_faceted_crystal(f"cur010_lotus_{i}", sp, [0.038, 0.048, 0.018], mat_body if i % 2 == 0 else mat_tip, col, sides=6)
    # 2 forehead crystal buds
    for side in (-1.0, 1.0):
        sp = [Vector((side * 0.15, -0.04, zmax - 0.10)), Vector((side * 0.19, -0.04, zmax - 0.02))]
        rc.create_faceted_crystal(f"cur010_bud_{'l' if side<0 else 'r'}", sp, [0.030, 0.012], mat_tip, col, sides=6)
    # Sculpted curved crystal tail
    rc.create_faceted_crystal("cur010_tail_main",
        [Vector((0.0, 0.20, 0.19)), Vector((0.0, 0.31, 0.27)), Vector((0.0, 0.35, 0.39))],
        [0.058, 0.074, 0.022], mat_tip, col, sides=6)
    for side in (-1.0, 1.0):
        rc.create_faceted_crystal(f"cur010_tail_{'l' if side<0 else 'r'}",
            [Vector((side * 0.04, 0.21, 0.18)), Vector((side * 0.10, 0.28, 0.25))],
            [0.036, 0.016], mat_body, col, sides=6)


VARIANTS = [
    dict(id="CUR-001", slug="original-curlet", name="Original Curlet", rarity="common",
         palette=["#F3C5A5", "#91B98A", "#FFF0D5", "#ECA4A0"], c_top="#F9DAC4", c_mid="#F3C5A5", c_bot="#EAA988",
         cheek="#ECA4A0", foot="#EAA988", finish="matte_vinyl", expr="open_smile", pat=None, pat_hex="#FFFFFF"),
    dict(id="CUR-002", slug="beanlet", name="Beanlet", rarity="common",
         palette=["#C7DDA8", "#83AE78", "#F6E7B0", "#AFC78F"], c_top="#DCEBBE", c_mid="#C7DDA8", c_bot="#A9C789",
         cheek="#E8A49E", foot="#9EBE7E", finish="matte_vinyl", expr="surprised_o", pat="freckles", pat_hex="#7E9E68"),
    dict(id="CUR-003", slug="berrybud", name="Berrybud", rarity="common",
         palette=["#E9AFC0", "#BD7898", "#86B69A", "#F9DDD8"], c_top="#F6CDD9", c_mid="#E9AFC0", c_bot="#DC92A8",
         cheek="#E08C9E", foot="#D48CA0", finish="matte_vinyl", expr="open_smile", pat="berry_spots", pat_hex="#BD7898"),
    dict(id="CUR-004", slug="cloverkin", name="Cloverkin", rarity="uncommon",
         palette=["#C4E2CE", "#68A88C", "#F5E3AD", "#E8A9A7"], c_top="#DCF0E2", c_mid="#C4E2CE", c_bot="#9CC8AC",
         cheek="#E8A9A7", foot="#90BC9E", finish="matte_vinyl", expr="open_smile", pat="clover_mark", pat_hex="#68A88C"),
    dict(id="CUR-005", slug="bloomie", name="Bloomie", rarity="uncommon",
         palette=["#F8DFAC", "#ECA7BE", "#A6C59A", "#FFF4DE"], c_top="#FFF0CF", c_mid="#F8DFAC", c_bot="#ECC888",
         cheek="#ECA7BE", foot="#E6BF82", finish="matte_vinyl", expr="happy_d", pat=None, pat_hex="#FFFFFF"),
    dict(id="CUR-006", slug="frostbud", name="Frostbud", rarity="rare",
         palette=["#CCE7EF", "#A7C3E4", "#E1D5F5", "#F8FFFF"], c_top="#E8F6FA", c_mid="#CCE7EF", c_bot="#A7C3E4",
         cheek="#DFB2CC", foot="#A2BCE0", finish="pearl_opal", expr="open_smile", pat="snowflake", pat_hex="#F8FFFF"),
    dict(id="CUR-007", slug="sporelet", name="Sporelet", rarity="rare",
         palette=["#EAD8C3", "#C99185", "#FFF1DC", "#A989AF"], c_top="#F5E9DA", c_mid="#EAD8C3", c_bot="#D8BFA4",
         cheek="#DFAAA0", foot="#CFB498", finish="matte_vinyl", expr="sleepy_u", pat="shroom_spots", pat_hex="#C9A890"),
    dict(id="CUR-008", slug="amberhorn", name="Amberhorn", rarity="epic",
         palette=["#EBC39A", "#CB916C", "#E9B759", "#F9E0B2"], c_top="#F5D8B6", c_mid="#EBC39A", c_bot="#DBA674",
         cheek="#E49F88", foot="#D49E6E", finish="satin_vinyl", expr="open_smile", pat="amber_spots", pat_hex="#CB916C"),
    dict(id="CUR-009", slug="moonpetal", name="Moonpetal", rarity="epic",
         palette=["#D4C9EA", "#9EABD8", "#F1E8CE", "#EAE4F7"], c_top="#EAE4F7", c_mid="#D4C9EA", c_bot="#B5ACE0",
         cheek="#E6AAC8", foot="#AE9FD4", finish="pearl_opal", expr="open_smile", pat="stars", pat_hex="#F4E6B4"),
    dict(id="CUR-010", slug="aurorabloom", name="Aurorabloom", rarity="legendary",
         palette=["#E0E9F3", "#A8DCCB", "#DDBCEB", "#F7E5B6"], c_top="#F0F5FA", c_mid="#CFE8E4", c_bot="#DDBCEB",
         cheek="#EAB4D2", foot="#C6B4E0", finish="iridescent", expr="open_smile", pat="aurora", pat_hex="#FFFFFF"),
]


def build_variant(v: dict):
    rc.clear_scene()
    col = rc.ensure_collection(f"Curlet_{v['id']}")
    body = build_curlet_body(col, "curlet_body")
    bvh = rc.build_body_bvh(body)
    deps = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(deps)
    zmax = max((ev.matrix_world @ pt.co).z for pt in ev.data.vertices)
    ev.to_mesh_clear()

    out_dir = OUT_ROOT / f"{v['id']}-{v['slug']}"
    tex_dir = out_dir / "textures"
    c_path, o_path = rc.bake_body_textures(
        body, tex_dir, v["id"],
        _curlet_grad(v["c_top"], v["c_mid"], v["c_bot"], v["pat"], v["pat_hex"]),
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
        z_eye=zmax * 0.44, eye_x=0.095, eye_r=0.028,
        eye_mat=eye_mat, mouth_mat=mouth_mat, cheek_mat=cheek_mat, col=col,
        cheek_x=0.148, cheek_z=zmax * 0.35, cheek_rx=0.042, cheek_rz=0.032,
        mouth_z=zmax * 0.37, mouth_w=0.030,
    )
    rc.create_grounded_foot("curlet_foot_l", -0.115, -0.02, 0.060, 0.072, 0.088, foot_mat, col)
    rc.create_grounded_foot("curlet_foot_r",  0.115, -0.02, 0.060, 0.072, 0.088, foot_mat, col)

    vid = v["id"]
    if vid == "CUR-001":
        add_curlet_sprout(zmax, rc.make_solid_finish_material("mat_g", "#91B98A", "matte_vinyl"),
                          rc.make_solid_finish_material("mat_y", "#F5DC8E", "satin_vinyl"), col)
        add_puff_tail("cur001_tail", 0.24, rc.make_solid_finish_material("mat_t", "#FFF0D5", "matte_vinyl"), col)
    elif vid == "CUR-002":
        gm = rc.make_solid_finish_material("mat_bean_leaf", "#83AE78", "matte_vinyl")
        rc.create_swept_curve_mesh("cur002_stem", [Vector((0, 0, zmax - 0.03)), Vector((0, 0, zmax + 0.09))], [0.024, 0.018], gm, col)
        rc.create_sculpted_leaf_or_petal("cur002_l", Vector((-0.01, 0, zmax + 0.08)), (0, -64, 0), 0.16, 0.088, 0.028, 0.02, gm, col)
        rc.create_sculpted_leaf_or_petal("cur002_r", Vector(( 0.01, 0, zmax + 0.08)), (0,  64, 0), 0.16, 0.088, 0.028, 0.02, gm, col)
        add_puff_tail("cur002_tail", 0.24, rc.make_solid_finish_material("mat_bt", "#AFC78F", "matte_vinyl"), col)
    elif vid == "CUR-003":
        bm = rc.make_solid_finish_material("mat_berry", "#C66482", "satin_vinyl")
        lm = rc.make_solid_finish_material("mat_bleaf", "#86B69A", "matte_vinyl")
        for idx, off in enumerate((Vector((0, -0.02, zmax + 0.065)), Vector((-0.055, 0.01, zmax + 0.025)), Vector((0.055, 0.01, zmax + 0.025)))):
            sbm = bmesh.new(); bmesh.ops.create_uvsphere(sbm, u_segments=16, v_segments=12, radius=0.052)
            sm = bpy.data.meshes.new(f"cur003_berry_{idx}"); sbm.to_mesh(sm); sbm.free()
            so = bpy.data.objects.new(f"cur003_berry_{idx}", sm); rc.link_only(so, col); so.location = off
            rc.assign_simple_planar_uv(so); so.data.materials.append(bm); rc.set_smooth(so)
        rc.create_sculpted_leaf_or_petal("cur003_leaf_l", Vector((-0.02, 0.02, zmax + 0.04)), (0, -58, 0), 0.14, 0.072, 0.024, 0.015, lm, col)
        rc.create_sculpted_leaf_or_petal("cur003_leaf_r", Vector(( 0.02, 0.02, zmax + 0.04)), (0,  58, 0), 0.12, 0.064, 0.022, 0.015, lm, col)
        add_puff_tail("cur003_tail", 0.24, rc.make_solid_finish_material("mat_brt", "#E28CA6", "matte_vinyl"), col)
    elif vid == "CUR-004":
        cm = rc.make_solid_finish_material("mat_clover", "#68A88C", "matte_vinyl")
        rc.create_swept_curve_mesh("cur004_stem", [Vector((0, 0, zmax - 0.03)), Vector((0, 0, zmax + 0.13))], [0.020, 0.016], cm, col)
        rc.create_plump_flower_or_star("cur004_clover", Vector((0, 0, zmax + 0.16)), (0, 0, 0), 4, 0.135, 0.042, cm, col)
        for side in (-1.0, 1.0):
            rc.create_sculpted_leaf_or_petal(f"cur004_ear_{'l' if side<0 else 'r'}", Vector((side * 0.20, 0.0, zmax * 0.72)),
                                             (0, side * 42, 0), 0.10, 0.056, 0.026, 0.01, cm, col)
    elif vid == "CUR-005":
        pm = rc.make_solid_finish_material("mat_petal", "#ECA7BE", "matte_vinyl")
        ym = rc.make_solid_finish_material("mat_fctr", "#F7DA82", "satin_vinyl")
        rc.create_plump_flower_or_star("cur005_blossom", Vector((0, 0, zmax + 0.045)), (68, 0, 0), 5, 0.175, 0.050, pm, col, center_mat=ym)
        for side in (-1.0, 1.0):
            rc.create_sculpted_leaf_or_petal(f"cur005_ear_{'l' if side<0 else 'r'}", Vector((side * 0.21, 0.0, zmax * 0.68)),
                                             (0, side * 58, 0), 0.125, 0.068, 0.028, 0.015, pm, col)
    elif vid == "CUR-006":
        im = rc.make_solid_finish_material("mat_ice", "#B6DCF6", "crystal")
        rc.create_faceted_crystal("cur006_c0", [Vector((0, 0, zmax - 0.03)), Vector((0, 0, zmax + 0.16))], [0.052, 0.020], im, col, sides=6)
        for side in (-1.0, 1.0):
            rc.create_faceted_crystal(f"cur006_c_{'l' if side<0 else 'r'}",
                [Vector((side * 0.03, 0, zmax - 0.02)), Vector((side * 0.10, 0.01, zmax + 0.11))], [0.038, 0.016], im, col, sides=6)
        add_puff_tail("cur006_tail", 0.24, rc.make_solid_finish_material("mat_ft", "#D8CBF2", "pearl_opal"), col)
    elif vid == "CUR-007":
        cm = rc.make_solid_finish_material("mat_shroom_cap", "#C99185", "matte_vinyl")
        sm = rc.make_solid_finish_material("mat_shroom_stem", "#EFE3D2", "matte_vinyl")
        spm = rc.make_solid_finish_material("mat_shroom_spot", "#FFF4E6", "matte_vinyl")
        add_mushroom_cap(Vector((0, 0, zmax - 0.01)), 1.08, cm, sm, spm, col, "cur007_main")
        add_mushroom_cap(Vector((0.23, 0.08, zmax * 0.56)), 0.42, cm, sm, spm, col, "cur007_mini")
    elif vid == "CUR-008":
        am = rc.make_solid_finish_material("mat_amber", "#E9B759", "amber")
        lm = rc.make_solid_finish_material("mat_aleaf", "#E0A45A", "satin_vinyl")
        for side in (-1.0, 1.0):
            pts = rc.sample_cubic_bezier(
                Vector((side * 0.12, -0.02, zmax - 0.06)),
                Vector((side * 0.18, -0.02, zmax + 0.04)),
                Vector((side * 0.17,  0.00, zmax + 0.12)),
                Vector((side * 0.12,  0.02, zmax + 0.16)), steps=14,
            )
            rads = [0.036 * (1.0 - 0.62 * (i / 14)) for i in range(15)]
            rc.create_swept_curve_mesh(f"cur008_horn_{'l' if side<0 else 'r'}", pts, rads, am, col, ring_segs=14, cap_rings=3)
        rc.create_sculpted_leaf_or_petal("cur008_crest", Vector((0, 0, zmax - 0.01)), (0, 0, 0), 0.14, 0.066, 0.026, 0.015, lm, col)
        add_puff_tail("cur008_tail", 0.24, rc.make_solid_finish_material("mat_at", "#DBA674", "matte_vinyl"), col)
    elif vid == "CUR-009":
        mm = rc.make_solid_finish_material("mat_moon", "#F1E8CE", "pearl_opal")
        em = rc.make_solid_finish_material("mat_mear", "#C8C2EC", "pearl_opal")
        # Sculpted plush crescent moon
        pts, rads = [], []
        for i in range(21):
            t = -1.0 + 2.0 * (i / 20)
            ang = t * math.radians(105.0)
            pts.append(Vector((math.sin(ang) * 0.105, 0.0, zmax + 0.10 - math.cos(ang) * 0.095)))
            rads.append(max(0.010, 0.038 * (1.0 - 0.72 * t * t)))
        rc.create_swept_curve_mesh("cur009_moon", pts, rads, mm, col, ring_segs=14, cap_rings=3)
        for side in (-1.0, 1.0):
            rc.create_sculpted_leaf_or_petal(f"cur009_ear_{'l' if side<0 else 'r'}",
                Vector((side * 0.18, 0.0, zmax * 0.78)), (0, side * 112, 0), 0.21, 0.095, 0.042, 0.03, em, col)
    elif vid == "CUR-010":
        c_body = rc.make_solid_finish_material("mat_c10_b", "#A8DCCB", "iridescent")
        c_tip = rc.make_solid_finish_material("mat_c10_t", "#DDBCEB", "crystal")
        add_aurora_crystal_lotus(zmax, c_body, c_tip, col)

    rc.add_sockets(body, col)
    meta = rc.save_export_and_render_variant(
        out_dir, vid, yaw_deg=-26.0, elev_deg=9.0, dist_mult=3.15,
        render_multiview=(vid in ("CUR-001", "CUR-010")),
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
