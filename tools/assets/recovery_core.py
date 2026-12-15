"""Shared high-craft procedural + SDF + curve + vector-mask recovery core for Dioramates.

Pure Blender 5.3 (`bpy`, `bmesh`, `mathutils`, `numpy`) — ZERO PIL dependency inside Blender!
Used across all 7 A01-R foundations and all 60 A02-R native creature variants.

Capabilities:
- Exact 3D Euclidean SDF polynomial smooth-union quad-sphere bodies + Catmull-Clark SubSurf + SLIM UV
- Parallel-transport swept curve meshes with hemispherical end-caps (0 coplanar cap pairs!)
- Volumetric appendages: sculpted petals/leaves, plump scalloped wings, radial fan tails,
  curved faceted crystals, marshmallow stars/flowers/clovers, flush BVH patches, satin bead eyes,
  grounded plump ovoid feet
- World-space seam-free UV texture baker (1024 px sRGB baseColor + 12-pass dilation + Non-Color ORM + COLOR_0)
- 9-finish PBR material factory (matte_vinyl, satin_vinyl, velvet_cloud, pearl_opal, jade, amber, crystal, iridescent, copper_metallic)
- Denoised warm-cream studio renderer matching the user's authoritative catalogs (85 mm, Khronos PBR Neutral)
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Callable

import bmesh
import bpy
import numpy as np
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
VARIANTS_REC_DIR = ROOT / "assets" / "creature" / "variants-recovery"
BOARDS_REC_DIR = ROOT / "assets" / "creature" / "collection-boards-recovery"


# ---------------------------------------------------------------------------
# Color helpers
# ---------------------------------------------------------------------------

def hex_to_rgb255(hx: str) -> tuple[int, int, int]:
    h = hx.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb255_to_linear_rgba(rgb: tuple[int, int, int], alpha: float = 1.0) -> tuple[float, float, float, float]:
    return (
        srgb_to_linear(rgb[0] / 255.0),
        srgb_to_linear(rgb[1] / 255.0),
        srgb_to_linear(rgb[2] / 255.0),
        alpha,
    )


def hex_to_linear_rgba(hx: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    return rgb255_to_linear_rgba(hex_to_rgb255(hx), alpha)


def lerp_rgb(a: tuple[float, float, float], b: tuple[float, float, float], t: float) -> tuple[float, float, float]:
    t = max(0.0, min(1.0, t))
    return (a[0] * (1.0 - t) + b[0] * t, a[1] * (1.0 - t) + b[1] * t, a[2] * (1.0 - t) + b[2] * t)


def smoothstep(edge0: float, edge1: float, x: np.ndarray | float):
    t = np.clip((x - edge0) / max(edge1 - edge0, 1e-6), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


# ---------------------------------------------------------------------------
# Scene & mesh helpers
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def ensure_collection(name: str):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def link_only(ob, col):
    for c in list(ob.users_collection):
        c.objects.unlink(ob)
    col.objects.link(ob)


def set_smooth(ob):
    mesh = ob.data
    n = len(mesh.polygons)
    if n > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * n)
    mesh.update()


def assign_simple_planar_uv(ob, scale_u: float = 1.0, scale_v: float = 1.0):
    mesh = ob.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    vs = mesh.vertices
    if not vs:
        return
    xs = [v.co.x for v in vs]
    zs = [v.co.z for v in vs]
    cx, cz = 0.5 * (min(xs) + max(xs)), 0.5 * (min(zs) + max(zs))
    rx = max(0.5 * (max(xs) - min(xs)), 1e-4) / scale_u
    rz = max(0.5 * (max(zs) - min(zs)), 1e-4) / scale_v
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = vs[mesh.loops[li].vertex_index].co
            u = 0.5 + 0.44 * (v.x - cx) / rx
            vv = 0.5 + 0.44 * (v.z - cz) / rz
            uv_layer[li].uv = (max(0.01, min(0.99, u)), max(0.01, min(0.99, vv)))


def ensure_uv_and_normals(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    if not ob.data.uv_layers:
        assign_simple_planar_uv(ob)
    set_smooth(ob)


def build_body_bvh(body_ob) -> BVHTree:
    deps = bpy.context.evaluated_depsgraph_get()
    ev = body_ob.evaluated_get(deps)
    bm = bmesh.new()
    bm.from_mesh(ev.to_mesh())
    bm.transform(ev.matrix_world)
    ev.to_mesh_clear()
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def project_front(bvh: BVHTree, x: float, z: float) -> tuple[Vector, Vector]:
    loc, nrm, _i, _d = bvh.ray_cast(Vector((x, -1.6, z)), Vector((0.0, 1.0, 0.0)))
    if loc is None:
        return Vector((x, -0.22, z)), Vector((0.0, -1.0, 0.0))
    return loc, nrm.normalized()


def project_point_dir(bvh: BVHTree, origin: Vector, direction: Vector, fallback: Vector) -> tuple[Vector, Vector]:
    loc, nrm, _i, _d = bvh.ray_cast(origin, direction.normalized())
    if loc is None:
        return fallback, (-direction).normalized()
    return loc, nrm.normalized()


# ---------------------------------------------------------------------------
# SDF primitives & exact quad-sphere smooth-union body builder
# ---------------------------------------------------------------------------

def smin(a: float, b: float, h: float) -> float:
    if h <= 1e-6:
        return min(a, b)
    t = max(h - abs(a - b), 0.0) / h
    return min(a, b) - t * t * h * 0.25


def sd_ellipsoid(p: Vector, c: tuple[float, float, float], r: tuple[float, float, float]) -> float:
    dx = (p.x - c[0]) / r[0]
    dy = (p.y - c[1]) / r[1]
    dz = (p.z - c[2]) / r[2]
    k0 = math.sqrt(dx * dx + dy * dy + dz * dz)
    if k0 < 1e-8:
        return -min(r)
    k1 = math.sqrt((dx / r[0]) ** 2 + (dy / r[1]) ** 2 + (dz / r[2]) ** 2)
    return k0 * (k0 - 1.0) / max(k1, 1e-8)


def sd_round_box(p: Vector, c: tuple[float, float, float], b: tuple[float, float, float], rad: float) -> float:
    qx = abs(p.x - c[0]) - b[0]
    qy = abs(p.y - c[1]) - b[1]
    qz = abs(p.z - c[2]) - b[2]
    ox, oy, oz = max(qx, 0.0), max(qy, 0.0), max(qz, 0.0)
    return math.sqrt(ox * ox + oy * oy + oz * oz) + min(max(qx, max(qy, qz)), 0.0) - rad


def build_sdf_quad_body(
    name: str,
    sdf_fn: Callable[[Vector], float],
    center: Vector,
    ground_z_body: float,
    col,
    cuts: int = 6,
    subsurf_levels: int = 2,
    smooth_factor: float = 0.22,
    smooth_iters: int = 2,
    max_ray: float = 0.65,
    unwrap: bool = True,
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        d = v.co.normalized()
        lo, hi = 0.02, max_ray
        for _ in range(26):
            mid = 0.5 * (lo + hi)
            if sdf_fn(center + d * mid) < 0.0:
                lo = mid
            else:
                hi = mid
        v.co = center + d * (0.5 * (lo + hi))

    zmin = min(v.co.z for v in bm.verts)
    z_shift = ground_z_body - zmin
    for v in bm.verts:
        v.co.z += z_shift

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)

    if subsurf_levels > 0:
        sub = ob.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = subsurf_levels
        sub.render_levels = subsurf_levels
    if smooth_iters > 0 and smooth_factor > 0.0:
        cs = ob.modifiers.new("CorrectiveSmooth", "CORRECTIVE_SMOOTH")
        cs.factor = smooth_factor
        cs.iterations = smooth_iters
        cs.use_only_smooth = True

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    for mname in [m.name for m in ob.modifiers]:
        bpy.ops.object.modifier_apply(modifier=mname)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    set_smooth(ob)

    if unwrap:
        unwrap_rear_seam_slim(ob)
    return ob


def unwrap_rear_seam_slim(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    zmax = max(v.co.z for v in bm.verts)
    for e in bm.edges:
        v1, v2 = e.verts[0].co, e.verts[1].co
        mx, my, mz = 0.5 * (v1.x + v2.x), 0.5 * (v1.y + v2.y), 0.5 * (v1.z + v2.z)
        if my > 0.03 and abs(mx) < 0.018 and mz < zmax * 0.90:
            e.seam = True
    bm.to_mesh(ob.data)
    bm.free()

    if not ob.data.uv_layers:
        ob.data.uv_layers.new(name="UVMap")
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    try:
        bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", fill_holes=True, correct_aspect=True, margin=0.012)
    except Exception:
        bpy.ops.uv.unwrap(method="ANGLE_BASED", fill_holes=True, correct_aspect=True, margin=0.012)
    bpy.ops.uv.pack_islands(rotate=True, scale=True, shape_method="AABB", margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")


# ---------------------------------------------------------------------------
# Pure numpy PNG saving & world-space UV texture baking
# ---------------------------------------------------------------------------

def save_rgb_png(arr_u8: np.ndarray, out_path: Path, colorspace: str = "sRGB"):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    h, w, _ = arr_u8.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = arr_u8[::-1, :, :].astype(np.float32) / 255.0
    img = bpy.data.images.new(out_path.name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = str(out_path)
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def _box_blur_1ch(arr: np.ndarray, passes: int = 2) -> np.ndarray:
    out = arr.astype(np.float32)
    for _ in range(passes):
        p = np.pad(out, ((1, 1), (1, 1)), mode="edge")
        out = (
            p[:-2, :-2] + p[:-2, 1:-1] + p[:-2, 2:]
            + p[1:-1, :-2] + p[1:-1, 1:-1] + p[1:-1, 2:]
            + p[2:, :-2] + p[2:, 1:-1] + p[2:, 2:]
        ) / 9.0
    return out


def bake_body_textures(
    body_ob,
    out_dir: Path,
    prefix: str,
    color_fn: Callable[[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, dict], np.ndarray],
    tex_size: int = 1024,
    rough_base: float = 0.80,
    metal_base: float = 0.0,
) -> tuple[Path, Path]:
    """Bake a world-space seamless sRGB basecolor texture + Non-Color ORM + COLOR_0 parity.

    color_fn(wx, wy, wz, nx, ny, nz, bounds) -> float32 array shape (..., 3) in [0..255] sRGB.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    color_path = out_dir / f"{prefix}_basecolor.png"
    orm_path = out_dir / f"{prefix}_orm.png"

    deps = bpy.context.evaluated_depsgraph_get()
    ev = body_ob.evaluated_get(deps)
    mesh = ev.to_mesh()
    mw = ev.matrix_world
    uv_layer = mesh.uv_layers.active.data

    pts = np.array([tuple(mw @ v.co) for v in mesh.vertices], dtype=np.float32)
    xmin, ymin, zmin = pts.min(axis=0)
    xmax, ymax, zmax = pts.max(axis=0)
    bounds = {
        "xmin": float(xmin), "xmax": float(xmax), "cx": float(0.5 * (xmin + xmax)), "hw": float(max(0.5 * (xmax - xmin), 1e-4)),
        "ymin": float(ymin), "ymax": float(ymax), "cy": float(0.5 * (ymin + ymax)), "hd": float(max(0.5 * (ymax - ymin), 1e-4)),
        "zmin": float(zmin), "zmax": float(zmax), "hh": float(max(zmax - zmin, 1e-4)),
    }

    # Populate COLOR_0 on base mesh
    if body_ob.data.color_attributes.get("COLOR_0"):
        body_ob.data.color_attributes.remove(body_ob.data.color_attributes["COLOR_0"])
    vcol = body_ob.data.color_attributes.new("COLOR_0", "FLOAT_COLOR", "POINT")
    vpos = np.array([tuple(body_ob.matrix_world @ v.co) for v in body_ob.data.vertices], dtype=np.float32)
    nmat = body_ob.matrix_world.to_3x3()
    vnrm = np.array([tuple((nmat @ v.normal).normalized()) for v in body_ob.data.vertices], dtype=np.float32)
    vrgb = np.clip(color_fn(vpos[:, 0], vpos[:, 1], vpos[:, 2], vnrm[:, 0], vnrm[:, 1], vnrm[:, 2], bounds), 0, 255) / 255.0
    for i in range(len(body_ob.data.vertices)):
        vcol.data[i].color = (srgb_to_linear(float(vrgb[i, 0])), srgb_to_linear(float(vrgb[i, 1])), srgb_to_linear(float(vrgb[i, 2])), 1.0)

    color_buf = np.zeros((tex_size, tex_size, 3), dtype=np.float32)
    mask_buf = np.zeros((tex_size, tex_size), dtype=np.uint8)
    ao_buf = np.full((tex_size, tex_size), 246.0, dtype=np.float32)

    mesh.calc_loop_triangles()
    verts = mesh.vertices
    nrm_mat = mw.to_3x3()
    for tri in mesh.loop_triangles:
        li = tri.loops
        vi = tri.vertices
        u0, v0 = uv_layer[li[0]].uv
        u1, v1 = uv_layer[li[1]].uv
        u2, v2 = uv_layer[li[2]].uv
        p0 = (u0 * (tex_size - 1), (1.0 - v0) * (tex_size - 1))
        p1 = (u1 * (tex_size - 1), (1.0 - v1) * (tex_size - 1))
        p2 = (u2 * (tex_size - 1), (1.0 - v2) * (tex_size - 1))
        x_lo = max(0, int(math.floor(min(p0[0], p1[0], p2[0]))))
        x_hi = min(tex_size - 1, int(math.ceil(max(p0[0], p1[0], p2[0]))))
        y_lo = max(0, int(math.floor(min(p0[1], p1[1], p2[1]))))
        y_hi = min(tex_size - 1, int(math.ceil(max(p0[1], p1[1], p2[1]))))
        if x_hi < x_lo or y_hi < y_lo:
            continue
        denom = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1])
        if abs(denom) < 1e-8:
            continue
        xs = np.arange(x_lo, x_hi + 1, dtype=np.float32) + 0.5
        ys = np.arange(y_lo, y_hi + 1, dtype=np.float32) + 0.5
        gx, gy = np.meshgrid(xs, ys)
        a = ((p1[1] - p2[1]) * (gx - p2[0]) + (p2[0] - p1[0]) * (gy - p2[1])) / denom
        b = ((p2[1] - p0[1]) * (gx - p2[0]) + (p0[0] - p2[0]) * (gy - p2[1])) / denom
        c = 1.0 - a - b
        inside = (a >= -0.025) & (b >= -0.025) & (c >= -0.025)
        if not np.any(inside):
            continue
        ia, ib, ic = a[inside], b[inside], c[inside]
        w0 = mw @ verts[vi[0]].co
        w1 = mw @ verts[vi[1]].co
        w2 = mw @ verts[vi[2]].co
        n0 = (nrm_mat @ verts[vi[0]].normal).normalized()
        n1 = (nrm_mat @ verts[vi[1]].normal).normalized()
        n2 = (nrm_mat @ verts[vi[2]].normal).normalized()
        wx = ia * w0.x + ib * w1.x + ic * w2.x
        wy = ia * w0.y + ib * w1.y + ic * w2.y
        wz = ia * w0.z + ib * w1.z + ic * w2.z
        nx = ia * n0.x + ib * n1.x + ic * n2.x
        ny = ia * n0.y + ib * n1.y + ic * n2.y
        nz = ia * n0.z + ib * n1.z + ic * n2.z
        rgb = color_fn(wx, wy, wz, nx, ny, nz, bounds)
        sub_c = color_buf[y_lo:y_hi + 1, x_lo:x_hi + 1]
        sub_m = mask_buf[y_lo:y_hi + 1, x_lo:x_hi + 1]
        sub_a = ao_buf[y_lo:y_hi + 1, x_lo:x_hi + 1]
        sub_c[inside] = np.clip(rgb, 0.0, 255.0)
        sub_m[inside] = 255
        zn = np.clip((wz - bounds["zmin"]) / bounds["hh"], 0.0, 1.0)
        sub_a[inside] = np.clip(226.0 + 29.0 * np.clip(zn * 0.72 + nz * 0.28 + 0.14, 0.0, 1.0), 212.0, 255.0)

    ev.to_mesh_clear()

    valid = mask_buf > 0
    bg_mean = np.mean(color_buf[valid], axis=0) if np.any(valid) else np.array([220.0, 220.0, 220.0], dtype=np.float32)
    cur_c = np.where(valid[:, :, None], color_buf, bg_mean[None, None, :])
    cur_m = valid.copy()
    for _ in range(12):
        acc = np.zeros_like(cur_c)
        cnt = np.zeros(cur_m.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sc = np.roll(np.roll(cur_c, dy, axis=0), dx, axis=1)
            sm = np.roll(np.roll(cur_m, dy, axis=0), dx, axis=1)
            acc += sc * sm[:, :, None]
            cnt += sm
        now = (~cur_m) & (cnt > 0)
        if not np.any(now):
            break
        cur_c[now] = acc[now] / cnt[now, None]
        cur_m[now] = True
    save_rgb_png(np.clip(cur_c, 0, 255).astype(np.uint8), color_path, "sRGB")

    rng = np.random.default_rng(13)
    coarse = rng.normal(0.0, 2.5, (tex_size // 4, tex_size // 4)).astype(np.float32)
    noise = _box_blur_1ch(np.repeat(np.repeat(coarse, 4, axis=0), 4, axis=1), passes=2)
    r_val = np.clip(rough_base * 255.0 + noise, max(10, rough_base * 255.0 - 16), min(250, rough_base * 255.0 + 16))
    orm = np.zeros((tex_size, tex_size, 3), dtype=np.uint8)
    orm[:, :, 0] = np.clip(ao_buf, 200, 255).astype(np.uint8)
    orm[:, :, 1] = r_val.astype(np.uint8)
    orm[:, :, 2] = int(round(max(0.0, min(1.0, metal_base)) * 255.0))
    save_rgb_png(orm, orm_path, "Non-Color")
    return color_path, orm_path


def generate_bead_eye_texture(out_path: Path, iris_hex: str = "#4A332B", size: int = 512) -> Path:
    """Minimalist satin espresso (or pastel heterochromia) designer-toy bead eye."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    rgb = hex_to_rgb255(iris_hex)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    dy = np.clip((yy - 0.30) / 0.70, 0.0, 1.0)
    dx = (xx - 0.5) * 2.0
    r = np.sqrt(dx * dx + (yy * 2.0 - 1.0) ** 2)
    base = np.zeros((size, size, 3), dtype=np.float32)
    base[:, :, 0] = rgb[0] + dy * 15.0 * np.clip(1.0 - r * 0.45, 0.0, 1.0)
    base[:, :, 1] = rgb[1] + dy * 10.0 * np.clip(1.0 - r * 0.45, 0.0, 1.0)
    base[:, :, 2] = rgb[2] + dy * 8.0 * np.clip(1.0 - r * 0.45, 0.0, 1.0)

    d1 = np.sqrt(((xx - 0.37) / 0.072) ** 2 + ((yy - 0.34) / 0.064) ** 2)
    m1 = np.clip((1.0 - d1) / 0.42, 0.0, 1.0) * 0.32
    glint = np.array([232.0, 224.0, 218.0], dtype=np.float32)[None, None, :]
    out = base * (1.0 - m1[:, :, None]) + glint * m1[:, :, None]
    save_rgb_png(np.clip(out, 0, 255).astype(np.uint8), out_path, "sRGB")
    return out_path


# ---------------------------------------------------------------------------
# 9-Finish PBR Material Factory
# ---------------------------------------------------------------------------

FINISH_PRESETS = {
    "matte_vinyl":      dict(rough=0.80, metal=0.0, spec=0.28, coat=0.0, sheen=0.10, trans=0.0, sss=0.04, ior=1.48),
    "satin_vinyl":      dict(rough=0.52, metal=0.0, spec=0.40, coat=0.18, sheen=0.06, trans=0.0, sss=0.05, ior=1.50),
    "velvet_cloud":     dict(rough=0.84, metal=0.0, spec=0.25, coat=0.0, sheen=0.38, trans=0.0, sss=0.08, ior=1.46),
    "pearl_opal":       dict(rough=0.30, metal=0.0, spec=0.55, coat=0.58, sheen=0.28, trans=0.06, sss=0.10, ior=1.54),
    "jade":             dict(rough=0.26, metal=0.0, spec=0.52, coat=0.42, sheen=0.0, trans=0.18, sss=0.18, ior=1.60),
    "amber":            dict(rough=0.18, metal=0.0, spec=0.55, coat=0.60, sheen=0.0, trans=0.48, sss=0.10, ior=1.54),
    "crystal":          dict(rough=0.14, metal=0.0, spec=0.62, coat=0.82, sheen=0.0, trans=0.58, sss=0.04, ior=1.56),
    "iridescent":       dict(rough=0.24, metal=0.0, spec=0.58, coat=0.72, sheen=0.32, trans=0.26, sss=0.08, ior=1.52),
    "copper_metallic":  dict(rough=0.28, metal=0.82, spec=0.60, coat=0.25, sheen=0.0, trans=0.0, sss=0.0, ior=1.50),
}


def make_textured_material(name: str, color_path: Path, orm_path: Path, finish: str = "matte_vinyl"):
    p = FINISH_PRESETS.get(finish, FINISH_PRESETS["matte_vinyl"])
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    tc = nt.nodes.new("ShaderNodeTexImage")
    ic = bpy.data.images.load(str(color_path), check_existing=False)
    ic.colorspace_settings.name = "sRGB"
    ic.pack()
    tc.image = ic
    nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])

    to = nt.nodes.new("ShaderNodeTexImage")
    io = bpy.data.images.load(str(orm_path), check_existing=False)
    io.colorspace_settings.name = "Non-Color"
    io.pack()
    to.image = io
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(to.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    bsdf.inputs["IOR"].default_value = p["ior"]
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = p["spec"]
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = p["coat"]
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.10
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = p["sheen"]
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.80
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = p["sss"]
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.015
    if "Transmission Weight" in bsdf.inputs and p["trans"] > 0.0:
        bsdf.inputs["Transmission Weight"].default_value = p["trans"]
    return mat


def make_solid_finish_material(name: str, color_hex: str, finish: str = "matte_vinyl", rough_override: float | None = None):
    p = FINISH_PRESETS.get(finish, FINISH_PRESETS["matte_vinyl"])
    mat = bpy.data.materials.new(name)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(color_hex)
    bsdf.inputs["Metallic"].default_value = p["metal"]
    bsdf.inputs["Roughness"].default_value = rough_override if rough_override is not None else p["rough"]
    bsdf.inputs["IOR"].default_value = p["ior"]
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = p["spec"]
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = p["coat"]
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.10
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = p["sheen"]
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.80
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = p["sss"]
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.015
    if "Transmission Weight" in bsdf.inputs and p["trans"] > 0.0:
        bsdf.inputs["Transmission Weight"].default_value = p["trans"]
    return mat


def make_eye_material(name: str, eye_path: Path):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tx = nt.nodes.new("ShaderNodeTexImage")
    im = bpy.data.images.load(str(eye_path), check_existing=False)
    im.colorspace_settings.name = "sRGB"
    im.pack()
    tx.image = im
    nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.20
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.36
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.09
    return mat


# ---------------------------------------------------------------------------
# Curve-based watertight anatomy (0 coplanar cap pairs!)
# ---------------------------------------------------------------------------

def create_swept_curve_mesh(
    name: str,
    spine: list[Vector],
    radii: list[float],
    mat,
    col,
    ring_segs: int = 16,
    cap_rings: int = 3,
    ellip_x: float = 1.0,
    ellip_y: float = 1.0,
    up_hint: Vector | None = None,
    closed_loop: bool = False,
):
    """Parallel-transport swept tube with hemispherical rounded caps (zero coplanar pairs)."""
    n = len(spine)
    bm = bmesh.new()
    rings = []

    hint = (up_hint or Vector((0.0, -1.0, 0.0))).normalized()
    # Compute smooth tangents
    tangents = []
    for i in range(n):
        if closed_loop:
            t = spine[(i + 1) % n] - spine[(i - 1) % n]
        elif i == 0:
            t = spine[1] - spine[0]
        elif i == n - 1:
            t = spine[-1] - spine[-2]
        else:
            t = spine[i + 1] - spine[i - 1]
        if t.length < 1e-7:
            t = Vector((0.0, 0.0, 1.0))
        tangents.append(t.normalized())

    # Initial frame
    side = tangents[0].cross(hint)
    if side.length < 1e-5:
        side = tangents[0].cross(Vector((1.0, 0.0, 0.0)))
    if side.length < 1e-5:
        side = Vector((0.0, 0.0, 1.0))
    side.normalize()
    up = side.cross(tangents[0]).normalized()

    def make_ring(center: Vector, s_vec: Vector, u_vec: Vector, r: float):
        rv = []
        for k in range(ring_segs):
            ang = (k / ring_segs) * math.tau
            p = center + s_vec * (math.cos(ang) * r * ellip_x) + u_vec * (math.sin(ang) * r * ellip_y)
            rv.append(bm.verts.new(p))
        return rv

    pole_start = None
    if not closed_loop and cap_rings > 0:
        t0, r0 = tangents[0], max(radii[0], 0.001)
        pole_start = bm.verts.new(spine[0] - t0 * r0)
        for k in range(cap_rings, 0, -1):
            phi = (k / (cap_rings + 1)) * (math.pi * 0.5)
            c = spine[0] - t0 * (r0 * math.sin(phi))
            rings.append(make_ring(c, side, up, r0 * math.cos(phi)))

    prev_t = tangents[0]
    for i in range(n):
        ti = tangents[i]
        if i > 0:
            q = prev_t.rotation_difference(ti)
            side = (q @ side).normalized()
            up = side.cross(ti).normalized()
            prev_t = ti
        rings.append(make_ring(spine[i], side, up, max(radii[i], 0.001)))

    pole_end = None
    if not closed_loop and cap_rings > 0:
        te, re = tangents[-1], max(radii[-1], 0.001)
        for k in range(1, cap_rings + 1):
            phi = (k / (cap_rings + 1)) * (math.pi * 0.5)
            c = spine[-1] + te * (re * math.sin(phi))
            rings.append(make_ring(c, side, up, re * math.cos(phi)))
        pole_end = bm.verts.new(spine[-1] + te * re)

    if closed_loop:
        nr = len(rings)
        for ri in range(nr):
            r1, r2 = rings[ri], rings[(ri + 1) % nr]
            for s in range(ring_segs):
                sn = (s + 1) % ring_segs
                bm.faces.new((r1[s], r1[sn], r2[sn], r2[s]))
    else:
        if pole_start is not None:
            first = rings[0]
            for s in range(ring_segs):
                sn = (s + 1) % ring_segs
                bm.faces.new((pole_start, first[sn], first[s]))
        for ri in range(len(rings) - 1):
            r1, r2 = rings[ri], rings[ri + 1]
            for s in range(ring_segs):
                sn = (s + 1) % ring_segs
                bm.faces.new((r1[s], r1[sn], r2[sn], r2[s]))
        if pole_end is not None:
            last = rings[-1]
            for s in range(ring_segs):
                sn = (s + 1) % ring_segs
                bm.faces.new((last[s], last[sn], pole_end))

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    assign_simple_planar_uv(ob)
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def sample_cubic_bezier(p0: Vector, p1: Vector, p2: Vector, p3: Vector, steps: int = 18) -> list[Vector]:
    out = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        out.append(p0 * (mt**3) + p1 * (3 * mt**2 * t) + p2 * (3 * mt * t**2) + p3 * (t**3))
    return out


# ---------------------------------------------------------------------------
# Volumetric appendages
# ---------------------------------------------------------------------------

def create_satin_bead_eye(name: str, bvh: BVHTree, x: float, z: float, radius: float, mat, col):
    loc, nrm = project_front(bvh, x, z)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=1.0)
    for v in bm.verts:
        v.co.x *= radius
        v.co.y *= radius * 0.48
        v.co.z *= radius * 1.06
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = Vector((0.0, -1.0, 0.0)).rotation_difference(nrm)
    ob.location = loc + nrm * (radius * 0.06)
    bpy.context.view_layer.update()

    uv = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            uv.data[li].uv = (0.5 + (v.x / (radius * 2.0)) * 0.90, 0.5 + (v.z / (radius * 2.12)) * 0.90)
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def create_flush_patch(name: str, bvh: BVHTree, x: float, z: float, rx: float, rz: float, mat, col, proud: float = 0.0034, heart: bool = False):
    bm = bmesh.new()
    rings, segs = 4, 24
    cp, cn = project_front(bvh, x, z)
    cv = bm.verts.new(cp + cn * proud)
    rverts = []
    for ri in range(1, rings + 1):
        t = ri / rings
        off = proud * (1.0 - t * t) - 0.0020 * (t ** 3)
        rv = []
        for si in range(segs):
            ang = (si / segs) * math.tau
            if heart:
                hx = (16.0 * (math.sin(ang) ** 3)) / 16.0
                hz = (13 * math.cos(ang) - 5 * math.cos(2 * ang) - 2 * math.cos(3 * ang) - math.cos(4 * ang)) / 16.0
                px, pz = x + hx * rx * t, z + (hz + 0.12) * rz * t
            else:
                px, pz = x + math.cos(ang) * rx * t, z + math.sin(ang) * rz * t
            sp, sn = project_front(bvh, px, pz)
            rv.append(bm.verts.new(sp + sn * off))
        rverts.append(rv)
    for si in range(segs):
        sn = (si + 1) % segs
        bm.faces.new((cv, rverts[0][sn], rverts[0][si]))
    for ri in range(rings - 1):
        for si in range(segs):
            sn = (si + 1) % segs
            bm.faces.new((rverts[ri][si], rverts[ri][sn], rverts[ri + 1][sn], rverts[ri + 1][si]))
    bc = bm.verts.new(cp - cn * 0.006)
    outer = rverts[-1]
    for si in range(segs):
        sn = (si + 1) % segs
        bm.faces.new((outer[si], outer[sn], bc))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    assign_simple_planar_uv(ob)
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def create_face_expression(bvh: BVHTree, prefix: str, expr: str, z_eye: float, eye_x: float, eye_r: float,
                           eye_mat, mouth_mat, cheek_mat, col, cheek_x: float, cheek_z: float,
                           cheek_rx: float, cheek_rz: float, mouth_z: float, mouth_w: float,
                           eye_mat_r=None, cheek_heart: bool = False):
    """Unified charming expression suite: open_smile, happy_arc, sleepy_u, happy_d, cheeky_brows, surprised_o, fangs."""
    parts = []
    # Eyes
    if expr in ("happy_arc", "sleepy_u"):
        sign = -1.0 if expr == "happy_arc" else 1.0
        for side, sx in (("l", -1.0), ("r", 1.0)):
            pts = []
            for i in range(13):
                t = -1.0 + 2.0 * (i / 12)
                sp, sn = project_front(bvh, sx * eye_x + t * (eye_r * 1.18), z_eye + sign * (eye_r * 0.72) * (t * t - 0.35))
                pts.append(sp + sn * 0.0032)
            parts.append(create_swept_curve_mesh(f"{prefix}_eye_{side}", pts, [eye_r * 0.25] * len(pts), mouth_mat, col, ring_segs=10, cap_rings=2))
    else:
        parts.append(create_satin_bead_eye(f"{prefix}_eye_l", bvh, -eye_x, z_eye, eye_r, eye_mat, col))
        parts.append(create_satin_bead_eye(f"{prefix}_eye_r", bvh,  eye_x, z_eye, eye_r, eye_mat_r or eye_mat, col))

    # Cheeky brows
    if expr == "cheeky_brows":
        for side, sx in (("l", -1.0), ("r", 1.0)):
            pts = []
            for i in range(9):
                t = i / 8
                px = sx * (eye_x + eye_r * 0.9 - t * eye_r * 1.9)
                pz = z_eye + eye_r * (1.28 - t * 0.62)
                sp, sn = project_front(bvh, px, pz)
                pts.append(sp + sn * 0.0038)
            parts.append(create_swept_curve_mesh(f"{prefix}_brow_{side}", pts, [0.0052] * len(pts), mouth_mat, col, ring_segs=10, cap_rings=2))

    # Mouth
    if expr == "surprised_o":
        sp, sn = project_front(bvh, 0.0, mouth_z)
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=12, radius=1.0)
        for v in bm.verts:
            v.co.x *= mouth_w * 0.34
            v.co.y *= 0.006
            v.co.z *= mouth_w * 0.40
        mesh = bpy.data.meshes.new(f"{prefix}_mouth")
        bm.to_mesh(mesh)
        bm.free()
        ob = bpy.data.objects.new(f"{prefix}_mouth", mesh)
        link_only(ob, col)
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = Vector((0.0, -1.0, 0.0)).rotation_difference(sn)
        ob.location = sp + sn * 0.0025
        assign_simple_planar_uv(ob)
        ob.data.materials.append(mouth_mat)
        set_smooth(ob)
        parts.append(ob)
    elif expr == "happy_d":
        # Wide cheerful open smile + soft rosy tongue patch
        pts = []
        for i in range(17):
            t = -1.0 + 2.0 * (i / 16)
            sp, sn = project_front(bvh, t * mouth_w * 1.05, mouth_z + (mouth_w * 0.68) * (t * t))
            pts.append(sp + sn * 0.0030)
        parts.append(create_swept_curve_mesh(f"{prefix}_mouth", pts, [0.0072] * len(pts), mouth_mat, col, ring_segs=12, cap_rings=2))
        parts.append(create_flush_patch(f"{prefix}_mouth_inner", bvh, 0.0, mouth_z + mouth_w * 0.14, mouth_w * 0.62, mouth_w * 0.32, cheek_mat, col, proud=0.0028))
    else:
        pts = []
        rads = []
        steps = 18
        for i in range(steps + 1):
            t = -1.0 + 2.0 * (i / steps)
            sp, sn = project_front(bvh, t * mouth_w, mouth_z + (mouth_w * 0.66) * (t * t))
            pts.append(sp + sn * 0.0028)
            rads.append(0.0070 * (1.0 - 0.14 * t * t))
        parts.append(create_swept_curve_mesh(f"{prefix}_mouth", pts, rads, mouth_mat, col, ring_segs=12, cap_rings=3))

    if expr == "fangs":
        fang_mat = make_solid_finish_material(f"{prefix}_fang_mat", "#FFF9F2", "satin_vinyl")
        for side, sx in (("l", -1.0), ("r", 1.0)):
            sp, sn = project_front(bvh, sx * mouth_w * 0.62, mouth_z + mouth_w * 0.24)
            f_pts = [sp + sn * 0.005, sp + sn * 0.005 + Vector((0, 0, -0.015))]
            parts.append(create_swept_curve_mesh(f"{prefix}_fang_{side}", f_pts, [0.0055, 0.0018], fang_mat, col, ring_segs=8, cap_rings=2))

    # Flush cheeks
    parts.append(create_flush_patch(f"{prefix}_cheek_l", bvh, -cheek_x, cheek_z, cheek_rx, cheek_rz, cheek_mat, col, heart=cheek_heart))
    parts.append(create_flush_patch(f"{prefix}_cheek_r", bvh,  cheek_x, cheek_z, cheek_rx, cheek_rz, cheek_mat, col, heart=cheek_heart))
    return parts


def create_grounded_foot(name: str, x: float, y: float, rx: float, ry: float, height: float, mat, col):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=1.0)
    for v in bm.verts:
        vz = v.co.z
        if vz < -0.55:
            vz = -0.55 - (vz + 0.55) * 0.20
        v.co.x *= rx * (1.0 + 0.07 * max(0.0, -v.co.z))
        v.co.y *= ry * (1.0 + 0.07 * max(0.0, -v.co.z))
        v.co.z = vz * (height * 0.62)
    zmin = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= zmin
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    ob.location = Vector((x, y, 0.0))
    assign_simple_planar_uv(ob)
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def create_faceted_crystal(name: str, spine: list[Vector], radii: list[float], mat, col, sides: int = 6):
    """Curved-spine softly faceted crystal prism (beveled edges, rounded tip, 0 coplanar caps)."""
    ob = create_swept_curve_mesh(name, spine, radii, mat, col, ring_segs=sides, cap_rings=2, ellip_x=1.0, ellip_y=0.78)
    bev = ob.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.0045
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(32)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=bev.name)
    set_smooth(ob)
    return ob


def create_sculpted_leaf_or_petal(name: str, loc: Vector, rot_deg: tuple[float, float, float],
                                  length: float, width: float, thickness: float, curl: float, mat, col):
    """Curved volumetric lofted petal/leaf/ear lobe with plump soft edges."""
    spine = []
    radii = []
    steps = 12
    for i in range(steps + 1):
        t = i / steps
        spine.append(Vector((0.0, curl * (t * t), t * length)))
        env = math.sin(max(0.06, min(0.98, t)) * math.pi)
        radii.append(max(0.004, width * 0.5 * (env ** 0.72)))
    ob = create_swept_curve_mesh(name, spine, radii, mat, col, ring_segs=14, cap_rings=2,
                                 ellip_x=1.0, ellip_y=max(0.22, thickness / max(width, 1e-4)),
                                 up_hint=Vector((0.0, -1.0, 0.0)))
    ob.location = loc
    ob.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return ob


def create_radial_fan_tail(name: str, loc: Vector, rot_deg: tuple[float, float, float],
                           radius: float, lobes: int, thickness: float, mat, col):
    """Plump radial-ribbed seashell / coral / frill fan tail."""
    bm = bmesh.new()
    for i in range(lobes):
        frac = -1.0 + 2.0 * (i / max(lobes - 1, 1))
        ang = frac * math.radians(52.0)
        l_len = radius * (1.0 - 0.16 * abs(frac))
        l_w = radius * (0.42 / max(lobes / 4.0, 0.8))
        b_tmp = bmesh.new()
        bmesh.ops.create_uvsphere(b_tmp, u_segments=14, v_segments=10, radius=1.0)
        m = Matrix.Rotation(ang, 4, "X") @ Matrix.Translation((0.0, l_len * 0.52, 0.0)) @ Matrix.Diagonal((thickness * 0.5, l_len * 0.55, l_w * 0.5, 1.0))
        bmesh.ops.transform(b_tmp, matrix=m, verts=b_tmp.verts)
        # Copy into main bm
        vmap = [bm.verts.new(v.co) for v in b_tmp.verts]
        for f in b_tmp.faces:
            bm.faces.new([vmap[v.index] for v in f.verts])
        b_tmp.free()

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    ob.location = loc
    ob.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    assign_simple_planar_uv(ob)
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def create_scalloped_wing(name: str, loc: Vector, side: float, span: float, height: float,
                          thickness: float, scallops: int, mat, col, tilt_deg: float = -14.0):
    """Plump 3D cushioned scalloped wing (never a flat vertical slab!)."""
    bm = bmesh.new()
    # Sculpt plump rounded cushion lobes fanning outward
    for i in range(scallops):
        frac = i / max(scallops - 1, 1)
        ang = math.radians(18.0 - frac * 54.0)
        l_len = span * (0.98 - 0.14 * frac)
        l_r = height * (0.30 - 0.03 * frac)
        b_tmp = bmesh.new()
        bmesh.ops.create_uvsphere(b_tmp, u_segments=16, v_segments=10, radius=1.0)
        rot_y = -side * ang
        tx = side * math.cos(ang) * l_len * 0.52
        tz = math.sin(ang) * l_len * 0.52 + height * 0.08
        m = Matrix.Translation((tx, 0.0, tz)) @ Matrix.Rotation(rot_y, 4, "Y") @ Matrix.Diagonal((l_len * 0.55, thickness * 0.5, l_r, 1.0))
        bmesh.ops.transform(b_tmp, matrix=m, verts=b_tmp.verts)
        vmap = [bm.verts.new(v.co) for v in b_tmp.verts]
        for f in b_tmp.faces:
            bm.faces.new([vmap[v.index] for v in f.verts])
        b_tmp.free()

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    ob.location = loc
    ob.rotation_euler = (0.0, 0.0, math.radians(side * tilt_deg))
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    assign_simple_planar_uv(ob)
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def create_plump_flower_or_star(name: str, loc: Vector, rot_deg: tuple[float, float, float],
                                lobes: int, outer_r: float, thickness: float, mat, col, center_mat=None):
    """Volumetric pillowy flower / clover / marshmallow star."""
    bm = bmesh.new()
    for i in range(lobes):
        ang = (i / lobes) * math.tau
        b_tmp = bmesh.new()
        bmesh.ops.create_uvsphere(b_tmp, u_segments=14, v_segments=10, radius=1.0)
        tx = math.cos(ang) * outer_r * 0.54
        tz = math.sin(ang) * outer_r * 0.54
        m = Matrix.Translation((tx, 0.0, tz)) @ Matrix.Rotation(-ang, 4, "Y") @ Matrix.Diagonal((outer_r * 0.48, thickness * 0.52, outer_r * 0.36, 1.0))
        bmesh.ops.transform(b_tmp, matrix=m, verts=b_tmp.verts)
        vmap = [bm.verts.new(v.co) for v in b_tmp.verts]
        for f in b_tmp.faces:
            bm.faces.new([vmap[v.index] for v in f.verts])
        b_tmp.free()

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    ob.location = loc
    ob.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    assign_simple_planar_uv(ob)
    ob.data.materials.append(mat)
    set_smooth(ob)
    if center_mat is not None:
        cbm = bmesh.new()
        bmesh.ops.create_uvsphere(cbm, u_segments=14, v_segments=10, radius=1.0)
        for v in cbm.verts:
            v.co.x *= outer_r * 0.28
            v.co.y *= thickness * 0.62
            v.co.z *= outer_r * 0.28
        cm = bpy.data.meshes.new(f"{name}_center")
        cbm.to_mesh(cm)
        cbm.free()
        cob = bpy.data.objects.new(f"{name}_center", cm)
        link_only(cob, col)
        cob.location = loc
        cob.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        assign_simple_planar_uv(cob)
        cob.data.materials.append(center_mat)
        set_smooth(cob)
    return ob


def add_sockets(body_ob, col, custom: dict[str, Vector] | None = None):
    deps = bpy.context.evaluated_depsgraph_get()
    ev = body_ob.evaluated_get(deps)
    pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
    zmax = max(p.z for p in pts)
    ymax = max(p.y for p in pts)
    ymin = min(p.y for p in pts)
    xmax = max(p.x for p in pts)
    ev.to_mesh_clear()

    sockets = custom or {
        "socket_head_top": Vector((0.0, 0.0, zmax - 0.015)),
        "socket_crown_side": Vector((xmax * 0.45, -0.01, zmax * 0.72)),
        "socket_crown_side_l": Vector((-xmax * 0.45, -0.01, zmax * 0.72)),
        "socket_crown_side_r": Vector((xmax * 0.45, -0.01, zmax * 0.72)),
        "socket_face_center": Vector((0.0, ymin + 0.015, zmax * 0.50)),
        "socket_tail_root": Vector((0.0, ymax - 0.02, zmax * 0.34)),
    }
    for sname, pos in sockets.items():
        empty = bpy.data.objects.new(sname, None)
        empty.empty_display_type = "ARROWS"
        empty.empty_display_size = 0.04
        empty.location = pos
        link_only(empty, col)


# ---------------------------------------------------------------------------
# Denoised warm-cream studio renderer + export
# ---------------------------------------------------------------------------

def setup_studio_render(res_x: int = 640, res_y: int = 640, samples: int = 28, mode: str = "studio"):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0

    world = bpy.data.worlds.new("RecStudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")

    # Warm cream studio floor matching reference catalogs
    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0.0, 0.0, 0.0))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    fmat = bpy.data.materials.new("StudioFloorMat")
    fb = next(n for n in fmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    fb.inputs["Roughness"].default_value = 0.94
    floor.data.materials.append(fmat)

    def add_area(name, loc, target, power, size, color=(1.0, 1.0, 1.0)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = power
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector(target) - lo.location).to_track_quat("-Z", "Y").to_euler()
        return lo

    if mode == "clay":
        bg.inputs["Color"].default_value = (0.74, 0.74, 0.76, 1.0)
        bg.inputs["Strength"].default_value = 0.65
        fb.inputs["Base Color"].default_value = (0.60, 0.60, 0.62, 1.0)
        add_area("Key", (-1.8, -1.7, 1.9), (0.0, 0.0, 0.30), 76.0, 1.35, (1.0, 0.99, 0.97))
        add_area("Fill", (2.0, -1.2, 1.1), (0.0, 0.0, 0.25), 24.0, 1.8, (0.93, 0.96, 1.0))
        add_area("Rim", (0.2, 2.2, 1.5), (0.0, 0.0, 0.30), 58.0, 1.5, (1.0, 1.0, 1.0))
        cmat = bpy.data.materials.new("NeutralClay")
        cb = next(n for n in cmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        cb.inputs["Base Color"].default_value = (0.48, 0.49, 0.51, 1.0)
        cb.inputs["Roughness"].default_value = 0.72
        for ob in bpy.data.objects:
            if ob.type == "MESH" and ob.name != "StudioFloor":
                ob.data.materials.clear()
                ob.data.materials.append(cmat)
    else:
        bg.inputs["Color"].default_value = (0.985, 0.955, 0.918, 1.0)
        bg.inputs["Strength"].default_value = 0.95
        fb.inputs["Base Color"].default_value = (0.965, 0.930, 0.885, 1.0)
        add_area("Key", (-1.7, -2.0, 2.0), (0.0, 0.0, 0.30), 68.0, 1.9, (1.0, 0.985, 0.96))
        add_area("Fill", (2.0, -1.6, 1.3), (0.0, 0.0, 0.25), 38.0, 2.2, (0.95, 0.97, 1.0))
        add_area("Rim", (0.0, 2.2, 1.5), (0.0, 0.0, 0.32), 40.0, 1.8, (1.0, 0.99, 0.98))

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 85.0
    cam = bpy.data.objects.new("Cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam, floor


def aim_camera(cam, yaw_deg: float, elev_deg: float, dist: float, target: Vector):
    yaw = math.radians(yaw_deg)
    elev = math.radians(elev_deg)
    cam.location = Vector((
        target.x + math.sin(yaw) * math.cos(elev) * dist,
        target.y - math.cos(yaw) * math.cos(elev) * dist,
        target.z + math.sin(elev) * dist,
    ))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()


def measure_scene_meshes() -> tuple[dict[str, int], dict[str, float]]:
    deps = bpy.context.evaluated_depsgraph_get()
    pts = []
    tris = {}
    for ob in bpy.data.objects:
        if ob.type != "MESH" or ob.name == "StudioFloor":
            continue
        ev = ob.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        tris[ob.name] = len(me.loop_triangles)
        for v in me.vertices:
            pts.append(ev.matrix_world @ v.co)
        ev.to_mesh_clear()
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    dims = {
        "width_x_cm": round((max(xs) - min(xs)) * 100.0, 2),
        "depth_y_cm": round((max(ys) - min(ys)) * 100.0, 2),
        "height_z_cm": round((max(zs) - min(zs)) * 100.0, 2),
        "min_z_m": round(min(zs), 5),
        "center_x": round(0.5 * (min(xs) + max(xs)), 4),
        "center_y": round(0.5 * (min(ys) + max(ys)), 4),
        "center_z": round(0.5 * (min(zs) + max(zs)), 4),
        "max_dim": round(max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)), 4),
    }
    return tris, dims


def save_export_and_render_variant(
    out_dir: Path,
    vid: str,
    yaw_deg: float = -24.0,
    elev_deg: float = 9.0,
    dist_mult: float = 3.25,
    render_multiview: bool = False,
) -> dict:
    """Save .blend, export .glb, render warm-cream 3/4 (+ optional front/side/rear/clay)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    prev_dir = out_dir / "previews"
    prev_dir.mkdir(parents=True, exist_ok=True)

    tris, dims = measure_scene_meshes()
    blend_path = out_dir / f"{vid}-source.blend"
    glb_path = out_dir / f"{vid}-source.glb"

    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_extras=True,
    )

    # Render in-place without saving StudioFloor into the source .blend/.glb
    cam, _floor = setup_studio_render(res_x=560, res_y=560, samples=26, mode="studio")
    target = Vector((dims["center_x"], dims["center_y"], dims["center_z"]))
    dist = max(1.65, dims["max_dim"] * dist_mult)
    aim_camera(cam, yaw_deg, elev_deg, dist, target)
    bpy.context.scene.render.filepath = str(prev_dir / f"{vid}-34.png")
    bpy.ops.render.render(write_still=True)

    if render_multiview:
        bpy.context.scene.render.resolution_x = 460
        bpy.context.scene.render.resolution_y = 460
        bpy.context.scene.cycles.samples = 20
        for tag, yw, el in (("front", 0.0, 6.0), ("side", 90.0, 5.0), ("rear", 180.0, 7.0)):
            aim_camera(cam, yw, el, dist, target)
            bpy.context.scene.render.filepath = str(prev_dir / f"{vid}-{tag}.png")
            bpy.ops.render.render(write_still=True)

    meta = {
        "id": vid,
        "blend": str(blend_path),
        "glb": str(glb_path),
        "preview_34": str(prev_dir / f"{vid}-34.png"),
        "tris": tris,
        "total_tris": sum(tris.values()),
        "dimensions": dims,
    }
    (out_dir / "build-meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta
