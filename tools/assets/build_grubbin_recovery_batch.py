"""Batch 7 — GRUBBIN A02-R Recovery (GRU-001 .. GRU-008).

Grounded mochi dome + chubby marshmallow 5-lobe star nose + plump spherical
front paws (replacing wedge feet!) — crafts all 8 native variants individually.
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

FAM = "grubbin"
OUT_ROOT = rc.VARIANTS_REC_DIR / FAM


def build_grubbin_body(col, name: str = "grubbin_body"):
    def sdf(p: Vector) -> float:
        # Lush grounded mochi dome (~60 cm W, ~52 cm D, ~42 cm H)
        d_dome = rc.sd_ellipsoid(p, (0.0, 0.0, 0.145), (0.305, 0.268, 0.278))
        d_base = rc.sd_ellipsoid(p, (0.0, 0.0, 0.105), (0.312, 0.275, 0.105))
        d = rc.smin(d_dome, d_base, 0.065)
        # Soft flattened ground seat below z = 0.02
        return max(d, -(p.z - 0.004))

    return rc.build_sdf_quad_body(
        name, sdf, Vector((0.0, 0.0, 0.18)), ground_z_body=0.000,
        col=col, cuts=6, subsurf_levels=2, smooth_factor=0.16, smooth_iters=2, max_ray=0.58,
    )


def _grubbin_grad(c_body, c_belly, c_pat, pat=None):
    cb = np.array(rc.hex_to_rgb255(c_body), dtype=np.float32)
    cl = np.array(rc.hex_to_rgb255(c_belly), dtype=np.float32)
    cp = np.array(rc.hex_to_rgb255(c_pat), dtype=np.float32)

    def fn(wx, wy, wz, nx, ny, nz, b):
        xn = (wx - b["cx"]) / b["hw"]
        yn = (wy - b["cy"]) / b["hd"]
        zn = np.clip((wz - b["zmin"]) / b["hh"], 0.0, 1.0)
        low_t = (1.0 - rc.smoothstep(0.08, 0.36, zn))[:, None]
        rgb = cb * (1 - low_t * 0.35) + cl * (low_t * 0.35)

        if pat == "mud_splash":
            m = (((xn - 0.56) ** 2 + (zn - 0.44) ** 2) < 0.095) | (((xn - 0.42) ** 2 + (zn - 0.24) ** 2) < 0.045)
            rgb = np.where((m & (ny < 0.4))[:, None], cp, rgb)
        elif pat == "truffle_spots":
            for sy, sz, sr in ((-0.05, 0.46, 0.12), (0.35, 0.38, 0.16), (0.18, 0.72, 0.10)):
                m = ((yn - sy) ** 2 + (zn - sz) ** 2) < sr * sr
                rgb = np.where((m & (xn > 0.25))[:, None], cp, rgb)
        elif pat == "ammonite":
            # Crisp spiral ammonite shell on side flank
            dy, dz = yn - 0.12, zn - 0.42
            r = np.sqrt(dy * dy + dz * dz)
            ang = np.arctan2(dz, dy)
            sp = np.abs((r * 16.0 - (ang + np.pi) / (2 * np.pi)) % 1.0 - 0.5) < 0.16
            rgb = np.where((sp & (r < 0.42) & (xn > 0.35))[:, None], cp, rgb)
        elif pat == "agate_waves":
            w1 = np.abs(zn - (0.46 + 0.10 * np.sin(yn * 4.2))) < 0.048
            w2 = np.abs(zn - (0.30 + 0.08 * np.sin(yn * 4.5 + 0.6))) < 0.042
            rgb = np.where(((w1 | w2) & (np.abs(xn) > 0.30))[:, None], cp, rgb)
        elif pat == "terracotta_geo":
            # Geometric diamond + chevron bands on flank
            w = np.abs(zn - (0.28 + 0.05 * np.sin(yn * 10.0))) < 0.036
            dy, dz = np.abs(yn - 0.05), np.abs(zn - 0.48)
            dia = np.abs(dy + dz - 0.16) < 0.028
            rgb = np.where(((w | dia) & (np.abs(xn) > 0.32))[:, None], cp, rgb)
        elif pat == "jade_wave":
            w = np.abs(zn - (0.34 + 0.09 * np.sin(yn * 4.5))) < 0.044
            rgb = np.where((w & (np.abs(xn) > 0.25))[:, None], cp, rgb)
        elif pat == "amber_leaf":
            # Botanical gold leaf veins sweeping across side
            stem = np.abs(zn - (0.26 + 0.26 * (yn + 0.2))) < 0.024
            vein = (np.abs(zn - (0.34 + 0.18 * (yn + 0.2))) < 0.035) | (np.abs(zn - (0.20 + 0.22 * (yn + 0.2))) < 0.032)
            rgb = np.where(((stem | vein) & (xn > 0.32) & (yn > -0.35) & (yn < 0.45))[:, None], cp, rgb)
        return rgb

    return fn


VARIANTS = [
    dict(id="GRU-001", slug="original-grubbin", name="Original Grubbin", rarity="common",
         palette=["#E5CFB5", "#F1B9BD", "#F3E5D3", "#D2B49C"], c_body="#F2DEC6", c_belly="#F8EDE0", c_pat="#FFFFFF",
         nose="#F0A8AE", cheek="#F1B9BD", foot="#E6CEB6", finish="matte_vinyl", expr="open_smile", pat=None),
    dict(id="GRU-002", slug="mudmunch", name="Mudmunch", rarity="common",
         palette=["#C3A086", "#A98270", "#EAD8C0", "#DCA6A5"], c_body="#C3A086", c_belly="#EAD8C0", c_pat="#EAD8C0",
         nose="#E8A2A4", cheek="#DCA6A5", foot="#EAD8C0", finish="matte_vinyl", expr="open_smile", pat="mud_splash"),
    dict(id="GRU-003", slug="truffle", name="Truffle", rarity="common",
         palette=["#DCC5AE", "#B89780", "#F4E7D5", "#E7B2AA"], c_body="#DCC5AE", c_belly="#F4E7D5", c_pat="#F4E7D5",
         nose="#9C7A68", cheek="#E7B2AA", foot="#EADACA", finish="matte_vinyl", expr="happy_arc", pat="truffle_spots"),
    dict(id="GRU-004", slug="fossilump", name="Fossilump", rarity="uncommon",
         palette=["#E6C7A4", "#BF9278", "#F3E5CF", "#D7A8A0"], c_body="#E6C7A4", c_belly="#F3E5CF", c_pat="#F3E5CF",
         nose="#BF9278", cheek="#E8B4A8", foot="#D8B692", finish="matte_vinyl", expr="open_smile", pat="ammonite"),
    dict(id="GRU-005", slug="geodekin", name="Geodekin", rarity="uncommon",
         palette=["#B9B1C9", "#968BAD", "#C9D8E9", "#E6D7F3"], c_body="#B9B1C9", c_belly="#D6CFE2", c_pat="#E6D7F3",
         nose="#968BAD", cheek="#E6B2CE", foot="#9A90B0", finish="satin_vinyl", expr="open_smile", pat="agate_waves"),
    dict(id="GRU-006", slug="terracotta", name="Terracotta", rarity="rare",
         palette=["#CF9680", "#E7B79B", "#F2E2CC", "#A8B6A0"], c_body="#CF9680", c_belly="#E7B79B", c_pat="#F2E2CC",
         nose="#E7B79B", cheek="#E8A29C", foot="#BA826E", finish="matte_vinyl", expr="open_smile", pat="terracotta_geo"),
    dict(id="GRU-007", slug="jadeling", name="Jadeling", rarity="epic",
         palette=["#86B9A4", "#B5D7BF", "#609C89", "#F0E4C9"], c_body="#B5D7BF", c_belly="#D6EADF", c_pat="#F0E4C9",
         nose="#609C89", cheek="#EBB6BA", foot="#86B9A4", finish="jade", expr="open_smile", pat="jade_wave"),
    dict(id="GRU-008", slug="royal-amber", name="Royal Amber", rarity="legendary",
         palette=["#D9A253", "#F1CD87", "#B77D42", "#F7E6C6"], c_body="#E9B86B", c_belly="#F7E6C6", c_pat="#FFF2D6",
         nose="#E6A64C", cheek="#F0B4A4", foot="#D9A253", finish="amber", expr="open_smile", pat="amber_leaf"),
]


def build_variant(v: dict):
    rc.clear_scene()
    col = rc.ensure_collection(f"Grubbin_{v['id']}")
    body = build_grubbin_body(col, "grubbin_body")
    bvh = rc.build_body_bvh(body)

    out_dir = OUT_ROOT / f"{v['id']}-{v['slug']}"
    tex_dir = out_dir / "textures"
    c_path, o_path = rc.bake_body_textures(
        body, tex_dir, v["id"],
        _grubbin_grad(v["c_body"], v["c_belly"], v["c_pat"], v["pat"]),
        tex_size=1024, rough_base=rc.FINISH_PRESETS[v["finish"]]["rough"],
    )
    eye_path = rc.generate_bead_eye_texture(tex_dir / "eye.png", "#4A332B")

    body_mat = rc.make_textured_material(f"mat_{v['id']}_body", c_path, o_path, v["finish"])
    eye_mat = rc.make_eye_material(f"mat_{v['id']}_eye", eye_path)
    mouth_mat = rc.make_solid_finish_material(f"mat_{v['id']}_mouth", "#4B342D", "satin_vinyl")
    cheek_mat = rc.make_solid_finish_material(f"mat_{v['id']}_cheek", v["cheek"], "matte_vinyl")
    foot_mat = rc.make_solid_finish_material(f"mat_{v['id']}_foot", v["foot"], v["finish"])
    nose_mat = rc.make_solid_finish_material(f"mat_{v['id']}_nose", v["nose"], "satin_vinyl" if v["finish"] == "matte_vinyl" else v["finish"])
    body.data.materials.clear()
    body.data.materials.append(body_mat)

    # Eyes + cheeks (no mouth — Grubbin has signature sculpted noses!)
    if v["expr"] == "happy_arc":
        for side, sx in (("l", -1.0), ("r", 1.0)):
            pts = []
            for i in range(13):
                t = -1.0 + 2.0 * (i / 12)
                sp, sn = rc.project_front(bvh, sx * 0.11 + t * 0.026, 0.21 - 0.015 * (t * t - 0.35))
                pts.append(sp + sn * 0.0032)
            rc.create_swept_curve_mesh(f"{v['id']}_eye_{side}", pts, [0.0055] * len(pts), mouth_mat, col, ring_segs=10, cap_rings=2)
    else:
        rc.create_satin_bead_eye(f"{v['id']}_eye_l", bvh, -0.11, 0.21, 0.020, eye_mat, col)
        rc.create_satin_bead_eye(f"{v['id']}_eye_r", bvh,  0.11, 0.21, 0.020, eye_mat, col)
    rc.create_flush_patch(f"{v['id']}_cheek_l", bvh, -0.168, 0.165, 0.042, 0.036, cheek_mat, col)
    rc.create_flush_patch(f"{v['id']}_cheek_r", bvh,  0.168, 0.165, 0.042, 0.036, cheek_mat, col)

    # Plump spherical cushion front paws grounded at z = 0.000 m
    rc.create_grounded_foot("grubbin_paw_l", -0.145, -0.195, 0.056, 0.062, 0.088, foot_mat, col)
    rc.create_grounded_foot("grubbin_paw_r",  0.145, -0.195, 0.056, 0.062, 0.088, foot_mat, col)

    # Signature noses & dorsal anatomy
    vid = v["id"]
    np_, nn_ = rc.project_front(bvh, 0.0, 0.195)
    nloc = np_ + nn_ * 0.014
    if vid in ("GRU-001", "GRU-008"):
        rc.create_plump_flower_or_star(f"{vid}_star_nose", nloc, (0, 0, 18), 5, 0.046, 0.036, nose_mat, col)
    elif vid == "GRU-002":
        rc.create_swept_curve_mesh("gru002_snout", [nloc + Vector((-0.026, 0, 0)), nloc + Vector((0.026, 0, 0))], [0.022, 0.022], nose_mat, col, ring_segs=14, cap_rings=3)
    elif vid == "GRU-003":
        rc.create_swept_curve_mesh("gru003_snout", [nloc + Vector((-0.016, 0, 0)), nloc + Vector((0.016, 0, 0))], [0.022, 0.022], nose_mat, col)
        for side in (-1.0, 1.0):
            sbm = bmesh.new(); bmesh.ops.create_uvsphere(sbm, u_segments=14, v_segments=10, radius=0.046)
            m = bpy.data.meshes.new(f"gru003_ear_{side}"); sbm.to_mesh(m); sbm.free()
            eo = bpy.data.objects.new(f"gru003_ear_{side}", m); rc.link_only(eo, col); eo.location = Vector((side * 0.19, -0.02, 0.34))
            rc.assign_simple_planar_uv(eo); eo.data.materials.append(foot_mat); rc.set_smooth(eo)
    elif vid == "GRU-004":
        rc.create_plump_flower_or_star("gru004_nose", nloc, (0, 0, 0), 3, 0.034, 0.032, nose_mat, col)
        for i, oy in enumerate((-0.06, 0.03, 0.12)):
            sbm = bmesh.new(); bmesh.ops.create_uvsphere(sbm, u_segments=14, v_segments=10, radius=0.048)
            for vv in sbm.verts: vv.co.z *= 0.65
            m = bpy.data.meshes.new(f"gru004_ridge_{i}"); sbm.to_mesh(m); sbm.free()
            ro = bpy.data.objects.new(f"gru004_ridge_{i}", m); rc.link_only(ro, col); ro.location = Vector((0.0, oy, 0.39))
            rc.assign_simple_planar_uv(ro); ro.data.materials.append(nose_mat); rc.set_smooth(ro)
    elif vid == "GRU-005":
        cm = rc.make_solid_finish_material("mat_ameth", "#C9B4EE", "crystal")
        rc.create_faceted_crystal("gru005_nose", [nloc - Vector((0, 0, 0.01)), nloc + Vector((0, -0.01, 0.03))], [0.024, 0.010], cm, col, sides=5)
        for i, oy in enumerate((-0.08, 0.02, 0.12)):
            rc.create_faceted_crystal(f"gru005_c_{i}", [Vector((0, oy, 0.34)), Vector((0, oy + 0.01, 0.48 - i * 0.02))], [0.046, 0.020], cm, col, sides=6)
    elif vid == "GRU-006":
        rc.create_plump_flower_or_star("gru006_nose", nloc, (0, 0, 0), 5, 0.042, 0.030, nose_mat, col)
        for side in (-1.0, 1.0):
            rc.create_sculpted_leaf_or_petal(f"gru006_ear_{'l' if side<0 else 'r'}", Vector((side * 0.17, -0.02, 0.34)), (0, side * 18, 0), 0.10, 0.072, 0.044, 0.01, nose_mat, col)
    elif vid == "GRU-007":
        rc.create_plump_flower_or_star("gru007_nose", nloc, (0, 0, 45), 4, 0.040, 0.030, nose_mat, col)
        for side in (-1.0, 1.0):
            rc.create_sculpted_leaf_or_petal(f"gru007_ear_{'l' if side<0 else 'r'}", Vector((side * 0.18, -0.02, 0.34)), (0, side * 52, 0), 0.14, 0.078, 0.042, 0.02, nose_mat, col)
    if vid == "GRU-008":
        am = rc.make_solid_finish_material("mat_royal_amber", "#F4C258", "amber")
        for i, (oy, hz) in enumerate(((-0.09, 0.48), (0.01, 0.53), (0.11, 0.50), (0.20, 0.44))):
            rc.create_faceted_crystal(f"gru008_plate_{i}", [Vector((0, oy, 0.30)), Vector((0, oy + 0.04, hz))], [0.072, 0.030], am, col, sides=6)

    rc.add_sockets(body, col)
    meta = rc.save_export_and_render_variant(
        out_dir, vid, yaw_deg=-26.0, elev_deg=11.0, dist_mult=3.10,
        render_multiview=(vid in ("GRU-001", "GRU-008")),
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
