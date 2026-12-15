"""Build Puddlim Q4 Native Variants PUD-001 through PUD-008 from frozen PUD-009 R03 Golden Base.

Marks every new variant as strictly provisional (`Q4 — Pending Human Visual Approval`).
Asserts SHA-256 integrity of frozen PUD-009 R03 before and after execution.
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from golden_base import (  # noqa: E402
    BODY_CENTER,
    BODY_RX,
    BODY_RY,
    BODY_RZ,
    FRONT_FOOT_X,
    FRONT_FOOT_Y,
    REAR_FOOT_X,
    REAR_FOOT_Y,
    ROOT,
    SHARED_UV_NPZ,
    add_smart_uv,
    add_standard_sockets,
    append_golden_ink_material,
    append_signature_eyes,
    body_bvh,
    build_plump_paddle,
    build_puddlim_body,
    build_rounded_foot,
    build_sculpted_seashell,
    build_smile_tube,
    build_swept_tube,
    clean_scene,
    export_uv_lookup_npz,
    hex_to_linear,
    lerp3,
    make_basis_matrix,
    make_body_material,
    make_jelly_core_material,
    make_jelly_material,
    make_vertex_material,
    paint_fan_vertex_colors,
    paint_vertex_color,
    project_onto_front,
    save_and_export,
    smooth_shade,
    verify_pud009_frozen,
)
from textures import VARIANT_META, eval_variant_body_srgb  # noqa: E402


def generate_textures_via_subprocess(variant_id: str) -> tuple[Path, Path]:
    slug_short = variant_id.lower().replace("-", "")
    tex_dir = ROOT / "assets/creature/materials/textures/puddlim" / f"{slug_short}-q4"
    tex_base = tex_dir / f"T_Puddlim_{variant_id}-Q4_BaseColor.png"
    tex_orm = tex_dir / f"T_Puddlim_{variant_id}-Q4_ORM.png"
    sys_py = shutil.which("python") or "python"
    res = subprocess.run(
        [sys_py, str(HERE / "textures.py"), "--npz", str(SHARED_UV_NPZ), "--variant", variant_id],
        check=True,
        capture_output=True,
        text=True,
    )
    print(res.stdout.strip())
    assert tex_base.exists() and tex_orm.exists()
    return tex_base, tex_orm


def orient_fin_transform(origin: Vector, sweep_y: Vector, side_sign: float, out_bias_y: float = -0.30) -> Matrix:
    """Right-handed orthonormal fin matrix keeping outer shell face aimed cleanly outward."""
    y_n = sweep_y.normalized()
    out_hint = Vector((side_sign, out_bias_y, 0.06)).normalized()
    x_n = y_n.cross(out_hint).normalized()
    z_n = x_n.cross(y_n).normalized()
    return Matrix((
        (x_n.x, y_n.x, z_n.x, origin.x),
        (x_n.y, y_n.y, z_n.y, origin.y),
        (x_n.z, y_n.z, z_n.z, origin.z),
        (0.0,   0.0,   0.0,   1.0),
    ))


# ---------------------------------------------------------------------------
# Variant-Specific Anatomical Builders
# ---------------------------------------------------------------------------

def build_pebble_crown_nub(
    name: str,
    side_sign: float,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    bvh = body_bvh(body_obj)
    px, py = side_sign * 0.116, -0.182
    loc, norm, _, _ = bvh.ray_cast(Vector((px, py, 1.0)), Vector((0.0, 0.0, -1.0)))
    assert loc is not None

    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=1.0)
    rx, ry, rz = 0.040, 0.039, 0.033
    tilt = Euler((math.radians(-8.0), side_sign * math.radians(20.0), 0.0), "XYZ").to_matrix()
    center = loc + norm.normalized() * (rz * 0.38)
    for v in bm.verts:
        v.co = center + (tilt @ Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj.data.materials.append(mat)
    smooth_shade(obj)
    add_smart_uv(obj)
    c_top = hex_to_linear("#9EA4AA")
    c_bot = hex_to_linear("#82888F")
    z0, z1 = center.z - rz, center.z + rz
    paint_vertex_color(obj, lambda p: lerp3(c_bot, c_top, (p.z - z0) / max(1e-4, z1 - z0)))
    return obj


def build_lilypad_sprout(
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_leaf: bpy.types.Material,
) -> list[bpy.types.Object]:
    bvh = body_bvh(body_obj)
    loc, _, _, _ = bvh.ray_cast(Vector((0.0, -0.155, 1.0)), Vector((0.0, 0.0, -1.0)))
    assert loc is not None
    base = loc - Vector((0.0, 0.0, 0.015))

    stem_pts = [
        base,
        base + Vector((0.0, -0.004, 0.028)),
        base + Vector((0.002, -0.010, 0.056)),
        base + Vector((0.003, -0.016, 0.078)),
    ]
    c_stem_b = hex_to_linear("#82B386")
    c_stem_t = hex_to_linear("#A6D08A")
    stem = build_swept_tube(
        "PUD-003_sprout_stem",
        stem_pts,
        [0.015, 0.013, 0.011, 0.010],
        col,
        mat_leaf,
        n_ring=12,
        color_fn=lambda tu, _p: lerp3(c_stem_b, c_stem_t, tu),
    )

    apex = stem_pts[-1]
    leaves = [stem]
    leaf_specs = [
        ("PUD-003_sprout_leaf_l", 0.120, 0.078, 0.026, Vector((0.88, -0.22, 0.42)).normalized(), Vector((0.005, 0.0, 0.002))),
        ("PUD-003_sprout_leaf_r", 0.094, 0.062, 0.023, Vector((-0.90, -0.24, 0.24)).normalized(), Vector((-0.005, 0.0, -0.002))),
    ]
    c_leaf_r = hex_to_linear("#96C386")
    c_leaf_t = hex_to_linear("#D3EBB6")
    for lname, length, width, thick, dir_v, off_v in leaf_specs:
        leaf = build_plump_paddle(
            lname, length, width, thick, col, mat_leaf,
            lambda p, L=length: lerp3(c_leaf_r, c_leaf_t, p.y / L),
            u_seg=24, v_seg=14,
        )
        spread = dir_v.cross(Vector((0.0, 1.0, 0.0)))
        if spread.length < 1e-4:
            spread = Vector((0.0, 0.0, 1.0))
        xf = make_basis_matrix(apex + off_v, spread.normalized(), dir_v)
        leaf.data.transform(xf)
        leaf.data.update()
        leaves.append(leaf)
    return leaves


def build_lilypad_leaf_tail(col: bpy.types.Collection, mat_leaf: bpy.types.Material) -> tuple[bpy.types.Object, Vector]:
    """Sculpted 3D notched lilypad leaf tail with natural wide blade & crisp veins."""
    obj, v_meta = build_sculpted_seashell(
        name="PUD-003_tail",
        n_lobes=2,
        lobe_lengths=[0.235, 0.235],
        angle_span_deg=126.0,
        root_width=0.042,
        ridge_half_thick=0.025,
        valley_half_thick=0.016,
        scallop_amp=0.145,
        cup_depth=0.020,
        col=col,
        mat=mat_leaf,
        n_s=52,
        n_psi=16,
    )
    c_root = hex_to_linear("#82B386")
    c_blade = hex_to_linear("#A6CF8F")
    c_tip = hex_to_linear("#C5E2A6")
    c_vein = hex_to_linear("#EBF5D8")

    mesh = obj.data
    col_attr = mesh.color_attributes.get("Color") or mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for loop in mesh.loops:
        rib_dome, v_rad, s = v_meta[loop.vertex_index]
        u = 2.0 * s - 1.0
        mid_vein = max(0.0, 1.0 - abs(u) * 8.0) * smoothstep_py(0.08, 0.80, v_rad)
        side_vein = max(0.0, 1.0 - abs(abs(u) - v_rad * 0.65) * 8.5) * smoothstep_py(0.20, 0.78, v_rad)
        vein_w = max(mid_vein, side_vein * 0.85) * (0.35 + 0.65 * abs(rib_dome))
        base = lerp3(c_root, lerp3(c_blade, c_tip, v_rad), 0.25 + 0.75 * v_rad)
        rgb = lerp3(base, c_vein, min(1.0, vein_w * 0.86))
        col_attr.data[loop.index].color = (rgb[0], rgb[1], rgb[2], 1.0)

    origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.058, BODY_CENTER.z + 0.020))
    sweep_y = Vector((0.0, 0.76, 0.65)).normalized()
    spread_x = Vector((0.0, -0.65, 0.76)).normalized()
    obj.data.transform(make_basis_matrix(origin, spread_x, sweep_y))
    obj.data.update()
    return obj, origin


def smoothstep_py(e0: float, e1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def build_axolumi_open_mouth(
    bvh,
    col: bpy.types.Collection,
    mat_ink: bpy.types.Material,
    mat_tongue: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Cute open happy D-shaped mouth flush on Axolumi's front dome (closed cyclic rim + coral tongue)."""
    n_loop = 24
    ring_pts: list[Vector] = []
    for k in range(n_loop):
        ang = 2.0 * math.pi * k / n_loop
        c_a, s_a = math.cos(ang), math.sin(ang)
        x = c_a * 0.025
        # Flat-arched happy upper smile when s_a >= 0, rounded happy D-cup below when s_a < 0
        z = (0.183 + 0.002 * s_a) if s_a >= 0.0 else (0.183 + 0.026 * s_a)
        ring_pts.append(project_onto_front(bvh, x, z, embed=0.0024))

    rim_obj = build_swept_tube("PUD-004_mouth", ring_pts, 0.0028, col, mat_ink, n_ring=10, closed=True)

    # Flush filled coral-pink D-interior nested cleanly inside the closed ink rim
    verts: list[Vector] = []
    center_pt = project_onto_front(bvh, 0.0, 0.172, embed=0.0028)
    verts.append(center_pt)
    verts.extend(ring_pts)
    n_r = len(ring_pts)
    faces = [(0, 1 + i, 1 + ((i + 1) % n_r)) for i in range(n_r)]
    back_center = center_pt + Vector((0.0, 0.012, 0.0))
    verts_back = [p + Vector((0.0, 0.012, 0.0)) for p in ring_pts]
    bc_idx = len(verts)
    verts.append(back_center)
    b_start = bc_idx + 1
    verts.extend(verts_back)
    for i in range(n_r):
        inext = (i + 1) % n_r
        faces.append((bc_idx, b_start + inext, b_start + i))
        faces.append((1 + inext, 1 + i, b_start + i, b_start + inext))

    mesh = bpy.data.meshes.new("PUD-004_mouth_inner")
    mesh.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    inner = bpy.data.objects.new("PUD-004_mouth_inner", mesh)
    col.objects.link(inner)
    inner.data.materials.append(mat_tongue)
    smooth_shade(inner)
    add_smart_uv(inner)
    c_dark = hex_to_linear("#D45B6E")
    c_tongue = hex_to_linear("#F28894")
    paint_vertex_color(inner, lambda p: lerp3(c_tongue, c_dark, max(0.0, min(1.0, (p.z - 0.162) / 0.024))))
    return [rim_obj, inner]


