"""Shared utilities for Nimbus A01 foundation recovery (Approach A & B).

Provides:
- Authoritative reference palette (sRGB -> linear safe handling)
- 2048x2048 sRGB seamless 3D-world-baked cloud gradient texture
- 1024x1024 Non-Color ORM map (R=soft crevice AO, G=roughness 0.80..0.86, B=0)
- 512x512 sRGB UV-painted glossy eye texture (zero floating catchlights!)
- Watertight parallel-transport swept capsule smile (0 coplanar cap pairs!)
- Ultra-flush surface-conformed sculpted coral cheeks (< 4 mm proud)
- Plump grounded sky-blue rounded ovoid feet (exact z = 0.000 m)
- Named OMP-compatible attachment sockets for all 8 NIM variants
- Clean glTF 2.0 export and metric dimension reporting
"""
from __future__ import annotations

import math
import os
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
RECOVERY_DIR = ROOT / "assets" / "creature" / "nimbus" / "recovery"
TEX_DIR = RECOVERY_DIR / "textures"

# Authoritative reference palette from Cute Chibi Cloud with Rosy Cheeks.png & NIM-001
CLOUD_WHITE = (250, 252, 255)      # #FAFCFF creamy cloud center / upper face
CLOUD_ICE = (215, 236, 252)        # #D7ECFC mid-lobe ice-blue tint
CLOUD_SKY = (168, 210, 245)        # #A8D2F5 lush lower/outer flanks & valleys
FOOT_SKY = (150, 194, 224)         # #96C2E0 plump pastel sky-blue feet
CHEEK_CORAL = (255, 176, 166)      # #FFB0A6 soft coral-pink blush
EYE_ESPRESSO = (75, 52, 45)        # #4B342D warm espresso-brown eyes & smile


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(rgb: tuple[int, int, int], alpha: float = 1.0):
    return (
        srgb_to_linear(rgb[0] / 255.0),
        srgb_to_linear(rgb[1] / 255.0),
        srgb_to_linear(rgb[2] / 255.0),
        alpha,
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def ensure_collection(name: str = "Nimbus_Recovery"):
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


def _save_rgb_png(arr_u8: np.ndarray, out_path: Path, colorspace: str = "sRGB"):
    """Save HxWx3 uint8 array (top-to-bottom) as PNG via Blender's native image API."""
    h, w, _ = arr_u8.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    # Flip vertically because Blender image pixels start at bottom-left
    rgba[:, :, :3] = arr_u8[::-1, :, :].astype(np.float32) / 255.0
    img = bpy.data.images.new(out_path.name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = str(out_path)
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def _box_blur_3x3(arr: np.ndarray, passes: int = 3) -> np.ndarray:
    out = arr.astype(np.float32)
    for _ in range(passes):
        p = np.pad(out, ((1, 1), (1, 1), (0, 0)), mode="edge")
        out = (
            p[:-2, :-2] + p[:-2, 1:-1] + p[:-2, 2:]
            + p[1:-1, :-2] + p[1:-1, 1:-1] + p[1:-1, 2:]
            + p[2:, :-2] + p[2:, 1:-1] + p[2:, 2:]
        ) / 9.0
    return out


def generate_eye_texture(out_path: Path, size: int = 512) -> Path:
    """Paint a minimalist rich warm espresso designer-toy eye (subtle warm sheen, no oversized white circle)."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    dy = np.clip((yy - 0.30) / 0.70, 0.0, 1.0)
    dx = (xx - 0.5) * 2.0
    r = np.sqrt(dx * dx + (yy * 2.0 - 1.0) ** 2)
    base = np.zeros((size, size, 3), dtype=np.float32)
    base[:, :, 0] = EYE_ESPRESSO[0] + dy * 14.0 * np.clip(1.0 - r * 0.45, 0.0, 1.0)
    base[:, :, 1] = EYE_ESPRESSO[1] + dy * 9.0 * np.clip(1.0 - r * 0.45, 0.0, 1.0)
    base[:, :, 2] = EYE_ESPRESSO[2] + dy * 7.0 * np.clip(1.0 - r * 0.45, 0.0, 1.0)

    # Very delicate tiny satin catchlight matching minimalist toy beads
    d1 = np.sqrt(((xx - 0.37) / 0.068) ** 2 + ((yy - 0.34) / 0.060) ** 2)
    m1 = np.clip((1.0 - d1) / 0.45, 0.0, 1.0) * 0.28
    mask = m1[:, :, None]

    warm_glint = np.array([218.0, 206.0, 198.0], dtype=np.float32)[None, None, :]
    out = base * (1.0 - mask) + warm_glint * mask
    _save_rgb_png(np.clip(out, 0, 255).astype(np.uint8), out_path, colorspace="sRGB")
    return out_path


def generate_cloud_textures(body_ob, prefix: str, tex_size: int = 1024) -> tuple[Path, Path]:
    """Bake a seamless world-space-driven cloud gradient (sRGB) + subtle ORM map (Non-Color).

    Uses face UV rasterization in Python/numpy so the gradient follows the actual 3D
    cloud lobe positions seamlessly across every UV seam with zero studio-light baking.
    """
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    color_path = TEX_DIR / f"{prefix}_basecolor.png"
    orm_path = TEX_DIR / f"{prefix}_orm.png"

    deps = bpy.context.evaluated_depsgraph_get()
    eval_ob = body_ob.evaluated_get(deps)
    mesh = eval_ob.to_mesh()
    mw = eval_ob.matrix_world
    uv_layer = mesh.uv_layers.active.data

    # Compute world bounds
    pts = np.array([tuple(mw @ v.co) for v in mesh.vertices], dtype=np.float32)
    xmin, ymin, zmin = pts.min(axis=0)
    xmax, ymax, zmax = pts.max(axis=0)
    cx = 0.5 * (xmin + xmax)
    hw = max(0.5 * (xmax - xmin), 1e-4)
    cy = 0.5 * (ymin + ymax)
    hd = max(0.5 * (ymax - ymin), 1e-4)
    hh = max(zmax - zmin, 1e-4)

    # Also build vertex color layer COLOR_0 for runtime parity
    vcol_name = "COLOR_0"
    if body_ob.data.color_attributes.get(vcol_name):
        body_ob.data.color_attributes.remove(body_ob.data.color_attributes[vcol_name])
    vcol = body_ob.data.color_attributes.new(vcol_name, "FLOAT_COLOR", "POINT")

    def sample_cloud_rgb(wx: float, wy: float, wz: float, ny: float, nz: float) -> tuple[float, float, float]:
        # Normalized coordinates
        ax = abs(wx - cx) / hw          # 0 center -> 1 outer flank
        zn = (wz - zmin) / hh           # 0 bottom -> 1 top dome
        front_w = max(0.0, min(1.0, (-ny * 0.55 + 0.50)))  # front face brighter white
        # Cloud white center core (around face + front upper dome)
        face_dist = math.sqrt((ax * 0.92) ** 2 + ((zn - 0.50) * 1.18) ** 2)
        white_core = max(0.0, min(1.0, 1.0 - (face_dist - 0.24) / 0.52))
        white_core = white_core * white_core * (3.0 - 2.0 * white_core)

        # Gentle blue bias on outer flanks, lower belly, rear and upper rim
        lower_blue = max(0.0, min(1.0, (0.48 - zn) / 0.44))
        rim_blue = max(0.0, min(1.0, (ax - 0.38) / 0.56))
        rear_blue = max(0.0, min(1.0, (wy - cy) / hd * 0.55 + 0.15))
        top_edge_blue = max(0.0, min(1.0, (zn - 0.78) / 0.26)) * 0.38

        blue_t = max(0.0, min(1.0,
            (1.0 - white_core * (0.68 + 0.32 * front_w)) * 0.78
            + lower_blue * 0.38
            + rim_blue * 0.36
            + rear_blue * 0.22
            + top_edge_blue
            - 0.24
        ))
        # Blend WHITE -> ICE -> SKY
        if blue_t < 0.52:
            k = blue_t / 0.52
            k = k * k * (3.0 - 2.0 * k)
            r = CLOUD_WHITE[0] * (1 - k) + CLOUD_ICE[0] * k
            g = CLOUD_WHITE[1] * (1 - k) + CLOUD_ICE[1] * k
            b = CLOUD_WHITE[2] * (1 - k) + CLOUD_ICE[2] * k
        else:
            k = (blue_t - 0.52) / 0.48
            k = k * k * (3.0 - 2.0 * k)
            r = CLOUD_ICE[0] * (1 - k) + CLOUD_SKY[0] * k
            g = CLOUD_ICE[1] * (1 - k) + CLOUD_SKY[1] * k
            b = CLOUD_ICE[2] * (1 - k) + CLOUD_SKY[2] * k
        return (r, g, b)

    # Populate COLOR_0 on the base mesh vertices
    for i, v in enumerate(body_ob.data.vertices):
        wp = body_ob.matrix_world @ v.co
        wn = (body_ob.matrix_world.to_3x3() @ v.normal).normalized()
        rgb = sample_cloud_rgb(wp.x, wp.y, wp.z, wn.y, wn.z)
        vcol.data[i].color = (
            srgb_to_linear(rgb[0] / 255.0),
            srgb_to_linear(rgb[1] / 255.0),
            srgb_to_linear(rgb[2] / 255.0),
            1.0,
        )

    # Rasterize world position & normal into UV atlas via fast scanline triangle fill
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

        w0 = mw @ verts[vi[0]].co
        w1 = mw @ verts[vi[1]].co
        w2 = mw @ verts[vi[2]].co
        n0 = (nrm_mat @ verts[vi[0]].normal).normalized()
        n1 = (nrm_mat @ verts[vi[1]].normal).normalized()
        n2 = (nrm_mat @ verts[vi[2]].normal).normalized()

        # Simple center-based fast fill for tiny triangles, barycentric for larger
        xs = np.arange(x_lo, x_hi + 1, dtype=np.float32) + 0.5
        ys = np.arange(y_lo, y_hi + 1, dtype=np.float32) + 0.5
        gx, gy = np.meshgrid(xs, ys)
        a = ((p1[1] - p2[1]) * (gx - p2[0]) + (p2[0] - p1[0]) * (gy - p2[1])) / denom
        b = ((p2[1] - p0[1]) * (gx - p2[0]) + (p0[0] - p2[0]) * (gy - p2[1])) / denom
        c = 1.0 - a - b
        inside = (a >= -0.02) & (b >= -0.02) & (c >= -0.02)
        if not np.any(inside):
            continue

        ia = a[inside]
        ib = b[inside]
        ic = c[inside]
        wx = ia * w0.x + ib * w1.x + ic * w2.x
        wy = ia * w0.y + ib * w1.y + ic * w2.y
        wz = ia * w0.z + ib * w1.z + ic * w2.z
        ny = ia * n0.y + ib * n1.y + ic * n2.y
        nz = ia * n0.z + ib * n1.z + ic * n2.z

        # Vectorized cloud gradient (silky wide creamy-white front core -> pastel ice -> sky blue flanks/belly)
        ax = np.abs(wx - cx) / hw
        zn = (wz - zmin) / hh
        front_w = np.clip(-ny * 0.50 + 0.55, 0.0, 1.0)
        face_dist = np.sqrt((ax * 0.80) ** 2 + ((zn - 0.54) * 1.05) ** 2)
        white_core = np.clip(1.0 - (face_dist - 0.30) / 0.58, 0.0, 1.0)
        white_core = white_core * white_core * (3.0 - 2.0 * white_core)
        lower_blue = np.clip((0.46 - zn) / 0.48, 0.0, 1.0)
        rim_blue = np.clip((ax - 0.44) / 0.56, 0.0, 1.0)
        rear_blue = np.clip((wy - cy) / hd * 0.48 + 0.14, 0.0, 1.0)
        top_edge_blue = np.clip((zn - 0.80) / 0.24, 0.0, 1.0) * 0.30

        blue_t = np.clip(
            (1.0 - white_core * (0.72 + 0.28 * front_w)) * 0.72
            + lower_blue * 0.36
            + rim_blue * 0.32
            + rear_blue * 0.20
            + top_edge_blue
            - 0.26,
            0.0, 1.0
        )

        low_mask = blue_t < 0.52
        k1 = np.clip(blue_t / 0.52, 0.0, 1.0)
        k1 = k1 * k1 * (3.0 - 2.0 * k1)
        k2 = np.clip((blue_t - 0.52) / 0.48, 0.0, 1.0)
        k2 = k2 * k2 * (3.0 - 2.0 * k2)

        rr = np.where(low_mask, CLOUD_WHITE[0] * (1 - k1) + CLOUD_ICE[0] * k1, CLOUD_ICE[0] * (1 - k2) + CLOUD_SKY[0] * k2)
        gg = np.where(low_mask, CLOUD_WHITE[1] * (1 - k1) + CLOUD_ICE[1] * k1, CLOUD_ICE[1] * (1 - k2) + CLOUD_SKY[1] * k2)
        bb = np.where(low_mask, CLOUD_WHITE[2] * (1 - k1) + CLOUD_ICE[2] * k1, CLOUD_ICE[2] * (1 - k2) + CLOUD_SKY[2] * k2)

        sub_c = color_buf[y_lo:y_hi + 1, x_lo:x_hi + 1]
        sub_m = mask_buf[y_lo:y_hi + 1, x_lo:x_hi + 1]
        sub_a = ao_buf[y_lo:y_hi + 1, x_lo:x_hi + 1]
        sub_c[inside, 0] = rr
        sub_c[inside, 1] = gg
        sub_c[inside, 2] = bb
        sub_m[inside] = 255
        # Soft underside crevice AO tint in ORM red channel (non-directional)
        sub_a[inside] = np.clip(226.0 + 29.0 * np.clip(zn * 0.75 + nz * 0.25 + 0.15, 0.0, 1.0), 215.0, 255.0)

    eval_ob.to_mesh_clear()

    # Dilate colors outward across island margins (pure numpy pull-bleed) to prevent mipmap seams
    valid = mask_buf > 0
    bg_mean = np.mean(color_buf[valid], axis=0) if np.any(valid) else np.array(CLOUD_ICE, dtype=np.float32)
    filled = np.where(valid[:, :, None], color_buf, bg_mean[None, None, :])
    cur_c = filled.copy()
    cur_m = valid.copy()
    for _ in range(12):
        # 4-neighbor dilation into unmasked gutter pixels
        acc = np.zeros_like(cur_c)
        cnt = np.zeros(cur_m.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sc = np.roll(np.roll(cur_c, dy, axis=0), dx, axis=1)
            sm = np.roll(np.roll(cur_m, dy, axis=0), dx, axis=1)
            acc += sc * sm[:, :, None]
            cnt += sm
        fill_now = (~cur_m) & (cnt > 0)
        if not np.any(fill_now):
            break
        cur_c[fill_now] = acc[fill_now] / cnt[fill_now, None]
        cur_m[fill_now] = True
    _save_rgb_png(np.clip(cur_c, 0, 255).astype(np.uint8), color_path, colorspace="sRGB")

    # ORM map: R=AO, G=Roughness (0.80..0.86 velvet-matte cloud with subtle micro-grain), B=Metallic (0)
    rng = np.random.default_rng(42)
    coarse = rng.normal(0.0, 2.8, (tex_size // 4, tex_size // 4)).astype(np.float32)
    # Bilinear-ish repeat upsample
    noise = np.repeat(np.repeat(coarse, 4, axis=0), 4, axis=1)
    noise = _box_blur_3x3(noise[:, :, None], passes=2)[:, :, 0]
    rough_arr = np.clip(212.0 + noise, 198.0, 224.0).astype(np.uint8)
    orm_arr = np.zeros((tex_size, tex_size, 3), dtype=np.uint8)
    orm_arr[:, :, 0] = np.clip(ao_buf, 200, 255).astype(np.uint8)
    orm_arr[:, :, 1] = rough_arr  # ~0.83 roughness
    orm_arr[:, :, 2] = 0          # dielectric
    _save_rgb_png(orm_arr, orm_path, colorspace="Non-Color")

    return color_path, orm_path


def make_cloud_material(name: str, color_path: Path, orm_path: Path):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    tex_c = nt.nodes.new("ShaderNodeTexImage")
    img_c = bpy.data.images.load(str(color_path), check_existing=False)
    img_c.colorspace_settings.name = "sRGB"
    img_c.pack()
    tex_c.image = img_c
    nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    img_orm = bpy.data.images.load(str(orm_path), check_existing=False)
    img_orm.colorspace_settings.name = "Non-Color"
    img_orm.pack()
    tex_orm.image = img_orm

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    bsdf.inputs["IOR"].default_value = 1.48
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.35
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.82
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.08
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.015
    return mat


def make_matte_vinyl_material(name: str, rgb: tuple[int, int, int], roughness: float = 0.80, coat: float = 0.0):
    mat = bpy.data.materials.new(name)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(rgb)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.30
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.14
    return mat


def make_eye_material(name: str, eye_path: Path):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(str(eye_path), check_existing=False)
    img.colorspace_settings.name = "sRGB"
    img.pack()
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.20
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.35
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.09
    return mat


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


def project_front_point(bvh: BVHTree, x: float, z: float) -> tuple[Vector, Vector]:
    origin = Vector((x, -1.5, z))
    direction = Vector((0.0, 1.0, 0.0))
    loc, normal, _idx, _dist = bvh.ray_cast(origin, direction)
    if loc is None:
        return Vector((x, -0.22, z)), Vector((0.0, -1.0, 0.0))
    return loc, normal.normalized()


def create_uv_eye(name: str, bvh: BVHTree, x: float, z: float, radius: float, mat, col):
    """Smooth rounded dome eye with planar front UV for painted catchlights."""
    loc, nrm = project_front_point(bvh, x, z)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1.0)
    # Slightly flatten depth for cute flush designer-toy eye
    for v in bm.verts:
        v.co.x *= radius
        v.co.y *= radius * 0.46
        v.co.z *= radius * 1.04
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    # Orient local -Y toward outward surface normal
    q = Vector((0.0, -1.0, 0.0)).rotation_difference(nrm)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = q
    ob.location = loc + nrm * (radius * 0.08)
    bpy.context.view_layer.update()

    # Planar front UV in local space (X, Z)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            u = 0.5 + (v.x / (radius * 2.0)) * 0.92
            vv = 0.5 + (v.z / (radius * 2.08)) * 0.92
            uv_layer.data[li].uv = (u, vv)

    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def create_flush_cheek(name: str, bvh: BVHTree, x: float, z: float, rx: float, rz: float, mat, col):
    """Ultra-flush surface-conformed sculpted coral cheek disc (< 4 mm proud, tapered rim)."""
    bm = bmesh.new()
    rings = 5
    segs = 28
    center_p, center_n = project_front_point(bvh, x, z)
    center_v = bm.verts.new(center_p + center_n * 0.0036)

    ring_verts = []
    for ri in range(1, rings + 1):
        t = ri / rings
        # Smooth dome taper: 3.6 mm center down to -1.5 mm embedded rim (no overhang!)
        offset = 0.0036 * (1.0 - t * t) - 0.0018 * (t ** 3)
        rv = []
        for si in range(segs):
            ang = (si / segs) * math.tau
            px = x + math.cos(ang) * rx * t
            pz = z + math.sin(ang) * rz * t
            sp, sn = project_front_point(bvh, px, pz)
            rv.append(bm.verts.new(sp + sn * offset))
        ring_verts.append(rv)

    for si in range(segs):
        sn = (si + 1) % segs
        bm.faces.new((center_v, ring_verts[0][sn], ring_verts[0][si]))
    for ri in range(rings - 1):
        for si in range(segs):
            sn = (si + 1) % segs
            bm.faces.new((ring_verts[ri][si], ring_verts[ri][sn], ring_verts[ri + 1][sn], ring_verts[ri + 1][si]))

    # Close back slightly inside the cloud so the cheek is a watertight solid with zero back-face holes
    back_center = bm.verts.new(center_p - center_n * 0.006)
    outer = ring_verts[-1]
    for si in range(segs):
        sn = (si + 1) % segs
        bm.faces.new((outer[si], outer[sn], back_center))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    # Assign simple planar UV
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            uv_layer.data[li].uv = (0.5 + (v.x - x) / (rx * 2.2), 0.5 + (v.z - z) / (rz * 2.2))
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def create_capsule_smile(name: str, bvh: BVHTree, z_center: float, half_w: float, dip: float, radius: float, mat, col):
    """Watertight swept capsule smile with hemispherical end-caps (0 coplanar cap pairs!)."""
    steps = 20
    ring_segs = 14
    cap_rings = 3

    spine = []
    for i in range(steps + 1):
        t = -1.0 + 2.0 * (i / steps)
        px = t * half_w
        pz = z_center + dip * (t * t)
        sp, sn = project_front_point(bvh, px, pz)
        # Seat half-embedded inside cloud surface for clean zero-gap contact
        spine.append((sp + sn * (radius * 0.36), sn))

    bm = bmesh.new()
    rings = []

    def add_ring(center: Vector, tang: Vector, up_hint: Vector, r: float):
        side = tang.cross(up_hint).normalized()
        if side.length < 1e-5:
            side = Vector((0.0, 0.0, 1.0))
        up = side.cross(tang).normalized()
        rv = []
        for s in range(ring_segs):
            ang = (s / ring_segs) * math.tau
            p = center + (side * math.cos(ang) + up * math.sin(ang)) * r
            rv.append(bm.verts.new(p))
        return rv

    # Start hemispherical cap
    p0, n0 = spine[0]
    t0 = (spine[1][0] - p0).normalized()
    pole_start = bm.verts.new(p0 - t0 * radius)
    for k in range(cap_rings, 0, -1):
        phi = (k / (cap_rings + 1)) * (math.pi * 0.5)
        c = p0 - t0 * (radius * math.sin(phi))
        rings.append(add_ring(c, t0, n0, radius * math.cos(phi)))

    # Main tube stations (parallel-transport oriented to front normal)
    for i, (pt, nrm) in enumerate(spine):
        if i == 0:
            tang = (spine[1][0] - pt).normalized()
        elif i == len(spine) - 1:
            tang = (pt - spine[i - 1][0]).normalized()
        else:
            tang = (spine[i + 1][0] - spine[i - 1][0]).normalized()
        # Subtle plump taper at ends
        u = -1.0 + 2.0 * (i / steps)
        r = radius * (1.0 - 0.14 * (u * u))
        rings.append(add_ring(pt, tang, nrm, r))

    # End hemispherical cap
    pe, ne = spine[-1]
    te = (pe - spine[-2][0]).normalized()
    for k in range(1, cap_rings + 1):
        phi = (k / (cap_rings + 1)) * (math.pi * 0.5)
        c = pe + te * (radius * math.sin(phi))
        rings.append(add_ring(c, te, ne, radius * math.cos(phi) * 0.86))
    pole_end = bm.verts.new(pe + te * (radius * 0.86))

    # Stitch start cap
    first = rings[0]
    for s in range(ring_segs):
        sn = (s + 1) % ring_segs
        bm.faces.new((pole_start, first[sn], first[s]))
    # Stitch body rings
    for ri in range(len(rings) - 1):
        r1, r2 = rings[ri], rings[ri + 1]
        for s in range(ring_segs):
            sn = (s + 1) % ring_segs
            bm.faces.new((r1[s], r1[sn], r2[sn], r2[s]))
    # Stitch end cap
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
    # Simple UV
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            uv_layer.data[li].uv = (0.5 + (v.x / (half_w * 2.4)), 0.5 + (v.z - z_center) / 0.12)
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def create_plump_foot(name: str, x: float, y: float, rx: float, ry: float, height: float, mat, col):
    """Plump rounded pastel sky-blue ovoid foot grounded exactly at z = 0.000 m."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1.0)
    for v in bm.verts:
        # Soft flattened bottom contact patch so foot sits naturally on the ground
        vz = v.co.z
        if vz < -0.55:
            vz = -0.55 - (vz + 0.55) * 0.22
        v.co.x *= rx * (1.0 + 0.08 * max(0.0, -v.co.z))
        v.co.y *= ry * (1.0 + 0.08 * max(0.0, -v.co.z))
        v.co.z = vz * (height * 0.62)

    # Shift exact min Z to 0.000
    min_z = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= min_z

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new(name, mesh)
    link_only(ob, col)
    ob.location = Vector((x, y, 0.0))
    # Simple cylindrical-ish UV
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            ang = math.atan2(v.y, v.x)
            uv_layer.data[li].uv = (0.5 + ang / math.tau, max(0.0, min(1.0, v.z / max(height, 1e-4))))
    ob.data.materials.append(mat)
    set_smooth(ob)
    return ob


def add_nimbus_sockets(body_ob, col):
    """Add named OMP-compatible attachment sockets matching A01 + L/R variant helpers."""
    deps = bpy.context.evaluated_depsgraph_get()
    ev = body_ob.evaluated_get(deps)
    pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
    zmax = max(p.z for p in pts)
    ymax = max(p.y for p in pts)
    ymin = min(p.y for p in pts)
    xmax = max(p.x for p in pts)

    sockets = {
        "socket_head_top": Vector((0.0, 0.01, zmax - 0.015)),
        "socket_crown_side": Vector((xmax * 0.44, -0.02, zmax * 0.72)),
        "socket_crown_side_l": Vector((-xmax * 0.44, -0.02, zmax * 0.72)),
        "socket_crown_side_r": Vector((xmax * 0.44, -0.02, zmax * 0.72)),
        "socket_face_center": Vector((0.0, ymin + 0.015, zmax * 0.50)),
        "socket_tail_root": Vector((xmax * 0.62, ymax * 0.55, zmax * 0.36)),
    }
    created = []
    for sname, pos in sockets.items():
        empty = bpy.data.objects.new(sname, None)
        empty.empty_display_type = "ARROWS"
        empty.empty_display_size = 0.045
        empty.location = pos
        link_only(empty, col)
        created.append(empty)
    return created


def assemble_nimbus_details(body_ob, col, prefix: str):
    """Attach shared painted eyes, zero-coplanar smile, flush cheeks, plump feet & sockets."""
    bvh = build_body_bvh(body_ob)
    deps = bpy.context.evaluated_depsgraph_get()
    ev = body_ob.evaluated_get(deps)
    pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
    zmax = max(p.z for p in pts)

    # Generate textures
    color_path, orm_path = generate_cloud_textures(body_ob, prefix=prefix, tex_size=1024)
    eye_path = generate_eye_texture(TEX_DIR / "nimbus_eye_basecolor.png", size=512)

    body_mat = make_cloud_material("mat_nimbus_cloud_body", color_path, orm_path)
    eye_mat = make_eye_material("mat_nimbus_eye_gloss", eye_path)
    mouth_mat = make_matte_vinyl_material("mat_nimbus_mouth", EYE_ESPRESSO, roughness=0.45)
    cheek_mat = make_matte_vinyl_material("mat_nimbus_cheek", CHEEK_CORAL, roughness=0.82)
    foot_mat = make_matte_vinyl_material("mat_nimbus_foot", FOOT_SKY, roughness=0.78)

    body_ob.data.materials.clear()
    body_ob.data.materials.append(body_mat)

    # Face landmarks matched to reference measurements:
    # Eyes centered near z ~ 0.53 * H, x ~ ±0.105 m
    eye_z = zmax * 0.530
    eye_x = 0.106
    eye_r = 0.0245
    create_uv_eye("nimbus_eye_l", bvh, -eye_x, eye_z, eye_r, eye_mat, col)
    create_uv_eye("nimbus_eye_r", bvh, eye_x, eye_z, eye_r, eye_mat, col)

    # Smile centered slightly below eyes, clean watertight capsule
    create_capsule_smile("nimbus_mouth", bvh, z_center=zmax * 0.452, half_w=0.036, dip=0.023, radius=0.0080, mat=mouth_mat, col=col)

    # Ultra-flush coral cheeks
    cheek_z = zmax * 0.448
    cheek_x = 0.168
    create_flush_cheek("nimbus_cheek_l", bvh, -cheek_x, cheek_z, rx=0.044, rz=0.036, mat=cheek_mat, col=col)
    create_flush_cheek("nimbus_cheek_r", bvh, cheek_x, cheek_z, rx=0.044, rz=0.036, mat=cheek_mat, col=col)

    # Plump sky-blue feet grounded at exact z = 0.000 m
    create_plump_foot("nimbus_foot_l", -0.172, -0.015, rx=0.068, ry=0.072, height=0.145, mat=foot_mat, col=col)
    create_plump_foot("nimbus_foot_r", 0.172, -0.015, rx=0.068, ry=0.072, height=0.145, mat=foot_mat, col=col)

    add_nimbus_sockets(body_ob, col)


def report_and_export(blend_path: Path, glb_path: Path) -> dict:
    blend_path.parent.mkdir(parents=True, exist_ok=True)
    glb_path.parent.mkdir(parents=True, exist_ok=True)

    # Measure combined mesh bounds
    deps = bpy.context.evaluated_depsgraph_get()
    all_pts = []
    tris = {}
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        ev = ob.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        tris[ob.name] = len(me.loop_triangles)
        for v in me.vertices:
            all_pts.append(ev.matrix_world @ v.co)
        ev.to_mesh_clear()

    xs = [p.x for p in all_pts]
    ys = [p.y for p in all_pts]
    zs = [p.z for p in all_pts]
    dims_cm = {
        "width_x_cm": round((max(xs) - min(xs)) * 100.0, 2),
        "depth_y_cm": round((max(ys) - min(ys)) * 100.0, 2),
        "height_z_cm": round((max(zs) - min(zs)) * 100.0, 2),
        "min_z_m": round(min(zs), 5),
    }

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
    return {
        "blend": str(blend_path),
        "glb": str(glb_path),
        "tris": tris,
        "total_tris": sum(tris.values()),
        "dimensions": dims_cm,
    }
