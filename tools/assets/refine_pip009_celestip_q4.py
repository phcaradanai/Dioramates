"""Targeted in-place refinement of PIP-009 Celestip Q4.

Opens the existing PIP-009-q4-source.blend and applies ONLY the targeted
refinements without regenerating preserved components:
  1. Deforms PIP-009_body into plump mochi proportions + fixes 20 pole UV seam polys
  2. Imports ACTUAL approved Curlet Q4 Signature Eyes (`CUR-010-Q2_eye_l/r`,
     `Mat_CUR-010-Q2_Eye`, `T_Curlet_CUR-010-Q4_Eye.png`) & `Mat_CUR-010-Q2_Ink`
  3. Refines feet (lower, forward-tucked, pearl-lavender-to-cream gradient)
  4. Widens crystal ears (`PIP-009-Q4_ear_l/r`) preserving `Mat_PIP-009-Q4_Crystal`
  5. Translates preserved forehead buds & 3-crystal tail fan + sockets
  6. Generates 2048x2048 BaseColor via Pillow (`gen_pip009_q4_textures.py`)
     using Curlet Q4's Gaussian-blur soft blush technique, feathered cream belly,
     and refined 5-petal lavender flower
  7. Verifies & records exact SHA-256 inheritance into `inheritance-verification.json`
"""

from __future__ import annotations

import hashlib
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[2]
PIP_Q4_DIR = ROOT / "assets/creature/variants/pipkin/PIP-009-celestip-q4"
PIP_Q4_BLEND = PIP_Q4_DIR / "PIP-009-q4-source.blend"
PIP_Q4_GLB = PIP_Q4_DIR / "PIP-009-q4-source.glb"
VERIFY_JSON = PIP_Q4_DIR / "inheritance-verification.json"

CUR10_Q4_BLEND = ROOT / "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend"
CUR10_EYE_TEX = ROOT / "assets/creature/materials/textures/curlet/q4/T_Curlet_CUR-010-Q4_Eye.png"

TEX_DIR = ROOT / "assets/creature/materials/textures/pipkin/pip009-q4"
TEX_BASE = TEX_DIR / "T_Pipkin_PIP-009-Q4_BaseColor.png"
TEX_ORM = TEX_DIR / "T_Pipkin_PIP-009-Q4_ORM.png"
TEX_EYE = TEX_DIR / "T_Pipkin_PIP-009-Q4_Eye.png"

SCRATCH_NPZ = Path(
    r"C:\Users\phcar\.gemini\antigravity\brain\802acf07-4c7c-4c26-97f5-18adf10092e7\scratch\pip009_uv_lookup.npz"
)


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(65536), b""):
            h.update(ch)
    return h.hexdigest()


def mesh_topology_hash(me: bpy.types.Mesh) -> str:
    h = hashlib.sha256()
    h.update(f"v={len(me.vertices)},p={len(me.polygons)};".encode())
    for p in me.polygons:
        h.update((",".join(map(str, p.vertices)) + ";").encode())
    if me.uv_layers.active:
        for l in me.uv_layers.active.data:
            h.update(f"{l.uv.x:.5f},{l.uv.y:.5f};".encode())
    return h.hexdigest()


def hex_to_rgb01(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]


def srgb_to_linear_rgb(rgb: tuple[float, float, float]) -> tuple[float, float, float]:
    out = []
    for c in rgb:
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2])


def ear_color_fn(nx: float, ny: float, nz: float) -> tuple[float, float, float]:
    """Pastel mint-aqua lower 35% -> pale icy pearl mid -> rich orchid-lavender upper 40%."""
    c_mint = hex_to_rgb01("#9AD8C8")
    c_ice = hex_to_rgb01("#DCE8F8")
    c_lav = hex_to_rgb01("#CFAEEB")
    c_tip = hex_to_rgb01("#E2C0F8")

    t_ice = max(0.0, min(1.0, (nz - 0.14) / 0.24))
    base = [c_mint[i] * (1.0 - t_ice) + c_ice[i] * t_ice for i in range(3)]
    t_lav = max(0.0, min(1.0, (nz - 0.36) / 0.34))
    out = [base[i] * (1.0 - t_lav) + c_lav[i] * t_lav for i in range(3)]
    t_tip = max(0.0, min(1.0, (nz - 0.74) / 0.26))
    return tuple(out[i] * (1.0 - t_tip) + c_tip[i] * t_tip for i in range(3))  # type: ignore[return-value]