def build_axolumi_gills(
    side_sign: float,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_gill: bpy.types.Material,
) -> tuple[list[bpy.types.Object], Vector]:
    """3 plump teardrop axolotl gill stalks radiating cleanly from a tucked cheek-side root."""
    bvh = body_bvh(body_obj)
    root_y = -0.175
    root_z = 0.180
    loc, norm, _, _ = bvh.ray_cast(Vector((side_sign * 1.0, root_y, root_z)), Vector((-side_sign, 0.0, 0.0)))
    assert loc is not None
    origin = loc - norm.normalized() * 0.014

    c_root = hex_to_linear("#D485A2")
    c_mid = hex_to_linear("#E495B0")
    c_tip = hex_to_linear("#F2BDCE")

    objs = []
    # Top, middle, bottom plump gill stalks fanned crisply outward & taller like Sheet 04
    stalk_dirs = [
        ("top", Vector((side_sign * 0.48, 0.56, 0.68)).normalized(), 0.124, [0.022, 0.032, 0.035, 0.024]),
        ("mid", Vector((side_sign * 0.64, 0.76, 0.06)).normalized(), 0.132, [0.023, 0.034, 0.036, 0.025]),
        ("bot", Vector((side_sign * 0.50, 0.68, -0.52)).normalized(), 0.118, [0.021, 0.030, 0.033, 0.022]),
    ]
    side_tag = "l" if side_sign > 0 else "r"
    for idx_name, dir_v, length, radii in stalk_dirs:
        p0 = origin - dir_v * 0.012
        pts = [p0 + dir_v * (length * k / 3.0) for k in range(4)]
        # Gentle organic outward sweep along length
        pts[2] += Vector((side_sign * 0.008, 0.0, 0.0))
        pts[3] += Vector((side_sign * 0.014, 0.0, 0.0))
        obj = build_swept_tube(
            f"PUD-004_fin_{side_tag}_{idx_name}",
            pts,
            radii,
            col,
            mat_gill,
            n_ring=14,
            color_fn=lambda tu, _p: lerp3(lerp3(c_root, c_mid, min(1.0, tu * 1.6)), c_tip, max(0.0, (tu - 0.45) / 0.55)),
        )
        objs.append(obj)
    return objs, origin


