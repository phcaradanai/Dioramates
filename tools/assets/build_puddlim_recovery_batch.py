"""Batch 4 — PUDDLIM A02-R Recovery (PUD-001 .. PUD-009).

Refined horizontal aqua capsule + sculpted teardrop paddle tail (replacing stubby
vertical disc!) + blended stubby legs — crafts all 9 native variants individually.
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

FAM = "puddlim"
OUT_ROOT = rc.VARIANTS_REC_DIR / FAM


def build_puddlim_body(col, name: str = "puddlim_body"):
    def sdf(p: Vector) -> float:
        # Smooth plump horizontal whale-capsule (~44 cm W, ~68 cm L, ~36 cm body H)
        d_f = rc.sd_ellipsoid(p, (0.0, -0.145, 0.215), (0.216, 0.218, 0.168))
        d_m = rc.sd_ellipsoid(p, (0.0,  0.000, 0.222), (0.222, 0.235, 0.172))
        d_b = rc.sd_ellipsoid(p, (0.0,  0.145, 0.212), (0.205, 0.210, 0.162))
        d = rc.smin(d_f, d_m, 0.085)
        return rc.smin(d, d_b, 0.085)

    return rc.build_sdf_quad_body(
        name, sdf, Vector((0.0, 0.0, 0.215)), ground_z_body=0.055,
        col=col, cuts=6, subsurf_levels=2, smooth_factor=0.16, smooth_iters=2, max_ray=0.58,
    )


def _puddlim_grad(c_body, c_belly, c_spot, pat=None, pat_hex="#FFFFFF"):
    cb = np.array(rc.hex_to_rgb255(c_body), dtype=np.float32)
    cl = np.array(rc.hex_to_rgb255(c_belly), dtype=np.float32)
    cs = np.array(rc.hex_to_rgb255(c_spot), dtype=np.float32)
    cp = np.array(rc.hex_to_rgb255(pat_hex), dtype=np.float32)

    def fn(wx, wy, wz, nx, ny, nz, b):
        xn = (wx - b["cx"]) / b["hw"]
        yn = (wy - b["cy"]) / b["hd"]
        zn = np.clip((wz - b["zmin"]) / b["hh"], 0.0, 1.0)
        # Soft lighter belly
        belly_t = 1.0 - rc.smoothstep(0.18, 0.42, zn)
        rgb = cb * (1 - belly_t[:, None] * 0.72) + cl * (belly_t[:, None] * 0.72)

        if pat == "pebble_spots":
            for sy, sz, sr in ((-0.20, 0.72, 0.14), (0.14, 0.64, 0.18), (0.42, 0.74, 0.10)):
                m = (((yn - sy) * 0.9) ** 2 + ((zn - sz) * 1.1) ** 2) < sr * sr
                rgb = np.where((m & (np.abs(xn) > 0.25))[:, None], cs, rgb)
        elif pat == "lily_spots":
            for sy, sz, sr in ((-0.12, 0.74, 0.15), (0.18, 0.68, 0.12), (0.42, 0.62, 0.09)):
                m = (((yn - sy) * 0.95) ** 2 + ((zn - sz) * 1.15) ** 2) < sr * sr
                rgb = np.where((m & (np.abs(xn) > 0.25))[:, None], cs, rgb)
        elif pat == "waves":
            w1 = np.abs(zn - (0.50 + 0.10 * np.sin(yn * 5.2))) < 0.036
            w2 = np.abs(zn - (0.37 + 0.09 * np.sin(yn * 5.8 + 0.8))) < 0.028
            rgb = np.where(((w1 | w2) & (np.abs(xn) > 0.35))[:, None], cp, rgb)
        elif pat == "drops":
            for sy, sz in ((-0.12, 0.66), (0.18, 0.56), (0.38, 0.70)):
                m = (((yn - sy) / 0.06) ** 2 + ((zn - sz) / 0.09) ** 2) < 1.0
                rgb = np.where((m & (np.abs(xn) > 0.35))[:, None], cp, rgb)
        elif pat == "pearlescent":
            u = np.clip(0.5 + 0.48 * yn + 0.25 * (zn - 0.5), 0.0, 1.0)
            p1 = np.array(rc.hex_to_rgb255("#B6DED8"), dtype=np.float32)
            p2 = np.array(rc.hex_to_rgb255("#E7EEF2"), dtype=np.float32)
            p3 = np.array(rc.hex_to_rgb255("#D7C8EB"), dtype=np.float32)
            rgb = np.where((u < 0.5)[:, None], p1 * (1 - u[:, None] * 2) + p2 * (u[:, None] * 2),
                           p2 * (1 - (u[:, None] - 0.5) * 2) + p3 * ((u[:, None] - 0.5) * 2))
            w = np.abs(zn - (0.48 + 0.09 * np.sin(yn * 5.0))) < 0.030
            rgb = np.where((w & (np.abs(xn) > 0.35))[:, None], np.array([252, 248, 255], dtype=np.float32), rgb)
        return rgb

    return fn


def add_teardrop_paddle_tail(name, mat, col, rot_x: float = 18.0, length: float = 0.22):
    spine = [Vector((0.0, 0.29, 0.21)), Vector((0.0, 0.38, 0.23)), Vector((0.0, 0.31 + length * 0.65, 0.26))]
    rads = [0.042, 0.072, 0.048]
    ob = rc.create_swept_curve_mesh(name, spine, rads, mat, col, ring_segs=16, cap_rings=3, ellip_x=0.38, ellip_y=1.0)
    ob.rotation_euler = (math.radians(rot_x), 0.0, 0.0)
    return ob


def add_coral_antler(name, side, mat, col):
    main = [Vector((side * 0.09, -0.14, 0.34)), Vector((side * 0.13, -0.14, 0.44)), Vector((side * 0.15, -0.12, 0.53))]
    rc.create_swept_curve_mesh(f"{name}_main", main, [0.024, 0.022, 0.016], mat, col, ring_segs=12, cap_rings=3)
    b1 = [Vector((side * 0.12, -0.14, 0.42)), Vector((side * 0.20, -0.13, 0.47))]
    rc.create_swept_curve_mesh(f"{name}_b1", b1, [0.018, 0.013], mat, col, ring_segs=10, cap_rings=3)
    b2 = [Vector((side * 0.14, -0.13, 0.47)), Vector((side * 0.08, -0.13, 0.52))]
    rc.create_swept_curve_mesh(f"{name}_b2", b2, [0.016, 0.012], mat, col, ring_segs=10, cap_rings=3)


VARIANTS = [
    dict(id="PUD-001", slug="original-puddlim", name="Original Puddlim", rarity="common",
         palette=["#B5DFE6", "#E1F3F1", "#83BBCB", "#ECA9B4"], c_body="#B5DFE6", c_belly="#E1F3F1", c_spot="#83BBCB",
         cheek="#ECA9B4", foot="#8EC4D2", finish="satin_vinyl", expr="open_smile", pat=None, pat_hex="#FFFFFF"),
    dict(id="PUD-002", slug="pebble", name="Pebble", rarity="common",
         palette=["#D5D0C7", "#B5B9BD", "#F0E5D5", "#DDAE9F"], c_body="#D5D0C7", c_belly="#F0E5D5", c_spot="#9AA0A6",
         cheek="#DDAE9F", foot="#C0B8AE", finish="matte_vinyl", expr="open_smile", pat="pebble_spots", pat_hex="#9AA0A6"),
    dict(id="PUD-003", slug="lilypad", name="Lilypad", rarity="common",
         palette=["#BCD8AE", "#87B59A", "#E5F0D6", "#E8B6BA"], c_body="#BCD8AE", c_belly="#E5F0D6", c_spot="#87B59A",
         cheek="#E8B6BA", foot="#9DC28E", finish="matte_vinyl", expr="happy_arc", pat="lily_spots", pat_hex="#87B59A"),
    dict(id="PUD-004", slug="axolumi", name="Axolumi", rarity="uncommon",
         palette=["#F1C9D5", "#D99EB5", "#FFF0E9", "#C9B7E5"], c_body="#F1C9D5", c_belly="#FFF0E9", c_spot="#D99EB5",
         cheek="#E598B2", foot="#E2B2C2", finish="satin_vinyl", expr="happy_d", pat=None, pat_hex="#FFFFFF"),
    dict(id="PUD-005", slug="blue-lagoon", name="Blue Lagoon", rarity="uncommon",
         palette=["#90D5D2", "#65B6C3", "#DDF3ED", "#F2B0A8"], c_body="#90D5D2", c_belly="#DDF3ED", c_spot="#65B6C3",
         cheek="#F2B0A8", foot="#6FBEC8", finish="satin_vinyl", expr="open_smile", pat="waves", pat_hex="#F0FCFA"),
    dict(id="PUD-006", slug="coralfin", name="Coralfin", rarity="rare",
         palette=["#F1BEAD", "#DB9089", "#FFF0DB", "#B7D9CF"], c_body="#F1BEAD", c_belly="#FFF0DB", c_spot="#DB9089",
         cheek="#E59892", foot="#E2A496", finish="satin_vinyl", expr="open_smile", pat="waves", pat_hex="#FFF4E6"),
    dict(id="PUD-007", slug="jellydrop", name="Jellydrop", rarity="rare",
         palette=["#D1D8EF", "#B5BCE4", "#E9D9EF", "#EAF6F8"], c_body="#D1D8EF", c_belly="#EAF6F8", c_spot="#B5BCE4",
         cheek="#DFB2D8", foot="#B5BCE4", finish="iridescent", expr="sleepy_u", pat="drops", pat_hex="#FFFFFF"),
    dict(id="PUD-008", slug="tidehorn", name="Tidehorn", rarity="epic",
         palette=["#A4D3CB", "#6CA9AB", "#F2E8D2", "#BDC9E5"], c_body="#A4D3CB", c_belly="#F2E8D2", c_spot="#6CA9AB",
         cheek="#EBB0B0", foot="#7CB4B0", finish="pearl_opal", expr="open_smile", pat="waves", pat_hex="#FFF8EC"),
    dict(id="PUD-009", slug="pearlescent", name="Pearlescent", rarity="legendary",
         palette=["#E7EEF2", "#B6DED8", "#D7C8EB", "#F5E7CD"], c_body="#E7EEF2", c_belly="#FFFFFF", c_spot="#B6DED8",
         cheek="#EAB8D4", foot="#C6BEE4", finish="iridescent", expr="sleepy_u", pat="pearlescent", pat_hex="#FFFFFF"),
]


def build_variant(v: dict):
    rc.clear_scene()
    col = rc.ensure_collection(f"Puddlim_{v['id']}")
    body = build_puddlim_body(col, "puddlim_body")
    bvh = rc.build_body_bvh(body)

    out_dir = OUT_ROOT / f"{v['id']}-{v['slug']}"
    tex_dir = out_dir / "textures"
    c_path, o_path = rc.bake_body_textures(
        body, tex_dir, v["id"],
        _puddlim_grad(v["c_body"], v["c_belly"], v["c_spot"], v["pat"], v["pat_hex"]),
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
        z_eye=0.225, eye_x=0.072, eye_r=0.020,
        eye_mat=eye_mat, mouth_mat=mouth_mat, cheek_mat=cheek_mat, col=col,
        cheek_x=0.118, cheek_z=0.188, cheek_rx=0.032, cheek_rz=0.026,
        mouth_z=0.200, mouth_w=0.024,
    )
    # 4 plump blended stubby legs
    for tag, fx, fy in (("fl", -0.115, -0.14), ("fr", 0.115, -0.14), ("bl", -0.115, 0.13), ("br", 0.115, 0.13)):
        rc.create_grounded_foot(f"puddlim_foot_{tag}", fx, fy, 0.052, 0.056, 0.110, foot_mat, col)

    vid = v["id"]
    tail_mat = rc.make_solid_finish_material(f"mat_{vid}_tail", v["c_spot"], v["finish"])
    if vid == "PUD-001":
        add_teardrop_paddle_tail("pud001_tail", tail_mat, col)
    elif vid == "PUD-002":
        add_teardrop_paddle_tail("pud002_tail", rc.make_solid_finish_material("mat_pt", "#D5D0C7", "matte_vinyl"), col)
        for side in (-1.0, 1.0):
            rc.create_grounded_foot(f"pud002_nub_{'l' if side<0 else 'r'}", side * 0.11, -0.12, 0.032, 0.032, 0.06, tail_mat, col).location.z = 0.31
    elif vid == "PUD-003":
        gm = rc.make_solid_finish_material("mat_lg", "#87B59A", "matte_vinyl")
        rc.create_swept_curve_mesh("pud003_sprout", [Vector((0, -0.12, 0.34)), Vector((0, -0.10, 0.45))], [0.018, 0.014], gm, col)
        rc.create_sculpted_leaf_or_petal("pud003_sl", Vector((-0.01, -0.10, 0.45)), (0, -64, 0), 0.12, 0.065, 0.022, 0.015, gm, col)
        rc.create_sculpted_leaf_or_petal("pud003_sr", Vector(( 0.01, -0.10, 0.45)), (0,  64, 0), 0.12, 0.065, 0.022, 0.015, gm, col)
        rc.create_sculpted_leaf_or_petal("pud003_tail", Vector((0.0, 0.31, 0.22)), (-68, 0, 0), 0.22, 0.17, 0.032, 0.01, gm, col)
    elif vid == "PUD-004":
        gm = rc.make_solid_finish_material("mat_gill", "#DF96B0", "satin_vinyl")
        for side in (-1.0, 1.0):
            for idx, (dz, ang) in enumerate(((0.29, 24), (0.23, 0), (0.17, -22))):
                rc.create_sculpted_leaf_or_petal(f"pud004_g_{side}_{idx}", Vector((side * 0.20, -0.09, dz)),
                                                 (0, side * (86 - ang), 0), 0.11, 0.044, 0.024, 0.012, gm, col)
        rc.create_radial_fan_tail("pud004_tail", Vector((0.0, 0.30, 0.22)), (0, 0, 0), 0.16, 7, 0.044, gm, col)
    elif vid == "PUD-005":
        rc.create_sculpted_leaf_or_petal("pud005_dorsal", Vector((0.0, 0.02, 0.35)), (-28, 0, 0), 0.13, 0.088, 0.032, -0.02, tail_mat, col)
        rc.create_radial_fan_tail("pud005_tail", Vector((0.0, 0.31, 0.22)), (0, 0, 0), 0.16, 3, 0.046, tail_mat, col)
    elif vid == "PUD-006":
        cm = rc.make_solid_finish_material("mat_coral", "#E89688", "satin_vinyl")
        add_coral_antler("pud006_al", -1.0, cm, col)
        add_coral_antler("pud006_ar",  1.0, cm, col)
        for side in (-1.0, 1.0):
            rc.create_radial_fan_tail(f"pud006_fin_{'l' if side<0 else 'r'}", Vector((side * 0.20, -0.06, 0.19)), (0, 0, side * -52), 0.095, 4, 0.028, cm, col)
        rc.create_radial_fan_tail("pud006_tail", Vector((0.0, 0.31, 0.22)), (0, 0, 0), 0.17, 5, 0.042, cm, col)
    elif vid == "PUD-007":
        jm = rc.make_solid_finish_material("mat_jelly", "#D6E2FA", "crystal")
        for side in (-1.0, 1.0):
            rc.create_sculpted_leaf_or_petal(f"pud007_fin_{'l' if side<0 else 'r'}", Vector((side * 0.20, -0.04, 0.22)), (22, side * 105, 0), 0.13, 0.072, 0.030, 0.015, jm, col)
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=0.095)
        tm = bpy.data.meshes.new("pud007_tail"); bm.to_mesh(tm); bm.free()
        to = bpy.data.objects.new("pud007_tail", tm); rc.link_only(to, col); to.location = Vector((0.0, 0.35, 0.24))
        rc.assign_simple_planar_uv(to); to.data.materials.append(jm); rc.set_smooth(to)
    elif vid == "PUD-008":
        hm = rc.make_solid_finish_material("mat_tide_horn", "#F2E8D2", "pearl_opal")
        for side in (-1.0, 1.0):
            pts, rads = [], []
            for i in range(20):
                t = i / 19
                ang = t * math.tau * 1.1
                r_o = 0.065 * (1.0 - t * 0.48)
                pts.append(Vector((side * (0.12 + t * 0.035), -0.10 + math.cos(ang) * r_o, 0.35 + math.sin(ang) * r_o)))
                rads.append(0.038 * (1.0 - t * 0.45))
            rc.create_swept_curve_mesh(f"pud008_horn_{'l' if side<0 else 'r'}", pts, rads, hm, col, ring_segs=14, cap_rings=3)
        tpts = [Vector((0, 0.28, 0.22)), Vector((0, 0.40, 0.27)), Vector((0, 0.42, 0.38)), Vector((0, 0.33, 0.39))]
        rc.create_swept_curve_mesh("pud008_tail", tpts, [0.056, 0.052, 0.042, 0.026], tail_mat, col, ring_segs=14, cap_rings=3)
    elif vid == "PUD-009":
        pm = rc.make_solid_finish_material("mat_pearl_bud", "#EEDEF8", "iridescent")
        sm = rc.make_solid_finish_material("mat_shell_tail", "#E6DDF8", "pearl_opal")
        for side in (-1.0, 1.0):
            pbm = bmesh.new(); bmesh.ops.create_uvsphere(pbm, u_segments=16, v_segments=12, radius=0.044)
            pmesh = bpy.data.meshes.new(f"pud009_orb_{'l' if side<0 else 'r'}"); pbm.to_mesh(pmesh); pbm.free()
            po = bpy.data.objects.new(f"pud009_orb_{'l' if side<0 else 'r'}", pmesh); rc.link_only(po, col)
            po.location = Vector((side * 0.095, -0.14, 0.365))
            rc.assign_simple_planar_uv(po); po.data.materials.append(pm); rc.set_smooth(po)
            rc.create_radial_fan_tail(f"pud009_fin_{'l' if side<0 else 'r'}", Vector((side * 0.20, -0.05, 0.19)), (0, 0, side * -54), 0.10, 4, 0.028, pm, col)
        rc.create_radial_fan_tail("pud009_shell_tail", Vector((0.0, 0.30, 0.23)), (0, 0, 0), 0.20, 7, 0.046, sm, col)

    rc.add_sockets(body, col)
    meta = rc.save_export_and_render_variant(
        out_dir, vid, yaw_deg=-48.0, elev_deg=11.0, dist_mult=3.10,
        render_multiview=(vid in ("PUD-001", "PUD-009")),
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