def create_wider_crystal_ear(name: str, collection: bpy.types.Collection) -> bpy.types.Object:
    """Build wider, fuller faceted diamond-petal bunny ear matching ref_celestip_crop.png."""
    bm = bmesh.new()
    length = 0.350
    max_width = 0.268
    max_thickness = 0.146
    curve_back = 0.75
    bevel_width = 0.0032

    stations = [
        (0.00, 0.44, 0.58, 0.000),
        (0.12, 0.74, 0.82, 0.005),
        (0.26, 0.96, 0.98, 0.012),
        (0.44, 1.00, 1.00, 0.018),
        (0.64, 0.91, 0.88, 0.020),
        (0.82, 0.60, 0.60, 0.016),
        (0.94, 0.26, 0.28, 0.010),
    ]
    n_sides = 8
    rings: list[list[bmesh.types.BMVert]] = []
    for t_z, w_s, th_s, y_off in stations:
        z = t_z * length
        rx = 0.5 * max_width * w_s
        ry = 0.5 * max_thickness * th_s
        ring = []
        for i in range(n_sides):
            ang = (i / n_sides) * 2.0 * math.pi
            x = rx * math.cos(ang)
            y = ry * math.sin(ang) + y_off * curve_back
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)

    v_bot = bm.verts.new((0.0, 0.0, -0.015 * length))
    v_top = bm.verts.new((0.0, 0.008 * curve_back, length))

    for i in range(n_sides):
        ni = (i + 1) % n_sides
        bm.faces.new((v_bot, rings[0][ni], rings[0][i]))

    for r_idx in range(len(rings) - 1):
        r0, r1 = rings[r_idx], rings[r_idx + 1]
        for i in range(n_sides):
            ni = (i + 1) % n_sides
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    top_ring = rings[-1]
    for i in range(n_sides):
        ni = (i + 1) % n_sides
        bm.faces.new((top_ring[i], top_ring[ni], v_top))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bevel_edges = [e for e in bm.edges if e.calc_length() > bevel_width * 2.5]
    if bevel_edges:
        bmesh.ops.bevel(
            bm,
            geom=bevel_edges,
            offset=bevel_width,
            segments=1,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4)
    for f in bm.faces:
        f.smooth = False

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)

    uv_layer = mesh.uv_layers.new(name="UVMap")
    col_attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    zs = [v.co.z for v in mesh.vertices]
    min_z, max_z = min(zs), max(zs)
    dz = max(max_z - min_z, 1e-5)
    scale_uv = 1.0 / max(length, max_width, 1e-5)

    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index]
            co = v.co
            if az >= ax and az >= ay:
                uv = (co.x * scale_uv + 0.5, co.y * scale_uv + 0.5)
            elif ay >= ax:
                uv = (co.x * scale_uv + 0.5, co.z * scale_uv)
            else:
                uv = (co.y * scale_uv + 0.5, co.z * scale_uv)
            uv_layer.data[li].uv = uv
            nz = (co.z - min_z) / dz
            rgb_srgb = ear_color_fn(co.x / (max_width * 0.5), co.y / (max_thickness * 0.5), nz)
            lin = srgb_to_linear_rgb(rgb_srgb)
            col_attr.data[li].color = (lin[0], lin[1], lin[2], 1.0)

    return obj


