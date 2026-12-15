"""Batch 3 — PIPKIN A02-R Recovery (PIP-001 .. PIP-009).

Rebuilds the Pipkin spherical foundation with thick plump sculpted bunny ears
(eliminating thin blade ears!), flush cheeks, satin bead eyes, cream belly, and
grounded oval feet — then crafts all 9 native variants individually.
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

FAM = "pipkin"
OUT_ROOT = rc.VARIANTS_REC_DIR / FAM


def build_pipkin_body(col, name: str = "pipkin_body"):
    def sdf(p: Vector) -> float:
        d_main = rc.sd_ellipsoid(p, (0.0, 0.0, 0.255), (0.258, 0.248, 0.244))
        d_belly = rc.sd_ellipsoid(p, (0.0, -0.015, 0.200), (0.242, 0.238, 0.190))
        return rc.smin(d_main, d_belly, 0.060)

    return rc.build_sdf_quad_body(
        name, sdf, Vector((0.0, 0.0, 0.255)), ground_z_body=0.044,
        col=col, cuts=6, subsurf_levels=2, smooth_factor=0.16, smooth_iters=2,
    )


def _pipkin_grad(c_body, c_belly, c_shade, pat=None, pat_hex="#FFFFFF"):
    cb = np.array(rc.hex_to_rgb255(c_body), dtype=np.float32)
    cl = np.array(rc.hex_to_rgb255(c_belly), dtype=np.float32)
    cs = np.array(rc.hex_to_rgb255(c_shade), dtype=np.float32)
    cp = np.array(rc.hex_to_rgb255(pat_hex), dtype=np.float32)

    def fn(wx, wy, wz, nx, ny, nz, b):
        xn = (wx - b["cx"]) / b["hw"]
        zn = np.clip((wz - b["zmin"]) / b["hh"], 0.0, 1.0)
        low_t = np.clip((0.36 - zn) / 0.36, 0.0, 1.0)
        rgb = cb * (1 - low_t[:, None] * 0.45) + cs * (low_t[:, None] * 0.45)
        # Soft cream belly/face patch
        bd = np.sqrt((xn * 1.18) ** 2 + ((zn - 0.28) * 1.32) ** 2)
        bm = (1.0 - rc.smoothstep(0.45, 0.72, bd)) * (ny < -0.15)
        rgb = rgb * (1 - 0.85 * bm[:, None]) + cl * (0.85 * bm[:, None])

        if pat == "coco_split":
            sm = (xn > 0.12 - 0.38 * zn) & (ny < -0.05)
            rgb = np.where(sm[:, None], cl, rgb)
        elif pat == "moss_spots":
            for fx, fz, fr in ((-0.52, 0.38, 0.13), (-0.64, 0.56, 0.09), (0.56, 0.32, 0.11)):
                m = ((xn - fx) ** 2 + (zn - fz) ** 2) < fr * fr
                rgb = np.where((m & (ny < 0.35))[:, None], cp, rgb)
        elif pat == "blossom":
            # Belly pink cherry blossom + side petal dots
            dx, dz = xn, zn - 0.24
            r = np.sqrt(dx * dx + dz * dz)
            ang = np.arctan2(dz, dx)
            fl = (r < 0.16 + 0.06 * np.cos(ang * 5.0)) & (r > 0.03) & (ny < -0.35)
            rgb = np.where(fl[:, None], cp, rgb)
        elif pat == "snowflake":
            cx, cz = -0.52, 0.46
            dx, dz = xn - cx, zn - cz
            r = np.sqrt(dx * dx + dz * dz)
            ang = np.arctan2(dz, dx)
            spoke = (np.abs(np.sin(ang * 3.0)) < 0.15) & (r < 0.22)
            rgb = np.where((spoke & (ny < 0.25))[:, None], cp, rgb)
        elif pat == "honeycomb":
            # Crisp warm hexagonal-cell cluster on flank
            for hx, hz in ((-0.46, 0.42), (-0.60, 0.34), (-0.54, 0.24), (-0.38, 0.30)):
                dx, dz = np.abs(xn - hx), np.abs(zn - hz)
                cell = (dx * 0.866 + dz * 0.5 < 0.072) & (dz < 0.062)
                rgb = np.where((cell & (ny < 0.25))[:, None], cp, rgb)
        elif pat == "stars":
            for sx, sz, sr in ((-0.52, 0.52, 0.095), (-0.42, 0.34, 0.065), (0.52, 0.48, 0.075)):
                dx, dz = np.abs(xn - sx), np.abs(zn - sz)
                m = ((dx + dz) < sr * 1.1) & (dx * dz < sr * sr * 0.16) & (ny < 0.25)
                rgb = np.where(m[:, None], cp, rgb)
        elif pat == "celestip":
            u = np.clip(0.5 + 0.44 * xn + 0.26 * (zn - 0.5), 0.0, 1.0)
            p1 = np.array(rc.hex_to_rgb255("#DCC6F0"), dtype=np.float32)
            p2 = np.array(rc.hex_to_rgb255("#E8F2F8"), dtype=np.float32)
            p3 = np.array(rc.hex_to_rgb255("#B9DFD5"), dtype=np.float32)
            rgb = np.where((u < 0.5)[:, None], p1 * (1 - u[:, None] * 2) + p2 * (u[:, None] * 2),
                           p2 * (1 - (u[:, None] - 0.5) * 2) + p3 * ((u[:, None] - 0.5) * 2))
            # Soft belly flower + star
            dx, dz = xn, zn - 0.24
            r = np.sqrt(dx * dx + dz * dz)
            ang = np.arctan2(dz, dx)
            fl = (r < 0.15 + 0.055 * np.cos(ang * 5.0)) & (r > 0.03) & (ny < -0.35)
            rgb = np.where(fl[:, None], np.array(rc.hex_to_rgb255("#C9A8E2"), dtype=np.float32), rgb)
            sdx, sdz = np.abs(xn + 0.46), np.abs(zn - 0.42)
            st = ((sdx + sdz) < 0.10) & (sdx * sdz < 0.0014) & (ny < 0.1)
            rgb = np.where(st[:, None], np.array(rc.hex_to_rgb255("#F5DDA5"), dtype=np.float32), rgb)
        return rgb

    return fn


def add_plump_bunny_ear(name, loc: Vector, rot_deg: tuple[float, float, float],
                        length: float, width: float, thickness: float,
                        outer_mat, inner_mat, col, curl: float = 0.015):
    rc.create_sculpted_leaf_or_petal(name, loc, rot_deg, length, width, thickness, curl, outer_mat, col)
    if inner_mat is not None:
        in_loc = loc + Vector((0.0, -thickness * 0.28, length * 0.06))
        rc.create_sculpted_leaf_or_petal(f"{name}_inner", in_loc, rot_deg, length * 0.78, width * 0.58, thickness * 0.42, curl * 0.9, inner_mat, col)


def add_puff_tail(name, y_pos, mat, col, radius=0.072):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=radius)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    ob = bpy.data.objects.new(name, m)
    rc.link_only(ob, col)
    ob.location = Vector((0.0, y_pos, 0.20))
    rc.assign_simple_planar_uv(ob)
    ob.data.materials.append(mat)
    rc.set_smooth(ob)
    return ob


VARIANTS = [
    dict(id="PIP-001", slug="pipkin", name="Pipkin", rarity="common",
         palette=["#EEDAC5", "#FFF5EA", "#F2B5B0", "#C9A68E"], c_body="#EEDAC5", c_belly="#FFF5EA", c_shade="#D8BFA4",
         cheek="#F2B5B0", foot="#C9A68E", inner="#F2B5B0", finish="matte_vinyl", expr="open_smile", pat=None, pat_hex="#FFFFFF"),
    dict(id="PIP-002", slug="coco", name="Coco", rarity="common",
         palette=["#BC947C", "#F1DCC6", "#926C5D", "#E9B7B2"], c_body="#BC947C", c_belly="#F1DCC6", c_shade="#926C5D",
         cheek="#E9B7B2", foot="#926C5D", inner="#E9B7B2", finish="matte_vinyl", expr="open_smile", pat="coco_split", pat_hex="#F1DCC6"),
    dict(id="PIP-003", slug="peachlop", name="Peachlop", rarity="common",
         palette=["#F4C5B5", "#FFF0DE", "#DA94A0", "#E8AD91"], c_body="#F4C5B5", c_belly="#FFF0DE", c_shade="#E8AD91",
         cheek="#DA94A0", foot="#E8AD91", inner="#E8AD91", finish="matte_vinyl", expr="happy_arc", pat=None, pat_hex="#FFFFFF", heart=True),
    dict(id="PIP-004", slug="mossbun", name="Mossbun", rarity="uncommon",
         palette=["#C5D6AD", "#8EA77A", "#F0E7CE", "#B6C68E"], c_body="#C5D6AD", c_belly="#F0E7CE", c_shade="#9BB486",
         cheek="#E8AAA4", foot="#8EA77A", inner="#A8C08E", finish="matte_vinyl", expr="open_smile", pat="moss_spots", pat_hex="#8EA77A"),
    dict(id="PIP-005", slug="petalop", name="Petalop", rarity="uncommon",
         palette=["#E8C5D9", "#CB96B7", "#FFF0E0", "#A4C6A2"], c_body="#E8C5D9", c_belly="#FFF0E0", c_shade="#D4A6C2",
         cheek="#E296B2", foot="#CB96B7", inner="#F6D8E8", finish="satin_vinyl", expr="happy_d", pat="blossom", pat_hex="#D694B8"),
    dict(id="PIP-006", slug="snowdrop", name="Snowdrop", rarity="rare",
         palette=["#E8F1F5", "#B6D7E6", "#C5C5E5", "#FFFFFF"], c_body="#F0F6FA", c_belly="#FFFFFF", c_shade="#C5D2EA",
         cheek="#E6B8D4", foot="#B6D7E6", inner="#C5C5E5", finish="pearl_opal", expr="sleepy_u", pat="snowflake", pat_hex="#B6D7E6"),
    dict(id="PIP-007", slug="honeyhop", name="Honeyhop", rarity="rare",
         palette=["#F3D397", "#D7AA65", "#FFF1C9", "#BD9274"], c_body="#F3D397", c_belly="#FFF1C9", c_shade="#E0B670",
         cheek="#EBA898", foot="#D7AA65", inner="#E6BC72", finish="satin_vinyl", expr="open_smile", pat="honeycomb", pat_hex="#D7AA65"),
    dict(id="PIP-008", slug="dreamlop", name="Dreamlop", rarity="epic",
         palette=["#C8BCE7", "#A5AEDC", "#F0DDEC", "#FFF0CD"], c_body="#C8BCE7", c_belly="#F0DDEC", c_shade="#A5AEDC",
         cheek="#E8AECF", foot="#A5AEDC", inner="#E8D8F8", finish="pearl_opal", expr="sleepy_u", pat="stars", pat_hex="#FFF0CD"),
    dict(id="PIP-009", slug="celestip", name="Celestip", rarity="legendary",
         palette=["#E4EAF5", "#B9DFD5", "#DCC6F0", "#F5DDA5"], c_body="#E4EAF5", c_belly="#FFFFFF", c_shade="#DCC6F0",
         cheek="#EAB4D4", foot="#C6BCE4", inner="#B9DFD5", finish="iridescent", expr="open_smile", pat="celestip", pat_hex="#F5DDA5"),
]


def build_variant(v: dict):
    rc.clear_scene()
    col = rc.ensure_collection(f"Pipkin_{v['id']}")
    body = build_pipkin_body(col, "pipkin_body")
    bvh = rc.build_body_bvh(body)
    deps = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(deps)
    zmax = max((ev.matrix_world @ pt.co).z for pt in ev.data.vertices)
    ev.to_mesh_clear()

    out_dir = OUT_ROOT / f"{v['id']}-{v['slug']}"
    tex_dir = out_dir / "textures"
    c_path, o_path = rc.bake_body_textures(
        body, tex_dir, v["id"],
        _pipkin_grad(v["c_body"], v["c_belly"], v["c_shade"], v["pat"], v["pat_hex"]),
        tex_size=1024, rough_base=rc.FINISH_PRESETS[v["finish"]]["rough"],
    )
    eye_path = rc.generate_bead_eye_texture(tex_dir / "eye.png", "#4A332B")

    body_mat = rc.make_textured_material(f"mat_{v['id']}_body", c_path, o_path, v["finish"])
    eye_mat = rc.make_eye_material(f"mat_{v['id']}_eye", eye_path)
    mouth_mat = rc.make_solid_finish_material(f"mat_{v['id']}_mouth", "#4B342D", "satin_vinyl")
    cheek_mat = rc.make_solid_finish_material(f"mat_{v['id']}_cheek", v["cheek"], "matte_vinyl")
    foot_mat = rc.make_solid_finish_material(f"mat_{v['id']}_foot", v["foot"], "matte_vinyl")
    inner_mat = rc.make_solid_finish_material(f"mat_{v['id']}_inner", v["inner"], "matte_vinyl")
    ear_mat = rc.make_solid_finish_material(f"mat_{v['id']}_ear", v["c_body"], v["finish"])
    body.data.materials.clear()
    body.data.materials.append(body_mat)

    rc.create_face_expression(
        bvh, v["id"].lower(), v["expr"],
        z_eye=zmax * 0.50, eye_x=0.095, eye_r=0.025,
        eye_mat=eye_mat, mouth_mat=mouth_mat, cheek_mat=cheek_mat, col=col,
        cheek_x=0.145, cheek_z=zmax * 0.40, cheek_rx=0.042, cheek_rz=0.036,
        mouth_z=zmax * 0.43, mouth_w=0.028, cheek_heart=v.get("heart", False),
    )
    rc.create_grounded_foot("pipkin_foot_l", -0.105, -0.02, 0.062, 0.072, 0.092, foot_mat, col)
    rc.create_grounded_foot("pipkin_foot_r",  0.105, -0.02, 0.062, 0.072, 0.092, foot_mat, col)

    vid = v["id"]
    if vid == "PIP-001":
        add_plump_bunny_ear("pip001_ear_l", Vector((-0.095, 0.0, zmax - 0.06)), (0, -8, 0), 0.25, 0.115, 0.068, ear_mat, inner_mat, col)
        add_plump_bunny_ear("pip001_ear_r", Vector(( 0.095, 0.0, zmax - 0.06)), (0,  8, 0), 0.25, 0.115, 0.068, ear_mat, inner_mat, col)
        sm = rc.make_solid_finish_material("mat_pip_sprout", "#86D29A", "matte_vinyl")
        rc.create_sculpted_leaf_or_petal("pip001_sp_l", Vector((-0.01, -0.04, zmax - 0.01)), (0, -45, 0), 0.09, 0.046, 0.02, 0.01, sm, col)
        rc.create_sculpted_leaf_or_petal("pip001_sp_r", Vector(( 0.01, -0.04, zmax - 0.01)), (0,  45, 0), 0.09, 0.046, 0.02, 0.01, sm, col)
        add_puff_tail("pip001_tail", 0.23, rc.make_solid_finish_material("mat_pt", "#FFF5EA", "matte_vinyl"), col)
    elif vid == "PIP-002":
        add_plump_bunny_ear("pip002_ear_l", Vector((-0.10, 0.0, zmax - 0.06)), (0, -10, 0), 0.26, 0.120, 0.072, ear_mat, inner_mat, col)
        add_plump_bunny_ear("pip002_ear_r", Vector(( 0.13, -0.01, zmax - 0.05)), (25, 118, 0), 0.21, 0.115, 0.072, ear_mat, None, col, curl=-0.04)
        add_puff_tail("pip002_tail", 0.23, foot_mat, col)
    elif vid == "PIP-003":
        add_plump_bunny_ear("pip003_ear_l", Vector((-0.15, 0.0, zmax - 0.07)), (12, -124, 0), 0.29, 0.130, 0.078, ear_mat, None, col, curl=-0.05)
        add_plump_bunny_ear("pip003_ear_r", Vector(( 0.15, 0.0, zmax - 0.07)), (12,  124, 0), 0.29, 0.130, 0.078, ear_mat, None, col, curl=-0.05)
        add_puff_tail("pip003_tail", 0.23, ear_mat, col)
    elif vid == "PIP-004":
        lm = rc.make_solid_finish_material("mat_moss_ear", "#8EA77A", "matte_vinyl")
        add_plump_bunny_ear("pip004_ear_l", Vector((-0.10, 0.0, zmax - 0.06)), (0, -18, 0), 0.26, 0.135, 0.055, ear_mat, lm, col)
        add_plump_bunny_ear("pip004_ear_r", Vector(( 0.10, 0.0, zmax - 0.06)), (0,  18, 0), 0.26, 0.135, 0.055, ear_mat, lm, col)
        for i, ang in enumerate((-28, 0, 28)):
            rc.create_sculpted_leaf_or_petal(f"pip004_tail_{i}", Vector((0.0, 0.22, 0.22)), (72, 0, ang), 0.14, 0.072, 0.036, 0.015, lm, col)
    elif vid == "PIP-005":
        gm = rc.make_solid_finish_material("mat_sepal", "#A4C6A2", "matte_vinyl")
        add_plump_bunny_ear("pip005_ear_l", Vector((-0.10, 0.0, zmax - 0.06)), (0, -16, 0), 0.27, 0.130, 0.066, ear_mat, inner_mat, col, curl=0.04)
        add_plump_bunny_ear("pip005_ear_r", Vector(( 0.10, 0.0, zmax - 0.06)), (0,  16, 0), 0.27, 0.130, 0.066, ear_mat, inner_mat, col, curl=0.04)
        for side in (-1.0, 1.0):
            rc.create_sculpted_leaf_or_petal(f"pip005_sep_{'l' if side<0 else 'r'}", Vector((side * 0.14, -0.02, zmax - 0.07)), (0, side * 66, 0), 0.11, 0.058, 0.024, 0.01, gm, col)
        rc.create_plump_flower_or_star("pip005_tail", Vector((0.0, 0.23, 0.22)), (0, 90, 0), 5, 0.095, 0.058, ear_mat, col)
    elif vid == "PIP-006":
        cm = rc.make_solid_finish_material("mat_snow_crys", "#CBE8F8", "crystal")
        for side in (-1.0, 1.0):
            sp = [Vector((side * 0.10, 0.0, zmax - 0.05)), Vector((side * 0.14, 0.01, zmax + 0.12)), Vector((side * 0.11, 0.02, zmax + 0.24))]
            rc.create_faceted_crystal(f"pip006_ear_{'l' if side<0 else 'r'}", sp, [0.056, 0.068, 0.020], cm, col, sides=6)
        add_puff_tail("pip006_tail", 0.23, rc.make_solid_finish_material("mat_st", "#FFFFFF", "velvet_cloud"), col)
    elif vid == "PIP-007":
        hm = rc.make_solid_finish_material("mat_honey", "#F0A83C", "amber")
        add_plump_bunny_ear("pip007_ear_l", Vector((-0.095, 0.0, zmax - 0.06)), (0, -8, 0), 0.25, 0.118, 0.070, ear_mat, inner_mat, col)
        add_plump_bunny_ear("pip007_ear_r", Vector(( 0.095, 0.0, zmax - 0.06)), (0,  8, 0), 0.25, 0.118, 0.070, ear_mat, inner_mat, col)
        # Dripping honey caps on ear tips
        for side in (-1.0, 1.0):
            rc.create_swept_curve_mesh(f"pip007_drip_{'l' if side<0 else 'r'}",
                [Vector((side * 0.12, -0.02, zmax + 0.16)), Vector((side * 0.12, -0.02, zmax + 0.19))], [0.048, 0.036], hm, col, ring_segs=14, cap_rings=3)
        add_puff_tail("pip007_tail", 0.23, hm, col, radius=0.078)
    elif vid == "PIP-008":
        for side in (-1.0, 1.0):
            pts, rads = [], []
            for i in range(18):
                t = i / 17
                ang = t * math.pi * 1.15
                pts.append(Vector((side * (0.10 + math.sin(ang) * 0.065), 0.02 * t, zmax - 0.05 + t * 0.24 - 0.06 * (t ** 2))))
                rads.append(0.056 * (1.0 - 0.56 * t))
            rc.create_swept_curve_mesh(f"pip008_ear_{'l' if side<0 else 'r'}", pts, rads, ear_mat, col, ring_segs=16, cap_rings=3, ellip_y=0.65)
        tpts = [Vector((0, 0.21, 0.20)), Vector((0.02, 0.30, 0.25)), Vector((0, 0.32, 0.32)), Vector((-0.02, 0.27, 0.30))]
        rc.create_swept_curve_mesh("pip008_tail", tpts, [0.058, 0.056, 0.044, 0.028], ear_mat, col, ring_segs=14, cap_rings=3)
    elif vid == "PIP-009":
        cm1 = rc.make_solid_finish_material("mat_cel_c1", "#DCC6F0", "crystal")
        cm2 = rc.make_solid_finish_material("mat_cel_c2", "#B9DFD5", "iridescent")
        for side in (-1.0, 1.0):
            sp = [Vector((side * 0.11, 0.0, zmax - 0.05)), Vector((side * 0.16, 0.01, zmax + 0.14)), Vector((side * 0.12, 0.02, zmax + 0.28))]
            rc.create_faceted_crystal(f"pip009_ear_{'l' if side<0 else 'r'}", sp, [0.062, 0.082, 0.024], cm1 if side < 0 else cm2, col, sides=6)
            rc.create_faceted_crystal(f"pip009_bud_{'l' if side<0 else 'r'}",
                [Vector((side * 0.05, -0.09, zmax - 0.06)), Vector((side * 0.06, -0.10, zmax + 0.02))], [0.024, 0.010], cm2, col, sides=6)
        rc.create_faceted_crystal("pip009_tail_0", [Vector((0, 0.21, 0.19)), Vector((0, 0.32, 0.28)), Vector((0, 0.36, 0.39))], [0.056, 0.072, 0.022], cm1, col, sides=6)
        rc.create_faceted_crystal("pip009_tail_1", [Vector((0.04, 0.21, 0.18)), Vector((0.10, 0.29, 0.26))], [0.036, 0.015], cm2, col, sides=6)

    rc.add_sockets(body, col)
    meta = rc.save_export_and_render_variant(
        out_dir, vid, yaw_deg=-26.0, elev_deg=9.0, dist_mult=3.15,
        render_multiview=(vid in ("PIP-001", "PIP-009")),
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
