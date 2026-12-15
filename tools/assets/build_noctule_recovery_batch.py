"""Batch 6 — NOCTULE A02-R Recovery (NOC-001 .. NOC-008).

Soft pillow-cube body + thick volumetric 3-scallop cushion wings (eliminating
flat vertical slabs!) + plump rounded corner ears + compact rounded feet —
crafts all 8 native variants individually.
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

FAM = "noctule"
OUT_ROOT = rc.VARIANTS_REC_DIR / FAM


def build_noctule_body(col, name: str = "noctule_body"):
    def sdf(p: Vector) -> float:
        # Soft plump rounded pillow-cube (~44 cm W, ~38 cm D, ~40 cm H body)
        d_box = rc.sd_round_box(p, (0.0, 0.0, 0.255), (0.155, 0.125, 0.132), 0.068)
        d_pillow = rc.sd_ellipsoid(p, (0.0, -0.01, 0.252), (0.245, 0.205, 0.215))
        return rc.smin(d_box, d_pillow, 0.045)

    return rc.build_sdf_quad_body(
        name, sdf, Vector((0.0, 0.0, 0.255)), ground_z_body=0.058,
        col=col, cuts=6, subsurf_levels=2, smooth_factor=0.16, smooth_iters=2, max_ray=0.52,
    )


def _noctule_grad(c_body, c_belly, c_pat, pat=None):
    cb = np.array(rc.hex_to_rgb255(c_body), dtype=np.float32)
    cl = np.array(rc.hex_to_rgb255(c_belly), dtype=np.float32)
    cp = np.array(rc.hex_to_rgb255(c_pat), dtype=np.float32)

    def fn(wx, wy, wz, nx, ny, nz, b):
        xn = (wx - b["cx"]) / b["hw"]
        zn = np.clip((wz - b["zmin"]) / b["hh"], 0.0, 1.0)
        low_t = (1.0 - rc.smoothstep(0.10, 0.36, zn))[:, None]
        rgb = cb * (1 - low_t * 0.28) + cl * (low_t * 0.28)

        if pat == "crescent_cheek":
            # Cream crescent moon on right cheek
            dx, dz = xn - 0.50, zn - 0.36
            c = ((dx * dx + dz * dz) < 0.018) & (((dx - 0.045) ** 2 + (dz - 0.025) ** 2) > 0.014)
            rgb = np.where((c & (ny < -0.15))[:, None], cp, rgb)
        elif pat == "calico":
            for sx, sz, sr in ((-0.46, 0.72, 0.22), (0.38, 0.80, 0.18), (0.58, 0.30, 0.16)):
                m = ((xn - sx) ** 2 + (zn - sz) ** 2) < sr * sr
                rgb = np.where((m & (ny < 0.3))[:, None], cp, rgb)
        elif pat == "scallop_belly":
            m = zn < (0.28 + 0.06 * np.cos(xn * 8.5))
            rgb = np.where((m & (ny < -0.15))[:, None], cl, rgb)
        elif pat == "sonar_arcs":
            # 3 crisp white curved sonar arcs on belly
            r = np.sqrt((xn * 1.15) ** 2 + ((zn - 0.06) * 1.5) ** 2)
            a = ((np.abs(r - 0.18) < 0.024) | (np.abs(r - 0.28) < 0.024) | (np.abs(r - 0.38) < 0.024)) & (zn > 0.06) & (zn < 0.36)
            rgb = np.where((a & (ny < -0.45))[:, None], cp, rgb)
        elif pat == "eclipse":
            # Golden eclipse ring on belly + tiny 4-pt stars
            dx, dz = xn, zn - 0.22
            r = np.sqrt(dx * dx + dz * dz)
            ring = np.abs(r - 0.16) < 0.030
            sdx, sdz = np.abs(xn - 0.56), np.abs(zn - 0.30)
            st = ((sdx + sdz) < 0.11) & (sdx * sdz < 0.0014)
            rgb = np.where(((ring | st) & (ny < -0.30))[:, None], cp, rgb)
        elif pat == "nyxora_stars":
            # Forehead diamond star + flank stars
            for sx, sz, sr in ((0.0, 0.78, 0.11), (0.52, 0.26, 0.09), (-0.52, 0.28, 0.08)):
                dx, dz = np.abs(xn - sx), np.abs(zn - sz)
                st = ((dx + dz) < sr * 1.1) & (dx * dz < sr * sr * 0.14)
                rgb = np.where((st & (ny < -0.25))[:, None], cp, rgb)
        return rgb

    return fn


def add_cat_ear(name, loc: Vector, side: float, outer_mat, inner_mat, col, flop: bool = False):
    rot = (20, side * 124, 0) if flop else (0, side * 12, 0)
    rc.create_sculpted_leaf_or_petal(name, loc, rot, 0.14, 0.125, 0.062, -0.02 if flop else 0.01, outer_mat, col)
    if inner_mat is not None and not flop:
        rc.create_sculpted_leaf_or_petal(f"{name}_in", loc + Vector((0.0, -0.020, 0.01)), rot, 0.095, 0.075, 0.034, 0.008, inner_mat, col)


VARIANTS = [
    dict(id="NOC-001", slug="original-noctule", name="Original Noctule", rarity="common",
         palette=["#C8BCE8", "#82C4C0", "#A99BD4", "#EDB5C9"], c_body="#C8BCE8", c_belly="#DDD4F4", c_pat="#FFFFFF",
         wing="#9BE4DC", inner="#EDB5C9", cheek="#EDB5C9", foot="#A99BD4", finish="matte_vinyl", expr="open_smile", pat=None),
    dict(id="NOC-002", slug="duskie", name="Duskie", rarity="common",
         palette=["#E5B8C8", "#C5ADD8", "#F3D7C7", "#BA8FAB"], c_body="#E5B8C8", c_belly="#F3D7C7", c_pat="#FFF6E8",
         wing="#C5ADD8", inner="#F3D7C7", cheek="#BA8FAB", foot="#CF9EB2", finish="matte_vinyl", expr="open_smile", pat="crescent_cheek"),
    dict(id="NOC-003", slug="mochibat", name="Mochibat", rarity="common",
         palette=["#F0DDC6", "#BFA18D", "#D8B8A4", "#E9B5AC"], c_body="#F0DDC6", c_belly="#FFF5E8", c_pat="#BFA18D",
         wing="#C9A890", inner="#E9B5AC", cheek="#E9B5AC", foot="#D8B8A4", finish="matte_vinyl", expr="happy_arc", pat="calico"),
    dict(id="NOC-004", slug="mothkin", name="Mothkin", rarity="uncommon",
         palette=["#C5D4B6", "#F0E5CB", "#C8A47C", "#D9A9A8"], c_body="#C5D4B6", c_belly="#F0E5CB", c_pat="#F0E5CB",
         wing="#F0E5CB", inner="#D9A9A8", cheek="#E8B0AC", foot="#AEC09E", finish="matte_vinyl", expr="sleepy_u", pat="scallop_belly"),
    dict(id="NOC-005", slug="vampuff", name="Vampuff", rarity="uncommon",
         palette=["#947EAD", "#B9829C", "#694F82", "#E4B1BA"], c_body="#947EAD", c_belly="#B29EC8", c_pat="#E4B1BA",
         wing="#7D6296", inner="#E4B1BA", cheek="#E4B1BA", foot="#694F82", finish="satin_vinyl", expr="fangs", pat=None),
    dict(id="NOC-006", slug="echowing", name="Echowing", rarity="rare",
         palette=["#AFC3E8", "#8FCBCB", "#789BBF", "#DAD5F1"], c_body="#AFC3E8", c_belly="#DAD5F1", c_pat="#FFFFFF",
         wing="#8FCBCB", inner="#DAD5F1", cheek="#F0B4CA", foot="#8EA8D6", finish="satin_vinyl", expr="surprised_o", pat="sonar_arcs"),
    dict(id="NOC-007", slug="eclipse", name="Eclipse", rarity="epic",
         palette=["#555875", "#8384AC", "#D5B486", "#C7B9DD"], c_body="#5C5E7E", c_belly="#8384AC", c_pat="#F0CE90",
         wing="#72689C", inner="#E6C27E", cheek="#D8A6B8", foot="#4B4C66", finish="pearl_opal", expr="sleepy_u", pat="eclipse"),
    dict(id="NOC-008", slug="nyxora", name="Nyxora", rarity="legendary",
         palette=["#464561", "#7772A2", "#65A5AD", "#D9C4E6"], c_body="#565278", c_belly="#7772A2", c_pat="#F4DC9A",
         wing="#9AD4DE", inner="#D9C4E6", cheek="#DDAEC8", foot="#464561", finish="iridescent", expr="happy_d", pat="nyxora_stars"),
]


def build_variant(v: dict):
    rc.clear_scene()
    col = rc.ensure_collection(f"Noctule_{v['id']}")
    body = build_noctule_body(col, "noctule_body")
    bvh = rc.build_body_bvh(body)

    out_dir = OUT_ROOT / f"{v['id']}-{v['slug']}"
    tex_dir = out_dir / "textures"
    c_path, o_path = rc.bake_body_textures(
        body, tex_dir, v["id"],
        _noctule_grad(v["c_body"], v["c_belly"], v["c_pat"], v["pat"]),
        tex_size=1024, rough_base=rc.FINISH_PRESETS[v["finish"]]["rough"],
    )
    eye_path_l = rc.generate_bead_eye_texture(tex_dir / "eye_l.png", "#D8A6E8" if v["id"] == "NOC-008" else "#4A332B")
    eye_path_r = rc.generate_bead_eye_texture(tex_dir / "eye_r.png", "#9CE4E8" if v["id"] == "NOC-008" else "#4A332B")

    body_mat = rc.make_textured_material(f"mat_{v['id']}_body", c_path, o_path, v["finish"])
    eye_mat_l = rc.make_eye_material(f"mat_{v['id']}_eye_l", eye_path_l)
    eye_mat_r = rc.make_eye_material(f"mat_{v['id']}_eye_r", eye_path_r)
    mouth_mat = rc.make_solid_finish_material(f"mat_{v['id']}_mouth", "#4B342D" if v["id"] != "NOC-008" else "#F4E2BE", "satin_vinyl")
    cheek_mat = rc.make_solid_finish_material(f"mat_{v['id']}_cheek", v["cheek"], "matte_vinyl")
    foot_mat = rc.make_solid_finish_material(f"mat_{v['id']}_foot", v["foot"], v["finish"])
    ear_mat = rc.make_solid_finish_material(f"mat_{v['id']}_ear", v["c_body"], v["finish"])
    inner_mat = rc.make_solid_finish_material(f"mat_{v['id']}_inner", v["inner"], "matte_vinyl")
    body.data.materials.clear()
    body.data.materials.append(body_mat)

    rc.create_face_expression(
        bvh, v["id"].lower(), v["expr"],
        z_eye=0.268, eye_x=0.078, eye_r=0.021,
        eye_mat=eye_mat_l, eye_mat_r=eye_mat_r, mouth_mat=mouth_mat, cheek_mat=cheek_mat, col=col,
        cheek_x=0.128, cheek_z=0.228, cheek_rx=0.036, cheek_rz=0.028,
        mouth_z=0.244, mouth_w=0.026,
    )
    for tag, fx, fy in (("fl", -0.11, -0.09), ("fr", 0.11, -0.09), ("bl", -0.11, 0.09), ("br", 0.11, 0.09)):
        rc.create_grounded_foot(f"noctule_foot_{tag}", fx, fy, 0.050, 0.054, 0.098, foot_mat, col)

    vid = v["id"]
    wing_fin = "iridescent" if vid == "NOC-008" else ("pearl_opal" if vid == "NOC-007" else "satin_vinyl")
    wing_mat = rc.make_solid_finish_material(f"mat_{vid}_wing", v["wing"], wing_fin)

    # Corner ears
    if vid == "NOC-002":
        add_cat_ear("noc002_el", Vector((-0.14, 0.0, 0.40)), -1.0, ear_mat, inner_mat, col)
        add_cat_ear("noc002_er", Vector(( 0.16, 0.0, 0.41)),  1.0, ear_mat, None, col, flop=True)
    elif vid == "NOC-004":
        ant_m = rc.make_solid_finish_material("mat_ant", "#F0E5CB", "satin_vinyl")
        for side in (-1.0, 1.0):
            rc.create_swept_curve_mesh(f"noc004_ant_{'l' if side<0 else 'r'}",
                [Vector((side * 0.08, -0.02, 0.42)), Vector((side * 0.10, -0.04, 0.51))], [0.014, 0.011], ant_m, col)
            bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=10, radius=0.024)
            m = bpy.data.meshes.new(f"noc004_bulb_{side}"); bm.to_mesh(m); bm.free()
            bo = bpy.data.objects.new(f"noc004_bulb_{side}", m); rc.link_only(bo, col); bo.location = Vector((side * 0.10, -0.04, 0.52))
            rc.assign_simple_planar_uv(bo); bo.data.materials.append(ant_m); rc.set_smooth(bo)
    elif vid == "NOC-008":
        cm = rc.make_solid_finish_material("mat_nyx_horn", "#D9C4E6", "crystal")
        for side in (-1.0, 1.0):
            rc.create_faceted_crystal(f"noc008_horn_{'l' if side<0 else 'r'}",
                [Vector((side * 0.13, -0.02, 0.41)), Vector((side * 0.15, -0.01, 0.54))], [0.038, 0.016], cm, col, sides=6)
    else:
        add_cat_ear(f"{vid}_el", Vector((-0.14, 0.0, 0.40)), -1.0, ear_mat, inner_mat, col)
        add_cat_ear(f"{vid}_er", Vector(( 0.14, 0.0, 0.40)),  1.0, ear_mat, inner_mat, col)

    # Plump sculpted 3D cushion wings
    if vid == "NOC-004":
        for side in (-1.0, 1.0):
            rc.create_scalloped_wing(f"noc004_w_{'l' if side<0 else 'r'}", Vector((side * 0.21, 0.02, 0.27)), side, 0.21, 0.24, 0.056, 2, wing_mat, col, -12.0)
    elif vid == "NOC-008":
        w2 = rc.make_solid_finish_material("mat_nyx_w2", "#D9C4E6", "iridescent")
        for side in (-1.0, 1.0):
            rc.create_scalloped_wing(f"noc008_w1_{'l' if side<0 else 'r'}", Vector((side * 0.21, 0.02, 0.28)), side, 0.24, 0.22, 0.052, 3, wing_mat, col, -16.0)
            rc.create_scalloped_wing(f"noc008_w2_{'l' if side<0 else 'r'}", Vector((side * 0.21, 0.04, 0.20)), side, 0.17, 0.16, 0.046, 2, w2, col, -24.0)
    else:
        for side in (-1.0, 1.0):
            rc.create_scalloped_wing(f"{vid}_w_{'l' if side<0 else 'r'}", Vector((side * 0.21, 0.02, 0.27)), side, 0.20, 0.18, 0.056, 3, wing_mat, col, -14.0)

    # Optional cute vamp belly heart
    if vid == "NOC-005":
        rc.create_flush_patch("noc005_heart", bvh, 0.0, 0.165, 0.042, 0.036, cheek_mat, col, proud=0.0034, heart=True)

    # Curled tail for Echowing / Eclipse / Nyxora / Vampuff
    if vid in ("NOC-005", "NOC-006", "NOC-007", "NOC-008"):
        tmat = rc.make_solid_finish_material(f"mat_{vid}_t", v["inner"] if vid == "NOC-007" else v["c_belly"], wing_fin)
        pts = [Vector((0.18, 0.14, 0.16)), Vector((0.26, 0.18, 0.20)), Vector((0.28, 0.16, 0.28)), Vector((0.22, 0.14, 0.29))]
        rc.create_swept_curve_mesh(f"{vid}_tail", pts, [0.026, 0.024, 0.020, 0.015], tmat, col, ring_segs=12, cap_rings=3)

    rc.add_sockets(body, col)
    meta = rc.save_export_and_render_variant(
        out_dir, vid, yaw_deg=-26.0, elev_deg=10.0, dist_mult=3.15,
        render_multiview=(vid in ("NOC-001", "NOC-008")),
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