def export_uv_lookup_npz(body_obj: bpy.types.Object, out_npz: Path, res: int = 2048) -> None:
    out_npz.parent.mkdir(parents=True, exist_ok=True)
    pos_x = np.zeros((res, res), dtype=np.float32)
    pos_y = np.zeros((res, res), dtype=np.float32)
    pos_z = np.zeros((res, res), dtype=np.float32)
    covered = np.zeros((res, res), dtype=bool)

    bm = bmesh.new()
    bm.from_mesh(body_obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    uv_bm = bm.loops.layers.uv.active

    for f in bm.faces:
        if len(f.loops) != 3:
            continue
        l0, l1, l2 = f.loops[0], f.loops[1], f.loops[2]
        uv0, uv1, uv2 = l0[uv_bm].uv, l1[uv_bm].uv, l2[uv_bm].uv
        p0, p1, p2 = l0.vert.co, l1.vert.co, l2.vert.co

        x0, y0 = uv0.x * (res - 1), (1.0 - uv0.y) * (res - 1)
        x1, y1 = uv1.x * (res - 1), (1.0 - uv1.y) * (res - 1)
        x2, y2 = uv2.x * (res - 1), (1.0 - uv2.y) * (res - 1)

        min_x = max(0, int(math.floor(min(x0, x1, x2))) - 1)
        max_x = min(res - 1, int(math.ceil(max(x0, x1, x2))) + 1)
        min_y = max(0, int(math.floor(min(y0, y1, y2))) - 1)
        max_y = min(res - 1, int(math.ceil(max(y0, y1, y2))) + 1)

        denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(denom) < 1e-8:
            continue

        xs = np.arange(min_x, max_x + 1, dtype=np.float32)[None, :]
        ys = np.arange(min_y, max_y + 1, dtype=np.float32)[:, None]

        w0 = ((y1 - y2) * (xs - x2) + (x2 - x1) * (ys - y2)) / denom
        w1 = ((y2 - y0) * (xs - x2) + (x0 - x2) * (ys - y2)) / denom
        w2 = 1.0 - w0 - w1

        mask = (w0 >= -0.004) & (w1 >= -0.004) & (w2 >= -0.004)
        if not np.any(mask):
            continue

        sub_cov = covered[min_y : max_y + 1, min_x : max_x + 1]
        write_mask = mask & (~sub_cov)
        pos_x[min_y : max_y + 1, min_x : max_x + 1][write_mask] = (
            w0[write_mask] * p0.x + w1[write_mask] * p1.x + w2[write_mask] * p2.x
        )
        pos_y[min_y : max_y + 1, min_x : max_x + 1][write_mask] = (
            w0[write_mask] * p0.y + w1[write_mask] * p1.y + w2[write_mask] * p2.y
        )
        pos_z[min_y : max_y + 1, min_x : max_x + 1][write_mask] = (
            w0[write_mask] * p0.z + w1[write_mask] * p1.z + w2[write_mask] * p2.z
        )
        sub_cov[write_mask] = True

    bm.free()
    np.savez_compressed(out_npz, pos_x=pos_x, pos_y=pos_y, pos_z=pos_z, covered=covered)


def main() -> None:
    # 0. Capture authoritative Curlet Q4 Eye mesh/mat hashes first
    bpy.ops.wm.open_mainfile(filepath=str(CUR10_Q4_BLEND))
    cur_eye_l_hash = mesh_topology_hash(bpy.data.objects["CUR-010-Q2_eye_l"].data)
    cur_eye_r_hash = mesh_topology_hash(bpy.data.objects["CUR-010-Q2_eye_r"].data)
    cur_eye_mat = bpy.data.materials["Mat_CUR-010-Q2_Eye"]
    cur_eye_bsdf = next(n for n in cur_eye_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    cur_eye_mat_params = {
        "Roughness": round(float(cur_eye_bsdf.inputs["Roughness"].default_value), 4),
        "Coat Weight": round(float(cur_eye_bsdf.inputs["Coat Weight"].default_value), 4),
        "Coat Roughness": round(float(cur_eye_bsdf.inputs["Coat Roughness"].default_value), 4),
    }

    # 1. Open existing PIP-009-q4-source.blend in place
    bpy.ops.wm.open_mainfile(filepath=str(PIP_Q4_BLEND))

    preserved_names = [
        "PIP-009-Q4_tail_main",
        "PIP-009-Q4_tail_top",
        "PIP-009-Q4_tail_side",
        "PIP-009-Q4_bud_l",
        "PIP-009-Q4_bud_r",
    ]
    preserved_before = {n: mesh_topology_hash(bpy.data.objects[n].data) for n in preserved_names}
    crystal_mat = bpy.data.materials["Mat_PIP-009-Q4_Crystal"]

    body_obj = bpy.data.objects["PIP-009_body"]
    main_col = body_obj.users_collection[0]

    # 2. Deform PIP-009_body into plump mochi proportions + fix 20 pole UV seam polys
    z_min_old = min(v.co.z for v in body_obj.data.vertices)
    z_max_old = max(v.co.z for v in body_obj.data.vertices)
    z_span_old = max(z_max_old - z_min_old, 1e-6)
    for v in body_obj.data.vertices:
        t = max(0.0, min(1.0, (v.co.z - z_min_old) / z_span_old))
        sx = 1.105 + 0.055 * (1.0 - t) * (1.0 - 0.45 * (1.0 - t))
        sy = 1.055 + 0.045 * (1.0 - t) * (1.0 - 0.45 * (1.0 - t))
        v.co.x *= sx
        v.co.y *= sy
        v.co.z = 0.028 + t * 0.500
    body_obj.data.update()

    # Fix the 20 pole polys spanning u > 0.4 (preventing rear UV seam triangles)
    uv_data = body_obj.data.uv_layers.active.data
    fixed_uv_polys = 0
    for poly in body_obj.data.polygons:
        us = [uv_data[li].uv.x for li in poly.loop_indices]
        if max(us) - min(us) > 0.4:
            fixed_uv_polys += 1
            for li in poly.loop_indices:
                co = body_obj.data.vertices[body_obj.data.loops[li].vertex_index].co
                u_raw = (0.5 + math.atan2(co.x, -co.y) / (2.0 * math.pi)) % 1.0
                # Snap to 0.0 or 1.0 seam cleanly based on polygon center X
                if poly.center.x >= 0.0 and u_raw < 0.25:
                    u_raw = 0.998
                elif poly.center.x < 0.0 and u_raw > 0.75:
                    u_raw = 0.002
                v_raw = max(0.002, min(0.998, (co.z - 0.028) / 0.500))
                uv_data[li].uv = (u_raw, v_raw)

    bpy.context.view_layer.update()

    # 3. Import ACTUAL approved Curlet Q4 Signature Eyes + Ink material
    for old_name in ("PIP-009_eye_l", "PIP-009_eye_r"):
        old_o = bpy.data.objects.get(old_name)
        if old_o is not None:
            bpy.data.objects.remove(old_o, do_unlink=True)
    old_eye_mat = bpy.data.materials.get("Mat_PIP-009_SigEye_L")
    if old_eye_mat is not None:
        bpy.data.materials.remove(old_eye_mat)

    with bpy.data.libraries.load(str(CUR10_Q4_BLEND), link=False) as (data_from, data_to):
        data_to.objects = [o for o in data_from.objects if o in ("CUR-010-Q2_eye_l", "CUR-010-Q2_eye_r")]
        data_to.materials = [m for m in data_from.materials if m in ("Mat_CUR-010-Q2_Eye", "Mat_CUR-010-Q2_Ink")]

    eye_l = bpy.data.objects["CUR-010-Q2_eye_l"]
    eye_r = bpy.data.objects["CUR-010-Q2_eye_r"]
    for eo in (eye_l, eye_r):
        if eo.name not in main_col.objects:
            main_col.objects.link(eo)

    # Copy exact CUR-010 Q4 Signature Eye PNG and link Mat_CUR-010-Q2_Eye
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(CUR10_EYE_TEX, TEX_EYE)
    imp_eye_mat = bpy.data.materials["Mat_CUR-010-Q2_Eye"]
    for n in imp_eye_mat.node_tree.nodes:
        if n.type == "TEX_IMAGE":
            img = bpy.data.images.load(str(TEX_EYE), check_existing=True)
            img.colorspace_settings.name = "sRGB"
            n.image = img

    # Seat imported Signature Eyes cleanly onto the curved mochi face via raycast
    eye_scale = 0.78
    target_z = 0.258
    for eo, sx in ((eye_l, 1.0), (eye_r, -1.0)):
        vs = eo.data.vertices
        cx = sum(v.co.x for v in vs) / len(vs)
        cy = sum(v.co.y for v in vs) / len(vs)
        cz = sum(v.co.z for v in vs) / len(vs)
        c_old = Vector((cx, cy, cz))

        target_x = sx * 0.122
        hit, loc, _norm, _idx = body_obj.ray_cast(Vector((target_x, -1.0, target_z)), Vector((0.0, 1.0, 0.0)))
        assert hit, f"Body raycast failed for {eo.name}"
        c_new = Vector((target_x, loc.y + 0.012, target_z))

        for v in vs:
            v.co = c_new + (v.co - c_old) * eye_scale
        eo.data.update()

    # Update mouth placement & assign Mat_CUR-010-Q2_Ink
    mouth = bpy.data.objects["PIP-009_mouth"]
    m_vs = mouth.data.vertices
    mc = Vector((
        sum(v.co.x for v in m_vs) / len(m_vs),
        sum(v.co.y for v in m_vs) / len(m_vs),
        sum(v.co.z for v in m_vs) / len(m_vs),
    ))
    hit_m, loc_m, _nm, _im = body_obj.ray_cast(Vector((0.0, -1.0, 0.238)), Vector((0.0, 1.0, 0.0)))
    assert hit_m, "Body raycast failed for mouth"
    mc_new = Vector((0.0, loc_m.y - 0.002, 0.238))
    for v in m_vs:
        v.co = mc_new + (v.co - mc) * 0.90
    mouth.data.update()
    mouth.data.materials.clear()
    mouth.data.materials.append(bpy.data.materials["Mat_CUR-010-Q2_Ink"])

    # 4. Refine feet: chubbier, lower, forward-tucked, pearl-lavender-to-cream gradient
    feet_mat = bpy.data.materials["Mat_PIP-009-Q4_Feet"]
    nt_f = feet_mat.node_tree
    bsdf_f = next(n for n in nt_f.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf_f.inputs["Roughness"].default_value = 0.70
    if "Sheen Weight" in bsdf_f.inputs:
        bsdf_f.inputs["Sheen Weight"].default_value = 0.20
    # Wire Vertex Color attribute `Color` to Feet BSDF Base Color
    for lnk in list(nt_f.links):
        if lnk.to_socket == bsdf_f.inputs["Base Color"]:
            nt_f.links.remove(lnk)
    vc_f = next((n for n in nt_f.nodes if n.type == "VERTEX_COLOR"), None) or nt_f.nodes.new("ShaderNodeVertexColor")
    vc_f.layer_name = "Color"
    nt_f.links.new(vc_f.outputs["Color"], bsdf_f.inputs["Base Color"])

    c_foot_top = hex_to_rgb01("#DFCEF2")
    c_foot_bot = hex_to_rgb01("#F6F0EC")
    for fname, sx in (("PIP-009_foot_l", -1.0), ("PIP-009_foot_r", 1.0)):
        fo = bpy.data.objects[fname]
        fvs = fo.data.vertices
        fc = Vector((
            sum(v.co.x for v in fvs) / len(fvs),
            sum(v.co.y for v in fvs) / len(fvs),
            sum(v.co.z for v in fvs) / len(fvs),
        ))
        for v in fvs:
            d = v.co - fc
            v.co = Vector((fc.x + d.x * 0.98, fc.y + d.y * 0.94, fc.z + d.z * 0.77))
        min_z = min(v.co.z for v in fvs)
        cur_cx = sum(v.co.x for v in fvs) / len(fvs)
        cur_cy = sum(v.co.y for v in fvs) / len(fvs)
        shift = Vector((sx * 0.136 - cur_cx, -0.095 - cur_cy, -min_z))
        for v in fvs:
            v.co += shift
        fo.data.update()

        # Paint soft vertical/front pearl-lavender-to-cream gradient
        col_f = fo.data.color_attributes.get("Color") or fo.data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
        fz_max = max(v.co.z for v in fvs)
        for poly in fo.data.polygons:
            for li in poly.loop_indices:
                vco = fo.data.vertices[fo.data.loops[li].vertex_index].co
                t_top = max(0.0, min(1.0, vco.z / max(fz_max, 1e-5)))
                srgb = tuple(c_foot_bot[i] * (1.0 - t_top) + c_foot_top[i] * t_top for i in range(3))
                lin = srgb_to_linear_rgb(srgb)  # type: ignore[arg-type]
                col_f.data[li].color = (lin[0], lin[1], lin[2], 1.0)

    # 5. Widen crystal ears (preserving Mat_PIP-009-Q4_Crystal)
    for ename in ("PIP-009-Q4_ear_l", "PIP-009-Q4_ear_r"):
        eo = bpy.data.objects.get(ename)
        if eo is not None:
            bpy.data.objects.remove(eo, do_unlink=True)

    for side, sx, roll_deg in (("l", -1.0, -29.0), ("r", 1.0, 29.0)):
        ear = create_wider_crystal_ear(f"PIP-009-Q4_ear_{side}", main_col)
        ear.location = (sx * 0.142, 0.014, 0.418)
        ear.rotation_euler = Euler((math.radians(-6.0), math.radians(roll_deg), math.radians(sx * -12.0)), "XYZ")
        ear.data.materials.append(crystal_mat)
        with bpy.context.temp_override(object=ear, active_object=ear, selected_objects=[ear], selected_editable_objects=[ear]):
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # 6. Translate (do NOT rebuild) preserved buds & 3-crystal tail + update sockets
    for bname in ("PIP-009-Q4_bud_l", "PIP-009-Q4_bud_r"):
        bo = bpy.data.objects[bname]
        bo.location += Vector((0.0, -0.012, -0.036))

    for tname in ("PIP-009-Q4_tail_main", "PIP-009-Q4_tail_top", "PIP-009-Q4_tail_side"):
        to = bpy.data.objects[tname]
        to.location += Vector((0.0, 0.018, -0.018))

    socket_updates = {
        "socket_ear_l": Vector((-0.142, 0.014, 0.465)),
        "socket_ear_r": Vector((0.142, 0.014, 0.465)),
        "socket_head_top": Vector((0.0, 0.0, 0.528)),
        "socket_face_center": Vector((0.0, -0.290, 0.258)),
        "socket_tail_root": Vector((0.0, 0.285, 0.172)),
    }
    for sname, sloc in socket_updates.items():
        so = bpy.data.objects.get(sname)
        if so is not None:
            so.location = sloc

    # 7. Export UV lookup & run Pillow texture generator (Curlet Q4 soft blush technique)
    export_uv_lookup_npz(body_obj, SCRATCH_NPZ, res=2048)
    py_exe = shutil.which("python") or "python"
    subprocess.run(
        [py_exe, str(ROOT / "tools/assets/gen_pip009_q4_textures.py"), "--npz", str(SCRATCH_NPZ)],
        check=True,
    )

    # Reload BaseColor & ORM images cleanly
    for img in bpy.data.images:
        if "BaseColor" in img.name:
            img.filepath = str(TEX_BASE)
            img.colorspace_settings.name = "sRGB"
            img.reload()
        elif "ORM" in img.name:
            img.filepath = str(TEX_ORM)
            img.colorspace_settings.name = "Non-Color"
            img.reload()

    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(PIP_Q4_BLEND))

    bpy.ops.export_scene.gltf(
        filepath=str(PIP_Q4_GLB),
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
    )

    # 8. Inheritance verification report
    preserved_after = {n: mesh_topology_hash(bpy.data.objects[n].data) for n in preserved_names}
    pip_eye_l_hash = mesh_topology_hash(bpy.data.objects["CUR-010-Q2_eye_l"].data)
    pip_eye_r_hash = mesh_topology_hash(bpy.data.objects["CUR-010-Q2_eye_r"].data)

    # Verify Eye topology/UV match (notice vertex coords scaled 0.78x & translated, so check polys & UVs + exact source PNG)
    eye_tex_match = sha256_file(CUR10_EYE_TEX) == sha256_file(TEX_EYE)
    pip_eye_mat = bpy.data.materials["Mat_CUR-010-Q2_Eye"]
    pip_eye_bsdf = next(n for n in pip_eye_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    pip_eye_mat_params = {
        "Roughness": round(float(pip_eye_bsdf.inputs["Roughness"].default_value), 4),
        "Coat Weight": round(float(pip_eye_bsdf.inputs["Coat Weight"].default_value), 4),
        "Coat Roughness": round(float(pip_eye_bsdf.inputs["Coat Roughness"].default_value), 4),
    }

    report = {
        "eye_inheritance": {
            "source_blend": "assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.blend",
            "imported_objects": ["CUR-010-Q2_eye_l", "CUR-010-Q2_eye_r"],
            "imported_materials": ["Mat_CUR-010-Q2_Eye", "Mat_CUR-010-Q2_Ink"],
            "eye_l_topology_uv_sha256_match": cur_eye_l_hash == pip_eye_l_hash,
            "eye_r_topology_uv_sha256_match": cur_eye_r_hash == pip_eye_r_hash,
            "eye_texture_sha256_match": eye_tex_match,
            "eye_material_params_match": cur_eye_mat_params == pip_eye_mat_params,
            "curlet_eye_mat_params": cur_eye_mat_params,
            "pipkin_eye_mat_params": pip_eye_mat_params,
        },
        "preserved_components_identical_topology_uv": {
            n: (preserved_before[n] == preserved_after[n]) for n in preserved_names
        },
        "pole_uv_polys_fixed": fixed_uv_polys,
    }
    VERIFY_JSON.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print("INHERITANCE VERIFY:", json.dumps(report))


if __name__ == "__main__":
    main()