def build_lagoon_dorsal_fin(
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """Gracefully backward-swept rounded cetacean dorsal fin perched smoothly on upper spine."""
    bvh = body_bvh(body_obj)
    loc, _, _, _ = bvh.ray_cast(Vector((0.0, 0.01, 1.0)), Vector((0.0, 0.0, -1.0)))
    assert loc is not None
    base = loc - Vector((0.0, 0.0, 0.024))

    obj, v_meta = build_sculpted_seashell(
        name="PUD-005_dorsal",
        n_lobes=1,
        lobe_lengths=[0.115, 0.135],
        angle_span_deg=48.0,
        root_width=0.105,
        ridge_half_thick=0.024,
        valley_half_thick=0.018,
        scallop_amp=0.0,
        cup_depth=0.0,
        col=col,
        mat=mat,
        n_s=30,
        n_psi=14,
    )
    # Curve leading edge cleanly UP-AND-BACK (negative local X becomes +Y after spread_x points forward)
    for v in obj.data.vertices:
        vr = max(0.0, min(1.0, v.co.y / 0.135))
        v.co.x -= (vr ** 1.35) * 0.056
    paint_fan_vertex_colors(
        obj, v_meta,
        c_root=hex_to_linear("#6CBCC3"),
        c_tip_a=hex_to_linear("#56A5B4"),
        c_tip_b=hex_to_linear("#5EADBA"),
        c_groove=hex_to_linear("#4E9AA9"),
        c_crest=hex_to_linear("#78C7CC"),
        crest_strength=0.22, groove_strength=0.15,
    )
    sweep_y = Vector((0.0, 0.36, 0.93)).normalized()
    spread_x = Vector((0.0, -0.93, 0.36)).normalized()
    obj.data.transform(make_basis_matrix(base, spread_x, sweep_y))
    obj.data.update()
    return obj


def build_coralfin_antler(
    side_sign: float,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_coral: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Branching coral antler stalk flaring outward cleanly with bulbous coral tips."""
    bvh = body_bvh(body_obj)
    px, py = side_sign * 0.094, -0.172
    loc, norm, _, _ = bvh.ray_cast(Vector((px, py, 1.0)), Vector((0.0, 0.0, -1.0)))
    assert loc is not None
    root_p = loc - norm.normalized() * 0.020
    side_tag = "l" if side_sign > 0 else "r"

    c_base = hex_to_linear("#E49D94")
    c_tip = hex_to_linear("#D67E78")

    def coral_col(tu: float, _p: Vector):
        return lerp3(c_base, c_tip, tu)

    trunk_pts = [
        root_p,
        root_p + Vector((side_sign * 0.022, -0.004, 0.042)),
        root_p + Vector((side_sign * 0.048, 0.002, 0.088)),
        root_p + Vector((side_sign * 0.062, 0.008, 0.128)),
        root_p + Vector((side_sign * 0.060, 0.012, 0.152)),
    ]
    trunk = build_swept_tube(
        f"PUD-006_antler_{side_tag}_main",
        trunk_pts,
        [0.018, 0.017, 0.016, 0.015, 0.016],
        col, mat_coral, n_ring=12, color_fn=coral_col,
    )

    outer_pts = [
        trunk_pts[1],
        trunk_pts[1] + Vector((side_sign * 0.030, -0.004, 0.020)),
        trunk_pts[1] + Vector((side_sign * 0.056, -0.002, 0.046)),
        trunk_pts[1] + Vector((side_sign * 0.064, 0.002, 0.066)),
    ]
    outer = build_swept_tube(
        f"PUD-006_antler_{side_tag}_outer",
        outer_pts,
        [0.013, 0.014, 0.015, 0.015],
        col, mat_coral, n_ring=10, color_fn=coral_col,
    )

    inner_pts = [
        trunk_pts[2],
        trunk_pts[2] + Vector((-side_sign * 0.020, -0.004, 0.022)),
        trunk_pts[2] + Vector((-side_sign * 0.032, -0.006, 0.044)),
    ]
    inner = build_swept_tube(
        f"PUD-006_antler_{side_tag}_inner",
        inner_pts,
        [0.012, 0.013, 0.014],
        col, mat_coral, n_ring=10, color_fn=coral_col,
    )
    return [trunk, outer, inner]


def _build_polar_teardrop(
    name: str,
    length: float,
    width: float,
    thickness: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    color_fn: Callable[[float, Vector], tuple[float, float, float]],
    u_seg: int = 32,
    v_seg: int = 22,
    y_start: float = 0.0,
    neck_scale: float = 0.44,
    belly_scale: float = 0.72,
    belly_pow: float = 0.78,
    camber_x: float = 0.008,
    lift_z_arc: float = 0.0,
    core_lobe: float = 0.0,
) -> bpy.types.Object:
    """Coaxial polar teardrop/jelly sac along +Y with G2-smooth hemispherical dome cap (no pole pinch)."""
    verts: list[Vector] = []
    v_t: list[float] = []
    rings: list[list[int]] = []

    for j in range(v_seg + 1):
        theta = math.pi * j / v_seg
        s_th = math.sin(theta)
        y_norm = (1.0 - math.cos(theta)) * 0.5  # 0 at root, 1 at outer dome apex
        y_out = y_start + y_norm * length
        env = neck_scale + belly_scale * (y_norm ** belly_pow)
        if core_lobe > 0.0:
            # Subtle twin-droplet internal undulation on inner core
            env *= 1.0 + core_lobe * math.sin(y_norm * math.pi * 2.1)
        r_x = (thickness * 0.5) * s_th * env
        r_z = (width * 0.5) * s_th * env
        cam = camber_x * math.sin(y_norm * math.pi)
        lift = lift_z_arc * math.sin(y_norm * math.pi)

        if j == 0 or j == v_seg:
            rings.append([len(verts)])
            verts.append(Vector((cam, y_out, lift)))
            v_t.append(y_norm)
        else:
            ring: list[int] = []
            for i in range(u_seg):
                phi = 2.0 * math.pi * i / u_seg
                cx = math.cos(phi)
                cz = math.sin(phi)
                # Keep outward convexity (+X dome) without pinches
                x_val = r_x * cx + cam * max(0.0, 1.0 - cz * cz * 0.5)
                z_val = r_z * cz + lift
                ring.append(len(verts))
                verts.append(Vector((x_val, y_out, z_val)))
                v_t.append(y_norm)
            rings.append(ring)

    faces = []
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        if len(r0) == 1 and len(r1) > 1:
            p0 = r0[0]
            for i in range(len(r1)):
                faces.append((p0, r1[i], r1[(i + 1) % len(r1)]))
        elif len(r0) > 1 and len(r1) == 1:
            p1 = r1[0]
            for i in range(len(r0)):
                faces.append((r0[i], p1, r0[(i + 1) % len(r0)]))
        else:
            for i in range(len(r0)):
                inext = (i + 1) % len(r0)
                faces.append((r0[i], r1[i], r1[inext], r0[inext]))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    obj.data.materials.append(mat)
    smooth_shade(obj)
    add_smart_uv(obj)
    col_attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for loop in mesh.loops:
        vi = loop.vertex_index
        rgb = color_fn(v_t[vi], mesh.vertices[vi].co)
        col_attr.data[loop.index].color = (rgb[0], rgb[1], rgb[2], 1.0)
    return obj


def build_jelly_dewdrop_fin(
    side_sign: float,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_jelly: bpy.types.Material,
    mat_core: bpy.types.Material,
) -> tuple[list[bpy.types.Object], Vector]:
    """Graceful dual-layer plump 3D water-droplet fin rooted cleanly behind cheek."""
    bvh = body_bvh(body_obj)
    sweep_y = Vector((side_sign * 0.30, 0.78, -0.55)).normalized()
    root_y = FRONT_FOOT_Y - 0.034
    root_z = 0.198
    loc, norm, _, _ = bvh.ray_cast(Vector((side_sign * 1.0, root_y, root_z)), Vector((-side_sign, 0.0, 0.0)))
    assert loc is not None
    # Embed 2.2 cm inside body so BOTH outer shell and inner core touch body cleanly inside
    origin = loc - norm.normalized() * 0.022

    y_n = sweep_y
    out_hint = Vector((side_sign * 0.88, -0.26, 0.39)).normalized()
    z_n = out_hint.cross(y_n).normalized()
    x_n = y_n.cross(z_n).normalized()
    if x_n.dot(out_hint) < 0.0:
        x_n = -x_n
        z_n = -z_n
    xf = Matrix((
        (x_n.x, y_n.x, z_n.x, origin.x),
        (x_n.y, y_n.y, z_n.y, origin.y),
        (x_n.z, y_n.z, z_n.z, origin.z),
        (0.0,   0.0,   0.0,   1.0),
    ))

    side_tag = "l" if side_sign > 0 else "r"
    c_out_root = hex_to_linear("#DCE8FF")
    c_out_tip = hex_to_linear("#F4F9FF")
    outer = _build_polar_teardrop(
        f"PUD-007_fin_{side_tag}",
        length=0.184,
        width=0.106,
        thickness=0.062,
        col=col,
        mat=mat_jelly,
        color_fn=lambda tu, _p: lerp3(c_out_root, c_out_tip, tu),
        u_seg=32,
        v_seg=22,
        y_start=0.0,
        neck_scale=0.36,
        belly_scale=0.80,
        belly_pow=0.82,
        camber_x=0.008,
    )
    outer.data.transform(xf)
    outer.data.update()

    # Core starts strictly inside outer (y_start=0.012, embedded in body) so zero pink corner pokes out
    c_core_root = hex_to_linear("#9FA6E8")
    c_core_mid = hex_to_linear("#DCAEEB")
    c_core_belly = hex_to_linear("#8AD8FC")
    c_core_glint = hex_to_linear("#F2C9F8")
    core = _build_polar_teardrop(
        f"PUD-007_fin_{side_tag}_core",
        length=0.164,
        width=0.082,
        thickness=0.044,
        col=col,
        mat=mat_core,
        color_fn=lambda tu, p: lerp3(
            lerp3(c_core_root, c_core_mid, min(1.0, tu * 1.35)),
            lerp3(c_core_belly, c_core_glint, max(0.0, min(1.0, (p.z + 0.02) / 0.055))),
            max(0.0, min(1.0, (tu - 0.25) / 0.65)),
        ),
        u_seg=24,
        v_seg=18,
        y_start=0.012,
        neck_scale=0.38,
        belly_scale=0.78,
        belly_pow=0.84,
        camber_x=0.004,
    )
    core.data.transform(xf)
    core.data.update()
    return [outer, core], origin


def build_jelly_bubble_tail(
    col: bpy.types.Collection,
    mat_jelly: bpy.types.Material,
    mat_core: bpy.types.Material,
) -> tuple[list[bpy.types.Object], Vector]:
    """Dual-layer sculpted water-droplet jelly sac tail with luminous floating inner core."""
    # Tuck origin deeper into rump so neck blends smoothly with body (no bright collar ring)
    origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.074, BODY_CENTER.z + 0.032))
    sweep = Vector((0.0, 0.870, 0.493)).normalized()
    up_n = Vector((0.0, -sweep.z, sweep.y)).normalized()
    side_n = Vector((1.0, 0.0, 0.0))
    xf = Matrix((
        (side_n.x, sweep.x, up_n.x, origin.x),
        (side_n.y, sweep.y, up_n.y, origin.y),
        (side_n.z, sweep.z, up_n.z, origin.z),
        (0.0,      0.0,     0.0,    1.0),
    ))

    c_out_root = hex_to_linear("#DCE8FF")
    c_out_mid = hex_to_linear("#E6F2FF")
    c_out_top = hex_to_linear("#F4F9FF")
    outer = _build_polar_teardrop(
        "PUD-007_tail",
        length=0.292,
        width=0.258,
        thickness=0.260,
        col=col,
        mat=mat_jelly,
        color_fn=lambda tu, _p: lerp3(c_out_root, lerp3(c_out_mid, c_out_top, max(0.0, (tu - 0.3) / 0.7)), tu),
        u_seg=40,
        v_seg=28,
        y_start=0.0,
        neck_scale=0.56,
        belly_scale=0.54,
        belly_pow=0.68,
        camber_x=0.0,
        lift_z_arc=0.014,
    )
    outer.data.transform(xf)
    outer.data.update()

    # Jewel-pastel nested inner droplet core (~76% width of outer) leaving a lush ~1.6-2.0 cm watery-jelly halo
    c_core_root = hex_to_linear("#828CE0")
    c_core_aqua = hex_to_linear("#7CD5FA")
    c_core_lilac = hex_to_linear("#E4B6F5")
    c_core_top = hex_to_linear("#F6E4FF")
    core = _build_polar_teardrop(
        "PUD-007_tail_core",
        length=0.262,
        width=0.194,
        thickness=0.196,
        col=col,
        mat=mat_core,
        color_fn=lambda tu, p: lerp3(
            lerp3(c_core_root, c_core_aqua, min(1.0, tu * 1.25)),
            lerp3(c_core_lilac, c_core_top, max(0.0, min(1.0, (p.z + 0.03) / 0.09))),
            max(0.0, min(1.0, (tu - 0.25) / 0.65)),
        ),
        u_seg=30,
        v_seg=22,
        y_start=0.014,
        neck_scale=0.40,
        belly_scale=0.72,
        belly_pow=0.76,
        camber_x=0.0,
        lift_z_arc=0.012,
        core_lobe=0.075,
    )
    core.data.transform(xf)
    core.data.update()
    return [outer, core], origin


def build_tidehorn_nautilus_horn(
    side_sign: float,
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_horn: bpy.types.Material,
) -> bpy.types.Object:
    """Coiled ram/nautilus spiral horn curving gracefully outward-back & curling neatly at the temple."""
    bvh = body_bvh(body_obj)
    px, py = side_sign * 0.102, -0.168
    loc, norm, _, _ = bvh.ray_cast(Vector((px, py, 1.0)), Vector((0.0, 0.0, -1.0)))
    assert loc is not None
    root_p = loc - norm.normalized() * 0.022

    # Smooth logarithmic spiral centered slightly behind & outboard of brow root so curl hugs temple
    pts = []
    radii = []
    center_u = 0.048
    center_v = 0.004
    r_init = 0.080
    n_steps = 36
    for k in range(n_steps + 1):
        t = k / n_steps
        ang = math.radians(168.0 - t * 395.0)
        rad_orbit = r_init * (0.24 + 0.76 * (1.0 - t * 0.80))
        u_loc = center_u + math.cos(ang) * rad_orbit
        v_loc = center_v + math.sin(ang) * rad_orbit
        x_flare = 0.020 + math.sin(t * math.pi * 0.78) * 0.072 + 0.014 * t
        pts.append(root_p + Vector((side_sign * x_flare, u_loc + 0.036, v_loc + 0.014)))
        rib = 1.0 + 0.045 * math.sin(t * math.pi * 16.0) * math.sin(t * math.pi)
        r_tube = (0.041 * (1.0 - 0.72 * (t ** 0.86))) * rib
        radii.append(max(0.012, r_tube))

    side_tag = "l" if side_sign > 0 else "r"
    c_ivory = hex_to_linear("#F2E8D2")
    c_warm = hex_to_linear("#DEC7A3")
    c_shadow = hex_to_linear("#BDC9E5")
    return build_swept_tube(
        f"PUD-008_horn_{side_tag}",
        pts,
        radii,
        col,
        mat_horn,
        n_ring=16,
        color_fn=lambda tu, p: lerp3(lerp3(c_ivory, c_warm, 0.25 + 0.75 * tu), c_shadow, max(0.0, min(1.0, (0.24 - p.z) * 3.0)) * 0.30),
    )


def build_tidehorn_ridge_and_tail(
    body_obj: bpy.types.Object,
    col: bpy.types.Collection,
    mat_teal: bpy.types.Material,
) -> tuple[bpy.types.Object, bpy.types.Object, Vector]:
    """Sculpted rounded teal dorsal wave crest + smooth plump curled ocean-wave scroll tail."""
    bvh = body_bvh(body_obj)
    loc_d, _, _, _ = bvh.ray_cast(Vector((0.0, 0.02, 1.0)), Vector((0.0, 0.0, -1.0)))
    assert loc_d is not None
    ridge_pts = [
        loc_d + Vector((0.0, -0.060, -0.016)),
        loc_d + Vector((0.0, -0.022, 0.028)),
        loc_d + Vector((0.0, 0.032, 0.046)),
        loc_d + Vector((0.0, 0.082, 0.024)),
        loc_d + Vector((0.0, 0.118, -0.014)),
    ]
    c_deep = hex_to_linear("#65A4A7")
    c_mid = hex_to_linear("#89C6C2")
    c_cream = hex_to_linear("#E7EDE3")
    ridge = build_swept_tube(
        "PUD-008_dorsal",
        ridge_pts,
        [0.022, 0.032, 0.035, 0.028, 0.018],
        col, mat_teal, n_ring=14,
        color_fn=lambda tu, p: lerp3(c_deep, c_mid, math.sin(tu * math.pi) * 0.75),
    )

    # Open sculptural ocean-wave scroll tail (clean center volute without pinched touch)
    tail_origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.072, BODY_CENTER.z + 0.018))
    t_pts = []
    t_radii = []
    n_t = 40
    for k in range(n_t + 1):
        t = k / n_t
        ang = math.radians(-105.0 + t * 355.0)
        orb = 0.108 * (1.0 - 0.56 * (t ** 1.05))
        y_off = 0.098 + math.cos(ang) * orb
        z_off = 0.110 + math.sin(ang) * orb + 0.042 * min(1.0, t * 2.2)
        t_pts.append(tail_origin + Vector((0.0, y_off, z_off)))
        t_radii.append(max(0.017, 0.062 * (1.0 - 0.70 * (t ** 0.90))))

    tail = build_swept_tube(
        "PUD-008_tail",
        t_pts,
        t_radii,
        col, mat_teal, n_ring=18,
        color_fn=lambda tu, p: lerp3(lerp3(hex_to_linear("#78BEBA"), c_deep, max(0.0, tu - 0.20)), c_cream, max(0.0, (p.z - 0.30) * 3.5) * 0.36),
    )
    return ridge, tail, tail_origin


# ---------------------------------------------------------------------------
# Main Per-Variant Builder
# ---------------------------------------------------------------------------

def build_variant(variant_id: str) -> dict:
    meta = VARIANT_META[variant_id]
    clean_scene()

    col = bpy.data.collections.new(f"{variant_id}_{meta['slug']}_Q4")
    bpy.context.scene.collection.children.link(col)

    root = bpy.data.objects.new(f"{variant_id}_root", None)
    root.empty_display_type = "PLAIN_AXES"
    root["approval"] = "provisional"
    root["revision"] = "q4-r01"
    root["variantId"] = variant_id
    root["family"] = "puddlim"
    col.objects.link(root)

    # 1. Approved R03 Golden Base Body
    body = build_puddlim_body(f"{variant_id}_body", col)
    if not SHARED_UV_NPZ.exists():
        export_uv_lookup_npz(body, SHARED_UV_NPZ, res=2048)

    tex_base, tex_orm = generate_textures_via_subprocess(variant_id)
    mat_body = make_body_material(f"Mat_{variant_id}-Q4_Body", tex_base, tex_orm, meta["preset"])
    mat_foot = make_vertex_material(f"Mat_{variant_id}-Q4_Foot", meta["preset"], roughness_override=meta["roughness_base"])
    mat_ink = append_golden_ink_material()
    body.data.materials.append(mat_body)

    # 2. Approved R03 Rounded Ovoid Feet (NO cylindrical legs!)
    eval_fn = lambda x, y, z, vid=variant_id: eval_variant_body_srgb(vid, x, y, z)
    feet = [
        build_rounded_foot(f"{variant_id}_foot_fl", (FRONT_FOOT_X, FRONT_FOOT_Y), body, col, mat_foot, eval_fn, meta["foot_tip_hex"]),
        build_rounded_foot(f"{variant_id}_foot_fr", (-FRONT_FOOT_X, FRONT_FOOT_Y), body, col, mat_foot, eval_fn, meta["foot_tip_hex"]),
        build_rounded_foot(f"{variant_id}_foot_bl", (REAR_FOOT_X, REAR_FOOT_Y), body, col, mat_foot, eval_fn, meta["foot_tip_hex"]),
        build_rounded_foot(f"{variant_id}_foot_br", (-REAR_FOOT_X, REAR_FOOT_Y), body, col, mat_foot, eval_fn, meta["foot_tip_hex"]),
    ]

    bvh = body_bvh(body)
    extra_parts: list[bpy.types.Object] = []
    fin_l_origin: Vector | None = None
    fin_r_origin: Vector | None = None
    tail_origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.055, BODY_CENTER.z + 0.015))

    # 3. Variant-Specific Eyes, Mouth & Native Anatomy
    if variant_id in ("PUD-001", "PUD-002", "PUD-005", "PUD-006", "PUD-008"):
        extra_parts.extend(append_signature_eyes(variant_id, body, col, scale=0.45, eye_x=0.092, eye_z=0.194, yaw_deg=10.0))
        extra_parts.append(build_smile_tube(variant_id, bvh, col, mat_ink, z_center=0.184, width=0.022, dip=0.014))

    if variant_id == "PUD-001":
        mat_tail = make_vertex_material("Mat_PUD-001-Q4_Tail", "matte_vinyl", roughness_override=0.58)
        c_tail_b = hex_to_linear("#9DD4DF")
        c_tail_t = hex_to_linear("#BEE6EC")
        tail = build_plump_paddle(
            "PUD-001_tail", 0.175, 0.148, 0.114, col, mat_tail,
            lambda p: lerp3(c_tail_b, c_tail_t, p.y / 0.175),
        )
        tail_origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.072, BODY_CENTER.z + 0.016))
        tail.data.transform(make_basis_matrix(tail_origin, Vector((0.0, -0.70, 0.71)), Vector((0.0, 0.71, 0.70))))
        tail.data.update()
        extra_parts.append(tail)

    elif variant_id == "PUD-002":
        mat_stone = make_vertex_material("Mat_PUD-002-Q4_Stone", "matte_vinyl", roughness_override=0.62)
        extra_parts.append(build_pebble_crown_nub("PUD-002_stone_l", 1.0, body, col, mat_stone))
        extra_parts.append(build_pebble_crown_nub("PUD-002_stone_r", -1.0, body, col, mat_stone))
        c_b = hex_to_linear("#C9C3B9")
        c_t = hex_to_linear("#DED9CE")
        tail = build_plump_paddle(
            "PUD-002_tail", 0.190, 0.152, 0.110, col, mat_stone,
            lambda p: lerp3(c_b, c_t, p.y / 0.190),
        )
        tail_origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.070, BODY_CENTER.z + 0.016))
        tail.data.transform(make_basis_matrix(tail_origin, Vector((0.0, -0.68, 0.73)), Vector((0.0, 0.73, 0.68))))
        tail.data.update()
        extra_parts.append(tail)

    elif variant_id == "PUD-003":
        # Happy smiling closed upward-arc (^ ^) eyes matching Sheet 03
        for sname, sgn in (("PUD-003_eye_l", 1.0), ("PUD-003_eye_r", -1.0)):
            pts = []
            for k in range(13):
                t = (k / 6.0) - 1.0
                x = sgn * 0.090 + t * 0.030
                z = 0.184 + 0.016 * (1.0 - t * t)
                pts.append(project_onto_front(bvh, x, z, embed=0.0030))
            extra_parts.append(build_swept_tube(sname, pts, 0.0068, col, mat_ink, n_ring=10))
        extra_parts.append(build_smile_tube(variant_id, bvh, col, mat_ink, z_center=0.182, width=0.022, dip=0.014))

        mat_leaf = make_vertex_material("Mat_PUD-003-Q4_Leaf", "satin_vinyl", roughness_override=0.44, coat_override=0.18)
        extra_parts.extend(build_lilypad_sprout(body, col, mat_leaf))
        tail, tail_origin = build_lilypad_leaf_tail(col, mat_leaf)
        extra_parts.append(tail)

    elif variant_id == "PUD-004":
        extra_parts.extend(append_signature_eyes(variant_id, body, col, scale=0.45, eye_x=0.092, eye_z=0.196, yaw_deg=10.0))
        mat_tongue = make_vertex_material("Mat_PUD-004-Q4_Mouth", "satin_vinyl", roughness_override=0.38)
        extra_parts.extend(build_axolumi_open_mouth(bvh, col, mat_ink, mat_tongue))
        mat_gill = make_vertex_material("Mat_PUD-004-Q4_Gill", "satin_vinyl", roughness_override=0.40, coat_override=0.22)
        g_l, fin_l_origin = build_axolumi_gills(1.0, body, col, mat_gill)
        g_r, fin_r_origin = build_axolumi_gills(-1.0, body, col, mat_gill)
        extra_parts.extend(g_l + g_r)

        tail, v_meta = build_sculpted_seashell(
            name="PUD-004_tail", n_lobes=5,
            lobe_lengths=[0.225, 0.275, 0.285, 0.270, 0.215],
            angle_span_deg=138.0, root_width=0.068,
            ridge_half_thick=0.036, valley_half_thick=0.019,
            scallop_amp=0.155, cup_depth=0.010, col=col, mat=mat_gill, n_s=64, n_psi=16,
        )
        paint_fan_vertex_colors(
            tail, v_meta,
            c_root=hex_to_linear("#EDAAC0"), c_tip_a=hex_to_linear("#DF9AB2"),
            c_tip_b=hex_to_linear("#DF9AB2"), c_groove=hex_to_linear("#CC88A4"),
            c_crest=hex_to_linear("#F6CDD9"), crest_strength=0.28, groove_strength=0.42,
        )
        tail_origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.072, BODY_CENTER.z + 0.024))
        tail.data.transform(make_basis_matrix(tail_origin, Vector((0.0, -0.76, 0.65)), Vector((0.0, 0.65, 0.76))))
        tail.data.update()
        extra_parts.append(tail)

    elif variant_id == "PUD-005":
        mat_fin = make_vertex_material("Mat_PUD-005-Q4_Fin", "satin_vinyl", roughness_override=0.38, coat_override=0.24)
        extra_parts.append(build_lagoon_dorsal_fin(body, col, mat_fin))
        tail, v_meta = build_sculpted_seashell(
            name="PUD-005_tail", n_lobes=2,
            lobe_lengths=[0.242, 0.242],
            angle_span_deg=110.0, root_width=0.048,
            ridge_half_thick=0.040, valley_half_thick=0.015,
            scallop_amp=0.250, cup_depth=0.012, col=col, mat=mat_fin, n_s=52, n_psi=16,
        )
        paint_fan_vertex_colors(
            tail, v_meta,
            c_root=hex_to_linear("#6CBCC3"), c_tip_a=hex_to_linear("#56A5B4"),
            c_tip_b=hex_to_linear("#5EADBA"), c_groove=hex_to_linear("#4E9AA9"),
            c_crest=hex_to_linear("#82CFD2"), crest_strength=0.26, groove_strength=0.40,
        )
        tail_origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.068, BODY_CENTER.z + 0.018))
        tail.data.transform(make_basis_matrix(tail_origin, Vector((0.0, -0.58, 0.81)), Vector((0.0, 0.81, 0.58))))
        tail.data.update()
        extra_parts.append(tail)

    elif variant_id == "PUD-006":
        mat_coral = make_vertex_material("Mat_PUD-006-Q4_Coral", "satin_vinyl", roughness_override=0.42, coat_override=0.20)
        extra_parts.extend(build_coralfin_antler(1.0, body, col, mat_coral))
        extra_parts.extend(build_coralfin_antler(-1.0, body, col, mat_coral))

        # Forward landmark-aligned 3-lobed mini-fan side fins (directly over front foot, behind cheek)
        for side_tag, sgn in (("l", 1.0), ("r", -1.0)):
            fin, v_mf = build_sculpted_seashell(
                name=f"PUD-006_fin_{side_tag}", n_lobes=3,
                lobe_lengths=[0.118, 0.138, 0.114],
                angle_span_deg=92.0, root_width=0.018,
                ridge_half_thick=0.022, valley_half_thick=0.012,
                scallop_amp=0.120, cup_depth=-0.005, col=col, mat=mat_coral, n_s=42, n_psi=14,
            )
            paint_fan_vertex_colors(
                fin, v_mf,
                c_root=hex_to_linear("#F1BEAD"), c_tip_a=hex_to_linear("#E49F92"),
                c_tip_b=hex_to_linear("#E49F92"), c_groove=hex_to_linear("#D68E83"),
                c_crest=hex_to_linear("#FAD7CA"), crest_strength=0.30, groove_strength=0.45,
            )
            sweep_y = Vector((sgn * 0.60, 0.795, -0.07)).normalized()
            root_y = (FRONT_FOOT_Y + 0.012) - (0.48 * 0.138 * sweep_y.y)
            loc_f, norm_f, _, _ = bvh.ray_cast(Vector((sgn * 1.0, root_y, 0.180)), Vector((-sgn, 0.0, 0.0)))
            assert loc_f is not None
            orig = loc_f - norm_f.normalized() * 0.012
            if sgn > 0:
                fin_l_origin = orig
            else:
                fin_r_origin = orig
            fin.data.transform(orient_fin_transform(orig, sweep_y, sgn))
            fin.data.update()
            extra_parts.append(fin)

        tail, v_meta = build_sculpted_seashell(
            name="PUD-006_tail", n_lobes=5,
            lobe_lengths=[0.240, 0.295, 0.305, 0.285, 0.228],
            angle_span_deg=134.0, root_width=0.062,
            ridge_half_thick=0.038, valley_half_thick=0.018,
            scallop_amp=0.145, cup_depth=0.012, col=col, mat=mat_coral, n_s=64, n_psi=16,
        )
        paint_fan_vertex_colors(
            tail, v_meta,
            c_root=hex_to_linear("#F1BEAD"), c_tip_a=hex_to_linear("#DC8F88"),
            c_tip_b=hex_to_linear("#DC8F88"), c_groove=hex_to_linear("#CA7E78"),
            c_crest=hex_to_linear("#F6D0C2"), crest_strength=0.28, groove_strength=0.45,
        )
        tail_origin = Vector((0.0, BODY_CENTER.y + BODY_RY - 0.074, BODY_CENTER.z + 0.024))
        tail.data.transform(make_basis_matrix(tail_origin, Vector((0.0, -0.76, 0.65)), Vector((0.0, 0.65, 0.76))))
        tail.data.update()
        extra_parts.append(tail)

    elif variant_id == "PUD-007":
        # Preserve sleepy closed downward-U eyes + gentle smile matching Sheet 07
        for sname, sgn in (("PUD-007_eye_l", 1.0), ("PUD-007_eye_r", -1.0)):
            pts = []
            for k in range(13):
                t = (k / 6.0) - 1.0
                x = sgn * 0.088 + t * 0.032
                z = 0.200 - 0.018 * (1.0 - t * t)
                pts.append(project_onto_front(bvh, x, z, embed=0.0030))
            extra_parts.append(build_swept_tube(sname, pts, 0.0072, col, mat_ink, n_ring=10))
        extra_parts.append(build_smile_tube(variant_id, bvh, col, mat_ink, z_center=0.186, width=0.021, dip=0.014))

        mat_jelly = make_jelly_material("Mat_PUD-007-Q4_Jelly")
        mat_core = make_jelly_core_material("Mat_PUD-007-Q4_JellyCore")
        f_l_parts, fin_l_origin = build_jelly_dewdrop_fin(1.0, body, col, mat_jelly, mat_core)
        f_r_parts, fin_r_origin = build_jelly_dewdrop_fin(-1.0, body, col, mat_jelly, mat_core)
        tail_parts, tail_origin = build_jelly_bubble_tail(col, mat_jelly, mat_core)
        extra_parts.extend([*f_l_parts, *f_r_parts, *tail_parts])

    elif variant_id == "PUD-008":
        mat_horn = make_vertex_material("Mat_PUD-008-Q4_Horn", "satin_vinyl", roughness_override=0.30, coat_override=0.35)
        mat_teal = make_vertex_material("Mat_PUD-008-Q4_Wave", "satin_vinyl", roughness_override=0.38, coat_override=0.24)
        extra_parts.append(build_tidehorn_nautilus_horn(1.0, body, col, mat_horn))
        extra_parts.append(build_tidehorn_nautilus_horn(-1.0, body, col, mat_horn))
        ridge, tail, tail_origin = build_tidehorn_ridge_and_tail(body, col, mat_teal)
        extra_parts.extend([ridge, tail])

    parts = [body, *feet, *extra_parts]
    for p in parts:
        p.parent = root

    add_standard_sockets(root, col, tail_origin, fin_l_origin, fin_r_origin)

    out_dir = ROOT / "assets/creature/variants/puddlim" / f"{variant_id}-{meta['slug']}-q4"
    out_blend = out_dir / f"{variant_id}-q4-source.blend"
    out_glb = out_dir / f"{variant_id}-q4-source.glb"
    summary = save_and_export(parts, out_blend, out_glb)
    summary["variantId"] = variant_id
    summary["name"] = meta["name"]
    summary["rarity"] = meta["rarity"]
    summary["status"] = "Q4 — Pending Human Visual Approval"
    return summary


def main() -> None:
    frozen = verify_pud009_frozen()
    raw = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--variants", nargs="+", required=True, help="List of PUD-001..PUD-008 or 'all'")
    args = ap.parse_args(raw)

    targets = [f"PUD-{i:03}" for i in range(1, 9)] if args.variants == ["all"] else args.variants
    results = []
    for vid in targets:
        assert vid in VARIANT_META, f"Only provisional PUD-001..PUD-008 allowed here, not {vid}"
        results.append(build_variant(vid))

    verify_pud009_frozen()
    print("@@JSON@@" + json.dumps({"frozenPud009": frozen, "built": results}))


if __name__ == "__main__":
    main()
